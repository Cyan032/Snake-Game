// Erz-Tycoon 2 – 3D-Modelle, Texturen, Partikel und Teile-Instanzen
// Alle Modelle sind im Detail-Low-Poly-Stil gebaut. Feste Teile werden je Material zu einem Mesh
// zusammengefügt (schnell), nur bewegliche Teile (userData.dyn) bleiben eigene Objekte.
(() => {
  'use strict';
  const T3 = THREE;
  const TM = (window.TM = {});

  // ---------- Grundbausteine ----------
  const MAT = new Map();
  const lam = (c, o) => { const k = 'l' + c + (o ? JSON.stringify(o) : ''); if (!MAT.has(k)) MAT.set(k, new T3.MeshLambertMaterial(Object.assign({ color: c }, o || {}))); return MAT.get(k); };
  const basic = (c, o) => { const k = 'b' + c + (o ? JSON.stringify(o) : ''); if (!MAT.has(k)) MAT.set(k, new T3.MeshBasicMaterial(Object.assign({ color: c }, o || {}))); return MAT.get(k); };
  const mat = (c) => (typeof c === 'number' ? lam(c) : c);
  const GEO = new Map();
  const geo = (k, f) => { if (!GEO.has(k)) GEO.set(k, f()); return GEO.get(k); };
  const r2 = (v) => Math.round(v * 1000) / 1000;
  const B = (w, h, d) => geo('B' + r2(w) + ',' + r2(h) + ',' + r2(d), () => new T3.BoxGeometry(w, h, d));
  const C = (rt, rb, h, s = 12, open = false) => geo('C' + r2(rt) + ',' + r2(rb) + ',' + r2(h) + ',' + s + open, () => new T3.CylinderGeometry(rt, rb, h, s, 1, open));
  const S = (r, ws = 10, hs = 8) => geo('S' + r2(r) + ',' + ws + ',' + hs, () => new T3.SphereGeometry(r, ws, hs));
  const HS = (r, s = 12) => geo('HS' + r2(r) + ',' + s, () => new T3.SphereGeometry(r, s, Math.max(4, s / 2), 0, Math.PI * 2, 0, Math.PI / 2));
  const TO = (r, t, rs = 8, ts = 20) => geo('T' + r2(r) + ',' + r2(t) + ',' + rs + ',' + ts, () => new T3.TorusGeometry(r, t, rs, ts));
  const PL = (w, h) => geo('P' + r2(w) + ',' + r2(h), () => new T3.PlaneGeometry(w, h));
  function add(p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new T3.Mesh(g, mat(m)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (p) p.add(o); return o; }
  const box = (p, w, h, d, c, x, y, z, rx, ry, rz) => add(p, B(w, h, d), c, x, y, z, rx, ry, rz);
  const cyl = (p, rt, rb, h, c, x, y, z, s = 12, rx, ry, rz) => add(p, C(rt, rb, h, s), c, x, y, z, rx, ry, rz);
  const sph = (p, r, c, x, y, z) => add(p, S(r), c, x, y, z);
  function grp(p, x = 0, y = 0, z = 0, name) { const g = new T3.Group(); g.position.set(x, y, z); if (name) g.name = name; if (p) p.add(g); return g; }
  const dyn = (o, name) => { o.userData.dyn = true; if (name) o.name = name; return o; };
  const _u = new T3.Vector3(0, 1, 0), _v = new T3.Vector3(), _q = new T3.Quaternion();
  // Balken zwischen zwei Punkten
  function strut(p, a, b, t, c, round) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _v.length(); _v.normalize();
    const m = add(p, round ? C(t / 2, t / 2, len, 8) : B(t, len, t), c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.copy(_q.setFromUnitVectors(_u, _v)); return m;
  }
  const rod = (p, a, b, r, c) => strut(p, a, b, r * 2, c, true);
  function pipe(p, pts, r, c) { for (let i = 0; i < pts.length - 1; i++) rod(p, pts[i], pts[i + 1], r, c); for (let i = 1; i < pts.length - 1; i++) add(p, S(r * 1.15, 8, 6), c, ...pts[i]); }

  // Leucht-Materialien: pro Maschine eigene Kopie, Farbe wird im Spiel gesteuert
  // mode: work (hell beim Arbeiten), beacon (Rundumleuchte), alarm (nur bei Störung), pulse (immer pulsierend)
  const c3 = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  function glow(hi, lo, mode = 'work', emissive) {
    const m = emissive ? new T3.MeshLambertMaterial({ color: emissive, emissive: hi }) : new T3.MeshBasicMaterial({ color: hi });
    m.userData.glow = { k: emissive ? 'e' : 'b', hi: c3(hi), lo: c3(lo), mode }; return m;
  }

  // ---------- Texturen ----------
  function labelTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new T3.CanvasTexture(c); t.anisotropy = 4; return { tex: t, c, g }; }
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const TEX = {};
  const tex = (k, f) => TEX[k] || (TEX[k] = f());
  const brickTex = (pal, mortar) => labelTex(256, 192, (c, w, h) => { c.fillStyle = mortar; c.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let k = -1; k < 4; k++) { const x = k * 80 + (r % 2) * 40, y = r * 48; c.fillStyle = pal[(r + k + 4) % pal.length]; c.fillRect(x + 3, y + 3, 74, 42); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + 3, y + 3, 74, 5); c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x + 3, y + 40, 74, 5); } }).tex;
  const MS = {}; // gemeinsame Textur-Materialien
  const brickM = () => MS.brick || (MS.brick = new T3.MeshLambertMaterial({ map: tex('brick', () => brickTex(['#cdb391', '#c3a785', '#d4bb9a', '#bfa27f'], '#9c8466')) }));
  const redBrickM = () => MS.rbrick || (MS.rbrick = new T3.MeshLambertMaterial({ map: tex('rbrick', () => brickTex(['#8a4a36', '#7d4231', '#94503a', '#73402f'], '#4a3229')) }));
  const basaltM = () => MS.bas || (MS.bas = new T3.MeshLambertMaterial({ map: tex('bas', () => brickTex(['#4a4542', '#3f3b39', '#524c48', '#3a3634'], '#24211f')) }));
  const warnM = () => MS.warn || (MS.warn = new T3.MeshLambertMaterial({ map: tex('warn', () => { const t = labelTex(64, 16, (c, w, h) => { c.fillStyle = '#e0b020'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d1d1f'; for (let x = -16; x < w; x += 16) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 8, 0); c.lineTo(x + 16, 0); c.lineTo(x + 8, h); c.fill(); } }).tex; t.wrapS = T3.RepeatWrapping; return t; }) }));
  const plateM = () => MS.plate || (MS.plate = new T3.MeshLambertMaterial({ map: tex('plate', () => { const t = labelTex(64, 64, (c, w, h) => { c.fillStyle = '#5a6469'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 3; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); const ox = x * 16 + (y % 2) * 8, oy = y * 16; c.moveTo(ox + 3, oy + 10); c.lineTo(ox + 11, oy + 4); c.stroke(); } }).tex; t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(3, 3); return t; }) }));
  const grillM = () => MS.grill || (MS.grill = new T3.MeshLambertMaterial({ map: tex('grill', () => labelTex(64, 64, (c, w, h) => { c.fillStyle = '#23272b'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a5258'; for (let y = 4; y < h; y += 8) c.fillRect(4, y, w - 8, 4); }).tex) }));
  // Laufband-Oberfläche: ruhiges Gummi mit weichen Querrillen (das Hebeband bekommt Mitnehmer-Leisten).
  // Jede Bandart hat eine eigene Textur-Kopie, die genau mit dem Tempo ihrer Teile läuft.
  // Die Textur-Achse u zeigt entlang des Bandes (1 u = 0,8 Einheiten), die Teile laufen Richtung kleinerer u.
  const rubber = (cleats) => labelTex(128, 64, (c, w, h) => {
    c.fillStyle = '#2c2e31'; c.fillRect(0, 0, w, h);
    let s2 = 11; const rn = () => ((s2 = (s2 * 9301 + 49297) % 233280) / 233280);
    for (let k = 0; k < 420; k++) { c.fillStyle = rn() < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.07)'; c.fillRect(Math.floor(rn() * w), Math.floor(rn() * h), 1 + Math.floor(rn() * 2), 1); }
    for (const x0 of [0, 64]) {
      if (cleats) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x0 + 25, 3, 7, h - 6); c.fillStyle = '#4a4e53'; c.fillRect(x0 + 32, 3, 7, h - 6); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x0 + 32, 3, 2, h - 6); }
      else { const gr = c.createLinearGradient(x0 + 18, 0, x0 + 46, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.24)'); gr.addColorStop(0.64, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x0 + 18, 3, 28, h - 6); }
    }
    for (const [y0, y1] of [[0, 8], [h, h - 8]]) { const gr = c.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, Math.min(y0, y1), w, 8); }
  }).tex;
  // Weltlänge einer Texturkachel je Bandart (2 Rillen pro Kachel): schnelle Bänder bekommen weitere Rillen, damit nichts flimmert
  const BELT = {}, BPER = { ore: 0.8, bridge: 0.8, main: 1.6, hoch: 1.6, lift: 1.6 };
  TM.beltMat = (type) => {
    let b = BELT[type]; if (b) return b.m;
    const t = tex(type === 'lift' ? 'beltC' : 'beltR', () => rubber(type === 'lift')).clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 4;
    const per = BPER[type] || 0.8; t.repeat.x = 0.8 / per;
    b = BELT[type] = { t, per, m: new T3.MeshLambertMaterial({ map: t }) }; return b.m;
  };
  // Muster um v Einheiten/s in Laufrichtung der Teile weiterschieben
  TM.scrollBelt = (type, dt, v) => { const b = BELT[type]; if (b) b.t.offset.x = (b.t.offset.x + (dt * v) / b.per) % 1; };
  TM.beltOffset = (type) => (BELT[type] ? BELT[type].t.offset.x : 0);
  // Kistenholz
  const crateTex = tex('crate', () => labelTex(128, 128, (c, w, h) => { c.fillStyle = '#a0784a'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 3); c.fillStyle = '#7a5532'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14); c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); c.save(); c.translate(w / 2, h / 2); c.rotate(Math.PI / 4); c.fillRect(-90, -8, 180, 16); c.restore(); c.fillStyle = '#3b2a1a'; for (const [x, y] of [[7, 7], [w - 7, 7], [7, h - 7], [w - 7, h - 7]]) { c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); } }).tex);

  // ---------- Zusammenfügen (Bake) ----------
  const NI = new WeakMap();
  const nonIdx = (g) => { if (!g.index) return g; let n = NI.get(g); if (!n) { n = g.toNonIndexed(); NI.set(g, n); } return n; };
  function mergeList(list) {
    let n = 0, uv = true; const gs = list.map(([g, m]) => { const ng = nonIdx(g); n += ng.attributes.position.count; if (!ng.attributes.uv) uv = false; return [ng, m]; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uvs = uv ? new Float32Array(n * 2) : null;
    const v = new T3.Vector3(), nm = new T3.Matrix3(); let o = 0;
    for (const [g, m4] of gs) {
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; nm.getNormalMatrix(m4);
      const neg = m4.determinant() < 0;
      for (let k = 0; k < P.count; k++) {
        const kk = neg ? (k - (k % 3)) + 2 - (k % 3) : k; // Spiegeln: Dreiecke umdrehen
        v.fromBufferAttribute(P, kk).applyMatrix4(m4); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
        v.fromBufferAttribute(N, kk).applyMatrix3(nm).normalize(); nor[o * 3] = v.x; nor[o * 3 + 1] = v.y; nor[o * 3 + 2] = v.z;
        if (uvs) { uvs[o * 2] = U.getX(kk); uvs[o * 2 + 1] = U.getY(kk); }
        o++;
      }
    }
    const G = new T3.BufferGeometry(); G.setAttribute('position', new T3.BufferAttribute(pos, 3)); G.setAttribute('normal', new T3.BufferAttribute(nor, 3)); if (uvs) G.setAttribute('uv', new T3.BufferAttribute(uvs, 2));
    G.computeBoundingSphere(); return G;
  }
  // Feste Teile unter root (nicht unter einem anderen beweglichen Teil) je Material zusammenfügen
  function bake(root, shadow = true) {
    root.updateMatrixWorld(true);
    const inv = new T3.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map(), rm = [];
    root.traverse((o) => {
      if (o === root || !o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.userData.keep) return;
      for (let a = o; a && a !== root; a = a.parent) if (a.userData.dyn) return;
      let b = buckets.get(o.material); if (!b) buckets.set(o.material, (b = []));
      b.push([o.geometry, new T3.Matrix4().multiplyMatrices(inv, o.matrixWorld)]); rm.push(o);
    });
    for (const o of rm) o.parent.remove(o);
    for (const [m, list] of buckets) { const me = new T3.Mesh(mergeList(list), m); me.castShadow = shadow && !m.transparent; me.receiveShadow = true; root.add(me); }
    return root;
  }
  function bakeTree(root, shadow = true) {
    const dyns = []; root.traverse((o) => { if (o !== root && o.userData.dyn) dyns.push(o); });
    for (let i = dyns.length - 1; i >= 0; i--) bake(dyns[i], shadow);
    bake(root, shadow);
  }
  // Fertiges Modell: einmal bauen, danach nur klonen (Geometrie wird geteilt)
  const PROTO = new Map();
  function make(key, build) {
    let pr = PROTO.get(key);
    if (!pr) { const g = new T3.Group(); const info = { r: 1, emit: {} }; build(g, info); bakeTree(g, info.shadow !== false); pr = { g, info }; PROTO.set(key, pr); }
    const g = pr.g.clone(true), mm = new Map(), glows = [], p = { all: {} };
    g.traverse((o) => {
      if (o.name) { if (!p[o.name]) p[o.name] = o; (p.all[o.name] || (p.all[o.name] = [])).push(o); }
      if (o.isMesh) {
        const fix = (m) => { if (!m || !m.userData || !m.userData.glow) return m; let c2 = mm.get(m); if (!c2) { c2 = m.clone(); c2.userData = { glow: m.userData.glow }; mm.set(m, c2); glows.push(c2); } return c2; };
        o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
      }
    });
    return { g, p, glows, info: pr.info, st: { work: false, broken: false, speed: 1 }, t: Math.random() * 10 };
  }
  // Leuchten und bewegliche Teile pro Bild
  TM.animate = (m, dt, time) => {
    const st = m.st; m.t += dt;
    for (const gm of m.glows) {
      const G = gm.userData.glow; let c = G.lo, f = 1;
      if (G.mode === 'work') { if (st.work && !st.broken) { c = G.hi; f = 0.82 + Math.sin(m.t * 17) * 0.08 + Math.random() * 0.08; } else f = 0.8 + Math.sin(m.t * 2) * 0.12; }
      else if (G.mode === 'pulse') { c = st.broken ? G.lo : G.hi; f = 0.7 + Math.sin(m.t * 2.4) * 0.3; }
      else if (G.mode === 'beacon') { if (st.broken) { c = [1, 0.1, 0.05]; f = Math.sin(m.t * 14) > 0 ? 1 : 0.15; } else if (st.work) { c = G.hi; f = 0.55 + 0.45 * Math.max(0, Math.sin(m.t * 7)); } else { c = G.lo; } }
      else if (G.mode === 'alarm') { if (st.broken) { c = G.hi; f = Math.sin(m.t * 12) > 0 ? 1 : 0.1; } else { c = G.lo; } }
      (G.k === 'e' ? gm.emissive : gm.color).setRGB(c[0] * f, c[1] * f, c[2] * f);
    }
    if (m.info.anim) m.info.anim(m.p, st, dt, m.t, m);
  };

  // ---------- Wiederkehrende Teile ----------
  const STEEL = 0x4f5a61, STEEL2 = 0x40494f, DARK = 0x2a3136, RIVET = 0x7d878d, YEL = 0xe0b020, BLK = 0x1d1d1f, WOOD = 0x8d6a42, WOOD2 = 0x6b4a2c, COPPER = 0xb87333, BRASS = 0xc9a24a, GOLD = 0xd4af37;
  TM.C = { STEEL, STEEL2, DARK, RIVET, YEL, BLK, WOOD, WOOD2, COPPER, BRASS, GOLD };
  function rivets(p, x0, x1, y, z, n, c = RIVET, axis = 'x') { for (let k = 0; k < n; k++) { const t = n === 1 ? 0.5 : k / (n - 1), a = x0 + (x1 - x0) * t; add(p, S(0.04, 6, 4), c, axis === 'x' ? a : z, y, axis === 'x' ? z : a); } }
  function beacon(p, x, y, z, hi = 0xffa21a) { cyl(p, 0.09, 0.11, 0.08, DARK, x, y + 0.04, z, 10); const m = add(p, HS(0.11, 10), glow(hi, 0x3a2610, 'beacon'), x, y + 0.08, z); m.userData.keep = false; return m; }
  function alarmLamp(p, x, y, z) { cyl(p, 0.07, 0.08, 0.06, DARK, x, y + 0.03, z, 8); add(p, HS(0.08, 8), glow(0xff2a1a, 0x2a1210, 'alarm'), x, y + 0.06, z); }
  function ladder(p, x, z, h, ry = 0) { const g = grp(p, x, 0, z); g.rotation.y = ry; for (const sx of [-0.18, 0.18]) box(g, 0.05, h, 0.05, YEL, sx, h / 2, 0); for (let y = 0.3; y < h; y += 0.3) box(g, 0.36, 0.04, 0.04, YEL, 0, y, 0); return g; }
  function gear(p, r, n, th, c) { const g = grp(p); cyl(g, r * 0.82, r * 0.82, th, c, 0, 0, 0, 16, Math.PI / 2); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; box(g, th, r * 0.3, r * 0.22, c, 0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, a); } cyl(g, r * 0.2, r * 0.2, th * 1.3, DARK, 0, 0, 0, 10, 0, 0, Math.PI / 2); return g; }
  function fan(p, r, c = 0x9aa3ab) { const g = grp(p); cyl(g, r * 0.2, r * 0.2, 0.06, DARK, 0, 0, 0, 10, Math.PI / 2); for (let k = 0; k < 4; k++) { const b = box(g, r * 0.32, r * 0.9, 0.03, c, 0, 0, 0, 0, 0, (k / 4) * Math.PI * 2); b.position.set(-Math.sin((k / 4) * Math.PI * 2) * r * 0.5, Math.cos((k / 4) * Math.PI * 2) * r * 0.5, 0); b.rotation.y = 0.4; } return g; }
  function gauge(p, x, y, z, ry = 0) { const g = grp(p, x, y, z); g.rotation.y = ry; cyl(g, 0.12, 0.12, 0.05, BRASS, 0, 0, 0, 14, Math.PI / 2); add(g, C(0.1, 0.1, 0.01, 14), 0xf0ead8, 0, 0, 0.03, Math.PI / 2); box(g, 0.012, 0.08, 0.012, 0xc62828, 0.02, 0.02, 0.04, 0, 0, -0.6); return g; }
  // Warnstreifen: UV entlang der Länge gestreckt, damit die Streifen immer gleich breit sind
  const WB = (w, h, d) => geo('WB' + r2(w) + ',' + r2(h) + ',' + r2(d), () => { const g2 = new T3.BoxGeometry(w, h, d), uv = g2.attributes.uv, f = Math.max(w, d) / 0.35; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * f); return g2; });
  function warnBand(p, w, h, d, x, y, z) { return add(p, WB(w, h, d), warnM(), x, y, z); }
  function basePlate(p, w, d, h = 0.22) { box(p, w, h, d, STEEL2, 0, h / 2, 0); warnBand(p, w * 0.98, 0.06, 0.04, 0, h * 0.6, d / 2 + 0.005); rivets(p, -w / 2 + 0.15, w / 2 - 0.15, h * 0.6, -d / 2 - 0.02, Math.max(2, Math.round(w / 0.35))); }
  TM.lam = lam; TM.basic = basic; TM.geo = geo; TM.B = B; TM.C3 = c3; TM.add = add; TM.box = box; TM.cyl = cyl; TM.grp = grp; TM.dyn = dyn; TM.bake = bake; TM.bakeTree = bakeTree; TM.labelTex = labelTex; TM.rrect = rrect; TM.mergeList = mergeList; TM.strut = strut; TM.rod = rod; TM.pipe = pipe; TM.glow = glow; TM.make = make;
  TM.brickM = brickM; TM.redBrickM = redBrickM; TM.basaltM = basaltM; TM.warnM = warnM; TM.plateM = plateM;

  // ---------- Icons ----------
  const ICON = {
    check: 'M5 12.5 L10 17.5 L19 7',
    trophy: 'M7 4 L17 4 L17 9 Q17 14 12 14 Q7 14 7 9 Z M7 6 L4 6 Q4 10 7 10 M17 6 L20 6 Q20 10 17 10 M12 14 L12 18 M8 20 L16 20 L15 18 L9 18 Z',
    pick: 'M4 8.5 Q12 1.5 20 8.5 M12 5 L12 21',
    box: 'M4 8 L12 4 L20 8 L20 16 L12 20 L4 16 Z M4 8 L12 12 L20 8 M12 12 L12 20',
    belt: 'M3 15 H21 M3 19 H21 M3 15 A2 2 0 0 0 3 19 M21 15 A2 2 0 0 1 21 19 M6 15 V11 H10 V15 M13 15 V8 H18 V15',
    factory: 'M3 21 V12 L8 9 V12 L13 9 V12 L17 9 V3 H20 V21 Z M7 16 H9 M12 16 H14',
    cash: 'M3 7 H21 V17 H3 Z M12 9.5 A2.5 2.5 0 1 0 12 14.5 A2.5 2.5 0 1 0 12 9.5 M6 10 V14 M18 10 V14',
    bag: 'M8 7 V5.5 A4 4 0 0 1 16 5.5 V7 M5 9 A2 2 0 0 1 7 7 H17 A2 2 0 0 1 19 9 V20 H5 Z M9 13 H15 V17 H9 Z',
    shoe: 'M3 17 V8 H8 L10 11 L17 12.5 A4 3.5 0 0 1 21 16 V18 H3 Z M3 15 H21 M11 11 L12 9',
    gear: 'M12 8.5 A3.5 3.5 0 1 0 12 15.5 A3.5 3.5 0 1 0 12 8.5 M12 2.5 V5.5 M12 18.5 V21.5 M2.5 12 H5.5 M18.5 12 H21.5 M5.3 5.3 L7.4 7.4 M16.6 16.6 L18.7 18.7 M5.3 18.7 L7.4 16.6 M16.6 7.4 L18.7 5.3',
    tag: 'M3 12 V4 H11 L21 14 L14 21 Z M7.5 7.5 A1 1 0 1 0 7.51 7.5',
    helmet: 'M4 16 A8 8 0 0 1 20 16 Z M2 16 H22 V19 H2 Z M12 8 V12 M8.5 9.5 L9.5 12 M15.5 9.5 L14.5 12',
    moon: 'M20 14.5 A8.5 8.5 0 1 1 9.5 4 A6.5 6.5 0 0 0 20 14.5 Z',
    lock: 'M6 11 H18 V21 H6 Z M8 11 V8 A4 4 0 0 1 16 8 V11 M12 15 V17',
    unlock: 'M6 11 H18 V21 H6 Z M8 11 V8 A4 4 0 0 1 15.6 6.3 M12 15 V17',
    chart: 'M3 20 H21 M4 16 L9 11 L13 14 L20 6 M15 6 H20 V11',
    office: 'M4 21 V3 H14 V21 M14 9 H20 V21 M2 21 H22 M7.5 7 H10.5 M7.5 11 H10.5 M7.5 15 H10.5 M17 13 V14.5 M17 17 V18.5',
    bolt: 'M13 2 L4 14 H11 L10 22 L20 9 H13 Z',
    wrench: 'M14.5 6.5 A4 4 0 0 0 9 11.5 L3.5 17 A1.8 1.8 0 0 0 7 20.5 L12.5 15 A4 4 0 0 0 17.5 9.5 L15 12 L12 9 Z',
    drill: 'M8 3 H16 V8 H8 Z M10 8 H14 V12 L12 21 L10 12 Z M10 14 L14 13 M10 17 L13.5 16',
    arm: 'M5 21 H11 M8 21 V17 L13 10 L19 13 M19 13 L21 11 M19 13 L21 15 M8 17 A1.5 1.5 0 1 0 8.01 17 M13 10 A1.5 1.5 0 1 0 13.01 10',
    robot: 'M7 9 H17 V17 H7 Z M10 12 H10.01 M14 12 H14.01 M12 9 V5 M11 5 H13 M5 19 H19 M8 17 V19 M16 17 V19',
    tube: 'M9 21 V5 A3 3 0 0 1 15 5 V21 M7 21 H17 M9 9 H15 M9 14 H15',
    train: 'M5 4 H19 V16 H5 Z M5 10 H19 M8 19 A1.5 1.5 0 1 0 8.01 19 M16 19 A1.5 1.5 0 1 0 16.01 19 M8 7 H11 M13 7 H16',
    lift: 'M6 3 V21 M18 3 V21 M6 3 H18 M8 9 H16 V17 H8 Z M12 9 V3 M10 13 L12 11 L14 13',
    plant: 'M3 21 V11 H9 V21 M9 21 V14 H21 V21 M5 11 V4 H7 V11 M3 21 H21 M12 17 H14 M16 17 H18',
    up: 'M12 4 L5 12 H9 V20 H15 V12 H19 Z',
    flask: 'M9 3 H15 M10 3 V9 L4.5 19 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19 L14 9 V3 M7 15 H17',
    truck: 'M2 6 H14 V16 H2 Z M14 10 H18.5 L22 13.5 V16 H14 M4.6 18 A1.6 1.6 0 1 0 7.8 18 A1.6 1.6 0 1 0 4.6 18 M15.6 18 A1.6 1.6 0 1 0 18.8 18 A1.6 1.6 0 1 0 15.6 18',
    clip: 'M9 3.5 H15 V6.5 H9 Z M7 5 H5 V21 H19 V5 H17 M8 11 H16 M8 15 H16 M8 18.5 H13',
    flap: 'M3 18 H21 M3 21.5 H21 M6 18 V5 H18 V18 M6 8 H18 M11 18 L16 12',
    gas: 'M6.5 16 A3.5 3.5 0 0 1 6 9 A5.5 5.5 0 0 1 16.5 8 A4 4 0 0 1 17.5 16 Z M5 20 Q7.5 18.5 10 20 T15 20 T20 20',
    investor: 'M7 9.5 V3 H17 V9.5 M4 9.5 H20 M7 7.5 H17 M6 14 H18 V21 H6 Z M10 14 V12.5 H14 V14 M6 17 H18',
    gold: 'M12 2.5 L13.9 8.1 L19.5 10 L13.9 11.9 L12 17.5 L10.1 11.9 L4.5 10 L10.1 8.1 Z M18.5 15 L19.3 17.2 L21.5 18 L19.3 18.8 L18.5 21 L17.7 18.8 L15.5 18 L17.7 17.2 Z',
    dig: 'M3 20 H14 M4 20 V17 H13 V20 M6 17 V13 H11 V17 M11 14 L17 6 L21 9 M21 9 L19 13 L16 12',
    pan: 'M3 9 L21 15 M3 9 V12 L21 18 V15 M7 12.5 L7 10.5 M11 14 L11 12 M15 15.5 L15 13.5 M12 4 Q14 6 12 8',
    crush: 'M4 4 H20 L15 14 H9 Z M9 14 V18 M15 14 V18 M6 21 H18 M10 9 L14 9',
    shaft: 'M5 21 L12 4 L19 21 M8 14 H16 M12 4 V17 M10 17 H14 V21 H10 Z M11 2.5 A1.5 1.5 0 1 0 13 2.5',
    saw: 'M3 18 H13 V13 H3 Z M13 15 L17 11 M19 9 A2.5 2.5 0 1 0 19.01 9 M17.5 5.5 L18 7 M21.5 7.5 L20 8',
    laser: 'M4 20 L8 12 L12 20 M8 12 V8 H12 L21 4 M14 8 L21 4 M18 3 L21 4 L19.5 6.8',
    leach: 'M5 21 L12 9 L19 21 Z M12 3 V6 M8 4 L9.5 6.5 M16 4 L14.5 6.5',
    rubble: 'M3 20 H21 M4.5 20 L7 15 L10 16.5 L12 12.5 L15 14.5 L17.5 11.5 L20 20 M8 9.5 L9.5 6.5 M13 8 L13.5 4.5 M17 8.5 L18.5 6',
    fan: 'M12 3 A9 9 0 1 0 12.01 3 M12 12 L12 5.5 M12 12 L17.6 15.2 M12 12 L6.4 15.2 M12 10.5 A1.5 1.5 0 1 0 12.01 10.5',
  };
  const svgI = (k, sw = 2.3) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k]}"/></svg>`;
  function paintIcon(g, k, cx, cy, size, col, lw = 2.4) { g.save(); g.translate(cx - size / 2, cy - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(ICON[k])); g.restore(); }
  TM.ICON = ICON; TM.svgI = svgI; TM.paintIcon = paintIcon;

  // ---------- Modelle ----------
  const MODELS = (TM.M = {});
  const ACC = [0xe0a020, 0xe0782a, 0x3f86b8, 0x3e9a5a, GOLD]; // Akzentfarbe je Stufe

  // Erzfelsen mit Erzadern
  MODELS.rock = (zi, oreC, spot, shine) => make('rock' + zi + '_' + oreC, (g, info) => {
    let s = zi * 31 + 7; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    add(g, geo('rockD', () => new T3.DodecahedronGeometry(0.72, 0)), oreC, 0, 0.42, 0, 0.3, 0.5, 0).scale.set(1, 0.85, 1);
    add(g, geo('rockD2', () => new T3.DodecahedronGeometry(0.42, 0)), oreC, 0.45, 0.25, 0.3, 0.8, 0.2, 0.4);
    add(g, geo('rockD2', () => new T3.DodecahedronGeometry(0.42, 0)), oreC, -0.4, 0.22, -0.35, 0.2, 1.2, 0.1);
    const cm = shine ? lam(spot, { emissive: spot, emissiveIntensity: 0.55 }) : lam(spot);
    for (let k = 0; k < 9; k++) { const a = rnd() * Math.PI * 2, rr = 0.35 + rnd() * 0.35, y = 0.25 + rnd() * 0.55; const c = add(g, geo('crysO', () => new T3.OctahedronGeometry(0.12, 0)), cm, Math.cos(a) * rr, y, Math.sin(a) * rr, rnd() * 3, rnd() * 3, rnd() * 3); c.scale.set(0.8 + rnd() * 0.6, 1.2 + rnd() * 1.4, 0.8 + rnd() * 0.6); }
    info.r = 0.85;
  });

  // Erz-Bunker vor dem Bohrturm
  MODELS.hopper = () => make('hopper', (g, info) => {
    for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) box(g, 0.08, 0.5, 0.08, STEEL2, x, 0.25, z);
    const f = cyl(g, 0.62, 0.36, 0.42, STEEL, 0, 0.62, 0, 4); f.rotation.y = Math.PI / 4;
    box(g, 0.9, 0.06, 0.9, DARK, 0, 0.84, 0); warnBand(g, 0.9, 0.05, 0.02, 0, 0.86, 0.46);
    info.r = 0.55; info.top = 0.84;
  });

  // Bohrturm, Stufe 1–5
  MODELS.drill = (L) => make('drill' + L, (g, info) => {
    const acc = ACC[L - 1], H = [2.3, 2.7, 3.3, 3.7, 4.3][L - 1];
    box(g, 1.9, 0.16, 1.9, STEEL2, 0, 0.08, 0); rivets(g, -0.8, 0.8, 0.12, 0.96, 6);
    if (L >= 2) { warnBand(g, 1.88, 0.05, 0.02, 0, 0.12, 0.955); }
    const top = H - 0.5;
    if (L === 1) { // Dreibein
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; strut(g, [Math.cos(a) * 0.85, 0.16, Math.sin(a) * 0.85], [Math.cos(a) * 0.18, top, Math.sin(a) * 0.18], 0.1, STEEL); }
    } else if (L === 2) { // vier Beine mit Streben
      for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) strut(g, [x, 0.16, z], [x * 0.3, top, z * 0.3], 0.11, STEEL);
      for (const y of [0.9, 1.5]) { const w = 1.5 - (y / top) * 1.0; for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) strut(g, [a[0] * w / 2, y, a[1] * w / 2], [b[0] * w / 2, y, b[1] * w / 2], 0.06, STEEL2); }
    } else { // Gitterturm
      const w0 = L >= 4 ? 1.6 : 1.4, w1 = 0.55, rings = Math.round(top / 0.7);
      const at = (y) => w0 + (w1 - w0) * (y / top);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) strut(g, [sx * w0 / 2, 0.16, sz * w0 / 2], [sx * w1 / 2, top, sz * w1 / 2], 0.1, STEEL);
      for (let r = 1; r <= rings; r++) { const y = 0.16 + (r / rings) * (top - 0.16), w = at(y), yb = 0.16 + ((r - 1) / rings) * (top - 0.16), wb = at(yb);
        for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { strut(g, [a[0] * w / 2, y, a[1] * w / 2], [b[0] * w / 2, y, b[1] * w / 2], 0.05, STEEL2); strut(g, [a[0] * wb / 2, yb, a[1] * wb / 2], [b[0] * w / 2, y, b[1] * w / 2], 0.035, STEEL2); } }
      ladder(g, 0.72, 0.1, top * 0.8, Math.PI / 2).position.x = w0 / 2 + 0.05;
      // Kabeltrommel
      const dr = dyn(grp(g, -w0 / 2 - 0.25, 0.55, 0.3), 'drum'); cyl(dr, 0.3, 0.3, 0.32, acc, 0, 0, 0, 14, 0, 0, Math.PI / 2); cyl(dr, 0.22, 0.22, 0.34, BLK, 0, 0, 0, 14, 0, 0, Math.PI / 2);
      box(g, 0.08, 0.6, 0.5, STEEL2, -w0 / 2 - 0.25, 0.3, 0.3);
    }
    // Kopf mit Motor
    const head = dyn(grp(g, 0, top, 0), 'head');
    const hw = [0.7, 0.85, 0.95, 1.05, 1.2][L - 1];
    box(head, hw, 0.5, hw * 0.8, STEEL, 0, 0.25, 0); box(head, hw + 0.04, 0.08, hw * 0.8 + 0.04, acc, 0, 0.47, 0);
    box(head, hw * 0.7, 0.3, 0.06, grillM(), 0, 0.25, hw * 0.4 + 0.02);
    cyl(head, 0.2, 0.2, 0.35, DARK, 0, 0.65, 0, 12);
    if (L >= 2) for (let k = 0; k < 4; k++) box(head, 0.05, 0.05, hw * 0.8, STEEL2, -hw / 2 - 0.02, 0.08 + k * 0.1, 0);
    if (L >= 2) { const vent = glow(0xff7a20, 0x3a1a0a, 'work'); add(head, PL(hw * 0.5, 0.06), vent, 0, 0.12, hw * 0.4 + 0.03); }
    beacon(head, hw / 2 - 0.12, 0.5, -hw * 0.3);
    // Bohrgestänge
    const bits = L >= 4 ? [-0.3, 0.3] : [0];
    if (L === 5) bits.push(0);
    bits.forEach((bx, i) => {
      const bit = dyn(grp(g, bx, 0, i === 2 ? 0.32 : 0), 'bit');
      cyl(bit, 0.06, 0.06, top - 0.75, 0x9aa3ab, 0, (top + 0.75) / 2, 0, 8);
      for (let y = 0.85; y < 1.6; y += 0.18) box(bit, 0.34, 0.04, 0.08, 0x7d878d, 0, y, 0, 0, y * 6, 0.3);
      cyl(bit, 0.0, 0.13, 0.28, 0x6d7178, 0, 0.72, 0, 8, Math.PI);
    });
    // Schlauch zum Bunker
    pipe(g, [[0.2, top, 0.2], [0.55, top - 0.4, 0.7], [0.45, 1.0, 1.05]], 0.05, BLK);
    if (L >= 4) { const fn = dyn(fan(g, 0.28), 'fan'); fn.position.set(0, top + 0.25, -hw * 0.4 - 0.05); }
    if (L === 5) { const core = glow(0xffd27a, 0x5a4010, 'pulse'); cyl(g, 0.22, 0.22, 0.6, core, 0.62, 0.6, -0.55, 12); for (const y of [0.32, 0.9]) cyl(g, 0.26, 0.26, 0.06, GOLD, 0.62, y, -0.55, 12); }
    alarmLamp(g, -0.8, 0.16, 0.8);
    info.r = 1.0; info.h = H; info.emit = { spark: [[0, 0.7, 0.35]], dust: [[0, 0.5, 0]], smoke: L >= 3 ? [[0, top + 0.9, 0]] : [] };
    info.anim = (p, st, dt, t) => {
      const on = st.work && !st.broken, sp = on ? 16 * (0.6 + 0.4 * st.speed) : 0;
      for (const b of p.all.bit || []) { b.rotation.y += sp * dt; b.position.y = on ? Math.sin(t * 9) * 0.04 : 0; }
      if (p.head) p.head.position.y = top + (on ? Math.sin(t * 18) * 0.012 : 0);
      if (p.drum) p.drum.rotation.x += (on ? 0.8 : 0) * dt;
      if (p.fan) p.fan.rotation.z += (on ? 14 : 1) * dt;
    };
  });

  // ---------- Abbau-Maschinen je Mine (Stufe 1–5): jede Mine baut anders ab ----------
  // 0 Bohrturm, 1 Schaufelbagger, 2 Laugungsbecken, 3 Waschrinne, 4 Steinbrecher, 5 Förderschacht, 6 Schrämfräse, 7 Kristall-Laser.
  // Jede Maschine bringt ihre Rohstoff-Quelle selbst mit (Erzhalde, Kiesbett, Kimberlit, Schacht, Flöz, Kristalle); vorne (+z) steht der Bunker.
  const heap = (p, oreC, spot, x, z, n, r, seed, shine) => {
    let s = seed; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let k = 0; k < n; k++) { const a = rnd() * 6.28, d = rnd() * r; const m = add(p, geo('rockD2', () => new T3.DodecahedronGeometry(0.42, 0)), oreC, x + Math.cos(a) * d, 0.12 + rnd() * 0.18, z + Math.sin(a) * d * 0.6, rnd() * 3, rnd() * 3, rnd() * 3); m.scale.setScalar(0.45 + rnd() * 0.5); }
    const cm = shine ? lam(spot, { emissive: spot, emissiveIntensity: 0.5 }) : lam(spot);
    for (let k = 0; k < n; k++) { const a = rnd() * 6.28, d = rnd() * r; add(p, geo('crysO', () => new T3.OctahedronGeometry(0.12, 0)), cm, x + Math.cos(a) * d, 0.2 + rnd() * 0.25, z + Math.sin(a) * d * 0.6, rnd() * 3, rnd() * 3, rnd() * 3).scale.set(0.8, 1.3, 0.8); }
  };
  MODELS.extract = (zi, L, oreC, spot, key) => (zi === 0 ? MODELS.drill(L) : make('ex' + (key ?? zi) + '_' + L, (g, info) => {
    const acc = ACC[L - 1], shine = zi >= 3, em = (info.emit = {}); info.r = 1.0;
    if (zi === 1) { // Schaufelbagger: gräbt hinten in der Erzhalde, schwenkt und kippt in den Bunker
      heap(g, oreC, spot, 0, -0.85, 9, 0.75, 11);
      const COL = [0xe0a020, 0xe8b020, 0xd88a18, 0xc9761a, 0x2e3338][L - 1];
      for (const sz of [-1, 1]) { box(g, 1.5, 0.32, 0.36, BLK, 0, 0.2, 0.25 + sz * 0.48); for (const x of [-0.6, 0, 0.6]) cyl(g, 0.12, 0.12, 0.38, STEEL2, x, 0.2, 0.25 + sz * 0.48, 8, Math.PI / 2); for (let x = -0.68; x < 0.7; x += 0.17) box(g, 0.06, 0.04, 0.38, STEEL2, x, 0.38, 0.25 + sz * 0.48); }
      cyl(g, 0.45, 0.5, 0.14, DARK, 0, 0.42, 0.25, 14);
      const cab = dyn(grp(g, 0, 0.5, 0.25), 'cab');
      box(cab, 1.0, 0.5, 0.9, COL, 0, 0.25, 0.1); box(cab, 1.02, 0.36, 0.3, DARK, 0, 0.2, 0.55); // Gegengewicht
      box(cab, 0.5, 0.55, 0.5, COL, 0.24, 0.77, -0.05); add(cab, PL(0.42, 0.3), glow(0xbfe8ff, 0x22303a, 'work'), 0.24, 0.85, -0.305, 0, Math.PI, 0); add(cab, PL(0.42, 0.3), 0x22303a, 0.495, 0.85, -0.05, 0, Math.PI / 2, 0);
      box(cab, 0.52, 0.05, 0.52, DARK, 0.24, 1.06, -0.05); beacon(cab, 0.24, 1.08, 0.05, 0xffa21a);
      const boom = dyn(grp(cab, -0.18, 0.45, -0.3), 'boom'); boom.rotation.x = -0.55;
      box(boom, 0.16, 0.16, 1.05, COL, 0, 0, -0.5); const stick = dyn(grp(boom, 0, 0, -1.0), 'stick'); stick.rotation.x = 1.25;
      box(stick, 0.12, 0.12, 0.75, COL, 0, 0, -0.35); const bk = dyn(grp(stick, 0, 0, -0.72), 'bucket');
      box(bk, 0.42, 0.28, 0.08, STEEL, 0, -0.1, 0); box(bk, 0.42, 0.06, 0.3, STEEL, 0, -0.24, 0.12); for (let k = -1; k <= 1; k++) box(bk, 0.05, 0.08, 0.1, 0x9aa3ab, k * 0.15, -0.28, 0.3);
      rod(boom, [0, 0.12, -0.05], [0, 0.12, -0.7], 0.035, 0x9aa3ab); for (const sx of [-0.1, 0.1]) { strut(cab, [sx - 0.18, 0.15, -0.2], [sx - 0.18, 0.55, -0.75], 0.07, BLK); rod(cab, [sx - 0.18, 0.55, -0.75], [sx - 0.18, 0.75, -1.05], 0.025, 0xd0d4d8); }
      rod(stick, [0, 0.1, 0.1], [0, 0.1, -0.55], 0.03, 0xd0d4d8); const ld = dyn(grp(bk, 0, -0.14, 0.12), 'load'); heap(ld, oreC, spot, 0, 0, 3, 0.1, 5);
      if (L >= 2) for (const sx of [-0.4, 0.4]) add(cab, B(0.1, 0.08, 0.05), glow(0xfff2c0, 0x3a3020, 'work'), sx, 0.45, -0.36);
      if (L >= 3) box(cab, 1.06, 0.1, 0.96, acc, 0, 0.52, 0.1);
      if (L >= 4) { for (const [x, z] of [[-0.01, -0.3], [0.49, -0.3], [-0.01, 0.2], [0.49, 0.2]]) box(cab, 0.04, 0.6, 0.04, YEL, x, 0.78, z); box(cab, 0.54, 0.04, 0.54, YEL, 0.24, 1.09, -0.05); }
      if (L >= 5) box(cab, 1.02, 0.05, 0.92, GOLD, 0, 0.02, 0.1);
      info.h = 1.8; em.dust = [[0, 0.4, -0.8]];
      // ruhiger Ablauf (~6 s): graben, Ausleger heben und langsam schwenken, über dem Bunker auskippen, zurückschwenken und absenken
      const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; p.ph = (p.ph || 0) + (on ? dt * 0.16 * (0.7 + 0.3 * st.speed) : 0); const ph = p.ph % 1;
        const sw = ph < 0.3 ? 0 : ph < 0.5 ? sm((ph - 0.3) / 0.2) : ph < 0.72 ? 1 : ph < 0.92 ? 1 - sm((ph - 0.72) / 0.2) : 0;
        const up = ph < 0.25 ? 0 : ph < 0.35 ? sm((ph - 0.25) / 0.1) : ph < 0.85 ? 1 : 1 - sm((ph - 0.85) / 0.12);
        const dig = ph < 0.25 ? Math.sin((ph / 0.25) * Math.PI) : 0;
        p.cab.rotation.y = sw * Math.PI; p.boom.rotation.x = -0.55 - 0.25 * dig + 1.05 * up; p.stick.rotation.x = 1.25 - 0.35 * up + 0.3 * dig;
        p.bucket.rotation.x = ph > 0.52 && ph < 0.7 ? -1.3 * sm((ph - 0.52) / 0.06) : ph < 0.25 ? 0.6 * dig : 0.35; p.load.visible = ph > 0.2 && ph < 0.56; };
    } else if (zi === 2) { // Laugungsbecken: Sprinkler beregnet die Erzhalde, die Lösung läuft ins Sammelbecken
      const hp = cyl(g, 0.15, 0.95, 0.75, oreC, -0.2, 0.37, -0.3, 6); hp.scale.z = 0.75; heap(g, oreC, spot, -0.2, -0.3, 5, 0.6, 21);
      box(g, 2.0, 0.1, 1.7, 0x2a3a36, 0, 0.05, 0); // Folie
      for (const [x, z] of [[-1.0, -0.95], [0.6, -0.95]]) box(g, 0.07, 1.6, 0.07, STEEL, x, 0.8, z);
      box(g, 1.7, 0.07, 0.07, STEEL, -0.2, 1.6, -0.95); pipe(g, [[-0.2, 1.6, -0.95], [-0.2, 1.45, -0.3]], 0.04, 0x9aa3ab);
      const spr = dyn(grp(g, -0.2, 1.4, -0.3), 'spr'); box(spr, 1.3, 0.04, 0.05, 0x9aa3ab, 0, 0, 0); for (const x of [-0.6, 0.6]) cyl(spr, 0.04, 0.02, 0.1, BRASS, x, -0.06, 0, 6);
      const liq = glow(0x2fe0c0, 0x165a50, 'work'); // Sammelbecken
      box(g, 0.9, 0.45, 0.7, 0x5d6168, 0.45, 0.3, 0.55); add(g, PL(0.8, 0.6), liq, 0.45, 0.53, 0.55, -Math.PI / 2);
      pipe(g, [[0.45, 0.55, 0.9], [0.45, 0.8, 1.05], [0.1, 0.8, 1.2]], 0.05, 0x2e7d9a); box(g, 0.3, 0.3, 0.3, 0x3d5a73, 0.95, 0.25, 0.25);
      if (L >= 2) { box(g, 0.5, 0.6, 0.5, 0x5d6168, -0.75, 0.4, 0.6); add(g, PL(0.42, 0.42), liq, -0.75, 0.705, 0.6, -Math.PI / 2); }
      if (L >= 3) { cyl(g, 0.12, 0.12, 0.5, 0x3d5a73, 0.95, 0.65, 0.25, 10); add(g, PL(0.15, 0.08), glow(0x7cff7a, 0x1a3a1a, 'pulse'), 0.95, 0.3, 0.405); }
      if (L >= 4) { box(g, 1.9, 0.05, 0.25, acc, -0.2, 1.68, -0.95); for (const x of [-0.9, 0.5]) box(g, 0.05, 0.05, 0.9, acc, x, 1.66, -0.5); }
      if (L >= 5) for (const y of [0.1, 0.5]) box(g, 0.92, 0.04, 0.72, GOLD, 0.45, y, 0.55);
      info.h = 1.8; em.steam = [[-0.6, 1.3, -0.3], [0.2, 1.3, -0.3]];
      info.anim = (p, st, dt) => { p.spr.rotation.y += dt * (st.work && !st.broken ? 2.5 : 0); };
    } else if (zi === 3) { // Waschrinne: Kiesbett hinten, schräge Holzrinne mit Riffeln, Wasser, ab Stufe 2 Wasserrad
      box(g, 2.0, 0.06, 0.9, 0x6f6040, 0, 0.03, -0.75); heap(g, oreC, spot, 0, -0.75, 7, 0.8, 31, true);
      add(g, PL(1.9, 0.35), lam(0x4fa3d0, { transparent: true, opacity: 0.7 }), 0, 0.075, -0.25, -Math.PI / 2);
      const tr = grp(g, 0, 0.82, 0.05); tr.rotation.x = 0.32;
      box(tr, 0.62, 0.05, 1.9, WOOD2, 0, 0, 0); for (const sx of [-1, 1]) box(tr, 0.05, 0.22, 1.9, WOOD, sx * 0.31, 0.09, 0);
      for (let z = -0.8; z < 0.9; z += 0.2) box(tr, 0.56, 0.04, 0.03, 0x4a3524, 0, 0.04, z);
      const wat = dyn(add(tr, PL(0.54, 1.86), lam(0x6ec6ff, { transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.07, 0, -Math.PI / 2), 'water');
      for (const [x, z, h] of [[-0.3, -0.75, 1.15], [0.3, -0.75, 1.15], [-0.3, 0.75, 0.62], [0.3, 0.75, 0.62]]) box(g, 0.07, h, 0.07, WOOD2, x, h / 2, z);
      box(g, 0.7, 0.35, 0.5, WOOD, 0, 1.3, -0.85); box(g, 0.6, 0.05, 0.4, 0x6f6040, 0, 1.46, -0.85); // Aufgabe-Kasten
      if (L >= 2) { const wh = dyn(grp(g, -0.75, 0.7, -0.5), 'wheel'); add(wh, TO(0.5, 0.05, 6, 20), WOOD2, 0, 0, 0, 0, Math.PI / 2, 0); for (let k = 0; k < 8; k++) box(wh, 0.2, 0.06, 0.18, WOOD, 0, Math.cos(k * 0.785) * 0.5, Math.sin(k * 0.785) * 0.5, k * 0.785); cyl(wh, 0.06, 0.06, 0.25, STEEL, 0, 0, 0, 8, 0, 0, Math.PI / 2); }
      if (L >= 3) { const sh = dyn(grp(g, 0, 1.55, -0.85), 'shake'); for (let x = -0.25; x < 0.3; x += 0.1) box(sh, 0.03, 0.03, 0.42, STEEL2, x, 0, 0); box(g, 0.2, 0.3, 0.2, 0x3d5a73, 0.5, 1.35, -0.85); }
      if (L >= 4) { box(g, 0.6, 0.4, 0.45, 0x5d6168, 0.62, 0.25, 0.8); add(g, PL(0.5, 0.36), lam(0x6ec6ff, { transparent: true, opacity: 0.6 }), 0.62, 0.46, 0.8, -Math.PI / 2); }
      if (L >= 5) for (const sx of [-1, 1]) box(tr, 0.06, 0.04, 1.92, GOLD, sx * 0.31, 0.21, 0);
      heap(g, 0x8a7f6c, spot, 0, 0.95, 3, 0.15, 33, true); info.h = 1.8; em.steam = [[0, 0.6, 0.9]];
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; p.water.visible = on; if (p.wheel) p.wheel.rotation.x += dt * (on ? 2 : 0); if (p.shake) p.shake.position.x = on ? Math.sin(t * 34) * 0.03 : 0; };
    } else if (zi === 4) { // Steinbrecher: Kimberlit-Brocken, Brechbacken, zwei Schwungräder, Förderband zum Bunker
      heap(g, oreC, spot, 0, -0.85, 8, 0.8, 41, true);
      box(g, 1.6, 0.18, 1.3, STEEL2, 0, 0.09, 0.05);
      box(g, 0.95, 0.9, 0.8, 0x4a5a66, 0, 0.62, 0); box(g, 0.97, 0.08, 0.82, acc, 0, 1.08, 0);
      const ch = grp(g, 0, 1.25, -0.45); ch.rotation.x = -0.6; box(ch, 0.8, 0.05, 0.7, STEEL, 0, 0, 0); for (const sx of [-1, 1]) box(ch, 0.05, 0.25, 0.7, STEEL, sx * 0.4, 0.12, 0);
      const jaw = dyn(grp(g, 0, 0.75, 0.1), 'jaw'); box(jaw, 0.7, 0.6, 0.1, 0x7d878d, 0, 0, 0); for (let y = -0.2; y < 0.25; y += 0.1) box(jaw, 0.72, 0.03, 0.04, 0x5d6168, 0, y, -0.06);
      for (const sx of [-1, 1]) { const fw = dyn(grp(g, sx * 0.58, 0.72, 0.05), 'fly'); cyl(fw, 0.42, 0.42, 0.1, 0x3a3d42, 0, 0, 0, 16, 0, 0, Math.PI / 2); box(fw, 0.12, 0.8, 0.1, acc, 0, 0, 0); cyl(fw, 0.08, 0.08, 0.14, BRASS, 0, 0, 0, 8, 0, 0, Math.PI / 2); }
      const bt = grp(g, 0, 0.42, 0.78); bt.rotation.x = 0.15; box(bt, 0.45, 0.05, 0.8, BLK, 0, 0, 0); for (const sx of [-1, 1]) box(bt, 0.04, 0.1, 0.8, STEEL2, sx * 0.24, 0.03, 0);
      box(g, 0.4, 0.35, 0.4, 0x3d5a73, -0.62, 0.35, 0.5); strut(g, [-0.62, 0.45, 0.45], [-0.6, 0.72, 0.05], 0.05, BLK); const ch2 = dyn(grp(bt, 0, 0.08, 0), 'chunks'); heap(ch2, oreC, spot, 0, 0, 3, 0.25, 43, true);
      if (L >= 2) add(g, PL(0.18, 0.08), glow(0x7cff7a, 0x1a3a1a, 'work'), -0.62, 0.4, 0.705);
      if (L >= 3) { for (const sx of [-1, 1]) box(g, 0.08, 1.3, 0.08, YEL, sx * 0.75, 0.75, -0.5); box(g, 1.58, 0.08, 0.08, YEL, 0, 1.4, -0.5); }
      if (L >= 4) beacon(g, 0.7, 1.44, -0.5);
      if (L >= 5) box(g, 0.98, 0.05, 0.84, GOLD, 0, 0.2, 0);
      info.h = 1.6; em.dust = [[0, 0.9, 0.2], [0, 0.5, 0.9]];
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; for (const f of p.all.fly || []) f.rotation.x += dt * (on ? 8 : 0); p.jaw.position.z = 0.1 + (on ? Math.sin(t * 16) * 0.05 : 0); p.chunks.position.z = on ? 0.3 - ((t * 0.5) % 0.6) : 0; p.chunks.visible = on; };
    } else if (zi === 5) { // Förderschacht: Schachtloch mit Holzkranz, Fördergerüst mit Seilscheibe, Kübel fährt auf und ab
      add(g, geo('cirSh', () => new T3.CircleGeometry(0.55, 16)), basic(0x050505), 0, 0.03, -0.25, -Math.PI / 2);
      for (const [x, z, w, d] of [[0, -0.88, 1.5, 0.2], [0, 0.38, 1.5, 0.2], [-0.68, -0.25, 0.2, 1.1], [0.68, -0.25, 0.2, 1.1]]) box(g, w, 0.16, d, WOOD2, x, 0.08, z);
      heap(g, oreC, spot, 0.75, 0.55, 4, 0.3, 51, true);
      const H = [2.2, 2.4, 2.7, 2.9, 3.2][L - 1];
      for (const sx of [-1, 1]) { strut(g, [sx * 0.7, 0.15, -0.85], [sx * 0.12, H, -0.25], 0.09, L >= 3 ? STEEL : WOOD2); strut(g, [sx * 0.7, 0.15, 0.35], [sx * 0.12, H, -0.25], 0.09, L >= 3 ? STEEL : WOOD2); }
      box(g, 0.4, 0.1, 0.3, DARK, 0, H, -0.25);
      const sh = dyn(grp(g, 0, H + 0.25, -0.25), 'sheave'); add(sh, TO(0.28, 0.04, 6, 18), 0xc62828, 0, 0, 0, 0, Math.PI / 2, 0); for (let k = 0; k < 3; k++) box(sh, 0.03, 0.54, 0.03, STEEL2, 0, 0, 0, k * 1.05, 0, 0);
      const rp = dyn(add(g, C(0.015, 0.015, 1, 4), BLK, 0, H, -0.25), 'rope');
      const bu = dyn(grp(g, 0, 0.6, -0.25), 'bucket'); cyl(bu, 0.24, 0.2, 0.34, 0x6d7178, 0, 0, 0, 10); add(bu, TO(0.2, 0.02, 4, 12), STEEL2, 0, 0.25, 0, 0, Math.PI / 2, 0);
      box(g, 0.6, 0.55, 0.5, 0x5a4a3a, -0.6, 0.3, 0.75); const dr = dyn(grp(g, -0.6, 0.65, 0.75), 'drum'); cyl(dr, 0.16, 0.16, 0.45, acc, 0, 0, 0, 12, 0, 0, Math.PI / 2);
      if (L >= 2) add(g, PL(0.2, 0.1), glow(0xfff2c0, 0x3a3020, 'work'), -0.6, 0.35, 1.005);
      if (L >= 4) beacon(g, 0, H + 0.1, 0.0);
      if (L >= 5) { add(sh, TO(0.3, 0.02, 4, 18), GOLD, 0, 0, 0, 0, Math.PI / 2, 0); }
      info.h = H + 0.5; em.dust = [[0, 0.2, -0.25]];
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; p.ph = (p.ph || 0) + (on ? dt * 0.4 * (0.6 + 0.4 * st.speed) : 0); const y = 0.2 + Math.abs(Math.sin(p.ph * Math.PI)) * (H - 0.9);
        p.bucket.position.y = y; p.bucket.rotation.x = y > H - 1.1 ? (y - (H - 1.1)) * 1.4 : 0; p.rope.position.y = (H + y + 0.2) / 2; p.rope.scale.y = Math.max(0.05, H - y - 0.2); p.sheave.rotation.x += on ? dt * 3 : 0; p.drum.rotation.x += on ? dt * 3 : 0; };
    } else if (zi === 6) { // Schrämfräse: Raupe mit Ausleger, rotierende Schneidwalze im Flöz, Ladeband nach vorn
      for (let k = 0; k < 4; k++) box(g, 2.0 - k * 0.15, 0.22, 0.5, k % 2 ? 0x3a3432 : oreC, 0, 0.11 + k * 0.22, -0.85);
      heap(g, oreC, spot, 0, -0.55, 4, 0.7, 61, true);
      for (const sz of [-1, 1]) { box(g, 1.2, 0.3, 0.3, BLK, 0, 0.17, 0.35 + sz * 0.38); for (let x = -0.55; x < 0.6; x += 0.15) box(g, 0.05, 0.04, 0.32, STEEL2, x, 0.33, 0.35 + sz * 0.38); }
      box(g, 1.0, 0.45, 0.9, 0x4a6a8a, 0, 0.55, 0.35); box(g, 1.02, 0.07, 0.92, acc, 0, 0.8, 0.35); box(g, 0.4, 0.35, 0.4, 0x22303a, 0.3, 0.95, 0.5);
      const bm = dyn(grp(g, 0, 0.8, -0.05), 'boom'); box(bm, 0.28, 0.28, 0.75, 0x4a6a8a, 0, 0, -0.35);
      const cut = dyn(grp(bm, 0, 0, -0.78), 'cut'); cyl(cut, 0.24, 0.24, 0.6, 0x7d878d, 0, 0, 0, 10, 0, 0, Math.PI / 2); for (let k = 0; k < 10; k++) { const a = k * 0.63; box(cut, 0.06, 0.1, 0.06, 0xd0d4d8, -0.25 + (k % 5) * 0.12, Math.cos(a) * 0.26, Math.sin(a) * 0.26, a); }
      const ld = grp(g, 0, 0.5, 0.95); ld.rotation.x = -0.2; box(ld, 0.4, 0.05, 0.55, BLK, 0, 0, 0);
      if (L >= 2) for (const sx of [-0.35, 0.35]) add(g, B(0.1, 0.08, 0.04), glow(0xfff2c0, 0x3a3020, 'work'), sx, 0.6, -0.11);
      if (L >= 3) { const fn = dyn(fan(g, 0.18), 'fan'); fn.position.set(-0.3, 0.6, 0.81); }
      if (L >= 4) beacon(g, -0.35, 0.84, 0.6);
      if (L >= 5) box(g, 1.04, 0.04, 0.94, GOLD, 0, 0.34, 0.35);
      info.h = 1.4; em.spark = [[0, 0.8, -0.85]]; em.dust = [[0, 0.6, -0.8]];
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; p.cut.rotation.x += dt * (on ? 12 : 0); p.boom.rotation.x = on ? Math.sin(t * 1.3) * 0.3 : 0; if (p.fan) p.fan.rotation.z += dt * (on ? 12 : 1); };
    } else { // Kristall-Laser: leuchtender Kristallhaufen, Laser-Kopf auf Dreibein mit Strahl, Energiezelle, Kühlrippen
      const cm = lam(spot, { emissive: spot, emissiveIntensity: 0.9 });
      for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 0.2 + (k % 3) * 0.22; add(g, geo('crysO', () => new T3.OctahedronGeometry(0.12, 0)), cm, Math.cos(a) * r, 0.35, -0.75 + Math.sin(a) * r * 0.5, Math.sin(k) * 0.4, k, Math.cos(k) * 0.4).scale.set(1.6, 3.5 + (k % 3), 1.6); }
      heap(g, oreC, spot, 0, -0.75, 5, 0.7, 71, true);
      for (let k = 0; k < 3; k++) { const a = k * 2.09 + 0.3; strut(g, [Math.cos(a) * 0.6, 0.05, 0.45 + Math.sin(a) * 0.5], [0, 1.15, 0.45], 0.06, STEEL); }
      const hd = dyn(grp(g, 0, 1.25, 0.45), 'head'); box(hd, 0.36, 0.3, 0.55, 0x2e3338, 0, 0, 0); for (let k = 0; k < 4; k++) box(hd, 0.4, 0.03, 0.4, STEEL2, 0, -0.12 + k * 0.08, 0.1);
      cyl(hd, 0.08, 0.1, 0.25, acc, 0, -0.05, -0.36, 10, Math.PI / 2); const bm = dyn(add(hd, C(0.035, 0.035, 1.35, 6), glow(0xff8af0, 0x3a1030, 'work'), 0, -0.33, -0.6, 1.01), 'beam');
      box(g, 0.45, 0.5, 0.45, 0x3a2a3a, 0.75, 0.25, 0.65); add(g, PL(0.3, 0.3), glow(0xff5ad8, 0x4a1040, 'pulse'), 0.75, 0.3, 0.876);
      if (L >= 3) for (let k = 0; k < 4; k++) box(g, 0.05, 0.4, 0.45, STEEL2, 0.55 + k * 0.13, 0.75, 0.65);
      if (L >= 4) beacon(g, 0.75, 0.52, 0.5);
      if (L >= 5) add(hd, TO(0.2, 0.025, 4, 14), GOLD, 0, 0, 0.05, Math.PI / 2);
      info.h = 1.7; em.spark = [[0, 0.5, -0.75]];
      info.anim = (p, st, dt, t) => { const on = st.work && !st.broken; p.beam.visible = on; p.beam.scale.x = p.beam.scale.z = 1 + Math.sin(t * 25) * 0.35; p.head.rotation.y = Math.sin(t * 0.9) * 0.35; };
    }
    alarmLamp(g, -0.9, 0.12, 0.85);
  }));

  // Deko je Mine (lokal zur Minenmitte): gibt jeder Mine ihren eigenen Charakter
  MODELS.decor = (zi, oreC, spot, key) => make('decor' + (key ?? zi), (g, info) => {
    const A = [4.7, 6.5], B2 = [11.7, 5.6], cm = lam(spot, { emissive: spot, emissiveIntensity: 0.6 });
    const barrel = (x, z, c) => { cyl(g, 0.26, 0.26, 0.62, c, x, 0.31, z, 12); for (const y of [0.12, 0.5]) cyl(g, 0.275, 0.275, 0.04, STEEL2, x, y, z, 12); };
    const cart = (x, z) => { box(g, 1.0, 0.45, 0.6, 0x6b4a2c, x, 0.42, z); for (const sx of [-0.32, 0.32]) for (const sz of [-0.3, 0.3]) cyl(g, 0.12, 0.12, 0.06, STEEL2, x + sx, 0.15, z + sz, 8, Math.PI / 2); heap(g, oreC, spot, x, z, 4, 0.3, zi * 7 + 3); };
    if (zi === 0) { for (let k = 0; k < 3; k++) box(g, 0.55, 0.3, 0.4, 0x3a3328, A[0] + (k % 2) * 0.3, 0.15 + Math.floor(k / 2) * 0.3, A[1] + (k % 2) * 0.1); barrel(B2[0], B2[1], 0x3a3d42); }
    else if (zi === 1) { cart(A[0], A[1]); for (let k = 0; k < 3; k++) box(g, 0.06, 1.1, 0.06, WOOD2, B2[0] - 0.2 + k * 0.15, 0.55, B2[1], 0, 0, -0.2 + k * 0.2); box(g, 0.3, 0.05, 0.25, STEEL, B2[0] - 0.2, 0.05, B2[1]); }
    else if (zi === 2) { for (const [x, z, s] of [[A[0], A[1], 1], [A[0] + 1.2, A[1] - 0.4, 0.6]]) { const pd = add(g, geo('cirP', () => new T3.CircleGeometry(0.6, 14)), lam(0x2fb59a, { transparent: true, opacity: 0.75 }), x, 0.015, z, -Math.PI / 2); pd.scale.set(s * 1.3, s, 1); } barrel(B2[0], B2[1], 0x2e7d5a); barrel(B2[0] - 0.6, B2[1] + 0.2, 0x2e7d5a); }
    else if (zi === 3) { add(g, PL(25, 0.7), lam(0x4f9fd0, { transparent: true, opacity: 0.8 }), 0, 0.02, -9.95, -Math.PI / 2); for (let x = -12; x < 12.5; x += 1.6) add(g, geo('rockD2', () => new T3.DodecahedronGeometry(0.42, 0)), 0x7a6f62, x, 0.08, -9.55 - (x * 7 % 3) * 0.05, x, x * 2, 0).scale.set(0.4, 0.25, 0.35);
      cyl(g, 0.35, 0.3, 0.08, 0x6d7178, A[0], 0.25, A[1], 14); box(g, 0.06, 0.5, 0.06, WOOD2, A[0] - 0.1, 0.25, A[1]); heap(g, oreC, spot, A[0] + 0.6, A[1], 3, 0.2, 9, true); barrel(B2[0], B2[1], WOOD); }
    else if (zi === 4) { for (let k = 0; k < 4; k++) { box(g, 0.5, 0.3, 0.35, 0xc62828, A[0] + (k % 2) * 0.52, 0.15 + Math.floor(k / 2) * 0.3, A[1]); box(g, 0.25, 0.08, 0.36, 0xf2e8d0, A[0] + (k % 2) * 0.52, 0.17 + Math.floor(k / 2) * 0.3, A[1]); }
      cyl(g, 0.04, 0.04, 1.2, WOOD2, B2[0], 0.6, B2[1], 6); add(g, B(0.5, 0.5, 0.04), 0xf2c21a, B2[0], 1.2, B2[1] + 0.03, 0, 0, Math.PI / 4); }
    else if (zi === 5) { cart(A[0], A[1]); for (let k = 0; k < 4; k++) box(g, 1.4, 0.14, 0.18, WOOD2, B2[0], 0.07 + k * 0.14, B2[1] + (k % 2) * 0.05); }
    else if (zi === 6) { cyl(g, 0.45, 0.45, 0.4, 0x6b4a2c, A[0], 0.45, A[1], 14, Math.PI / 2); cyl(g, 0.3, 0.3, 0.42, 0x1d1d1f, A[0], 0.45, A[1], 14, Math.PI / 2); box(g, 0.7, 0.9, 0.5, 0x5d6168, B2[0], 0.45, B2[1]); add(g, PL(0.2, 0.2), glow(0xffe07a, 0x3a3010, 'pulse'), B2[0], 0.7, B2[1] + 0.255); }
    else if (zi === 7) { for (const [x, z, s] of [[A[0], A[1], 1], [A[0] + 0.5, A[1] + 0.2, 0.7], [B2[0], B2[1], 0.9]]) add(g, geo('crysO', () => new T3.OctahedronGeometry(0.12, 0)), cm, x, 0.35 * s, z, 0.2, x, 0.3).scale.set(1.8 * s, 3.5 * s, 1.8 * s);
      add(g, geo('cirP', () => new T3.CircleGeometry(0.6, 14)), glow(0xff5a1a, 0x5a1a08, 'pulse'), A[0] + 1.4, 0.016, A[1] - 0.5, -Math.PI / 2); }
    info.r = 0; info.emit = zi === 7 ? { steam: [[A[0] + 1.4, 0.2, A[1] - 0.5]] } : zi === 2 ? { steam: [[A[0], 0.1, A[1]]] } : {};
  });

  // Greifarm mit 2 Gelenken und Zange
  MODELS.arm = (L, kind) => make('arm' + L + kind, (g, info) => {
    const sc = [0.86, 0.94, 1.0, 1.06, 1.14][L - 1], col = kind === 'out' ? [0x2f7fb8, 0x2a8f8a, 0x7a4fb0, 0xb0402f, 0x2e3338][L - 1] : [0xd9822b, 0xd4b020, 0x4a7a9a, 0x3e8f5a, 0x2e3338][L - 1];
    const a1 = 1.0 * sc, a2 = 0.95 * sc, shY = 0.8 * sc, claw = 0.32 * sc;
    cyl(g, 0.46 * sc, 0.5 * sc, 0.14, STEEL2, 0, 0.07, 0, 8); rivets(g, -0.3, 0.3, 0.12, 0.47 * sc, 4);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(g, S(0.035, 6, 4), RIVET, Math.cos(a) * 0.4 * sc, 0.15, Math.sin(a) * 0.4 * sc); }
    const yaw = dyn(grp(g, 0, 0.14, 0), 'yaw');
    cyl(yaw, 0.32 * sc, 0.36 * sc, 0.22, col, 0, 0.11, 0, 12); box(yaw, 0.3 * sc, 0.34 * sc, 0.3 * sc, DARK, -0.22 * sc, 0.32, 0);
    box(yaw, 0.22 * sc, (shY - 0.14) * 0.9, 0.22 * sc, col, 0, (shY - 0.14) / 2 + 0.1, 0);
    const sh = dyn(grp(yaw, 0, shY - 0.14, 0), 'sh');
    cyl(sh, 0.15 * sc, 0.15 * sc, 0.36 * sc, DARK, 0, 0, 0, 12, 0, 0, Math.PI / 2);
    box(sh, 0.18 * sc, 0.16 * sc, a1, col, 0, 0, a1 / 2); box(sh, 0.2 * sc, 0.04, a1 * 0.7, ACC[L - 1] === GOLD ? GOLD : BLK, 0, 0.09 * sc, a1 / 2);
    rod(sh, [0.13 * sc, -0.08, 0.05], [0.13 * sc, -0.02, a1 * 0.7], 0.035, 0x9aa3ab); rod(sh, [0.13 * sc, -0.1, 0.05], [0.13 * sc, -0.06, a1 * 0.35], 0.05, DARK);
    const el = dyn(grp(sh, 0, 0, a1), 'el');
    cyl(el, 0.12 * sc, 0.12 * sc, 0.3 * sc, DARK, 0, 0, 0, 12, 0, 0, Math.PI / 2);
    box(el, 0.14 * sc, 0.13 * sc, a2, col, 0, 0, a2 / 2);
    rod(el, [-0.11 * sc, 0.06, 0.05], [-0.11 * sc, 0.02, a2 * 0.75], 0.03, 0x9aa3ab);
    const wr = dyn(grp(el, 0, 0, a2), 'wr');
    cyl(wr, 0.09 * sc, 0.09 * sc, 0.2 * sc, DARK, 0, 0, 0, 10, 0, 0, Math.PI / 2);
    box(wr, 0.22 * sc, 0.1 * sc, 0.16 * sc, STEEL, 0, 0, 0.1 * sc);
    const f1 = dyn(grp(wr, 0.08 * sc, 0, 0.16 * sc), 'f1'), f2 = dyn(grp(wr, -0.08 * sc, 0, 0.16 * sc), 'f2');
    for (const f of [f1, f2]) { box(f, 0.04, 0.08 * sc, claw, STEEL2, 0, 0, claw / 2); box(f, 0.05, 0.08 * sc, 0.06, 0x9aa3ab, 0, 0, claw - 0.03); }
    alarmLamp(g, 0.3 * sc, 0.14, -0.3 * sc);
    Object.assign(info, { r: 0.5 * sc, a1, a2, shY, claw, sc });
  });
  // Arm auf einen Punkt richten (lokale Koordinaten relativ zum Fuß); open 0..1
  TM.armPose = (m, x, y, z, open = 0.5) => {
    const I = m.info, p = m.p, r = Math.hypot(x, z), yaw = Math.atan2(x, z);
    p.yaw.rotation.y = yaw;
    const h = y + I.claw - I.shY; let d = Math.hypot(r, h); const dmax = I.a1 + I.a2 - 0.02, dmin = Math.abs(I.a1 - I.a2) + 0.05; d = Math.max(dmin, Math.min(dmax, d));
    const a1 = Math.atan2(h, r) + Math.acos(Math.max(-1, Math.min(1, (I.a1 * I.a1 + d * d - I.a2 * I.a2) / (2 * I.a1 * d))));
    const gam = Math.acos(Math.max(-1, Math.min(1, (I.a1 * I.a1 + I.a2 * I.a2 - d * d) / (2 * I.a1 * I.a2)))), bend = Math.PI - gam;
    p.sh.rotation.x = -a1; p.el.rotation.x = bend; p.wr.rotation.x = Math.PI / 2 + (a1 - bend);
    const o = 0.04 + open * 0.08 * I.sc; p.f1.position.x = o; p.f2.position.x = -o;
  };
  // Spitze der Zange in Weltkoordinaten
  const _w = new T3.Vector3();
  TM.armTip = (m) => { m.g.updateMatrixWorld(true); _w.set(0, 0, 0.16 * m.info.sc + m.info.claw * 0.8); return m.p.wr.localToWorld(_w.clone()); };

  // Bandfläche entlang +x mit Längs-UV
  const beltPlane = (len, w) => { const pg = new T3.PlaneGeometry(len, w); const uv = pg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * (len / 0.8)); return pg; };
  // Brückenfläche (Breite w entlang x, Länge entlang y): u läuft entlang der Länge
  TM.bridgeGeo = (w, len) => geo('bridgeG' + r2(w) + ',' + r2(len), () => { const pg = new T3.PlaneGeometry(w, len), uv = pg.attributes.uv; for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, v * (len / 0.8), u); } return pg; });
  // Laufband (gerade, entlang +x, Teile laufen nach −x)
  MODELS.belt = (len, wide, type) => {
    const g = new T3.Group(), w = wide ? 1.0 : 0.8, y = 0.5;
    add(g, beltPlane(len, w - 0.08), TM.beltMat(type || (wide ? 'main' : 'ore')), len / 2, y + 0.02, 0, -Math.PI / 2);
    for (const sz of [-1, 1]) { box(g, len, 0.16, 0.08, STEEL2, len / 2, y - 0.02, sz * w / 2); if (wide) warnBand(g, len, 0.06, 0.02, len / 2, y + 0.02, sz * (w / 2 + 0.045)); }
    box(g, len, 0.06, w - 0.1, DARK, len / 2, y - 0.08, 0);
    for (let x = 0.4; x < len; x += 1.4) { for (const sz of [-1, 1]) box(g, 0.08, y, 0.08, STEEL, x, y / 2, sz * (w / 2 - 0.05)); box(g, 0.06, 0.06, w, STEEL2, x, 0.18, 0); }
    for (const x of [0, len]) cyl(g, 0.11, 0.11, w, STEEL, x, y - 0.02, 0, 10, Math.PI / 2);
    if (wide) for (let x = 6.5; x < len - 1; x += 13) { box(g, 0.6, 0.45, 0.4, 0x3d5a73, x, 0.25, w / 2 + 0.28); add(g, PL(0.2, 0.06), lam(0x7cff7a, { emissive: 0x3ad13a }), x + 0.15, 0.38, w / 2 + 0.485); }
    bake(g, false); return g;
  };
  // Rollenrutsche entlang +z (leicht abfallend)
  MODELS.rutsche = (len) => {
    const g = new T3.Group(), y0 = 0.8, y1 = 0.45, w = 0.7, ang = Math.atan2(y0 - y1, len);
    const in1 = grp(g, 0, (y0 + y1) / 2, len / 2); in1.rotation.x = ang;
    for (const sx of [-1, 1]) box(in1, 0.06, 0.12, len, STEEL2, sx * w / 2, 0, 0);
    for (let z = -len / 2 + 0.12; z < len / 2; z += 0.22) cyl(in1, 0.045, 0.045, w - 0.06, 0x9aa3ab, 0, 0.02, z, 8, 0, 0, Math.PI / 2);
    for (let z = 0.3; z < len; z += 1.6) { const yy = y0 + (y1 - y0) * (z / len); for (const sx of [-1, 1]) box(g, 0.06, yy, 0.06, STEEL, sx * (w / 2 - 0.02), yy / 2, z); }
    bake(g, false); g.userData.y0 = y0; g.userData.y1 = y1; return g;
  };

  // Hochband auf Stahlstützen (bringt die Kisten der Ebene 2 zum Bahnhof), entlang +x
  MODELS.hochband = (len, cols, y) => {
    const g = new T3.Group(), w = 1.0, yb = y - 0.62, zf = w / 2 - 0.02;
    add(g, beltPlane(len, w - 0.08), TM.beltMat('hoch'), len / 2, y + 0.02, 0, -Math.PI / 2);
    for (const sz of [-1, 1]) box(g, len, 0.16, 0.08, STEEL2, len / 2, y - 0.02, sz * w / 2);
    warnBand(g, len, 0.06, 0.02, len / 2, y + 0.02, w / 2 + 0.045);
    box(g, len, 0.06, w - 0.1, DARK, len / 2, y - 0.08, 0);
    // Fachwerkträger vorne, Vollwandträger hinten
    box(g, len, 0.08, 0.08, STEEL, len / 2, yb, zf); box(g, len, 0.5, 0.06, STEEL2, len / 2, y - 0.35, -zf);
    for (let x = 0, k = 0; x < len - 0.45; x += 0.9, k++) strut(g, [x, k % 2 ? y - 0.1 : yb, zf], [Math.min(len, x + 0.9), k % 2 ? yb : y - 0.1, zf], 0.05, STEEL2);
    for (let x = 0.45; x < len; x += 1.8) box(g, 0.05, 0.05, w, STEEL2, x, yb, 0);
    // Geländer
    for (const sz of [-1, 1]) box(g, len, 0.04, 0.04, YEL, len / 2, y + 0.36, sz * (w / 2 + 0.03));
    for (let x = 0.3; x < len; x += 2.2) for (const sz of [-1, 1]) box(g, 0.035, 0.36, 0.035, YEL, x, y + 0.18, sz * (w / 2 + 0.03));
    // Stützen mit Kopfstreben
    for (const cx of cols) {
      box(g, 0.24, yb - 0.05, 0.24, STEEL, cx, (yb - 0.05) / 2, 0); box(g, 0.5, 0.06, 0.5, STEEL2, cx, 0.03, 0); warnBand(g, 0.25, 0.3, 0.25, cx, 0.35, 0);
      box(g, 0.34, 0.1, w + 0.24, STEEL2, cx, yb - 0.05, 0);
      for (const sx of [-1, 1]) strut(g, [cx, yb - 1.1, 0], [cx + sx * 0.85, yb - 0.06, 0], 0.07, STEEL2);
    }
    for (let x = 8; x < len - 4; x += 16) { box(g, 0.6, 0.42, 0.36, 0x3d5a73, x, y - 0.3, w / 2 + 0.24); add(g, PL(0.2, 0.06), lam(0x7cff7a, { emissive: 0x3ad13a }), x + 0.15, y - 0.2, w / 2 + 0.425); }
    bake(g, false); return g;
  };
  // Kisten-Aufzug: Hebeband mit Mitnehmern, bringt die Kisten von der Ebene 2 hinauf aufs Hochband
  MODELS.crateLift = (H) => make('cliftT' + H, (g, info) => {
    const top = H + 0.6;
    box(g, 1.7, 0.2, 1.7, STEEL2, 0, 0.1, 0); warnBand(g, 1.7, 0.06, 0.02, 0, 0.16, 0.86); box(g, 1.0, 0.03, 1.0, BLK, 0, 0.215, 0);
    for (const [x, z] of [[-0.66, -0.66], [0.66, -0.66], [-0.66, 0.66], [0.66, 0.66]]) box(g, 0.12, top, 0.12, STEEL, x, top / 2, z);
    for (let yy = 1.2; yy < top - 0.9; yy += 1.2) { for (const sz of [-1, 1]) box(g, 1.32, 0.06, 0.06, STEEL2, 0, yy, sz * 0.66); for (const sx of [-1, 1]) box(g, 0.06, 0.06, 1.32, STEEL2, sx * 0.66, yy, 0); }
    for (let yy = 0.2; yy < top - 1.15; yy += 1.2) { strut(g, [0.66, yy, -0.66], [0.66, yy + 1.2, 0.66], 0.04, STEEL2); strut(g, [-0.66, yy, 0.66], [-0.66, yy + 1.2, -0.66], 0.04, STEEL2); }
    const bg = new T3.PlaneGeometry(0.8, H), uv = bg.attributes.uv; for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, (1 - v) * (H / 0.8), u); }
    add(g, bg, TM.beltMat('lift'), 0, 0.2 + H / 2, -0.5); box(g, 0.92, H, 0.06, DARK, 0, 0.2 + H / 2, -0.56);
    for (const yy of [0.35, H + 0.05]) cyl(g, 0.12, 0.12, 0.9, STEEL, 0, yy, -0.5, 10, 0, 0, Math.PI / 2);
    box(g, 1.7, 0.45, 1.7, DARK, 0, top + 0.2, 0); box(g, 0.7, 0.4, 0.5, 0x3d5a73, 0.3, top + 0.62, -0.3); add(g, PL(0.2, 0.06), glow(0x7cff7a, 0x1a3a1a, 'pulse'), 0.3, top + 0.64, -0.045);
    beacon(g, -0.55, top + 0.42, 0.55);
    info.r = 0.95; info.h = top + 0.6;
  });
  // Kistenschacht am Stationsgebäude: hier fallen die Hochband-Kisten hinein
  MODELS.dropShaft = (H) => make('shaft' + H, (g, info) => {
    const top = H + 0.8;
    add(g, B(1.1, top, 1.1), plateM(), 0, top / 2, 0);
    for (const [x, z] of [[-0.57, -0.57], [0.57, -0.57], [-0.57, 0.57], [0.57, 0.57]]) box(g, 0.1, top + 0.1, 0.1, STEEL2, x, (top + 0.1) / 2, z);
    box(g, 1.26, 0.12, 1.26, DARK, 0, top + 0.06, 0); box(g, 0.06, 0.72, 0.9, BLK, 0.555, H + 0.36, 0);
    warnBand(g, 1.12, 0.08, 0.02, 0, H - 0.12, 0.56); warnBand(g, 1.12, 0.08, 0.02, 0, 1.2, 0.56);
    beacon(g, 0, top + 0.12, 0);
    info.r = 0.7; info.h = top;
  });

  // Hand-Trichter, Palette, Verladerampe, Kassentisch
  MODELS.trichter = () => make('trichter', (g, info) => {
    box(g, 1.7, 0.1, 1.7, 0x3a3d42, 0, 0.05, 0);
    for (const [x, z, w, d] of [[0, 0.82, 1.76, 0.1], [0, -0.82, 1.76, 0.1], [0.82, 0, 0.1, 1.76], [-0.82, 0, 0.1, 1.76]]) box(g, w, 0.42, d, 0x5d6168, x, 0.26, z);
    for (const [x, z] of [[0.82, 0.82], [-0.82, 0.82], [0.82, -0.82], [-0.82, -0.82]]) box(g, 0.16, 0.5, 0.16, 0x45484e, x, 0.25, z);
    warnBand(g, 1.76, 0.06, 0.02, 0, 0.5, 0.875); info.r = 0;
  });
  MODELS.palette = () => make('palette', (g, info) => {
    for (const z of [-0.6, 0, 0.6]) box(g, 1.7, 0.12, 0.18, WOOD2, 0, 0.06, z);
    for (let k = 0; k < 6; k++) box(g, 0.24, 0.05, 1.6, k % 2 ? WOOD : 0x9c7748, -0.7 + k * 0.28, 0.145, 0); info.r = 0;
  });
  MODELS.dock = () => make('dock', (g, info) => {
    box(g, 2, 0.22, 2, WOOD2, 0, 0.11, 0); for (let k = 0; k < 6; k++) box(g, 1.98, 0.04, 0.3, k % 2 ? WOOD : 0x9c7748, 0, 0.24, -0.82 + k * 0.33);
    for (const [x, z] of [[0.95, 0.95], [-0.95, 0.95], [0.95, -0.95], [-0.95, -0.95]]) box(g, 0.14, 0.7, 0.14, WOOD2, x, 0.35, z);
    info.r = 0;
  });
  MODELS.kasse = () => make('kasse', (g, info) => {
    box(g, 2, 0.1, 1.3, WOOD, 0, 0.55, 0); for (const [x, z] of [[0.85, 0.5], [-0.85, 0.5], [0.85, -0.5], [-0.85, -0.5]]) box(g, 0.12, 0.55, 0.12, WOOD2, x, 0.27, z);
    box(g, 0.6, 0.32, 0.45, 0x3a3d42, 0.62, 0.76, -0.3); box(g, 0.5, 0.12, 0.3, 0x2e7d32, 0.62, 0.98, -0.36); info.r = 0;
  });
  // Rohrpost-Leitung: Glasrohr entlang einer Punktliste mit Messing-Knien und Stahlmanschetten.
  // opt.wall: z der Wand für Wandhalter, opt.joints: Abzweig-Muffen, opt.caps: Endkappen
  const tglass = () => MS.tglass || (MS.tglass = new T3.MeshPhongMaterial({ color: 0x9fd4f0, transparent: true, opacity: 0.42, shininess: 80, depthWrite: false }));
  TM.tubeRun = (p, pts, r = 0.17, opt = {}) => {
    const g = grp(p), d = new T3.Vector3();
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1]; d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length(); if (len < 0.01) continue; d.normalize();
      add(g, C(r, r, len, 12, true), tglass(), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).quaternion.setFromUnitVectors(_u, d);
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const nc = Math.floor(len / 2.6);
      for (let j = 1; j <= nc; j++) { const t = j / (nc + 1); strut(g, at(t - 0.04 / len), at(t + 0.04 / len), r * 2.3, STEEL2, true); }
      const flat = Math.abs(d.y) < 0.5;
      if (flat && opt.wall != null) for (let s2 = 1.5; s2 < len; s2 += 4) { const q = at(s2 / len); strut(g, [q[0], q[1], q[2] - r], [q[0], q[1], opt.wall], 0.07, STEEL2); box(g, 0.3, 0.3, 0.06, STEEL2, q[0], q[1], opt.wall); }
    }
    for (let k = 1; k < pts.length - 1; k++) add(g, S(r * 1.35, 10, 8), BRASS, pts[k][0], pts[k][1], pts[k][2]);
    for (const q of opt.joints || []) add(g, S(r * 1.5, 10, 8), BRASS, q[0], q[1], q[2]);
    if (opt.caps) for (const q of [pts[0], pts[pts.length - 1]]) add(g, S(r * 1.3, 10, 8), BRASS, q[0], q[1], q[2]);
    bake(g, false); return g;
  };
  // Rohrpost an der Kasse: Saugkasten, Steigrohr hinauf, Knie, Zweig 16 Einheiten nach hinten zum Sammelrohr an der Rückwand
  MODELS.tube = () => make('tube2', (g, info) => {
    box(g, 0.6, 0.9, 0.6, STEEL, 0, 0.45, 0); box(g, 0.62, 0.08, 0.62, BRASS, 0, 0.9, 0); add(g, PL(0.3, 0.2), glow(0x7cff7a, 0x1a3a1a, 'work'), 0, 0.6, 0.305);
    cyl(g, 0.21, 0.21, 0.14, BRASS, 0, 1.0, 0, 14);
    TM.tubeRun(g, [[0, 0.9, 0], [0, 7.0, 0], [0, 7.0, -16.0]], 0.17);
    info.r = 0.4; info.shadow = false;
  });

  // Öfen und Maschinen der 8 Minen, Stufe 1–5
  MODELS.oven = (zi, L) => make('oven' + zi + '_' + L, (g, info) => {
    const sc = 1 + (L - 1) * 0.04, em = (info.emit = { smoke: [], steam: [], spark: [] });
    const root = grp(g); root.scale.setScalar(sc);
    const hot = glow(0xff8a1a, 0x4a1a08, 'work');
    if (zi === 0) { // Kohle-Ofen (Schamott, Stahlbänder, glühendes Gitter)
      box(root, 3.1, 0.3, 2.5, STEEL, 0, 0.15, 0); for (const sx of [-1, 1]) box(root, 0.5, 0.32, 2.3, STEEL2, sx * 1.25, 0.16, 0, 0, 0, sx * -0.25);
      add(root, B(2.7, 1.9, 1.9), brickM(), 0, 1.25, 0);
      for (const y of [0.42, 2.12]) box(root, 2.8, 0.2, 2.0, STEEL, 0, y, 0);
      for (const [x, z] of [[1.37, 0.97], [-1.37, 0.97], [1.37, -0.97], [-1.37, -0.97]]) box(root, 0.2, 1.95, 0.2, STEEL2, x, 1.25, z);
      for (const y of [0.15, 0.42, 2.12]) rivets(root, -1.2, 1.2, y, y < 0.3 ? 1.26 : 1.01, 9);
      const hood = cyl(root, 0.95, 1.75, 0.7, 0x525d64, 0, 2.57, 0, 4); hood.rotation.y = Math.PI / 4; hood.scale.set(1.08, 1, 0.78);
      add(root, HS(0.6), STEEL2, 0.55, 2.9, -0.3); cyl(root, 0.36, 0.42, 2.4, STEEL, 0.55, 4.0, -0.3, 12); for (const y of [3.2, 4.4]) cyl(root, 0.48, 0.48, 0.12, STEEL2, 0.55, y, -0.3, 12);
      const vent = glow(0xff7a18, 0x3a1206, 'work'), bars = glow(0xff5a10, 0x3a1004, 'work', 0x1e262c);
      add(root, geo('cirT', () => new T3.CircleGeometry(0.34, 14)), vent, 0.55, 5.21, -0.3, -Math.PI / 2);
      box(root, 1.7, 1.2, 0.12, DARK, 0, 1.2, 0.97); box(root, 1.86, 0.1, 0.16, STEEL, 0, 1.84, 0.99);
      add(root, PL(1.36, 0.88), hot, 0, 1.2, 1.03);
      for (let k = 0; k < 6; k++) add(root, B(0.07, 0.92, 0.07), bars, -0.55 + k * 0.22, 1.2, 1.08);
      for (const y of [0.92, 1.48]) add(root, B(1.42, 0.07, 0.07), bars, 0, y, 1.08);
      add(root, PL(1.36, 0.16), hot, 0, 0.36, 1.03); for (let k = 0; k < 9; k++) add(root, B(0.05, 0.2, 0.05), bars, -0.6 + k * 0.15, 0.36, 1.07);
      for (const sx of [1, -1]) for (let k = 0; k < 3; k++) add(root, PL(0.7, 0.07), vent, sx * 1.37, 1.25 + k * 0.17, 0.1, 0, sx * Math.PI / 2, 0);
      box(root, 0.55, 0.55, 0.8, STEEL, 1.55, 0.75, 0.2);
      em.smoke.push([0.55 * sc, 5.3 * sc, -0.3 * sc]);
      if (L >= 2) { cyl(root, 0.24, 0.28, 1.9, STEEL, -0.8, 3.4, -0.55, 10); cyl(root, 0.32, 0.32, 0.1, STEEL2, -0.8, 4.3, -0.55, 10); em.smoke.push([-0.8 * sc, 4.4 * sc, -0.55 * sc]); }
      if (L >= 3) { pipe(root, [[1.4, 1.6, -0.6], [1.75, 1.6, -0.6], [1.75, 0.2, -0.6]], 0.08, COPPER); gauge(root, 1.0, 1.85, 1.02); gauge(root, -1.0, 1.85, 1.02); em.steam.push([1.75 * sc, 1.7 * sc, -0.6 * sc]); }
      if (L >= 4) { box(root, 3.0, 0.12, 2.2, STEEL2, 0, 2.3, 0); for (const sx of [-1, 1]) beacon(root, sx * 1.3, 2.36, 0.9); }
      if (L >= 5) { for (const y of [0.42, 2.12]) box(root, 2.84, 0.05, 2.04, GOLD, 0, y + 0.12, 0); cyl(root, 0.5, 0.5, 0.08, GOLD, 0.55, 4.9, -0.3, 12); }
      em.spark.push([0, 0.5 * sc, 1.2 * sc]);
    } else if (zi === 1) { // Hochofen
      basePlate(root, 3.0, 2.4);
      const h = 2.8 + L * 0.2;
      add(root, C(0.62, 0.92, h, 14), redBrickM(), -0.2, 0.22 + h / 2, -0.1);
      for (let y = 0.6; y < h; y += 0.7) cyl(root, 0.95 - (y / h) * 0.3, 0.97 - (y / h) * 0.3, 0.08, STEEL, -0.2, 0.22 + y, -0.1, 14);
      add(root, TO(0.98, 0.07, 6, 18), STEEL2, -0.2, 0.75, -0.1, Math.PI / 2);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(root, C(0.06, 0.06, 0.2, 8), hot, -0.2 + Math.cos(a) * 0.98, 0.62, -0.1 + Math.sin(a) * 0.98, 0, 0, 0); }
      cyl(root, 0.7, 0.62, 0.3, STEEL, -0.2, 0.22 + h + 0.15, -0.1, 14); strut(root, [1.3, 0.22, 1.0], [-0.1, h + 0.3, 0.2], 0.12, STEEL2); strut(root, [1.45, 0.22, 0.85], [0.05, h + 0.3, 0.05], 0.06, STEEL2);
      box(root, 0.4, 0.2, 1.1, DARK, 0.2, 0.32, 0.9); add(root, PL(0.28, 1.0), hot, 0.2, 0.43, 0.9, -Math.PI / 2);
      em.smoke.push([-0.2 * sc, (h + 0.5) * sc, -0.1 * sc]); em.spark.push([0.2 * sc, 0.5 * sc, 1.3 * sc]);
      if (L >= 3) { cyl(root, 0.42, 0.42, h * 0.85, STEEL, 1.15, 0.22 + h * 0.425, -0.75, 12); add(root, HS(0.42), STEEL, 1.15, 0.22 + h * 0.85, -0.75); pipe(root, [[1.15, 1.2, -0.4], [0.5, 1.0, -0.2]], 0.1, STEEL2); }
      if (L >= 4) { cyl(root, 0.36, 0.36, h * 0.75, STEEL, 1.2, 0.22 + h * 0.375, 0.35, 12); add(root, HS(0.36), STEEL, 1.2, 0.22 + h * 0.75, 0.35); beacon(root, -0.2, 0.22 + h + 0.3, 0.45); }
      if (L >= 5) { cyl(root, 0.08, 0.08, 1.6, STEEL2, -1.3, 1.0, -0.9, 8); add(root, S(0.12), glow(0xff9a2a, 0x5a2a08, 'pulse'), -1.3, 1.85, -0.9); for (let y = 0.6; y < h; y += 1.4) cyl(root, 0.97 - (y / h) * 0.3, 0.98 - (y / h) * 0.3, 0.05, GOLD, -0.2, 0.32 + y, -0.1, 14); }
    } else if (zi === 2) { // Drahtzieherei
      basePlate(root, 3.0, 2.2);
      box(root, 2.8, 0.55, 1.3, STEEL, 0, 0.5, 0.1); box(root, 2.84, 0.06, 1.34, STEEL2, 0, 0.8, 0.1); warnBand(root, 2.8, 0.05, 0.02, 0, 0.6, 0.76);
      const n = 1 + L;
      for (let k = 0; k < n; k++) { const x = -1.15 + (k * 2.3) / Math.max(1, n - 1); const s = dyn(grp(root, x, 0.83, 0.1), 'spin'); cyl(s, 0.22, 0.22, 0.24, 0x9aa3ab, 0, 0.12, 0, 14); cyl(s, 0.17, 0.17, 0.25, COPPER, 0, 0.12, 0, 14); box(s, 0.3, 0.04, 0.04, DARK, 0, 0.26, 0); if (k < n - 1) box(root, 2.3 / Math.max(1, n - 1), 0.02, 0.02, COPPER, x + 1.15 / Math.max(1, n - 1), 0.95, 0.27); }
      box(root, 0.7, 1.4, 0.6, 0x3d5a73, -1.0, 0.92, -0.85); for (let k = 0; k < 3; k++) add(root, S(0.05, 8, 6), glow([0x7cff7a, 0xffd23a, 0xff4a3a][k], 0x1a1a1a, k === 2 ? 'alarm' : 'work'), -1.2 + k * 0.2, 1.3, -0.54);
      const big = dyn(grp(root, 1.35, 0.95, -0.7), 'spool'); cyl(big, 0.45, 0.45, 0.35, COPPER, 0, 0, 0, 16, 0, 0, Math.PI / 2); for (const sx of [-1, 1]) cyl(big, 0.55, 0.55, 0.04, STEEL2, sx * 0.19, 0, 0, 16, 0, 0, Math.PI / 2);
      box(root, 0.5, 0.95, 0.12, STEEL2, 1.35, 0.47, -0.92);
      if (L >= 3) { box(root, 0.6, 0.5, 0.5, DARK, 0.1, 0.5, -0.8); for (let k = 0; k < 5; k++) box(root, 0.62, 0.03, 0.52, STEEL2, 0.1, 0.32 + k * 0.08, -0.8); const fn = dyn(fan(root, 0.18), 'fan'); fn.position.set(0.1, 0.5, -0.53); }
      if (L >= 5) box(root, 2.84, 0.04, 1.36, GOLD, 0, 0.86, 0.1);
      em.steam.push([0.1 * sc, 1.0 * sc, -0.8 * sc]);
    } else if (zi === 3) { // Schmelze
      basePlate(root, 3.0, 2.4);
      for (const [x, z] of [[-0.7, -0.6], [0.7, -0.6], [-0.7, 0.4], [0.7, 0.4]]) box(root, 0.14, 0.7, 0.14, STEEL2, x, 0.55, z);
      const cr = dyn(grp(root, 0, 1.0, -0.1), 'tilt');
      cyl(cr, 0.95, 0.75, 1.2, 0x3d3d42, 0, 0.6, 0, 16); cyl(cr, 0.98, 0.98, 0.1, STEEL, 0, 1.2, 0, 16);
      add(cr, geo('cirM', () => new T3.CircleGeometry(0.82, 18)), glow(0xffc02a, 0x5a3a08, 'work'), 0, 1.26, 0, -Math.PI / 2);
      add(cr, B(0.3, 0.12, 0.5), STEEL, 0, 1.15, 0.95);
      for (let k = 0; k < Math.min(4, 1 + L); k++) { const a = -0.9 + k * 0.6; pipe(root, [[Math.sin(a) * 1.4, 0.4, Math.cos(a) * 1.4 - 0.1], [Math.sin(a) * 1.05, 0.9, Math.cos(a) * 1.05 - 0.1]], 0.06, STEEL2); add(root, S(0.09, 8, 6), glow(0x6ab8ff, 0x14243a, 'work'), Math.sin(a) * 1.0, 0.95, Math.cos(a) * 1.0 - 0.1); }
      for (let k = 0; k < 5; k++) add(root, geo('ingotM', () => new T3.CylinderGeometry(0.1, 0.15, 0.1, 4)), glow(0xffcf3a, 0x6b4a00, 'work', 0x8a6a10), -1.0 + k * 0.5, 0.28, 1.0, 0, Math.PI / 4, 0).scale.set(1.5, 1, 1);
      if (L >= 3) { const hd = cyl(root, 0.3, 1.0, 0.6, STEEL, 0, 3.1, -0.1, 4); hd.rotation.y = Math.PI / 4; cyl(root, 0.22, 0.22, 1.4, STEEL2, 0, 4.0, -0.1, 10); em.smoke.push([0, 4.7 * sc, -0.1 * sc]); } else em.smoke.push([0, 2.6 * sc, -0.1 * sc]);
      if (L >= 4) for (const sx of [-1, 1]) beacon(root, sx * 1.35, 0.22, -1.05);
      if (L >= 5) cyl(root, 1.0, 1.0, 0.06, GOLD, 0, 2.2, -0.1, 16);
      em.spark.push([0, 2.3 * sc, -0.1 * sc]);
      info.anim2 = (p, st, dt, t) => { if (p.tilt) p.tilt.rotation.x = st.work && !st.broken ? Math.sin(t * 0.8) * 0.12 : 0; };
    } else if (zi === 4) { // Schleiferei
      basePlate(root, 3.0, 2.2);
      box(root, 2.6, 0.9, 1.8, 0x3f5568, 0, 0.67, 0); box(root, 2.64, 0.08, 1.84, STEEL2, 0, 1.15, 0);
      const gl = new T3.MeshPhongMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.28, shininess: 90, depthWrite: false });
      const glb = add(root, B(2.2, 1.0, 1.4), gl, 0, 1.7, 0); glb.userData.keep = true;
      for (const [x, z] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]]) box(root, 0.06, 1.0, 0.06, STEEL2, x, 1.7, z);
      box(root, 2.24, 0.06, 1.44, STEEL2, 0, 2.21, 0);
      for (let k = 0; k < Math.min(3, L); k++) { const w = dyn(grp(root, -0.6 + k * 0.6, 1.45, 0), 'spin2'); cyl(w, 0.26, 0.26, 0.08, 0xdfe8ef, 0, 0, 0, 18, Math.PI / 2); cyl(w, 0.08, 0.08, 0.12, DARK, 0, 0, 0, 10, Math.PI / 2); }
      box(root, 0.3, 0.3, 0.3, STEEL, 0.6, 2.0, 0); add(root, C(0.02, 0.02, 0.6, 6), glow(0x7fe6ff, 0x123a44, 'work'), 0.6, 1.6, 0);
      box(root, 0.5, 0.35, 0.08, DARK, -1.0, 0.85, 0.92); add(root, PL(0.4, 0.25), glow(0x4ad0ff, 0x0c2a33, 'pulse'), -1.0, 0.87, 0.965);
      if (L >= 4) { const a = grp(root, 0.95, 1.2, 0.5); cyl(a, 0.08, 0.1, 0.4, ACC[L - 1], 0, 0.2, 0, 8); strut(a, [0, 0.4, 0], [-0.3, 0.7, -0.2], 0.06, ACC[L - 1]); }
      if (L >= 5) { cyl(root, 0.16, 0.16, 0.8, glow(0x7fe6ff, 0x123a44, 'pulse'), -1.0, 1.6, -0.4, 12); for (const y of [1.25, 1.95]) cyl(root, 0.2, 0.2, 0.05, GOLD, -1.0, y, -0.4, 12); }
      em.spark.push([0, 1.45 * sc, 0.1 * sc]);
    } else if (zi === 5) { // Silberhütte
      basePlate(root, 3.0, 2.4);
      add(root, geo('domeS', () => new T3.SphereGeometry(1.0, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), basaltM(), -0.3, 0.22, 0);
      box(root, 0.7, 0.55, 0.3, DARK, -0.3, 0.55, 0.88); add(root, PL(0.5, 0.38), glow(0xe8f4ff, 0x2a3440, 'work'), -0.3, 0.55, 1.04);
      add(root, TO(1.0, 0.06, 6, 20), STEEL, -0.3, 0.3, 0, Math.PI / 2);
      const th = 2.4 + L * 0.15; cyl(root, 0.34, 0.4, th, STEEL, 1.0, 0.22 + th / 2, -0.55, 12); for (let y = 0.6; y < th; y += 0.5) cyl(root, 0.44, 0.44, 0.06, STEEL2, 1.0, 0.22 + y, -0.55, 12);
      pipe(root, [[0.4, 1.0, -0.3], [1.0, 1.6, -0.55]], 0.09, STEEL2);
      cyl(root, 0.4, 0.4, 0.2, DARK, 1.0, 0.32, 0.65, 14); add(root, geo('cirS', () => new T3.CircleGeometry(0.34, 14)), glow(0xf4f8ff, 0x3a4048, 'work'), 1.0, 0.43, 0.65, -Math.PI / 2);
      em.smoke.push([1.0 * sc, (th + 0.4) * sc, -0.55 * sc]);
      if (L >= 3) { cyl(root, 0.26, 0.3, th * 0.8, STEEL, 1.15, 0.22 + th * 0.4, 0.05, 10); em.smoke.push([1.15 * sc, (th * 0.8 + 0.4) * sc, 0.05 * sc]); }
      if (L >= 4) { for (let k = 0; k < 6; k++) box(root, 0.04, 0.6, 0.7, STEEL2, -1.35 + k * 0.1, 0.55, -0.7); beacon(root, -0.3, 1.22, 0); }
      if (L >= 5) add(root, TO(1.02, 0.04, 6, 20), GOLD, -0.3, 0.45, 0, Math.PI / 2);
      em.spark.push([-0.3 * sc, 0.6 * sc, 1.1 * sc]);
    } else if (zi === 6) { // Elektrolyse
      basePlate(root, 3.0, 2.4);
      const n = 2 + Math.floor(L / 2), liq = glow(0x3affc8, 0x0c3a30, 'work');
      for (let k = 0; k < n; k++) { const x = -1.1 + (k * 2.2) / Math.max(1, n - 1) * (n > 1 ? 1 : 0); box(root, 0.5, 0.7, 1.6, 0x2f4450, x, 0.57, 0); add(root, PL(0.42, 1.5), liq, x, 0.93, 0, -Math.PI / 2); for (let e = -0.5; e <= 0.5; e += 0.33) box(root, 0.36, 0.5, 0.03, COPPER, x, 1.05, e); box(root, 0.06, 0.06, 1.7, COPPER, x, 1.32, 0); }
      box(root, 2.6, 0.08, 0.1, COPPER, 0, 1.35, -0.9); box(root, 0.7, 1.1, 0.6, 0x3d5a73, 1.0, 0.77, -0.95); for (let k = 0; k < 3; k++) cyl(root, 0.05, 0.07, 0.3, 0xe8e2d0, 0.8 + k * 0.2, 1.48, -0.95, 8);
      add(root, PL(0.3, 0.2), glow(0xffd23a, 0x2a2410, 'pulse'), 1.0, 1.0, -0.645);
      if (L >= 3) { for (const sx of [-1, 1]) box(root, 0.1, 1.8, 0.1, YEL, sx * 1.35, 1.12, 0.8); box(root, 2.8, 0.12, 0.12, YEL, 0, 2.0, 0.8); box(root, 0.3, 0.2, 0.3, DARK, 0.3, 1.88, 0.8); }
      if (L >= 5) box(root, 2.62, 0.04, 0.12, GOLD, 0, 1.42, -0.9);
      for (let k = 0; k < n; k++) em.steam.push([(-1.1 + (k * 2.2) / Math.max(1, n - 1)) * sc, 1.0 * sc, 0]);
    } else { // Kristall-Presse (Magma)
      basePlate(root, 3.0, 2.4);
      for (const sx of [-1, 1]) { box(root, 0.36, 3.2, 0.5, STEEL, sx * 1.05, 1.82, 0); box(root, 0.4, 0.2, 0.54, STEEL2, sx * 1.05, 0.4, 0); }
      box(root, 2.6, 0.5, 0.7, STEEL, 0, 3.4, 0); cyl(root, 0.32, 0.32, 0.6, DARK, 0, 3.0, 0, 12);
      const pr = dyn(grp(root, 0, 2.4, 0), 'press'); cyl(pr, 0.18, 0.18, 0.9, 0x9aa3ab, 0, 0.25, 0, 12); box(pr, 1.2, 0.3, 0.6, STEEL2, 0, -0.3, 0);
      box(root, 1.4, 0.4, 0.8, DARK, 0, 0.42, 0); add(root, geo('crysM', () => new T3.OctahedronGeometry(0.28, 0)), glow(0xff3ad0, 0x3a0a30, 'pulse'), 0, 0.92, 0).scale.set(1, 1.5, 1);
      add(root, PL(2.6, 0.3), glow(0xff5a1a, 0x3a1006, 'work'), 0, 0.235, 0.95, -Math.PI / 2);
      for (let k = 0; k < L; k++) for (const sx of [-1, 1]) add(root, TO(0.34, 0.05, 6, 16), glow(0xff3ad0, 0x2a0a24, 'work'), sx * 1.05, 0.9 + k * 0.5, 0, Math.PI / 2);
      if (L >= 3) for (let k = 0; k < 6; k++) box(root, 0.6, 0.04, 0.8, STEEL2, 0, 3.75 + k * 0.08, 0);
      if (L >= 5) box(root, 2.64, 0.06, 0.74, GOLD, 0, 3.66, 0);
      em.spark.push([0, 1.0 * sc, 0.3 * sc]); em.steam.push([0.8 * sc, 3.7 * sc, 0]);
      info.anim2 = (p, st, dt, t) => { if (p.press) p.press.position.y = 2.4 + (st.work && !st.broken ? -Math.abs(Math.sin(t * 2.2)) * 0.9 : 0); };
    }
    alarmLamp(root, 1.35, 0.22, 1.05);
    info.r = 1.75;
    info.anim = (p, st, dt, t, m) => {
      const on = st.work && !st.broken;
      for (const s of p.all.spin || []) s.rotation.y += (on ? 6 : 0) * dt;
      for (const s of p.all.spin2 || []) s.rotation.z += (on ? 22 : 0) * dt;
      if (p.spool) p.spool.rotation.x += (on ? 2 : 0) * dt;
      if (p.fan) p.fan.rotation.z += (on ? 12 : 1) * dt;
      if (info.anim2) info.anim2(p, st, dt, t);
    };
  });

  const TM_ring = () => TO(0.62, 0.05, 6, 18);
  // Kraftwerk (verbrennt Kohle), Stufe 1–5
  MODELS.kraftwerk = (L) => make('kw' + L, (g, info) => {
    const em = (info.emit = { smoke: [], steam: [], spark: [] });
    basePlate(g, 3.6, 3.0);
    add(g, B(2.0, 2.0, 2.4), redBrickM(), -0.6, 1.22, 0); box(g, 2.1, 0.14, 2.5, STEEL, -0.6, 2.25, 0); rivets(g, -1.5, 0.3, 2.25, 1.27, 6);
    box(g, 0.9, 0.8, 0.1, DARK, -0.6, 0.8, 1.21); add(g, PL(0.7, 0.6), glow(0xff8a1a, 0x4a1a08, 'work'), -0.6, 0.8, 1.27); for (let k = 0; k < 5; k++) add(g, B(0.04, 0.62, 0.04), glow(0xff5a10, 0x3a1004, 'work', 0x1e262c), -0.85 + k * 0.125, 0.8, 1.29);
    // Turbinenhalle
    box(g, 1.3, 1.5, 2.4, 0x4a5d6a, 1.05, 0.97, 0); const rf = cyl(g, 0.01, 0.95, 0.45, STEEL2, 1.05, 1.95, 0, 4); rf.rotation.y = Math.PI / 4; rf.scale.set(0.95, 1, 1.75);
    for (let k = 0; k < Math.min(3, Math.ceil(L / 2) + 0); k++) { const z = -0.7 + k * 0.7; const fn = dyn(fan(g, 0.24), 'fan'); fn.position.set(1.71, 1.0, z); fn.rotation.y = Math.PI / 2; cyl(g, 0.27, 0.27, 0.04, STEEL2, 1.71, 1.0, z, 12, 0, 0, Math.PI / 2); }
    // Kohlebunker oben
    const bk = cyl(g, 0.75, 0.3, 0.7, STEEL, -1.1, 2.7, -0.6, 4); bk.rotation.y = Math.PI / 4; box(g, 1.1, 0.06, 1.1, DARK, -1.1, 3.06, -0.6);
    // Schlote mit Warnringen
    const nc = [1, 1, 2, 2, 3][L - 1];
    for (let k = 0; k < nc; k++) { const x = 0.1 - k * 0.55, z = -0.95, h = 4.2 + L * 0.3; cyl(g, 0.22, 0.3, h, 0x7a7d80, x, h / 2, z, 12); for (let s = 0; s < 3; s++) cyl(g, 0.235 - s * 0.003, 0.24, 0.18, s % 2 ? 0xf0f0f0 : 0xc62828, x, h - 0.12 - s * 0.18, z, 12); em.smoke.push([x, h + 0.2, z]); }
    // Trafo mit Isolatoren
    box(g, 0.8, 0.7, 0.7, 0x3d4a3a, 1.2, 0.55, -1.35); for (let k = 0; k < 3; k++) { const x = 0.95 + k * 0.25; for (let s = 0; s < 3; s++) cyl(g, 0.06, 0.06, 0.06, 0xe8e2d0, x, 0.95 + s * 0.08, -1.35, 8); rod(g, [x, 1.2, -1.35], [x, 2.8, -1.6], 0.012, BLK); }
    if (L >= 4) { const ct = grp(g, -1.25, 0.22, -1.25); cyl(ct, 0.55, 0.78, 1.3, 0xb9b4a8, 0, 0.65, 0, 16); cyl(ct, 0.62, 0.55, 1.1, 0xb9b4a8, 0, 1.85, 0, 16); add(ct, TM_ring(), 0x8a857a, 0, 2.4, 0, Math.PI / 2); em.steam.push([-1.25, 2.8, -1.25]); }
    if (L >= 5) { for (const y of [0.45, 2.25]) box(g, 2.14, 0.04, 2.54, GOLD, -0.6, y + 0.09, 0); beacon(g, 1.05, 2.15, 0); }
    beacon(g, -1.55, 2.32, 1.1);
    alarmLamp(g, 1.65, 0.22, 1.4);
    em.spark.push([-0.6, 0.6, 1.4]);
    info.r = 1.9;
    info.anim = (p, st, dt) => { for (const f of p.all.fan || []) f.rotation.z += (st.work && !st.broken ? 10 : 0.4) * dt; };
  });

  // Notstrom-Generator
  MODELS.generator = () => make('gen', (g, info) => {
    box(g, 1.5, 0.12, 0.95, STEEL2, 0, 0.06, 0); box(g, 1.4, 0.75, 0.85, 0xd9a520, 0, 0.5, 0); box(g, 1.42, 0.06, 0.87, BLK, 0, 0.9, 0);
    add(g, B(0.5, 0.5, 0.02), grillM(), 0.4, 0.5, 0.43); add(g, PL(0.22, 0.14), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -0.4, 0.62, 0.435);
    cyl(g, 0.06, 0.06, 0.6, DARK, -0.5, 1.2, -0.2, 8); box(g, 0.5, 0.3, 0.6, 0xb08a20, -0.35, 1.08, 0.05);
    info.r = 0.8; info.emit = { smoke: [[-0.5, 1.55, -0.2]] };
  });

  // Wartungs-Roboter und Station
  MODELS.robot = (L) => make('rob' + L, (g, info) => {
    const col = [0x3f86b8, 0x3e9a5a, 0xe0782a, 0x7a4fb0, 0x2e3338][L - 1];
    for (const sx of [-1, 1]) { box(g, 0.16, 0.18, 0.7, BLK, sx * 0.3, 0.12, 0); for (const z of [-0.25, 0, 0.25]) cyl(g, 0.08, 0.08, 0.18, 0x5a6066, sx * 0.3, 0.12, z, 8, 0, 0, Math.PI / 2); }
    box(g, 0.5, 0.36, 0.62, col, 0, 0.42, 0); warnBand(g, 0.52, 0.05, 0.02, 0, 0.3, 0.32);
    box(g, 0.38, 0.24, 0.3, STEEL, 0, 0.72, -0.05); add(g, PL(0.28, 0.08), glow(0x6ae4ff, 0x0c2a33, 'pulse'), 0, 0.74, 0.105);
    cyl(g, 0.012, 0.012, 0.3, BLK, 0.13, 0.95, -0.12, 6); add(g, S(0.035, 6, 4), glow(0xffa21a, 0x3a2610, 'beacon'), 0.13, 1.1, -0.12);
    const tool = dyn(grp(g, 0.28, 0.55, 0.15), 'tool'); box(tool, 0.06, 0.06, 0.4, STEEL2, 0, 0, 0.2); box(tool, 0.14, 0.05, 0.05, 0x9aa3ab, 0, 0, 0.42); box(tool, 0.05, 0.05, 0.1, 0x9aa3ab, 0.05, 0, 0.47);
    if (L === 5) box(g, 0.52, 0.04, 0.64, GOLD, 0, 0.61, 0);
    info.r = 0.4;
    info.anim = (p, st, dt, t) => { if (p.tool) { p.tool.rotation.x = st.work ? Math.sin(t * 14) * 0.5 - 0.3 : -0.1; p.tool.rotation.z = st.work ? Math.sin(t * 7) * 0.4 : 0; } };
  });
  MODELS.station = () => make('station', (g, info) => {
    box(g, 1.3, 0.06, 1.3, DARK, 0, 0.03, 0); warnBand(g, 1.3, 0.02, 0.04, 0, 0.07, 0.63);
    for (const sx of [-1, 1]) box(g, 0.1, 1.3, 0.1, STEEL, sx * 0.6, 0.65, -0.55); box(g, 1.3, 0.14, 0.14, STEEL2, 0, 1.3, -0.55);
    add(g, PL(0.5, 0.08), glow(0x6ae4ff, 0x0c2a33, 'pulse'), 0, 1.3, -0.475); box(g, 0.3, 0.4, 0.2, 0x3d5a73, 0.35, 0.2, -0.55);
    info.r = 0;
  });

  // Forschungslabor, Stufe 1–5: Labor-Container mit Fensterband, Glastanks mit leuchtender Flüssigkeit und Rohren,
  // ab Stufe 2 Satellitenschüssel, ab 3 Tesla-Spule, ab 4 Rechnerschränke, Stufe 5 Glaskuppel und Goldbänder
  MODELS.lab = (L) => make('lab' + L, (g, info) => {
    const WH = 0xd6dde1, WH2 = 0xc3ccd2, TEAL = 0x23807f, em = (info.emit = { steam: [], spark: [], smoke: [] });
    basePlate(g, 6.4, 4.4);
    box(g, 3.8, 2.4, 3.4, WH, 1.0, 1.42, -0.3); for (let x = -0.7; x <= 2.75; x += 0.43) box(g, 0.04, 2.3, 3.44, WH2, x, 1.42, -0.3);
    box(g, 3.84, 0.3, 3.44, TEAL, 1.0, 0.37, -0.3); box(g, 3.96, 0.14, 3.56, STEEL2, 1.0, 2.69, -0.3);
    const win = glow(0x9ff4ff, 0x1d3a40, 'work');
    for (const x of [0.45, 1.45, 2.4]) { box(g, 0.82, 0.7, 0.06, DARK, x, 1.75, 1.42); add(g, PL(0.7, 0.58), win, x, 1.75, 1.455); }
    box(g, 0.62, 1.45, 0.06, 0x2a3f52, -0.45, 0.95, 1.42); add(g, S(0.035, 6, 4), BRASS, -0.25, 0.95, 1.46);
    const L2 = labelTex(256, 64, (c, w, h) => { c.fillStyle = '#e8e2d0'; rrect(c, 4, 4, w - 8, h - 8, 10); c.fill(); c.fillStyle = '#23807f'; c.font = '700 40px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LABOR', w / 2, h / 2 + 2); });
    add(g, PL(1.3, 0.32), new T3.MeshLambertMaterial({ map: L2.tex }), 1.45, 2.35, 1.43);
    // Glastanks mit leuchtender Flüssigkeit, Rohre und Pumpe
    const liq = glow(0x5dff8f, 0x1b4a26, 'work');
    for (const [x, z] of [[-2.25, 0.75], [-2.25, -0.85]]) {
      cyl(g, 0.52, 0.58, 0.24, STEEL2, x, 0.34, z, 14); add(g, C(0.37, 0.37, 1.25, 14), liq, x, 1.1, z);
      add(g, C(0.43, 0.43, 1.75, 16, true), tglass(), x, 1.33, z); cyl(g, 0.47, 0.47, 0.14, STEEL, x, 2.27, z, 14);
      for (const y of [0.85, 1.75]) cyl(g, 0.45, 0.45, 0.04, BRASS, x, y, z, 14);
      pipe(g, [[x, 2.27, z], [x, 2.45, z], [-1.35, 2.45, z], [-0.9, 2.1, z]], 0.06, BRASS); em.steam.push([x, 2.5, z]);
    }
    box(g, 0.5, 0.6, 0.5, 0x3a3d42, -1.4, 0.55, -0.05); add(g, PL(0.3, 0.12), glow(0xffd27a, 0x3a2a10, 'pulse'), -1.4, 0.72, 0.205);
    beacon(g, 2.7, 2.76, -1.75);
    if (L >= 2) { const dish = dyn(grp(g, 2.15, 2.76, -1.0), 'dish'); cyl(dish, 0.05, 0.07, 0.5, STEEL, 0, 0.25, 0, 8); const d = add(dish, HS(0.5, 14), 0xe8ecef, 0, 0.62, 0.05, -1.1); d.scale.y = 0.35; rod(dish, [0, 0.62, 0.1], [0, 0.95, 0.42], 0.02, BLK); }
    if (L >= 3) { const tx = 0.15, tz = -0.95; cyl(g, 0.28, 0.32, 0.25, DARK, tx, 2.88, tz, 12); cyl(g, 0.1, 0.1, 1.1, COPPER, tx, 3.55, tz, 10);
      for (let k = 0; k < 4; k++) add(g, TO(0.22 - k * 0.025, 0.035, 6, 16), COPPER, tx, 3.15 + k * 0.22, tz, Math.PI / 2);
      add(g, S(0.24, 12, 9), glow(0xb68cff, 0x2a1a40, 'work'), tx, 4.22, tz); em.spark.push([tx, 4.22, tz]); }
    if (L >= 4) for (const z of [0.55, -0.35]) { box(g, 0.55, 1.6, 0.75, 0x2a3136, 3.25, 0.98, z); for (let k = 0; k < 4; k++) add(g, PL(0.36, 0.05), glow(k % 2 ? 0x7cff7a : 0x6ae4ff, 0x10201a, 'work'), 3.25, 0.5 + k * 0.32, z + 0.381); }
    if (L >= 5) { cyl(g, 0.95, 0.95, 0.12, STEEL, 1.6, 2.82, -0.45, 18); add(g, S(0.36, 14, 10), glow(0xffe07a, 0x5a4010, 'work'), 1.6, 3.2, -0.45); for (let k = 0; k < 3; k++) add(g, TO(0.5 - k * 0.04, 0.025, 6, 18), GOLD, 1.6, 3.2, -0.45, Math.PI / 2 + k * 0.9, k * 0.7, 0);
      add(g, HS(0.88, 16), new T3.MeshPhongMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.22, shininess: 100, depthWrite: false }), 1.6, 2.86, -0.45); for (const y of [0.53, 2.6]) box(g, 3.86, 0.05, 3.46, GOLD, 1.0, y, -0.3); }
    info.r = 0; info.h = L >= 3 ? 4.4 : 3.2;
    info.anim = (p, st, dt) => { if (p.dish) p.dish.rotation.y += dt * (st.work ? 0.8 : 0.15); };
  });

  // Container-Büro
  MODELS.buero = () => make('buero', (g, info) => {
    box(g, 3.6, 0.15, 2.4, STEEL2, 0, 0.075, 0);
    box(g, 3.5, 2.2, 2.3, 0x3d5a73, 0, 1.25, 0); for (let x = -1.6; x <= 1.6; x += 0.2) box(g, 0.05, 2.1, 2.34, 0x34506a, x, 1.25, 0);
    box(g, 3.6, 0.1, 2.4, 0x2a3f52, 0, 2.38, 0);
    const win = glow(0xffd98a, 0x3a3020, 'pulse');
    for (const x of [-1.1, 0.0]) { box(g, 0.8, 0.6, 0.06, DARK, x, 1.55, 1.17); add(g, PL(0.68, 0.48), win, x, 1.55, 1.205); }
    box(g, 0.7, 1.5, 0.06, 0x2a3f52, 1.1, 0.97, 1.17); add(g, S(0.04, 6, 4), BRASS, 0.85, 0.97, 1.21);
    for (let k = 0; k < 3; k++) box(g, 0.8, 0.08, 0.3, STEEL2, 1.1, 0.12 + k * 0.08, 1.4 + (2 - k) * 0.25);
    box(g, 0.8, 0.45, 0.5, 0x9aa3ab, -0.8, 2.66, -0.4); add(g, geo('cirF', () => new T3.CircleGeometry(0.18, 12)), BLK, -0.8, 2.89, -0.4, -Math.PI / 2);
    cyl(g, 0.02, 0.02, 1.2, BLK, 1.4, 3.0, -0.8, 6); add(g, S(0.05, 6, 4), glow(0xff3a2a, 0x3a1010, 'pulse'), 1.4, 3.6, -0.8);
    const L2 = labelTex(256, 64, (c, w, h) => { c.fillStyle = '#e8e2d0'; rrect(c, 4, 4, w - 8, h - 8, 10); c.fill(); c.fillStyle = '#2a3f52'; c.font = '700 40px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BÜRO', w / 2, h / 2 + 2); });
    add(g, PL(1.2, 0.3), new T3.MeshLambertMaterial({ map: L2.tex }), -0.55, 2.15, 1.21);
    // Kassenschalter: Glaskabine links am Büro, der Kassierer steht drinnen, die Rohrpost endet unter dem Glasdach
    const kb = grp(g, -2.6, 0, 0), KG = new T3.MeshPhongMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.18, shininess: 90, depthWrite: false, side: T3.DoubleSide });
    box(kb, 1.66, 0.1, 2.24, STEEL2, 0, 0.05, 0); warnBand(kb, 1.66, 0.05, 0.02, 0, 0.08, 1.13); box(kb, 1.5, 0.02, 2.06, 0x6b5a48, 0, 0.11, 0);
    for (const [x, z] of [[-0.8, 1.09], [-0.8, -1.09], [0.8, 1.09], [0.8, -1.09]]) box(kb, 0.07, 2.3, 0.07, STEEL, x, 1.2, z);
    for (const z of [1.09, -1.09]) box(kb, 1.66, 0.07, 0.07, STEEL, 0, 2.36, z); box(kb, 0.07, 0.07, 2.24, STEEL, -0.8, 2.36, 0);
    // Tresen mit Verkleidung und Durchreiche
    box(kb, 1.56, 0.76, 0.08, WOOD2, 0, 0.48, 1.05); for (const x of [-0.5, 0, 0.5]) box(kb, 0.04, 0.7, 0.02, WOOD, x, 0.48, 1.1);
    box(kb, 1.6, 0.05, 0.5, WOOD, 0, 0.86, 0.86); box(kb, 0.42, 0.03, 0.24, BRASS, 0.05, 0.87, 1.22);
    // Glas vorn über dem Tresen, links und als Dach, hinten Blech
    add(kb, PL(1.56, 1.42), KG, 0, 1.6, 1.09); add(kb, PL(2.16, 2.2), KG, -0.8, 1.21, 0, 0, -Math.PI / 2, 0); add(kb, PL(1.56, 2.16), KG, 0, 2.37, 0, -Math.PI / 2);
    box(kb, 1.56, 2.2, 0.05, 0x3d5a73, 0, 1.21, -1.08);
    // Zählmaschine, Geldschale, Tresor
    box(kb, 0.34, 0.2, 0.28, 0x3a3d42, -0.4, 0.985, 0.8); add(kb, PL(0.2, 0.06), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -0.4, 1.02, 0.945); box(kb, 0.24, 0.02, 0.05, BLK, -0.4, 1.09, 0.76);
    box(kb, 0.5, 0.03, 0.42, 0x7d878d, 0.3, 0.895, 0.78);
    box(kb, 0.64, 0.92, 0.5, 0x3b4248, -0.42, 0.58, -0.76); cyl(kb, 0.22, 0.22, 0.04, 0x7d878d, -0.42, 0.62, -0.5, 16, Math.PI / 2);
    add(kb, TO(0.12, 0.018, 6, 14), BRASS, -0.42, 0.62, -0.47); for (const a of [0, Math.PI / 2]) box(kb, 0.03, 0.24, 0.03, BRASS, -0.42, 0.62, -0.47, 0, 0, a); box(kb, 0.1, 0.04, 0.04, BRASS, -0.2, 0.62, -0.49);
    // Rohrpost-Empfänger und Lampe unter dem Dach
    cyl(kb, 0.22, 0.22, 0.46, BRASS, 0.3, 2.12, 0.78, 14); cyl(kb, 0.22, 0.11, 0.18, BRASS, 0.3, 1.8, 0.78, 14); cyl(kb, 0.25, 0.25, 0.05, STEEL2, 0.3, 2.3, 0.78, 14);
    add(kb, PL(0.5, 0.12), basic(0xfff2c8), -0.25, 2.33, 0.15, -Math.PI / 2);
    info.r = 2.0;
  });
  // Kassierer am Schalter: Weste, Fliege, Ärmelhalter, grüner Augenschirm, Brille, Schnurrbart
  MODELS.cashier = () => make('cashier', (g, info) => {
    const SHIRT = 0xf2efe6, VEST = 0x2e5a3a, SKIN = 0xf1c27d, TROU = 0x2a2f3a, HAIR = 0x8a8580, RED = 0xb83a3a;
    const body = dyn(grp(g), 'body');
    for (const x of [-0.11, 0.11]) { box(body, 0.18, 0.46, 0.2, TROU, x, 0.27, 0); box(body, 0.2, 0.1, 0.28, BLK, x, 0.05, 0.03); }
    box(body, 0.47, 0.05, 0.29, BLK, 0, 0.52, 0);
    box(body, 0.46, 0.5, 0.28, VEST, 0, 0.78, 0); box(body, 0.14, 0.42, 0.02, SHIRT, 0, 0.83, 0.141);
    for (const y of [0.64, 0.73, 0.82]) add(body, S(0.016, 6, 4), GOLD, 0.085, y, 0.146);
    for (const sx of [-1, 1]) box(body, 0.08, 0.06, 0.03, RED, sx * 0.045, 1.0, 0.15, 0, 0, sx * 0.45); box(body, 0.03, 0.035, 0.035, RED, 0, 1.0, 0.155);
    box(body, 0.3, 0.07, 0.24, SHIRT, 0, 1.04, 0);
    const arm = (x, nm) => { const a = dyn(grp(body, x, 0.99, 0), nm); box(a, 0.13, 0.34, 0.15, SHIRT, 0, -0.17, 0); box(a, 0.14, 0.04, 0.16, BLK, 0, -0.1, 0); box(a, 0.11, 0.1, 0.12, SKIN, 0, -0.38, 0); return a; };
    arm(-0.3, 'armL'); const aR = arm(0.3, 'armR');
    const bill = dyn(grp(aR, 0, -0.45, 0.02), 'bill'); box(bill, 0.2, 0.03, 0.11, 0xa9d494, 0, 0, 0); box(bill, 0.05, 0.034, 0.114, 0xf6f1e2, 0, 0, 0);
    const head = dyn(grp(body, 0, 1.24, 0), 'head');
    add(head, S(0.2, 12, 9), SKIN, 0, 0, 0); add(head, HS(0.206, 12), HAIR, 0, -0.01, -0.03, -0.95);
    add(head, C(0.212, 0.212, 0.045, 14, true), 0x2e7d32, 0, 0.115, 0);
    add(head, B(0.3, 0.014, 0.17), new T3.MeshLambertMaterial({ color: 0x3fbf5f, transparent: true, opacity: 0.72 }), 0, 0.12, 0.27, 0.2);
    for (const sx of [-1, 1]) { add(head, TO(0.045, 0.011, 4, 10), BLK, sx * 0.075, -0.01, 0.19); box(head, 0.03, 0.03, 0.01, BLK, sx * 0.075, -0.01, 0.188); }
    box(head, 0.05, 0.012, 0.012, BLK, 0, -0.005, 0.2); box(head, 0.15, 0.035, 0.03, HAIR, 0, -0.09, 0.183); box(head, 0.05, 0.06, 0.05, SKIN, 0, -0.04, 0.2);
    info.r = 0.3; info.shadow = false; // steht in der Glaskabine – Schatten lohnen nicht
    info.anim = (p, st, dt, t) => {
      const on = st.work;
      p.body.position.y = Math.sin(t * 1.7) * 0.006;
      p.armL.rotation.x = -1.28 + (on ? Math.sin(t * 9) * 0.06 : Math.sin(t * 1.7) * 0.02);
      p.armR.rotation.x = on ? -1.18 + Math.sin(t * 15) * 0.26 : -1.28; p.armR.rotation.z = on ? Math.sin(t * 7.5) * 0.12 : 0;
      p.bill.visible = on;
      p.head.rotation.x += ((on ? 0.34 + Math.sin(t * 7.5) * 0.05 : 0.04) - p.head.rotation.x) * Math.min(1, dt * 6);
      p.head.rotation.y += ((st.look || 0) - p.head.rotation.y) * Math.min(1, dt * 5);
    };
  });

  // Bahnhofskasse: Holztisch mit Zählmaschine, Bankerlampe und Kassenbuch, Saugtrichter auf dem Tisch,
  // Schlauch zum Rohrpost-Sauger rechts daneben (das Steigrohr baut das Spiel), Schild „KASSE“ dahinter
  MODELS.stationDesk = () => make('stDesk', (g, info) => {
    box(g, 3.4, 0.06, 1.7, 0x5a4a3a, 0.35, 0.03, -0.25);
    // Tisch: Platte, Beine, Front mit Kassettenfeldern
    box(g, 1.9, 0.07, 0.86, WOOD, -0.2, 0.83, 0); for (const [x, z] of [[-1.07, 0.36], [0.67, 0.36], [-1.07, -0.36], [0.67, -0.36]]) box(g, 0.08, 0.8, 0.08, WOOD2, x, 0.4, z);
    box(g, 1.84, 0.62, 0.05, WOOD2, -0.2, 0.48, 0.4); for (const x of [-0.75, -0.2, 0.35]) box(g, 0.44, 0.42, 0.02, WOOD, x, 0.48, 0.43);
    box(g, 1.92, 0.03, 0.88, BRASS, -0.2, 0.795, 0);
    // Zählmaschine, Kassenbuch, Bankerlampe
    box(g, 0.36, 0.2, 0.3, 0x3a3d42, -0.95, 0.965, 0.05); add(g, PL(0.22, 0.06), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -0.95, 1.0, 0.205); box(g, 0.26, 0.02, 0.05, BLK, -0.95, 1.075, 0.0);
    box(g, 0.34, 0.04, 0.26, 0x7a2a2a, 0.15, 0.885, -0.12, 0, 0.2); box(g, 0.3, 0.045, 0.24, 0xf2ecd8, 0.15, 0.89, -0.12, 0, 0.2);
    cyl(g, 0.08, 0.1, 0.03, BRASS, 0.4, 0.88, -0.28, 10); cyl(g, 0.012, 0.012, 0.3, BRASS, 0.4, 1.02, -0.28, 6);
    const sh = add(g, HS(0.13, 12), 0x2e7d32, 0.4, 1.2, -0.22, Math.PI); sh.scale.set(1.4, 0.55, 0.8); add(g, S(0.04, 6, 4), basic(0xfff2c8), 0.4, 1.17, -0.22);
    // Saugtrichter auf dem Tisch, Schlauch hinüber zum Sauger
    const fy = 0.86; cyl(g, 0.26, 0.12, 0.2, BRASS, 0.42, fy + 0.12, 0.18, 14); cyl(g, 0.27, 0.27, 0.03, STEEL2, 0.42, fy + 0.225, 0.18, 14);
    add(g, geo('cirT', () => new T3.CircleGeometry(0.34, 14)), BLK, 0.42, fy + 0.21, 0.18, -Math.PI / 2).scale.setScalar(0.62);
    pipe(g, [[0.42, fy + 0.02, 0.18], [0.42, 0.5, 0.18], [0.8, 0.42, 0.18], [1.12, 0.5, 0.1]], 0.06, 0x2a2e33);
    // Rohrpost-Sauger: Kasten, Messingdeckel, Lüfterrad, grüne Lampe
    box(g, 0.62, 0.9, 0.62, STEEL, 1.45, 0.45, 0); box(g, 0.64, 0.08, 0.64, BRASS, 1.45, 0.9, 0); cyl(g, 0.21, 0.21, 0.14, BRASS, 1.45, 0.98, 0, 14);
    add(g, PL(0.3, 0.16), glow(0x7cff7a, 0x1a3a1a, 'work'), 1.45, 0.72, 0.315);
    cyl(g, 0.22, 0.22, 0.04, DARK, 1.45, 0.38, 0.32, 14, Math.PI / 2);
    const fan = dyn(grp(g, 1.45, 0.38, 0.345), 'fan'); for (let k = 0; k < 3; k++) box(fan, 0.36, 0.06, 0.015, STEEL2, 0, 0, 0, 0, 0, k * Math.PI / 3);
    // Schild hinter dem Kassierer
    for (const x of [-1.05, 0.65]) box(g, 0.07, 2.2, 0.07, STEEL, x, 1.1, -1.0);
    const L2 = labelTex(256, 72, (c, w, h) => { c.fillStyle = '#2e5a3a'; rrect(c, 4, 4, w - 8, h - 8, 10); c.fill(); c.strokeStyle = '#d8b25a'; c.lineWidth = 4; rrect(c, 10, 10, w - 20, h - 20, 8); c.stroke(); c.fillStyle = '#f2ecd8'; c.font = '700 40px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KASSE', w / 2, h / 2 + 2); });
    box(g, 1.86, 0.56, 0.05, DARK, -0.2, 2.0, -1.02); add(g, PL(1.76, 0.48), new T3.MeshLambertMaterial({ map: L2.tex }), -0.2, 2.0, -0.99);
    info.r = 0.6;
    info.anim = (p, st, dt) => { p.fan.rotation.z -= dt * (st.work ? 22 : 1.5); };
  });

  // 3.1 Veredelung: Werk über dem Hauptband (j 0 Schmelze, 1 Fabrik). Das Band läuft durch den Tunnel in der Mitte.
  MODELS.proc = (j, L, label) => make('proc' + j + '_' + L + (label || ''), (g, info) => {
    const BODY = j ? 0x3d6a8a : 0x8a4a2a, TRIM = j ? 0x2a4a62 : 0x5a2e1a, em = (info.emit = { smoke: [], steam: [], spark: [] });
    for (const sx of [-1, 1]) { box(g, 0.5, 2.5, 1.5, BODY, sx * 1.35, 1.25, 0); box(g, 0.56, 0.2, 1.56, TRIM, sx * 1.35, 0.1, 0); for (let k = 0; k < 3; k++) box(g, 0.04, 2.3, 1.52, TRIM, sx * 1.35 + sx * 0.24, 1.25, -0.5 + k * 0.5); }
    box(g, 3.2, 1.1, 1.5, BODY, 0, 2.05, 0); box(g, 3.3, 0.14, 1.6, STEEL2, 0, 2.66, 0); warnBand(g, 2.2, 0.12, 0.02, 0, 1.44, 0.76);
    const hot = glow(j ? 0x7cc8ff : 0xff8a1a, j ? 0x10283a : 0x4a1a08, 'work');
    add(g, PL(2.1, 0.28), hot, 0, 1.36, 0.755); add(g, PL(2.1, 0.28), hot, 0, 1.36, -0.755, 0, Math.PI, 0);
    const L2 = labelTex(256, 64, (c, w, h) => { c.fillStyle = '#e8e2d0'; rrect(c, 4, 4, w - 8, h - 8, 10); c.fill(); c.fillStyle = j ? '#2a4a62' : '#7a3418'; const tx = (label || (j ? 'Fabrik' : 'Schmelze')).toUpperCase(); let fs = 34; do { c.font = '700 ' + fs + 'px Fredoka, sans-serif'; } while (c.measureText(tx).width > w - 20 && --fs > 14); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tx, w / 2, h / 2 + 2); });
    add(g, PL(1.6, 0.4), new T3.MeshLambertMaterial({ map: L2.tex }), 0, 2.1, 0.76);
    if (!j) { cyl(g, 0.26, 0.32, 1.8, 0x5a5a60, 0.9, 3.55, -0.2, 12); cyl(g, 0.36, 0.36, 0.12, STEEL2, 0.9, 4.45, -0.2, 12); em.smoke.push([0.9, 4.55, -0.2]); em.spark.push([0, 0.9, 0.9]);
      if (L >= 3) { cyl(g, 0.2, 0.24, 1.3, 0x5a5a60, -0.9, 3.3, -0.2, 10); em.smoke.push([-0.9, 4.0, -0.2]); } }
    else { const gear = dyn(grp(g, 0.9, 3.0, 0), 'gear'); cyl(gear, 0.42, 0.42, 0.16, STEEL, 0, 0, 0, 12, Math.PI / 2); for (let k = 0; k < 6; k++) box(gear, 0.14, 0.2, 0.18, STEEL2, Math.cos(k * 1.047) * 0.46, Math.sin(k * 1.047) * 0.46, 0, 0, 0, k * 1.047);
      box(g, 0.8, 0.5, 0.7, 0x2a3136, -0.8, 2.97, 0); add(g, PL(0.5, 0.12), glow(0x7cff7a, 0x10201a, 'pulse'), -0.8, 3.0, 0.355); em.steam.push([-0.8, 3.3, 0]); }
    for (let k = 1; k < L; k++) box(g, 0.3, 0.08, 0.06, GOLD, -1.2 + k * 0.35, 2.5, 0.78);
    info.r = 0; info.h = 4.6;
    info.anim = (p, st, dt) => { if (p.gear) p.gear.rotation.z -= dt * (st.work ? 3 : 0.2); };
  });
  // 3.2 Verpackungsstand am Ende der Fabrikstraße: Ware kommt von links (−x) über eine Rollenbahn, die Kiste geht nach vorn (+z) aufs Abwärtsband.
  // Packtisch mit Waage, Kartonstapel, Klebeband-Abroller, Lampe und Schild; dahinter steht die Packerin mit Schürze und Kappe.
  MODELS.packer = () => make('packer2', (g, info) => {
    const TBL = 0x6b5a48, LEG = 0x4a4e53, APR = 0x3f7fbf, SKIN = 0xf1c27d;
    // Tisch
    box(g, 2.0, 0.08, 1.2, TBL, 0, 0.82, 0); box(g, 2.04, 0.04, 1.24, STEEL2, 0, 0.77, 0);
    for (const [x, z] of [[-0.92, -0.52], [0.92, -0.52], [-0.92, 0.52], [0.92, 0.52]]) box(g, 0.07, 0.78, 0.07, LEG, x, 0.39, z);
    box(g, 1.9, 0.05, 1.1, LEG, 0, 0.18, 0); warnBand(g, 1.9, 0.06, 0.02, 0, 0.24, 0.56);
    // Rollenbahn-Einlauf links und Auslaufplatte vorn
    for (let k = 0; k < 5; k++) cyl(g, 0.05, 0.05, 0.7, 0x9aa3ab, -0.85 + k * 0.12, 0.88, 0.05, 8, Math.PI / 2);
    box(g, 0.7, 0.05, 0.36, 0x5d6168, 0.35, 0.86, 0.4);
    // halb gepackte Kiste, Waage, Klebeband, Kartonstapel unter dem Tisch
    add(g, B(0.6, 0.48, 0.6), new T3.MeshLambertMaterial({ map: crateTex }), 0.25, 1.1, -0.02);
    box(g, 0.34, 0.05, 0.3, 0x2b2b2e, -0.42, 0.88, -0.32); add(g, PL(0.14, 0.06), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -0.42, 0.912, -0.165, -Math.PI / 2);
    box(g, 0.16, 0.12, 0.08, 0x8a2a2a, 0.78, 0.92, -0.3); cyl(g, 0.07, 0.07, 0.06, 0xc8a050, 0.78, 1.0, -0.3, 12, Math.PI / 2);
    for (let k = 0; k < 4; k++) box(g, 0.7, 0.025, 0.55, 0xb08a5a, -0.45, 0.24 + k * 0.03, -0.05);
    // Lampe und Schild
    box(g, 0.06, 1.5, 0.06, STEEL, 0.95, 1.55, -0.55); box(g, 0.5, 0.06, 0.06, STEEL, 0.72, 2.28, -0.55); add(g, C(0.14, 0.05, 0.12, 10), 0x3a3d42, 0.5, 2.2, -0.55);
    add(g, S(0.06, 8, 6), basic(0xfff2c8), 0.5, 2.14, -0.55);
    const L2 = labelTex(256, 64, (c, w, h) => { c.fillStyle = '#e8e2d0'; rrect(c, 4, 4, w - 8, h - 8, 10); c.fill(); c.fillStyle = '#3f7fbf'; c.font = '700 34px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('VERPACKUNG', w / 2, h / 2 + 2); });
    box(g, 0.05, 1.3, 0.05, STEEL, -0.95, 1.45, -0.55); add(g, PL(1.0, 0.25), new T3.MeshLambertMaterial({ map: L2.tex }), -0.55, 2.0, -0.52);
    // Packerin hinter dem Tisch, schaut nach vorn
    const w = dyn(grp(g, 0, 0, -0.9), 'wk');
    for (const x of [-0.11, 0.11]) { box(w, 0.18, 0.46, 0.2, 0x2f3d55, x, 0.27, 0); box(w, 0.2, 0.1, 0.28, 0x3a2a1a, x, 0.05, 0.03); }
    box(w, 0.46, 0.52, 0.28, 0xe8e2d0, 0, 0.78, 0); box(w, 0.4, 0.62, 0.02, APR, 0, 0.7, 0.15);
    const arm = (x, nm) => { const a2 = dyn(grp(w, x, 1.0, 0), nm); box(a2, 0.13, 0.36, 0.15, 0xe8e2d0, 0, -0.18, 0); box(a2, 0.11, 0.1, 0.12, SKIN, 0, -0.4, 0); return a2; };
    arm(-0.3, 'pL'); arm(0.3, 'pR');
    const hd = dyn(grp(w, 0, 1.24, 0), 'pH'); add(hd, S(0.2, 12, 9), SKIN, 0, 0, 0); add(hd, HS(0.21, 12), 0x3f7fbf, 0, 0.05, 0); box(hd, 0.2, 0.03, 0.14, 0x3f7fbf, 0, 0.06, 0.2);
    add(hd, HS(0.2, 12), 0x6a4a2a, 0, -0.02, -0.04, -1.2); for (const sx of [-1, 1]) box(hd, 0.04, 0.04, 0.02, BLK, sx * 0.07, 0.0, 0.19);
    info.r = 1.1;
    info.anim = (p, st, dt, t) => { const on = st.work; p.wk.position.y = on ? Math.abs(Math.sin(t * 6)) * 0.02 : 0;
      p.pL.rotation.x = on ? -1.1 + Math.sin(t * 6) * 0.35 : -0.2; p.pR.rotation.x = on ? -1.1 - Math.sin(t * 6 + 1) * 0.35 : -0.2; p.pR.rotation.z = on ? Math.sin(t * 3) * 0.2 : 0;
      p.pH.rotation.x = on ? 0.35 : 0.05; p.pH.rotation.y = on ? Math.sin(t * 1.5) * 0.2 : Math.sin(t * 0.6) * 0.4; };
  });

  // 3.2 Draisine: kleine Motor-Draisine für die Lore-Gleise (fährt entlang x), Sitz, Geländer, Motorkasten, Lampe
  MODELS.draisine = () => make('draisine', (g, info) => {
    const BODY = 0xc0392b, DK = 0x2b2b2e;
    box(g, 2.3, 0.14, 1.25, DK, 0, 0.42, 0); box(g, 2.2, 0.06, 1.15, 0x8d6e4b, 0, 0.52, 0); warnBand(g, 2.32, 0.08, 0.02, 0, 0.42, 0.63); warnBand(g, 2.32, 0.08, 0.02, 0, 0.42, -0.63);
    const wh = []; for (const [x, z] of [[-0.75, 0.55], [0.75, 0.55], [-0.75, -0.55], [0.75, -0.55]]) { const w = dyn(grp(g, x, 0.26, z), 'w' + wh.length); cyl(w, 0.24, 0.24, 0.1, 0x3a3d42, 0, 0, 0, 12, Math.PI / 2); box(w, 0.36, 0.05, 0.11, 0x9aa3ab, 0, 0, 0); wh.push(w); }
    box(g, 0.7, 0.5, 0.9, BODY, 0.7, 0.8, 0); box(g, 0.72, 0.06, 0.92, 0x922b21, 0.7, 1.06, 0); cyl(g, 0.06, 0.06, 0.4, DK, 0.95, 1.25, 0.3, 8);
    add(g, C(0.12, 0.09, 0.12, 10), 0x3a3d42, 1.07, 0.85, 0, 0, 0, Math.PI / 2); add(g, PL(0.14, 0.14), basic(0xfff2c8), 1.14, 0.85, 0, 0, Math.PI / 2, 0);
    box(g, 0.5, 0.1, 0.6, 0x3a2a1a, -0.35, 0.82, 0); box(g, 0.08, 0.5, 0.6, 0x3a2a1a, -0.62, 1.05, 0);
    for (const z of [-0.58, 0.58]) { box(g, 2.0, 0.05, 0.05, 0xf2c21a, 0, 1.05, z); for (const x of [-0.95, 0, 0.95]) box(g, 0.05, 0.5, 0.05, 0xf2c21a, x, 0.8, z); }
    const lev = dyn(grp(g, 0.2, 0.55, 0.0), 'lev'); box(lev, 0.05, 0.55, 0.05, 0x9aa3ab, 0, 0.27, 0); add(lev, S(0.06, 8, 6), 0xd32f2f, 0, 0.56, 0);
    info.r = 0;
    info.anim = (p, st, dt) => { const v = st.v || 0; for (let k = 0; k < 4; k++) p['w' + k].rotation.z -= v * dt / 0.24; p.lev.rotation.z = -Math.max(-0.5, Math.min(0.5, v * 0.05)); };
  });

  // 3.2 Bohr-Fahrzeug: Raupe mit Kabine, Front (+x) mit drehendem Bohrkopf
  MODELS.borer = () => make('borer', (g, info) => {
    const Y = 0xf2c21a, DK = 0x2b2b2e;
    for (const z of [-0.62, 0.62]) { box(g, 2.1, 0.42, 0.36, DK, 0, 0.24, z); for (let k = 0; k < 5; k++) cyl(g, 0.16, 0.16, 0.38, 0x4a4e53, -0.8 + k * 0.4, 0.22, z, 10, Math.PI / 2); for (let k = 0; k < 10; k++) box(g, 0.05, 0.04, 0.38, 0x1a1a1c, -1.0 + k * 0.22, 0.46, z); }
    box(g, 1.8, 0.5, 1.0, Y, -0.1, 0.7, 0); box(g, 1.82, 0.06, 1.02, 0x3a3d42, -0.1, 0.96, 0); warnBand(g, 1.8, 0.1, 0.02, -0.1, 0.55, 0.51);
    box(g, 0.75, 0.7, 0.85, Y, -0.5, 1.32, 0); add(g, PL(0.6, 0.42), new T3.MeshPhongMaterial({ color: 0x9fd8ef, transparent: true, opacity: 0.55, shininess: 90 }), -0.12, 1.36, 0, 0, Math.PI / 2, 0); box(g, 0.8, 0.06, 0.9, 0x3a3d42, -0.5, 1.7, 0);
    beacon(g, -0.5, 1.73, 0.3); cyl(g, 0.07, 0.08, 0.5, DK, -0.85, 1.35, -0.32, 8);
    box(g, 0.3, 0.5, 0.6, 0x5d6168, 0.85, 0.75, 0);
    const hd = dyn(grp(g, 1.05, 0.75, 0), 'head'); add(hd, C(0.42, 0.06, 0.9, 12), 0x9aa3ab, 0.45, 0, 0, 0, 0, -Math.PI / 2);
    for (let k = 0; k < 4; k++) { const fl = grp(hd, 0.35, 0, 0); fl.rotation.x = k * Math.PI / 2; box(fl, 0.7, 0.05, 0.08, 0x6d757c, 0.05, 0.26, 0, 0, 0, -0.45); }
    info.r = 0;
    info.anim = (p, st, dt) => { p.head.rotation.x += dt * (st.work ? 18 : st.move ? 3 : 0.4); };
  });

  // Strom-Update (Dev): Solarreihe (6 Panels), Windrad, großer Aufzug zur Oberfläche, Wechselrichter
  MODELS.solarRow = () => make('solarRow', (g, info) => {
    const cellT = labelTex(128, 128, (c, w, h) => { c.fillStyle = '#16305e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6f8fc8'; c.lineWidth = 2; for (let k = 0; k <= 4; k++) { c.beginPath(); c.moveTo(k * w / 4, 0); c.lineTo(k * w / 4, h); c.stroke(); c.beginPath(); c.moveTo(0, k * h / 4); c.lineTo(w, k * h / 4); c.stroke(); } }).tex;
    const cm = new T3.MeshPhongMaterial({ map: cellT, shininess: 90, specular: 0x8899bb });
    // Panels nach Süden geneigt: vordere Kante (z+) unten, hintere (z−) oben; Stützen reichen genau bis an die Träger
    const TL = 0.5, yC = 0.95, zF = 0.42, zB = -0.42, yF = yC - Math.tan(TL) * zF - 0.06, yB = yC + Math.tan(TL) * zF - 0.06;
    for (let k = 0; k < 6; k++) { const pan = grp(g, -5 + k * 2.0, yC, 0); pan.rotation.x = TL; box(pan, 1.9, 0.05, 1.22, 0x9aa3ab, 0, 0, 0); add(pan, PL(1.82, 1.14), cm, 0, 0.03, 0, -Math.PI / 2); }
    for (const [z, y] of [[zF, yF], [zB, yB]]) box(g, 12.0, 0.08, 0.08, 0x8a9096, 0, y, z); // Längsträger
    for (let x = -5.5; x <= 5.6; x += 2.75) { box(g, 0.1, yF, 0.1, STEEL, x, yF / 2, zF); box(g, 0.1, yB, 0.1, STEEL, x, yB / 2, zB);
      box(g, 0.06, 0.06, zF - zB, 0x8a9096, x, yF - 0.05, 0); box(g, 0.05, Math.hypot(yB - 0.15, zF - zB), 0.05, 0x8a9096, x, (yB + 0.15) / 2, 0, Math.atan2(zB - zF, yB - 0.15));
      for (const z of [zF, zB]) box(g, 0.3, 0.08, 0.3, 0x9a9890, x, 0.04, z); }
    info.r = 0;
  });
  MODELS.windmill = () => make('windmill', (g, info) => {
    cyl(g, 1.1, 1.3, 0.4, 0x9aa3ab, 0, 0.2, 0, 14); cyl(g, 0.28, 0.48, 9.0, 0xe8ecef, 0, 4.7, 0, 14);
    const nac = grp(g, 0, 9.3, 0); box(nac, 0.7, 0.7, 1.7, 0xe8ecef, 0, 0, -0.2); cyl(nac, 0.32, 0.32, 0.4, 0xd0d6da, 0, 0, 0.75, 12, Math.PI / 2);
    const rot = dyn(grp(nac, 0, 0, 0.95), 'rot'); add(rot, S(0.32, 12, 8), 0xffffff, 0, 0, 0.1);
    for (let k = 0; k < 3; k++) { const b = grp(rot, 0, 0, 0); b.rotation.z = k * Math.PI * 2 / 3; box(b, 0.32, 4.4, 0.06, 0xf4f6f8, 0, 2.3, 0); box(b, 0.34, 0.5, 0.07, 0xd32f2f, 0, 4.25, 0); }
    beacon(nac, 0, 0.36, -0.9, 0xff3a2a);
    info.r = 0; info.h = 14;
    info.anim = (p, st, dt) => { p.rot.rotation.z -= dt * (st.speed || 0.5) * 2.2; };
  });
  MODELS.bigLift = () => make('bigLift', (g, info) => {
    box(g, 3.6, 0.25, 3.0, STEEL2, 0, 0.12, 0); warnBand(g, 3.6, 0.08, 0.02, 0, 0.2, 1.51);
    for (const [x, z] of [[-1.6, -1.3], [1.6, -1.3], [-1.6, 1.3], [1.6, 1.3]]) box(g, 0.22, 7.4, 0.22, 0xb5542c, x, 3.7, z);
    for (let y = 1.6; y < 7.2; y += 1.8) { for (const z of [-1.3, 1.3]) box(g, 3.4, 0.12, 0.12, 0x8a3e1e, 0, y, z); for (const x of [-1.6, 1.6]) box(g, 0.12, 0.12, 2.6, 0x8a3e1e, x, y, 0); }
    box(g, 3.8, 0.3, 3.2, 0x8a3e1e, 0, 7.45, 0);
    for (const x of [-0.9, 0.9]) { const w = dyn(grp(g, x, 8.3, 0), 'wh' + (x < 0 ? 'L' : 'R')); add(w, TO(0.7, 0.07, 6, 20), 0xc0392b, 0, 0, 0, 0, Math.PI / 2, 0); for (let k = 0; k < 4; k++) box(w, 0.05, 1.3, 0.05, 0x8a2a1e, 0, 0, 0, k * Math.PI / 4, 0, 0); }
    box(g, 2.4, 2.4, 2.2, 0x3a3d42, 0, 1.45, 0); for (let x = -1; x <= 1; x += 0.25) box(g, 0.04, 2.0, 0.04, 0x9aa3ab, x, 1.3, 1.12);
    add(g, PL(1.6, 0.3), glow(0x7cff7a, 0x1a3a1a, 'pulse'), 0, 2.45, 1.11);
    info.r = 0;
    info.anim = (p, st, dt) => { const v = st.work ? 4 : 0.3; p.whL.rotation.x += dt * v; p.whR.rotation.x -= dt * v; };
  });
  MODELS.inverter = () => make('inverter', (g, info) => {
    box(g, 1.4, 1.5, 0.8, 0xd6dde1, 0, 0.75, 0); box(g, 1.46, 0.08, 0.86, 0x9aa3ab, 0, 1.52, 0);
    for (let k = 0; k < 3; k++) add(g, PL(0.3, 0.1), glow(k ? 0x7cff7a : 0xffd27a, 0x1a3a1a, 'pulse'), -0.4 + k * 0.4, 1.1, 0.41);
    for (let k = 0; k < 6; k++) box(g, 1.1, 0.04, 0.02, 0x9aa3ab, 0, 0.3 + k * 0.1, 0.41);
    info.r = 0.7;
  });

  // 3.1 Vorarbeiter: Warnweste, gelber Helm, Klemmbrett
  MODELS.foreman = () => make('foreman', (g, info) => {
    const SKIN = 0xf1c27d, VEST = 0xff7a1a, TROU = 0x2f3d55;
    const body = dyn(grp(g), 'body');
    for (const x of [-0.11, 0.11]) { box(body, 0.18, 0.46, 0.2, TROU, x, 0.27, 0); box(body, 0.2, 0.12, 0.28, 0x3a2a1a, x, 0.06, 0.03); }
    box(body, 0.46, 0.52, 0.28, 0x3a5a8a, 0, 0.78, 0); box(body, 0.48, 0.4, 0.3, VEST, 0, 0.8, 0); for (const y of [0.7, 0.86]) box(body, 0.49, 0.04, 0.31, 0xe8e8d0, 0, y, 0);
    const arm = (x, nm) => { const a = dyn(grp(body, x, 1.0, 0), nm); box(a, 0.13, 0.36, 0.15, 0x3a5a8a, 0, -0.18, 0); box(a, 0.11, 0.1, 0.12, SKIN, 0, -0.4, 0); return a; };
    arm(-0.3, 'armL'); const aR = arm(0.3, 'armR');
    const cb = grp(aR, 0, -0.42, 0.12); box(cb, 0.22, 0.3, 0.02, 0x8a6a3a, 0, 0, 0, -0.9); box(cb, 0.18, 0.24, 0.022, 0xf6f1e2, 0, 0.01, 0.005, -0.9);
    const head = dyn(grp(body, 0, 1.24, 0), 'head'); add(head, S(0.2, 12, 9), SKIN, 0, 0, 0);
    add(head, HS(0.23, 12), 0xffd21a, 0, 0.06, 0); cyl(head, 0.27, 0.27, 0.03, 0xffd21a, 0, 0.06, 0.02, 14); box(head, 0.12, 0.03, 0.02, BLK, 0, -0.08, 0.19);
    for (const sx of [-1, 1]) box(head, 0.04, 0.04, 0.02, BLK, sx * 0.07, 0.0, 0.19);
    info.r = 0.3;
    info.anim = (p, st, dt, t) => { const on = st.work; p.body.position.y = on ? Math.abs(Math.sin(t * 8)) * 0.04 : Math.sin(t * 1.6) * 0.006;
      p.armL.rotation.x = on ? Math.sin(t * 8) * 0.7 : -0.1; p.armR.rotation.x = on ? -Math.sin(t * 8) * 0.5 - 0.6 : -0.9; p.head.rotation.y = on ? 0 : Math.sin(t * 0.7) * 0.5; };
  });

  // Lore
  MODELS.lore = (col) => make('lore' + col, (g, info) => {
    box(g, 2.3, 0.14, 1.25, DARK, 0, 0.42, 0);
    for (const [x, z, w, d] of [[0, 0.62, 2.5, 0.1], [0, -0.62, 2.5, 0.1], [1.2, 0, 0.1, 1.34], [-1.2, 0, 0.1, 1.34]]) box(g, w, 0.72, d, col, x, 0.83, z);
    for (const sz of [-1, 1]) { box(g, 2.52, 0.08, 0.12, STEEL, 0, 1.2, sz * 0.62); rivets(g, -1.1, 1.1, 0.83, sz * 0.68, 7); box(g, 2.52, 0.08, 0.12, STEEL, 0, 0.5, sz * 0.62); }
    for (const sx of [-1, 1]) box(g, 0.3, 0.1, 0.2, STEEL2, sx * 1.35, 0.42, 0);
    for (const [wx, wz] of [[-0.8, 0.5], [-0.8, -0.5], [0.8, 0.5], [0.8, -0.5]]) { cyl(g, 0.22, 0.22, 0.1, 0x26262a, wx, 0.25, wz, 12, Math.PI / 2); cyl(g, 0.08, 0.08, 0.12, 0x9aa3ab, wx, 0.25, wz, 8, Math.PI / 2); }
    info.r = 1.3;
  });

  // Verladebahnhof: Lok, Wagen, Kran, Bahnsteig mit Dach
  MODELS.loco = () => make('loco', (g, info) => {
    const BODY = 0x2f5d3a;
    box(g, 4.2, 0.3, 1.5, DARK, 0, 0.6, 0); warnBand(g, 4.22, 0.1, 0.02, 0, 0.6, 0.76); warnBand(g, 4.22, 0.1, 0.02, 0, 0.6, -0.76);
    box(g, 2.6, 1.1, 1.2, BODY, -0.6, 1.3, 0); for (let x = -1.7; x < 0.6; x += 0.3) box(g, 0.04, 0.8, 1.24, 0x264d30, x, 1.3, 0);
    box(g, 1.3, 1.7, 1.45, BODY, 1.3, 1.6, 0); box(g, 1.4, 0.1, 1.55, DARK, 1.3, 2.48, 0);
    const win = glow(0xffe0a0, 0x3a3020, 'pulse'); for (const sz of [-1, 1]) add(g, PL(0.9, 0.45), win, 1.3, 1.95, sz * 0.735, 0, sz * Math.PI / 2, 0); add(g, PL(1.0, 0.45), win, 1.96, 1.95, 0, 0, Math.PI / 2, 0);
    for (const sz of [-0.4, 0.4]) add(g, geo('cirL', () => new T3.CircleGeometry(0.1, 10)), glow(0xfff2c0, 0x3a3020, 'pulse'), 2.11, 0.95, sz, 0, Math.PI / 2, 0);
    add(g, B(0.5, 0.4, 0.02), grillM(), -1.9, 1.3, 0.61);
    cyl(g, 0.08, 0.08, 0.4, DARK, -1.2, 2.0, 0, 8); box(g, 0.3, 0.12, 0.12, BRASS, 1.0, 2.6, 0);
    for (const x of [-1.3, 1.3]) { const bo = grp(g, x, 0, 0); box(bo, 1.3, 0.3, 1.3, STEEL2, 0, 0.42, 0); for (const wx of [-0.4, 0.4]) for (const sz of [-1, 1]) dyn(add(bo, C(0.26, 0.26, 0.1, 12), 0x26262a, wx, 0.28, sz * 0.62, Math.PI / 2), 'wheel'); }
    info.r = 2.2;
  });
  MODELS.wagon = () => make('wagon', (g, info) => {
    box(g, 3.6, 0.25, 1.5, DARK, 0, 0.55, 0); for (const sz of [-1, 1]) { box(g, 3.6, 0.35, 0.08, 0x6a4a2a, 0, 0.85, sz * 0.72); rivets(g, -1.6, 1.6, 0.85, sz * 0.77, 8); } for (const sx of [-1, 1]) box(g, 0.08, 0.35, 1.5, 0x6a4a2a, sx * 1.78, 0.85, 0);
    for (const x of [-1.2, 1.2]) { box(g, 1.0, 0.25, 1.3, STEEL2, x, 0.36, 0); for (const wx of [-0.3, 0.3]) for (const sz of [-1, 1]) dyn(add(g, C(0.24, 0.24, 0.1, 12), 0x26262a, x + wx, 0.26, sz * 0.62, Math.PI / 2), 'wheel'); }
    for (const sx of [-1, 1]) box(g, 0.3, 0.1, 0.2, STEEL2, sx * 1.95, 0.5, 0);
    info.r = 1.9;
  });
  MODELS.crane = () => make('crane', (g, info) => {
    for (const x of [-1.6, 1.6]) { for (const z of [-0.5, 0.5]) box(g, 0.2, 4.2, 0.2, YEL, x, 2.1, z); strut(g, [x, 0.3, -0.5], [x, 3.8, 0.5], 0.08, YEL); box(g, 0.5, 0.2, 1.4, DARK, x, 0.1, 0); }
    box(g, 3.6, 0.35, 0.3, YEL, 0, 4.25, -0.3); box(g, 3.6, 0.35, 0.3, YEL, 0, 4.25, 0.3); warnBand(g, 3.6, 0.1, 0.02, 0, 4.1, 0.46);
    const tr = dyn(grp(g, 0, 4.5, 0), 'trolley'); box(tr, 0.7, 0.35, 0.9, DARK, 0, 0, 0); box(tr, 0.5, 0.2, 0.5, STEEL, 0, 0.27, 0);
    const hk = dyn(grp(tr, 0, -0.2, 0), 'hook'); box(hk, 0.7, 0.12, 0.7, STEEL2, 0, 0, 0); for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) box(hk, 0.04, 0.25, 0.04, BLK, x, -0.15, z);
    const cb = dyn(add(tr, C(0.02, 0.02, 1, 6), BLK, 0, -0.1, 0), 'cable');
    info.r = 0;
  });
  MODELS.signal = () => make('signal', (g, info) => {
    cyl(g, 0.06, 0.08, 2.6, STEEL, 0, 1.3, 0, 8); box(g, 0.3, 0.7, 0.2, DARK, 0, 2.5, 0.1);
    add(g, geo('cirSig', () => new T3.CircleGeometry(0.08, 10)), glow(0xff2a1a, 0x2a0a08, 'alarm'), 0, 2.65, 0.205); add(g, geo('cirSig', () => new T3.CircleGeometry(0.08, 10)), glow(0x3aff5a, 0x0a2a10, 'pulse'), 0, 2.38, 0.205);
    info.r = 0.2;
  });

  // Förderturm mit Aufzug (Personen und Kisten)
  MODELS.elevator = () => make('elev', (g, info) => {
    const H = 7.6;
    box(g, 4.2, 0.2, 3.6, STEEL2, 0, 0.1, 0); warnBand(g, 4.2, 0.06, 0.02, 0, 0.16, 1.81);
    for (const [x, z] of [[-1.3, -1.2], [1.3, -1.2]]) { strut(g, [x, 0.2, z], [x * 0.35, H, -0.5], 0.18, STEEL); strut(g, [x, 0.2, z + 2.2], [x * 0.35, H, -0.5], 0.14, STEEL2); }
    for (let y = 1.5; y < H; y += 1.5) { const f = y / H, w = 2.6 * (1 - f) + 0.9 * f; strut(g, [-w / 2, y, -1.2 + 0.7 * f], [w / 2, y, -1.2 + 0.7 * f], 0.08, STEEL2); }
    box(g, 1.4, 0.2, 1.0, DARK, 0, H + 0.05, -0.5);
    for (const sx of [-0.35, 0.35]) { const w = dyn(grp(g, sx, H + 0.55, -0.5), 'wheel'); add(w, TO(0.5, 0.06, 6, 20), 0xc62828, 0, 0, 0, 0, Math.PI / 2, 0); for (let k = 0; k < 6; k++) box(w, 0.04, 0.9, 0.04, STEEL2, 0, 0, 0, (k / 6) * Math.PI, 0, 0); cyl(w, 0.08, 0.08, 0.14, DARK, 0, 0, 0, 8, 0, 0, Math.PI / 2); }
    // Kabine
    const cage = dyn(grp(g, 0, 0.2, 0.6), 'cage');
    box(cage, 1.6, 0.1, 1.6, plateM(), 0, 0.05, 0); box(cage, 1.6, 0.1, 1.6, STEEL2, 0, 2.3, 0);
    for (const [x, z] of [[-0.78, -0.78], [0.78, -0.78], [-0.78, 0.78], [0.78, 0.78]]) box(cage, 0.08, 2.3, 0.08, YEL, x, 1.17, z);
    for (const y of [0.9, 1.6]) for (const sz of [-1, 1]) box(cage, 1.6, 0.05, 0.05, STEEL, 0, y, sz * 0.78);
    add(cage, PL(0.3, 0.1), glow(0xfff2c0, 0x3a3020, 'pulse'), 0, 2.24, 0, Math.PI / 2);
    // Kisten-Aufzug daneben
    const cl = dyn(grp(g, 1.75, 0.2, 0.9), 'clift'); box(cl, 0.9, 0.08, 0.9, STEEL2, 0, 0.04, 0); for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42]]) box(cl, 0.06, 0.7, 0.06, YEL, x, 0.35, z);
    for (const x of [1.3, 2.2]) box(g, 0.1, 3.0, 0.1, STEEL, x, 1.5, 0.45);
    box(g, 1.3, 1.2, 1.0, 0x3d5a73, -1.5, 0.8, -1.3); add(g, PL(0.4, 0.2), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -1.5, 1.1, -0.795);
    beacon(g, 0, H + 0.15, 0.0);
    info.r = 0;
  });

  // Bretter-Absperrung (Tor, noch nicht gekauft)
  MODELS.gate = () => make('gate', (g, info) => {
    [[0.45, 0.12], [1.05, -0.1], [1.65, 0.08]].forEach(([y, r], k) => box(g, 0.14, 0.32, 5.2, k % 2 ? 0x8d6a42 : 0x9c7748, 0.1 * (k - 1), y, 0, r));
    for (const z of [-2.1, 2.1]) box(g, 0.22, 2.1, 0.22, WOOD2, 0, 1.05, z);
    box(g, 0.06, 0.6, 0.9, 0xffc928, 0.22, 1.1, 0, Math.PI / 4);
    info.r = 0;
  });

  // Bergmann (Spielfigur)
  MODELS.miner = () => make('miner', (g, info) => {
    const SUIT = 0xe86a1c, DEN = 0x2f3d5a, SKIN = 0xf1c27d, REF = 0xe8f0f0;
    const body = dyn(grp(g), 'body');
    const leg = (x, nm) => { const l = dyn(grp(body, x, 0.46, 0), nm); box(l, 0.19, 0.36, 0.21, DEN, 0, -0.18, 0); box(l, 0.2, 0.04, 0.22, REF, 0, -0.26, 0); box(l, 0.21, 0.12, 0.3, BLK, 0, -0.4, 0.04); return l; };
    leg(-0.12, 'legL'); leg(0.12, 'legR');
    box(body, 0.48, 0.5, 0.3, SUIT, 0, 0.72, 0); for (const y of [0.6, 0.78]) box(body, 0.49, 0.04, 0.31, REF, 0, y, 0); box(body, 0.5, 0.06, 0.32, 0x3a2a1a, 0, 0.5, 0); box(body, 0.12, 0.1, 0.08, BLK, 0.16, 0.5, 0.17);
    for (const sx of [-1, 1]) box(body, 0.06, 0.5, 0.04, DEN, sx * 0.12, 0.74, 0.155);
    const arm = (x, nm) => { const a = dyn(grp(body, x, 0.93, 0), nm); box(a, 0.14, 0.32, 0.16, SUIT, 0, -0.16, 0); box(a, 0.15, 0.04, 0.17, REF, 0, -0.2, 0); box(a, 0.13, 0.12, 0.14, 0x5a3a1a, 0, -0.37, 0); return a; };
    arm(-0.32, 'armL'); const aR = arm(0.32, 'armR');
    add(body, S(0.21, 12, 9), SKIN, 0, 1.15, 0);
    add(body, HS(0.245, 14), 0xf2c21a, 0, 1.19, 0); box(body, 0.52, 0.035, 0.52, 0xf2c21a, 0, 1.19, 0); box(body, 0.06, 0.08, 0.06, BLK, 0, 1.3, 0.2);
    add(body, C(0.06, 0.06, 0.06, 10), glow(0xfff4c0, 0x3a3020, 'pulse'), 0, 1.3, 0.24, Math.PI / 2);
    box(body, 0.06, 0.06, 0.02, BLK, -0.08, 1.13, 0.205); box(body, 0.06, 0.06, 0.02, BLK, 0.08, 1.13, 0.205);
    // Tragegestell
    const fr = grp(body, 0, 0.75, -0.2); for (const sx of [-1, 1]) box(fr, 0.04, 0.7, 0.04, WOOD2, sx * 0.18, 0.05, -0.05); box(fr, 0.42, 0.04, 0.3, WOOD2, 0, -0.28, -0.15); box(fr, 0.4, 0.04, 0.04, WOOD2, 0, 0.35, -0.05);
    // Werkzeug-Stiel mit Griffwicklung (Stiel zeigt nach +z, der Kopf sitzt vorn)
    const tool = dyn(grp(aR, 0, -0.38, 0.05), 'tool'); cyl(tool, 0.03, 0.036, 0.74, 0x8d6e4b, 0, 0, 0.25, 8, Math.PI / 2);
    for (let k = 0; k < 4; k++) cyl(tool, 0.041, 0.041, 0.035, 0x2b2b2e, 0, 0, -0.02 + k * 0.05, 8, Math.PI / 2);
    // Spitzhacke: Stahlmanschette, zwei sich verjüngende, leicht gebogene Spitzen
    { const t = dyn(grp(tool), 'tPick'), MET = 0xa9b2ba, MET2 = 0x7d868e;
      box(t, 0.1, 0.11, 0.12, MET2, 0, 0, 0.58); box(t, 0.12, 0.03, 0.14, 0x5f676e, 0, 0.065, 0.58);
      for (const sx of [-1, 1]) { const arm = grp(t, sx * 0.05, 0, 0.58); arm.rotation.z = sx * -0.18;
        cyl(arm, 0.045, 0.04, 0.16, MET, sx * 0.08, 0, 0, 8, 0, 0, Math.PI / 2);
        const tip = cyl(arm, 0.038, 0.004, 0.2, MET, sx * 0.25, -0.025, 0, 8, 0, 0, sx * Math.PI / 2 + sx * 0.25); } }
    { const t = dyn(grp(tool), 'tShovel'); box(t, 0.3, 0.03, 0.34, 0x7d878d, 0, 0, 0.66); box(t, 0.3, 0.08, 0.03, 0x7d878d, 0, 0.04, 0.82); }
    { const t = dyn(grp(tool), 'tPan'); cyl(t, 0.26, 0.18, 0.07, 0x5d6168, 0, 0, 0.62, 14); cyl(t, 0.12, 0.12, 0.072, 0xffcf3a, 0, 0.005, 0.62, 10); }
    { const t = dyn(grp(tool), 'tHammer'); box(t, 0.3, 0.16, 0.16, 0x4a4e53, 0, 0, 0.55); }
    { const t = dyn(grp(tool), 'tJack'); cyl(t, 0.09, 0.09, 0.3, 0x3d5a73, 0, 0, 0.45, 10, Math.PI / 2); cyl(t, 0.025, 0.0, 0.22, 0xd0d4d8, 0, 0, 0.68, 6, Math.PI / 2); box(t, 0.3, 0.04, 0.04, BLK, 0, 0, 0.32); }
    { const t = dyn(grp(tool), 'tChisel'); cyl(t, 0.04, 0.0, 0.25, 0xd0d4d8, 0, 0, 0.6, 6, Math.PI / 2); add(t, S(0.06, 8, 6), glow(0xff5ad8, 0x4a1040, 'pulse'), 0, 0, 0.45); }
    info.r = 0.35; info.shadow = true;
  });
  TM.animMiner = (m, walk, work, dt, carry, seat) => {
    const p = m.p; m.ph = (m.ph || 0) + dt * (walk ? 11 : work ? 9 : 2);
    if (seat) { // sitzend im Fahrzeug: Beine angewinkelt, Hände am Lenkrad, Lenken bewegt die Arme, leichtes Rütteln beim Fahren
      const st = seat.steer || 0, sp = seat.speed || 0, rb = sp > 0.2 ? Math.sin(m.ph * 3) * 0.015 * Math.min(1, sp / 5) : 0;
      p.legL.rotation.x = -1.45; p.legR.rotation.x = -1.45; p.armL.rotation.x = -1.05 + st * 0.35; p.armR.rotation.x = -1.05 - st * 0.35; p.armL.rotation.z = -0.15; p.armR.rotation.z = 0.15;
      p.tool.visible = false; p.tool.rotation.x = 0; p.body.rotation.x = 0.08 + Math.min(0.12, sp * 0.015); p.body.rotation.z = -st * 0.12; p.body.position.y = rb; return; }
    p.body.rotation.z = 0;
    const s = walk ? Math.sin(m.ph) * 0.6 : 0;
    p.legL.rotation.x = s; p.legR.rotation.x = -s; p.armL.rotation.x = carry && !work ? -0.5 : -s * 0.8;
    p.tool.visible = !!work;
    if (work && !walk) {
      // ruhiger Hieb: langsam über den Kopf ausholen (60 %), schnell zuschlagen (20 %), kurz zurückfedern (20 %)
      m.sw = ((m.sw || 0) + dt / 0.46) % 1; const u = m.sw, ease = (x) => x * x * (3 - 2 * x);
      const UP = -2.75, HIT = -0.55; let a, lean;
      if (u < 0.6) { const e = ease(u / 0.6); a = HIT + (UP - HIT) * e; lean = -0.08 * e; }
      else if (u < 0.8) { const e = Math.pow((u - 0.6) / 0.2, 2); a = UP + (HIT - UP) * e; lean = -0.08 + 0.3 * e; }
      else { const e = ease((u - 0.8) / 0.2); a = HIT - 0.18 * Math.sin(e * Math.PI); lean = 0.22 * (1 - e); }
      p.armR.rotation.x = a; p.armL.rotation.x = a + 0.12; p.armR.rotation.z = 0.12; p.armL.rotation.z = -0.25;
      p.tool.rotation.x = 0.35; p.body.rotation.x = lean; p.body.position.y = -Math.max(0, lean) * 0.12;
    } else {
      p.armR.rotation.x = carry ? -0.5 : s * 0.8; p.armR.rotation.z = 0; p.armL.rotation.z = 0; p.tool.rotation.x = 0; p.body.rotation.x = 0;
      p.body.position.y = walk ? Math.abs(Math.sin(m.ph)) * 0.06 : 0;
    }
  };

  // ---------- Aufträge: Auftragsbüro, LKW-Tunnel, LKW, Sortier-Klappe, Ablage, Wendelrutsche ----------
  // Auftragsbüro (Front nach +z): Container mit Vordach, Auftragstafel mit Zetteln, Dachschild und Fahne
  MODELS.ctrOffice = () => make('ctrOff', (g, info) => {
    const COL = 0xb5542c, COL2 = 0x9c4625, TRIM = 0x5a2a16, DS = { side: T3.DoubleSide };
    box(g, 4.5, 0.15, 2.9, STEEL2, 0, 0.075, 0); warnBand(g, 4.5, 0.05, 0.02, 0, 0.1, 1.46);
    box(g, 4.2, 2.3, 2.6, COL, 0, 1.3, 0); for (let x = -1.98; x < 2; x += 0.22) box(g, 0.05, 2.2, 2.64, COL2, x, 1.3, 0);
    box(g, 4.3, 0.12, 2.7, TRIM, 0, 2.51, 0);
    // kleines Vordach über der Tür
    box(g, 1.3, 0.07, 0.75, STEEL2, 1.45, 2.3, 1.68, 0.12); for (const x of [0.88, 2.02]) strut(g, [x, 1.95, 1.33], [x, 2.27, 2.0], 0.05, STEEL);
    // Fenster, Tür mit Stufen
    const win = glow(0xffd98a, 0x3a3020, 'pulse');
    box(g, 0.9, 0.66, 0.06, DARK, -1.4, 1.62, 1.31); add(g, PL(0.78, 0.54), win, -1.4, 1.62, 1.345);
    box(g, 0.78, 1.65, 0.06, TRIM, 1.45, 0.98, 1.31); add(g, S(0.04, 6, 4), BRASS, 1.2, 0.98, 1.35);
    for (let k = 0; k < 2; k++) box(g, 0.9, 0.08, 0.3, STEEL2, 1.45, 0.12 + k * 0.08, 1.58 + (1 - k) * 0.25);
    // Auftragstafel mit Zetteln
    box(g, 1.4, 1.05, 0.07, WOOD2, 0.05, 1.55, 1.33); box(g, 1.26, 0.92, 0.02, 0xc9a46c, 0.05, 1.55, 1.37);
    for (const [x, y, c, r] of [[-0.4, 1.78, 0xfff6d8, 0.08], [-0.02, 1.82, 0xffe082, -0.06], [0.42, 1.76, 0xfff6d8, 0.1], [-0.36, 1.32, 0xffe082, -0.05], [0.06, 1.35, 0xfff6d8, 0.04], [0.45, 1.3, 0xffe082, -0.1]]) {
      add(g, PL(0.27, 0.33), c, 0.05 + x, y, 1.385, 0, 0, r); add(g, S(0.022, 5, 4), 0xc62828, 0.05 + x, y + 0.13, 1.39); }
    // Schild „AUFTRÄGE“ auf dem Dach, zur Kamera geneigt
    const L2 = labelTex(512, 128, (c, w, h) => { c.fillStyle = '#f3e3c3'; rrect(c, 6, 6, w - 12, h - 12, 18); c.fill(); c.lineWidth = 8; c.strokeStyle = '#5a2a16'; c.stroke(); paintIcon(c, 'clip', 74, h / 2, 74, '#b5542c', 2.6); c.fillStyle = '#5a2a16'; c.font = '700 66px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('AUFTRÄGE', w / 2 + 44, h / 2 + 4); });
    for (const x of [-1.25, 1.25]) box(g, 0.08, 0.75, 0.08, STEEL, x, 2.9, 0.5);
    box(g, 3.12, 0.84, 0.06, TRIM, 0, 3.32, 0.52, -0.32); add(g, PL(3.0, 0.75), new T3.MeshLambertMaterial({ map: L2.tex }), 0, 3.33, 0.557, -0.32);
    // Fahne
    cyl(g, 0.04, 0.05, 4.3, 0x9aa3ab, -2.0, 2.15, -1.05, 8); add(g, S(0.07, 8, 6), GOLD, -2.0, 4.32, -1.05);
    const fl = dyn(grp(g, -2.0, 3.92, -1.05), 'flag'); add(fl, PL(1.0, 0.6), lam(0xe0782a, DS), 0.52, 0, 0);
    // Klimagerät, Rohrpost-Anschluss hinten rechts
    box(g, 0.8, 0.45, 0.55, 0x9aa3ab, -0.9, 2.79, -0.75); add(g, geo('cirF', () => new T3.CircleGeometry(0.18, 12)), BLK, -0.9, 3.021, -0.75, -Math.PI / 2);
    box(g, 0.5, 0.36, 0.5, STEEL, 1.6, 2.75, -1.0); cyl(g, 0.21, 0.21, 0.14, BRASS, 1.6, 2.98, -1.0, 14);
    info.r = 0; info.h = 3.8;
    info.anim = (p, st, dt, t) => { if (p.flag) p.flag.rotation.y = Math.sin(t * 1.9) * 0.28 + Math.sin(t * 4.7) * 0.06; };
  });
  // LKW-Tunnel in der Höhlenwand (Öffnung nach +x): Portal mit Warnstreifen, Rolltor, dunkles Inneres, Fahrspur in der Halle
  MODELS.tunnel = () => make('tunnel', (g, info) => {
    const CON = 0x8d877d, CON2 = 0x6d675f, HW = 1.6, H = 3.1;
    add(g, PL(HW * 2 + 0.4, H + 0.3), basic(0x060505), -0.95, (H + 0.3) / 2, 0, 0, Math.PI / 2, 0);
    for (const sz of [-1, 1]) box(g, 1.0, H, 0.25, CON2, -0.5, H / 2, sz * (HW + 0.12));
    box(g, 1.0, 0.3, HW * 2 + 0.5, CON2, -0.5, H + 0.15, 0);
    for (const sz of [-1, 1]) { box(g, 0.55, H + 0.7, 0.55, CON, 0.05, (H + 0.7) / 2, sz * (HW + 0.3)); warnBand(g, 0.57, 0.5, 0.57, 0.05, 0.5, sz * (HW + 0.3)); }
    box(g, 0.75, 0.8, HW * 2 + 1.2, CON, 0.05, H + 0.4, 0); warnBand(g, 0.02, 0.18, HW * 2 + 1.1, 0.43, H + 0.4, 0);
    // Rolltor: rollt in den Kasten über der Öffnung
    const door = dyn(grp(g, 0.14, H, 0), 'door');
    box(door, 0.06, H, HW * 2, 0x7d858b, 0, -H / 2, 0); for (let y = 0.2; y < H; y += 0.26) box(door, 0.08, 0.04, HW * 2, 0x60686e, 0, -y, 0);
    box(g, 0.5, 0.5, HW * 2 + 0.3, STEEL2, 0.3, H + 0.05, 0);
    beacon(g, 0.3, H + 0.82, HW + 0.3);
    // Fahrspur mit Haltelinie und Schrift in der Halle
    for (const sz of [-1, 1]) box(g, 7.3, 0.012, 0.1, YEL, 3.95, 0.012, sz * 1.36);
    box(g, 0.14, 0.012, 2.82, 0xe8e8e8, 7.45, 0.012, 0);
    const L2 = labelTex(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(232,232,232,.85)'; c.font = '700 80px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LKW', w / 2, h / 2 + 4); });
    add(g, PL(1.6, 0.6), new T3.MeshLambertMaterial({ map: L2.tex, transparent: true, depthWrite: false }), 5.9, 0.014, 0, -Math.PI / 2, 0, 0);
    info.r = 0;
  });
  // LKW mit Pritsche (Heck bei x = 0, Führerhaus vorne bei x ≈ −6,7): die Ladung ist von oben zu sehen, die Heckklappe klappt herunter
  MODELS.truck = () => make('truck', (g, info) => {
    const CAB = 0xc8462c, CAB2 = 0x9e3420, GLS = 0x1f2d38, TIRE = BLK, hl = glow(0xfff2c0, 0x3a3020, 'pulse'), tl = glow(0xff3a2a, 0x4a1010, 'work');
    // Fahrgestell, Räder, Kotflügel, Tank
    box(g, 6.3, 0.24, 0.9, DARK, -3.25, 0.74, 0);
    for (const x of [-5.4, -2.0, -0.95]) for (const sz of [-1, 1]) { cyl(g, 0.47, 0.47, 0.34, TIRE, x, 0.47, sz * 0.9, 16, Math.PI / 2); cyl(g, 0.25, 0.25, 0.36, 0x9aa3ab, x, 0.47, sz * 0.9, 10, Math.PI / 2); cyl(g, 0.08, 0.08, 0.38, DARK, x, 0.47, sz * 0.9, 8, Math.PI / 2); }
    for (const sz of [-1, 1]) { box(g, 1.75, 0.08, 0.44, BLK, -1.47, 1.0, sz * 0.92); box(g, 1.05, 0.08, 0.44, CAB2, -5.4, 1.02, sz * 0.92); box(g, 0.05, 0.42, 0.4, BLK, -0.42, 0.66, sz * 0.92); }
    box(g, 0.9, 0.42, 0.34, 0x9aa3ab, -3.85, 0.68, 0.66); for (const x of [-4.25, -3.45]) box(g, 0.05, 0.44, 0.36, STEEL2, x, 0.68, 0.66);
    // Führerhaus mit Scheiben, Scheinwerfern, Spiegeln, Auspuff und Rundumleuchte
    box(g, 1.9, 1.75, 2.2, CAB, -5.65, 1.95, 0); box(g, 1.94, 0.12, 2.24, CAB2, -5.65, 2.88, 0); box(g, 1.1, 0.36, 2.0, CAB2, -5.25, 3.1, 0);
    add(g, PL(2.0, 0.8), GLS, -6.605, 2.3, 0, 0, -Math.PI / 2, 0);
    for (const sz of [-1, 1]) { add(g, PL(0.95, 0.62), GLS, -6.0, 2.3, sz * 1.105, 0, sz < 0 ? Math.PI : 0, 0); box(g, 0.06, 0.06, 0.36, DARK, -6.5, 2.45, sz * 1.27); box(g, 0.08, 0.34, 0.16, DARK, -6.5, 2.3, sz * 1.44); box(g, 0.5, 0.06, 0.3, STEEL2, -6.1, 0.95, sz * 1.0); }
    box(g, 0.08, 0.62, 1.6, DARK, -6.64, 1.32, 0); for (let y = 1.1; y < 1.6; y += 0.12) box(g, 0.1, 0.04, 1.5, STEEL2, -6.66, y, 0);
    for (const sz of [-1, 1]) add(g, B(0.04, 0.2, 0.36), hl, -6.67, 1.25, sz * 0.82);
    box(g, 0.25, 0.26, 2.3, DARK, -6.72, 0.84, 0);
    cyl(g, 0.07, 0.07, 1.6, 0x9aa3ab, -4.78, 2.3, -0.98, 8); cyl(g, 0.09, 0.07, 0.2, BLK, -4.78, 3.15, -0.98, 8);
    beacon(g, -5.3, 3.28, 0.55);
    // Pritsche: Boden, Stirnwand mit Gitter, Bordwände mit Rungen, Aufschrift
    box(g, 4.5, 0.14, 2.3, WOOD2, -2.35, 1.05, 0);
    box(g, 0.1, 1.35, 2.3, STEEL2, -4.58, 1.8, 0); for (let z = -0.9; z < 0.95; z += 0.3) box(g, 0.12, 1.3, 0.04, STEEL, -4.52, 1.8, z);
    for (const sz of [-1, 1]) { box(g, 4.5, 0.58, 0.07, WOOD, -2.35, 1.41, sz * 1.115); box(g, 4.5, 0.06, 0.09, STEEL2, -2.35, 1.72, sz * 1.115); for (const x of [-4.4, -3.3, -2.2, -1.1, -0.2]) box(g, 0.09, 0.72, 0.11, STEEL2, x, 1.4, sz * 1.13); }
    const L2 = labelTex(512, 96, (c, w, h) => { c.fillStyle = '#f3e3c3'; rrect(c, 4, 4, w - 8, h - 8, 12); c.fill(); c.fillStyle = '#9e3420'; c.font = '700 58px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ERZ-SPEDITION', w / 2, h / 2 + 3); });
    add(g, PL(2.6, 0.48), new T3.MeshLambertMaterial({ map: L2.tex }), -2.35, 1.41, 1.152);
    // Heckklappe (klappt nach außen herunter), Unterfahrschutz, Rücklichter, Kennzeichen
    const gate = dyn(grp(g, -0.1, 1.12, 0), 'gate');
    box(gate, 0.07, 0.58, 2.3, WOOD, 0, 0.29, 0); box(gate, 0.09, 0.06, 2.32, STEEL2, 0, 0.58, 0); for (const sz of [-1, 1]) box(gate, 0.1, 0.12, 0.1, STEEL, 0.02, 0.45, sz * 1.02);
    box(g, 0.14, 0.2, 2.3, DARK, -0.06, 0.6, 0);
    for (const sz of [-1, 1]) add(g, B(0.04, 0.16, 0.34), tl, 0.03, 0.86, sz * 0.88);
    info.r = 0; info.h = 3.4;
  });
  // Sortier-Klappe (Stufe 1–5): Scanner-Bogen über dem Band, Lichtvorhang (Farbe steuert das Spiel), Schwenkarm.
  // Band entlang x (die Kisten fahren nach −x, Oberkante y 0,52); der Arm schwenkt von der +z-Seite quer übers Band.
  // elev: sitzt auf dem Hochband (Pfosten auf Konsolen statt auf dem Boden)
  MODELS.sorter = (L, elev) => make('sort' + L + (elev ? 'e' : ''), (g, info) => {
    const by = elev ? 0.36 : 0, top = 1.78, ac = ACC[L - 1], gs = glow(0x7cff7a, 0x1a3a1a, 'pulse');
    for (const sz of [-1, 1]) {
      box(g, 0.14, top - by, 0.14, STEEL, 0, (top + by) / 2, sz * 0.74);
      if (elev) box(g, 0.14, 0.1, 0.34, STEEL2, 0, by, sz * 0.62); else box(g, 0.36, 0.06, 0.36, STEEL2, 0, 0.03, sz * 0.74);
      add(g, B(0.05, 0.92, 0.05), gs, 0, 1.03, sz * 0.665);
    }
    box(g, 0.22, 0.22, 1.7, ac, 0, top, 0);
    box(g, 0.46, 0.24, 0.56, DARK, 0, top - 0.22, 0); add(g, PL(0.3, 0.08), glow(0xff4a3a, 0x3a1010, 'pulse'), 0, top - 0.22, 0.282);
    const cm = glow(0x3aff7a, 0x0a3a1a, 'pulse'); Object.assign(cm, { transparent: true, opacity: 0.32, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide });
    dyn(add(g, PL(1.24, 0.95), cm, 0, 1.03, 0, 0, Math.PI / 2, 0), 'cur');
    // Schwenkarm mit Motor (Drehpunkt stromaufwärts, Arm zeigt stromabwärts)
    const arm = dyn(grp(g, 0.6, 0.76, 0.58), 'flap');
    cyl(arm, 0.07, 0.07, 0.42, DARK, 0, 0, 0, 10); box(arm, 1.4, 0.26, 0.06, YEL, -0.72, 0, 0); box(arm, 1.4, 0.05, 0.07, DARK, -0.72, 0.1, 0);
    cyl(g, 0.05, 0.05, 0.3, STEEL, 0.6, 1.0, 0.58, 8); box(g, 0.32, 0.3, 0.32, 0x3d5a73, 0.6, 1.3, 0.6); strut(g, [0.6, 1.3, 0.6], [0.06, 1.6, 0.74], 0.07, STEEL2);
    if (L >= 2) { box(g, 0.3, 0.42, 0.18, 0x3d5a73, 0, 1.2, 0.86); add(g, PL(0.16, 0.06), gs, 0, 1.3, 0.951); add(g, PL(0.16, 0.06), glow(0xffb340, 0x3a2a10, 'work'), 0, 1.18, 0.951); }
    if (L >= 3) { box(g, 0.3, 0.18, 0.32, DARK, -0.34, top - 0.2, 0); add(g, PL(0.2, 0.06), glow(0x6ae4ff, 0x0c2a33, 'pulse'), -0.34, top - 0.2, 0.162); }
    if (L >= 4) { beacon(g, 0, top + 0.11, 0.62); cyl(g, 0.06, 0.06, 0.5, STEEL, 0.6, 1.62, 0.6, 8); }
    if (L >= 5) { box(g, 0.24, 0.04, 1.74, GOLD, 0, top + 0.13, 0); for (const sz of [-1, 1]) box(g, 0.18, 0.05, 0.18, GOLD, 0, top + 0.13, sz * 0.74); }
    info.r = 0; info.h = top + 0.4;
  });
  // Ablage: Rollentisch für 6 Kisten (Oberkante h), Anschlag bei −z; bridge: Rollenbrücke nach +z zum Band
  MODELS.rack = (h, bridge) => make('rack' + h + (bridge ? 'b' : ''), (g, info) => {
    for (const [x, z] of [[-0.94, -0.56], [0.94, -0.56], [-0.94, 0.56], [0.94, 0.56]]) box(g, 0.08, h - 0.05, 0.08, STEEL, x, (h - 0.05) / 2, z);
    for (const sx of [-1, 1]) box(g, 0.08, 0.12, 1.34, STEEL2, sx * 1.0, h - 0.06, 0);
    for (let z = -0.56; z < 0.6; z += 0.16) cyl(g, 0.045, 0.045, 1.94, 0x9aa3ab, 0, h - 0.035, z, 8, 0, 0, Math.PI / 2);
    box(g, 2.1, 0.26, 0.06, YEL, 0, h + 0.1, -0.69);
    for (const sx of [-1, 1]) box(g, 0.05, 0.2, 1.36, YEL, sx * 1.04, h + 0.09, 0);
    if (bridge) { for (let z = 0.72; z < 1.3; z += 0.16) cyl(g, 0.045, 0.045, 1.6, 0x9aa3ab, 0.1, h - 0.035, z, 8, 0, 0, Math.PI / 2); for (const sx of [-1, 1]) box(g, 0.06, 0.1, 0.62, STEEL2, 0.1 + sx * 0.82, h - 0.06, 1.0); }
    info.r = 0;
  });
  // Wendelrutsche vom Hochband hinunter: Mittelsäule, Rutschfläche als Schraubenband (oben bei −z, Winkel 0 = Norden)
  MODELS.spiral = (y0, y1, R, turns) => make('spiral' + y0 + '_' + R + '_' + turns, (g, info) => {
    const N = Math.round(turns * 28), DS = { side: T3.DoubleSide };
    const ribbon = (r0, r1, dy0, dy1) => {
      const pos = [], idx = [];
      for (let k = 0; k <= N; k++) { const t = k / N, a = t * turns * Math.PI * 2, y = y0 + (y1 - y0) * t; pos.push(Math.sin(a) * r0, y + dy0, -Math.cos(a) * r0, Math.sin(a) * r1, y + dy1, -Math.cos(a) * r1); }
      for (let k = 0; k < N; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const G = new T3.BufferGeometry(); G.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals(); return G;
    };
    add(g, ribbon(R - 0.38, R + 0.38, 0, 0), lam(0x8a949b, DS));
    add(g, ribbon(R + 0.38, R + 0.38, 0, 0.3), lam(STEEL2, DS));
    add(g, ribbon(R - 0.38, R - 0.38, 0, 0.1), lam(STEEL2, DS));
    cyl(g, 0.12, 0.12, y0 + 0.5, STEEL, 0, (y0 + 0.5) / 2, 0, 10); box(g, 0.6, 0.06, 0.6, STEEL2, 0, 0.03, 0); add(g, S(0.14, 8, 6), BRASS, 0, y0 + 0.52, 0);
    for (let k = 1; k < N; k += 4) { const t = k / N, a = t * turns * Math.PI * 2, y = y0 + (y1 - y0) * t; strut(g, [0, y - 0.02, 0], [Math.sin(a) * (R + 0.3), y - 0.04, -Math.cos(a) * (R + 0.3)], 0.05, STEEL2); }
    info.r = 0;
  });

  // ---------- Ereignisse: Geröll, Lüfter-Schacht, Investor ----------
  // Geröllhaufen mit gebrochenem Stempel (liegt auf einem Band, Unterkante y 0)
  MODELS.rubble = () => make('rubble', (g, info) => {
    const D = geo('rubD', () => new T3.DodecahedronGeometry(1, 0)), C1 = 0x6b6157, C2 = 0x57504a, C3 = 0x7a6f62;
    for (const [x, y, z, s, c] of [[0, 0.3, 0, 0.42, C1], [-0.42, 0.2, 0.15, 0.3, C2], [0.38, 0.19, -0.12, 0.3, C3], [0.1, 0.55, 0.12, 0.26, C2], [-0.2, 0.14, -0.3, 0.22, C3], [0.45, 0.13, 0.3, 0.2, C1], [-0.58, 0.11, -0.22, 0.16, C1], [0.2, 0.12, 0.42, 0.15, C3]]) { const m = add(g, D, c, x, y, z, x * 3, y * 5, z * 4); m.scale.set(s * 1.2, s, s * 1.1); }
    box(g, 1.1, 0.1, 0.12, WOOD2, 0.05, 0.45, -0.2, 0, 0.5, 0.35); box(g, 0.7, 0.09, 0.1, WOOD2, -0.1, 0.3, 0.32, 0, -0.7, -0.2);
    info.r = 0.6; info.h = 1.0;
  });
  // Lüfter-Schacht: Bodengitter mit Ventilator, Abluftrohr mit Haube, Schaltkasten (Lampe gelb, grün sobald er läuft)
  MODELS.vent = () => make('vent', (g, info) => {
    box(g, 1.5, 0.12, 1.5, STEEL2, 0, 0.06, 0); warnBand(g, 1.52, 0.06, 1.52, 0, 0.1, 0); box(g, 1.2, 0.02, 1.2, BLK, 0, 0.125, 0);
    const fan2 = dyn(grp(g, 0, 0.13, 0), 'fan'); cyl(fan2, 0.09, 0.09, 0.05, DARK, 0, 0, 0, 10);
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; box(fan2, 0.48, 0.02, 0.16, 0x9aa3ab, Math.cos(a) * 0.27, 0, -Math.sin(a) * 0.27, 0.35, a, 0); }
    for (let x = -0.5; x < 0.52; x += 0.2) box(g, 0.04, 0.04, 1.2, STEEL, x, 0.17, 0);
    cyl(g, 0.17, 0.17, 2.0, STEEL, 0.62, 1.05, -0.62, 12); cyl(g, 0.32, 0.2, 0.2, STEEL2, 0.62, 2.12, -0.62, 12); cyl(g, 0.34, 0.34, 0.04, DARK, 0.62, 2.24, -0.62, 12);
    box(g, 0.05, 0.6, 0.05, STEEL, -0.6, 0.3, -0.7); box(g, 0.32, 0.42, 0.16, 0x3d5a73, -0.6, 0.66, -0.7); add(g, PL(0.14, 0.1), glow(0x7cff7a, 0x8a5a10, 'work'), -0.6, 0.72, -0.619);
    info.r = 0; info.h = 2.3;
    info.anim = (p, st, dt) => { p.fan.rotation.y += dt * (st.work ? 20 : 1.5); };
  });
  // Investor: Anzug, Zylinder, Krawatte, Schnurrbart, Monokel, Aktenkoffer; winkt im Stehen (st.work = läuft)
  MODELS.investor = () => make('investor', (g, info) => {
    const SUIT = 0x23283a, SHIRT = 0xf4f1ea, SKIN = 0xf1c27d, TIE = 0xc62828, HAT = 0x15161a;
    const body = dyn(grp(g), 'body');
    const leg = (x, nm) => { const l = dyn(grp(body, x, 0.46, 0), nm); box(l, 0.17, 0.42, 0.19, SUIT, 0, -0.2, 0); box(l, 0.19, 0.08, 0.28, BLK, 0, -0.42, 0.04); return l; };
    leg(-0.11, 'legL'); leg(0.11, 'legR');
    box(body, 0.46, 0.52, 0.28, SUIT, 0, 0.74, 0); box(body, 0.16, 0.4, 0.02, SHIRT, 0, 0.8, 0.141); box(body, 0.06, 0.3, 0.025, TIE, 0, 0.77, 0.152);
    for (const y of [0.6, 0.7]) add(body, S(0.018, 6, 4), GOLD, 0.11, y, 0.145); rod(body, [0.11, 0.66, 0.15], [0.19, 0.6, 0.145], 0.008, GOLD);
    const arm = (x, nm) => { const a = dyn(grp(body, x, 0.97, 0), nm); box(a, 0.13, 0.4, 0.15, SUIT, 0, -0.2, 0); box(a, 0.11, 0.1, 0.12, SKIN, 0, -0.43, 0); return a; };
    const aL = arm(-0.3, 'armL'); arm(0.3, 'armR');
    box(aL, 0.09, 0.3, 0.4, 0x5a3a1e, 0, -0.62, 0.02); box(aL, 0.03, 0.06, 0.14, BRASS, 0, -0.46, 0.02);
    add(body, S(0.2, 12, 9), SKIN, 0, 1.18, 0); box(body, 0.17, 0.04, 0.03, 0x6a5040, 0, 1.1, 0.19);
    for (const sx of [-1, 1]) box(body, 0.04, 0.04, 0.02, BLK, sx * 0.07, 1.2, 0.19); add(body, TO(0.045, 0.01, 4, 10), GOLD, 0.07, 1.2, 0.2);
    cyl(body, 0.27, 0.27, 0.03, HAT, 0, 1.34, 0, 14); cyl(body, 0.17, 0.18, 0.36, HAT, 0, 1.52, 0, 14); cyl(body, 0.185, 0.185, 0.07, TIE, 0, 1.39, 0, 14);
    info.r = 0.35;
    info.anim = (p, st, dt, t) => { const w = st.work, s = w ? Math.sin(t * 9) * 0.55 : 0;
      p.legL.rotation.x = s; p.legR.rotation.x = -s; p.armL.rotation.x = -s * 0.4; p.body.position.y = w ? Math.abs(Math.sin(t * 9)) * 0.05 : 0;
      p.armR.rotation.x = w ? s * 0.6 : -2.7; p.armR.rotation.z = w ? 0 : 0.2 + Math.sin(t * 8) * 0.45; };
  });

  // ---------- Großes Lagerhaus (eigener Bereich, Front nach +z, ca. 19 × 9) und Gabelstapler ----------
  // Regalfächer TM.LAGERSLOTS (lokal): 3 Reihen × 20 Fächer × 4 Ebenen, Mittelgang bei x 0; Reihenfolge: vordere Reihe zuerst
  TM.LAGERROWS = [2.2, -0.6, -3.6]; TM.LAGERX = []; for (let k = 0; k < 10; k++) TM.LAGERX.push(-8.8 + k * 0.78); for (let k = 9; k >= 0; k--) TM.LAGERX.push(8.8 - k * 0.78);
  TM.LAGERSLOTS = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 20; c++) for (let l = 0; l < 4; l++) TM.LAGERSLOTS.push([TM.LAGERX[c], 0.15 + l * 0.85 + 0.24, TM.LAGERROWS[r], r, l]);
  MODELS.warehouse = (L) => make('lagerhaus' + L, (g, info) => {
    const WALL = 0x6f7d86, RIB = 0x5d6a72, ac = ACC[L - 1], H = 5.2;
    box(g, 19.6, 0.1, 9.4, 0x45423e, 0, 0.05, 0);
    // Gangmarkierungen
    for (const z of [-2.1, 0.9, 3.7]) box(g, 18.6, 0.012, 0.08, YEL, 0, 0.11, z); box(g, 0.08, 0.012, 9, YEL, -1.05, 0.11, 0); box(g, 0.08, 0.012, 9, YEL, 1.05, 0.11, 0);
    // Rückwand und Seitenwände aus Wellblech
    box(g, 19.4, H, 0.14, WALL, 0, H / 2, -4.6); for (let x = -9.5; x <= 9.5; x += 0.3) box(g, 0.06, H - 0.1, 0.16, RIB, x, H / 2, -4.56);
    for (const sx of [-1, 1]) { box(g, 0.14, H, 9.2, WALL, sx * 9.75, H / 2, 0); for (let z = -4.4; z <= 4.4; z += 0.3) box(g, 0.16, H - 0.1, 0.06, RIB, sx * 9.71, H / 2, z); box(g, 0.3, H + 0.3, 0.3, ac, sx * 9.75, (H + 0.3) / 2, 4.6); }
    // Export-Tor in der linken Wand (Rolltor halb offen, dunkle Öffnung)
    box(g, 0.2, 2.6, 2.4, 0x1a1a1a, -9.62, 1.3, 1.2); box(g, 0.24, 1.2, 2.4, 0x7d858b, -9.6, 2.0, 1.2); for (let y = 1.5; y < 2.6; y += 0.2) box(g, 0.26, 0.04, 2.4, 0x60686e, -9.58, y, 1.2); box(g, 0.4, 0.4, 2.7, STEEL2, -9.5, 2.8, 1.2);
    // offenes Dach-Fachwerk
    for (let x = -9.6; x <= 9.61; x += 2.4) { box(g, 0.16, 0.2, 9.4, STEEL2, x, H, 0); strut(g, [x, H, -4.6], [x, H + 0.8, 0], 0.08, STEEL2); strut(g, [x, H + 0.8, 0], [x, H, 4.6], 0.08, STEEL2); }
    box(g, 19.6, 0.16, 0.16, STEEL2, 0, H + 0.8, 0); for (const z of [-4.6, 4.6]) box(g, 19.6, 0.2, 0.2, ac, 0, H, z);
    const lamp = basic(0xfff2c8); for (let x = -7.2; x <= 7.3; x += 4.8) for (const z of [-2.1, 0.9, 3.7]) add(g, PL(1.4, 0.14), lamp, x, H - 0.12, z, Math.PI / 2);
    // Hochregale: orange Stützen, blaue Träger, je Reihe zwei Hälften mit Mittelgang
    const lv = 4;
    for (const z of TM.LAGERROWS) for (const [x0, x1] of [[-9.2, -1.4], [1.4, 9.2]]) {
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 5) for (const dz of [-0.32, 0.32]) box(g, 0.07, lv * 0.85 + 0.25, 0.07, 0xe0782a, x, (lv * 0.85 + 0.25) / 2, z + dz);
      for (let l = 0; l < lv; l++) for (const dz of [-0.32, 0.32]) box(g, x1 - x0, 0.08, 0.06, 0x2f6fb0, (x0 + x1) / 2, 0.15 + l * 0.85, z + dz);
      box(g, x1 - x0, 0.03, 0.6, 0x8a7a5a, (x0 + x1) / 2, 0.13, z);
    }
    // Schild „LAGERHAUS“ auf der Rückwand, zur Kamera geneigt
    const L2 = labelTex(1024, 192, (c, w, h) => { c.fillStyle = '#e8e2d0'; rrect(c, 8, 8, w - 16, h - 16, 26); c.fill(); c.lineWidth = 12; c.strokeStyle = '#2f6fb0'; c.stroke(); paintIcon(c, 'box', 130, h / 2, 120, '#2f6fb0', 2.6); c.fillStyle = '#2f6fb0'; c.font = '700 120px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LAGERHAUS', w / 2 + 60, h / 2 + 6); });
    for (const x of [-3.5, 3.5]) box(g, 0.12, 1.2, 0.12, STEEL, x, H + 0.6, -4.5); box(g, 9.2, 1.75, 0.1, 0x2a3f52, 0, H + 1.2, -4.42, -0.35); add(g, PL(9.0, 1.65), new T3.MeshLambertMaterial({ map: L2.tex }), 0, H + 1.21, -4.36, -0.35);
    // Ladestationen vorne
    for (let k = 0; k < 6; k++) { box(g, 0.35, 0.9, 0.25, 0x3d5a73, -5.6 + k * 1.3, 0.55, 4.25); add(g, PL(0.18, 0.1), glow(0x7cff7a, 0x1a3a1a, 'pulse'), -5.6 + k * 1.3, 0.75, 4.38); }
    if (L >= 2) for (const x of [-9.2, 9.2]) beacon(g, x, H + 0.1, 4.5);
    for (let k = 0; k <= 6; k++) box(g, 0.06, 0.012, 1.8, YEL, -6.25 + k * 1.3, 0.115, 5.5); box(g, 7.86, 0.012, 0.06, YEL, -2.35, 0.115, 6.4); // Parkbuchten der Stapler
    if (L >= 4) for (let x = -8; x <= 8; x += 4) add(g, PL(1.2, 0.1), lamp, x, 3.4, 4.3, Math.PI / 2);
    if (L >= 5) { box(g, 19.8, 0.1, 0.24, GOLD, 0, H + 0.12, 4.6); for (const sx of [-1, 1]) box(g, 0.34, 0.1, 0.34, GOLD, sx * 9.75, H + 0.35, 4.6); }
    info.r = 0; info.h = H + 2;
  });
  MODELS.forklift = () => make('forklift', (g, info) => {
    const Y = 0xe0a020;
    box(g, 0.86, 0.38, 1.15, Y, 0, 0.4, -0.12); box(g, 0.84, 0.5, 0.32, 0x2a3136, 0, 0.6, -0.62); box(g, 0.88, 0.06, 1.17, 0x1d1d1f, 0, 0.6, -0.12);
    for (const [x, z, r] of [[-0.42, 0.3, 0.2], [0.42, 0.3, 0.2], [-0.4, -0.5, 0.16], [0.4, -0.5, 0.16]]) { cyl(g, r, r, 0.14, BLK, x, r, z, 12, 0, 0, Math.PI / 2); cyl(g, r * 0.5, r * 0.5, 0.15, 0x9aa3ab, x, r, z, 8, 0, 0, Math.PI / 2); }
    box(g, 0.38, 0.12, 0.36, 0x2a3136, 0, 0.66, -0.15); box(g, 0.38, 0.4, 0.08, 0x2a3136, 0, 0.85, -0.33); cyl(g, 0.02, 0.02, 0.35, BLK, 0, 0.82, 0.12, 6, -0.5); add(g, TO(0.1, 0.02, 4, 12), BLK, 0, 0.98, 0.2, -1.0);
    for (const [x, z] of [[-0.38, 0.2], [0.38, 0.2], [-0.38, -0.5], [0.38, -0.5]]) box(g, 0.05, 1.05, 0.05, 0x1d1d1f, x, 1.15, z);
    box(g, 0.84, 0.05, 0.78, 0x1d1d1f, 0, 1.68, -0.15); for (let z = -0.45; z < 0.2; z += 0.13) box(g, 0.8, 0.04, 0.03, 0x3a3d42, 0, 1.7, z);
    beacon(g, 0.3, 1.7, -0.45);
    const mast = dyn(grp(g, 0, 0, 0.45), 'mast'); for (const x of [-0.28, 0.28]) box(mast, 0.07, 1.75, 0.08, 0x3a3d42, x, 0.9, 0); box(mast, 0.62, 0.06, 0.06, 0x3a3d42, 0, 1.75, 0);
    const fork = dyn(grp(mast, 0, 0.12, 0.06), 'fork'); box(fork, 0.66, 0.32, 0.05, 0x2a3136, 0, 0.16, 0); for (const x of [-0.18, 0.18]) box(fork, 0.09, 0.04, 0.75, 0x7d878d, x, 0, 0.38);
    info.r = 0;
  });

  // Sicherung: Stufen-Modelle gibt es nur für Stufe 1–5
  { const LV5 = (L) => Math.max(1, Math.min(5, L | 0 || 1)), d = MODELS.drill, a = MODELS.arm, o = MODELS.oven, k = MODELS.kraftwerk, r = MODELS.robot, so = MODELS.sorter;
    MODELS.drill = (L) => d(LV5(L)); MODELS.arm = (L, kind) => a(LV5(L), kind); MODELS.oven = (zi, L) => o(zi, LV5(L)); MODELS.kraftwerk = (L) => k(LV5(L)); MODELS.robot = (L) => r(LV5(L)); MODELS.sorter = (L, e) => so(LV5(L), e); const ex = MODELS.extract; MODELS.extract = (zi, L, o, s2, key) => ex(zi, LV5(L), o, s2, key); }

  // Holzschild auf einem Pfosten (Icon + Text)
  TM.signPost = (text, icon, x, z, parent) => {
    const g = grp(parent, x, 0, z); cyl(g, 0.06, 0.07, 1.4, WOOD2, 0, 0.7, 0, 6);
    const L2 = labelTex(256, 96, (c, w, h) => { c.fillStyle = '#7a5532'; rrect(c, 4, 4, w - 8, h - 8, 14); c.fill(); c.strokeStyle = '#4e3420'; c.lineWidth = 6; c.stroke(); paintIcon(c, icon, 46, h / 2, 46, '#f3e3c3', 2.6); c.fillStyle = '#f3e3c3'; c.textAlign = 'left'; c.textBaseline = 'middle'; let fs = 40; do { c.font = '700 ' + fs + 'px Fredoka, sans-serif'; } while (c.measureText(text).width > w - 96 && --fs > 18); c.fillText(text, 80, h / 2 + 2); });
    const b = add(g, PL(1.5, 0.56), new T3.MeshLambertMaterial({ map: L2.tex }), 0, 1.42, 0.05, -0.35); box(g, 1.54, 0.6, 0.04, 0x4e3420, 0, 1.42, 0.02, -0.35);
    return g;
  };

  // ---------- Teile als Instanzen (Erz, Waren, Geld, Kisten) ----------
  const ingot = () => { const c = new T3.CylinderGeometry(0.12, 0.17, 0.11, 4); c.rotateY(Math.PI / 4); c.scale(1.45, 1, 0.85); return c; };
  function geoMerge(parts) { const list = parts.map(([g2, m4]) => [g2, m4 || new T3.Matrix4()]); return mergeList(list); }
  const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T3.Matrix4().compose(new T3.Vector3(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz)), new T3.Vector3(s, s, s));
  const ITEM_GEO = {
    ore: () => geoMerge([[new T3.IcosahedronGeometry(0.17, 0)], [new T3.OctahedronGeometry(0.08, 0), M4(0.1, 0.08, 0.02, 0.5, 0.3, 0)], [new T3.OctahedronGeometry(0.06, 0), M4(-0.08, 0.1, -0.05, 0.2, 0.8, 0.3)]]),
    p0: () => geoMerge([[new T3.BoxGeometry(0.3, 0.16, 0.3)], [new T3.BoxGeometry(0.31, 0.03, 0.04), M4(0, 0.08, -0.06)], [new T3.BoxGeometry(0.31, 0.03, 0.04), M4(0, 0.08, 0.06)]]),
    p1: () => geoMerge([[ingot()]]),
    p2: () => geoMerge([[new T3.TorusGeometry(0.11, 0.065, 8, 16), M4(0, 0.1, 0, Math.PI / 2, 0, 0)], [new T3.CylinderGeometry(0.06, 0.06, 0.2, 10), M4(0, 0.1, 0)], [new T3.CylinderGeometry(0.17, 0.17, 0.02, 14), M4(0, 0.005, 0)]]),
    p3: () => geoMerge([[ingot()]]),
    p4: () => geoMerge([[new T3.ConeGeometry(0.16, 0.16, 8), M4(0, 0.08, 0, Math.PI, 0, 0)], [new T3.CylinderGeometry(0.1, 0.16, 0.07, 8), M4(0, 0.195, 0)]]),
    p5: () => geoMerge([[ingot()]]),
    p6: () => geoMerge([[ingot()], [new T3.BoxGeometry(0.12, 0.02, 0.06), M4(0, 0.065, 0)]]),
    p7: () => geoMerge([[new T3.CylinderGeometry(0.08, 0.08, 0.22, 10), M4(0, 0.11, 0, 0, 0, Math.PI / 2)], [new T3.SphereGeometry(0.08, 10, 6), M4(0.11, 0.11, 0)], [new T3.SphereGeometry(0.08, 10, 6), M4(-0.11, 0.11, 0)], [new T3.TorusGeometry(0.09, 0.02, 6, 12), M4(0, 0.11, 0, 0, Math.PI / 2, 0)]]),
  };
  // Geldbündel: ein Atlas für alle Seiten
  const cashGeo = () => {
    const g2 = new T3.BoxGeometry(0.52, 0.1, 0.26), uv = g2.attributes.uv;
    const reg = [[0.25, 0.375], [0.25, 0.375], [0.5, 1], [0.5, 1], [0.375, 0.5], [0.375, 0.5]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k, v = uv.getY(i); uv.setY(i, reg[f][0] + v * (reg[f][1] - reg[f][0])); }
    return g2;
  };
  const cashMat = () => new T3.MeshLambertMaterial({ map: labelTex(256, 256, (g, w) => {
    g.fillStyle = '#a9d494'; g.fillRect(0, 0, w, 128);
    g.strokeStyle = 'rgba(46,107,58,.22)'; g.lineWidth = 1.5; for (let k = 0; k < 9; k++) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, 18 + k * 11 + Math.sin(x / 13 + k) * 4); g.stroke(); }
    g.strokeStyle = '#2e6b3a'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, 116); g.lineWidth = 1.5; g.strokeRect(13, 13, w - 26, 102);
    g.fillStyle = '#e4f1da'; g.beginPath(); g.arc(58, 64, 32, 0, 7); g.fill(); g.strokeStyle = '#2e6b3a'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(58, 64, 16, 0, 7); g.fill(); g.strokeStyle = '#b8860b'; g.stroke();
    g.fillStyle = '#2e6b3a'; g.font = '700 44px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('100', 196, 68);
    g.fillStyle = '#f6f1e2'; g.fillRect(112, 0, 30, 128); g.fillStyle = '#8a6a3a'; g.fillRect(112, 0, 3, 128); g.fillRect(139, 0, 3, 128); g.fillStyle = '#c9a25a'; g.fillRect(122, 0, 10, 128);
    for (let y = 128; y < 192; y += 3) { g.fillStyle = ((y - 128) / 3) % 2 ? '#7fb36a' : '#d9ead0'; g.fillRect(0, y, w, 3); }
    g.fillStyle = '#f6f1e2'; g.fillRect(w / 2 - 18, 128, 36, 32); g.fillStyle = '#c9a25a'; g.fillRect(w / 2 - 6, 128, 12, 32);
  }).tex });
  TM.Items = function (scene, zones) {
    const kinds = new Map(), _m = new T3.Matrix4(), _p = new T3.Vector3(), _s = new T3.Vector3(), _e = new T3.Euler(), _qq = new T3.Quaternion(), _c = new T3.Color();
    const mk = (kind) => {
      let g2, m2, cap = 400;
      if (kind === 'cash') { g2 = cashGeo(); m2 = cashMat(); cap = 400; }
      else if (kind === 'crate') { g2 = new T3.BoxGeometry(0.6, 0.48, 0.6); m2 = new T3.MeshLambertMaterial({ map: crateTex }); }
      else if (kind === 'ing') { g2 = new T3.BoxGeometry(0.34, 0.11, 0.16); m2 = new T3.MeshPhongMaterial({ color: 0xffffff, shininess: 70, specular: 0x888888 }); } // 3.2: Barren auf dem Fabrikband
      else if (kind === 'pkg') { g2 = new T3.BoxGeometry(0.26, 0.2, 0.26); m2 = new T3.MeshLambertMaterial({ color: 0xffffff }); } // 3.2: Produkt-Päckchen
      else if (kind === 'crateB') { g2 = new T3.BoxGeometry(0.6, 0.48, 0.6); m2 = new T3.MeshPhongMaterial({ map: crateTex, color: 0xaebfd0, shininess: 60, specular: 0x667788 }); } // 3.1: Barren-Kiste (Metall)
      else if (kind === 'crateP') { g2 = new T3.BoxGeometry(0.6, 0.48, 0.6); m2 = new T3.MeshLambertMaterial({ map: crateTex, color: 0x7fb2ff }); } // 3.1: Produkt-Kiste (blau verpackt)
      else if (kind === 'clbl') { g2 = new T3.PlaneGeometry(0.34, 0.34); g2.rotateX(-Math.PI / 2); m2 = new T3.MeshLambertMaterial({ color: 0xffffff }); }
      else { const z = +kind.slice(1), Z = zones[z]; g2 = (kind[0] === 'o' ? ITEM_GEO.ore : ITEM_GEO['p' + (Z.zb ?? z)])(); const c = kind[0] === 'o' ? Z.oreItem : Z.prodC, e = kind[0] === 'o' ? Z.oreGlow : Z.prodGlow; m2 = new T3.MeshLambertMaterial(e ? { color: c, emissive: e } : { color: c }); }
      const im = new T3.InstancedMesh(g2, m2, cap); if (kind === 'clbl' || kind === 'ing' || kind === 'pkg') im.setColorAt(0, _c.setHex(0xffffff)); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(T3.DynamicDrawUsage); scene.add(im);
      const r = { im, n: 0, cap }; kinds.set(kind, r); return r;
    };
    this.add = (kind, x, y, z, ry = 0, s = 1, color) => {
      const r = kinds.get(kind) || mk(kind); if (r.n >= r.cap) return;
      _m.compose(_p.set(x, y, z), _qq.setFromEuler(_e.set(0, ry, 0)), _s.set(s, s, s)); r.im.setMatrixAt(r.n, _m);
      if (color != null) r.im.setColorAt(r.n, _c.setHex(color));
      r.n++;
    };
    this.end = () => { for (const r of kinds.values()) { r.im.count = r.n; r.im.instanceMatrix.needsUpdate = true; if (r.im.instanceColor) r.im.instanceColor.needsUpdate = true; r.n = 0; } };
  };
  TM.itemH = (kind) => (kind[0] === 'o' ? 0.26 : kind === 'cash' ? 0.1 : kind === 'crate' ? 0.5 : ({ p0: 0.17, p1: 0.12, p2: 0.21, p3: 0.12, p4: 0.24, p5: 0.12, p6: 0.12, p7: 0.2 })[kind] || 0.15);

  // ---------- Partikel ----------
  TM.Particles = function (scene, max, additive) {
    const g2 = new T3.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 4), siz = new Float32Array(max);
    g2.setAttribute('position', new T3.BufferAttribute(pos, 3).setUsage(T3.DynamicDrawUsage));
    g2.setAttribute('rgba', new T3.BufferAttribute(col, 4).setUsage(T3.DynamicDrawUsage));
    g2.setAttribute('size', new T3.BufferAttribute(siz, 1).setUsage(T3.DynamicDrawUsage));
    const mt = new T3.ShaderMaterial({
      uniforms: { scale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? T3.AdditiveBlending : T3.NormalBlending,
      vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float scale; void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.08, r)); }',
    });
    const pts = new T3.Points(g2, mt); pts.frustumCulled = false; scene.add(pts);
    const P = []; this.budget = 1;
    this.mat = mt;
    this.emit = (o) => { if (P.length >= max * this.budget) return; P.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 1, s0: 0.2, s1: 0.2, r: 1, gg: 1, b: 1, a: 1, t: 0 }, o)); };
    this.update = (dt) => {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); } }
      for (const p of P) {
        p.vy -= p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.02 && p.g > 0) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        const f = p.t / p.life; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
        col[n * 4] = p.r; col[n * 4 + 1] = p.gg; col[n * 4 + 2] = p.b; col[n * 4 + 3] = p.a * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85); siz[n] = p.s0 + (p.s1 - p.s0) * f; n++;
      }
      g2.setDrawRange(0, n); g2.attributes.position.needsUpdate = true; g2.attributes.rgba.needsUpdate = true; g2.attributes.size.needsUpdate = true;
    };
    this.count = () => P.length;
  };
})();
