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
      if (b.type !== 'lift_top' && b.type !== 'lift_down' && b.type !== 'dock_truck' && b.type !== 'dock_ship') return;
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
  w.ms = S.MILESTONES.length - 1; w.msReady = true;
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
  assert(o.v === S.SAVE_VERSION && S.SAVE_VERSION === 4 && !o.ore && !o.grid && o.areas);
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
  assert.strictEqual(w.list.length, 11 + kept, 'HQ, 8 Aufzüge, 2 Docks + übernommene');
  // alles Übernommene passt aufs neue Gelände, Raster stimmt
  w.list.forEach(function (b) {
    var A = w.areas[b.area];
    for (var y = b.y; y < b.y + b.h; y++) for (var x = b.x; x < b.x + b.w; x++) {
      assert(A.terr[y * A.W + x] <= 1 || b.type === 'dock_ship', b.type + ' auf gesperrtem Gelände');
      assert.strictEqual(A.grid[y * A.W + x], b.id);
    }
    if (b.type === 'drill' || b.type === 'drill1' || b.type === 'drill2') assert(b.rate > 0);
  });
  run(w, 5);
  var o3 = JSON.parse(JSON.stringify(S.serialize(w)));
  assert.strictEqual(o3.v, 4);
  var w3 = S.deserialize(o3);
  assert.strictEqual(w3.list.length, w.list.length);
  assert.strictEqual(w3.money, Math.round(w.money * 100) / 100);
  assert.strictEqual(S.deserialize({ v: 1, b: [] }), null);
});

// ---------------------------------------------------------------
// Nachtrag 3: Flüssigkeiten, Filter, Upgrade, Fluss/Straße, Aufträge
function power(w, pts) { pts.forEach(function (p) { P(w, 'pole', p[0], p[1], 0); }); }

test('Rohrnetz: Ölpumpe → Rohre → Tank → Raffinerie macht Kunststoff, Masken, Kapazität', function () {
  var w = fresh(30);
  var pump = P(w, 'oil_pump', 40, 60, 0);
  var p1 = line(w, 'pipe', 42, 60, 4, 0);
  var dang = P(w, 'pipe', 43, 61, 0);
  var tank = P(w, 'tank', 46, 60, 0);
  var p2 = line(w, 'pipe', 48, 60, 2, 0);
  var ref = P(w, 'refinery', 50, 59, 0);
  P(w, 'belt1', 53, 60, 0); P(w, 'sell', 54, 59, 0);
  power(w, [[45, 55], [44, 62], [50, 57]]);
  P(w, 'plant', 36, 52, 0).inb.coal = 10;
  power(w, [[40, 54]]);
  // Masken: Bits 1<<dir
  assert.strictEqual(p1[0].mask, 1 | 4, 'Rohr an Pumpe');
  assert.strictEqual(p1[1].mask, 1 | 2 | 4, 'T-Stück');
  assert.strictEqual(dang.mask, 8, 'Endstück');
  assert.strictEqual(p1[3].mask, 1 | 4, 'Rohr an Tank');
  assert.strictEqual(p2[0].mask, 1 | 4); assert.strictEqual(p2[1].mask, 1 | 4, 'Rohr an Raffinerie');
  var pt = S.ports(ref);
  assert(pt.some(function (q) { return q.kind === 'fin' && q.x === 50 && q.y === 60 && q.dir === 2; }));
  assert(S.ports(pump).some(function (q) { return q.kind === 'fout' && q.x === 41 && q.y === 60 && q.dir === 0; }));
  assert.strictEqual(S.ports(tank).filter(function (q) { return q.kind === 'fin'; }).length, 8);
  // Abriss aktualisiert Maske
  var v = w.ver;
  S.remove(w, dang.id);
  assert.strictEqual(p1[1].mask, 1 | 4);
  assert(w.ver > v);
  dang = P(w, 'pipe', 43, 61, 0);
  var fi = S.fluidInfo(w, tank.id);
  assert.deepStrictEqual(fi, { fluid: null, amt: 0, cap: 7 * 10 + 400 });
  assert.deepStrictEqual(S.fluidInfo(w, p1[0].id), fi, 'ein Netz');
  assert.strictEqual(S.fluidInfo(w, ref.id).cap, 470);
  assert(S.setRecipe(w, ref.id, 'r_plastic'));
  run(w, 10);
  assert(pump.on && pump.fst === '');
  assert.strictEqual(S.fluidInfo(w, tank.id).fluid, 'oil');
  run(w, 50);
  var made = w.stats.made.plastic || 0;
  assert(made >= 10 && made <= 16, 'Kunststoff ' + made);
  assert(sold(w, 'plastic') >= 8);
  assert(!w.stats.made.oil, 'Öl zählt nicht als Item');
  // Raffinerie braucht 0.75 Öl/s, Pumpe liefert 1/s → Netz füllt sich langsam
  var a1 = S.fluidInfo(w, tank.id).amt;
  assert(a1 > 1 && a1 < 470, 'Inhalt ' + a1);
  // Speichern/Laden behält den Netzinhalt (anteilig auf Rohre/Tank verteilt)
  var o = JSON.parse(JSON.stringify(S.serialize(w)));
  var withFl = o.b.filter(function (a) { return a[12]; });
  assert(withFl.length === 8, 'Rohre/Tank mit Inhalt ' + withFl.length);
  var w2 = S.deserialize(o), t2 = w2.list.filter(function (b) { return b.type === 'tank'; })[0];
  var f2 = S.fluidInfo(w2, t2.id);
  assert(f2.fluid === 'oil' && Math.abs(f2.amt - a1) < 0.1, 'geladen ' + f2.amt + ' statt ' + a1);
  assert.strictEqual(w2.list.filter(function (b) { return b.type === 'pipe'; })[1].mask, 7);
  // Rohr trennen: Inhalt bleibt anteilig, Raffinerie bekommt nichts mehr
  S.remove(w, p2[0].id);
  var fa = S.fluidInfo(w, tank.id), fb = S.fluidInfo(w, ref.id);
  assert.strictEqual(fa.cap, 5 * 10 + 400);
  assert(Math.abs(fa.amt - a1 * 450 / 470) < 0.5, 'Anteil ' + fa.amt);
  assert.strictEqual(fb.cap, 10);
});

