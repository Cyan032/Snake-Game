/* Node-Tests für ff/sim.js – Ausführung: node ff/sim.test.js */
'use strict';
var assert = require('assert');
var S = require('./sim.js');

var tests = [], failed = 0;
function test(name, fn) { tests.push([name, fn]); }

var DT = 0.05;
function run(w, sec) { var n = Math.round(sec / DT); for (var i = 0; i < n; i++) S.tick(w, DT); }

// Testwelt: alles frei, Oberfläche flach, Aufzüge entfernt (nur für Logistik-Tests)
function fresh(seed, keepLifts) {
  var w = S.createWorld(seed || 123);
  w.money = 1e6;
  for (var k in S.BUILD) w.unlocked[k] = true;
  for (k in S.RECIPES) w.unlocked[k] = true;
  var A = w.areas.top;
  for (var i = 0; i < A.W * A.H; i++) A.terr[i] = 0;
  if (!keepLifts) {
    w.list.slice().forEach(function (b) {
      if (b.type !== 'lift_top' && b.type !== 'lift_down') return;
      var G = w.areas[b.area];
      for (var y = b.y; y < b.y + b.h; y++) for (var x = b.x; x < b.x + b.w; x++) G.grid[y * G.W + x] = 0;
      delete w.blds[b.id];
      w.list.splice(w.list.indexOf(b), 1);
    });
    w.ver++;
  }
  return w;
}
function P(w, type, x, y, r, area) {
  area = area || 'top';
  var b = S.place(w, area, type, x, y, r || 0);
  assert(b, 'place ' + type + ' ' + x + ',' + y + ' ' + JSON.stringify(S.canPlace(w, area, type, x, y, r || 0)));
  return b;
}
function line(w, type, x0, y0, n, r, area) {
  var out = [];
  for (var i = 0; i < n; i++) out.push(P(w, type, x0 + S.DIR[r][0] * i, y0 + S.DIR[r][1] * i, r, area));
  return out;
}
function fill(belt, id) { belt.items.push({ id: id, p: 1, s: 0 }, { id: id, p: 2 / 3, s: 0 }, { id: id, p: 1 / 3, s: 0 }); }
function itemsOn(bs) { var n = 0; bs.forEach(function (b) { n += b.items.length; }); return n; }
function countItem(bs, id) { var n = 0; bs.forEach(function (b) { b.items.forEach(function (it) { if (it.id === id) n++; }); }); return n; }
function sold(w, id) { return w.stats.sold[id] || 0; }

// ---------------------------------------------------------------
test('Startwelt: HQ, Geld, Freischaltung, Gebiete', function () {
  var w = S.createWorld(5);
  assert.strictEqual(w.money, 800);
  assert.strictEqual(w.ms, 1);
  var hq = S.at(w, 'top', 47, 47);
  assert(hq && hq.type === 'hq' && hq.x === 46 && hq.y === 46 && hq.area === 'top');
  assert(w.unlocked.drill1 && w.unlocked.drill2 && !w.unlocked.drill && w.unlocked.r_ingot_iron && !w.unlocked.press && !w.unlocked.farm);
  assert(S.MILESTONES[1].unlock.indexOf('drill') >= 0);
  assert.strictEqual(S.AREAS.length, 5);
  assert(w.areas.top.open && w.areas.c_iron.open && !w.areas.c_copper.open && !w.areas.c_coal.open);
  assert.strictEqual(w.areas.top.W, 96); assert.strictEqual(w.areas.c_coal.W, 64); assert.strictEqual(w.areas.c_coal.H, 64);
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'lift_top'; }).length, 4);
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'lift_down'; }).length, 4);
});

test('Gelände: deterministisch, zusammenhängend, Erz nur in Höhlen', function () {
  for (var seed = 1; seed <= 25; seed++) {
    var w = S.createWorld(seed), w2 = S.createWorld(seed), T = w.areas.top;
    assert.deepStrictEqual(Array.from(T.terr), Array.from(w2.areas.top.terr));
    assert.deepStrictEqual(Array.from(w.areas.c_coal.ore), Array.from(w2.areas.c_coal.ore));
    var i, k;
    for (i = 0; i < T.W * T.H; i++) assert.strictEqual(T.ore[i], 0, 'Erz auf Oberfläche');
    // Bebaubare Fläche zusammenhängend
    var seen = flood(T, 48, 48, 1), farmOk = false;
    for (i = 0; i < T.W * T.H; i++) if (T.terr[i] <= 1) assert(seen[i], 'Insel auf Oberfläche, seed ' + seed);
    for (var y = 46; y < 51; y++) for (var x = 46; x < 51; x++) assert(T.terr[y * 96 + x] <= 1);
    // Ackerboden für eine Farm nicht zu weit vom HQ
    for (y = 1; y < 95 && !farmOk; y++) for (x = 1; x < 95; x++) {
      if (T.terr[y * 96 + x] !== 1 || Math.hypot(x + 0.5 - 48.5, y + 0.5 - 48.5) > 16) continue;
      var ok = true;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (T.terr[(y + dy) * 96 + x + dx] > 1) ok = false;
      if (ok) { farmOk = true; break; }
    }
    assert(farmOk, 'kein Ackerboden nahe HQ, seed ' + seed);
    var exp = { c_iron: 15, c_copper: 22, c_coal: 30, c_stone: 30 };
    w.list.forEach(function (b) {
      if (b.type !== 'lift_top') return;
      var d = Math.hypot(b.x + 1.5 - 48.5, b.y + 1.5 - 48.5);
      assert(Math.abs(d - exp[b.link]) < 2.5, 'Eingang ' + b.link + ' Abstand ' + d);
      assert(seen[(b.y + 1) * 96 + b.x + 1], 'Eingang nicht erreichbar');
      var o = S.ports(b)[0], fx = o.x + S.DIR[o.dir][0], fy = o.y + S.DIR[o.dir][1];
      assert(T.terr[fy * 96 + fx] <= 1 && !T.grid[fy * 96 + fx], 'vor dem Eingang gesperrt');
      assert.strictEqual(w.blds[b.pair].type, 'lift_down');
      assert.strictEqual(w.blds[b.pair].area, b.link);
    });
    for (k = 1; k < S.AREAS.length; k++) {
      var C = w.areas[S.AREAS[k].id], L = C.lift, cs = flood(C, L.x + 1, L.y + 1, 0), near = 0;
      for (i = 0; i < C.W * C.H; i++) {
        if (C.terr[i] === 0) assert(cs[i], 'Höhle nicht zusammenhängend');
        if (C.ore[i]) {
          assert.strictEqual(C.ore[i], S.AREAS[k].ore);
          assert.strictEqual(C.terr[i], 0);
          if (Math.hypot(i % C.W + 0.5 - L.x - 1.5, ((i / C.W) | 0) + 0.5 - L.y - 1.5) <= 12) near++;
        }
      }
      assert(near >= 12, 'zu wenig Erz nahe Aufzug: ' + near + ' seed ' + seed + ' ' + C.id);
      for (y = L.y; y < L.y + 3; y++) for (x = L.x; x < L.x + 3; x++) assert.strictEqual(C.terr[y * C.W + x], 0);
    }
  }
});
function flood(A, sx, sy, maxT) {
  var seen = new Uint8Array(A.W * A.H), st = [sy * A.W + sx];
  seen[st[0]] = 1;
  while (st.length) {
    var i = st.pop(), x = i % A.W, y = (i / A.W) | 0;
    for (var d = 0; d < 4; d++) {
      var nx = x + S.DIR[d][0], ny = y + S.DIR[d][1], j = ny * A.W + nx;
      if (nx < 0 || ny < 0 || nx >= A.W || ny >= A.H || seen[j] || A.terr[j] > maxT) continue;
      seen[j] = 1; st.push(j);
    }
  }
  return seen;
}

