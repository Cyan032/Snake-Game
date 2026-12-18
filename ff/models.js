/* Factory Flow – 3D-Modelle (FFModels). Klassisches Skript, braucht global THREE r128.
   Stil: warmes Industrie-Low-Poly. Statische Teile je Gebäudetyp werden zu wenigen
   Geometrien mit Vertex-Farben zusammengefasst (geteilt), animierte Teile sind eigene Meshes. */
(function () {
  'use strict';
  var T = window.THREE;
  var PI = Math.PI, HP = PI / 2;
  var DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // Kopie der Item-Tabelle aus dem Vertrag (damit models.js ohne sim.js läuft)
  var ITEMS = {};
  [
    ['ore_iron', 'Eisenerz', '#a0583c', 1, 'ore'],
    ['ore_copper', 'Kupfererz', '#3fa88a', 1, 'ore'],
    ['coal', 'Kohle', '#2a2a2e', 1, 'ore'],
    ['limestone', 'Kalkstein', '#e0d6bc', 1, 'ore'],
    ['ingot_iron', 'Eisenbarren', '#9ba5b0', 3, 'ingot'],
    ['ingot_copper', 'Kupferbarren', '#e08a3e', 3, 'ingot'],
    ['plate', 'Eisenplatte', '#c2ccd6', 6, 'plate'],
    ['rod', 'Eisenstange', '#7d8894', 4, 'rod'],
    ['screw', 'Schraube', '#d3d8de', 2, 'screw'],
    ['wire', 'Draht', '#e8a24a', 2, 'coil'],
    ['cable', 'Kabel', '#2f6db5', 8, 'cable'],
    ['concrete', 'Beton', '#a9abaf', 5, 'block'],
    ['rplate', 'Verstärkte Platte', '#56687c', 60, 'rplate'],
    ['rotor', 'Rotor', '#c9a43c', 70, 'rotor'],
    ['motor', 'Motor', '#3a8a5a', 260, 'motor'],
    ['wheat', 'Weizen', '#e2c25a', 2, 'crop'],
    ['biofuel', 'Bio-Brikett', '#7a9a3a', 6, 'block']
  ].forEach(function (a) { ITEMS[a[0]] = { id: a[0], name: a[1], color: a[2], price: a[3], shape: a[4] }; });

  // Grundflächen und Ports (lokal bei r = 0) laut Vertrag
  var DEF = {
    splitter: { len: 1, wid: 1, ins: [[0, 0, 2]], outs: [[0, 0, 0], [0, 0, 3], [0, 0, 1]] },
    merger: { len: 1, wid: 1, ins: [[0, 0, 2], [0, 0, 3], [0, 0, 1]], outs: [[0, 0, 0]] },
    storage: { len: 2, wid: 3, ins: [[0, 1, 2]], outs: [[1, 1, 0]] },
    drill: { len: 3, wid: 3, ins: [], outs: [[2, 1, 0]] },
    smelter: { len: 3, wid: 3, ins: [[0, 1, 2]], outs: [[2, 1, 0]] },
    press: { len: 3, wid: 3, ins: [[0, 1, 2]], outs: [[2, 1, 0]] },
    assembler: { len: 3, wid: 3, ins: [[0, 0, 2], [0, 2, 2]], outs: [[2, 1, 0]] },
    plant: { len: 3, wid: 3, ins: [[0, 1, 2]], outs: [] },
    pole: { len: 1, wid: 1, ins: [], outs: [] },
    hq: { len: 5, wid: 5, ins: [[0, 2, 2], [2, 0, 3], [2, 4, 1], [4, 2, 0]], outs: [] },
    sell: { len: 3, wid: 3, ins: [[0, 1, 2], [1, 0, 3], [1, 2, 1]], outs: [] },
    farm: { len: 3, wid: 3, ins: [], outs: [[2, 1, 0]] },
    lift_top: { len: 3, wid: 3, ins: [], outs: [[2, 1, 0]] },
    lift_down: { len: 3, wid: 3, ins: [[0, 1, 2], [1, 0, 3], [1, 2, 1], [2, 1, 0]], outs: [] }
  };

  var ICON = {
    belt1: '#f2a93b', belt2: '#3f86d9', belt3: '#9b59d6',
    splitter: '#e8c33a', merger: '#e89a3a', storage: '#b07f4c',
    drill: '#e2892f', smelter: '#d4563a', press: '#3f7fbf', assembler: '#8a5cc7',
    plant: '#e3b341', pole: '#d9b45a', hq: '#2f9e8f', sell: '#3fae4f',
    farm: '#8bb33a', lift_top: '#c98b3a', lift_down: '#c98b3a'
  };

  var C = {
    slab: '#d6c9ad', slab2: '#e4d9c2', conc: '#cdbfa2', conc2: '#bdae90', wall: '#efe6d2', wallT: '#e6d2ac',
    trim: '#6f665b', dark: '#3b3734', hole: '#1b1918', steel: '#aab2b9', steelD: '#6f777f', steelL: '#d0d5da',
    hazY: '#f2b632', hazK: '#2b2724', inA: '#38c2d4', inF: '#2c6f7d', outA: '#ff9622', dock: '#cfc1a3',
    glass: '#8cc2d2', lamp: '#ffcf4a', lampW: '#fff1c2', brick: '#b8613f', brickD: '#8e4a33', red: '#c9463b',
    coal: '#2b2a2e', wood: '#a8794b', woodD: '#7a5535', ceramic: '#e7eef0', gold: '#e2b43b', goldL: '#f6d77c',
    screen: '#74e6c9', white: '#f5f1e8', beltBase: '#4b4640', rock: '#8d877e', rockD: '#6d675f',
    leaf: '#6f9e3f', leafD: '#557f30', soil: '#7a5a3a', soilD: '#5e432a', wheat: '#e2c25a', cave: '#5d554c'
  };

  // ---------- Hilfen ----------
  var _wh = new T.Color('#ffffff');
  function shade(hex, f) { var c = new T.Color(hex); if (f <= 1) c.multiplyScalar(f); else c.lerp(_wh, f - 1); return '#' + c.getHexString(); }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var GC = {};
  function G(key, fn) { return GC[key] || (GC[key] = fn()); }
  function gBox() { return G('box', function () { return new T.BoxGeometry(1, 1, 1); }); }
  function gCyl(seg, top) { if (top == null) top = 1; return G('cyl' + seg + '_' + top, function () { return new T.CylinderGeometry(top, 1, 1, seg); }); }
  function gCone(seg) { return G('cone' + seg, function () { return new T.ConeGeometry(1, 1, seg); }); }
  function gIco(d) { return G('ico' + d, function () { return new T.IcosahedronGeometry(1, d); }); }
  function gDode() { return G('dode', function () { return new T.DodecahedronGeometry(1, 0); }); }
  function gTorus(tube, rs, ts) { return G('tor' + tube + '_' + rs + '_' + ts, function () { return new T.TorusGeometry(1, tube, rs, ts); }); }
  function gHalfCyl(seg) { return G('hcyl' + seg, function () { return new T.CylinderGeometry(1, 1, 1, seg, 1, false, HP, PI); }); }
  function gFrustum4(top) { return G('fr4' + top, function () { return new T.CylinderGeometry(top, 1, 1, 4).rotateY(PI / 4); }); }
  function gRBox(w, d, r) {
    var key = 'rb' + w.toFixed(3) + '_' + d.toFixed(3) + '_' + r.toFixed(3);
    return G(key, function () {
      var s = new T.Shape(), x = -w / 2, y = -d / 2;
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
      s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 2 });
      g.rotateX(-HP); g.translate(0, -0.5, 0);
      return g;
    });
  }
  function gArrow() {
    return G('arrow', function () {
      var s = new T.Shape();
      s.moveTo(-0.5, -0.17); s.lineTo(0.02, -0.17); s.lineTo(0.02, -0.5); s.lineTo(0.5, 0);
      s.lineTo(0.02, 0.5); s.lineTo(0.02, 0.17); s.lineTo(-0.5, 0.17); s.lineTo(-0.5, -0.17);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      g.rotateX(-HP); g.translate(0, -0.5, 0);
      return g;
    });
  }
  function gWedge() {
    return G('wedge', function () {
      var s = new T.Shape(); s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0, 0.5); s.lineTo(-0.5, -0.5);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g;
    });
  }

  // ---------- Bausatz: sammelt Teile und fasst sie je Material-Klasse zusammen ----------
  var _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  function Kit() { this.parts = {}; this.base = new T.Matrix4(); }
  Kit.prototype.at = function (x, z, ry, y) { this.base = new T.Matrix4().makeRotationY(ry || 0).setPosition(x, y || 0, z); return this; };
  Kit.prototype.reset = function () { this.base = new T.Matrix4(); return this; };
  Kit.prototype.put = function (geo, col, px, py, pz, sx, sy, sz, o) {
    o = o || {};
    var q = o.q || _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0));
    var m = new T.Matrix4().compose(_v.set(px, py, pz), q, _s.set(sx, sy, sz)).premultiply(this.base);
    var cls = o.cls || 'b';
    (this.parts[cls] || (this.parts[cls] = [])).push({ geo: geo, m: m, col: col, jit: o.jit || 0, fc: o.fc });
    return this;
  };
  Kit.prototype.box = function (col, x, y, z, w, h, d, o) { return this.put(gBox(), col, x, (o && o.c) ? y : y + h / 2, z, w, h, d, o); };
  Kit.prototype.cyl = function (col, x, y, z, r, h, seg, o) { return this.put(gCyl(seg || 10, o && o.top != null ? o.top : 1), col, x, (o && o.c) ? y : y + h / 2, z, r, h, r, o); };
  Kit.prototype.rbox = function (col, x, y, z, w, h, d, r, o) { return this.put(gRBox(w, d, r), col, x, (o && o.c) ? y : y + h / 2, z, 1, h, 1, o); };
  Kit.prototype.beam = function (col, a, b, t, o) {
    var d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    var q = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
    var oo = Object.assign({}, o || {}, { q: q });
    return this.put(oo.round ? gCyl(6) : gBox(), col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, t, L, oo.round ? t : t, oo);
  };
  // flacher Pfeil in Richtung dir (0..3, im aktuellen Rahmen)
  Kit.prototype.arrow = function (col, x, y, z, dir, len, o) {
    var oo = Object.assign({}, o || {}, { ry: -dir * HP });
    return this.put(gArrow(), col, x, y + 0.013, z, len, 0.026, len * 0.72, oo);
  };
  Kit.prototype.build = function () {
    var out = [];
    for (var cls in this.parts) out.push({ geo: merge(this.parts[cls]), mat: mat(cls), cls: cls });
    return out;
  };

  var _fcCache = {};
  function colOf(hex) { return _fcCache[hex] || (_fcCache[hex] = new T.Color(hex)); }
  var _jr = rng(12345);
  function merge(list) {
    var pos = [], col = [], v = new T.Vector3();
    for (var i = 0; i < list.length; i++) {
      var it = list[i], g = it.geo, pa = g.attributes.position, idx = g.index, cnt = idx ? idx.count : pa.count;
      var flip = it.m.determinant() < 0, base = colOf(it.col);
      for (var j = 0; j < cnt; j += 3) {
        var c = it.fc ? colOf(it.fc(j / 3)) : base, f = it.jit ? 1 + (_jr() * 2 - 1) * it.jit : 1;
        for (var t = 0; t < 3; t++) {
          var tt = flip ? (t === 0 ? 0 : 3 - t) : t, k = idx ? idx.getX(j + tt) : j + tt;
          v.fromBufferAttribute(pa, k).applyMatrix4(it.m);
          pos.push(v.x, v.y, v.z); col.push(c.r * f, c.g * f, c.b * f);
        }
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
    return geo;
  }

  var MAT = {};
  function mat(cls) {
    if (MAT[cls]) return MAT[cls];
    var m;
    if (cls === 'g') m = new T.MeshBasicMaterial({ vertexColors: true });
    else if (cls === 'm') m = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.3 });
    else m = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.02 });
    return (MAT[cls] = m);
  }
  // leuchtende Teile: Material in 9 Stufen geteilt statt pro Gebäude
  var GLOW = {};
  function glowMat(hex, lv) {
    var l = Math.round(clamp(lv, 0, 1) * 8), key = hex + l;
    return GLOW[key] || (GLOW[key] = new T.MeshStandardMaterial({ color: shade(hex, 0.3 + l * 0.05), emissive: new T.Color(hex), emissiveIntensity: l / 8, flatShading: true, roughness: 0.6 }));
  }

  function mesh(geo, m, shadow) {
    var me = new T.Mesh(geo, m);
    me.castShadow = shadow !== false; me.receiveShadow = true;
    return me;
  }
  function inst(parts, parent) {
    for (var i = 0; i < parts.length; i++) parent.add(mesh(parts[i].geo, parts[i].mat, parts[i].cls !== 'g'));
    return parent;
  }
  function pivot(parent, parts, x, y, z) { var g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (parts) inst(parts, g); parent.add(g); return g; }

  // Tempo-Glättung: Maschinen laufen weich an und aus
  function runner() {
    var s = { spd: 0, t: 0 };
    s.step = function (dt, st) {
      var k = 1;
      if (st) k = st.on === false ? 0 : (st.on ? (st.sat == null ? 1 : clamp(st.sat, 0, 1)) : 0);
      s.spd += (k - s.spd) * Math.min(1, dt * 3);
      if (s.spd < 0.002 && k === 0) s.spd = 0;
      s.t += dt * s.spd;
      return s.spd;
    };
    return s;
  }

  // ---------- gemeinsame Bauteile ----------
  function slab(k, L, W) {
    k.rbox(C.slab, 0, 0, 0, L - 0.1, 0.07, W - 0.1, 0.16);
    k.rbox(C.slab2, 0, 0.07, 0, L - 0.24, 0.04, W - 0.24, 0.12);
  }
  function portPos(d, p) {
    var cx = -d.len / 2 + p[0] + 0.5, cz = -d.wid / 2 + p[1] + 0.5, v = DIR[p[2]];
    return { x: cx + v[0] * 0.45, z: cz + v[1] * 0.45, ry: -p[2] * HP, cx: cx, cz: cz };
  }
  // Anschluss-Dock: Gehäuse von der Kante nach innen (Tiefe depth), dunkle Öffnung, Pfeil oben
  function dock(k, d, p, kind, depth) {
    var pp = portPos(d, p), out = kind === 'out', i;
    k.at(pp.x, pp.z, pp.ry);
    k.box(C.dock, -depth / 2, 0.05, 0, depth, 0.5, 0.7);
    k.box(out ? C.trim : C.inF, -depth / 2 - 0.01, 0.55, 0, depth + 0.02, 0.05, 0.78);
    k.box(C.hole, 0.004, 0.16, 0, 0.02, 0.3, 0.5);
    k.box(C.steel, -0.06, 0.15, 0, 0.14, 0.065, 0.5, { cls: 'm' });
    if (out) {
      for (i = 0; i < 4; i++) {
        k.box(i % 2 ? C.hazK : C.hazY, 0.012, 0.05 + i * 0.125, 0.31, 0.03, 0.125, 0.08);
        k.box(i % 2 ? C.hazY : C.hazK, 0.012, 0.05 + i * 0.125, -0.31, 0.03, 0.125, 0.08);
      }
    } else {
      k.box(C.inF, 0.012, 0.05, 0.31, 0.03, 0.5, 0.08);
      k.box(C.inF, 0.012, 0.05, -0.31, 0.03, 0.5, 0.08);
    }
    k.arrow(out ? C.outA : C.inA, -depth / 2, 0.6, 0, out ? 0 : 2, Math.min(0.46, depth * 0.9));
    k.reset();
  }
  function docks(k, type, depth) {
    var d = DEF[type];
    d.ins.forEach(function (p) { dock(k, d, p, 'in', depth); });
    d.outs.forEach(function (p) { dock(k, d, p, 'out', depth); });
  }
  // zeigt das aktuelle Ausgangs-Item im Dock
  var EMPTY = new T.BufferGeometry();
  function outSlot(g, x, y, z) {
    var m = new T.Mesh(EMPTY, mat('b')), cur = null;
    m.visible = false; m.castShadow = true; m.position.set(x, y, z); g.add(m);
    return function (id) {
      if (id === cur) return; cur = id;
      if (!id || !ITEMS[id]) { m.visible = false; return; }
      var it = item(id); m.geometry = it.geo; m.material = it.mat; m.visible = true;
    };
  }
  function hazardStrip(k, x0, x1, y, z, h, d, n, alongZ) {
    var L = (x1 - x0) / n;
    for (var i = 0; i < n; i++) {
      var c = x0 + L * (i + 0.5);
      if (alongZ) k.box(i % 2 ? C.hazK : C.hazY, z, y, c, d, h, L);
      else k.box(i % 2 ? C.hazK : C.hazY, c, y, z, L, h, d);
    }
  }
  function glowBox(g, hex, x, y, z, w, h, d) {
    var m = mesh(gBox(), glowMat(hex, 0), false); m.position.set(x, y + h / 2, z); m.scale.set(w, h, d); g.add(m); return m;
  }

  // ---------- Gebäude ----------
  var B = {};

  B.drill = {
    build: function () {
      var acc = ICON.drill, accD = shade(acc, 0.72), k = new Kit(), i, s, y;
      slab(k, 3, 3); docks(k, 'drill', 0.45);
      k.rbox(C.conc, -0.05, 0.11, 0, 2.2, 0.24, 2.2, 0.24);
      k.cyl(C.steel, 0, 0.35, 0, 0.44, 0.08, 12, { cls: 'm' });
      k.cyl(C.hole, 0, 0.43, 0, 0.32, 0.01, 12);
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) {
        k.box(accD, P[i][0] * 0.72, 0.35, P[i][1] * 0.72, 0.28, 0.12, 0.28);
        k.beam(acc, [P[i][0] * 0.72, 0.45, P[i][1] * 0.72], [P[i][0] * 0.26, 2.05, P[i][1] * 0.26], 0.11);
      }
      [[0.95, 0.575], [1.5, 0.42]].forEach(function (h) {
        y = h[0]; s = h[1];
        for (i = 0; i < 4; i++) { var a = P[i], b = P[(i + 1) % 4]; k.beam(accD, [a[0] * s, y, a[1] * s], [b[0] * s, y, b[1] * s], 0.06); }
      });
      k.beam(accD, [0.66, 0.5, 0.66], [0.42, 1.5, -0.42], 0.045); k.beam(accD, [-0.66, 0.5, -0.66], [-0.42, 1.5, 0.42], 0.045);
      k.rbox(acc, 0, 2.0, 0, 0.82, 0.32, 0.82, 0.1);
      hazardStrip(k, -0.4, 0.4, 2.12, 0.415, 0.08, 0.02, 6);
      k.cyl(C.steel, 0, 2.32, 0, 0.22, 0.32, 10, { cls: 'm' });
      k.cyl(C.dark, 0, 2.64, 0, 0.12, 0.06, 8);
      k.cyl(C.lamp, 0.3, 2.32, 0.3, 0.06, 0.1, 6, { cls: 'g' });
      // Rutsche zum Ausgang
      k.box(C.steelD, 0.72, 0.6, 0, 0.7, 0.06, 0.34, { c: true, rz: -0.3, cls: 'm' });
      k.box(accD, 0.72, 0.68, 0.18, 0.7, 0.14, 0.03, { c: true, rz: -0.3 });
      k.box(accD, 0.72, 0.68, -0.18, 0.7, 0.14, 0.03, { c: true, rz: -0.3 });
      // Kabine und Tank
      k.rbox(C.wall, -1.0, 0.11, 0.98, 0.62, 0.6, 0.62, 0.08);
      k.rbox(acc, -1.0, 0.71, 0.98, 0.7, 0.07, 0.7, 0.08);
      k.box(C.glass, -0.685, 0.42, 0.98, 0.02, 0.2, 0.38, { cls: 'm' });
      k.box(C.glass, -1.0, 0.42, 1.295, 0.38, 0.2, 0.02, { cls: 'm' });
      k.cyl(C.red, -0.98, 0.36, -1.0, 0.2, 0.72, 10, { c: true, rz: HP });
      k.box(C.dark, -1.2, 0.11, -1.0, 0.08, 0.1, 0.3); k.box(C.dark, -0.76, 0.11, -1.0, 0.08, 0.1, 0.3);
      // Bohrkopf
      var h = new Kit();
      h.cyl(C.steel, 0, -0.2, 0, 0.07, 1.75, 8, { cls: 'm' });
      for (i = 0; i < 9; i++) h.box(C.steelL, 0, 0.02 + i * 0.13, 0, 0.36 - i * 0.012, 0.035, 0.09, { c: true, ry: i * 0.85, cls: 'm' });
      h.put(gCone(6), C.steelD, 0, -0.3, 0, 0.17, 0.3, 0.17, { rx: PI, cls: 'm' });
      h.cyl(acc, 0, 1.38, 0, 0.15, 0.18, 8);
      return { st: k.build(), head: h.build() };
    },
    inst: function (c, g) {
      var head = pivot(g, c.head, 0, 0.43, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st);
        head.rotation.y += dt * v * 7;
        head.position.y = 0.4 + 0.07 * (1 + Math.sin(R.t * 2.4));
      };
    }
  };

  B.smelter = {
    build: function () {
      var acc = ICON.smelter, k = new Kit();
      slab(k, 3, 3); docks(k, 'smelter', 0.45);
      k.rbox(C.conc2, 0, 0.11, 0, 2.12, 0.12, 2.12, 0.46);
      k.rbox(C.brick, 0, 0.23, 0, 1.95, 0.8, 1.95, 0.42);
      for (var i = 0; i < 3; i++) k.rbox(i % 2 ? C.brick : C.brickD, 0, 0.36 + i * 0.22, 0, 1.97, 0.03, 1.97, 0.43);
      k.rbox(C.steelD, 0, 1.0, 0, 2.05, 0.12, 2.05, 0.45, { cls: 'm' });
      k.cyl(C.brickD, 0, 1.12, 0, 0.98, 0.45, 8, { top: 0.62, ry: PI / 8 });
      k.cyl(C.steelD, 0, 1.57, 0, 0.56, 0.08, 8, { ry: PI / 8, cls: 'm' });
      k.cyl(C.brick, -0.35, 1.6, -0.3, 0.24, 1.35, 8, { top: 0.85 });
      k.cyl(C.steelD, -0.35, 2.1, -0.3, 0.235, 0.08, 8, { cls: 'm' });
      k.cyl(C.dark, -0.35, 2.9, -0.3, 0.23, 0.1, 8);
      k.cyl(C.hole, -0.35, 3.0, -0.3, 0.16, 0.01, 8);
      // Ofenmaul
      k.rbox(C.dark, 0.93, 0.58, 0, 0.16, 0.42, 0.86, 0.06);
      k.box(acc, 0.97, 0.58, 0, 0.06, 0.05, 0.9);
      // Trichter hinten
      k.cyl(C.steelD, -1.02, 0.66, 0, 0.17, 0.4, 4, { top: 2.1, ry: PI / 4, cls: 'm' });
      k.cyl(C.dark, -1.02, 1.06, 0, 0.33, 0.02, 4, { ry: PI / 4 });
      // Kühltank mit Leitung
      k.cyl(C.steel, 0.6, 0.11, 1.1, 0.2, 0.66, 10, { cls: 'm' });
      k.cyl(acc, 0.6, 0.77, 1.1, 0.2, 0.06, 10);
      k.beam(C.steelD, [0.6, 0.8, 1.1], [0.45, 0.88, 0.8], 0.07, { cls: 'm' });
      k.box(C.hazY, -0.9, 0.11, 1.05, 0.3, 0.3, 0.3); k.box(C.dark, -0.9, 0.41, 1.05, 0.32, 0.03, 0.32);
      return { st: k.build() };
    },
    inst: function (c, g) {
      var glow = glowBox(g, '#ff7a1a', 1.015, 0.63, 0, 0.04, 0.32, 0.66);
      var top = mesh(gCyl(8), glowMat('#ff5a10', 0), false); top.position.set(-0.35, 3.0, -0.3); top.scale.set(0.15, 0.015, 0.15); g.add(top);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), f = v * (0.85 + 0.15 * Math.sin(R.t * 7 + Math.sin(R.t * 3)));
        glow.material = glowMat('#ff7a1a', 0.12 + 0.88 * f);
        top.material = glowMat('#ff5a10', f * 0.8);
        slot(st && st.outItem);
      };
    }
  };

  B.press = {
    build: function () {
      var acc = ICON.press, accD = shade(acc, 0.7), k = new Kit(), i;
      slab(k, 3, 3); docks(k, 'press', 0.45);
      k.rbox(C.steelD, 0, 0.11, 0, 1.9, 0.42, 1.7, 0.16, { cls: 'm' });
      k.rbox(acc, 0, 0.53, 0, 1.76, 0.06, 1.56, 0.12);
      k.box(C.dark, 0, 0.59, 0, 0.8, 0.14, 0.76);
      hazardStrip(k, -0.75, 0.75, 0.3, 0.955, 0.12, 0.02, 8, true);
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) k.box(acc, P[i][0] * 0.62, 0.59, P[i][1] * 0.6, 0.24, 1.7, 0.24);
      k.rbox(accD, 0, 2.2, 0, 1.76, 0.42, 1.6, 0.14);
      k.box(C.hazY, 0, 2.33, 0.805, 1.2, 0.14, 0.02);
      k.cyl(C.steel, 0, 2.62, 0, 0.28, 0.7, 10, { cls: 'm' });
      k.cyl(C.dark, 0, 3.32, 0, 0.18, 0.06, 8);
      k.beam(C.dark, [-0.75, 2.3, 0.72], [-0.88, 0.55, 0.72], 0.06);
      k.beam(C.dark, [-0.75, 2.3, -0.72], [-0.88, 0.55, -0.72], 0.06);
      k.box(C.steelD, -0.25, 0.11, -1.1, 0.42, 0.36, 0.3, { cls: 'm' });
      k.beam(C.dark, [-0.25, 0.4, -1.04], [-0.25, 1.45, -1.04], 0.05);
      k.box(C.wall, 1.0, 0.11, 1.08, 0.3, 0.72, 0.26);
      k.box(C.screen, 1.155, 0.55, 1.08, 0.02, 0.16, 0.18, { cls: 'g' });
      k.box(C.red, 1.155, 0.38, 1.08, 0.025, 0.06, 0.06);
      var r = new Kit();
      r.rbox(C.steel, 0, -0.32, 0, 0.88, 0.32, 0.8, 0.08, { cls: 'm' });
      for (i = 0; i < 6; i++) r.box(i % 2 ? C.hazK : C.hazY, 0.445, -0.28, -0.33 + i * 0.132, 0.02, 0.22, 0.132);
      r.box(C.dark, 0, -0.42, 0, 0.7, 0.1, 0.66);
      r.cyl(C.steelL, 0, 0, 0, 0.11, 1.1, 8, { cls: 'm' });
      var f = new Kit();
      f.cyl(C.dark, 0, 0, 0, 0.48, 0.1, 14, { c: true });
      f.cyl(acc, 0, 0, 0, 0.42, 0.11, 14, { c: true, top: 1 });
      f.cyl(C.dark, 0, 0, 0, 0.34, 0.12, 14, { c: true });
      for (i = 0; i < 3; i++) f.box(C.steel, 0, 0, 0, 0.72, 0.06, 0.07, { c: true, ry: i * PI / 3, cls: 'm' });
      f.cyl(C.hazY, 0, 0, 0, 0.09, 0.16, 8, { c: true });
      return { st: k.build(), ram: r.build(), fly: f.build() };
    },
    inst: function (c, g) {
      var ram = pivot(g, c.ram, 0, 2.18, 0);
      var fp = pivot(g, null, -0.25, 1.45, -1.0); fp.rotation.x = HP;
      var fly = pivot(fp, c.fly);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), s = (R.t * 0.8) % 1;
        var low = s < 0.18 ? (s / 0.18) * (s / 0.18) : 1 - (s - 0.18) / 0.82;
        ram.position.y = 2.18 - low * 1.0;
        fly.rotation.y += dt * v * 5;
        slot(st && st.outItem);
      };
    }
  };

  B.assembler = {
    build: function () {
      var acc = ICON.assembler, accD = shade(acc, 0.7), accL = shade(acc, 1.35), k = new Kit(), i;
      slab(k, 3, 3); docks(k, 'assembler', 0.45);
      k.rbox(C.conc, 0, 0.11, 0, 2.15, 0.12, 2.65, 0.2);
      hazardStrip(k, -0.7, 0.85, 0.23, 1.25, 0.01, 0.08, 8);
      hazardStrip(k, -0.7, 0.85, 0.23, -1.25, 0.01, 0.08, 8);
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) k.box(acc, P[i][0] * 0.92, 0.23, P[i][1] * 1.17, 0.16, 1.6, 0.16);
      k.box(acc, 0, 1.73, 1.17, 2.0, 0.14, 0.16); k.box(acc, 0, 1.73, -1.17, 2.0, 0.14, 0.16);
      k.box(accD, 0.92, 1.73, 0, 0.16, 0.14, 2.5); k.box(accD, -0.92, 1.73, 0, 0.16, 0.14, 2.5);
      k.box(C.steelD, 0, 1.76, 0, 0.12, 0.1, 2.34, { cls: 'm' });
      k.box(C.lampW, 0, 1.68, 1.17, 1.4, 0.05, 0.08, { cls: 'g' });
      k.box(C.lampW, 0, 1.68, -1.17, 1.4, 0.05, 0.08, { cls: 'g' });
      k.cyl(C.dark, 0.3, 0.23, 0, 0.5, 0.1, 12);
      k.cyl(C.dark, -0.45, 0.23, 0, 0.27, 0.16, 10);
      // Teilekisten an den Eingängen
      [-0.78, 0.78].forEach(function (z) {
        k.box('#5f7b94', -0.62, 0.23, z, 0.36, 0.2, 0.42);
        k.box(C.steelL, -0.62, 0.43, z - 0.08, 0.12, 0.05, 0.12, { cls: 'm' });
        k.box(C.steelL, -0.58, 0.43, z + 0.1, 0.12, 0.05, 0.12, { cls: 'm' });
      });
      k.box(C.wall, 0.85, 0.23, 1.0, 0.28, 0.75, 0.3);
      k.box(C.screen, 0.995, 0.68, 1.0, 0.02, 0.18, 0.2, { cls: 'g' });
      var tt = new Kit();
      tt.cyl(C.steel, 0, 0, 0, 0.45, 0.06, 12, { cls: 'm' });
      tt.box(accD, 0, 0.06, 0, 0.5, 0.06, 0.12); tt.box(accD, 0, 0.06, 0, 0.12, 0.06, 0.5);
      tt.box('#3a8a5a', 0, 0.12, 0, 0.22, 0.12, 0.16);
      var yaw = new Kit();
      yaw.cyl(acc, 0, 0, 0, 0.2, 0.24, 8);
      yaw.cyl(C.dark, 0, 0.3, 0, 0.11, 0.32, 8, { c: true, rx: HP });
      var up = new Kit();
      up.box(acc, 0, 0, 0, 0.13, 0.6, 0.13);
      up.box(C.hazY, 0, 0.18, 0, 0.135, 0.08, 0.135);
      up.cyl(C.dark, 0, 0.6, 0, 0.09, 0.22, 8, { c: true, rx: HP });
      var fo = new Kit();
      fo.box(accL, 0, 0, 0, 0.1, 0.65, 0.1);
      fo.cyl(C.dark, 0, 0.65, 0, 0.07, 0.08, 6);
      fo.box(C.steelD, 0, 0.73, 0.05, 0.03, 0.12, 0.03, { cls: 'm' });
      fo.box(C.steelD, 0, 0.73, -0.05, 0.03, 0.12, 0.03, { cls: 'm' });
      return { st: k.build(), tt: tt.build(), yaw: yaw.build(), up: up.build(), fo: fo.build() };
    },
    inst: function (c, g) {
      var table = pivot(g, c.tt, 0.3, 0.33, 0);
      var yaw = pivot(g, c.yaw, -0.45, 0.39, 0);
      var sh = pivot(yaw, c.up, 0, 0.3, 0);
      var el = pivot(sh, c.fo, 0, 0.6, 0);
      sh.rotation.z = -0.7; el.rotation.z = -1.9;
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), t = R.t;
        yaw.rotation.y = Math.sin(t * 1.1) * 0.9;
        sh.rotation.z = -0.7 + 0.18 * Math.sin(t * 2.2);
        el.rotation.z = -1.9 + 0.28 * Math.sin(t * 2.2 + PI);
        table.rotation.y += dt * v * 0.8;
        slot(st && st.outItem);
      };
    }
  };

  B.plant = {
    build: function () {
      var acc = ICON.plant, k = new Kit(), i;
      slab(k, 3, 3); docks(k, 'plant', 0.45);
      k.rbox(C.wall, 0.15, 0.11, 0, 1.55, 1.15, 2.0, 0.12);
      k.rbox(acc, 0.15, 0.92, 0, 1.6, 0.14, 2.05, 0.13);
      hazardStrip(k, -0.6, 0.6, 0.11, 0.935, 0.12, 0.02, 7, true);
      k.rbox(C.conc2, 0.15, 1.26, 0, 1.66, 0.08, 2.1, 0.14);
      for (i = -1; i <= 1; i++) k.box(C.glass, 0.93, 0.62, i * 0.55, 0.03, 0.22, 0.3, { cls: 'm' });
      k.rbox(C.dark, 0.9, 0.2, 0, 0.12, 0.36, 0.62, 0.05);
      // Schornstein
      k.cyl(C.wall, 0.95, 0.11, -1.0, 0.3, 2.9, 10, { top: 0.72 });
      k.cyl(C.red, 0.95, 2.3, -1.0, 0.246, 0.24, 10, { top: 0.96 });
      k.cyl(C.red, 0.95, 2.72, -1.0, 0.232, 0.22, 10, { top: 0.96 });
      k.cyl(C.dark, 0.95, 3.0, -1.0, 0.226, 0.07, 10);
      k.cyl(C.hole, 0.95, 3.07, -1.0, 0.17, 0.005, 10);
      // Kohlebunker
      k.cyl(C.steelD, -0.9, 0.84, 0, 0.22, 0.55, 4, { top: 2.2, ry: PI / 4, cls: 'm' });
      k.put(gCone(6), C.coal, -0.9, 1.46, 0, 0.42, 0.18, 0.42, { jit: 0.2 });
      for (i = 0; i < 4; i++) k.beam(C.trim, [-0.9 + (i < 2 ? -0.34 : 0.34), 0.11, i % 2 ? 0.44 : -0.44], [-0.9 + (i < 2 ? -0.26 : 0.26), 0.95, i % 2 ? 0.3 : -0.3], 0.05);
      // Lüfter-Gehäuse
      k.cyl(C.steelD, 0.25, 1.34, 0.45, 0.42, 0.2, 12, { cls: 'm' });
      k.cyl(C.hole, 0.25, 1.54, 0.45, 0.36, 0.005, 12);
      k.put(gTorus(0.12, 4, 12), C.steelD, 0.25, 1.56, 0.45, 0.4, 0.4, 0.3, { rx: HP, cls: 'm' });
      k.cyl(C.steelD, -0.25, 1.34, -0.55, 0.12, 0.5, 8, { cls: 'm' });
      // Trafo mit Isolatoren (Anschluss für Leitungen)
      k.box(C.steelD, -0.95, 0.11, 1.05, 0.42, 0.46, 0.36, { cls: 'm' });
      for (i = 0; i < 3; i++) k.box(C.steel, -1.1 + i * 0.15, 0.15, 0.86, 0.025, 0.36, 0.04, { cls: 'm' });
      k.cyl(C.ceramic, -1.05, 0.57, 1.05, 0.04, 0.36, 6); k.cyl(C.ceramic, -0.85, 0.57, 1.05, 0.04, 0.36, 6);
      var f = new Kit();
      f.cyl(C.dark, 0, 0, 0, 0.08, 0.08, 8, { c: true });
      for (i = 0; i < 4; i++) f.box(C.steelL, 0.17 * Math.cos(i * HP), 0, 0.17 * Math.sin(i * HP), 0.26, 0.02, 0.1, { c: true, ry: -i * HP, rx: 0.4, cls: 'm' });
      return { st: k.build(), fan: f.build() };
    },
    inst: function (c, g) {
      var fan = pivot(g, c.fan, 0.25, 1.6, 0.45);
      var glow = glowBox(g, '#ff8a2a', 0.965, 0.25, 0, 0.02, 0.26, 0.5);
      var puffs = [], sm = SMOKE();
      for (var i = 0; i < 4; i++) { var p = new T.Mesh(gIco(0), sm); p.position.set(0.95, 3.1, -1.0); g.add(p); puffs.push(p); }
      var R = runner(), ph = 0;
      return function (dt, st) {
        var v = R.step(dt, st);
        fan.rotation.y += dt * v * 9;
        glow.material = glowMat('#ff8a2a', 0.1 + 0.9 * v * (0.8 + 0.2 * Math.sin(R.t * 9)));
        ph += dt * (0.12 + 0.3 * v);
        for (var i = 0; i < puffs.length; i++) {
          var q = (ph + i / puffs.length) % 1, s = (0.12 + q * 0.32) * Math.min(1, v * 1.5) * (q > 0.85 ? (1 - q) / 0.15 : 1);
          puffs[i].visible = s > 0.01;
          puffs[i].position.set(0.95 + q * 0.4, 3.12 + q * 1.3, -1.0 + q * 0.15);
          puffs[i].scale.setScalar(s);
          puffs[i].rotation.y = q * 3;
        }
      };
    }
  };
  var _smoke = null;
  function SMOKE() { return _smoke || (_smoke = new T.MeshStandardMaterial({ color: '#d9d6d0', transparent: true, opacity: 0.75, flatShading: true, roughness: 1, depthWrite: false })); }

  B.pole = {
    build: function () {
      var k = new Kit(), i;
      k.cyl(C.conc2, 0, 0, 0, 0.17, 0.12, 8);
      k.cyl(C.wood, 0, 0.12, 0, 0.07, 1.8, 6, { top: 0.72 });
      k.cyl(ICON.pole, 0, 0.9, 0, 0.068, 0.14, 6);
      k.cyl(C.hazK, 0, 1.04, 0, 0.066, 0.06, 6);
      k.box(C.steelD, 0, 1.66, 0, 0.08, 0.07, 0.74, { cls: 'm' });
      k.beam(C.steelD, [0, 1.4, 0], [0, 1.66, 0.24], 0.03, { cls: 'm' });
      k.beam(C.steelD, [0, 1.4, 0], [0, 1.66, -0.24], 0.03, { cls: 'm' });
      [-0.3, 0.3].forEach(function (z) {
        k.cyl(C.ceramic, 0, 1.73, z, 0.035, 0.13, 6);
        for (i = 0; i < 2; i++) k.cyl(C.ceramic, 0, 1.75 + i * 0.05, z, 0.06, 0.02, 6);
      });
      k.cyl(C.ceramic, 0, 1.92, 0, 0.04, 0.12, 6);
      k.cyl(C.ceramic, 0, 1.95, 0, 0.065, 0.02, 6);
      k.cyl(C.ceramic, 0, 2.0, 0, 0.055, 0.02, 6);
      return { st: k.build() };
    },
    inst: function () { return function () {}; }
  };

  B.hq = {
    build: function () {
      var acc = ICON.hq, k = new Kit(), i, s;
      slab(k, 5, 5); docks(k, 'hq', 0.95);
      k.rbox(C.conc, 0, 0.11, 0, 3.6, 0.08, 3.6, 0.35);
      k.rbox(C.wall, 0, 0.19, 0, 3.0, 1.2, 3.0, 0.45);
      k.rbox(shade(C.wall, 0.86), 0, 0.19, 0, 3.04, 0.16, 3.04, 0.46);
      for (s = 0; s < 4; s++) {
        k.at(0, 0, -s * HP);
        [-0.85, -0.42, 0.42, 0.85].forEach(function (z) { k.box('#ffe7ad', 1.505, 0.72, z, 0.03, 0.34, 0.3, { cls: 'g' }); });
        [-0.4, 0.4].forEach(function (z) { k.box('#ffe7ad', 1.005, 1.72, z, 0.03, 0.3, 0.34, { cls: 'g' }); });
        k.box(acc, 1.52, 0.62, 0, 0.05, 0.6, 0.5);
        k.box(C.white, 1.55, 0.72, 0, 0.02, 0.3, 0.3);
      }
      k.reset();
      k.rbox(acc, 0, 1.39, 0, 3.1, 0.14, 3.1, 0.5);
      k.rbox(C.wall, 0, 1.53, 0, 2.0, 0.85, 2.0, 0.32);
      k.rbox(C.conc2, 0, 2.38, 0, 2.1, 0.08, 2.1, 0.36);
      k.cyl(C.dark, 0, 2.46, 0, 0.72, 0.03, 16);
      k.put(gTorus(0.08, 3, 16), C.hazY, 0, 2.5, 0, 0.6, 0.6, 0.35, { rx: HP });
      k.box(C.white, -0.18, 2.49, 0, 0.07, 0.02, 0.4); k.box(C.white, 0.18, 2.49, 0, 0.07, 0.02, 0.4); k.box(C.white, 0, 2.49, 0, 0.36, 0.02, 0.07);
      // Antenne
      k.box(C.dark, 1.1, 1.53, -1.1, 0.24, 0.12, 0.24);
      k.cyl(C.steelD, 1.1, 1.65, -1.1, 0.04, 1.25, 6, { cls: 'm' });
      k.cyl(C.red, 1.1, 2.9, -1.1, 0.05, 0.08, 6, { cls: 'g' });
      // Pflanzkübel an den Ecken, Fahnenmast
      [[-1.95, -1.95], [1.95, -1.95], [-1.95, 1.95]].forEach(function (p, j) {
        k.rbox(C.conc2, p[0], 0.11, p[1], 0.5, 0.22, 0.5, 0.08);
        k.put(gIco(0), j % 2 ? C.leaf : C.leafD, p[0], 0.5, p[1], 0.24, 0.22, 0.24, { jit: 0.12 });
        k.put(gIco(0), C.leaf, p[0] + 0.1, 0.62, p[1] - 0.06, 0.15, 0.15, 0.15, { jit: 0.12 });
      });
      k.cyl(C.conc2, 1.95, 0.11, 1.95, 0.12, 0.08, 8);
      k.cyl(C.steelL, 1.95, 0.19, 1.95, 0.03, 2.1, 6, { cls: 'm' });
      var d = new Kit();
      d.box(C.dark, 0, 0, 0, 0.08, 0.14, 0.08);
      d.cyl(C.white, 0.08, 0.26, 0, 0.3, 0.1, 10, { c: true, top: 1, rz: -1.0 });
      d.cyl(C.steelL, 0.06, 0.25, 0, 0.1, 0.11, 10, { c: true, rz: -1.0, cls: 'm' });
      d.beam(C.steelD, [0.06, 0.25, 0], [0.3, 0.42, 0], 0.025, { cls: 'm' });
      var fl = new Kit();
      fl.box(acc, 0.3, -0.2, 0, 0.56, 0.36, 0.02);
      fl.box(C.white, 0.3, -0.06, 0, 0.56, 0.07, 0.025);
      return { st: k.build(), dish: d.build(), flag: fl.build() };
    },
    inst: function (c, g) {
      var dish = pivot(g, c.dish, 1.1, 2.2, -1.1);
      var flag = pivot(g, c.flag, 1.95, 2.28, 1.95);
      var t = 0;
      return function (dt, st) {
        var v = st && st.sat != null ? 0.4 + 0.6 * clamp(st.sat, 0, 1) : 1;
        t += dt;
        dish.rotation.y += dt * 0.7 * v;
        flag.rotation.y = 0.5 + Math.sin(t * 1.7) * 0.25;
      };
    }
  };

  B.sell = {
    build: function () {
      var acc = ICON.sell, k = new Kit();
      slab(k, 3, 3); docks(k, 'sell', 0.6);
      k.rbox(C.conc, 0, 0.11, 0, 2.1, 0.08, 2.1, 0.3);
      k.rbox(C.wall, -0.05, 0.19, 0, 1.7, 0.85, 1.7, 0.3);
      k.rbox(acc, -0.05, 0.19, 0, 1.74, 0.16, 1.74, 0.31);
      k.rbox(shade(acc, 0.8), -0.05, 0.9, 0, 1.76, 0.14, 1.76, 0.32);
      var stripe = shade(acc, 1.0), wh = '#fff6e6';
      k.put(gCone(8), acc, -0.05, 1.3, 0, 1.22, 0.52, 1.22, { ry: PI / 8, fc: function (i) { return i < 16 ? (((i >> 1) & 1) ? wh : stripe) : C.dark; } });
      k.box(C.screen, 0.805, 0.42, 0, 0.02, 0.34, 0.8, { cls: 'g' });
      k.box(C.dark, 0.84, 0.36, 0, 0.12, 0.04, 1.0);
      k.cyl(C.steelD, 1.08, 0.11, 0, 0.05, 1.42, 6, { cls: 'm' });
      k.cyl(C.conc2, 1.08, 0.11, 0, 0.13, 0.08, 8);
      var co = new Kit();
      co.cyl(C.gold, 0, 0, 0, 0.34, 0.08, 14, { c: true, rx: HP, cls: 'm' });
      co.cyl(C.goldL, 0, 0, 0, 0.26, 0.1, 14, { c: true, rx: HP, cls: 'm' });
      co.box(shade(C.gold, 0.7), 0, 0, 0, 0.05, 0.32, 0.12, { c: true });
      co.box(shade(C.gold, 0.7), 0, 0.07, 0, 0.18, 0.05, 0.115, { c: true, rz: -0.3 });
      co.box(shade(C.gold, 0.7), 0, -0.07, 0, 0.18, 0.05, 0.115, { c: true, rz: -0.3 });
      return { st: k.build(), coin: co.build() };
    },
    inst: function (c, g) {
      var coin = pivot(g, c.coin, 1.08, 1.82, 0);
      var lamp = mesh(gIco(1), glowMat('#ffd040', 0), false); lamp.position.set(-0.05, 1.6, 0); lamp.scale.setScalar(0.11); g.add(lamp);
      var R = runner(), t = 0;
      return function (dt, st) {
        var v = R.step(dt, st);
        t += dt;
        coin.rotation.y += dt * (0.5 + v * 6);
        lamp.material = glowMat('#ffd040', v > 0.05 ? (Math.sin(t * 12) > 0 ? 1 : 0.25) : 0.12);
      };
    }
  };

  function junction(type) {
    return {
      build: function () {
        var acc = ICON[type], accD = shade(acc, 0.7), k = new Kit(), d = DEF[type], i;
        k.rbox('#5b5650', 0, 0, 0, 0.92, 0.2, 0.92, 0.1);
        k.rbox('#cfc6b4', 0, 0.2, 0, 0.88, 0.015, 0.88, 0.09);
        var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
        for (i = 0; i < 4; i++) {
          k.box(acc, P[i][0] * 0.385, 0.215, P[i][1] * 0.385, 0.11, 0.2, 0.11);
          k.box(accD, P[i][0] * 0.385, 0.415, P[i][1] * 0.385, 0.13, 0.04, 0.13);
        }
        for (i = 0; i < 4; i++) {
          k.at(0, 0, -i * HP);
          k.box(C.hole, 0.462, 0.05, 0, 0.012, 0.12, 0.5);
          k.reset();
        }
        d.ins.forEach(function (p) { k.at(0, 0, -p[2] * HP); k.box(C.inF, 0.36, 0.215, 0, 0.16, 0.004, 0.36); k.arrow(C.inA, 0.37, 0.218, 0, 2, 0.16); k.reset(); });
        d.outs.forEach(function (p) { k.at(0, 0, -p[2] * HP); k.box(C.trim, 0.36, 0.215, 0, 0.16, 0.004, 0.36); k.arrow(C.outA, 0.37, 0.218, 0, 0, 0.16); k.reset(); });
        var t = new Kit();
        t.cyl(acc, 0, 0, 0, 0.25, 0.016, 14);
        for (i = 0; i < 3; i++) t.box(accD, 0, 0.016, 0, 0.46, 0.004, 0.035, { ry: i * PI / 3 });
        t.cyl(C.dark, 0, 0.016, 0, 0.05, 0.004, 8);
        return { st: k.build(), disc: t.build() };
      },
      inst: function (c, g) {
        var disc = pivot(g, c.disc, 0, 0.2, 0), R = runner();
        return function (dt, st) { var v = R.step(dt, st); disc.rotation.y += dt * v * (type === 'splitter' ? 3 : -3); };
      }
    };
  }
  B.splitter = junction('splitter');
  B.merger = junction('merger');

  B.storage = {
    build: function () {
      var acc = ICON.storage, accD = shade(acc, 0.72), k = new Kit(), i;
      slab(k, 2, 3); docks(k, 'storage', 0.35);
      k.rbox(C.wallT, 0, 0.11, 0, 1.2, 0.8, 2.7, 0.08);
      for (i = -5; i <= 5; i++) { k.box(accD, 0.61, 0.11, i * 0.24, 0.025, 0.8, 0.05); k.box(accD, -0.61, 0.11, i * 0.24, 0.025, 0.8, 0.05); }
      k.put(gHalfCyl(10), acc, 0, 0.91, 0, 0.66, 2.8, 0.66, { rx: HP });
      for (i = -1; i <= 1; i++) k.put(gHalfCyl(10), accD, 0, 0.91, i * 1.0, 0.675, 0.06, 0.675, { rx: HP });
      k.box(C.steelD, 0, 1.55, 0, 0.16, 0.06, 2.2, { cls: 'm' });
      [0.8, -0.8].forEach(function (z) { k.box(C.dark, 0.615, 0.11, z, 0.02, 0.6, 0.5); k.box(C.hazY, 0.62, 0.71, z, 0.02, 0.05, 0.54); });
      k.box(C.wood, 0.72, 0.11, 1.2, 0.3, 0.3, 0.3); k.box(C.woodD, 0.72, 0.41, 1.2, 0.22, 0.2, 0.22);
      k.box(C.wood, -0.72, 0.11, -1.2, 0.3, 0.3, 0.3);
      k.cyl('#3f6f9c', 0.72, 0.11, -1.2, 0.13, 0.34, 8);
      k.box(C.woodD, -0.72, 0.11, 1.2, 0.36, 0.06, 0.36); k.box(C.wood, -0.72, 0.17, 1.2, 0.26, 0.16, 0.26);
      return { st: k.build() };
    },
    inst: function (c, g) {
      var lamp = glowBox(g, '#5be36a', 0.62, 0.78, 0, 0.03, 0.08, 0.16);
      var slot = outSlot(g, 0.9, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st);
        lamp.material = glowMat('#5be36a', 0.15 + 0.85 * v);
        slot(st && st.outItem);
      };
    }
  };

  // Farm: Feld mit Weizenreihen, Scheune hinten, Erntemaschine fährt die Reihen ab
  B.farm = {
    build: function () {
      var acc = ICON.farm, k = new Kit(), r = rng(77), i, j;
      k.rbox(C.woodD, 0, 0, 0, 2.9, 0.1, 2.9, 0.1);
      k.rbox(C.soil, 0.15, 0.1, 0, 2.5, 0.04, 2.7, 0.06);
      docks(k, 'farm', 0.45);
      // Furchen und Halme
      for (j = 0; j < 7; j++) {
        var z = -1.15 + j * 0.383;
        k.box(C.soilD, 0.2, 0.14, z, 2.2, 0.03, 0.12);
        for (i = 0; i < 9; i++) {
          var x = -0.85 + i * 0.25 + (r() - 0.5) * 0.06, h = 0.22 + r() * 0.1;
          k.put(gCone(4), r() < 0.5 ? C.wheat : shade(C.wheat, 0.85), x, 0.17 + h / 2, z + (r() - 0.5) * 0.06, 0.08, h, 0.08, { ry: r() * 3 });
        }
      }
      // Zaun vorn und an den Seiten
      [-1.4, 1.4].forEach(function (z) {
        k.box(C.wood, 0.15, 0.25, z, 2.5, 0.04, 0.04);
        for (i = 0; i < 6; i++) k.box(C.woodD, -1.05 + i * 0.48, 0.1, z, 0.06, 0.26, 0.06);
      });
      // Scheune und Silo hinten
      k.box('#b2483a', -1.22, 0.1, -0.45, 0.42, 0.55, 0.9);
      k.put(gWedge(), '#6e3a2e', -1.22, 0.8, -0.45, 0.52, 0.3, 0.98);
      k.box(C.white, -1.0, 0.1, -0.45, 0.02, 0.4, 0.34);
      k.cyl(C.steelL, -1.2, 0.1, 0.7, 0.24, 0.95, 10, { cls: 'm' });
      k.put(gIco(1), C.steel, -1.2, 1.05, 0.7, 0.24, 0.16, 0.24, { cls: 'm' });
      k.cyl(acc, -1.2, 0.5, 0.7, 0.245, 0.08, 10);
      var h = new Kit();
      h.rbox(acc, 0, 0.08, 0, 0.36, 0.2, 0.26, 0.05);
      h.box(C.glass, -0.06, 0.28, 0, 0.16, 0.16, 0.2, { cls: 'm' });
      h.box(C.dark, -0.06, 0.44, 0, 0.2, 0.03, 0.24);
      h.cyl(C.dark, -0.1, 0.08, 0.15, 0.08, 0.05, 8, { c: true, rx: HP });
      h.cyl(C.dark, -0.1, 0.08, -0.15, 0.08, 0.05, 8, { c: true, rx: HP });
      h.cyl(C.dark, 0.12, 0.06, 0.15, 0.06, 0.05, 8, { c: true, rx: HP });
      h.cyl(C.dark, 0.12, 0.06, -0.15, 0.06, 0.05, 8, { c: true, rx: HP });
      h.box(C.hazY, 0.25, 0.04, 0, 0.12, 0.1, 0.42);
      h.cyl(C.steelD, 0.25, 0.1, 0, 0.04, 0.4, 6, { c: true, rx: HP, cls: 'm' });
      return { st: k.build(), har: h.build() };
    },
    inst: function (c, g) {
      var har = pivot(g, c.har, 0, 0.14, 0), R = runner();
      return function (dt, st) {
        R.step(dt, st);
        var s = (R.t * 0.12) % 2, f = s < 1 ? s : 2 - s;
        har.position.z = -1.15 + f * 2.3;
        har.position.x = 0.2 + Math.sin(R.t * 0.9) * 0.6;
        har.rotation.y = s < 1 ? -HP : HP;
      };
    }
  };

  // Aufzug oben: Förderturm mit Seilscheibe, Korb fährt; st.open === false → verschüttete Ruine
  B.lift_top = {
    build: function () {
      var acc = ICON.lift_top, accD = shade(acc, 0.7), k = new Kit(), i;
      slab(k, 3, 3); docks(k, 'lift_top', 0.45);
      k.rbox(C.conc, -0.15, 0.11, 0, 2.2, 0.16, 2.3, 0.2);
      k.box(C.hole, -0.25, 0.27, 0, 1.0, 0.01, 1.0);
      hazardStrip(k, -0.8, 0.3, 0.27, 0.56, 0.02, 0.1, 6);
      hazardStrip(k, -0.8, 0.3, 0.27, -0.56, 0.02, 0.1, 6);
      // Turm: vier Stützen + schräge Strebe zum Maschinenhaus
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) k.beam(acc, [-0.25 + P[i][0] * 0.55, 0.27, P[i][1] * 0.55], [-0.25 + P[i][0] * 0.3, 2.5, P[i][1] * 0.3], 0.1);
      [1.0, 1.75].forEach(function (y) {
        var s = 0.55 - (y - 0.27) / 2.23 * 0.25;
        for (i = 0; i < 4; i++) { var a = P[i], b = P[(i + 1) % 4]; k.beam(accD, [-0.25 + a[0] * s, y, a[1] * s], [-0.25 + b[0] * s, y, b[1] * s], 0.06); }
      });
      k.beam(accD, [0.75, 0.27, 0.45], [-0.1, 2.3, 0.25], 0.08);
      k.beam(accD, [0.75, 0.27, -0.45], [-0.1, 2.3, -0.25], 0.08);
      k.beam(C.dark, [0.6, 0.6, -0.85], [-0.2, 2.6, -0.05], 0.02);
      k.box(C.dark, -0.25, 2.5, 0, 0.75, 0.1, 0.75);
      // Maschinenhaus hinten
      k.rbox(C.wall, 0.75, 0.11, -1.0, 0.55, 0.62, 0.55, 0.08);
      k.rbox(acc, 0.75, 0.73, -1.0, 0.63, 0.07, 0.63, 0.08);
      k.box(C.glass, 1.03, 0.4, -1.0, 0.02, 0.2, 0.3, { cls: 'm' });
      k.box(C.dark, -1.05, 0.27, 0.7, 0.3, 0.5, 0.3);
      k.box(C.hazY, -1.05, 0.77, 0.7, 0.32, 0.04, 0.32);
      k.cyl(C.lamp, -0.25, 2.6, 0.32, 0.05, 0.08, 6, { cls: 'g' });
      var sh = new Kit();
      sh.cyl(C.dark, 0, 0, 0, 0.38, 0.06, 14, { c: true, rx: HP });
      sh.cyl(acc, 0, 0, 0, 0.3, 0.07, 14, { c: true, rx: HP });
      for (i = 0; i < 3; i++) sh.box(C.steel, 0, 0, 0, 0.6, 0.05, 0.08, { c: true, rz: i * PI / 3, cls: 'm' });
      sh.cyl(C.hazY, 0, 0, 0, 0.07, 0.1, 8, { c: true, rx: HP });
      var cg = cage(acc);
      // Ruine
      var ru = new Kit(), rr = rng(31);
      for (i = 0; i < 14; i++) ru.put(rr() < 0.5 ? gDode() : gIco(0), rr() < 0.5 ? C.rock : C.rockD, -0.4 + (rr() - 0.5) * 1.6, 0.15 + rr() * 0.15, (rr() - 0.5) * 1.6, 0.12 + rr() * 0.18, 0.1 + rr() * 0.14, 0.12 + rr() * 0.18, { ry: rr() * 6, jit: 0.12 });
      ru.beam(C.woodD, [-1.0, 0.3, -0.6], [0.4, 1.1, 0.2], 0.1);
      ru.beam(C.woodD, [0.2, 0.25, -0.8], [-0.6, 0.9, 0.6], 0.08);
      ru.beam(accD, [-0.8, 0.3, 0.7], [-0.4, 1.6, 0.5], 0.09);
      ru.beam(accD, [0.3, 0.3, 0.7], [-0.1, 1.2, 0.45], 0.09);
      for (i = 0; i < 4; i++) ru.box(i % 2 ? C.hazK : C.hazY, 0.95, 0.11, -0.6 + i * 0.4, 0.06, 0.45, 0.06);
      ru.box(C.wood, 0.96, 0.4, 0, 0.04, 0.12, 1.4);
      ru.box(C.wood, 0.96, 0.25, 0, 0.04, 0.1, 1.4);
      var base = new Kit();
      slab(base, 3, 3);
      return { st: k.build(), sheave: sh.build(), cage: cg, ruin: ru.build(), base: base.build() };
    },
    inst: function (c, g) {
      var open = new T.Group(), ruin = new T.Group();
      g.add(open); g.add(ruin);
      inst(c.st, open);
      var sp = pivot(open, null, -0.25, 2.68, 0), sheave = pivot(sp, c.sheave);
      var cageG = pivot(open, c.cage, -0.25, 0.27, 0);
      inst(c.base, ruin); inst(c.ruin, ruin);
      var R = runner();
      return function (dt, st) {
        var isOpen = !(st && st.open === false);
        open.visible = isOpen; ruin.visible = !isOpen;
        if (!isOpen) return;
        var v = R.step(dt, st), s = (R.t * 0.35) % 2, f = s < 1 ? s : 2 - s;
        f = f * f * (3 - 2 * f);
        cageG.position.y = 0.27 + f * 1.55;
        sheave.rotation.z += dt * v * (s < 1 ? -3 : 3);
      };
    }
  };
  function cage(acc) {
    var k = new Kit(), i;
    k.box(C.steelD, 0, 0, 0, 0.62, 0.05, 0.62, { cls: 'm' });
    k.box(C.steelD, 0, 0.6, 0, 0.62, 0.05, 0.62, { cls: 'm' });
    var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (i = 0; i < 4; i++) k.box(acc, P[i][0] * 0.28, 0.05, P[i][1] * 0.28, 0.05, 0.55, 0.05);
    k.box(C.steel, 0, 0.3, 0.29, 0.56, 0.03, 0.02, { cls: 'm' }); k.box(C.steel, 0, 0.3, -0.29, 0.56, 0.03, 0.02, { cls: 'm' });
    k.box('#7d5a3a', 0.05, 0.05, 0, 0.28, 0.22, 0.28);
    k.cyl(C.dark, 0, 0.65, 0, 0.015, 2.2, 4);
    return k.build();
  }

  // Aufzug in der Höhle: Schachtgerüst bis unter die Decke, 4 Eingänge
  B.lift_down = {
    build: function () {
      var acc = ICON.lift_down, accD = shade(acc, 0.7), k = new Kit(), i;
      slab(k, 3, 3); docks(k, 'lift_down', 0.5);
      k.rbox(C.conc, 0, 0.11, 0, 2.0, 0.16, 2.0, 0.3);
      k.box(C.hole, 0, 0.27, 0, 0.9, 0.01, 0.9);
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) {
        k.box(acc, P[i][0] * 0.62, 0.27, P[i][1] * 0.62, 0.14, 3.4, 0.14);
        k.box(C.hazY, P[i][0] * 0.62, 0.27, P[i][1] * 0.62, 0.15, 0.3, 0.15);
        k.box(C.hazK, P[i][0] * 0.62, 0.42, P[i][1] * 0.62, 0.152, 0.08, 0.152);
      }
      [1.2, 2.2, 3.2].forEach(function (y) {
        k.box(accD, 0, y, 0.62, 1.38, 0.08, 0.08); k.box(accD, 0, y, -0.62, 1.38, 0.08, 0.08);
        k.box(accD, 0.62, y, 0, 0.08, 0.08, 1.38); k.box(accD, -0.62, y, 0, 0.08, 0.08, 1.38);
      });
      for (i = 0; i < 2; i++) {
        var s = i ? 1 : -1;
        k.beam(accD, [s * 0.62, 1.28, -0.62], [s * 0.62, 2.2, 0.62], 0.05);
        k.beam(accD, [-0.62, 1.28, s * 0.62], [0.62, 2.2, s * 0.62], 0.05);
      }
      k.box(C.dark, 0, 3.6, 0, 1.5, 0.12, 1.5);
      k.cyl(C.steelD, 0, 3.72, 0, 0.3, 0.3, 10, { cls: 'm' });
      // Lampen an den Ecken
      for (i = 0; i < 4; i++) {
        k.box(C.dark, P[i][0] * 0.72, 1.6, P[i][1] * 0.72, 0.08, 0.12, 0.08);
        k.put(gIco(0), C.lampW, P[i][0] * 0.78, 1.66, P[i][1] * 0.78, 0.07, 0.07, 0.07, { cls: 'g' });
      }
      // Bedienpult
      k.box(C.wall, 0.85, 0.27, 0.85, 0.28, 0.5, 0.28);
      k.box(C.screen, 0.995, 0.6, 0.85, 0.02, 0.12, 0.18, { cls: 'g' });
      return { st: k.build(), cage: cage(acc) };
    },
    inst: function (c, g) {
      var cageG = pivot(g, c.cage, 0, 0.27, 0), R = runner();
      return function (dt, st) {
        R.step(dt, st);
        var s = (R.t * 0.35) % 2, f = s < 1 ? s : 2 - s;
        f = f * f * (3 - 2 * f);
        cageG.position.y = 0.27 + f * 2.4;
      };
    }
  };

  var TYPE_CACHE = {};
  function make(type) {
    var b = B[type];
    if (!b) throw new Error('FFModels.make: unbekannter Typ ' + type);
    var c = TYPE_CACHE[type] || (TYPE_CACHE[type] = b.build());
    var g = new T.Group();
    g.name = type;
    if (type !== 'lift_top') inst(c.st, g);
    var a = b.inst(c, g);
    return { g: g, anim: a };
  }

  // ---------- Laufbänder ----------
  var SPEED = [0, 0.6, 1.2, 2.4];
  var RAIL = [null, '#f2a93b', '#3f86d9', '#9b59d6'];
  var BT = [null];
  function beltCanvas(t, curve) {
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    var x = cv.getContext('2d'), i;
    x.fillStyle = '#3a3633'; x.fillRect(0, 0, 128, 64);
    for (i = 0; i < 8; i++) { x.fillStyle = '#2c2927'; x.fillRect(i * 16, 0, 4, 64); x.fillStyle = '#45403c'; x.fillRect(i * 16 + 4, 0, 2, 64); }
    x.strokeStyle = RAIL[t]; x.globalAlpha = 0.9; x.lineJoin = 'miter'; x.lineCap = 'butt';
    // Kurve: nur Noppen in der Mitte (Pfeile würden im Fächer verzerren)
    x.lineWidth = 8; x.fillStyle = RAIL[t];
    [34, 98].forEach(function (cx) {
      x.beginPath();
      if (curve) { x.arc(cx, 32, 7, 0, PI * 2); x.fill(); }
      else { x.moveTo(cx - 14, 12); x.lineTo(cx + 8, 32); x.lineTo(cx - 14, 52); x.stroke(); }
    });
    x.globalAlpha = 1; x.fillStyle = '#24211f'; x.fillRect(0, 0, 128, 4); x.fillRect(0, 60, 128, 4);
    var tex = new T.CanvasTexture(cv);
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping; tex.anisotropy = 4;
    return tex;
  }
  function beltTier(t) {
    if (BT[t]) return BT[t];
    var a = beltCanvas(t, false), b = beltCanvas(t, true);
    return (BT[t] = { tex: [a, b], mat: new T.MeshStandardMaterial({ map: a, roughness: 0.9 }), cmat: new T.MeshStandardMaterial({ map: b, roughness: 0.9 }) });
  }
  function tick(dt) {
    for (var t = 1; t <= 3; t++) if (BT[t]) for (var i = 0; i < 2; i++) { var o = BT[t].tex[i].offset; o.x = (o.x - SPEED[t] * dt) % 1; }
  }

  var _a = new T.Vector3(), _b = new T.Vector3();
  function pushTri(P, U, a, b, c, h, ua, ub, uc) {
    _a.subVectors(b, a); _b.subVectors(c, a); _a.cross(_b);
    if (_a.dot(h) < 0) { var t = b; b = c; c = t; t = ub; ub = uc; uc = t; }
    P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (U) U.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  function toGeo(P, U) {
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    if (U) g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  // Viertelring-Körper (Kurven-Rahmen/Schienen)
  function arcPrism(cx, cz, r0, r1, a0, a1, y0, y1, seg) {
    var P = [], i, V = function (r, a, y) { return new T.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)); };
    var up = new T.Vector3(0, 1, 0);
    for (i = 0; i < seg; i++) {
      var a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, m = (a + b) / 2;
      var rad = new T.Vector3(Math.cos(m), 0, Math.sin(m)), nrad = rad.clone().negate();
      pushTri(P, null, V(r0, a, y1), V(r1, a, y1), V(r1, b, y1), up); pushTri(P, null, V(r0, a, y1), V(r1, b, y1), V(r0, b, y1), up);
      pushTri(P, null, V(r1, a, y0), V(r1, b, y0), V(r1, b, y1), rad); pushTri(P, null, V(r1, a, y0), V(r1, b, y1), V(r1, a, y1), rad);
      pushTri(P, null, V(r0, a, y0), V(r0, b, y0), V(r0, b, y1), nrad); pushTri(P, null, V(r0, a, y0), V(r0, b, y1), V(r0, a, y1), nrad);
    }
    var sg = a1 > a0 ? 1 : -1;
    [[a0, -sg], [a1, sg]].forEach(function (e) {
      var a = e[0], h = new T.Vector3(-Math.sin(a) * e[1], 0, Math.cos(a) * e[1]);
      pushTri(P, null, V(r0, a, y0), V(r1, a, y0), V(r1, a, y1), h); pushTri(P, null, V(r0, a, y0), V(r1, a, y1), V(r0, a, y1), h);
    });
    return toGeo(P);
  }
  function arcTop(cx, cz, r0, r1, a0, a1, y, seg, rings) {
    var P = [], U = [], up = new T.Vector3(0, 1, 0), i, j;
    var V = function (r, a) { return new T.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)); };
    for (j = 0; j < rings; j++) {
      var ra = r0 + (r1 - r0) * j / rings, rb = r0 + (r1 - r0) * (j + 1) / rings, va = j / rings, vb = (j + 1) / rings;
      for (i = 0; i < seg; i++) {
        var a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, ua = i / seg, ub = (i + 1) / seg;
        pushTri(P, U, V(ra, a), V(rb, a), V(rb, b), up, [ua, va], [ua, vb], [ub, vb]);
        pushTri(P, U, V(ra, a), V(rb, b), V(ra, b), up, [ua, va], [ub, vb], [ub, va]);
      }
    }
    return toGeo(P, U);
  }
  function curve(shape) { return shape === 'L' ? { cx: 0.5, cz: -0.5, a0: PI, a1: HP } : { cx: 0.5, cz: 0.5, a0: PI, a1: PI * 1.5 }; }

  function beltSurface(shape) {
    return G('bs' + shape, function () {
      if (shape === 'S') { var p = new T.PlaneGeometry(1, 0.76); p.rotateX(-HP); p.translate(0, 0.22, 0); return p; }
      var c = curve(shape);
      return arcTop(c.cx, c.cz, 0.12, 0.88, c.a0, c.a1, 0.22, 16, 4);
    });
  }
  var BF = {};
  function beltFrame(tier, shape) {
    var key = tier + shape;
    if (BF[key]) return BF[key];
    var k = new Kit(), rail = RAIL[tier], railL = shade(rail, 1.25), railD = shade(rail, 0.7);
    if (shape === 'S') {
      k.box(C.beltBase, 0, 0.1, 0, 1.0, 0.115, 0.8);
      [-1, 1].forEach(function (s) {
        k.box(rail, 0, 0.1, s * 0.425, 1.0, 0.19, 0.09);
        k.box(railL, 0, 0.29, s * 0.425, 1.0, 0.012, 0.06);
        k.box(railD, -0.25, 0.14, s * 0.472, 0.05, 0.05, 0.01); k.box(railD, 0.25, 0.14, s * 0.472, 0.05, 0.05, 0.01);
      });
      k.box('#77736d', -0.3, 0, 0, 0.08, 0.1, 0.86); k.box('#77736d', 0.3, 0, 0, 0.08, 0.1, 0.86);
      if (tier === 3) { k.box(railL, 0, 0.18, 0.474, 0.6, 0.02, 0.006); k.box(railL, 0, 0.18, -0.474, 0.6, 0.02, 0.006); }
      if (tier >= 2) { k.box(railD, 0, 0.215, 0.39, 1.0, 0.006, 0.012); k.box(railD, 0, 0.215, -0.39, 1.0, 0.006, 0.012); }
    } else {
      var c = curve(shape);
      k.put(arcPrism(c.cx, c.cz, 0.04, 0.96, c.a0, c.a1, 0.1, 0.215, 8), C.beltBase, 0, 0, 0, 1, 1, 1);
      k.put(arcPrism(c.cx, c.cz, 0.03, 0.12, c.a0, c.a1, 0.1, 0.29, 8), rail, 0, 0, 0, 1, 1, 1);
      k.put(arcPrism(c.cx, c.cz, 0.88, 0.97, c.a0, c.a1, 0.1, 0.29, 10), rail, 0, 0, 0, 1, 1, 1);
      k.put(arcPrism(c.cx, c.cz, 0.895, 0.955, c.a0, c.a1, 0.29, 0.302, 10), railL, 0, 0, 0, 1, 1, 1);
      var m = (c.a0 + c.a1) / 2;
      k.box('#77736d', c.cx + 0.5 * Math.cos(m), 0, c.cz + 0.5 * Math.sin(m), 0.86, 0.1, 0.08, { ry: -m + HP });
    }
    return (BF[key] = k.build()[0]);
  }
  function belt(tier, shape) {
    tier = tier || 1; shape = shape || 'S';
    var g = new T.Group(), f = beltFrame(tier, shape);
    g.add(mesh(f.geo, f.mat));
    var bt = beltTier(tier), s = mesh(beltSurface(shape), shape === 'S' ? bt.mat : bt.cmat); s.castShadow = false; g.add(s);
    g.name = 'belt' + tier + shape;
    return { g: g, anim: function () {} };
  }

  // ---------- Items ----------
  var IMAT = null;
  function imat() { return IMAT || (IMAT = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.12 })); }
  var ICACHE = {};
  function lumpy(seed, amt) {
    return G('lump' + seed, function () {
      var g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position, r = rng(seed), map = {};
      for (var i = 0; i < p.count; i++) {
        var key = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3);
        var f = map[key] || (map[key] = 1 + (r() - 0.5) * amt);
        p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
      }
      return g;
    });
  }
  var IB = {
    ore_iron: function (k, c) {
      k.put(lumpy(3, 0.5), c, 0, 0, 0, 0.12, 0.09, 0.11, { jit: 0.12 });
      k.put(lumpy(4, 0.5), shade(c, 0.7), 0.07, 0.05, 0.04, 0.06, 0.05, 0.06, { jit: 0.1 });
      k.put(lumpy(5, 0.4), shade(c, 1.2), -0.06, 0.06, -0.03, 0.045, 0.04, 0.045);
    },
    ore_copper: function (k, c) {
      k.put(lumpy(6, 0.5), '#55645d', 0, 0, 0, 0.12, 0.08, 0.11, { jit: 0.12 });
      k.put(gCyl(5, 0.6), c, 0.02, 0.09, 0.0, 0.035, 0.12, 0.035, { rz: -0.3 });
      k.put(gCyl(5, 0.6), shade(c, 1.3), -0.04, 0.08, 0.04, 0.03, 0.1, 0.03, { rz: 0.4, rx: 0.3 });
      k.put(gCyl(5, 0.6), c, 0.05, 0.06, -0.05, 0.025, 0.08, 0.025, { rx: -0.5 });
    },
    coal: function (k, c) {
      k.put(gDode(), '#38383e', 0, 0, 0, 0.12, 0.085, 0.11, { jit: 0.25, ry: 0.4 });
      k.put(gDode(), '#2a2a2f', 0.07, 0.03, 0.05, 0.06, 0.05, 0.06, { jit: 0.25 });
    },
    limestone: function (k, c) {
      k.put(lumpy(8, 0.3), c, 0, 0, 0, 0.13, 0.075, 0.115, { jit: 0.08 });
      k.put(gBox(), shade(c, 0.9), 0.04, 0.06, -0.02, 0.09, 0.04, 0.07, { ry: 0.5, rz: 0.15 });
    },
    ingot: function (k, c) {
      k.put(gFrustum4(0.72), c, 0, 0.045, 0, 0.18, 0.09, 0.09);
      k.box(shade(c, 1.2), 0, 0.09, 0, 0.12, 0.006, 0.04);
    },
    plate: function (k, c) {
      k.box(shade(c, 0.85), 0, 0, 0, 0.23, 0.03, 0.23);
      k.box(c, 0, 0.03, 0, 0.21, 0.012, 0.21);
      k.box(shade(c, 1.15), 0.06, 0.042, 0.06, 0.05, 0.003, 0.05);
    },
    rod: function (k, c) {
      [[-0.033, 0.03], [0.033, 0.03], [0, 0.085]].forEach(function (p) { k.cyl(c, 0, p[1], p[0], 0.03, 0.26, 6, { c: true, rz: HP }); });
      k.box('#5b4a3a', -0.07, 0, 0, 0.025, 0.12, 0.12); k.box('#5b4a3a', 0.07, 0, 0, 0.025, 0.12, 0.12);
    },
    screw: function (k, c) {
      [[-0.04, 1], [0.04, -1]].forEach(function (p) {
        k.cyl(c, p[1] * -0.07, 0.055, p[0], 0.055, 0.045, 6, { c: true, rz: HP });
        k.cyl(shade(c, 0.8), p[1] * 0.02, 0.055, p[0], 0.024, 0.15, 6, { c: true, rz: HP });
        for (var i = 0; i < 3; i++) k.cyl(shade(c, 0.7), p[1] * (-0.01 + i * 0.035), 0.055, p[0], 0.032, 0.012, 6, { c: true, rz: HP });
      });
    },
    coil: function (k, c) {
      k.cyl('#7a5a3c', 0, 0.1, 0.07, 0.1, 0.025, 10, { c: true, rx: HP });
      k.cyl('#7a5a3c', 0, 0.1, -0.07, 0.1, 0.025, 10, { c: true, rx: HP });
      k.cyl(c, 0, 0.1, 0, 0.078, 0.12, 10, { c: true, rx: HP });
      k.put(gTorus(0.12, 4, 10), shade(c, 0.8), 0, 0.1, 0.02, 0.075, 0.075, 0.075);
      k.put(gTorus(0.12, 4, 10), shade(c, 0.8), 0, 0.1, -0.03, 0.075, 0.075, 0.075);
    },
    cable: function (k, c) {
      k.put(gTorus(0.38, 5, 12), c, 0, 0.03, 0, 0.085, 0.085, 0.085, { rx: HP });
      k.put(gTorus(0.38, 5, 12), shade(c, 1.15), 0.01, 0.075, 0.005, 0.072, 0.072, 0.072, { rx: HP });
      k.cyl('#e8a24a', 0.1, 0.03, -0.06, 0.014, 0.06, 5, { c: true, rz: HP });
    },
    block: function (k, c) {
      k.box(c, 0, 0, 0, 0.22, 0.12, 0.15);
      k.box(shade(c, 0.6), -0.05, 0.115, 0, 0.07, 0.01, 0.08);
      k.box(shade(c, 0.6), 0.05, 0.115, 0, 0.07, 0.01, 0.08);
      k.box(shade(c, 1.1), 0, 0.12, 0.068, 0.22, 0.004, 0.012);
    },
    biofuel: function (k, c) {
      k.box(c, 0, 0, 0, 0.2, 0.1, 0.14);
      k.box(shade(c, 0.75), 0, 0.1, 0, 0.16, 0.03, 0.1);
      k.box('#c9a85a', 0, 0.05, 0.072, 0.2, 0.02, 0.004);
      k.box('#c9a85a', 0, 0.05, -0.072, 0.2, 0.02, 0.004);
      k.put(gCone(4), '#5d8a2a', 0.0, 0.16, 0, 0.03, 0.06, 0.03);
    },
    rplate: function (k, c) {
      k.box(c, 0, 0, 0, 0.23, 0.045, 0.23);
      k.box(shade(c, 1.4), 0, 0.045, 0, 0.23, 0.025, 0.05);
      k.box(shade(c, 1.4), 0, 0.045, 0, 0.05, 0.025, 0.23);
      [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(function (p) { k.cyl('#d0d6dc', p[0] * 0.085, 0.045, p[1] * 0.085, 0.016, 0.02, 6); });
    },
    rotor: function (k, c) {
      k.cyl(shade(c, 0.75), 0, 0, 0, 0.05, 0.08, 8);
      k.cyl('#9aa3ab', 0, 0.08, 0, 0.018, 0.05, 6);
      for (var i = 0; i < 4; i++) {
        var a = i * HP;
        k.box(c, 0.075 * Math.cos(a), 0.045, 0.075 * Math.sin(a), 0.11, 0.018, 0.06, { c: true, ry: -a, rx: 0.4 });
      }
    },
    motor: function (k, c) {
      k.box('#3b3734', 0, 0, 0, 0.16, 0.025, 0.13);
      k.cyl(c, -0.01, 0.1, 0, 0.075, 0.18, 10, { c: true, rz: HP });
      for (var i = 0; i < 3; i++) k.cyl(shade(c, 0.75), -0.06 + i * 0.05, 0.1, 0, 0.082, 0.015, 10, { c: true, rz: HP });
      k.cyl('#a9b1b8', 0.09, 0.1, 0, 0.078, 0.02, 10, { c: true, rz: HP });
      k.cyl('#d0d5da', 0.125, 0.1, 0, 0.016, 0.06, 6, { c: true, rz: HP });
      k.box('#2b2724', -0.02, 0.17, 0, 0.06, 0.04, 0.06);
    },
    crop: function (k, c) {
      var r = rng(99);
      for (var i = 0; i < 5; i++) {
        var a = (i - 2) * 0.16, x = (i - 2) * 0.012;
        k.put(gCyl(4), '#b89a3e', x, 0.08, (i - 2) * 0.01, 0.006, 0.16, 0.006, { rz: a });
        k.put(gIco(0), r() < 0.5 ? c : shade(c, 1.1), x - Math.sin(a) * 0.17, 0.17 + Math.cos(a) * 0.02, (i - 2) * 0.012, 0.025, 0.05, 0.025, { rz: a, jit: 0.1 });
      }
      k.box('#a3473a', 0, 0.05, 0, 0.03, 0.025, 0.055);
    }
  };
  function item(id) {
    if (ICACHE[id]) return ICACHE[id];
    var it = ITEMS[id], k = new Kit();
    if (!it) throw new Error('FFModels.item: unbekannt ' + id);
    var fn = IB[id] || IB[id === 'biofuel' ? 'biofuel' : it.shape] || IB.block;
    fn(k, it.color);
    var geo = merge(k.parts.b);
    var bb = geo.boundingBox;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return (ICACHE[id] = { geo: geo, mat: imat() });
  }

  // ---------- Erz und Deko ----------
  var VAR = {};
  function variant(key, n, fn) {
    var arr = VAR[key] || (VAR[key] = []), i = Math.floor(Math.random() * n);
    if (!arr[i]) { var k = new Kit(); fn(k, rng(key.length * 1000 + i * 77 + 5)); arr[i] = k.build(); }
    return arr[i];
  }
  function objOf(parts, shadow) {
    var o;
    if (parts.length === 1) { o = mesh(parts[0].geo, parts[0].mat, shadow); }
    else { o = new T.Group(); for (var i = 0; i < parts.length; i++) o.add(mesh(parts[i].geo, parts[i].mat, shadow && parts[i].cls !== 'g')); }
    o.rotation.y = Math.floor(Math.random() * 4) * HP + (Math.random() - 0.5) * 0.3;
    return o;
  }
  var ORE_B = [null,
    function (k, r) {
      for (var i = 0; i < 5; i++) {
        var s = 0.09 + r() * 0.13;
        k.put(lumpy(10 + i, 0.5), r() < 0.3 ? '#7a3f2a' : '#a0583c', (r() - 0.5) * 0.65, s * 0.4, (r() - 0.5) * 0.65, s, s * 0.7, s * 0.9, { ry: r() * 6, jit: 0.15 });
      }
      k.put(lumpy(20, 0.4), '#8d877e', (r() - 0.5) * 0.4, 0.06, (r() - 0.5) * 0.4, 0.14, 0.1, 0.12, { jit: 0.1 });
    },
    function (k, r) {
      for (var i = 0; i < 3; i++) { var s = 0.1 + r() * 0.12; k.put(lumpy(30 + i, 0.5), '#5c6a62', (r() - 0.5) * 0.6, s * 0.4, (r() - 0.5) * 0.6, s, s * 0.7, s, { jit: 0.12 }); }
      for (i = 0; i < 6; i++) {
        var h = 0.15 + r() * 0.22, x = (r() - 0.5) * 0.6, z = (r() - 0.5) * 0.6;
        k.put(gCyl(6, 0.55), r() < 0.5 ? '#3fa88a' : '#6fd8b8', x, h / 2, z, 0.04 + r() * 0.03, h, 0.04 + r() * 0.03, { rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7 });
      }
    },
    function (k, r) {
      for (var i = 0; i < 6; i++) { var s = 0.08 + r() * 0.14; k.put(gDode(), r() < 0.5 ? '#2b2b30' : '#3c3c43', (r() - 0.5) * 0.65, s * 0.45, (r() - 0.5) * 0.65, s, s * 0.75, s, { ry: r() * 6, jit: 0.3 }); }
    },
    function (k, r) {
      for (var i = 0; i < 4; i++) {
        var w = 0.15 + r() * 0.15;
        k.put(gBox(), r() < 0.5 ? '#e0d6bc' : '#cfc4a6', (r() - 0.5) * 0.55, 0.04 + i * 0.015, (r() - 0.5) * 0.55, w, 0.07 + r() * 0.05, w * 0.8, { ry: r() * 3, rz: (r() - 0.5) * 0.3, jit: 0.06 });
      }
      k.put(lumpy(40, 0.3), '#e8e0ca', (r() - 0.5) * 0.4, 0.07, (r() - 0.5) * 0.4, 0.12, 0.09, 0.11, { jit: 0.08 });
    }
  ];
  function ore(kind) {
    kind = clamp(kind | 0, 1, 4);
    return objOf(variant('ore' + kind, 4, ORE_B[kind]), true);
  }
  var DECO = {
    tree: function (k, r) {
      var h = 0.5 + r() * 0.4;
      k.cyl('#7a5536', 0, 0, 0, 0.07, h, 5, { top: 0.7 });
      if (r() < 0.5) {
        for (var i = 0; i < 3; i++) k.put(gCone(6), i % 2 ? '#4f7f39' : '#5f9142', 0, h + 0.15 + i * 0.32, 0, 0.5 - i * 0.12, 0.6, 0.5 - i * 0.12, { jit: 0.08, ry: i });
      } else {
        k.put(gIco(0), '#6e9e3f', 0, h + 0.35, 0, 0.45, 0.42, 0.45, { jit: 0.1 });
        k.put(gIco(0), '#5f8f37', 0.2, h + 0.2, 0.12, 0.28, 0.26, 0.28, { jit: 0.1 });
        k.put(gIco(0), '#7aab48', -0.12, h + 0.6, -0.08, 0.26, 0.25, 0.26, { jit: 0.1 });
      }
    },
    rock: function (k, r) {
      var n = 1 + Math.floor(r() * 3);
      for (var i = 0; i < n; i++) { var s = 0.18 + r() * 0.25; k.put(lumpy(50 + i, 0.4), r() < 0.5 ? C.rock : '#9c958a', (r() - 0.5) * 0.5, s * 0.5, (r() - 0.5) * 0.5, s, s * 0.75, s * 0.9, { ry: r() * 6, jit: 0.1 }); }
    },
    bush: function (k, r) {
      for (var i = 0; i < 3; i++) { var s = 0.16 + r() * 0.14; k.put(gIco(0), r() < 0.5 ? '#5f9142' : '#6fa54a', (r() - 0.5) * 0.35, s * 0.8, (r() - 0.5) * 0.35, s, s * 0.85, s, { jit: 0.1 }); }
      if (r() < 0.5) for (i = 0; i < 3; i++) k.put(gIco(0), '#f0d24a', (r() - 0.5) * 0.4, 0.25 + r() * 0.1, (r() - 0.5) * 0.4, 0.03, 0.03, 0.03);
    },
    grass: function (k, r) {
      for (var i = 0; i < 7; i++) { var h = 0.12 + r() * 0.18; k.put(gCone(3), r() < 0.5 ? '#7fae4a' : '#9cc25a', (r() - 0.5) * 0.6, h / 2, (r() - 0.5) * 0.6, 0.03, h, 0.03, { rx: (r() - 0.5) * 0.4, rz: (r() - 0.5) * 0.4 }); }
    },
    reed: function (k, r) {
      for (var i = 0; i < 8; i++) {
        var h = 0.35 + r() * 0.35, x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, tx = (r() - 0.5) * 0.2, tz = (r() - 0.5) * 0.2;
        k.put(gCyl(4), '#7c9a48', x, h / 2, z, 0.012, h, 0.012, { rx: tz, rz: -tx });
        if (r() < 0.6) k.put(gCyl(6), '#6b4a2e', x + tx * h * 0.9, h * 0.92, z + tz * h * 0.9, 0.025, 0.1, 0.025, { rx: tz, rz: -tx });
      }
      for (i = 0; i < 3; i++) k.put(gCone(3), '#8fb055', (r() - 0.5) * 0.5, 0.1, (r() - 0.5) * 0.5, 0.05, 0.2, 0.05, { rz: (r() - 0.5) * 0.8 });
    },
    stalagmite: function (k, r) {
      var n = 1 + Math.floor(r() * 3);
      for (var i = 0; i < n; i++) {
        var h = 0.4 + r() * 0.9, w = 0.1 + r() * 0.1, x = i ? (r() - 0.5) * 0.5 : 0, z = i ? (r() - 0.5) * 0.5 : 0;
        k.put(gCone(6), r() < 0.5 ? '#8a7d6c' : '#9a8c78', x, h / 2, z, w * (i ? 0.7 : 1), h * (i ? 0.6 : 1), w * (i ? 0.7 : 1), { jit: 0.1, ry: r() * 3 });
        k.put(gCyl(6, 0.8), '#7a6e60', x, 0.04, z, w * 1.5, 0.08, w * 1.5, { jit: 0.1 });
      }
    },
    crystal: function (k, r) {
      k.put(lumpy(60, 0.4), '#5a524a', 0, 0.06, 0, 0.22, 0.12, 0.2, { jit: 0.12 });
      var cols = ['#7fd8ff', '#a98bff', '#8affd8'], c = cols[Math.floor(r() * 3)];
      for (var i = 0; i < 5; i++) {
        var h = 0.2 + r() * 0.35;
        k.put(gCyl(6, 0.35), i % 2 ? c : shade(c, 1.25), (r() - 0.5) * 0.25, 0.08 + h / 2, (r() - 0.5) * 0.25, 0.04 + r() * 0.03, h, 0.04 + r() * 0.03, { rx: (r() - 0.5) * 0.8, rz: (r() - 0.5) * 0.8, cls: 'g' });
      }
    },
    lamp: function (k, r) {
      k.cyl(C.dark, 0, 0, 0, 0.1, 0.06, 6);
      k.cyl(C.woodD, 0, 0.06, 0, 0.04, 1.0, 5);
      k.box(C.woodD, 0.1, 0.98, 0, 0.24, 0.04, 0.04);
      k.cyl(C.dark, 0.2, 0.86, 0, 0.05, 0.04, 6);
      k.put(gIco(0), '#ffd27a', 0.2, 0.8, 0, 0.06, 0.07, 0.06, { cls: 'g' });
      k.cyl(C.dark, 0.2, 0.92, 0, 0.07, 0.04, 6, { top: 0.4 });
    },
    cavewall: function (k, r) {
      var h = 1.6 + r() * 1.2, i;
      k.put(lumpy(72, 0.3), '#4f483f', 0, 0.25, 0, 0.62, 0.4, 0.62, { jit: 0.12 });
      for (i = 0; i < 3; i++) {
        var y = 0.45 + i * h / 3.2, s = 0.6 - i * 0.08;
        k.put(lumpy(73 + i, 0.4), r() < 0.5 ? '#5d554c' : '#675e53', (r() - 0.5) * 0.15, y + h / 7, (r() - 0.5) * 0.15, s, h / 4.2, s, { ry: r() * 6, jit: 0.12 });
      }
      k.put(lumpy(76, 0.5), '#71675b', (r() - 0.5) * 0.2, h * 0.9, (r() - 0.5) * 0.2, 0.42, 0.3, 0.42, { jit: 0.12 });
    }
  };
  function deco(kind) {
    var fn = DECO[kind];
    if (!fn) throw new Error('FFModels.deco: unbekannt ' + kind);
    var o = objOf(variant('d_' + kind, kind === 'cavewall' ? 3 : 4, fn), kind !== 'grass' && kind !== 'reed');
    if (kind === 'cavewall') o.rotation.y = Math.random() * PI * 2;
    return o;
  }

  // Felshang mit Tunnelöffnung um den lift_top (gleicher Ursprung/Drehung wie lift_top; Hang hinten bei −x)
  var CAVE = null;
  function caveEntrance() {
    if (!CAVE) {
      var k = new Kit(), r = rng(404), i;
      // Hangkörper hinter dem Aufzug: Kern + viele Felsbrocken
      k.put(gFrustum4(0.5), '#6c655c', -3.3, 0.95, 0, 2.3, 1.9, 4.0, { jit: 0.08 });
      k.box(C.hole, -2.1, 0, 0, 0.9, 1.25, 1.3);
      for (i = 0; i < 30; i++) {
        var x = -1.95 - r() * 2.6, z = (r() - 0.5) * 4.6, s = 0.42 + r() * 0.42;
        if (Math.abs(z) < 0.95 && x > -2.75) x = -2.75 - r() * 0.4;
        var y = s * 0.35 + Math.max(0, -x - 2.0) * 0.55 - Math.abs(z) * 0.12;
        k.put(lumpy(100 + (i % 8), 0.45), r() < 0.5 ? '#86807a' : '#6f685f', x, Math.max(s * 0.3, y), z, s, s * (0.7 + r() * 0.5), s, { ry: r() * 6, jit: 0.12 });
      }
      k.put(lumpy(120, 0.4), '#7d766c', -2.2, 1.55, 0.35, 0.55, 0.38, 0.5, { jit: 0.12 });
      k.put(lumpy(121, 0.4), '#86807a', -2.25, 1.6, -0.4, 0.5, 0.35, 0.5, { jit: 0.12 });
      // Seitenflanken rahmen das 3×3-Feld ein
      [-1, 1].forEach(function (sd) {
        for (i = 0; i < 3; i++) { var s = 0.36 + r() * 0.15 - i * 0.06; k.put(lumpy(110 + i, 0.5), '#7d766c', -1.6 + i * 0.55, s * 0.5, sd * (1.85 + r() * 0.15), s, s * 1.1, s * 0.8, { jit: 0.12, ry: r() * 6 }); }
      });
      // Tunnelportal: Holzrahmen + dunkle Öffnung
      k.box(C.hole, -1.72, 0, 0, 0.1, 1.25, 1.3);
      k.box(C.woodD, -1.6, 0, 0.72, 0.18, 1.35, 0.18); k.box(C.woodD, -1.6, 0, -0.72, 0.18, 1.35, 0.18);
      k.box(C.wood, -1.6, 1.3, 0, 0.22, 0.2, 1.75);
      for (i = 0; i < 5; i++) k.box(i % 2 ? C.hazK : C.hazY, -1.48, 1.33, -0.7 + i * 0.35, 0.02, 0.14, 0.35);
      // Grasbüschel oben auf dem Hang
      for (i = 0; i < 10; i++) { var gx = -2.8 - r() * 1.6; k.put(gIco(0), r() < 0.5 ? C.leaf : C.leafD, gx, 0.6 + (-gx - 2.0) * 0.62, (r() - 0.5) * 3.0, 0.24, 0.16, 0.24, { jit: 0.1 }); }
      CAVE = k.build();
    }
    var g = new T.Group();
    inst(CAVE, g);
    g.name = 'caveEntrance';
    return g;
  }

  var GH = {};
  function ghost(ok) {
    var key = ok ? 'ok' : 'no';
    return GH[key] || (GH[key] = new T.MeshStandardMaterial({ color: ok ? '#4fe07c' : '#ff4a3d', emissive: new T.Color(ok ? '#1d7a3a' : '#8a1a12'), transparent: true, opacity: 0.45, depthWrite: false, flatShading: true }));
  }

  // Anschlusspunkte für Stromleitungen (lokal bei r = 0)
  var WIRE = { pole: [0, 2.0, 0], plant: [-0.95, 0.95, 1.05], hq: [1.1, 2.95, -1.1], lift_top: [-0.25, 2.6, 0], lift_down: [0, 3.7, 0] };

  window.FFModels = {
    make: make, belt: belt, tick: tick, item: item, ore: ore, deco: deco, ghost: ghost,
    caveEntrance: caveEntrance, ICON: ICON, ITEMS: ITEMS, WIRE: WIRE, SPEED: SPEED
  };
})();