test('Rohrnetz: Kapazität, voll, falsche Flüssigkeit blockiert, ohne Rohr', function () {
  var w = fresh(31);
  power(w, [[45, 55], [45, 62]]);
  var wp = P(w, 'water_pump', 40, 58, 0), pp = line(w, 'pipe', 42, 58, 3, 0);
  run(w, 1);
  assert(wp.on);
  run(w, 20);
  var fi = S.fluidInfo(w, pp[0].id);
  assert.deepStrictEqual(fi, { fluid: 'water', amt: 30, cap: 30 });
  assert(!wp.on && wp.fst === 'full', 'voll: ' + wp.fst);
  assert.strictEqual(w.power.demand, 0, 'volle Pumpe braucht keinen Strom');
  // Ölpumpe am Wassernetz wartet
  var op = P(w, 'oil_pump', 45, 57, 1);
  assert.strictEqual(S.ports(op)[0].kind, 'fout');
  var q = S.ports(op)[0];
  assert.strictEqual(S.at(w, 'top', q.x + S.DIR[q.dir][0], q.y + S.DIR[q.dir][1]), null);
  // Rohr zwischen Ölpumpe-Ausgang und Netz
  P(w, 'pipe', q.x + S.DIR[q.dir][0], q.y + S.DIR[q.dir][1], 0);
  P(w, 'pipe', 45, 59, 0); P(w, 'pipe', 44, 59, 0);
  run(w, 2);
  assert.strictEqual(op.fst, 'wrong');
  assert(!op.on);
  assert.strictEqual(S.fluidInfo(w, pp[0].id).fluid, 'water');
  // Pumpe ohne Rohr
  var lone = P(w, 'water_pump', 30, 70, 0);
  power(w, [[33, 66], [38, 58]]);
  run(w, 1);
  assert.strictEqual(lone.fst, 'nopipe');
  assert.deepStrictEqual(S.fluidInfo(w, lone.id), { fluid: null, amt: 0, cap: 0 });
  // Pumpe direkt am Tank (Port an Port)
  var tk = P(w, 'tank', 32, 70, 0);
  run(w, 2);
  assert.strictEqual(lone.fst, '');
  assert(S.fluidInfo(w, tk.id).amt > 3);
  // Pumpen nur auf Wiese an der Oberfläche
  var T = w.areas.top;
  T.terr[80 * 96 + 20] = 1;
  assert.strictEqual(S.canPlace(w, 'top', 'water_pump', 20, 80, 0).why, 'Nur auf Wiese');
  T.terr[80 * 96 + 20] = 5;
  assert.strictEqual(S.canPlace(w, 'top', 'oil_pump', 20, 80, 0).why, 'Gelände gesperrt');
  var C = w.areas.c_iron, L = C.lift;
  assert.strictEqual(S.canPlace(w, 'c_iron', 'water_pump', L.x + 3, L.y, 0).why === 'Nur an der Oberfläche' ||
    S.canPlace(w, 'c_iron', 'water_pump', L.x + 3, L.y, 0).why === 'Gelände gesperrt', true);
  var spot = null;
  for (var i = 0; i < C.W * C.H && !spot; i++) if (S.canPlace(w, 'c_iron', 'belt1', i % C.W, (i / C.W) | 0, 0).ok && S.canPlace(w, 'c_iron', 'drill2', i % C.W, (i / C.W) | 0, 0).why !== 'Gelände gesperrt' && C.terr[i + 1] === 0 && C.terr[i + C.W] === 0 && C.terr[i + C.W + 1] === 0 && !C.grid[i + 1] && !C.grid[i + C.W] && !C.grid[i + C.W + 1]) spot = i;
  assert.strictEqual(S.canPlace(w, 'c_iron', 'water_pump', spot % C.W, (spot / C.W) | 0, 0).why, 'Nur an der Oberfläche');
});