test('Durchsatz: Bohrer → Band → Schmelze → Band → Verkauf (~0.5 Barren/s)', function () {
  var w = fresh(1), A = w.areas.top;
  for (var oy = 53; oy < 56; oy++) for (var ox = 36; ox < 39; ox++) A.ore[oy * 96 + ox] = 1;
  P(w, 'drill', 36, 53, 0);
  line(w, 'belt1', 39, 54, 3, 0);
  var sm = P(w, 'smelter', 42, 53, 0);
  line(w, 'belt1', 45, 54, 3, 0);
  P(w, 'sell', 48, 53, 0);
  P(w, 'pole', 40, 56, 0);
  run(w, 20);
  assert.strictEqual(sm.recipe, 'r_ingot_iron', 'Schmelze wählt Rezept automatisch');
  var s0 = sold(w, 'ingot_iron'), e0 = w.earned, m0 = w.money;
  run(w, 40);
  var rate = (sold(w, 'ingot_iron') - s0) / 40;
  assert(rate > 0.44 && rate <= 0.52, 'Rate ' + rate);
  assert(Math.abs((w.earned - e0) - rate * 40 * 3) < 1e-6);
  assert(Math.abs((w.money - m0) - (w.earned - e0)) < 1e-6);
  assert.strictEqual(sold(w, 'ore_iron'), 0);
  // Großbohrer (4 MW) fördert 1/s, mehr als die Schmelze (4 MW) schafft → steht zeitweise still
  assert(w.power.demand === 8 || w.power.demand === 4, 'Bedarf ' + w.power.demand);
});

test('Bandtempo-Stufen: belt1 < belt2 < belt3, max ~3×Tempo', function () {
  var rates = [];
  ['belt1', 'belt2', 'belt3'].forEach(function (t) {
    var w = fresh(2);
    var st = P(w, 'storage', 10, 10, 0);
    st.inb.ore_iron = 300;
    line(w, t, 12, 11, 10, 0);
    P(w, 'sell', 22, 10, 0);
    run(w, 20);
    var s0 = sold(w, 'ore_iron');
    run(w, 10);
    var r = (sold(w, 'ore_iron') - s0) / 10, v = S.BUILD[t].speed;
    assert(r <= 3 * v * 1.02 && r >= 3 * v * 0.9, t + ' Rate ' + r);
    rates.push(r);
  });
  assert(rates[0] < rates[1] && rates[1] < rates[2]);
  console.log('  Bandraten (Items/s):', rates.map(function (r) { return r.toFixed(2); }).join(' / '));
});

function checkSpacing(bs) {
  bs.forEach(function (b) {
    assert(b.items.length <= 3);
    for (var i = 0; i < b.items.length; i++) {
      var p = b.items[i].p;
      assert(p >= -1e-9 && p <= 1 + 1e-9, 'p außerhalb ' + p);
      if (i) assert(b.items[i - 1].p - p >= 1 / 3 - 1e-6, 'Überlappung ' + (b.items[i - 1].p - p));
    }
  });
}
test('Stau: Items stauen mit Abstand, nichts geht verloren', function () {
  var w = fresh(3);
  var st = P(w, 'storage', 10, 10, 0);
  st.inb.ore_iron = 100;
  var bs = line(w, 'belt2', 12, 11, 5, 0);
  for (var t = 0; t < 30; t++) {
    run(w, 1);
    checkSpacing(bs);
    for (var i = 1; i < bs.length; i++) {
      var up = bs[i - 1], dn = bs[i];
      if (up.items.length && dn.items.length) assert(dn.items[dn.items.length - 1].p + 1 - up.items[0].p >= 1 / 3 - 1e-6, 'Lücke über Bandgrenze');
    }
  }
  assert.strictEqual(itemsOn(bs), 15);
  assert.strictEqual(st.inb.ore_iron + itemsOn(bs), 100);
  // Ziel blockiert -> freigeben: alles kommt an
  P(w, 'sell', 17, 10, 0);
  run(w, 60);
  assert.strictEqual(sold(w, 'ore_iron'), 100);
  assert.strictEqual(itemsOn(bs), 0);
});

test('Band gegen Gebäudeseite ohne Eingang: Stau statt Absturz', function () {
  var w = fresh(4);
  var asm = P(w, 'assembler', 20, 20, 0);
  var b = P(w, 'belt1', 23, 21, 2);
  fill(b, 'ore_iron');
  run(w, 5);
  assert.strictEqual(b.items.length, 3);
  assert.strictEqual(asm.items, undefined);
});

test('Kurven-Band L und R: Form, Viertelkreis, Transport', function () {
  var w = fresh(4);
  var feedL = P(w, 'belt1', 10, 9, 1), cL = P(w, 'belt1', 10, 10, 0), after = P(w, 'belt1', 11, 10, 0);
  assert.strictEqual(cL.shape, 'L');
  P(w, 'belt1', 20, 11, 3);
  var cR = P(w, 'belt1', 20, 10, 0);
  assert.strictEqual(cR.shape, 'R');
  assert.strictEqual(feedL.shape, 'S');
  [[cL, 10.5, 10.0], [cR, 20.5, 11.0]].forEach(function (c) {
    var b = c[0];
    var p0 = S.itemPos(b, { id: 'ore_iron', p: 0, s: 0 }), p1 = S.itemPos(b, { id: 'ore_iron', p: 1, s: 0 });
    assert(Math.abs(p0.x - c[1]) < 1e-9 && Math.abs(p0.z - c[2]) < 1e-9, 'Eintritt ' + JSON.stringify(p0));
    assert(Math.abs(p1.x - (b.x + 1)) < 1e-9 && Math.abs(p1.z - (b.y + 0.5)) < 1e-9, 'Austritt ' + JSON.stringify(p1));
    assert(Math.abs(p1.a) < 1e-9, 'Blickrichtung am Ende +x');
    var cx = b.x + 1, cz = b.shape === 'L' ? b.y : b.y + 1;
    for (var p = 0; p <= 1.0001; p += 0.1) {
      var q = S.itemPos(b, { id: 'ore_iron', p: p, s: 0 });
      assert(Math.abs(Math.hypot(q.x - cx, q.z - cz) - 0.5) < 1e-9, 'nicht auf Viertelkreis');
      assert(q.x >= b.x - 1e-9 && q.x <= b.x + 1 + 1e-9 && q.z >= b.y - 1e-9 && q.z <= b.y + 1 + 1e-9);
      assert.strictEqual(q.y, 0.22);
    }
  });
  feedL.items.push({ id: 'coal', p: 0.5, s: 0 });
  run(w, 1.2);
  assert(cL.items.length === 1, 'Item auf Kurve');
  run(w, 2);
  assert(after.items.length === 1, 'Item nach Kurve weiter');
  // Vorrang: hinten > Seite
  var back = P(w, 'belt1', 29, 20, 0), mid = P(w, 'belt1', 30, 20, 0);
  P(w, 'belt1', 30, 19, 1);
  assert.strictEqual(mid.shape, 'S');
  S.remove(w, back.id);
  assert.strictEqual(mid.shape, 'L');
});

