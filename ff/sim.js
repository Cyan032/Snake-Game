/* Factory Flow – Simulation (reine Logik, kein DOM, kein THREE). Vertrag: ff/CONTRACT.md inkl. Nachtrag 1 und 2 */
var FFSim = (function () {
  'use strict';

  var DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var GAP = 1 / 3, EPS = 1e-9, SAVE_V = 3;
  var MID_SPEED = 12;     // Splitter/Zusammenführer: p pro Sekunde
  var FARM_TIME = 4;      // 0.25 Weizen/s
  var ST_MAX = 300, PROD_OUT = 10, PLANT_BUF = 10, LIFT_BUF = 40, LIFT_RATE = 6;
  var FUEL = { coal: 5, biofuel: 10 };
  var HQ_X = 46, HQ_Y = 46;

  // ---------- Gebiete ----------
  var AREAS = [
    { id: 'top', name: 'Oberfläche', W: 96, H: 96, kind: 'top', ore: 0, unlockMs: 0, unlockCost: 0 },
    { id: 'c_iron', name: 'Eisenhöhle', W: 64, H: 64, kind: 'cave', ore: 1, unlockMs: 0, unlockCost: 0 },
    { id: 'c_copper', name: 'Kupferhöhle', W: 64, H: 64, kind: 'cave', ore: 2, unlockMs: 1, unlockCost: 400 },
    { id: 'c_coal', name: 'Kohlehöhle', W: 64, H: 64, kind: 'cave', ore: 3, unlockMs: 2, unlockCost: 1500 },
    { id: 'c_stone', name: 'Kalksteinhöhle', W: 64, H: 64, kind: 'cave', ore: 4, unlockMs: 3, unlockCost: 3000 }
  ];
  var AREA_IDX = {};
  AREAS.forEach(function (a, i) { AREA_IDX[a.id] = i; });

  // ---------- Gebäude ----------
  var BUILD = {};
  function def(id, name, len, wid, cost, power, ins, outs, cat, desc, more) {
    var o = { id: id, name: name, len: len, wid: wid, cost: cost, power: power, ins: ins, outs: outs, cat: cat, desc: desc };
    if (more) for (var k in more) o[k] = more[k];
    BUILD[id] = o;
  }
  def('belt1', 'Laufband I', 1, 1, 1, 0, [], [], 'logistik', 'Transportiert Items mit 0,6 Feldern/s.', { speed: 0.6, tier: 1 });
  def('belt2', 'Laufband II', 1, 1, 4, 0, [], [], 'logistik', 'Transportiert Items mit 1,2 Feldern/s.', { speed: 1.2, tier: 2 });
  def('belt3', 'Laufband III', 1, 1, 12, 0, [], [], 'logistik', 'Transportiert Items mit 2,4 Feldern/s.', { speed: 2.4, tier: 3 });
  def('splitter', 'Splitter', 1, 1, 10, 0, [[0, 0, 2]], [[0, 0, 0], [0, 0, 3], [0, 0, 1]], 'logistik', 'Verteilt Items reihum auf bis zu drei Bänder.');
  def('merger', 'Zusammenführer', 1, 1, 10, 0, [[0, 0, 2], [0, 0, 3], [0, 0, 1]], [[0, 0, 0]], 'logistik', 'Führt bis zu drei Bänder reihum zusammen.');
  def('storage', 'Lager', 2, 3, 40, 0, [[0, 1, 2]], [[1, 1, 0]], 'logistik', 'Speichert bis zu 300 Stück einer Sorte und gibt sie vorn weiter.');
  def('drill', 'Großbohrer', 3, 3, 150, 4, [], [[2, 1, 0]], 'abbau', 'Fördert bis zu 1 Erz/s (anteilig nach Erzfeldern unter der Fläche).', { rate: 1 });
  def('smelter', 'Schmelze', 3, 3, 60, 4, [[0, 1, 2]], [[2, 1, 0]], 'fertigung', 'Schmilzt Erz zu Barren.');
  def('press', 'Formpresse', 3, 3, 120, 5, [[0, 1, 2]], [[2, 1, 0]], 'fertigung', 'Formt Barren zu Platten, Stangen, Draht und mehr.');
  def('assembler', 'Montagewerk', 3, 3, 300, 8, [[0, 0, 2], [0, 2, 2]], [[2, 1, 0]], 'fertigung', 'Baut aus zwei Zutaten komplexe Teile.');
  def('plant', 'Kohlekraftwerk', 3, 3, 250, -30, [[0, 1, 2]], [], 'strom', 'Liefert 30 MW. Verbrennt bei Bedarf 1 Kohle / 5 s oder 1 Bio-Brikett / 10 s.', { range: 6 });
  def('pole', 'Strommast', 1, 1, 8, 0, [], [], 'strom', 'Verteilt Strom (Reichweite 6, verbindet bis 12 Felder).', { range: 6 });
  def('hq', 'Hauptquartier', 5, 5, 0, -12, [[0, 2, 2], [2, 0, 3], [2, 4, 1], [4, 2, 0]], [], null, 'Nimmt alles an: Meilenstein-Lieferungen, Überschuss wird zu 50 % verkauft. Liefert 12 MW.', { range: 8, fixed: true });
  def('sell', 'Verkaufsterminal', 3, 3, 100, 0, [[0, 1, 2], [1, 0, 3], [1, 2, 1]], [], 'handel', 'Verkauft alles sofort zum vollen Preis.');
  def('lift_top', 'Höhleneingang', 3, 3, 0, 0, [], [[2, 1, 0]], null, 'Gibt die aus der Höhle heraufgefahrenen Items aus (Puffer 40).', { range: 6, fixed: true });
  def('lift_down', 'Aufzug', 3, 3, 0, 0, [[0, 1, 2], [1, 0, 3], [1, 2, 1], [2, 1, 0]], [], null, 'Fährt bis zu 6 Items/s an die Oberfläche.', { range: 6, fixed: true });
  def('farm', 'Farm', 3, 3, 80, 2, [], [[2, 1, 0]], 'abbau', 'Erzeugt 0,25 Weizen/s. Das Mittelfeld muss auf Ackerboden stehen.');
  def('drill1', 'Kleiner Bohrer', 1, 1, 25, 1, [], [[0, 0, 0]], 'abbau', 'Fördert bis zu 0,2 Erz/s. Muss auf einem Erzfeld stehen.', { rate: 0.2 });
  def('drill2', 'Bohrer', 2, 2, 60, 2, [], [[1, 0, 0]], 'abbau', 'Fördert bis zu 0,5 Erz/s (anteilig nach Erzfeldern unter der Fläche).', { rate: 0.5 });
  // Reihenfolge NUR hinten erweitern (Speicherstand nutzt die Indizes)
  var TYPES = ['belt1', 'belt2', 'belt3', 'splitter', 'merger', 'storage', 'drill', 'smelter', 'press', 'assembler', 'plant', 'pole', 'hq', 'sell', 'lift_top', 'lift_down', 'farm', 'drill1', 'drill2'];

  // ---------- Items ----------
  var ITEMS = {};
  var ITEM_LIST = [];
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
  ].forEach(function (a) { ITEMS[a[0]] = { id: a[0], name: a[1], color: a[2], price: a[3], shape: a[4] }; ITEM_LIST.push(a[0]); });
  var ITEM_IDX = {};
  ITEM_LIST.forEach(function (id, i) { ITEM_IDX[id] = i; });

  var ORE = [null, 'ore_iron', 'ore_copper', 'coal', 'limestone'];

  // ---------- Rezepte ----------
  var RECIPES = {};
  var RECIPE_LIST = [];
  [
    ['r_ingot_iron', 'Eisenbarren', 'smelter', [['ore_iron', 1]], ['ingot_iron', 1], 2],
    ['r_ingot_copper', 'Kupferbarren', 'smelter', [['ore_copper', 1]], ['ingot_copper', 1], 2],
    ['r_plate', 'Eisenplatte', 'press', [['ingot_iron', 3]], ['plate', 2], 6],
    ['r_rod', 'Eisenstange', 'press', [['ingot_iron', 1]], ['rod', 1], 4],
    ['r_screw', 'Schrauben', 'press', [['rod', 1]], ['screw', 4], 6],
    ['r_wire', 'Draht', 'press', [['ingot_copper', 1]], ['wire', 2], 4],
    ['r_cable', 'Kabel', 'press', [['wire', 2]], ['cable', 1], 2],
    ['r_concrete', 'Beton', 'press', [['limestone', 3]], ['concrete', 1], 4],
    ['r_rplate', 'Verstärkte Platte', 'assembler', [['plate', 6], ['screw', 12]], ['rplate', 1], 12],
    ['r_rotor', 'Rotor', 'assembler', [['rod', 5], ['screw', 25]], ['rotor', 1], 15],
    ['r_motor', 'Motor', 'assembler', [['rotor', 1], ['cable', 3]], ['motor', 1], 12],
    ['r_biofuel', 'Bio-Brikett', 'press', [['wheat', 4]], ['biofuel', 1], 4]
  ].forEach(function (a) { RECIPES[a[0]] = { id: a[0], name: a[1], machine: a[2], ins: a[3], out: a[4], time: a[5] }; RECIPE_LIST.push(a[0]); });

  // ---------- Meilensteine ----------
  var MILESTONES = [
    { name: 'Grundausstattung', desc: 'Bohrer, Schmelze und Bänder stehen bereit.', need: {}, reward: 0, unlock: ['belt1', 'drill1', 'drill2', 'smelter', 'sell', 'pole', 'r_ingot_iron', 'r_ingot_copper'] },
    { name: 'Erste Barren', desc: 'Liefere Eisenbarren ans Hauptquartier.', need: { ingot_iron: 30 }, reward: 300, unlock: ['drill', 'press', 'splitter', 'merger', 'farm', 'r_plate', 'r_rod'] },
    { name: 'Kupferzeit', desc: 'Kupferbarren, Eisenplatten und Weizen für den Ausbau.', need: { ingot_copper: 40, plate: 30, wheat: 40 }, reward: 600, unlock: ['storage', 'belt2', 'r_wire', 'r_cable', 'r_screw', 'r_biofuel'] },
    { name: 'Kraftwerk', desc: 'Material für das erste Kraftwerk.', need: { rod: 60, screw: 150, cable: 50 }, reward: 1200, unlock: ['plant', 'r_concrete'] },
    { name: 'Fundament', desc: 'Beton und Platten für größere Hallen.', need: { concrete: 120, plate: 80 }, reward: 2500, unlock: ['assembler', 'belt3', 'r_rplate'] },
    { name: 'Präzision', desc: 'Verstärkte Platten und viele Schrauben.', need: { rplate: 25, screw: 300 }, reward: 5000, unlock: ['r_rotor'] },
    { name: 'Bewegung', desc: 'Rotoren und Kabel für Motoren.', need: { rotor: 25, cable: 150 }, reward: 9000, unlock: ['r_motor'] },
    { name: 'Großserie', desc: 'Motoren in Serie – das Ziel.', need: { motor: 50, rplate: 50 }, reward: 20000, unlock: [] }
  ];

  var MACH = { smelter: 1, press: 1, assembler: 1 };
  function isBelt(t) { return t === 'belt1' || t === 'belt2' || t === 'belt3'; }
  function hasItems(t) { return isBelt(t) || t === 'splitter' || t === 'merger'; }
  function isDrill(t) { return t === 'drill' || t === 'drill1' || t === 'drill2'; }
  function isProd(t) { return isDrill(t) || t === 'farm'; }
  function isNode(t) { return t === 'pole' || t === 'plant' || t === 'hq' || t === 'lift_top' || t === 'lift_down'; }

  // ---------- Zufall ----------
  function rng(s) {
    var a = s >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(a, b) {
    var h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x632be5ab) >>> 0, 0xc2b2ae35);
    h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f);
    return (h ^ (h >>> 16)) >>> 0;
  }

  // ---------- Gelände ----------
  // Flutfüllung über begehbare Felder (terr <= maxT); liefert Markierungsfeld
  function flood(A, sx, sy, maxT) {
    var W = A.W, H = A.H, T = A.terr, seen = new Uint8Array(W * H), st = [sy * W + sx];
    if (T[st[0]] > maxT) return seen;
    seen[st[0]] = 1;
    while (st.length) {
      var i = st.pop(), x = i % W, y = (i / W) | 0;
      for (var d = 0; d < 4; d++) {
        var nx = x + DIR[d][0], ny = y + DIR[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var j = ny * W + nx;
        if (!seen[j] && T[j] <= maxT) { seen[j] = 1; st.push(j); }
      }
    }
    return seen;
  }

  // ---------- Rechtecke (Ackerflächen, Erzvorkommen) ----------
  // Zufallsmaß lo..hi (ganzzahlig)
  function ri(R, lo, hi) { return lo + ((R() * (hi - lo + 1)) | 0); }
  // Abstand (Lücke in Feldern) zwischen zwei Rechtecken nach Chebyshev
  function rgap(a, b) {
    var gx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)), gy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
    return Math.max(gx, gy);
  }
  // Rechteck oder L-Form (zweites Rechteck an einer Ecke des ersten, länger in einer Achse)
  function shapeRects(R, x, y, w, h, lp) {
    var o = [{ x: x, y: y, w: w, h: h }];
    if (R() >= lp) return o;
    var alongY = R() < 0.5, left = R() < 0.5, top = R() < 0.5, b;
    if (alongY && w >= 4) {
      var bw = ri(R, 3, w - 1), bh = h + ri(R, 3, 5);
      b = { x: left ? x : x + w - bw, y: top ? y : y + h - bh, w: bw, h: bh };
    } else if (!alongY && h >= 4) {
      var bh2 = ri(R, 3, h - 1), bw2 = w + ri(R, 3, 5);
      b = { x: left ? x : x + w - bw2, y: top ? y : y + h - bh2, w: bw2, h: bh2 };
    }
    if (b) o.push(b);
    return o;
  }
  function eachCell(rs, fn) {
    for (var q = 0; q < rs.length; q++) {
      var r = rs[q];
      for (var yy = r.y; yy < r.y + r.h; yy++) for (var xx = r.x; xx < r.x + r.w; xx++) if (fn(xx, yy) === false) return false;
    }
    return true;
  }
  function farFrom(rs, list, gap) {
    for (var q = 0; q < rs.length; q++) for (var p = 0; p < list.length; p++) if (rgap(rs[q], list[p]) < gap) return false;
    return true;
  }

  function genTop(A, R) {
    var W = A.W, H = A.H, T = A.terr, HX = HQ_X + 2.5, HY = HQ_Y + 2.5, x, y, i, k;
    var p1 = R() * 6.283, p2 = R() * 6.283, p3 = R() * 6.283;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var dx = x + 0.5 - HX, dy = y + 0.5 - HY, an = Math.atan2(dy, dx);
      var lim = 41 + 2.6 * Math.sin(3 * an + p1) + 1.7 * Math.sin(5 * an + p2) + 1.0 * Math.sin(11 * an + p3);
      T[y * W + x] = (Math.sqrt(dx * dx + dy * dy) > lim || x < 1 || y < 1 || x > W - 2 || y > H - 2) ? 4 : 0;
    }
    // Höhleneingänge, vorn zeigt Richtung HQ
    var a0 = R() * Math.PI * 2, spec = [['c_iron', 15], ['c_copper', 22], ['c_coal', 30], ['c_stone', 30]], ents = [];
    for (k = 0; k < 4; k++) {
      var ang = a0 + k * Math.PI / 2 + (R() - 0.5) * 0.5, ex = HX + Math.cos(ang) * spec[k][1], ey = HY + Math.sin(ang) * spec[k][1];
      var vx = -Math.cos(ang), vy = -Math.sin(ang);
      var r = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 0 : 2) : (vy > 0 ? 1 : 3);
      var lx = Math.round(ex - 1.5), ly = Math.round(ey - 1.5);
      ents.push({ id: spec[k][0], x: lx, y: ly, r: r, cx: lx + 1.5, cy: ly + 1.5 });
    }
    function prot(px, py) {
      var dx = px - HX, dy = py - HY;
      if (dx * dx + dy * dy < 49) return true;
      for (var q = 0; q < ents.length; q++) {
        var ex2 = px - ents[q].cx, ey2 = py - ents[q].cy;
        if (ex2 * ex2 + ey2 * ey2 < 36) return true;
      }
      return false;
    }
    function blob(val, cx, cy, rad) {
      for (var yy = Math.floor(cy - rad - 1); yy <= cy + rad + 1; yy++) for (var xx = Math.floor(cx - rad - 1); xx <= cx + rad + 1; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        var j = yy * W + xx;
        if (T[j] !== 0 || prot(xx + 0.5, yy + 0.5)) continue;
        var ddx = xx + 0.5 - cx, ddy = yy + 0.5 - cy;
        if (Math.sqrt(ddx * ddx + ddy * ddy) <= rad + (R() - 0.5) * 1.2) T[j] = val;
      }
    }
    function polar(ang2, d) { return [HX + Math.cos(ang2) * d, HY + Math.sin(ang2) * d]; }
    var kl = (R() * 4) | 0, pt;
    // See und Felsgruppen
    pt = polar(a0 + Math.PI / 4 + kl * Math.PI / 2, 17 + R() * 5);
    blob(2, pt[0], pt[1], 4.2 + R() * 1.5);
    for (k = 0; k < 10; k++) { pt = polar(R() * 6.283, 11 + R() * 25); blob(3, pt[0], pt[1], 0.9 + R() * 0.9); }
    // Hang hinter jedem Eingang, Fläche und Zufahrt frei
    for (k = 0; k < 4; k++) {
      var e = ents[k], bk = DIR[(e.r + 2) % 4], fw = DIR[e.r];
      for (y = Math.floor(e.cy - 6); y <= e.cy + 6; y++) for (x = Math.floor(e.cx - 6); x <= e.cx + 6; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        i = y * W + x;
        if (T[i] === 4) continue;
        var ox = x + 0.5 - e.cx, oy = y + 0.5 - e.cy, dot = ox * bk[0] + oy * bk[1], side = Math.abs(ox * fw[1] - oy * fw[0]);
        if (dot >= 1.6 && ox * ox + oy * oy <= 30) T[i] = 3;
        else if (dot < 1.6 && dot >= -6 && side <= 1.6) T[i] = 0;
      }
    }
    for (y = HQ_Y - 2; y <= HQ_Y + 6; y++) for (x = HQ_X - 2; x <= HQ_X + 6; x++) T[y * W + x] = 0;
    // Zusammenhang sichern: Zufahrten freischlagen, Inseln zu Fels
    for (var pass = 0; pass < 3; pass++) {
      var seen = flood(A, HQ_X + 2, HQ_Y + 2, 1), bad = false;
      for (k = 0; k < 4; k++) {
        e = ents[k];
        if (seen[(e.y + 1) * W + e.x + 1]) continue;
        bad = true;
        var sx = e.cx, sy = e.cy, steps = Math.ceil(Math.hypot(HX - sx, HY - sy) / 0.5);
        for (var s = 0; s <= steps; s++) {
          var qx = Math.floor(sx + (HX - sx) * s / steps), qy = Math.floor(sy + (HY - sy) * s / steps);
          for (var oy2 = -1; oy2 <= 1; oy2++) for (var ox2 = -1; ox2 <= 1; ox2++) {
            var j = (qy + oy2) * W + qx + ox2;
            if (T[j] === 2 || T[j] === 3) T[j] = 0;
          }
        }
      }
      if (!bad) {
        for (i = 0; i < W * H; i++) if (T[i] <= 1 && !seen[i]) T[i] = 3;
        break;
      }
    }
    // Ackerflächen: 4–6 Rechtecke (manche L-förmig) auf freiem Boden, eines nah am HQ
    var rects = [], groups = 0;
    function fits(rs) {
      if (!farFrom(rs, rects, 2)) return false;
      return eachCell(rs, function (xx, yy) {
        if (xx < 2 || yy < 2 || xx >= W - 2 || yy >= H - 2 || T[yy * W + xx] !== 0 || prot(xx + 0.5, yy + 0.5)) return false;
        for (var d = 0; d < 4; d++) if (T[(yy + DIR[d][1]) * W + xx + DIR[d][0]] > 1) return false;
      });
    }
    function put(rs) {
      for (var q = 0; q < rs.length; q++) { rs[q].g = groups; rects.push(rs[q]); }
      eachCell(rs, function (xx, yy) { T[yy * W + xx] = 1; });
      groups++;
    }
    for (k = 0; k < 400; k++) {
      var fw0 = ri(R, 4, 6), fh0 = ri(R, 5, 8), fa = R() * 6.283, fd = 9.5 + R() * 4;
      if (R() < 0.5) { var t0 = fw0; fw0 = fh0; fh0 = t0; }
      var fr = [{ x: Math.round(HX + Math.cos(fa) * fd - fw0 / 2), y: Math.round(HY + Math.sin(fa) * fd - fh0 / 2), w: fw0, h: fh0 }];
      if (fits(fr)) { put(fr); break; }
    }
    if (!groups) {
      // Notfall: kleinstes passendes Feld nahe am HQ suchen
      var sizes = [[4, 4], [3, 3]], best = null, bd = 1e9;
      for (var si = 0; si < sizes.length && !best; si++) for (y = HQ_Y - 14; y < HQ_Y + 14; y++) for (x = HQ_X - 14; x < HQ_X + 14; x++) {
        var cand = [{ x: x, y: y, w: sizes[si][0], h: sizes[si][1] }], dd = Math.hypot(x + sizes[si][0] / 2 - HX, y + sizes[si][1] / 2 - HY);
        if (dd < bd && dd <= 14 && fits(cand)) { best = cand; bd = dd; }
      }
      if (best) put(best);
    }
    var want = ri(R, 4, 6);
    for (k = 0; k < 800 && groups < want; k++) {
      var gw = ri(R, 4, 8), gh = ri(R, 5, 12), ga = R() * 6.283, gd = 12 + R() * 26;
      if (R() < 0.5) { var t1 = gw; gw = gh; gh = t1; }
      var gr = shapeRects(R, Math.round(HX + Math.cos(ga) * gd - gw / 2), Math.round(HY + Math.sin(ga) * gd - gh / 2), gw, gh, 0.3);
      if (fits(gr)) put(gr);
    }
    A.rects = rects;
    return ents;
  }

  function genCave(A, R, kind) {
    var W = A.W, H = A.H, T = A.terr, O = A.ore, i, k, j;
    T.fill(3);
    // Kreis freischlagen; nz > 0 macht den Rand unregelmäßig (nur nach außen)
    function disk(cx, cy, rad, nz) {
      for (var yy = Math.max(2, Math.floor(cy - rad - nz - 1)); yy <= Math.min(H - 3, cy + rad + nz + 1); yy++)
        for (var xx = Math.max(2, Math.floor(cx - rad - nz - 1)); xx <= Math.min(W - 3, cx + rad + nz + 1); xx++) {
          var dx = xx + 0.5 - cx, dy = yy + 0.5 - cy;
          if (dx * dx + dy * dy <= (rad + R() * nz) * (rad + R() * nz)) T[yy * W + xx] = 0;
        }
    }
    function box(r, m) {
      for (var yy = Math.max(2, r.y - m); yy < Math.min(H - 2, r.y + r.h + m); yy++)
        for (var xx = Math.max(2, r.x - m); xx < Math.min(W - 2, r.x + r.w + m); xx++) T[yy * W + xx] = 0;
    }
    // Gang (Breite ≥ 5) von a nach b: erst waagrecht, dann senkrecht oder umgekehrt
    function tunnel(ax, ay, bx, by) {
      var hz = R() < 0.5, mx = hz ? bx : ax, my = hz ? ay : by;
      var seg = [[ax, ay, mx, my], [mx, my, bx, by]];
      for (var q = 0; q < 2; q++) {
        var s = seg[q], n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 0.5);
        for (var t = 0; t <= n; t++) {
          var px = s[0] + (s[2] - s[0]) * t / Math.max(1, n), py = s[1] + (s[3] - s[1]) * t / Math.max(1, n);
          disk(Math.min(W - 6, Math.max(5, px)), Math.min(H - 6, Math.max(5, py)), 3, 0.6);
        }
      }
    }
    // Kammern auf einem 3×3-Raster mit Versatz, die mittlere trägt den Aufzug
    var cell = (W - 10) / 3, ch = [], order = [];
    for (var gy = 0; gy < 3; gy++) for (var gx = 0; gx < 3; gx++) {
      var c = { x: 5 + cell * (gx + 0.5) + (R() - 0.5) * cell * 0.4, y: 5 + cell * (gy + 0.5) + (R() - 0.5) * cell * 0.4, r: 4.5 + R() * 2.5 };
      if (gx === 1 && gy === 1) ch.push(c); else order.push(c);
    }
    for (k = order.length - 1; k > 0; k--) { j = (R() * (k + 1)) | 0; var tmp = order[k]; order[k] = order[j]; order[j] = tmp; }
    var drop = (R() * 3) | 0;
    ch = ch.concat(order.slice(0, order.length - drop));
    var lx = Math.min(W - 13, Math.max(10, Math.round(ch[0].x - 1.5))), ly = Math.min(H - 13, Math.max(10, Math.round(ch[0].y - 1.5)));
    A.lift = { x: lx, y: ly };
    ch[0].x = lx + 1.5; ch[0].y = ly + 1.5; ch[0].r = Math.max(ch[0].r, 6);
    for (k = 0; k < ch.length; k++) {
      c = ch[k];
      disk(c.x, c.y, c.r, 1.2);
      for (j = 0; j < 3; j++) {
        var a = R() * 6.283;
        disk(c.x + Math.cos(a) * c.r * 0.6, c.y + Math.sin(a) * c.r * 0.6, c.r * 0.55, 1);
      }
    }
    // Gänge: Spannbaum (Prim) über die Kammern plus ein zusätzlicher Gang
    var inT = [true], best, bi, bj, d2, edges = [];
    for (k = 1; k < ch.length; k++) inT.push(false);
    for (var e = 1; e < ch.length; e++) {
      best = 1e9; bi = -1; bj = -1;
      for (i = 0; i < ch.length; i++) if (inT[i]) for (j = 0; j < ch.length; j++) if (!inT[j]) {
        d2 = Math.hypot(ch[i].x - ch[j].x, ch[i].y - ch[j].y);
        if (d2 < best) { best = d2; bi = i; bj = j; }
      }
      inT[bj] = true;
      edges.push(bi * 16 + bj, bj * 16 + bi);
      tunnel(ch[bi].x, ch[bi].y, ch[bj].x, ch[bj].y);
    }
    best = 1e9; bi = -1;
    for (i = 1; i < ch.length; i++) for (j = i + 1; j < ch.length; j++) {
      if (edges.indexOf(i * 16 + j) >= 0) continue;
      d2 = Math.hypot(ch[i].x - ch[j].x, ch[i].y - ch[j].y);
      if (d2 < best) { best = d2; bi = i; bj = j; }
    }
    if (bi > 0) tunnel(ch[bi].x, ch[bi].y, ch[bj].x, ch[bj].y);
    // Erzvorkommen: 5–8 Rechtecke, Lücke ≥ 4, das erste direkt am Aufzug
    var liftR = { x: lx, y: ly, w: 3, h: 3 }, rects = [], groups = 0, want = ri(R, 5, 8);
    function inMap(rs) {
      for (var q = 0; q < rs.length; q++) if (rs[q].x < 3 || rs[q].y < 3 || rs[q].x + rs[q].w > W - 3 || rs[q].y + rs[q].h > H - 3) return false;
      return true;
    }
    function put(rs, hx, hy) {
      for (var q = 0; q < rs.length; q++) { rs[q].g = groups; rs[q].ore = kind; rects.push(rs[q]); box(rs[q], 1); }
      var r0 = rs[0];
      tunnel(r0.x + r0.w / 2, r0.y + r0.h / 2, hx, hy);
      groups++;
    }
    function tryAt(cx, cy, lp, host) {
      for (var t = 0; t < 14; t++) {
        var w0 = ri(R, 4, 7), h0 = ri(R, 5, 9);
        if (t > 8) { w0 = 4; h0 = 4; }
        if (R() < 0.5) { var s = w0; w0 = h0; h0 = s; }
        var rs = shapeRects(R, Math.round(cx + (R() - 0.5) * 4 - w0 / 2), Math.round(cy + (R() - 0.5) * 4 - h0 / 2), w0, h0, lp);
        if (inMap(rs) && farFrom(rs, rects, 4) && farFrom(rs, [liftR], 2)) { put(rs, host.x, host.y); return true; }
      }
      return false;
    }
    for (k = 0; k < 40 && !groups; k++) {
      var dir = DIR[(R() * 4) | 0], w1 = ri(R, 4, 6), h1 = ri(R, 5, 6), gap = 2 + ((R() * 2) | 0);
      if (dir[0]) { var s1 = w1; w1 = Math.min(w1, h1); h1 = Math.max(s1, h1); } else { var s2 = h1; h1 = Math.min(w1, h1); w1 = Math.max(s2, w1); }
      var fx = dir[0] > 0 ? lx + 3 + gap : dir[0] < 0 ? lx - gap - w1 : lx + 1 - (w1 >> 1) + ri(R, -1, 1);
      var fy = dir[1] > 0 ? ly + 3 + gap : dir[1] < 0 ? ly - gap - h1 : ly + 1 - (h1 >> 1) + ri(R, -1, 1);
      var f0 = [{ x: fx, y: fy, w: w1, h: h1 }];
      if (inMap(f0) && farFrom(f0, [liftR], 2)) put(f0, ch[0].x, ch[0].y);
    }
    // Kammern der Reihe nach: immer die, die am weitesten von den bisherigen Vorkommen entfernt ist
    var rest = ch.slice(1);
    while (rest.length && groups < want) {
      var bk = 0, bdist = -1;
      for (k = 0; k < rest.length; k++) {
        var md = 1e9;
        for (j = 0; j < rects.length; j++) md = Math.min(md, Math.hypot(rects[j].x + rects[j].w / 2 - rest[k].x, rects[j].y + rects[j].h / 2 - rest[k].y));
        if (md > bdist) { bdist = md; bk = k; }
      }
      tryAt(rest[bk].x, rest[bk].y, 0.2, rest[bk]);
      rest.splice(bk, 1);
    }
    for (k = 0; k < 200 && groups < want; k++) {
      var px = 6 + R() * (W - 12), py = 6 + R() * (H - 12), near = ch[0], nd = 1e9;
      for (j = 0; j < ch.length; j++) { d2 = Math.hypot(ch[j].x - px, ch[j].y - py); if (d2 < nd) { nd = d2; near = ch[j]; } }
      tryAt(px, py, 0, near);
    }
    eachCell(rects, function (xx, yy) { T[yy * W + xx] = 0; O[yy * W + xx] = kind; });
    // Aufzugsfläche frei, Rand Fels, nicht erreichbare Hohlräume schließen
    for (j = ly; j < ly + 3; j++) for (i = lx; i < lx + 3; i++) T[j * W + i] = 0;
    for (j = 0; j < H; j++) for (i = 0; i < W; i++) if (i < 2 || j < 2 || i > W - 3 || j > H - 3) T[j * W + i] = 3;
    var seen = flood(A, lx + 1, ly + 1, 0);
    for (i = 0; i < W * H; i++) if (!seen[i]) { T[i] = 3; O[i] = 0; }
    A.rects = rects;
  }

  function genAreas(seed) {
    var areas = {}, ents = null;
    for (var i = 0; i < AREAS.length; i++) {
      var d = AREAS[i], n = d.W * d.H;
      var A = { id: d.id, name: d.name, kind: d.kind, W: d.W, H: d.H, terr: new Uint8Array(n), ore: new Uint8Array(n), grid: new Int32Array(n), open: d.unlockMs === 0 && d.unlockCost === 0, lift: null, rects: [] };
      var R = rng(hash(seed >>> 0, i + 1));
      if (d.kind === 'top') ents = genTop(A, R);
      else genCave(A, R, d.ore);
      areas[d.id] = A;
    }
    return { areas: areas, ents: ents };
  }

  // ---------- Grundfunktionen ----------
  function footprint(type, x, y, r) {
    var d = BUILD[type], odd = (((r | 0) % 4) + 4) % 4 & 1;
    return { x: x, y: y, w: odd ? d.wid : d.len, h: odd ? d.len : d.wid };
  }
  // Bohrer: häufigste Erzsorte unter der Fläche (bei Gleichstand die kleinere Nummer)
  var SCAN = { ore: 0, n: 0 };
  function oreScan(A, x, y, w, h) {
    var c = [0, 0, 0, 0, 0], k;
    for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) c[A.ore[yy * A.W + xx] || 0]++;
    SCAN.ore = 0; SCAN.n = 0;
    for (k = 1; k < 5; k++) if (c[k] > SCAN.n) { SCAN.ore = k; SCAN.n = c[k]; }
    return SCAN;
  }
  function setDrill(b) {
    var s = oreScan(b._A, b.x, b.y, b.w, b.h);
    b.ore = s.ore;
    b.rate = s.n ? BUILD[b.type].rate * s.n / (b.w * b.h) : 0;
  }
  // Prüft Gelände, Belegung und Untergrund einer Fläche ('' = passt)
  function siteWhy(A, type, f, self) {
    var xx, yy, W = A.W, g;
    if (f.x < 0 || f.y < 0 || f.x + f.w > W || f.y + f.h > A.H) return 'Außerhalb';
    for (yy = f.y; yy < f.y + f.h; yy++) for (xx = f.x; xx < f.x + f.w; xx++)
      if (A.terr[yy * W + xx] > 1) return 'Gelände gesperrt';
    for (yy = f.y; yy < f.y + f.h; yy++) for (xx = f.x; xx < f.x + f.w; xx++) {
      g = A.grid[yy * W + xx];
      if (g && g !== self) return 'Kein Platz';
    }
    if (isDrill(type) && !oreScan(A, f.x, f.y, f.w, f.h).n) return 'Kein Erz';
    if (type === 'farm' && A.terr[(f.y + (f.h >> 1)) * W + f.x + (f.w >> 1)] !== 1) return 'Kein Ackerboden';
    return '';
  }
  function atA(A, x, y) {
    if (!A || x < 0 || y < 0 || x >= A.W || y >= A.H) return null;
    var id = A.grid[y * A.W + x];
    return id ? A._w.blds[id] || null : null;
  }
  function at(w, area, x, y) { return atA(w.areas[area], x, y); }
  function hide(o, k, v) { Object.defineProperty(o, k, { value: v, writable: true, enumerable: false, configurable: true }); }
  function cache(w) {
    var c = w._c;
    if (!c) {
      c = { ver: -1, belts: [], mid: [], mach: [], plants: [], nodes: [], nets: [], hqNet: -1, hq: null, low: false, stamp: 0 };
      hide(w, '_c', c);
    }
    return c;
  }

  // Item-Pool gegen Allokationen im heißen Pfad
  var POOL = [];
  function mk(id, p, s) {
    var it = POOL.length ? POOL.pop() : { id: '', p: 0, s: 0 };
    it.id = id; it.p = p; it.s = s;
    return it;
  }
  function free(it) { if (POOL.length < 4096) POOL.push(it); }

  function calcPorts(b) {
    var d = BUILD[b.type], r = b.r, f = DIR[r], rt = DIR[(r + 1) % 4];
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    function conv(arr) {
      var o = [];
      for (var i = 0; i < arr.length; i++) {
        var p = arr[i], a = p[0] + 0.5 - d.len / 2, c2 = p[1] + 0.5 - d.wid / 2;
        o.push(Math.floor(cx + a * f[0] + c2 * rt[0]), Math.floor(cy + a * f[1] + c2 * rt[1]), (p[2] + r) % 4);
      }
      return o;
    }
    b._in = conv(d.ins);
    b._out = conv(d.outs);
  }

  function addB(w, area, type, x, y, r, id) {
    var d = BUILD[type], f = footprint(type, x, y, r), A = w.areas[area];
    var b = { id: id || w.nextId++, type: type, area: area, x: f.x, y: f.y, r: ((r | 0) % 4 + 4) % 4, w: f.w, h: f.h, recipe: null, inb: {}, outb: null, prog: 0, on: false, sat: 1 };
    if (hasItems(type)) b.items = [];
    if (isBelt(type)) { b.shape = 'S'; b.tier = d.tier; b._spd = d.speed; b._src = (b.r + 2) % 4; }
    if (type === 'plant') b.fuel = 0;
    if (type === 'lift_top') b.q = [];
    if (isDrill(type)) b.ore = b.rate = 0;
    b._run = false; b._rr = 0; b._wm = 0; b._wp = 0; b._want = false; b._net = -1; b._vs = 0; b._tok = 0; b._fmax = 5;
    b._tb = []; b._tk = [];
    hide(b, '_A', A);
    hide(b, '_pb', null);
    calcPorts(b);
    if (isDrill(type)) setDrill(b);
    for (var yy = b.y; yy < b.y + b.h; yy++) for (var xx = b.x; xx < b.x + b.w; xx++) A.grid[yy * A.W + xx] = b.id;
    w.blds[b.id] = b;
    w.list.push(b);
    if (b.id >= w.nextId) w.nextId = b.id + 1;
    return b;
  }

  // Liefert das Nachbarfeld in Richtung d in Feld (x,y) hinein?
  function feeds(A, x, y, d) {
    var nx = x + DIR[d][0], ny = y + DIR[d][1], n = atA(A, nx, ny);
    if (!n) return false;
    var back = (d + 2) % 4;
    if (isBelt(n.type)) return n.r === back;
    var o = n._out;
    for (var i = 0; i < o.length; i += 3) if (o[i] === nx && o[i + 1] === ny && o[i + 2] === back) return true;
    return false;
  }
  function shapeOf(b) {
    var A = b._A, r = b.r, back = (r + 2) % 4, left = (r + 3) % 4, right = (r + 1) % 4, s = 'S', src = back;
    if (feeds(A, b.x, b.y, back)) { s = 'S'; src = back; }
    else if (feeds(A, b.x, b.y, left)) { s = 'L'; src = left; }
    else if (feeds(A, b.x, b.y, right)) { s = 'R'; src = right; }
    if (b.shape !== s || b._src !== src) { b.shape = s; b._src = src; return true; }
    return false;
  }
  function reshape(w, A, x0, y0, x1, y1) {
    var ch = false;
    for (var y = Math.max(0, y0); y <= Math.min(A.H - 1, y1); y++)
      for (var x = Math.max(0, x0); x <= Math.min(A.W - 1, x1); x++) {
        var b = atA(A, x, y);
        if (b && isBelt(b.type) && shapeOf(b)) ch = true;
      }
    if (ch) w.ver++;
  }
  function findIn(t, x, y, dir) {
    var a = t._in;
    for (var i = 0; i < a.length; i += 3) if (a[i] === x && a[i + 1] === y && a[i + 2] === dir) return i / 3;
    return -1;
  }
  function cxOf(b) { return b.x + b.w / 2; }
  function cyOf(b) { return b.y + b.h / 2; }

  // Ziel eines Ausgangs: Band (k = -1) oder Gebäude-Eingang k
  function linkTarget(b, cx, cy, d) {
    var tx = cx + DIR[d][0], ty = cy + DIR[d][1], t = atA(b._A, tx, ty), back = (d + 2) % 4, k = -2;
    if (t && t !== b) {
      if (isBelt(t.type)) { if (t._src === back) k = -1; }
      else { k = findIn(t, tx, ty, back); if (k < 0) k = -2; }
    }
    if (k < -1) { b._tb.push(null); b._tk.push(-2); }
    else { b._tb.push(t); b._tk.push(k); }
  }

  function rebuild(w, c) {
    c.ver = w.ver;
    var L = w.list, belts = [], i, j, b;
    c.mid = []; c.mach = []; c.plants = []; c.nodes = []; c.hq = null;
    for (i = 0; i < L.length; i++) {
      b = L[i];
      var t = b.type;
      b._tb.length = 0; b._tk.length = 0;
      if (isBelt(t)) { linkTarget(b, b.x, b.y, b.r); belts.push(b); }
      else for (j = 0; j < b._out.length; j += 3) linkTarget(b, b._out[j], b._out[j + 1], b._out[j + 2]);
      if (t === 'splitter' || t === 'merger' || t === 'storage' || t === 'lift_top' || t === 'lift_down') c.mid.push(b);
      else if (isProd(t) || MACH[t]) {
        c.mach.push(b);
        if (isDrill(t)) setDrill(b);
      } else if (t === 'plant') c.plants.push(b);
      if (isNode(t)) c.nodes.push(b);
      if (t === 'hq') c.hq = b;
      if (t === 'lift_top' || t === 'lift_down') b._pb = w.blds[b.pair] || null;
      if (!(isProd(t) || MACH[t])) b.sat = 1;
    }
    // Bänder: Ziel vor Zulieferer (dichter Fluss ohne Ein-Tick-Lücken)
    var order = [], path = [];
    c.stamp++;
    for (i = 0; i < belts.length; i++) {
      b = belts[i];
      path.length = 0;
      while (b && b._vs !== c.stamp) {
        b._vs = c.stamp;
        path.push(b);
        b = b._tk[0] === -1 ? b._tb[0] : null;
      }
      for (j = path.length - 1; j >= 0; j--) order.push(path[j]);
    }
    c.belts = order;
    // Stromnetze: Knoten im selben Gebiet ≤ 12, Aufzug-Paare immer verbunden
    var nodes = c.nodes, n = nodes.length, par = new Array(n), idx = {};
    for (i = 0; i < n; i++) { par[i] = i; idx[nodes[i].id] = i; }
    function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
    function uni(a, bb) { a = find(a); bb = find(bb); if (a !== bb) par[a] = bb; }
    for (i = 0; i < n; i++) {
      var ni = nodes[i];
      for (j = i + 1; j < n; j++) {
        var nj = nodes[j];
        if (ni.area !== nj.area) continue;
        var dx = cxOf(ni) - cxOf(nj), dy = cyOf(ni) - cyOf(nj);
        if (dx * dx + dy * dy <= 144 + EPS) uni(i, j);
      }
      if (ni.type === 'lift_top' && idx[ni.pair] !== undefined) uni(i, idx[ni.pair]);
    }
    var map = {}, nets = [];
    c.hqNet = -1;
    for (i = 0; i < n; i++) {
      var rt = find(i);
      if (map[rt] === undefined) { map[rt] = nets.length; nets.push({ supply: 0, demand: 0, sat: 1, hq: false }); }
      nodes[i]._net = map[rt];
      if (nodes[i].type === 'hq') { nets[map[rt]].hq = true; c.hqNet = map[rt]; }
    }
    c.nets = nets;
    for (i = 0; i < c.mach.length; i++) {
      b = c.mach[i];
      b._net = -1;
      var bx = cxOf(b), by = cyOf(b);
      for (j = 0; j < n; j++) {
        if (nodes[j].area !== b.area) continue;
        var rg = BUILD[nodes[j].type].range, ex = bx - cxOf(nodes[j]), ey = by - cyOf(nodes[j]);
        if (ex * ex + ey * ey <= rg * rg + EPS) { b._net = nodes[j]._net; break; }
      }
    }
  }

  // ---------- Tick-Kontext ----------
  var CW = null, CC = null, DT = 0.05;

  function ev(w, o, b) {
    o.x = cxOf(b); o.y = cyOf(b); o.area = b.area;
    w.events.push(o);
  }
  function sellIt(w, b, id, f) {
    var v = ITEMS[id].price * f;
    w.money += v; w.earned += v;
    w.stats.sold[id] = (w.stats.sold[id] || 0) + 1;
    ev(w, { t: 'sell', item: id, money: v }, b);
  }
  function hqTake(w, b, id) {
    var m = w.ms < MILESTONES.length ? MILESTONES[w.ms] : null, need = m ? m.need[id] : 0;
    if (need && (w.msProg[id] || 0) < need) {
      w.msProg[id] = (w.msProg[id] || 0) + 1;
      ev(w, { t: 'deliver', item: id }, b);
      if (!w.msReady) {
        var done = true;
        for (var k in m.need) if ((w.msProg[k] || 0) < m.need[k]) { done = false; break; }
        if (done) { w.msReady = true; ev(w, { t: 'ready' }, b); }
      }
      return true;
    }
    sellIt(w, b, id, 0.5);
    return true;
  }
  function stItem(b) {
    for (var k in b.inb) if (b.inb[k] > 0) return k;
    return null;
  }

  // Gebäude t nimmt Item id an Eingang k an?
  function accept(t, k, id) {
    var w = CW, R, i;
    switch (t.type) {
      case 'hq': return hqTake(w, t, id);
      case 'sell': sellIt(w, t, id, 1); return true;
      case 'splitter':
        if (t.items.length) return false;
        t.items.push(mk(id, 0, (t.r + 2) % 4));
        return true;
      case 'merger':
        t._wm |= 1 << k;
        if (t.items.length) return false;
        if (k !== t._rr && (t._wp & (1 << t._rr))) return false;
        t.items.push(mk(id, 0, t._in[k * 3 + 2]));
        t._rr = (k + 1) % 3;
        return true;
      case 'lift_down':
        var top = t._pb;
        if (!top || !t._A.open || t._tok < 1 || top.q.length >= LIFT_BUF) return false;
        t._tok -= 1;
        top.q.push(id);
        top.inb[id] = (top.inb[id] || 0) + 1;
        return true;
      case 'storage':
        var s = stItem(t);
        if (s && s !== id) return false;
        if ((t.inb[id] || 0) >= ST_MAX) return false;
        t.inb[id] = (t.inb[id] || 0) + 1;
        return true;
      case 'plant':
        if (!FUEL[id] || (t.inb[id] || 0) >= PLANT_BUF) return false;
        t.inb[id] = (t.inb[id] || 0) + 1;
        return true;
      case 'smelter': case 'press': case 'assembler':
        R = t.recipe ? RECIPES[t.recipe] : null;
        if (!R) {
          if (t.type !== 'smelter') return false;
          for (var rid in RECIPES) {
            var q = RECIPES[rid];
            if (q.machine === 'smelter' && q.ins[0][0] === id && w.unlocked[rid]) { R = q; break; }
          }
          if (!R) return false;
          t.recipe = R.id; t.inb = {}; t.outb = null; t.prog = 0; t._run = false;
          w.ver++;
        }
        for (i = 0; i < R.ins.length; i++) {
          if (R.ins[i][0] !== id) continue;
          var cur = t.inb[id] || 0;
          if (cur >= Math.max(4, 2 * R.ins[i][1])) return false;
          t.inb[id] = cur + 1;
          return true;
        }
        return false;
    }
    return false;
  }

  // Freie Einfügeposition auf Band t (oder -1)
  function beltIns(t) {
    var its = t.items, n = its.length;
    if (!n) return 0;
    if (n >= 3) return -1;
    var lp = its[n - 1].p - GAP;
    if (lp < -EPS) return -1;
    if (lp < 0) return 0;
    var vd = t._spd * DT;
    return lp < vd ? lp : vd;
  }
  // Gebäude src gibt Item id über Ausgang k ab
  function give(src, k, id) {
    var t = src._tb[k];
    if (!t) return false;
    var kk = src._tk[k];
    if (kk < 0) {
      var p = beltIns(t);
      if (p < 0) return false;
      t.items.push(mk(id, p, 0));
      return true;
    }
    return accept(t, kk, id);
  }

  function moveBelt(b, dt) {
    var its = b.items, v = b._spd * dt, tb = b._tb[0], tk = b._tk[0], tn = 0, lim = 1;
    if (tb && tk === -1) {
      tn = tb.items.length;
      lim = tn ? 1 + tb.items[tn - 1].p - GAP : 2;
      if (tn >= 3 && lim > 1) lim = 1;
    } else if (tb) lim = 2;

    var it = its[0], np = it.p + v, prev, j = 1;
    if (np > lim) np = lim;
    if (np >= 1 - EPS && tb) {
      var ok = false;
      if (tk === -1) {
        if (tn < 3) {
          var q = np - 1, l2 = tn ? tb.items[tn - 1].p - GAP : 1;
          if (q > l2) q = l2;
          if (q < 0) q = 0;
          its.shift();
          it.p = q;
          tb.items.push(it);
          ok = true;
        }
      } else if (accept(tb, tk, it.id)) { its.shift(); free(it); ok = true; }
      if (ok) { prev = np; j = 0; }
      else { it.p = np > 1 ? 1 : np; prev = it.p; }
    } else {
      if (np > 1) np = 1;
      if (np < it.p) np = it.p;
      it.p = np; prev = np;
    }
    for (; j < its.length; j++) {
      it = its[j];
      np = it.p + v;
      var m = prev - GAP;
      if (np > m) np = m;
      if (np < it.p) np = it.p;
      it.p = np; prev = np;
    }
  }

  function midTick(b, dt) {
    var t = b.type, its, it, k, j, s;
    if (t === 'storage') {
      s = stItem(b);
      if (s && give(b, 0, s)) { if (--b.inb[s] <= 0) delete b.inb[s]; }
      return;
    }
    if (t === 'lift_down') {
      b._tok += LIFT_RATE * dt;
      if (b._tok > 1) b._tok = 1;
      b.on = !!(b._pb && b._pb.q.length);
      return;
    }
    if (t === 'lift_top') {
      if (b.q.length && give(b, 0, b.q[0])) {
        s = b.q.shift();
        if (--b.inb[s] <= 0) delete b.inb[s];
      }
      b.on = b.q.length > 0;
      return;
    }
    if (t === 'merger') { b._wp = b._wm; b._wm = 0; }
    its = b.items;
    if (!its.length) { b.on = false; return; }
    it = its[0];
    b.on = true;
    if (it.p < 1) { it.p += MID_SPEED * dt; if (it.p > 1) it.p = 1; }
    if (it.p < 1) return;
    if (t === 'splitter') {
      for (j = 0; j < 3; j++) {
        k = (b._rr + j) % 3;
        if (give(b, k, it.id)) { its.pop(); free(it); b._rr = (k + 1) % 3; return; }
      }
    } else if (give(b, 0, it.id)) { its.pop(); free(it); }
  }

  function wants(b) {
    if (b.ore !== undefined) return b.rate > 0 && (!b.outb || b.outb.n < PROD_OUT);
    if (b.type === 'farm') return !b.outb || b.outb.n < PROD_OUT;
    var R = b.recipe ? RECIPES[b.recipe] : null;
    if (!R) return false;
    var on = R.out[1];
    if (b.outb && b.outb.n + on > Math.max(10, 2 * on)) return false;
    if (b._run) return true;
    for (var i = 0; i < R.ins.length; i++) if ((b.inb[R.ins[i][0]] || 0) < R.ins[i][1]) return false;
    return true;
  }
  function runMach(w, b, dt) {
    var sat = b._net >= 0 ? CC.nets[b._net].sat : 0;
    b.sat = sat;
    if (b.outb && give(b, 0, b.outb.item)) { if (--b.outb.n <= 0) b.outb = null; }
    if (!(b._want && sat > 0)) { b.on = false; return; }
    var prod = isProd(b.type), R = prod ? null : RECIPES[b.recipe], i;
    if (!b._run) {
      if (R) for (i = 0; i < R.ins.length; i++) {
        var id = R.ins[i][0];
        if ((b.inb[id] -= R.ins[i][1]) <= 0) delete b.inb[id];
      }
      b._run = true;
    }
    b.prog += R ? dt * sat / R.time : (b.type === 'farm' ? dt * sat / FARM_TIME : dt * sat * b.rate);
    if (b.prog >= 1 - 1e-9) {
      var item = R ? R.out[0] : (b.type === 'farm' ? 'wheat' : ORE[b.ore]), n = R ? R.out[1] : 1;
      if (!b.outb) b.outb = { item: item, n: 0 };
      b.outb.n += n;
      w.stats.made[item] = (w.stats.made[item] || 0) + n;
      b.prog = 0;
      b._run = false;
    }
    b.on = true;
  }

  function tick(w, dt) {
    if (!(dt > 0)) dt = 0.05;
    var c = cache(w);
    if (c.ver !== w.ver) rebuild(w, c);
    CW = w; CC = c; DT = dt;
    var i, b, L, nets = c.nets, net;
    L = c.belts;
    for (i = 0; i < L.length; i++) if (L[i].items.length) moveBelt(L[i], dt);
    L = c.mid;
    for (i = 0; i < L.length; i++) midTick(L[i], dt);
    // Strom: Angebot und Bedarf
    for (i = 0; i < nets.length; i++) { net = nets[i]; net.demand = 0; net.supply = net.hq ? 12 : 0; }
    L = c.plants;
    for (i = 0; i < L.length; i++) {
      b = L[i];
      if (b.fuel > EPS || (b.inb.coal || 0) > 0 || (b.inb.biofuel || 0) > 0) nets[b._net].supply += 30;
    }
    L = c.mach;
    for (i = 0; i < L.length; i++) {
      b = L[i];
      b._want = wants(b);
      if (b._want && b._net >= 0) nets[b._net].demand += BUILD[b.type].power;
    }
    for (i = 0; i < nets.length; i++) { net = nets[i]; net.sat = net.demand ? Math.min(1, net.supply / net.demand) : 1; }
    // Kraftwerke verbrennen nur bei Bedarf (Kohle zuerst)
    L = c.plants;
    for (i = 0; i < L.length; i++) {
      b = L[i]; net = nets[b._net];
      b.on = false;
      if (net.demand > 0) {
        if (b.fuel <= EPS) {
          var fu = (b.inb.coal || 0) > 0 ? 'coal' : ((b.inb.biofuel || 0) > 0 ? 'biofuel' : null);
          if (fu) {
            if (--b.inb[fu] <= 0) delete b.inb[fu];
            b.fuel += FUEL[fu]; b._fmax = FUEL[fu];
          }
        }
        if (b.fuel > EPS) { b.fuel -= dt; if (b.fuel < 0) b.fuel = 0; b.on = true; }
      }
      b.prog = b.fuel / b._fmax;
    }
    L = c.mach;
    for (i = 0; i < L.length; i++) runMach(w, L[i], dt);
    // HUD
    if (c.hqNet >= 0) {
      net = nets[c.hqNet];
      w.power.supply = net.supply; w.power.demand = net.demand; w.power.sat = net.sat;
      if (net.sat < 1) { if (!c.low) { c.low = true; if (c.hq) ev(w, { t: 'nopower' }, c.hq); } }
      else c.low = false;
    }
    w.time += dt;
    CW = null;
  }

  // ---------- Bau-Operationen ----------
  function canPlace(w, area, type, x, y, r) {
    var d = BUILD[type];
    if (!d || d.fixed || !w.unlocked[type]) return { ok: false, why: 'Gesperrt' };
    var A = w.areas[area];
    if (!A || !A.open) return { ok: false, why: 'Gebiet gesperrt' };
    var why = siteWhy(A, type, footprint(type, x, y, r), 0);
    if (why) return { ok: false, why: why };
    if (w.money < d.cost) return { ok: false, why: 'Zu teuer' };
    return { ok: true, why: '' };
  }
  function place(w, area, type, x, y, r) {
    r = ((r | 0) % 4 + 4) % 4;
    if (!canPlace(w, area, type, x, y, r).ok) return null;
    w.money -= BUILD[type].cost;
    var b = addB(w, area, type, x, y, r);
    reshape(w, b._A, b.x - 1, b.y - 1, b.x + b.w, b.y + b.h);
    w.ver++;
    ev(w, { t: 'place', id: b.id, type: type }, b);
    return b;
  }
  function remove(w, id) {
    var b = w.blds[id];
    if (!b || BUILD[b.type].fixed) return false;
    var A = b._A;
    for (var yy = b.y; yy < b.y + b.h; yy++) for (var xx = b.x; xx < b.x + b.w; xx++) A.grid[yy * A.W + xx] = 0;
    delete w.blds[id];
    var i = w.list.indexOf(b);
    if (i >= 0) w.list.splice(i, 1);
    w.money += BUILD[b.type].cost;
    reshape(w, A, b.x - 1, b.y - 1, b.x + b.w, b.y + b.h);
    w.ver++;
    ev(w, { t: 'remove', type: b.type }, b);
    return true;
  }
  function rotate(w, id) {
    var b = w.blds[id];
    if (!b || BUILD[b.type].fixed) return false;
    var A = b._A, W = A.W, nr = (b.r + 1) % 4, f = footprint(b.type, b.x, b.y, nr), xx, yy;
    if (siteWhy(A, b.type, f, b.id)) return false;
    var ox = b.x, oy = b.y, ow = b.w, oh = b.h;
    for (yy = b.y; yy < b.y + b.h; yy++) for (xx = b.x; xx < b.x + b.w; xx++) A.grid[yy * W + xx] = 0;
    b.r = nr; b.w = f.w; b.h = f.h;
    for (yy = b.y; yy < b.y + b.h; yy++) for (xx = b.x; xx < b.x + b.w; xx++) A.grid[yy * W + xx] = b.id;
    calcPorts(b);
    if (isDrill(b.type)) setDrill(b);
    if (isBelt(b.type)) b._src = (nr + 2) % 4;
    reshape(w, A, Math.min(ox, b.x) - 1, Math.min(oy, b.y) - 1, Math.max(ox + ow, b.x + b.w), Math.max(oy + oh, b.y + b.h));
    w.ver++;
    return true;
  }
  function setRecipe(w, id, rid) {
    var b = w.blds[id];
    if (!b || !MACH[b.type]) return false;
    rid = rid || null;
    if (rid && (!RECIPES[rid] || RECIPES[rid].machine !== b.type || !w.unlocked[rid])) return false;
    if (b.recipe === rid) return true;
    b.recipe = rid; b.inb = {}; b.outb = null; b.prog = 0; b._run = false; b.on = false;
    w.ver++;
    return true;
  }
  function findType(w, type, area) {
    for (var j = 0; j < w.list.length; j++) {
      var b = w.list[j];
      if (b.type === type && (!area || b.area === area || b.link === area)) return b;
    }
    return null;
  }
  function claimMilestone(w) {
    if (!w.msReady || w.ms >= MILESTONES.length) return false;
    var m = MILESTONES[w.ms];
    w.money += m.reward; w.earned += m.reward;
    for (var i = 0; i < m.unlock.length; i++) w.unlocked[m.unlock[i]] = true;
    var done = w.ms;
    w.ms++;
    w.msProg = {};
    w.msReady = false;
    w.ver++;
    var hq = findType(w, 'hq'), e = { t: 'milestone', ms: done };
    if (hq) ev(w, e, hq); else w.events.push(e);
    return true;
  }
  function openArea(w, area) {
    var d = AREAS[AREA_IDX[area]], A = w.areas[area];
    if (!d || !A || d.kind !== 'cave' || A.open) return false;
    if (w.ms < d.unlockMs || w.money < d.unlockCost) return false;
    w.money -= d.unlockCost;
    A.open = true;
    w.ver++;
    var lt = null;
    for (var j = 0; j < w.list.length; j++) if (w.list[j].type === 'lift_top' && w.list[j].link === area) lt = w.list[j];
    var e = { t: 'open', area: area };
    if (lt) { e.x = cxOf(lt); e.y = cyOf(lt); }
    w.events.push(e);
    return true;
  }

  function ports(b) {
    var o = [], i;
    if (isBelt(b.type)) {
      o.push({ x: b.x, y: b.y, dir: b._src, kind: 'in' }, { x: b.x, y: b.y, dir: b.r, kind: 'out' });
      return o;
    }
    for (i = 0; i < b._in.length; i += 3) o.push({ x: b._in[i], y: b._in[i + 1], dir: b._in[i + 2], kind: 'in' });
    for (i = 0; i < b._out.length; i += 3) o.push({ x: b._out[i], y: b._out[i + 1], dir: b._out[i + 2], kind: 'out' });
    return o;
  }

  // ---------- Item-Positionen ----------
  var HALF_PI = Math.PI / 2;
  function posOf(b, it, o) {
    var cx = b.x + 0.5, cz = b.y + 0.5, p = it.p, dx, dz, f;
    if (b.shape !== undefined) {
      f = DIR[b.r];
      if (b.shape === 'S') {
        o.x = cx + f[0] * (p - 0.5); o.z = cz + f[1] * (p - 0.5);
        dx = f[0]; dz = f[1];
      } else {
        // Viertelkreis (Radius 0.5) um die Ecke zwischen Eintritts- und Austrittskante
        var sd = b.shape === 'L' ? (b.r + 3) % 4 : (b.r + 1) % 4, s = DIR[sd], q = DIR[(sd + 2) % 4];
        var kx = cx + (s[0] + f[0]) * 0.5, kz = cz + (s[1] + f[1]) * 0.5;
        var a = p * HALF_PI, co = Math.cos(a), si = Math.sin(a);
        o.x = kx + 0.5 * (q[0] * si - f[0] * co);
        o.z = kz + 0.5 * (q[1] * si - f[1] * co);
        dx = f[0] * si + q[0] * co; dz = f[1] * si + q[1] * co;
      }
    } else {
      var e = DIR[it.s], k = 0.5 * (1 - p);
      o.x = cx + e[0] * k; o.z = cz + e[1] * k;
      dx = -e[0]; dz = -e[1];
    }
    o.y = 0.22;
    o.a = Math.atan2(-dz, dx);
    return o;
  }
  function itemPos(b, it) { return posOf(b, it, { x: 0, y: 0, z: 0, a: 0 }); }
  var PO = { x: 0, y: 0, z: 0, a: 0 };
  function forEachItem(w, area, fn) {
    if (typeof area === 'function') { fn = area; area = null; }
    var L = w.list;
    for (var i = 0; i < L.length; i++) {
      var b = L[i], its = b.items;
      if (!its || !its.length || (area && b.area !== area)) continue;
      for (var j = 0; j < its.length; j++) {
        posOf(b, its[j], PO);
        fn(its[j].id, PO.x, PO.y, PO.z, PO.a);
      }
    }
  }
  function recipesFor(w, type) {
    var o = [];
    for (var k in RECIPES) if (RECIPES[k].machine === type && w.unlocked[k]) o.push(RECIPES[k]);
    return o;
  }

  // ---------- Welt ----------
  function blank(seed) {
    var un = {}, u = MILESTONES[0].unlock, g = genAreas(seed);
    for (var i = 0; i < u.length; i++) un[u[i]] = true;
    var w = {
      seed: seed,
      areas: g.areas,
      blds: {}, list: [], nextId: 1,
      money: 800, earned: 0, time: 0,
      ms: 1, msProg: {}, msReady: false,
      unlocked: un,
      power: { supply: 12, demand: 0, sat: 1 },
      stats: { sold: {}, made: {} },
      ver: 1,
      events: []
    };
    for (var k in g.areas) hide(g.areas[k], '_w', w);
    hide(w, '_ents', g.ents);
    return w;
  }
  // Fehlende feste Gebäude (HQ, Aufzug-Paare) setzen und verknüpfen
  function ensureFixed(w) {
    if (!findType(w, 'hq')) addB(w, 'top', 'hq', HQ_X, HQ_Y, 0);
    var ents = w._ents;
    for (var k = 0; k < ents.length; k++) {
      var e = ents[k], A = w.areas[e.id], top = null, dn = null, j, b;
      for (j = 0; j < w.list.length; j++) {
        b = w.list[j];
        if (b.type === 'lift_top' && b.area === 'top' && b.x === e.x && b.y === e.y) top = b;
        if (b.type === 'lift_down' && b.area === e.id) dn = b;
      }
      if (!top) top = addB(w, 'top', 'lift_top', e.x, e.y, e.r);
      if (!dn) dn = addB(w, e.id, 'lift_down', A.lift.x, A.lift.y, 0);
      top.pair = dn.id; dn.pair = top.id;
      top.link = e.id; dn.link = e.id;
    }
  }
  function createWorld(seed) {
    if (seed === undefined || seed === null) seed = (Math.random() * 2147483647) | 0;
    seed = seed >>> 0;
    var w = blank(seed);
    ensureFixed(w);
    return w;
  }

  // ---------- Speichern (kompakt) ----------
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function cnt(o) {
    var a = [];
    for (var k in o) if (o[k] && ITEM_IDX[k] !== undefined) a.push(ITEM_IDX[k], o[k]);
    return a.length ? a : 0;
  }
  function uncnt(a) {
    var o = {};
    if (a) for (var i = 0; i + 1 < a.length; i += 2) if (ITEM_LIST[a[i]]) o[ITEM_LIST[a[i]]] = a[i + 1];
    return o;
  }
  // Gebäude: [id, typ, gebiet, x, y, r, rezept+1, inb, outb, prog, items, ext]
  function serialize(w) {
    var bl = [], L = w.list, i, j;
    for (i = 0; i < L.length; i++) {
      var b = L[i], its = 0, ext = 0;
      if (b.items && b.items.length) {
        its = [];
        var mid = !isBelt(b.type);
        for (j = 0; j < b.items.length; j++) {
          its.push(ITEM_IDX[b.items[j].id], Math.min(1, Math.max(0, r2(b.items[j].p))));
          if (mid) its.push(b.items[j].s);
        }
      } else if (b.q && b.q.length) {
        its = [];
        for (j = 0; j < b.q.length; j++) its.push(ITEM_IDX[b.q[j]]);
      }
      if (b._run || b.fuel || b._rr || b._wp || b._wm || (b.type === 'lift_down' && b._tok))
        ext = [b._run ? 1 : 0, r2(b.fuel || 0), b._rr, b._wp, b._wm, b.type === 'lift_down' ? r2(b._tok) : 0, b.type === 'plant' ? b._fmax : 0];
      if (ext) while (ext.length && !ext[ext.length - 1]) ext.pop();
      var a = [b.id, TYPES.indexOf(b.type), AREA_IDX[b.area], b.x, b.y, b.r,
        b.recipe ? RECIPE_LIST.indexOf(b.recipe) + 1 : 0,
        b.type === 'lift_top' ? 0 : cnt(b.inb),
        b.outb ? [ITEM_IDX[b.outb.item], b.outb.n] : 0,
        r3(b.prog), its, ext];
      while (a.length > 6 && !a[a.length - 1]) a.pop();
      bl.push(a);
    }
    var areas = {};
    for (var k in w.areas) areas[k] = { open: !!w.areas[k].open };
    var un = [];
    for (k in w.unlocked) if (w.unlocked[k]) un.push(k);
    return {
      v: SAVE_V, seed: w.seed, ver: w.ver, nextId: w.nextId,
      money: r2(w.money), earned: r2(w.earned), time: r2(w.time),
      ms: w.ms, msProg: JSON.parse(JSON.stringify(w.msProg)), msReady: w.msReady ? 1 : 0,
      unlocked: un,
      stats: { sold: cnt(w.stats.sold) || [], made: cnt(w.stats.made) || [] },
      areas: areas,
      b: bl
    };
  }
  // Kosten in Speicherversion 2 (für Erstattungen beim Umstellen)
  var V2_COST = { drill: 50 };
  function deserialize(o) {
    if (!o || (o.v !== SAVE_V && o.v !== 2) || !o.b) return null;
    var w = blank(o.seed >>> 0), old = o.v < SAVE_V, i, j, k;
    w.money = +o.money || 0; w.earned = +o.earned || 0; w.time = +o.time || 0;
    w.ms = o.ms | 0; w.msProg = o.msProg || {}; w.msReady = !!o.msReady;
    w.ver = (o.ver | 0) || 1;
    if (o.unlocked) for (i = 0; i < o.unlocked.length; i++) w.unlocked[o.unlocked[i]] = true;
    w.stats = { sold: uncnt(o.stats && o.stats.sold), made: uncnt(o.stats && o.stats.made) };
    if (o.areas) for (k in o.areas) if (w.areas[k]) w.areas[k].open = !!o.areas[k].open;
    for (i = 0; i < w.ms && i < MILESTONES.length; i++) for (j = 0; j < MILESTONES[i].unlock.length; j++) w.unlocked[MILESTONES[i].unlock[j]] = true;
    if (old) {
      // Altes Gelände: feste Gebäude neu setzen, eigene nur übernehmen, wenn sie noch passen (sonst erstatten)
      w.nextId = Math.max(o.nextId | 0, 1);
      ensureFixed(w);
      w.refund = 0;
    }
    for (i = 0; i < o.b.length; i++) {
      var a = o.b[i], type = TYPES[a[1]], area = AREAS[a[2]] && AREAS[a[2]].id;
      if (!type || !area) continue;
      if (old) {
        if (BUILD[type].fixed) continue;
        if (siteWhy(w.areas[area], type, footprint(type, a[3], a[4], a[5]), 0) || w.blds[a[0]]) {
          var back = V2_COST[type] !== undefined ? V2_COST[type] : BUILD[type].cost;
          w.money += back; w.refund += back;
          continue;
        }
      }
      var b = addB(w, area, type, a[3], a[4], a[5], a[0]);
      b.recipe = a[6] ? RECIPE_LIST[a[6] - 1] || null : null;
      if (a[7]) b.inb = uncnt(a[7]);
      if (a[8] && ITEM_LIST[a[8][0]]) b.outb = { item: ITEM_LIST[a[8][0]], n: a[8][1] };
      b.prog = a[9] || 0;
      var its = a[10];
      if (its && b.items) {
        var st = isBelt(type) ? 2 : 3;
        for (j = 0; j + 1 < its.length; j += st) b.items.push({ id: ITEM_LIST[its[j]], p: its[j + 1], s: st === 3 ? its[j + 2] : 0 });
      } else if (its && b.q) {
        for (j = 0; j < its.length; j++) {
          var id = ITEM_LIST[its[j]];
          if (!id) continue;
          b.q.push(id);
          b.inb[id] = (b.inb[id] || 0) + 1;
        }
      }
      var ex = a[11];
      if (ex) {
        b._run = !!ex[0];
        if (type === 'plant') { b.fuel = ex[1] || 0; b._fmax = ex[6] || 5; }
        b._rr = ex[2] || 0; b._wp = ex[3] || 0; b._wm = ex[4] || 0; b._tok = ex[5] || 0;
      }
    }
    w.nextId = Math.max(o.nextId | 0, w.nextId);
    ensureFixed(w);
    for (i = 0; i < w.list.length; i++) if (isBelt(w.list[i].type)) shapeOf(w.list[i]);
    return w;
  }

  return {
    W: 96, H: 96, DIR: DIR, BUILD: BUILD, ITEMS: ITEMS, RECIPES: RECIPES, MILESTONES: MILESTONES, ORE: ORE, AREAS: AREAS,
    SAVE_VERSION: SAVE_V, HQ: { x: HQ_X, y: HQ_Y },
    createWorld: createWorld, footprint: footprint, canPlace: canPlace, place: place, remove: remove,
    rotate: rotate, setRecipe: setRecipe, claimMilestone: claimMilestone, openArea: openArea, at: at, ports: ports,
    tick: tick, itemPos: itemPos, forEachItem: forEachItem, recipesFor: recipesFor,
    serialize: serialize, deserialize: deserialize
  };
})();
if (typeof module !== 'undefined') module.exports = FFSim;
