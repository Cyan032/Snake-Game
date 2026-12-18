/* Factory Flow – 3D-Modelle (FFModels). Klassisches Skript, braucht global THREE r128.
   Stil: Industrie (Stahl, Gussgrau, Beton, Warnstreifen, Nieten, Schrauben). Farben sind sRGB-Werte
   und werden für renderer.outputEncoding = sRGBEncoding in linear umgerechnet.
   Statische Teile je Gebäudetyp werden je Material-Klasse zu einer Geometrie zusammengeführt (geteilt),
   bewegte Teile sind eigene, ebenfalls zusammengeführte Meshes. */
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
    ['biofuel', 'Bio-Brikett', '#7a9a3a', 6, 'block'],
    ['plastic', 'Kunststoff', '#e8e4d8', 10, 'plate'],
    ['rubber', 'Gummi', '#3b3b3b', 8, 'block'],
    ['fuel', 'Treibstoff', '#c23b22', 12, 'canister'],
    ['circuit', 'Platine', '#2f7d4a', 90, 'circuit'],
    ['water', 'Wasser', '#3a8fd6', 0, 'fluid', true],
    ['oil', 'Rohöl', '#2a2320', 0, 'fluid', true]
  ].forEach(function (a) { ITEMS[a[0]] = { id: a[0], name: a[1], color: a[2], price: a[3], shape: a[4] }; if (a[5]) ITEMS[a[0]].fluid = true; });
  var ORE_ID = [null, 'ore_iron', 'ore_copper', 'coal', 'limestone'];

  // Grundflächen und Ports (lokal bei r = 0) laut Vertrag
  var DEF = {
    splitter: { len: 1, wid: 1, ins: [[0, 0, 2]], outs: [[0, 0, 0], [0, 0, 3], [0, 0, 1]] },
    merger: { len: 1, wid: 1, ins: [[0, 0, 2], [0, 0, 3], [0, 0, 1]], outs: [[0, 0, 0]] },
    storage: { len: 2, wid: 3, ins: [[0, 1, 2]], outs: [[1, 1, 0]] },
    drill1: { len: 1, wid: 1, ins: [], outs: [[0, 0, 0]] },
    drill2: { len: 2, wid: 2, ins: [], outs: [[1, 0, 0]] },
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
    lift_down: { len: 3, wid: 3, ins: [[0, 1, 2], [1, 0, 3], [1, 2, 1], [2, 1, 0]], outs: [] },
    // Nachtrag 3: Flüssigkeiten (fins/fouts), Filter, Aufträge
    water_pump: { len: 2, wid: 2, ins: [], outs: [], fins: [], fouts: [[1, 0, 0]] },
    oil_pump: { len: 2, wid: 2, ins: [], outs: [], fins: [], fouts: [[1, 0, 0]] },
    tank: { len: 2, wid: 2, ins: [], outs: [], fins: [[0, 0, 2], [0, 1, 2], [1, 0, 0], [1, 1, 0], [0, 0, 3], [1, 0, 3], [0, 1, 1], [1, 1, 1]], fouts: [[0, 0, 2], [0, 1, 2], [1, 0, 0], [1, 1, 0], [0, 0, 3], [1, 0, 3], [0, 1, 1], [1, 1, 1]] },
    refinery: { len: 3, wid: 3, ins: [], outs: [[2, 1, 0]], fins: [[0, 1, 2]], fouts: [] },
    mixer: { len: 3, wid: 3, ins: [[0, 1, 2]], outs: [[2, 1, 0]], fins: [[1, 0, 3]], fouts: [] },
    filter: { len: 1, wid: 1, ins: [[0, 0, 2]], outs: [[0, 0, 0], [0, 0, 3], [0, 0, 1]] },
    dock_truck: { len: 3, wid: 3, ins: [[1, 0, 3], [1, 2, 1], [2, 1, 0]], outs: [] },
    dock_ship: { len: 3, wid: 5, ins: [[0, 0, 2], [0, 2, 2], [0, 4, 2], [0, 0, 3], [0, 4, 1]], outs: [] }
  };
  // Neue Typen: Ports bevorzugt aus FFSim.BUILD (falls geladen), sonst DEF
  var NEWT = { water_pump: 1, oil_pump: 1, tank: 1, refinery: 1, mixer: 1, filter: 1, dock_truck: 1, dock_ship: 1 };
  function pdef(type) {
    var d = DEF[type], S = NEWT[type] && window.FFSim && window.FFSim.BUILD && window.FFSim.BUILD[type];
    if (!S) return d;
    var fio = Array.isArray(S.fios) ? S.fios : (Array.isArray(S.fio) ? S.fio : []);
    return { len: S.len || d.len, wid: S.wid || d.wid, ins: S.ins || [], outs: S.outs || [], fins: (S.fins || []).concat(fio), fouts: (S.fouts || []).concat(fio) };
  }

  // Menü-Farben (Akzent); im Modell nur klein (Schild, Streifen)
  var ICON = {
    belt1: '#e0b020', belt2: '#2f74c0', belt3: '#c23a2e',
    splitter: '#e8c33a', merger: '#e89a3a', storage: '#b07f4c',
    drill1: '#e2892f', drill2: '#e2892f', drill: '#e2892f',
    smelter: '#d4563a', press: '#3f7fbf', assembler: '#8a5cc7',
    plant: '#e3b341', pole: '#d9b45a', hq: '#2f9e8f', sell: '#3fae4f',
    farm: '#8bb33a', lift_top: '#c98b3a', lift_down: '#c98b3a',
    water_pump: '#3a8fd6', oil_pump: '#8a6a4a', pipe: '#8b939a', tank: '#6f8fa8', refinery: '#c2562e',
    mixer: '#9a8f7a', filter: '#4fb0b8', dock_truck: '#d08a2a', dock_ship: '#2f6fa0'
  };

  // Palette (sRGB)
  var C = {
    conc: '#a7a49c', concD: '#8a877f', concL: '#bdbab2',
    steel: '#a9afb4', steelL: '#cdd2d6', steelD: '#6d7379', chrome: '#dfe3e6',
    cast: '#686d73', castD: '#4b5055', castL: '#83898f', dark: '#2a2c2e', hole: '#0e0f10',
    paint: '#9aa0a5', paintL: '#bfc3c6', paintD: '#62686e',
    rust: '#8a5a3c', rustD: '#5e3e2b', rubber: '#262728',
    hazY: '#e2ae1c', hazK: '#1d1d1d', rail: '#d8a51e',
    glass: '#46606b', glassL: '#7fa3b0', win: '#f3d9a0',
    lampA: '#ffb02e', lampG: '#4fe07a', lampR: '#ff3b2e', lampW: '#fff2cc', screen: '#7fe0c8',
    inA: '#3f93dc', outA: '#f29b1a',
    ceramic: '#d8d3c6', brick: '#8e4f3a', coal: '#26262a', wood: '#8a6a48', woodD: '#5f4630',
    rock: '#837d74', rockD: '#635d55', leaf: '#5d8a3c', leafD: '#476d2e', soil: '#6b4f35', soilD: '#4f3a27',
    olive: '#5b6440', oliveD: '#3e4530'
  };

  // ---------- Hilfen ----------
  var _wh = new T.Color('#ffffff');
  function shade(hex, f) { var c = new T.Color(hex); if (f <= 1) c.multiplyScalar(f); else c.lerp(_wh, f - 1); return '#' + c.getHexString(); }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var _lin = {};
  function lin(hex) { return _lin[hex] || (_lin[hex] = new T.Color(hex).convertSRGBToLinear()); }

  // ---------- Geometrie-Cache ----------
  var GC = {};
  function G(key, fn) { return GC[key] || (GC[key] = fn()); }
  function gBox() { return G('box', function () { return new T.BoxGeometry(1, 1, 1); }); }
  function gCyl(seg, top, open) { if (top == null) top = 1; return G('cyl' + seg + '_' + top + (open ? 'o' : ''), function () { return new T.CylinderGeometry(top, 1, 1, seg, 1, !!open); }); }
  function gCone(seg) { return G('cone' + seg, function () { return new T.ConeGeometry(1, 1, seg); }); }
  function gIco(d) { return G('ico' + d, function () { return flat(new T.IcosahedronGeometry(1, d)); }); }
  function gOcta() { return G('octa', function () { return flat(new T.OctahedronGeometry(1, 0)); }); }
  function gDode() { return G('dode', function () { return flat(new T.DodecahedronGeometry(1, 0)); }); }
  function gTorus(tube, rs, ts, arc) { return G('tor' + tube + '_' + rs + '_' + ts + '_' + (arc || 0), function () { return new T.TorusGeometry(1, tube, rs, ts, arc || PI * 2); }); }
  function gSphere(w, h) { return G('sph' + w + '_' + h, function () { return new T.SphereGeometry(1, w, h); }); }
  function gHalfCyl(seg) { return G('hcyl' + seg, function () { return new T.CylinderGeometry(1, 1, 1, seg, 1, false, HP, PI); }); }
  function gFrustum4(top) { return G('fr4' + top, function () { return flat(new T.CylinderGeometry(top, 1, 1, 4).rotateY(PI / 4)); }); }
  // Niete: flache Kuppel ohne Boden; Schraube: Sechskant ohne Boden (Basis bei y = 0)
  function gRivet() { return G('rivet', function () { return new T.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0); }); }
  function gHex() { return G('hex', function () { return flat(new T.CylinderGeometry(1, 1, 1, 6, 1, false).translate(0, 0.5, 0)); }); }
  function flat(g) { var n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }
  function gRBox(w, d, r) {
    var key = 'rb' + w.toFixed(3) + '_' + d.toFixed(3) + '_' + r.toFixed(3);
    return G(key, function () {
      var s = new T.Shape(), x = -w / 2, y = -d / 2;
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.lineTo(x + w, y + r);
      s.lineTo(x + w, y + d - r); s.lineTo(x + w - r, y + d);
      s.lineTo(x + r, y + d); s.lineTo(x, y + d - r);
      s.lineTo(x, y + r); s.lineTo(x + r, y);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      g.rotateX(-HP); g.translate(0, -0.5, 0);
      return flat(g);
    });
  }
  function gArrow() {
    return G('arrow', function () {
      var s = new T.Shape();
      s.moveTo(-0.5, -0.16); s.lineTo(0.04, -0.16); s.lineTo(0.04, -0.46); s.lineTo(0.5, 0);
      s.lineTo(0.04, 0.46); s.lineTo(0.04, 0.16); s.lineTo(-0.5, 0.16); s.lineTo(-0.5, -0.16);
      var g = new T.ShapeGeometry(s); g.rotateX(-HP);
      return g;
    });
  }
  function gWedge() {
    return G('wedge', function () {
      var s = new T.Shape(); s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0, 0.5); s.lineTo(-0.5, -0.5);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return flat(g);
    });
  }
  function lumpy(seed, amt) {
    return G('lump' + seed + '_' + amt, function () {
      var g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position, r = rng(seed), map = {};
      for (var i = 0; i < p.count; i++) {
        var key = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3);
        var f = map[key] || (map[key] = 1 + (r() - 0.5) * amt);
        p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
      }
      return flat(g);
    });
  }

  // ---------- Texturen (Leinwand, einmalig) ----------
  var TEX = {};
  function canvasTex(key, w, h, draw, rep) {
    if (TEX[key]) return TEX[key];
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var t = new T.CanvasTexture(cv);
    t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (rep !== false) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    return (TEX[key] = t);
  }
  function noise(x, w, h, a, b, n, sz, seed) {
    var r = rng(seed);
    for (var i = 0; i < n; i++) {
      var v = Math.round(a + (b - a) * r());
      x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.25 + r() * 0.35) + ')';
      var s = 1 + r() * sz; x.fillRect(r() * w, r() * h, s, s);
    }
  }
  // Blechfelder mit Fugen und Nietpunkten (eine Kachel = 0.5 Felder)
  function texPanel() {
    return canvasTex('panel', 256, 256, function (x, w, h) {
      x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h);
      noise(x, w, h, 200, 245, 1800, 3, 7);
      var r = rng(9), i;
      for (i = 0; i < 14; i++) { x.fillStyle = 'rgba(90,80,70,' + (0.04 + r() * 0.06) + ')'; x.fillRect(r() * w, r() * h * 0.6, 2 + r() * 5, 30 + r() * 90); }
      x.fillStyle = 'rgba(40,40,40,0.75)'; x.fillRect(0, 0, w, 3); x.fillRect(0, 0, 3, h);
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(0, 3, w, 2); x.fillRect(3, 0, 2, h);
      x.fillStyle = 'rgba(40,40,40,0.35)'; x.fillRect(0, h / 2, w, 2);
      for (i = 0; i < 8; i++) {
        [[i * 32 + 16, 12], [12, i * 32 + 16], [i * 32 + 16, h / 2 + 9]].forEach(function (p) {
          x.fillStyle = 'rgba(50,50,50,0.6)'; x.beginPath(); x.arc(p[0] + 1, p[1] + 1, 3.6, 0, PI * 2); x.fill();
          x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(p[0] - 0.6, p[1] - 0.6, 2.4, 0, PI * 2); x.fill();
        });
      }
    });
  }
  function texBrush() {
    return canvasTex('brush', 128, 128, function (x, w, h) {
      x.fillStyle = '#eaeaea'; x.fillRect(0, 0, w, h);
      var r = rng(21);
      for (var i = 0; i < 260; i++) { var v = Math.round(200 + r() * 55); x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)'; x.fillRect(0, r() * h, w, 1); }
      noise(x, w, h, 170, 250, 200, 2, 22);
    });
  }
  function texConc() {
    return canvasTex('conc', 256, 256, function (x, w, h) {
      x.fillStyle = '#dedcd6'; x.fillRect(0, 0, w, h);
      var r = rng(33), i;
      for (i = 0; i < 60; i++) { var v = Math.round(170 + r() * 80); x.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 4) + ',0.18)'; x.beginPath(); x.arc(r() * w, r() * h, 8 + r() * 30, 0, PI * 2); x.fill(); }
      noise(x, w, h, 120, 250, 3000, 2, 34);
      x.fillStyle = 'rgba(60,60,60,0.45)'; x.fillRect(0, 0, w, 2); x.fillRect(0, 0, 2, h);
      for (i = 0; i < 4; i++) { x.fillStyle = 'rgba(80,80,80,0.35)'; x.beginPath(); x.arc(64 + (i % 2) * 128, 64 + (i >> 1) * 128, 3, 0, PI * 2); x.fill(); }
    });
  }
  // Gelb-Schwarz diagonal (eine Kachel = 0.4 Felder, 4 Streifen)
  function texHaz() {
    return canvasTex('haz', 128, 128, function (x, w, h) {
      x.fillStyle = '#e2ae1c'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1d1d1d';
      for (var k = -2; k < 4; k++) {
        x.beginPath(); var o = k * 64;
        x.moveTo(o, 0); x.lineTo(o + 32, 0); x.lineTo(o + 32 + h, h); x.lineTo(o + h, h); x.closePath(); x.fill();
      }
      noise(x, w, h, 60, 230, 500, 2, 45);
      var r = rng(46);
      for (var i = 0; i < 10; i++) { x.fillStyle = 'rgba(120,110,90,0.35)'; x.fillRect(r() * w, r() * h, 3 + r() * 10, 1 + r() * 2); }
    });
  }

  // ---------- Bausatz: sammelt Teile und fasst sie je Material-Klasse zusammen ----------
  // Klassen: p = Blech/Lack (Textur), m = Metall, c = Beton, b = matt, hz = Warnstreifen, g = leuchtend
  var _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  var AX = { '+x': [0, 0, -HP], '-x': [0, 0, HP], '+y': [0, 0, 0], '-y': [PI, 0, 0], '+z': [HP, 0, 0], '-z': [-HP, 0, 0] };
  function Kit(def) { this.parts = {}; this.base = new T.Matrix4(); this.def = def; }
  Kit.prototype.at = function (x, z, ry, y, s) {
    this.base = new T.Matrix4().makeRotationY(ry || 0);
    if (s) this.base.scale(_s.set(s, s, s));
    this.base.setPosition(x, y || 0, z);
    return this;
  };
  Kit.prototype.reset = function () { this.base = new T.Matrix4(); return this; };
  Kit.prototype.put = function (geo, col, px, py, pz, sx, sy, sz, o) {
    o = o || {};
    var q = o.q || (o.ax ? _q.setFromEuler(_e.set(AX[o.ax][0], AX[o.ax][1], AX[o.ax][2])) : _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)));
    var m = new T.Matrix4().compose(_v.set(px, py, pz), q, _s.set(sx, sy, sz)).premultiply(this.base);
    var cls = o.cls || this.def || 'p';
    (this.parts[cls] || (this.parts[cls] = [])).push({ geo: geo, m: m, col: col, jit: o.jit || 0, fc: o.fc });
    return this;
  };
  Kit.prototype.box = function (col, x, y, z, w, h, d, o) { return this.put(gBox(), col, x, (o && o.c) ? y : y + h / 2, z, w, h, d, o); };
  Kit.prototype.cyl = function (col, x, y, z, r, h, seg, o) { return this.put(gCyl(seg || 12, o && o.top != null ? o.top : 1, o && o.open), col, x, (o && o.c) ? y : y + h / 2, z, r, h, r, o); };
  // liegender Zylinder entlang x bzw. z (mittig)
  Kit.prototype.cylX = function (col, x, y, z, r, len, seg, o) { return this.put(gCyl(seg || 12, o && o.top != null ? o.top : 1), col, x, y, z, r, len, r, Object.assign({ rz: HP }, o || {})); };
  Kit.prototype.cylZ = function (col, x, y, z, r, len, seg, o) { return this.put(gCyl(seg || 12, o && o.top != null ? o.top : 1), col, x, y, z, r, len, r, Object.assign({ rx: HP }, o || {})); };
  Kit.prototype.rbox = function (col, x, y, z, w, h, d, r, o) { return this.put(gRBox(w, d, r), col, x, (o && o.c) ? y : y + h / 2, z, 1, h, 1, o); };
  Kit.prototype.haz = function (x, y, z, w, h, d, o) { return this.box('#ffffff', x, y, z, w, h, d, Object.assign({ cls: 'hz' }, o || {})); };
  Kit.prototype.beam = function (col, a, b, t, o) {
    var d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    var q = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
    var oo = Object.assign({}, o || {}, { q: q });
    return this.put(oo.round ? gCyl(oo.seg || 8) : gBox(), col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, t, L, oo.tz || t, oo);
  };
  Kit.prototype.pipe = function (col, pts, r, o) {
    o = Object.assign({ round: true, cls: 'm', seg: 8 }, o || {});
    for (var i = 0; i < pts.length - 1; i++) this.beam(col, pts[i], pts[i + 1], r * 2, o);
    for (i = 1; i < pts.length - 1; i++) this.put(gSphere(8, 6), col, pts[i][0], pts[i][1], pts[i][2], r, r, r, { cls: o.cls });
    return this;
  };
  // Rohr mit echtem Radius r (Kugel-Gelenke gleich dick)
  Kit.prototype.tube = function (col, pts, r, o) {
    o = Object.assign({ round: true, cls: 'm', seg: 12 }, o || {});
    for (var i = 0; i < pts.length - 1; i++) this.beam(col, pts[i], pts[i + 1], r, o);
    for (i = 1; i < pts.length - 1; i++) this.put(gSphere(10, 6), col, pts[i][0], pts[i][1], pts[i][2], r, r, r, { cls: o.cls });
    return this;
  };
  // Flansch: Ring mit Schrauben, Achse ax
  Kit.prototype.flange = function (col, x, y, z, r, ax, n) {
    this.put(gCyl(14), col, x, y, z, r, 0.03, r, { ax: ax, cls: 'm' });
    var a = AX[ax], q = new T.Quaternion().setFromEuler(new T.Euler(a[0], a[1], a[2])), v = new T.Vector3();
    n = n || 6;
    for (var i = 0; i < n; i++) {
      var t = i / n * PI * 2; v.set(Math.cos(t) * r * 0.78, 0.015, Math.sin(t) * r * 0.78).applyQuaternion(q);
      this.put(gHex(), C.steelD, x + v.x, y + v.y, z + v.z, 0.014, 0.012, 0.014, { ax: ax, cls: 'm' });
    }
    return this;
  };
  // Nietreihe von a nach b auf einer Fläche mit Normale ax
  Kit.prototype.rivets = function (a, b, n, ax, col, s) {
    s = s || 0.018;
    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0.5 : i / (n - 1);
      this.put(gRivet(), col || C.steelL, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, s, s * 0.6, s, { ax: ax, cls: 'm' });
    }
    return this;
  };
  Kit.prototype.bolt = function (x, y, z, ax, s, col) {
    s = s || 0.025;
    this.put(gCyl(10), C.steelD, x, y, z, s * 1.35, 0.006, s * 1.35, { ax: ax, cls: 'm' });
    var a = AX[ax], v = new T.Vector3(0, 0.006, 0).applyEuler(new T.Euler(a[0], a[1], a[2]));
    return this.put(gHex(), col || C.steelL, x + v.x, y + v.y, z + v.z, s, s * 0.7, s, { ax: ax, cls: 'm' });
  };
  // Lüftungsgitter auf einer senkrechten Fläche: ax '+x' | '-x' | '+z' | '-z'
  Kit.prototype.grille = function (x, y, z, w, h, ax, n) {
    var alongZ = ax === '+x' || ax === '-x', sg = ax.charAt(0) === '+' ? 1 : -1, i;
    n = n || Math.max(3, Math.round(h / 0.05));
    if (alongZ) {
      this.box(C.dark, x, y, z, 0.01, h, w, { cls: 'b' });
      this.box(C.castD, x + sg * 0.012, y - 0.01, z, 0.02, 0.02, w + 0.04, { cls: 'm' });
      this.box(C.castD, x + sg * 0.012, y + h - 0.01, z, 0.02, 0.02, w + 0.04, { cls: 'm' });
      for (i = 0; i < n; i++) this.box(C.paintD, x + sg * 0.012, y + (i + 0.5) * h / n, z, 0.012, 0.012, w, { c: true, rz: sg * 0.6, cls: 'm' });
    } else {
      this.box(C.dark, x, y, z, w, h, 0.01, { cls: 'b' });
      this.box(C.castD, x, y - 0.01, z + sg * 0.012, w + 0.04, 0.02, 0.02, { cls: 'm' });
      this.box(C.castD, x, y + h - 0.01, z + sg * 0.012, w + 0.04, 0.02, 0.02, { cls: 'm' });
      for (i = 0; i < n; i++) this.box(C.paintD, x, y + (i + 0.5) * h / n, z + sg * 0.012, w, 0.012, 0.012, { c: true, rx: -sg * 0.6, cls: 'm' });
    }
    return this;
  };
  // Geländer entlang Punktliste (auf Höhe y), gelb lackiert
  Kit.prototype.railing = function (pts, y, h, col) {
    h = h || 0.32; col = col || C.rail;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      this.box(col, p[0], y, p[1], 0.025, h, 0.025, { cls: 'p' });
      if (i < pts.length - 1) {
        var q = pts[i + 1];
        this.beam(col, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.022, { round: true, seg: 6, cls: 'p' });
        this.beam(col, [p[0], y + h * 0.5, p[1]], [q[0], y + h * 0.5, q[1]], 0.016, { round: true, seg: 5, cls: 'p' });
      }
    }
    return this;
  };
  Kit.prototype.ladder = function (x, z, y0, y1, ax, w) {
    w = w || 0.16;
    var alongZ = ax === '+x' || ax === '-x';
    for (var s = -1; s <= 1; s += 2) {
      if (alongZ) this.box(C.steelD, x, y0, z + s * w / 2, 0.018, y1 - y0, 0.018, { cls: 'm' });
      else this.box(C.steelD, x + s * w / 2, y0, z, 0.018, y1 - y0, 0.018, { cls: 'm' });
    }
    for (var y = y0 + 0.08; y < y1; y += 0.09) {
      if (alongZ) this.box(C.steel, x, y, z, 0.012, 0.012, w, { cls: 'm' }); else this.box(C.steel, x, y, z, w, 0.012, 0.012, { cls: 'm' });
    }
    return this;
  };
  // remap fasst Klassen zusammen (z. B. { m: 'p', b: 'p' } für bewegte Teile → weniger Meshes)
  Kit.prototype.build = function (remap) {
    var out = [], grp = {}, cls;
    for (cls in this.parts) { var to = (remap && remap[cls]) || cls; grp[to] = (grp[to] || []).concat(this.parts[cls]); }
    for (cls in grp) out.push({ geo: merge(grp[cls], cls), mat: mat(cls), cls: cls });
    return out;
  };

  // Zusammenführen: Positionen/Normalen transformieren, Vertex-Farben (linear), UV per Box-Projektion
  var UVS = { p: 2, m: 1.5, c: 0.9, hz: 2.5 };
  var _jr = rng(12345), _n = new T.Vector3(), _nm = new T.Matrix3();
  function merge(list, cls) {
    var pos = [], nor = [], col = [], uv = [], v = new T.Vector3(), us = UVS[cls];
    for (var i = 0; i < list.length; i++) {
      var it = list[i], g = it.geo, pa = g.attributes.position, na = g.attributes.normal, idx = g.index, cnt = idx ? idx.count : pa.count;
      var flip = it.m.determinant() < 0, base = lin(it.col);
      _nm.getNormalMatrix(it.m);
      for (var j = 0; j < cnt; j += 3) {
        var c = it.fc ? lin(it.fc(j / 3)) : base, f = it.jit ? 1 + (_jr() * 2 - 1) * it.jit : 1;
        for (var t = 0; t < 3; t++) {
          var tt = flip ? (t === 0 ? 0 : 3 - t) : t, k = idx ? idx.getX(j + tt) : j + tt;
          v.fromBufferAttribute(pa, k).applyMatrix4(it.m);
          _n.fromBufferAttribute(na, k).applyMatrix3(_nm).normalize();
          pos.push(v.x, v.y, v.z); nor.push(_n.x, _n.y, _n.z); col.push(c.r * f, c.g * f, c.b * f);
          if (us) {
            var ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
            if (ay >= ax && ay >= az) uv.push(v.x * us, v.z * us);
            else if (ax >= az) uv.push(v.z * us, v.y * us);
            else uv.push(v.x * us, v.y * us);
          }
        }
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    if (us) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    return geo;
  }

  var MAT = {};
  function mat(cls) {
    if (MAT[cls]) return MAT[cls];
    var m;
    if (cls === 'g') m = new T.MeshBasicMaterial({ vertexColors: true });
    else if (cls === 'm') m = new T.MeshStandardMaterial({ vertexColors: true, map: texBrush(), roughness: 0.45, metalness: 0.25 });
    else if (cls === 'p') m = new T.MeshStandardMaterial({ vertexColors: true, map: texPanel(), roughness: 0.72, metalness: 0.1 });
    else if (cls === 'c') m = new T.MeshStandardMaterial({ vertexColors: true, map: texConc(), roughness: 0.95, metalness: 0 });
    else if (cls === 'hz') m = new T.MeshStandardMaterial({ vertexColors: true, map: texHaz(), roughness: 0.6, metalness: 0.1 });
    else m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 });
    return (MAT[cls] = m);
  }
  // leuchtende Teile: Material in 9 Stufen geteilt statt pro Gebäude
  var GLOW = {};
  function glowMat(hex, lv) {
    var l = Math.round(clamp(lv, 0, 1) * 8), key = hex + l;
    if (GLOW[key]) return GLOW[key];
    var c = lin(hex);
    return (GLOW[key] = new T.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.25 + l * 0.04), emissive: c.clone(), emissiveIntensity: l / 8, roughness: 0.5 }));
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
      if (st) k = st.on ? (st.sat == null ? 1 : clamp(st.sat, 0, 1)) : 0;
      s.spd += (k - s.spd) * Math.min(1, dt * 3);
      if (s.spd < 0.002 && k === 0) s.spd = 0;
      s.t += dt * s.spd;
      return s.spd;
    };
    return s;
  }
  function smooth(f) { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }

  // ---------- gemeinsame Bauteile ----------
  function foundation(k, L, W, col) {
    k.rbox(col || C.conc, 0, 0, 0, L - 0.05, 0.08, W - 0.05, 0.07, { cls: 'c' });
    var x = L / 2 - 0.13, z = W / 2 - 0.13;
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (p) { k.bolt(p[0] * x, 0.08, p[1] * z, '+y', 0.022); });
  }
  function portPos(d, p) {
    var cx = -d.len / 2 + p[0] + 0.5, cz = -d.wid / 2 + p[1] + 0.5, v = DIR[p[2]];
    return { x: cx + v[0] * 0.5, z: cz + v[1] * 0.5, ry: -p[2] * HP };
  }
  // Anschluss: Stahlgehäuse an der Kante (lokal x ≤ 0 nach innen), dunkle Öffnung, Pfeil oben.
  // Ausgang mit Warnstreifen-Rahmen und orangem Pfeil, Eingang mit Gussrahmen und blauem Pfeil.
  function dock(k, d, p, kind, depth, s) {
    var pp = portPos(d, p), out = kind === 'out', w = 0.74;
    s = s || 1;
    k.at(pp.x, pp.z, pp.ry, 0, s);
    var D = depth / s;
    k.box(C.paint, -D / 2 - 0.03, 0.06, 0, D - 0.06, 0.48, w - 0.04, { cls: 'p' });
    k.box(C.castD, -D / 2 - 0.03, 0.54, 0, D - 0.02, 0.035, w, { cls: 'p' });
    if (out) {
      k.haz(-0.045, 0.06, 0.33, 0.05, 0.48, 0.09); k.haz(-0.045, 0.06, -0.33, 0.05, 0.48, 0.09);
      k.haz(-0.045, 0.46, 0, 0.05, 0.1, 0.57);
    } else {
      k.box(C.castL, -0.045, 0.06, 0.33, 0.05, 0.48, 0.09, { cls: 'p' }); k.box(C.castL, -0.045, 0.06, -0.33, 0.05, 0.48, 0.09, { cls: 'p' });
      k.box(C.castL, -0.045, 0.46, 0, 0.05, 0.1, 0.57, { cls: 'p' });
    }
    k.box(C.hole, -0.05, 0.1, 0, 0.03, 0.36, 0.57, { cls: 'b' });
    k.cylZ(C.steel, -0.07, 0.19, 0, 0.03, 0.56, 10, { cls: 'm' });
    k.box(C.steelD, -0.12, 0.06, 0, 0.1, 0.1, 0.6, { cls: 'm' });
    [[0.33, 0.12], [0.33, 0.5], [-0.33, 0.12], [-0.33, 0.5]].forEach(function (q) { k.bolt(-0.018, q[1], q[0], '+x', 0.016); });
    k.rivets([-D + 0.06, 0.4, w / 2 - 0.02], [-0.12, 0.4, w / 2 - 0.02], Math.max(2, Math.round(D / 0.12)), '+z');
    k.rivets([-D + 0.06, 0.4, -w / 2 + 0.02], [-0.12, 0.4, -w / 2 + 0.02], Math.max(2, Math.round(D / 0.12)), '-z');
    var al = Math.min(0.42, D * 0.8);
    k.box(C.dark, -D / 2 - 0.02, 0.575, 0, al + 0.06, 0.006, 0.4, { cls: 'b' });
    k.put(gArrow(), out ? C.outA : C.inA, -D / 2 - 0.02, 0.583, 0, al, 1, al * 0.75, { ry: out ? 0 : PI, cls: 'b' });
    k.reset();
  }
  function docks(k, type, depth, s, fdepth) {
    var d = pdef(type), seen = {}, order = [];
    (d.ins || []).forEach(function (p) { dock(k, d, p, 'in', depth, s); });
    (d.outs || []).forEach(function (p) { dock(k, d, p, 'out', depth, s); });
    (d.fouts || []).forEach(function (p) { var q = p.join(','); if (!seen[q]) order.push(q); seen[q] = 'fout'; });
    (d.fins || []).forEach(function (p) { var q = p.join(','); if (!seen[q]) { order.push(q); seen[q] = 'fin'; } else if (seen[q] === 'fout') seen[q] = 'fio'; });
    order.forEach(function (q) { fport(k, d, q.split(',').map(Number), seen[q], fdepth || depth); });
  }
  // ---------- Flüssigkeiten: Rohrmaße, Flansch-Anschlüsse ----------
  var PY = 0.45, PR = 0.1, PFR = 0.165, PCOL = '#a4acb3', PCOLD = '#646a70';
  var FLUID = { water: '#3a8fd6', oil: '#2a2320' };
  // Rohrstütze: Betonsockel, Stahlstiel, Sattel und Schelle (Rohr entlang lokal x bzw. z)
  function pipeSupport(k, x, z, alongZ, one) {
    var cc = one ? 'm' : 'c';
    k.box(C.concD, x, 0, z, 0.2, 0.06, 0.2, { cls: cc });
    k.box(C.castD, x, 0.06, z, 0.045, PY - PR - 0.09, 0.045, { cls: 'm' });
    k.box(C.castD, x, PY - PR - 0.035, z, alongZ ? 0.26 : 0.06, 0.03, alongZ ? 0.06 : 0.26, { cls: 'm' });
    k.put(gTorus(0.12, 4, 12, PI), C.castD, x, PY, z, PR + 0.012, PR + 0.012, PR + 0.012, { ry: alongZ ? 0 : HP, cls: 'm' });
    if (alongZ) { k.bolt(x - 0.115, PY - PR - 0.005, z, '+y', 0.011); k.bolt(x + 0.115, PY - PR - 0.005, z, '+y', 0.011); }
    else { k.bolt(x, PY - PR - 0.005, z - 0.115, '+y', 0.011); k.bolt(x, PY - PR - 0.005, z + 0.115, '+y', 0.011); }
  }
  // Flüssigkeits-Anschluss: Rohrstutzen bis zur Kante, Flansch mit Schrauben, Farbring (blau = rein, orange = raus)
  function fport(k, d, p, kind, depth) {
    var pp = portPos(d, p), x0 = -depth, x1 = -0.03;
    k.at(pp.x, pp.z, pp.ry);
    k.cylX(PCOL, (x0 + x1) / 2, PY, 0, PR, x1 - x0, 14, { cls: 'm' });
    k.flange(PCOLD, -0.016, PY, 0, PFR, '+x', 6);
    if (kind === 'fio') { k.cylX(C.inA, -0.09, PY, 0, PR + 0.006, 0.035, 14, { cls: 'b' }); k.cylX(C.outA, -0.13, PY, 0, PR + 0.006, 0.035, 14, { cls: 'b' }); }
    else k.cylX(kind === 'fin' ? C.inA : C.outA, -0.1, PY, 0, PR + 0.006, 0.05, 14, { cls: 'b' });
    if (depth > 0.28) pipeSupport(k, -depth * 0.6, 0, false);
    k.reset();
  }
  // kleines Akzent-Schild (einzige bunte Fläche), Fläche zeigt nach ax
  function sign(k, acc, x, y, z, w, h, ax) {
    var alongZ = ax === '+x' || ax === '-x', sg = ax.charAt(0) === '+' ? 1 : -1;
    if (alongZ) {
      k.box(C.castD, x, y, z, 0.012, h + 0.03, w + 0.03, { cls: 'p' });
      k.box(acc, x + sg * 0.008, y + 0.015, z, 0.006, h, w, { cls: 'b' });
      k.box('#f0ede4', x + sg * 0.012, y + h * 0.62, z, 0.004, h * 0.12, w * 0.7, { cls: 'b' });
    } else {
      k.box(C.castD, x, y, z, w + 0.03, h + 0.03, 0.012, { cls: 'p' });
      k.box(acc, x, y + 0.015, z + sg * 0.008, w, h, 0.006, { cls: 'b' });
      k.box('#f0ede4', x, y + h * 0.62, z + sg * 0.012, w * 0.7, h * 0.12, 0.004, { cls: 'b' });
    }
  }
  // Warnleuchte: Sockel in den Bausatz, Glaskörper als eigenes Mesh (blinkt)
  function beaconBase(k, x, y, z, s) {
    s = s || 1;
    k.cyl(C.castD, x, y, z, 0.05 * s, 0.03 * s, 10, { cls: 'p' });
    k.cyl(C.castD, x, y + 0.11 * s, z, 0.045 * s, 0.012 * s, 10, { cls: 'p' });
  }
  function beacon(g, hex, x, y, z, s) {
    s = s || 1;
    var m = mesh(gCyl(10), glowMat(hex, 0), false); m.position.set(x, y + 0.07 * s, z); m.scale.set(0.038 * s, 0.08 * s, 0.038 * s); g.add(m);
    var t = 0;
    return function (dt, on, mode) {
      t += dt;
      var lv = on ? (mode === 'steady' ? 1 : (Math.sin(t * 7) > 0 ? 1 : 0.15)) : 0.08;
      m.material = glowMat(hex, lv);
    };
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
  function glowBox(g, hex, x, y, z, w, h, d) {
    var m = mesh(gBox(), glowMat(hex, 0), false); m.position.set(x, y + h / 2, z); m.scale.set(w, h, d); g.add(m); return m;
  }
  // Schaltschrank mit Gitter, Tür und Leuchtmeldern (Front zeigt nach ax = '+x' | '-x' | '+z' | '-z')
  function cabinet(k, x, z, w, h, d, ax, y) {
    y = y || 0.08;
    k.box(C.paintL, x, y, z, w, h, d, { cls: 'p' });
    k.box(C.castD, x, y + h, z, w + 0.04, 0.03, d + 0.04, { cls: 'p' });
    var sg = ax.charAt(0) === '+' ? 1 : -1, alongZ = ax === '+x' || ax === '-x';
    var fx = alongZ ? x + sg * (w / 2 + 0.004) : x, fz = alongZ ? z : z + sg * (d / 2 + 0.004), fw = alongZ ? d : w;
    if (alongZ) {
      k.box(C.paint, fx, y + 0.06, fz, 0.008, h - 0.12, fw - 0.06, { cls: 'p' });
      k.grille(fx + sg * 0.006, y + 0.1, fz, fw * 0.5, h * 0.22, ax);
      k.box(C.lampG, fx + sg * 0.008, y + h - 0.12, fz - fw * 0.2, 0.01, 0.03, 0.03, { cls: 'g' });
      k.box(C.lampA, fx + sg * 0.008, y + h - 0.12, fz - fw * 0.08, 0.01, 0.03, 0.03, { cls: 'g' });
      k.box(C.dark, fx + sg * 0.008, y + h * 0.55, fz + fw * 0.32, 0.012, 0.08, 0.02, { cls: 'b' });
    } else {
      k.box(C.paint, fx, y + 0.06, fz, fw - 0.06, h - 0.12, 0.008, { cls: 'p' });
      k.grille(fx, y + 0.1, fz + sg * 0.006, fw * 0.5, h * 0.22, ax);
      k.box(C.lampG, fx - fw * 0.2, y + h - 0.12, fz + sg * 0.008, 0.03, 0.03, 0.01, { cls: 'g' });
      k.box(C.lampA, fx - fw * 0.08, y + h - 0.12, fz + sg * 0.008, 0.03, 0.03, 0.01, { cls: 'g' });
      k.box(C.dark, fx + fw * 0.32, y + h * 0.55, fz + sg * 0.008, 0.02, 0.08, 0.012, { cls: 'b' });
    }
  }
  // Trichter (oben weit) mit Rahmen; Oberkante bei y
  function hopper(k, x, z, y, top, bot, h) {
    k.put(gFrustum4(bot / top), C.paint, x, y - h / 2, z, top * 0.7071, h, top * 0.7071, { rx: PI, cls: 'p' });
    k.box(C.castD, x, y - 0.02, z + top / 2, top + 0.04, 0.05, 0.04, { cls: 'p' });
    k.box(C.castD, x, y - 0.02, z - top / 2, top + 0.04, 0.05, 0.04, { cls: 'p' });
    k.box(C.castD, x + top / 2, y - 0.02, z, 0.04, 0.05, top, { cls: 'p' });
    k.box(C.castD, x - top / 2, y - 0.02, z, 0.04, 0.05, top, { cls: 'p' });
    k.haz(x + top / 2 + 0.022, y - 0.02, z, 0.006, 0.05, top * 0.9);
  }

  // ---------- Gebäude ----------
  var B = {};

  // Bohrgerät: Mast (hinten, −x) mit Führungsschienen, Schlitten mit Kraftdrehkopf, Bohrschnecke.
  // Lokale Maße für Maßstab 1; Bohrloch bei (0, 0), Plattform-Oberkante y = 0.
  var RIG = { mx0: -0.46, mx1: -0.26, mz: 0.15, H: 2.45, lo: 0.95, hi: 1.85 };
  function rigStatic(k, acc, small) {
    var i, s, y, mx0 = RIG.mx0, mx1 = RIG.mx1, mz = RIG.mz, H = RIG.H;
    k.cyl(C.castD, 0, 0, 0, 0.27, 0.07, 16, { cls: 'm' });
    k.flange(C.cast, 0, 0.07, 0, 0.27, '+y', 8);
    k.cyl(C.hole, 0, 0.087, 0, 0.17, 0.004, 16, { cls: 'b' });
    k.haz(0.05, 0, 0.4, 0.74, 0.012, 0.1); k.haz(0.05, 0, -0.4, 0.74, 0.012, 0.1); k.haz(0.42, 0, 0, 0.1, 0.012, 0.7);
    // Mast
    k.box(C.castD, (mx0 + mx1) / 2, 0, 0, 0.36, 0.06, 0.46, { cls: 'p' });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (p) { k.bolt((mx0 + mx1) / 2 + p[0] * 0.14, 0.06, p[1] * 0.19, '+y', 0.018); });
    [[mx0, mz], [mx0, -mz], [mx1, mz], [mx1, -mz]].forEach(function (p) { k.box(C.cast, p[0], 0.06, p[1], 0.045, H - 0.06, 0.045, { cls: 'p' }); });
    for (y = 0.3; y < H - 0.2; y += 0.3) {
      for (s = -1; s <= 1; s += 2) k.beam(C.castL, [mx0, y, s * mz], [mx1, y + 0.3, s * mz], 0.02, { cls: 'p' });
      k.beam(C.castL, [mx0, y, -mz], [mx0, y + 0.3, mz], 0.02, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) k.box(C.castL, (mx0 + mx1) / 2, y, s * mz, 0.2, 0.025, 0.025, { c: true, cls: 'p' });
    }
    k.haz((mx0 + mx1) / 2, 0.06, 0, 0.26, 0.22, 0.36);
    for (s = -1; s <= 1; s += 2) k.box(C.chrome, mx1 + 0.03, 0.2, s * 0.09, 0.025, H - 0.35, 0.025, { cls: 'm' });
    // Mastkopf mit Seilrolle und Warnleuchte
    k.box(C.paint, (mx0 + mx1) / 2, H, 0, 0.34, 0.12, 0.42, { cls: 'p' });
    k.rivets([mx0 - 0.07, H + 0.06, 0.212], [mx1 + 0.07, H + 0.06, 0.212], 4, '+z');
    k.cylZ(C.castD, (mx0 + mx1) / 2, H + 0.2, 0, 0.1, 0.06, 14, { cls: 'm' });
    k.box(C.castD, (mx0 + mx1) / 2, H + 0.12, 0.05, 0.05, 0.14, 0.02, { cls: 'p' });
    k.box(C.castD, (mx0 + mx1) / 2, H + 0.12, -0.05, 0.05, 0.14, 0.02, { cls: 'p' });
    beaconBase(k, mx0 + 0.03, H + 0.12, 0.15);
    // Stützstreben nach hinten
    for (s = -1; s <= 1; s += 2) {
      k.beam(C.cast, [mx0, 1.25, s * mz], [mx0 - 0.42, 0.03, s * 0.3], 0.045, { cls: 'p' });
      k.box(C.castD, mx0 - 0.42, 0, s * 0.3, 0.12, 0.03, 0.12, { cls: 'p' });
      k.bolt(mx0 - 0.42, 0.03, s * 0.3, '+y', 0.016);
    }
    // Hydraulikzylinder seitlich am Mast
    for (s = -1; s <= 1; s += 2) {
      k.cyl(C.castD, mx1 + 0.02, 0.08, s * 0.26, 0.045, 1.1, 12, { cls: 'm' });
      k.cyl(C.cast, mx1 + 0.02, 0.06, s * 0.26, 0.06, 0.05, 12, { cls: 'm' });
      k.cyl(C.cast, mx1 + 0.02, 1.16, s * 0.26, 0.058, 0.05, 12, { cls: 'm' });
      k.box(C.castD, mx1 - 0.03, 0.62, s * 0.2, 0.06, 0.06, 0.1, { cls: 'p' });
      if (!small) k.pipe(C.rubber, [[mx1 + 0.06, 0.15, s * 0.26], [mx1 + 0.08, 0.05, s * 0.36], [mx0 - 0.25, 0.03, s * 0.42]], 0.014, { cls: 'b' });
    }
    // Seil vom Kopf
    k.box(C.dark, mx1 + 0.05, 1.95, 0, 0.008, 0.6, 0.008, { cls: 'b' });
  }
  function rigHead(acc, small) {
    var h = new T.Group(), k = new Kit(), mx1 = RIG.mx1, s, i;
    // Schlitten mit Rollen
    k.box(C.cast, mx1 + 0.07, -0.16, 0, 0.05, 0.3, 0.3, { cls: 'p' });
    for (s = -1; s <= 1; s += 2) { k.cylZ(C.dark, mx1 + 0.045, 0.06, s * 0.09, 0.025, 0.04, 8, { cls: 'm' }); k.cylZ(C.dark, mx1 + 0.045, -0.26, s * 0.09, 0.025, 0.04, 8, { cls: 'm' }); }
    k.box(C.castD, mx1 + 0.03, -0.1, 0, 0.06, 0.06, 0.62, { cls: 'p' });
    for (s = -1; s <= 1; s += 2) {
      k.cyl(C.chrome, mx1 + 0.02, -1.25, s * 0.26, 0.022, 1.15, 10, { cls: 'm' });
      k.cyl(C.castD, mx1 + 0.02, -0.12, s * 0.26, 0.04, 0.05, 10, { cls: 'm' });
    }
    // Ausleger
    k.box(C.paint, mx1 / 2 + 0.02, -0.08, 0, -mx1 + 0.02, 0.12, 0.2, { cls: 'p' });
    k.rivets([mx1 + 0.12, -0.02, 0.102], [-0.12, -0.02, 0.102], 3, '+z');
    k.rivets([mx1 + 0.12, -0.02, -0.102], [-0.12, -0.02, -0.102], 3, '-z');
    // Kraftdrehkopf: Getriebe (Warnstreifen), Motor mit Kühlrippen, Lüfterhaube
    k.box('#ffffff', 0, -0.12, 0, 0.3, 0.1, 0.3, { cls: 'hz' });
    k.box(C.paintD, 0, -0.02, 0, 0.26, 0.2, 0.26, { cls: 'p' });
    for (i = 0; i < 5; i++) k.box(C.castD, 0, 0.0 + i * 0.04, 0, 0.29, 0.012, 0.29, { cls: 'm' });
    k.cyl(C.castD, 0, 0.18, 0, 0.1, 0.1, 14, { cls: 'm' });
    k.cyl(C.dark, 0, 0.28, 0, 0.085, 0.01, 14, { cls: 'b' });
    for (i = 0; i < 4; i++) k.box(C.steel, 0, 0.285, 0, 0.16, 0.006, 0.014, { ry: i * PI / 4, cls: 'm' });
    sign(k, acc, 0.135, 0.02, 0, 0.12, 0.07, '+x');
    k.bolt(0.12, -0.08, 0.1, '+x', 0.014); k.bolt(0.12, -0.08, -0.1, '+x', 0.014);
    if (!small) k.pipe(C.rubber, [[-0.13, 0.05, 0.1], [mx1 + 0.02, 0.15, 0.16], [mx1 - 0.05, 0.0, 0.2]], 0.014, { cls: 'b' });
    inst(k.build({ m: 'p', b: 'p', g: 'p' }), h);
    // drehende Spindel mit Schnecke
    var sp = new Kit();
    sp.cyl(C.castD, 0, -0.22, 0, 0.07, 0.07, 10, { cls: 'm' });
    for (i = 0; i < 4; i++) sp.bolt(0.055 * Math.cos(i * HP), -0.19, 0.055 * Math.sin(i * HP), '+y', 0.01);
    sp.cyl(C.steel, 0, -1.5, 0, 0.03, 1.3, 8, { cls: 'm' });
    for (i = 0; i < 16; i++) sp.box(C.steelL, 0, -1.62 + i * 0.055, 0, 0.21, 0.016, 0.06, { c: true, ry: i * 0.7, rz: 0.12, cls: 'm' });
    sp.put(gCone(8), C.castD, 0, -1.7, 0, 0.06, 0.16, 0.06, { rx: PI, cls: 'm' });
    var spin = new T.Group(); inst(sp.build(), spin); h.add(spin);
    return { g: h, spin: spin };
  }
  // Erzbrocken im Trichter (eine Geometrie, Material je Erzsorte)
  var CHUNK = {};
  function chunkGeo(n, r) {
    return G('chunk' + n + '_' + r, function () {
      var k = new Kit(), q = rng(500 + n);
      for (var i = 0; i < n; i++) {
        var s = (0.05 + q() * 0.05) * r / 0.3, a = q() * PI * 2, d = Math.sqrt(q()) * r;
        k.put(lumpy(600 + (i % 6), 0.55), q() < 0.25 ? '#ffffff' : (q() < 0.5 ? '#b8b8b8' : '#d6d6d6'), Math.cos(a) * d, s * 0.5 + (r - d) * 0.25, Math.sin(a) * d, s, s * 0.75, s, { ry: q() * 6, cls: 'b' });
      }
      return merge(k.parts.b, 'b');
    });
  }
  function chunkMat(ore) {
    ore = clamp(ore | 0, 1, 4);
    if (CHUNK[ore]) return CHUNK[ore];
    var col = ITEMS[ORE_ID[ore]].color;
    if (ore === 3) col = '#3a3a40';
    return (CHUNK[ore] = new T.MeshStandardMaterial({ color: lin(col), vertexColors: true, roughness: ore === 3 ? 0.35 : 0.75, metalness: ore === 1 ? 0.25 : 0.05 }));
  }
  function oreFill(g, x, y, z, n, r) {
    var m = mesh(chunkGeo(n, r), chunkMat(1)), cur = 0;
    m.position.set(x, y, z); g.add(m);
    return function (ore, bob) {
      ore = ore || 1;
      if (ore !== cur) { cur = ore; m.material = chunkMat(ore); }
      m.position.y = y + bob;
    };
  }
  function rigAnim(g, head, spin, s, y0, ox, oz) {
    return function (R, dt, v) {
      var c = (R.t * 0.22) % 1, f = c < 0.78 ? c / 0.78 : 1 - smooth((c - 0.78) / 0.22);
      head.position.y = y0 + s * (RIG.hi - (RIG.hi - RIG.lo) * f);
      spin.rotation.y += dt * v * 9;
    };
  }

  // Großbohrer 3×3
  B.drill = {
    build: function () {
      var acc = ICON.drill, k = new Kit(), i, s;
      foundation(k, 3, 3); docks(k, 'drill', 0.45);
      // Stahldeck mit Riffelblech-Fugen und Kantenschutz
      k.box(C.cast, -0.38, 0.08, 0, 1.84, 0.24, 2.5, { cls: 'p' });
      k.box(C.castL, -0.38, 0.32, 0, 1.88, 0.02, 2.54, { cls: 'p' });
      k.haz(0.555, 0.08, 0, 0.012, 0.24, 2.5);
      k.rivets([-1.25, 0.2, 1.255], [0.5, 0.2, 1.255], 9, '+z');
      k.rivets([-1.25, 0.2, -1.255], [0.5, 0.2, -1.255], 9, '-z');
      k.at(-0.2, 0, 0, 0.34); rigStatic(k, acc); k.reset();
      // Förderband vom Bohrloch zum Trichter
      k.beam(C.castD, [0.12, 0.4, 0], [0.62, 1.0, 0], 0.08, { tz: 0.2, cls: 'p' });
      k.beam(C.rubber, [0.12, 0.45, 0], [0.62, 1.05, 0], 0.02, { tz: 0.16, cls: 'b' });
      k.beam(C.castD, [0.45, 0.32, 0.08], [0.45, 0.8, 0.08], 0.03, { cls: 'p' });
      // Trichter mit Erz, Rutsche zum Ausgang
      hopper(k, 0.82, 0, 1.06, 0.56, 0.2, 0.42);
      for (s = -1; s <= 1; s += 2) for (i = -1; i <= 1; i += 2) k.box(C.cast, 0.82 + i * 0.22, 0.08, s * 0.22, 0.04, 0.6, 0.04, { cls: 'p' });
      k.box(C.steelD, 0.98, 0.56, 0, 0.36, 0.035, 0.22, { c: true, rz: -0.35, cls: 'm' });
      // Bedienkabine hinten rechts
      k.box(C.paintL, -1.05, 0.34, 0.92, 0.5, 0.56, 0.52, { cls: 'p' });
      k.box(C.castD, -1.05, 0.9, 0.92, 0.58, 0.04, 0.6, { cls: 'p' });
      k.box(C.glass, -0.795, 0.58, 0.92, 0.01, 0.2, 0.36, { cls: 'm' });
      k.box(C.glass, -1.05, 0.58, 1.185, 0.36, 0.2, 0.01, { cls: 'm' });
      k.box(C.dark, -0.795, 0.34, 0.75, 0.01, 0.4, 0.12, { cls: 'b' });
      sign(k, acc, -0.79, 0.4, 1.05, 0.12, 0.08, '+x');
      k.grille(-1.05, 0.95, 0.92, 0.28, 0.06, '+z', 2);
      // Schaltschrank hinten links, Kabelkanal zum Mast
      cabinet(k, -1.05, -0.92, 0.42, 0.5, 0.36, '+x', 0.34);
      k.box(C.castD, -0.9, 0.34, -0.55, 0.06, 0.04, 0.4, { cls: 'p' });
      // Geländer und Treppe
      k.railing([[0.5, 1.2], [-0.5, 1.2]], 0.34);
      k.railing([[0.5, -1.2], [-0.5, -1.2]], 0.34);
      for (i = 0; i < 3; i++) k.box(C.castL, 0.2 - i * 0.1, 0.08 + i * 0.08, 1.33 - 0.0, 0.1, 0.03, 0.18, { cls: 'm' });
      return { st: k.build({ g: 'b' }) };
    },
    inst: function (c, g) {
      var acc = ICON.drill, hd = rigHead(acc), y0 = 0.34;
      hd.g.position.set(-0.2, y0 + RIG.hi, 0); g.add(hd.g);
      var fill = oreFill(g, 0.82, 1.03, 0, 14, 0.25);
      var bc = beacon(g, C.lampA, -0.2 + RIG.mx0 + 0.03, y0 + RIG.H + 0.12, 0.15);
      var R = runner(), an = rigAnim(g, hd.g, hd.spin, 1, y0);
      return function (dt, st) {
        var v = R.step(dt, st);
        an(R, dt, v);
        fill(st && st.ore, v * 0.012 * Math.abs(Math.sin(R.t * 14)));
        bc(dt, v > 0.05);
      };
    }
  };

  // Bohrer 2×2 (Ausgang vorn links: Feld [1,0])
  B.drill2 = {
    build: function () {
      var acc = ICON.drill2, k = new Kit(), i, s, sc = 0.72;
      foundation(k, 2, 2); docks(k, 'drill2', 0.42);
      k.box(C.cast, -0.32, 0.08, 0.3, 1.26, 0.18, 1.3, { cls: 'p' });
      k.box(C.castL, -0.32, 0.26, 0.3, 1.29, 0.018, 1.33, { cls: 'p' });
      k.haz(0.31, 0.08, 0.3, 0.012, 0.18, 1.3);
      k.rivets([-0.9, 0.17, 0.955], [0.25, 0.17, 0.955], 6, '+z');
      k.at(-0.2, 0.42, 0, 0.27, sc); rigStatic(k, acc, true); k.reset();
      // schräges Band zum Trichter hinter dem Ausgang
      k.beam(C.castD, [0.0, 0.32, 0.26], [0.32, 0.82, -0.32], 0.06, { tz: 0.14, cls: 'p' });
      k.beam(C.rubber, [0.0, 0.36, 0.26], [0.32, 0.86, -0.32], 0.016, { tz: 0.11, cls: 'b' });
      hopper(k, 0.35, -0.5, 0.92, 0.36, 0.14, 0.3);
      for (s = -1; s <= 1; s += 2) for (i = -1; i <= 1; i += 2) k.box(C.cast, 0.35 + i * 0.14, 0.08, -0.5 + s * 0.14, 0.03, 0.56, 0.03, { cls: 'p' });
      cabinet(k, -0.62, -0.62, 0.34, 0.46, 0.3, '+x');
      k.railing([[0.25, 0.92], [-0.85, 0.92]], 0.27, 0.28);
      return { st: k.build({ g: 'b' }) };
    },
    inst: function (c, g) {
      var sc = 0.72, y0 = 0.27, hd = rigHead(ICON.drill2, true);
      hd.g.scale.setScalar(sc); hd.g.position.set(-0.2, y0 + sc * RIG.hi, 0.42); g.add(hd.g);
      var fill = oreFill(g, 0.35, 0.9, -0.5, 9, 0.16);
      var bc = beacon(g, C.lampA, -0.2 + sc * (RIG.mx0 + 0.03), y0 + sc * (RIG.H + 0.12), 0.42 + sc * 0.15, sc);
      var R = runner(), an = rigAnim(g, hd.g, hd.spin, sc, y0);
      return function (dt, st) {
        var v = R.step(dt, st);
        an(R, dt, v);
        fill(st && st.ore, v * 0.01 * Math.abs(Math.sin(R.t * 14)));
        bc(dt, v > 0.05);
      };
    }
  };

  // Kleiner Bohrer 1×1
  B.drill1 = {
    build: function () {
      var acc = ICON.drill1, k = new Kit(), sc = 0.44;
      k.rbox(C.conc, 0, 0, 0, 0.94, 0.06, 0.94, 0.06, { cls: 'c' });
      docks(k, 'drill1', 0.3, 0.62);
      k.box(C.cast, -0.14, 0.06, 0, 0.62, 0.1, 0.8, { cls: 'p' });
      k.haz(0.172, 0.06, 0, 0.01, 0.1, 0.8);
      k.at(-0.06, 0, 0, 0.16, sc); rigStatic(k, acc, true); k.reset();
      hopper(k, 0.33, 0, 0.6, 0.24, 0.1, 0.2);
      k.box(C.cast, 0.33, 0.36, 0.1, 0.025, 0.06, 0.025, { cls: 'p' });
      k.beam(C.castD, [0.06, 0.2, 0.18], [0.28, 0.6, 0.06], 0.035, { tz: 0.07, cls: 'p' });
      k.box(C.paintL, -0.35, 0.16, 0.3, 0.16, 0.22, 0.14, { cls: 'p' });
      k.box(C.lampG, -0.268, 0.32, 0.3, 0.01, 0.025, 0.025, { cls: 'g' });
      return { st: k.build({ g: 'b' }) };
    },
    inst: function (c, g) {
      var sc = 0.44, y0 = 0.16, hd = rigHead(ICON.drill1, true);
      hd.g.scale.setScalar(sc); hd.g.position.set(-0.06, y0 + sc * RIG.hi, 0); g.add(hd.g);
      var fill = oreFill(g, 0.33, 0.58, 0, 6, 0.1);
      var bc = beacon(g, C.lampA, -0.06 + sc * (RIG.mx0 + 0.03), y0 + sc * (RIG.H + 0.12), sc * 0.15, sc);
      var R = runner(), an = rigAnim(g, hd.g, hd.spin, sc, y0);
      return function (dt, st) {
        var v = R.step(dt, st);
        an(R, dt, v);
        fill(st && st.ore, v * 0.006 * Math.abs(Math.sin(R.t * 14)));
        bc(dt, v > 0.05);
      };
    }
  };

  // Nietkranz um einen senkrechten Zylinder
  Kit.prototype.rivetRing = function (x, y, z, r, n, col, s) {
    s = s || 0.017;
    var q = new T.Quaternion(), d = new T.Vector3();
    for (var i = 0; i < n; i++) {
      var a = i / n * PI * 2; d.set(Math.cos(a), 0, Math.sin(a)); q.setFromUnitVectors(UP, d);
      this.put(gRivet(), col || C.steelL, x + d.x * r, y, z + d.z * r, s, s * 0.6, s, { q: q, cls: 'm' });
    }
    return this;
  };
  // Stahlband mit Nieten um einen Zylinder
  Kit.prototype.band = function (x, y, z, r, n) {
    this.cyl(C.castD, x, y, z, r + 0.012, 0.05, 20, { cls: 'm' });
    return this.rivetRing(x, y + 0.025, z, r + 0.012, n || 14);
  };
  // leuchtende Teile mehrerer Kästen in eine Geometrie (für ein animiertes Glüh-Mesh)
  function glowGeo(list) {
    var k = new Kit();
    list.forEach(function (b) { k.box('#ffffff', b[0], b[1], b[2], b[3], b[4], b[5], { cls: 'b', rz: b[6] || 0 }); });
    return merge(k.parts.b, 'b');
  }

  B.smelter = {
    build: function () {
      var acc = ICON.smelter, k = new Kit(), i, s, sx = -0.1;
      foundation(k, 3, 3); docks(k, 'smelter', 0.45);
      k.rbox(C.concL, sx, 0.08, 0, 1.75, 0.18, 1.75, 0.2, { cls: 'c' });
      // Ofenmantel aus Gussblech mit Nietbändern
      k.cyl('#57534f', sx, 0.26, 0, 0.68, 1.2, 24, { cls: 'p' });
      [0.4, 0.8, 1.2].forEach(function (y) { k.band(sx, y, 0, 0.68, 18); });
      k.cyl('#4d4945', sx, 1.46, 0, 0.68, 0.36, 24, { top: 0.53, cls: 'p' });
      k.cyl(C.castD, sx, 1.44, 0, 0.71, 0.04, 24, { cls: 'm' });
      k.cyl('#5d5853', -0.3, 1.82, 0.0, 0.25, 1.3, 16, { cls: 'p' });
      [2.2, 2.7].forEach(function (y) { k.band(-0.3, y, 0, 0.25, 10); });
      k.put(gTorus(0.25, 6, 16), C.castD, -0.3, 3.16, 0, 0.27, 0.27, 0.27, { rx: HP, cls: 'm' });
      k.cyl(C.hole, -0.3, 3.12, 0, 0.21, 0.003, 16, { cls: 'b' });
      k.cyl(C.castD, -0.3, 3.1, 0, 0.27, 0.08, 16, { open: true, cls: 'm' });
      k.ladder(-0.3 + 0.27, 0, 1.9, 3.05, '+x');
      // Heißwind-Ringleitung mit Düsenstöcken
      k.put(gTorus(0.06, 6, 24), C.cast, sx, 1.3, 0, 0.82, 0.82, 0.82, { rx: HP, cls: 'm' });
      for (i = 0; i < 6; i++) {
        var a = i / 6 * PI * 2 + 0.3, cx = sx + Math.cos(a) * 0.82, cz = Math.sin(a) * 0.82;
        if (Math.cos(a) > 0.7) continue;
        k.pipe(C.castD, [[cx, 1.3, cz], [cx, 0.95, cz], [sx + Math.cos(a) * 0.68, 0.85, Math.sin(a) * 0.68]], 0.035);
      }
      k.pipe(C.cast, [[sx - 0.6, 1.3, -0.55], [-1.05, 1.3, -0.95], [-1.05, 0.08, -0.95]], 0.07);
      k.flange(C.cast, -1.05, 0.7, -0.95, 0.1, '+y', 6);
      // Abstich vorn: Gehäuse, Rinne zum Ausgang
      k.box(C.castD, 0.58, 0.26, 0, 0.32, 0.5, 0.56, { cls: 'p' });
      k.box(C.hole, 0.745, 0.32, 0, 0.012, 0.22, 0.26, { cls: 'b' });
      k.rivets([0.745, 0.7, -0.24], [0.745, 0.7, 0.24], 5, '+x');
      k.box(C.cast, 0.92, 0.24, 0, 0.36, 0.06, 0.24, { cls: 'm' });
      k.haz(0.88, 0.08, 0.42, 0.46, 0.012, 0.08); k.haz(0.88, 0.08, -0.42, 0.46, 0.012, 0.08);
      // Beschickung hinten: Schrägband vom Eingang zur Gicht
      k.beam(C.castD, [-1.12, 0.62, 0], [-0.55, 1.78, 0], 0.1, { tz: 0.26, cls: 'p' });
      k.beam(C.rubber, [-1.12, 0.68, 0], [-0.55, 1.84, 0], 0.02, { tz: 0.2, cls: 'b' });
      for (s = -1; s <= 1; s += 2) k.beam(C.rail, [-1.12, 0.78, s * 0.13], [-0.55, 1.94, s * 0.13], 0.02, { cls: 'p' });
      k.box(C.cast, -0.88, 0.26, 0, 0.05, 0.85, 0.05, { cls: 'p' });
      // Bühne mit Geländer und Leiter
      k.box(C.castD, -0.75, 1.42, 0.62, 0.5, 0.04, 0.42, { cls: 'm' });
      k.box(C.cast, -0.95, 0.08, 0.8, 0.04, 1.34, 0.04, { cls: 'p' });
      k.box(C.cast, -0.55, 0.08, 0.8, 0.04, 1.34, 0.04, { cls: 'p' });
      k.railing([[-1.0, 0.43], [-1.0, 0.83], [-0.5, 0.83]], 1.46);
      k.ladder(-1.0, 0.62, 0.08, 1.45, '-x');
      // Kühlwassertank vorn rechts
      k.cyl(C.paint, 0.92, 0.08, 0.95, 0.24, 0.85, 16, { cls: 'p' });
      k.band(0.92, 0.3, 0.95, 0.24, 10); k.band(0.92, 0.7, 0.95, 0.24, 10);
      k.cyl(C.castD, 0.92, 0.93, 0.95, 0.24, 0.1, 16, { top: 0.5, cls: 'm' });
      k.pipe(C.steel, [[0.92, 0.8, 0.71], [0.92, 1.05, 0.45], [0.3, 1.05, 0.45]], 0.035);
      // Schaltschrank vorn links
      cabinet(k, 0.98, -0.95, 0.36, 0.62, 0.36, '+x');
      sign(k, acc, 1.165, 0.5, -0.95, 0.16, 0.1, '+x');
      return { st: k.build(), glow: glowGeo([[0.752, 0.33, 0, 0.004, 0.2, 0.24], [0.92, 0.3, 0, 0.36, 0.004, 0.16], [0.6, 0.79, 0.0, 0.05, 0.01, 0.4]]) };
    },
    inst: function (c, g) {
      var glow = mesh(c.glow, glowMat('#ff6a10', 0), false); g.add(glow);
      var top = mesh(gCyl(16), glowMat('#ff5a10', 0), false); top.position.set(-0.3, 3.125, 0); top.scale.set(0.19, 0.002, 0.19); g.add(top);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), f = v * (0.8 + 0.2 * Math.sin(R.t * 7 + Math.sin(R.t * 3)));
        glow.material = glowMat('#ff6a10', 0.1 + 0.9 * f);
        top.material = glowMat('#ff5a10', f * 0.85);
        slot(st && st.outItem);
      };
    }
  };

  // Formpresse: Gussrahmen, Zuganker, Hauptzylinder, Stößel stampft
  B.press = {
    build: function () {
      var acc = ICON.press, k = new Kit(), i, s;
      foundation(k, 3, 3); docks(k, 'press', 0.45);
      k.box(C.cast, 0, 0.08, 0, 1.6, 0.32, 1.9, { cls: 'p' });
      k.box(C.castL, 0, 0.4, 0, 1.64, 0.03, 1.94, { cls: 'p' });
      k.rivets([-0.75, 0.3, 0.952], [0.75, 0.3, 0.952], 8, '+z'); k.rivets([-0.75, 0.3, -0.952], [0.75, 0.3, -0.952], 8, '-z');
      // Tisch mit T-Nuten und Unterwerkzeug
      k.box(C.steelD, 0, 0.43, 0, 1.1, 0.1, 1.2, { cls: 'm' });
      for (i = -1; i <= 1; i++) k.box(C.dark, 0, 0.525, i * 0.3, 1.1, 0.008, 0.05, { cls: 'b' });
      k.haz(0, 0.53, 0, 0.7, 0.03, 0.86);
      k.box(C.castD, 0, 0.56, 0, 0.62, 0.06, 0.78, { cls: 'm' });
      // Seitenständer
      for (s = -1; s <= 1; s += 2) {
        k.box('#727980', 0, 0.43, s * 0.8, 1.0, 1.92, 0.2, { cls: 'p' });
        k.rivets([0.48, 0.55, s * 0.902], [0.48, 2.25, s * 0.902], 8, s > 0 ? '+z' : '-z');
        k.rivets([-0.48, 0.55, s * 0.902], [-0.48, 2.25, s * 0.902], 8, s > 0 ? '+z' : '-z');
        k.box(C.castD, 0, 1.2, s * 0.905, 0.6, 0.5, 0.012, { cls: 'p' });
        k.grille(0, 1.25, s * 0.912, 0.5, 0.4, s > 0 ? '+z' : '-z', 7);
        // Zuganker mit Muttern
        for (i = -1; i <= 1; i += 2) {
          k.cyl(C.chrome, i * 0.58, 0.43, s * 0.8, 0.045, 2.42, 10, { cls: 'm' });
          k.put(gHex(), C.steelD, i * 0.58, 0.43, s * 0.8, 0.08, 0.08, 0.08, { cls: 'm' });
          k.put(gHex(), C.steelD, i * 0.58, 2.77, s * 0.8, 0.08, 0.08, 0.08, { cls: 'm' });
        }
      }
      // Kopfstück mit Hauptzylinder
      k.box('#727980', 0, 2.35, 0, 1.26, 0.42, 2.0, { cls: 'p' });
      k.box(C.cast, 0, 2.77, 0, 1.3, 0.03, 2.04, { cls: 'p' });
      k.haz(0.635, 2.42, 0, 0.012, 0.12, 1.5);
      k.rivets([0.637, 2.66, -0.9], [0.637, 2.66, 0.9], 10, '+x'); k.rivets([-0.637, 2.66, -0.9], [-0.637, 2.66, 0.9], 10, '-x');
      sign(k, acc, 0.64, 2.56, 0, 0.32, 0.07, '+x');
      k.cyl(C.steel, 0, 2.8, 0, 0.3, 0.42, 20, { cls: 'm' });
      k.flange(C.castD, 0, 2.82, 0, 0.36, '+y', 10);
      k.flange(C.castD, 0, 3.2, 0, 0.33, '+y', 8);
      k.cyl(C.castD, 0, 3.22, 0, 0.2, 0.08, 14, { cls: 'm' });
      k.cyl(C.dark, 0.12, 3.3, 0.12, 0.04, 0.03, 10, { cls: 'b' });
      // Hydraulikaggregat hinten links mit Leitungen
      k.box(C.paintD, -1.0, 0.08, -0.95, 0.5, 0.36, 0.42, { cls: 'p' });
      k.cylX(C.castD, -1.02, 0.56, -0.95, 0.1, 0.32, 14, { cls: 'm' });
      for (i = 0; i < 4; i++) k.box(C.castD, -1.1 + i * 0.06, 0.56, -0.95, 0.012, 0.23, 0.23, { c: true, cls: 'm' });
      k.cyl(C.steel, -0.82, 0.44, -1.05, 0.05, 0.12, 10, { cls: 'm' });
      k.pipe(C.dark, [[-0.82, 0.56, -1.05], [-0.82, 2.0, -1.05], [-0.4, 2.55, -1.05], [-0.2, 3.0, -0.25]], 0.025, { cls: 'b' });
      k.pipe(C.dark, [[-0.9, 0.56, -0.85], [-0.9, 2.1, -0.85], [-0.45, 2.6, -0.95], [-0.25, 2.95, -0.1]], 0.025, { cls: 'b' });
      // Rollenbahnen Ein-/Auslauf
      for (i = 0; i < 4; i++) { k.cylZ(C.steel, -1.0 + i * 0.12, 0.38, 0, 0.03, 0.5, 8, { cls: 'm' }); k.cylZ(C.steel, 0.64 + i * 0.12, 0.38, 0, 0.03, 0.5, 8, { cls: 'm' }); }
      for (s = -1; s <= 1; s += 2) { k.box(C.castD, -0.82, 0.08, s * 0.27, 0.46, 0.3, 0.04, { cls: 'p' }); k.box(C.castD, 0.82, 0.08, s * 0.27, 0.46, 0.3, 0.04, { cls: 'p' }); }
      // Lichtgitter-Säulen
      for (s = -1; s <= 1; s += 2) { k.haz(0.62, 0.43, s * 0.6, 0.06, 0.9, 0.06); k.box(C.dark, 0.62, 1.33, s * 0.6, 0.07, 0.04, 0.07, { cls: 'b' }); }
      // Bedienpult
      k.box(C.cast, 1.05, 0.08, 0.98, 0.06, 0.62, 0.06, { cls: 'p' });
      k.box(C.paintL, 1.05, 0.7, 0.98, 0.18, 0.2, 0.26, { c: false, rz: 0.4, cls: 'p' });
      k.box(C.screen, 1.115, 0.79, 0.98, 0.01, 0.1, 0.16, { rz: 0.4, cls: 'g' });
      k.cyl(C.lampR, 1.06, 0.92, 0.9, 0.035, 0.03, 10, { cls: 'b' });
      k.cyl(C.hazY, 1.06, 0.9, 0.9, 0.05, 0.02, 10, { cls: 'b' });
      // Stößel (bewegt)
      var r = new Kit();
      r.box(C.castD, 0, 0, 0, 0.6, 0.07, 0.76, { cls: 'p' });
      r.box('#7a8188', 0, 0.07, 0, 0.84, 0.3, 1.1, { cls: 'p' });
      r.haz(0.425, 0.08, 0, 0.012, 0.12, 1.04); r.haz(-0.425, 0.08, 0, 0.012, 0.12, 1.04);
      r.rivets([0.425, 0.3, -0.48], [0.425, 0.3, 0.48], 6, '+x');
      for (s = -1; s <= 1; s += 2) r.box(C.chrome, 0, 0.1, s * 0.56, 0.3, 0.24, 0.02, { cls: 'p' });
      r.cyl(C.chrome, 0, 0.37, 0, 0.14, 1.42, 16, { cls: 'p' });
      return { st: k.build(), ram: r.build({ m: 'p', b: 'p' }) };
    },
    inst: function (c, g) {
      var ram = pivot(g, c.ram, 0, 1.37, 0);
      var lamp = mesh(gBox(), glowMat(C.lampG, 0), false); lamp.position.set(0.62, 1.37, 0.6); lamp.scale.set(0.05, 0.03, 0.05); g.add(lamp);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), s = (R.t * 0.7) % 1;
        var low = s < 0.15 ? smooth(s / 0.15) : (s < 0.3 ? 1 : 1 - smooth((s - 0.3) / 0.7));
        ram.position.y = 1.37 - low * 0.75;
        lamp.material = glowMat(low > 0.5 && v > 0.05 ? C.lampR : C.lampG, v > 0.02 ? 1 : 0.2);
        slot(st && st.outItem);
      };
    }
  };

  // Montagewerk: Roboterzelle mit Schutzzaun, Portal, Industrieroboter und Drehtisch
  B.assembler = {
    build: function () {
      var acc = ICON.assembler, k = new Kit(), i, s, j;
      foundation(k, 3, 3); docks(k, 'assembler', 0.45);
      k.box('#7f8489', 0.05, 0.08, 0, 2.3, 0.03, 2.75, { cls: 'p' });
      k.haz(0.05, 0.11, 0.78, 1.5, 0.006, 0.07); k.haz(0.05, 0.11, -0.78, 1.5, 0.006, 0.07);
      k.haz(0.77, 0.11, 0, 0.07, 0.006, 1.49); k.haz(-0.67, 0.11, 0, 0.07, 0.006, 1.49);
      // Schutzzaun an den Seiten
      for (s = -1; s <= 1; s += 2) {
        var z = s * 1.36;
        [-0.9, 0.05, 1.0].forEach(function (x) { k.box(C.rail, x, 0.11, z, 0.05, 0.86, 0.05, { cls: 'p' }); });
        for (j = 0; j < 2; j++) {
          var x0 = j ? 0.08 : -0.87, x1 = j ? 0.97 : 0.02;
          k.box(C.castD, (x0 + x1) / 2, 0.2, z, x1 - x0, 0.025, 0.02, { cls: 'm' });
          k.box(C.castD, (x0 + x1) / 2, 0.92, z, x1 - x0, 0.025, 0.02, { cls: 'm' });
          for (i = 1; i < 14; i++) k.box(C.dark, x0 + (x1 - x0) * i / 14, 0.21, z, 0.008, 0.72, 0.008, { cls: 'b' });
          k.box(C.dark, (x0 + x1) / 2, 0.56, z, x1 - x0, 0.008, 0.008, { cls: 'b' });
        }
        k.box(acc, 0.5, 0.75, z + s * 0.015, 0.16, 0.08, 0.004, { cls: 'b' });
      }
      // Portal
      [[-0.92, 1.3], [-0.92, -1.3], [1.08, 1.3], [1.08, -1.3]].forEach(function (p) {
        k.box(C.cast, p[0], 0.11, p[1], 0.1, 1.72, 0.1, { cls: 'p' });
        k.box(C.castD, p[0], 0.11, p[1], 0.18, 0.04, 0.18, { cls: 'p' });
        k.haz(p[0], 0.15, p[1], 0.105, 0.22, 0.105);
      });
      for (s = -1; s <= 1; s += 2) {
        k.box('#6a7076', 0.08, 1.83, s * 1.3, 2.12, 0.14, 0.12, { cls: 'p' });
        k.rivets([-0.85, 1.9, s * 1.362], [1.0, 1.9, s * 1.362], 9, s > 0 ? '+z' : '-z');
        k.box(C.lampW, 0.08, 1.8, s * 1.18, 1.2, 0.03, 0.06, { cls: 'g' });
        k.box(C.castD, 0.08, 1.83, s * 1.18, 1.26, 0.03, 0.1, { cls: 'p' });
      }
      k.box('#6a7076', -0.92, 1.83, 0, 0.12, 0.14, 2.5, { cls: 'p' }); k.box('#6a7076', 1.08, 1.83, 0, 0.12, 0.14, 2.5, { cls: 'p' });
      // Kabelkanal zum Roboter
      k.box(C.castD, -0.92, 0.11, 0.6, 0.12, 0.06, 0.7, { cls: 'p' });
      // Robotersockel und Drehtisch-Fuß
      k.cyl(C.castD, -0.3, 0.11, 0, 0.24, 0.12, 16, { cls: 'p' });
      for (i = 0; i < 6; i++) k.bolt(-0.3 + Math.cos(i * PI / 3) * 0.2, 0.23, Math.sin(i * PI / 3) * 0.2, '+y', 0.016);
      k.box(C.castD, 0.48, 0.11, 0, 0.42, 0.18, 0.42, { cls: 'p' });
      k.haz(0.48, 0.11, 0, 0.44, 0.04, 0.44);
      // Teilekisten an den Eingängen
      [-0.88, 0.88].forEach(function (z) {
        k.box(C.paintD, -0.75, 0.11, z, 0.36, 0.22, 0.4, { cls: 'p' });
        k.box(C.dark, -0.75, 0.32, z, 0.3, 0.012, 0.34, { cls: 'b' });
        for (i = 0; i < 3; i++) k.box(C.steelL, -0.82 + i * 0.07, 0.33, z - 0.06 + (i % 2) * 0.1, 0.06, 0.04, 0.06, { ry: i, cls: 'm' });
      });
      cabinet(k, 0.98, 0.98, 0.3, 0.7, 0.26, '+x', 0.11);
      // Roboter: Drehteil, Oberarm, Unterarm (nur Lack-Material, Gelenkringe gelb)
      var yaw = new Kit();
      yaw.cyl(C.cast, 0, 0, 0, 0.18, 0.16, 16);
      yaw.cyl(C.rail, 0, 0.16, 0, 0.185, 0.03, 16);
      yaw.box(C.cast, 0, 0.19, 0, 0.22, 0.18, 0.26);
      yaw.cylZ(C.castD, 0, 0.3, 0, 0.1, 0.32, 14);
      yaw.cylZ(C.rail, 0, 0.3, 0, 0.06, 0.34, 12);
      var up = new Kit();
      up.box('#5d6369', 0, 0, 0, 0.12, 0.62, 0.14);
      up.box(C.castD, 0, 0.12, 0.072, 0.06, 0.3, 0.008);
      up.cylZ(C.castD, 0, 0.62, 0, 0.085, 0.2, 12);
      up.cylZ(C.rail, 0, 0.62, 0, 0.05, 0.22, 10);
      up.box(C.dark, 0.07, 0.2, 0, 0.02, 0.3, 0.03);
      var fo = new Kit();
      fo.box('#5d6369', 0, 0, 0, 0.09, 0.56, 0.1);
      fo.cyl(C.castD, 0, 0.56, 0, 0.06, 0.06, 10);
      fo.cyl(C.steel, 0, 0.62, 0, 0.04, 0.04, 10);
      fo.box(C.steelD, 0, 0.66, 0.04, 0.03, 0.12, 0.025); fo.box(C.steelD, 0, 0.66, -0.04, 0.03, 0.12, 0.025);
      var tt = new Kit();
      tt.cyl(C.steel, 0, 0, 0, 0.2, 0.04, 18);
      for (i = 0; i < 4; i++) tt.box(C.castD, 0, 0.04, 0, 0.36, 0.02, 0.04, { ry: i * PI / 4 });
      tt.cylX(C.paintD, 0, 0.14, 0, 0.08, 0.2, 14);
      tt.cylX(C.castD, 0.11, 0.14, 0, 0.05, 0.03, 12);
      tt.box(C.castD, 0, 0.06, 0, 0.16, 0.03, 0.14);
      return { st: k.build({ g: 'b' }), tt: tt.build(), yaw: yaw.build(), up: up.build(), fo: fo.build() };
    },
    inst: function (c, g) {
      var table = pivot(g, c.tt, 0.48, 0.29, 0);
      var yaw = pivot(g, c.yaw, -0.3, 0.23, 0); yaw.scale.setScalar(1.2);
      var sh = pivot(yaw, c.up, 0, 0.3, 0);
      var el = pivot(sh, c.fo, 0, 0.62, 0);
      sh.rotation.z = -0.7; el.rotation.z = -1.9;
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), t = R.t;
        yaw.rotation.y = Math.sin(t * 1.1) * 0.9;
        sh.rotation.z = -0.55 + 0.2 * Math.sin(t * 2.2);
        el.rotation.z = -1.75 + 0.3 * Math.sin(t * 2.2 + PI);
        table.rotation.y += dt * v * 0.8;
        slot(st && st.outItem);
      };
    }
  };

  // Kohlekraftwerk: Kesselhaus aus Trapezblech, Betonschornstein, Kohlebunker, Trafo, Dachlüfter
  B.plant = {
    build: function () {
      var acc = ICON.plant, k = new Kit(), i, s, hx = 0.2, hz = 0.42, W = 1.3, D = 1.4, H = 1.45;
      foundation(k, 3, 3); docks(k, 'plant', 0.45);
      k.box(C.paint, hx, 0.08, hz, W, H, D, { cls: 'p' });
      for (i = 0; i <= 10; i++) {
        var zz = hz - D / 2 + 0.06 + i * (D - 0.12) / 10, xx = hx - W / 2 + 0.06 + i * (W - 0.12) / 10;
        k.box(C.paintL, hx + W / 2 + 0.012, 0.1, zz, 0.025, H - 0.06, 0.04, { cls: 'p' });
        k.box(C.paintL, hx - W / 2 - 0.012, 0.1, zz, 0.025, H - 0.06, 0.04, { cls: 'p' });
        k.box(C.paintL, xx, 0.1, hz - D / 2 - 0.012, 0.04, H - 0.06, 0.025, { cls: 'p' });
        k.box(C.paintL, xx, 0.1, hz + D / 2 + 0.012, 0.04, H - 0.06, 0.025, { cls: 'p' });
      }
      k.box(C.castD, hx, 0.08, hz, W + 0.06, 0.1, D + 0.06, { cls: 'p' });
      k.box(C.castD, hx, 0.08 + H, hz, W + 0.08, 0.08, D + 0.08, { cls: 'p' });
      k.box('#7c8186', hx, 0.08 + H - 0.01, hz, W - 0.04, 0.06, D - 0.04, { cls: 'p' });
      // Fensterband und Tor vorn
      k.box(C.glass, hx + W / 2 + 0.03, 1.08, hz, 0.01, 0.2, D - 0.3, { cls: 'm' });
      for (i = 0; i < 6; i++) k.box(C.castD, hx + W / 2 + 0.035, 1.08, hz - D / 2 + 0.15 + i * (D - 0.3) / 5, 0.012, 0.2, 0.025, { cls: 'p' });
      k.box(C.castD, hx + W / 2 + 0.03, 0.1, hz + 0.25, 0.02, 0.62, 0.56, { cls: 'p' });
      for (i = 0; i < 8; i++) k.box(C.paintD, hx + W / 2 + 0.042, 0.14 + i * 0.07, hz + 0.25, 0.008, 0.035, 0.5, { cls: 'p' });
      k.haz(hx + W / 2 + 0.04, 0.1, hz + 0.56, 0.05, 0.62, 0.05); k.haz(hx + W / 2 + 0.04, 0.1, hz - 0.06, 0.05, 0.62, 0.05);
      k.box(C.dark, hx + W / 2 + 0.045, 0.2, hz - 0.35, 0.012, 0.28, 0.32, { cls: 'b' });
      for (i = 0; i < 4; i++) k.box(C.castD, hx + W / 2 + 0.056, 0.2, hz - 0.47 + i * 0.08, 0.012, 0.28, 0.02, { cls: 'm' });
      sign(k, acc, hx + W / 2 + 0.045, 0.7, hz - 0.35, 0.22, 0.09, '+x');
      // Dachlüfter-Gehäuse, Dachaufbauten
      k.cyl(C.castD, hx - 0.1, 0.08 + H + 0.04, hz + 0.25, 0.34, 0.04, 20, { cls: 'm' });
      k.cyl(C.cast, hx - 0.1, 0.08 + H + 0.04, hz + 0.25, 0.36, 0.2, 20, { open: true, cls: 'm' });
      k.put(gTorus(0.06, 6, 20), C.castD, hx - 0.1, 0.08 + H + 0.24, hz + 0.25, 0.36, 0.36, 0.4, { rx: HP, cls: 'm' });
      k.cyl(C.hole, hx - 0.1, 0.08 + H + 0.081, hz + 0.25, 0.33, 0.004, 20, { cls: 'b' });
      k.box(C.castD, hx - 0.1, 0.08 + H + 0.21, hz + 0.25, 0.7, 0.015, 0.03, { cls: 'm' });
      k.box(C.paintD, hx + 0.35, 0.08 + H + 0.06, hz - 0.35, 0.36, 0.18, 0.4, { cls: 'p' });
      k.grille(hx + 0.35, 0.08 + H + 0.08, hz - 0.35 + 0.205, 0.3, 0.12, '+z', 4);
      // Schornstein aus Beton
      var cx = 0.85, cz = -0.9;
      k.cyl(C.conc, cx, 0.08, cz, 0.3, 3.05, 18, { top: 0.72, cls: 'c' });
      k.cyl(C.concD, cx, 0.08, cz, 0.34, 0.2, 18, { cls: 'c' });
      k.cyl(C.castD, cx, 2.85, cz, 0.225, 0.3, 18, { top: 0.98, cls: 'p' });
      k.cyl(C.dark, cx, 3.13, cz, 0.23, 0.04, 18, { cls: 'b' });
      k.cyl(C.hole, cx, 3.171, cz, 0.17, 0.004, 18, { cls: 'b' });
      k.cyl(C.castD, cx, 2.2, cz, 0.25, 0.05, 18, { cls: 'm' });
      k.box(C.lampR, cx + 0.2, 2.98, cz + 0.08, 0.04, 0.04, 0.04, { cls: 'g' });
      k.ladder(cx - 0.31, cz, 0.15, 2.8, '-x', 0.12);
      // Rauchgaskanal vom Kesselhaus zum Schornstein
      k.box(C.cast, 0.55, 0.85, -0.42, 0.24, 0.24, 0.5, { cls: 'p' });
      k.flange(C.castD, 0.55, 0.97, -0.67, 0.17, '-z', 8);
      k.box(C.cast, 0.72, 0.85, -0.72, 0.3, 0.24, 0.24, { cls: 'p' });
      // Kohlebunker hinten mit Schrägband
      hopper(k, -0.95, -0.85, 1.28, 0.5, 0.2, 0.45);
      k.put(gCone(7), C.coal, -0.95, 1.33, -0.85, 0.26, 0.14, 0.26, { jit: 0.25, cls: 'b' });
      for (s = -1; s <= 1; s += 2) for (i = -1; i <= 1; i += 2) k.box(C.cast, -0.95 + i * 0.2, 0.08, -0.85 + s * 0.2, 0.04, 0.85, 0.04, { cls: 'p' });
      k.beam(C.castD, [-1.12, 0.6, 0.05], [-0.98, 1.3, -0.6], 0.08, { tz: 0.2, cls: 'p' });
      k.beam(C.rubber, [-1.12, 0.65, 0.05], [-0.98, 1.35, -0.6], 0.02, { tz: 0.16, cls: 'b' });
      k.box(C.steelD, -0.72, 0.65, -0.8, 0.36, 0.06, 0.16, { c: true, rz: -0.4, cls: 'm' });
      // Trafo mit Kühlrippen und Isolatoren (Kabelanschluss)
      k.box(C.castD, -0.95, 0.08, 0.95, 0.42, 0.5, 0.34, { cls: 'p' });
      for (i = 0; i < 5; i++) k.box(C.cast, -1.12 + i * 0.085, 0.13, 0.76, 0.03, 0.4, 0.05, { cls: 'm' });
      for (i = 0; i < 5; i++) k.box(C.cast, -1.12 + i * 0.085, 0.13, 1.14, 0.03, 0.4, 0.05, { cls: 'm' });
      for (i = -1; i <= 1; i++) {
        k.cyl(C.ceramic, -0.95 + i * 0.13, 0.58, 0.95, 0.03, 0.34, 8, { cls: 'b' });
        for (s = 0; s < 3; s++) k.cyl(C.ceramic, -0.95 + i * 0.13, 0.64 + s * 0.09, 0.95, 0.055, 0.02, 10, { cls: 'b' });
      }
      k.haz(-0.95, 0.08, 1.14, 0.42, 0.08, 0.006);
      // Dampfleitung
      k.pipe(C.steel, [[hx - W / 2, 1.2, hz + 0.5], [-0.72, 1.2, hz + 0.5], [-0.72, 0.08, hz + 0.5]], 0.04);
      k.flange(C.castD, -0.72, 0.7, hz + 0.5, 0.07, '+y', 6);
      // Lüfterrad
      var f = new Kit();
      f.cyl(C.castD, 0, 0, 0, 0.07, 0.06, 10, { c: true, cls: 'm' });
      for (i = 0; i < 5; i++) { var a = i / 5 * PI * 2; f.box(C.steel, 0.16 * Math.cos(a), 0, 0.16 * Math.sin(a), 0.22, 0.012, 0.1, { c: true, ry: -a, rx: 0.45, cls: 'm' }); }
      return { st: k.build(), fan: f.build(), glow: glowGeo([[hx + W / 2 + 0.05, 0.24, hz - 0.35, 0.006, 0.2, 0.26]]) };
    },
    inst: function (c, g) {
      var fan = pivot(g, c.fan, 0.1, 1.72, 0.67);
      var glow = mesh(c.glow, glowMat('#ff7a1a', 0), false); g.add(glow);
      var NP = 5, puffs = new T.InstancedMesh(gIco(1), SMOKE(), NP), m4 = new T.Matrix4(), q4 = new T.Quaternion(), p4 = new T.Vector3(), s4 = new T.Vector3();
      puffs.castShadow = false; puffs.instanceMatrix.setUsage(T.DynamicDrawUsage); g.add(puffs);
      var R = runner(), ph = 0;
      return function (dt, st) {
        var v = R.step(dt, st);
        fan.rotation.y += dt * v * 9;
        glow.material = glowMat('#ff7a1a', 0.1 + 0.9 * v * (0.8 + 0.2 * Math.sin(R.t * 9)));
        ph += dt * (0.1 + 0.25 * v);
        for (var i = 0; i < NP; i++) {
          var q = (ph + i / NP) % 1, s = (0.1 + q * 0.34) * Math.min(1, v * 1.5) * (q > 0.8 ? (1 - q) / 0.2 : 1);
          q4.setFromAxisAngle(UP, q * 3);
          puffs.setMatrixAt(i, m4.compose(p4.set(0.85 + q * 0.5, 3.2 + q * 1.4, -0.9 + q * 0.2), q4, s4.setScalar(Math.max(s, 1e-4))));
        }
        puffs.instanceMatrix.needsUpdate = true;
      };
    }
  };
  var _smoke = null;
  function SMOKE() { return _smoke || (_smoke = new T.MeshStandardMaterial({ color: lin('#bdbab4'), transparent: true, opacity: 0.7, roughness: 1, depthWrite: false })); }

  // Strommast: verzinktes Stahlrohr, Querträger, Isolatoren
  B.pole = {
    build: function () {
      var k = new Kit(), i, z;
      k.cyl(C.conc, 0, 0, 0, 0.17, 0.12, 12, { cls: 'c' });
      for (i = 0; i < 4; i++) k.bolt(Math.cos(i * HP + 0.78) * 0.12, 0.12, Math.sin(i * HP + 0.78) * 0.12, '+y', 0.014);
      k.cyl(C.castD, 0, 0.12, 0, 0.09, 0.03, 12, { cls: 'm' });
      k.cyl('#a2a7aa', 0, 0.15, 0, 0.055, 1.6, 10, { top: 0.72, cls: 'm' });
      k.cyl('#ffffff', 0, 0.3, 0, 0.057, 0.26, 10, { cls: 'hz' });
      for (i = 0; i < 6; i++) k.box(C.steelD, 0, 0.6 + i * 0.16, 0, 0.012, 0.012, 0.13, { c: true, ry: i % 2 ? 0 : HP, cls: 'm' });
      k.box(C.hazY, 0.047, 0.75, 0, 0.004, 0.11, 0.11, { rx: PI / 4, cls: 'b' });
      k.box(C.hazK, 0.05, 0.75, 0, 0.004, 0.06, 0.012, { cls: 'b' });
      k.box(ICON.pole, -0.045, 0.9, 0, 0.008, 0.05, 0.07, { cls: 'b' });
      k.box(C.steelD, 0, 1.68, 0, 0.06, 0.07, 0.76, { cls: 'm' });
      k.beam(C.steelD, [0, 1.42, 0], [0, 1.68, 0.26], 0.03, { cls: 'm' });
      k.beam(C.steelD, [0, 1.42, 0], [0, 1.68, -0.26], 0.03, { cls: 'm' });
      [-0.32, 0.32].forEach(function (z) {
        k.cyl('#9a9690', 0, 1.75, z, 0.018, 0.13, 8, { cls: 'b' });
        for (i = 0; i < 3; i++) k.cyl('#b9b4a8', 0, 1.77 + i * 0.035, z, 0.034, 0.012, 10, { cls: 'b' });
      });
      k.cyl('#9a9690', 0, 1.75, 0, 0.02, 0.2, 8, { cls: 'b' });
      for (i = 0; i < 4; i++) k.cyl('#b9b4a8', 0, 1.79 + i * 0.04, 0, 0.038, 0.012, 10, { cls: 'b' });
      k.cyl(C.steelD, 0, 1.97, 0, 0.025, 0.04, 8, { cls: 'm' });
      return { st: k.build() };
    },
    inst: function () { return function () {}; }
  };

  // Hauptquartier: Verwaltungsbau aus Beton und Stahl, 4 Annahme-Tore
  B.hq = {
    build: function () {
      var acc = ICON.hq, k = new Kit(), i, s, j;
      foundation(k, 5, 5); docks(k, 'hq', 0.95);
      k.rbox(C.concL, 0, 0.08, 0, 4.3, 0.03, 4.3, 0.2, { cls: 'c' });
      k.box('#b4b8bb', 0, 0.11, 0, 2.9, 1.28, 2.9, { cls: 'p' });
      k.box(C.concD, 0, 0.11, 0, 2.96, 0.14, 2.96, { cls: 'c' });
      for (s = 0; s < 4; s++) {
        k.at(0, 0, -s * HP);
        // Tor über dem Dock, Fensterband, Säulen
        k.box(C.castD, 1.47, 0.11, 0, 0.04, 0.82, 0.9, { cls: 'p' });
        for (i = 0; i < 10; i++) k.box(C.paint, 1.495, 0.16 + i * 0.075, 0, 0.01, 0.04, 0.8, { cls: 'p' });
        k.haz(1.5, 0.11, 0.49, 0.05, 0.84, 0.08); k.haz(1.5, 0.11, -0.49, 0.05, 0.84, 0.08);
        [-1, 1].forEach(function (sd) {
          k.box(C.glass, 1.455, 0.62, sd * 0.98, 0.01, 0.34, 0.66, { cls: 'm' });
          for (j = 0; j < 3; j++) k.box('#f0d49a', 1.46, 0.66, sd * (0.76 + j * 0.22), 0.008, 0.26, 0.16, { cls: 'g' });
          for (j = 0; j < 4; j++) k.box(C.castD, 1.465, 0.62, sd * (0.65 + j * 0.22), 0.012, 0.34, 0.025, { cls: 'p' });
        });
        k.box(C.castD, 1.47, 1.39, 0, 0.06, 0.04, 2.98, { cls: 'p' });
        k.box(acc, 1.475, 1.3, 0, 0.012, 0.05, 2.9, { cls: 'b' });
        k.box(C.cast, 1.42, 0.11, 1.42, 0.12, 1.34, 0.12, { cls: 'm' });
        k.box(C.hazY, 1.5, 1.05, 0, 0.012, 0.1, 0.7, { cls: 'b' });
        k.box(C.dark, 1.506, 1.07, 0, 0.004, 0.06, 0.55, { cls: 'b' });
        k.rivets([1.452, 1.25, -1.3], [1.452, 1.25, 1.3], 12, '+x');
      }
      k.reset();
      // Dach und Obergeschoss
      k.box(C.castD, 0, 1.39, 0, 3.0, 0.06, 3.0, { cls: 'p' });
      k.box('#7d8287', 0, 1.39, 0, 2.86, 0.07, 2.86, { cls: 'p' });
      k.box('#c4c7c9', 0, 1.45, 0, 1.9, 0.82, 1.9, { cls: 'p' });
      for (s = 0; s < 4; s++) {
        k.at(0, 0, -s * HP);
        k.box(C.glass, 0.955, 1.68, 0, 0.01, 0.3, 1.6, { cls: 'm' });
        for (j = 0; j < 4; j++) k.box('#f0d49a', 0.96, 1.71, -0.6 + j * 0.4, 0.008, 0.24, 0.3, { cls: 'g' });
        for (j = 0; j < 5; j++) k.box(C.castD, 0.963, 1.68, -0.8 + j * 0.4, 0.012, 0.3, 0.03, { cls: 'p' });
        k.box(C.cast, 0.92, 1.45, 0.92, 0.08, 0.86, 0.08, { cls: 'm' });
      }
      k.reset();
      k.box(C.castD, 0, 2.27, 0, 1.98, 0.07, 1.98, { cls: 'p' });
      k.box('#7d8287', 0, 2.29, 0, 1.86, 0.06, 1.86, { cls: 'p' });
      // Klimageräte
      [[-0.45, 0.35], [0.4, -0.45]].forEach(function (p) {
        k.box(C.paintL, p[0], 2.33, p[1], 0.5, 0.22, 0.36, { cls: 'p' });
        k.cyl(C.dark, p[0] - 0.1, 2.551, p[1], 0.12, 0.005, 14, { cls: 'b' });
        k.cyl(C.dark, p[0] + 0.12, 2.551, p[1], 0.1, 0.005, 14, { cls: 'b' });
        k.grille(p[0], 2.36, p[1] + 0.185, 0.4, 0.14, '+z', 4);
      });
      k.box(C.paintD, -1.0, 1.46, 1.0, 0.5, 0.2, 0.4, { cls: 'p' });
      k.pipe(C.steel, [[-1.0, 1.66, 1.0], [-1.0, 1.8, 1.0], [-0.95, 1.8, 0.75]], 0.04);
      // Antennenmast mit Schüssel (Kabelanschluss oben)
      var ax = 1.1, az = -1.1;
      k.box(C.castD, ax, 1.45, az, 0.3, 0.08, 0.3, { cls: 'p' });
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (p) { k.beam(C.steelD, [ax + p[0] * 0.12, 1.5, az + p[1] * 0.12], [ax + p[0] * 0.03, 2.9, az + p[1] * 0.03], 0.025, { cls: 'm' }); });
      for (i = 0; i < 5; i++) { var yy = 1.6 + i * 0.26, w = 0.24 - i * 0.04; k.box(C.steelD, ax, yy, az, w, 0.015, w, { cls: 'm' }); }
      k.box(C.lampR, ax, 2.9, az, 0.05, 0.05, 0.05, { cls: 'g' });
      // Fahnenmast und Poller
      k.cyl(C.conc, 2.05, 0.11, 2.05, 0.1, 0.06, 10, { cls: 'c' });
      k.cyl(C.steelL, 2.05, 0.17, 2.05, 0.025, 2.2, 8, { cls: 'm' });
      k.put(gSphere(8, 6), C.steelL, 2.05, 2.38, 2.05, 0.04, 0.04, 0.04, { cls: 'm' });
      [[-1.9, 1.3], [-1.3, 1.9], [1.3, -1.9], [1.9, -1.3], [-1.9, -1.3], [-1.3, -1.9], [1.3, 1.9]].forEach(function (p) {
        k.cyl('#ffffff', p[0], 0.11, p[1], 0.05, 0.3, 10, { cls: 'hz' });
        k.cyl(C.dark, p[0], 0.41, p[1], 0.052, 0.03, 10, { cls: 'b' });
      });
      var d = new Kit();
      d.box(C.dark, 0, 0, 0, 0.08, 0.12, 0.08);
      d.cyl(C.paintL, 0.08, 0.26, 0, 0.3, 0.06, 16, { c: true, top: 0.6, rz: -1.0 });
      d.cyl(C.steelL, 0.06, 0.25, 0, 0.06, 0.12, 10, { c: true, rz: -1.0 });
      d.beam(C.steelD, [0.06, 0.25, 0], [0.32, 0.42, 0], 0.025);
      var fl = new Kit();
      fl.box(acc, 0.3, -0.2, 0, 0.56, 0.36, 0.015, { cls: 'b' });
      fl.box('#f0ede4', 0.3, -0.07, 0, 0.56, 0.06, 0.018, { cls: 'b' });
      return { st: k.build(), dish: d.build(), flag: fl.build() };
    },
    inst: function (c, g) {
      var dish = pivot(g, c.dish, 1.1, 2.3, -1.1);
      var flag = pivot(g, c.flag, 2.05, 2.35, 2.05);
      var t = 0;
      return function (dt, st) {
        var v = st && st.sat != null ? 0.4 + 0.6 * clamp(st.sat, 0, 1) : 1;
        t += dt;
        dish.rotation.y += dt * 0.6 * v;
        flag.rotation.y = 0.5 + Math.sin(t * 1.7) * 0.25;
        flag.rotation.x = Math.sin(t * 2.3) * 0.06;
      };
    }
  };

  // Verkaufsterminal: Annahmetrichter mit Gitterrost, Wiegehaus, drehendes Schild
  B.sell = {
    build: function () {
      var acc = ICON.sell, k = new Kit(), i, s;
      foundation(k, 3, 3); docks(k, 'sell', 0.5);
      // Annahmetrichter
      k.box(C.cast, -0.22, 0.08, 0, 1.3, 0.5, 1.3, { cls: 'p' });
      k.rivets([-0.85, 0.48, 0.652], [0.41, 0.48, 0.652], 7, '+z'); k.rivets([-0.85, 0.48, -0.652], [0.41, 0.48, -0.652], 7, '-z');
      hopper(k, -0.22, 0, 0.86, 1.2, 0.8, 0.3);
      k.box(C.hole, -0.22, 0.83, 0, 1.08, 0.01, 1.08, { cls: 'b' });
      for (i = 0; i < 9; i++) k.box(C.castD, -0.22 - 0.48 + i * 0.12, 0.84, 0, 0.025, 0.03, 1.08, { cls: 'm' });
      k.box(C.castD, -0.22, 0.84, 0, 1.08, 0.03, 0.025, { cls: 'm' });
      k.haz(-0.22, 0.86, 0.6, 1.2, 0.02, 0.06); k.haz(-0.22, 0.86, -0.6, 1.2, 0.02, 0.06);
      // Wiegehaus vorn
      k.box(C.paintL, 0.92, 0.08, 0, 0.5, 0.95, 1.5, { cls: 'p' });
      k.box(C.castD, 0.92, 1.03, 0, 0.62, 0.05, 1.62, { cls: 'p' });
      k.box(C.glass, 1.172, 0.5, 0.1, 0.01, 0.34, 0.9, { cls: 'm' });
      k.box('#f0d49a', 1.176, 0.52, -0.1, 0.006, 0.28, 0.35, { cls: 'g' });
      k.box(C.screen, 1.176, 0.52, 0.35, 0.006, 0.22, 0.3, { cls: 'g' });
      for (i = 0; i < 4; i++) k.box(C.castD, 1.18, 0.5, -0.35 + i * 0.3, 0.01, 0.34, 0.025, { cls: 'p' });
      k.box(C.castD, 1.172, 0.08, -0.55, 0.012, 0.6, 0.26, { cls: 'p' });
      k.box(C.hazY, 1.178, 0.3, -0.48, 0.006, 0.03, 0.03, { cls: 'b' });
      k.grille(0.92, 0.25, 0.755, 0.3, 0.2, '+z', 4);
      k.grille(0.92, 0.25, -0.755, 0.3, 0.2, '-z', 4);
      k.haz(1.25, 0.08, 0.8, 0.08, 0.5, 0.08); k.haz(1.25, 0.08, -0.8, 0.08, 0.5, 0.08);
      // Schildmast
      k.cyl(C.castD, 0.92, 1.08, 0, 0.04, 0.42, 10, { cls: 'm' });
      beaconBase(k, 0.92, 1.08, 0.6);
      var sg = new Kit();
      sg.box(C.castD, 0, 0, 0, 0.06, 0.4, 0.62);
      for (s = -1; s <= 1; s += 2) {
        sg.box(acc, s * 0.032, 0.03, 0, 0.006, 0.34, 0.56, { cls: 'b' });
        sg.cylX('#f0ede4', s * 0.036, 0.2, 0, 0.11, 0.004, 18, { cls: 'b' });
        sg.cylX(acc, s * 0.038, 0.2, 0, 0.075, 0.004, 18, { cls: 'b' });
        sg.box('#f0ede4', s * 0.04, 0.2, 0, 0.004, 0.11, 0.025, { cls: 'b' });
      }
      return { st: k.build(), sign: sg.build() };
    },
    inst: function (c, g) {
      var sgn = pivot(g, c.sign, 0.92, 1.5, 0);
      var bc = beacon(g, C.lampG, 0.92, 1.08, 0.6);
      var R = runner();
      return function (dt, st) {
        var v = R.step(dt, st);
        sgn.rotation.y += dt * (0.4 + v * 2.5);
        bc(dt, v > 0.05);
      };
    }
  };

  // Splitter / Zusammenführer: flaches Stahlgehäuse mit Drehscheibe
  function junction(type, extra) {
    return {
      build: function () {
        var acc = ICON[type], k = new Kit(), d = DEF[type], i;
        k.rbox(C.cast, 0, 0, 0, 0.94, 0.2, 0.94, 0.08, { cls: 'p' });
        k.rbox(C.castD, 0, 0.2, 0, 0.9, 0.012, 0.9, 0.07, { cls: 'm' });
        var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
        for (i = 0; i < 4; i++) {
          k.cyl('#ffffff', P[i][0] * 0.39, 0.0, P[i][1] * 0.39, 0.05, 0.3, 10, { cls: 'hz' });
          k.cyl(C.castD, P[i][0] * 0.39, 0.3, P[i][1] * 0.39, 0.055, 0.025, 10, { cls: 'p' });
          k.bolt(P[i][0] * 0.3, 0.212, P[i][1] * 0.3, '+y', 0.014);
        }
        for (i = 0; i < 4; i++) {
          k.at(0, 0, -i * HP);
          k.box(C.hole, 0.465, 0.05, 0, 0.012, 0.13, 0.52, { cls: 'b' });
          k.cylZ(C.steel, 0.44, 0.2, 0, 0.025, 0.5, 8, { cls: 'm' });
          k.reset();
        }
        d.ins.forEach(function (p) { k.at(0, 0, -p[2] * HP); k.put(gArrow(), C.inA, 0.36, 0.214, 0, 0.14, 1, 0.12, { ry: PI, cls: 'b' }); k.reset(); });
        d.outs.forEach(function (p) { k.at(0, 0, -p[2] * HP); k.put(gArrow(), C.outA, 0.36, 0.214, 0, 0.14, 1, 0.12, { cls: 'b' }); k.reset(); });
        k.box(acc, -0.47, 0.06, 0.3, 0.006, 0.06, 0.1, { cls: 'b' });
        if (extra) extra(k);
        var t = new Kit();
        t.cyl(C.steel, 0, 0, 0, 0.25, 0.018, 20, { cls: 'm' });
        for (i = 0; i < 3; i++) t.box(C.castD, 0.12 * Math.cos(i * PI * 2 / 3), 0.018, 0.12 * Math.sin(i * PI * 2 / 3), 0.22, 0.03, 0.03, { ry: -i * PI * 2 / 3, cls: 'm' });
        t.cyl(C.dark, 0, 0.018, 0, 0.05, 0.03, 10, { cls: 'm' });
        return { st: k.build(), disc: t.build() };
      },
      inst: function (c, g) {
        var disc = pivot(g, c.disc, 0, 0.212, 0), R = runner();
        return function (dt, st) { var v = R.step(dt, st); disc.rotation.y += dt * v * (type === 'splitter' ? 3 : -3); };
      }
    };
  }
  B.splitter = junction('splitter');
  B.merger = junction('merger');

  // Lager: Stahlbunker mit Steifen, Trichterdach, Leiter, Füllstandsanzeige
  B.storage = {
    build: function () {
      var acc = ICON.storage, k = new Kit(), i, s;
      foundation(k, 2, 3); docks(k, 'storage', 0.35);
      k.box(C.paint, 0, 0.08, 0, 1.24, 1.02, 2.5, { cls: 'p' });
      for (i = 0; i <= 8; i++) for (s = -1; s <= 1; s += 2) k.box(C.paintD, s * 0.632, 0.1, -1.2 + i * 0.3, 0.025, 0.98, 0.05, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) { k.box(C.paintD, 0, 0.1, s * 1.262, 1.2, 0.98, 0.025, { cls: 'p' }); }
      k.box(C.castD, 0, 0.08, 0, 1.3, 0.08, 2.56, { cls: 'p' });
      k.box(C.castD, 0, 1.06, 0, 1.3, 0.06, 2.56, { cls: 'p' });
      k.put(gFrustum4(0.5), C.paintL, 0, 1.24, 0, 0.62 * 1.414, 0.3, 1.25 * 1.414, { cls: 'p' });
      k.box(C.castD, 0, 1.39, 0, 0.5, 0.06, 1.0, { cls: 'p' });
      k.box(C.cast, 0, 1.45, 0.1, 0.3, 0.04, 0.4, { cls: 'm' });
      k.haz(0, 1.45, -0.25, 0.4, 0.03, 0.12);
      k.railing([[-0.6, -1.22], [0.6, -1.22], [0.6, 1.22], [-0.6, 1.22], [-0.6, -1.22]], 1.12, 0.26);
      k.ladder(0.3, 1.29, 0.08, 1.38, '+z');
      // Füllstandsanzeige und Schild vorn
      k.box(C.castD, 0.645, 0.25, -0.55, 0.012, 0.7, 0.1, { cls: 'p' });
      sign(k, acc, 0.645, 0.6, 0.55, 0.22, 0.12, '+x');
      k.box(C.dark, -0.645, 0.25, 0.6, 0.012, 0.5, 0.4, { cls: 'b' });
      return { st: k.build() };
    },
    inst: function (c, g) {
      var lamp = glowBox(g, C.lampG, 0.655, 0.27, -0.55, 0.012, 0.66, 0.06);
      var slot = outSlot(g, 0.9, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st);
        lamp.material = glowMat(C.lampG, 0.15 + 0.85 * v);
        slot(st && st.outItem);
      };
    }
  };

  // Farm: Acker mit Weizenreihen (instanziert, Wachstum je Pflanze), Silo, Erntemaschine fährt die Reihen ab
  var FARM = { rows: 6, per: 9, z0: -1.0, dz: 0.4, xa: -1.22, xb: 0.62 };
  function wheatGeo() {
    return G('wheat', function () {
      var k = new Kit('b'), r = rng(88), i;
      for (i = 0; i < 7; i++) {
        var a = r() * PI * 2, d = r() * 0.045, tx = (r() - 0.5) * 0.35, tz = (r() - 0.5) * 0.35, h = 0.24 + r() * 0.07;
        var x = Math.cos(a) * d, z = Math.sin(a) * d;
        k.put(gCyl(4), '#d9d6c4', x + tx * h / 2, h / 2, z + tz * h / 2, 0.006, h, 0.006, { rx: tz, rz: -tx });
        k.put(gOcta(), '#fff6d8', x + tx * h, h + 0.03, z + tz * h, 0.016, 0.045, 0.016, { rx: tz, rz: -tx });
        if (i < 4) k.box('#c9d0b0', x + tx * h * 0.3, h * 0.3, z + tz * h * 0.3, 0.008, 0.12, 0.025, { c: true, rx: tz + (r() - 0.5) * 0.9, rz: -tx + (r() - 0.5) * 0.9, ry: r() * 3 });
      }
      return merge(k.parts.b, 'b');
    });
  }
  var _wMat = null;
  function wheatMat() { return _wMat || (_wMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })); }
  var WC = { young: lin('#4f8a2e'), mid: lin('#8fae3c'), ripe: lin('#d8ad3e'), stub: lin('#a8905c') };
  function bez(a, b, c, d, t) { var u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }
  // Position der Erntemaschine: Reihe j (0..∞), Fortschritt f in der Reihe
  function farmPos(j, f, out) {
    var R = FARM, n = R.rows, row = j % n, dir = row % 2 ? -1 : 1, z = R.z0 + row * R.dz;
    var xs = dir > 0 ? R.xa : R.xb, xe = dir > 0 ? R.xb : R.xa;
    if (f < 0.82) { out.x = xs + (xe - xs) * smooth(f / 0.82) * 0.15 + (xe - xs) * (f / 0.82) * 0.85; out.z = z; out.row = row; out.cut = true; return out; }
    var nr = (row + 1) % n, nz = R.z0 + nr * R.dz, u = (f - 0.82) / 0.18, o = 0.3 * dir;
    out.x = bez(xe, xe + o, xe + o, xe, u); out.z = bez(z, z, nz, nz, u); out.row = row; out.cut = false;
    return out;
  }
  B.farm = {
    build: function () {
      var acc = ICON.farm, k = new Kit(), r = rng(77), i, j, s;
      k.rbox(C.concD, 0, 0, 0, 2.95, 0.07, 2.95, 0.06, { cls: 'c' });
      docks(k, 'farm', 0.45);
      k.box(C.soil, -0.28, 0.07, 0, 2.3, 0.04, 2.82, { cls: 'b' });
      for (j = 0; j < FARM.rows; j++) {
        var z = FARM.z0 + j * FARM.dz;
        k.box(C.soilD, -0.28, 0.11, z, 2.24, 0.035, 0.16, { cls: 'b', jit: 0.05 });
        k.box('#5a4130', -0.28, 0.108, z + FARM.dz / 2, 2.24, 0.01, 0.05, { cls: 'b' });
      }
      // Bewässerungsrohr hinten
      k.pipe(C.steel, [[-1.38, 0.18, -1.38], [-1.38, 0.18, 1.38]], 0.025);
      for (i = 0; i < 4; i++) { k.box(C.castD, -1.38, 0.07, -1.2 + i * 0.8, 0.04, 0.12, 0.04, { cls: 'p' }); k.cyl(C.steelD, -1.38, 0.2, -1.2 + i * 0.8 + 0.4, 0.015, 0.12, 6, { cls: 'm' }); }
      // Holzzaun seitlich
      for (s = -1; s <= 1; s += 2) {
        for (i = 0; i < 6; i++) k.box(C.woodD, -1.38 + i * 0.4, 0.07, s * 1.42, 0.05, 0.28, 0.05, { cls: 'b' });
        k.box(C.wood, -0.38, 0.28, s * 1.42, 2.0, 0.035, 0.03, { cls: 'b' });
        k.box(C.wood, -0.38, 0.17, s * 1.42, 2.0, 0.035, 0.03, { cls: 'b' });
      }
      // Getreidesilo vorn rechts mit Förderschnecke zum Ausgang
      var sx = 1.08, sz = 0.95;
      k.box(C.conc, sx, 0.07, sz, 0.66, 0.08, 0.66, { cls: 'c' });
      k.cyl(C.steelL, sx, 0.15, sz, 0.28, 1.05, 20, { cls: 'm' });
      for (i = 0; i < 5; i++) k.cyl(C.steel, sx, 0.25 + i * 0.2, sz, 0.285, 0.02, 20, { cls: 'm' });
      k.cyl(C.steel, sx, 1.2, sz, 0.3, 0.22, 20, { top: 0.15, cls: 'm' });
      k.ladder(sx - 0.29, sz, 0.15, 1.2, '-x', 0.1);
      sign(k, acc, sx + 0.22, 0.5, sz - 0.18, 0.12, 0.08, '+x');
      k.beam(C.steelD, [sx - 0.05, 0.25, sz - 0.25], [1.25, 0.62, 0.2], 0.07, { round: true, seg: 10, cls: 'm' });
      // Maschinenhalle vorn links
      k.box(C.paint, 1.06, 0.07, -0.95, 0.62, 0.5, 0.62, { cls: 'p' });
      k.put(gWedge(), C.castD, 1.06, 0.69, -0.95, 0.7, 0.24, 0.7, { ry: HP, cls: 'p' });
      k.box(C.castD, 1.375, 0.07, -0.95, 0.01, 0.38, 0.36, { cls: 'p' });
      for (i = 0; i < 6; i++) k.box(C.paintD, 1.382, 0.1 + i * 0.055, -0.95, 0.006, 0.025, 0.32, { cls: 'p' });
      // Erntemaschine
      var body = new Kit('p');
      body.box(C.olive, 0, 0.1, 0, 0.36, 0.09, 0.2);
      body.box(C.olive, 0.07, 0.19, 0, 0.18, 0.1, 0.16);
      body.grille(0.161, 0.2, 0, 0.12, 0.07, '+x', 3);
      body.box(C.oliveD, -0.08, 0.19, 0, 0.17, 0.03, 0.2);
      body.box(C.dark, -0.08, 0.22, 0, 0.15, 0.16, 0.17);
      body.box(C.olive, -0.08, 0.22, 0.0, 0.16, 0.05, 0.18);
      body.box(C.oliveD, -0.08, 0.38, 0, 0.19, 0.025, 0.21);
      body.box(C.lampA, -0.08, 0.405, 0, 0.03, 0.025, 0.03, { cls: 'g' });
      body.cyl(C.dark, 0.12, 0.29, 0.06, 0.012, 0.14, 6);
      body.box(C.olive, -0.17, 0.19, 0, 0.06, 0.14, 0.14);
      // Schneidwerk vorn
      body.box(C.rail, 0.25, 0.04, 0, 0.1, 0.05, 0.46);
      body.box(C.dark, 0.3, 0.04, 0, 0.02, 0.02, 0.44);
      for (i = 0; i < 9; i++) body.box(C.steelL, 0.31, 0.04, -0.2 + i * 0.05, 0.03, 0.01, 0.012);
      body.box(C.castD, 0.25, 0.09, 0.23, 0.12, 0.1, 0.012); body.box(C.castD, 0.25, 0.09, -0.23, 0.12, 0.1, 0.012);
      body.beam(C.oliveD, [0.12, 0.13, 0], [0.22, 0.08, 0], 0.04);
      var ra = new Kit('b'), fa = new Kit('b');
      [-1, 1].forEach(function (sd) {
        ra.cylZ(C.rubber, 0, 0, sd * 0.12, 0.1, 0.06, 12); ra.cylZ(C.castL, 0, 0, sd * 0.152, 0.055, 0.006, 10);
        for (i = 0; i < 6; i++) ra.box(C.dark, 0.095 * Math.cos(i * PI / 3), 0.095 * Math.sin(i * PI / 3), sd * 0.12, 0.025, 0.025, 0.065, { rz: i * PI / 3 });
        fa.cylZ(C.rubber, 0, 0, sd * 0.1, 0.06, 0.045, 10); fa.cylZ(C.castL, 0, 0, sd * 0.124, 0.032, 0.006, 8);
      });
      var reel = new Kit('p');
      reel.cylZ(C.castD, 0, 0, 0, 0.012, 0.46, 6);
      for (i = 0; i < 4; i++) { var a = i * HP; reel.box(C.rail, 0.055 * Math.cos(a), 0.055 * Math.sin(a), 0, 0.012, 0.012, 0.42); reel.box(C.castD, 0.028 * Math.cos(a), 0.028 * Math.sin(a), 0.2, 0.06, 0.008, 0.008, { rz: a }); reel.box(C.castD, 0.028 * Math.cos(a), 0.028 * Math.sin(a), -0.2, 0.06, 0.008, 0.008, { rz: a }); }
      return { st: k.build(), body: body.build({ b: 'p', m: 'p', g: 'p' }), ra: ra.build(), fa: fa.build(), reel: reel.build() };
    },
    inst: function (c, g) {
      var R = FARM, n = R.rows * R.per, i;
      var wh = new T.InstancedMesh(wheatGeo(), wheatMat(), n);
      wh.castShadow = true; wh.receiveShadow = true; wh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      var px = [], pz = [], rot = [], age = [], col = new T.Color(), m4 = new T.Matrix4(), q = new T.Quaternion(), v3 = new T.Vector3(), sc = new T.Vector3(), r = rng(5);
      for (i = 0; i < n; i++) {
        var row = Math.floor(i / R.per), c2 = i % R.per;
        px.push(-1.25 + c2 * 0.235 + (r() - 0.5) * 0.04); pz.push(R.z0 + row * R.dz + (r() - 0.5) * 0.05); rot.push(r() * 6);
        age.push(((R.rows - row) % R.rows) / R.rows * 0.95 + 0.05);
        wh.setColorAt(i, WC.ripe);
      }
      g.add(wh);
      var tr = new T.Group(); tr.scale.setScalar(1.3); g.add(tr); inst(c.body, tr);
      var ra = pivot(tr, c.ra, -0.08, 0.1, 0), fa = pivot(tr, c.fa, 0.13, 0.06, 0), reel = pivot(tr, c.reel, 0.27, 0.15, 0);
      var Rn = runner(), lastP = null, rowN = 0, fr = 0, pos = {}, pos2 = {};
      function upd() {
        for (var i = 0; i < n; i++) {
          var a = clamp(age[i], 0, 1), h, w;
          if (a < 0.08) { h = 0.18; w = 0.8; col.copy(WC.stub); }
          else {
            var u = (a - 0.08) / 0.92;
            h = 0.25 + 0.75 * smooth(Math.min(1, u * 1.4)); w = 0.6 + 0.4 * Math.min(1, u * 1.5);
            if (u < 0.5) col.copy(WC.young).lerp(WC.mid, u / 0.5); else col.copy(WC.mid).lerp(WC.ripe, Math.min(1, (u - 0.5) / 0.35));
          }
          q.setFromAxisAngle(UP, rot[i]);
          m4.compose(v3.set(px[i], 0.11, pz[i]), q, sc.set(w, h, w));
          wh.setMatrixAt(i, m4); wh.setColorAt(i, col);
        }
        wh.instanceMatrix.needsUpdate = true; if (wh.instanceColor) wh.instanceColor.needsUpdate = true;
      }
      function place() {
        farmPos(rowN, fr, pos); farmPos(rowN, Math.min(0.999, fr + 0.01), pos2);
        var dx = pos2.x - pos.x, dz = pos2.z - pos.z;
        tr.position.set(pos.x, 0.07, pos.z);
        if (dx * dx + dz * dz > 1e-9) tr.rotation.y = -Math.atan2(dz, dx);
      }
      upd(); place();
      return function (dt, st) {
        var v = Rn.step(dt, st), d;
        if (st && typeof st.prog === 'number') {
          if (lastP === null) lastP = st.prog;
          d = st.prog - lastP; if (d < -0.3) { d += 1; } lastP = st.prog;
          if (d < 0) d = 0;
        } else d = dt * v * 0.25;
        fr += d;
        while (fr >= 1) { fr -= 1; rowN++; }
        for (var i = 0; i < n; i++) age[i] += d / R.rows;
        place();
        if (pos.cut) {
          var hx = pos.x + Math.cos(-tr.rotation.y) * 0.36;
          for (i = pos.row * R.per; i < (pos.row + 1) * R.per; i++) if (Math.abs(px[i] - hx) < 0.1) age[i] = 0;
        }
        var sp = v * 2.2;
        ra.rotation.z -= dt * sp * 4; fa.rotation.z -= dt * sp * 6.5; reel.rotation.z -= dt * v * 6;
        upd();
      };
    }
  };

  // Förderkorb (Aufzug)
  function cage() {
    var k = new Kit('p'), i;
    k.box(C.castD, 0, 0, 0, 0.66, 0.05, 0.66);
    k.box(C.castD, 0, 0.62, 0, 0.66, 0.05, 0.66);
    var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (i = 0; i < 4; i++) k.box(C.rail, P[i][0] * 0.3, 0.05, P[i][1] * 0.3, 0.05, 0.57, 0.05);
    for (i = -2; i <= 2; i++) { k.box(C.steelD, i * 0.12, 0.05, 0.31, 0.012, 0.57, 0.012, { cls: 'm' }); k.box(C.steelD, i * 0.12, 0.05, -0.31, 0.012, 0.57, 0.012, { cls: 'm' }); }
    k.box(C.steel, 0, 0.32, 0.31, 0.6, 0.025, 0.02, { cls: 'm' }); k.box(C.steel, 0, 0.32, -0.31, 0.6, 0.025, 0.02, { cls: 'm' });
    k.box(C.wood, 0.05, 0.05, 0, 0.3, 0.22, 0.3); k.box(C.woodD, 0.05, 0.27, 0, 0.26, 0.02, 0.26);
    k.box('#ffffff', 0, 0.67, 0, 0.3, 0.06, 0.12, { cls: 'hz' });
    return k.build({ m: 'p', b: 'p' });
  }
  // Förderturm-Gerüst: 4 Stützen mit Kreuzverbänden (Mitte cx, Fuß halbe Breite a, Kopf b, Höhe h)
  function tower(k, cx, cz, a, b, y0, h, col) {
    var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]], i, lv, n = 3;
    for (i = 0; i < 4; i++) {
      k.beam(col, [cx + P[i][0] * a, y0, cz + P[i][1] * a], [cx + P[i][0] * b, y0 + h, cz + P[i][1] * b], 0.08);
      k.box(C.castD, cx + P[i][0] * a, y0, cz + P[i][1] * a, 0.16, 0.04, 0.16);
      k.bolt(cx + P[i][0] * a + 0.05, y0 + 0.04, cz + P[i][1] * a + 0.05, '+y', 0.014);
    }
    for (lv = 0; lv < n; lv++) {
      var ya = y0 + h * lv / n + 0.05, yb = y0 + h * (lv + 1) / n, sa = a + (b - a) * lv / n, sb = a + (b - a) * (lv + 1) / n;
      for (i = 0; i < 4; i++) {
        var p = P[i], q = P[(i + 1) % 4];
        k.beam(shade(col, 1.15), [cx + p[0] * sb, yb, cz + p[1] * sb], [cx + q[0] * sb, yb, cz + q[1] * sb], 0.05);
        k.beam(shade(col, 0.9), [cx + p[0] * sa, ya, cz + p[1] * sa], [cx + q[0] * sb, yb, cz + q[1] * sb], 0.03);
        k.beam(shade(col, 0.9), [cx + q[0] * sa, ya, cz + q[1] * sa], [cx + p[0] * sb, yb, cz + p[1] * sb], 0.03);
      }
    }
  }

  // Aufzug oben: Förderturm mit Seilscheibe, Fördermaschinenhaus; st.open === false → verschüttete Ruine
  B.lift_top = {
    build: function () {
      var acc = ICON.lift_top, k = new Kit(), i, s, cx = -0.25;
      foundation(k, 3, 3); docks(k, 'lift_top', 0.45);
      k.box(C.concL, cx, 0.08, 0, 1.5, 0.16, 1.5, { cls: 'c' });
      k.box(C.hole, cx, 0.24, 0, 0.92, 0.006, 0.92, { cls: 'b' });
      k.haz(cx, 0.24, 0.53, 1.06, 0.012, 0.12); k.haz(cx, 0.24, -0.53, 1.06, 0.012, 0.12);
      k.haz(cx + 0.53, 0.24, 0, 0.12, 0.012, 0.94); k.haz(cx - 0.53, 0.24, 0, 0.12, 0.012, 0.94);
      tower(k, cx, 0, 0.62, 0.32, 0.24, 2.3, '#5f656b');
      k.box(C.castD, cx, 2.54, 0, 0.8, 0.06, 0.8, { cls: 'm' });
      k.railing([[cx - 0.38, -0.38], [cx + 0.38, -0.38], [cx + 0.38, 0.38], [cx - 0.38, 0.38], [cx - 0.38, -0.38]], 2.6, 0.22);
      for (s = -1; s <= 1; s += 2) { k.box(C.cast, cx, 2.6, s * 0.12, 0.12, 0.25, 0.03); k.cylZ(C.steelD, cx, 2.8, s * 0.12, 0.04, 0.05, 10, { cls: 'm' }); }
      beaconBase(k, cx + 0.33, 2.6, 0.33);
      // Strebe und Seil zum Maschinenhaus
      k.beam('#5f656b', [0.7, 0.08, -0.62], [cx + 0.2, 2.45, -0.2], 0.07);
      k.beam('#5f656b', [1.1, 0.08, -0.62], [cx + 0.25, 2.3, -0.25], 0.05);
      k.beam(C.dark, [0.75, 0.62, -0.9], [cx + 0.05, 3.05, 0], 0.012, { cls: 'b' });
      // Fördermaschinenhaus
      k.box(C.paintL, 0.92, 0.08, -0.95, 0.6, 0.62, 0.58, { cls: 'p' });
      k.put(gWedge(), C.castD, 0.92, 0.82, -0.95, 0.68, 0.24, 0.66, { ry: HP, cls: 'p' });
      k.box(C.glass, 1.225, 0.42, -0.95, 0.01, 0.18, 0.34, { cls: 'm' });
      k.grille(0.92, 0.2, -0.655, 0.3, 0.14, '+z', 4);
      sign(k, acc, 1.225, 0.2, -0.95, 0.16, 0.1, '+x');
      // Band vom Schacht zum Ausgang
      k.box(C.castD, 0.68, 0.08, 0, 0.75, 0.13, 0.5, { cls: 'p' });
      k.box(C.rubber, 0.68, 0.21, 0, 0.75, 0.012, 0.42, { cls: 'b' });
      var sh = new Kit('m');
      sh.cylZ(C.castD, 0, 0, 0, 0.36, 0.05, 24);
      sh.cylZ(C.dark, 0, 0, 0, 0.3, 0.06, 24, { cls: 'b' });
      for (i = 0; i < 6; i++) sh.box(C.steel, 0, 0, 0, 0.58, 0.035, 0.04, { c: true, rz: i * PI / 6 });
      sh.cylZ(C.hazY, 0, 0, 0, 0.07, 0.2, 10, { cls: 'b' });
      // Ruine
      var ru = new Kit('b'), rr = rng(31);
      for (i = 0; i < 16; i++) ru.put(rr() < 0.5 ? gDode() : lumpy(130 + (i % 5), 0.5), rr() < 0.5 ? C.rock : C.rockD, -0.4 + (rr() - 0.5) * 1.6, 0.15 + rr() * 0.15, (rr() - 0.5) * 1.6, 0.12 + rr() * 0.18, 0.1 + rr() * 0.14, 0.12 + rr() * 0.18, { ry: rr() * 6, jit: 0.12 });
      ru.beam(C.rust, [-1.0, 0.3, -0.6], [0.4, 1.1, 0.2], 0.08, { cls: 'p' });
      ru.beam(C.rustD, [0.2, 0.25, -0.8], [-0.6, 0.9, 0.6], 0.07, { cls: 'p' });
      ru.beam('#5f656b', [-0.8, 0.3, 0.7], [-0.4, 1.6, 0.5], 0.08, { cls: 'p' });
      ru.beam(C.rust, [0.3, 0.3, 0.7], [-0.1, 1.2, 0.45], 0.08, { cls: 'p' });
      ru.cylZ(C.rustD, 0.1, 0.25, -0.3, 0.3, 0.05, 18, { rx: HP, rz: 0.3, cls: 'p' });
      for (i = 0; i < 4; i++) ru.box('#ffffff', 0.95, 0.08, -0.6 + i * 0.4, 0.06, 0.45, 0.06, { cls: 'hz' });
      ru.box('#ffffff', 0.96, 0.38, 0, 0.03, 0.1, 1.4, { cls: 'hz' });
      ru.box(C.woodD, 0.96, 0.22, 0, 0.03, 0.08, 1.4);
      var base = new Kit();
      foundation(base, 3, 3);
      base.box(C.concL, -0.25, 0.08, 0, 1.5, 0.16, 1.5, { cls: 'c' });
      k.box(C.dark, -0.25, 0.95, 0.0, 0.012, 1.5, 0.012, { cls: 'b' });
      return { st: k.build(), sheave: sh.build({ b: 'm' }), cage: cage(), ruin: ru.build(), base: base.build() };
    },
    inst: function (c, g) {
      var open = new T.Group(), ruin = new T.Group();
      g.add(open); g.add(ruin);
      inst(c.st, open);
      var sheave = pivot(open, c.sheave, -0.25, 2.8, 0);
      var cageG = pivot(open, c.cage, -0.25, 0.24, 0);
      var bc = beacon(open, C.lampA, 0.08, 2.6, 0.33);
      inst(c.base, ruin); inst(c.ruin, ruin);
      var R = runner();
      return function (dt, st) {
        var isOpen = !(st && st.open === false);
        open.visible = isOpen; ruin.visible = !isOpen;
        if (!isOpen) return;
        var v = R.step(dt, st), s = (R.t * 0.35) % 2, f = s < 1 ? s : 2 - s;
        f = smooth(f);
        cageG.position.y = 0.24 + f * 1.5;
        sheave.rotation.z += dt * v * (s < 1 ? -3 : 3);
        bc(dt, v > 0.05);
      };
    }
  };

  // Aufzug in der Höhle: Schachtgerüst, 4 Eingänge, Lampen
  B.lift_down = {
    build: function () {
      var acc = ICON.lift_down, k = new Kit(), i, s;
      foundation(k, 3, 3); docks(k, 'lift_down', 0.5);
      k.box(C.concL, 0, 0.08, 0, 1.6, 0.16, 1.6, { cls: 'c' });
      k.box(C.hole, 0, 0.24, 0, 0.92, 0.006, 0.92, { cls: 'b' });
      k.haz(0, 0.24, 0.55, 1.1, 0.012, 0.12); k.haz(0, 0.24, -0.55, 1.1, 0.012, 0.12);
      k.haz(0.55, 0.24, 0, 0.12, 0.012, 0.98); k.haz(-0.55, 0.24, 0, 0.12, 0.012, 0.98);
      var P = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      for (i = 0; i < 4; i++) {
        k.box('#5f656b', P[i][0] * 0.66, 0.24, P[i][1] * 0.66, 0.12, 3.4, 0.12);
        k.haz(P[i][0] * 0.66, 0.24, P[i][1] * 0.66, 0.13, 0.35, 0.13);
        k.box(C.castD, P[i][0] * 0.66, 0.24, P[i][1] * 0.66, 0.2, 0.04, 0.2);
        k.rivets([P[i][0] * 0.66 + P[i][0] * 0.061, 0.7, P[i][1] * 0.66], [P[i][0] * 0.66 + P[i][0] * 0.061, 3.4, P[i][1] * 0.66], 8, P[i][0] > 0 ? '+x' : '-x');
      }
      [1.3, 2.3, 3.3].forEach(function (y) {
        for (s = -1; s <= 1; s += 2) { k.box('#6c7278', 0, y, s * 0.66, 1.32, 0.08, 0.08); k.box('#6c7278', s * 0.66, y, 0, 0.08, 0.08, 1.32); }
      });
      for (s = -1; s <= 1; s += 2) {
        k.beam(C.cast, [s * 0.66, 1.38, -0.66], [s * 0.66, 2.3, 0.66], 0.04);
        k.beam(C.cast, [-0.66, 1.38, s * 0.66], [0.66, 2.3, s * 0.66], 0.04);
      }
      k.box(C.castD, 0, 3.64, 0, 1.5, 0.12, 1.5);
      k.rivets([-0.7, 3.7, 0.752], [0.7, 3.7, 0.752], 8, '+z'); k.rivets([0.752, 3.7, -0.7], [0.752, 3.7, 0.7], 8, '+x');
      k.cylZ(C.steelD, 0, 3.92, 0, 0.22, 0.08, 18, { cls: 'm' });
      k.box(C.cast, 0, 3.76, 0.08, 0.08, 0.2, 0.03); k.box(C.cast, 0, 3.76, -0.08, 0.08, 0.2, 0.03);
      // Lampen an den Ecken
      for (i = 0; i < 4; i++) {
        k.box(C.castD, P[i][0] * 0.75, 1.7, P[i][1] * 0.75, 0.1, 0.06, 0.1);
        k.box(C.lampW, P[i][0] * 0.75, 1.66, P[i][1] * 0.75, 0.08, 0.04, 0.08, { cls: 'g' });
      }
      // Bedienpult
      k.box(C.paintL, 0.92, 0.24, 0.92, 0.26, 0.5, 0.26);
      k.box(C.screen, 1.055, 0.56, 0.92, 0.01, 0.12, 0.16, { cls: 'g' });
      sign(k, acc, 0.92, 0.3, 1.055, 0.14, 0.08, '+z');
      k.box(C.dark, 0, 0.95, 0, 0.012, 2.75, 0.012, { cls: 'b' });
      return { st: k.build(), cage: cage() };
    },
    inst: function (c, g) {
      var cageG = pivot(g, c.cage, 0, 0.24, 0), R = runner();
      var bc = beacon(g, C.lampA, 0.6, 3.7, 0.6);
      return function (dt, st) {
        var v = R.step(dt, st);
        var s = (R.t * 0.35) % 2, f = s < 1 ? s : 2 - s;
        cageG.position.y = 0.24 + smooth(f) * 2.4;
        bc(dt, v > 0.05);
      };
    }
  };

  // =====================================================================
  // Nachtrag 3: Flüssigkeiten, Filter, Aufträge
  // =====================================================================
  var _fm = {};
  function fluidMat(fl) {
    var key = fl || 'none';
    if (_fm[key]) return _fm[key];
    var m;
    if (fl === 'oil') m = new T.MeshStandardMaterial({ color: lin('#3a2c22'), emissive: lin('#20150e'), roughness: 0.15, metalness: 0.3 });
    else if (fl === 'water') m = new T.MeshStandardMaterial({ color: lin('#4a9be0'), emissive: lin('#1d5c95'), roughness: 0.2, metalness: 0.1 });
    else m = new T.MeshStandardMaterial({ color: lin('#55595d'), roughness: 0.6 });
    return (_fm[key] = m);
  }
  // Farbe eines Items als Material (Filter-Schild)
  var _im = {};
  function tagMat(id) {
    var key = id && ITEMS[id] ? id : '-';
    if (_im[key]) return _im[key];
    var col = key === '-' ? '#4b5055' : ITEMS[key].color;
    if (key === 'coal') col = '#3a3a42';
    return (_im[key] = new T.MeshStandardMaterial({ color: lin(col), emissive: lin(col).clone().multiplyScalar(key === '-' ? 0 : 0.35), roughness: 0.45, metalness: 0.1 }));
  }
  // Container (1 × 0.42 × 0.42, entlang x), Unterseite bei y
  function contK(k, col, x, y, z, L, cls, w, h) {
    w = w || 0.4; h = h || 0.4;
    L = L || 0.98;
    var i, n = Math.max(4, Math.round(L / 0.075)), dk = shade(col, 0.78), o = { cls: cls || 'p' };
    k.box(col, x, y, z, L, h, w, o);
    for (i = 1; i < n; i++) {
      k.box(dk, x - L / 2 + i * L / n, y + 0.03, z, 0.022, h - 0.06, w + 0.012, o);
    }
    k.box(shade(col, 0.6), x, y + h - 0.025, z, L + 0.01, 0.03, w + 0.016, o);
    k.box(shade(col, 0.6), x, y, z, L + 0.01, 0.03, w + 0.016, o);
    k.box(shade(col, 0.6), x - L / 2, y, z, 0.03, h, w + 0.016, o);
    k.box(shade(col, 0.6), x + L / 2, y, z, 0.03, h, w + 0.016, o);
    for (i = -1; i <= 1; i += 2) k.box(shade(col, 0.5), x + L / 2 + 0.01, y + 0.05, z + i * 0.06, 0.012, h - 0.1, 0.014, o);
  }

  // Brunnenpumpe 2×2: Bohrturm über dem Brunnen, Kreiselpumpe mit Motor, Druckkessel, Wasserzähler
  var WP = { wx: -0.42, wz: 0.38, H: 1.72 };
  B.water_pump = {
    build: function () {
      var acc = ICON.water_pump, k = new Kit(), i, s, t, wx = WP.wx, wz = WP.wz, H = WP.H;
      foundation(k, 2, 2); docks(k, 'water_pump', 0.4);
      // Brunnenkopf
      k.cyl(C.concL, wx, 0.08, wz, 0.33, 0.12, 18, { cls: 'c' });
      k.cyl(C.castD, wx, 0.2, wz, 0.29, 0.035, 18, { cls: 'm' });
      for (i = 0; i < 8; i++) k.bolt(wx + Math.cos(i * PI / 4 + 0.2) * 0.245, 0.235, wz + Math.sin(i * PI / 4 + 0.2) * 0.245, '+y', 0.014);
      k.cyl(C.cast, wx, 0.235, wz, 0.085, 0.2, 12, { cls: 'm' });
      k.flange(C.castD, wx, 0.44, wz, 0.13, '+y', 6);
      k.cyl(C.steelD, wx, 0.455, wz, 0.05, 0.12, 10, { cls: 'm' });
      k.haz(wx, 0.2, wz - 0.33, 0.5, 0.012, 0.06); k.haz(wx + 0.33, 0.2, wz, 0.06, 0.012, 0.5);
      // Bohrturm: vier geneigte Eckstiele mit Verbänden
      var b0 = 0.27, b1 = 0.07, C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      function hw(y) { return b0 + (b1 - b0) * (y - 0.2) / (H - 0.2); }
      C4.forEach(function (p) {
        k.beam(C.cast, [wx + p[0] * b0, 0.2, wz + p[1] * b0], [wx + p[0] * b1, H, wz + p[1] * b1], 0.04, { cls: 'p' });
        k.box(C.castD, wx + p[0] * b0, 0.2, wz + p[1] * b0, 0.08, 0.03, 0.08, { cls: 'm' });
      });
      var LV = [0.62, 1.02, 1.38];
      LV.forEach(function (y, li) {
        var w = hw(y);
        for (i = 0; i < 4; i++) {
          var a = C4[i], b = C4[(i + 1) % 4];
          k.beam(C.castL, [wx + a[0] * w, y, wz + a[1] * w], [wx + b[0] * w, y, wz + b[1] * w], 0.022, { cls: 'p' });
          var y0 = li ? LV[li - 1] : 0.2, w0 = hw(y0);
          k.beam(C.castL, [wx + a[0] * w0, y0, wz + a[1] * w0], [wx + b[0] * w, y, wz + b[1] * w], 0.016, { cls: 'p' });
        }
      });
      k.box(C.castD, wx, H, wz, 0.24, 0.05, 0.24, { cls: 'p' });
      k.rivets([wx - 0.1, H + 0.025, wz + 0.122], [wx + 0.1, H + 0.025, wz + 0.122], 3, '+z');
      for (s = -1; s <= 1; s += 2) k.box(C.cast, wx, H + 0.05, wz + s * 0.045, 0.06, 0.12, 0.018, { cls: 'p' });
      k.cylZ(C.castD, wx, H + 0.14, wz, 0.075, 0.06, 14, { cls: 'm' });
      beaconBase(k, wx + 0.08, H + 0.05, wz - 0.08, 0.8);
      // Grundrahmen mit Motor und Kreiselpumpe
      k.box(C.castD, 0.36, 0.08, 0.48, 0.86, 0.07, 0.38, { cls: 'p' });
      k.haz(0.36, 0.08, 0.672, 0.86, 0.07, 0.008);
      k.rivets([-0.02, 0.115, 0.668], [0.74, 0.115, 0.668], 6, '+z');
      k.cylX(C.paintD, 0.1, 0.32, 0.48, 0.13, 0.34, 16, { cls: 'p' });
      for (i = 0; i < 7; i++) k.cylX(C.castD, -0.03 + i * 0.045, 0.32, 0.48, 0.142, 0.012, 16, { cls: 'm' });
      k.cylX(C.cast, -0.1, 0.32, 0.48, 0.125, 0.06, 16, { cls: 'm' });
      k.cylX(C.dark, -0.131, 0.32, 0.48, 0.095, 0.004, 16, { cls: 'b' });
      for (s = -1; s <= 1; s += 2) k.box(C.castD, 0.1, 0.15, 0.48 + s * 0.09, 0.26, 0.06, 0.04, { cls: 'm' });
      k.box(C.cast, 0.12, 0.44, 0.48, 0.12, 0.07, 0.11, { cls: 'p' });
      k.haz(0.345, 0.15, 0.48, 0.1, 0.012, 0.3);
      k.cylX(C.cast, 0.43, 0.32, 0.48, 0.065, 0.1, 12, { cls: 'm' });
      k.cylZ(C.paint, 0.55, 0.33, 0.48, 0.16, 0.13, 18, { cls: 'p' });
      k.cylZ(C.castD, 0.55, 0.33, 0.48, 0.17, 0.03, 18, { cls: 'm' });
      k.box(C.castD, 0.55, 0.15, 0.48, 0.16, 0.06, 0.18, { cls: 'm' });
      k.cyl(C.dark, 0.55, 0.49, 0.48, 0.03, 0.02, 8, { cls: 'b' });
      // Saugleitung vom Brunnen über den Motor, Druckleitung zum Kessel
      k.tube(PCOL, [[wx, 0.56, wz], [wx, 0.8, wz], [0.8, 0.8, wz + 0.1], [0.8, 0.33, 0.48], [0.62, 0.33, 0.48]], 0.055);
      k.flange(PCOLD, wx, 0.6, wz, 0.085, '+y', 5);
      k.flange(PCOLD, 0.68, 0.33, 0.48, 0.085, '+x', 5);
      k.tube(PCOL, [[0.55, 0.48, 0.48], [0.55, 0.66, 0.48], [0.55, 0.66, -0.42], [0.42, 0.66, -0.42]], 0.05);
      // Wasserzähler auf der Druckleitung
      k.box(C.cast, 0.55, 0.6, 0.06, 0.16, 0.14, 0.2, { cls: 'p' });
      k.cyl('#f0ede4', 0.55, 0.74, 0.06, 0.06, 0.012, 16, { cls: 'b' });
      k.cyl(acc, 0.55, 0.735, 0.06, 0.07, 0.01, 16, { cls: 'b' });
      k.box(C.dark, 0.56, 0.752, 0.06, 0.04, 0.004, 0.006, { ry: 0.6, cls: 'b' });
      k.flange(PCOLD, 0.55, 0.66, -0.06, 0.08, '+z', 5); k.flange(PCOLD, 0.55, 0.66, 0.18, 0.08, '+z', 5);
      // Druckkessel
      var vx = 0.22, vz = -0.42;
      for (i = 0; i < 4; i++) { t = i * HP + PI / 4; k.box(C.castD, vx + Math.cos(t) * 0.15, 0.08, vz + Math.sin(t) * 0.15, 0.04, 0.26, 0.04, { cls: 'm' }); }
      k.put(gSphere(16, 8), C.paintL, vx, 0.38, vz, 0.21, 0.12, 0.21, { cls: 'p' });
      k.cyl(C.paintL, vx, 0.38, vz, 0.21, 0.5, 18, { cls: 'p' });
      k.put(gSphere(16, 8), C.paintL, vx, 0.88, vz, 0.21, 0.12, 0.21, { cls: 'p' });
      k.band(vx, 0.48, vz, 0.21, 12); k.band(vx, 0.76, vz, 0.21, 12);
      k.box(acc, vx, 0.58, vz + 0.212, 0.2, 0.06, 0.006, { cls: 'b' });
      k.cyl(C.castD, vx, 0.98, vz, 0.04, 0.06, 8, { cls: 'm' });
      k.cylX('#f0ede4', vx + 0.25, 0.86, vz, 0.035, 0.012, 12, { cls: 'b' });
      k.cylX(C.castD, vx + 0.235, 0.86, vz, 0.045, 0.02, 12, { cls: 'm' });
      k.cylX(PCOL, 0.52, PY, -0.5, 0.075, 0.2, 12, { cls: 'm' });
      // Schaltschrank, Kabel
      cabinet(k, -0.66, -0.6, 0.34, 0.56, 0.3, '+x');
      sign(k, acc, -0.482, 0.42, -0.6, 0.14, 0.08, '+x');
      k.tube(C.rubber, [[-0.5, 0.12, -0.45], [-0.25, 0.1, 0.1], [0.05, 0.1, 0.3], [0.12, 0.44, 0.44]], 0.014, { cls: 'b' });
      // Gestänge (bewegt) und Kupplung (dreht)
      var rd = new Kit();
      rd.cyl(C.chrome, 0, -0.75, 0, 0.018, 0.75, 8, { cls: 'm' });
      rd.box(C.rail, 0, -0.02, 0, 0.16, 0.06, 0.08, { cls: 'p' });
      rd.box(C.castD, 0, 0.04, 0, 0.05, 0.12, 0.05, { cls: 'p' });
      rd.box(C.dark, 0, 0.16, 0, 0.008, H - 1.38, 0.008, { cls: 'b' });
      var cp = new Kit();
      cp.cylX(C.steelD, 0, 0, 0, 0.07, 0.06, 12, { cls: 'm' });
      for (i = 0; i < 4; i++) cp.bolt(0.032, Math.cos(i * HP) * 0.045, Math.sin(i * HP) * 0.045, '+x', 0.011);
      cp.box(C.rail, 0, 0, 0, 0.065, 0.02, 0.15, { c: true, cls: 'p' });
      return { st: k.build(), rod: rd.build({ m: 'p', b: 'p' }), cpl: cp.build({ m: 'p' }) };
    },
    inst: function (c, g) {
      var rod = pivot(g, c.rod, WP.wx, 1.2, WP.wz), cpl = pivot(g, c.cpl, 0.3, 0.32, 0.48);
      var bc = beacon(g, C.lampG, WP.wx + 0.08, WP.H + 0.05, WP.wz - 0.08, 0.8);
      var R = runner(), ph = Math.random() * PI * 2;
      return function (dt, st) {
        var v = R.step(dt, st);
        rod.position.y = 1.2 + 0.13 * Math.sin(R.t * 3.2 + ph);
        cpl.rotation.x += dt * v * 16;
        bc(dt, v > 0.05, 'steady');
      };
    }
  };

  // Ölpumpe 2×2: Pferdekopfpumpe (Bock, Schwinge mit Pferdekopf, Kurbel mit Gegengewichten, Pleuel), Absperrgitter
  var OJ = { px: -0.04, py: 1.24, z: 0.2, R: 0.64, Lr: 0.7, cx: -0.7, cy: 0.54, cr: 0.24, ry: 0.84 };
  function gHorse() {
    return G('horse', function () {
      var s = new T.Shape(), R = OJ.R, a, i, n = 10, a0 = -0.5, a1 = 0.3;
      for (i = 0; i <= n; i++) { a = a0 + (a1 - a0) * i / n; if (i) s.lineTo(Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02)); else s.moveTo(Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02)); }
      s.lineTo(Math.cos(a1) * (R - 0.2), Math.sin(a1) * (R - 0.2) + 0.03);
      s.lineTo(R - 0.36, 0.06); s.lineTo(R - 0.36, -0.06);
      s.lineTo(Math.cos(a0) * (R - 0.16), Math.sin(a0) * (R - 0.16));
      s.lineTo(Math.cos(a0) * (R + 0.02), Math.sin(a0) * (R + 0.02));
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      g.translate(0, 0, -0.5);
      return flat(g);
    });
  }
  B.oil_pump = {
    build: function () {
      var acc = ICON.oil_pump, k = new Kit(), i, s, z = OJ.z, wx = OJ.px + OJ.R;
      foundation(k, 2, 2); docks(k, 'oil_pump', 0.4);
      k.box(C.concL, -0.36, 0.08, z, 1.08, 0.08, 0.72, { cls: 'c' });
      // Bock (A-Rahmen)
      for (s = -1; s <= 1; s += 2) {
        k.beam(C.cast, [OJ.px - 0.32, 0.16, z + s * 0.25], [OJ.px - 0.01, OJ.py - 0.07, z + s * 0.08], 0.055, { cls: 'p' });
        k.beam(C.cast, [OJ.px + 0.3, 0.16, z + s * 0.25], [OJ.px + 0.01, OJ.py - 0.07, z + s * 0.08], 0.055, { cls: 'p' });
        k.beam(C.castL, [OJ.px - 0.2, 0.62, z + s * 0.19], [OJ.px + 0.19, 0.62, z + s * 0.19], 0.03, { cls: 'p' });
        k.box(C.castD, OJ.px - 0.32, 0.16, z + s * 0.25, 0.1, 0.03, 0.1, { cls: 'm' });
        k.box(C.castD, OJ.px + 0.3, 0.16, z + s * 0.25, 0.1, 0.03, 0.1, { cls: 'm' });
        k.bolt(OJ.px - 0.32, 0.19, z + s * 0.25, '+y', 0.013); k.bolt(OJ.px + 0.3, 0.19, z + s * 0.25, '+y', 0.013);
      }
      k.box(C.castL, OJ.px, 0.62, z, 0.03, 0.03, 0.4, { c: true, cls: 'p' });
      k.ladder(OJ.px + 0.2, z - 0.25, 0.16, 1.0, '+x', 0.1);
      k.box(C.castD, OJ.px, OJ.py - 0.1, z, 0.13, 0.05, 0.22, { cls: 'm' });
      k.cylZ(C.steelD, OJ.px, OJ.py, z, 0.04, 0.24, 10, { cls: 'm' });
      // Getriebe mit Kurbelwelle
      k.box(C.paintD, OJ.cx, 0.16, z, 0.36, OJ.cy - 0.04, 0.3, { cls: 'p' });
      k.cylZ(C.paintD, OJ.cx, OJ.cy, z, 0.17, 0.3, 18, { cls: 'p' });
      k.cylZ(C.castD, OJ.cx, OJ.cy, z, 0.1, 0.36, 14, { cls: 'm' });
      k.rivets([OJ.cx - 0.15, 0.24, z + 0.152], [OJ.cx + 0.15, 0.24, z + 0.152], 4, '+z');
      k.rivets([OJ.cx - 0.15, 0.24, z - 0.152], [OJ.cx + 0.15, 0.24, z - 0.152], 4, '-z');
      k.cylZ(C.steelL, OJ.cx, OJ.cy, z, 0.035, 0.58, 10, { cls: 'm' });
      // Motor mit Riemenschutz
      k.box(C.castD, -0.52, 0.16, z - 0.42, 0.34, 0.05, 0.18, { cls: 'm' });
      k.cylX(C.paint, -0.5, 0.31, z - 0.42, 0.09, 0.26, 14, { cls: 'p' });
      for (i = 0; i < 5; i++) k.cylX(C.castD, -0.6 + i * 0.05, 0.31, z - 0.42, 0.1, 0.01, 14, { cls: 'm' });
      k.box('#ffffff', -0.8, 0.2, z - 0.28, 0.08, 0.36, 0.42, { cls: 'hz' });
      k.box(C.castD, -0.8, 0.56, z - 0.28, 0.09, 0.02, 0.43, { cls: 'm' });
      // Bohrlochkopf (Eruptionskreuz) mit Absperrschiebern
      k.cyl(C.concL, wx, 0.08, z, 0.2, 0.05, 14, { cls: 'c' });
      k.cyl(C.castD, wx, 0.13, z, 0.1, 0.08, 12, { cls: 'm' });
      k.flange(C.cast, wx, 0.22, z, 0.12, '+y', 6);
      k.cyl(C.cast, wx, 0.22, z, 0.065, 0.26, 12, { cls: 'm' });
      k.flange(C.cast, wx, 0.48, z, 0.1, '+y', 6);
      k.cyl(C.steelD, wx, 0.49, z, 0.045, 0.1, 10, { cls: 'm' });
      k.cylZ(C.cast, wx, 0.34, z + 0.1, 0.05, 0.12, 10, { cls: 'm' });
      k.cyl(C.steelD, wx, 0.34, z + 0.14, 0.012, 0.12, 6, { cls: 'm' });
      k.put(gTorus(0.16, 4, 12), '#8a3a2c', wx, 0.47, z + 0.14, 0.055, 0.055, 0.055, { rx: HP, cls: 'm' });
      k.tube(PCOL, [[wx, 0.32, z - 0.05], [wx, 0.32, -0.25], [wx, PY, -0.42], [wx + 0.02, PY, -0.5]], 0.055);
      k.flange(PCOLD, wx, 0.32, z - 0.12, 0.08, '+z', 5);
      // Absperrgitter rundum (gelb, Warnpfosten an den Ecken), Warnschild
      var F = 0.93;
      k.railing([[-F, -F], [F, -F], [F, F], [-F, F], [-F, -F]], 0.08, 0.25);
      [[-F, -F], [F, -F], [F, F], [-F, F]].forEach(function (p) { k.haz(p[0], 0.08, p[1], 0.05, 0.3, 0.05); k.box(C.castD, p[0], 0.38, p[1], 0.06, 0.02, 0.06, { cls: 'p' }); });
      for (i = -3; i <= 3; i++) if (i) { k.box(C.dark, i * 0.26, 0.12, F, 0.006, 0.18, 0.006, { cls: 'b' }); k.box(C.dark, -F, 0.12, i * 0.26, 0.006, 0.18, 0.006, { cls: 'b' }); }
      sign(k, acc, F + 0.016, 0.16, 0.45, 0.16, 0.1, '+x');
      cabinet(k, -0.7, -0.66, 0.24, 0.4, 0.2, '+x');
      // Schwinge mit Pferdekopf (lokal um den Drehpunkt)
      var bm = new Kit();
      bm.box(C.cast, -0.13, -0.055, 0, OJ.Lr + 0.22 + 0.32, 0.11, 0.08, { cls: 'p' });
      bm.box(C.castD, -0.13, 0.05, 0, OJ.Lr + 0.22 + 0.32, 0.018, 0.13, { cls: 'p' });
      bm.box(C.castD, -0.13, -0.068, 0, OJ.Lr + 0.22 + 0.32, 0.018, 0.13, { cls: 'p' });
      bm.rivets([-OJ.Lr + 0.04, 0, 0.042], [0.3, 0, 0.042], 8, '+z');
      bm.rivets([-OJ.Lr + 0.04, 0, -0.042], [0.3, 0, -0.042], 8, '-z');
      bm.put(gHorse(), '#b8913a', 0, 0, 0, 1, 1, 0.16, { cls: 'p' });
      bm.box('#ffffff', OJ.R - 0.27, -0.02, 0, 0.1, 0.08, 0.165, { c: true, cls: 'hz' });
      bm.cylZ(C.steelD, -OJ.Lr, -0.06, 0, 0.03, 0.56, 10, { cls: 'p' });
      bm.box(C.castD, -OJ.Lr + 0.04, -0.06, 0, 0.1, 0.06, 0.12, { c: true, cls: 'p' });
      bm.box('#ffffff', -OJ.Lr - 0.04, -0.06, 0, 0.04, 0.08, 0.5, { c: true, cls: 'hz' });
      // Kurbeln mit Gegengewichten (lokal um die Kurbelwelle, Zapfen bei +x)
      var cr = new Kit();
      for (s = -1; s <= 1; s += 2) {
        cr.cylZ(C.castD, 0, 0, s * 0.3, 0.07, 0.05, 12, { cls: 'p' });
        cr.box(C.castD, 0.12, 0, s * 0.3, 0.32, 0.1, 0.045, { c: true, cls: 'p' });
        cr.box('#4e5358', 0.25, 0, s * 0.33, 0.2, 0.3, 0.07, { c: true, cls: 'p' });
        cr.box('#3e4247', 0.25, 0, s * 0.33, 0.21, 0.04, 0.075, { c: true, cls: 'p' });
        cr.bolt(0.2, 0.09, s * 0.367, s > 0 ? '+z' : '-z', 0.013); cr.bolt(0.3, -0.09, s * 0.367, s > 0 ? '+z' : '-z', 0.013);
        cr.cylZ(C.steelL, OJ.cr, 0, s * 0.265, 0.025, 0.06, 8, { cls: 'p' });
      }
      // Pleuel (Einheitslänge nach −y, wird gestreckt)
      var ar = new Kit();
      for (s = -1; s <= 1; s += 2) ar.box(C.cast, 0, -0.5, s * 0.25, 0.045, 1, 0.04, { c: true, cls: 'p' });
      // Gestänge-Traverse mit Polierstange, Seile (Einheitslänge nach oben)
      var rd = new Kit();
      rd.box(C.castD, 0, 0, 0, 0.06, 0.04, 0.17, { c: true, cls: 'p' });
      rd.cyl(C.chrome, 0, -0.6, 0, 0.016, 0.6, 8, { cls: 'p' });
      rd.box(C.steelD, 0, -0.06, 0, 0.04, 0.05, 0.04, { c: true, cls: 'p' });
      var cb = new Kit();
      for (s = -1; s <= 1; s += 2) cb.box(C.dark, 0, 0, s * 0.05, 0.01, 1, 0.01, { cls: 'p' });
      return { st: k.build({ b: 'm', g: 'm' }), beam: bm.build({ m: 'p' }), crank: cr.build({ m: 'p' }), arms: ar.build(), rod: rd.build({ m: 'p' }), cab: cb.build() };
    },
    inst: function (c, g) {
      var wx = OJ.px + OJ.R;
      var beam = pivot(g, c.beam, OJ.px, OJ.py, OJ.z), crank = pivot(g, c.crank, OJ.cx, OJ.cy, OJ.z);
      var arms = pivot(g, c.arms, 0, 0, OJ.z), rod = pivot(g, c.rod, wx, OJ.ry, OJ.z), cab = pivot(g, c.cab, wx, OJ.ry, OJ.z);
      var R = runner(), th = Math.random() * PI * 2, sp = 0.85 + Math.random() * 0.3;
      function pose() {
        var phi = Math.asin(clamp(-OJ.cr * Math.sin(th) / OJ.Lr, -0.9, 0.9)), cs = Math.cos(phi), sn = Math.sin(phi);
        beam.rotation.z = phi; crank.rotation.z = th;
        var ex = OJ.px - OJ.Lr * cs + 0.06 * sn, ey = OJ.py - OJ.Lr * sn - 0.06 * cs;
        var vx = OJ.cx + OJ.cr * Math.cos(th) - ex, vy = OJ.cy + OJ.cr * Math.sin(th) - ey;
        arms.position.set(ex, ey, OJ.z); arms.rotation.z = Math.atan2(vx, -vy); arms.scale.y = Math.sqrt(vx * vx + vy * vy);
        var y = OJ.ry + OJ.R * phi;
        rod.position.y = y; cab.position.y = y; cab.scale.y = Math.max(0.01, OJ.py - y);
      }
      pose();
      return function (dt, st) {
        var v = R.step(dt, st);
        th -= dt * v * 1.7 * sp;
        if (v > 0) pose();
      };
    }
  };

  // Tank 2×2: genieteter Zylindertank, Kegeldach mit Geländer, Leiter, Füllstandsanzeige (st.fill, st.fluid)
  var TK = { r: 0.76, y0: 0.14, h: 1.38, gx: 0.8, g0: 0.3, g1: 1.4 };
  B.tank = {
    build: function () {
      var acc = ICON.tank, k = new Kit(), i, a, r = TK.r, top = TK.y0 + TK.h, pts = [];
      foundation(k, 2, 2);
      k.cyl(C.concL, 0, 0.08, 0, r + 0.1, 0.06, 28, { cls: 'c' });
      docks(k, 'tank', 0.4, 1, 0.42);
      k.cyl('#b3b8bc', 0, TK.y0, 0, r, TK.h, 32, { cls: 'p' });
      k.cyl('#ffffff', 0, TK.y0, 0, r + 0.005, 0.09, 32, { cls: 'hz' });
      [0.5, 0.95, 1.4].forEach(function (y) { k.band(0, y, 0, r, 24); });
      for (i = 0; i < 9; i++) if (Math.abs(0.3 + i * 0.14 - 0.95) > 0.05) k.rivetRing(0, 0.3 + i * 0.14, 0, r + 0.002, 8, null, 0.015);
      k.cyl('#a2a7ab', 0, top, 0, r + 0.02, 0.2, 32, { top: 0.22, cls: 'p' });
      k.cyl(C.castD, 0, top - 0.03, 0, r + 0.035, 0.05, 32, { cls: 'm' });
      k.cyl(C.cast, 0, top + 0.19, 0, 0.17, 0.05, 14, { cls: 'm' });
      for (i = 0; i < 6; i++) k.bolt(Math.cos(i * PI / 3) * 0.13, top + 0.24, Math.sin(i * PI / 3) * 0.13, '+y', 0.012);
      k.tube(C.steel, [[-0.35, top + 0.1, -0.3], [-0.35, top + 0.32, -0.3], [-0.3, top + 0.38, -0.3], [-0.25, top + 0.3, -0.3]], 0.03);
      for (i = 0; i <= 10; i++) { a = -0.25 + i / 10 * (PI * 2 - 0.55); pts.push([Math.cos(a) * (r - 0.02), Math.sin(a) * (r - 0.02)]); }
      k.railing(pts.map(function (p) { return [p[0] * 1, p[1] * 1]; }), top + 0.02, 0.24);
      // Leiter mit Rückenschutz
      var lz = -Math.sqrt(r * r - 0.04) - 0.06;
      k.ladder(0.2, lz, 0.14, top + 0.28, '-z', 0.16);
      for (i = 0; i < 5; i++) k.put(gTorus(0.06, 4, 12, PI), C.steelD, 0.2, 0.75 + i * 0.2, lz, 0.13, 0.13, 0.13, { rx: HP, ry: PI, cls: 'm' });
      // Füllstandsanzeige vorn (+x)
      k.box(C.castD, TK.gx + 0.005, TK.g0 - 0.06, 0, 0.04, TK.g1 - TK.g0 + 0.12, 0.13, { cls: 'p' });
      k.box(C.dark, TK.gx + 0.026, TK.g0, 0, 0.006, TK.g1 - TK.g0, 0.08, { cls: 'b' });
      for (i = 0; i <= 10; i++) k.box(i % 5 ? C.steelL : C.rail, TK.gx + 0.03, TK.g0 + i * (TK.g1 - TK.g0) / 10, 0.05, 0.006, 0.008, i % 5 ? 0.025 : 0.04, { cls: 'b' });
      k.bolt(TK.gx + 0.026, TK.g0 - 0.03, 0.045, '+x', 0.01); k.bolt(TK.gx + 0.026, TK.g1 + 0.03, 0.045, '+x', 0.01);
      sign(k, acc, 0, 1.08, r + 0.012, 0.3, 0.13, '+z');
      return { st: k.build() };
    },
    inst: function (c, g) {
      var col = mesh(gBox(), fluidMat(null), false), cur = 0, curF = null;
      col.position.set(TK.gx + 0.03, TK.g0, 0); col.scale.set(0.008, 0.001, 0.07); col.visible = false; g.add(col);
      return function (dt, st) {
        var f = st && typeof st.fill === 'number' ? clamp(st.fill, 0, 1) : 0, fl = st && st.fluid ? st.fluid : null;
        cur += (f - cur) * Math.min(1, dt * 4);
        if (fl !== curF) { curF = fl; col.material = fluidMat(fl); }
        col.visible = !!fl && cur > 0.004;
        var h = Math.max(0.001, cur * (TK.g1 - TK.g0));
        col.scale.y = h; col.position.y = TK.g0 + h / 2;
      };
    }
  };

  // Fackel-Flamme: äußerer Kegel orange (durchscheinend), innerer gelb; Basis bei y = 0
  var _flG = null, _flM = null;
  function flameGeo() {
    if (_flG) return _flG;
    var k = new Kit('b');
    k.put(gIco(1), '#ff6a14', 0, 0.12, 0, 0.1, 0.14, 0.1);
    k.put(gCone(10), '#ff8a1e', 0, 0.32, 0, 0.09, 0.42, 0.09);
    k.put(gCone(8), '#ffd25a', 0, 0.22, 0, 0.05, 0.3, 0.05);
    k.put(gIco(1), '#fff0b0', 0, 0.1, 0, 0.055, 0.08, 0.055);
    return (_flG = merge(k.parts.b, 'b'));
  }
  function flameMat() { return _flM || (_flM = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false })); }

  // Raffinerie 3×3: Röhrenofen mit Kamin, zwei Destillationskolonnen, Rohrbrücke, Fackel
  B.refinery = {
    build: function () {
      var acc = ICON.refinery, k = new Kit(), i, s, y, a;
      foundation(k, 3, 3); docks(k, 'refinery', 0.45, 1, 0.42);
      k.rbox(C.concL, 0, 0.08, 0, 2.7, 0.05, 2.7, 0.15, { cls: 'c' });
      // Röhrenofen hinten links
      k.box('#6e6a66', -0.72, 0.13, -0.78, 0.74, 0.82, 0.8, { cls: 'p' });
      k.box(C.castD, -0.72, 0.95, -0.78, 0.8, 0.05, 0.86, { cls: 'p' });
      k.rivets([-0.345, 0.3, -1.15], [-0.345, 0.3, -0.41], 7, '+x'); k.rivets([-0.345, 0.88, -1.15], [-0.345, 0.88, -0.41], 7, '+x');
      k.box(C.dark, -0.347, 0.2, -0.95, 0.01, 0.12, 0.16, { cls: 'b' }); k.box(C.dark, -0.347, 0.2, -0.61, 0.01, 0.12, 0.16, { cls: 'b' });
      k.haz(-0.343, 0.13, -0.78, 0.006, 0.05, 0.78);
      k.put(gFrustum4(0.45), C.cast, -0.72, 1.12, -0.78, 0.5, 0.3, 0.52, { cls: 'p' });
      k.cyl('#5d5853', -0.72, 1.25, -0.78, 0.11, 1.35, 14, { cls: 'p' });
      [1.65, 2.15].forEach(function (yy) { k.band(-0.72, yy, -0.78, 0.11, 8); });
      k.cyl(C.dark, -0.72, 2.58, -0.78, 0.125, 0.04, 14, { cls: 'm' });
      sign(k, acc, -0.343, 0.55, -0.78, 0.22, 0.1, '+x');
      // Kolonne A (hoch)
      var ax = 0.25, az = -0.62, ar = 0.25, ah = 2.95;
      k.cyl(C.castD, ax, 0.13, az, ar + 0.03, 0.25, 18, { cls: 'm' });
      k.cyl('#bcc0c3', ax, 0.38, az, ar, ah - 0.38, 20, { cls: 'p' });
      k.put(gSphere(16, 8), '#bcc0c3', ax, ah, az, ar, 0.16, ar, { cls: 'p' });
      [0.8, 1.6, 2.4].forEach(function (yy) { k.band(ax, yy, az, ar, 14); });
      [1.25, 2.1, ah - 0.05].forEach(function (yy) {
        k.cyl(C.castD, ax, yy, az, ar + 0.16, 0.03, 18, { cls: 'm' });
        var pts = []; for (i = 0; i <= 7; i++) { a = 0.6 + i / 7 * PI * 1.6; pts.push([ax + Math.cos(a) * (ar + 0.14), az + Math.sin(a) * (ar + 0.14)]); }
        k.railing(pts, yy + 0.03, 0.22);
      });
      k.ladder(ax + ar + 0.07, az, 0.13, ah, '+x', 0.14);
      k.tube(C.steel, [[ax, ah + 0.14, az], [ax, ah + 0.3, az], [ax - 0.4, ah + 0.3, az], [ax - 0.4, 1.3, az + 0.6]], 0.045);
      beaconBase(k, ax, ah + 0.14, az + 0.0, 0.7);
      // Kolonne B (niedriger)
      var bx = 0.55, bz = 0.74, br = 0.19, bh = 2.15;
      k.cyl(C.castD, bx, 0.13, bz, br + 0.03, 0.22, 16, { cls: 'm' });
      k.cyl('#c4c7ca', bx, 0.35, bz, br, bh - 0.35, 18, { cls: 'p' });
      k.put(gSphere(14, 7), '#c4c7ca', bx, bh, bz, br, 0.12, br, { cls: 'p' });
      [0.7, 1.4].forEach(function (yy) { k.band(bx, yy, bz, br, 12); });
      k.cyl(C.castD, bx, 1.5, bz, br + 0.13, 0.03, 16, { cls: 'm' });
      k.ladder(bx, bz + br + 0.06, 0.13, 1.5, '+z', 0.13);
      // Rohrbrücke entlang z
      var rx = -0.32;
      [-0.2, 0.75].forEach(function (zz) {
        for (s = -1; s <= 1; s += 2) k.box(C.cast, rx + s * 0.22, 0.13, zz, 0.06, 1.05, 0.06, { cls: 'p' });
        k.box(C.castD, rx, 1.18, zz, 0.56, 0.06, 0.08, { cls: 'p' });
        k.box(C.castD, rx, 0.7, zz, 0.5, 0.04, 0.05, { cls: 'p' });
        k.haz(rx - 0.22, 0.13, zz, 0.065, 0.25, 0.065); k.haz(rx + 0.22, 0.13, zz, 0.065, 0.25, 0.065);
      });
      k.cylZ(C.steel, rx - 0.14, 1.3, 0.35, 0.05, 1.5, 12, { cls: 'm' });
      k.cylZ(C.paintD, rx, 1.3, 0.35, 0.06, 1.5, 12, { cls: 'm' });
      k.cylZ('#d8d3c6', rx + 0.15, 1.31, 0.35, 0.07, 1.5, 12, { cls: 'm' });
      for (i = 0; i < 3; i++) k.cylZ(C.castD, rx + 0.15, 1.31, -0.2 + i * 0.55, 0.075, 0.03, 12, { cls: 'm' });
      // Zulauf vom Anschluss hinten in den Ofen, Leitungen Ofen → Kolonnen
      k.tube(PCOL, [[-1.08, PY, 0], [-0.9, PY, 0], [-0.9, PY, -0.36]], 0.07);
      k.flange(PCOLD, -0.9, PY, -0.3, 0.11, '+z', 6);
      k.tube(C.steel, [[-0.34, 0.75, -0.6], [-0.1, 0.75, -0.6], [-0.02, 0.75, -0.62]], 0.055);
      k.tube(C.paintD, [[-0.32, 1.3, 0.7], [-0.32, 1.3, 0.9], [0.3, 1.3, 0.9], [0.38, 1.3, 0.85]], 0.05);
      k.tube(C.steel, [[-0.17, 1.3, 1.1], [0.0, 1.3, 1.25], [0.0, 0.5, 1.25], [0.0, 0.3, 1.25]], 0.04);
      // Behälter (liegend) hinten rechts
      for (s = -1; s <= 1; s += 2) k.box(C.castD, -0.95 + s * 0.22, 0.13, 0.9, 0.06, 0.18, 0.3, { cls: 'm' });
      k.cylX(C.paintL, -0.95, 0.42, 0.9, 0.17, 0.62, 16, { cls: 'p' });
      k.put(gSphere(12, 6), C.paintL, -0.64, 0.42, 0.9, 0.08, 0.17, 0.17, { cls: 'p' });
      k.put(gSphere(12, 6), C.paintL, -1.26, 0.42, 0.9, 0.08, 0.17, 0.17, { cls: 'p' });
      // Abfüllung vor dem Ausgang
      k.box(C.paint, 0.82, 0.13, 0, 0.36, 0.46, 0.56, { cls: 'p' });
      k.box(C.castD, 0.82, 0.59, 0, 0.4, 0.04, 0.6, { cls: 'p' });
      k.haz(0.82, 0.13, 0.285, 0.36, 0.06, 0.008); k.haz(0.82, 0.13, -0.285, 0.36, 0.06, 0.008);
      k.tube(C.steel, [[0.48, 0.5, -0.62], [0.82, 0.5, -0.62], [0.82, 0.63, -0.3], [0.82, 0.63, -0.1]], 0.035);
      // Fackel vorn rechts (bei −z)
      var fx = 1.18, fz = -1.15, fh = 3.35;
      k.cyl(C.concD, fx, 0.13, fz, 0.13, 0.08, 10, { cls: 'c' });
      k.cyl(C.cast, fx, 0.21, fz, 0.05, fh - 0.21, 10, { cls: 'm' });
      k.cyl(C.castD, fx, fh, fz, 0.075, 0.12, 10, { cls: 'm' });
      k.cyl('#ffffff', fx, fh - 0.25, fz, 0.056, 0.2, 10, { cls: 'hz' });
      k.cyl(C.castD, fx, 2.2, fz, 0.16, 0.025, 12, { cls: 'm' });
      [[-0.32, 0.05], [0.0, 0.3], [0.25, -0.2]].forEach(function (p) { k.beam(C.dark, [fx, 2.6, fz], [fx + p[0], 0.13, fz + p[1]], 0.008, { round: true, seg: 4, cls: 'b' }); });
      cabinet(k, 1.12, 1.05, 0.34, 0.52, 0.32, '+x', 0.13);
      return { st: k.build(), glow: glowGeo([[-0.342, 0.21, -0.95, 0.004, 0.1, 0.13], [-0.342, 0.21, -0.61, 0.004, 0.1, 0.13]]) };
    },
    inst: function (c, g) {
      var glow = mesh(c.glow, glowMat('#ff6a10', 0), false); g.add(glow);
      var fl = new T.Mesh(flameGeo(), flameMat()); fl.position.set(1.18, 3.47, -1.15); g.add(fl);
      var bc = beacon(g, C.lampR, 0.25, 2.95 + 0.14, -0.62, 0.7);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st), f = 0.75 + 0.25 * Math.sin(R.t * 17) * Math.sin(R.t * 5.3);
        glow.material = glowMat('#ff6a10', 0.15 + 0.85 * v);
        fl.visible = v > 0.03;
        var s = v * f;
        fl.scale.set(1.1 + 0.4 * s, 0.25 + 1.35 * s, 1.1 + 0.4 * s);
        fl.rotation.z = 0.12 * Math.sin(R.t * 2.3); fl.rotation.x = 0.08 * Math.sin(R.t * 3.1);
        bc(dt, true, 'blink');
        slot(st && st.outItem);
      };
    }
  };

  // Mischanlage 3×3: Silo, Zuführband mit Trichter, drehende Mischtrommel, Wasserleitung vom Anschluss links
  var MX = { x: 0.05, y: 1.0, tilt: -0.18 };
  B.mixer = {
    build: function () {
      var acc = ICON.mixer, k = new Kit(), i, s, t;
      foundation(k, 3, 3); docks(k, 'mixer', 0.45, 1, 0.42);
      k.rbox(C.concL, 0, 0.08, 0, 2.6, 0.05, 2.4, 0.15, { cls: 'c' });
      // Trommelbock: zwei Rahmen mit Laufrollen
      [[-0.22, 0.62], [0.33, 0.52]].forEach(function (p) {
        for (s = -1; s <= 1; s += 2) {
          k.beam(C.cast, [p[0] - 0.12, 0.13, s * 0.46], [p[0], p[1] - 0.04, s * 0.3], 0.06, { cls: 'p' });
          k.beam(C.cast, [p[0] + 0.12, 0.13, s * 0.46], [p[0], p[1] - 0.04, s * 0.3], 0.06, { cls: 'p' });
          k.box(C.castD, p[0], 0.13, s * 0.46, 0.34, 0.04, 0.12, { cls: 'm' });
          k.cylX(C.dark, p[0], p[1], s * 0.26, 0.06, 0.08, 12, { cls: 'm' });
        }
        k.box(C.castD, p[0], 0.4, 0, 0.05, 0.05, 0.85, { c: true, cls: 'p' });
      });
      // Antrieb mit Kettenschutz
      k.box(C.paintD, 0.62, 0.13, -0.48, 0.3, 0.3, 0.26, { cls: 'p' });
      k.cylX(C.paint, 0.62, 0.32, -0.48, 0.09, 0.3, 12, { cls: 'p' });
      k.box('#ffffff', 0.48, 0.2, -0.36, 0.06, 0.5, 0.14, { cls: 'hz' });
      // Silo hinten rechts (+z)
      var sx = -0.8, sz = 0.82, sr = 0.36;
      for (i = 0; i < 4; i++) { t = i * HP + PI / 4; k.box(C.cast, sx + Math.cos(t) * 0.28, 0.13, sz + Math.sin(t) * 0.28, 0.05, 0.92, 0.05, { cls: 'p' }); }
      k.beam(C.castL, [sx - 0.2, 0.3, sz - 0.2], [sx + 0.2, 0.9, sz - 0.2], 0.025, { cls: 'p' });
      k.beam(C.castL, [sx + 0.2, 0.3, sz - 0.2], [sx - 0.2, 0.9, sz - 0.2], 0.025, { cls: 'p' });
      k.cyl(C.paint, sx, 0.62, sz, 0.08, 0.42, 18, { top: 4.5, cls: 'p' });
      k.cyl(C.castD, sx, 0.45, sz, 0.07, 0.17, 10, { cls: 'm' });
      k.cyl(C.paintL, sx, 1.04, sz, sr, 1.25, 20, { cls: 'p' });
      [1.3, 1.75, 2.15].forEach(function (yy) { k.band(sx, yy, sz, sr, 14); });
      k.cyl(C.castD, sx, 2.29, sz, sr + 0.02, 0.14, 20, { top: 0.35, cls: 'p' });
      k.railing([[sx - 0.3, sz - 0.2], [sx + 0.3, sz - 0.2], [sx + 0.3, sz + 0.2]], 2.3, 0.2);
      k.ladder(sx + sr + 0.06, sz, 0.13, 2.35, '+x', 0.13);
      sign(k, acc, sx + 0.12, 1.45, sz - Math.sqrt(sr * sr - 0.0144) - 0.008, 0.18, 0.1, '-z');
      beaconBase(k, sx - 0.12, 2.36, sz + 0.1, 0.8);
      // Förderschnecke Silo → Trichter, Zuführband vom Eingang
      k.beam(C.cast, [sx + 0.05, 0.42, sz - 0.1], [-0.7, 1.4, 0.18], 0.07, { round: true, seg: 10, cls: 'm' });
      k.box(C.castD, sx + 0.05, 0.32, sz - 0.1, 0.12, 0.12, 0.12, { cls: 'm' });
      k.beam(C.castD, [-1.12, 0.6, 0], [-0.86, 1.5, 0], 0.08, { tz: 0.22, cls: 'p' });
      k.beam(C.rubber, [-1.12, 0.66, 0], [-0.86, 1.56, 0], 0.02, { tz: 0.17, cls: 'b' });
      for (s = -1; s <= 1; s += 2) k.beam(C.rail, [-1.12, 0.74, s * 0.11], [-0.86, 1.64, s * 0.11], 0.018, { cls: 'p' });
      k.box(C.cast, -1.0, 0.13, 0, 0.05, 0.85, 0.05, { cls: 'p' });
      hopper(k, -0.7, 0.02, 1.62, 0.38, 0.14, 0.34);
      // Wasser: Anschluss links (−z) hoch zum Trichter
      k.tube(PCOL, [[0, PY, -1.08], [0, PY, -0.85], [0, 1.72, -0.85], [-0.62, 1.72, -0.85], [-0.62, 1.72, -0.15]], 0.06);
      k.flange(PCOLD, 0, 1.0, -0.85, 0.1, '+y', 6);
      k.put(gTorus(0.16, 4, 12), '#3f6f9a', 0.1, 1.2, -0.85, 0.07, 0.07, 0.07, { rz: HP, cls: 'm' });
      k.cylX(C.steelD, 0.04, 1.2, -0.85, 0.012, 0.1, 6, { cls: 'm' });
      // Austrag vorn: Schurre zum Ausgang
      k.box(C.steelD, 0.98, 0.66, 0, 0.42, 0.04, 0.3, { c: true, rz: -0.5, cls: 'm' });
      for (s = -1; s <= 1; s += 2) k.box(C.steelD, 0.98, 0.7, s * 0.15, 0.42, 0.08, 0.02, { c: true, rz: -0.5, cls: 'm' });
      k.box(C.cast, 1.12, 0.13, 0.25, 0.04, 0.45, 0.04, { cls: 'p' });
      cabinet(k, 1.0, 0.98, 0.38, 0.56, 0.34, '+x', 0.13);
      // Mischtrommel (lokal entlang x, dreht um x)
      var d = new Kit();
      d.put(gCyl(18, 0.48), C.paint, -0.47, 0, 0, 0.42, 0.36, 0.42, { rz: HP, cls: 'p' });
      d.cylX(C.paint, -0.02, 0, 0, 0.42, 0.54, 18, { cls: 'p' });
      d.put(gCyl(18, 0.3), C.paint, 0.47, 0, 0, 0.42, 0.36, 0.42, { rz: -HP, cls: 'p' });
      d.cylX(C.dark, -0.66, 0, 0, 0.19, 0.01, 14, { cls: 'p' });
      d.cylX(C.castD, -0.65, 0, 0, 0.215, 0.04, 14, { cls: 'p' });
      [-0.27, 0.25].forEach(function (xx) { d.cylX(C.castD, xx, 0, 0, 0.445, 0.06, 18, { cls: 'p' }); });
      d.cylX('#ffffff', -0.02, 0, 0, 0.425, 0.14, 18, { cls: 'hz' });
      for (i = 0; i < 6; i++) { t = i / 6 * PI * 2; d.box(C.castD, 0.0, Math.cos(t) * 0.42, Math.sin(t) * 0.42, 0.5, 0.02, 0.025, { c: true, rx: t, cls: 'p' }); }
      for (i = 0; i < 12; i++) { t = i / 12 * PI * 2; d.put(gRivet(), C.steelL, -0.25, Math.cos(t) * 0.47, Math.sin(t) * 0.47, 0.016, 0.01, 0.016, { rx: t, cls: 'p' }); d.put(gRivet(), C.steelL, 0.27, Math.cos(t) * 0.47, Math.sin(t) * 0.47, 0.016, 0.01, 0.016, { rx: t, cls: 'p' }); }
      return { st: k.build(), drum: d.build() };
    },
    inst: function (c, g) {
      var hold = new T.Group(); hold.position.set(MX.x, MX.y, 0); hold.rotation.z = MX.tilt; g.add(hold);
      var drum = pivot(hold, c.drum, 0, 0, 0);
      var bc = beacon(g, C.lampA, -0.92, 2.36, 0.92, 0.8);
      var slot = outSlot(g, 1.4, 0.22, 0), R = runner();
      return function (dt, st) {
        var v = R.step(dt, st);
        drum.rotation.x += dt * v * 2.2;
        bc(dt, v > 0.05);
        slot(st && st.outItem);
      };
    }
  };

  // Filter 1×1: Splitter-Gehäuse mit Siebklappe am Hauptausgang und Anzeigeschild (Farbe + Mini-Item von st.filterItem)
  B.filter = {
    build: function () {
      var base = junction('filter', filterExtra).build();
      return { st: base.st, disc: base.disc, tag: filterTag() };
    },
    inst: null
  };
  // Siebrahmen über dem vorderen Ausgang (Items fahren darunter durch), Schildmast hinten links
  function filterExtra(k) {
      var s;
      for (s = -1; s <= 1; s += 2) {
        k.box(C.castD, 0.43, 0.2, s * 0.3, 0.04, 0.38, 0.04, { cls: 'p' });
        k.bolt(0.43, 0.2, s * 0.3, '+y', 0.012);
      }
      k.box(C.cast, 0.43, 0.56, 0, 0.06, 0.05, 0.66, { cls: 'p' });
      k.haz(0.432, 0.44, 0, 0.012, 0.11, 0.56);
      k.grille(0.44, 0.45, 0, 0.5, 0.09, '+x', 3);
      // Schildmast hinten links
      k.cyl(C.castD, -0.39, 0.32, -0.39, 0.025, 0.3, 8, { cls: 'm' });
      k.box(C.castD, -0.39, 0.62, -0.39, 0.2, 0.025, 0.2, { cls: 'p' });
  }
  function filterTag() {
      var t = new Kit();
      t.box('#ffffff', -0.39, 0.6, -0.39, 0.215, 0.03, 0.215, { cls: 'b' });
      t.box('#ffffff', 0.455, 0.53, 0, 0.008, 0.025, 0.6, { cls: 'b' });
      return merge(t.parts.b, 'b');
  }
  B.filter.inst = function (c, g) {
      var disc = pivot(g, c.disc, 0, 0.212, 0), R = runner();
      var tag = mesh(c.tag, tagMat(null), false); g.add(tag);
      var mini = new T.Mesh(EMPTY, mat('b')); mini.visible = false; mini.castShadow = true; mini.position.set(-0.39, 0.645, -0.39); mini.scale.setScalar(0.7); g.add(mini);
      var cur;
      return function (dt, st) {
        var v = R.step(dt, st), id = st ? st.filterItem || null : null;
        disc.rotation.y += dt * v * 3;
        if (id !== cur) {
          cur = id; tag.material = tagMat(id);
          if (id && ITEMS[id] && !ITEMS[id].fluid) { var it = item(id); mini.geometry = it.geo; mini.material = it.mat; mini.visible = true; } else mini.visible = false;
        }
        if (mini.visible) mini.rotation.y += dt * 0.8;
      };
  };

  // LKW-Laderampe 3×3: Straße liegt laut sim.js hinten (lokal −x, Eingänge vorn/links/rechts).
  // Halle mit Rolltor zur Straße, Rampe mit Puffern, Ampel; Teile werden um 180° gedreht gebaut.
  var DT = { hx: 0.92, dy: 0.48, dh: 0.72, dw: 0.84 };
  function dockLights(phase, on) {
    if (phase === 'locked') return 'red';
    if (phase === 'load') return 'green';
    if (phase === 'arrive' || phase === 'leave') return 'amber';
    if (phase) return 'red';
    return on ? 'green' : 'red';
  }
  B.dock_truck = {
    build: function () {
      var acc = ICON.dock_truck, k = new Kit(), i, s, hx = DT.hx, H = 1.32, z0 = 1.05, x0 = -1.05;
      foundation(k, 3, 3); docks(k, 'dock_truck', 0.45);
      k.at(0, 0, PI);
      // Halle (Trapezblech mit Rippen)
      k.box(C.paintL, (x0 + hx) / 2, 0.08, 0, hx - x0, H, 2 * z0, { cls: 'p' });
      for (i = 0; i <= 13; i++) for (s = -1; s <= 1; s += 2) {
        var xx = x0 + 0.06 + i * (hx - x0 - 0.12) / 13;
        if (Math.abs(xx) > 0.42) k.box(C.paint, xx, 0.1, s * (z0 + 0.008), 0.035, H - 0.04, 0.016, { cls: 'p' });
      }
      for (i = 0; i <= 13; i++) { var zz = -z0 + 0.06 + i * (2 * z0 - 0.12) / 13; if (Math.abs(zz) > 0.42) k.box(C.paint, x0 - 0.008, 0.1, zz, 0.016, H - 0.04, 0.035, { cls: 'p' }); }
      k.box(C.castD, (x0 + hx) / 2, 0.08, 0, hx - x0 + 0.04, 0.1, 2 * z0 + 0.04, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) { k.haz((x0 + hx) / 2, 0.18, s * (z0 + 0.02), hx - x0 + 0.04, 0.06, 0.01); }
      k.haz(x0 - 0.02, 0.18, 0, 0.01, 0.06, 2 * z0 + 0.04);
      k.box(C.castD, (x0 + hx) / 2 + 0.02, 0.08 + H, 0, hx - x0 + 0.12, 0.06, 2 * z0 + 0.12, { cls: 'p' });
      k.box(C.paintD, (x0 + hx) / 2, 0.14 + H, 0, hx - x0 - 0.1, 0.05, 2 * z0 - 0.1, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) k.box(C.glassL, (x0 + hx) / 2, 0.19 + H, s * 0.5, hx - x0 - 0.4, 0.03, 0.2, { cls: 'm' });
      k.box(C.cast, -0.55, 0.19 + H, 0, 0.36, 0.16, 0.3, { cls: 'p' });
      k.grille(-0.55, 0.2 + H, 0.151, 0.28, 0.12, '+z', 3);
      sign(k, acc, hx + 0.01, 1.05, 0.72, 0.36, 0.16, '+x');
      // Torzarge, Torabdichtung, Rolltor-Kasten, Vordach mit Lampe
      k.box(C.hole, hx + 0.004, DT.dy, 0, 0.01, DT.dh, DT.dw, { cls: 'b' });
      for (s = -1; s <= 1; s += 2) {
        k.haz(hx + 0.02, 0.08, s * (DT.dw / 2 + 0.05), 0.04, DT.dy + DT.dh - 0.08, 0.08);
        k.box(C.rubber, hx + 0.06, DT.dy, s * (DT.dw / 2 + 0.02), 0.1, DT.dh + 0.04, 0.05, { cls: 'b' });
      }
      k.box(C.rubber, hx + 0.06, DT.dy + DT.dh + 0.0, 0, 0.1, 0.06, DT.dw + 0.1, { cls: 'b' });
      k.box(C.castD, hx + 0.05, DT.dy + DT.dh + 0.06, 0, 0.1, 0.12, DT.dw + 0.16, { cls: 'p' });
      k.box(C.cast, hx + 0.2, H - 0.02, 0, 0.42, 0.04, 1.3, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) k.beam(C.castD, [hx, H - 0.25, s * 0.6], [hx + 0.38, H - 0.03, s * 0.6], 0.03, { cls: 'm' });
      k.box(C.lampW, hx + 0.3, H - 0.035, 0, 0.08, 0.012, 0.4, { cls: 'g' });
      // Rampe mit Überladebrücke, Puffern und Warnkante
      k.box(C.conc, 1.18, 0.08, 0, 0.52, DT.dy - 0.08, 2.5, { cls: 'c' });
      k.haz(1.41, DT.dy - 0.002, 0, 0.06, 0.012, 2.5);
      k.box(C.steelD, 1.15, DT.dy, 0, 0.44, 0.015, DT.dw - 0.04, { cls: 'm' });
      k.haz(1.37, DT.dy + 0.004, 0, 0.04, 0.014, DT.dw - 0.04);
      for (s = -1; s <= 1; s += 2) {
        k.box(C.rubber, 1.465, 0.22, s * 0.52, 0.07, 0.2, 0.14, { cls: 'b' });
        k.bolt(1.5, 0.27, s * 0.52 + 0.04, '+x', 0.012); k.bolt(1.5, 0.37, s * 0.52 - 0.04, '+x', 0.012);
        k.cyl('#ffffff', 1.36, DT.dy, s * 1.13, 0.04, 0.34, 10, { cls: 'hz' });
        k.cyl(C.castD, 1.36, DT.dy + 0.34, s * 1.13, 0.045, 0.02, 10, { cls: 'p' });
      }
      // Paletten mit Kisten auf der Rampe
      [[1.12, 0.64, 0], [1.12, 0.95, 0.4]].forEach(function (p, j) {
        k.box(C.wood, p[0], DT.dy, p[1], 0.3, 0.04, 0.3, { cls: 'b' });
        k.box('#a88a5e', p[0], DT.dy + 0.04, p[1], 0.26, 0.15, 0.26, { cls: 'b' });
        k.box('#b89a6a', p[0] - 0.02, DT.dy + 0.19, p[1] + 0.02, 0.2, 0.12, 0.18, { cls: 'b' });
        k.box('#d9c9a2', p[0], DT.dy + 0.12, p[1] + 0.131, 0.1, 0.04, 0.002, { cls: 'b' });
      });
      // Ampel auf der Rampe
      k.box(C.castD, 1.33, DT.dy, -0.82, 0.04, 0.58, 0.04, { cls: 'm' });
      k.box(C.dark, 1.33, DT.dy + 0.52, -0.82, 0.1, 0.27, 0.12, { cls: 'p' });
      k.box(C.castD, 1.385, DT.dy + 0.77, -0.82, 0.05, 0.015, 0.12, { cls: 'p' });
      k.box(C.castD, 1.385, DT.dy + 0.64, -0.82, 0.05, 0.015, 0.12, { cls: 'p' });
      k.haz(1.33, DT.dy, -0.82, 0.05, 0.18, 0.05);
      beaconBase(k, hx - 0.05, 0.14 + H, -0.9, 0.8);
      // Rolltor (Einheitshöhe nach unten, wird beim Öffnen gestaucht)
      var sh = new Kit();
      for (i = 0; i < 12; i++) sh.box(i % 2 ? C.paint : C.paintL, 0, -(i + 1) / 12, 0, 0.012, 1 / 12, DT.dw - 0.02, { cls: 'p' });
      sh.haz(0.008, -1, 0, 0.006, 0.08, DT.dw - 0.02);
      return { st: k.build(), shut: sh.build({ hz: 'p' }) };
    },
    inst: function (c, g0) {
      var g = new T.Group(); g.rotation.y = PI; g0.add(g);
      var sh = pivot(g, c.shut, DT.hx + 0.015, DT.dy + DT.dh, 0); sh.scale.y = DT.dh;
      var red = glowBox(g, C.lampR, 1.385, DT.dy + 0.69, -0.82, 0.012, 0.07, 0.07);
      var grn = glowBox(g, C.lampG, 1.385, DT.dy + 0.56, -0.82, 0.012, 0.07, 0.07);
      var bc = beacon(g, C.lampA, DT.hx - 0.05, 0.14 + 1.32, -0.9, 0.8);
      var open = 0, t = 0;
      return function (dt, st) {
        t += dt;
        var mode = dockLights(st && st.phase, st && st.on), want = mode === 'green' ? 1 : 0;
        open += clamp(want - open, -dt * 0.8, dt * 0.8);
        sh.scale.y = DT.dh * (1 - 0.88 * smooth(open));
        red.material = glowMat(C.lampR, mode === 'red' ? 1 : 0.08);
        grn.material = glowMat(C.lampG, mode === 'green' ? 1 : 0.08);
        bc(dt, mode === 'amber');
      };
    }
  };

  // Hafen-Ladekran 3×5: Kai (vorn +x = Wasser) mit Pollern und Fendern, Portalkran mit Laufkatze, Container-Stapel
  var SC = { lx: [-0.85, 0.95], lz: 1.72, gy: 2.95, gz: 0.3, bx0: -1.95, bx1: 4.1, tY: 2.9, pick: [-0.25, 0], drop: [3.05, 1.72], top: 2.55 };
  B.dock_ship = {
    build: function () {
      var acc = ICON.dock_ship, k = new Kit(), i, s, j, lx = SC.lx, lz = SC.lz, gy = SC.gy;
      k.box(C.conc, 0, 0, 0, 3, 0.12, 5, { cls: 'c' });
      docks(k, 'dock_ship', 0.45);
      // Kaikante: Warnstreifen, Fender, Poller
      k.haz(1.44, 0.119, 0, 0.1, 0.012, 5);
      k.box(C.concD, 1.47, -0.4, 0, 0.06, 0.52, 5, { cls: 'c' });
      [-1.9, -0.65, 0.65, 1.9].forEach(function (z) { k.box(C.rubber, 1.52, -0.32, z, 0.07, 0.4, 0.34, { cls: 'b' }); k.bolt(1.555, -0.05, z, '+x', 0.015); });
      [-2.25, -1.25, 1.25, 2.25].forEach(function (z) {
        k.cyl(C.castD, 1.28, 0.12, z, 0.085, 0.03, 10, { cls: 'm' });
        k.cyl('#3a3e42', 1.28, 0.15, z, 0.055, 0.14, 10, { cls: 'm' });
        k.cyl('#3a3e42', 1.28, 0.29, z, 0.085, 0.04, 10, { cls: 'm' });
        k.cyl('#ffffff', 1.28, 0.2, z, 0.058, 0.04, 10, { cls: 'hz' });
      });
      // Kranschienen
      lx.forEach(function (x) { k.box(C.steelD, x, 0.12, 0, 0.06, 0.02, 4.9, { cls: 'm' }); });
      // Container-Stapel (gedeckte Farben)
      var CC = ['#8c4a36', '#4f6a80', '#a88a3c', '#5a6e4a', '#7a7f84'];
      [[-0.15, -1.1], [-0.15, 1.1]].forEach(function (p, pi) {
        for (j = 0; j < 2; j++) for (i = 0; i < 2 - (pi && j ? 1 : 0); i++) contK(k, CC[(pi * 3 + i + j * 2) % 5], p[0], 0.12 + i * 0.41, p[1] + (j - 0.5) * 0.44, 0.98);
      });
      // Abstellfläche für den nächsten Container
      k.haz(SC.pick[0], 0.121, SC.pick[1] - 0.25, 1.06, 0.006, 0.03); k.haz(SC.pick[0], 0.121, SC.pick[1] + 0.25, 1.06, 0.006, 0.03);
      // Portalkran: vier Stützen auf Fahrwerken, Portalträger, Querträger
      lx.forEach(function (x) {
        for (s = -1; s <= 1; s += 2) {
          k.box(C.castD, x, 0.14, s * lz, 0.14, 0.14, 0.5, { cls: 'p' });
          k.haz(x, 0.14, s * lz + 0.26, 0.142, 0.12, 0.02); k.haz(x, 0.14, s * lz - 0.26, 0.142, 0.12, 0.02);
          for (j = -1; j <= 1; j += 2) k.cylX(C.dark, x, 0.16, s * lz + j * 0.15, 0.05, 0.16, 10, { cls: 'm' });
          k.box(C.paintL, x, 0.28, s * lz, 0.13, gy - 0.28, 0.13, { cls: 'p' });
          k.rivets([x + 0.067, 0.5, s * lz], [x + 0.067, gy - 0.2, s * lz], 9, '+x');
        }
        k.box(C.paintL, x, gy - 0.05, 0, 0.16, 0.2, 2 * lz + 0.13, { cls: 'p' });
        k.haz(x + 0.082, gy - 0.02, 0, 0.004, 0.12, 2 * lz - 0.2);
      });
      for (s = -1; s <= 1; s += 2) {
        k.box(C.paintL, (lx[0] + lx[1]) / 2, 0.9, s * lz, lx[1] - lx[0], 0.12, 0.1, { cls: 'p' });
        k.beam(C.paint, [lx[0], 1.0, s * lz], [lx[1], gy - 0.08, s * lz], 0.06, { cls: 'p' });
        k.box(C.paintL, (lx[0] + lx[1]) / 2, gy - 0.1, s * lz, lx[1] - lx[0], 0.16, 0.12, { cls: 'p' });
      }
      // Ausleger (zwei Kastenträger) und Fahrbahn der Laufkatze
      for (s = -1; s <= 1; s += 2) {
        k.box(C.paintL, (SC.bx0 + SC.bx1) / 2, gy + 0.08, s * SC.gz, SC.bx1 - SC.bx0, 0.27, 0.14, { cls: 'p' });
        k.box(C.steelD, (SC.bx0 + SC.bx1) / 2, gy + 0.35, s * SC.gz, SC.bx1 - SC.bx0, 0.02, 0.04, { cls: 'm' });
        k.rivets([SC.bx0 + 0.1, gy + 0.3, s * (SC.gz + 0.071)], [SC.bx1 - 0.1, gy + 0.3, s * (SC.gz + 0.071)], 26, s > 0 ? '+z' : '-z');
        k.rivets([SC.bx0 + 0.1, gy + 0.13, s * (SC.gz + 0.071)], [SC.bx1 - 0.1, gy + 0.13, s * (SC.gz + 0.071)], 26, s > 0 ? '+z' : '-z');
        k.haz(SC.bx1 - 0.15, gy + 0.08, s * SC.gz, 0.3, 0.27, 0.144);
      }
      for (i = 0; i < 7; i++) k.box(C.paint, SC.bx0 + 0.3 + i * (SC.bx1 - SC.bx0 - 0.6) / 6, gy + 0.18, 0, 0.06, 0.06, 2 * SC.gz, { cls: 'p' });
      // A-Bock mit Abspannungen
      for (s = -1; s <= 1; s += 2) {
        k.beam(C.paintL, [lx[0] - 0.1, gy + 0.25, s * SC.gz], [lx[0] + 0.15, 4.15, s * 0.22], 0.09, { cls: 'p' });
        k.beam(C.paintL, [lx[1] - 0.1, gy + 0.25, s * SC.gz], [lx[0] + 0.15, 4.15, s * 0.22], 0.08, { cls: 'p' });
        k.beam(C.steelD, [lx[0] + 0.15, 4.12, s * 0.22], [SC.bx1 - 0.2, gy + 0.3, s * SC.gz], 0.03, { round: true, seg: 5, cls: 'm' });
        k.beam(C.steelD, [lx[0] + 0.15, 4.12, s * 0.22], [SC.bx0 + 0.2, gy + 0.3, s * SC.gz], 0.03, { round: true, seg: 5, cls: 'm' });
      }
      k.box(C.paint, lx[0] + 0.15, 4.12, 0, 0.14, 0.1, 0.56, { cls: 'p' });
      beaconBase(k, lx[0] + 0.15, 4.22, 0, 1);
      // Maschinenhaus am hinteren Ausleger-Ende
      k.box(C.paintL, SC.bx0 + 0.4, gy + 0.37, 0, 0.75, 0.42, 0.9, { cls: 'p' });
      k.box(C.castD, SC.bx0 + 0.4, gy + 0.79, 0, 0.8, 0.04, 0.95, { cls: 'p' });
      k.grille(SC.bx0 + 0.4, gy + 0.45, 0.451, 0.5, 0.22, '+z', 4);
      sign(k, acc, SC.bx0 + 0.776, gy + 0.5, 0, 0.36, 0.14, '+x');
      // Treppe an einer Stütze
      k.ladder(lx[0] - 0.09, -lz, 0.28, gy - 0.1, '-x', 0.12);
      // Laufkatze mit Führerhaus
      var tr = new Kit();
      tr.box(C.paint, 0, 0, 0, 0.46, 0.18, 0.76, { cls: 'p' });
      tr.box(C.castD, 0, 0.18, 0, 0.5, 0.03, 0.8, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) for (j = -1; j <= 1; j += 2) tr.cylZ(C.dark, j * 0.16, 0.0, s * SC.gz, 0.04, 0.06, 8, { cls: 'm' });
      tr.box(C.paintL, 0.0, -0.34, 0.5, 0.3, 0.26, 0.24, { cls: 'p' });
      tr.box(C.glass, 0.152, -0.3, 0.5, 0.01, 0.16, 0.2, { cls: 'm' });
      tr.box(C.glass, 0.0, -0.345, 0.5, 0.24, 0.005, 0.18, { cls: 'm' });
      tr.box(C.castD, 0.0, -0.08, 0.5, 0.06, 0.1, 0.06, { cls: 'p' });
      tr.haz(0.232, 0.02, 0, 0.006, 0.12, 0.7);
      // Spreader (Rahmen) und Seile (Einheitslänge)
      var sp = new Kit();
      sp.box(C.rail, 0, 0, 0, 1.0, 0.06, 0.1, { cls: 'p' });
      sp.box(C.rail, 0, 0, 0, 0.12, 0.08, 0.42, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) { sp.box(C.castD, s * 0.48, -0.03, 0, 0.06, 0.06, 0.42, { cls: 'p' }); sp.haz(s * 0.36, 0.06, 0, 0.12, 0.012, 0.1); }
      sp.box(C.castD, 0, 0.06, 0, 0.2, 0.08, 0.16, { cls: 'p' });
      var cb = new Kit();
      for (s = -1; s <= 1; s += 2) for (j = -1; j <= 1; j += 2) cb.box(C.dark, s * 0.08, 0, j * 0.06, 0.012, 1, 0.012, { cls: 'p' });
      var ct = new Kit(); contK(ct, '#8c4a36', 0, -0.4, 0, 0.98);
      return { st: k.build(), tr: tr.build({ m: 'p', hz: 'p' }), sp: sp.build({ hz: 'p' }), cb: cb.build(), ct: ct.build() };
    },
    inst: function (c, g) {
      var tr = pivot(g, c.tr, SC.pick[0], SC.gy + 0.37, 0), sp = pivot(g, c.sp, SC.pick[0], SC.top, 0), cb = pivot(g, c.cb, SC.pick[0], SC.top, 0);
      var ct = pivot(g, c.ct, SC.pick[0], 0.12 + 0.4, 0);
      var bc = beacon(g, C.lampR, SC.lx[0] + 0.15, 4.22, 0, 1);
      var R = runner(), CY = 11;
      function ease(a, b, u0, u1, u) { return a + (b - a) * smooth((u - u0) / (u1 - u0)); }
      return function (dt, st) {
        var v = R.step(dt, st), u = (R.t * 0.95) % CY, x, y, carry, show = true;
        var py = 0.12 + 0.4 + 0.03, dy = SC.drop[1] + 0.4 + 0.03;
        if (u < 1.3) { x = SC.pick[0]; y = ease(SC.top, py, 0, 1.3, u); carry = false; }
        else if (u < 1.7) { x = SC.pick[0]; y = py; carry = false; }
        else if (u < 3.0) { x = SC.pick[0]; y = ease(py, SC.top, 1.7, 3.0, u); carry = true; }
        else if (u < 5.3) { x = ease(SC.pick[0], SC.drop[0], 3.0, 5.3, u); y = SC.top; carry = true; }
        else if (u < 6.4) { x = SC.drop[0]; y = ease(SC.top, dy, 5.3, 6.4, u); carry = true; }
        else if (u < 6.8) { x = SC.drop[0]; y = dy; carry = true; }
        else if (u < 7.9) { x = SC.drop[0]; y = ease(dy, SC.top, 6.8, 7.9, u); carry = false; show = false; }
        else if (u < 10.2) { x = ease(SC.drop[0], SC.pick[0], 7.9, 10.2, u); y = SC.top; carry = false; show = u > 9.0; }
        else { x = SC.pick[0]; y = SC.top; carry = false; }
        tr.position.x = x; sp.position.set(x, y, 0); cb.position.set(x, y + 0.1, 0); cb.scale.y = Math.max(0.01, SC.gy + 0.37 - y - 0.1);
        if (carry) { ct.position.set(x, y - 0.03, 0); ct.visible = true; }
        else { ct.position.set(SC.pick[0], 0.12 + 0.4, 0); ct.visible = show; }
        bc(dt, true, 'blink');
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

  // parts(type) für Instancing (Vertrag 14.1): dieselbe Bauanleitung wie make(type).
  // statics: unbewegliche Teile bei r = 0, je Material EINE Geometrie (geteilt, je type gecacht).
  // dyn: Gruppe nur mit beweglichen/leuchtenden/farbwechselnden Teilen + anim(dt, st), oder null.
  // make(type) = statics + dyn (gleiche Geometrien und Materialien, pixelgleich).
  var PARTS = {};
  function parts(type) {
    var b = B[type];
    if (!b) throw new Error('FFModels.parts: unbekannter Typ ' + type);
    var c = TYPE_CACHE[type] || (TYPE_CACHE[type] = b.build());
    var statics = PARTS[type];
    if (!statics) {
      statics = [];
      // lift_top schaltet seine statischen Teile um (offen/verschüttet) → komplett in dyn
      if (type !== 'lift_top') {
        for (var i = 0; i < c.st.length; i++) {
          var p = c.st[i];
          statics.push({ geo: p.geo, mat: p.mat, cls: p.cls, castShadow: p.cls !== 'g', receiveShadow: true });
        }
      }
      PARTS[type] = statics;
    }
    if (type === 'lift_top') { var mk = make(type); mk.g.name = type + ':dyn'; return { statics: statics, dyn: mk }; }
    var g = new T.Group();
    g.name = type + ':dyn';
    var a = b.inst(c, g);
    return { statics: statics, dyn: g.children.length ? { g: g, anim: a } : null };
  }

  // ---------- Laufbänder ----------
  // Gummi-Belag mit Querrippen und Pfeilen (Periode 0.25 Felder). Kurven: u läuft entlang des Bogens
  // über 0.75 (= 3 Perioden), so bleiben Pfeile beim Übergang zur Geraden in Phase.
  var SPEED = [0, 0.6, 1.2, 2.4];
  var STRIPE = [null, '#e0b020', '#2f74c0', '#c23a2e'];
  var BT = [null];
  function beltCanvas() {
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    var x = cv.getContext('2d'), i;
    x.fillStyle = '#2b2b2d'; x.fillRect(0, 0, 256, 128);
    noise(x, 256, 128, 20, 70, 1500, 2, 77);
    for (i = 0; i < 32; i++) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(i * 8, 8, 2, 112); x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(i * 8 + 2, 8, 1, 112); }
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, 0, 256, 8); x.fillRect(0, 120, 256, 8);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, 8, 256, 2); x.fillRect(0, 118, 256, 2);
    x.strokeStyle = '#c9c6ba'; x.lineWidth = 9; x.lineJoin = 'miter'; x.lineCap = 'butt'; x.globalAlpha = 0.85;
    for (i = 0; i < 4; i++) {
      var cx = i * 64 + 30;
      x.beginPath(); x.moveTo(cx - 14, 34); x.lineTo(cx + 10, 64); x.lineTo(cx - 14, 94); x.stroke();
    }
    x.globalAlpha = 1;
    var tex = new T.CanvasTexture(cv);
    tex.encoding = T.sRGBEncoding; tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping; tex.anisotropy = 8;
    return tex;
  }
  var _beltImg = null;
  function beltTier(t) {
    if (BT[t]) return BT[t];
    if (!_beltImg) _beltImg = beltCanvas();
    var tex = t === 1 ? _beltImg : _beltImg.clone();
    tex.needsUpdate = true;
    return (BT[t] = { tex: tex, mat: new T.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }) });
  }
  function tick(dt) {
    for (var t = 1; t <= 3; t++) if (BT[t]) { var o = BT[t].tex.offset; o.x = (o.x - SPEED[t] * dt) % 1; }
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
  // Viertelring-Körper (Kurven-Rahmen)
  function arcPrism(cx, cz, r0, r1, a0, a1, y0, y1, seg) {
    var P = [], i, V = function (r, a, y) { return new T.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)); };
    var up = new T.Vector3(0, 1, 0), dn = new T.Vector3(0, -1, 0);
    for (i = 0; i < seg; i++) {
      var a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, m = (a + b) / 2;
      var rad = new T.Vector3(Math.cos(m), 0, Math.sin(m)), nrad = rad.clone().negate();
      pushTri(P, null, V(r0, a, y1), V(r1, a, y1), V(r1, b, y1), up); pushTri(P, null, V(r0, a, y1), V(r1, b, y1), V(r0, b, y1), up);
      pushTri(P, null, V(r1, a, y0), V(r1, b, y0), V(r1, b, y1), rad); pushTri(P, null, V(r1, a, y0), V(r1, b, y1), V(r1, a, y1), rad);
      if (r0 > 0.001) { pushTri(P, null, V(r0, a, y0), V(r0, b, y0), V(r0, b, y1), nrad); pushTri(P, null, V(r0, a, y0), V(r0, b, y1), V(r0, a, y1), nrad); }
    }
    var sg = a1 > a0 ? 1 : -1;
    [[a0, -sg], [a1, sg]].forEach(function (e) {
      var a = e[0], h = new T.Vector3(-Math.sin(a) * e[1], 0, Math.cos(a) * e[1]);
      pushTri(P, null, V(r0, a, y0), V(r1, a, y0), V(r1, a, y1), h); pushTri(P, null, V(r0, a, y0), V(r1, a, y1), V(r0, a, y1), h);
    });
    return toGeo(P);
  }
  function arcTop(cx, cz, r0, r1, a0, a1, y, seg, rings, uspan) {
    var P = [], U = [], up = new T.Vector3(0, 1, 0), i, j;
    var V = function (r, a) { return new T.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)); };
    for (j = 0; j < rings; j++) {
      var ra = r0 + (r1 - r0) * j / rings, rb = r0 + (r1 - r0) * (j + 1) / rings, va = j / rings, vb = (j + 1) / rings;
      for (i = 0; i < seg; i++) {
        var a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, ua = uspan * i / seg, ub = uspan * (i + 1) / seg;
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
      return arcTop(c.cx, c.cz, 0.12, 0.88, c.a0, c.a1, 0.22, 24, 6, 0.75);
    });
  }
  var BF = {};
  function beltFrame(tier, shape) {
    var key = tier + shape;
    if (BF[key]) return BF[key];
    var k = new Kit(), st = STRIPE[tier], i, s;
    if (shape === 'S') {
      k.box(C.castD, 0, 0.1, 0, 1.0, 0.115, 0.78, { cls: 'p' });
      for (s = -1; s <= 1; s += 2) {
        k.box(C.steelD, 0, 0.07, s * 0.415, 1.0, 0.18, 0.05, { cls: 'm' });
        k.box(C.steel, 0, 0.25, s * 0.405, 1.0, 0.014, 0.07, { cls: 'm' });
        k.box(C.steel, 0, 0.07, s * 0.43, 1.0, 0.014, 0.05, { cls: 'm' });
        k.box(st, 0, 0.19, s * 0.442, 1.0, 0.03, 0.006, { cls: 'b' });
        k.box(st, 0, 0.264, s * 0.418, 1.0, 0.004, 0.022, { cls: 'b' });
        for (i = -1; i <= 1; i += 2) k.bolt(i * 0.3, 0.13, s * 0.441, s > 0 ? '+z' : '-z', 0.013);
        k.box(C.cast, 0, 0, s * 0.39, 0.08, 0.07, 0.06, { cls: 'p' });
        k.box(C.castD, 0, 0, s * 0.39, 0.13, 0.012, 0.1, { cls: 'p' });
      }
      k.box(C.cast, 0, 0.04, 0, 0.06, 0.04, 0.8, { cls: 'p' });
      k.cylZ(C.steelL, -0.46, 0.165, 0, 0.042, 0.78, 10, { cls: 'm' });
      k.cylZ(C.steelL, 0.46, 0.165, 0, 0.042, 0.78, 10, { cls: 'm' });
    } else {
      var c = curve(shape);
      k.put(arcPrism(c.cx, c.cz, 0.05, 0.95, c.a0, c.a1, 0.1, 0.215, 12), C.castD, 0, 0, 0, 1, 1, 1, { cls: 'b' });
      k.put(arcPrism(c.cx, c.cz, 0.0, 0.11, c.a0, c.a1, 0.07, 0.25, 6), C.steelD, 0, 0, 0, 1, 1, 1, { cls: 'm' });
      k.put(arcPrism(c.cx, c.cz, 0.0, 0.12, c.a0, c.a1, 0.25, 0.264, 6), C.steel, 0, 0, 0, 1, 1, 1, { cls: 'm' });
      k.put(arcPrism(c.cx, c.cz, 0.89, 0.94, c.a0, c.a1, 0.07, 0.25, 16), C.steelD, 0, 0, 0, 1, 1, 1, { cls: 'm' });
      k.put(arcPrism(c.cx, c.cz, 0.875, 0.945, c.a0, c.a1, 0.25, 0.264, 16), C.steel, 0, 0, 0, 1, 1, 1, { cls: 'm' });
      k.put(arcPrism(c.cx, c.cz, 0.94, 0.946, c.a0, c.a1, 0.175, 0.205, 16), st, 0, 0, 0, 1, 1, 1, { cls: 'b' });
      k.put(arcPrism(c.cx, c.cz, 0.899, 0.921, c.a0, c.a1, 0.264, 0.268, 16), st, 0, 0, 0, 1, 1, 1, { cls: 'b' });
      k.put(arcPrism(c.cx, c.cz, 0.03, 0.06, c.a0, c.a1, 0.264, 0.268, 4), st, 0, 0, 0, 1, 1, 1, { cls: 'b' });
      var m = (c.a0 + c.a1) / 2;
      [0.25, 0.5, 0.75].forEach(function (f) {
        var a = c.a0 + (c.a1 - c.a0) * f, ox = Math.cos(a), oz = Math.sin(a);
        var q = new T.Quaternion().setFromUnitVectors(UP, new T.Vector3(ox, 0, oz));
        k.put(gHex(), C.steelL, c.cx + ox * 0.94, 0.13, c.cz + oz * 0.94, 0.013, 0.01, 0.013, { q: q, cls: 'm' });
      });
      k.box(C.cast, c.cx + 0.9 * Math.cos(m), 0, c.cz + 0.9 * Math.sin(m), 0.08, 0.07, 0.08, { cls: 'p' });
      k.box(C.cast, c.cx + 0.5 * Math.cos(m), 0.04, c.cz + 0.5 * Math.sin(m), 0.06, 0.04, 0.8, { ry: -m, cls: 'p' });
    }
    return (BF[key] = k.build({ p: 'm', b: 'm' }));
  }
  function belt(tier, shape) {
    tier = tier || 1; shape = shape || 'S';
    var g = new T.Group(), f = beltFrame(tier, shape);
    inst(f, g);
    var bt = beltTier(tier), s = mesh(beltSurface(shape), bt.mat); s.castShadow = false; g.add(s);
    g.name = 'belt' + tier + shape;
    return { g: g, anim: function () {} };
  }

  // ---------- Rohrleitungen ----------
  // pipe(mask): Bit 1<<dir für verbundene Seiten (0 = +x, 1 = +z, 2 = −x, 3 = −z). Achse auf y = PY.
  // pipeParts(mask) → { geo, mat }: EINE Geometrie + EIN Material je Maske (für InstancedMesh)
  var PIPES = {}, _qx = new T.Quaternion(), _qy = new T.Quaternion(), _X = new T.Vector3(1, 0, 0);
  function pipeKit(mask) {
    var k = new Kit('m'), d = [], i, n;
    for (i = 0; i < 4; i++) if (mask & (1 << i)) d.push(i);
    n = d.length;
    function seg(dir, a, b, fl) {
      k.at(0, 0, -dir * HP);
      k.cylX(PCOL, (a + b) / 2, PY, 0, PR, b - a, 14);
      if (fl) k.flange(PCOLD, 0.484, PY, 0, PFR, '+x', 6);
      k.reset();
    }
    function cap(dir, x) {
      k.at(0, 0, -dir * HP);
      k.flange(PCOLD, x, PY, 0, PFR * 0.95, '-x', 6);
      k.put(gSphere(12, 6), PCOLD, x + 0.02, PY, 0, 0.035, PR * 0.9, PR * 0.9);
      k.reset();
    }
    function valve() {
      k.cyl(C.castD, 0, PY + PR - 0.01, 0, 0.05, 0.08, 8);
      k.cyl(C.steelD, 0, PY + PR + 0.07, 0, 0.012, 0.1, 6);
      k.put(gTorus(0.16, 4, 14), '#8a3a2c', 0, PY + PR + 0.16, 0, 0.075, 0.075, 0.075, { rx: HP });
      k.box('#8a3a2c', 0, PY + PR + 0.16, 0, 0.14, 0.012, 0.012, { c: true });
      k.box('#8a3a2c', 0, PY + PR + 0.16, 0, 0.012, 0.012, 0.14, { c: true });
    }
    if (n === 0) {
      seg(0, -0.3, 0.3, false); cap(0, 0.3); cap(2, 0.3);
      pipeSupport(k, 0, 0, false, true);
    } else if (n === 1) {
      seg(d[0], -0.12, 0.5, true); cap(d[0] + 2, 0.12);
      k.at(0, 0, -d[0] * HP); pipeSupport(k, 0.12, 0, false, true); k.reset();
    } else if (n === 2 && (d[1] - d[0]) === 2) {
      k.at(0, 0, -d[0] * HP);
      k.cylX(PCOL, 0, PY, 0, PR, 1, 14);
      k.flange(PCOLD, 0.484, PY, 0, PFR, '+x', 6); k.flange(PCOLD, -0.484, PY, 0, PFR, '-x', 6);
      k.cylX(PCOLD, 0, PY, 0, PR + 0.006, 0.02, 14);
      pipeSupport(k, 0.18, 0, false, true);
      k.reset();
    } else if (n === 2) {
      var a = (d[0] === 0 && d[1] === 3) ? 3 : d[0];
      k.at(0, 0, -a * HP);
      _qy.setFromAxisAngle(UP, PI); _qx.setFromAxisAngle(_X, HP);
      k.put(gTorus(PR / 0.5, 10, 12, HP), PCOL, 0.5, PY, 0.5, 0.5, 0.5, 0.5, { q: _qy.clone().multiply(_qx) });
      k.flange(PCOLD, 0.484, PY, 0, PFR, '+x', 6);
      k.flange(PCOLD, 0, PY, 0.484, PFR, '+z', 6);
      k.put(gSphere(10, 6), PCOLD, 0.5 - 0.5 * Math.SQRT1_2, PY, 0.5 - 0.5 * Math.SQRT1_2, PR + 0.006, PR + 0.006, PR + 0.006);
      k.reset();
      k.at(0, 0, -a * HP - PI / 4);
      pipeSupport(k, 0.5 * Math.SQRT2 - 0.5, 0, true, true);
      k.reset();
    } else {
      for (i = 0; i < n; i++) seg(d[i], 0.1, 0.5, true);
      k.put(gSphere(14, 8), PCOLD, 0, PY, 0, PR + 0.04, PR + 0.04, PR + 0.04);
      for (i = 0; i < n; i++) { k.at(0, 0, -d[i] * HP); k.flange(PCOLD, 0.11, PY, 0, PR + 0.05, '+x', 4); k.reset(); }
      valve();
      pipeSupport(k, 0, 0, false, true);
    }
    return k;
  }
  function pipeParts(mask) {
    mask = (mask | 0) & 15;
    if (PIPES[mask]) return PIPES[mask];
    var k = pipeKit(mask), all = [];
    for (var c in k.parts) all = all.concat(k.parts[c]);
    return (PIPES[mask] = { geo: merge(all, 'm'), mat: mat('m') });
  }
  function pipe(mask) {
    var p = pipeParts(mask), g = new T.Group();
    g.add(mesh(p.geo, p.mat));
    g.name = 'pipe' + ((mask | 0) & 15);
    return { g: g, anim: function () {} };
  }

  // ---------- Fahrzeuge ----------
  // vehicle('truck'): Sattelzug mit Container-Auflieger, vorn = +x, Mitte bei x = 0, Räder auf y = 0.
  // vehicle('ship'): Containerschiff, vorn = +x, ~12 lang, 3 breit, Wasserlinie bei y = 0 (Rumpf bis y = −0.5).
  var VEH = {};
  var TRK = { wr: 0.15, axles: [1.0, 0.36, -0.82, -1.06] };
  function truckBuild() {
    var k = new Kit(), i, s, cab = '#b8862b', cabD = shade(cab, 0.7), cnt = '#4f6a80';
    // Fahrgestell Zugmaschine
    for (s = -1; s <= 1; s += 2) k.box(C.dark, 0.55, 0.2, s * 0.17, 1.3, 0.08, 0.05, { cls: 'm' });
    k.box(C.castD, 0.3, 0.29, 0, 0.3, 0.03, 0.34, { cls: 'm' });
    k.cylX(C.steel, 0.42, 0.3, 0.24, 0.07, 0.28, 12, { cls: 'm' });
    k.cylX(C.dark, 0.42, 0.3, -0.24, 0.06, 0.2, 10, { cls: 'm' });
    // Fahrerhaus (Frontlenker)
    k.box(cab, 0.9, 0.3, 0, 0.56, 0.66, 0.6, { cls: 'b' });
    k.box(cabD, 0.9, 0.96, 0, 0.5, 0.06, 0.56, { cls: 'b' });
    k.box(C.glass, 1.182, 0.64, 0, 0.01, 0.26, 0.52, { cls: 'm' });
    for (s = -1; s <= 1; s += 2) { k.box(C.glass, 1.0, 0.66, s * 0.302, 0.26, 0.22, 0.01, { cls: 'm' }); k.box(C.dark, 1.22, 0.6, s * 0.34, 0.02, 0.16, 0.03, { cls: 'b' }); k.box(C.castD, 1.19, 0.75, s * 0.32, 0.06, 0.02, 0.06, { cls: 'm' }); }
    k.box(C.dark, 1.182, 0.36, 0, 0.012, 0.2, 0.4, { cls: 'b' });
    for (i = 0; i < 4; i++) k.box(C.steelL, 1.19, 0.39 + i * 0.045, 0, 0.008, 0.012, 0.38, { cls: 'm' });
    k.haz(1.2, 0.22, 0, 0.06, 0.1, 0.62);
    for (s = -1; s <= 1; s += 2) { k.box(C.lampW, 1.232, 0.26, s * 0.24, 0.006, 0.05, 0.08, { cls: 'g' }); k.box(C.lampA, 1.232, 0.26, s * 0.3, 0.006, 0.04, 0.02, { cls: 'g' }); }
    k.box(C.castD, 1.06, 0.98, 0, 0.12, 0.05, 0.5, { cls: 'm' });
    for (s = -1; s <= 1; s += 2) k.box(C.lampA, 1.06, 1.03, s * 0.18, 0.05, 0.035, 0.05, { cls: 'g' });
    for (s = -1; s <= 1; s += 2) { k.box(C.castD, 0.75, 0.2, s * 0.31, 0.12, 0.03, 0.04, { cls: 'm' }); k.cyl(C.chrome, 0.6, 0.3, s * 0.22, 0.025, 0.75, 8, { cls: 'm' }); }
    k.box(C.paintD, 0.64, 0.3, 0, 0.06, 0.5, 0.56, { cls: 'p' });
    // Auflieger mit Container
    k.box(C.castD, -0.42, 0.38, 0, 1.78, 0.07, 0.62, { cls: 'm' });
    k.box('#ffffff', -0.42, 0.4, 0.312, 1.78, 0.03, 0.006, { cls: 'hz' }); k.box('#ffffff', -0.42, 0.4, -0.312, 1.78, 0.03, 0.006, { cls: 'hz' });
    for (s = -1; s <= 1; s += 2) { k.box(C.steelD, -0.35, 0.22, s * 0.29, 0.6, 0.03, 0.02, { cls: 'm' }); k.box(C.steelD, -0.35, 0.3, s * 0.29, 0.6, 0.03, 0.02, { cls: 'm' }); k.box(C.castD, 0.14, 0.12, s * 0.2, 0.03, 0.26, 0.03, { cls: 'm' }); k.box(C.rubber, -1.24, 0.08, s * 0.25, 0.01, 0.16, 0.1, { cls: 'b' }); }
    k.haz(-1.31, 0.24, 0, 0.03, 0.06, 0.6);
    for (s = -1; s <= 1; s += 2) { k.box(C.lampR, -1.327, 0.31, s * 0.25, 0.006, 0.04, 0.08, { cls: 'g' }); k.box(C.lampA, -1.327, 0.31, s * 0.18, 0.006, 0.04, 0.04, { cls: 'g' }); }
    contK(k, cnt, -0.44, 0.45, 0, 1.72, 'p', 0.58, 0.6);
    return k.build({ g: 'g' });
  }
  function wheelPair() {
    var k = new Kit(), s, i;
    for (s = -1; s <= 1; s += 2) {
      k.cylZ(C.rubber, 0, 0, s * 0.25, TRK.wr, 0.1, 16);
      k.cylZ(C.steelL, 0, 0, s * 0.302, 0.085, 0.006, 14);
      k.cylZ(C.castD, 0, 0, s * 0.305, 0.035, 0.01, 10);
      for (i = 0; i < 5; i++) k.cylZ(C.dark, Math.cos(i * PI * 0.4) * 0.058, Math.sin(i * PI * 0.4) * 0.058, s * 0.306, 0.012, 0.006, 6);
      k.box(C.rubber, 0.0, 0.135, s * 0.25, 0.04, 0.03, 0.1, { c: true });
    }
    return k.build({ m: 'b', p: 'b' });
  }
  function shipHull() {
    return G('shiphull', function () {
      var s = new T.Shape();
      s.moveTo(-6, -1.25); s.quadraticCurveTo(-6, -1.5, -5.7, -1.5); s.lineTo(3.0, -1.5);
      s.quadraticCurveTo(5.6, -1.4, 6.05, 0); s.quadraticCurveTo(5.6, 1.4, 3.0, 1.5);
      s.lineTo(-5.7, 1.5); s.quadraticCurveTo(-6, 1.5, -6, 1.25); s.lineTo(-6, -1.25);
      var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
      g.rotateX(-HP); g.translate(0, -0.5, 0);
      return flat(g);
    });
  }
  var SHIP = { bays: 8, rows: 6, tiers: 2, x0: -3.75, dx: 1.06, z0: -1.1, dz: 0.44, y0: 0.86, dy: 0.42 };
  function shipBuild() {
    var k = new Kit('p'), i, s, j, hb = shipHull(), wht = '#d9d9d2';
    k.put(hb, '#38424c', 0, 0.125, 0, 1, 1.25, 1, { cls: 'p' });
    k.put(hb, '#7e2f26', 0, -0.2, 0, 1.004, 0.6, 1.006, { cls: 'b' });
    k.put(hb, '#d9d9d2', 0, 0.12, 0, 1.006, 0.03, 1.008, { cls: 'b' });
    k.put(hb, '#56605a', 0, 0.76, 0, 0.98, 0.02, 0.96, { cls: 'b' });
    // Bug: Back mit Mast, Ankerspill, Anker
    k.box('#38424c', 4.6, 0.75, 0, 1.0, 0.18, 2.3, { cls: 'p' });
    k.box(C.castD, 4.5, 0.93, 0, 0.4, 0.1, 0.6, { cls: 'm' });
    k.cyl(C.paintL, 5.0, 0.93, 0, 0.04, 0.9, 8, { cls: 'm' });
    k.box(C.lampW, 5.0, 1.83, 0, 0.05, 0.05, 0.05, { cls: 'g' });
    for (s = -1; s <= 1; s += 2) k.box(C.dark, 5.0, 0.45, s * 1.02, 0.18, 0.22, 0.04, { rx: s * 0.6, cls: 'b' });
    // Lukensüll und Laschbrücken
    for (i = 0; i < SHIP.bays; i++) k.box('#4a5258', SHIP.x0 + i * SHIP.dx, 0.76, 0, 1.0, 0.1, 2.7, { cls: 'p' });
    for (i = 0; i <= SHIP.bays; i++) {
      var bx = SHIP.x0 - SHIP.dx / 2 + i * SHIP.dx;
      k.box(C.castD, bx, 0.76, 1.32, 0.05, 0.9, 0.05, { cls: 'm' }); k.box(C.castD, bx, 0.76, -1.32, 0.05, 0.9, 0.05, { cls: 'm' });
      k.box(C.castD, bx, 1.62, 0, 0.04, 0.04, 2.66, { cls: 'm' });
    }
    // Aufbau achtern mit Brücke, Schornstein, Rettungsboot
    k.box(wht, -5.05, 0.76, 0, 1.0, 1.6, 2.2, { cls: 'p' });
    for (j = 0; j < 4; j++) { k.box(C.glass, -4.545, 1.0 + j * 0.36, 0, 0.01, 0.12, 1.9, { cls: 'm' }); for (s = -1; s <= 1; s += 2) k.box(C.glass, -5.05, 1.0 + j * 0.36, s * 1.105, 0.8, 0.12, 0.01, { cls: 'm' }); }
    k.box(wht, -4.95, 2.36, 0, 0.8, 0.36, 2.9, { cls: 'p' });
    k.box(C.glass, -4.545, 2.46, 0, 0.01, 0.16, 2.7, { cls: 'm' });
    k.box(C.castD, -4.95, 2.72, 0, 0.86, 0.04, 2.96, { cls: 'm' });
    k.box(C.lampR, -4.7, 2.5, -1.455, 0.08, 0.06, 0.01, { cls: 'g' }); k.box(C.lampG, -4.7, 2.5, 1.455, 0.08, 0.06, 0.01, { cls: 'g' });
    k.cyl(C.paintL, -5.0, 2.76, 0, 0.03, 0.7, 6, { cls: 'm' });
    k.box(C.paintL, -5.0, 3.2, 0, 0.04, 0.04, 0.5, { cls: 'm' });
    k.box('#38424c', -5.75, 0.76, 0, 0.5, 2.5, 0.7, { cls: 'p' });
    k.box(C.rail, -5.75, 2.8, 0, 0.52, 0.18, 0.72, { cls: 'b' });
    k.box(C.dark, -5.75, 3.0, 0, 0.5, 0.26, 0.7, { cls: 'b' });
    for (s = -1; s <= 1; s += 2) {
      k.box('#d8672a', -5.4, 1.4, s * 1.25, 0.6, 0.18, 0.22, { cls: 'b' });
      k.box(wht, -5.4, 1.58, s * 1.25, 0.56, 0.05, 0.2, { cls: 'b' });
      k.box(C.castD, -5.4, 1.2, s * 1.18, 0.04, 0.4, 0.04, { cls: 'm' });
    }
    k.railing([[-5.98, -1.2], [-5.98, 1.2]], 0.76, 0.2, C.paintL);
    var rd = new Kit();
    rd.box(C.dark, 0, 0, 0, 0.06, 0.06, 0.06, { cls: 'p' });
    rd.box(C.paintL, 0, 0.06, 0, 0.06, 0.03, 0.5, { cls: 'p' });
    return { st: k.build(), radar: rd.build() };
  }
  var _cGeo = null, _cMat = null, SHIP_COLS = ['#8c4a36', '#4f6a80', '#a88a3c', '#5a6e4a', '#7a7f84', '#9c5a2c', '#4a4f6a', '#6d4a3a', '#8a9094'];
  function contGeo() {
    if (_cGeo) return _cGeo;
    var k = new Kit('b'); contK(k, '#f2f2f2', 0, 0, 0, 0.98, 'b');
    _cGeo = merge(k.parts.b, 'b');
    _cMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
    return _cGeo;
  }
  function vehicle(kind) {
    var g = new T.Group(), inner = new T.Group(), c, i, t = 0;
    g.add(inner); g.name = 'vehicle_' + kind;
    if (kind === 'truck') {
      c = VEH.truck || (VEH.truck = { st: truckBuild(), wh: wheelPair() });
      inst(c.st, inner);
      var wh = TRK.axles.map(function (x) { return pivot(inner, c.wh, x, TRK.wr, 0); });
      return { g: g, anim: function (dt, st) {
        var v = st && st.speed ? st.speed : 0;
        for (i = 0; i < wh.length; i++) wh[i].rotation.z -= dt * v / TRK.wr;
      } };
    }
    if (kind === 'ship') {
      c = VEH.ship || (VEH.ship = shipBuild());
      inst(c.st, inner);
      var radar = pivot(inner, c.radar, -5.0, 3.47, 0);
      var N = SHIP.bays * SHIP.rows * SHIP.tiers, im = new T.InstancedMesh(contGeo(), _cMat, N), m4 = new T.Matrix4(), cl = new T.Color(), r = rng(77), n = 0;
      for (var tr = 0; tr < SHIP.tiers; tr++) for (var b = 0; b < SHIP.bays; b++) for (var rw = 0; rw < SHIP.rows; rw++) {
        m4.makeTranslation(SHIP.x0 + b * SHIP.dx, SHIP.y0 + tr * SHIP.dy, SHIP.z0 + rw * SHIP.dz);
        im.setMatrixAt(n, m4);
        cl.copy(lin(SHIP_COLS[Math.floor(r() * SHIP_COLS.length)])).multiplyScalar(0.9 + r() * 0.2);
        im.setColorAt(n, cl); n++;
      }
      im.castShadow = true; im.receiveShadow = true; im.count = 0; inner.add(im);
      var bob = Math.random() * 6;
      return { g: g, anim: function (dt, st) {
        t += dt;
        var ld = st && typeof st.load === 'number' ? clamp(st.load, 0, 1) : 0;
        im.count = Math.round(ld * N);
        radar.rotation.y += dt * 1.5;
        inner.rotation.x = 0.008 * Math.sin(t * 0.6 + bob);
        inner.position.y = 0.025 * Math.sin(t * 0.9 + bob);
      } };
    }
    throw new Error('FFModels.vehicle: unbekannt ' + kind);
  }

  // ---------- Items ----------
  // je Item EINE Geometrie (Vertex-Farben) und EIN Material (nach Oberflächenart geteilt)
  var IMATS = {};
  function imat(kind) {
    if (IMATS[kind]) return IMATS[kind];
    var o = { rock: [0.85, 0.02], ore: [0.55, 0.3], gloss: [0.28, 0.15], metal: [0.3, 0.45], paint: [0.5, 0.2], plastic: [0.45, 0.0], plant: [0.8, 0], rubber: [0.93, 0], pcb: [0.4, 0.2] }[kind] || [0.6, 0.1];
    return (IMATS[kind] = new T.MeshStandardMaterial({ vertexColors: true, roughness: o[0], metalness: o[1] }));
  }
  var ICACHE = {};
  // Erzbrocken: Hauptbrocken + Nebenbrocken + Glanz-/Kristallpunkte
  function oreLump(k, seed, base, dark, glint, n, glintGeo) {
    var r = rng(seed), i;
    k.put(lumpy(seed, 0.55), base, 0, 0.07, 0, 0.11, 0.075, 0.095, { ry: r() * 6, jit: 0.08 });
    k.put(lumpy(seed + 1, 0.6), dark, 0.07, 0.05, 0.045, 0.06, 0.05, 0.055, { ry: r() * 6, jit: 0.08 });
    k.put(lumpy(seed + 2, 0.5), shade(base, 1.1), -0.065, 0.045, -0.04, 0.05, 0.042, 0.05, { ry: r() * 6 });
    for (i = 0; i < n; i++) {
      var a = r() * PI * 2, e = 0.3 + r() * 0.9, rr = 0.085;
      var x = Math.cos(a) * Math.cos(e) * rr, y = 0.07 + Math.sin(e) * 0.07, z = Math.sin(a) * Math.cos(e) * rr * 0.9;
      k.put(glintGeo || gOcta(), i % 2 ? glint : shade(glint, 1.25), x, y, z, 0.018 + r() * 0.012, 0.025 + r() * 0.02, 0.018 + r() * 0.012, { rx: r() * 3, rz: r() * 3 });
    }
  }
  var IB = {
    ore_iron: function (k) { oreLump(k, 3, '#7a4835', '#5a3527', '#b9b3ad', 6); return 'ore'; },
    ore_copper: function (k) { oreLump(k, 13, '#5e6862', '#46504b', '#36c4a0', 7); k.put(gOcta(), '#d98a4e', 0.0, 0.14, 0.02, 0.02, 0.03, 0.02); return 'ore'; },
    coal: function (k) {
      var r = rng(23);
      k.put(gDode(), '#2c2c31', 0, 0.065, 0, 0.1, 0.07, 0.09, { ry: 0.4, jit: 0.25 });
      k.put(gDode(), '#232327', 0.075, 0.045, 0.05, 0.055, 0.045, 0.05, { ry: 1, jit: 0.25 });
      k.put(gDode(), '#3a3a42', -0.07, 0.04, -0.03, 0.05, 0.04, 0.05, { ry: 2, jit: 0.3 });
      for (var i = 0; i < 4; i++) k.box('#6a6a78', (r() - 0.5) * 0.12, 0.1 + r() * 0.03, (r() - 0.5) * 0.1, 0.03, 0.006, 0.02, { ry: r() * 3, rz: (r() - 0.5) * 0.6 });
      return 'gloss';
    },
    limestone: function (k) {
      k.put(lumpy(33, 0.3), '#d9cfb2', 0, 0.06, 0, 0.115, 0.065, 0.1, { jit: 0.06 });
      k.box('#cbbf9d', 0.04, 0.09, -0.02, 0.1, 0.05, 0.08, { ry: 0.5, rz: 0.15 });
      k.box('#e8e1cc', -0.06, 0.03, 0.04, 0.07, 0.05, 0.06, { ry: 1.2 });
      k.put(gOcta(), '#f6f2e6', 0.02, 0.125, 0.03, 0.02, 0.02, 0.02);
      k.put(gOcta(), '#f6f2e6', -0.04, 0.1, -0.05, 0.015, 0.015, 0.015);
      return 'rock';
    },
    ingot: function (k, c) {
      k.put(gFrustum4(0.74), c, 0, 0.045, 0, 0.18 * 0.7071 * 1.414, 0.09, 0.09 * 1.414, { cls: 'b' });
      k.box(shade(c, 1.15), 0, 0.09, 0, 0.12, 0.004, 0.055);
      k.box(shade(c, 0.75), 0.03, 0.093, 0, 0.03, 0.003, 0.02);
      return 'metal';
    },
    plate: function (k, c) {
      k.box(shade(c, 0.82), 0.01, 0, 0.008, 0.22, 0.022, 0.22, { ry: 0.08 });
      k.box(c, 0, 0.022, 0, 0.22, 0.022, 0.22);
      k.box(shade(c, 1.12), 0, 0.044, 0, 0.2, 0.002, 0.2);
      [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(function (p) { k.cyl(shade(c, 0.5), p[0] * 0.085, 0.044, p[1] * 0.085, 0.012, 0.003, 8); });
      return 'metal';
    },
    rod: function (k, c) {
      [[-0.032, 0.03], [0.032, 0.03], [0, 0.085]].forEach(function (p) { k.cyl(c, 0, p[1], p[0], 0.03, 0.26, 8, { c: true, rz: HP }); k.cyl(shade(c, 1.25), 0.131, p[1], p[0], 0.026, 0.004, 8, { c: true, rz: HP }); });
      k.box('#3a3836', -0.07, 0, 0, 0.022, 0.125, 0.125); k.box('#3a3836', 0.07, 0, 0, 0.022, 0.125, 0.125);
      return 'metal';
    },
    screw: function (k, c) {
      [[-0.045, 1], [0.045, -1]].forEach(function (p) {
        k.put(gHex(), c, p[1] * -0.07, 0.055, p[0], 0.05, 0.04, 0.05, { rz: p[1] * HP });
        k.cyl(shade(c, 0.82), p[1] * 0.025, 0.055, p[0], 0.022, 0.15, 8, { c: true, rz: HP });
        for (var i = 0; i < 5; i++) k.cyl(shade(c, 0.68), p[1] * (-0.025 + i * 0.024), 0.055, p[0], 0.028, 0.008, 8, { c: true, rz: HP });
      });
      return 'metal';
    },
    coil: function (k, c) {
      k.cyl('#55595d', 0, 0.1, 0.07, 0.1, 0.02, 14, { c: true, rx: HP });
      k.cyl('#55595d', 0, 0.1, -0.07, 0.1, 0.02, 14, { c: true, rx: HP });
      k.cyl(c, 0, 0.1, 0, 0.08, 0.12, 14, { c: true, rx: HP });
      for (var i = 0; i < 4; i++) k.put(gTorus(0.1, 4, 14), shade(c, i % 2 ? 0.85 : 1.1), 0, 0.1, -0.045 + i * 0.03, 0.08, 0.08, 0.08);
      k.cyl('#2a2a2a', 0, 0.1, 0, 0.025, 0.16, 8, { c: true, rx: HP });
      return 'metal';
    },
    cable: function (k, c) {
      k.put(gTorus(0.36, 6, 14), c, 0, 0.03, 0, 0.085, 0.085, 0.085, { rx: HP });
      k.put(gTorus(0.36, 6, 14), shade(c, 1.12), 0.008, 0.074, 0.004, 0.075, 0.075, 0.075, { rx: HP });
      k.cyl('#d4874a', 0.105, 0.03, -0.05, 0.012, 0.05, 6, { c: true, rz: HP });
      k.cyl('#d4874a', 0.1, 0.074, 0.05, 0.012, 0.05, 6, { c: true, rz: HP });
      return 'plastic';
    },
    block: function (k, c) {
      k.put(gRBox(0.22, 0.15, 0.02), c, 0, 0.06, 0, 1, 0.12, 1, { jit: 0.03 });
      k.box(shade(c, 0.6), -0.05, 0.12, 0, 0.065, 0.004, 0.08);
      k.box(shade(c, 0.6), 0.05, 0.12, 0, 0.065, 0.004, 0.08);
      return 'rock';
    },
    biofuel: function (k, c) {
      var r = rng(66);
      k.put(gRBox(0.2, 0.14, 0.025), c, 0, 0.05, 0, 1, 0.1, 1);
      for (var i = 0; i < 6; i++) k.box(i % 2 ? '#a8b05a' : '#5e7a2c', (r() - 0.5) * 0.16, 0.1, (r() - 0.5) * 0.1, 0.06, 0.004, 0.008, { ry: r() * 3 });
      k.box('#8a6a3a', 0, 0.05, 0.072, 0.2, 0.02, 0.004);
      k.box('#8a6a3a', 0, 0.05, -0.072, 0.2, 0.02, 0.004);
      return 'plant';
    },
    rplate: function (k, c) {
      k.box(c, 0, 0, 0, 0.23, 0.04, 0.23);
      k.box(shade(c, 1.3), 0, 0.04, 0, 0.23, 0.025, 0.05);
      k.box(shade(c, 1.3), 0, 0.04, 0, 0.05, 0.025, 0.23);
      [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(function (p) { k.put(gHex(), '#c7ccd1', p[0] * 0.085, 0.04, p[1] * 0.085, 0.016, 0.014, 0.016); });
      return 'metal';
    },
    rotor: function (k, c) {
      k.cyl(shade(c, 0.75), 0, 0, 0, 0.05, 0.08, 12);
      k.cyl('#9aa3ab', 0, 0.08, 0, 0.018, 0.05, 8);
      for (var i = 0; i < 5; i++) {
        var a = i / 5 * PI * 2;
        k.box(c, 0.08 * Math.cos(a), 0.045, 0.08 * Math.sin(a), 0.11, 0.014, 0.055, { c: true, ry: -a, rx: 0.45 });
      }
      return 'metal';
    },
    motor: function (k, c) {
      k.box('#3b3d40', 0, 0, 0, 0.17, 0.025, 0.13);
      k.cyl(c, -0.01, 0.1, 0, 0.075, 0.18, 14, { c: true, rz: HP });
      for (var i = 0; i < 6; i++) k.cyl(shade(c, 0.72), -0.08 + i * 0.03, 0.1, 0, 0.082, 0.01, 14, { c: true, rz: HP });
      k.cyl('#a9b1b8', 0.09, 0.1, 0, 0.076, 0.02, 14, { c: true, rz: HP });
      k.cyl('#d0d5da', 0.125, 0.1, 0, 0.014, 0.06, 8, { c: true, rz: HP });
      k.box('#2b2b2d', -0.02, 0.17, 0, 0.06, 0.04, 0.06);
      return 'paint';
    },
    plastic: function (k, c) {
      k.rbox(shade(c, 0.9), 0.012, 0, 0.01, 0.22, 0.028, 0.19, 0.03, { ry: 0.12 });
      k.rbox(c, 0, 0.03, 0, 0.22, 0.028, 0.19, 0.03);
      k.rbox(shade(c, 1.06), -0.008, 0.06, -0.004, 0.22, 0.028, 0.19, 0.03, { ry: -0.09 });
      k.box('#3f78b0', 0.03, 0.088, 0.02, 0.07, 0.003, 0.05, { ry: -0.09 });
      k.box('#f4f2ea', 0.03, 0.0895, 0.02, 0.04, 0.002, 0.012, { ry: -0.09 });
      return 'plastic';
    },
    rubber: function (k, c) {
      k.rbox(c, 0, 0, 0, 0.21, 0.12, 0.16, 0.04);
      for (var i = 0; i < 4; i++) k.box(shade(c, 0.55), -0.075 + i * 0.05, 0.12, 0, 0.014, 0.004, 0.13);
      k.box('#e2ae1c', 0.0, 0.06, 0.0805, 0.07, 0.03, 0.002);
      k.cyl(shade(c, 1.3), 0.07, 0.12, -0.05, 0.015, 0.004, 8);
      return 'rubber';
    },
    fuel: function (k, c) {
      k.rbox(c, 0, 0, 0, 0.17, 0.19, 0.095, 0.025);
      for (var s = -1; s <= 1; s += 2) {
        k.box(shade(c, 0.78), 0, 0.095, s * 0.049, 0.15, 0.012, 0.004, { c: true, rz: 0.75 });
        k.box(shade(c, 0.78), 0, 0.095, s * 0.049, 0.15, 0.012, 0.004, { c: true, rz: -0.75 });
      }
      k.box(shade(c, 0.85), -0.015, 0.19, 0, 0.1, 0.012, 0.05);
      [-0.055, -0.015, 0.025].forEach(function (x) { k.box(shade(c, 0.85), x, 0.19, 0, 0.015, 0.035, 0.04); });
      k.box(shade(c, 0.85), -0.015, 0.218, 0, 0.1, 0.015, 0.03);
      k.cyl('#2a2a2a', 0.06, 0.19, 0, 0.022, 0.03, 8);
      k.box('#f2f2ee', 0.0, 0.07, 0.0485, 0.05, 0.04, 0.002);
      return 'paint';
    },
    circuit: function (k, c) {
      k.box(c, 0, 0, 0, 0.22, 0.018, 0.16);
      k.box(shade(c, 0.7), 0, 0.018, 0, 0.2, 0.002, 0.14);
      for (var i = 0; i < 5; i++) k.box('#d8b24a', -0.02 + (i - 2) * 0.012, 0.0205, 0.0, 0.004, 0.002, 0.13);
      k.box('#d8b24a', 0.05, 0.0205, -0.04, 0.09, 0.002, 0.004);
      [[-0.045, 0.02, 0.07, 0.05], [0.055, -0.035, 0.05, 0.04], [0.06, 0.04, 0.04, 0.03]].forEach(function (b) {
        k.box('#1e1f22', b[0], 0.02, b[1], b[2], 0.016, b[3]);
        for (var j = 0; j < 4; j++) { k.box('#c8ccd0', b[0] - b[2] / 2 - 0.004, 0.02, b[1] - b[3] / 2 + (j + 0.5) * b[3] / 4, 0.008, 0.004, 0.005); k.box('#c8ccd0', b[0] + b[2] / 2 + 0.004, 0.02, b[1] - b[3] / 2 + (j + 0.5) * b[3] / 4, 0.008, 0.004, 0.005); }
      });
      k.cyl('#3f5f9a', -0.085, 0.02, -0.05, 0.012, 0.03, 8); k.cyl('#c8ccd0', -0.085, 0.05, -0.05, 0.012, 0.002, 8);
      k.cyl('#3f5f9a', -0.085, 0.02, 0.055, 0.012, 0.03, 8);
      k.box('#e8e4d8', 0.1, 0.02, 0.05, 0.012, 0.025, 0.03);
      return 'pcb';
    },
    fluid: function (k, c) {
      k.cyl(c, 0, 0, 0, 0.085, 0.2, 14);
      k.cyl(shade(c, 0.7), 0, 0.06, 0, 0.088, 0.015, 14); k.cyl(shade(c, 0.7), 0, 0.13, 0, 0.088, 0.015, 14);
      k.cyl('#c8ccd0', 0.04, 0.2, 0.02, 0.015, 0.01, 8);
      return 'gloss';
    },
    crop: function (k, c) {
      var r = rng(99);
      for (var i = 0; i < 7; i++) {
        var a = (i - 3) * 0.12, z = (r() - 0.5) * 0.04;
        k.put(gCyl(4), '#c8a64a', (i - 3) * 0.008, 0.08, z, 0.006, 0.17, 0.006, { rz: a });
        k.put(gOcta(), r() < 0.5 ? c : shade(c, 1.1), (i - 3) * 0.008 - Math.sin(a) * 0.19, 0.18 + Math.cos(a) * 0.01, z, 0.02, 0.05, 0.02, { rz: a, jit: 0.1 });
      }
      k.box('#8a5a32', 0, 0.06, 0, 0.032, 0.022, 0.05);
      return 'plant';
    }
  };
  function item(id) {
    if (ICACHE[id]) return ICACHE[id];
    var it = ITEMS[id], k = new Kit('b');
    if (!it) throw new Error('FFModels.item: unbekannt ' + id);
    var fn = IB[id] || IB[id === 'biofuel' ? 'biofuel' : it.shape] || IB.block;
    var kind = fn(k, it.color) || 'paint';
    var all = [];
    for (var c in k.parts) all = all.concat(k.parts[c]);
    var geo = merge(all, 'b');
    var bb = geo.boundingBox;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return (ICACHE[id] = { geo: geo, mat: imat(kind) });
  }

  // ---------- Erz und Deko ----------
  var VAR = {};
  function variant(key, n, fn) {
    var arr = VAR[key] || (VAR[key] = []), i = Math.floor(Math.random() * n);
    if (!arr[i]) { var k = new Kit('b'); fn(k, rng(key.length * 1000 + i * 77 + 5)); arr[i] = k.build(); }
    return arr[i];
  }
  function objOf(parts, shadow) {
    var o;
    if (parts.length === 1) { o = mesh(parts[0].geo, parts[0].mat, shadow); }
    else { o = new T.Group(); for (var i = 0; i < parts.length; i++) o.add(mesh(parts[i].geo, parts[i].mat, shadow && parts[i].cls !== 'g')); }
    o.rotation.y = Math.floor(Math.random() * 4) * HP + (Math.random() - 0.5) * 0.3;
    return o;
  }
  // Erzvorkommen: Gesteinsbrocken mit Adern/Kristallen in Erzfarbe
  function oreRocks(k, r, n, cols, glint, gn, gGeo, gcls) {
    var i, pts = [];
    for (i = 0; i < n; i++) {
      var s = 0.1 + r() * 0.13, x = (r() - 0.5) * 0.66, z = (r() - 0.5) * 0.66;
      pts.push([x, z, s]);
      k.put(lumpy(10 + i, 0.5), cols[i % cols.length], x, s * 0.35, z, s, s * 0.7, s * 0.9, { ry: r() * 6, jit: 0.12 });
    }
    for (i = 0; i < gn; i++) {
      var p = pts[i % pts.length], a = r() * PI * 2;
      k.put(gGeo || gOcta(), i % 2 ? glint : shade(glint, 1.3), p[0] + Math.cos(a) * p[2] * 0.6, p[2] * (0.45 + r() * 0.3), p[1] + Math.sin(a) * p[2] * 0.6, 0.025 + r() * 0.025, 0.04 + r() * 0.05, 0.025 + r() * 0.025, { rx: (r() - 0.5) * 1.2, rz: (r() - 0.5) * 1.2, cls: gcls || 'b' });
    }
  }
  var ORE_B = [null,
    function (k, r) { oreRocks(k, r, 5, ['#7c4a36', '#5e3a2b', '#8d5a42', '#6e6760'], '#b8b2ac', 7, null, 'm'); },
    function (k, r) {
      oreRocks(k, r, 4, ['#5c6660', '#4c5550', '#6a726c'], '#38c7a2', 4);
      for (var i = 0; i < 6; i++) { var h = 0.14 + r() * 0.2; k.put(gCyl(6, 0.3), r() < 0.5 ? '#2fae8c' : '#6fe0c0', (r() - 0.5) * 0.55, h / 2, (r() - 0.5) * 0.55, 0.035 + r() * 0.02, h, 0.035 + r() * 0.02, { rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7 }); }
      k.put(gOcta(), '#d98a4e', (r() - 0.5) * 0.4, 0.08, (r() - 0.5) * 0.4, 0.03, 0.04, 0.03, { cls: 'm' });
    },
    function (k, r) {
      for (var i = 0; i < 7; i++) { var s = 0.08 + r() * 0.14; k.put(gDode(), r() < 0.5 ? '#26262b' : '#36363d', (r() - 0.5) * 0.66, s * 0.45, (r() - 0.5) * 0.66, s, s * 0.75, s, { ry: r() * 6, jit: 0.3 }); }
      for (i = 0; i < 6; i++) k.box('#5d5d6a', (r() - 0.5) * 0.5, 0.06 + r() * 0.1, (r() - 0.5) * 0.5, 0.05, 0.008, 0.03, { ry: r() * 3, rz: (r() - 0.5) * 0.5, cls: 'm' });
    },
    function (k, r) {
      for (var i = 0; i < 5; i++) {
        var w = 0.13 + r() * 0.15;
        k.put(gBox(), r() < 0.5 ? '#d9cfb2' : '#c7bb98', (r() - 0.5) * 0.55, 0.04 + r() * 0.03, (r() - 0.5) * 0.55, w, 0.07 + r() * 0.06, w * 0.8, { ry: r() * 3, rz: (r() - 0.5) * 0.3, jit: 0.06 });
      }
      k.put(lumpy(40, 0.3), '#e6dfca', (r() - 0.5) * 0.4, 0.07, (r() - 0.5) * 0.4, 0.13, 0.09, 0.11, { jit: 0.06 });
      for (i = 0; i < 4; i++) k.put(gOcta(), '#f6f3ea', (r() - 0.5) * 0.5, 0.1 + r() * 0.05, (r() - 0.5) * 0.5, 0.02, 0.025, 0.02);
    }
  ];
  function ore(kind) {
    kind = clamp(kind | 0, 1, 4);
    return objOf(variant('ore' + kind, 4, ORE_B[kind]), true);
  }
  var DECO = {
    tree: function (k, r) {
      var h = 0.5 + r() * 0.4;
      k.cyl('#6b4a30', 0, 0, 0, 0.07, h, 6, { top: 0.7 });
      if (r() < 0.5) {
        for (var i = 0; i < 3; i++) k.put(gCone(7), i % 2 ? '#3f6a2e' : '#4c7a35', 0, h + 0.15 + i * 0.32, 0, 0.5 - i * 0.12, 0.6, 0.5 - i * 0.12, { jit: 0.08, ry: i });
      } else {
        k.put(gIco(0), '#5a8a34', 0, h + 0.35, 0, 0.45, 0.42, 0.45, { jit: 0.1 });
        k.put(gIco(0), '#4b7a2d', 0.2, h + 0.2, 0.12, 0.28, 0.26, 0.28, { jit: 0.1 });
        k.put(gIco(0), '#689a3e', -0.12, h + 0.6, -0.08, 0.26, 0.25, 0.26, { jit: 0.1 });
      }
    },
    rock: function (k, r) {
      var n = 1 + Math.floor(r() * 3);
      for (var i = 0; i < n; i++) { var s = 0.18 + r() * 0.25; k.put(lumpy(50 + i, 0.4), r() < 0.5 ? C.rock : '#958e83', (r() - 0.5) * 0.5, s * 0.5, (r() - 0.5) * 0.5, s, s * 0.75, s * 0.9, { ry: r() * 6, jit: 0.1 }); }
    },
    bush: function (k, r) {
      for (var i = 0; i < 3; i++) { var s = 0.16 + r() * 0.14; k.put(gIco(0), r() < 0.5 ? '#4c7a35' : '#5c8f40', (r() - 0.5) * 0.35, s * 0.8, (r() - 0.5) * 0.35, s, s * 0.85, s, { jit: 0.1 }); }
      if (r() < 0.5) for (i = 0; i < 3; i++) k.put(gIco(0), '#e8c840', (r() - 0.5) * 0.4, 0.25 + r() * 0.1, (r() - 0.5) * 0.4, 0.03, 0.03, 0.03);
    },
    grass: function (k, r) {
      for (var i = 0; i < 7; i++) { var h = 0.12 + r() * 0.18; k.put(gCone(3), r() < 0.5 ? '#6c9a3e' : '#86b04c', (r() - 0.5) * 0.6, h / 2, (r() - 0.5) * 0.6, 0.03, h, 0.03, { rx: (r() - 0.5) * 0.4, rz: (r() - 0.5) * 0.4 }); }
    },
    reed: function (k, r) {
      for (var i = 0; i < 8; i++) {
        var h = 0.35 + r() * 0.35, x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, tx = (r() - 0.5) * 0.2, tz = (r() - 0.5) * 0.2;
        k.put(gCyl(4), '#6c8a3e', x, h / 2, z, 0.012, h, 0.012, { rx: tz, rz: -tx });
        if (r() < 0.6) k.put(gCyl(6), '#5e4028', x + tx * h * 0.9, h * 0.92, z + tz * h * 0.9, 0.025, 0.1, 0.025, { rx: tz, rz: -tx });
      }
      for (i = 0; i < 3; i++) k.put(gCone(3), '#7fa04a', (r() - 0.5) * 0.5, 0.1, (r() - 0.5) * 0.5, 0.05, 0.2, 0.05, { rz: (r() - 0.5) * 0.8 });
    },
    stalagmite: function (k, r) {
      var n = 1 + Math.floor(r() * 3);
      for (var i = 0; i < n; i++) {
        var h = 0.4 + r() * 0.9, w = 0.1 + r() * 0.1, x = i ? (r() - 0.5) * 0.5 : 0, z = i ? (r() - 0.5) * 0.5 : 0;
        k.put(gCone(6), r() < 0.5 ? '#7a6e60' : '#8a7c69', x, h / 2, z, w * (i ? 0.7 : 1), h * (i ? 0.6 : 1), w * (i ? 0.7 : 1), { jit: 0.1, ry: r() * 3 });
        k.put(gCyl(6, 0.8), '#6a5f53', x, 0.04, z, w * 1.5, 0.08, w * 1.5, { jit: 0.1 });
      }
    },
    crystal: function (k, r) {
      k.put(lumpy(60, 0.4), '#4f4840', 0, 0.06, 0, 0.22, 0.12, 0.2, { jit: 0.12 });
      var cols = ['#7fd8ff', '#a98bff', '#8affd8'], c = cols[Math.floor(r() * 3)];
      for (var i = 0; i < 5; i++) {
        var h = 0.2 + r() * 0.35;
        k.put(gCyl(6, 0.35), i % 2 ? c : shade(c, 1.25), (r() - 0.5) * 0.25, 0.08 + h / 2, (r() - 0.5) * 0.25, 0.04 + r() * 0.03, h, 0.04 + r() * 0.03, { rx: (r() - 0.5) * 0.8, rz: (r() - 0.5) * 0.8, cls: 'g' });
      }
    },
    lamp: function (k, r) {
      k.cyl(C.castD, 0, 0, 0, 0.1, 0.06, 8, { cls: 'p' });
      k.cyl(C.steelD, 0, 0.06, 0, 0.03, 1.0, 6, { cls: 'm' });
      k.box(C.steelD, 0.1, 0.98, 0, 0.24, 0.035, 0.035, { cls: 'm' });
      k.cyl(C.castD, 0.2, 0.9, 0, 0.07, 0.06, 8, { top: 0.5, cls: 'p' });
      k.put(gIco(1), '#ffd27a', 0.2, 0.86, 0, 0.05, 0.05, 0.05, { cls: 'g' });
      k.box('#ffffff', 0, 0.06, 0, 0.07, 0.25, 0.07, { cls: 'hz' });
    },
    // Straße / Fluss (Nachtrag 3). streetlight: Ausleger nach +x; guardrail: 1 Feld entlang x; sign: Schild zeigt nach +x
    streetlight: function (k) {
      k.box(C.concD, 0, 0, 0, 0.2, 0.06, 0.2, { cls: 'c' });
      k.cyl(C.castD, 0, 0.06, 0, 0.06, 0.06, 8, { cls: 'm' });
      k.cyl('#ffffff', 0, 0.06, 0, 0.042, 0.26, 8, { cls: 'hz' });
      k.cyl('#7d848a', 0, 0.32, 0, 0.035, 1.95, 8, { top: 0.7, cls: 'm' });
      k.tube('#7d848a', [[0, 2.2, 0], [0.06, 2.34, 0], [0.22, 2.38, 0], [0.52, 2.38, 0]], 0.022, { cls: 'm' });
      k.box(C.castD, 0.58, 2.34, 0, 0.24, 0.06, 0.13, { cls: 'm' });
      k.box(C.lampW, 0.58, 2.33, 0, 0.2, 0.012, 0.1, { cls: 'g' });
      for (var i = 0; i < 3; i++) k.bolt(Math.cos(i * 2.1) * 0.07, 0.06, Math.sin(i * 2.1) * 0.07, '+y', 0.012);
    },
    guardrail: function (k) {
      for (var x = -0.25; x <= 0.25; x += 0.5) { k.box(C.steelD, x, 0, -0.04, 0.04, 0.34, 0.05, { cls: 'm' }); k.box(C.castD, x, 0.18, -0.01, 0.03, 0.12, 0.04, { cls: 'm' }); }
      k.box('#b8bec3', 0, 0.2, 0.02, 1.0, 0.12, 0.02, { cls: 'm' });
      k.box('#9aa0a5', 0, 0.245, 0.032, 1.0, 0.03, 0.01, { cls: 'm' });
      k.box('#9aa0a5', 0, 0.205, 0.032, 1.0, 0.012, 0.01, { cls: 'm' });
      k.box(C.lampW, 0.25, 0.25, 0.04, 0.05, 0.025, 0.006, { cls: 'g' });
      k.bolt(-0.25, 0.26, 0.035, '+z', 0.01); k.bolt(0.25, 0.26, 0.035, '+z', 0.01);
    },
    bollard: function (k) {
      k.cyl(C.castD, 0, 0, 0, 0.13, 0.03, 10, { cls: 'm' });
      for (var i = 0; i < 4; i++) k.bolt(Math.cos(i * HP + 0.7) * 0.1, 0.03, Math.sin(i * HP + 0.7) * 0.1, '+y', 0.012);
      k.cyl('#34383c', 0, 0.03, 0, 0.075, 0.2, 10, { top: 0.85, cls: 'm' });
      k.cyl('#ffffff', 0, 0.12, 0, 0.072, 0.05, 10, { cls: 'hz' });
      k.cyl('#34383c', 0, 0.23, 0, 0.1, 0.05, 10, { cls: 'm' });
      k.put(gSphere(10, 5), '#34383c', 0, 0.28, 0, 0.1, 0.035, 0.1, { cls: 'm' });
    },
    buoy: function (k, r) {
      var col = r() < 0.5 ? '#b8382c' : '#2f7d4a';
      k.cyl(col, 0, -0.12, 0, 0.2, 0.26, 12, { top: 0.85, cls: 'b' });
      k.cyl('#e8e4da', 0, 0.02, 0, 0.172, 0.06, 12, { cls: 'b' });
      k.cyl(shade(col, 0.8), 0, 0.14, 0, 0.12, 0.04, 12, { cls: 'b' });
      for (var i = 0; i < 3; i++) k.beam(col, [Math.cos(i * 2.1) * 0.1, 0.17, Math.sin(i * 2.1) * 0.1], [Math.cos(i * 2.1) * 0.04, 0.6, Math.sin(i * 2.1) * 0.04], 0.025, { cls: 'b' });
      k.cyl(C.castD, 0, 0.6, 0, 0.05, 0.03, 8, { cls: 'm' });
      k.put(gCone(8), col, 0, 0.72, 0, 0.07, 0.12, 0.07, { cls: 'b' });
      k.put(gIco(1), C.lampA, 0, 0.66, 0, 0.03, 0.03, 0.03, { cls: 'g' });
    },
    sign: function (k) {
      k.cyl('#8a9095', 0, 0, 0, 0.025, 0.95, 8, { cls: 'm' });
      k.cyl(C.concD, 0, 0, 0, 0.07, 0.05, 8, { cls: 'c' });
      var tri = G('tri', function () { var s = new T.Shape(); s.moveTo(-0.5, -0.43); s.lineTo(0.5, -0.43); s.lineTo(0, 0.43); s.lineTo(-0.5, -0.43); var g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return flat(g); });
      k.put(tri, '#c0302a', 0.03, 0.95, 0, 0.42, 0.42, 0.012, { ry: HP, cls: 'b' });
      k.put(tri, '#f2f0ea', 0.04, 0.94, 0, 0.3, 0.3, 0.004, { ry: HP, cls: 'b' });
      k.box(C.dark, 0.043, 0.92, 0, 0.004, 0.08, 0.022, { cls: 'b' });
      k.box(C.dark, 0.043, 0.88, 0, 0.004, 0.022, 0.022, { cls: 'b' });
      k.box(C.steelD, 0.015, 0.84, 0, 0.02, 0.03, 0.06, { cls: 'm' });
    },
    cavewall: function (k, r) {
      var h = 1.6 + r() * 1.2, i;
      k.put(lumpy(72, 0.3), '#463f37', 0, 0.25, 0, 0.62, 0.4, 0.62, { jit: 0.12 });
      for (i = 0; i < 3; i++) {
        var y = 0.45 + i * h / 3.2, s = 0.6 - i * 0.08;
        k.put(lumpy(73 + i, 0.4), r() < 0.5 ? '#524a41' : '#5c5349', (r() - 0.5) * 0.15, y + h / 7, (r() - 0.5) * 0.15, s, h / 4.2, s, { ry: r() * 6, jit: 0.12 });
      }
      k.put(lumpy(76, 0.5), '#665c50', (r() - 0.5) * 0.2, h * 0.9, (r() - 0.5) * 0.2, 0.42, 0.3, 0.42, { jit: 0.12 });
    }
  };
  function deco(kind) {
    var fn = DECO[kind];
    if (!fn) throw new Error('FFModels.deco: unbekannt ' + kind);
    var fixed = kind === 'streetlight' || kind === 'guardrail' || kind === 'sign' || kind === 'bollard';
    var o = objOf(variant('d_' + kind, kind === 'cavewall' ? 3 : (fixed ? 1 : 4), fn), kind !== 'grass' && kind !== 'reed');
    if (kind === 'cavewall') o.rotation.y = Math.random() * PI * 2;
    if (fixed) o.rotation.y = 0;
    return o;
  }

  // Felshang mit Tunnelportal um den lift_top (gleicher Ursprung/Drehung wie lift_top; Hang hinten bei −x)
  var CAVE = null;
  function caveEntrance() {
    if (!CAVE) {
      var k = new Kit('b'), r = rng(404), i;
      k.put(gFrustum4(0.5), '#625b52', -3.3, 0.95, 0, 2.3, 1.9, 4.0, { jit: 0.08 });
      k.box(C.hole, -2.1, 0, 0, 0.9, 1.25, 1.3);
      for (i = 0; i < 30; i++) {
        var x = -1.95 - r() * 2.6, z = (r() - 0.5) * 4.6, s = 0.42 + r() * 0.42;
        if (Math.abs(z) < 0.95 && x > -2.75) x = -2.75 - r() * 0.4;
        var y = s * 0.35 + Math.max(0, -x - 2.0) * 0.55 - Math.abs(z) * 0.12;
        k.put(lumpy(100 + (i % 8), 0.45), r() < 0.5 ? '#7d776f' : '#655e56', x, Math.max(s * 0.3, y), z, s, s * (0.7 + r() * 0.5), s, { ry: r() * 6, jit: 0.12 });
      }
      k.put(lumpy(120, 0.4), '#736c62', -2.2, 1.6, 0.35, 0.55, 0.38, 0.5, { jit: 0.12 });
      k.put(lumpy(121, 0.4), '#7d776f', -2.25, 1.65, -0.4, 0.5, 0.35, 0.5, { jit: 0.12 });
      [-1, 1].forEach(function (sd) {
        for (i = 0; i < 3; i++) { var s = 0.36 + r() * 0.15 - i * 0.06; k.put(lumpy(110 + i, 0.5), '#736c62', -1.6 + i * 0.55, s * 0.5, sd * (1.85 + r() * 0.15), s, s * 1.1, s * 0.8, { jit: 0.12, ry: r() * 6 }); }
      });
      // Betonportal mit Stahlrahmen und Warnbalken
      k.box(C.hole, -1.72, 0, 0, 0.1, 1.25, 1.3);
      k.box(C.conc, -1.62, 0, 0.78, 0.26, 1.42, 0.24, { cls: 'c' }); k.box(C.conc, -1.62, 0, -0.78, 0.26, 1.42, 0.24, { cls: 'c' });
      k.box(C.conc, -1.62, 1.3, 0, 0.3, 0.3, 1.86, { cls: 'c' });
      k.box('#5f656b', -1.48, 0, 0.66, 0.06, 1.3, 0.08, { cls: 'p' }); k.box('#5f656b', -1.48, 0, -0.66, 0.06, 1.3, 0.08, { cls: 'p' });
      k.box('#ffffff', -1.465, 1.32, 0, 0.03, 0.14, 1.5, { cls: 'hz' });
      k.rivets([-1.465, 1.5, -0.8], [-1.465, 1.5, 0.8], 8, '+x');
      k.box(C.castD, -1.46, 1.0, 0.78, 0.06, 0.1, 0.1, { cls: 'p' }); k.box(C.lampW, -1.43, 0.97, 0.78, 0.02, 0.06, 0.06, { cls: 'g' });
      k.box(C.castD, -1.46, 1.0, -0.78, 0.06, 0.1, 0.1, { cls: 'p' }); k.box(C.lampW, -1.43, 0.97, -0.78, 0.02, 0.06, 0.06, { cls: 'g' });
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
    return GH[key] || (GH[key] = new T.MeshStandardMaterial({ color: lin(ok ? '#4fe07c' : '#ff4a3d'), emissive: lin(ok ? '#1d7a3a' : '#8a1a12'), transparent: true, opacity: 0.45, depthWrite: false }));
  }

  // Anschlusspunkte für Stromleitungen (lokal bei r = 0)
  var WIRE = { pole: [0, 2.0, 0], plant: [-0.95, 1.0, 0.95], hq: [1.1, 2.95, -1.1], lift_top: [-0.25, 2.6, 0], lift_down: [0, 3.9, 0] };

  window.FFModels = {
    make: make, parts: parts, belt: belt, tick: tick, item: item, ore: ore, deco: deco, ghost: ghost,
    caveEntrance: caveEntrance, ICON: ICON, ITEMS: ITEMS, WIRE: WIRE, SPEED: SPEED,
    pipe: pipe, pipeParts: pipeParts, vehicle: vehicle, FLUID: FLUID, PIPE_Y: PY
  };
})();