test('Splitter: gleichmäßig auf 3 Ausgänge', function () {
  var w = fresh(5);
  var st = P(w, 'storage', 2, 9, 0);
  st.inb.ore_iron = 300;
  line(w, 'belt2', 4, 10, 16, 0);
  var sp = P(w, 'splitter', 20, 10, 0);
  var f = line(w, 'belt1', 21, 10, 15, 0), l = line(w, 'belt1', 20, 9, 9, 3), r = line(w, 'belt1', 20, 11, 9, 1);
  run(w, 25);
  var a = itemsOn(f), b = itemsOn(l), c = itemsOn(r);
  assert(a + b + c > 20, 'zu wenig ' + (a + b + c));
  assert(Math.max(a, b, c) - Math.min(a, b, c) <= 1, 'ungleich ' + [a, b, c]);
  assert.strictEqual(sp.type, 'splitter');
});

test('Zusammenführer: nimmt reihum', function () {
  var w = fresh(6);
  var inA = line(w, 'belt1', 5, 10, 15, 0), inB = line(w, 'belt1', 20, 1, 9, 1), inC = line(w, 'belt1', 20, 19, 9, 3);
  P(w, 'merger', 20, 10, 0);
  var out = line(w, 'belt1', 21, 10, 25, 0);
  inA.forEach(function (b) { fill(b, 'ore_iron'); });
  inB.forEach(function (b) { fill(b, 'ore_copper'); });
  inC.forEach(function (b) { fill(b, 'coal'); });
  run(w, 12);
  var a = countItem(out, 'ore_iron'), b = countItem(out, 'ore_copper'), c = countItem(out, 'coal');
  assert(a + b + c >= 18, 'Durchsatz ' + (a + b + c));
  assert(Math.max(a, b, c) - Math.min(a, b, c) <= 1, 'nicht reihum ' + [a, b, c]);
  checkSpacing(out);
});

test('Strom: Mangel, ohne Netz, Kraftwerk mit Kohle', function () {
  var w = fresh(7);
  var sm = [P(w, 'smelter', 41, 47, 0), P(w, 'smelter', 53, 47, 0), P(w, 'smelter', 47, 41, 0), P(w, 'smelter', 47, 53, 0)];
  var far = P(w, 'smelter', 5, 5, 0);
  sm.concat([far]).forEach(function (b) { S.setRecipe(w, b.id, 'r_ingot_iron'); });
  function feed() { sm.concat([far]).forEach(function (b) { b.inb.ore_iron = 4; if (b.outb) b.outb.n = 0; }); }
  for (var i = 0; i < 200; i++) { feed(); S.tick(w, DT); }
  assert.strictEqual(w.power.demand, 16);
  assert(Math.abs(w.power.sat - 0.75) < 1e-9, 'sat ' + w.power.sat);
  assert(Math.abs(sm[0].sat - 0.75) < 1e-9);
  var made = w.stats.made.ingot_iron;
  assert(made >= 11 && made <= 15, 'langsamer: ' + made);
  assert.strictEqual(far.sat, 0);
  assert(!far.on && far.prog === 0, 'ohne Netz kein Fortschritt');
  assert(w.events.some(function (e) { return e.t === 'nopower' && e.area === 'top'; }));
  // Kraftwerk
  var pl = P(w, 'plant', 52, 52, 0);
  pl.inb.coal = 10;
  w.stats.made = {};
  for (i = 0; i < 200; i++) { feed(); S.tick(w, DT); }
  assert.strictEqual(w.power.supply, 42);
  assert.strictEqual(w.power.sat, 1);
  assert(w.stats.made.ingot_iron >= 16, 'volle Leistung ' + w.stats.made.ingot_iron);
  assert.strictEqual(pl.inb.coal, 8, 'Kohle nach 10 s: ' + pl.inb.coal);
  // Kein Bedarf -> keine Kohle verbrennen
  sm.forEach(function (b) { b.inb = {}; });
  run(w, 12);
  var c0 = pl.inb.coal;
  run(w, 20);
  assert.strictEqual(pl.inb.coal, c0);
  assert(!pl.on);
});

test('Meilenstein: liefern, msReady, claim, Freischaltung, Belohnung', function () {
  var w = fresh(8);
  w.unlocked = { belt1: true, storage: true };
  var st = P(w, 'storage', 40, 47, 0);
  st.inb.ingot_iron = 40;
  line(w, 'belt1', 42, 48, 4, 0);
  var e0 = w.earned;
  run(w, 40);
  assert.strictEqual(w.msProg.ingot_iron, 30);
  assert.strictEqual(w.msReady, true);
  assert.strictEqual(w.events.filter(function (e) { return e.t === 'ready'; }).length, 1);
  assert.strictEqual(w.events.filter(function (e) { return e.t === 'deliver'; }).length, 30);
  assert(Math.abs(w.earned - e0 - 15) < 1e-9, 'Überschuss 50 %: ' + (w.earned - e0));
  var m0 = w.money;
  assert(!w.unlocked.press);
  assert(S.claimMilestone(w));
  assert.strictEqual(w.money, m0 + 300);
  assert(w.unlocked.press && w.unlocked.farm && w.unlocked.r_rod);
  assert.strictEqual(w.ms, 2);
  assert.deepStrictEqual(w.msProg, {});
  assert(!S.claimMilestone(w));
  assert(w.events.some(function (e) { return e.t === 'milestone' && e.ms === 1; }));
  assert(S.MILESTONES[2].need.wheat === 40 && S.MILESTONES[2].unlock.indexOf('r_biofuel') >= 0);
  w.ms = 7; w.msReady = true;
  assert(S.claimMilestone(w));
  assert.strictEqual(w.ms, S.MILESTONES.length);
});