test('Mischanlage: Kalkstein + Wasser → Beton; Kraftwerk verbrennt Treibstoff', function () {
  var w = fresh(32);
  var st = P(w, 'storage', 55, 40, 0);
  st.inb.limestone = 300;
  line(w, 'belt2', 57, 41, 3, 0);
  var mx = P(w, 'mixer', 60, 40, 0);
  P(w, 'water_pump', 58, 38, 0);
  P(w, 'pipe', 60, 38, 0); P(w, 'pipe', 61, 38, 0); var pin = P(w, 'pipe', 61, 39, 0);
  assert.strictEqual(pin.mask, 2 | 8, 'Rohr zur Mischanlage (oben)');
  P(w, 'belt2', 63, 41, 0); P(w, 'sell', 64, 40, 0);
  power(w, [[55, 45], [59, 44]]);
  assert(S.setRecipe(w, mx.id, 'r_concrete_w'));
  assert.strictEqual(mx.fst, '');
  run(w, 34);
  var c = sold(w, 'concrete');
  assert(c >= 18 && c <= 25, 'Beton ' + c);
  assert(mx.inb.water <= 8 + 1e-9, 'Wasser-Puffer max 4×n');
  // falsches Rezept-Wasser: Raffinerie am Wassernetz meldet falsche Flüssigkeit
  var rf = P(w, 'refinery', 62, 34, 1);
  var fin = S.ports(rf).filter(function (q) { return q.kind === 'fin'; })[0];
  assert.deepStrictEqual([fin.x, fin.y, fin.dir], [63, 34, 3]);
  S.setRecipe(w, rf.id, 'r_fuel');
  P(w, 'pipe', 63, 33, 0); P(w, 'pipe', 62, 33, 0); P(w, 'pipe', 61, 33, 0);
  for (var y = 34; y < 38; y++) P(w, 'pipe', 61, y, 0);
  run(w, 1);
  assert.strictEqual(rf.fst, 'wrong');
  assert(!rf.inb.water);
  // Treibstoff im Kraftwerk: 20 s je Kanister, nach Kohle und Bio-Brikett
  var pl = P(w, 'plant', 40, 40, 0);
  pl.inb.fuel = 1; pl.inb.coal = 1;
  w.list.forEach(function (b) { if (b.type === 'mixer') b._want = true; });
  run(w, 1);
  assert(pl.inb.fuel === 1 && !pl.inb.coal, 'Kohle zuerst');
  assert(S.BUILD.plant && S.ITEMS.fuel.shape === 'canister' && S.ITEMS.water.fluid && S.ITEMS.oil.fluid && !S.ITEMS.plastic.fluid);
});

test('Filter: passende Sorte nach vorn, Rest reihum zur Seite; ohne Filter wie Splitter', function () {
  [true, false].forEach(function (useF) {
    var w = fresh(33);
    var feed = line(w, 'belt3', 4, 10, 16, 0);
    var ids = ['coal', 'ore_iron', 'ore_copper'], n = 0;
    feed.forEach(function (b) { b.items.push({ id: ids[n++ % 3], p: 1, s: 0 }, { id: ids[n++ % 3], p: 2 / 3, s: 0 }, { id: ids[n++ % 3], p: 1 / 3, s: 0 }); });
    var f = P(w, 'filter', 20, 10, 0);
    if (useF) {
      assert(S.setFilter(w, f.id, 'coal'));
      assert(!S.setFilter(w, f.id, 'water'), 'keine Flüssigkeit');
      assert(!S.setFilter(w, feed[0].id, 'coal'));
      assert.strictEqual(f.filter, 'coal');
    }
    var fw = line(w, 'belt3', 21, 10, 15, 0), l = line(w, 'belt3', 20, 9, 9, 3), r = line(w, 'belt3', 20, 11, 9, 1);
    run(w, 30);
    var a = itemsOn(fw), b = itemsOn(l), c = itemsOn(r);
    assert.strictEqual(a + b + c, 48);
    if (useF) {
      assert.strictEqual(countItem(fw, 'coal'), 16, 'alle Kohle vorn');
      assert.strictEqual(a, 16);
      assert.strictEqual(countItem(l, 'coal') + countItem(r, 'coal'), 0);
      assert(Math.abs(b - c) <= 1, 'Seiten ungleich ' + [b, c]);
      // Speichern behält den Filter
      var w2 = S.deserialize(JSON.parse(JSON.stringify(S.serialize(w))));
      assert.strictEqual(w2.blds[f.id].filter, 'coal');
      assert(S.setFilter(w, f.id, null) && f.filter === null);
    } else assert(Math.max(a, b, c) - Math.min(a, b, c) <= 1, 'wie Splitter ' + [a, b, c]);
  });
  assert.strictEqual(S.BUILD.filter.cost, 15);
  assert(S.MILESTONES[2].unlock.indexOf('filter') >= 0);
});

