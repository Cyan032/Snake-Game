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
  function makeSet(parts, parent, noShadow) { return { parts: parts, cap: 0, ims: [], parent: parent, ns: noShadow }; }
  function ensureCap(set, n) {
    if (n <= set.cap) return;
    var cap = Math.max(16, set.cap);
    while (cap < n) cap *= 2;
    killSet(set);
    set.ims = set.parts.map(function (p) {
      var im = new T.InstancedMesh(p.geo, p.mat, cap);
      im.castShadow = p.cs && !set.ns; im.receiveShadow = p.rs; im.frustumCulled = false; im.count = 0;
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

  function buildTerrain() {
    terrSets.forEach(killSet); terrSets = [];
    for (var k in oreSets) oreSets[k].forEach(function (s) { if (s) killSet(s); });
    oreSets = {};
    while (terrRoot.children.length) { var c = terrRoot.children[0]; terrRoot.remove(c); disposeObj(c); }

    var cave = A.kind === 'cave', W = A.W, H = A.H, seed = (world.seed || 1) + (R.area.length * 977) + R.area.charCodeAt(R.area.length - 1);
    var M = cave ? 12 : 26;
    // Licht und Stimmung
    if (cave) {
      scene.background = new T.Color(0x0b0907);
      scene.fog.color.set(0x0b0907);
      hemi.color.set(0x56648a); hemi.groundColor.set(0x2a1d14); hemi.intensity = 0.42;
      sun.color.set(0xaab8ff); sun.intensity = 0.5;
      amb.color.set(0x4a3626); amb.intensity = 0.35;
    } else {
      scene.background = skyTex();
      scene.fog.color.set(0xcfe2ea);
      hemi.color.set(0xdcefff); hemi.groundColor.set(0x7d6b4a); hemi.intensity = 0.62;
      sun.color.set(0xfff0d8); sun.intensity = 1.0;
      amb.color.set(0xffffff); amb.intensity = 0.12;
    }
    lamps.forEach(function (L) { L.intensity = 0; });

    // Abstand jedes festen Feldes zum nächsten freien (BFS) im erweiterten Raster
    var GW = W + 2 * M, GH = H + 2 * M, N = GW * GH;
    var tt = new Uint8Array(N), dist = new Uint16Array(N), q = new Int32Array(N), qh = 0, qt = 0;
    for (var gy = 0; gy < GH; gy++) for (var gx = 0; gx < GW; gx++) {
      var x = gx - M, y = gy - M, gi = gy * GW + gx;
      var t = (x < 0 || y < 0 || x >= W || y >= H) ? 4 : A.terr[y * W + x];
      tt[gi] = t;
      if (solidT(t)) dist[gi] = 999; else { dist[gi] = 0; q[qt++] = gi; }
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
    var th = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      if (!solidT(tt[i])) continue;
      var dd = Math.min(dist[i], 40), hn = hash(i % GW, (i / GW) | 0, seed);
      if (cave) th[i] = 2.3 + Math.min(dd - 1, 3) * 0.55 + hn * 0.9;
      else if (tt[i] === 3) th[i] = 0.7 + Math.min(dd - 1, 3) * 0.4 + hn * 0.6;
      else th[i] = 0.8 + Math.min(dd, 6) * 0.55 + hn * 1.0 + (dd > 6 ? Math.min(dd - 6, 20) * 0.4 : 0);
    }
    terrRoot.add(wallMesh(GW, GH, M, tt, th, dist, cave, seed));
    terrRoot.add(groundMesh(cave, seed, tt, GW, M));
    var wm = waterMesh();
    if (wm) terrRoot.add(wm);
    // Grund unter allem (falls der Blick über den Rand geht)
    var base = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.MeshBasicMaterial({ color: cave ? 0x0b0907 : 0x6f8f5a }));
    base.material.color.convertSRGBToLinear();
    base.rotation.x = -PI / 2; base.position.set(W / 2, -0.4, H / 2); base.userData.own = true;
    terrRoot.add(base);
    // Raster
    var gm = new T.Mesh(new T.PlaneGeometry(W, H), gridMat || (gridMat = makeGridMat()));
    gm.rotation.x = -PI / 2; gm.position.set(W / 2, 0.006, H / 2); gm.renderOrder = 1; gm.userData.ownGeo = true;
    gridMat.color.set(cave ? 0xffffff : 0x0c1a08);
    applyGrid();
    terrRoot.add(gm);

    buildDeco(GW, GH, M, tt, th, dist, cave, seed);
    oreTiles = [];
    for (var j = 0; j < W * H; j++) if (A.ore[j] && !solidT(A.terr[j])) oreTiles.push(j);
    updOre();
  }

  function skyTex() {
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#7fb6e6'); g.addColorStop(0.6, '#bcd9ec'); g.addColorStop(1, '#e4eee6');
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
    gridMat.opacity = gridOn ? (cave ? 0.2 : 0.3) : (cave ? 0.045 : 0.09);
  }
  R.grid = function (on) { gridOn = !!on; applyGrid(); };

  var ORECOL = [null, '#9a5236', '#3f9c84', '#2c2a2e', '#d9cfb0'];
  function groundMesh(cave, seed, tt, GW, M) {
    var W = A.W, H = A.H, NP = W > 64 ? 2048 : 1024, S = NP / W, r = rng(seed);
    var c = document.createElement('canvas'); c.width = NP; c.height = Math.round(S * H);
    var x = c.getContext('2d');
    x.fillStyle = cave ? '#4f453c' : '#6aa84c'; x.fillRect(0, 0, c.width, c.height);
    var i, n;
    // große Flecken
    for (i = 0; i < W * H / 14; i++) {
      var px = r() * c.width, py = r() * c.height, rr = (0.8 + r() * 3) * S;
      var g = x.createRadialGradient(px, py, 0, px, py, rr), lt = r() < 0.5;
      var cc = cave ? (lt ? '110,98,86' : '40,33,28') : (lt ? '150,200,95' : '60,120,50');
      g.addColorStop(0, 'rgba(' + cc + ',0.22)'); g.addColorStop(1, 'rgba(' + cc + ',0)');
      x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    // Felder je Gelände
    for (var y = 0; y < H; y++) for (var xx = 0; xx < W; xx++) {
      var t = A.terr[y * W + xx], X0 = xx * S, Y0 = y * S;
      if (t === 1) {
        x.fillStyle = '#8b5a35'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
        for (n = 0; n < 4; n++) {
          x.fillStyle = '#6a4127'; x.fillRect(X0, Y0 + (n + 0.55) * S / 4, S + 0.6, S * 0.09);
          x.fillStyle = '#a06c44'; x.fillRect(X0, Y0 + (n + 0.25) * S / 4, S + 0.6, S * 0.06);
        }
      } else if (t === 2) {
        x.fillStyle = '#2d5f6e'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
      } else if (t === 3 || t === 4) {
        x.fillStyle = cave ? '#2e2620' : '#5d6b4a'; x.fillRect(X0, Y0, S + 0.6, S + 0.6);
      }
    }
    // Ufer und Schatten an Wänden
    for (y = 0; y < H; y++) for (xx = 0; xx < W; xx++) {
      t = A.terr[y * W + xx];
      if (t === 2 || solidT(t)) continue;
      for (var d = 0; d < 4; d++) {
        var nx = xx + DIR[d][0], ny = y + DIR[d][1];
        var nt = (nx < 0 || ny < 0 || nx >= W || ny >= H) ? 4 : A.terr[ny * W + nx];
        var ex = xx * S, ey = y * S, sw = S * 0.32;
        var rx = d === 0 ? ex + S - sw : ex, ry = d === 1 ? ey + S - sw : ey, rw = d & 1 ? S : sw, rh = d & 1 ? sw : S;
        if (nt === 2) { x.fillStyle = 'rgba(214,196,140,0.85)'; x.fillRect(rx, ry, rw, rh); }
        else if (solidT(nt)) { x.fillStyle = cave ? 'rgba(10,6,4,0.45)' : 'rgba(30,40,20,0.28)'; x.fillRect(rx, ry, rw, rh); }
      }
    }
    // Erz: weiche Tönung + Kiesel
    var o = document.createElement('canvas'); o.width = W; o.height = H;
    var ox = o.getContext('2d'), id = ox.createImageData(W, H), hasOre = false;
    for (i = 0; i < W * H; i++) {
      var k = A.ore[i];
      if (!k) continue;
      hasOre = true;
      var cl = new T.Color(ORECOL[k]);
      id.data[i * 4] = cl.r * 255; id.data[i * 4 + 1] = cl.g * 255; id.data[i * 4 + 2] = cl.b * 255; id.data[i * 4 + 3] = 170 + hash(i, 7, seed) * 60;
    }
    if (hasOre) {
      ox.putImageData(id, 0, 0);
      x.imageSmoothingEnabled = true;
      x.drawImage(o, 0, 0, c.width, c.height);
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
    // feines Rauschen
    for (i = 0; i < W * H * 3; i++) {
      x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
      x.fillRect(r() * c.width, r() * c.height, 2 + r() * 3, 2 + r() * 3);
    }
    var tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    var m = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ map: tex }));
    m.rotation.x = -PI / 2; m.position.set(W / 2, 0, H / 2);
    m.receiveShadow = true; m.userData.own = true;
    return m;
  }

  /* Felsen / Wände / Berge als Säulen mit zerklüfteter Oberseite (eine Geometrie) */
  function wallMesh(GW, GH, M, tt, th, dist, cave, seed) {
    var CW = GW + 1, ch = new Float32Array(CW * (GH + 1));
    for (var cy = 0; cy <= GH; cy++) for (var cx = 0; cx <= GW; cx++) {
      var s = 0, n = 0;
      for (var k = 0; k < 4; k++) {
        var tx = cx - (k & 1), ty = cy - (k >> 1);
        if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) continue;
        var ti = ty * GW + tx;
        if (solidT(tt[ti])) { s += th[ti]; n++; }
      }
      ch[cy * CW + cx] = n ? s / n : 0;
    }
    var pos = [], colr = [], C = new T.Color(), C2 = new T.Color();
    function v(x, y, z, c) { pos.push(x - M, y, z - M); colr.push(c.r, c.g, c.b); }
    function quad(a, b, c, d, ca, cb, cc, cd) { v(a[0], a[1], a[2], ca); v(b[0], b[1], b[2], cb); v(c[0], c[1], c[2], cc); v(a[0], a[1], a[2], ca); v(c[0], c[1], c[2], cc); v(d[0], d[1], d[2], cd); }
    function topCol(i, h, out) {
      var hn = hash(i, 3, seed) * 0.12 - 0.06;
      if (cave) out.set(0x3a302a);
      else if (tt[i] === 3) out.set(0x8a8580);
      else if (dist[i] <= 6) out.set(h > 5 ? 0x6f7560 : 0x4f7a3c);
      else out.set(h > 7 ? 0x9a978f : 0x7a8068);
      out.offsetHSL(0, 0, hn);
      return out.convertSRGBToLinear();
    }
    var sideA = col(cave ? 0x5b4c40 : 0x8d877c), sideB = col(cave ? 0x2b221c : 0x5f5a52);
    for (var gy = 0; gy < GH; gy++) for (var gx = 0; gx < GW; gx++) {
      var i = gy * GW + gx;
      if (!solidT(tt[i])) continue;
      var h00 = ch[gy * CW + gx], h10 = ch[gy * CW + gx + 1], h01 = ch[(gy + 1) * CW + gx], h11 = ch[(gy + 1) * CW + gx + 1];
      topCol(i, th[i], C);
      quad([gx, h00, gy], [gx, h01, gy + 1], [gx + 1, h11, gy + 1], [gx + 1, h10, gy], C, C, C, C);
      for (var d = 0; d < 4; d++) {
        var nx = gx + DIR[d][0], ny = gy + DIR[d][1];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        if (solidT(tt[ny * GW + nx])) continue;
        C2.copy(sideA).multiplyScalar(0.85 + hash(i, d, seed) * 0.3);
        if (d === 0) quad([gx + 1, 0, gy + 1], [gx + 1, 0, gy], [gx + 1, h10, gy], [gx + 1, h11, gy + 1], sideB, sideB, C2, C2);
        else if (d === 2) quad([gx, 0, gy], [gx, 0, gy + 1], [gx, h01, gy + 1], [gx, h00, gy], sideB, sideB, C2, C2);
        else if (d === 1) quad([gx, 0, gy + 1], [gx + 1, 0, gy + 1], [gx + 1, h11, gy + 1], [gx, h01, gy + 1], sideB, sideB, C2, C2);
        else quad([gx + 1, 0, gy], [gx, 0, gy], [gx, h00, gy], [gx + 1, h10, gy], sideB, sideB, C2, C2);
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true }));
    m.castShadow = true; m.receiveShadow = true; m.userData.own = true;
    return m;
  }

  function waterMesh() {
    var W = A.W, H = A.H, pos = [], uv = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (A.terr[y * W + x] !== 2) continue;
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

  function decoSet(kind, v, tr) {
    if (!tr.length || !window.FFModels || !FFModels.deco) return;
    var p = getProto(decoProto, kind + v, function () { return FFModels.deco(kind); });
    if (!p) return;
    var s = makeSet(p, terrRoot, kind === 'grass' || kind === 'reed' || kind === 'crystal' || kind === 'lamp');
    fillSet(s, tr);
    terrSets.push(s);
  }

  function buildDeco(GW, GH, M, tt, th, dist, cave, seed) {
    var r = rng(seed * 7 + 3), W = A.W, H = A.H, V3 = 3;
    var bag = {};
    function put(kind, x, y, z, a, s) { var k = kind + '|' + ((r() * (kind === 'tree' ? V3 : 2)) | 0); (bag[k] || (bag[k] = [])).push(x, y, z, a, s); }
    function topH(gx, gy) { return th[gy * GW + gx]; }
    lampPos = [];
    for (var gy = 0; gy < GH; gy++) for (var gx = 0; gx < GW; gx++) {
      var i = gy * GW + gx, t = tt[i], x = gx - M + 0.5, z = gy - M + 0.5;
      if (cave) {
        if (!solidT(t)) continue;
        if (dist[i] === 1) {
          // Fuß der Klippe: Richtung zum Boden suchen
          var fd = -1;
          for (var d = 0; d < 4; d++) { var nx = gx + DIR[d][0], ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && !solidT(tt[ny * GW + nx])) { fd = d; break; } }
          var u = r();
          if (u < 0.13 && fd >= 0) put('stalagmite', x + DIR[fd][0] * 0.3, 0, z + DIR[fd][1] * 0.3, r() * 6.3, 0.7 + r() * 0.6);
          else if (u < 0.19 && fd >= 0) put('crystal', x + DIR[fd][0] * 0.3, 0, z + DIR[fd][1] * 0.3, r() * 6.3, 0.8 + r() * 0.5);
          if (hash(gx, gy, seed + 11) < 0.11) { put('lamp', x, topH(gx, gy) - 0.05, z, -fd * PI / 2, 1); lampPos.push(x + (fd >= 0 ? DIR[fd][0] * 0.6 : 0), topH(gx, gy) + 0.6, z + (fd >= 0 ? DIR[fd][1] * 0.6 : 0)); }
          else if (r() < 0.1) put('crystal', x, topH(gx, gy) - 0.05, z, r() * 6.3, 1 + r() * 0.6);
        } else if (dist[i] < 5 && r() < 0.025) put('cavewall', x, topH(gx, gy) - 0.05, z, r() * 6.3, 0.8 + r() * 0.8);
      } else {
        if (t === 2) {
          var shore = false;
          for (d = 0; d < 4; d++) { nx = gx + DIR[d][0]; ny = gy + DIR[d][1]; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && tt[ny * GW + nx] !== 2) shore = true; }
          if (shore && r() < 0.35) put('reed', x + (r() - 0.5) * 0.6, 0.02, z + (r() - 0.5) * 0.6, r() * 6.3, 0.8 + r() * 0.5);
          continue;
        }
        if (!solidT(t)) continue;
        var h = topH(gx, gy), dd = dist[i];
        if (t === 3) { if (r() < 0.15) put('rock', x, h - 0.05, z, r() * 6.3, 0.6 + r() * 0.5); continue; }
        if (dd <= 6 && r() < (dd <= 2 ? 0.55 : 0.4)) put('tree', x + (r() - 0.5) * 0.5, h - 0.05, z + (r() - 0.5) * 0.5, r() * 6.3, 0.8 + r() * 0.7);
        else if (dd <= 3 && r() < 0.3) put('bush', x + (r() - 0.5) * 0.5, h - 0.03, z + (r() - 0.5) * 0.5, r() * 6.3, 0.8 + r() * 0.6);
        else if (dd > 6 && dd < 12 && r() < 0.06) put('rock', x, h - 0.1, z, r() * 6.3, 0.8 + r() * 0.8);
        if (dd <= 4 && r() < 0.35) put('grass', x + (r() - 0.5) * 0.8, h - 0.02, z + (r() - 0.5) * 0.8, r() * 6.3, 0.8 + r() * 0.6);
      }
    }
    for (var key in bag) { var kp = key.split('|'); decoSet(kp[0], kp[1], bag[key]); }
  }
  var lampPos = [];

  /* Erz-Deko: Instanzen je Sorte und Variante, nicht unter Gebäuden */
  function updOre() {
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
  function removeRec(id) {
    var rec = recs[id];
    if (rec && rec.g) bldRoot.remove(rec.g);
    delete recs[id];
  }
  function clearBuildings() {
    for (var id in recs) removeRec(id);
    recList = [];
    for (var k in beltProto) if (beltProto[k] && beltProto[k].set) beltProto[k].set.ims.forEach(function (im) { im.count = 0; });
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
      if (WRANGE[b.type]) nodes.push(b); else if (WPOW[b.type]) mach.push(b);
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
    var seen = {}, belts = {}, id;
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
      var k2 = b.type + '|' + b.r, rec = recs[b.id];
      if (rec && (rec.belt || rec.key !== k2)) { removeRec(b.id); rec = null; }
      if (!rec) {
        var mdl = makeModel(b), g = new T.Group();
        g.add(mdl.g);
        if (b.type === 'lift_top' && FFModels.caveEntrance) {
          try { var ce = FFModels.caveEntrance(); if (ce) g.add(ce.g || ce); } catch (e) { console.warn('FFRender caveEntrance', e); }
        }
        g.matrixAutoUpdate = false;
        rec = recs[b.id] = { id: b.id, key: k2, g: g, anim: typeof mdl.anim === 'function' ? mdl.anim : null, acc: 0 };
        bldRoot.add(g);
      }
      rec.b = b;
      rec.cx = cx; rec.cz = cz; rec.rad = Math.max(b.w, b.h) * 0.75 + 1.5;
      rec.g.position.set(cx, 0, cz); rec.g.rotation.y = rot; rec.g.updateMatrix();
      recList.push(rec);
    }
    for (id in recs) if (!seen[id]) removeRec(id);
    beltUsed = {};
    for (var bk in beltProto) if (!belts[bk] && beltProto[bk]) beltProto[bk].set.ims.forEach(function (im) { im.count = 0; });
    for (bk in belts) { var bp = getBelt(belts[bk].tier, belts[bk].shape); fillSet(bp.set, belts[bk].tr); beltUsed[bk] = bp; }
    updOre();
    buildWires(list);
    if (hl.id != null) placeHl();
  }

  var ST = { on: false, sat: 1, prog: 0, recipe: null, outItem: null, open: true };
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
      if (b.type === 'lift_top' && b.link && world.areas && world.areas[b.link]) ST.open = world.areas[b.link].open !== false;
      try { rec.anim(rec.acc, ST); } catch (e) { console.warn('FFRender anim', b.type, e); rec.anim = null; }
      rec.acc = 0;
    }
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
  function clearItems() { for (var k in itemRecs) { itemRecs[k].n = 0; itemRecs[k].im.count = 0; } }
  var nItems = 0;
  function itemCb(id, x, y, z, a) {
    var r = itemRecs[id] || itemRec(id);
    if (r.n >= r.cap) growItem(r, r.n + 1);
    var e = r.im.instanceMatrix.array, o = r.n * 16, c = Math.cos(a || 0), s = Math.sin(a || 0);
    e[o] = c; e[o + 1] = 0; e[o + 2] = -s; e[o + 3] = 0;
    e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0;
    e[o + 8] = s; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0;
    e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    r.n++; nItems++;
  }
  function fillItems() {
    var k;
    for (k in itemRecs) itemRecs[k].n = 0;
    nItems = 0;
    if (window.FFSim && FFSim.forEachItem) {
      if (world.areas) FFSim.forEachItem(world, R.area, itemCb);
      else FFSim.forEachItem(world, itemCb);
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
  function makeGhost(type, shape) {
    var o = null;
    try {
      if (isBelt(type)) o = FFModels.belt(+type.charAt(4) || 1, shape || 'S');
      else o = FFModels.make(type);
    } catch (e) { }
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
      key = isBelt(q.type) ? q.type + (q.shape || 'S') : q.type;
      var pool = ghostPool[key] || (ghostPool[key] = []);
      k = used[key] || 0; used[key] = k + 1;
      var gh = pool[k] || (pool[k] = makeGhost(q.type, q.shape));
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
  var BOX = new T.Box3();
  function placeHl() {
    var rec = recs[hl.id];
    if (!rec || !world.blds[hl.id]) { hl.box.visible = hl.fill.visible = false; return; }
    var b = rec.b;
    if (rec.g) { BOX.setFromObject(rec.g); } else BOX.set(V.set(b.x, 0, b.y), V2.set(b.x + b.w, 0.35, b.y + b.h));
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
    scene.fog.near = cave ? d * 0.9 + 6 : d * 1.25 + 10;
    scene.fog.far = cave ? d * 2.0 + 26 : d * 2.8 + 70;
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
      fillItems();
      glitter(dt);
      updLamps();
      if (waterTex) { waterTex.offset.x = (now * 0.03) % 1; waterTex.offset.y = Math.sin(now * 0.4) * 0.05; }
      if (hl.id != null && hl.box.visible) hl.box.material.opacity = 0.65 + 0.35 * Math.sin(now * 5);
    }
    updFx(dt);
    renderer.render(scene, camera);
  };

  R.debug = function () { return { scene: scene, camera: camera, renderer: renderer, particles: pIm }; };
  window.FFRender = R;
})();