test('canPlace-Gründe', function () {
  var w = S.createWorld(9), T = w.areas.top;
  assert.strictEqual(S.canPlace(w, 'top', 'press', 10, 10, 0).why, 'Gesperrt');
  assert.strictEqual(S.canPlace(w, 'top', 'hq', 10, 10, 0).why, 'Gesperrt');
  assert.strictEqual(S.canPlace(w, 'top', 'drill', 10, 10, 0).why, 'Gesperrt', 'Großbohrer erst ab Meilenstein 1');
  assert.strictEqual(S.canPlace(w, 'top', 'drill2', 95, 95, 0).why, 'Außerhalb');
  assert.strictEqual(S.canPlace(w, 'top', 'belt1', 1, 1, 0).why, 'Gelände gesperrt');
  assert.strictEqual(S.canPlace(w, 'top', 'belt1', 47, 47, 0).why, 'Kein Platz');
  assert.strictEqual(S.canPlace(w, 'top', 'drill2', 52, 46, 0).why, 'Kein Erz');
  assert.strictEqual(S.canPlace(w, 'top', 'drill1', 52, 46, 0).why, 'Kein Erz');
  assert.strictEqual(S.canPlace(w, 'c_coal', 'belt1', 10, 10, 0).why, 'Gebiet gesperrt');
  assert.strictEqual(S.canPlace(w, 'nix', 'belt1', 10, 10, 0).why, 'Gebiet gesperrt');
  w.unlocked.farm = true;
  T.terr[47 * 96 + 53] = 0;
  assert.strictEqual(S.canPlace(w, 'top', 'farm', 52, 46, 0).why, 'Kein Ackerboden');
  T.terr[47 * 96 + 53] = 2;
  assert.strictEqual(S.canPlace(w, 'top', 'belt1', 53, 47, 0).why, 'Gelände gesperrt');
  T.terr[47 * 96 + 53] = 0;
  var m = w.money;
  w.money = 0;
  assert.strictEqual(S.canPlace(w, 'top', 'belt1', 53, 47, 0).why, 'Zu teuer');
  w.money = m;
  assert.deepStrictEqual(S.canPlace(w, 'top', 'belt1', 53, 47, 0), { ok: true, why: '' });
  // Bohrer in der Eisenhöhle auf Erz
  var C = w.areas.c_iron, spot = null;
  for (var i = 0; i < C.W * C.H && !spot; i++) {
    var x = i % C.W, y = (i / C.W) | 0;
    if (C.ore[i] && S.canPlace(w, 'c_iron', 'drill2', x, y, 0).ok) spot = [x, y];
  }
  assert(spot, 'Bohrerplatz in Eisenhöhle');
  var d = S.place(w, 'c_iron', 'drill2', spot[0], spot[1], 0);
  assert(d && d.area === 'c_iron' && d.ore === 1 && d.rate > 0);
  assert.strictEqual(S.at(w, 'c_iron', spot[0] + 1, spot[1] + 1), d);
  assert.strictEqual(S.at(w, 'top', spot[0] + 1, spot[1] + 1) === d, false);
});

test('Abriss-Erstattung, Drehen, feste Gebäude', function () {
  var w = fresh(10), m = w.money;
  var sm = P(w, 'smelter', 10, 10, 0);
  assert.strictEqual(w.money, m - 60);
  assert(S.remove(w, sm.id));
  assert.strictEqual(w.money, m);
  assert.strictEqual(S.at(w, 'top', 11, 11), null);
  var hq = S.at(w, 'top', 47, 47);
  assert(!S.remove(w, hq.id) && !S.rotate(w, hq.id));
  var st = P(w, 'storage', 20, 20, 0);
  assert(st.w === 2 && st.h === 3);
  assert(S.rotate(w, st.id));
  assert(st.w === 3 && st.h === 2 && st.r === 1);
  P(w, 'belt1', 20, 22, 0);
  assert(!S.rotate(w, st.id), 'Drehung blockiert');
  var w2 = S.createWorld(10), lt = w2.list.filter(function (b) { return b.type === 'lift_top'; })[0];
  assert(!S.remove(w2, lt.id) && !S.rotate(w2, lt.id));
  var v = w.ver;
  var sm2 = P(w, 'press', 30, 10, 0);
  assert(w.ver > v);
  assert(S.setRecipe(w, sm2.id, 'r_rod'));
  assert(!S.setRecipe(w, sm2.id, 'r_ingot_iron'));
  assert.strictEqual(S.recipesFor(w, 'press').length, 7);
});

test('Höhle → Aufzug → Oberfläche (6/s, Puffer 40, Strom über Aufzug)', function () {
  var w = S.createWorld(11);
  w.money = 1e6;
  for (var k in S.BUILD) w.unlocked[k] = true;
  var C = w.areas.c_iron, L = C.lift, T = w.areas.top;
  var dn = S.at(w, 'c_iron', L.x + 1, L.y + 1), up = w.blds[dn.pair];
  assert.strictEqual(dn.type, 'lift_down'); assert.strictEqual(up.type, 'lift_top'); assert.strictEqual(up.link, 'c_iron');
  for (var x = L.x - 5; x < L.x; x++) for (var y = L.y - 1; y <= L.y + 3; y++) C.terr[y * C.W + x] = 0;
  var feed = line(w, 'belt3', L.x - 5, L.y + 1, 5, 0, 'c_iron');
  feed.forEach(function (b) { fill(b, 'ore_iron'); });
  run(w, 1);
  var q1 = up.q.length;
  assert(q1 >= 4 && q1 <= 7, 'Aufzug-Rate ' + q1);
  run(w, 4);
  assert.strictEqual(up.q.length, 15);
  assert.strictEqual(up.inb.ore_iron, 15);
  // Ausgang oben: Band vor den Höhleneingang
  var o = S.ports(up)[0];
  assert.strictEqual(o.kind, 'out');
  var bx = o.x + S.DIR[o.dir][0], by = o.y + S.DIR[o.dir][1];
  for (var i = 0; i < 12; i++) T.terr[(by + S.DIR[o.dir][1] * i) * 96 + bx + S.DIR[o.dir][0] * i] = 0;
  var out = line(w, 'belt3', bx, by, 12, o.dir, 'top');
  run(w, 4);
  assert.strictEqual(up.q.length + itemsOn(out), 15);
  assert(itemsOn(out) >= 12);
  var cnt = 0;
  S.forEachItem(w, 'top', function () { cnt++; });
  assert.strictEqual(cnt, itemsOn(out));
  cnt = 0;
  S.forEachItem(w, 'c_iron', function () { cnt++; });
  assert.strictEqual(cnt, 0);
  // Puffer 40
  feed.forEach(function (b) { b.items.length = 0; });
  up.q.length = 0; up.inb = {};
  out.forEach(function (b) { S.remove(w, b.id); });
  for (i = 0; i < 20; i++) { feed.forEach(function (b) { if (!b.items.length) fill(b, 'ore_iron'); }); run(w, 1); }
  assert.strictEqual(up.q.length, 40);
  // Strom über den Aufzug
  for (x = L.x + 3; x < L.x + 7; x++) for (y = L.y; y < L.y + 3; y++) { C.terr[y * C.W + x] = 0; if (x > L.x + 3) C.ore[y * C.W + x] = 1; }
  var dr = P(w, 'drill', L.x + 4, L.y, 0, 'c_iron');
  run(w, 0.5);
  assert.strictEqual(dr.sat, 0, 'ohne Verbindung zum HQ kein Strom');
  var mx = Math.floor((up.x + 1.5 + 48.5) / 2), my = Math.floor((up.y + 1.5 + 48.5) / 2);
  T.terr[my * 96 + mx] = 0;
  P(w, 'pole', mx, my, 0);
  run(w, 0.5);
  assert.strictEqual(dr.sat, 1, 'Strom über Aufzug-Paar');
  run(w, 6);
  assert(w.stats.made.ore_iron >= 2);
});