test('Band-Upgrade: Items und Drehung bleiben, Kosten-Differenz, Erstattung, Sperre', function () {
  var w = fresh(34), m = w.money;
  var st = P(w, 'storage', 10, 10, 0);
  st.inb.ore_iron = 300;
  var bs = line(w, 'belt1', 12, 11, 8, 0);
  P(w, 'sell', 20, 10, 0);
  var cv = P(w, 'belt1', 16, 12, 3);
  run(w, 10);
  var b = bs[3], its = b.items.map(function (it) { return it.id + it.p; });
  assert(its.length > 0);
  assert.deepStrictEqual(S.canUpgrade(w, b.id, 2), { ok: true, why: '', cost: 3 });
  m = w.money;
  var v = w.ver;
  assert(S.upgrade(w, b.id, 2));
  assert(b.type === 'belt2' && b.tier === 2 && b.r === 0 && b.shape === 'S');
  assert.deepStrictEqual(b.items.map(function (it) { return it.id + it.p; }), its, 'Items bleiben');
  assert.strictEqual(w.money, m - 3);
  assert(w.ver > v);
  assert(w.events.some(function (e) { return e.t === 'upgrade' && e.id === b.id && e.tier === 2; }));
  assert.strictEqual(S.canUpgrade(w, b.id, 2).why, 'Schon diese Stufe');
  assert.deepStrictEqual(S.canUpgrade(w, b.id, 3), { ok: true, why: '', cost: 8 });
  w.unlocked.belt3 = false;
  assert.strictEqual(S.canUpgrade(w, b.id, 3).why, 'Gesperrt');
  w.unlocked.belt3 = true;
  assert.strictEqual(S.canUpgrade(w, st.id, 2).why, 'Kein Band');
  assert.strictEqual(S.canUpgrade(w, b.id, 7).why, 'Ungültige Stufe');
  // Abstufen erstattet, Kurve behält Form
  m = w.money;
  assert(S.upgrade(w, b.id, 1));
  assert.strictEqual(w.money, m + 3);
  assert(S.upgrade(w, cv.id, 3));
  assert(cv.r === 3 && cv.type === 'belt3');
  var all = bs.map(function (x) { return x.id; });
  all.forEach(function (id) { S.upgrade(w, id, 3); });
  var s0 = sold(w, 'ore_iron');
  run(w, 10);
  var s1 = sold(w, 'ore_iron');
  run(w, 10);
  var r = (sold(w, 'ore_iron') - s1) / 10;
  assert(r > 6, 'schneller nach Upgrade ' + r + ' ' + s0);
  w.money = 2;
  assert.strictEqual(S.canUpgrade(w, P(w, 'belt1', 30, 30, 0).id, 3).why, 'Zu teuer');
  var o = S.serialize(w), w2 = S.deserialize(JSON.parse(JSON.stringify(o)));
  assert.strictEqual(w2.blds[b.id].type, 'belt3');
});

