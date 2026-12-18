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
  const fixed = (t) => !!(S.BUILD[t] && S.BUILD[t].fixed) || t === 'hq' || t === 'lift_top' || t === 'lift_down';
  const bAt = (x, y) => { try { return S.at(world, area, x, y); } catch (e) { return null; } };
  const liftTopOf = (cave) => world.list.find((b) => b.type === 'lift_top' && b.link === cave);
  const hq = () => world.list.find((b) => b.type === 'hq');
  function focusHQ() { const h = hq(); if (h && area === (h.area || 'top')) { try { R.focus(h.x + h.w / 2, h.y + h.h / 2); } catch (e) {} } else focusLift(); }
  function focusLift() { const a = AR(); if (a && a.lift) { try { R.focus(a.lift.x + 1.5, a.lift.y + 1.5); } catch (e) {} } }
  const bName = (t) => (S.BUILD[t] ? S.BUILD[t].name : t);
  const unlockName = (id) => (S.BUILD[id] ? S.BUILD[id].name : S.RECIPES[id] ? 'Rezept ' + S.RECIPES[id].name : id);
  function unlockMs(id) { for (let i = 0; i < S.MILESTONES.length; i++) if ((S.MILESTONES[i].unlock || []).includes(id)) return i; return -1; }
  const accent = (t) => (M.ICON && M.ICON[t]) || ({ logistik: '#e0a030', abbau: '#c0703a', fertigung: '#4f8fd0', strom: '#e0c030', handel: '#4caf50' })[(S.BUILD[t] || {}).cat] || '#8a7a6a';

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
  };
  const symOf = (t) => SYM[isBelt(t) ? 'belt' : t.startsWith('lift') ? 'lift' : t] || P('M4 4h16v16H4z');
  const svg = (inner) => `<svg viewBox="0 0 24 24">${inner}</svg>`;
  const CATS = [
    { id: 'logistik', name: 'Logistik', s: SYM.belt }, { id: 'abbau', name: 'Abbau', s: SYM.drill }, { id: 'fertigung', name: 'Fertigung', s: SYM.assembler },
    { id: 'strom', name: 'Strom', s: P('M13 2 4 14h6l-1 8 9-12h-6z') }, { id: 'handel', name: 'Handel', s: P('M3 6h18l-2 9H6zM7 18a2 2 0 1 0 0.01 0zM17 18a2 2 0 1 0 0.01 0z') },
  ];

  // ---------- Zustand der Bedienung ----------
  const st = { mode: 'select', type: null, rot: 0, sel: null, hover: null, cat: lsGet('ff.cat') || 'abbau', anchor: null, path: null, drag: null };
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
    $('areaChip').onclick = () => openAreas();
    $('menuBtn').onclick = () => openMenu();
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
    document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) m.classList.add('hidden'); }));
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
    st.mode = m; st.path = null; st.drag = null;
    if (m !== 'build') { st.type = null; R.clearGhost(); R.showRange(0, 0, null); $('costTag').classList.add('hidden'); hint(null); }
    if (m !== 'select') select(null);
    if (m === 'remove') hint('Gebäude antippen zum Abreißen', true, 2500);
    hoverHL(null);
    if (typeof R.grid === 'function') R.grid(m === 'build');
    updateTools(); markTiles(); updateMB();
  }
  function enterBuild(type) {
    setMode('build'); st.type = type;
    if (S.BUILD[type].cat && st.cat !== S.BUILD[type].cat) openCat(S.BUILD[type].cat, false);
    st.anchor = null;
    if (touchy()) { const c = R.pick(innerWidth / 2, innerHeight * 0.45); if (c) { st.anchor = c; if (isBelt(type)) st.path = { s: { x: c.x, y: c.y }, e: { x: c.x, y: c.y } }; } }
    markTiles(); updateTools(); preview();
  }
  function cancel() { setMode('select'); }
  function escape() {
    if (document.querySelector('.modal:not(.hidden)')) { closeModals(); return; }
    if (st.mode !== 'select') { cancel(); return; }
    if (st.sel) select(null);
  }
  function openMenu() { closeModals(); $('menuModal').classList.remove('hidden'); }
  function closeModals() { document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden')); }
  function updateTools() {
    $('tSel').classList.toggle('on', st.mode === 'select');
    $('tDel').classList.toggle('on', st.mode === 'remove');
    const selB = st.sel && world.blds[st.sel];
    $('tRot').disabled = !(st.mode === 'build' || (selB && !fixed(selB.type)));
    $('tEsc').disabled = st.mode === 'select' && !st.sel;
  }
  function rotateAction() {
    if (st.mode === 'build') { st.rot = (st.rot + 1) % 4; preview(); return; }
    const b = st.sel && world.blds[st.sel];
    if (b && !fixed(b.type)) { if (!S.rotate(world, b.id)) hint('Kein Platz zum Drehen', false, 1500); infoKey = ''; }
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
  // Plan: Liste von { type, x, y, r, ok, why, cost, replace }
  function plan() {
    const t = st.type; if (!t) return null;
    const cost = S.BUILD[t].cost;
    if (isBelt(t)) {
      let segs;
      if (st.path) segs = beltPath(st.path.s, st.path.e);
      else if (st.anchor) segs = [{ x: st.anchor.x, y: st.anchor.y, r: st.rot }];
      else return null;
      return segs.map((g, i) => {
        const res = S.canPlace(world, area, t, g.x, g.y, g.r);
        const o = { type: t, x: g.x, y: g.y, r: g.r, shape: g.shape, ok: res.ok || res.why === 'Zu teuer', why: res.why, cost, replace: null };
        if (!res.ok && res.why === 'Kein Platz') {
          const b = bAt(g.x, g.y);
          // vorhandenes Band: gleiche Richtung + Sorte überspringen, Ausbau oder Startfeld ersetzen
          if (b && isBelt(b.type)) {
            if (b.type === t && b.r === g.r) { o.ok = true; o.skip = true; o.cost = 0; }
            else if (b.r === g.r || i === 0 || i === segs.length - 1) { o.ok = true; o.replace = b.id; o.cost = cost - S.BUILD[b.type].cost; }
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
    R.setGhost(curPlan.filter((p) => !p.skip).map((p) => ({ type: p.type, x: p.x, y: p.y, r: p.r, shape: p.shape, ok: p.ok && afford })));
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
    if (isBelt(t)) { const n = curPlan.filter((p) => !p.skip).length; txt = n + (n === 1 ? ' Band' : ' Bänder') + ' · $' + fmt(total); }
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
      if (p.replace) { const old = world.blds[p.replace]; if (old && S.remove(world, p.replace)) { if (!S.place(world, area, p.type, p.x, p.y, p.r)) S.place(world, area, old.type, old.x, old.y, old.r); else n++; } continue; }
      if (S.place(world, area, p.type, p.x, p.y, p.r)) n++;
    }
    if (!n && !curPlan.every((p) => p.skip)) hint('Konnte nicht bauen', false, 1500);
    if (isBelt(st.type)) {
      const last = curPlan[curPlan.length - 1];
      st.rot = last.r; st.path = null;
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
  const sw = (item) => `<i class="sw" style="background:${(S.ITEMS[item] || {}).color || '#777'}"></i>`;
  const iname = (item) => esc((S.ITEMS[item] || {}).name || item);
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
      const ok = b.type === 'plant' ? (f.stuck === 'coal' || f.stuck === 'biofuel') : rc ? rc.ins.some(([it]) => it === f.stuck) : b.type === 'smelter' ? /^ore_(iron|copper)$/.test(f.stuck) : true;
      if (!ok) return ['bad', 'Falsches Material am Eingang: ' + iname(f.stuck)];
    }
    return null;
  }
  function statusOf(b) {
    const def = S.BUILD[b.type] || {};
    if (def.power > 0 && !b.sat) return ['bad', 'Kein Strom'];
    if (b.on) return b.sat < 0.999 ? ['wait', 'Arbeitet langsam · Strom ' + Math.round(b.sat * 100) + ' %'] : ['ok', 'Arbeitet'];
    if (b.outb && b.outb.n >= 10) return ['wait', 'Ausgang voll – Band anschließen'];
    if (['smelter', 'press', 'assembler', 'plant'].includes(b.type)) { const is = inputStatus(b); if (is) return is; }
    if (['smelter', 'press', 'assembler'].includes(b.type) && !b.recipe) return ['wait', b.type === 'smelter' ? 'Wartet auf Erz' : 'Kein Rezept gewählt'];
    if (isDrill(b.type) || b.type === 'farm') return ['wait', 'Gestaut'];
    if (b.type === 'plant') return ['wait', 'Braucht Kohle oder Bio-Briketts'];
    return ['wait', 'Hat Strom · wartet auf Zutaten'];
  }
  function updateInfo() {
    const b = st.sel && world.blds[st.sel];
    if (st.sel && (!b || (b.area || 'top') !== area)) { select(null); return; }
    if (!b) return;
    const key = b.id + ':' + world.ver + ':' + (b.recipe || '') + ':' + Math.floor(world.money / 25) + ':' + world.ms + ':' + world.msReady;
    if (key !== infoKey) { infoKey = key; renderInfo(b); }
    liveInfo(b);
  }
  function renderInfo(b) {
    const def = S.BUILD[b.type] || { name: b.type };
    $('iName').textContent = def.name;
    $('iIc').innerHTML = svg(symOf(b.type)); $('iIc').style.background = accent(b.type);
    let h = '';
    const machine = ['smelter', 'press', 'assembler'].includes(b.type);
    if (b.type === 'hq') {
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
      if (isBelt(b.type)) h += `<p class="muted">Tempo ${({ 1: '0,6', 2: '1,2', 3: '2,4' })[b.tier || b.type.slice(-1)]} Felder/s · trägt bis zu 3 Teile</p><div class="row"><span class="g">Auf dem Band</span><b data-k="items"></b></div>`;
      if (isDrill(b.type)) { const a = AR(); const u = a ? oreUnder(a, b.x, b.y, b.w, b.h) : { kind: 0, n: 0, total: 1 }; const o = b.ore || u.kind; const rate = b.rate != null ? b.rate : drillMax(b.type) * u.n / u.total; h += `<p class="muted">Fördert ${o ? sw(S.ORE[o]) + iname(S.ORE[o]) : '–'} · ${fmtR(rate * 60)} pro Minute bei vollem Strom (${u.n} von ${u.total} Feldern auf Erz)</p>`; }
      if (b.type === 'farm') h += `<p class="muted">Erntet ${sw('wheat')}Weizen · 15 pro Minute bei vollem Strom</p>`;
      if (b.type === 'sell') h += `<p class="muted">Verkauft alles, was hineinläuft, zum vollen Preis.</p>`;
      if (b.type === 'storage') h += `<p class="muted">Hält eine Sorte, bis zu 300 Stück, und gibt sie vorn weiter.</p>`;
      if (b.type === 'plant') h += `<p class="muted">Liefert 30 MW, solange es Kohle (1 je 5 s) oder Bio-Briketts (1 je 10 s) hat.</p>`;
      if (b.type === 'pole') h += `<p class="muted">Versorgt Maschinen im Umkreis von 6 Feldern und verbindet sich mit Masten bis 12 Felder entfernt.</p>`;
      if (def.power > 0) h += `<div class="row"><span class="g">Strombedarf</span><b>${def.power} MW</b></div>`;
      if (machine || b.type === 'plant' || b.type === 'storage' || isDrill(b.type) || b.type === 'farm') h += `<div class="sec"><h4>Puffer</h4><div data-k="buf"></div></div>`;
      if (b.type === 'plant') h += `<div class="row"><span class="g">Brennstoff</span><span class="pbar" style="max-width:150px"><i data-k="prog"></i></span></div>`;
      if (machine || isDrill(b.type) || b.type === 'farm') h += `<div class="row"><span class="g">Fortschritt</span><span class="pbar g" style="max-width:150px"><i data-k="prog"></i></span></div>`;
      if (machine) {
        const rs = S.recipesFor(world, b.type);
        h += `<div class="sec"><h4>Rezept</h4>` + (rs.length ? rs.map((rc) => `<button class="rc${b.recipe === rc.id ? ' on' : ''}" type="button" data-rc="${rc.id}"><span class="rn">${esc(rc.name)}</span><span class="rf">${recipeLine(rc)}</span></button>`).join('') : '<p class="muted">Noch keine Rezepte freigeschaltet.</p>');
        if (b.recipe) h += `<p class="muted">Rezeptwechsel leert die Puffer.</p>`;
        h += `</div>`;
      }
      h += `<div class="btns"><button class="btn" type="button" data-a="rot">⟳ Drehen</button><button class="btn red" type="button" data-a="del">Abreißen +$${fmt(def.cost || 0)}</button></div>`;
    }
    $('iBody').innerHTML = h;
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
      if (rc) for (const [it, n] of rc.ins) rows.push([it, inb[it] || 0, Math.max(4, 2 * n), 'rein']);
      else for (const it in inb) if (inb[it]) rows.push([it, inb[it], b.type === 'storage' ? 300 : b.type === 'plant' ? 10 : 0, 'rein']);
      if (b.outb && b.outb.item) rows.push([b.outb.item, b.outb.n, rc ? Math.max(10, 2 * rc.out[1]) : b.type === 'storage' ? 300 : 10, 'raus']);
      el.innerHTML = rows.length ? rows.map(([it, n, mx, d]) => `<div class="row">${sw(it)}<span class="g">${iname(it)} <small class="muted">${d}</small></span><b>${Math.floor(n)}${mx ? '/' + mx : ''}</b></div>`).join('') : '<p class="muted">leer</p>';
    }
    fillNeeds(body);
  }
  function infoClick(e) {
    const b = st.sel && world.blds[st.sel]; if (!b) return;
    const rc = e.target.closest('[data-rc]');
    if (rc) { const id = rc.dataset.rc; if (b.recipe !== id) { S.setRecipe(world, b.id, id); infoKey = ''; updateInfo(); } return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    const act = a.dataset.a;
    if (act === 'rot') { if (!S.rotate(world, b.id)) hint('Kein Platz zum Drehen', false, 1500); infoKey = ''; }
    else if (act === 'del') { const c = (S.BUILD[b.type] || {}).cost || 0; if (S.remove(world, b.id)) { select(null); floatText(b.x + b.w / 2, b.y + b.h / 2, '+$' + fmt(c)); } }
    else if (act === 'ms') openMs();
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
  function toast(txt) { const t = $('toast'); t.textContent = txt; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
  function confirmDlg(txt, okTx, fn) {
    $('dlgBody').innerHTML = `<p class="note" style="font-size:16px;color:#fff7ec">${esc(txt)}</p><button class="wide danger" type="button" id="dOk">${esc(okTx)}</button><button class="wide sec" type="button" id="dNo">Abbrechen</button>`;
    closeModals(); $('dlg').classList.remove('hidden');
    $('dOk').onclick = () => { $('dlg').classList.add('hidden'); fn(); };
    $('dNo').onclick = () => $('dlg').classList.add('hidden');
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
        default: break;
      }
    }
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
    cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); one = null; if (ptrs.size < 2) two = null; });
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
      one = null; st.drag = null;
      const [a, b] = [...ptrs.values()];
      two = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
      return;
    }
    if (ptrs.size > 2) return;
    const touch = e.pointerType !== 'mouse';
    one = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, btn: e.button, touch, pan: false, belt: false };
    if (!touch && (e.button === 1 || e.button === 2)) { one.pan = true; return; }
    if (st.mode === 'build') {
      const c = R.pick(e.clientX, e.clientY);
      if (isBelt(st.type)) { one.belt = true; one.prevPath = st.path; if (c) { st.path = { s: { x: c.x, y: c.y }, e: { x: c.x, y: c.y } }; st.drag = true; st.anchor = c; preview(); } }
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
    else if (k === 'x') {
      const b = st.sel && world.blds[st.sel];
      if (st.mode === 'select' && b && !fixed(b.type)) { const c = (S.BUILD[b.type] || {}).cost || 0; if (S.remove(world, b.id)) { floatText(b.x + b.w / 2, b.y + b.h / 2, '+$' + fmt(c)); select(null); } }
      else setMode(st.mode === 'remove' ? 'select' : 'remove');
    } else if (k === 'escape') escape();
    else if (/^[1-5]$/.test(k)) openCat(CATS[+k - 1].id, true);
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
  let last = 0, acc = 0, hudT = 0, tipT = 0, recT = 0, errShown = false, lastVer = -1;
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
      enterBuild, cancel, select, claim, tipStep,
    };
  }

  start();
})();