test('Gesperrte Höhle freischalten', function () {
  var w = S.createWorld(12);
  var dn = w.list.filter(function (b) { return b.type === 'lift_down' && b.area === 'c_coal'; })[0];
  w.money = 5000;
  assert(!S.openArea(w, 'c_coal'), 'ms zu niedrig');
  assert(!S.openArea(w, 'c_iron'), 'schon offen');
  assert(!S.openArea(w, 'top'));
  w.ms = 2;
  w.money = 100;
  assert(!S.openArea(w, 'c_coal'), 'zu teuer');
  w.money = 2000;
  assert(S.openArea(w, 'c_coal'));
  assert.strictEqual(w.money, 500);
  assert(w.areas.c_coal.open);
  assert(w.events.some(function (e) { return e.t === 'open' && e.area === 'c_coal'; }));
  assert.notStrictEqual(S.canPlace(w, 'c_coal', 'belt1', dn.x - 1, dn.y + 1, 0).why, 'Gebiet gesperrt');
  assert(S.openArea(w, 'c_copper'));
  assert.strictEqual(w.money, 100);
  var ser = S.serialize(w);
  assert.strictEqual(ser.areas.c_coal.open, true);
  assert.strictEqual(ser.areas.c_stone.open, false);
  var w2 = S.deserialize(JSON.parse(JSON.stringify(ser)));
  assert(w2.areas.c_coal.open && !w2.areas.c_stone.open);
});

test('Farm auf Ackerboden, Bio-Brikett im Kraftwerk', function () {
  var w = fresh(13), T = w.areas.top;
  for (var y = 44; y < 47; y++) for (var x = 52; x < 55; x++) T.terr[y * 96 + x] = 1;
  var f = P(w, 'farm', 52, 44, 0);
  run(w, 20);
  var made = w.stats.made.wheat;
  assert(made >= 4 && made <= 5, 'Weizen ' + made);
  assert.strictEqual(f.outb.item, 'wheat');
  var pr = P(w, 'press', 55, 44, 0);
  P(w, 'pole', 56, 48, 0);
  assert(S.setRecipe(w, pr.id, 'r_biofuel'));
  run(w, 20);
  assert(w.stats.made.biofuel >= 1, 'Presse macht Bio-Brikett');
  var pl = P(w, 'plant', 40, 40, 0);
  pl.inb.biofuel = 1;
  f.outb = null;
  run(w, 5);
  assert(!pl.inb.biofuel && pl.fuel > 4 && pl.fuel < 5.1, 'Brennzeit Bio ' + pl.fuel);
  run(w, 6);
  assert.strictEqual(pl.fuel, 0);
});

test('Speichern/Laden: gleiches Verhalten, kompakt', function () {
  var w = fresh(14, true), A = w.areas.top;
  A.ore[54 * 96 + 37] = 1;
  P(w, 'drill', 36, 53, 0);
  line(w, 'belt1', 39, 54, 3, 0);
  P(w, 'smelter', 42, 53, 0);
  line(w, 'belt1', 45, 54, 3, 0);
  P(w, 'sell', 48, 53, 0);
  P(w, 'pole', 40, 56, 0);
  var st = P(w, 'storage', 2, 9, 0);
  st.inb.ore_copper = 200;
  line(w, 'belt2', 4, 10, 16, 0);
  P(w, 'splitter', 20, 10, 0);
  line(w, 'belt1', 21, 10, 6, 0); line(w, 'belt1', 20, 9, 5, 3); line(w, 'belt1', 20, 11, 5, 1);
  var pl = P(w, 'plant', 56, 40, 0);
  pl.inb.coal = 5;
  run(w, 13.37);
  var txt = JSON.stringify(S.serialize(w)), o = JSON.parse(txt);
  assert(o.v === S.SAVE_VERSION && S.SAVE_VERSION === 3 && !o.ore && !o.grid && o.areas);
  var w2 = S.deserialize(o), w3 = S.deserialize(JSON.parse(txt));
  // Test-Erz auf der Oberfläche wird nicht gespeichert (Erz kommt aus seed)
  w2.areas.top.ore[54 * 96 + 37] = 1; w3.areas.top.ore[54 * 96 + 37] = 1;
  assert.strictEqual(w2.list.length, w.list.length);
  for (var k in w.areas) assert.deepStrictEqual(Array.from(w2.areas[k].grid), Array.from(w.areas[k].grid));
  w.list.forEach(function (b, i) {
    var c = w2.list[i];
    assert(c.id === b.id && c.type === b.type && c.area === b.area && c.x === b.x && c.r === b.r && c.shape === b.shape && c.recipe === b.recipe);
    assert.deepStrictEqual(c.inb, b.inb);
    if (b.items) assert.strictEqual(c.items.length, b.items.length);
  });
  run(w, 30); run(w2, 30); run(w3, 30);
  assert.strictEqual(JSON.stringify(S.serialize(w2)), JSON.stringify(S.serialize(w3)), 'Laden deterministisch');
  assert(Math.abs(w.earned - w2.earned) <= 3, 'earned ' + w.earned + ' vs ' + w2.earned);
  assert.strictEqual(w2.stats.made.ore_iron >= w.stats.made.ore_iron - 1, true);
  assert.strictEqual(pl.inb.coal, w2.list.filter(function (b) { return b.type === 'plant'; })[0].inb.coal);
  var tot = function (W) { var n = 0; W.list.forEach(function (b) { if (b.items) n += b.items.length; }); return n; };
  assert(Math.abs(tot(w) - tot(w2)) <= 2, 'Items ' + tot(w) + ' vs ' + tot(w2));
  assert.strictEqual(S.deserialize({ v: 999 }), null);
});