test('Gelände: Fluss im Osten, Kai, Landstraße von Westen, Docks, keine Kollision (25 Seeds)', function () {
  for (var seed = 1; seed <= 25; seed++) {
    var w = S.createWorld(seed * 7 + 3), T = w.areas.top, W = T.W, x, y, i;
    var R = T.river, Rd = T.road;
    assert(R && Rd && R.path.length >= 10 && Rd.path.length >= 2 && Rd.cells.length >= 30);
    assert(R.x0 >= 80 && R.x1 <= 93, 'Fluss x ' + R.x0 + '..' + R.x1);
    for (y = 0; y < T.H; y++) {
      var nw = 0, first = -1;
      for (x = 0; x < W; x++) if (T.terr[y * W + x] === 2 && x >= R.x0) { nw++; if (first < 0) first = x; }
      assert(nw >= 6, 'Fluss Zeile ' + y + ' seed ' + seed);
      for (x = first; x < first + 6; x++) assert.strictEqual(T.terr[y * W + x], 2, 'Fluss zusammenhängend');
    }
    R.path.forEach(function (p) { var yy = Math.min(T.H - 1, Math.floor(p[1])); assert.strictEqual(T.terr[yy * W + Math.floor(p[0])], 2, 'Mittellinie im Wasser'); });
    // Straße: von x=0 bis zum Hof, zwei Felder breit
    Rd.cells.forEach(function (c) { assert.strictEqual(T.terr[c[1] * W + c[0]], 5); });
    var ry = Math.floor(Rd.path[0][1]) - 1;
    assert(ry >= 40 && ry <= 58, 'Straße y ' + ry);
    assert(T.terr[ry * W] === 5 && T.terr[(ry + 1) * W] === 5, 'Straße am Kartenrand');
    var n5 = 0;
    for (i = 0; i < W * T.H; i++) if (T.terr[i] === 5) n5++;
    assert.strictEqual(n5, Rd.cells.length);
    // Docks
    var dt = S.dock(w, 'truck'), ds = S.dock(w, 'ship');
    assert(dt && ds && dt.type === 'dock_truck' && ds.type === 'dock_ship' && ds.w === 3 && ds.h === 5);
    assert.strictEqual(S.BUILD.dock_truck.fixed && S.BUILD.dock_ship.fixed, true);
    assert(!S.remove(w, dt.id) && !S.rotate(w, ds.id));
    var seen = flood(T, 48, 48, 1);
    [dt, ds].forEach(function (d) {
      var ins = S.ports(d).filter(function (q) { return q.kind === 'in'; });
      assert.strictEqual(ins.length, d === dt ? 3 : 5);
      ins.forEach(function (q) {
        var fx = q.x + S.DIR[q.dir][0], fy = q.y + S.DIR[q.dir][1];
        assert(T.terr[fy * W + fx] <= 1 && !T.grid[fy * W + fx] && seen[fy * W + fx], d.type + ' Eingang gesperrt seed ' + seed);
      });
    });
    // LKW-Rampe grenzt hinten an die Straße, Kran vorn an den Fluss
    assert.strictEqual(T.terr[(dt.y + 1) * W + dt.x - 1], 5);
    assert.strictEqual(T.terr[(ds.y + 2) * W + ds.x + 3], 2);
    for (y = ds.y; y < ds.y + 5; y++) assert.strictEqual(T.terr[y * W + ds.x + 1], 6, 'Kai');
    // Keine Kollision: Höhleneingänge und ihr Umfeld frei von Fluss/Straße/Kai, Acker nicht an Straße
    w.list.forEach(function (b) {
      if (b.type !== 'lift_top' && b.type !== 'hq') return;
      for (y = b.y - 4; y < b.y + b.h + 4; y++) for (x = b.x - 4; x < b.x + b.w + 4; x++) {
        var t = T.terr[y * W + x];
        assert((t !== 2 || x < R.x0 - 3) && t !== 5 && t !== 6, b.type + ' kollidiert mit Fluss/Straße seed ' + seed);
      }
    });
  }
});

