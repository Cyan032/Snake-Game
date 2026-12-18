/* Factory Flow – Bedienung, Eingaben, Spielschleife */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DEBUG = /[?&]tdebug\b/.test(location.search);
  const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const lsGet = (k) => { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (LS) LS.setItem(k, v); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmt = (n) => { n = Math.floor(n); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',') + ' Mio' : n.toLocaleString('de-DE'); };
  const TAU = Math.PI * 2;

  let S, R, M;               // FFSim, FFRender, FFModels
  let world = null;
  let area = 'top';          // aktives Gebiet
  let traveling = false;

  // ---------- Start mit Dev-Sperre ----------
  async function start() {
    let dev = false;
    try { dev = !!(window.Arcadia && Arcadia.isDev && (await Arcadia.isDev())); } catch (e) { dev = false; }
    if (!dev) { $('load').classList.add('hidden'); $('soon').classList.remove('hidden'); return; }
    S = window.FFSim; R = window.FFRender; M = window.FFModels || {};
    if (!S || !R) { $('soonTx').textContent = 'Konnte nicht geladen werden. Bitte neu laden.'; $('load').classList.add('hidden'); $('soon').classList.remove('hidden'); return; }
    const saved = loadSave();
    world = saved ? saved.world : S.createWorld();
    if (saved && saved.area && world.areas && world.areas[saved.area]) area = saved.area;
    R.init($('cv'), world);
    if (R.setArea && R.area !== area) R.setArea(area);
    if (saved && saved.cam) { try { R.setCam(saved.cam); } catch (e) {} } else focusHQ();
    $('load').classList.add('hidden');
    $('game').classList.remove('hidden');
    buildUI();
    bindInput();
    lastSave = performance.now();
    requestAnimationFrame(loop);
    if (world.refund > 0) { const rf = world.refund; delete world.refund; setTimeout(() => hint('Die Karte wurde neu gestaltet: Gebäude, die nicht mehr passten, wurden abgebaut und mit $' + fmt(rf) + ' erstattet.', false, 9000), 1500); }
    if (DEBUG) setupDebug();
  }

  function loadSave() {
    const raw = lsGet('ff.save'); if (!raw) return null;
    try {
      const outer = JSON.parse(raw);
      const obj = typeof outer.z === 'string' ? JSON.parse(outer.z) : outer;
      const w = S.deserialize(obj);
      if (!w || !w.blds) return null;
      return { world: w, cam: obj.cam, area: obj.area };
    } catch (e) { console.warn('Factory Flow: Spielstand nicht lesbar, neue Welt', e); return null; }
  }
  let lastSave = 0;
  function save() {
    if (!world) return;
    try {
      let cam = null; try { cam = R.getCam(); } catch (e) {}
      const z = JSON.stringify(Object.assign({}, S.serialize(world), { cam, area }));
      lsSet('ff.save', JSON.stringify({ _t: Date.now(), z }));
    } catch (e) { console.warn('Factory Flow: Speichern fehlgeschlagen', e); }
    record();
    lastSave = performance.now();
  }
  function record() {
    if (!world) return;
    const r = Math.floor(world.earned || 0), old = +lsGet('ff.rec') || 0;
    if (r > old) { lsSet('ff.rec', String(r)); try { if (window.Arcadia && Arcadia.sync) Arcadia.sync().catch(() => {}); } catch (e) {} }
  }

  // ---------- Hilfen für Gebiete und Gebäude ----------
  const AR = () => (world.areas ? world.areas[area] : null);
  const areaDef = (id) => (S.AREAS || []).find((a) => a.id === id) || { id, name: id, kind: id === 'top' ? 'top' : 'cave' };
  const areaColor = (id) => { const d = areaDef(id); if (d.kind === 'top') return '#8fd16a'; const it = S.ITEMS[S.ORE[d.ore]]; return it ? it.color : '#999'; };
  const areaName = (id) => (world.areas && world.areas[id] && world.areas[id].name) || areaDef(id).name || id;
  const areaOpen = (id) => { const a = world.areas && world.areas[id]; return !a || a.open !== false; };
  const fp = (type, r) => { try { const f = S.footprint(type, 0, 0, r); return { w: f.w, h: f.h }; } catch (e) { const b = S.BUILD[type]; return r % 2 ? { w: b.wid, h: b.len } : { w: b.len, h: b.wid }; } };
  const isBelt = (t) => t === 'belt1' || t === 'belt2' || t === 'belt3';
  const isPipe = (t) => t === 'pipe';
  const isLine = (t) => isBelt(t) || isPipe(t);
  const isDock = (t) => t === 'dock_truck' || t === 'dock_ship';
  const isPump = (t) => t === 'water_pump' || t === 'oil_pump';
  const tierOf = (t) => +String(t).slice(-1) || 1;
  const fixed = (t) => !!(S.BUILD[t] && S.BUILD[t].fixed) || t === 'hq' || t === 'lift_top' || t === 'lift_down' || isDock(t);
  const noRot = (t) => fixed(t) || isPipe(t) || t === 'tank';
  const isFluid = (it) => !!(S.ITEMS[it] && S.ITEMS[it].fluid) || it === 'water' || it === 'oil';
  const fn = (name) => typeof S[name] === 'function';
  const MACHINES = ['smelter', 'press', 'assembler', 'refinery', 'mixer'];
  const pumpFluid = (t) => (S.BUILD[t] && (S.BUILD[t].pump || S.BUILD[t].fluid)) || ({ water_pump: 'water', oil_pump: 'oil' })[t] || null;
  const hasFluidPorts = (t) => { const d = S.BUILD[t] || {}; return isPipe(t) || t === 'tank' || !!((d.fins && d.fins.length) || (d.fouts && d.fouts.length) || d.fio); };
  const bAt = (x, y) => { try { return S.at(world, area, x, y); } catch (e) { return null; } };
  const liftTopOf = (cave) => world.list.find((b) => b.type === 'lift_top' && b.link === cave);
  const hq = () => world.list.find((b) => b.type === 'hq');
  function focusHQ() { const h = hq(); if (h && area === (h.area || 'top')) { try { R.focus(h.x + h.w / 2, h.y + h.h / 2); } catch (e) {} } else focusLift(); }
  function focusLift() { const a = AR(); if (a && a.lift) { try { R.focus(a.lift.x + 1.5, a.lift.y + 1.5); } catch (e) {} } }
  const bName = (t) => (S.BUILD[t] ? S.BUILD[t].name : t);
  const unlockName = (id) => (S.BUILD[id] ? S.BUILD[id].name : S.RECIPES[id] ? 'Rezept ' + S.RECIPES[id].name : id);
  function unlockMs(id) { for (let i = 0; i < S.MILESTONES.length; i++) if ((S.MILESTONES[i].unlock || []).includes(id)) return i; return -1; }
  const accent = (t) => (M.ICON && M.ICON[t]) || ({ logistik: '#e0a030', abbau: '#c0703a', fertigung: '#4f8fd0', strom: '#e0c030', handel: '#4caf50', fluid: '#3a8fd6' })[(S.BUILD[t] || {}).cat] || '#8a7a6a';

  // Bohrer: drei Größen, Förderung je Anteil der Erzfelder
  const isDrill = (t) => t === 'drill' || t === 'drill1' || t === 'drill2';
  const drillMax = (t) => (S.BUILD[t] && S.BUILD[t].rate) || ({ drill1: 0.2, drill2: 0.5, drill: 1 })[t] || 0.5;
  function oreUnder(a, x0, y0, w, h) {
    const cnt = [0, 0, 0, 0, 0];
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < a.W && y < a.H) cnt[a.ore[y * a.W + x] || 0]++;
    let kind = 0; for (let k = 1; k < 5; k++) if (cnt[k] > (cnt[kind] || 0) || (!kind && cnt[k])) kind = k;
    return { kind, n: kind ? cnt[kind] : 0, total: w * h };
  }
  // Stromnetz grob nachrechnen, nur für den Bau-Hinweis „Kein Strom hier“
  const NODE_R = { pole: 6, plant: 6, hq: 8, lift_top: 6, lift_down: 6 };
  let powCache = { ver: -1, live: null };
  function liveNodes() {
    if (powCache.ver === world.ver) return powCache.live;
    const nodes = world.list.filter((b) => NODE_R[b.type] && !(b.type.startsWith('lift') && !areaOpen(b.link)));
    const cx = (b) => b.x + b.w / 2, cy = (b) => b.y + b.h / 2;
    const live = new Set(), q = nodes.filter((b) => b.type === 'hq' || b.type === 'plant');
    q.forEach((b) => live.add(b));
    while (q.length) {
      const n = q.pop();
      for (const o of nodes) {
        if (live.has(o)) continue;
        const same = (o.area || 'top') === (n.area || 'top');
        if ((same && Math.hypot(cx(o) - cx(n), cy(o) - cy(n)) <= 12) || n.pair === o.id || o.pair === n.id) { live.add(o); q.push(o); }
      }
    }
    powCache = { ver: world.ver, live: [...live] };
    return powCache.live;
  }
  function powered(px, py) { return liveNodes().some((n) => (n.area || 'top') === area && Math.hypot(n.x + n.w / 2 - px, n.y + n.h / 2 - py) <= NODE_R[n.type]); }

  // ---------- Symbole (SVG) ----------
  const P = (d, f) => `<path d="${d}" fill="${f || '#fff'}"/>`;
  const SYM = {
    belt: P('M3 7h4l5 5-5 5H3l5-5zM12 7h4l5 5-5 5h-4l5-5z'),
    splitter: P('M2 10h7v4H2z') + P('M9 11l5-6 3 2-5 5zM9 11h9v2H9zM9 13l5 6 3-2-5-5z'),
    merger: P('M15 10h7v4h-7z') + P('M15 11 10 5 7 7l5 5zM6 11h9v2H6zM15 13l-5 6-3-2 5-5z'),
    storage: P('M3 8l9-4 9 4v11H3z') + P('M7 12h10v2H7zM7 16h10v2H7z', 'rgba(0,0,0,.35)'),
    drill: P('M8 2h8v4H8z') + P('M7 7h10l-5 15z'),
    drill1: P('M10 4h4v3h-4z') + P('M9 9h6l-3 11z'),
    drill2: P('M7 3h10v3H7z') + P('M7 8h10l-5 13z') + P('M4 18h3v3H4zM17 18h3v3h-3z'),
    farm: P('M11 3h2v18h-2z') + P('M12 6c-3-2-5-1-6 1 2 1 4 1 6-1zM12 10c3-2 5-1 6 1-2 1-4 1-6-1zM12 14c-3-2-5-1-6 1 2 1 4 1 6-1z'),
    smelter: P('M12 2c4 5 6 8 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-8z'),
    press: P('M4 3h16v4H4zM10 7h4v5h-4z') + P('M6 12h12v3H6zM3 18h18v3H3z'),
    assembler: P('M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm-1-5h2l1 3h-4zm0 20h2l1-3h-4zM2 11v2l3 1v-4zm20 0v2l-3 1v-4z') + '<circle cx="12" cy="12" r="2" fill="rgba(0,0,0,.4)"/>',
    plant: P('M4 21V11l5 3V11l5 3V5h4v16z') + P('M12 15l-2 3h2l-1 3 3-4h-2l1-2z', '#333'),
    pole: P('M11 2h2v20h-2zM6 5h12v2H6zM7 9h10v2H7z') + P('M9 22l3-10 3 10h-2l-1-4-1 4z'),
    sell: '<circle cx="12" cy="12" r="9" fill="#fff"/><path d="M12.8 6v1.3c1.5.2 2.6 1 2.8 2.4h-1.9c-.1-.6-.6-1-1.6-1-1 0-1.5.4-1.5 1 0 .5.4.8 1.8 1.1 2 .4 3.4 1 3.4 2.8 0 1.4-1.1 2.4-3 2.6V18h-1.6v-1.8c-1.8-.2-3-1.2-3.1-2.7h1.9c.1.7.7 1.2 1.9 1.2 1.1 0 1.7-.4 1.7-1 0-.6-.4-.9-1.9-1.2-1.9-.4-3.2-1-3.2-2.7 0-1.3 1-2.3 2.7-2.5V6z" fill="rgba(0,0,0,.55)"/>',
    hq: P('M2 11l10-8 10 8v10h-7v-6H9v6H2z'),
    lift: P('M5 3h14v18H5z') + P('M12 5l3 4H9zM12 19l-3-4h6z', 'rgba(0,0,0,.45)'),
    filter: P('M3 4h18l-7 8v6l-4 3v-9z') + P('M7 6h10l-1.5 2h-7z', 'rgba(0,0,0,.35)'),
    water_pump: P('M4 20h16v2H4zM6 12h12v8H6z') + P('M11 3h2v9h-2zM8 5h8v2H8z') + P('M12 13c2 2.6 3 4 3 5a3 3 0 0 1-6 0c0-1 1-2.4 3-5z', 'rgba(0,40,90,.55)'),
    oil_pump: P('M3 20h18v2H3zM8 10l2 10H8l-1.6-8zM13 10l-1 10h2l1-8z') + P('M2 7l15-4 1 3-15 4z') + '<circle cx="18" cy="15" r="3" fill="#fff"/>' + P('M2.5 9h2v7h-2z'),
    pipe: P('M2 9h20v6H2z') + P('M5 7h3v10H5zM16 7h3v10h-3z', 'rgba(0,0,0,.35)'),
    tank: P('M5 6c0-2 14-2 14 0v13c0 2-14 2-14 0z') + P('M5 6c0 2 14 2 14 0', 'rgba(0,0,0,.3)') + P('M7 11h10v1.5H7zM7 15h10v1.5H7z', 'rgba(0,0,0,.3)'),
    refinery: P('M5 6h4v15H5zM11 3h4v18h-4zM2 21h20v1H2z') + P('M17 12h4v9h-4z') + P('M19 3c1.5 2 2 3 2 4a2 2 0 0 1-4 0c0-1 .5-2 2-4z', '#ffb74d'),
    mixer: P('M3 20h18v2H3zM5 14l2-8h10l2 8z') + P('M7 8h10v2H7zM8 12h8v1.5H8z', 'rgba(0,0,0,.35)') + P('M10 14h4v6h-4z'),
    dock_truck: P('M1 7h13v10H1zM14 10h5l3 3v4h-8z') + '<circle cx="5" cy="18" r="2" fill="#fff"/><circle cx="17" cy="18" r="2" fill="#fff"/>' + P('M16 11h3l1.5 2H16z', 'rgba(0,0,0,.35)'),
    dock_ship: P('M2 14h20l-3 6H5z') + P('M5 9h4v5H5zM10 9h4v5h-4zM15 6h4v8h-4z') + P('M16 7h2v2h-2z', 'rgba(0,0,0,.35)'),
  };
  SYM.truck = SYM.dock_truck; SYM.ship = SYM.dock_ship;
  const DROP = 'M12 2c4 5.4 6.5 9 6.5 12.5a6.5 6.5 0 0 1-13 0C5.5 11 8 7.4 12 2z';
  const symOf = (t) => SYM[isBelt(t) ? 'belt' : t.startsWith('lift') ? 'lift' : t] || P('M4 4h16v16H4z');
  const svg = (inner) => `<svg viewBox="0 0 24 24">${inner}</svg>`;
  const CATS = [
    { id: 'logistik', name: 'Logistik', s: SYM.belt }, { id: 'abbau', name: 'Abbau', s: SYM.drill }, { id: 'fertigung', name: 'Fertigung', s: SYM.assembler },
    { id: 'fluid', name: 'Flüssig', s: P(DROP) }, { id: 'strom', name: 'Strom', s: P('M13 2 4 14h6l-1 8 9-12h-6z') }, { id: 'handel', name: 'Handel', s: P('M3 6h18l-2 9H6zM7 18a2 2 0 1 0 0.01 0zM17 18a2 2 0 1 0 0.01 0z') },
  ];

  // ---------- Zustand der Bedienung ----------
  const st = { mode: 'select', type: null, rot: 0, sel: null, hover: null, cat: lsGet('ff.cat') || 'abbau', anchor: null, path: null, drag: null, pipe: null, rectSel: null };
  let lastPtr = 'mouse';
  const touchy = () => lastPtr === 'touch' || lastPtr === 'pen';

  // ---------- UI aufbauen ----------
  function buildUI() {
    const cats = $('cats');
    cats.innerHTML = CATS.map((c, i) => `<button class="cat" type="button" data-cat="${c.id}">${svg(c.s)}<span>${c.name}</span><span class="k">${i + 1}</span></button>`).join('');
    cats.onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) openCat(b.dataset.cat, true); };
    $('strip').onclick = (e) => {
      const t = e.target.closest('[data-t]'); if (!t) return;
      const type = t.dataset.t;
      if (!world.unlocked[type]) { const i = unlockMs(type); toast(bName(type) + ' wird mit Meilenstein ' + (i < 0 ? '?' : i) + ' freigeschaltet.'); return; }
      if (st.mode === 'build' && st.type === type) { cancel(); return; }
      enterBuild(type);
    };
    openCat(st.cat, false);
    $('tSel').onclick = () => cancel();
    $('tRot').onclick = () => rotateAction();
    $('tDel').onclick = () => setMode(st.mode === 'remove' ? 'select' : 'remove');
    $('tDel').classList.add('del');
    $('tEsc').onclick = () => escape();
    $('mRot').onclick = () => rotateAction();
    $('mOk').onclick = () => confirmBuild();
    $('iX').onclick = () => select(null);
    $('iBody').addEventListener('click', infoClick);
    $('msChip').onclick = () => openMs();
    $('ordChip').onclick = () => openOrders();
    $('ordBody').addEventListener('click', ordersClick);
    $('areaChip').onclick = () => openAreas();
    $('menuBtn').onclick = () => openMenu();
    $('statBtn').onclick = () => toggleStats();
    $('mStat').onclick = () => openStats();
    $('mHelp').onclick = () => { closeModals(); $('helpModal').classList.remove('hidden'); };
    $('mTips').onclick = () => { lsSet('ff.tips', ''); tipsOff = false; closeModals(); updateTips(true); };
    $('mReset').onclick = () => confirmDlg('Wirklich neu anfangen? Deine Fabrik wird gelöscht. Der Rekord bleibt.', 'Neu anfangen', () => {
      world = S.createWorld(); area = 'top'; select(null); cancel();
      R.setWorld(world); if (R.setArea) R.setArea('top'); focusHQ(); save(); menuVer = -1; renderAreaBar(); toast('Neue Fabrik – viel Erfolg!');
    });
    if (typeof R.setQuality === 'function') {
      const g = $('mGfx'); g.classList.remove('hidden');
      let q = lsGet('ff.gfx') || 'high'; R.setQuality(q);
      const lbl = () => { g.textContent = 'Grafik: ' + (q === 'low' ? 'niedrig' : 'hoch'); };
      lbl(); g.onclick = () => { q = q === 'low' ? 'high' : 'low'; lsSet('ff.gfx', q); R.setQuality(q); lbl(); };
    }
    document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) { m.classList.add('hidden'); if (m.id === 'dlg') dlgCancelled(); } }));
    $('tipX').onclick = () => { tipsOff = true; lsSet('ff.tips', 'off'); $('tips').classList.add('hidden'); };
    $('areaBar').onclick = (e) => { const b = e.target.closest('[data-area]'); if (b) areaClick(b.dataset.area); };
    $('areaBody').onclick = (e) => {
      const b = e.target.closest('[data-go]'); if (b) { closeModals(); areaClick(b.dataset.go); return; }
      const f = e.target.closest('[data-find]'); if (f) { closeModals(); findEntrance(f.dataset.find); }
    };
    $('msBody').onclick = (e) => { if (e.target.closest('[data-claim]')) claim(); };
    renderAreaBar();
    updateTools();
    updateHud(true);
  }

  let menuVer = -1, menuMoney = -1;
  function openCat(id, toggle) {
    if (toggle && st.cat === id && $('strip').innerHTML && st.mode !== 'build') { st.cat = null; $('strip').innerHTML = ''; markCats(); return; }
    st.cat = id; lsSet('ff.cat', id); menuVer = -1; renderStrip(); markCats();
  }
  function markCats() { document.querySelectorAll('.cat').forEach((b) => b.classList.toggle('on', b.dataset.cat === st.cat)); }
  function renderStrip() {
    const strip = $('strip');
    if (!st.cat) { strip.innerHTML = ''; return; }
    if (menuVer === world.ver && menuMoney === Math.floor(world.money)) return markTiles();
    menuVer = world.ver; menuMoney = Math.floor(world.money);
    const types = Object.keys(S.BUILD).filter((t) => S.BUILD[t].cat === st.cat);
    if (!types.length) { strip.innerHTML = '<div class="empty">Noch keine Gebäude in dieser Kategorie.</div>'; return; }
    strip.innerHTML = types.map((t) => {
      const b = S.BUILD[t], lock = !world.unlocked[t], ms = unlockMs(t);
      const pr = lock ? 'Meilenstein ' + (ms < 0 ? '?' : ms) : '$' + fmt(b.cost);
      return `<button class="tile${lock ? ' lock' : ''}" type="button" data-t="${t}" title="${esc(b.desc || b.name)}"><span class="sym" style="--acc:${accent(t)}">${svg(symOf(t))}</span><span class="nm">${esc(b.name)}</span><span class="pr${!lock && b.cost > world.money ? ' no' : ''}">${pr}</span></button>`;
    }).join('');
    markTiles();
  }
  function markTiles() { document.querySelectorAll('.tile').forEach((t) => t.classList.toggle('on', st.mode === 'build' && st.type === t.dataset.t)); }

  function renderAreaBar() {
    const list = S.AREAS || [];
    $('areaBar').innerHTML = list.map((a) => {
      const open = areaOpen(a.id);
      const sub = open ? (a.kind === 'top' ? 'HQ' : 'Höhle') : 'gesperrt';
      return `<button class="ab${a.id === area ? ' on' : ''}${open ? '' : ' lock'}" type="button" data-area="${a.id}" title="${esc(a.name)}"><i class="adot" style="background:${areaColor(a.id)}"></i><span class="lbl">${esc(a.name)}<small>${sub}</small></span></button>`;
    }).join('');
    $('areaName').textContent = areaName(area);
    $('areaDot').style.background = areaColor(area);
  }
  function areaClick(id) {
    if (id === area) { if (id === 'top') focusHQ(); else focusLift(); return; }
    if (!areaOpen(id)) { findEntrance(id); return; }
    travel(id);
  }
  function findEntrance(cave) {
    const lt = liftTopOf(cave);
    const go = () => { if (lt) { try { R.focus(lt.x + lt.w / 2, lt.y + lt.h / 2); } catch (e) {} select(lt.id); } };
    if (area !== 'top') travel('top', go); else go();
  }
  function travel(id, cb) {
    if (traveling || id === area) { if (cb) cb(); return; }
    cancel(); select(null);
    traveling = true;
    const done = () => {
      traveling = false; area = id;
      floats.forEach((f) => f.el.remove()); floats.length = 0; sellAcc.clear();
      renderAreaBar(); updateHud(true); updateTips(true);
      if (cb) cb();
    };
    if (typeof R.travel === 'function') R.travel(id, done);
    else { if (R.setArea) R.setArea(id); done(); }
  }

  function openAreas() {
    $('areaBody').innerHTML = (S.AREAS || []).map((a) => {
      const open = areaOpen(a.id), cur = a.id === area;
      let sub, btn;
      if (open) { sub = a.kind === 'top' ? 'Hauptquartier, Felder, Höhleneingänge' : 'Erz: ' + esc((S.ITEMS[S.ORE[a.ore]] || {}).name || '?'); btn = cur ? '<button class="btn" disabled>Hier</button>' : `<button class="btn go" type="button" data-go="${a.id}">${a.kind === 'top' ? 'Hinauffahren' : 'Hinunterfahren'}</button>`; }
      else { sub = '🔒 Ab Meilenstein ' + (a.unlockMs || 0) + ' · $' + fmt(a.unlockCost || 0) + ' am Höhleneingang'; btn = `<button class="btn" type="button" data-find="${a.id}">Eingang zeigen</button>`; }
      return `<div class="arow"><i class="adot" style="background:${areaColor(a.id)}"></i><div class="tx"><b>${esc(a.name)}</b><small>${sub}</small></div>${btn}</div>`;
    }).join('');
    $('areaModal').classList.remove('hidden');
  }

  // ---------- Modi ----------
  function setMode(m) {
    if (st.rectSel) clearRect();
    st.mode = m; st.path = null; st.drag = null;
    if (m !== 'build') { st.type = null; st.pipe = null; R.clearGhost(); R.showRange(0, 0, null); $('costTag').classList.add('hidden'); hint(null); }
    if (m !== 'select') select(null);
    if (m === 'remove') hint(touchy() ? 'Antippen zum Abreißen · Rechteck ziehen für mehrere' : 'Klicken zum Abreißen · Rechteck ziehen für mehrere', true, 3000);
    hoverHL(null);
    if (typeof R.grid === 'function') R.grid(m === 'build');
    updateTools(); markTiles(); updateMB();
  }
  function enterBuild(type) {
    setMode('build'); st.type = type; st.pipe = null;
    if (S.BUILD[type].cat && st.cat !== S.BUILD[type].cat) openCat(S.BUILD[type].cat, false);
    st.anchor = null;
    if (touchy()) { const c = R.pick(innerWidth / 2, innerHeight * 0.45); if (c) { st.anchor = c; if (isLine(type)) st.path = { s: { x: c.x, y: c.y }, e: { x: c.x, y: c.y } }; } }
    markTiles(); updateTools(); preview();
    onceHint(type);
  }
  function cancel() { setMode('select'); }
  function escape() {
    if (document.querySelector('.modal:not(.hidden)')) { closeModals(); return; }
    if (st.mode !== 'select') { cancel(); return; }
    if (st.sel) select(null);
  }
  function openMenu() { closeModals(); $('menuModal').classList.remove('hidden'); }
  function closeModals() {
    const dlgOpen = !$('dlg').classList.contains('hidden');
    document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
    if (dlgOpen) dlgCancelled();
  }
  function updateTools() {
    $('tSel').classList.toggle('on', st.mode === 'select');
    $('tDel').classList.toggle('on', st.mode === 'remove');
    const selB = st.sel && world.blds[st.sel];
    $('tRot').disabled = !((st.mode === 'build' && !isPipe(st.type)) || (selB && !noRot(selB.type)));
    $('tEsc').disabled = st.mode === 'select' && !st.sel;
  }
  function rotateAction() {
    if (st.mode === 'build') { if (isPipe(st.type)) return; st.rot = (st.rot + 1) % 4; preview(); return; }
    const b = st.sel && world.blds[st.sel];
    if (b && !noRot(b.type)) { if (!S.rotate(world, b.id)) hint('Kein Platz zum Drehen', false, 1500); infoKey = ''; }
  }

  // ---------- Bauvorschau ----------
  function beltPath(s, e) {
    const out = [], dx = e.x - s.x, dy = e.y - s.y;
    if (!dx && !dy) return [{ x: s.x, y: s.y, r: st.rot }];
    const cells = [{ x: s.x, y: s.y }];
    let x = s.x, y = s.y;
    const stepX = () => { while (x !== e.x) { x += Math.sign(dx); cells.push({ x, y }); } };
    const stepY = () => { while (y !== e.y) { y += Math.sign(dy); cells.push({ x, y }); } };
    if (Math.abs(dx) >= Math.abs(dy)) { stepX(); stepY(); } else { stepY(); stepX(); }
    const dirOf = (a, b) => (b.x > a.x ? 0 : b.y > a.y ? 1 : b.x < a.x ? 2 : 3);
    for (let i = 0; i < cells.length; i++) {
      const r = i < cells.length - 1 ? dirOf(cells[i], cells[i + 1]) : dirOf(cells[i - 1], cells[i]);
      let shape = 'S';
      if (i > 0) { const pr = out[i - 1].r; if (pr === (r + 1) % 4) shape = 'L'; else if (pr === (r + 3) % 4) shape = 'R'; }
      out.push({ x: cells[i].x, y: cells[i].y, r, shape });
    }
    return out;
  }
  // Was kostet ein Stufenwechsel? Nutzt FFSim.canUpgrade, sonst Differenz der Preise
  function upgradeCheck(b, tier) {
    const to = 'belt' + tier;
    if (fn('canUpgrade')) { try { const r = S.canUpgrade(world, b.id, tier) || {}; return { ok: !!r.ok, why: r.why || '', cost: r.cost != null ? r.cost : S.BUILD[to].cost - S.BUILD[b.type].cost }; } catch (e) {} }
    const cost = S.BUILD[to].cost - S.BUILD[b.type].cost;
    if (!world.unlocked[to]) return { ok: false, why: 'Gesperrt', cost };
    if (cost > world.money) return { ok: false, why: 'Zu teuer', cost };
    return { ok: true, why: '', cost };
  }
  function doUpgrade(id, tier) {
    const b = world.blds[id]; if (!b) return false;
    if (fn('upgrade')) return !!S.upgrade(world, id, tier);
    const old = { type: b.type, x: b.x, y: b.y, r: b.r }, to = 'belt' + tier;
    if (!S.remove(world, id)) return false;
    if (S.place(world, area, to, old.x, old.y, old.r)) return true;
    S.place(world, area, old.type, old.x, old.y, old.r);
    return false;
  }
  // Flüssigkeits-Anschluss: Rohr oder Gebäude mit Flüssigkeits-Port, der auf das Feld zeigt
  const fKind = (k) => k === 'fin' || k === 'fout' || k === 'fio';
  function fluidLinkAt(x, y, dirFrom) {
    const n = bAt(x, y); if (!n) return false;
    if (isPipe(n.type)) return true;
    const back = (dirFrom + 2) % 4;
    try { return S.ports(n).some((q) => fKind(q.kind) && q.x === x && q.y === y && q.dir === back); } catch (e) { return false; }
  }
  // Plan: Liste von { type, x, y, r, ok, why, cost, replace, upgrade, skip }
  function plan() {
    const t = st.type; if (!t) return null;
    const cost = S.BUILD[t].cost;
    if (isLine(t)) {
      let segs;
      if (st.path) segs = beltPath(st.path.s, st.path.e);
      else if (st.anchor) segs = [{ x: st.anchor.x, y: st.anchor.y, r: st.rot }];
      else return null;
      if (isPipe(t)) {
        const D = S.DIR, inPath = new Set(segs.map((g) => g.x + ',' + g.y));
        return segs.map((g) => {
          const res = S.canPlace(world, area, t, g.x, g.y, 0);
          const o = { type: t, x: g.x, y: g.y, r: 0, ok: res.ok || res.why === 'Zu teuer', why: res.why, cost, mask: 0 };
          if (!res.ok && res.why === 'Kein Platz') { const b = bAt(g.x, g.y); if (b && isPipe(b.type)) { o.ok = true; o.skip = true; o.cost = 0; } }
          for (let d = 0; d < 4; d++) { const nx = g.x + D[d][0], ny = g.y + D[d][1]; if (inPath.has(nx + ',' + ny) || fluidLinkAt(nx, ny, d)) o.mask |= 1 << d; }
          return o;
        });
      }
      const single = segs.length === 1;
      return segs.map((g, i) => {
        const res = S.canPlace(world, area, t, g.x, g.y, g.r);
        const o = { type: t, x: g.x, y: g.y, r: g.r, shape: g.shape, ok: res.ok || res.why === 'Zu teuer', why: res.why, cost, replace: null };
        if (!res.ok && res.why === 'Kein Platz') {
          const b = bAt(g.x, g.y);
          // vorhandenes Band: gleiche Sorte überspringen, höhere Stufe = Upgrade (Items bleiben), Richtungswechsel am Start/Ende ersetzen
          if (b && isBelt(b.type)) {
            const sameDir = b.r === g.r || (single && b.type !== t);
            if (sameDir && tierOf(b.type) >= tierOf(t)) { o.ok = true; o.skip = true; o.cost = 0; o.r = b.r; }
            else if (sameDir) {
              const u = upgradeCheck(b, tierOf(t));
              o.r = b.r; o.shape = b.shape; o.upgrade = b.id; o.cost = u.cost;
              o.ok = u.ok || u.why === 'Zu teuer'; o.why = u.why;
            } else if (i === 0 || i === segs.length - 1) { o.ok = true; o.replace = b.id; o.cost = cost - S.BUILD[b.type].cost; }
          }
        }
        return o;
      });
    }
    if (!st.anchor) return null;
    const f = fp(t, st.rot);
    const x = Math.round(st.anchor.wx - f.w / 2), y = Math.round(st.anchor.wz - f.h / 2);
    const res = S.canPlace(world, area, t, x, y, st.rot);
    return [{ type: t, x, y, r: st.rot, ok: res.ok, why: res.why, cost, w: f.w, h: f.h }];
  }
  let curPlan = null;
  function preview() {
    if (st.mode !== 'build') return;
    curPlan = plan();
    const tag = $('costTag');
    if (!curPlan) { R.clearGhost(); R.showRange(0, 0, null); tag.classList.add('hidden'); updateMB(); return; }
    const total = curPlan.reduce((s, p) => s + Math.max(0, p.cost), 0);
    const afford = total <= world.money;
    R.setGhost(curPlan.filter((p) => !p.skip).map((p) => ({ type: p.type, x: p.x, y: p.y, r: p.r, shape: p.shape, mask: p.mask, upgrade: !!p.upgrade, ok: p.ok && afford })));
    const p0 = curPlan[0], t = st.type;
    if (t === 'pole' || t === 'plant') R.showRange(p0.x + p0.w / 2, p0.y + p0.h / 2, NODE_R[t]);
    else R.showRange(0, 0, null);
    // Hinweise
    const bad = curPlan.find((p) => !p.ok);
    if (bad) hint(bad.why || 'Geht hier nicht', false);
    else if (!afford) hint('Zu teuer', false);
    else if (S.BUILD[t].power > 0 && !powered(p0.x + p0.w / 2, p0.y + p0.h / 2)) hint('Kein Strom hier – Strommast in die Nähe bauen', true);
    else hint(null);
    // Kostenanzeige
    let txt = '';
    if (isBelt(t)) {
      const nu = curPlan.filter((p) => p.upgrade).length, n = curPlan.filter((p) => !p.skip && !p.upgrade).length;
      const parts = [];
      if (n || !nu) parts.push(n + (n === 1 ? ' Band' : ' Bänder'));
      if (nu) parts.push(nu + (nu === 1 ? ' Upgrade' : ' Upgrades') + ' auf Stufe ' + ['', 'I', 'II', 'III'][tierOf(t)]);
      txt = parts.join(' · ') + ' · $' + fmt(total);
    } else if (isPipe(t)) { const n = curPlan.filter((p) => !p.skip).length; txt = n + (n === 1 ? ' Rohr' : ' Rohre') + ' · $' + fmt(total); }
    else {
      txt = '$' + fmt(total);
      const a = AR();
      if (a && isDrill(t)) {
        const o = oreUnder(a, p0.x, p0.y, p0.w, p0.h);
        if (o.kind) txt += ' · ' + S.ITEMS[S.ORE[o.kind]].name + ' ' + o.n + '/' + o.total + ' · ' + fmtR(drillMax(t) * 60 * o.n / o.total) + '/min';
      } else if (a && t === 'farm') {
        const cx = p0.x + Math.floor(p0.w / 2), cy = p0.y + Math.floor(p0.h / 2);
        if (cx >= 0 && cy >= 0 && cx < a.W && cy < a.H && a.terr && a.terr[cy * a.W + cx] === 1) txt += ' · Ackerboden';
      }
    }
    if (st.pipe && st.pipe.type === t) {
      if (st.pipe.recipe && S.RECIPES[st.pipe.recipe]) txt += ' · ' + S.RECIPES[st.pipe.recipe].name;
      if (st.pipe.filter) txt += ' · Filter ' + ((S.ITEMS[st.pipe.filter] || {}).name || st.pipe.filter);
    }
    tag.textContent = txt;
    tag.classList.toggle('no', !afford || !!bad);
    tag.classList.remove('hidden');
    placeTag();
    updateMB();
  }
  let ptrX = 0, ptrY = 0;
  function placeTag() {
    const tag = $('costTag');
    let x = ptrX, y = ptrY;
    if (touchy() && curPlan && curPlan.length) {
      const p = curPlan[curPlan.length - 1];
      try { const s = R.toScreen(p.x + (p.w || 1) / 2, p.y + (p.h || 1) / 2); x = s.sx; y = s.sy - 20; } catch (e) {}
    }
    tag.style.left = Math.min(innerWidth - 150, Math.max(0, x)) + 'px';
    tag.style.top = Math.max(60, y) + 'px';
  }
  function updateMB() {
    const show = st.mode === 'build' && touchy() && !!curPlan;
    $('mbtns').classList.toggle('hidden', !show);
    $('mRot').classList.toggle('hidden', isPipe(st.type));
    if (show) {
      const total = curPlan.reduce((s, p) => s + Math.max(0, p.cost), 0);
      $('mOk').classList.toggle('no', !curPlan.every((p) => p.ok) || total > world.money);
    }
  }
  function confirmBuild() {
    if (st.mode !== 'build') return;
    curPlan = plan(); if (!curPlan) return;
    const total = curPlan.reduce((s, p) => s + Math.max(0, p.cost), 0);
    const bad = curPlan.find((p) => !p.ok);
    if (bad) { hint(bad.why || 'Geht hier nicht', false, 1500); return; }
    if (total > world.money) { hint('Zu teuer – dir fehlen $' + fmt(total - world.money), false, 1800); return; }
    let n = 0;
    for (const p of curPlan) {
      if (p.skip) continue;
      if (p.upgrade) { if (doUpgrade(p.upgrade, tierOf(p.type))) n++; continue; }
      if (p.replace) { const old = world.blds[p.replace]; if (old && S.remove(world, p.replace)) { if (!S.place(world, area, p.type, p.x, p.y, p.r)) S.place(world, area, old.type, old.x, old.y, old.r); else n++; } continue; }
      const nb = S.place(world, area, p.type, p.x, p.y, p.r);
      if (nb) { n++; applyPipe(nb); }
    }
    if (!n && !curPlan.every((p) => p.skip)) hint('Konnte nicht bauen', false, 1500);
    if (isLine(st.type)) {
      const last = curPlan[curPlan.length - 1];
      if (isBelt(st.type)) st.rot = last.r;
      st.path = null;
      st.anchor = touchy() ? null : st.anchor;
    }
    preview();
  }

  // ---------- Auswahl und Info-Fenster ----------
  let infoKey = '', infoT = 0;
  function select(id) {
    st.sel = id || null;
    try { R.highlight(st.sel); } catch (e) {}
    $('info').classList.toggle('hidden', !st.sel);
    document.body.classList.toggle('infoOpen', !!st.sel);
    infoKey = ''; updateInfo(); updateTools(); if (world) updateTips();
  }
  function hoverHL(id) { if (st.hover === id) return; st.hover = id; if (!st.sel) { try { R.highlight(id); } catch (e) {} } }
  const icol = (item) => (S.ITEMS[item] || {}).color || ({ water: '#3a8fd6', oil: '#2a2320' })[item] || '#777';
  const sw = (item) => isFluid(item) ? `<i class="sw drop"><svg viewBox="0 0 24 24"><path d="${DROP}" fill="${icol(item)}" stroke="rgba(255,255,255,.55)" stroke-width="1.6"/></svg></i>` : `<i class="sw" style="background:${icol(item)}"></i>`;
  const iname = (item) => esc((S.ITEMS[item] || {}).name || ({ water: 'Wasser', oil: 'Rohöl' })[item] || item);
  function recipeLine(rc) {
    const k = 60 / rc.time;
    return rc.ins.map(([it, n]) => `${sw(it)}${n}× ${iname(it)}`).join(' + ') + ` → ${sw(rc.out[0])}${rc.out[1]}× ${iname(rc.out[0])}<br><small>${rc.ins.map(([it, n]) => fmtR(n * k) + ' ' + iname(it)).join(', ')} → ${fmtR(rc.out[1] * k)} ${iname(rc.out[0])} pro Minute</small>`;
  }
  const fmtR = (v) => (Math.round(v * 10) / 10).toLocaleString('de-DE');
  // Was kommt an den Eingängen an? Angeschlossene Zulieferer und ein dort festsitzendes Item
  function feedOf(b) {
    const D = S.DIR, out = { ins: 0, fed: 0, stuck: null };
    for (const p of S.ports(b)) {
      if (p.kind !== 'in') continue;
      out.ins++;
      const nx = p.x + D[p.dir][0], ny = p.y + D[p.dir][1], n = S.at(world, b.area || 'top', nx, ny), back = (p.dir + 2) % 4;
      if (!n || n === b) continue;
      if (!S.ports(n).some((q) => q.kind === 'out' && q.x === nx && q.y === ny && q.dir === back)) continue;
      out.fed++;
      const it = n.items && n.items[0];
      if (it && it.p >= 0.97 && !out.stuck) out.stuck = it.id;
    }
    return out;
  }
  function inputStatus(b) {
    const f = feedOf(b);
    if (!f.ins) return null;
    if (!f.fed) return ['bad', f.ins > 1 ? 'Kein Band an den Eingängen (türkise Pfeile)' : 'Kein Band am Eingang (hinten, türkiser Pfeil)'];
    if (f.stuck) {
      const rc = b.recipe && S.RECIPES[b.recipe];
      const ok = b.type === 'plant' ? (f.stuck === 'coal' || f.stuck === 'biofuel' || f.stuck === 'fuel') : rc ? rc.ins.some(([it]) => it === f.stuck) : b.type === 'smelter' ? /^ore_(iron|copper)$/.test(f.stuck) : true;
      if (!ok) return ['bad', 'Falsches Material am Eingang: ' + iname(f.stuck)];
    }
    return null;
  }
  // Flüssigkeits-Ports prüfen: angeschlossen? richtige Flüssigkeit? voll/leer?
  const FST = { nopipe: ['bad', 'Kein Rohr angeschlossen'], full: ['wait', 'Rohr voll – Verbraucher oder Tank anschließen'], wrong: ['bad', 'Falsche Flüssigkeit im Rohr'] };
  function fluidStatus(b, dir) {
    if (b.fst != null) {
      const r = FST[b.fst]; if (!r) return null;
      if (b.fst === 'wrong') { const fi = fluidOf(b); if (fi && fi.fluid) return ['bad', 'Falsche Flüssigkeit im Rohr: ' + iname(fi.fluid)]; }
      return r;
    }
    let ps = [];
    try { ps = S.ports(b).filter((p) => p.kind === 'fio' || p.kind === (dir === 'out' ? 'fout' : 'fin')); } catch (e) {}
    if (!ps.length) return null;
    const D = S.DIR;
    if (!ps.some((p) => fluidLinkAt(p.x + D[p.dir][0], p.y + D[p.dir][1], p.dir))) return ['bad', 'Kein Rohr angeschlossen'];
    const fi = fluidOf(b);
    let want = null;
    if (dir === 'out') want = pumpFluid(b.type);
    else { const rc = b.recipe && S.RECIPES[b.recipe]; const f = rc && rc.ins.find(([it]) => isFluid(it)); want = f ? f[0] : null; }
    if (fi && fi.fluid && want && fi.fluid !== want && fi.amt > 0.01) return ['bad', 'Falsche Flüssigkeit im Rohr: ' + iname(fi.fluid)];
    if (dir === 'out' && fi && fi.cap > 0 && fi.amt >= fi.cap - 0.05) return ['wait', 'Rohr voll – Verbraucher oder Tank anschließen'];
    if (dir === 'in' && want && fi && !(fi.amt > 0.01)) return ['wait', 'Rohr leer – Pumpe anschließen'];
    return null;
  }
  function fluidOf(b) { if (!fn('fluidInfo')) return null; try { return S.fluidInfo(world, b.id) || null; } catch (e) { return null; } }
  function statusOf(b) {
    const def = S.BUILD[b.type] || {};
    if (isLine(b.type) || ['splitter', 'merger', 'filter'].includes(b.type)) {
      if (isPipe(b.type)) { const fi = fluidOf(b); if (!b.mask && b.mask != null) return ['bad', 'Nicht verbunden']; return fi && fi.amt > 0.01 ? ['ok', 'Führt ' + iname(fi.fluid)] : ['wait', 'Leer']; }
      return b.items && b.items.length ? ['ok', 'Transportiert'] : ['wait', 'Leer'];
    }
    if (b.type === 'tank') { const fi = fluidOf(b); if (!fi || !(fi.amt > 0.01)) return ['wait', 'Leer']; return fi.amt >= fi.cap - 0.05 ? ['wait', 'Voll'] : ['ok', 'Gefüllt zu ' + Math.round(fi.amt / Math.max(1, fi.cap) * 100) + ' %']; }
    if (def.power > 0 && !b.sat) return ['bad', 'Kein Strom'];
    if (b.on) return b.sat < 0.999 ? ['wait', 'Arbeitet langsam · Strom ' + Math.round(b.sat * 100) + ' %'] : ['ok', 'Arbeitet'];
    if (isPump(b.type)) return fluidStatus(b, 'out') || ['wait', 'Wartet'];
    if (b.outb && b.outb.n >= 10) return ['wait', 'Ausgang voll – Band anschließen'];
    if (MACHINES.includes(b.type) || b.type === 'plant') { const is = inputStatus(b) || fluidStatus(b, 'in'); if (is) return is; }
    if (['smelter', 'press', 'assembler', 'refinery', 'mixer'].includes(b.type) && !b.recipe) return ['wait', b.type === 'smelter' ? 'Wartet auf Erz' : 'Kein Rezept gewählt'];
    if (isDrill(b.type) || b.type === 'farm') return ['wait', 'Gestaut'];
    if (b.type === 'plant') return ['wait', 'Braucht Kohle, Bio-Briketts oder Treibstoff'];
    return ['wait', 'Hat Strom · wartet auf Zutaten'];
  }
  function updateInfo() {
    const b = st.sel && world.blds[st.sel];
    if (st.sel && (!b || (b.area || 'top') !== area)) { select(null); return; }
    if (!b) return;
    const key = b.id + ':' + world.ver + ':' + (b.recipe || '') + ':' + (b.filter || '') + ':' + Math.floor(world.money / 25) + ':' + world.ms + ':' + world.msReady;
    if (key !== infoKey) { infoKey = key; renderInfo(b); }
    liveInfo(b);
  }
  function renderInfo(b) {
    const def = S.BUILD[b.type] || { name: b.type };
    $('iName').textContent = def.name;
    $('iIc').innerHTML = svg(symOf(b.type)); $('iIc').style.background = accent(b.type);
    let h = '';
    const machine = MACHINES.includes(b.type);
    if (isDock(b.type)) {
      h += `<p class="muted">${b.type === 'dock_truck' ? 'Laderampe für den LKW an der Landstraße.' : 'Hafen-Ladekran für das Containerschiff auf dem Fluss.'} Bringe die Waren des Auftrags per Band an einen Eingang.</p>`;
      h += `<div class="btns"><button class="btn go" type="button" data-a="orders">Aufträge ansehen</button></div>`;
    } else if (b.type === 'hq') {
      const ms = S.MILESTONES[world.ms];
      h += `<div class="sec"><h4>Stromnetz</h4><div class="row"><span class="g">Versorgung / Bedarf</span><b data-k="pow"></b></div></div>`;
      if (ms) h += `<div class="sec"><h4>Meilenstein ${world.ms}: ${esc(ms.name)}</h4>${needRows(ms, true)}</div>`;
      else h += `<div class="sec"><p class="muted">Alle Meilensteine geschafft! Verdiene weiter für deinen Rekord.</p></div>`;
      h += `<p class="muted">Das HQ nimmt alles an: Was der Meilenstein braucht, zählt dafür, der Rest wird zum halben Preis verkauft.</p>`;
      h += `<div class="btns">${world.msReady ? '<button class="btn go" type="button" data-a="claim">Abschließen</button>' : ''}<button class="btn" type="button" data-a="ms">Meilensteine</button></div>`;
    } else if (b.type === 'lift_top' || b.type === 'lift_down') {
      const cave = b.link, open = areaOpen(cave), ad = areaDef(cave);
      h += `<p class="muted">${b.type === 'lift_top' ? 'Höhleneingang zur ' + esc(areaName(cave)) + '. Was unten in den Aufzug läuft, kommt hier vorn heraus.' : 'Aufzug nach oben. Bringe Erz per Band an eine der vier Seiten.'}</p>`;
      if (open) {
        h += `<div class="sec"><h4>Wartet oben</h4><div class="row"><span class="g" data-k="lbuf"></span></div></div>`;
        h += `<div class="btns"><button class="btn go" type="button" data-a="travel">${b.type === 'lift_top' ? 'Hinunterfahren ↓' : 'Hinauffahren ↑'}</button></div>`;
      } else {
        const msOk = world.ms >= (ad.unlockMs || 0), mOk = world.money >= (ad.unlockCost || 0);
        h += `<div class="sec"><h4>Verschüttet</h4><div class="row"><span class="g">Meilenstein ${ad.unlockMs || 0}</span><b style="color:${msOk ? '#8fe28a' : '#ff8a80'}">${msOk ? '✓' : 'fehlt'}</b></div><div class="row"><span class="g">Kosten</span><b style="color:${mOk ? '#8fe28a' : '#ff8a80'}">$${fmt(ad.unlockCost || 0)}</b></div></div>`;
        h += `<div class="btns"><button class="btn go" type="button" data-a="open" ${msOk && mOk ? '' : 'disabled'}>Freischalten</button></div>`;
      }
    } else {
      h += `<div class="row"><span class="st" data-k="st"></span></div>`;
      if (isBelt(b.type)) {
        const cur = tierOf(b.type);
        h += `<p class="muted">Stufe ${['', 'I', 'II', 'III'][cur]} · Tempo ${({ 1: '0,6', 2: '1,2', 3: '2,4' })[cur]} Felder/s · trägt bis zu 3 Teile</p><div class="row"><span class="g">Auf dem Band</span><b data-k="items"></b></div>`;
        h += `<div class="sec"><h4>Stufe wechseln (Teile bleiben liegen)</h4><div class="btns ug">` + [1, 2, 3].filter((k) => k !== cur).map((k) => {
          const to = 'belt' + k, lock = !world.unlocked[to], u = upgradeCheck(b, k), rn = ['', 'I', 'II', 'III'][k];
          let lbl;
          if (lock) { const ms = unlockMs(to); lbl = `Stufe ${rn}<small>ab Meilenstein ${ms < 0 ? '?' : ms}</small>`; }
          else if (u.cost >= 0) lbl = `Auf Stufe ${rn}<small>+$${fmt(u.cost)} · ${({ 1: '0,6', 2: '1,2', 3: '2,4' })[k]} Felder/s</small>`;
          else lbl = `Auf Stufe ${rn}<small>$${fmt(-u.cost)} zurück</small>`;
          return `<button class="btn${k > cur && u.ok ? ' go' : ''}" type="button" data-ug="${k}" ${u.ok ? '' : 'disabled'}>${lbl}</button>`;
        }).join('') + `</div></div>`;
      }
      if (b.type === 'filter') h += filterHtml(b);
      if (b.type === 'splitter') h += `<p class="muted">Verteilt Teile reihum auf die freien Ausgänge (vorn, links, rechts).</p>`;
      if (b.type === 'merger') h += `<p class="muted">Nimmt reihum von den drei Eingängen und gibt vorn weiter.</p>`;
      if (isPump(b.type)) h += `<p class="muted">Pumpt ${sw(pumpFluid(b.type))}${iname(pumpFluid(b.type))} aus dem Boden · ${b.type === 'water_pump' ? '2' : '1'} pro Sekunde bei vollem Strom. Funktioniert überall auf Gras, viele nebeneinander sind kein Problem. Ausgang vorn: Rohr anschließen.</p>`;
      if (isPipe(b.type)) h += `<p class="muted">Rohre verbinden sich von selbst mit Nachbarrohren und Anschlüssen. Ein Rohrnetz führt immer nur eine Flüssigkeit.</p>`;
      if (b.type === 'tank') h += `<p class="muted">Speichert bis zu 400 Einheiten einer Flüssigkeit. Anschlüsse an allen Seiten.</p>`;
      if (b.type === 'refinery') h += `<p class="muted">Verarbeitet Rohöl aus dem Rohr (hinten) zu Kunststoff, Gummi oder Treibstoff (vorn aufs Band).</p>`;
      if (b.type === 'mixer') h += `<p class="muted">Mischt Teile vom Band (hinten) mit Wasser aus dem Rohr (Seite).</p>`;
      if (isDrill(b.type)) { const a = AR(); const u = a ? oreUnder(a, b.x, b.y, b.w, b.h) : { kind: 0, n: 0, total: 1 }; const o = b.ore || u.kind; const rate = b.rate != null ? b.rate : drillMax(b.type) * u.n / u.total; h += `<p class="muted">Fördert ${o ? sw(S.ORE[o]) + iname(S.ORE[o]) : '–'} · ${fmtR(rate * 60)} pro Minute bei vollem Strom (${u.n} von ${u.total} Feldern auf Erz)</p>`; }
      if (b.type === 'farm') h += `<p class="muted">Erntet ${sw('wheat')}Weizen · 15 pro Minute bei vollem Strom</p>`;
      if (b.type === 'sell') h += `<p class="muted">Verkauft alles, was hineinläuft, zum vollen Preis.</p>`;
      if (b.type === 'storage') h += `<p class="muted">Hält eine Sorte, bis zu 300 Stück, und gibt sie vorn weiter.</p>`;
      if (b.type === 'plant') h += `<p class="muted">Liefert 30 MW, solange es Kohle (1 je 5 s) oder Bio-Briketts (1 je 10 s) hat.</p>`;
      if (b.type === 'pole') h += `<p class="muted">Versorgt Maschinen im Umkreis von 6 Feldern und verbindet sich mit Masten bis 12 Felder entfernt.</p>`;
      if (def.power > 0) h += `<div class="row"><span class="g">Strombedarf</span><b>${def.power} MW</b></div>`;
      if (hasFluidPorts(b.type) && fn('fluidInfo')) h += `<div class="sec"><h4>${b.type === 'tank' ? 'Füllstand' : 'Rohrnetz'}</h4><div class="row"><span data-k="flsw"></span><span class="g" data-k="fln">leer</span><span class="pbar flu" style="max-width:120px"><i data-k="flb"></i></span><b data-k="flt">0</b></div></div>`;
      if (machine || b.type === 'plant' || b.type === 'storage' || isDrill(b.type) || b.type === 'farm') h += `<div class="sec"><h4>Puffer</h4><div data-k="buf"></div></div>`;
      if (b.type === 'plant') h += `<div class="row"><span class="g">Brennstoff</span><span class="pbar" style="max-width:150px"><i data-k="prog"></i></span></div>`;
      if (machine || isDrill(b.type) || b.type === 'farm') h += `<div class="row"><span class="g">Fortschritt</span><span class="pbar g" style="max-width:150px"><i data-k="prog"></i></span></div>`;
      if (machine) {
        const rs = S.recipesFor(world, b.type);
        h += `<div class="sec"><h4>Rezept</h4>` + (rs.length ? rs.map((rc) => `<button class="rc${b.recipe === rc.id ? ' on' : ''}" type="button" data-rc="${rc.id}"><span class="rn">${esc(rc.name)}</span><span class="rf">${recipeLine(rc)}</span></button>`).join('') : '<p class="muted">Noch keine Rezepte freigeschaltet.</p>');
        if (b.recipe) h += `<p class="muted">Rezeptwechsel leert die Puffer.</p>`;
        h += `</div>`;
      }
      if (!fixed(b.type)) {
        h += `<div class="btns"><button class="btn same" type="button" data-a="same" title="Pipette (P)">${svg(PIPE_SYM)}Gleiches bauen</button></div>`;
        h += `<div class="btns">${noRot(b.type) ? '' : '<button class="btn" type="button" data-a="rot">⟳ Drehen</button>'}<button class="btn red" type="button" data-a="del">Abreißen +$${fmt(def.cost || 0)}</button></div>`;
      }
    }
    $('iBody').innerHTML = h;
  }
  // Welche festen Items kann der Spieler schon herstellen oder abbauen?
  function knownItems() {
    const k = new Set();
    for (const id in S.RECIPES) if (world.unlocked[id]) { const o = S.RECIPES[id].out; if (o) k.add(o[0]); }
    for (const a of S.AREAS || []) if (a.kind === 'cave' && areaOpen(a.id) && S.ORE[a.ore]) k.add(S.ORE[a.ore]);
    if (world.unlocked.farm) k.add('wheat');
    const ss = world.stats || {};
    for (const g of [ss.made, ss.sold]) if (g) for (const it in g) if (g[it] > 0) k.add(it);
    return k;
  }
  function filterHtml(b) {
    const cur = b.filter || null, known = knownItems();
    const all = Object.keys(S.ITEMS).filter((it) => !isFluid(it));
    const list = all.filter((it) => known.has(it)).concat(all.filter((it) => !known.has(it)));
    let h = `<div class="sec"><h4>Filter</h4><p class="muted">Gewählte Teile gehen nur nach <b>vorn</b>, alle anderen reihum nach links und rechts.</p>`;
    h += `<div class="row"><span class="g">Aktuell</span><b>${cur ? sw(cur) + ' ' + iname(cur) : 'kein Filter (wie Splitter)'}</b></div>`;
    if (!fn('setFilter')) h += `<p class="muted">Filter-Auswahl ist gleich verfügbar.</p>`;
    h += `<div class="fgrid"><button class="fi none${cur ? '' : ' on'}" type="button" data-fi=""><i class="sw x0"></i><span>Kein Filter</span></button>`;
    h += list.map((it) => `<button class="fi${cur === it ? ' on' : ''}${known.has(it) ? '' : ' unk'}" type="button" data-fi="${it}">${sw(it)}<span>${iname(it)}</span></button>`).join('');
    return h + `</div></div>`;
  }
  function needRows(ms, live) {
    return Object.keys(ms.need || {}).map((it) => {
      const n = ms.need[it];
      return `<div class="row">${sw(it)}<span class="g">${iname(it)}</span><span class="pbar"><i data-need="${it}" data-n="${n}"></i></span><b data-needt="${it}">0/${n}</b></div>`;
    }).join('') || '<p class="muted">–</p>';
  }
  function fillNeeds(root) {
    root.querySelectorAll('[data-need]').forEach((el) => { const it = el.dataset.need, n = +el.dataset.n, v = Math.min(n, (world.msProg && world.msProg[it]) || 0); el.style.width = (v / n * 100) + '%'; });
    root.querySelectorAll('[data-needt]').forEach((el) => { const it = el.dataset.needt, i = el.previousElementSibling.firstElementChild; const n = +i.dataset.n; el.textContent = Math.min(n, Math.floor((world.msProg && world.msProg[it]) || 0)) + '/' + n; });
  }
  function liveInfo(b) {
    const body = $('iBody'), q = (k) => body.querySelector('[data-k="' + k + '"]');
    let el;
    if ((el = q('st'))) { const [c, t] = statusOf(b); el.className = 'st ' + c; el.textContent = t; }
    if ((el = q('items'))) el.textContent = (b.items ? b.items.length : 0) + '/3';
    if ((el = q('prog'))) el.style.width = Math.round((b.prog || 0) * 100) + '%';
    if ((el = q('pow'))) { const p = world.power || {}; el.textContent = 'Verbrauch ' + fmtR(p.demand || 0) + ' von ' + fmtR(p.supply || 0) + ' MW'; }
    if ((el = q('lbuf'))) { const t = b.type === 'lift_top' ? b : world.blds[b.pair]; const inb = (t && t.inb) || {}, ks = Object.keys(inb).filter((k) => inb[k] > 0), sum = ks.reduce((a, k) => a + inb[k], 0); el.innerHTML = sum ? ks.map((k) => `${sw(k)}${iname(k)} ${inb[k]}`).join(' · ') + ` <small class="muted">(${sum}/40)</small>` : 'nichts'; }
    if ((el = q('buf'))) {
      const rc = b.recipe && S.RECIPES[b.recipe];
      const rows = [];
      const inb = b.inb || {};
      if (rc) for (const [it, n] of rc.ins) rows.push([it, inb[it] || 0, isFluid(it) ? 4 * n : Math.max(4, 2 * n), 'rein']);
      else for (const it in inb) if (inb[it]) rows.push([it, inb[it], b.type === 'storage' ? 300 : b.type === 'plant' ? 10 : 0, 'rein']);
      if (b.outb && b.outb.item) rows.push([b.outb.item, b.outb.n, rc ? Math.max(10, 2 * rc.out[1]) : b.type === 'storage' ? 300 : 10, 'raus']);
      el.innerHTML = rows.length ? rows.map(([it, n, mx, d]) => `<div class="row">${sw(it)}<span class="g">${iname(it)} <small class="muted">${d}</small></span><b>${Math.floor(n)}${mx ? '/' + mx : ''}</b></div>`).join('') : '<p class="muted">leer</p>';
    }
    if ((el = q('flt'))) {
      const fi = fluidOf(b) || { fluid: null, amt: 0, cap: 0 };
      const f = fi.amt > 0.01 ? fi.fluid : null;
      el.textContent = fmtR(fi.amt || 0) + '/' + fmtR(fi.cap || 0);
      const bar = q('flb'); bar.style.width = (fi.cap ? Math.min(100, fi.amt / fi.cap * 100) : 0) + '%'; bar.style.background = f ? (f === 'oil' ? '#8a6a4a' : icol(f)) : '';
      const nm = q('fln'), t = f ? (S.ITEMS[f] || {}).name || iname(f) : 'leer';
      if (nm.textContent !== t) { nm.textContent = t; q('flsw').innerHTML = f ? sw(f) : ''; }
    }
    fillNeeds(body);
  }
  function infoClick(e) {
    const b = st.sel && world.blds[st.sel]; if (!b) return;
    const rc = e.target.closest('[data-rc]');
    if (rc) { const id = rc.dataset.rc; if (b.recipe !== id) { S.setRecipe(world, b.id, id); infoKey = ''; updateInfo(); } return; }
    const ug = e.target.closest('[data-ug]');
    if (ug) {
      const k = +ug.dataset.ug, u = upgradeCheck(b, k);
      if (!u.ok) { hint(u.why || 'Geht nicht', false, 1500); return; }
      const id = b.id, cx = b.x + 0.5, cy = b.y + 0.5;
      if (doUpgrade(id, k)) {
        floatText(cx, cy, u.cost >= 0 ? '−$' + fmt(u.cost) : '+$' + fmt(-u.cost));
        const nb = world.blds[id] || bAt(cx - 0.5, cy - 0.5);
        if (nb && nb.id !== st.sel) select(nb.id);
        toast('Band auf Stufe ' + ['', 'I', 'II', 'III'][k] + ' gesetzt');
      } else hint('Konnte nicht wechseln', false, 1500);
      infoKey = ''; updateInfo(); return;
    }
    const fi = e.target.closest('[data-fi]');
    if (fi) {
      if (!fn('setFilter')) { hint('Filter noch nicht verfügbar', false, 1500); return; }
      const it = fi.dataset.fi || null;
      if (S.setFilter(world, b.id, it)) { toast(it ? 'Filter: ' + ((S.ITEMS[it] || {}).name || it) + ' nach vorn' : 'Filter entfernt'); }
      infoKey = ''; updateInfo(); return;
    }
    const a = e.target.closest('[data-a]'); if (!a) return;
    const act = a.dataset.a;
    if (act === 'rot') { if (!S.rotate(world, b.id)) hint('Kein Platz zum Drehen', false, 1500); infoKey = ''; }
    else if (act === 'del') { const c = (S.BUILD[b.type] || {}).cost || 0; if (S.remove(world, b.id)) { select(null); floatText(b.x + b.w / 2, b.y + b.h / 2, '+$' + fmt(c)); } }
    else if (act === 'same') pipette(b);
    else if (act === 'ms') openMs();
    else if (act === 'orders') openOrders();
    else if (act === 'claim') claim();
    else if (act === 'travel') { travel(b.type === 'lift_top' ? b.link : 'top'); }
    else if (act === 'open') {
      if (S.openArea(world, b.link)) { infoKey = ''; renderAreaBar(); toast(areaName(b.link) + ' ist frei!'); try { R.fx('milestone', b.x + b.w / 2, b.y + b.h / 2, area); } catch (er) {} }
      else hint('Noch nicht möglich', false, 1500);
    }
  }

  // ---------- Meilensteine ----------
  function msFrac() {
    const ms = S.MILESTONES[world.ms]; if (!ms) return 1;
    let a = 0, t = 0;
    for (const it in ms.need || {}) { t += ms.need[it]; a += Math.min(ms.need[it], (world.msProg && world.msProg[it]) || 0); }
    return t ? a / t : 1;
  }
  function openMs() {
    const L = S.MILESTONES;
    let h = '';
    if (world.ms >= L.length) h += '<p class="note"><b>Großartig!</b> Du hast alle Meilensteine geschafft. Verdiene weiter für deinen Rekord.</p>';
    L.forEach((ms, i) => {
      if (i === 0) return;
      const done = i < world.ms, cur = i === world.ms;
      const cls = done ? 'done' : cur ? 'cur' : 'lock';
      const tag = done ? 'erledigt' : cur ? (world.msReady ? 'bereit!' : 'aktuell') : '🔒';
      h += `<div class="ms ${cls}"><h4>${i}. ${esc(ms.name)}<span class="tag">${tag}</span></h4>`;
      if (ms.desc) h += `<div class="d">${esc(ms.desc)}</div>`;
      if (cur) h += needRows(ms, true);
      else h += `<div class="d">Liefern: ${Object.keys(ms.need || {}).map((it) => sw(it) + ms.need[it] + '× ' + iname(it)).join(', ')}</div>`;
      h += `<div class="ul">Belohnung: <b>$${fmt(ms.reward || 0)}</b>${(ms.unlock || []).length ? ' · Neu: ' + ms.unlock.map((u) => esc(unlockName(u))).join(', ') : ''}${caveUnlocks(i)}</div>`;
      if (cur && world.msReady) h += '<button class="wide" type="button" data-claim>Abschließen</button>';
      h += '</div>';
    });
    $('msBody').innerHTML = h;
    fillNeeds($('msBody'));
    $('msModal').classList.remove('hidden');
  }
  function caveUnlocks(i) { const c = (S.AREAS || []).filter((a) => a.kind === 'cave' && a.unlockMs === i); return c.length ? ' · Höhle: ' + c.map((a) => esc(a.name)).join(', ') : ''; }
  function claim() {
    if (!world.msReady) return;
    const i = world.ms, ms = S.MILESTONES[i];
    if (!S.claimMilestone(world)) return;
    const h = hq(); const cx = h ? h.x + h.w / 2 : 0, cy = h ? h.y + h.h / 2 : 0;
    if (area === ((h && h.area) || 'top')) { try { R.fx('milestone', cx, cy, area); } catch (e) {} }
    try { if (window.Arcadia && Arcadia.xp) Arcadia.xp(Math.min(150, 20 + i * 15), 'Factory Flow'); } catch (e) {}
    toast('Meilenstein „' + ms.name + '“ geschafft! +$' + fmt(ms.reward || 0));
    menuVer = -1; infoKey = ''; renderAreaBar();
    if (!$('msModal').classList.contains('hidden')) openMs();
    save();
  }

  // ---------- Aufträge (LKW und Schiff) ----------
  const ORD = {
    truck: { name: 'LKW', title: 'LKW-Auftrag', arrive: 6, leave: 6, wait: 10, dock: 'dock_truck', a: 'LKW fährt vor', l: 'LKW fährt ab', w: 'Nächster LKW in' },
    ship: { name: 'Schiff', title: 'Schiffs-Auftrag', arrive: 12, leave: 12, wait: 25, dock: 'dock_ship', a: 'Schiff legt an', l: 'Schiff legt ab', w: 'Nächstes Schiff in' },
  };
  const orderOf = (src) => (world.orders && world.orders[src]) || null;
  const dockOf = (src) => world.list.find((b) => b.type === ORD[src].dock);
  function phaseDur(src, o) {
    if (o.dur > 0) return o.dur;
    if (o.T > 0) return o.T;
    const d = ORD[src][o.phase] || 0;
    return o.phase === 'wait' && o.skip ? d * 2 : d;
  }
  function orderFrac(o) {
    if (!o || !o.items) return 0;
    let a = 0, t = 0;
    for (const it in o.items) { t += o.items[it]; a += Math.min(o.items[it], (o.got && o.got[it]) || 0); }
    return t ? a / t : 0;
  }
  function phaseText(src, o) {
    const d = ORD[src];
    if (!o) return '';
    const left = Math.max(0, Math.ceil(phaseDur(src, o) - (o.t || 0)));
    switch (o.phase) {
      case 'arrive': return d.a + (left ? ' (' + left + ' s)' : '');
      case 'load': return 'Wird beladen';
      case 'leave': return d.l;
      case 'wait': return d.w + ' ' + left + ' s';
      case 'locked': { const ms = unlockMs('dock_ship'); return 'Hafen ab Meilenstein ' + (o.ms || (ms > 0 ? ms : 3)); }
      default: return '';
    }
  }
  // Steht am Dock ein Teil, das der Auftrag nicht (mehr) braucht?
  function dockBlock(src, o) {
    const b = dockOf(src); if (!b || !o || o.phase !== 'load') return null;
    let f; try { f = feedOf(b); } catch (e) { return null; }
    if (!f.stuck) return null;
    const need = ((o.items || {})[f.stuck] || 0) - ((o.got || {})[f.stuck] || 0);
    return need > 0 ? null : f.stuck;
  }
  let ordSeen = { truck: null, ship: null }, ordKey = '';
  function ordNo(o) { return o ? (o.no != null ? o.no : JSON.stringify(o.items || {})) : null; }
  function openOrders() {
    closeModals(); ordKey = ''; renderOrders(); $('ordModal').classList.remove('hidden');
    for (const src in ORD) { const o = orderOf(src); if (o && (o.phase === 'load' || o.phase === 'arrive')) ordSeen[src] = ordNo(o); }
    $('ordChip').classList.remove('new');
  }
  function renderOrders() {
    const body = $('ordBody');
    if (!world.orders) { body.innerHTML = '<p class="note">Aufträge kommen bald: LKW an der Landstraße und Containerschiffe auf dem Fluss.</p>'; return; }
    const key = Object.keys(ORD).map((src) => { const o = orderOf(src); return o ? o.phase + ':' + ordNo(o) + ':' + world.ms : '-'; }).join('|');
    if (key !== ordKey) {
      ordKey = key;
      body.innerHTML = '<p class="note">Liefere Waren per Band an die <b>LKW-Rampe</b> (Landstraße) oder den <b>Hafenkran</b> (Fluss). Fertige Aufträge zahlen deutlich mehr als der Verkauf.</p>' + Object.keys(ORD).map((src) => orderCard(src, orderOf(src))).join('');
    }
    fillOrders(body);
  }
  function orderCard(src, o) {
    const d = ORD[src];
    const ph = o ? o.phase : 'none';
    let h = `<div class="ord ${ph}" data-src="${src}"><div class="oh"><i class="oic">${svg(SYM[src])}</i><b>${d.title}</b><span class="tag" data-ph="${src}"></span></div>`;
    if (!o) return h + '<p class="muted">Noch kein Auftrag.</p></div>';
    if (ph === 'locked') return h + `<p class="muted">Der Hafen ist noch gesperrt. Schließe Meilensteine ab, dann legen hier Containerschiffe mit großen Aufträgen an.</p></div>`;
    const items = o.items || {}, ks = Object.keys(items);
    if (ph === 'wait' || !ks.length) return h + `<p class="muted">Gerade kein Auftrag – das nächste Fahrzeug ist unterwegs.</p></div>`;
    if (ph === 'arrive') h += `<p class="muted sm">Kommender Auftrag:</p>`;
    h += ks.map((it) => `<div class="row">${sw(it)}<span class="g">${iname(it)}</span><span class="pbar g"><i data-og="${src}:${it}"></i></span><b data-ogt="${src}:${it}">0/${items[it]}</b></div>`).join('');
    h += `<div class="row orw"><span class="g">Belohnung</span><b class="rew"><i class="coin"></i>$${fmt(o.reward || 0)}</b></div>`;
    h += `<p class="muted blk hidden" data-blk="${src}"></p>`;
    if (ph === 'load') h += `<div class="btns">${dockOf(src) ? `<button class="btn" type="button" data-show="${src}">${src === 'truck' ? 'Zur Rampe' : 'Zum Kran'}</button>` : ''}<button class="btn red" type="button" data-skip="${src}" ${fn('skipOrder') ? '' : 'disabled'}>Ablehnen</button></div>`;
    if (ph === 'leave') h += `<p class="muted sm">${o.skip ? 'Abgelehnt – fährt leer ab.' : 'Erledigt!'}</p>`;
    return h + '</div>';
  }
  function fillOrders(root) {
    for (const src in ORD) {
      const o = orderOf(src); if (!o) continue;
      const tg = root.querySelector('[data-ph="' + src + '"]'); if (tg) tg.textContent = phaseText(src, o);
      for (const it in o.items || {}) {
        const n = o.items[it], v = Math.min(n, Math.floor((o.got && o.got[it]) || 0));
        const bar = root.querySelector('[data-og="' + src + ':' + it + '"]'); if (bar) bar.style.width = (v / n * 100) + '%';
        const t = root.querySelector('[data-ogt="' + src + ':' + it + '"]'); if (t) t.textContent = v + '/' + n;
      }
      const bl = root.querySelector('[data-blk="' + src + '"]');
      if (bl) { const it = dockBlock(src, o); bl.classList.toggle('hidden', !it); if (it) bl.innerHTML = '⚠ Blockiert: ' + sw(it) + iname(it) + ' wird nicht gebraucht – vorher aussortieren (Filter).'; }
    }
  }
  function ordersClick(e) {
    const sk = e.target.closest('[data-skip]');
    if (sk) { const src = sk.dataset.skip; if (fn('skipOrder') && S.skipOrder(world, src)) { toast(ORD[src].name + '-Auftrag abgelehnt'); ordKey = ''; renderOrders(); } else hint('Ablehnen gerade nicht möglich', false, 1500); return; }
    const sh = e.target.closest('[data-show]');
    if (sh) { const b = dockOf(sh.dataset.show); if (!b) return; closeModals(); const go = () => { try { R.focus(b.x + b.w / 2, b.y + b.h / 2); } catch (er) {} }; if (area !== (b.area || 'top')) travel(b.area || 'top', go); else go(); }
  }
  function updateOrderChip() {
    const chip = $('ordChip');
    if (!world.orders) { chip.classList.add('hidden'); return; }
    chip.classList.remove('hidden');
    let isNew = false;
    for (const src in ORD) {
      const o = orderOf(src), bar = $(src === 'truck' ? 'oTb' : 'oSb'), seg = bar.parentElement.parentElement;
      const act = o && (o.phase === 'load' || o.phase === 'arrive');
      seg.classList.toggle('off', !act);
      bar.style.width = (o && o.phase === 'load' ? Math.round(orderFrac(o) * 100) : 0) + '%';
      if (o && o.phase === 'load' && ordSeen[src] !== ordNo(o)) isNew = true;
    }
    chip.classList.toggle('new', isNew && $('ordModal').classList.contains('hidden'));
    if (!$('ordModal').classList.contains('hidden')) { renderOrders(); for (const src in ORD) { const o = orderOf(src); if (o && o.phase === 'load') ordSeen[src] = ordNo(o); } }
  }

  // ---------- HUD ----------
  let shownMoney = null, moneyFlash = 0;
  function updateMoney(dt) {
    const m = world.money;
    if (shownMoney === null) shownMoney = m;
    if (Math.abs(m - shownMoney) >= 0.5) {
      const ch = $('moneyChip');
      ch.classList.toggle('up', m > shownMoney); ch.classList.toggle('down', m < shownMoney); moneyFlash = 0.5;
      shownMoney += (m - shownMoney) * Math.min(1, dt * 8);
      if (Math.abs(m - shownMoney) < 1) shownMoney = m;
    } else if (moneyFlash > 0 && (moneyFlash -= dt) <= 0) $('moneyChip').classList.remove('up', 'down');
    const t = fmt(shownMoney); if ($('money').textContent !== t) $('money').textContent = t;
  }
  let lastMsReady = null;
  function updateHud() {
    const p = world.power || { supply: 0, demand: 0, sat: 1 };
    $('pow').textContent = fmtR(p.demand || 0) + '/' + fmtR(p.supply || 0);
    $('powChip').classList.toggle('bad', (p.sat == null ? 1 : p.sat) < 0.999 && p.demand > 0);
    const ms = S.MILESTONES[world.ms];
    $('msNum').textContent = ms ? world.ms : '★';
    $('msName').textContent = ms ? (world.msReady ? 'Bereit: ' + ms.name : ms.name) : 'Alle geschafft!';
    $('msBar').style.width = Math.round(msFrac() * 100) + '%';
    $('msChip').classList.toggle('ready', !!world.msReady);
    if (lastMsReady !== world.msReady) { lastMsReady = world.msReady; infoKey = ''; }
    renderStrip();
    updateTools();
    updateOrderChip();
  }

  // ---------- Hinweise, Toast, schwebende Texte ----------
  let hintT = 0;
  function hint(txt, soft, ms) {
    const h = $('hint');
    if (!txt) { if (!hintT) h.classList.add('hidden'); return; }
    h.textContent = txt; h.classList.toggle('soft', !!soft); h.classList.remove('hidden');
    clearTimeout(hintT); hintT = 0;
    if (ms) hintT = setTimeout(() => { hintT = 0; h.classList.add('hidden'); }, ms);
  }
  let toastT = 0;
  function toast(txt) { const t = $('toast'); t.textContent = txt; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), Math.max(2600, String(txt).length * 60)); }
  let dlgNo = null;
  function dlgCancelled() { const f = dlgNo; dlgNo = null; if (f) f(); }
  function confirmDlg(txt, okTx, fn, onNo) {
    $('dlgBody').innerHTML = `<p class="note" style="font-size:16px;color:#fff7ec">${esc(txt)}</p><button class="wide danger" type="button" id="dOk">${esc(okTx)}</button><button class="wide sec" type="button" id="dNo">Abbrechen</button>`;
    closeModals(); $('dlg').classList.remove('hidden');
    dlgNo = onNo || null;
    $('dOk').onclick = () => { dlgNo = null; $('dlg').classList.add('hidden'); fn(); };
    $('dNo').onclick = () => { $('dlg').classList.add('hidden'); dlgCancelled(); };
  }
  const floats = [];
  function floatText(x, y, txt, cls) {
    if (floats.length > 40) { const f = floats.shift(); f.el.remove(); }
    const el = document.createElement('div'); el.className = 'fl' + (cls ? ' ' + cls : ''); el.textContent = txt;
    $('floats').appendChild(el);
    floats.push({ x, y, el, t: 0 });
  }
  function updateFloats(dt) {
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 1.6) { f.el.remove(); floats.splice(i, 1); continue; }
      let s; try { s = R.toScreen(f.x, f.y); } catch (e) { s = null; }
      if (!s || s.vis === false) { f.el.style.opacity = 0; continue; }
      f.el.style.transform = `translate(${Math.round(s.sx)}px, ${Math.round(s.sy - 30 - f.t * 40)}px) translateX(-50%)`;
      f.el.style.opacity = f.t < 1.1 ? 1 : 1 - (f.t - 1.1) / 0.5;
    }
  }
  // Verkäufe je Ort sammeln und gebündelt anzeigen
  const sellAcc = new Map();
  let sellFxT = 0;
  function flushSells(dt) {
    for (const [k, s] of sellAcc) {
      s.t += dt;
      if (s.t >= 0.7) { sellAcc.delete(k); if (s.money >= 1) floatText(s.x, s.y, '+$' + fmt(s.money)); }
    }
  }

  // ---------- Ereignisse der Sim ----------
  function handleEvents(dt) {
    sellFxT -= dt;
    const ev = world.events; if (!ev || !ev.length) return;
    for (const e of ev) {
      const here = !e.area || e.area === area;
      switch (e.t) {
        case 'sell': {
          if (!here) break;
          const k = Math.round(e.x) + ',' + Math.round(e.y);
          let s = sellAcc.get(k); if (!s) { s = { x: e.x, y: e.y, money: 0, t: 0 }; sellAcc.set(k, s); }
          s.money += e.money || 0;
          if (sellFxT <= 0) { sellFxT = 0.25; try { R.fx('sell', e.x, e.y, area); } catch (er) {} }
          break;
        }
        case 'place': case 'remove': if (here) { try { R.fx(e.t, e.x, e.y, area); } catch (er) {} } break;
        case 'ready': toast('Meilenstein erfüllt! Oben antippen zum Abschließen.'); break;
        case 'nopower': toast('Zu wenig Strom! Baue ein Kraftwerk oder reduziere den Verbrauch.'); if (here) { try { R.fx('nopower', e.x, e.y, area); } catch (er) {} } break;
        case 'open': renderAreaBar(); break;
        case 'deliver': break;
        case 'order': {
          const src = e.src === 'ship' ? 'ship' : 'truck', d = dockOf(src);
          const x = e.x != null ? e.x : d ? d.x + d.w / 2 : 0, y = e.y != null ? e.y : d ? d.y + d.h / 2 : 0;
          const there = (e.area || (d && d.area) || 'top') === area;
          toast(ORD[src].title + ' erledigt! +$' + fmt(e.money || 0));
          if (there) { floatText(x, y, '+$' + fmt(e.money || 0), 'oc'); try { R.fx('order', x, y, area); } catch (er) {} }
          try { if (window.Arcadia && Arcadia.xp) Arcadia.xp(src === 'ship' ? 25 : 8, 'Factory Flow'); } catch (er) {}
          ordKey = '';
          break;
        }
        case 'upgrade': if (here && e.x != null) { try { R.fx('place', e.x, e.y, area); } catch (er) {} } break;
        case 'refund': if (e.money > 0) hint('Gebäude, die nicht mehr passten, wurden abgebaut und mit $' + fmt(e.money) + ' erstattet.', false, 6000); break;
        default: break;
      }
    }
  }

  // Kurzer Hinweis beim ersten Bauen bestimmter Gebäude (einmal pro Gerät)
  const ONCE = {
    pipe: 'Rohre ziehst du wie Bänder. Sie verbinden sich von selbst – Drehen ist nicht nötig.',
    water_pump: 'Pumpen gehen überall auf Gras an der Oberfläche. Vorn ein Rohr anschließen.',
    oil_pump: 'Ölpumpen gehen überall auf Gras an der Oberfläche – gern mehrere nebeneinander.',
    tank: 'Ein Tank puffert eine Flüssigkeit. Ein Rohrnetz führt immer nur eine Sorte.',
    filter: 'Filter: nach dem Bauen antippen und ein Teil wählen. Das geht nur nach vorn, der Rest zur Seite.',
    belt2: 'Tipp: Ziehe Band II über vorhandene Bänder, um sie aufzuwerten – die Teile bleiben liegen.',
    belt3: 'Tipp: Ziehe Band III über vorhandene Bänder, um sie aufzuwerten – die Teile bleiben liegen.',
  };
  function onceHint(t) {
    if (!ONCE[t]) return;
    const seen = (lsGet('ff.once') || '').split(',');
    if (seen.includes(t)) return;
    seen.push(t); lsSet('ff.once', seen.filter(Boolean).join(','));
    toast(ONCE[t]);
  }

  // ---------- Tipps für Anfänger ----------
  let tipsOff = lsGet('ff.tips') === 'off', tipKey = '';
  function tipStep() {
    const L = world.list, has = (t, a) => L.some((b) => b.type === t && (!a || (b.area || 'top') === a));
    const made = (it) => (world.stats && world.stats.made && world.stats.made[it]) || 0;
    if (world.ms >= 2) return null;
    if (world.msReady) return [7, 'Meilenstein erfüllt! Tippe oben auf den Meilenstein und dann auf „Abschließen“.'];
    if (!['drill', 'drill1', 'drill2'].some((t) => has(t, 'c_iron'))) {
      if (area !== 'c_iron') return [1, 'Erz gibt es nur in Höhlen. Tippe links auf die Eisenhöhle (oder auf ihren Höhleneingang) und fahre hinunter.'];
      return [2, 'Wähle unten „Abbau“ → Bohrer und setze ihn auf ein rotbraunes Eisenerz-Feld. Je mehr Felder unter dem Bohrer Erz sind, desto schneller fördert er.'];
    }
    const lift = world.list.find((b) => b.type === 'lift_down' && b.link === 'c_iron');
    const liftTop = liftTopOf('c_iron');
    const upMoved = (liftTop && Object.keys(liftTop.inb || {}).some((k) => liftTop.inb[k] > 0)) || made('ingot_iron') || has('smelter');
    if (L.filter((b) => isBelt(b.type) && b.area === 'c_iron').length < 2 && !upMoved) {
      if (area !== 'c_iron') return [3, 'Fahre wieder in die Eisenhöhle und verbinde den Bohrer per Laufband mit dem Aufzug.'];
      return [3, 'Ziehe ein Laufband vom Ausgang des Bohrers (Pfeil vorn) bis an den Aufzug. Er nimmt an allen vier Seiten an.'];
    }
    if (!has('smelter', 'top')) {
      if (area !== 'top') return [4, 'Fahre mit dem Aufzug hinauf (Aufzug antippen → „Hinauffahren“). Dort kommt das Erz am Höhleneingang heraus.'];
      return [4, 'Baue nahe dem Höhleneingang eine Schmelze (Fertigung). Ihr Eingang ist hinten.'];
    }
    if (!made('ingot_iron')) {
      if (lift && !lift.sat && L.some((b) => isDrill(b.type) && !b.sat)) return [5, 'Der Bohrer hat keinen Strom: Baue Strommasten vom HQ bis zum Höhleneingang – der Aufzug leitet den Strom hinunter.'];
      return [5, 'Verbinde den Ausgang des Höhleneingangs per Band mit dem Eingang der Schmelze. Fehlt Strom, baue Strommasten (Strom).'];
    }
    const prog = world.msProg && world.msProg.ingot_iron;
    if (!prog) return [6, 'Die Schmelze macht Eisenbarren! Ziehe ein Band von ihrem Ausgang zum HQ – dort zählen die Barren für den Meilenstein.'];
    return [6, 'Sehr gut! Liefere weiter Barren ans HQ, bis der Meilenstein voll ist. Überschuss bringt Geld.'];
  }
  function updateTips(force) {
    if (tipsOff) { $('tips').classList.add('hidden'); return; }
    const s = tipStep();
    if (!s) { $('tips').classList.add('hidden'); return; }
    $('tips').classList.toggle('hidden', !!st.sel && innerWidth < 640);
    const key = s[0] + s[1];
    if (key === tipKey && !force) return;
    tipKey = key;
    $('tipStep').textContent = 'Schritt ' + s[0] + ' von 7';
    $('tipTx').textContent = s[1];
  }

  // ---------- Pipette: Gleiches bauen ----------
  const PIPE_SYM = P('M19.5 2.5a2.1 2.1 0 0 1 3 3L19 9l1 1-1.5 1.5-1-1-7.5 7.5c-.6.6-1.3.9-2 1l-2.5.4L4 20l-1-1 .6-1.5.4-2.5c.1-.7.4-1.4 1-2L12.5 5.5l-1-1L13 3l1 1z');
  function pipette(b) {
    if (!b) { hint('Kein Gebäude unter dem Zeiger', false, 1500); return false; }
    const def = S.BUILD[b.type];
    if (!def || fixed(b.type) || !def.cat) { hint('Feste Anlagen kann man nicht nachbauen', false, 1600); return false; }
    if (!world.unlocked[b.type]) { const i = unlockMs(b.type); hint(bName(b.type) + ' ist erst ab Meilenstein ' + (i < 0 ? '?' : i) + ' frei', false, 1800); return false; }
    enterBuild(b.type);
    if (!noRot(b.type)) st.rot = ((b.r | 0) % 4 + 4) % 4;
    const rc = b.recipe && S.RECIPES[b.recipe] ? b.recipe : null;
    const fi = b.type === 'filter' && b.filter ? b.filter : null;
    st.pipe = { type: b.type, recipe: rc, filter: fi };
    if (isLine(b.type) && st.path && st.path.s.x === st.path.e.x && st.path.s.y === st.path.e.y) st.path = null;
    preview();
    let txt = 'Gleiches bauen: ' + bName(b.type);
    if (rc) txt += ' · Rezept ' + S.RECIPES[rc].name;
    if (fi) txt += ' · Filter ' + ((S.ITEMS[fi] || {}).name || fi);
    toast(txt);
    return true;
  }
  function pipetteAtPointer() {
    let b = null;
    if (!touchy()) { const c = R.pick(ptrX, ptrY); if (c && c.inside !== false) b = bAt(c.x, c.y); }
    if (!b && st.sel) b = world.blds[st.sel];
    pipette(b);
  }
  // Nach dem Bauen Rezept/Filter des Vorbilds übernehmen
  function applyPipe(nb) {
    const pp = st.pipe;
    if (!pp || !nb || nb.type !== pp.type) return;
    try {
      if (pp.recipe && nb.recipe !== pp.recipe && world.unlocked[pp.recipe] !== false) S.setRecipe(world, nb.id, pp.recipe);
      if (pp.filter && fn('setFilter')) S.setFilter(world, nb.id, pp.filter);
    } catch (e) {}
  }

  // ---------- Mehrfach-Abriss (Rechteck ziehen) ----------
  function updateRect(a, b) {
    const ar = AR(), W = ar ? ar.W : 96, H = ar ? ar.H : 96;
    const x0 = Math.max(0, Math.min(a.x, b.x)), x1 = Math.min(W - 1, Math.max(a.x, b.x));
    const y0 = Math.max(0, Math.min(a.y, b.y)), y1 = Math.min(H - 1, Math.max(a.y, b.y));
    const old = st.rectSel;
    if (old && old.x0 === x0 && old.x1 === x1 && old.y0 === y0 && old.y1 === y1 && old.ver === world.ver) return;
    const ids = [];
    let cost = 0;
    for (const bd of world.list) {
      if ((bd.area || 'top') !== area || fixed(bd.type)) continue;
      if (bd.x > x1 || bd.x + bd.w - 1 < x0 || bd.y > y1 || bd.y + bd.h - 1 < y0) continue;
      ids.push(bd.id); cost += (S.BUILD[bd.type] || {}).cost || 0;
    }
    st.rectSel = { x0, x1, y0, y1, ids, cost, ver: world.ver };
    hoverHL(null);
    const key = ids.join(',');
    if (!old || old.key !== key) {
      const gl = [];
      for (let i = 0; i < ids.length && gl.length < 400; i++) { const bd = world.blds[ids[i]]; gl.push({ type: bd.type, x: bd.x, y: bd.y, r: bd.r || 0, shape: bd.shape, mask: bd.mask, ok: false }); }
      if (gl.length) R.setGhost(gl); else R.clearGhost();
    }
    st.rectSel.key = key;
    const tag = $('costTag');
    tag.textContent = ids.length ? ids.length + ' Gebäude · +$' + fmt(cost) : 'Keine Gebäude';
    tag.classList.toggle('no', !ids.length);
    tag.classList.add('rm');
    tag.classList.remove('hidden');
    drawRect();
  }
  function placeRectTag() {
    const tag = $('costTag');
    tag.style.left = Math.min(innerWidth - 150, Math.max(0, ptrX)) + 'px';
    tag.style.top = Math.max(60, ptrY - (touchy() ? 40 : 0)) + 'px';
  }
  function drawRect() {
    const r = st.rectSel; if (!r) return;
    const pts = [[r.x0, r.y0], [r.x1 + 1, r.y0], [r.x1 + 1, r.y1 + 1], [r.x0, r.y1 + 1]].map(([x, y]) => { try { const s = R.toScreen(x, y, 0.05); return Math.round(s.sx) + ',' + Math.round(s.sy); } catch (e) { return '0,0'; } }).join(' ');
    $('selPoly').setAttribute('points', pts);
    $('selRect').classList.remove('hidden');
  }
  function clearRect() {
    st.rectSel = null;
    try { R.clearGhost(); } catch (e) {}
    $('selRect').classList.add('hidden');
    const tag = $('costTag'); tag.classList.add('hidden'); tag.classList.remove('rm', 'no');
  }
  function finishRect() {
    const sel = st.rectSel;
    if (!sel || !sel.ids.length) { clearRect(); hint('Keine abreißbaren Gebäude im Bereich', false, 1600); return; }
    $('costTag').classList.add('hidden');
    const n = sel.ids.length;
    confirmDlg(n + ' Gebäude abreißen (+$' + fmt(sel.cost) + ')?', n === 1 ? '1 Gebäude abreißen' : n + ' Gebäude abreißen', () => {
      const m0 = world.money;
      let k = 0;
      for (const id of sel.ids) { const bd = world.blds[id]; if (bd && !fixed(bd.type) && S.remove(world, id)) k++; }
      const got = world.money - m0;
      clearRect();
      if (k) { floatText((sel.x0 + sel.x1 + 1) / 2, (sel.y0 + sel.y1 + 1) / 2, '+$' + fmt(got)); toast(k + (k === 1 ? ' Gebäude' : ' Gebäude') + ' abgerissen · +$' + fmt(got)); }
      if (st.sel && !world.blds[st.sel]) select(null);
    }, () => clearRect());
  }

  // ---------- Statistik ----------
  const earnHist = [];
  function sampleEarn() {
    if (!world) return;
    const t = world.time || 0;
    if (earnHist.length && t < earnHist[earnHist.length - 1][0]) earnHist.length = 0;
    earnHist.push([t, world.earned || 0]);
    while (earnHist.length > 2 && t - earnHist[0][0] > 60) earnHist.shift();
  }
  function earnRate() {
    if (earnHist.length < 2) return null;
    const a = earnHist[0], b = earnHist[earnHist.length - 1], span = b[0] - a[0];
    return span >= 5 ? (b[1] - a[1]) / span * 60 : null;
  }
  const fmtT = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? h + ' h ' + m + ' min' : m + ' min ' + (s % 60) + ' s'; };
  const fmtRate = (v) => (!v ? '–' : v >= 100 ? fmt(v) : fmtR(v));
  function statsOpen() { return !$('statModal').classList.contains('hidden'); }
  function openStats() { closeModals(); renderStats(); $('statModal').classList.remove('hidden'); $('statBtn').classList.add('on'); $('statBody').scrollTop = 0; }
  function toggleStats() { if (statsOpen()) { $('statModal').classList.add('hidden'); $('statBtn').classList.remove('on'); } else openStats(); }
  function renderStats() {
    const body = $('statBody'), sc = body.scrollTop;
    let rates = null;
    if (fn('stats')) { try { rates = S.stats(world) || null; } catch (e) { rates = null; } }
    const tot = world.stats || {}, made = tot.made || {}, sold = tot.sold || {};
    const p = world.power || { supply: 0, demand: 0, sat: 1 };
    const er = earnRate();
    let h = '<div class="kpis">';
    h += `<div class="kpi"><small>Gesamtverdienst</small><b class="gold"><i class="coin"></i>$${fmt(world.earned || 0)}</b><span>${er == null ? 'zählt für die Rangliste' : (er >= 0 ? '+' : '−') + '$' + fmt(Math.abs(er)) + ' pro Minute'}</span></div>`;
    h += `<div class="kpi"><small>Geld</small><b><i class="coin"></i>$${fmt(world.money)}</b><span>Spielzeit ${fmtT(world.time)}</span></div>`;
    const satP = Math.round((p.sat == null ? 1 : p.sat) * 100), low = p.demand > 0 && satP < 100;
    h += `<div class="kpi wide2${low ? ' bad' : ''}"><small>Stromnetz (HQ)</small><b>${fmtR(p.supply || 0)} <em>MW Versorgung</em> · ${fmtR(p.demand || 0)} <em>MW Bedarf</em></b><span class="pbar${low ? ' r' : ' g'}"><i style="width:${p.supply ? Math.min(100, (p.demand || 0) / p.supply * 100) : 0}%"></i></span><span>${low ? '⚠ Nur ' + satP + ' % Strom – Maschinen laufen langsamer' : p.supply ? 'Auslastung ' + Math.round((p.demand || 0) / p.supply * 100) + ' %' : 'Kein Strom'}</span></div>`;
    h += '</div>';
    // Items
    const ids = Object.keys(S.ITEMS);
    for (const g of [made, sold].concat(rates ? [rates.made, rates.used, rates.sold] : [])) if (g) for (const it in g) if (!ids.includes(it)) ids.push(it);
    const R3 = (g, it) => (g && g[it]) || 0;
    const rows = ids.filter((it) => R3(made, it) || R3(sold, it) || (rates && (R3(rates.made, it) || R3(rates.used, it) || R3(rates.sold, it))));
    h += `<h3>Waren${rates ? ' <small>pro Minute (letzte 60 s)</small>' : ''}</h3>`;
    if (!rows.length) h += '<p class="note">Noch nichts hergestellt. Baue Bohrer und Maschinen – hier siehst du dann, was pro Minute entsteht.</p>';
    else {
      h += '<div class="stab">';
      if (rates) h += '<div class="sr hd"><span>Ware</span><span>Prod.</span><span>Verbr.</span><span>Verkauf</span></div>';
      else h += '<div class="sr hd two"><span>Ware</span><span>Hergestellt</span><span>Verkauft</span></div>';
      for (const it of rows) {
        const nm = `<span class="sn">${sw(it)}<span><b>${iname(it)}</b>${rates ? `<small>gesamt ${fmt(R3(made, it))} hergestellt · ${fmt(R3(sold, it))} verkauft</small>` : ''}</span></span>`;
        if (rates) {
          const mk = R3(rates.made, it), us = R3(rates.used, it), so = R3(rates.sold, it);
          const short = us > mk * 1.02 + 0.05;
          h += `<div class="sr">${nm}<span class="v pr${mk ? '' : ' z'}">${fmtRate(mk)}</span><span class="v us${short ? ' bad' : us ? '' : ' z'}"${short ? ' title="Mehr Verbrauch als Produktion"' : ''}>${fmtRate(us)}</span><span class="v so${so ? '' : ' z'}">${fmtRate(so)}</span></div>`;
        } else h += `<div class="sr two">${nm}<span class="v pr">${fmt(R3(made, it))}</span><span class="v so">${fmt(R3(sold, it))}</span></div>`;
      }
      h += '</div>';
      if (!rates) h += '<p class="note">Werte pro Minute folgen mit dem nächsten Update – bis dahin die Gesamtzahlen.</p>';
      else h += '<p class="note">Rot = es wird mehr verbraucht als hergestellt.</p>';
    }
    // Gebäude
    const cnt = {}, act = {};
    for (const b of world.list) { cnt[b.type] = (cnt[b.type] || 0) + 1; if (b.on) act[b.type] = (act[b.type] || 0) + 1; }
    const groups = CATS.map((c) => ({ name: c.name, types: Object.keys(S.BUILD).filter((t) => S.BUILD[t].cat === c.id && cnt[t]) }));
    groups.push({ name: 'Feste Anlagen', types: Object.keys(S.BUILD).filter((t) => !S.BUILD[t].cat && cnt[t]) });
    h += `<h3>Gebäude <small>${world.list.length} insgesamt</small></h3>`;
    for (const g of groups) {
      if (!g.types.length) continue;
      const sum = g.types.reduce((a, t) => a + cnt[t], 0);
      h += `<div class="sgrp"><h4>${esc(g.name)} <span>${sum}</span></h4><div class="sbl">`;
      h += g.types.map((t) => {
        const d = S.BUILD[t], on = (d.power > 0 || t === 'plant' || isPump(t)) ? `<small>${act[t] || 0} laufen</small>` : '';
        return `<div class="sb"><i class="iic" style="background:${accent(t)}">${svg(symOf(t))}</i><span><b>${esc(d.name)}</b>${on}</span><em>${cnt[t]}</em></div>`;
      }).join('');
      h += '</div></div>';
    }
    body.innerHTML = h;
    body.scrollTop = sc;
  }

  // ---------- Eingaben ----------
  const ptrs = new Map();
  let one = null;     // Ein-Zeiger-Geste
  let two = null;     // Zwei-Finger-Geste
  const TH = 8;
  function bindInput() {
    const cv = $('cv');
    document.addEventListener('pointerdown', (e) => { lastPtr = e.pointerType || 'mouse'; }, true);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); if (one && one.rect) clearRect(); one = null; if (ptrs.size < 2) two = null; });
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !ptrs.size) { hoverHL(null); if (st.mode === 'build' && !st.drag) { st.anchor = null; preview(); } } });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY; R.zoomBy(Math.exp(Math.max(-200, Math.min(200, d)) * 0.0015)); }, { passive: false });
    addEventListener('keydown', onKey);
    addEventListener('keyup', (e) => { keys.delete(e.code); });
    addEventListener('blur', () => keys.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    addEventListener('pagehide', save);
  }
  function onDown(e) {
    $('cv').setPointerCapture && $('cv').setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    ptrX = e.clientX; ptrY = e.clientY;
    if (ptrs.size === 2) {
      // Zwei Finger: laufende Aktion abbrechen
      if (one && one.belt) { st.path = one.prevPath; preview(); }
      if (one && one.rect) clearRect();
      one = null; st.drag = null;
      const [a, b] = [...ptrs.values()];
      two = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
      return;
    }
    if (ptrs.size > 2) return;
    const touch = e.pointerType !== 'mouse';
    one = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, btn: e.button, touch, pan: false, belt: false };
    if (!touch && (e.button === 1 || e.button === 2)) { one.pan = true; return; }
    if (st.mode === 'remove') { one.rect = true; one.c0 = R.pick(e.clientX, e.clientY); return; }
    if (st.mode === 'build') {
      const c = R.pick(e.clientX, e.clientY);
      if (isLine(st.type)) { one.belt = true; one.prevPath = st.path; if (c) { st.path = { s: { x: c.x, y: c.y }, e: { x: c.x, y: c.y } }; st.drag = true; st.anchor = c; preview(); } }
      else if (touch) { one.ghost = true; if (c) { st.anchor = c; preview(); } }
    }
  }
  function onMove(e) {
    ptrX = e.clientX; ptrY = e.clientY;
    const p = ptrs.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (two && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      R.panBy(mx - two.mx, my - two.my);
      if (two.d > 10 && d > 10) R.zoomBy(two.d / d);
      let da = ang - two.ang; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
      if (Math.abs(da) < 0.5) R.rotateBy(da);
      Object.assign(two, { mx, my, d, ang });
      return;
    }
    if (!one || one.id !== e.pointerId) {
      // Maus ohne gedrückte Taste: Vorschau/Hover
      if (e.pointerType === 'mouse' && !ptrs.size) hoverMouse(e);
      return;
    }
    if (!one.moved && Math.hypot(e.clientX - one.sx, e.clientY - one.sy) > TH) one.moved = true;
    if (one.rect) {
      const c = R.pick(e.clientX, e.clientY);
      if (c && !one.c0) one.c0 = c;
      if (one.moved && c && one.c0) updateRect(one.c0, c);
      if (st.rectSel) placeRectTag();
      one.lx = e.clientX; one.ly = e.clientY;
      return;
    }
    if (one.belt) {
      const c = R.pick(e.clientX, e.clientY);
      if (c && st.path && (c.x !== st.path.e.x || c.y !== st.path.e.y)) { st.path.e = { x: c.x, y: c.y }; preview(); }
      else if (!one.touch) placeTag();
    } else if (one.ghost) {
      const c = R.pick(e.clientX, e.clientY);
      if (c) { st.anchor = c; preview(); }
    } else if (one.moved) {
      R.panBy(e.clientX - one.lx, e.clientY - one.ly);
      one.pan = true;
    }
    one.lx = e.clientX; one.ly = e.clientY;
  }
  function hoverMouse(e) {
    const c = R.pick(e.clientX, e.clientY);
    if (st.mode === 'build') {
      if (!c) return;
      if (!st.anchor || c.x !== st.anchor.x || c.y !== st.anchor.y || Math.abs(c.wx - st.anchor.wx) > 0.5 || Math.abs(c.wz - st.anchor.wz) > 0.5) { st.anchor = c; preview(); }
      else placeTag();
      return;
    }
    const b = c && c.inside !== false ? bAt(c.x, c.y) : null;
    const id = b && !(st.mode === 'remove' && fixed(b.type)) ? b.id : null;
    hoverHL(id);
    $('cv').style.cursor = id ? 'pointer' : '';
  }
  function onUp(e) {
    const had = ptrs.has(e.pointerId);
    ptrs.delete(e.pointerId);
    if (two) { if (ptrs.size < 2) two = null; one = null; return; }
    if (!had || !one || one.id !== e.pointerId) return;
    const g = one; one = null;
    if (!g.touch && g.btn === 2 && !g.moved) { if (st.mode !== 'select') cancel(); else select(null); return; }
    if (g.pan && g.moved) return;
    if (g.rect && g.moved) { if (st.rectSel) finishRect(); return; }
    if (g.belt) {
      st.drag = null;
      if (!g.touch) confirmBuild();
      else preview();
      return;
    }
    if (g.ghost) return;
    if (g.moved) return;
    tap(e.clientX, e.clientY, g.touch);
  }
  function tap(x, y, touch) {
    const c = R.pick(x, y);
    if (c && c.inside === false && st.mode !== 'build') { if (st.mode === 'select') select(null); return; }
    if (st.mode === 'build') {
      if (!c) return;
      st.anchor = c;
      if (touch) preview(); else { preview(); confirmBuild(); }
      return;
    }
    const b = c ? bAt(c.x, c.y) : null;
    if (b && isDock(b.type) && st.mode === 'select') { select(null); openOrders(); return; }
    if (st.mode === 'remove') {
      if (!b) return;
      if (fixed(b.type)) { hint('Kann nicht abgerissen werden', false, 1500); return; }
      const cost = (S.BUILD[b.type] || {}).cost || 0;
      if (S.remove(world, b.id)) { floatText(b.x + b.w / 2, b.y + b.h / 2, '+$' + fmt(cost)); hoverHL(null); }
      return;
    }
    select(b ? b.id : null);
  }
  const keys = new Set();
  function onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE'].includes(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); return; }
    if (e.repeat) return;
    if (k === 'r') rotateAction();
    else if (k === 't') toggleStats();
    else if (k === 'p') pipetteAtPointer();
    else if (k === 'x') {
      const b = st.sel && world.blds[st.sel];
      if (st.mode === 'select' && b && !fixed(b.type)) { const c = (S.BUILD[b.type] || {}).cost || 0; if (S.remove(world, b.id)) { floatText(b.x + b.w / 2, b.y + b.h / 2, '+$' + fmt(c)); select(null); } }
      else setMode(st.mode === 'remove' ? 'select' : 'remove');
    } else if (k === 'escape') escape();
    else if (/^[1-9]$/.test(k) && CATS[+k - 1]) openCat(CATS[+k - 1].id, true);
  }
  function keyCam(dt) {
    if (!keys.size || traveling) return;
    const v = 520 * dt;
    let dx = 0, dy = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy += v;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy -= v;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx += v;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx -= v;
    if (dx || dy) R.panBy(dx, dy);
    if (keys.has('KeyQ')) R.rotateBy(1.6 * dt);
    if (keys.has('KeyE')) R.rotateBy(-1.6 * dt);
  }

  // ---------- Spielschleife ----------
  let last = 0, acc = 0, hudT = 0, statT = 0, tipT = 0, recT = 0, errShown = false, lastVer = -1;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
    try {
      keyCam(dt);
      acc += dt; let n = 0;
      while (acc >= 0.05 && n < 10) { S.tick(world, 0.05); acc -= 0.05; n++; }
      if (n >= 10) acc = 0;
      R.frame(dt);
      handleEvents(dt);
      world.events.length = 0;
      flushSells(dt);
      updateFloats(dt);
      updateMoney(dt);
      if (world.ver !== lastVer) { lastVer = world.ver; if (st.mode === 'build') preview(); }
      if ((hudT -= dt) <= 0) { hudT = 0.3; updateHud(); updateInfo(); if (st.mode === 'build' && curPlan) updateMB(); }
      if ((statT -= dt) <= 0) { statT = 1; sampleEarn(); if (statsOpen()) renderStats(); $('statBtn').classList.toggle('on', statsOpen()); }
      if (st.rectSel) drawRect();
      if ((tipT -= dt) <= 0) { tipT = 1; updateTips(); }
      if ((recT -= dt) <= 0) { recT = 5; record(); }
      if (now - lastSave > 20000) save();
    } catch (err) {
      if (!errShown) { errShown = true; console.error('Factory Flow:', err); }
    }
  }

  // ---------- Debug ----------
  function setupDebug() {
    window.__ff = {
      get world() { return world; },
      get area() { return area; },
      FFSim: S, FFRender: R,
      give(m) { world.money += m || 10000; },
      unlockAll() {
        for (const id in S.BUILD) world.unlocked[id] = true;
        for (const id in S.RECIPES) world.unlocked[id] = true;
        if (world.areas) for (const id in world.areas) world.areas[id].open = true;
        world.ver++; menuVer = -1; renderAreaBar();
      },
      save, load() { const s = loadSave(); if (s) { world = s.world; area = s.area || 'top'; R.setWorld(world); if (R.setArea) R.setArea(area); if (s.cam) R.setCam(s.cam); select(null); cancel(); renderAreaBar(); menuVer = -1; } return !!s; },
      tick(n) { for (let i = 0; i < (n || 1); i++) S.tick(world, 0.05); },
      travel: (id, cb) => travel(id, cb),
      state() { return { mode: st.mode, type: st.type, rot: st.rot, sel: st.sel, area, path: st.path, plan: curPlan, money: world.money, ms: world.ms, msReady: world.msReady, earned: world.earned, blds: world.list.length }; },
      enterBuild, cancel, select, claim, tipStep, openOrders, plan: () => plan(), confirmBuild,
      openStats, toggleStats, pipette: (id) => pipette(world.blds[id]), setMode,
      rectSel: () => st.rectSel, pipe: () => st.pipe,
    };
  }

  start();
})();