// ---------------------------------------------------------------
test('Bohrer in drei Größen: Kosten, Rate nach Anteil der Erzfelder, Kein Erz', function () {
  var w = fresh(20), A = w.areas.top;
  assert.deepStrictEqual([S.BUILD.drill1.len, S.BUILD.drill1.cost, S.BUILD.drill1.power, S.BUILD.drill1.rate], [1, 25, 1, 0.2]);
  assert.deepStrictEqual([S.BUILD.drill2.len, S.BUILD.drill2.cost, S.BUILD.drill2.power, S.BUILD.drill2.rate], [2, 60, 2, 0.5]);
  assert.deepStrictEqual([S.BUILD.drill.len, S.BUILD.drill.cost, S.BUILD.drill.power, S.BUILD.drill.rate], [3, 150, 4, 1]);
  assert.deepStrictEqual(S.BUILD.drill1.outs, [[0, 0, 0]]);
  assert.deepStrictEqual(S.BUILD.drill2.outs, [[1, 0, 0]]);
  function ore(x, y, k) { A.ore[y * 96 + x] = k; }
  ['drill1', 'drill2', 'drill'].forEach(function (t) { assert.strictEqual(S.canPlace(w, 'top', t, 30, 30, 0).why, 'Kein Erz'); });
  // drill1 auf einem Erzfeld
  ore(30, 30, 4);
  var d1 = P(w, 'drill1', 30, 30, 0);
  assert(d1.ore === 4 && Math.abs(d1.rate - 0.2) < 1e-12);
  // drill2: 2× Kupfer, 1× Eisen → Kupfer, 2/4 von 0.5
  ore(40, 30, 2); ore(41, 31, 2); ore(41, 30, 1);
  var d2 = P(w, 'drill2', 40, 30, 0);
  assert(d2.ore === 2 && Math.abs(d2.rate - 0.25) < 1e-12, JSON.stringify([d2.ore, d2.rate]));
  // drill (3×3): 3 Kohlefelder am Rand, Mitte leer → 1/3
  ore(50, 30, 3); ore(52, 32, 3); ore(50, 32, 3);
  var d3 = P(w, 'drill', 50, 30, 0);
  assert(d3.ore === 3 && Math.abs(d3.rate - 1 / 3) < 1e-12);
  // Gleichstand → kleinere Erznummer
  ore(60, 30, 2); ore(61, 30, 1);
  assert.strictEqual(P(w, 'drill2', 60, 30, 0).ore, 1);
  // Drehen behält Erz und Rate
  assert(S.rotate(w, d2.id));
  assert(d2.ore === 2 && Math.abs(d2.rate - 0.25) < 1e-12);
  // Förderung messen: volle Felder, Ausgang auf Bänder zum Verkauf
  var w2 = fresh(21), B = w2.areas.top, x, y;
  for (y = 20; y < 23; y++) for (x = 10; x < 13; x++) B.ore[y * 96 + x] = 1;
  for (y = 30; y < 32; y++) for (x = 10; x < 12; x++) B.ore[y * 96 + x] = 2;
  B.ore[40 * 96 + 10] = 3;
  P(w2, 'drill', 10, 20, 0); line(w2, 'belt2', 13, 21, 4, 0); P(w2, 'sell', 17, 20, 0);
  P(w2, 'drill2', 10, 30, 0); line(w2, 'belt1', 12, 30, 4, 0); P(w2, 'sell', 16, 29, 0);
  P(w2, 'drill1', 10, 40, 0); line(w2, 'belt1', 11, 40, 4, 0); P(w2, 'sell', 15, 39, 0);
  P(w2, 'pole', 9, 26, 0); P(w2, 'pole', 9, 36, 0); P(w2, 'pole', 9, 45, 0); P(w2, 'pole', 9, 16, 0);
  P(w2, 'pole', 20, 47, 0); P(w2, 'pole', 31, 47, 0); P(w2, 'pole', 41, 47, 0);
  run(w2, 20);
  var s0 = [sold(w2, 'ore_iron'), sold(w2, 'ore_copper'), sold(w2, 'coal')];
  run(w2, 40);
  var r = [(sold(w2, 'ore_iron') - s0[0]) / 40, (sold(w2, 'ore_copper') - s0[1]) / 40, (sold(w2, 'coal') - s0[2]) / 40];
  assert(Math.abs(r[0] - 1) < 0.06 && Math.abs(r[1] - 0.5) < 0.04 && Math.abs(r[2] - 0.2) < 0.03, 'Raten ' + r);
  assert.strictEqual(w2.power.demand, 7);
  // Ohne Erz (nachträglich entfernt) fördert ein Bohrer nichts
  var w3 = fresh(22), Cc = w3.areas.top;
  Cc.ore[10 * 96 + 10] = 1;
  var dd = P(w3, 'drill1', 10, 10, 0);
  Cc.ore[10 * 96 + 10] = 0; w3.ver++;
  run(w3, 10);
  assert(dd.rate === 0 && !dd.outb && !w3.stats.made.ore_iron);
});

// Ecken eines Feld-Bereichs zählen: Rechteck = 4, L-Form = 6
function corners(set, W, H) {
  var n = 0;
  for (var y = -1; y < H; y++) for (var x = -1; x < W; x++) {
    var a = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(function (p) { return p[0] >= 0 && p[1] >= 0 && p[0] < W && p[1] < H && set[p[1] * W + p[0]] ? 1 : 0; });
    var s = a[0] + a[1] + a[2] + a[3];
    if (s === 1 || s === 3) n++;
    else if (s === 2 && a[0] === a[3]) n += 2;
  }
  return n;
}
// Zusammenhangskomponenten (4er-Nachbarschaft) einer Feldmenge
function comps(A, pred) {
  var lab = new Int32Array(A.W * A.H), out = [];
  for (var i = 0; i < A.W * A.H; i++) {
    if (!pred(i) || lab[i]) continue;
    var c = { cells: [], set: new Uint8Array(A.W * A.H) }, st = [i];
    lab[i] = out.length + 1;
    while (st.length) {
      var j = st.pop(), x = j % A.W, y = (j / A.W) | 0;
      c.cells.push(j); c.set[j] = 1;
      for (var d = 0; d < 4; d++) {
        var nx = x + S.DIR[d][0], ny = y + S.DIR[d][1], k = ny * A.W + nx;
        if (nx < 0 || ny < 0 || nx >= A.W || ny >= A.H || lab[k] || !pred(k)) continue;
        lab[k] = out.length + 1; st.push(k);
      }
    }
    var sx = 0, sy = 0;
    c.cells.forEach(function (j) { sx += j % A.W + 0.5; sy += ((j / A.W) | 0) + 0.5; });
    c.cx = sx / c.cells.length; c.cy = sy / c.cells.length;
    out.push(c);
  }
  return { list: out, lab: lab };
}