test('Aufträge: Phasen, nur fehlende Items, Belohnung, Ablehnen, Hafen gesperrt/entsperrt', function () {
  var w = fresh(35, true), O = w.orders.truck, S0 = w.orders.ship;
  w.unlocked.dock_ship = false;
  S.tick(w, DT); O.t = 0;
  assert.strictEqual(O.phase, 'arrive');
  assert.strictEqual(O.dur, 6);
  assert.strictEqual(S0.phase, 'locked');
  assert(O.no === 1 && O.reward > 0 && Object.keys(O.items).length >= 1);
  var d = S.dock(w, 'truck'), q = S.ports(d).filter(function (p) { return p.kind === 'in'; })[2];
  var bx = q.x + S.DIR[q.dir][0], by = q.y + S.DIR[q.dir][1], back = (q.dir + 2) % 4;
  var feed = [P(w, 'belt3', bx, by, back), P(w, 'belt3', bx + S.DIR[q.dir][0], by + S.DIR[q.dir][1], back)];
  O.items = { ore_iron: 4, ingot_iron: 2 }; O.got = {}; O.reward = 100;
  feed[0].items.push({ id: 'ore_iron', p: 0.9, s: 0 });
  run(w, 3);
  assert.strictEqual(feed[0].items.length, 1, 'während arrive keine Annahme');
  assert(O.t > 2.9 && O.t < 3.1, 't zählt hoch');
  run(w, 3.1);
  assert.strictEqual(O.phase, 'load');
  run(w, 0.5);
  assert.strictEqual(O.got.ore_iron, 1);
  // falsches Item blockiert
  feed[0].items.push({ id: 'coal', p: 0.9, s: 0 });
  run(w, 2);
  assert(feed[0].items.length === 1 && feed[0].items[0].id === 'coal' && !O.got.coal, 'Kohle blockiert');
  feed[0].items.length = 0;
  fill(feed[0], 'ore_iron'); fill(feed[1], 'ore_iron');
  run(w, 4);
  assert.strictEqual(O.got.ore_iron, 4, 'nur fehlende Menge');
  assert.strictEqual(itemsOn(feed), 3);
  feed.forEach(function (b) { b.items.length = 0; });
  var m = w.money, e = w.earned;
  feed[0].items.push({ id: 'ingot_iron', p: 0.9, s: 0 }, { id: 'ingot_iron', p: 0.5, s: 0 });
  run(w, 2);
  assert.strictEqual(O.phase, 'leave');
  assert.strictEqual(w.money, m + 100);
  assert.strictEqual(w.earned, e + 100);
  var ev = w.events.filter(function (x) { return x.t === 'order'; });
  assert(ev.length === 1 && ev[0].src === 'truck' && ev[0].money === 100 && ev[0].x === d.x + 1.5);
  run(w, 6);
  assert.strictEqual(O.phase, 'wait');
  assert.strictEqual(O.dur, 10);
  run(w, 10.1);
  assert.strictEqual(O.phase, 'arrive');
  assert.strictEqual(O.no, 2);
  // Ablehnen nur in load, danach doppelte Wartezeit
  assert(!S.skipOrder(w, 'truck'));
  run(w, 6.1);
  assert(S.skipOrder(w, 'truck'));
  assert.strictEqual(O.phase, 'leave');
  run(w, 6.1);
  assert.strictEqual(O.dur, 20);
  assert(!S.skipOrder(w, 'ship'));
  // Hafen ab Meilenstein 3
  run(w, 2);
  assert.strictEqual(S0.phase, 'locked');
  w.ms = 3; w.msReady = true;
  assert(S.claimMilestone(w));
  assert(w.unlocked.dock_ship && w.unlocked.pipe && w.unlocked.water_pump && w.unlocked.mixer && w.unlocked.r_concrete_w);
  run(w, 0.1);
  assert.strictEqual(S0.phase, 'arrive');
  assert.strictEqual(S0.dur, 12);
  var k = Object.keys(S0.items).length;
  assert(k >= 2 && k <= 4, 'Schiff Sorten ' + k);
  // Schiff nimmt nur in load an
  var ds = S.dock(w, 'ship'), qs = S.ports(ds).filter(function (p) { return p.kind === 'in'; })[0];
  var sx = qs.x + S.DIR[qs.dir][0], sy = qs.y + S.DIR[qs.dir][1], it0 = Object.keys(S0.items)[0];
  var sb = P(w, 'belt3', sx, sy, (qs.dir + 2) % 4);
  sb.items.push({ id: it0, p: 0.9, s: 0 });
  run(w, 5);
  assert.strictEqual(sb.items.length, 1);
  run(w, 7.1);
  assert.strictEqual(S0.phase, 'load');
  run(w, 0.5);
  assert.strictEqual(S0.got[it0], 1);
  // Speichern/Laden behält Aufträge
  var w2 = S.deserialize(JSON.parse(JSON.stringify(S.serialize(w))));
  assert.deepStrictEqual(w2.orders.ship.items, S0.items);
  assert.strictEqual(w2.orders.ship.got[it0], 1);
  assert.strictEqual(w2.orders.truck.phase, O.phase);
  assert.strictEqual(w2.rng, w.rng);
});

