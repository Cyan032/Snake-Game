/* Factory Flow – 3D-Darstellung (FFRender). Braucht THREE (r128), FFSim, FFModels. */
(function () {
  'use strict';
  var T = THREE, PI = Math.PI;
  var R = { area: null };

  var renderer, scene, camera, canvas, world = null, A = null, lastVer = -1;
  var hemi, sun, amb, fadeMesh, lamps = [];
  var isTouch = false, shadowSize = 2048, shadowExt = 0;
  var PITCH = 55 * PI / 180, FOV = 45, ZMIN = 8, ZMAX = 60;
  var cam = { x: 48, z: 48, d: 28, rot: 0 }, goal = { x: 48, z: 48, d: 28, rot: 0 }, camMem = {};
  var root, terrRoot, bldRoot, itemRoot, fxRoot, ghostRoot;
  var recs = {}, recList = [], beltProto = {}, beltUsed = {}, itemRecs = {};
  var oreProto = {}, decoProto = {}, terrSets = [], oreSets = {}, oreTiles = [];
  var gridMat, waterMat, waterTex, gridOn = false;
  var frameNo = 0, fps = 60, fpsAcc = 0, fpsN = 0, trav = null, lastW = 0, lastH = 0;
  var TM = new T.Matrix4(), TM2 = new T.Matrix4(), V = new T.Vector3(), V2 = new T.Vector3();
  var FR = new T.Frustum(), SPH = new T.Sphere(), PM = new T.Matrix4();
  var DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  function col(hex) { return new T.Color(hex).convertSRGBToLinear(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function isBelt(t) { return t === 'belt1' || t === 'belt2' || t === 'belt3'; }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(a, b, c) { var h = (a * 374761393 + b * 668265263 + (c | 0) * 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
  function BUILD(t) { return (window.FFSim && FFSim.BUILD && FFSim.BUILD[t]) || null; }
  function footprint(type, x, y, r) {
    if (window.FFSim && FFSim.footprint) return FFSim.footprint(type, x, y, r);
    var B = BUILD(type) || { len: 1, wid: 1 }, o = r & 1;
    return { x: x, y: y, w: o ? B.wid : B.len, h: o ? B.len : B.wid };
  }
  function areaOf(id) {
    if (!world) return null;
    if (world.areas) return world.areas[id] || null;
    var n = (world.W || 64) * (world.H || 64);
    return { id: 'top', kind: 'top', W: world.W || 64, H: world.H || 64, terr: new Uint8Array(n), ore: world.ore || new Uint8Array(n), grid: world.grid || new Int32Array(n), open: true };
  }
  function bArea(b) { return b.area || 'top'; }

  /* ---------- Instanzierung: Object3D → Teile (geo, mat, Matrix) ---------- */
  function protoParts(obj) {
    obj.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(obj.matrixWorld).invert(), parts = [];
    obj.traverse(function (o) {
      if (!o.isMesh || o.isInstancedMesh) return;
      parts.push({ geo: o.geometry, mat: o.material, m: new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), cs: !!o.castShadow, rs: o.receiveShadow !== false });
    });
    return parts;
  }
  /* Schatten-Stellvertreter: alle schattenwerfenden Teile eines Satzes als EINE Geometrie (nur Positionen, je Seite),
     nur im Schattendurchgang gezeichnet – spart einen Draw-Call je Teil in der Schatten-Map. Im Hauptdurchgang
     setzt onBeforeRender (wird dort, aber nicht im Schattendurchgang aufgerufen) die Zeichenmenge auf 0. */
  var PXMAT = {};
  function pxHide(r, s, c, geo) { geo.drawRange.count = 0; }
  function pxShow(r, s, c, geo) { geo.drawRange.count = Infinity; }
  function pxMat(side) { return PXMAT[side] || (PXMAT[side] = new T.MeshBasicMaterial({ side: side, colorWrite: false, depthWrite: false })); }
  function shadowProxy(parts) {
    if (parts._px !== undefined) return parts._px;
    var grp = {}, out = [], k, i;
    for (i = 0; i < parts.length; i++) {
      var p = parts[i], mt = p.mat;
      if (!p.cs || !p.geo || !p.geo.attributes.position) continue;
      if (mt.alphaTest > 0 || mt.shadowSide != null || mt.morphTargets || mt.skinning || p.geo.morphAttributes && p.geo.morphAttributes.position) { parts._px = null; return null; }
      k = mt.side | 0;
      (grp[k] || (grp[k] = [])).push(p);
    }
    for (k in grp) {
      var L = grp[k], n = 0;
      if (L.length < 2) { parts._px = null; return null; }
      for (i = 0; i < L.length; i++) n += L[i].geo.index ? L[i].geo.index.count : L[i].geo.attributes.position.count;
      var arr = new Float32Array(n * 3), o = 0;
      for (i = 0; i < L.length; i++) {
        var g = L[i].geo, pa = g.attributes.position, ix = g.index, cnt = ix ? ix.count : pa.count, m = L[i].m.elements;
        for (var j = 0; j < cnt; j++) {
          var v = ix ? ix.getX(j) : j, x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v);
          arr[o++] = m[0] * x + m[4] * y + m[8] * z + m[12];
          arr[o++] = m[1] * x + m[5] * y + m[9] * z + m[13];
          arr[o++] = m[2] * x + m[6] * y + m[10] * z + m[14];
        }
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(arr, 3));
      geo.computeBoundingSphere();
      out.push({ geo: geo, mat: pxMat(+k), m: new T.Matrix4(), cs: true, rs: false, px: true });
    }
    parts._px = out.length ? out : null;
    return parts._px;
  }
  function makeSet(parts, parent, noShadow) {
    var px = noShadow ? null : shadowProxy(parts);
    if (px) parts = parts.map(function (p) { return { geo: p.geo, mat: p.mat, m: p.m, cs: false, rs: p.rs }; }).concat(px);
    return { parts: parts, cap: 0, ims: [], parent: parent, ns: noShadow };
  }
  function ensureCap(set, n) {
    if (n <= set.cap) return;
    var cap = Math.max(16, set.cap);
    while (cap < n) cap *= 2;
    killSet(set);
    set.ims = set.parts.map(function (p) {
      var im = new T.InstancedMesh(p.geo, p.mat, cap);
      im.castShadow = p.cs && !set.ns; im.receiveShadow = p.rs; im.frustumCulled = false; im.count = 0;
      if (p.px) { im.onBeforeRender = pxHide; im.onAfterRender = pxShow; }
      set.parent.add(im);
      return im;
    });
    set.cap = cap;
  }
  function killSet(set) { set.ims.forEach(function (im) { set.parent.remove(im); im.dispose(); }); set.ims = []; set.cap = 0; }
  function trs(m, x, y, z, a, s) { var c = Math.cos(a) * s, n = Math.sin(a) * s; return m.set(c, 0, n, x, 0, s, 0, y, -n, 0, c, z, 0, 0, 0, 1); }
  /* tr: Array mit je 5 Zahlen (x, y, z, Drehung, Skalierung) */
  function fillSet(set, tr) {
    var n = tr.length / 5;
    ensureCap(set, n);
    set.ims.forEach(function (im, k) {
      var pm = set.parts[k].m;
      for (var i = 0; i < n; i++) {
        var o = i * 5;
        trs(TM, tr[o], tr[o + 1], tr[o + 2], tr[o + 3], tr[o + 4]);
        im.setMatrixAt(i, TM2.multiplyMatrices(TM, pm));
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
    });
  }
  function getProto(cache, key, make) {
    if (cache[key] !== undefined) return cache[key];
    var p = null;
    try { var o = make(); if (o) p = protoParts(o); } catch (e) { console.warn('FFRender', key, e); }
    cache[key] = p && p.length ? p : null;
    return cache[key];
  }

  /* ---------- Init ---------- */
  R.init = function (cv, w) {
    canvas = cv;
    isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    shadowSize = isTouch ? 1024 : 2048;
    renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(isTouch ? 1.5 : 2, window.devicePixelRatio || 1));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene();
    scene.fog = new T.Fog(0xcfe2ea, 40, 160);
    camera = new T.PerspectiveCamera(FOV, 1, 0.5, 600);

    hemi = new T.HemisphereLight(0xdcefff, 0x7d6b4a, 0.6);
    amb = new T.AmbientLight(0xffffff, 0.12);
    sun = new T.DirectionalLight(0xfff0d8, 1.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
    scene.add(hemi, amb, sun, sun.target);
    for (var i = 0; i < 4; i++) { var L = new T.PointLight(0xffb060, 0, 11, 1.4); lamps.push(L); scene.add(L); }

    root = new T.Group(); scene.add(root);
    terrRoot = new T.Group(); bldRoot = new T.Group(); itemRoot = new T.Group(); fxRoot = new T.Group(); ghostRoot = new T.Group();
    root.add(terrRoot, bldRoot, itemRoot, fxRoot, ghostRoot);

    var fm = new T.ShaderMaterial({
      uniforms: { a: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',
      fragmentShader: 'uniform float a;void main(){gl_FragColor=vec4(0.02,0.015,0.01,a);}'
    });
    fadeMesh = new T.Mesh(new T.PlaneGeometry(2, 2), fm);
    fadeMesh.frustumCulled = false; fadeMesh.renderOrder = 9999; fadeMesh.visible = false;
    scene.add(fadeMesh);

    initFx(); initGhost(); initMarks();
    resize();
    window.addEventListener('resize', resize);
    if (w) R.setWorld(w);
  };

  function resize() {
    if (!renderer) return;
    var w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    lastW = w; lastH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  /* ---------- Welt / Gebiet ---------- */
  R.setWorld = function (w) {
    world = w; camMem = {};
    var id = R.area && areaOf(R.area) ? R.area : 'top';
    R.area = null;
    R.setArea(id);
  };

  R.setArea = function (id) {
    if (!world) return;
    var a = areaOf(id);
    if (!a) return;
    if (R.area) camMem[R.area] = { x: goal.x, z: goal.z, d: goal.d, rot: goal.rot };
    A = a; R.area = a.id || id;
    clearBuildings(); clearItems(); R.clearGhost(); R.highlight(null); R.showRange(null);
    pCount = 0; flashes.forEach(function (f) { f.m.visible = false; f.t = 9; });
    buildTerrain();
    var m = camMem[R.area] || defaultCam();
    goal.x = m.x; goal.z = m.z; goal.d = m.d; goal.rot = m.rot;
    cam.x = m.x; cam.z = m.z; cam.d = m.d; cam.rot = m.rot;
    lastVer = -1;
  };

  function defaultCam() {
    var c = { x: A.W / 2, z: A.H / 2, d: 28, rot: 0 }, list = world.list || [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (bArea(b) !== R.area) continue;
      if (b.type === 'hq' || (A.kind === 'cave' && b.type === 'lift_down')) { c.x = b.x + b.w / 2; c.z = b.y + b.h / 2 + 2; break; }
    }
    if (A.kind === 'cave' && A.lift && c.x === A.W / 2) { c.x = A.lift.x + 1.5; c.z = A.lift.y + 1.5; }
    return c;
  }

  /* ---------- Gelände ---------- */
  function disposeObj(o) {
    o.traverse(function (c) {
      if (c.isInstancedMesh) { c.dispose(); return; }
      if (c.userData.ownGeo && c.geometry) c.geometry.dispose();
      if (c.userData.own) { if (c.geometry) c.geometry.dispose(); if (c.material) { if (c.material.map) c.material.map.dispose(); c.material.dispose(); } }
    });
  }
  function solidT(t) { return t === 3 || t === 4; }
  function smooth(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  /* Wertrauschen (2D) */
  var PERM = (function () {
    var p = new Uint8Array(512), r = rng(1234), a = [], i;
    for (i = 0; i < 256; i++) a.push(i);
    for (i = 255; i > 0; i--) { var j = (r() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; }
    for (i = 0; i < 512; i++) p[i] = a[i & 255];
    return p;
  })();
  function vn(x, z) {
    var xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
    var a = PERM[PERM[X] + Z], b = PERM[PERM[X + 1] + Z], c = PERM[PERM[X] + Z + 1], d = PERM[PERM[X + 1] + Z + 1];
    var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) / 255;
  }
  function fbm(x, z, o) { var s = 0, a = 1, n = 0; for (var i = 0; i < o; i++) { s += vn(x, z) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; } return s / n; }
  function ridged(x, z, o) { var s = 0, a = 1, n = 0; for (var i = 0; i < o; i++) { var v = 1 - Math.abs(vn(x, z) * 2 - 1); s += v * v * a; n += a; a *= 0.5; x = x * 2.07 + 31.3; z = z * 2.07 + 5.9; } return s / n; }

  /* Distanzfeld (Schritt 0.5): Abstand zum nächsten freien Feld, 0 auf dem Rand freier Felder.
     fc(x, y) sagt, ob ein Feld (auch außerhalb der Karte) frei ist. */
  var F = null, WF = null, NO = { x: 0, z: 0 }, peaks = [];
  function buildField(MG, fc) {
    var W = A.W, H = A.H, CW = (W + 2 * MG) * 2 + 1, CH = (H + 2 * MG) * 2 + 1, d = new Float32Array(CW * CH);
    for (var cz = 0; cz < CH; cz++) {
      var z = cz * 0.5 - MG, z0 = Math.floor(z), z1 = (z === z0) ? z0 - 1 : z0;
      for (var cx = 0; cx < CW; cx++) {
        var x = cx * 0.5 - MG, x0 = Math.floor(x), x1 = (x === x0) ? x0 - 1 : x0;
        d[cz * CW + cx] = (fc(x0, z0) || fc(x1, z0) || fc(x0, z1) || fc(x1, z1)) ? 0 : 1e6;
      }
    }
    var S = 0.5, D = 0.7071, i, v;
    for (cz = 0; cz < CH; cz++) for (cx = 0; cx < CW; cx++) {
      i = cz * CW + cx; v = d[i];
      if (v === 0) continue;
      if (cx > 0) v = Math.min(v, d[i - 1] + S);
      if (cz > 0) { v = Math.min(v, d[i - CW] + S); if (cx > 0) v = Math.min(v, d[i - CW - 1] + D); if (cx < CW - 1) v = Math.min(v, d[i - CW + 1] + D); }
      d[i] = v;
    }
    for (cz = CH - 1; cz >= 0; cz--) for (cx = CW - 1; cx >= 0; cx--) {
      i = cz * CW + cx; v = d[i];
      if (v === 0) continue;
      if (cx < CW - 1) v = Math.min(v, d[i + 1] + S);
      if (cz < CH - 1) { v = Math.min(v, d[i + CW] + S); if (cx < CW - 1) v = Math.min(v, d[i + CW + 1] + D); if (cx > 0) v = Math.min(v, d[i + CW - 1] + D); }
      d[i] = v;
    }
    return { MG: MG, CW: CW, CH: CH, d: d };
  }
  function dAtF(Fd, x, z) {
    var gx = (x + Fd.MG) * 2, gz = (z + Fd.MG) * 2, ex = 0, ez = 0, mx = Fd.CW - 1, mz = Fd.CH - 1;
    if (gx < 0) { ex = -gx; gx = 0; } else if (gx > mx) { ex = gx - mx; gx = mx; }
    if (gz < 0) { ez = -gz; gz = 0; } else if (gz > mz) { ez = gz - mz; gz = mz; }
    var ix = Math.min(gx | 0, mx - 1), iz = Math.min(gz | 0, mz - 1), fx = gx - ix, fz = gz - iz, d = Fd.d, i = iz * Fd.CW + ix;
    var v = (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fz) + (d[i + Fd.CW] * (1 - fx) + d[i + Fd.CW + 1] * fx) * fz;
    return (ex || ez) ? v + Math.sqrt(ex * ex + ez * ez) * 0.5 : v;
  }
  function dAt(x, z) { return dAtF(F, x, z); }

  /* ---------- Fluss und Landstraße (nur Oberfläche): Daten für Gelände, Fahrzeuge und Deko ---------- */
  var RX = null, WL = -0.17;
  function segD2(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az, l = vx * vx + vz * vz, t = l > 0 ? ((px - ax) * vx + (pz - az) * vz) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var dx = px - ax - vx * t, dz = pz - az - vz * t;
    return dx * dx + dz * dz;
  }
  /* Korridor entlang eines Linienzugs außerhalb der Karte in ein Zellraster schreiben */
  function rasterOut(arr, pts, hw) {
    var MG = RX.MG, EW = RX.EW, EH = RX.EH, W = A.W, H = A.H;
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], b = pts[i + 1], h = typeof hw === 'function' ? hw(i) : hw, h2 = h * h;
      var x0 = Math.floor(Math.min(a[0], b[0]) - h), x1 = Math.ceil(Math.max(a[0], b[0]) + h), z0 = Math.floor(Math.min(a[1], b[1]) - h), z1 = Math.ceil(Math.max(a[1], b[1]) + h);
      for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
        if (x >= 0 && z >= 0 && x < W && z < H) continue;
        var ex = x + MG, ez = z + MG;
        if (ex < 0 || ez < 0 || ex >= EW || ez >= EH) continue;
        if (segD2(x + 0.5, z + 0.5, a[0], a[1], b[0], b[1]) <= h2) arr[ez * EW + ex] = 1;
      }
    }
  }
  function mkPoly(pts) {
    var n = pts.length, c = new Float32Array(n);
    for (var i = 1; i < n; i++) { var dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1]; c[i] = c[i - 1] + Math.sqrt(dx * dx + dz * dz); }
    return { p: pts, c: c, L: c[n - 1] };
  }
  function polyAt(P, s, o) {
    var c = P.c, n = c.length, lo = 0, hi = n - 1;
    if (s <= 0) { lo = 0; hi = 1; } else if (s >= P.L) { lo = n - 2; hi = n - 1; }
    else while (hi - lo > 1) { var m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
    var a = P.p[lo], b = P.p[hi], l = c[hi] - c[lo], t = l > 0 ? (s - c[lo]) / l : 0;
    o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t;
    o.tx = l > 0 ? (b[0] - a[0]) / l : 1; o.tz = l > 0 ? (b[1] - a[1]) / l : 0;
    return o;
  }
  /* weiche Richtung: Sehne über ±k */
  var PA = { x: 0, z: 0, tx: 0, tz: 0 }, PB = { x: 0, z: 0, tx: 0, tz: 0 };
  function polyDir(P, s, k, o) {
    polyAt(P, s - k, PA); polyAt(P, s + k, PB);
    var dx = PB.x - PA.x, dz = PB.z - PA.z, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-6) { polyAt(P, s, PA); dx = PA.tx; dz = PA.tz; l = 1; }
    o.tx = dx / l; o.tz = dz / l;
    return o;
  }
  function polyProj(P, x, z) {
    var best = 1e9, bs = 0, p = P.p;
    for (var i = 0; i + 1 < p.length; i++) {
      var ax = p[i][0], az = p[i][1], vx = p[i + 1][0] - ax, vz = p[i + 1][1] - az, l = vx * vx + vz * vz, t = l > 0 ? ((x - ax) * vx + (z - az) * vz) / l : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      var dx = x - ax - vx * t, dz = z - az - vz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; bs = P.c[i] + Math.sqrt(l) * t; }
    }
    return bs;
  }
  function pathX(rp, y, def) {
    if (!rp || rp.length < 2) return def;
    var bx = def, bd = 1e9;
    for (var i = 0; i + 1 < rp.length; i++) {
      var a = rp[i], b = rp[i + 1], lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
      if (y >= lo && y <= hi) return hi > lo ? a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) : (a[0] + b[0]) / 2;
      var d = Math.min(Math.abs(y - a[1]), Math.abs(y - b[1]));
      if (d < bd) { bd = d; bx = Math.abs(y - a[1]) < Math.abs(y - b[1]) ? a[0] : b[0]; }
    }
    return bx;
  }
  function prepRR(MG) {
    RX = null;
    if (A.kind === 'cave' || (!A.river && !A.road)) return;
    var W = A.W, H = A.H, Tt = A.terr, EW = W + 2 * MG, EH = H + 2 * MG, x, y, k, s;
    RX = { MG: MG, EW: EW, EH: EH, free: new Uint8Array(EW * EH), water: new Uint8Array(EW * EH), riv: null, road: null, tk: null, sk: null };
    var LE = MG - 5;
    function tAt(xx, yy) { return (xx < 0 || yy < 0 || xx >= W || yy >= H) ? 4 : Tt[yy * W + xx]; }
    // Fluss: je Zeile zusammenhängende Wasserfelder um die Mittellinie
    if (A.river) {
      var rv = A.river, rows = new Array(H), cells = new Uint8Array(W * H), cnt = 0, def = ((rv.x0 || 0) + (rv.x1 || 0) + 1) / 2, y0 = -1, y1 = -1;
      for (y = 0; y < H; y++) {
        var sx = Math.floor(pathX(rv.path, y + 0.5, def)), f = -1;
        for (k = 0; k <= 6 && f < 0; k++) { if (tAt(sx + k, y) === 2) f = sx + k; else if (tAt(sx - k, y) === 2) f = sx - k; }
        if (f < 0) continue;
        var xl = f, xr = f;
        while (tAt(xl - 1, y) === 2) xl--;
        while (tAt(xr + 1, y) === 2) xr++;
        rows[y] = [xl, xr]; cnt++;
        for (x = xl; x <= xr; x++) cells[y * W + x] = 1;
        if (y0 < 0) y0 = y;
        y1 = y;
      }
      if (cnt > 4) {
        var cs = new Float32Array(H), ws = new Float32Array(H), last = null;
        for (y = y0; y <= y1; y++) { if (rows[y]) last = rows[y]; cs[y] = (last[0] + last[1] + 1) / 2; ws[y] = last[1] + 1 - last[0]; }
        var sm = new Float32Array(H);
        for (y = y0; y <= y1; y++) { var a = 0, n = 0; for (k = -3; k <= 3; k++) if (y + k >= y0 && y + k <= y1) { a += cs[y + k]; n++; } sm[y] = a / n; }
        var sg = sm[y0] > W / 2 ? 1 : -1, pts = [], wd = [];
        var bend = function (q) { return q > 14 ? 0.011 * (q - 14) * (q - 14) * sg : 0; };
        var openN = y0 === 0, openS = y1 === H - 1, nN = 0;
        if (openN) for (s = LE; s >= 1; s--) { pts.push([sm[y0] + bend(s), y0 - s]); wd.push(ws[y0]); nN++; }
        pts.push([sm[y0], y0]); wd.push(ws[y0]);
        for (y = y0; y <= y1; y++) { pts.push([sm[y], y + 0.5]); wd.push(ws[y]); }
        pts.push([sm[y1], y1 + 1]); wd.push(ws[y1]);
        var iS = pts.length - 1;
        if (openS) for (s = 1; s <= LE; s++) { pts.push([sm[y1] + bend(s), y1 + 1 + s]); wd.push(ws[y1]); }
        RX.riv = { rows: rows, cells: cells, y0: y0, y1: y1, poly: mkPoly(pts), w: wd, sg: sg };
        if (openN) { var pn = pts.slice(0, nN + 1); rasterOut(RX.water, pn, ws[y0] / 2); rasterOut(RX.free, pn, ws[y0] / 2 + 2.6); }
        if (openS) { var ps = pts.slice(iS); rasterOut(RX.water, ps, ws[y1] / 2); rasterOut(RX.free, ps, ws[y1] / 2 + 2.6); }
      }
    }
    // Landstraße: Mittellinie vom Kartenrand bis zum Hof, draußen weiter bis zum Tunnelportal
    if (A.road && A.road.path && A.road.path.length >= 2) {
      var rp = A.road.path.map(function (q) { return [+q[0], +q[1]]; });
      var ed = function (q) { return Math.min(q[0], q[1], W - q[0], H - q[1]); };
      if (ed(rp[rp.length - 1]) < ed(rp[0])) rp.reverse();
      var p0 = rp[0], j = 1;
      while (j < rp.length - 1 && Math.abs(rp[j][0] - p0[0]) + Math.abs(rp[j][1] - p0[1]) < 1e-3) j++;
      var ux = p0[0] - rp[j][0], uz = p0[1] - rp[j][1], ul = Math.sqrt(ux * ux + uz * uz) || 1;
      ux /= ul; uz /= ul;
      var road = { path: rp, ext: [], portal: null, poly: null, vpoly: null };
      if (ed(p0) <= 2) {
        var LR = 16, ext = [];
        // bis genau an den Rand verlängern
        var e0 = ux < -0.5 ? p0[0] : ux > 0.5 ? W - p0[0] : uz < -0.5 ? p0[1] : H - p0[1];
        var q0 = [p0[0] + ux * e0, p0[1] + uz * e0];
        for (s = LR; s >= 0; s -= 2) ext.push([q0[0] + ux * s, q0[1] + uz * s]);
        road.ext = ext;
        road.portal = { x: q0[0] + ux * LR, z: q0[1] + uz * LR, ux: ux, uz: uz };
        rasterOut(RX.free, ext, 3.2);
      }
      var all = road.ext.slice();
      for (k = 0; k < rp.length; k++) { var lp = all[all.length - 1]; if (!lp || Math.abs(lp[0] - rp[k][0]) + Math.abs(lp[1] - rp[k][1]) > 1e-3) all.push(rp[k]); }
      road.poly = mkPoly(all);
      road.vpoly = road.portal ? mkPoly([[road.portal.x + ux * 6, road.portal.z + uz * 6]].concat(all)) : road.poly;
      RX.road = road;
    }
  }
  /* steile Felswand hinter dem Tunnelportal */
  function portalBoost(x, z, h) {
    var P = RX && RX.road && RX.road.portal;
    if (!P) return h;
    var dx = x - P.x, dz = z - P.z, al = dx * P.ux + dz * P.uz, la = Math.abs(-dx * P.uz + dz * P.ux);
    if (al < -1 || al > 18 || la > 11) return h;
    var st = la < 1.7 ? 1.9 : 0.3, f = smooth(st - 0.5, st + 0.5, al) * (1 - smooth(3.4, 10, la + Math.max(0, al - 9) * 0.7));
    var b = f * (4.4 + al * 0.4 + (vn(x * 0.7 + 3, z * 0.7) - 0.5) * 0.8);
    return b > h ? b : h;
  }
  /* freie Fläche: Wiesenhöhe, im Fluss Böschung und Flussbett */
  function lowH(x, z) {
    var out = x < 0 || z < 0 || x > A.W || z > A.H, h = out ? -0.01 : -0.05;
    if (WF) { var dw = dAtF(WF, x, z); if (dw > 0.001) return h - 0.45 * smooth(0, 1.05, dw); }
    return portalBoost(x, z, h);
  }

  /* Höhe der Berge (Oberfläche): sanfter Fuß, dahinter Grate und Gipfel; nie höher als die Blicklinie der Kamera */
  function hTop(x, z) {
    var d = dAt(x, z);
    if (d <= 0.001) return lowH(x, z);
    var X = x + NO.x, Z = z + NO.z, n1 = fbm(X * 0.07, Z * 0.07, 3), r = ridged(X * 0.02, Z * 0.02, 4);
    var h = smooth(0, 5, d) * (0.4 + 1.8 * n1);
    // steile Felswand direkt hinter dem Waldsaum: gibt auch von oben Tiefe
    var ox = Math.max(0, -x, x - A.W, -z, z - A.H);
    h += smooth(2.2, 9.5, d) * (3.2 + 5.5 * r + 3 * n1) * (1 - smooth(1.5, 7, ox - d));
    h += smooth(3, 15, d) * (3 + 15 * r) * (0.7 + 0.6 * n1);
    h += smooth(10, 42, d) * (8 + 42 * r * r);
    var env = smooth(8, 26, d);
    if (env > 0) for (var i = 0; i < peaks.length; i++) {
      var p = peaks[i], dx = x - p.x, dz = z - p.z, q = (dx * dx + dz * dz) / (p.r * p.r);
      if (q < 9) h += p.h * Math.exp(-q) * env * (0.7 + 0.6 * r);
    }
    // Zacken, Grate und Schichtstufen in den Felsflanken
    var rk = smooth(4, 14, d);
    if (rk > 0) {
      h += rk * (ridged(X * 0.13, Z * 0.13, 2) - 0.45) * (1.2 + 0.06 * d);
      var st = h / 2.4, sf = st - Math.floor(st);
      var ts = 0.28 * rk * smooth(0.35, 0.65, fbm(X * 0.04 + 3, Z * 0.04, 2));
      h = h * (1 - ts) + (Math.floor(st) + smooth(0.3, 0.7, sf)) * 2.4 * ts;
    }
    var lim = 1.3 * d + 0.3, k = lim * 0.75;
    if (h > k) h = k + (lim - k) * (1 - Math.exp(-(h - k) / (lim - k)));
    return portalBoost(x, z, h);
  }
  /* Höhe der Höhlenwände: steile Klippe, Schichtstufen, dahinter unruhige Felsmasse */
  function hCave(x, z) {
    var d = dAt(x, z);
    if (d <= 0.001) return -0.05;
    var X = x + NO.x, Z = z + NO.z, n = fbm(X * 0.3, Z * 0.3, 3), r = ridged(X * 0.08, Z * 0.08, 3);
    var h = (2.3 + 1.5 * n) * smooth(0, 0.42 + 0.3 * n, d);
    h += smooth(0.7, 5, d) * (0.4 + 2.4 * r);
    h += smooth(4, 16, d) * (1 + 4.5 * r * n);
    var t = h / 0.7, f = t - Math.floor(t);
    return (Math.floor(t) + smooth(0.2, 0.8, f)) * 0.7 * 0.55 + h * 0.45;
  }

  function axisArr(L, fine, segs, R) {
    var a = [], out = [], c = 0, s = fine, k, x;
    for (x = 0; x <= L + 1e-6; x += fine) a.push(Math.round(x * 1000) / 1000);
    for (k = 0; k < segs.length; k++) { s = segs[k][1]; while (c + s <= segs[k][0] + 1e-6) { c += s; out.push(c); } }
    while (c < R) { s = Math.min(s * 1.18, 26); c += s; out.push(c); }
    var res = [];
    for (k = out.length - 1; k >= 0; k--) res.push(-out[k]);
    for (k = 0; k < a.length; k++) res.push(a[k]);
    for (k = 0; k < out.length; k++) res.push(L + out[k]);
    return res;
  }

  var CC = new T.Color(), CR = new T.Color();
  var PAL = null;
  function pal() {
    if (PAL) return PAL;
    var o = {};
    [['g1', 0x4f8c38], ['g2', 0x67a446], ['g3', 0x3a6a2a], ['g4', 0x748f48], ['r1', 0x6f665a], ['r2', 0x4c453d], ['r3', 0x9a9080], ['sc', 0xa8a294], ['sn', 0xf4f6fa], ['rh', 0xbab6ae],
      ['c1', 0x5a4b3e], ['c2', 0x3e342c], ['c3', 0x7d6a56], ['c4', 0x6e6052], ['c5', 0x2a221c], ['moss', 0x6b8a3a], ['dirt', 0x6f6a56], ['mud', 0x7d6c4e], ['bed', 0x3c4436]
    ].forEach(function (e) { o[e[0]] = col(e[1]); });
    return (PAL = o);
  }

  /* Relief-Schattierung für die Berge (in die Vertexfarben): Hangschattierung mit flachem Licht aus Sonnenrichtung,
     Grate heller, Rinnen und Täler dunkler (Höhe gegen geglättete Umgebung in zwei Maßstäben) */
  var RLD = new T.Vector3(-0.42, 0.5, 0.3).normalize();
  function reliefShade(pos, nrm, dd, NX, NZ) {
    var n = NX * NZ, out = new Float32Array(n), S = new Float64Array((NX + 1) * (NZ + 1)), ix, iz, i, W1 = NX + 1;
    for (iz = 0; iz < NZ; iz++) { var row = 0; for (ix = 0; ix < NX; ix++) { row += pos[(iz * NX + ix) * 3 + 1]; S[(iz + 1) * W1 + ix + 1] = S[iz * W1 + ix + 1] + row; } }
    function box(cx, cz, r) {
      var x0 = Math.max(0, cx - r), x1 = Math.min(NX - 1, cx + r) + 1, z0 = Math.max(0, cz - r), z1 = Math.min(NZ - 1, cz + r) + 1;
      return (S[z1 * W1 + x1] - S[z0 * W1 + x1] - S[z1 * W1 + x0] + S[z0 * W1 + x0]) / ((x1 - x0) * (z1 - z0));
    }
    for (iz = 0; iz < NZ; iz++) for (ix = 0; ix < NX; ix++) {
      i = iz * NX + ix;
      var f = smooth(0.4, 3.5, dd[i]);
      if (f <= 0) { out[i] = 1; continue; }
      var o = i * 3, h = pos[o + 1];
      var c1 = h - box(ix, iz, 1), c2 = h - box(ix, iz, 3), c3 = h - box(ix, iz, 8);
      var ao = 1 + clamp(c1 * 0.2, -0.26, 0.18) + clamp(c2 * 0.06, -0.2, 0.12) + clamp(c3 * 0.012, -0.12, 0.06);
      var hs = nrm[o] * RLD.x + nrm[o + 1] * RLD.y + nrm[o + 2] * RLD.z;
      var sh = 0.85 + 0.25 * (hs > 0 ? hs : 0);
      out[i] = 1 + (ao * sh - 1) * f;
    }
    return out;
  }
  /* je Dreieck (flache Normale im Fragment): Flächen zur Sonne heller, abgewandte dunkler – scharfe Felsfacetten
     statt weicher Vertexfarben; nur oberhalb der Wiese (Höhe), keine zusätzlichen Draw-Calls */
  var RLU = { value: RLD };
  function reliefShader(sh) {
    sh.uniforms.rlDir = RLU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRlY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRlY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRlY;\nuniform vec3 rlDir;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 rlN = inverseTransformDirection(normal, viewMatrix); float rlH = max(dot(rlN, rlDir), 0.0), rlF = smoothstep(0.12, 1.4, vRlY);\n  float rlS = smoothstep(0.84, 0.6, rlN.y) * rlF; vec3 rlG = vec3(min(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)), 0.3));\n  diffuseColor.rgb = mix(diffuseColor.rgb, rlG * vec3(1.06, 0.98, 0.88), rlS * 0.8);\n  diffuseColor.rgb *= mix(1.0, (0.56 + 0.7 * rlH) * (0.88 + 0.2 * rlN.y), rlF); }');
  }
  function heightMesh(cave) {
    var W = A.W, H = A.H, P = pal();
    var xs = axisArr(W, cave ? 0.5 : 1, cave ? [[4, 0.5], [22, 1]] : [[42, 1]], cave ? 95 : 240);
    var zs = axisArr(H, cave ? 0.5 : 1, cave ? [[4, 0.5], [22, 1]] : [[42, 1]], cave ? 95 : 240);
    var NX = xs.length, NZ = zs.length, n = NX * NZ, pos = new Float32Array(n * 3), dd = new Float32Array(n), hf = cave ? hCave : hTop;
    var ix, iz, i, o;
    for (iz = 0; iz < NZ; iz++) for (ix = 0; ix < NX; ix++) {
      i = iz * NX + ix; o = i * 3;
      var x = xs[ix], z = zs[iz];
      dd[i] = dAt(x, z);
      pos[o] = x; pos[o + 1] = hf(x, z); pos[o + 2] = z;
      // Höhle: Wandpunkte seitlich verschieben, damit die Klippen nicht dem Raster folgen
      if (cave && dd[i] > 0.01) { var jw = 0.26 * smooth(0, 0.5, dd[i]); pos[o] += (vn(x * 1.1 + NO.x, z * 1.1) - 0.5) * 2 * jw; pos[o + 2] += (vn(x * 1.1 + 40, z * 1.1 + NO.z) - 0.5) * 2 * jw; }
    }
    // in Kacheln aufteilen: Kamera- und Schatten-Frustum können so ganze Bereiche verwerfen
    var CS = 56, KX = Math.ceil((NX - 1) / CS), KZ = Math.ceil((NZ - 1) / CS), chunks = [];
    for (var kk = 0; kk < KX * KZ; kk++) chunks.push([]);
    for (iz = 0; iz < NZ - 1; iz++) for (ix = 0; ix < NX - 1; ix++) {
      var a = iz * NX + ix, b = a + 1, c = a + NX, d = c + 1, idx = chunks[((iz / CS) | 0) * KX + ((ix / CS) | 0)];
      var ha = pos[a * 3 + 1], hb = pos[b * 3 + 1], hc = pos[c * 3 + 1], hd = pos[d * 3 + 1];
      // flacher Boden in der Karte liegt unter der Bodenplatte; außerhalb (Straße, Flussufer) und Flussbett werden gezeichnet
      if (ha <= 0 && hb <= 0 && hc <= 0 && hd <= 0 && ((ha > -0.06 && hb > -0.06 && hc > -0.06 && hd > -0.06 && xs[ix] >= 0 && xs[ix + 1] <= W && zs[iz] >= 0 && zs[iz + 1] <= H) || !RX)) continue;
      // Diagonale zwischen den Punkten mit ähnlicherer Höhe (sauberere Kanten an Klippen)
      if (Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1]) <= Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1])) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    var all = [];
    chunks.forEach(function (ch) { for (var q = 0; q < ch.length; q++) all.push(ch[q]); });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setIndex(new T.BufferAttribute(new Uint32Array(all), 1));
    geo.computeVertexNormals();
    var nrm = geo.attributes.normal.array, colr = new Float32Array(n * 3);
    var relief = cave ? null : reliefShade(pos, nrm, dd, NX, NZ);
    for (i = 0; i < n; i++) {
      o = i * 3;
      var X = pos[o] + NO.x, Y = pos[o + 1], Z = pos[o + 2] + NO.z, ny = nrm[o + 1], dist = dd[i], nn = fbm(X * 0.13, Z * 0.13, 2), sl = 1 - ny;
      if (!cave) {
        var jit = 0.92 + hash(i, 13, 7) * 0.16;
        CC.copy(P.g1).lerp(P.g2, nn);
        CC.lerp(P.g3, smooth(0.5, 5, dist) * 0.55);
        CC.lerp(P.g4, smooth(4, 12, Y) * 0.75);
        var rr = ridged(X * 0.02, Z * 0.02, 4);
        CR.copy(P.r1).lerp(P.r2, 0.5 + 0.5 * Math.sin(Y * 1.9 + nn * 5));
        if (Math.sin(Y * 0.9 + nn * 3) > 0.7) CR.lerp(P.r3, 0.5);
        if (Y > 20) CR.lerp(P.rh, smooth(20, 38, Y) * 0.4);
        CR.multiplyScalar((0.62 + 0.3 * rr) * (0.7 + 0.3 * ny) * (0.86 + hash(i, 29, 3) * 0.28));
        var ra = Math.max(smooth(0.24, 0.45, sl), smooth(11, 16, Y) * smooth(0.08, 0.2, sl), smooth(15, 20, Y));
        var scr = smooth(0.5, 0.7, fbm(X * 0.11 + 40, Z * 0.11, 2)) * smooth(1.5, 4, dist) * smooth(0.1, 0.28, sl) * (1 - smooth(0.5, 0.7, sl));
        CC.lerp(CR, ra);
        CC.lerp(P.sc, scr * 0.55);
        var snl = 22 + 8 * nn, sn = smooth(snl - 1.5, snl + 1.5, Y) * (smooth(0.5, 0.75, ny) + smooth(snl + 6, snl + 14, Y) * 0.5);
        CC.lerp(P.sn, Math.min(1, sn));
        if (Y < -0.06) { CC.lerp(P.mud, smooth(-0.06, -0.2, Y)); CC.lerp(P.bed, smooth(-0.22, -0.45, Y)); }
        CC.multiplyScalar(jit * relief[i]);
      } else {
        CC.copy(P.c1).lerp(P.c2, nn);
        var band = Math.sin(Y * 3.4 + nn * 4 + fbm(X * 0.05, Z * 0.05, 1) * 6);
        if (band > 0.55) CC.lerp(P.c3, (band - 0.55) * 1.6);
        else if (band < -0.7) CC.lerp(P.c5, (-0.7 - band) * 2);
        if (ny > 0.8 && Y > 1.2) CC.lerp(P.c4, 0.45);
        CC.multiplyScalar(0.72 + 0.28 * ny);
        if (Y < 0.5) CC.multiplyScalar(0.7 + Y * 0.6);
        CC.multiplyScalar((1 - 0.55 * smooth(0.6, 7, dist)) * (1 - 0.5 * smooth(8, 30, dist)) * (0.9 + hash(i, 5, 3) * 0.2));
      }
      colr[o] = CC.r; colr[o + 1] = CC.g; colr[o + 2] = CC.b;
    }
    var cAttr = new T.BufferAttribute(colr, 3), grp = new T.Group(), mat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    if (!cave) mat.onBeforeCompile = reliefShader;
    var BB = new T.Box3();
    chunks.forEach(function (ch) {
      if (!ch.length) return;
      var g = new T.BufferGeometry();
      g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); g.setAttribute('color', cAttr);
      g.setIndex(new T.BufferAttribute(new Uint32Array(ch), 1));
      BB.makeEmpty();
      for (var q = 0; q < ch.length; q++) { var v = ch[q] * 3; V.set(pos[v], pos[v + 1], pos[v + 2]); BB.expandByPoint(V); }
      g.boundingSphere = BB.getBoundingSphere(new T.Sphere());
      g.boundingBox = BB.clone();
      var m = new T.Mesh(g, mat);
      m.castShadow = true; m.receiveShadow = true; m.userData.own = true;
      grp.add(m);
    });
    geo.setIndex(null);
    return grp;
  }

  /* Felsbrocken: verbeulte Ikosaeder, alle in einer Geometrie */
  var ICO = null;
  function addBoulder(P, Cs, x, y, z, sx, sy, sz, a, seed, c0, c1, moss) {
    if (!ICO) { var g = new T.IcosahedronGeometry(1, 1); ICO = g.attributes.position.array.slice(); g.dispose(); }
    var ca = Math.cos(a), sa = Math.sin(a), pl = pal();
    for (var i = 0; i < ICO.length; i += 3) {
      var vx = ICO[i], vy = ICO[i + 1], vz = ICO[i + 2], qx = Math.round(vx * 97), qy = Math.round(vy * 97), qz = Math.round(vz * 97);
      var hh = hash(qx + seed * 3, qy, qz + seed), k = 0.78 + hh * 0.42;
      vx *= k; vy *= k; vz *= k;
      if (vy < -0.3) vy = -0.3;
      var lx = vx * sx, ly = (vy + 0.3) * sy - 0.06, lz = vz * sz;
      P.push(x + lx * ca + lz * sa, y + ly, z - lx * sa + lz * ca);
      CC.copy(c0).lerp(c1, clamp(0.5 + 0.45 * vy + (hash(qx, qz, seed + 5) - 0.5) * 0.35, 0, 1));
      if (moss && vy > 0.5 && hash(qx, qy, seed + 9) > 0.35) CC.lerp(pl.moss, 0.55);
      Cs.push(CC.r, CC.g, CC.b);
    }
  }
  function boulderMesh(P, Cs) {
    if (!P.length) return null;
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(Cs, 3));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 }));
    m.castShadow = true; m.receiveShadow = true; m.userData.own = true;
    return m;
  }

  /* Streudeko (Gras, Blumen, Geröll, Pfützen): instanziert, je Instanz ein Feld; besetzte Felder werden ausgeblendet */
  var scatter = [], SG = {};
  function flatNormals(geo) { var n = geo.attributes.position.count, a = new Float32Array(n * 3); for (var i = 0; i < n; i++) a[i * 3 + 1] = 1; geo.setAttribute('normal', new T.BufferAttribute(a, 3)); }
  function scatterGeo(kind) {
    if (SG[kind]) return SG[kind];
    var pos = [], cl = [], r = rng(kind.length * 31 + 7), i, geo = new T.BufferGeometry(), mat;
    if (kind === 'tuft') {
      var base = col(0x2f5e22), tip = col(0xa9d064);
      for (i = 0; i < 6; i++) {
        var an = r() * PI * 2, rr = r() * 0.1, bx = Math.cos(an) * rr, bz = Math.sin(an) * rr, h = 0.1 + r() * 0.13, la = r() * PI * 2, lean = 0.02 + r() * 0.07, w = 0.02 + r() * 0.014;
        var px = Math.cos(la + PI / 2) * w, pz = Math.sin(la + PI / 2) * w;
        pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(la) * lean, h, bz + Math.sin(la) * lean);
        cl.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      flatNormals(geo);
      mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    } else if (kind === 'flower') {
      var st = col(0x4f7f34);
      for (i = 0; i < 3; i++) {
        var fx = (r() - 0.5) * 0.22, fz = (r() - 0.5) * 0.22, fh = 0.07 + r() * 0.07, s = 0.017 + r() * 0.008;
        pos.push(fx - 0.006, 0, fz, fx + 0.006, 0, fz, fx, fh, fz);
        cl.push(st.r * 0.6, st.g * 0.6, st.b * 0.6, st.r * 0.6, st.g * 0.6, st.b * 0.6, st.r, st.g, st.b);
        for (var p = 0; p < 4; p++) {
          var a0 = p / 4 * PI * 2, a1 = (p + 1) / 4 * PI * 2;
          var am = (a0 + a1) / 2;
          pos.push(fx, fh + 0.004, fz, fx + Math.cos(am - 0.5) * s, fh, fz + Math.sin(am - 0.5) * s, fx + Math.cos(am) * s * 1.5, fh, fz + Math.sin(am) * s * 1.5);
          pos.push(fx, fh + 0.004, fz, fx + Math.cos(am) * s * 1.5, fh, fz + Math.sin(am) * s * 1.5, fx + Math.cos(am + 0.5) * s, fh, fz + Math.sin(am + 0.5) * s);
          cl.push(3, 2.4, 0.2, 1, 1, 1, 1, 1, 1, 3, 2.4, 0.2, 1, 1, 1, 1, 1, 1);
        }
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      flatNormals(geo);
      mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    } else if (kind === 'pebble') {
      var g = new T.IcosahedronGeometry(1, 0), pa = g.attributes.position.array;
      for (i = 0; i < pa.length; i += 3) {
        var k = 0.75 + hash(Math.round(pa[i] * 50), Math.round(pa[i + 1] * 50), Math.round(pa[i + 2] * 50)) * 0.5;
        pos.push(pa[i] * k, Math.max(-0.2, pa[i + 1] * k * 0.6) + 0.12, pa[i + 2] * k);
        var lt = 0.75 + 0.25 * pa[i + 1];
        cl.push(lt, lt, lt);
      }
      g.dispose();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      geo.computeVertexNormals();
      mat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 });
    } else {
      // Pfütze: unregelmäßige Scheibe
      var N = 14, rad = [];
      for (i = 0; i < N; i++) rad.push(0.75 + r() * 0.35);
      for (i = 0; i < N; i++) {
        var b0 = i / N * PI * 2, b1 = (i + 1) / N * PI * 2, r0 = rad[i], r1 = rad[(i + 1) % N];
        pos.push(0, 0, 0, Math.cos(b1) * r1, 0, Math.sin(b1) * r1, Math.cos(b0) * r0, 0, Math.sin(b0) * r0);
        cl.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      flatNormals(geo);
      mat = new T.MeshPhongMaterial({ vertexColors: true, color: col(0x24303a), specular: 0x8fa8c0, shininess: 120, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }
    return (SG[kind] = { geo: geo, mat: mat });
  }
  /* L: Array mit je 9 Zahlen (Feld, x, y, z, Drehung, sx, sy, sz, Farbe als Hex oder -1) */
  function addScatter(kind, L, shadow) {
    var n = L.length / 9;
    if (!n) return;
    var sg = scatterGeo(kind), im = new T.InstancedMesh(sg.geo, sg.mat, n), mats = new Float32Array(n * 16), cols = new Float32Array(n * 3), cells = new Int32Array(n);
    for (var i = 0; i < n; i++) {
      var o = i * 9, e = i * 16, c = Math.cos(L[o + 4]), s = Math.sin(L[o + 4]), sx = L[o + 5], sy = L[o + 6], sz = L[o + 7];
      cells[i] = L[o];
      mats[e] = c * sx; mats[e + 2] = -s * sx; mats[e + 5] = sy; mats[e + 8] = s * sz; mats[e + 10] = c * sz;
      mats[e + 12] = L[o + 1]; mats[e + 13] = L[o + 2]; mats[e + 14] = L[o + 3]; mats[e + 15] = 1;
      if (L[o + 8] >= 0) CC.setHex(L[o + 8]).convertSRGBToLinear(); else CC.setRGB(1, 1, 1);
      cols[i * 3] = CC.r; cols[i * 3 + 1] = CC.g; cols[i * 3 + 2] = CC.b;
    }
    im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    im.frustumCulled = false; im.castShadow = !!shadow; im.receiveShadow = kind !== 'puddle';
    if (kind === 'puddle') im.renderOrder = 1;
    terrRoot.add(im);
    scatter.push({ im: im, mats: mats, cols: cols, cells: cells, n: n });
  }
  function updScatter() {
    var G = A.grid;
    for (var s = 0; s < scatter.length; s++) {
      var S = scatter[s], ma = S.im.instanceMatrix.array, ca = S.im.instanceColor.array, k = 0;
      for (var i = 0; i < S.n; i++) {
        var c = S.cells[i];
        if (c >= 0 && G && G[c]) continue;
        if (k !== i || !S.done) {
          for (var j = 0; j < 16; j++) ma[k * 16 + j] = S.mats[i * 16 + j];
          ca[k * 3] = S.cols[i * 3]; ca[k * 3 + 1] = S.cols[i * 3 + 1]; ca[k * 3 + 2] = S.cols[i * 3 + 2];
        }
        k++;
      }
      S.done = k === S.n;
      S.im.count = k; S.im.instanceMatrix.needsUpdate = true; S.im.instanceColor.needsUpdate = true;
    }
  }

  function buildTerrain() {
    terrSets.forEach(killSet); terrSets = [];
    clearVeh();
    for (var k in oreSets) oreSets[k].forEach(function (s) { if (s) killSet(s); });
    oreSets = {}; scatter = [];
    while (terrRoot.children.length) { var c = terrRoot.children[0]; terrRoot.remove(c); disposeObj(c); }

    var cave = A.kind === 'cave', W = A.W, H = A.H, seed = (world.seed || 1) + (R.area.length * 977) + R.area.charCodeAt(R.area.length - 1);
    var M = cave ? 12 : 22;
    if (cave) {
      scene.background = new T.Color(0x0b0907);
      scene.fog.color.set(0x0b0907);
      hemi.color.set(0x56648a); hemi.groundColor.set(0x2a1d14); hemi.intensity = 0.45;
      sun.color.set(0xaab8ff); sun.intensity = 0.55;
      amb.color.set(0x4a3626); amb.intensity = 0.38;
    } else {
      scene.background = skyTex();
      scene.fog.color.set(0xcadde8);
      hemi.color.set(0xdcefff); hemi.groundColor.set(0x7d6b4a); hemi.intensity = 0.62;
      sun.color.set(0xfff0d8); sun.intensity = 1.0;
      amb.color.set(0xffffff); amb.intensity = 0.12;
    }
    lamps.forEach(function (L) { L.intensity = 0; });
    var sr = rng(seed * 13 + 1);
    NO.x = sr() * 500; NO.z = sr() * 500;
    peaks = [];
    if (!cave) {
      for (var p = 0; p < 14; p++) {
        var t = (p + sr() * 0.8) / 14 * 4, side = Math.floor(t), f = t - side, bx, bz, nx2, nz2;
        if (side === 0) { bx = f * W; bz = 0; nx2 = 0; nz2 = -1; } else if (side === 1) { bx = W; bz = f * H; nx2 = 1; nz2 = 0; }
        else if (side === 2) { bx = W - f * W; bz = H; nx2 = 0; nz2 = 1; } else { bx = 0; bz = H - f * H; nx2 = -1; nz2 = 0; }
        var od = 22 + sr() * 45;
        peaks.push({ x: bx + nx2 * od + (sr() - 0.5) * 20, z: bz + nz2 * od + (sr() - 0.5) * 20, h: 16 + sr() * 30, r: 8 + sr() * 12 });
      }
    }
    var MGF = cave ? 26 : 56, Wt = A.terr;
    prepRR(MGF);
    F = buildField(MGF, function (fx, fy) {
      if (fx < 0 || fy < 0 || fx >= W || fy >= H) { if (!RX) return false; var ex = fx + MGF, ey = fy + MGF; return ex >= 0 && ey >= 0 && ex < RX.EW && ey < RX.EH && RX.free[ey * RX.EW + ex] === 1; }
      var t0 = Wt[fy * W + fx];
      return cave ? !solidT(t0) : t0 !== 4;
    });
    WF = (RX && RX.riv) ? buildField(MGF, function (fx, fy) {
      if (fx < 0 || fy < 0 || fx >= W || fy >= H) { var ex = fx + MGF, ey = fy + MGF; return !(ex >= 0 && ey >= 0 && ex < RX.EW && ey < RX.EH && RX.water[ey * RX.EW + ex] === 1); }
      return !RX.riv.cells[fy * W + fx];
    }) : null;
    var hf = cave ? hCave : hTop;

    // Zellabstand zum nächsten freien Feld (für Deko-Entscheidungen)
    var GW = W + 2 * M, GH = H + 2 * M, N = GW * GH;
    var tt = new Uint8Array(N), dist = new Uint16Array(N), q = new Int32Array(N), qh = 0, qt = 0;
    for (var gy = 0; gy < GH; gy++) for (var gx = 0; gx < GW; gx++) {
      var x = gx - M, y = gy - M, gi = gy * GW + gx;
      var tr = (x < 0 || y < 0 || x >= W || y >= H) ? 4 : A.terr[y * W + x];
      tt[gi] = tr;
      if (solidT(tr)) dist[gi] = 999; else { dist[gi] = 0; q[qt++] = gi; }
    }
    while (qh < qt) {
      var ci = q[qh++], cx = ci % GW, cy = (ci / GW) | 0, cd = dist[ci] + 1;
      for (var d = 0; d < 4; d++) {
        var nx = cx + DIR[d][0], ny = cy + DIR[d][1];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        var ni = ny * GW + nx;
        if (dist[ni] > cd) { dist[ni] = cd; q[qt++] = ni; }
      }
    }
    var puddles = cave ? planPuddles(seed) : [];
    terrRoot.add(heightMesh(cave));
    terrRoot.add(groundMesh(cave, seed, puddles));
    var wm = waterMesh();
    if (wm) terrRoot.add(wm);
    var base = new T.Mesh(new T.PlaneGeometry(1600, 1600), new T.MeshBasicMaterial({ color: cave ? 0x0b0907 : 0x7f9a74 }));
    base.material.color.convertSRGBToLinear();
    base.rotation.x = -PI / 2; base.position.set(W / 2, -0.6, H / 2); base.userData.own = true;
    terrRoot.add(base);
    var gm = new T.Mesh(new T.PlaneGeometry(W, H), gridMat || (gridMat = makeGridMat()));
    gm.rotation.x = -PI / 2; gm.position.set(W / 2, 0.006, H / 2); gm.renderOrder = 1; gm.userData.ownGeo = true;
    gridMat.color.set(cave ? 0xffffff : 0x0c1a08);
    applyGrid();
    terrRoot.add(gm);

    buildDeco(GW, GH, M, tt, dist, cave, seed, hf, puddles);
    buildRR();
    oreTiles = [];
    for (var j = 0; j < W * H; j++) if (A.ore[j] && !solidT(A.terr[j])) oreTiles.push(j);
    updOre();
  }

  function skyTex() {
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#78b0e4'); g.addColorStop(0.55, '#b4d4ec'); g.addColorStop(1, '#dce9ee');
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    return t;
  }

  function makeGridMat() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 64, 2); x.fillRect(0, 0, 2, 64); x.fillRect(0, 62, 64, 2); x.fillRect(62, 0, 2, 64);
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  }
  function applyGrid() {
    if (!gridMat || !A) return;
    gridMat.map.repeat.set(A.W, A.H);
    var cave = A.kind === 'cave';
    gridMat.opacity = gridOn ? (cave ? 0.2 : 0.28) : (cave ? 0.04 : 0.06);
  }
  R.grid = function (on) { gridOn = !!on; applyGrid(); };

  /* Pfützen in der Höhle: auf freiem Boden ohne Erz, nicht direkt am Aufzug */
  function planPuddles(seed) {
    var W = A.W, H = A.H, r = rng(seed * 5 + 17), out = [], n = Math.round(W * H / 260);
    for (var k = 0; k < n * 4 && out.length < n * 4; k++) {
      var cx = 2 + r() * (W - 4), cz = 2 + r() * (H - 4), ok = true;
      if (A.lift && Math.abs(cx - A.lift.x - 1.5) < 4 && Math.abs(cz - A.lift.y - 1.5) < 4) continue;
      var sz = 0.35 + r() * 0.7, sx = sz * (0.8 + r() * 0.6), sz2 = sz * (0.7 + r() * 0.5);
      for (var dz = -1; dz <= 1 && ok; dz++) for (var dx = -1; dx <= 1 && ok; dx++) {
        var tx = Math.floor(cx + dx * sx), tz = Math.floor(cz + dz * sz2);
        if (tx < 0 || tz < 0 || tx >= W || tz >= H) { ok = false; break; }
        var ti = tz * W + tx;
        if (solidT(A.terr[ti]) || A.ore[ti]) ok = false;
      }
      if (!ok) continue;
      out.push([cx, cz, sx, sz2, r() * PI]);
      if (r() < 0.5) out.push([cx + (r() - 0.5) * sx * 1.6, cz + (r() - 0.5) * sz2 * 1.6, sx * 0.5, sz2 * 0.5, r() * PI]);
      if (out.length >= n) break;
    }
    return out;
  }

  var ORECOL = [null, '#9a5236', '#3f9c84', '#2c2a2e', '#d9cfb0'];
  function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /* Wegspuren: vom HQ zu den Höhleneingängen */
  function pathsOf() {
    var L = world.list || [], hq = null, out = [];
    for (var i = 0; i < L.length; i++) if (bArea(L[i]) === R.area && L[i].type === 'hq') hq = L[i];
    if (!hq) return out;
    var hx = hq.x + hq.w / 2, hz = hq.y + hq.h / 2;
    for (i = 0; i < L.length; i++) {
      var b = L[i];
      if (bArea(b) !== R.area || b.type !== 'lift_top') continue;
      var f = DIR[b.r || 0], ex = b.x + b.w / 2 + f[0] * 2.2, ez = b.y + b.h / 2 + f[1] * 2.2;
      out.push([hx, hz, ex, ez, b.id]);
    }
    return out;
  }
  function groundMesh(cave, seed, puddles) {
    var W = A.W, H = A.H, NP = W > 64 ? 2048 : 1536, S = NP / W, r = rng(seed);
    var c = document.createElement('canvas'); c.width = NP; c.height = Math.round(S * H);
    var x = c.getContext('2d'), i, n, y, xx, t;
    // Grundton aus Rauschen, weich hochskaliert
    var LS = 4, lc = document.createElement('canvas'); lc.width = W * LS; lc.height = H * LS;
    var lx = lc.getContext('2d'), img = lx.createImageData(lc.width, lc.height), D = img.data;
    var P = cave ? { a: [58, 50, 43], b: [82, 72, 62], c: [104, 93, 80], e: [44, 40, 38] } : { a: [76, 132, 52], b: [98, 158, 66], c: [130, 182, 84], e: [150, 166, 86] };
    for (y = 0; y < lc.height; y++) for (xx = 0; xx < lc.width; xx++) {
      var X = xx / LS + NO.x, Z = y / LS + NO.z, n1 = fbm(X * 0.11, Z * 0.11, 3), n2 = fbm(X * 0.45 + 50, Z * 0.45, 2), n3 = fbm(X * 0.05 + 9, Z * 0.05 + 3, 2);
      var cl = lerp3(P.a, P.b, smooth(0.28, 0.62, n1));
      cl = lerp3(cl, P.c, smooth(0.55, 0.8, n2) * 0.55);
      cl = lerp3(cl, P.e, smooth(0.62, 0.82, n3) * (cave ? 0.6 : 0.45));
      var o = (y * lc.width + xx) * 4;
      D[o] = cl[0]; D[o + 1] = cl[1]; D[o + 2] = cl[2]; D[o + 3] = 255;
    }
    lx.putImageData(img, 0, 0);
    x.imageSmoothingEnabled = true;
    x.drawImage(lc, 0, 0, c.width, c.height);
    // weiche Flecken
    for (i = 0; i < W * H / 18; i++) {
      var px = r() * c.width, py = r() * c.height, rr = (0.8 + r() * 2.5) * S;
      var g = x.createRadialGradient(px, py, 0, px, py, rr), lt = r() < 0.5;
      var cc = cave ? (lt ? '120,106,92' : '30,25,21') : (lt ? '160,205,100' : '50,105,40');
      g.addColorStop(0, 'rgba(' + cc + ',0.18)'); g.addColorStop(1, 'rgba(' + cc + ',0)');
      x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    if (!cave) {
      // Grashalme als feine Striche
      for (i = 0; i < W * H * 5; i++) {
        var gx = r() * c.width, gy = r() * c.height, lt2 = r() < 0.5;
        x.fillStyle = lt2 ? 'rgba(190,230,120,0.22)' : 'rgba(30,70,20,0.2)';
        x.fillRect(gx, gy, 1.2, 2 + r() * 3);
      }
      // Wegspuren
      var paths = pathsOf();
      for (var pi = 0; pi < paths.length; pi++) {
        var pp = paths[pi], pr = rng(pp[4] * 7 + 3), mx = (pp[0] + pp[2]) / 2 + (pr() - 0.5) * 10, mz = (pp[1] + pp[3]) / 2 + (pr() - 0.5) * 10, pts = [];
        for (n = 0; n <= 40; n++) {
          var u = n / 40, a1 = (1 - u) * (1 - u), a2 = 2 * u * (1 - u), a3 = u * u;
          pts.push([(a1 * pp[0] + a2 * mx + a3 * pp[2]) + Math.sin(u * 13 + pi) * 0.3, (a1 * pp[1] + a2 * mz + a3 * pp[3]) + Math.cos(u * 11 + pi) * 0.3]);
        }
        var strokeOff = function (off, w, sty) {
          x.beginPath();
          for (var m = 0; m < pts.length; m++) {
            var p0 = pts[Math.max(0, m - 1)], p1 = pts[Math.min(pts.length - 1, m + 1)], dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
            var qx = (pts[m][0] - dz / l * off) * S, qz = (pts[m][1] + dx / l * off) * S;
            if (m) x.lineTo(qx, qz); else x.moveTo(qx, qz);
          }
          x.lineWidth = w * S; x.strokeStyle = sty; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke();
        };
        strokeOff(0, 1.5, 'rgba(150,150,80,0.16)');
        strokeOff(0, 0.9, 'rgba(160,138,88,0.2)');
        strokeOff(-0.24, 0.16, 'rgba(120,96,60,0.32)');
        strokeOff(0.24, 0.16, 'rgba(120,96,60,0.32)');
      }
      // Blumen-Inseln
      var FC = ['255,255,255', '255,226,90', '200,150,255', '255,140,170', '255,190,80'];
      for (i = 0; i < W * H / 40; i++) {
        var fx = r() * W, fz = r() * H, fc = FC[(r() * FC.length) | 0];
        if (A.terr[(fz | 0) * W + (fx | 0)] !== 0) continue;
        for (n = 0; n < 10; n++) { x.fillStyle = 'rgba(' + fc + ',0.85)'; x.fillRect((fx + (r() - 0.5) * 1.4) * S, (fz + (r() - 0.5) * 1.4) * S, S * 0.05, S * 0.05); }
      }
    } else {
      // Kies und Risse
      for (i = 0; i < W * H * 6; i++) {
        var kx = r() * c.width, ky = r() * c.height, ks = S * (0.03 + r() * 0.08);
        x.fillStyle = r() < 0.55 ? 'rgba(15,10,8,0.35)' : 'rgba(170,150,125,0.25)';
        x.fillRect(kx, ky, ks, ks * (0.6 + r() * 0.6));
      }
      x.strokeStyle = 'rgba(12,8,6,0.45)'; x.lineCap = 'round';
      for (i = 0; i < W * H / 30; i++) {
        var cx2 = r() * c.width, cy2 = r() * c.height, ang = r() * PI * 2;
        x.lineWidth = 1 + r() * 1.5;
        x.beginPath(); x.moveTo(cx2, cy2);
        for (n = 0; n < 5; n++) { ang += (r() - 0.5) * 1.4; cx2 += Math.cos(ang) * S * (0.3 + r() * 0.5); cy2 += Math.sin(ang) * S * (0.3 + r() * 0.5); x.lineTo(cx2, cy2); }
        x.stroke();
      }
      // feuchte Ränder um Pfützen
      for (i = 0; i < puddles.length; i++) {
        var pd = puddles[i], rr2 = Math.max(pd[2], pd[3]) * 1.5 * S;
        var g2 = x.createRadialGradient(pd[0] * S, pd[1] * S, 0, pd[0] * S, pd[1] * S, rr2);
        g2.addColorStop(0, 'rgba(20,16,14,0.5)'); g2.addColorStop(1, 'rgba(20,16,14,0)');
        x.fillStyle = g2; x.fillRect(pd[0] * S - rr2, pd[1] * S - rr2, rr2 * 2, rr2 * 2);
      }
    }
    // Felder je Gelände
    for (y = 0; y < H; y++) for (xx = 0; xx < W; xx++) {
      t = A.terr[y * W + xx];
      var X0 = xx * S, Y0 = y * S;
      if (t === 1) {
        x.fillStyle = '#8b5a35'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
        for (n = 0; n < 4; n++) {
          x.fillStyle = '#6a4127'; x.fillRect(X0, Y0 + (n + 0.55) * S / 4, S + 0.6, S * 0.09);
          x.fillStyle = '#a06c44'; x.fillRect(X0, Y0 + (n + 0.25) * S / 4, S + 0.6, S * 0.06);
        }
      } else if (t === 2) {
        x.fillStyle = '#2d5f6e'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
      } else if (t === 5) {
        x.fillStyle = '#4a4b4c'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
        for (n = 0; n < 6; n++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)'; x.fillRect(X0 + r() * S, Y0 + r() * S, 2, 2); }
      } else if (t === 6) {
        // Kai: Betonplatten mit Fugen
        x.fillStyle = '#a19d93'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
        x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(X0 + S * 0.1, Y0 + S * 0.1, S * 0.5, S * 0.4);
        x.fillStyle = 'rgba(60,56,50,0.55)'; x.fillRect(X0, Y0, S + 0.6, Math.max(1, S * 0.04)); x.fillRect(X0, Y0, Math.max(1, S * 0.04), S + 0.6);
        for (n = 0; n < 5; n++) { x.fillStyle = 'rgba(40,36,30,0.18)'; x.fillRect(X0 + r() * S, Y0 + r() * S, 1.5 + r() * 3, 1.5 + r() * 3); }
      } else if (t === 3 && !cave) {
        x.fillStyle = 'rgba(105,100,80,0.85)'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
      } else if (solidT(t)) {
        x.fillStyle = cave ? '#2e2620' : '#4f7a3a'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
      }
    }
    // Ufer, Ackerrand und Schatten an Wänden/Felsen/Bergfuß
    for (y = 0; y < H; y++) for (xx = 0; xx < W; xx++) {
      t = A.terr[y * W + xx];
      if (t === 2 || (cave && solidT(t)) || t === 4) continue;
      for (var d = 0; d < 4; d++) {
        var nx = xx + DIR[d][0], ny = y + DIR[d][1];
        var nt = (nx < 0 || ny < 0 || nx >= W || ny >= H) ? 4 : A.terr[ny * W + nx];
        var ex = xx * S, ey = y * S, sw = S * 0.4;
        var rx = d === 0 ? ex + S - sw : ex, ry = d === 1 ? ey + S - sw : ey, rw = d & 1 ? S : sw, rh = d & 1 ? sw : S;
        if (t === 3) continue;
        if (nt === 2 && t === 6) {
          // gelbe Sicherheitslinie an der Kaikante
          var kw = S * 0.08, ko = S * 0.1;
          x.fillStyle = '#e2b21f';
          x.fillRect(d === 0 ? ex + S - ko - kw : d === 2 ? ex + ko : ex, d === 1 ? ey + S - ko - kw : d === 3 ? ey + ko : ey, d & 1 ? S + 0.6 : kw, d & 1 ? kw : S + 0.6);
        } else if (nt === 2 && t !== 5) { x.fillStyle = 'rgba(214,196,140,0.85)'; x.fillRect(rx, ry, rw, rh); }
        else if (t === 5 || t === 6) continue;
        else if (t === 1 && nt !== 1) { x.fillStyle = 'rgba(70,50,30,0.35)'; x.fillRect(rx, ry, d & 1 ? S : S * 0.08, d & 1 ? S * 0.08 : S); }
        else if (solidT(nt)) {
          var x0 = d === 0 ? ex + S : d === 2 ? ex : 0, y0 = d === 1 ? ey + S : d === 3 ? ey : 0;
          var gg = d & 1 ? x.createLinearGradient(0, y0, 0, d === 1 ? y0 - sw : y0 + sw) : x.createLinearGradient(x0, 0, d === 0 ? x0 - sw : x0 + sw, 0);
          var sc = cave ? '10,6,4' : '25,45,18';
          gg.addColorStop(0, 'rgba(' + sc + ',' + (cave ? 0.55 : 0.16) + ')'); gg.addColorStop(1, 'rgba(' + sc + ',0)');
          x.fillStyle = gg; x.fillRect(rx, ry, rw, rh);
        }
      }
    }
    // Erz: weiche Tönung + Kiesel
    var oc = document.createElement('canvas'); oc.width = W; oc.height = H;
    var ox = oc.getContext('2d'), id = ox.createImageData(W, H), hasOre = false, k;
    for (i = 0; i < W * H; i++) {
      k = A.ore[i];
      if (!k) continue;
      hasOre = true;
      var cl2 = new T.Color(ORECOL[k]);
      id.data[i * 4] = cl2.r * 255; id.data[i * 4 + 1] = cl2.g * 255; id.data[i * 4 + 2] = cl2.b * 255; id.data[i * 4 + 3] = 170 + hash(i, 7, seed) * 60;
    }
    if (hasOre) {
      ox.putImageData(id, 0, 0);
      x.imageSmoothingEnabled = true;
      x.drawImage(oc, 0, 0, c.width, c.height);
      for (i = 0; i < W * H; i++) {
        k = A.ore[i];
        if (!k) continue;
        var tx = (i % W) * S, ty = ((i / W) | 0) * S;
        for (n = 0; n < 7; n++) {
          x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.18)';
          var ps = S * (0.06 + r() * 0.1);
          x.fillRect(tx + r() * S, ty + r() * S, ps, ps);
        }
      }
    }
    for (i = 0; i < W * H * 2; i++) {
      x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      x.fillRect(r() * c.width, r() * c.height, 2 + r() * 3, 2 + r() * 3);
    }
    // Fluss: Löcher in der Bodenplatte, darunter liegen Böschung, Flussbett und Wasser
    var holes = !cave && RX && RX.riv;
    if (holes) {
      var rc = RX.riv.cells;
      for (i = 0; i < W * H; i++) if (rc[i]) { var hx0 = Math.round((i % W) * S), hy0 = Math.round(((i / W) | 0) * S); x.clearRect(hx0, hy0, Math.round(((i % W) + 1) * S) - hx0, Math.round((((i / W) | 0) + 1) * S) - hy0); }
    }
    var tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    var m = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial(holes ? { map: tex, alphaTest: 0.5 } : { map: tex }));
    m.rotation.x = -PI / 2; m.position.set(W / 2, 0, H / 2);
    m.receiveShadow = true; m.userData.own = true;
    return m;
  }

  function waterMesh() {
    var W = A.W, H = A.H, pos = [], uv = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (A.terr[y * W + x] !== 2 || (RX && RX.riv && RX.riv.cells[y * W + x])) continue;
      pos.push(x, 0, y, x, 0, y + 1, x + 1, 0, y + 1, x, 0, y, x + 1, 0, y + 1, x + 1, 0, y);
      uv.push(x / 4, y / 4, x / 4, (y + 1) / 4, (x + 1) / 4, (y + 1) / 4, x / 4, y / 4, (x + 1) / 4, (y + 1) / 4, (x + 1) / 4, y / 4);
    }
    if (!pos.length) return null;
    if (!waterMat) {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'), r = rng(5);
      g.fillStyle = '#3f93b8'; g.fillRect(0, 0, 128, 128);
      for (var i = 0; i < 70; i++) {
        g.strokeStyle = r() < 0.6 ? 'rgba(200,240,255,0.35)' : 'rgba(20,70,110,0.3)';
        g.lineWidth = 1.5 + r() * 2;
        var px = r() * 128, py = r() * 128, l = 8 + r() * 18;
        for (var o = -128; o <= 128; o += 128) { g.beginPath(); g.moveTo(px + o, py); g.quadraticCurveTo(px + o + l / 2, py - 3, px + o + l, py); g.stroke(); }
      }
      waterTex = new T.CanvasTexture(c);
      waterTex.wrapS = waterTex.wrapT = T.RepeatWrapping;
      waterTex.encoding = T.sRGBEncoding;
      waterMat = new T.MeshPhongMaterial({ map: waterTex, transparent: true, opacity: 0.88, shininess: 90, specular: 0x99bbcc });
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, waterMat);
    m.position.y = 0.05; m.receiveShadow = true;
    m.userData.ownGeo = true;
    return m;
  }

  /* ---------- Fluss, Straße, Kai: Meshes ---------- */
  var riverMat = null, riverTex = null, roadMat = null;
  function riverTexture() {
    var c = document.createElement('canvas'); c.width = 128; c.height = 256;
    var g = c.getContext('2d'), r = rng(77), i, o;
    g.fillStyle = '#2f6e82'; g.fillRect(0, 0, 128, 256);
    for (i = 0; i < 26; i++) {
      var px = r() * 128, py = r() * 256, rr = 10 + r() * 26, gr = g.createRadialGradient(px, py, 0, px, py, rr), lt = r() < 0.5;
      gr.addColorStop(0, lt ? 'rgba(90,160,180,0.25)' : 'rgba(18,60,80,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      for (o = -1; o <= 1; o++) { g.fillStyle = gr; g.save(); g.translate(0, o * 256); g.fillRect(px - rr, py - rr, rr * 2, rr * 2); g.restore(); }
    }
    // Strömungslinien entlang v (Fließrichtung)
    for (i = 0; i < 110; i++) {
      var sx = r() * 128, sy = r() * 256, L = 18 + r() * 60, w = 0.8 + r() * 1.8, ph = r() * 6.28, lt2 = r() < 0.62;
      g.strokeStyle = lt2 ? 'rgba(210,240,250,' + (0.12 + r() * 0.2) + ')' : 'rgba(10,45,65,' + (0.15 + r() * 0.2) + ')';
      g.lineWidth = w; g.lineCap = 'round';
      for (var ox = -128; ox <= 128; ox += 128) for (var oy = -256; oy <= 256; oy += 256) {
        g.beginPath();
        for (var k = 0; k <= 8; k++) { var yy = sy + oy + L * k / 8, xx = sx + ox + Math.sin(ph + k * 0.7) * 2.2; if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
        g.stroke();
      }
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  function roadTexture() {
    var c = document.createElement('canvas'); c.width = 128; c.height = 512;
    var g = c.getContext('2d'), r = rng(91), i;
    g.fillStyle = '#46484b'; g.fillRect(0, 0, 128, 512);
    for (i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.07)'; g.fillRect(r() * 128, r() * 512, 1 + r() * 2, 1 + r() * 2); }
    // Fahrspuren etwas dunkler
    [30, 98].forEach(function (cx) { var gr = g.createLinearGradient(cx - 14, 0, cx + 14, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx - 14, 0, 28, 512); });
    // Flickstellen
    for (i = 0; i < 5; i++) { g.fillStyle = 'rgba(25,25,27,0.35)'; g.fillRect(14 + r() * 80, r() * 480, 10 + r() * 22, 10 + r() * 30); }
    g.fillStyle = 'rgba(232,232,222,0.92)';
    g.fillRect(5, 0, 4, 512); g.fillRect(119, 0, 4, 512);
    g.fillRect(62, 20, 4, 108); g.fillRect(62, 276, 4, 108);
    var t = new T.CanvasTexture(c);
    t.wrapS = T.ClampToEdgeWrapping; t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  /* Band entlang eines Linienzugs (Gehrung an Ecken); hw(i) halbe Breite, uv: u über die Breite, v = Weg/len */
  function ribbon(pts, hw, y, uScale, vLen, miter) {
    var n = pts.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [], s = 0;
    for (var i = 0; i < n; i++) {
      var p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var d1x = p[0] - a[0], d1z = p[1] - a[1], d2x = b[0] - p[0], d2z = b[1] - p[1], l1 = Math.sqrt(d1x * d1x + d1z * d1z), l2 = Math.sqrt(d2x * d2x + d2z * d2z);
      if (l1 > 1e-6) { d1x /= l1; d1z /= l1; } else { d1x = d2x / (l2 || 1); d1z = d2z / (l2 || 1); }
      if (l2 > 1e-6) { d2x /= l2; d2z /= l2; } else { d2x = d1x; d2z = d1z; }
      var tx = d1x + d2x, tz = d1z + d2z, tl = Math.sqrt(tx * tx + tz * tz) || 1;
      tx /= tl; tz /= tl;
      var rx = -tz, rz = tx, k = 1;
      if (miter) { var cs = rx * -d1z + rz * d1x; k = 1 / Math.max(0.5, cs); }
      if (i) s += l1;
      var h = hw(i) * k, o = i * 6;
      pos[o] = p[0] - rx * h; pos[o + 1] = y; pos[o + 2] = p[1] - rz * h;
      pos[o + 3] = p[0] + rx * h; pos[o + 4] = y; pos[o + 5] = p[1] + rz * h;
      uv[i * 4] = uScale < 0 ? 0 : -hw(i) / uScale; uv[i * 4 + 1] = s / vLen; uv[i * 4 + 2] = uScale < 0 ? 1 : hw(i) / uScale; uv[i * 4 + 3] = s / vLen;
      if (i) { var q = (i - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    flatNormals(geo);
    geo.computeBoundingSphere();
    return geo;
  }
  function riverMesh() {
    var rv = RX.riv;
    if (!riverMat) {
      riverTex = riverTexture();
      riverMat = new T.MeshPhongMaterial({ map: riverTex, transparent: true, opacity: 0.9, shininess: 70, specular: 0x6f8f9c });
    }
    var m = new T.Mesh(ribbon(rv.poly.p, function (i) { return rv.w[i] / 2 + 0.7; }, WL, 3, 6, false), riverMat);
    m.receiveShadow = true; m.renderOrder = 1; m.userData.ownGeo = true;
    return m;
  }
  function roadMesh() {
    var rd = RX.road;
    if (!roadMat) roadMat = new T.MeshLambertMaterial({ map: roadTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var m = new T.Mesh(ribbon(rd.poly.p, function () { return 1; }, 0.012, -1, 8, true), roadMat);
    m.receiveShadow = true; m.userData.ownGeo = true;
    return m;
  }
  /* Kisten mit Vertexfarben in eine gemeinsame Geometrie (Kai-Mauer, Fender, Ersatzmodelle) */
  var BX = [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], BF = [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0, 1, 5, 6, 1, 6, 2, 4, 0, 3, 4, 3, 7];
  function pbox(P, Cs, cx, cy, cz, sx, sy, sz, ry, hex) {
    var c = Math.cos(ry || 0), n = Math.sin(ry || 0);
    CC.set(hex).convertSRGBToLinear();
    for (var f = 0; f < 36; f++) {
      var v = BX[BF[f]], lx = v[0] * sx / 2, ly = (v[1] + 1) * sy / 2, lz = v[2] * sz / 2;
      P.push(cx + lx * c + lz * n, cy + ly, cz - lx * n + lz * c);
      Cs.push(CC.r, CC.g, CC.b);
    }
  }
  function pmesh(P, Cs, shadow) {
    if (!P.length) return null;
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(Cs, 3));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0.05 }));
    m.castShadow = shadow !== false; m.receiveShadow = true; m.userData.own = true;
    return m;
  }
  /* Ersatzmodelle, falls FFModels.deco die Sorte (noch) nicht kennt */
  var FBDECO = {
    streetlight: function (P, C) {
      pbox(P, C, 0, 0, 0, 0.22, 0.08, 0.22, 0, '#5d6166');
      pbox(P, C, 0, 0.08, 0, 0.08, 2.1, 0.08, 0, '#8d949b');
      pbox(P, C, 0.3, 2.12, 0, 0.66, 0.05, 0.06, 0, '#8d949b');
      pbox(P, C, 0.62, 2.04, 0, 0.26, 0.09, 0.14, 0, '#3e4246');
      pbox(P, C, 0.62, 2.0, 0, 0.2, 0.04, 0.1, 0, '#fff1c0');
    },
    guardrail: function (P, C) {
      pbox(P, C, -0.5, 0, 0, 0.06, 0.4, 0.06, 0, '#7d848b');
      pbox(P, C, 0, 0.22, 0.05, 1.02, 0.14, 0.04, 0, '#b9c0c6');
    },
    bollard: function (P, C) {
      pbox(P, C, 0, 0, 0, 0.2, 0.06, 0.2, 0, '#2e3034');
      pbox(P, C, 0, 0.06, 0, 0.13, 0.17, 0.13, 0, '#3a3d42');
      pbox(P, C, 0, 0.23, 0, 0.19, 0.05, 0.19, 0, '#e2b21f');
    },
    buoy: function (P, C) {
      pbox(P, C, 0, 0, 0, 0.36, 0.2, 0.36, PI / 4, '#c8352b');
      pbox(P, C, 0, 0.2, 0, 0.22, 0.12, 0.22, PI / 4, '#f0f0ea');
      pbox(P, C, 0, 0.32, 0, 0.06, 0.32, 0.06, 0, '#4a4d52');
      pbox(P, C, 0, 0.64, 0, 0.12, 0.08, 0.12, 0, '#ffcf3a');
    },
    sign: function (P, C) {
      pbox(P, C, 0, 0, 0, 0.06, 1.1, 0.06, 0, '#8d949b');
      pbox(P, C, 0, 0.95, 0.04, 0.9, 0.45, 0.03, 0, '#2a6e3c');
      pbox(P, C, 0, 1.12, 0.06, 0.7, 0.05, 0.01, 0, '#f0f0ea');
    }
  };
  function decoSetF(kind, tr) {
    if (!tr.length) return;
    var p = getProto(decoProto, 'rr_' + kind, function () {
      var o = null;
      if (window.FFModels && FFModels.deco) { try { o = FFModels.deco(kind); } catch (e) { o = null; } }
      if (o) return o;
      var P = [], C = [];
      FBDECO[kind](P, C);
      return pmesh(P, C);
    });
    if (!p) return;
    var st = makeSet(p, terrRoot, kind === 'buoy');
    fillSet(st, tr);
    terrSets.push(st);
  }
  function findB(type) { var L = world.list || []; for (var i = 0; i < L.length; i++) if (L[i].type === type && bArea(L[i]) === R.area) return L[i]; return null; }
  function inMap(x, z) { return x >= 0 && z >= 0 && x < A.W && z < A.H; }
  function terrAt(x, z) { return inMap(x, z) ? A.terr[Math.floor(z) * A.W + Math.floor(x)] : 4; }
  /* Fluss, Straße, Kai und Tunnelportal aufbauen (nach dem Gelände) */
  function buildRR() {
    if (!RX) return;
    var W = A.W, H = A.H, P = [], C = [], bag = { streetlight: [], guardrail: [], bollard: [], buoy: [], sign: [] }, i, s, y, x;
    var Q = { x: 0, z: 0, tx: 0, tz: 0 }, D = { tx: 0, tz: 0 };
    if (RX.riv) {
      var rv = RX.riv;
      terrRoot.add(riverMesh());
      // Kaimauer: senkrechte Betonwand an Zeilen, deren Landseite Kai (terr 6) ist, mit Fendern, Leitern und Pollern
      var kaiRun = function (E, ya, yb, sg) {
        var len = yb - ya, zc = ya + len / 2;
        pbox(P, C, E - sg * 0.12, -0.6, zc, 0.48, 0.62, len, 0, '#9c988f');
        pbox(P, C, E - sg * 0.08, 0.0, zc, 0.44, 0.06, len, 0, '#bdb8ad');
        for (s = ya + 0.8; s < yb - 0.3; s += 1.6) pbox(P, C, E + sg * 0.18, -0.34, s, 0.12, 0.32, 0.42, 0, '#1f1f20');
        for (s = ya + 1.2; s < yb - 0.5; s += 2.4) bag.bollard.push(E - sg * 0.42, 0, s, sg > 0 ? 0 : PI, 1);
        for (s = ya + 3.2; s < yb - 1; s += 7) {
          pbox(P, C, E + sg * 0.14, -0.55, s - 0.14, 0.04, 0.62, 0.04, 0, '#e2b21f'); pbox(P, C, E + sg * 0.14, -0.55, s + 0.14, 0.04, 0.62, 0.04, 0, '#e2b21f');
          for (var lr = -0.45; lr < 0; lr += 0.14) pbox(P, C, E + sg * 0.14, lr, s, 0.03, 0.025, 0.28, 0, '#6f747a');
        }
      };
      [-1, 1].forEach(function (sg) {
        var ya = -1, E0 = 0;
        for (y = rv.y0; y <= rv.y1 + 1; y++) {
          var row = y <= rv.y1 ? rv.rows[y] : null, E = row ? (sg > 0 ? row[0] : row[1] + 1) : -999;
          var kai = !!row && terrAt(E - sg * 0.5, y + 0.5) === 6;
          if (ya >= 0 && (!kai || E !== E0)) { kaiRun(E0, ya, y, sg); ya = -1; }
          if (kai && ya < 0) { ya = y; E0 = E; }
        }
      });
      // Bojen am Fahrwasser, abwechselnd links/rechts
      var pl = rv.poly, dkS = findB('dock_ship'), sd = dkS ? polyProj(pl, dkS.x + dkS.w / 2, dkS.y + dkS.h / 2) : -99, alt = 0;
      for (s = 6; s < pl.L - 4; s += 11) {
        if (Math.abs(s - sd) < 9) continue;
        polyAt(pl, s, Q); polyDir(pl, s, 1, D);
        var wi = rv.w[Math.min(rv.w.length - 1, Math.round(s))] || 6, lat = (alt++ & 1 ? 1 : -1) * Math.max(1, wi / 2 - 1.1);
        bag.buoy.push(Q.x - D.tz * lat, WL - 0.12, Q.z + D.tx * lat, hash(s | 0, 3, 5) * 6.3, 1);
      }
    }
    if (RX.road) {
      var rd = RX.road, pp = rd.poly, Lr = pp.L, ne = rd.ext.length ? mkPoly(rd.ext).L : 0;
      terrRoot.add(roadMesh());
      // Leitplanken draußen und dort, wo neben der Straße Fels/Berg ist; Laternen abwechselnd
      var side2 = 0;
      for (s = 0.5; s < Lr - 0.2; s += 1) {
        polyAt(pp, s, Q); polyDir(pp, s, 0.5, D);
        var rx = -D.tz, rz = D.tx, a = Math.atan2(-D.tz, D.tx);
        for (var sg2 = -1; sg2 <= 1; sg2 += 2) {
          var gx = Q.x + rx * sg2 * 1.3, gz = Q.z + rz * sg2 * 1.3, tt2 = terrAt(gx, gz);
          if (s < ne || ((tt2 === 4 || tt2 === 3) && s < Lr - 7)) bag.guardrail.push(Q.x + rx * sg2 * 1.18, inMap(gx, gz) ? 0 : -0.01, Q.z + rz * sg2 * 1.18, a + (sg2 > 0 ? PI : 0), 1);
        }
      }
      for (s = 3; s < Lr - 6; s += 7) {
        polyAt(pp, s, Q); polyDir(pp, s, 0.5, D);
        var sg3 = (side2++ & 1) ? 1 : -1, lx2 = Q.x - D.tz * sg3 * 1.45, lz2 = Q.z + D.tx * sg3 * 1.45, t3 = terrAt(lx2, lz2), off = (t3 === 4 || t3 === 3 || !inMap(lx2, lz2)) ? 1.45 : 0.9;
        var px2 = Q.x - D.tz * sg3 * off, pz2 = Q.z + D.tx * sg3 * off;
        bag.streetlight.push(px2, inMap(px2, pz2) ? 0 : -0.01, pz2, Math.atan2(-(Q.z - pz2), Q.x - px2), 1);
      }
      if (ne) { polyAt(pp, ne + 2.5, Q); polyDir(pp, ne + 2.5, 0.5, D); bag.sign.push(Q.x + D.tz * 1.5, 0, Q.z - D.tx * 1.5, Math.atan2(-D.tz, D.tx) + PI / 2, 1); }
      // Tunnelportal (Felshang mit Betonportal aus FFModels, vergrößert)
      var pt = rd.portal;
      if (pt) {
        var por = null, sc = 1.9;
        if (window.FFModels && FFModels.caveEntrance) { try { var ce = FFModels.caveEntrance(); por = ce && (ce.g || ce); } catch (e) { por = null; } }
        if (por) {
          por.scale.setScalar(sc);
          por.position.set(pt.x - pt.ux * 1.62 * sc, -0.01, pt.z - pt.uz * 1.62 * sc);
          por.rotation.y = Math.atan2(pt.uz, -pt.ux);
          por.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          terrRoot.add(por);
        } else {
          var ar = Math.atan2(-pt.uz, pt.ux), ox = pt.x, oz = pt.z, cr = Math.cos(ar), sr2 = Math.sin(ar);
          var at2 = function (lx, lz) { return [ox + lx * cr + lz * sr2, oz - lx * sr2 + lz * cr]; };
          var q1 = at2(1.2, 0); pbox(P, C, q1[0], -0.01, q1[1], 2.4, 2.6, 2.6, ar, '#101012');
          q1 = at2(0, 1.6); pbox(P, C, q1[0], -0.01, q1[1], 0.5, 2.9, 0.6, ar, '#a7a296');
          q1 = at2(0, -1.6); pbox(P, C, q1[0], -0.01, q1[1], 0.5, 2.9, 0.6, ar, '#a7a296');
          q1 = at2(0, 0); pbox(P, C, q1[0], 2.5, q1[1], 0.55, 0.7, 3.8, ar, '#a7a296');
          for (i = 0; i < 8; i++) { q1 = at2(-0.29, -1.75 + i * 0.5 + 0.25); pbox(P, C, q1[0], 2.62, q1[1], 0.02, 0.24, 0.5, ar, i & 1 ? '#1d1d1d' : '#e2b21f'); }
        }
      }
    }
    var pm = pmesh(P, C);
    if (pm) terrRoot.add(pm);
    for (var kd in bag) decoSetF(kd, bag[kd]);
  }

  function decoSet(kind, v, tr) {
    if (!tr.length || !window.FFModels || !FFModels.deco) return;
    var p = getProto(decoProto, kind + v, function () { return FFModels.deco(kind); });
    if (!p) return;
    var s = makeSet(p, terrRoot, kind === 'grass' || kind === 'reed' || kind === 'crystal' || kind === 'lamp');
    fillSet(s, tr);
    terrSets.push(s);
  }

  function buildDeco(GW, GH, M, tt, dist, cave, seed, hf, puddles) {
    var r = rng(seed * 7 + 3), W = A.W, H = A.H, pl = pal();
    var bag = {}, BP = [], BC = [], sc = { tuft: [], flower: [], pebble: [], puddle: [] };
    function put(kind, x, y, z, a, s) { var k = kind + '|' + ((r() * (kind === 'tree' ? 3 : 2)) | 0); (bag[k] || (bag[k] = [])).push(x, y, z, a, s); }
    function cellOf(x, z) { var cx = Math.floor(x), cz = Math.floor(z); return (cx < 0 || cz < 0 || cx >= W || cz >= H) ? -1 : cz * W + cx; }
    function scat(kind, x, y, z, a, sx, sy, sz, hex) { sc[kind].push(cellOf(x, z), x, y, z, a, sx, sy, sz, hex); }
    function slope(x, z) { var a = hf(x + 0.4, z) - hf(x - 0.4, z), b = hf(x, z + 0.4) - hf(x, z - 0.4); return Math.sqrt(a * a + b * b) / 0.8; }
    lampPos = [];
    var rockC0 = cave ? pl.c2 : pl.r2, rockC1 = cave ? pl.c3 : pl.r3, gx, gy, i, t, x, z, d, nx, ny;
    for (gy = 0; gy < GH; gy++) for (gx = 0; gx < GW; gx++) {
      i = gy * GW + gx; t = tt[i]; x = gx - M + 0.5; z = gy - M + 0.5;
      if (cave) {
        if (!solidT(t)) {
          // Geröll am Fuß der Wände und vereinzelt auf dem Boden
          var nearWall = -1;
          for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && solidT(tt[ny * GW + nx])) { nearWall = d; break; } }
          var oreHere = A.ore[cellOf(x, z)] > 0;
          if (nearWall >= 0) {
            var nr = 1 + ((r() * 3) | 0);
            for (var k = 0; k < nr; k++) {
              var off = 0.3 + r() * 0.17, sd = (r() - 0.5) * 0.9, wx = DIR[nearWall][0], wz = DIR[nearWall][1], s = 0.06 + r() * 0.1;
              scat('pebble', x + wx * off - wz * sd, 0, z + wz * off + wx * sd, r() * 6.3, s, s * (0.7 + r() * 0.6), s, r() < 0.5 ? 0x8a7866 : 0x6f6152);
            }
          } else if (r() < (oreHere ? 0.05 : 0.12)) {
            var s2 = 0.04 + r() * 0.07;
            scat('pebble', x + (r() - 0.5) * 0.8, 0, z + (r() - 0.5) * 0.8, r() * 6.3, s2, s2, s2, r() < 0.5 ? 0x7d6d5c : 0x5c5045);
          }
          continue;
        }
        if (dist[i] === 1) {
          var fd = -1;
          for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && !solidT(tt[ny * GW + nx])) { fd = d; break; } }
          var u = r();
          if (u < 0.12 && fd >= 0) put('stalagmite', x + DIR[fd][0] * 0.38, 0, z + DIR[fd][1] * 0.38, r() * 6.3, 0.7 + r() * 0.6);
          else if (u < 0.18 && fd >= 0) put('crystal', x + DIR[fd][0] * 0.4, 0, z + DIR[fd][1] * 0.4, r() * 6.3, 0.8 + r() * 0.5);
          var hTopC = hf(x, z);
          if (hash(gx, gy, seed + 11) < 0.11) {
            put('lamp', x, hTopC - 0.05, z, -fd * PI / 2, 1);
            lampPos.push(x + (fd >= 0 ? DIR[fd][0] * 0.6 : 0), hTopC + 0.6, z + (fd >= 0 ? DIR[fd][1] * 0.6 : 0));
          } else if (r() < 0.08) put('crystal', x, hTopC - 0.05, z, r() * 6.3, 1 + r() * 0.6);
          // Überhang: flache Felsplatte an der Kante, ragt etwas über die Klippe
          if (fd >= 0 && r() < 0.3) {
            var ox2 = DIR[fd][0], oz2 = DIR[fd][1], hh = hf(x - ox2 * 0.1, z - oz2 * 0.1);
            addBoulder(BP, BC, x + ox2 * 0.12, hh - 0.15, z + oz2 * 0.12, 0.5 + r() * 0.25, 0.22 + r() * 0.15, 0.4 + r() * 0.2, -fd * PI / 2 + (r() - 0.5) * 0.5, (r() * 1e4) | 0, rockC0, rockC1, false);
          }
        } else if (dist[i] < 6 && r() < 0.05) {
          var bs = 0.35 + r() * 0.45;
          addBoulder(BP, BC, x + (r() - 0.5) * 0.6, hf(x, z) - 0.15, z + (r() - 0.5) * 0.6, bs, bs * (0.5 + r() * 0.5), bs * (0.8 + r() * 0.4), r() * 6.3, (r() * 1e4) | 0, pl.c5, pl.c1, false);
        } else if (dist[i] < 5 && r() < 0.02) put('crystal', x, hf(x, z) - 0.05, z, r() * 6.3, 0.9 + r() * 0.6);
      } else {
        if (t === 2) {
          var shore = false;
          for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && tt[ny * GW + nx] !== 2) shore = true; }
          var kaiN = false, rivC = RX && RX.riv && x > 0 && z > 0 && x < W && z < H && RX.riv.cells[Math.floor(z) * W + Math.floor(x)];
          for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && (tt[ny * GW + nx] === 5 || tt[ny * GW + nx] === 6)) kaiN = true; }
          if (shore && !kaiN && r() < (rivC ? 0.18 : 0.35)) put('reed', x + (r() - 0.5) * 0.6, rivC ? WL - 0.03 : 0.02, z + (r() - 0.5) * 0.6, r() * 6.3, 0.8 + r() * 0.5);
          continue;
        }
        if (t === 3) {
          // Felsgruppe: Haufen aus Brocken, innen höher
          var d3 = Math.min(dist[i], 3), edge = d3 <= 1, rad = edge ? 0.55 : 0.75, ht = 0.5 + 0.42 * d3 + r() * 0.5;
          addBoulder(BP, BC, x + (r() - 0.5) * 0.2, 0, z + (r() - 0.5) * 0.2, rad * (0.85 + r() * 0.3), ht / 1.3, rad * (0.85 + r() * 0.3), r() * 6.3, (r() * 1e4) | 0, pl.r2, pl.r3, true);
          if (r() < 0.5) { var s3 = 0.28 + r() * 0.15; addBoulder(BP, BC, x + (r() - 0.5) * 0.5, ht * 0.35, z + (r() - 0.5) * 0.5, s3, s3 * 0.9, s3, r() * 6.3, (r() * 1e4) | 0, pl.r1, pl.r3, true); }
          continue;
        }
        if (t !== 4) {
          // Wiese: Grasbüschel, Blumen, an Felsen ein paar Steine
          if (t === 0) {
            var nearRock = false, dens = isTouch ? 0.45 : 0.75;
            for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && tt[ny * GW + nx] === 3) nearRock = true; }
            var gn = fbm((x + NO.x) * 0.15, (z + NO.z) * 0.15, 2), nt2 = gn > 0.55 ? 3 : gn > 0.4 ? 2 : 1;
            for (k = 0; k < nt2; k++) if (r() < dens) {
              var ts = 0.8 + r() * 0.7;
              scat('tuft', x + (r() - 0.5) * 0.95, 0, z + (r() - 0.5) * 0.95, r() * 6.3, ts, ts * (0.8 + r() * 0.5), ts, r() < 0.3 ? 0xd8e6a0 : -1);
            }
            if (fbm((x + NO.x) * 0.2 + 70, (z + NO.z) * 0.2, 2) > 0.56 && r() < 0.6) {
              var FCH = [0xffffff, 0xfff0a0, 0xffd23a, 0xb07cff, 0xff7fa8, 0x8fb8ff];
              scat('flower', x + (r() - 0.5) * 0.8, 0, z + (r() - 0.5) * 0.8, r() * 6.3, 1, 0.9 + r() * 0.4, 1, FCH[(r() * FCH.length) | 0]);
            }
            if (nearRock && r() < 0.6) { var s4 = 0.06 + r() * 0.08; scat('pebble', x + (r() - 0.5) * 0.8, 0, z + (r() - 0.5) * 0.8, r() * 6.3, s4, s4, s4, 0x9a958a); }
          }
          continue;
        }
      }
    }
    // Bergfuß: Wald, Büsche, Brocken auf den Hängen (feineres Abtasten über den Rand hinaus)
    if (!cave) {
      var R0 = 34;
      for (z = -R0 + 0.5; z < H + R0; z += 1) for (x = -R0 + 0.5; x < W + R0; x += 1) {
        var dd = dAt(x, z);
        if (dd < 0.45 || dd > 20) continue;
        var jx = x + (r() - 0.5) * 0.7, jz = z + (r() - 0.5) * 0.7, h = hf(jx, jz), sl = slope(jx, jz);
        var pTree = dd < 10 ? 0.5 : 0.5 * (1 - (dd - 10) / 10);
        if (h < 11 && sl < 1.0 && r() < pTree * (1 - smooth(7, 11, h)) * (1 - smooth(0.6, 1.0, sl))) put('tree', jx, h - 0.08, jz, r() * 6.3, 0.85 + r() * 0.6 + Math.min(dd, 8) * 0.05);
        else if (dd < 3 && r() < 0.25) put('bush', jx, h - 0.04, jz, r() * 6.3, 0.8 + r() * 0.6);
        else if (dd > 2 && sl > 0.55 && sl < 1.2 && r() < 0.03) { var bs2 = 0.35 + r() * 0.45; addBoulder(BP, BC, jx, h - 0.15, jz, bs2, bs2 * 0.7, bs2, r() * 6.3, (r() * 1e4) | 0, pl.r2, pl.r3, true); }
        if (dd < 2.5 && h < 1.5 && r() < 0.5) { var ts2 = 0.9 + r() * 0.6; scat('tuft', jx, h, jz, r() * 6.3, ts2, ts2, ts2, -1); }
      }
    }
    for (var key in bag) { var kp = key.split('|'); decoSet(kp[0], kp[1], bag[key]); }
    var bm = boulderMesh(BP, BC);
    if (bm) terrRoot.add(bm);
    for (i = 0; i < puddles.length; i++) { var pd = puddles[i]; scat('puddle', pd[0], 0.012, pd[1], pd[4], pd[2], 1, pd[3], -1); }
    for (var kd in sc) addScatter(kd, sc[kd], false);
  }
  var lampPos = [];

  /* Erz-Deko: Instanzen je Sorte und Variante, nicht unter Gebäuden */
  function updOre() {
    updScatter();
    if (!window.FFModels || !FFModels.ore) return;
    var W = A.W, bag = {};
    for (var j = 0; j < oreTiles.length; j++) {
      var i = oreTiles[j];
      if (A.grid && A.grid[i]) continue;
      var k = A.ore[i], h = hash(i, 1, 99), vv = (h * 3) | 0;
      (bag[k * 10 + vv] || (bag[k * 10 + vv] = [])).push((i % W) + 0.5, 0, ((i / W) | 0) + 0.5, ((h * 40) | 0) * PI / 2, 1);
    }
    var key;
    for (key in oreSets) if (!bag[key]) oreSets[key].forEach(function (s) { if (s) { s.ims.forEach(function (im) { im.count = 0; }); } });
    for (key in bag) {
      var kk = +key, kind = (kk / 10) | 0, vr = kk % 10;
      if (!oreSets[key]) {
        var p = getProto(oreProto, kind + '_' + vr, function () { return FFModels.ore(kind); });
        oreSets[key] = [p ? makeSet(p, terrRoot) : null];
      }
      if (oreSets[key][0]) fillSet(oreSets[key][0], bag[key]);
    }
  }


  /* ---------- Gebäude ---------- */
  function fallbackModel(b) {
    var B = BUILD(b.type) || { len: b.w || 1, wid: b.h || 1 };
    var g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(B.len * 0.9, 0.8, B.wid * 0.9), new T.MeshStandardMaterial({ color: 0xc9b48a, flatShading: true }));
    m.position.y = 0.4; m.castShadow = m.receiveShadow = true; g.add(m);
    return { g: g, anim: null };
  }
  function makeModel(b) {
    try { var m = FFModels.make(b.type); if (m && m.g) return m; } catch (e) { console.warn('FFRender make', b.type, e); }
    return fallbackModel(b);
  }
  /* Instancing (Vertrag 14.1): unbewegliche Teile je Typ als InstancedMesh, nur dyn einzeln */
  var instProto = {}, IDM = new T.Matrix4();
  function staticsOf(type) {
    if (instProto[type] !== undefined) return instProto[type];
    var ip = null;
    if (window.FFModels && typeof FFModels.parts === 'function') {
      try {
        var pr = FFModels.parts(type), st = pr && pr.statics;
        if (pr && (st || pr.dyn)) {
          var parts = [], lb = new T.Box3();
          st = st || [];
          for (var i = 0; i < st.length; i++) {
            var q = st[i];
            if (!q || !q.geo || !q.mat) continue;
            parts.push({ geo: q.geo, mat: q.mat, m: (q.m && q.m.isMatrix4) ? q.m : IDM, cs: q.castShadow !== false, rs: q.receiveShadow !== false });
            if (!q.geo.boundingBox) q.geo.computeBoundingBox();
            lb.union(q.geo.boundingBox);
          }
          ip = { set: parts.length ? makeSet(parts, bldRoot) : null, lbox: lb };
        }
      } catch (e) { console.warn('FFRender parts', type, e); ip = null; }
    }
    return (instProto[type] = ip);
  }
  function makeInstModel(b) {
    if (!staticsOf(b.type)) return null;
    try { var pr = FFModels.parts(b.type); return { g: pr.dyn && pr.dyn.g ? pr.dyn.g : null, anim: pr.dyn && typeof pr.dyn.anim === 'function' ? pr.dyn.anim : null }; } catch (e) { return null; }
  }
  /* bewegliche Teile (dyn) der instanzierten Gebäude: die Gruppen bleiben als unsichtbare Gerüste (Ebene 1)
     und werden animiert; je Frame landen ihre Meshes nach (Geometrie, Material) gebündelt in InstancedMeshes */
  var dynB = new Map(), dynList = [];
  function dynMeshes(g) {
    var out = [];
    g.traverse(function (o) { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) { o.layers.set(1); out.push(o); } });
    return out;
  }
  function dynBucket(geo, mat, cs, rs, px) {
    var key = px ? 'S' + geo.id + '|' + (mat.side | 0) : geo.id + '|' + mat.id + (cs ? 's' : '') + (rs ? 'r' : ''), bk = dynB.get(key);
    if (!bk) { bk = { key: key, geo: geo, mat: px ? pxMat(mat.side | 0) : mat, cs: cs, rs: rs, px: px, im: null, cap: 0, n: 0, last: 0 }; dynB.set(key, bk); dynList.push(bk); }
    return bk;
  }
  function dynPut(bk, m) {
    if (bk.n >= bk.cap) dynGrow(bk, bk.n + 1);
    m.matrixWorld.toArray(bk.im.instanceMatrix.array, bk.n * 16);
    bk.n++;
  }
  function dynGrow(bk, need) {
    var cap = Math.max(8, bk.cap);
    while (cap < need) cap *= 2;
    var im = new T.InstancedMesh(bk.geo, bk.mat, cap);
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    im.frustumCulled = false; im.castShadow = bk.cs; im.receiveShadow = bk.rs; im.count = 0;
    if (bk.px) { im.onBeforeRender = pxHide; im.onAfterRender = pxShow; }
    if (bk.im) { im.instanceMatrix.array.set(bk.im.instanceMatrix.array.subarray(0, bk.n * 16)); bldRoot.remove(bk.im); bk.im.dispose(); }
    bldRoot.add(im);
    bk.im = im; bk.cap = cap;
  }
  /* nur Gebäude im Sichtbereich (Kugel + Schattenlänge) in die Instanzpuffer – spart Dreiecke */
  var cullDirty = true, lastPM = new T.Matrix4(), CTR = [], cullL = [];
  function inView(x, z, r) { SPH.center.set(x, 1.5, z); SPH.radius = r + 3; return FR.intersectsSphere(SPH); }
  function cullInst() {
    if (!cullDirty && lastPM.equals(PM)) return;
    cullDirty = false; lastPM.copy(PM);
    for (var j = 0; j < cullL.length; j++) {
      var q = cullL[j], tr = q.tr, n = 0;
      for (var i = 0, m = tr.length / 5; i < m; i++) {
        var o = i * 5;
        if (!inView(tr[o], tr[o + 2], q.rad ? q.rad[i] : q.r)) continue;
        for (var k = 0; k < 5; k++) CTR[n * 5 + k] = tr[o + k];
        n++;
      }
      CTR.length = n * 5;
      fillSet(q.set, CTR);
    }
  }
  function effVis(o, top) { while (o && o !== top) { if (!o.visible) return false; o = o.parent; } return true; }
  function fillDyn() {
    var i, j, bk;
    for (i = 0; i < dynList.length; i++) dynList[i].n = 0;
    for (i = 0; i < recList.length; i++) {
      var rec = recList[i], dm = rec.dm;
      if (!dm || !dm.length || !inView(rec.cx, rec.cz, rec.rad)) continue;
      if (rec.dirty) { rec.g.updateMatrixWorld(true); rec.dirty = false; }
      for (j = 0; j < dm.length; j++) {
        var m = dm[j];
        if (!m.visible || !m.geometry || !m.material || Array.isArray(m.material) || !effVis(m.parent, rec.g)) continue;
        dynPut(dynBucket(m.geometry, m.material, false, !!m.receiveShadow, false), m);
        if (m.castShadow && !m.material.alphaTest && m.material.shadowSide == null) dynPut(dynBucket(m.geometry, m.material, true, false, true), m);
        else if (m.castShadow) dynPut(dynBucket(m.geometry, m.material, true, false, false), m);
      }
    }
    for (i = 0; i < dynList.length; i++) {
      bk = dynList[i];
      if (!bk.im || (bk.n === 0 && bk.last === 0)) continue;
      bk.im.count = bk.n; bk.last = bk.n;
      bk.im.instanceMatrix.updateRange.offset = 0;
      bk.im.instanceMatrix.updateRange.count = Math.max(16, bk.n * 16);
      bk.im.instanceMatrix.needsUpdate = true;
    }
  }
  function removeRec(id) {
    var rec = recs[id];
    if (rec && rec.g) bldRoot.remove(rec.g);
    delete recs[id];
  }
  function clearBuildings() {
    for (var id in recs) removeRec(id);
    recList = [];
    for (var k in beltProto) if (beltProto[k] && beltProto[k].set) beltProto[k].set.ims.forEach(function (im) { im.count = 0; });
    for (k in pipeProto) pipeProto[k].set.ims.forEach(function (im) { im.count = 0; });
    for (k in instProto) if (instProto[k] && instProto[k].set) instProto[k].set.ims.forEach(function (im) { im.count = 0; });
  }
  function getBelt(tier, shape) {
    var key = tier + shape;
    if (beltProto[key] !== undefined) return beltProto[key];
    var bp = null;
    try {
      var o = FFModels.belt(tier, shape);
      if (o && o.g) { var p = protoParts(o.g); if (p.length) bp = { set: makeSet(p, bldRoot), anim: o.anim || null, g: o.g }; }
    } catch (e) { console.warn('FFRender belt', e); }
    if (!bp) {
      var g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(0.9, 0.2, 0.9), new T.MeshStandardMaterial({ color: 0x555555 }));
      m.position.y = 0.11; m.receiveShadow = true; g.add(m);
      bp = { set: makeSet(protoParts(g), bldRoot), anim: null, g: g };
    }
    beltProto[key] = bp;
    return bp;
  }

  /* Rohre: je Maske (verbundene Seiten, absolut) ein instanzierter Satz */
  var pipeProto = {}, PIPEMAT = null;
  function partsFrom(x) {
    if (!x) return null;
    if (x.isObject3D) { var p = protoParts(x); return p.length ? p : null; }
    if (x.g && x.g.isObject3D) return partsFrom(x.g);
    if (Array.isArray(x)) {
      var out = [];
      for (var i = 0; i < x.length; i++) {
        var q = x[i], geo = q && (q.geo || q.geometry), mat = q && (q.mat || q.material);
        if (geo && mat) out.push({ geo: geo, mat: mat, m: (q.m && q.m.isMatrix4) ? q.m : (q.matrix && q.matrix.isMatrix4) ? q.matrix : new T.Matrix4(), cs: q.cs !== undefined ? !!q.cs : q.castShadow !== false, rs: true });
      }
      return out.length ? out : null;
    }
    return null;
  }
  function fallbackPipe(mask) {
    if (!PIPEMAT) PIPEMAT = new T.MeshStandardMaterial({ color: col(0x8d949b), metalness: 0.4, roughness: 0.5, flatShading: true });
    var g = new T.Group(), y = 0.45, n = 0;
    for (var d = 0; d < 4; d++) {
      if (!(mask & (1 << d))) continue;
      n++;
      var m = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.5, 10), PIPEMAT);
      m.rotation.z = PI / 2; m.rotation.y = -d * PI / 2;
      m.position.set(DIR[d][0] * 0.25, y, DIR[d][1] * 0.25); m.castShadow = true; g.add(m);
    }
    var c = new T.Mesh(new T.SphereGeometry(n ? 0.15 : 0.2, 10, 8), PIPEMAT);
    c.position.y = y; c.castShadow = true; g.add(c);
    var st = new T.Mesh(new T.BoxGeometry(0.12, y, 0.3), PIPEMAT);
    st.position.y = y / 2; g.add(st);
    return g;
  }
  function getPipe(mask) {
    if (pipeProto[mask] !== undefined) return pipeProto[mask];
    var parts = null;
    if (window.FFModels) {
      try { if (FFModels.pipeParts) parts = partsFrom(FFModels.pipeParts(mask)); } catch (e) { parts = null; }
      if (!parts) { try { if (FFModels.pipe) parts = partsFrom(FFModels.pipe(mask)); } catch (e) { parts = null; } }
    }
    if (!parts) parts = protoParts(fallbackPipe(mask));
    return (pipeProto[mask] = { set: makeSet(parts, bldRoot), anim: null });
  }

  // Stromkabel: Netzknoten als Spannbaum (Abstand ≤ 12), jede Maschine zum nächsten Knoten in Reichweite
  var wireObj = null, WRANGE = { pole: 6, plant: 6, hq: 8, lift_top: 6, lift_down: 6 }, WPOW = { drill: 1, farm: 1, smelter: 1, press: 1, assembler: 1 };
  function wireAnchor(b) {
    var W = (window.FFModels && FFModels.WIRE) || {}, a = W[b.type], cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    if (!a) return [cx, b.type === 'assembler' ? 1.5 : 1.25, cz];
    var th = -b.r * PI / 2, c = Math.cos(th), sn = Math.sin(th);
    return [cx + a[0] * c + a[2] * sn, a[1], cz - a[0] * sn + a[2] * c];
  }
  function sag(pos, p, q, drop) {
    var N = 8, prev = p;
    for (var i = 1; i <= N; i++) {
      var t = i / N, y = p[1] + (q[1] - p[1]) * t - drop * 4 * t * (1 - t);
      var cur = [p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t];
      pos.push(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2]); prev = cur;
    }
  }
  function buildWires(list) {
    if (wireObj) { bldRoot.remove(wireObj); wireObj.geometry.dispose(); wireObj = null; }
    var nodes = [], mach = [], i, j;
    for (i = 0; i < list.length; i++) {
      var b = list[i]; if (bArea(b) !== R.area) continue;
      if (WRANGE[b.type]) nodes.push(b); else if (WPOW[b.type] || (b.type !== 'pipe' && BUILD(b.type) && BUILD(b.type).power > 0)) mach.push(b);
    }
    if (!nodes.length) return;
    var cx = function (b) { return b.x + b.w / 2; }, cy = function (b) { return b.y + b.h / 2; };
    var edges = [];
    for (i = 0; i < nodes.length; i++) for (j = i + 1; j < nodes.length; j++) {
      var dx = cx(nodes[i]) - cx(nodes[j]), dy = cy(nodes[i]) - cy(nodes[j]), d = dx * dx + dy * dy;
      if (d <= 144 + 1e-6) edges.push([d, i, j]);
    }
    edges.sort(function (a, c) { return a[0] - c[0]; });
    var par = nodes.map(function (_, k) { return k; });
    var find = function (a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    var pos = [], anc = nodes.map(wireAnchor);
    for (i = 0; i < edges.length; i++) {
      var e = edges[i], ra = find(e[1]), rb = find(e[2]);
      if (ra === rb) continue;
      par[ra] = rb;
      sag(pos, anc[e[1]], anc[e[2]], 0.08 + Math.sqrt(e[0]) * 0.035);
    }
    for (i = 0; i < mach.length; i++) {
      var m = mach[i], best = -1, bd = 1e9;
      for (j = 0; j < nodes.length; j++) {
        var ex = cx(m) - cx(nodes[j]), ey = cy(m) - cy(nodes[j]), dd = ex * ex + ey * ey, rg = WRANGE[nodes[j].type];
        if (dd <= rg * rg + 1e-6 && dd < bd) { bd = dd; best = j; }
      }
      if (best >= 0) sag(pos, wireAnchor(m), anc[best], 0.06 + Math.sqrt(bd) * 0.03);
    }
    if (!pos.length) return;
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    var cave = R.area !== 'top';
    wireObj = new T.LineSegments(g, new T.LineBasicMaterial({ color: cave ? 0xd09a5a : 0x2b2622, transparent: true, opacity: 0.9 }));
    wireObj.frustumCulled = false;
    bldRoot.add(wireObj);
  }

  function sync() {
    lastVer = world.ver;
    var list = world.list || Object.keys(world.blds).map(function (k) { return world.blds[k]; });
    var seen = {}, belts = {}, pipes = {}, insts = {}, id, dockT = null, dockS = null;
    recList = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (bArea(b) !== R.area) continue;
      seen[b.id] = 1;
      var cx = b.x + b.w / 2, cz = b.y + b.h / 2, rot = -b.r * PI / 2;
      if (isBelt(b.type)) {
        var tier = b.tier || +b.type.charAt(4) || 1, key = tier + (b.shape || 'S');
        (belts[key] || (belts[key] = { tier: tier, shape: b.shape || 'S', tr: [] })).tr.push(cx, 0, cz, rot, 1);
        if (recs[b.id] && !recs[b.id].belt) removeRec(b.id);
        recs[b.id] = { id: b.id, belt: true, b: b };
        continue;
      }
      if (b.type === 'pipe') {
        var mk = (b.mask | 0) & 15;
        (pipes[mk] || (pipes[mk] = [])).push(cx, 0, cz, 0, 1);
        if (recs[b.id] && !recs[b.id].belt) removeRec(b.id);
        recs[b.id] = { id: b.id, belt: true, pipe: true, b: b };
        continue;
      }
      if (b.type === 'dock_truck') dockT = b; else if (b.type === 'dock_ship') dockS = b;
      var k2 = b.type + '|' + b.r, rec = recs[b.id];
      if (rec && (rec.belt || rec.key !== k2)) { removeRec(b.id); rec = null; }
      if (!rec) {
        var mdl = makeInstModel(b), isI = !!mdl, g = new T.Group(), ceM = null;
        if (!mdl) mdl = makeModel(b);
        if (mdl.g) g.add(mdl.g);
        if (b.type === 'lift_top' && window.FFModels && FFModels.caveEntrance) {
          try { var ce = FFModels.caveEntrance(); if (ce) { ce = ce.g || ce; g.add(ce); if (isI) ceM = dynMeshes(ce); } } catch (e) { console.warn('FFRender caveEntrance', e); }
        }
        g.matrixAutoUpdate = false;
        rec = recs[b.id] = { id: b.id, key: k2, g: g, inst: isI, dm: isI ? (mdl.g ? dynMeshes(mdl.g) : []).concat(ceM || []) : null, dirty: true, anim: typeof mdl.anim === 'function' ? mdl.anim : null, acc: 0, fluid: hasFluid(b.type), flT: -Math.random(), fl: 0, fu: null };
        bldRoot.add(g);
      }
      rec.b = b;
      rec.cx = cx; rec.cz = cz; rec.rad = Math.max(b.w, b.h) * 0.75 + 1.5;
      if (rec.inst) { var iq = insts[b.type] || (insts[b.type] = { tr: [], rad: [] }); iq.tr.push(cx, 0, cz, rot, 1); iq.rad.push(rec.rad); }
      rec.g.position.set(cx, 0, cz); rec.g.rotation.y = rot; rec.g.updateMatrix(); rec.dirty = true;
      recList.push(rec);
    }
    for (id in recs) if (!seen[id]) removeRec(id);
    beltUsed = {};
    for (var bk in beltProto) if (!belts[bk] && beltProto[bk]) beltProto[bk].set.ims.forEach(function (im) { im.count = 0; });
    cullL = [];
    for (bk in belts) { var bp = getBelt(belts[bk].tier, belts[bk].shape); cullL.push({ set: bp.set, tr: belts[bk].tr, r: 0.8 }); beltUsed[bk] = bp; }
    for (bk in pipeProto) if (!pipes[bk]) pipeProto[bk].set.ims.forEach(function (im) { im.count = 0; });
    for (bk in pipes) cullL.push({ set: getPipe(+bk).set, tr: pipes[bk], r: 0.8 });
    for (bk in instProto) if (instProto[bk] && instProto[bk].set) cullL.push({ set: instProto[bk].set, tr: insts[bk] ? insts[bk].tr : [], rad: insts[bk] ? insts[bk].rad : null });
    cullDirty = true;
    prepVeh(dockT, dockS);
    updOre();
    buildWires(list);
    if (hl.id != null) placeHl();
  }

  var ST = { on: false, sat: 1, prog: 0, recipe: null, outItem: null, open: true, ore: 0, fill: 0, fluid: null, filterItem: null, load: 0 };
  var FLUIDT = { tank: 1, water_pump: 1, oil_pump: 1, refinery: 1, mixer: 1 };
  function hasFluid(t) {
    if (!window.FFSim || typeof FFSim.fluidInfo !== 'function') return false;
    var B = BUILD(t);
    return !!FLUIDT[t] || !!(B && ((B.fins && B.fins.length) || (B.fouts && B.fouts.length) || B.fio));
  }
  function orderOf(src) { return world.orders ? world.orders[src] || null : null; }
  function orderLoad(O) {
    if (!O || !O.items) return 0;
    var need = 0, got = 0;
    for (var k in O.items) { need += O.items[k]; got += Math.min(O.items[k], (O.got && O.got[k]) || 0); }
    return need > 0 ? got / need : 0;
  }
  /* Erzsorte unter einem Bohrer (falls die Sim kein b.ore liefert): häufigste Sorte unter der Grundfläche */
  function oreUnder(b) {
    if (b._ore !== undefined) return b._ore;
    var cnt = [0, 0, 0, 0, 0, 0, 0, 0], best = 0;
    for (var y = b.y; y < b.y + b.h; y++) for (var x = b.x; x < b.x + b.w; x++) { var k = A.ore[y * A.W + x] | 0; if (k) cnt[k]++; }
    for (var i = 1; i < cnt.length; i++) if (cnt[i] > cnt[best]) best = i;
    Object.defineProperty(b, '_ore', { value: best, writable: true, enumerable: false, configurable: true });
    return best;
  }
  function animate(dt) {
    if (window.FFModels && FFModels.tick) { try { FFModels.tick(dt); } catch (e) { } }
    for (var k in beltUsed) { var bp = beltUsed[k]; if (bp.anim) { try { bp.anim(dt); } catch (e) { bp.anim = null; } } }
    PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    FR.setFromProjectionMatrix(PM);
    for (var i = 0; i < recList.length; i++) {
      var rec = recList[i];
      if (!rec.anim) continue;
      rec.acc += dt;
      SPH.center.set(rec.cx, 1, rec.cz); SPH.radius = rec.rad;
      if (!FR.intersectsSphere(SPH) && (frameNo + rec.id) % 8) continue;
      var b = rec.b;
      ST.on = !!b.on; ST.sat = b.sat == null ? 1 : b.sat; ST.prog = b.prog || 0; ST.recipe = b.recipe || null;
      ST.outItem = b.outb ? b.outb.item : null;
      ST.open = true;
      ST.ore = b.ore || (b.type.indexOf('drill') === 0 ? oreUnder(b) : 0);
      if (b.type === 'lift_top' && b.link && world.areas && world.areas[b.link]) ST.open = world.areas[b.link].open !== false;
      ST.filterItem = b.filter || null; ST.fill = 0; ST.fluid = null; ST.load = 0;
      if (rec.fluid) {
        if (now - rec.flT > 0.3) {
          rec.flT = now;
          var fi = null;
          try { fi = FFSim.fluidInfo(world, b.id); } catch (e) { rec.fluid = false; }
          rec.fl = fi && fi.cap > 0 ? clamp((fi.amt || 0) / fi.cap, 0, 1) : 0; rec.fu = fi ? fi.fluid || null : null;
        }
        ST.fill = rec.fl; ST.fluid = rec.fu;
      }
      if (b.type === 'dock_truck' || b.type === 'dock_ship') {
        var O = orderOf(b.type === 'dock_truck' ? 'truck' : 'ship');
        ST.on = !!O && O.phase === 'load'; ST.load = orderLoad(O);
        if (b.type === 'dock_ship') ST.open = !O || O.phase !== 'locked';
      }
      try { rec.anim(rec.acc, ST); } catch (e) { console.warn('FFRender anim', b.type, e); rec.anim = null; }
      rec.acc = 0; rec.dirty = true;
    }
    cullInst();
    fillDyn();
  }

  /* ---------- Fahrzeuge (Aufträge): LKW auf der Landstraße, Containerschiff auf dem Fluss ---------- */
  var vehRoot = null, VEH = { truck: null, ship: null }, VP = { x: 0, z: 0, tx: 0, tz: 0 }, VD = { tx: 0, tz: 0 };
  var VT = { truck: [6, 6], ship: [12, 12] };
  function fallbackVehicle(kind) {
    var P = [], C = [], g = new T.Group();
    if (kind === 'truck') {
      pbox(P, C, 1.05, 0.22, 0, 0.75, 0.75, 0.95, 0, '#c9cdd1');
      pbox(P, C, 1.33, 0.55, 0, 0.2, 0.3, 0.8, 0, '#2a3138');
      pbox(P, C, -0.35, 0.3, 0, 2.2, 0.9, 1.0, 0, '#b8562e');
      pbox(P, C, -0.35, 0.18, 0, 2.3, 0.12, 1.02, 0, '#e2b21f');
      [1.05, -0.9, -1.25].forEach(function (wx) { pbox(P, C, wx, 0, 0.42, 0.34, 0.34, 0.16, 0, '#1b1b1c'); pbox(P, C, wx, 0, -0.42, 0.34, 0.34, 0.16, 0, '#1b1b1c'); });
    } else {
      pbox(P, C, 0, -0.35, 0, 8.2, 0.75, 2.1, 0, '#3a3f46');
      pbox(P, C, 0.2, 0.25, 0, 7.6, 0.18, 2.0, 0, '#8e2f25');
      pbox(P, C, 4.25, -0.35, 0, 0.6, 0.78, 1.2, PI / 4, '#3a3f46');
      pbox(P, C, -3.2, 0.42, 0, 1.2, 1.4, 1.7, 0, '#e8e4d8');
      pbox(P, C, -3.2, 1.82, 0, 1.4, 0.12, 1.9, 0, '#2a3138');
      var CK = ['#2f6db5', '#b8562e', '#3a8a5a', '#c9a43c', '#8a5cc7', '#9ba5b0'];
      for (var i = 0; i < 10; i++) pbox(P, C, -2.0 + (i >> 1) * 1.25, 0.43, (i & 1) ? 0.45 : -0.45, 1.15, 0.55, 0.85, 0, CK[i % CK.length]);
    }
    var m = pmesh(P, C);
    m.userData.own = false;
    g.add(m);
    return { g: g, anim: null };
  }
  function getVeh(kind) {
    if (VEH[kind]) return VEH[kind];
    var md = null;
    if (window.FFModels && FFModels.vehicle) { try { md = FFModels.vehicle(kind); } catch (e) { md = null; } }
    if (!md || !md.g) md = fallbackVehicle(kind);
    md.g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    var bb = new T.Box3().setFromObject(md.g), sz = new T.Vector3();
    bb.getSize(sz);
    var g = new T.Group();
    g.add(md.g);
    // Modelle sollen mit der Front nach +x zeigen; ist ein Modell länger in z, um 90° drehen
    if (sz.z > sz.x * 1.2) { md.g.rotation.y = PI / 2; var t = sz.x; sz.x = sz.z; sz.z = t; }
    g.visible = false; g.matrixAutoUpdate = false;
    vehRoot.add(g);
    var v = VEH[kind] = { g: g, anim: typeof md.anim === 'function' ? md.anim : null, len: Math.max(1, sz.x), wid: Math.max(0.5, sz.z), ph: null, lt: 0, x: 0, z: 0, ok: false, st: { speed: 0, load: 0, on: false, phase: null } };
    return v;
  }
  function clearVeh() {
    if (vehRoot) { while (vehRoot.children.length) vehRoot.remove(vehRoot.children[0]); }
    VEH = { truck: null, ship: null };
  }
  /* Haltepunkte aus Straße/Fluss und Docks berechnen (nach jedem sync, ändert sich praktisch nie) */
  function prepVeh(dT, dS) {
    if (!RX) return;
    var key = (dT ? dT.id + ',' + dT.x + ',' + dT.y : '-') + '|' + (dS ? dS.id + ',' + dS.x + ',' + dS.y : '-');
    if (RX.vk === key) return;
    RX.vk = key; RX.tk = null; RX.sk = null;
    if (!vehRoot) { vehRoot = new T.Group(); root.add(vehRoot); }
    if (RX.road) {
      var vp = RX.road.vpoly, L = vp.L, sE = L, s;
      if (dT) {
        // endet die Straße vor der Rampe (LKW-Hof), bis an die Rampe verlängern
        var lp = vp.p[vp.p.length - 1], pp2 = vp.p[vp.p.length - 2], ux = lp[0] - pp2[0], uz = lp[1] - pp2[1], ul = Math.sqrt(ux * ux + uz * uz) || 1;
        ux /= ul; uz /= ul;
        for (s = 0; s <= 8; s += 0.1) { var qx = lp[0] + ux * s, qz = lp[1] + uz * s; if (qx >= dT.x - 0.02 && qx <= dT.x + dT.w + 0.02 && qz >= dT.y - 0.02 && qz <= dT.y + dT.h + 0.02) { if (s > 0.05) { vp = mkPoly(vp.p.concat([[qx, qz]])); L = vp.L; sE = L; } break; } }
        RX.road.vpoly = vp;
      }
      if (dT) for (s = 0; s <= L; s += 0.1) { polyAt(vp, s, VP); if (VP.x >= dT.x - 0.02 && VP.x <= dT.x + dT.w + 0.02 && VP.z >= dT.y - 0.02 && VP.z <= dT.y + dT.h + 0.02) { sE = s; break; } }
      var tv = getVeh('truck'), r = 1.4, sB = Math.max(2, sE - tv.len / 2 - 0.12), sP = Math.max(1, sB - 2 * r - 1.2);
      polyAt(vp, sB, VP); polyDir(vp, sB - 1, 1, VD);
      RX.tk = { sB: sB, sP: sP, r: r, bx: VP.x, bz: VP.z, hx: VD.tx, hz: VD.tz, L: L };
    }
    if (RX.riv && dS) {
      var rv = RX.riv, cx = dS.x + dS.w / 2, cz = dS.y + dS.h / 2, sv = getVeh('ship'), row = rv.rows[clamp(Math.floor(cz), rv.y0, rv.y1)];
      if (row) {
        var bxs = cx < row[0] ? row[0] + 0.3 + sv.wid / 2 : row[1] + 1 - 0.3 - sv.wid / 2;
        var sD = polyProj(rv.poly, bxs, cz);
        polyAt(rv.poly, sD, VP); polyDir(rv.poly, sD, 1.5, VD);
        var lat = (bxs - VP.x) * -VD.tz + (cz - VP.z) * VD.tx;
        RX.sk = { sD: sD, lat: lat, L: rv.poly.L };
      }
    }
  }
  function easeO(u) { return 1 - (1 - u) * (1 - u); }
  function ease3(u) { return u * u * (3 - 2 * u); }
  /* lokale Phasenzeit: folgt O.t (20 Hz) weich, steht bei Pause */
  function vTime(v, O, dt) {
    var t = +O.t || 0;
    if (O.phase !== v.ph) { v.ph = O.phase; v.lt = t; }
    else { v.lt += dt; if (v.lt > t + 0.06) v.lt = t + 0.06; else if (v.lt < t - 0.06) v.lt = t - 0.06; }
    return v.lt;
  }
  function placeVeh(v, x, y, z, hx, hz, rev, dt, lift) {
    var sp = 0;
    if (v.ok && dt > 0) { var mx = x - v.x, mz = z - v.z; sp = Math.sqrt(mx * mx + mz * mz) / dt; if (rev) sp = -sp; }
    v.x = x; v.z = z; v.ok = true;
    v.st.speed += (sp - v.st.speed) * Math.min(1, dt * 10);
    var a = Math.atan2(-hz, hx), g = v.g;
    g.position.set(x, y, z); g.rotation.set(lift || 0, a, 0, 'YXZ'); g.updateMatrix();
    g.visible = true;
  }
  function updTruck(dt) {
    var O = orderOf('truck'), v = VEH.truck, K = RX && RX.tk;
    if (!O || !K || (O.phase !== 'arrive' && O.phase !== 'load' && O.phase !== 'leave')) { if (v) { v.g.visible = false; v.ok = false; v.ph = O ? O.phase : null; } return; }
    v = getVeh('truck');
    var t = vTime(v, O, dt), vp = RX.road.vpoly, hx = K.hx, hz = K.hz, rx = -hz, rz = hx, lx = -rx, lz = -rz, x, z, h1, h2, rev = false, u, e;
    if (O.phase === 'arrive') {
      u = clamp(t / (O.dur > 0 ? O.dur : VT.truck[0]), 0, 1);
      if (u < 0.55) {
        e = easeO(u / 0.55);
        var s = K.sP * e;
        polyAt(vp, s, VP); polyDir(vp, s, 0.9, VD);
        x = VP.x - VD.tz * 0.5; z = VP.z + VD.tx * 0.5; h1 = VD.tx; h2 = VD.tz;
      } else {
        polyAt(vp, K.sP, VP);
        var px = VP.x + rx * 0.5, pz = VP.z + rz * 0.5, r = K.r;
        if (u < 0.72) {
          var th = ease3((u - 0.55) / 0.17) * PI / 2, c = Math.cos(th), sn = Math.sin(th);
          x = px + lx * r - lx * r * c + hx * r * sn; z = pz + lz * r - lz * r * c + hz * r * sn;
          h1 = hx * c + lx * sn; h2 = hz * c + lz * sn;
        } else if (u < 0.88) {
          var ph = ease3((u - 0.72) / 0.16) * PI / 2, c2 = Math.cos(ph), s2 = Math.sin(ph), c2x = px + hx * 2 * r + lx * r, c2z = pz + hz * 2 * r + lz * r;
          x = c2x - hx * r * c2 - lx * r * s2; z = c2z - hz * r * c2 - lz * r * s2;
          h1 = -hx * s2 + lx * c2; h2 = -hz * s2 + lz * c2; rev = true;
        } else {
          e = ease3((u - 0.88) / 0.12);
          var ex = px + hx * 2 * r, ez = pz + hz * 2 * r;
          x = ex + (K.bx - ex) * e; z = ez + (K.bz - ez) * e; h1 = -hx; h2 = -hz; rev = true;
        }
      }
    } else if (O.phase === 'load') { x = K.bx; z = K.bz; h1 = -hx; h2 = -hz; }
    else {
      u = clamp(t / (O.dur > 0 ? O.dur : VT.truck[1]), 0, 1);
      var s3 = K.sB * (1 - u * u), lat = -0.5 * smooth(0, 3, K.sB - s3);
      polyAt(vp, s3, VP); polyDir(vp, s3, 0.9, VD);
      x = VP.x - VD.tz * lat; z = VP.z + VD.tx * lat; h1 = -VD.tx; h2 = -VD.tz;
      if (K.sB - s3 < 0.5) { var bl = (K.sB - s3) / 0.5; x = K.bx + (x - K.bx) * bl; z = K.bz + (z - K.bz) * bl; }
    }
    placeVeh(v, x, inMap(x, z) ? 0.02 : 0.0, z, h1, h2, rev, dt, 0);
    v.st.load = orderLoad(O); v.st.on = O.phase === 'load'; v.st.phase = O.phase;
    if (v.anim) { try { v.anim(dt, v.st); } catch (e2) { v.anim = null; } }
  }
  function updShip(dt) {
    var O = orderOf('ship'), v = VEH.ship, K = RX && RX.sk;
    if (!O || !K || (O.phase !== 'arrive' && O.phase !== 'load' && O.phase !== 'leave')) { if (v) { v.g.visible = false; v.ok = false; v.ph = O ? O.phase : null; } return; }
    v = getVeh('ship');
    var t = vTime(v, O, dt), pl = RX.riv.poly, s, lat, u;
    if (O.phase === 'arrive') { u = clamp(t / (O.dur > 0 ? O.dur : VT.ship[0]), 0, 1); s = K.sD * (1 - Math.pow(1 - u, 3)); lat = K.lat * ease3(clamp((u - 0.55) / 0.45, 0, 1)); }
    else if (O.phase === 'load') { s = K.sD; lat = K.lat; }
    else { u = clamp(t / (O.dur > 0 ? O.dur : VT.ship[1]), 0, 1); s = K.sD + (K.L - K.sD) * u * u * u; lat = K.lat * (1 - ease3(clamp(u / 0.4, 0, 1))); }
    polyAt(pl, s, VP); polyDir(pl, s, 2, VD);
    var x = VP.x - VD.tz * lat, z = VP.z + VD.tx * lat, bob = Math.sin(now * 1.3) * 0.025;
    placeVeh(v, x, WL + bob, z, VD.tx, VD.tz, false, dt, Math.sin(now * 0.9) * 0.012);
    v.st.load = orderLoad(O); v.st.on = O.phase === 'load'; v.st.phase = O.phase;
    if (v.anim) { try { v.anim(dt, v.st); } catch (e2) { v.anim = null; } }
  }
  function updVehicles(dt) {
    if (!RX || !world.orders || !vehRoot) return;
    updTruck(dt); updShip(dt);
  }

  /* ---------- Items ---------- */
  var FBGEO = null;
  function itemRec(id) {
    var gm = null;
    try { gm = FFModels.item(id); } catch (e) { }
    if (!gm || !gm.geo) {
      if (!FBGEO) { FBGEO = new T.BoxGeometry(0.2, 0.16, 0.2); FBGEO.translate(0, 0.08, 0); }
      var it = window.FFSim && FFSim.ITEMS && FFSim.ITEMS[id];
      gm = { geo: FBGEO, mat: new T.MeshStandardMaterial({ color: it ? it.color : '#ff00ff' }) };
    }
    var r = itemRecs[id] = { geo: gm.geo, mat: gm.mat, cap: 0, n: 0, im: null };
    growItem(r, 64);
    return r;
  }
  function growItem(r, need) {
    var cap = Math.max(64, r.cap);
    while (cap < need) cap *= 2;
    var im = new T.InstancedMesh(r.geo, r.mat, cap);
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.count = 0;
    if (r.im) { im.instanceMatrix.array.set(r.im.instanceMatrix.array.subarray(0, r.n * 16)); itemRoot.remove(r.im); r.im.dispose(); }
    itemRoot.add(im);
    r.im = im; r.cap = cap;
  }

  /* Glättung: je Item-Objekt Stand des letzten und aktuellen Sim-Ticks; dazwischen wird interpoliert.
     Gleiches Band → entlang des Bandparameters (Kurven bleiben Kreisbögen), sonst linear in der Welt. */
  var iMap = new Map(), iOld = new Map(), iTime = -1, iAcc = 0, iSeq = 0, nItems = 0, HP = PI / 2, PO = { x: 0, z: 0, a: 0 };
  function clearItems() {
    for (var k in itemRecs) { itemRecs[k].n = 0; itemRecs[k].im.count = 0; }
    iMap.clear(); iOld.clear(); iTime = -1;
  }
  /* wie FFSim.itemPos (Bänder: gerade/Viertelkreis, Splitter/Zusammenführer: vom Eingang zur Mitte) */
  function posAt(b, p, s, o) {
    var cx = b.x + 0.5, cz = b.y + 0.5, dx, dz, f;
    if (b.shape !== undefined) {
      f = DIR[b.r];
      if (b.shape === 'S') { o.x = cx + f[0] * (p - 0.5); o.z = cz + f[1] * (p - 0.5); dx = f[0]; dz = f[1]; }
      else {
        var sd = b.shape === 'L' ? (b.r + 3) % 4 : (b.r + 1) % 4, sv = DIR[sd], q = DIR[(sd + 2) % 4];
        var kx = cx + (sv[0] + f[0]) * 0.5, kz = cz + (sv[1] + f[1]) * 0.5, an = p * HP, co = Math.cos(an), si = Math.sin(an);
        o.x = kx + 0.5 * (q[0] * si - f[0] * co); o.z = kz + 0.5 * (q[1] * si - f[1] * co);
        dx = f[0] * si + q[0] * co; dz = f[1] * si + q[1] * co;
      }
    } else {
      var e = DIR[s || 0], k = 0.5 * (1 - p);
      o.x = cx + e[0] * k; o.z = cz + e[1] * k; dx = -e[0]; dz = -e[1];
    }
    o.a = Math.atan2(-dz, dx);
    return o;
  }
  function angLerp(a, b, t) { var d = b - a; d -= Math.round(d / (2 * PI)) * 2 * PI; return a + d * t; }
  function putItem(id, x, y, z, yaw, tx, tz) {
    var r = itemRecs[id] || itemRec(id);
    if (r.n >= r.cap) growItem(r, r.n + 1);
    var e = r.im.instanceMatrix.array, o = r.n * 16, c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tz), st = Math.sin(tz), cu = Math.cos(tx), su = Math.sin(tx);
    // M = Ry(yaw) · Rz(tz) · Rx(tx)
    e[o] = c * ct; e[o + 1] = st; e[o + 2] = -s * ct; e[o + 3] = 0;
    e[o + 4] = -c * st * cu + s * su; e[o + 5] = ct * cu; e[o + 6] = s * st * cu + c * su; e[o + 7] = 0;
    e[o + 8] = c * st * su + s * cu; e[o + 9] = -ct * su; e[o + 10] = -s * st * su + c * cu; e[o + 11] = 0;
    e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    r.n++; nItems++;
  }
  function fillItems(dt) {
    var k, wt = world.time || 0, nT;
    for (k in itemRecs) itemRecs[k].n = 0;
    nItems = 0;
    if (iTime < 0 || wt < iTime - 1e-6 || wt - iTime > 1) { nT = -1; iAcc = 0; }
    else {
      nT = Math.round((wt - iTime) / 0.05);
      iAcc += dt - nT * 0.05;
      iAcc = iAcc < 0 ? 0 : iAcc > 0.05 ? 0.05 : iAcc;
    }
    iTime = wt;
    var alpha = nT < 0 ? 1 : iAcc / 0.05, tick = nT !== 0, L = world.list || [], tmp;
    if (tick) { tmp = iOld; iOld = iMap; iMap = tmp; iMap.clear(); }
    for (var i = 0; i < L.length; i++) {
      var b = L[i], its = b.items;
      if (!its || !its.length || bArea(b) !== R.area) continue;
      for (var j = 0; j < its.length; j++) {
        var it = its[j], e;
        if (tick) {
          posAt(b, it.p, it.s, PO);
          e = iOld.get(it);
          if (e && e.id === it.id && nT > 0) {
            // bei mehreren Ticks im Frame: Stand eines Ticks vor dem aktuellen schätzen
            var fr = (nT - 1) / nT;
            e.pb = e.cb; e.pp = e.cp; e.px = e.cx; e.pz = e.cz; e.pa = e.ca;
            if (e.pb !== b || e.cs !== it.s || it.p < e.pp) e.pb = null;
            if (fr > 0) { e.pp += (it.p - e.pp) * fr; e.px += (PO.x - e.px) * fr; e.pz += (PO.z - e.pz) * fr; e.pa = angLerp(e.pa, PO.a, fr); }
            var jx = PO.x - e.px, jz = PO.z - e.pz;
            if (jx * jx + jz * jz > 0.16) e = null;
          } else e = null;
          if (!e) {
            e = { id: it.id, ph: (iSeq++ * 2.39996) % 6.2832, yaw: 0, tr: 0, pb: null, pp: 0, cb: null, cp: 0, cs: 0, px: 0, pz: 0, pa: 0, cx: 0, cz: 0, ca: 0, dx: 0, dz: 0, da: 0 };
            e.yaw = (Math.sin(e.ph * 7.1) * 0.5) * 0.45;
            var sp = nT < 0 ? 0 : (b._spd || 1.2) * 0.05;
            e.px = PO.x - Math.cos(PO.a) * sp; e.pz = PO.z + Math.sin(PO.a) * sp; e.pa = PO.a;
            e.dx = e.px; e.dz = e.pz;
          }
          e.cb = b; e.cp = it.p; e.cs = it.s; e.cx = PO.x; e.cz = PO.z; e.ca = PO.a;
          iMap.set(it, e);
        } else {
          e = iMap.get(it);
          if (!e) { posAt(b, it.p, it.s, PO); putItem(it.id, PO.x, 0.22, PO.z, PO.a, 0, 0); continue; }
        }
        var x, z, a;
        if (alpha >= 1) { x = e.cx; z = e.cz; a = e.ca; }
        else if (e.pb === b) { posAt(b, e.pp + (e.cp - e.pp) * alpha, e.cs, PO); x = PO.x; z = PO.z; a = PO.a; }
        else { x = e.px + (e.cx - e.px) * alpha; z = e.pz + (e.cz - e.pz) * alpha; a = angLerp(e.pa, e.ca, alpha); }
        var mx = x - e.dx, mz = z - e.dz;
        e.tr += Math.sqrt(mx * mx + mz * mz);
        e.dx = x; e.dz = z; e.da = a;
        // leichtes Rütteln über die Rollen und langsames Eigendrehen, nur während der Fahrt
        var w = e.tr * 14 + e.ph;
        putItem(it.id, x, 0.22 + 0.007 * Math.max(0, Math.sin(w * 1.3)), z, a + e.yaw + Math.sin(e.tr * 1.6 + e.ph) * 0.22, Math.sin(w) * 0.045, Math.cos(w * 0.8) * 0.035);
      }
    }
    for (k in itemRecs) {
      var r = itemRecs[k];
      if (r.im.count === 0 && r.n === 0) continue;
      r.im.count = r.n;
      r.im.instanceMatrix.updateRange.offset = 0;
      r.im.instanceMatrix.updateRange.count = Math.max(16, r.n * 16);
      r.im.instanceMatrix.needsUpdate = true;
    }
  }


  /* ---------- Bauvorschau ---------- */
  var ghostPool = {}, ghostMats = {}, markPool = [], arrowPool = [], markMat, arrowGeo, arrowMat;
  function gMat(ok) {
    if (ghostMats[ok]) return ghostMats[ok];
    var m = null;
    try { m = FFModels.ghost(ok); } catch (e) { }
    if (!m) m = new T.MeshBasicMaterial({ color: ok ? 0x4ade80 : 0xf05252, transparent: true, opacity: 0.5, depthWrite: false });
    return (ghostMats[ok] = m);
  }
  function initGhost() {
    markMat = {
      true: new T.MeshBasicMaterial({ color: col(0x3ccf6e), transparent: true, opacity: 0.35, depthWrite: false }),
      false: new T.MeshBasicMaterial({ color: col(0xf04848), transparent: true, opacity: 0.4, depthWrite: false })
    };
    var s = new T.Shape();
    s.moveTo(0.17, 0); s.lineTo(-0.11, 0.15); s.lineTo(-0.04, 0); s.lineTo(-0.11, -0.15); s.lineTo(0.17, 0);
    arrowGeo = new T.ShapeGeometry(s);
    arrowGeo.rotateX(-PI / 2);
    arrowMat = { out: new T.MeshBasicMaterial({ color: col(0xffb020), depthWrite: false, transparent: true, opacity: 0.95 }), in: new T.MeshBasicMaterial({ color: col(0x3fa9ff), depthWrite: false, transparent: true, opacity: 0.95 }) };
  }
  function makeGhost(type, shape, mask) {
    var o = null;
    try {
      if (isBelt(type)) o = FFModels.belt(+type.charAt(4) || 1, shape || 'S');
      else if (type === 'pipe') o = FFModels.pipe ? FFModels.pipe(mask || 0) : { g: fallbackPipe(mask || 0) };
      else o = FFModels.make(type);
    } catch (e) { }
    if (!o && type === 'pipe') o = { g: fallbackPipe(mask || 0) };
    var g = o && o.g ? o.g : fallbackModel({ type: type }).g, meshes = [];
    g.traverse(function (c) { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; c.renderOrder = 5; meshes.push(c); } });
    ghostRoot.add(g);
    return { g: g, meshes: meshes, ok: null };
  }
  function portsOf(type, fp, r) {
    var B = BUILD(type), out = [];
    if (!B) return out;
    var lst = [], i;
    for (i = 0; i < (B.ins || []).length; i++) lst.push([B.ins[i], 'in']);
    for (i = 0; i < (B.outs || []).length; i++) lst.push([B.outs[i], 'out']);
    var cx = fp.x + fp.w / 2, cz = fp.y + fp.h / 2;
    for (i = 0; i < lst.length; i++) {
      var p = lst[i][0], vx = p[0] + 0.5 - B.len / 2, vz = p[1] + 0.5 - B.wid / 2;
      for (var k = 0; k < r; k++) { var t = vx; vx = -vz; vz = t; }
      out.push({ x: cx + vx, z: cz + vz, d: (p[2] + r) % 4, kind: lst[i][1] });
    }
    return out;
  }
  function arrow(ai) { var a = arrowPool[ai]; if (!a) { a = arrowPool[ai] = new T.Mesh(arrowGeo, arrowMat.out); a.renderOrder = 6; ghostRoot.add(a); } a.visible = true; return a; }
  R.setGhost = function (arr) {
    if (!arr || !arr.length) { R.clearGhost(); return; }
    var used = {}, mi = 0, ai = 0, key, k;
    for (var i = 0; i < arr.length; i++) {
      var q = arr[i], ok = !!q.ok, r = q.r | 0;
      key = isBelt(q.type) ? q.type + (q.shape || 'S') : q.type === 'pipe' ? 'pipe' + ((q.mask | 0) & 15) : q.type;
      var pool = ghostPool[key] || (ghostPool[key] = []);
      k = used[key] || 0; used[key] = k + 1;
      var gh = pool[k] || (pool[k] = makeGhost(q.type, q.shape, (q.mask | 0) & 15));
      if (gh.ok !== ok) { var mt = gMat(ok); for (var j = 0; j < gh.meshes.length; j++) gh.meshes[j].material = mt; gh.ok = ok; }
      var fp = footprint(q.type, q.x, q.y, r);
      gh.g.visible = true;
      gh.g.position.set(fp.x + fp.w / 2, 0.02, fp.y + fp.h / 2);
      gh.g.rotation.y = -r * PI / 2;
      var mk = markPool[mi] || (markPool[mi] = mkMark());
      mi++;
      mk.visible = true; mk.material = markMat[ok];
      mk.position.set(fp.x + fp.w / 2, 0.015, fp.y + fp.h / 2); mk.scale.set(fp.w - 0.06, fp.h - 0.06, 1);
      var ps = portsOf(q.type, fp, r);
      if (isBelt(q.type)) ps = [{ x: fp.x + 0.5, z: fp.y + 0.5, d: r, kind: 'out' }];
      for (j = 0; j < ps.length; j++) {
        var p = ps[j], a = arrow(ai++), dd = p.kind === 'out' ? p.d : (p.d + 2) % 4, off = isBelt(q.type) ? 0.62 : 0.72;
        a.material = arrowMat[p.kind];
        a.position.set(p.x + DIR[p.d][0] * off, 0.05, p.z + DIR[p.d][1] * off);
        a.rotation.y = -dd * PI / 2;
      }
    }
    for (key in ghostPool) for (k = used[key] || 0; k < ghostPool[key].length; k++) ghostPool[key][k].g.visible = false;
    for (; mi < markPool.length; mi++) markPool[mi].visible = false;
    for (; ai < arrowPool.length; ai++) arrowPool[ai].visible = false;
  };
  function mkMark() { var m = new T.Mesh(new T.PlaneGeometry(1, 1), markMat[true]); m.rotation.x = -PI / 2; m.renderOrder = 4; ghostRoot.add(m); return m; }
  R.clearGhost = function () {
    for (var key in ghostPool) ghostPool[key].forEach(function (g) { g.g.visible = false; });
    markPool.forEach(function (m) { m.visible = false; });
    arrowPool.forEach(function (m) { m.visible = false; });
  };

  /* ---------- Auswahl und Reichweite ---------- */
  var hl = { id: null }, rng_ = { r: null }, ringGeo = {};
  function initMarks() {
    hl.box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }));
    hl.box.renderOrder = 8;
    hl.fill = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: col(0xffd166), transparent: true, opacity: 0.3, depthWrite: false }));
    hl.fill.rotation.x = -PI / 2; hl.fill.renderOrder = 3;
    hl.box.visible = hl.fill.visible = false;
    fxRoot.add(hl.box, hl.fill);
    rng_.disc = new T.Mesh(new T.CircleGeometry(1, 72), new T.MeshBasicMaterial({ color: col(0x7fd3ff), transparent: true, opacity: 0.12, depthWrite: false }));
    rng_.ring = new T.Mesh(new T.RingGeometry(0.9, 1, 72), new T.MeshBasicMaterial({ color: col(0x7fd3ff), transparent: true, opacity: 0.75, depthWrite: false }));
    [rng_.disc, rng_.ring].forEach(function (m) { m.rotation.x = -PI / 2; m.visible = false; m.renderOrder = 3; fxRoot.add(m); });
  }
  var BOX = new T.Box3(), BOX2 = new T.Box3();
  function placeHl() {
    var rec = recs[hl.id];
    if (!rec || !world.blds[hl.id]) { hl.box.visible = hl.fill.visible = false; return; }
    var b = rec.b;
    if (rec.g) {
      BOX.setFromObject(rec.g);
      var ip = rec.inst && instProto[b.type];
      if (ip && !ip.lbox.isEmpty()) { rec.g.updateMatrix(); BOX2.copy(ip.lbox).applyMatrix4(rec.g.matrix); BOX.union(BOX2); }
    } else BOX.set(V.set(b.x, 0, b.y), V2.set(b.x + b.w, 0.35, b.y + b.h));
    BOX.expandByScalar(0.06);
    BOX.getSize(V); BOX.getCenter(V2);
    hl.box.scale.copy(V); hl.box.position.copy(V2);
    hl.fill.scale.set(b.w, b.h, 1); hl.fill.position.set(b.x + b.w / 2, 0.012, b.y + b.h / 2);
    hl.box.visible = hl.fill.visible = true;
  }
  R.highlight = function (id) {
    hl.id = id == null ? null : id;
    if (hl.id == null || !world) { if (hl.box) hl.box.visible = hl.fill.visible = false; return; }
    placeHl();
  };
  R.showRange = function (x, y, radius) {
    if (!rng_.ring) return;
    if (x == null || radius == null) { rng_.ring.visible = rng_.disc.visible = false; return; }
    if (rng_.r !== radius) {
      var g = ringGeo[radius] || (ringGeo[radius] = new T.RingGeometry(radius - 0.12, radius, 96));
      rng_.ring.geometry = g; rng_.r = radius;
    }
    rng_.disc.scale.set(radius, radius, 1);
    rng_.ring.position.set(x, 0.03, y); rng_.disc.position.set(x, 0.025, y);
    rng_.ring.visible = rng_.disc.visible = true;
  };

  /* ---------- Partikel ---------- */
  var PMAX = 800, pIm, pCount = 0, pPos, pVel, pLife, pMax, pSize, pGrav, pDrag, pKind, flashes = [], sellT = {}, now = 0;
  var DUM = new T.Object3D(), PC = new T.Color();
  function initFx() {
    var geo = new T.BoxGeometry(1, 1, 1);
    // r128 setzt bei instanceColor auch USE_COLOR: ohne weiße Vertexfarben wären die Partikel schwarz
    geo.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    pIm = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0xffffff }), PMAX);
    for (var i = 0; i < PMAX; i++) pIm.setColorAt(i, PC.set(0xffffff));
    pIm.frustumCulled = false; pIm.count = 0; pIm.instanceMatrix.setUsage(T.DynamicDrawUsage);
    fxRoot.add(pIm);
    pPos = new Float32Array(PMAX * 3); pVel = new Float32Array(PMAX * 3);
    pLife = new Float32Array(PMAX); pMax = new Float32Array(PMAX); pSize = new Float32Array(PMAX);
    pGrav = new Float32Array(PMAX); pDrag = new Float32Array(PMAX); pKind = new Uint8Array(PMAX);
    for (i = 0; i < 3; i++) {
      var g = new T.Group();
      var ring = new T.Mesh(new T.RingGeometry(2.3, 3, 48), new T.MeshBasicMaterial({ color: col(0xff3030), transparent: true, depthWrite: false }));
      var disc = new T.Mesh(new T.CircleGeometry(2.3, 48), new T.MeshBasicMaterial({ color: col(0xff3030), transparent: true, depthWrite: false }));
      ring.rotation.x = disc.rotation.x = -PI / 2; ring.renderOrder = disc.renderOrder = 7;
      g.add(ring, disc); g.visible = false; fxRoot.add(g);
      flashes.push({ m: g, ring: ring, disc: disc, t: 9 });
    }
  }
  function spawn(kind, x, y, z, vx, vy, vz, life, size, color, grav, drag) {
    if (pCount >= PMAX) return;
    var i = pCount++, o = i * 3;
    pPos[o] = x; pPos[o + 1] = y; pPos[o + 2] = z; pVel[o] = vx; pVel[o + 1] = vy; pVel[o + 2] = vz;
    pLife[i] = life; pMax[i] = life; pSize[i] = size; pGrav[i] = grav; pDrag[i] = drag; pKind[i] = kind;
    PC.set(color).convertSRGBToLinear();
    pIm.instanceColor.setXYZ(i, PC.r, PC.g, PC.b);
    pIm.instanceColor.needsUpdate = true;
  }
  function kill(i) {
    var j = --pCount;
    if (i === j) return;
    var a = i * 3, b = j * 3, ic = pIm.instanceColor.array;
    for (var k = 0; k < 3; k++) { pPos[a + k] = pPos[b + k]; pVel[a + k] = pVel[b + k]; ic[a + k] = ic[b + k]; }
    pLife[i] = pLife[j]; pMax[i] = pMax[j]; pSize[i] = pSize[j]; pGrav[i] = pGrav[j]; pDrag[i] = pDrag[j]; pKind[i] = pKind[j];
    pIm.instanceColor.needsUpdate = true;
  }
  function updFx(dt) {
    for (var i = 0; i < pCount; i++) {
      pLife[i] -= dt;
      if (pLife[i] <= 0) { kill(i); i--; continue; }
      var o = i * 3, dr = Math.max(0, 1 - pDrag[i] * dt);
      pVel[o + 1] -= pGrav[i] * dt;
      pVel[o] *= dr; pVel[o + 1] *= dr; pVel[o + 2] *= dr;
      pPos[o] += pVel[o] * dt; pPos[o + 1] += pVel[o + 1] * dt; pPos[o + 2] += pVel[o + 2] * dt;
      if (pPos[o + 1] < 0.03) { pPos[o + 1] = 0.03; pVel[o + 1] *= -0.3; pVel[o] *= 0.6; pVel[o + 2] *= 0.6; }
      var f = pLife[i] / pMax[i], age = pMax[i] - pLife[i], s = pSize[i];
      if (pKind[i] === 0) s *= (0.6 + age * 1.4) * Math.min(1, f * 2);
      else s *= Math.min(1, f * 3);
      DUM.position.set(pPos[o], pPos[o + 1], pPos[o + 2]);
      DUM.rotation.set(age * (3 + (i % 5)), age * (2 + (i % 3)), 0);
      if (pKind[i] === 3) DUM.scale.set(s, s * 0.15, s * 0.7);
      else DUM.scale.set(s, s, s);
      DUM.updateMatrix();
      pIm.setMatrixAt(i, DUM.matrix);
    }
    pIm.count = pCount;
    pIm.instanceMatrix.needsUpdate = true;
    for (var k = 0; k < flashes.length; k++) {
      var fl = flashes[k];
      if (fl.t > 1.8) { fl.m.visible = false; continue; }
      fl.t += dt;
      var a = (0.5 + 0.5 * Math.cos(fl.t * PI * 2 * 2.5)) * (1 - fl.t / 1.8);
      fl.ring.material.opacity = 0.8 * a; fl.disc.material.opacity = 0.25 * a;
    }
  }
  var CONF = ['#ff5a5f', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c'];
  R.fx = function (kind, x, y, area) {
    if (!pIm || (area && area !== R.area)) return;
    if (x == null) { x = cam.x; y = cam.z; }
    var r = Math.random, i;
    if (kind === 'place') {
      for (i = 0; i < 22; i++) { var an = r() * PI * 2, rr = 0.4 + r() * 1.1; spawn(0, x + Math.cos(an) * rr, 0.1 + r() * 0.3, y + Math.sin(an) * rr, Math.cos(an) * (0.6 + r()), 0.3 + r() * 0.6, Math.sin(an) * (0.6 + r()), 0.7 + r() * 0.5, 0.18 + r() * 0.14, r() < 0.5 ? '#d8cbb0' : '#b8a888', -0.3, 2.2); }
    } else if (kind === 'remove') {
      for (i = 0; i < 26; i++) { an = r() * PI * 2; var sp = 2 + r() * 3.5; spawn(1, x, 0.4 + r() * 0.5, y, Math.cos(an) * sp, 2 + r() * 3.5, Math.sin(an) * sp, 0.5 + r() * 0.5, 0.07 + r() * 0.05, r() < 0.5 ? '#ffb347' : '#fff1a8', 9, 0.8); }
      for (i = 0; i < 8; i++) { an = r() * PI * 2; spawn(0, x + Math.cos(an) * 0.5, 0.2, y + Math.sin(an) * 0.5, Math.cos(an) * 0.8, 0.5, Math.sin(an) * 0.8, 0.8, 0.22, '#8f877c', -0.2, 2); }
    } else if (kind === 'sell') {
      var key = Math.round(x * 2) + ',' + Math.round(y * 2);
      if (sellT[key] && now - sellT[key] < 0.5) return;
      sellT[key] = now;
      for (i = 0; i < 5; i++) spawn(2, x + (r() - 0.5) * 0.8, 1.2, y + (r() - 0.5) * 0.8, (r() - 0.5) * 1.2, 2.5 + r() * 1.5, (r() - 0.5) * 1.2, 0.8 + r() * 0.3, 0.13, '#ffcf3a', 4.5, 0.5);
      for (i = 0; i < 4; i++) spawn(2, x + (r() - 0.5), 1.4 + r() * 0.6, y + (r() - 0.5), 0, 0.8, 0, 0.5 + r() * 0.3, 0.06, '#ffffff', 0, 1);
    } else if (kind === 'milestone') {
      for (i = 0; i < 180; i++) { an = r() * PI * 2; sp = 1 + r() * 4; spawn(3, x + (r() - 0.5) * 2, 2 + r() * 2, y + (r() - 0.5) * 2, Math.cos(an) * sp, 5 + r() * 5, Math.sin(an) * sp, 2.6 + r() * 1.4, 0.2 + r() * 0.08, CONF[i % CONF.length], 5, 1.6); }
    } else if (kind === 'order') {
      // Auftrag erfüllt: Münzen und Scheine regnen, ein paar Funken
      for (i = 0; i < 34; i++) { an = r() * PI * 2; sp = 0.4 + r() * 1.4; spawn(3, x + (r() - 0.5) * 2.2, 2.6 + r() * 1.8, y + (r() - 0.5) * 2.2, Math.cos(an) * sp, 1 + r() * 2.5, Math.sin(an) * sp, 1.6 + r() * 0.8, 0.17 + r() * 0.05, r() < 0.7 ? '#ffcf3a' : '#f0a81c', 7, 0.8); }
      for (i = 0; i < 18; i++) { an = r() * PI * 2; sp = 0.6 + r() * 1.2; spawn(3, x + (r() - 0.5) * 2.6, 3 + r() * 1.5, y + (r() - 0.5) * 2.6, Math.cos(an) * sp, 0.5 + r(), Math.sin(an) * sp, 2.2 + r() * 0.8, 0.3 + r() * 0.06, r() < 0.5 ? '#5cb85c' : '#8fd18a', 1.6, 1.8); }
      for (i = 0; i < 10; i++) spawn(2, x + (r() - 0.5) * 1.5, 1.5 + r(), y + (r() - 0.5) * 1.5, (r() - 0.5) * 2, 2 + r() * 2, (r() - 0.5) * 2, 0.6 + r() * 0.4, 0.07, '#ffffff', 2, 1);
    } else if (kind === 'nopower') {
      var fl = flashes[0];
      for (i = 1; i < flashes.length; i++) if (flashes[i].t > fl.t) fl = flashes[i];
      fl.t = 0; fl.m.visible = true; fl.m.position.set(x, 0.04, y);
      for (i = 0; i < 10; i++) { an = r() * PI * 2; spawn(1, x + Math.cos(an) * 2.6, 0.3, y + Math.sin(an) * 2.6, 0, 1 + r(), 0, 0.6, 0.09, '#ff4040', 0, 1); }
    }
  };
  /* Glitzern auf Erzadern in Höhlen */
  function glitter(dt) {
    if (A.kind !== 'cave' || !oreTiles.length || Math.random() > dt * 10) return;
    var i = oreTiles[(Math.random() * oreTiles.length) | 0], W = A.W, x = (i % W) + Math.random(), z = ((i / W) | 0) + Math.random();
    if (Math.abs(x - cam.x) > cam.d || Math.abs(z - cam.z) > cam.d) return;
    if (A.grid && A.grid[i]) return;
    spawn(2, x, 0.15 + Math.random() * 0.3, z, 0, 0.25, 0, 0.6 + Math.random() * 0.5, 0.06, Math.random() < 0.5 ? '#ffffff' : ORECOL[A.ore[i]] === '#2c2a2e' ? '#a9b4ff' : '#fff4c2', 0, 0.5);
  }

  /* ---------- Kamera ---------- */
  function clampGoal() {
    goal.d = clamp(goal.d, ZMIN, ZMAX);
    if (A) { goal.x = clamp(goal.x, 0, A.W); goal.z = clamp(goal.z, 0, A.H); }
  }
  var SUNDIR = new T.Vector3(-0.42, 1, 0.3).normalize(), SR = new T.Vector3(), SU = new T.Vector3();
  SR.crossVectors(new T.Vector3(0, 1, 0), SUNDIR).normalize(); SU.crossVectors(SUNDIR, SR);
  function updCam(dt) {
    var k = 1 - Math.exp(-dt * 11);
    var dr = goal.rot - cam.rot;
    cam.x += (goal.x - cam.x) * k; cam.z += (goal.z - cam.z) * k; cam.rot += dr * k;
    cam.d = Math.exp(Math.log(cam.d) + (Math.log(goal.d) - Math.log(cam.d)) * k);
    var d = cam.d, h = Math.cos(PITCH) * d;
    camera.position.set(cam.x + Math.sin(cam.rot) * h, Math.sin(PITCH) * d, cam.z + Math.cos(cam.rot) * h);
    camera.lookAt(cam.x, 0, cam.z);
    camera.updateMatrixWorld();
    var cave = A && A.kind === 'cave';
    scene.fog.near = cave ? d * 0.9 + 6 : d * 2.6 + 70;
    scene.fog.far = cave ? d * 2.0 + 26 : d * 3.9 + 175;
    // Schatten folgt dem Ziel, auf Texel gerastert gegen Flimmern
    var ext = clamp(d * 0.95, 12, 46);
    var sc = sun.shadow.camera;
    if (Math.abs(ext - shadowExt) > ext * 0.1) { shadowExt = ext; sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); }
    var tx = cam.x - Math.sin(cam.rot) * d * 0.12, tz = cam.z - Math.cos(cam.rot) * d * 0.12;
    V.set(tx, 0, tz);
    var tex = 2 * shadowExt / shadowSize, a = Math.round(V.dot(SR) / tex) * tex, b = Math.round(V.dot(SU) / tex) * tex, c = V.dot(SUNDIR);
    V.copy(SR).multiplyScalar(a).addScaledVector(SU, b).addScaledVector(SUNDIR, c);
    sun.target.position.copy(V); sun.position.copy(V).addScaledVector(SUNDIR, 70);
    sun.target.updateMatrixWorld();
  }
  R.panBy = function (dx, dy) {
    var s = 2 * cam.d * Math.tan(FOV * PI / 360) / Math.max(1, lastH);
    var c = Math.cos(goal.rot), n = Math.sin(goal.rot), sy = s / Math.sin(PITCH);
    goal.x -= c * dx * s + n * dy * sy;
    goal.z -= -n * dx * s + c * dy * sy;
    clampGoal();
  };
  R.zoomBy = function (f) { goal.d *= f; clampGoal(); };
  R.rotateBy = function (rad) { goal.rot += rad; };
  R.focus = function (x, y) { goal.x = x; goal.z = y; clampGoal(); };
  R.getCam = function () {
    var all = {}, k;
    for (k in camMem) all[k] = { x: +camMem[k].x.toFixed(2), y: +camMem[k].z.toFixed(2), zoom: +camMem[k].d.toFixed(2), rot: +camMem[k].rot.toFixed(3) };
    var cur = { x: +goal.x.toFixed(2), y: +goal.z.toFixed(2), zoom: +goal.d.toFixed(2), rot: +goal.rot.toFixed(3) };
    if (R.area) all[R.area] = cur;
    return { x: cur.x, y: cur.y, zoom: cur.zoom, rot: cur.rot, area: R.area, all: all };
  };
  R.setCam = function (c) {
    if (!c) return;
    if (c.all) for (var k in c.all) { var q = c.all[k]; if (q && isFinite(q.x)) camMem[k] = { x: q.x, z: q.y, d: clamp(q.zoom || 28, ZMIN, ZMAX), rot: q.rot || 0 }; }
    if (c.area && c.area !== R.area) { if (isFinite(c.x)) camMem[c.area] = { x: c.x, z: c.y, d: clamp(c.zoom || 28, ZMIN, ZMAX), rot: c.rot || 0 }; return; }
    if (isFinite(c.x)) goal.x = c.x;
    if (isFinite(c.y)) goal.z = c.y;
    if (isFinite(c.zoom)) goal.d = c.zoom;
    if (isFinite(c.rot)) goal.rot = c.rot;
    clampGoal();
    cam.x = goal.x; cam.z = goal.z; cam.d = goal.d; cam.rot = goal.rot;
  };
  R.pick = function (cx, cy) {
    if (!camera) return null;
    var rc = canvas.getBoundingClientRect();
    V.set((cx - rc.left) / rc.width * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1, 0.5).unproject(camera);
    V.sub(camera.position);
    if (V.y > -1e-6) return null;
    var t = -camera.position.y / V.y, wx = camera.position.x + V.x * t, wz = camera.position.z + V.z * t;
    var x = Math.floor(wx), y = Math.floor(wz);
    return { x: x, y: y, wx: wx, wz: wz, inside: !!A && x >= 0 && y >= 0 && x < A.W && y < A.H };
  };
  R.toScreen = function (x, y, h) {
    var rc = canvas.getBoundingClientRect();
    V.set(x, h || 0, y).project(camera);
    return { sx: rc.left + (V.x + 1) / 2 * rc.width, sy: rc.top + (1 - V.y) / 2 * rc.height, vis: V.z < 1 && V.z > -1 };
  };
  R.info = function () {
    var i = renderer ? renderer.info.render : { calls: 0, triangles: 0 };
    return { calls: i.calls, tris: i.triangles, fps: Math.round(fps), blds: recList.length, items: nItems, parts: pCount, area: R.area };
  };

  /* ---------- Reisen zwischen Gebieten ---------- */
  R.travel = function (id, cb) {
    if (!world || !areaOf(id)) { if (cb) cb(); return; }
    if (trav) { trav.to = id; trav.cb = cb; return; }
    trav = { to: id, cb: cb, t: 0, sw: false, d0: goal.d, down: areaOf(id).kind === 'cave' };
  };
  function updTravel(dt) {
    if (!trav) { fadeMesh.visible = false; return; }
    trav.t += dt;
    var t = trav.t, a;
    if (t < 0.5) {
      a = t / 0.5;
      goal.d = Math.max(ZMIN, goal.d * (1 - dt * (trav.down ? 1.6 : -1.2)));
    } else {
      if (!trav.sw) {
        trav.sw = true;
        goal.d = trav.d0;
        R.setArea(trav.to);
        cam.d = clamp(goal.d * (trav.down ? 1.5 : 0.6), ZMIN, ZMAX);
        var cb = trav.cb; trav.cb = null;
        if (cb) { try { cb(); } catch (e) { console.warn(e); } }
      }
      a = Math.max(0, 1 - (t - 0.5) / 0.5);
      if (t >= 1) { trav = null; a = 0; }
    }
    fadeMesh.material.uniforms.a.value = a * a * (3 - 2 * a);
    fadeMesh.visible = a > 0.001;
  }
  /* Grafikstufe: 'low' = Pixelverhältnis 1 und kleinere Schatten-Map, 'high' = Standard */
  R.setQuality = function (q) {
    if (!renderer) return;
    var low = q === 'low';
    renderer.setPixelRatio(low ? 1 : Math.min(isTouch ? 1.5 : 2, window.devicePixelRatio || 1));
    var sz = low ? 1024 : (isTouch ? 1024 : 2048);
    if (sz !== shadowSize) {
      shadowSize = sz; sun.shadow.mapSize.set(sz, sz);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    resize();
  };
  R.traveling = function () { return !!trav; };

  /* Höhlenlampen: wenige echte Lichter an den Lampen nahe dem Ziel */
  function updLamps() {
    if (!A || A.kind !== 'cave' || !lampPos.length || frameNo % 15) return;
    var best = [];
    for (var i = 0; i < lampPos.length; i += 3) {
      var dx = lampPos[i] - cam.x, dz = lampPos[i + 2] - cam.z, d2 = dx * dx + dz * dz;
      best.push([d2, i]);
    }
    best.sort(function (a, b) { return a[0] - b[0]; });
    for (var k = 0; k < lamps.length; k++) {
      var L = lamps[k];
      if (k < best.length) { var j = best[k][1]; L.position.set(lampPos[j], lampPos[j + 1], lampPos[j + 2]); L.intensity = 1.3; }
      else L.intensity = 0;
    }
  }

  /* ---------- Frame ---------- */
  R.frame = function (dt) {
    if (!renderer) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    now += dt; frameNo++;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    var cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (cw && ch && (cw !== lastW || ch !== lastH)) resize();
    updTravel(dt);
    if (world && A) {
      updCam(dt);
      if (world.ver !== lastVer) sync();
      animate(dt);
      updVehicles(dt);
      fillItems(dt);
      glitter(dt);
      updLamps();
      if (waterTex) { waterTex.offset.x = (now * 0.03) % 1; waterTex.offset.y = Math.sin(now * 0.4) * 0.05; }
      if (riverTex) { riverTex.offset.y = -((now * 0.09) % 1); riverTex.offset.x = Math.sin(now * 0.3) * 0.015; }
      if (hl.id != null && hl.box.visible) hl.box.material.opacity = 0.65 + 0.35 * Math.sin(now * 5);
    }
    updFx(dt);
    renderer.render(scene, camera);
  };

  R.debug = function () { return { scene: scene, camera: camera, renderer: renderer, particles: pIm, rr: RX, veh: VEH }; };
  window.FFRender = R;
})();