test('Gelände: Acker und Erz als Rechtecke, Höhlen 64×64 mit breiten Gängen, Vorkommen verteilt', function () {
  for (var seed = 1; seed <= 25; seed++) {
    var w = S.createWorld(seed), T = w.areas.top, i, k;
    // Acker: 4–6 Felder, Rechteck oder L, auf freiem Boden (keine Sperre daneben, keine Gebäude)
    var ac = comps(T, function (j) { return T.terr[j] === 1; });
    assert(ac.list.length >= 4 && ac.list.length <= 6, 'Ackerflächen ' + ac.list.length + ' seed ' + seed);
    ac.list.forEach(function (c) {
      var n = corners(c.set, T.W, T.H);
      assert(n === 4 || n === 6, 'Acker nicht rechteckig (' + n + ' Ecken) seed ' + seed);
      c.cells.forEach(function (j) {
        assert(!T.grid[j], 'Gebäude auf Acker');
        for (var d = 0; d < 4; d++) assert(T.terr[j + S.DIR[d][0] + S.DIR[d][1] * T.W] <= 1, 'Acker grenzt an Sperre');
      });
    });
    var inR = 0;
    T.rects.forEach(function (r) { assert(r.w >= 3 && r.h >= 3); inR += r.w * r.h; });
    // rects beschreibt genau den Acker
    var mark = new Uint8Array(T.W * T.H);
    T.rects.forEach(function (r) { for (var y = r.y; y < r.y + r.h; y++) for (var x = r.x; x < r.x + r.w; x++) mark[y * T.W + x] = 1; });
    for (i = 0; i < T.W * T.H; i++) assert.strictEqual(mark[i], T.terr[i] === 1 ? 1 : 0, 'rects ≠ Acker');
    for (k = 1; k < S.AREAS.length; k++) {
      var C = w.areas[S.AREAS[k].id], L = C.lift, kind = S.AREAS[k].ore;
      assert(C.W === 64 && C.H === 64);
      var oc = comps(C, function (j) { return C.ore[j] > 0; });
      assert(oc.list.length >= 5 && oc.list.length <= 8, 'Vorkommen ' + oc.list.length + ' seed ' + seed + ' ' + C.id);
      var quad = {}, nearLift = false;
      oc.list.forEach(function (c) {
        var n = corners(c.set, C.W, C.H);
        assert(n === 4 || n === 6, 'Erz nicht rechteckig (' + n + ') seed ' + seed);
        assert(c.cells.length >= 16, 'Vorkommen zu klein');
        quad[(c.cx < 32 ? 0 : 1) + (c.cy < 32 ? 0 : 2)] = 1;
        c.cells.forEach(function (j) {
          var x = j % C.W, y = (j / C.W) | 0;
          assert(C.terr[j] === 0 && C.ore[j] === kind && !C.grid[j]);
          if (x >= L.x - 6 && x < L.x + 9 && y >= L.y - 6 && y < L.y + 9) nearLift = true;
          // Abstand ≥ 4 zu anderen Vorkommen
          for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
            var xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= C.W || yy >= C.H) continue;
            var l = oc.lab[yy * C.W + xx];
            assert(!l || l === oc.lab[j], 'Vorkommen zu nah beieinander seed ' + seed);
          }
        });
      });
      assert(nearLift, 'kein Vorkommen am Aufzug seed ' + seed + ' ' + C.id);
      assert(Object.keys(quad).length >= 3, 'Vorkommen nicht verteilt seed ' + seed + ' ' + C.id);
      // Gänge ≥ 5 breit: ein 5×5-Feld erreicht vom Aufzug aus jedes Vorkommen
      var ok = new Uint8Array(C.W * C.H), seen = new Uint8Array(C.W * C.H), st = [];
      for (var y0 = 0; y0 + 5 <= C.H; y0++) for (var x0 = 0; x0 + 5 <= C.W; x0++) {
        var good = true;
        for (var yy = y0; yy < y0 + 5 && good; yy++) for (var xx = x0; xx < x0 + 5; xx++) if (C.terr[yy * C.W + xx]) { good = false; break; }
        ok[y0 * C.W + x0] = good ? 1 : 0;
        if (good && x0 <= L.x + 2 && x0 + 4 >= L.x && y0 <= L.y + 2 && y0 + 4 >= L.y && !st.length) { st.push(y0 * C.W + x0); seen[y0 * C.W + x0] = 1; }
      }
      assert(st.length, 'kein 5×5-Platz am Aufzug');
      while (st.length) {
        var q = st.pop(), qx = q % C.W, qy = (q / C.W) | 0;
        for (var d = 0; d < 4; d++) {
          var nx = qx + S.DIR[d][0], ny = qy + S.DIR[d][1], nj = ny * C.W + nx;
          if (nx < 0 || ny < 0 || nx >= C.W || ny >= C.H || seen[nj] || !ok[nj]) continue;
          seen[nj] = 1; st.push(nj);
        }
      }
      var reach = new Uint8Array(C.W * C.H);
      for (i = 0; i < C.W * C.H; i++) if (seen[i]) for (var ry = 0; ry < 5; ry++) for (var rx = 0; rx < 5; rx++) reach[i + ry * C.W + rx] = 1;
      oc.list.forEach(function (c) {
        assert(c.cells.some(function (j) { return reach[j]; }), 'Vorkommen nicht über breiten Gang erreichbar seed ' + seed + ' ' + C.id);
      });
    }
  }
});

// Mit der vorherigen sim.js (Speicherversion 2) erzeugt: 2 Großbohrer in der Eisenhöhle, Bänder/Schmelze/Mast oben
var V2_SAVE = '{"v":2,"seed":4242,"ver":9,"nextId":17,"money":4429,"earned":0,"time":5,"ms":2,"msProg":{},"msReady":0,"unlocked":["belt1","drill","smelter","sell","pole","r_ingot_iron","r_ingot_copper","press","farm","belt2"],"stats":{"sold":[],"made":[]},"areas":{"top":{"open":true},"c_iron":{"open":true},"c_copper":{"open":true},"c_coal":{"open":false},"c_stone":{"open":false}},"b":[[1,12,0,46,46,0],[2,14,0,61,52,2],[3,15,1,29,19,0,0,0,0,0,0,[0,0,0,0,0,1]],[4,14,0,41,68,3],[5,15,2,18,29,0,0,0,0,0,0,[0,0,0,0,0,1]],[6,14,0,19,37,0],[7,15,3,17,21,0,0,0,0,0,0,[0,0,0,0,0,1]],[8,14,0,49,17,1],[9,15,4,19,24,0,0,0,0,0,0,[0,0,0,0,0,1]],[10,6,1,27,3,0],[11,6,1,30,4,0],[12,0,0,44,44,0],[13,0,0,45,44,0],[14,7,0,40,47,0,0,[0,2]],[15,11,0,45,52,0],[16,0,0,45,5,0]]}';
test('Laden eines v2-Stands: Umstellung auf neues Gelände, Erstattung', function () {
  var o = JSON.parse(V2_SAVE);
  // zusätzlich: Band auf gesperrtem Rand und ein Band, das mit dem Mast kollidiert
  o.b.push([40, 0, 0, 1, 1, 0], [41, 0, 0, 45, 52, 0]);
  o.nextId = 42;
  var w = S.deserialize(o);
  assert(w, 'v2 lädt');
  assert.strictEqual(w.ms, 2);
  assert(w.areas.c_copper.open && !w.areas.c_coal.open);
  assert(w.unlocked.drill1 && w.unlocked.drill2 && w.unlocked.drill && w.unlocked.press && w.unlocked.farm);
  // feste Gebäude neu gesetzt
  var hq = w.list.filter(function (b) { return b.type === 'hq'; });
  assert(hq.length === 1 && hq[0].x === 46 && hq[0].y === 46);
  ['c_iron', 'c_copper', 'c_coal', 'c_stone'].forEach(function (id) {
    var dn = w.list.filter(function (b) { return b.type === 'lift_down' && b.area === id; });
    assert(dn.length === 1 && dn[0].x === w.areas[id].lift.x && dn[0].y === w.areas[id].lift.y);
    assert.strictEqual(w.blds[dn[0].pair].type, 'lift_top');
  });
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'lift_top'; }).length, 4);
  // eigene Gebäude: übernommen oder erstattet
  var kept = 0, refund = 0;
  o.b.forEach(function (a) {
    var t = S.BUILD[['belt1', 'belt2', 'belt3', 'splitter', 'merger', 'storage', 'drill', 'smelter', 'press', 'assembler', 'plant', 'pole', 'hq', 'sell', 'lift_top', 'lift_down', 'farm'][a[1]]];
    if (t.fixed) return;
    var b = w.blds[a[0]];
    if (b && b.type === t.id && b.x === a[3] && b.y === a[4] && b.r === a[5]) kept++;
    else refund += t.id === 'drill' ? 50 : t.cost;
  });
  assert(w.blds[12] && w.blds[13] && w.blds[15], 'Bänder und Mast am HQ bleiben');
  assert.deepStrictEqual(w.blds[14].inb, { ore_iron: 2 });
  assert(!w.blds[40] && !w.blds[41], 'unpassende Bänder entfernt');
  assert(refund >= 2, 'Erstattung ' + refund);
  assert.strictEqual(w.refund, refund);
  assert(Math.abs(w.money - (4429 + refund)) < 1e-9, 'Geld ' + w.money);
  assert.strictEqual(w.list.length, 9 + kept);
  // alles Übernommene passt aufs neue Gelände, Raster stimmt
  w.list.forEach(function (b) {
    var A = w.areas[b.area];
    for (var y = b.y; y < b.y + b.h; y++) for (var x = b.x; x < b.x + b.w; x++) {
      assert(A.terr[y * A.W + x] <= 1, b.type + ' auf gesperrtem Gelände');
      assert.strictEqual(A.grid[y * A.W + x], b.id);
    }
    if (b.type === 'drill' || b.type === 'drill1' || b.type === 'drill2') assert(b.rate > 0);
  });
  run(w, 5);
  var o3 = JSON.parse(JSON.stringify(S.serialize(w)));
  assert.strictEqual(o3.v, 3);
  var w3 = S.deserialize(o3);
  assert.strictEqual(w3.list.length, w.list.length);
  assert.strictEqual(w3.money, Math.round(w.money * 100) / 100);
  assert.strictEqual(S.deserialize({ v: 1, b: [] }), null);
});