test('Aufträge: nur herstellbare Items, deterministisch, Mengen/Belohnung', function () {
  var w = S.createWorld(36);
  var mk = S.makeable(w).map(function (x) { return x.id; });
  assert.deepStrictEqual(mk, ['ore_iron', 'ingot_iron']);
  w.areas.c_copper.open = true;
  w.unlocked.farm = true; w.unlocked.press = true; w.unlocked.r_wire = true; w.unlocked.r_cable = true;
  mk = S.makeable(w).map(function (x) { return x.id; });
  assert.deepStrictEqual(mk, ['ore_iron', 'ore_copper', 'ingot_iron', 'ingot_copper', 'wire', 'cable', 'wheat']);
  // ohne Ölpumpe kein Kunststoff, mit allen Freischaltungen keine Flüssigkeiten
  w.unlocked.refinery = true; w.unlocked.r_plastic = true;
  assert(S.makeable(w).every(function (x) { return x.id !== 'plastic'; }));
  for (var k in S.BUILD) w.unlocked[k] = true;
  for (k in S.RECIPES) w.unlocked[k] = true;
  for (k in w.areas) w.areas[k].open = true;
  mk = S.makeable(w).map(function (x) { return x.id; });
  assert(mk.indexOf('plastic') >= 0 && mk.indexOf('circuit') >= 0 && mk.indexOf('water') < 0 && mk.indexOf('oil') < 0);
  var w2 = S.createWorld(36), w3 = S.createWorld(36);
  [w2, w3].forEach(function (x) { x.areas.c_copper.open = true; x.unlocked.farm = true; });
  var seq2 = [], seq3 = [];
  for (var i = 0; i < 40; i++) {
    [[w2, seq2], [w3, seq3]].forEach(function (p) {
      var O = p[0].orders.truck;
      O.phase = 'wait'; O.t = 0; O.dur = 0;
      S.tick(p[0], DT);
      p[1].push(JSON.stringify(O.items) + O.reward);
      var allowed = S.makeable(p[0]).map(function (x) { return x.id; }), val = 0, n = 0;
      for (var id in O.items) { assert(allowed.indexOf(id) >= 0, 'nicht herstellbar ' + id); assert(O.items[id] >= 5 && O.items[id] % 5 === 0); val += O.items[id] * S.ITEMS[id].price; n++; }
      assert(n >= 1 && n <= 2);
      assert.strictEqual(O.reward, Math.round(2 * val));
    });
    if (i === 20) {
      var w4 = S.deserialize(JSON.parse(JSON.stringify(S.serialize(w2))));
      w4.unlocked.farm = true;
      var O4 = w4.orders.truck; O4.phase = 'wait'; O4.t = 0; O4.dur = 0; S.tick(w4, DT);
      var O2 = w2.orders.truck; O2.phase = 'wait'; O2.t = 0; O2.dur = 0; S.tick(w2, DT);
      assert.deepStrictEqual(O4.items, O2.items, 'rng gespeichert');
      O2 = w3.orders.truck; O2.phase = 'wait'; O2.t = 0; O2.dur = 0; S.tick(w3, DT);
    }
  }
  assert.deepStrictEqual(seq2, seq3);
  assert(new Set(seq2).size > 10, 'Aufträge variieren');
  // Schiff: größere Mengen, Bonus
  w.ms = 5;
  var Os = w.orders.ship;
  Os.phase = 'wait'; Os.t = 0; Os.dur = 0;
  S.tick(w, DT);
  var v = 0, cntS = 0;
  for (k in Os.items) { v += Os.items[k] * S.ITEMS[k].price; cntS++; assert(!S.ITEMS[k].fluid); }
  assert(cntS >= 2 && cntS <= 4);
  assert.strictEqual(Os.reward, Math.round(2.6 * v + 50 * 5));
  assert.strictEqual(S.MILESTONES.length, 9);
  assert.deepStrictEqual(S.MILESTONES[8].need, { plastic: 200, circuit: 40, fuel: 100 });
  assert.strictEqual(S.MILESTONES[8].reward, 40000);
});