test('Leistung: 300 Gebäude und 1500 Items', function () {
  function ring(w, ox, oy, k, type) {
    var bs = [], x, y;
    for (x = ox; x < ox + k - 1; x++) bs.push(P(w, type, x, oy, 0));
    for (y = oy; y < oy + k - 1; y++) bs.push(P(w, type, ox + k - 1, y, 1));
    for (x = ox + k - 1; x > ox; x--) bs.push(P(w, type, x, oy + k - 1, 2));
    for (y = oy + k - 1; y > oy; y--) bs.push(P(w, type, ox, y, 3));
    bs.forEach(function (b, i) {
      if (i % 2) b.items.push({ id: 'ore_iron', p: 0.8, s: 0 }, { id: 'coal', p: 0.45, s: 0 }, { id: 'plate', p: 0.1, s: 0 });
      else b.items.push({ id: 'ore_copper', p: 0.7, s: 0 }, { id: 'screw', p: 0.3, s: 0 });
    });
    return bs;
  }
  function measure(w, label) {
    run(w, 10);
    var n = 400, t0 = process.hrtime.bigint();
    for (var i = 0; i < n; i++) S.tick(w, DT);
    var ms = Number(process.hrtime.bigint() - t0) / 1e6 / n, items = 0;
    w.list.forEach(function (b) { if (b.items) items += b.items.length; });
    var size = JSON.stringify(S.serialize(w)).length;
    console.log('  ' + label + ': ' + w.list.length + ' Gebäude, ' + items + ' Items, ' + ms.toFixed(3) + ' ms/Tick, Speicherstand ' + size + ' Zeichen');
    return { ms: ms, size: size, items: items };
  }
  // A: 300 Gebäude gemischt (Produktionslinien + Bandringe mit Items)
  var w = fresh(15), A = w.areas.top, i;
  for (i = 0; i < 6; i++) {
    var y = 4 + i * 4;
    A.ore[(y + 1) * 96 + 3] = 1 + (i % 2);
    P(w, 'drill', 2, y, 0); line(w, 'belt2', 5, y + 1, 3, 0); P(w, 'smelter', 8, y, 0);
    line(w, 'belt2', 11, y + 1, 3, 0); P(w, 'sell', 14, y, 0); P(w, 'pole', 6, y + 3, 0);
  }
  var nr = 0;
  for (var gy = 0; gy < 10 && w.list.length < 300; gy++) for (var gx = 0; gx < 10 && w.list.length < 300; gx++) {
    var ox = 20 + gx * 7, oy = 2 + gy * 7;
    if (ox + 6 > 94 || oy + 6 > 94) continue;
    var free = true;
    for (var yy = oy; yy < oy + 6 && free; yy++) for (var xx = ox; xx < ox + 6; xx++) if (A.grid[yy * 96 + xx]) { free = false; break; }
    if (!free || w.list.length + 20 > 300) continue;
    ring(w, ox, oy, 6, 'belt' + (1 + nr % 3)); nr++;
  }
  while (w.list.length < 300) P(w, 'pole', 2 + (w.list.length % 10), 60 + ((w.list.length / 10) | 0), 0);
  var a = measure(w, 'A (gemischt)');
  // B: 1500 Items auf 600 Bändern in Ringen
  var w2 = fresh(16), B = w2.areas.top;
  for (i = 0; i < B.W * B.H; i++) B.terr[i] = 0;
  var cnt = 0;
  for (gy = 0; gy < 13 && cnt < 600; gy++) for (gx = 0; gx < 13 && cnt < 600; gx++) {
    ox = 1 + gx * 7; oy = 1 + gy * 7;
    if (ox + 6 > 95 || oy + 6 > 95 || (ox + 6 > 44 && ox < 52 && oy + 6 > 44 && oy < 52)) continue;
    ring(w2, ox, oy, 6, 'belt3'); cnt += 20;
  }
  var b = measure(w2, 'B (Bänder)');
  assert(a.ms < 2, 'zu langsam A: ' + a.ms);
  assert(b.ms < 2, 'zu langsam B: ' + b.ms);
  assert(b.items >= 1500);
  assert(a.size < 60000, 'Speicherstand zu groß: ' + a.size);
});

// ---------------------------------------------------------------
var t0 = Date.now();
tests.forEach(function (t) {
  try { t[1](); console.log('ok   ' + t[0]); }
  catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
});
if (failed) { console.log(failed + ' von ' + tests.length + ' Tests fehlgeschlagen'); process.exit(1); }
console.log('OK ' + tests.length + ' Tests (' + (Date.now() - t0) + ' ms)');