// Mit der sim.js vor Nachtrag 3 (Speicherversion 3) erzeugt: Bänder/Schmelze/Lager am HQ, Bänder quer über Fluss- und Straßengebiet
var V3_SAVE = '{"v":3,"seed":4243,"ver":37,"nextId":46,"money":4772,"earned":0,"time":0.05,"ms":3,"msProg":{},"msReady":0,"unlocked":["belt1","drill1","drill2","smelter","sell","pole","r_ingot_iron","r_ingot_copper","drill","press","splitter","merger","farm","r_plate","r_rod","storage","belt2","r_wire","r_cable","r_screw","r_biofuel"],"stats":{"sold":[],"made":[]},"areas":{"top":{"open":true},"c_iron":{"open":true},"c_copper":{"open":false},"c_coal":{"open":false},"c_stone":{"open":false}},"b":[[1,12,0,46,46,0],[2,14,0,38,59,3],[3,15,1,30,29,0,0,0,0,0,0,[0,0,0,0,0,0.3]],[4,14,0,33,30,1],[5,15,2,33,31,0,0,0,0,0,0,[0,0,0,0,0,0.3]],[6,14,0,73,32,2],[7,15,3,34,30,0,0,0,0,0,0,[0,0,0,0,0,0.3]],[8,14,0,64,72,3],[9,15,4,32,30,0,0,0,0,0,0,[0,0,0,0,0,0.3]],[10,0,0,44,47,0],[11,0,0,45,47,0],[12,7,0,40,46,0],[13,11,0,45,52,0],[14,5,0,52,40,0,0,[6,20]],[15,1,0,53,44,1],[16,0,0,80,48,0],[17,0,0,81,48,0],[18,0,0,82,48,0],[19,0,0,83,48,0],[20,0,0,84,48,0],[21,0,0,85,48,0],[22,0,0,9,38,1],[23,0,0,9,40,1],[24,0,0,9,42,1],[25,0,0,9,44,1],[26,0,0,9,46,1],[27,0,0,9,48,1],[28,0,0,9,50,1],[29,0,0,9,52,1],[30,0,0,9,54,1],[31,0,0,9,56,1],[32,0,0,9,58,1],[33,0,0,9,60,1],[34,11,0,14,38,1],[35,11,0,14,40,1],[36,11,0,14,42,1],[37,11,0,14,44,1],[38,11,0,14,46,1],[39,11,0,14,48,1],[40,11,0,14,50,1],[41,11,0,14,52,1],[42,11,0,14,54,1],[43,11,0,14,56,1],[44,11,0,14,58,1],[45,11,0,14,60,1]]}';
test('Laden eines v3-Stands: Fluss/Straße/Docks neu, unpassende Gebäude erstattet', function () {
  var o = JSON.parse(V3_SAVE);
  var w = S.deserialize(o);
  assert(w, 'v3 lädt');
  assert.strictEqual(w.ms, 3);
  assert(w.unlocked.filter && w.unlocked.storage && !w.unlocked.pipe && !w.unlocked.dock_ship);
  assert(S.dock(w, 'truck') && S.dock(w, 'ship'));
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'lift_top'; }).length, 4);
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'hq'; }).length, 1);
  assert(w.orders.truck.phase === 'arrive' && w.orders.ship.phase === 'locked');
  var types = S.TYPES, kept = 0, refund = 0;
  o.b.forEach(function (a) {
    var t = S.BUILD[types[a[1]]];
    if (t.fixed) return;
    var b = w.blds[a[0]];
    if (b && b.type === t.id && b.x === a[3] && b.y === a[4] && b.r === a[5]) kept++;
    else refund += t.cost;
  });
  assert(refund >= 2, 'Erstattung ' + refund);
  assert.strictEqual(w.refund, refund);
  assert(Math.abs(w.money - (o.money + refund)) < 1e-9);
  assert.strictEqual(w.list.length, 11 + kept);
  assert.deepStrictEqual(w.blds[14].inb, { plate: 20 }, 'Lager behält Inhalt');
  assert(w.blds[10] && w.blds[12], 'Band und Schmelze am HQ bleiben');
  w.list.forEach(function (b) {
    var A = w.areas[b.area];
    if (S.BUILD[b.type].fixed) return;
    for (var y = b.y; y < b.y + b.h; y++) for (var x = b.x; x < b.x + b.w; x++) {
      assert(A.terr[y * A.W + x] <= 1, b.type + ' auf gesperrtem Gelände');
      assert.strictEqual(A.grid[y * A.W + x], b.id);
    }
  });
  run(w, 2);
  var o4 = JSON.parse(JSON.stringify(S.serialize(w)));
  assert.strictEqual(o4.v, 4);
  var w4 = S.deserialize(o4);
  assert.strictEqual(w4.list.length, w.list.length);
  assert.strictEqual(w4.refund, undefined, 'v4 erstattet nichts');
});

test('Leistung mit Flüssigkeiten: 300 Gebäude inkl. Rohrnetzen', function () {
  var w = fresh(37), i;
  for (i = 0; i < 10; i++) {
    var y = 4 + i * 8;
    P(w, i % 2 ? 'oil_pump' : 'water_pump', 2, y, 0);
    line(w, 'pipe', 4, y, 18, 0);
    var t = P(w, 'tank', 22, y, 0);
    P(w, 'pipe', 24, y, 0);
    var m = P(w, 'refinery', 25, y - 1, 0);
    S.setRecipe(w, m.id, i % 2 ? 'r_plastic' : 'r_fuel');
    P(w, 'pole', 6, y + 2, 0); P(w, 'pole', 14, y + 3, 0); P(w, 'pole', 22, y + 3, 0);
  }
  P(w, 'plant', 12, 40, 0).inb.coal = 1000;
  while (w.list.length < 300) P(w, 'pipe', 40 + (w.list.length % 40), 70 + ((w.list.length / 40) | 0), 0);
  run(w, 30);
  assert(w.stats.made.plastic > 0, 'Linien laufen ' + JSON.stringify(w.stats.made));
  assert.strictEqual(w.list.filter(function (b) { return b.type === 'refinery' && b.fst === 'wrong'; }).length, 5, 'Wasser an Raffinerie: falsche Flüssigkeit');
  var n = 400, t0 = process.hrtime.bigint();
  for (i = 0; i < n; i++) S.tick(w, DT);
  var ms = Number(process.hrtime.bigint() - t0) / 1e6 / n;
  var v0 = process.hrtime.bigint();
  for (i = 0; i < 20; i++) { w.ver++; S.tick(w, DT); }
  var rb = Number(process.hrtime.bigint() - v0) / 1e6 / 20;
  var size = JSON.stringify(S.serialize(w)).length;
  console.log('  Flüssig: ' + w.list.length + ' Gebäude, ' + ms.toFixed(3) + ' ms/Tick, Neuaufbau ' + rb.toFixed(2) + ' ms, Speicherstand ' + size + ' Zeichen');
  assert(ms < 2, 'zu langsam ' + ms);
  assert(rb < 10, 'Neuaufbau zu langsam ' + rb);
  assert(size < 20000);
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
