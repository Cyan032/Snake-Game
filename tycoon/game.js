// Erz-Tycoon 2 – Spielregeln, Welt, Simulation, Steuerung und Oberfläche
(() => {
  'use strict';
  const T3 = THREE, M = TM.M, C = TM.C;
  const { add, box, cyl, grp, labelTex, rrect, paintIcon, svgI, lam } = TM;
  const $ = (id) => document.getElementById(id);
  const LS = window.localStorage;
  const get = (k, d) => { try { const v = LS.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const QS = new URLSearchParams(location.search);
  const DBG = QS.has('tdebug'), GALLERY = DBG && QS.has('gallery'), NORENDER = DBG && QS.has('norender');
  let TS = DBG ? +(QS.get('ts') || 1) : 1;
  // Dev-Modus (nur Konto Cyan032, vom Server bestätigt): eigener lokaler Spielstand, keine Cloud, keine Rangliste, keine XP
  let devOk = false, devInf = false, devPow = false, dev = false; try { dev = sessionStorage.getItem('tycoon2.dev') === '1'; } catch (e) {}
  const COOP = /[?&]firm\b/.test(location.search); if (COOP) dev = false; // Koop-Firma: gemeinsamer Spielstand auf dem Server
  const NEW = true; // 3.x-Inhalte (Fahrzeuge, Fabriken, Tiefen-Ebenen, Oberfläche, Granitwerk, Ruhm) für alle freigeschaltet
  const xp = (n) => { if (!dev && window.Arcadia && Arcadia.xp) Arcadia.xp(n, 'Erz-Tycoon'); };
  const KEY = { local: 'tycoon2.local', save: 'tycoon2.save', dev: 'tycoon2.dev', rec: 'tycoon3n.rec' };
  if (COOP) Object.assign(KEY, { local: 'tycoon.coop.l', save: 'tycoon.coop.s', rec: 'tycoon.coop.r' }); // seit der Aktien-Bremse (13.12.) neuer Schlüssel, damit alte zu hohe Werte nicht wieder hochgeladen werden

  // ---------- Minen ----------
  const ZN = [
    { name: 'Kohle', ore: 'Kohle', prod: 'Briketts', mach: 'Ofen', val: 18, F: 1, oreC: 0x46464d, spot: 0x1c1c22, prodC: 0x3a3a40, floor: 0x5a534c, lore: 0x8a4b3a },
    { name: 'Eisen', ore: 'Eisenerz', prod: 'Eisenbarren', mach: 'Hochofen', val: 110, F: 12, oreC: 0x8a8580, spot: 0xa0522d, prodC: 0xb9c0c8, floor: 0x664f40, lore: 0x4a6a8a },
    { name: 'Kupfer', ore: 'Kupfererz', prod: 'Kupferdraht', mach: 'Drahtzieherei', val: 700, F: 140, oreC: 0x7d6a5c, spot: 0xc8692e, prodC: 0xd9813b, floor: 0x5f5140, lore: 0x8a6a3a },
    { name: 'Gold', ore: 'Golderz', prod: 'Goldbarren', mach: 'Schmelze', val: 4400, F: 1600, oreC: 0x8a7f6c, spot: 0xffc928, shine: 1, prodC: 0xffcf3a, prodGlow: 0x6b4a00, floor: 0x6f6040, lore: 0x6a4a8a },
    { name: 'Diamant', ore: 'Rohdiamant', prod: 'Diamanten', mach: 'Schleiferei', val: 28000, F: 18000, oreC: 0x6e7c88, spot: 0x9fe8ff, shine: 1, prodC: 0x7fe6ff, prodGlow: 0x1d5866, floor: 0x48545e, lore: 0x3a7a6a },
    { name: 'Silber', ore: 'Silbererz', prod: 'Silberbarren', mach: 'Silberhütte', val: 1.75e5, F: 2.2e5, oreC: 0x4d4a4a, spot: 0xdfe6ee, shine: 1, prodC: 0xd8dde3, prodGlow: 0x2a3036, floor: 0x3a3432, lore: 0x5a5a6a },
    { name: 'Platin', ore: 'Platinerz', prod: 'Platinbarren', mach: 'Elektrolyse', val: 1.1e6, F: 2.6e6, oreC: 0x4a4644, spot: 0xb7d0e0, shine: 1, prodC: 0xe5e4e2, prodGlow: 0x22303c, floor: 0x3d3633, lore: 0x4a5a7a },
    { name: 'Magma', ore: 'Magmakristall', prod: 'Energiekerne', mach: 'Kristall-Presse', val: 7e6, F: 3e7, oreC: 0x3a2a28, spot: 0xff3ad0, shine: 1, prodC: 0xff5ad8, prodGlow: 0x7a1a60, floor: 0x3a2522, lore: 0x7a2a3a },
  ];
  // 3.3 (nur Dev): Tiefen-Ebenen unter Ebene 2, je 3 Minen, wechselnde Themen; Werte steigen weiter um ×6,3 je Mine
  const DEEP = NEW ? 4 : 0, THEMES = [
    { n: 'Eishöhle', rc: [0x6f8796, 0x82a0b0, 0x5d7380, 0x9bb8c6], fl: 0x3e5664, ground: 0x2a3c46, hemi: 0xc8dcec, hg: 0x14222a, lamp: 0x8fc8ee },
    { n: 'Kristallgrotte', rc: [0x3a2a4a, 0x4a3460, 0x2e2240, 0x553a6e], fl: 0x3a2e48, ground: 0x231a2e, hemi: 0xe6c8ff, hg: 0x22102e, lamp: 0xd08aff },
    { n: 'Untergrundsee', rc: [0x2a3a40, 0x334650, 0x223036, 0x3c5058], fl: 0x2a3a3e, ground: 0x15232a, hemi: 0xbfe8e6, hg: 0x0a1c22, lamp: 0x6adfd0 },
    { n: 'Glutkern', rc: [0x3a1e18, 0x4a2418, 0x2e1610, 0x552a1a], fl: 0x3a2018, ground: 0x200e0a, hemi: 0xffb08a, hg: 0x2a0a06, lamp: 0xff6a2a }];
  { const DN = [['Uran', 'Uranerz', 'Brennstäbe', 'Anreicherung', 0x5a6a3a, 0x9cff3a], ['Titan', 'Titanerz', 'Titanbleche', 'Titanwalzwerk', 0x6a6a72, 0xc8d0dc], ['Lithium', 'Lithiumsalz', 'Akkus', 'Salzsiederei', 0x8a8a90, 0xf0f0ff],
      ['Kobalt', 'Kobalterz', 'Kobaltbarren', 'Kobalthütte', 0x3a4a7a, 0x3a6aff], ['Wolfram', 'Wolframerz', 'Wolframdraht', 'Sinterofen', 0x4a4a50, 0xaab0b8], ['Iridium', 'Iridiumerz', 'Iridiumbarren', 'Plasmaofen', 0x50505a, 0xe8f0ff],
      ['Palladium', 'Palladiumerz', 'Palladiumbarren', 'Raffinerie', 0x5a5550, 0xd8d4cc], ['Rhodium', 'Rhodiumerz', 'Rhodiumbarren', 'Galvanik', 0x6a5a5a, 0xf2e6e0], ['Osmium', 'Osmiumerz', 'Osmiumkugeln', 'Hochdruckpresse', 0x3a4048, 0x7ab0ff],
      ['Neodym', 'Neodymerz', 'Magnete', 'Magnetwerk', 0x4a3a3a, 0xff7a7a], ['Tantal', 'Tantalerz', 'Kondensatoren', 'Chipwerk', 0x3a3a3a, 0x9a9aff], ['Vanadium', 'Vanadiumerz', 'Speicherzellen', 'Zellfabrik', 0x3a4a3a, 0x7affc8]];
    for (let k = 0; k < DEEP * 3; k++) { const d = DN[k % DN.length], last = ZN[ZN.length - 1], th = THEMES[Math.floor(k / 3) % THEMES.length], zb = 1 + (k % 7);
      ZN.push({ name: d[0], ore: d[1], prod: d[2], mach: d[3], val: Math.round(last.val * 6.3), F: Math.round(last.F * 11.5), oreC: d[4], spot: d[5], shine: 1, prodC: d[5], prodGlow: new T3.Color(d[5]).multiplyScalar(0.3).getHex(), floor: th.fl, lore: d[4], zb, deep: 1 }); } }
  ZN.forEach((z) => { z.oreItem = z.spot; z.oreGlow = z.shine ? new T3.Color(z.spot).multiplyScalar(0.45).getHex() : 0; });
  const NZ = ZN.length, ZW = 26, NLV = 2 + DEEP, LZ = Array.from({ length: NLV }, (_, k) => k * 70);
  const ZB = (i) => (i < 8 ? i : ZN[i].zb); // Bauart (Modelle) der Mine
  const lvFirst = (lv) => (lv === 0 ? 0 : 5 + (lv - 1) * 3), lvLast = (lv) => (lv === 0 ? 4 : lvFirst(lv) + 2);
  const themeOf = (lv) => (lv >= 2 ? THEMES[(lv - 2) % THEMES.length] : null);
  const LVL = (i) => (i < 5 ? 0 : 1 + Math.floor((i - 5) / 3)), CX = (i) => (i < 8 ? i : 5 + ((i - 5) % 3)) * ZW, CZ = (i) => LZ[LVL(i)];
  // Minen-Aufgabe: so viele Produkte der Mine müssen verkauft sein, bevor ihr Tor (bzw. Aufzug) gekauft werden kann – nach jedem Börsengang neu
  // Minen-Aufgaben: alle müssen erfüllt sein, bevor Tor bzw. Aufzug der Mine kaufbar ist (Zähler gelten je Durchgang)
  const MTASKS = [
    [['sold', 150], ['hand', 30], ['mach', 4], ['lv:o1', 2]],
    [['sold', 400], ['hand', 40], ['mach', 7], ['lv:o1', 3], ['fix', 1]],
    [['sold', 700], ['mach', 9], ['lv:o1', 3], ['has:rp', 1], ['fix', 2]],
    [['sold', 1100], ['mach', 11], ['lv:o1', 4], ['has:hb', 1], ['lv:oa', 3]],
    [['sold', 1600], ['mach', 13], ['lv:o1', 4], ['has:rb', 1], ['fix', 3]],
    [['sold', 2400], ['mach', 15], ['lv:o1', 5], ['lv:o2', 3]],
    [['sold', 3500], ['mach', 17], ['lv:o1', 5], ['lv:rb', 3], ['fix', 5]]];
  for (let i = MTASKS.length; i < NZ - 1; i++) MTASKS.push([['sold', Math.round(4000 * Math.pow(1.35, i - 7))], ['mach', 17], ['lv:o1', 5], ['lv:o2', 4], ['fix', 5]]);
  const mSold = (i) => S.z[i].sold || 0;
  function mTaskProg(i) {
    if (i >= MTASKS.length) return []; const z = S.z[i];
    return MTASKS[i].map(([k, n]) => {
      if (k === 'sold') return [mSold(i), n, fmt(n) + ' ' + ZN[i].prod + ' verkaufen'];
      if (k === 'hand') return [z.hm || 0, n, n + '× ' + ZN[i].ore + ' selbst abbauen oder einsammeln'];
      if (k === 'fix') return [z.fx || 0, n, n + (n > 1 ? ' Pannen' : ' Panne') + ' reparieren'];
      if (k === 'mach') { let c = 0; for (const q in z.lv) if (q !== 'gate' && z.lv[q] > 0) c++; return [c, n, n + ' Maschinen gebaut']; }
      const [t, sk] = k.split(':'), sl = SLOTS[i].find((x) => x.k === sk), nm = sl ? sl.name : sk;
      return t === 'has' ? [Math.min(1, z.lv[sk] | 0), 1, nm + ' gebaut'] : [z.lv[sk] | 0, n, nm + ' Stufe ' + n]; });
  }
  const mTaskOk = (i) => mTaskProg(i).every(([a, b]) => a >= b);
  const GATE = { 0: 900, 1: 2e4, 2: 2.6e5, 3: 3.2e6, 4: 4e7, 5: 5.5e8, 6: 7.5e9 };
  // feste Orte in jeder Mine (lokal zur Minenmitte)
  const L = {
    rock: [-1.5, 1, 3.5, 6, 8.5, 11], rockZ: -8.6, hopZ: -7.25, armX: [-0.25, 4.75, 9.75], armZ: -6.45,
    beltZ: -5.6, beltX0: -4.1, beltX1: 11.9, o1: [-5.6, -7.0], o2: [-9.9, -7.2], trich: [-5.4, -4.1], pal: [-8.1, -3.9],
    oarm: [-9.9, -4.2], rutX: -11.2, rutZ0: -3.5, rutZ1: 3.7, dock: [-11.0, 4.7], kasse: [-6.2, 4.8], tube: [-7.75, 4.8],
    hbZ: 8.0, loreZ: 9.7, station: [2.2, 6.0], gate: [11.4, 1.8], buero: [9.4, 5.6], bueroPad: [4.7, 5.9], gen: [11.6, 3.4], spawn: [2, 1.5], lab: [-26.5, -8.0], labPad: [-26.5, -4.4], labBuy: [-21.6, -4.4], ctrBuy: [-38.6, -1.4],
  };
  // Abbau je Mine: jede Mine hat ihre eigene Maschine statt überall Bohrtürmen
  const EXN = ['Bohrturm', 'Schaufelbagger', 'Laugungsbecken', 'Waschrinne', 'Steinbrecher', 'Förderschacht', 'Schrämfräse', 'Kristall-Laser'];
  // Fabrikstraße je Mine: [Werk 1, Produkt Stufe 2], [Werk 2, Produkt Stufe 3]
  const FACN = [[['Kokerei', 'Koks'], ['Chemiewerk', 'Teer-Fässer']], [['Stahlwerk', 'Stahlbarren'], ['Walzwerk', 'Stahlträger']], [['Kabelwerk', 'Kabel'], ['Elektrowerk', 'Motoren']],
    [['Prägerei', 'Goldmünzen'], ['Juwelier', 'Schmuck']], [['Brillantschliff', 'Brillanten'], ['Juwelier', 'Ringe']], [['Silberschmiede', 'Silberbesteck'], ['Spiegelwerk', 'Spiegel']],
    [['Katalysatorwerk', 'Katalysatoren'], ['Zellenwerk', 'Brennstoffzellen']], [['Reaktorwerk', 'Reaktorkerne'], ['Fusionslabor', 'Fusionszellen']]];
  { const FD = [[['Anreicherung', 'Brennstäbe'], ['Reaktorbau', 'Reaktorkerne']], [['Titanschmiede', 'Titanrohre'], ['Flugzeugwerk', 'Turbinenschaufeln']], [['Salzsiederei', 'Akkuzellen'], ['Akkufabrik', 'Batteriepacks']],
      [['Kobaltraffinerie', 'Kobaltpulver'], ['Legierungswerk', 'Superlegierung']], [['Drahtzieherei', 'Wolframfäden'], ['Werkzeugbau', 'Bohrkronen']], [['Iridiumschmelze', 'Iridiumbleche'], ['Zündkerzenwerk', 'Hochleistungskerzen']],
      [['Katalysatorwerk', 'Katalysatoren'], ['Wasserstoffwerk', 'Brennstoffzellen']], [['Galvanik', 'Spiegelschichten'], ['Optikwerk', 'Laserspiegel']], [['Präzisionsdreherei', 'Osmiumspitzen'], ['Feinmechanik', 'Uhrwerke']],
      [['Magnetwerk', 'Neodym-Magnete'], ['Motorenwerk', 'E-Motoren']], [['Chipwerk', 'Kondensatoren'], ['Elektronikwerk', 'Platinen']], [['Zellfabrik', 'Redox-Zellen'], ['Speicherwerk', 'Großspeicher']]];
    for (let i = FACN.length; i < NZ; i++) FACN.push(FD[(i - 8) % FD.length]); }
  const EXI = ['drill', 'dig', 'leach', 'pan', 'crush', 'shaft', 'saw', 'laser'];
  const LABBASE = 20000; // Forschungslabor (Kohle-Mine, steht in der Bahnhofshalle)
  const CTRBASE = 40000; // Auftragsbüro mit Sortier-Klappen (Kohle-Mine, steht in der Bahnhofshalle)
  // Kauf-Felder: ein Feld pro Maschine (erst bauen, dann Stufe 2–5)
  function slotsOf(i) {
    const s = [];
    L.rock.forEach((x, k) => s.push({ k: 'd' + k, kind: 'drill', idx: k, name: EXN[ZB(i)] + ' ' + (k + 1), icon: EXI[ZB(i)], base: 50 * Math.pow(1.45, k), max: 5, pad: [x, -3.5] }));
    s.push({ k: 'eb', kind: 'eb', name: 'Erzband', icon: 'belt', base: 120, max: 1, pad: [2.25, -1.0] });
    L.armX.forEach((x, k) => s.push({ k: 'a' + k, kind: 'arm', idx: k, name: 'Greifarm ' + (k + 1), icon: 'arm', base: 150 * Math.pow(1.6, k), max: 5, pad: [x, -1.0] }));
    s.push({ k: 'o1', kind: 'oven', idx: 0, name: ZN[i].mach, icon: 'factory', base: 150, max: 5, pad: [-5.6, -1.0] });
    if (i === 0) s.push({ k: 'kw', kind: 'kw', name: 'Kraftwerk', icon: 'plant', base: 350, max: 5, pad: [-9.4, -1.0] }, { k: 'lab', kind: 'lab', name: 'Forschungslabor', icon: 'flask', base: LABBASE, max: 5, pad: L.labBuy }, { k: 'ctr', kind: 'ctr', name: 'Auftragsbüro', icon: 'truck', base: CTRBASE, max: 5, pad: L.ctrBuy }, { k: 'lager', kind: 'lager', name: 'Lagerhaus', icon: 'box', base: 60000, max: 5, pad: [-39.4, 4.9] });
    if (NEW && i === 0) s.push({ k: 'vb', kind: 'veh2', name: 'Bohr-Fahrzeug', icon: 'dig', base: 15000, max: 3, pad: [9.0, 3.0] });
    if (NEW && i === 0) s.push({ k: 'vs', kind: 'veh3', name: 'Gabelstapler', icon: 'box', base: 30000, max: 3, pad: [-38.6, 2.0] });
    if (NEW && i === 0) s.push({ k: 'vd', kind: 'veh', name: 'Draisine', icon: 'train', base: 8000, max: 5, pad: [-16.6, 3.3] });
    if (i !== 0) s.push({ k: 'o2', kind: 'oven', idx: 1, name: '2. ' + ZN[i].mach, icon: 'factory', base: 900, max: 5, pad: [-9.4, -1.0] });
    s.push({ k: 'oa', kind: 'oarm', name: 'Ausgabe-Arm', icon: 'arm', base: 300, max: 5, pad: NEW ? [-9.2, 2.9] : [-9.2, 1.7] });
    s.push({ k: 'rp', kind: 'rp', name: 'Rohrpost', icon: 'tube', base: 400, max: 1, pad: [-6.2, 2.4] });
    s.push({ k: 'rb', kind: 'robot', name: 'Wartungs-Roboter', icon: 'robot', base: 800, max: 5, pad: NEW ? [1.3, 3.6] : [2.2, 3.6] });
    // 3.1 (vorerst nur im Dev-Modus): Vorarbeiter je Mine, Schmelze und Fabrik in der Halle
    if (NEW && i < 5) s.push({ k: 'vf', kind: 'fore', name: 'Vorarbeiter', icon: 'robot', base: 600, max: 5, pad: [5.4, 3.6] });
    if (NEW) s.push({ k: 'f1', kind: 'fac', idx: 0, name: FACN[i][0][0], icon: 'factory', base: 2500, max: 5, pad: [-3.0, 2.6] }, { k: 'f2', kind: 'fac', idx: 1, name: FACN[i][1][0], icon: 'factory', base: 10000, max: 5, pad: [-0.6, 2.6] });
    if (i < 8) s.push({ k: 'hb', kind: 'hb', name: i === 0 ? 'Hauptband + Bahnhof' : 'Hauptband', icon: 'train', base: 2500, max: i === 0 ? 5 : 1, g: i === 0 ? 20 : 3, pad: [-2.6, 6.0] });
    if (i === lvLast(LVL(i))) { if (LVL(i) + 1 < NLV) s.push({ k: 'gate', kind: 'lift', name: 'Aufzug zur Ebene ' + (LVL(i) + 2), icon: 'lift', max: 1, pad: L.gate }); }
    else s.push({ k: 'gate', kind: 'gate', name: 'Tor: ' + ZN[i + 1].name, icon: 'unlock', max: 1, pad: L.gate, dot: ZN[i + 1].spot });
    return s;
  }
  const SLOTS = ZN.map((z, i) => slotsOf(i));
  const slot = (i, k) => SLOTS[i].find((s) => s.k === k);
  const SEQ = ['d0', 'eb', 'a0', 'oa', 'kw', 'rp', 'd1', 'rb', 'd2', 'a1', 'o2', 'd3', 'hb', 'd4', 'a2', 'd5', 'vf', 'f1', 'f2', 'vb'];
  const slotCost = (i, sl, nx) => (sl.kind === 'gate' || sl.kind === 'lift' ? Math.round((GATE[i] ?? GATE[6] * Math.pow(12, i - 6)) * (1 - 0.08 * rs('w_gate'))) : Math.round(sl.base * ZN[i].F * Math.pow(sl.g || 3, nx - 1) * (1 - 0.05 * rs('w_cost'))));
  // schon voll ausgebaut (bzw. Tor/Aufzug schon gekauft)?
  const maxed = (i, sl) => (sl.kind === 'gate' || sl.kind === 'lift' ? (S.z[i].lv.gate | 0) > 0 : (S.z[i].lv[sl.k] | 0) >= sl.max);
  // Werte der Maschinen je Stufe (Forschungs-Boni über rs(), siehe Forschungslabor)
  const DRILL = [1, 1.7, 2.8, 4.5, 7].map((f) => 0.35 * f);
  const ARMCAP = [2, 3, 5, 7, 10], OCAP = [3, 5, 8, 12, 18], armT = (l) => 2.2 / (1 + 0.25 * (l - 1));
  const OVEN = [1, 2, 3.5, 5.5, 8.5].map((f) => 0.8 * f);
  const KWOUT = [40, 120, 320, 900, 3000], KWBURN = [0.15, 0.4, 0.9, 2.0, 4.5], KWCAP = [60, 120, 240, 480, 960];
  const MTBF = [1500, 1800, 2200, 2700, 3300], NOT = 12, HOPCAP = 20, LORECAP = 24, HBBONUS = 1.25;
  const RBSPD = (l) => 3 * (1 + 0.25 * (l - 1)) * (1 + 0.15 * rs('t_rb')), RBFIX = (l) => 3 / (1 + 0.3 * (l - 1)) / (1 + 0.15 * rs('t_rb'));
  // Forschungs-Werte, die mehrfach gebraucht werden
  const hopCap = () => HOPCAP + 5 * rs('b_hop'), palCap = () => 150 + 50 * rs('v_pal'), ebV = () => 1.6 * (1 + 0.1 * rs('l_eb'));
  const kwOut = (kl) => KWOUT[kl - 1] * (1 + 0.1 * rs('v_kw')), notP = () => NOT + 10 * rs('t_gen');
  const powOf = (i, kind, l) => { const m = LVL(i) ? 3 : 1; switch (kind) { case 'drill': return [4, 6, 9, 13, 18][l - 1] * m; case 'arm': case 'oarm': return [2, 3, 4, 5, 6][l - 1] * m; case 'eb': return 2 * m; case 'rp': return 1; case 'robot': return 2 + l; case 'hb': return 5 + (i === 0 ? 10 + 5 * (l - 1) : 0); case 'lab': return 10 + 5 * (l - 1); case 'ctr': return 5 + 2 * (l - 1); case 'lager': return 4 + 2 * (l - 1); case 'fac': return (6 + 3 * (l - 1)) * (LVL(i) ? 3 : 1); default: return 0; } };
  const UPS = [
    { k: 'cap', name: 'Rucksack', icon: 'bag', base: 80, g: 1.75, max: 25, d: (l) => `Trägt ${8 + 4 * l} → ${8 + 4 * (l + 1)} Teile` },
    { k: 'spd', name: 'Laufschuhe', icon: 'shoe', base: 100, g: 1.8, max: 20, d: (l) => `Tempo +${7 * l} % → +${7 * (l + 1)} %` },
    { k: 'mine', name: 'Spitzhacke', icon: 'pick', base: 120, g: 1.8, max: 25, d: (l) => `Abbauen +${15 * l} % → +${15 * (l + 1)} %` },
    { k: 'price', name: 'Verhandeln', icon: 'tag', base: 300, g: 1.9, max: 40, d: (l) => `Verkaufspreis +${10 * l} % → +${10 * (l + 1)} %` },
    { k: 'off', name: 'Nachtschicht', icon: 'moon', base: 2000, g: 6, max: 3, d: (l) => `Offline-Einnahmen bis ${OFFH[l]} h → ${OFFH[l + 1]} h` },
  ];
  const OFFH = [4, 8, 12, 24];
  const UPCOL = { cap: '#e57373', spd: '#4fc3f7', mine: '#8d6e63', price: '#66bb6a', off: '#5c6bc0' };

  // ---------- Spielstand ----------
  const fresh = (keep) => ({
    v: 2, aktBal: keep ? 1 : 0, upd3: 1, aktR1: 1, aktBase: keep ? keep.aktBase || 0 : 0, _t: Date.now(), money: keep && keep.perk ? [0, 2e4, 5e5, 1e7][keep.perk.start | 0] || 0 : 0, gw: keep && keep.gw ? Object.assign({}, keep.gw, keep.gw.own ? {} : { v: 0, r: 0, next: 180 }) : null, perk: keep && keep.perk ? keep.perk : {}, ruhm: keep ? keep.ruhm | 0 : 0, life: keep ? keep.life : 0, aktien: keep ? keep.aktien : 0, ipo: keep ? (keep.ipo || 0) + (keep.reset ? 0 : 1) : 0,
    up: { off: keep ? keep.up.off || 0 : 0 }, tut: keep ? 9 : 0, tips: keep ? keep.tips || 0 : 0, pos: [L.spawn[0], L.spawn[1]], plv: 0, rate: 0, bag: {}, res: keep && keep.res ? keep.res : { r: {}, cur: null }, ach: keep && keep.ach ? keep.ach : {}, q: keep && keep.q ? keep.q : null, cnt: keep && keep.cnt ? keep.cnt : {}, achInit: keep ? keep.achInit : 1, hist: [], recBase: keep ? keep.recBase || 0 : 0, ctr: { offers: [], cur: null, done: 0, offT: 0, rt: {} }, lager: [],
    z: ZN.map((zn, i) => ({ u: i === 0 ? 1 : 0, lv: { o1: 1 }, paid: {}, hop: [0, 0, 0, 0, 0, 0], inA: 0, inP: 0, outA: 0, outP: 0, dk: {}, dkA: 0, cash: 0, bunk: 0 })),
  });
  let S = fresh();
  const U = (k) => S.up[k] | 0;
  const cap = () => 8 + 4 * U('cap') + 4 * rs('l_bag');
  const spd = () => 4.8 * (1 + 0.07 * U('spd'));
  const mineT = () => 0.42 / (1 + 0.15 * U('mine')) / (1 + 0.1 * rs('b_pick'));
  // 3.4 (Dev): Granitwerk AG drückt zeitweise die Preise (GWD = Restzeit), aufgekauft gibt es +15 %; Ruhm-Bonus aus dem Prestige-Laden
  // Koop-Bonus: sind beide verbunden, +25 % Geld und Tempo
  const coopOn = () => COOP && CO.mode && CO.other && performance.now() - CO.other.t < 5000, coopM = () => (coopOn() ? 1.25 : 1);
  let GWD = 0; const pk = (k) => (NEW && S.perk ? S.perk[k] | 0 : 0), gwM = () => (GWD > 0 ? 0.88 : 1) * (NEW && S.gw && S.gw.own ? 1.15 : 1) * (1 + 0.05 * pk('inc'));
  // Aktien-Bonus: bis 20 Aktien je +10 %, danach mit der Wurzel (seit 14.12.; vorher kurz logarithmisch, ganz früher +10 % ohne Grenze)
  const aktF = (a, w) => 1 + (1 + 0.1 * w) * (0.1 * Math.min(Math.max(0, a), 20) + 0.6 * Math.sqrt(Math.max(0, a - 20))), aktM = (a = S.aktien) => aktF(a, rs('w_akt')), xf = (v) => '×' + v.toFixed(v < 10 ? 2 : 1).replace('.', ',');
  const priceM = () => coopM() * gwM() * (1 + 0.1 * U('price')) * aktM() * (1 + 0.05 * rs('w_price')) * goldM();
  const upCost = (u) => Math.round(u.base * Math.pow(u.g, U(u.k)));
  const aktTotal = () => Math.floor(Math.sqrt(Math.max(0, S.life - (S.aktBase || 0)) / 2e6)); // Aktien zählen nur den Verdienst seit dem Aktien-Reset (14.12.)
  const fmt = (n) => {
    n = Math.floor(n); if (n < 1000) return String(n);
    const u = ['K', 'Mio', 'Mrd', 'Bio', 'Brd', 'Trio', 'Trd', 'Quad', 'Qrd', 'Quin', 'Qird', 'Sext', 'Sxd', 'Sept', 'Spd', 'Okt', 'Ord', 'Non', 'Nrd', 'Dez']; let i = -1; while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
    return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)).toString().replace('.', ',') + ' ' + u[i];
  };
  const bagCount = () => Object.values(S.bag).reduce((a, b) => a + b, 0);
  const lvOf = (i, k) => S.z[i].lv[k] | 0;
  const dockTotal = (zs) => Object.values(zs.dk).reduce((a, b) => a + b, 0);
  const hbActive = (i) => lvOf(i, 'hb') > 0; // Kette ist durch die Kauf-Reihenfolge immer lückenlos

  // ---------- 3D-Grundlagen ----------
  const cv = $('cv3'), ov = $('ov'), ctx = ov.getContext('2d');
  const renderer = new T3.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap; renderer.localClippingEnabled = true;
  const scene = new T3.Scene(); scene.background = new T3.Color(0x0e0c0b); scene.fog = new T3.Fog(0x0e0c0b, 26, 58);
  const camera = new T3.PerspectiveCamera(42, 1, 0.5, 220);
  const hemi = new T3.HemisphereLight(0xffe6c4, 0x2a2018, 0.72); scene.add(hemi);
  const sun = new T3.DirectionalLight(0xcfd8ff, 0.42); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 70 }); scene.add(sun, sun.target);
  const headLamp = new T3.PointLight(0xffc27a, 1.15, 15, 1.4); scene.add(headLamp);
  const zoneLamps = [0, 1].map(() => { const l = new T3.PointLight(0xffd29a, 0, 26, 1.3); scene.add(l); return l; });
  const LG = Array.from({ length: NLV }, () => new T3.Group()); LG.forEach((g) => scene.add(g));
  const items = new TM.Items(scene, ZN), PS = new TM.Particles(scene, 900, false), PA = new TM.Particles(scene, 700, true);
  const v3 = new T3.Vector3();

  // ---------- Grafik-Einstellung ----------
  const isTouch = matchMedia('(pointer: coarse)').matches;
  let gfx = get('tycoon2.gfx', 'auto'), Q = gfx === 'auto' ? (isTouch ? 1 : 2) : ({ low: 0, mid: 1, high: 2 })[gfx] ?? 2, fpsAvg = 60, lowT = 0;
  let vw = 0, vh = 0, dpr = 1;
  function resize() { vw = innerWidth; vh = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; camera.updateProjectionMatrix(); ov.width = vw * dpr; ov.height = vh * dpr;
    const sc = (vh * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360)); PS.mat.uniforms.scale.value = sc; PA.mat.uniforms.scale.value = sc; }
  function applyQ(first) {
    const d = window.devicePixelRatio || 1; renderer.setPixelRatio([1, Math.min(1.5, d), Math.min(2, d)][Q]);
    const sh = Q > 0; if (renderer.shadowMap.enabled !== sh || first) { renderer.shadowMap.enabled = sh; scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); }); }
    const ms = Q > 1 ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    PS.budget = PA.budget = [0.3, 0.6, 1][Q]; scene.fog.far = [46, 52, 58][Q]; resize();
  }
  addEventListener('resize', resize);

  // ---------- Höhle (Wände, Boden, Gleise) ----------
  function mergeRocks(list, rnd) {
    const B = { r: new T3.DodecahedronGeometry(1, 0), c: new T3.ConeGeometry(0.5, 1, 7).toNonIndexed(), b: new T3.BoxGeometry(1, 1, 1).toNonIndexed() };
    let n = 0; for (const it of list) if (it[0]) n += B[it[0]].attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const m4 = new T3.Matrix4(), nm = new T3.Matrix3(), q = new T3.Quaternion(), e = new T3.Euler(), v = new T3.Vector3(), c = new T3.Color(); let o = 0;
    for (const [t, x, y, z, sx, sy, sz, ry, cc] of list) {
      if (!t) { rnd(); continue; } // ausgelassener Fels: Zufallswert trotzdem verbrauchen
      const g = B[t], P2 = g.attributes.position, N2 = g.attributes.normal; m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), new T3.Vector3(sx, sy, sz)); nm.getNormalMatrix(m4); c.setHex(cc);
      const sh = 0.85 + rnd() * 0.3;
      for (let k = 0; k < P2.count; k++, o++) { v.fromBufferAttribute(P2, k).applyMatrix4(m4); pos.set([v.x, v.y, v.z], o * 3); v.fromBufferAttribute(N2, k).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], o * 3); col.set([c.r * sh, c.g * sh, c.b * sh], o * 3); }
    }
    const G2 = new T3.BufferGeometry(); G2.setAttribute('position', new T3.BufferAttribute(pos, 3)); G2.setAttribute('normal', new T3.BufferAttribute(nor, 3)); G2.setAttribute('color', new T3.BufferAttribute(col, 3));
    const me = new T3.Mesh(G2, new T3.MeshLambertMaterial({ vertexColors: true })); me.receiveShadow = true; return me;
  }
  function buildCave(lv) {
    let seed = 11 + lv * 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const th = themeOf(lv), z0 = LZ[lv], items2 = [], RC = th ? th.rc : lv ? [0x2a2626, 0x332c2a, 0x231f1e, 0x2e2725] : [0x3a332d, 0x433a32, 0x4a4038, 0x362f2a];
    const x0 = lv ? 101.5 : -41, x1 = lv ? 198 : 131;
    const rock = (x, z, h, w, hide) => items2.push([hide ? '' : 'r', x, h * 0.45, z, w * (0.8 + rnd() * 0.5), h, w * (0.8 + rnd() * 0.5), rnd() * 6, RC[Math.floor(rnd() * 4)]]);
    const wallX = (a, b, z, hMin, hMax, step = 1.5, skip, holes = []) => { for (let x = a; x <= b; x += step * (0.8 + rnd() * 0.4)) { if (skip && skip(x)) continue; rock(x, z + (rnd() - 0.5) * 0.8, hMin + rnd() * (hMax - hMin), 1.1 + rnd() * 0.6, holes.some(([h0, h1]) => x > h0 && x < h1)); } };
    // holes: Felsen werden berechnet, aber nicht gesetzt – so bleibt die Zufallsfolge (und damit der Rest der Höhle) gleich
    const wallZ = (x, a, b, hMin, hMax, gaps = [], holes = []) => { for (let z = a; z <= b; z += 1.4 * (0.8 + rnd() * 0.4)) { if (gaps.some(([g0, g1]) => z - z0 > g0 && z - z0 < g1)) continue; rock(x + (rnd() - 0.5) * 0.6, z, hMin + rnd() * (hMax - hMin), 1 + rnd() * 0.5, holes.some(([g0, g1]) => z - z0 > g0 && z - z0 < g1)); } };
    wallX(x0, x1, z0 - 12, 2.4, 4.5, 1.5, null, lv ? [] : [[-36.6, -30.0]]); // Ebene 1: LKW-Tunnel hinten wallX(x0 - 2, x1 + 2, z0 - 14, 4.5, 8, 1.9); wallX(x0 - 2, x1 + 2, z0 - 16.5, 6, 10, 2.4);
    wallX(x0, x1, z0 + 11.9, 0.6, 1.3, 1.3);
    // Seitenwände außen (mit Tunnel für Gleis und Band)
    wallZ(x0, z0 - 12, z0 + 12, 2, 4.5, [[7.2, 11]], lv ? [] : [[2.3, 6.7]]); wallZ(x0 - 2.3, z0 - 14, z0 + 12, 3, 6, [[7.2, 11]], lv ? [] : [[2.3, 6.7]]); // Ebene 1: LKW-Tunnel links
    wallZ(x1, z0 - 12, z0 + 12, 2, 4.5, [[7.2, 11]]); wallZ(x1 + 2.3, z0 - 14, z0 + 12, 3, 6, [[7.2, 11]]);
    // Innenwände zwischen Minen und Hallen: Durchgang in der Mitte, unten Öffnung für Band und Gleis
    const borders = lv ? [117, 143, 169] : [-13, 13, 39, 65, 91, 117];
    for (const bx of borders) wallZ(bx, z0 - 11.5, z0 + 7.0, 1.8, 3.8, [bx === -13 ? [0.3, 7.2] : [-2.6, 2.6]]);
    // Stalagmiten und Kiesel
    for (let k = 0; k < (x1 - x0) * 0.75; k++) { const x = x0 + 1 + rnd() * (x1 - x0 - 2), z = z0 - 10.4 - rnd() * 1.2, h = 0.8 + rnd() * 2.2; items2.push(['c', x, h / 2, z, 0.5 + rnd() * 0.6, h, 0.5 + rnd() * 0.6, 0, RC[k % 4]]); }
    for (let k = 0; k < (x1 - x0) * 0.4; k++) { const x = x0 + 1 + rnd() * (x1 - x0 - 2), z = z0 + 10.9 + rnd() * 0.8, h = 0.4 + rnd() * 0.8; items2.push(['c', x, h / 2, z, 0.4 + rnd() * 0.4, h, 0.4 + rnd() * 0.4, 0, RC[k % 4]]); }
    for (let k = 0; k < (x1 - x0) * 1.2; k++) { const x = x0 + 1 + rnd() * (x1 - x0 - 2), z = z0 + (rnd() < 0.7 ? -10.6 + rnd() * 1.6 : 10.6 + rnd() * 0.8); const sc = 0.08 + rnd() * 0.16; items2.push(['r', x, sc * 0.4, z, sc, sc * 0.7, sc, rnd() * 6, lv ? 0x3a3230 : 0x5b524a]); }
    // Gleis-Schwellen
    for (let x = x0 - 6; x < x1 + 6; x += 0.9) items2.push(['b', x, 0.05, z0 + L.loreZ, 0.28, 0.1, 1.5, 0, 0x4a3524]);
    LG[lv].add(mergeRocks(items2, rnd));
    const st = grp(LG[lv]);
    // Boden und Schienen
    const gr = new T3.Mesh(new T3.PlaneGeometry(x1 - x0 + 30, 60, Math.round((x1 - x0 + 30) / 2.5), 24), lam(th ? th.ground : lv ? 0x1c1716 : 0x231e1a)); gr.rotation.x = -Math.PI / 2; gr.position.set((x0 + x1) / 2, -0.02, z0); gr.receiveShadow = true; LG[lv].add(gr);
    for (const rz of [9.25, 10.15]) box(st, x1 - x0 + 12, 0.1, 0.12, 0x9aa0a8, (x0 + x1) / 2, 0.13, z0 + rz);
    // Stützbalken an der Rückwand, Laternen
    const lampM = new T3.MeshBasicMaterial({ color: th ? th.lamp : lv ? 0xff8a3a : 0xffc46b });
    for (let x = x0 + 4; x < x1 - 2; x += 8.5) { for (const dx of [-1.4, 1.4]) box(st, 0.28, 3.2, 0.28, 0x5d3f25, x + dx, 1.6, z0 - 10.55); box(st, 3.3, 0.3, 0.34, 0x5d3f25, x, 3.2, z0 - 10.55); add(st, TM.geo('lampS', () => new T3.SphereGeometry(0.16, 8, 6)), lampM, x, 2.95, z0 - 10.3); }
    // Holzrahmen an den Durchgängen
    for (const bx of borders) { const zc = bx === -13 ? 3.75 : 0, hw = bx === -13 ? 3.6 : 2.5; for (const z of [zc - hw, zc + hw]) box(st, 0.35, 2.8, 0.35, 0x6b4a2c, bx, 1.4, z0 + z); box(st, 0.4, 0.35, hw * 2 + 0.4, 0x5d3f25, bx, 2.9, z0 + zc); box(st, 0.4, 0.3, 1.6, 0x5d3f25, bx, 1.2, z0 + 8.2); }
    TM.bake(st, false);
    // Themen-Deko der Tiefen-Ebenen: Eiszapfen und Eisblöcke, leuchtende Kristalle, Wasserflächen
    if (th && th.n !== 'Glutkern') { const dg = grp(LG[lv]), x0b = 104, x1b = 195;
      const glowM = new T3.MeshLambertMaterial({ color: th.lamp, emissive: th.lamp, emissiveIntensity: 0.7 });
      for (let k = 0; k < 40; k++) { const x = x0b + rnd() * (x1b - x0b), z = z0 + (rnd() < 0.6 ? -10.2 + rnd() * 1.4 : 10.4 + rnd() * 0.8), h = 0.5 + rnd() * 1.6;
        if (th.n === 'Eishöhle') TM.add(dg, TM.geo('iceC', () => new T3.ConeGeometry(0.25, 1, 6)), lam(0xdff4ff, { transparent: true, opacity: 0.85 }), x, h / 2, z).scale.set(1 + rnd(), h, 1 + rnd());
        else if (th.n === 'Kristallgrotte') { const m = TM.add(dg, TM.geo('crysG', () => new T3.OctahedronGeometry(0.35, 0)), glowM, x, h * 0.4, z); m.scale.set(0.6, h, 0.6); m.rotation.z = (rnd() - 0.5) * 0.6; }
        else if (k % 4 === 0) { const w = TM.add(dg, TM.geo('watP', () => new T3.CircleGeometry(1, 16)), new T3.MeshPhongMaterial({ color: 0x2a6a7a, transparent: true, opacity: 0.75, shininess: 120 }), x, 0.02, z0 - 9.2 + rnd() * 1.2, -Math.PI / 2); w.scale.set(1.5 + rnd() * 2, 1 + rnd(), 1); } } }
    if (lv >= 2 || (lv === 1 && NEW)) buildDeepHub(lv);
    // Ebene 2: glühende Lavarisse
    if (lv === 1 || (th && th.n === 'Glutkern')) {
      const lt = labelTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); let s2 = 5; const r2 = () => ((s2 = (s2 * 9301 + 49297) % 233280) / 233280); c.lineCap = 'round';
        for (let k = 0; k < 6; k++) { let x = r2() * w, y = r2() * h; const pts = [[x, y]]; for (let j = 0; j < 7; j++) { x += (r2() - 0.5) * 70; y += (r2() - 0.5) * 70; pts.push([x, y]); }
          for (const [lw, col] of [[14, 'rgba(255,80,20,.25)'], [6, 'rgba(255,120,30,.8)'], [2, 'rgba(255,220,120,1)']]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); pts.forEach(([a, b], q) => (q ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); } } });
      const lm = new T3.MeshBasicMaterial({ map: lt.tex, transparent: true, depthWrite: false, blending: T3.AdditiveBlending });
      for (let k = 0; k < 16; k++) { const x = x0 + 4 + rnd() * (x1 - x0 - 8), z = z0 + (rnd() < 0.5 ? -9.6 + rnd() * 1.4 : 6.8 + rnd() * 0.6); const m = add(LG[lv], TM.geo('lavaP', () => new T3.PlaneGeometry(3, 3)), lm, x, 0.012, z, -Math.PI / 2, 0, rnd() * 6); m.scale.setScalar(0.7 + rnd() * 0.8); }
      lavaSpots.push(...Array.from({ length: 30 }, () => [x0 + 4 + rnd() * (x1 - x0 - 8), z0 - 9.8 + rnd() * 1.8]));
    }
  }
  const lavaSpots = [];

  // ---------- Laufzeit-Daten pro Mine ----------
  const R = ZN.map((zn, i) => ({ i, lv: LVL(i), cx: CX(i), cz: CZ(i), grp: new T3.Group(), built: false, rocks: [], mach: {}, belt: [], rut: [], pads: {}, lore: { x: 0, st: 'home', load: {}, loadA: 0, t: 0, idle: 0, m: null, cr: [], wait: 0, alt: false, loadT: 0 }, dq: [], dqW: 0, resv: null, robot: null, gateM: null, gateA: 0, lock: null, floor: null, crys: null, fixFlash: 0 }));
  R.forEach((r) => LG[r.lv].add(r.grp));
  const W = (i, lx, lz) => [CX(i) + lx, CZ(i) + lz];
  function floors() {
    R.forEach((r, i) => {
      const fl = new T3.Mesh(new T3.PlaneGeometry(ZW - 0.2, 19.6, 26, 20), lam(0x2f2a26)); fl.rotation.x = -Math.PI / 2; fl.position.set(r.cx, 0.005, r.cz - 0.9); fl.receiveShadow = true; LG[r.lv].add(fl); r.floor = fl;
      // leuchtende Kristalle an den Wänden
      const cm = new T3.MeshLambertMaterial({ color: ZN[i].spot, emissive: ZN[i].spot, emissiveIntensity: 0.2 }); r.crys = cm; let s2 = i * 13 + 3; const rn = () => ((s2 = (s2 * 9301 + 49297) % 233280) / 233280);
      for (const [kx, kz] of [[-12, -9.6], [11.6, -9.4], [-4, -10.2], [6, -10.1]]) for (let j = 0; j < 4; j++) { const c = add(LG[r.lv], TM.geo('crysW', () => new T3.OctahedronGeometry(0.3, 0)), cm, r.cx + kx + (rn() - 0.5) * 0.9, 0.3, r.cz + kz + (rn() - 0.5) * 0.7, (rn() - 0.5) * 0.6, rn() * 3, (rn() - 0.5) * 0.6); c.scale.set(0.7 + rn() * 0.5, 1.6 + rn() * 1.8, 0.7 + rn() * 0.5); c.position.y = c.scale.y * 0.25; }
    });
    // Hallen-Böden
    const hf = (x0, x1, z, c) => { const m = new T3.Mesh(new T3.PlaneGeometry(x1 - x0, 19.6, Math.round((x1 - x0) / 1.2), 20), lam(c)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.005, z - 0.9); m.receiveShadow = true; return m; };
    LG[0].add(hf(-40.8, -13.2, 0, 0x403d3a)); LG[0].add(hf(117.2, 130.7, 0, 0x403d3a)); LG[1].add(hf(101.8, 116.8, 70, 0x2e2826));
  }
  function lockDecal(i) {
    const L2 = labelTex(512, 192, (g, w, h) => { g.fillStyle = 'rgba(30,30,30,.35)'; rrect(g, 8, 8, w - 16, h - 16, 40); g.fill(); g.fillStyle = '#fff'; g.font = '700 70px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = ZN[i].name + '-Mine'; g.fillText(t, w / 2 + 34, h / 2 + 4); paintIcon(g, 'lock', w / 2 - g.measureText(t).width / 2 - 20, h / 2, 64, '#fff', 2.6); });
    const m = new T3.Mesh(new T3.PlaneGeometry(12, 4.5), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(CX(i), 0.03, CZ(i)); LG[LVL(i)].add(m); return m;
  }

  // ---------- Maschinen aufstellen ----------
  const place = (m, x, z, parent, ry = 0) => { m.g.position.set(x, 0, z); m.g.rotation.y = ry; parent.add(m.g); return m; };
  function mEntry(i, key, kind, x, z, r, m) { const old = R[i].mach[key]; const e = old || { key, kind, i, x, z, r, broken: false, fix: 0, work: false, a: null }; e.m = m; e.x = x; e.z = z; e.r = r; R[i].mach[key] = e; return e; }
  function rockAt(i, k) { const [x, z] = W(i, L.rock[k], L.rockZ); return { x, z }; }
  function setMachine(i, key) {
    const r = R[i], zs = S.z[i], P0 = r.grp, l = lvOf(i, key), old = r.mach[key];
    if (old && old.m) P0.remove(old.m.g);
    if (key[0] === 'd') { const k = +key[1], { x, z } = rockAt(i, k); const m = place(M.extract(ZB(i), l, ZN[i].oreC, ZN[i].spot, i), x, z, P0); const e = mEntry(i, key, 'drill', x, z, 1.0, m); if (!e.hop) e.hop = place(M.hopper(), x, z + (L.hopZ - L.rockZ), P0); r.rocks[k].drill = true; return e; }
    if (key[0] === 'a') { const k = +key[1], [x, z] = W(i, L.armX[k], L.armZ); const e = mEntry(i, key, 'arm', x, z, 0.45, place(M.arm(l, 'ore'), x, z, P0)); if (!e.a) e.a = { ph: 'idle', t: 0, n: 0, aa: 0 }; poseRest(e); return e; }
    if (key === 'o1' || key === 'o2') { const [x, z] = W(i, ...L[key]); return mEntry(i, key, 'oven', x, z, 1.75, place(M.oven(ZB(i), l), x, z, P0)); }
    if (key === 'kw') { const [x, z] = W(i, ...L.o2); const e = mEntry(i, key, 'kw', x, z, 1.9, place(M.kraftwerk(l), x, z, P0)); buildWeiche(i); return e; }
    if (key === 'oa') { const [x, z] = W(i, ...L.oarm); const e = mEntry(i, key, 'oarm', x, z, 0.45, place(M.arm(l, 'out'), x, z, P0)); if (!e.a) e.a = { ph: 'idle', t: 0, n: 0, aa: 0 }; poseRest(e);
      if (!r.rutM) { const [rx, rz] = W(i, L.rutX, L.rutZ0); r.rutM = M.rutsche(L.rutZ1 - L.rutZ0); r.rutM.position.set(rx, 0, rz); P0.add(r.rutM); } return e; }
    if (key === 'eb') { if (!r.ebM) { const [x, z] = W(i, L.beltX0, L.beltZ); r.ebM = M.belt(L.beltX1 - L.beltX0, false); r.ebM.position.set(x, 0, z); P0.add(r.ebM); if (i === 0 && lvOf(0, 'kw')) buildWeiche(0); } return null; }
    if (key === 'rp') { if (!r.tubeM) { const [x, z] = W(i, ...L.tube); r.tubeM = place(M.tube(), x, z, P0); } buildNet(); return null; }
    if (key === 'rb') { if (!r.stM) { const [x, z] = W(i, ...L.station); r.stM = place(M.station(), x, z, P0); }
      const rb = r.robot, nm = M.robot(l); if (rb) { P0.remove(rb.m.g); rb.m = nm; } else { const [x, z] = W(i, ...L.station); r.robot = { x, z, st: 'home', tgt: null, m: nm, ang: 0 }; } P0.add(r.robot.m.g); r.robot.m.g.position.set(r.robot.x, 0, r.robot.z); return null; }
    if (key === 'hb') { buildHB(i); return null; }
    if (key === 'lab') { const [x, z] = W(0, ...L.lab); const e = mEntry(0, 'lab', 'lab', x, z, 0, place(M.lab(l), x, z, P0)); buildLabPad(); return e; }
    if (key === 'ctr') { buildCtr(); return null; }
    if (key === 'vd') { buildDraisine(); return null; }
    if (key === 'vb') { buildBorer(); return null; }
    if (key === 'vs') { buildMyFork(); return null; }
    if (key === 'sm' || key === 'fab') { buildProc(key === 'fab' ? 1 : 0, l); return null; }
    if (key === 'f1' || key === 'f2') { const j = key === 'f2' ? 1 : 0, [x, z] = W(i, FX[j], FZ); buildFacLine(i); const e = mEntry(i, key, 'fac', x, z, 1.25, place(M.proc(j, l, FACN[i][j][0]), x, z, P0)); e.m.g.scale.setScalar(0.85); return e; }
    if (key === 'vf') { const [x, z] = W(i, -3.4, -2.6); const m = place(M.foreman(), x, z, P0); return mEntry(i, key, 'fore', x, z, 0.4, m); }
    if (key === 'lager') { buildLager(l); return null; }
    return null;
  }
  // Kohle-Weiche: Rohr vom Erzband-Ende über den Ofen in den Kraftwerks-Bunker
  function buildWeiche(i) {
    const r = R[i]; if (r.weiche || !lvOf(i, 'kw') || !lvOf(i, 'eb')) return;
    const g = grp(r.grp), [x, z] = W(i, L.beltX0, L.beltZ), [kx, kz] = W(i, L.o2[0] - 1.1, L.o2[1] - 0.6);
    box(g, 0.6, 0.7, 0.7, C.STEEL, x + 0.1, 0.45, z); TM.pipe(g, [[x + 0.1, 0.8, z], [x + 0.1, 3.7, z], [kx, 3.7, z], [kx, 3.7, kz + 0.5], [kx, 3.2, kz]], 0.14, C.STEEL2);
    for (const px of [x + 0.1, (x + kx) / 2, kx]) box(g, 0.12, 3.6, 0.12, C.STEEL, px, 1.8, z + 0.35);
    TM.bake(g); r.weiche = g;
  }
  function buildHB(i) {
    const r = R[i]; if (r.hbM) return;
    const z = CZ(i) + L.hbZ; let x0, x1;
    if (i === 0) { x0 = -34.5; x1 = 13; buildBahnhof(); } else if (i < 5) { x0 = CX(i) - 13; x1 = CX(i) + 13; } else if (i === 5) { x0 = 111.5; x1 = 143; } else { x0 = CX(i) - 13; x1 = CX(i) + 13; }
    r.hbM = M.belt(x1 - x0, true); r.hbM.position.set(x0, 0, z); LG[r.lv].add(r.hbM);
    if (i >= 5) buildHoch();
  }
  // Brücke von der Verladerampe in die Lore
  function buildDockBridge(i) {
    const g = grp(R[i].grp), [x, z] = W(i, L.dock[0], 5.7), len = 3.2, ang = Math.atan2(0.9, len);
    const b = grp(g, x, 0.85, z + len / 2); b.rotation.x = -ang;
    add(b, TM.bridgeGeo(0.7, len), TM.beltMat('bridge'), 0, 0.03, 0, -Math.PI / 2); for (const sx of [-1, 1]) box(b, 0.06, 0.14, len, C.STEEL2, sx * 0.38, 0, 0);
    for (const dz of [0.4, 2.8]) for (const sx of [-1, 1]) box(g, 0.08, 0.6 + dz * 0.28, 0.08, C.STEEL, x + sx * 0.36, (0.6 + dz * 0.28) / 2, z + dz);
    TM.bake(g, false);
  }
  function buildZone(i) {
    const r = R[i], zs = S.z[i], P0 = r.grp, zn = ZN[i];
    if (r.built) return; r.built = true;
    if (r.lock) { r.lock.parent.remove(r.lock); r.lock = null; }
    r.floor.material = lam(zn.floor); r.crys.emissiveIntensity = 1;
    // Erzfelsen
    for (let k = 0; k < 6; k++) { const { x, z } = rockAt(i, k), m = place(M.rock(i, zn.oreC, zn.spot, zn.shine), x, z, P0, k * 1.3); r.rocks[k] = { k, x, z, hp: 5, max: 5, t: 0, m, hit: 0, drill: false }; }
    // feste Ablagen
    const stat = (m, lx, lz) => { const [x, z] = W(i, lx, lz); return place(m, x, z, P0); };
    stat(M.trichter(), ...L.trich); stat(M.palette(), ...L.pal); stat(M.dock(), ...L.dock); stat(M.kasse(), ...L.kasse);
    buildDockBridge(i);
    if (i > 0) place(M.decor(ZB(i), zn.oreC, zn.spot, i), r.cx, r.cz, P0); // eigener Charakter je Mine
    const sg = (t, ic, lx, lz) => { const [x, z] = W(i, lx, lz); TM.signPost(t, ic, x, z, P0); };
    sg(zn.ore, 'box', L.trich[0] + 1.25, L.trich[1] - 1.0); sg('Abholen', 'box', L.pal[0] + 0.4, L.pal[1] - 1.25); sg('Verkauf', 'cash', L.dock[0] + 1.9, L.dock[1] - 0.6); sg('Kasse', 'cash', L.kasse[0] + 1.6, L.kasse[1] - 0.95);
    // Lore
    const [lx, lz] = W(i, L.dock[0], L.loreZ); r.lore.m = M.lore(zn.lore); r.lore.home = lx; r.lore.x = lx; place(r.lore.m, lx, lz, LG[r.lv]);
    // Büro und Notstrom in der Kohle-Mine
    if (i === 0) { stat(M.buero(), ...L.buero); const [px, pz] = W(0, ...L.bueroPad); box(P0, 1.6, 0.04, 1.2, 0x4a3a30, px, 0.02, pz); box(P0, 1.3, 0.045, 0.9, 0x5a4638, px, 0.025, pz); TM.signPost('Büro', 'office', px - 0.55, pz - 1.15, P0); R[0].gen = stat(M.generator(), ...L.gen); buildKasse(); }
    // gekaufte Maschinen
    for (const sl of SLOTS[i]) if (lvOf(i, sl.k) > 0 && sl.kind !== 'gate' && sl.kind !== 'lift') setMachine(i, sl.k);
    // Absperrung zur nächsten Mine
    const nb = nextBorder(i); if (nb && !lvOf(i, 'gate')) { r.gateM = M.gate(); r.gateM.g.position.set(nb.x, 0, nb.z); LG[r.lv].add(r.gateM.g); }
  }
  // Grenze rechts der Mine i (Tor bzw. Aufzug-Tunnel)
  const nextBorder = (i) => (i === lvLast(LVL(i)) && i !== 4 ? null : { x: CX(i) + 13, z: CZ(i) });
  function unlockZone(j) { S.z[j].u = 1; buildZone(j); }

  // ---------- Bahnhof und Aufzug ----------
  const BAHN = { built: false, crane: null, train: null, wag: [], c: 0, st: 'wait', tx: 0, t: 0, last: 0 };
  let bahnGate = null, liftGate = null;
  function buildBahnhof() {
    if (BAHN.built) return; BAHN.built = true;
    const g = grp(LG[0]);
    // Bahnsteig und Dach-Fachwerk
    box(g, 22, 0.3, 1.6, 0x8a8a86, -27, 0.15, 6.3); TM.add(g, TM.B(22, 0.04, 0.2), TM.warnM(), -27, 0.31, 7.05);
    // Lampenmasten am Bahnsteig, Stationsgebäude und Kistenstapel im Hintergrund
    for (let x = -37; x <= -17; x += 6.5) { box(g, 0.14, 3.0, 0.14, C.STEEL, x, 1.5, 5.7); box(g, 0.6, 0.08, 0.14, C.STEEL, x, 3.0, 5.9); TM.add(g, TM.geo('lampS', () => new T3.SphereGeometry(0.16, 8, 6)), new T3.MeshBasicMaterial({ color: 0xffe0a0 }), x, 2.88, 6.15); }
    if (!NEW) for (const [x, z, h] of HALLOBS.slice(1).map(([x, z], k) => [x, z, [3, 2, 1, 2, 3][k]])) for (let k = 0; k < h; k++) box(g, 1.0, 0.8, 1.0, 0x8d6a42, x, 0.4 + k * 0.8, z);
    const sig = M.signal(); sig.g.position.set(-15.5, 0, 6.6); g.add(sig.g); BAHN.sig = sig;
    TM.signPost('Verladebahnhof', 'train', -24.9, 4.9, g);
    TM.bake(g);
    // Bahnhofskasse am Bahnsteig: Kassierer am Tisch, Rohrpost-Sauger daneben
    DESK.m = M.stationDesk(); DESK.m.g.position.set(DESK.x, 0, DESK.z); LG[0].add(DESK.m.g);
    DESK.c = M.cashier(); DESK.c.g.position.set(DESK.x - 0.2, 0, DESK.z - 0.62); LG[0].add(DESK.c.g);
    BAHN.crane = M.crane(); BAHN.crane.g.position.set(-34.5, 0, 8.85); BAHN.crane.g.rotation.y = Math.PI / 2; LG[0].add(BAHN.crane.g);
    BAHN.train = grp(LG[0]); const loco = M.loco(); BAHN.train.add(loco.g); BAHN.loco = loco;
    for (let k = 0; k < 3; k++) { const w = M.wagon(); w.g.position.x = -4.1 - 4 * k; BAHN.train.add(w.g); BAHN.wag.push(w); }
    BAHN.train.position.set(-30.4, 0, L.loreZ); BAHN.tx = -30.4;
    if (bahnGate) { bahnGate.open = true; }
    buildNet();
  }
  const LIFT = { built: false, m0: null, m1: null, q: [], up: [], ride: null };
  function buildLiftHalls() {
    if (LIFT.built) return; LIFT.built = true;
    LIFT.m0 = M.elevator(); LIFT.m0.g.position.set(123.4, 0, 4.0); LG[0].add(LIFT.m0.g);
    LIFT.m1 = M.elevator(); LIFT.m1.g.position.set(CAGE[1].x, 0, CAGE[1].z - 0.6); LG[1].add(LIFT.m1.g);
    TM.signPost('Aufzug', 'lift', 120.2, 5.6, LG[0]); TM.signPost('Aufzug', 'lift', CAGE[1].x - 3.2, CAGE[1].z + 1.0, LG[1]);
    if (liftGate) liftGate.open = true;
  }
  const CAGE = [{ x: 123.4, z: 4.6, lv: 0 }, NEW ? { x: 112.5, z: 66.5, lv: 1 } : { x: 109.2, z: 74.6, lv: 1 }]; // Dev: vorn links auf Ebene 2 liegt der große Schacht

  // ---------- Kauf-Felder ----------
  function padWanted(i) {
    const zs = S.z[i], out = []; if (!zs.u || S.tut < 5) return out;
    let shown = 0;
    for (const k of SEQ) { const sl = slot(i, k); if (!sl || lvOf(i, k) > 0) continue; if (!slotReady(i, sl)) continue; if (shown < 2) { out.push(sl); shown++; } }
    const g = slot(i, 'gate'); if (g && !lvOf(i, 'gate')) out.push(g);
    // Forschungslabor in der Bahnhofshalle: Bau-Feld sobald der Bahnhof steht, Stufen-Feld wenn man in der Halle ist
    if (i === 0 && BAHN.built) for (const k of NEW ? ['lab', 'ctr', 'lager', 'vd', 'vs'] : ['lab', 'ctr', 'lager']) { const sl = slot(0, k), l = lvOf(0, k); if (!l || (S.tut >= 6 && P.lv === 0 && P.x < -12.5 && l < sl.max)) out.push(sl); }
    if (S.tut >= 6 && zoneOfP() === i) for (const sl of SLOTS[i]) { const l = lvOf(i, sl.k); if (l > 0 && l < sl.max) { const [x, z] = W(i, ...sl.pad); if (Math.hypot(x - P.x, z - P.z) < 8.5 || R[i].pads[sl.k]) out.push(sl); } }
    return out;
  }
  function slotReady(i, sl) {
    if (sl.kind === 'lab' || sl.kind === 'ctr' || sl.kind === 'lager' || sl.kind === 'veh') return BAHN.built;
    if (sl.kind === 'veh3') return lvOf(0, 'lager') > 0;
    if (sl.kind === 'fac') return (lvOf(i, 'hb') > 0 || i >= 8) && lvOf(i, 'oa') > 0 && (sl.idx === 0 || lvOf(i, 'f1') > 0); // Tiefen-Minen: ohne Hauptband, Ausgabe zur Rampe
    if (sl.kind === 'fore') return lvOf(i, 'o1') > 0;
    if (sl.kind === 'veh2') return lvOf(i, 'o1') > 0;
    if (sl.kind === 'hb') { if (i === 0) return true; if (i === 5) return lvOf(4, 'hb') > 0 && lvOf(4, 'gate') > 0; return lvOf(i - 1, 'hb') > 0; }
    return true;
  }
  const PADG = {};
  function drawPad(rec) {
    const { i, sl } = rec, zs = S.z[i], cur = sl.kind === 'gate' || sl.kind === 'lift' ? 0 : lvOf(i, sl.k), nx = cur + 1, up = cur > 0;
    const cost = slotCost(i, sl, nx), paid = zs.paid[sl.k] || 0, f = Math.min(1, paid / cost), ok = S.money + paid >= cost;
    const gt = (sl.kind === 'gate' || sl.kind === 'lift') && !mTaskOk(i);
    const tp = gt ? mTaskProg(i) : null, key = Math.round(f * 50) + '|' + ok + '|' + nx + '|' + (gt ? tp.map((x) => Math.min(x[0], x[1])).join(',') : -1); if (rec.key === key) return; rec.key = key;
    if (gt) { // Tor noch gesperrt: Liste der Minen-Aufgaben statt Preis
      const g = rec.L.g, w = 256, h = 256, done = tp.filter((x) => x[0] >= x[1]).length; g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(30,30,30,.55)'; rrect(g, 12, 12, w - 24, h - 24, 34); g.fill(); g.setLineDash([22, 14]); g.lineWidth = 9; g.strokeStyle = 'rgba(255,202,40,.85)'; rrect(g, 12, 12, w - 24, h - 24, 34); g.stroke(); g.setLineDash([]);
      paintIcon(g, 'lock', 50, 50, 34, '#ffca28', 2.6); g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '700 23px Fredoka, sans-serif'; g.fillText('Aufgaben ' + done + '/' + tp.length, 76, 58);
      const lh = Math.min(34, 168 / tp.length); tp.forEach(([a2, b2, t], k) => { const y = 92 + k * lh, okk = a2 >= b2;
        g.lineWidth = 3; g.strokeStyle = okk ? '#66bb6a' : 'rgba(255,255,255,.7)'; g.strokeRect(30, y - 13, 18, 18); if (okk) { g.strokeStyle = '#9ccc65'; g.lineWidth = 4; g.beginPath(); g.moveTo(33, y - 4); g.lineTo(38, y + 1); g.lineTo(46, y - 10); g.stroke(); }
        g.textAlign = 'left'; g.fillStyle = okk ? 'rgba(200,230,180,.8)' : '#fff'; let fs = 17, tx = t; do { g.font = '600 ' + fs + 'px Fredoka, sans-serif'; } while (g.measureText(tx).width > 146 && --fs > 10); g.fillText(tx, 56, y + 2);
        g.textAlign = 'right'; g.font = '700 15px Fredoka, sans-serif'; g.fillStyle = okk ? '#9ccc65' : '#ffe082'; g.fillText(fmt(Math.min(a2, b2)) + '/' + fmt(b2), 232, y + 2); });
      rec.L.tex.needsUpdate = true; return; }
    const g = rec.L.g, w = 256, h = 256; g.clearRect(0, 0, w, h);
    g.fillStyle = up ? 'rgba(40,90,160,.32)' : 'rgba(255,255,255,.18)'; rrect(g, 12, 12, w - 24, h - 24, 34); g.fill();
    if (f > 0) { g.save(); rrect(g, 12, 12, w - 24, h - 24, 34); g.clip(); g.fillStyle = 'rgba(80,200,90,.55)'; g.fillRect(12, 12 + (h - 24) * (1 - f), w - 24, (h - 24) * f); g.restore(); }
    if (up) { g.lineWidth = 8; g.strokeStyle = ok ? '#9fd0ff' : 'rgba(159,208,255,.55)'; rrect(g, 12, 12, w - 24, h - 24, 34); g.stroke(); }
    else { g.setLineDash([22, 14]); g.lineWidth = 9; g.strokeStyle = ok ? '#fff' : 'rgba(255,255,255,.6)'; rrect(g, 12, 12, w - 24, h - 24, 34); g.stroke(); g.setLineDash([]); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (up) { paintIcon(g, 'up', 70, 72, 46, '#9fd0ff', 3); paintIcon(g, sl.icon, 150, 72, 64, '#fff', 2.6); for (let k = 0; k < sl.max; k++) { g.fillStyle = k < cur ? '#ffe082' : 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(w / 2 - 48 + k * 24, 118, 8, 0, 7); g.fill(); } }
    else { paintIcon(g, sl.icon, w / 2, 78, 70, '#fff', 2.6); if (sl.dot != null) { g.fillStyle = '#' + sl.dot.toString(16).padStart(6, '0'); g.beginPath(); g.arc(w / 2 + 40, 104, 13, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); } }
    const t1 = up ? 'Stufe ' + nx : sl.name; g.fillStyle = '#fff'; let fs = 34; do { g.font = '700 ' + fs + 'px Fredoka, sans-serif'; } while (g.measureText(t1).width > w - 40 && --fs > 16); g.fillText(t1, w / 2, up ? 166 : 152);
    g.font = '700 42px Fredoka, sans-serif'; g.fillStyle = ok ? '#ffe082' : '#ffffffb0'; g.fillText(fmt(Math.max(0, cost - paid)), w / 2, 210);
    rec.L.tex.needsUpdate = true;
  }
  function syncPads() {
    for (let i = 0; i < NZ; i++) {
      const r = R[i], near = r.lv === P.lv && Math.abs(r.cx - P.x) < 40 && S.z[i].u, want = near ? padWanted(i) : [], keys = new Set(want.map((s) => s.k));
      for (const k in r.pads) if (!keys.has(k)) { const rec = r.pads[k]; rec.m.parent.remove(rec.m); rec.m.material.map.dispose(); rec.m.material.dispose(); delete r.pads[k]; }
      for (const sl of want) {
        let rec = r.pads[sl.k]; const up = sl.kind !== 'gate' && sl.kind !== 'lift' && lvOf(i, sl.k) > 0, sz = up ? 1.7 : (sl.kind === 'gate' || sl.kind === 'lift') && !mTaskOk(i) ? 2.6 : 2; // gesperrtes Tor: größer, damit die Aufgabenliste lesbar ist
        if (rec && rec.sz !== sz) { rec.m.parent.remove(rec.m); delete r.pads[sl.k]; rec = null; }
        if (!rec) { const L2 = labelTex(256, 256, () => {}); const m = new T3.Mesh(TM.geo('padP' + sz, () => new T3.PlaneGeometry(sz, sz)), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true, depthWrite: false })); const [x, z] = W(i, ...sl.pad); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); LG[r.lv].add(m); rec = r.pads[sl.k] = { i, sl, m, L: L2, key: '', sz, x, z }; }
        drawPad(rec);
      }
    }
  }
  function buy(i, sl) {
    const zs = S.z[i];
    if (maxed(i, sl)) { if (zs.paid[sl.k] > 0) S.money += zs.paid[sl.k]; delete zs.paid[sl.k]; return; }
    delete zs.paid[sl.k]; sfx('buy'); cntAdd('buy');
    if (sl.kind === 'gate') { zs.lv.gate = 1; unlockZone(i + 1); openGate(i); toast(ZN[i + 1].name + '-Mine freigeschaltet!'); xp(20 + 15 * i); sfx('unlock'); if (i + 1 === 4) toast('Diamant-Mine offen – im Menü wartet jetzt der Börsengang.'); }
    else if (sl.kind === 'lift' && i === 4) { zs.lv.gate = 1; openGate(i); buildLiftHalls(); unlockZone(5); toast('Aufzug gebaut! Fahr hinunter zur Silber-Mine auf Ebene 2.'); xp(80); sfx('unlock'); }
    else if (sl.kind === 'lift') { const lv = LVL(i); zs.lv.gate = 1; buildDeepLift(lv); unlockZone(i + 1); const th = themeOf(lv + 1); toast('Aufzug gebaut! Unten wartet Ebene ' + (lv + 2) + (th ? ' – ' + th.n : '') + ' mit der ' + ZN[i + 1].name + '-Mine.'); xp(100); sfx('unlock'); }
    else {
      zs.lv[sl.k] = lvOf(i, sl.k) + 1; setMachine(i, sl.k); const l = lvOf(i, sl.k);
      toast(l > 1 ? sl.name + ' auf Stufe ' + l + ' ausgebaut' : sl.name + ' gebaut');
      if (l === 1) tipFor(sl.kind);
      if (sl.kind === 'hb' && i === 0) toast(l === 1 ? 'Hauptband und Verladebahnhof gebaut – die Produkte fahren jetzt mit +25 % zum Zug.' : 'Hauptband Stufe ' + l + ': alle Bänder ×' + String(HBMUL[l - 1]).replace('.', ',') + ' so schnell, der Bahnhof zahlt +' + Math.round((hbBonus(l) - 1) * 100) + ' %.');
      if (sl.kind === 'ctr') toast(l === 1 ? 'Auftragsbüro gebaut – mit Sortier-Klappe am Hauptband. Nimm am Büro einen Auftrag an!' : 'Sortier-Klappe Stufe ' + l + ': erwischt ' + Math.round(FACC[l - 1] * 100) + ' % der passenden Kisten, eine alle ' + String(FCD[l - 1]).replace('.', ',') + ' s.');
      if (sl.kind === 'hb' && i === 5) toast('Hochband gebaut – die Kisten der Ebene 2 fahren jetzt über den Kisten-Aufzug und ein eigenes Band zum Bahnhof.');
    }
    const [x, z] = W(i, ...sl.pad); fxBurst(x, z); saveLocal();
    if (COOP && CO.role === 'host' && CO.mode) coopSend({ k: 'e', i, key: sl.k, lv: sl.kind === 'gate' || sl.kind === 'lift' ? 1 : lvOf(i, sl.k) });
  }
  function openGate(i) { const r = R[i]; if (r.gateM) r.gateOpen = true; }

  // ---------- Spieler ----------
  const P = { x: L.spawn[0], z: L.spawn[1], lv: 0, ang: 0, walk: false, work: false, m: M.miner(), mineT: 0, xferT: 0, onBuero: false, fixT: 0, cageT: 0, cageLock: false };
  scene.add(P.m.g);
  const keys = {};
  addEventListener('keydown', (e) => { if (e.target && /input/i.test(e.target.tagName)) return; keys[e.code] = true; if (/Arrow/.test(e.code)) e.preventDefault(); audioOn(); });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const joy = { id: null, x0: 0, y0: 0, x: 0, y: 0 }; const pts = new Map(); let pinch0 = 0, zoom0 = 1, zoom = 1.25;
  cv.addEventListener('pointerdown', (e) => { audioOn(); pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; joy.id = null; }
    else if (joy.id === null) Object.assign(joy, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }); });
  cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch0) { const [a, b] = [...pts.values()]; zoom = Math.max(0.6, Math.min(1.8, zoom0 * pinch0 / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])))); }
    else if (e.pointerId === joy.id) { joy.x = e.clientX; joy.y = e.clientY; } });
  const upP = (e) => { pts.delete(e.pointerId); if (e.pointerId === joy.id) joy.id = null; if (pts.size < 2) pinch0 = 0; };
  cv.addEventListener('pointerup', upP); cv.addEventListener('pointercancel', upP);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(1.8, zoom * (e.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });

  // Mine unter dem Spieler (-1 = Halle)
  const zoneAt = (lv, x) => { if (lv === 0) { if (x < -13 || x > 117) return -1; return Math.max(0, Math.min(4, Math.round(x / ZW))); } if (x < 117 || lv >= NLV) return -1; const f = lvFirst(lv); return f + Math.max(0, Math.min(2, Math.round(x / ZW) - 5)); };
  const zoneOfP = () => zoneAt(P.lv, P.x);
  // Laufbereich: Grenzen mit Durchgängen
  function borders(lv) {
    if (lv === SURF) return [];
    if (lv === 0) return [
      { x: -42.3, open: LG2.built, z0: 2.9, z1: 6.1 }, { x: -13, open: BAHN.built, z0: 1.0, z1: 6.5 }, { x: 13, open: S.z[1].u, z0: -1.5, z1: 1.5 }, { x: 39, open: S.z[2].u, z0: -1.5, z1: 1.5 }, { x: 65, open: S.z[3].u, z0: -1.5, z1: 1.5 }, { x: 91, open: S.z[4].u, z0: -1.5, z1: 1.5 }, { x: 117, open: LIFT.built, z0: -1.5, z1: 1.5 }];
    const f = lvFirst(lv), z = LZ[lv]; return [{ x: 117, open: true, z0: z - 1.5, z1: z + 1.5 }, { x: 143, open: S.z[f + 1].u, z0: z - 1.5, z1: z + 1.5 }, { x: 169, open: S.z[f + 2].u, z0: z - 1.5, z1: z + 1.5 }];
  }
  function obstacles(lv, x) {
    const out = []; const zi = zoneAt(lv, x); if (lv === SURF) { surfObs(out, lv); return out; }
    for (const i of [zi - 1, zi, zi + 1]) { if (i < 0 || i >= NZ || LVL(i) !== lv || !R[i].built) continue; const r = R[i];
      for (const rk of r.rocks) out.push([rk.x, rk.z, rk.drill ? 1.0 : 0.9]);
      for (const k in r.mach) { const e = r.mach[k]; if (e.r) out.push([e.x, e.z, e.r]); if (e.hop) out.push([e.hop.g.position.x, e.hop.g.position.z, 0.5]); }
      if (i === 0) { const [bx, bz] = W(0, ...L.buero); out.push([bx - 0.9, bz, 1.25], [bx + 0.9, bz, 1.25], [bx - 2.6, bz - 0.6, 0.95], [bx - 2.6, bz + 0.6, 0.95]); const [gx, gz] = W(0, ...L.gen); out.push([gx, gz, 0.7]); }
      if (r.tubeM) out.push([r.tubeM.g.position.x, r.tubeM.g.position.z, 0.4]);
    }
    if (lv === 0) {
      if (BAHN.built) for (const o of NEW ? HALLOBS.slice(0, 1) : HALLOBS) if (Math.abs(o[0] - x) < 12) out.push(o);
      if (CTR.built) ctrObs(out, x);
      lagerObs(out, x);
      surfObs(out, 0);
      if (lvOf(0, 'lab')) { const [lx, lz] = W(0, ...L.lab); for (const dx of [-1.6, 1.4]) if (Math.abs(lx + dx - x) < 12) out.push([lx + dx, lz, 2.0]); }
      if (HOCH.built) { for (const cx of HCOLS) if (Math.abs(cx - x) < 10) out.push([cx, HZ, 0.4]); if (Math.abs(HTX - x) < 10) out.push([HTX, HZ, 1.05]); if (Math.abs(SHX - x) < 10) out.push([SHX, HZ, 0.8]); }
    }
    return out;
  }
  // Stationsgebäude und Kistenstapel im Verladebahnhof
  const DESK = { x: -21.6, z: 4.25, m: null, c: null, last: 9, pile: 0 };
  const HALLOBS = [[-21.4, 4.1, 1.25], [-15.4, -8.8, 0.75], [-16.6, -8.8, 0.75], [-15.4, -7.6, 0.75], [-14.4, -8.8, 0.75], [-14.4, -7.6, 0.75]];
  let uiOpen = false;
  // begehbarer Bereich in x auf einer Ebene
  function xBounds(lv) {
    if (lv === SURF) return [-44, 4];
    if (lv === 0) { let mz2 = 0; while (mz2 < 4 && S.z[mz2 + 1].u) mz2++; return [LG2.built ? -68.2 : BAHN.built ? -40.2 : -12.4, LIFT.built ? 130.2 : mz2 * ZW + 12.4]; }
    const f = lvFirst(lv); let mz2 = f; while (mz2 < f + 2 && S.z[mz2 + 1].u) mz2++; return [101.9, CX(mz2) + 12.4];
  }
  function stepPlayer(dt) {
    let mx = 0, mz = 0;
    if (!uiOpen && !LIFT.ride) {
      if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1; if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (joy.id !== null) { const dx = joy.x - joy.x0, dy = joy.y - joy.y0, d = Math.hypot(dx, dy); if (d > 8) { const k = Math.min(1, d / 55); mx = (dx / d) * k; mz = (dy / d) * k; } }
    }
    if (COOP && coopMitStep()) { vehUI(); return; }
    if (P.ride) { stepRide(dt, mx, mz); vehUI(); return; }
    vehBoardStep(dt);
    const ml = Math.hypot(mx, mz); P.walk = ml > 0.05;
    if (P.walk) {
      if (ml > 1) { mx /= ml; mz /= ml; } const s = spd() * dt; let nx = P.x + mx * s, nz = P.z + mz * s; P.ang = Math.atan2(mx, mz);
      const z0 = LZ[P.lv], bs = borders(P.lv);
      const [xmin, xmax] = xBounds(P.lv);
      nx = Math.max(xmin, Math.min(xmax, nx)); nz = Math.max(z0 - 10.2, Math.min(z0 + 7.2, nz));
      for (const b of bs) { const cross = (P.x - b.x) * (nx - b.x) <= 0 || Math.abs(nx - b.x) < 0.35; if (!cross) continue; const inGap = b.open && nz > b.z0 + z0 * 0 && nz < b.z1; if (!inGap) nx = P.x < b.x ? Math.min(nx, b.x - 0.35) : Math.max(nx, b.x + 0.35); }
      P.x = nx; P.z = nz;
      for (const [ox, oz, r] of obstacles(P.lv, P.x)) { const dx = P.x - ox, dz = P.z - oz, d = Math.hypot(dx, dz); if (d < r && d > 0.001) { P.x = ox + (dx / d) * r; P.z = oz + (dz / d) * r; } }
    }
    // Aufzug
    stepCage(dt);
    const i = zoneOfP(); P.work = false;
    if (i < 0) { if (P.lv === SURF) { surfPadStep(dt); return; } if (P.lv === 0 && P.x < -12.5 && R[0].built) { surfBuyStep(dt); stepPads(0, dt); labPadStep(dt); lgPadStep(dt); ctrPlayer(dt); } return; }
    if (!R[i].built) return;
    facSwitchStep(i, dt);
    const r = R[i], zs = S.z[i], cx = r.cx, cz = r.cz, n = bagCount(), full = n >= cap();
    const lp = (a, b, h = 1.05) => Math.abs(P.x - cx - a) < h && Math.abs(P.z - cz - b) < h;
    // Abbauen an freien Felsen
    if (!full) { let best = null, bd = 1.55; for (const rk of r.rocks) if (!rk.drill && rk.hp > 0) { const d = Math.hypot(rk.x - P.x, rk.z - P.z); if (d < bd) { bd = d; best = rk; } }
      if (best) { P.work = true; if (!P.walk) P.ang = Math.atan2(best.x - P.x, best.z - P.z); P.mineT += dt; if (P.mineT >= mineT()) { P.mineT = 0; best.hp--; best.hit = 0.15; cntAdd('hand'); S.z[i].hm = (S.z[i].hm || 0) + 1; S.bag['o' + i] = (S.bag['o' + i] || 0) + (i === 1 && n + 1 < cap() ? 2 : 1); if (i === 3 && Math.random() < 0.08) { const v = ZN[3].val * 5 * priceM(); earn(v, best.x, best.z); sold(v, false); addFloat('Nugget!', best.x, 2.2, best.z, '#ffd54f'); } sfx('pick'); dust(best.x, 0.6, best.z, 3, ZN[i].oreC); if (S.tut === 0) S.tut = 1; } }
      else P.mineT = 0; }
    P.xferT += dt;
    if (P.xferT >= 0.05) {
      P.xferT = 0; const ok = 'o' + i;
      let did = false;
      // aus einem Bohrturm-Bunker nehmen
      if (!full) for (let k = 0; k < 6 && !did; k++) { const e = r.mach['d' + k]; if (e && zs.hop[k] > 0 && Math.hypot(P.x - e.x, P.z - (e.z + (L.hopZ - L.rockZ))) < 1.15) { zs.hop[k]--; S.bag[ok] = (S.bag[ok] || 0) + 1; zs.hm = (zs.hm || 0) + 1; sfx('drop'); did = true; if (S.tut === 0) S.tut = 1; } }
      if (did) {}
      else if (lp(...L.trich) && S.bag[ok] > 0) { S.bag[ok]--; zs.inP++; sfx('drop'); if (S.tut === 1) S.tut = 2; }
      else if (i === 0 && r.mach.kw && S.bag.o0 > 0 && zs.bunk < KWCAP[lvOf(0, 'kw') - 1] - 1 && Math.hypot(P.x - r.mach.kw.x, P.z - r.mach.kw.z) < 2.5) { S.bag.o0--; zs.bunk++; sfx('drop'); }
      else if (lp(...L.pal) && !full && zs.outA + zs.outP > 0) { if (zs.outP > 0) zs.outP--; else zs.outA--; S.bag['p' + i] = (S.bag['p' + i] || 0) + 1; sfx('drop'); if (S.tut === 2) S.tut = 3; }
      else if (lp(...L.dock)) { for (let j = NZ - 1; j >= 0; j--) if (S.bag['p' + j] > 0) { S.bag['p' + j]--; zs.dk['p' + j] = (zs.dk['p' + j] || 0) + 1; sfx('drop'); if (S.tut === 3) S.tut = 4; break; } }
    }
    if (Math.hypot(P.x - cx - L.kasse[0], P.z - cz - L.kasse[1]) < 1.7 && zs.cash > 0) { earn(zs.cash, cx + L.kasse[0], cz + L.kasse[1], P); zs.cash = 0; if (S.tut === 4) S.tut = 5; }
    stepPads(i, dt);
    // Büro
    const ob = i === 0 && lp(...L.bueroPad);
    if (ob && !P.onBuero && !P.walkedOff) openPanel('up'); P.onBuero = ob; if (!ob) P.walkedOff = false;
    // Reparieren: neben einer gestörten Maschine stehen
    P.fixing = null;
    for (const k in r.mach) { const e = r.mach[k]; if (!e.broken || !e.m) continue; if (Math.hypot(P.x - e.x, P.z - e.z) < e.r + 1.1) { P.fixing = e; e.fix += dt / (1.5 * (1 - 0.2 * rs('t_fix'))); P.work = true; if (e.fix >= 1) repaired(e); break; } }
  }
  let payT = 0;
  // Kauf-Felder: bezahlt wird erst nach kurzem Stehenbleiben, beim Darüberlaufen geht kein Geld weg
  function stepPads(i, dt) {
    const r = R[i], zs = S.z[i];
    for (const k in r.pads) {
      const rec = r.pads[k], sl = rec.sl; if (Math.abs(P.x - rec.x) > rec.sz / 2 + 0.05 || Math.abs(P.z - rec.z) > rec.sz / 2 + 0.05) { rec.dw = 0; rec.told = false; continue; }
      if (maxed(i, sl)) continue; // Feld verschwindet erst beim nächsten Abgleich – nichts mehr bezahlen
      if ((sl.kind === 'gate' || sl.kind === 'lift') && !mTaskOk(i)) { if (!rec.told) { rec.told = true; const o = mTaskProg(i).find((x) => x[0] < x[1]); toast('Erst die Minen-Aufgaben schaffen – als Nächstes: ' + o[2] + ' (' + fmt(o[0]) + ' / ' + fmt(o[1]) + ').'); toastT = 4.5; } continue; }
      rec.dw = (rec.dw || 0) + dt; if (rec.dw < 0.3 || (DBG && window.__botNoPad)) continue;
      const cur = sl.kind === 'gate' || sl.kind === 'lift' ? 0 : lvOf(i, sl.k), cost = slotCost(i, sl, cur + 1), paid = zs.paid[k] || 0, left = cost - paid;
      if (S.money > 0 && left > 0) { const pay = devInf ? left : Math.min(S.money, left, Math.max(cost * dt / 1.3, 30 * dt)); S.money -= pay; zs.paid[k] = paid + pay; payT += dt; if (payT > 0.09) { payT = 0; sfx('pay'); } }
      if ((zs.paid[k] || 0) >= cost - 1e-6) { buy(i, sl); if (S.tut === 5 && sl.kind === 'drill') S.tut = 9; break; }
    }
  }
  // Feld vor dem Labor öffnet das Forschungsfenster
  // öffnet erst, wenn man kurz auf dem Feld stehen bleibt – beim Drüberlaufen nicht
  function labPadStep(dt) {
    const [px, pz] = W(0, ...L.labPad), on = lvOf(0, 'lab') > 0 && Math.abs(P.x - px) < 1.0 && Math.abs(P.z - pz) < 0.9;
    P.labT = on && !P.walk ? (P.labT || 0) + dt : 0;
    if (on && P.labT > 0.45 && !P.onLab && !P.walkedOffLab) { P.onLab = true; openResearch(); } if (!on) { P.onLab = false; P.walkedOffLab = false; }
  }
  function buildLabPad() {
    if (R[0].labPad) return; const [px, pz] = W(0, ...L.labPad), g = grp(R[0].grp);
    box(g, 1.6, 0.04, 1.2, 0x1f4a47, px, 0.02, pz); box(g, 1.3, 0.045, 0.9, 0x2a6b66, px, 0.025, pz); TM.signPost('Labor', 'flask', px - 1.55, pz - 0.35, g); R[0].labPad = g;
  }
  // Aufzüge: Ebene 1↔2 wie bisher; ab Ebene 2 hat jede Ebene rechts einen Aufzug nach unten (3.3, Dev) und links den Ausgang nach oben
  const DL = []; // DL[lv] = Aufzug von Ebene lv nach lv+1 gebaut (lv ≥ 1)
  const upC = (lv) => (lv === 1 ? CAGE[1] : { x: 112.5, z: LZ[lv] - 3.5 }), downC = (lv) => (lv === 0 ? CAGE[0] : { x: CX(lvLast(lv)) + 11.4, z: LZ[lv] + 4.6 });
  function cagesOf(lv) { const out = []; if (lv === SURF) return [{ c: SUTC(), to: 0 }]; if (lv === 0) { if (LIFT.built) out.push({ c: CAGE[0], to: 1 }); if (S.surf && SURF > 0) out.push({ c: SUHC, to: SURF }); } else { out.push({ c: upC(lv), to: lv - 1 }); if (DL[lv]) out.push({ c: downC(lv), to: lv + 1 }); } return out; }
  function stepCage(dt) {
    if (!LIFT.built && !S.surf) return;
    if (LIFT.ride) { const rd = LIFT.ride; rd.t += dt; if (rd.t >= 0.6 && !rd.done) { rd.done = true; const from = P.lv; P.lv = rd.to; const c = rd.to === SURF ? SUTC() : from === SURF ? SUHC : rd.to > from ? upC(rd.to) : downC(rd.to); P.x = c.x; P.z = c.z + 0.6; camT.set(P.x, 0, P.z); setLevel(P.lv); P.cageLock = true; } if (rd.t >= 1.3) LIFT.ride = null; return; }
    let near = null; for (const q of cagesOf(P.lv)) if (Math.hypot(P.x - q.c.x, P.z - (q.c.z + 0.6)) <= 1.2) near = q;
    if (!near) { P.cageLock = false; P.cageT = 0; return; }
    if (P.cageLock) return;
    P.cageT += dt; if (P.cageT > 0.7) { P.cageT = 0; LIFT.ride = { t: 0, to: near.to }; sfx('lift'); }
  }
  function buildDeepLift(lv) { // Aufzug von Ebene lv nach lv+1
    if (DL[lv]) return; DL[lv] = true; ensureLevel(lv + 1);
    const a = M.elevator(), d = downC(lv); a.g.position.set(d.x, 0, d.z - 0.6); LG[lv].add(a.g); TM.signPost('Aufzug ↓', 'lift', d.x - 2.6, d.z + 1.0, LG[lv]);
    const b = M.elevator(), u = upC(lv + 1); b.g.position.set(u.x, 0, u.z - 0.6); LG[lv + 1].add(b.g); TM.signPost('Aufzug ↑', 'lift', u.x - 3.2, u.z + 1.0, LG[lv + 1]);
  }
  const CAVEB = new Set([0, 1]);
  function ensureLevel(lv) { if (lv === SURF) return buildSurface(); if (lv < NLV && !CAVEB.has(lv)) { CAVEB.add(lv); buildCave(lv); } }

  // ---------- Strom-Update (Dev): Oberfläche mit Solarfeld und Windpark ----------
  const SURF = NEW ? NLV : -1;
  if (NEW) { LZ.push(-140); const g = new T3.Group(); g.visible = false; scene.add(g); LG.push(g); }
  const SU = { built: false, t: 60, sun: 1, wind: 0.6, hall: null, top: null, rows: [], mills: [], pads: [], bats: [], inv: null, board: null, boardKey: '', sky: new T3.Color() };
  const SUHC = { x: -15.8, z: -6.4 }, SUBUY = [-15.8, -3.4], SUMAXS = 8, SUMAXW = 6, SUMAXB = 4, SOLKW = 600, WINDKW = 800, WINDMIN = 0.3, BATCAP = 600000, BATRATE = 2500;
  const SUTC = () => ({ x: -19.5, z: LZ[SURF] - 4.0 });
  const SUBAT = (k) => [-12.4 + (k % 2) * 1.9, LZ[SURF] - 5.4 + Math.floor(k / 2) * 1.6], SUSOL = (k) => [-34, LZ[SURF] - 8.6 + k * 2.2], SUWIN = (k) => [-7 + (k % 2) * 7, LZ[SURF] - 7.5 + Math.floor(k / 2) * 5.5];
  const surfBase = () => { const kw = slot(0, 'kw'); return kw ? slotCost(0, kw, 5) : 1e7; };
  const SUK = { sol: ['solar', SUMAXS, 0.15, 'Solarreihe', 'bolt'], wind: ['wind', SUMAXW, 0.3, 'Windrad', 'gear'], bat: ['bat', SUMAXB, 0.25, 'Batterie', 'box'] }, suN = (k) => S[SUK[k][0]] | 0;
  const surfCost = (k) => (k === 'lift' ? surfBase() : surfBase() * SUK[k][2] * Math.pow(1.6, suN(k)));
  const solarKW = () => (S.surf ? (S.solar | 0) * SOLKW * SU.sun : 0), windKW = () => (S.surf ? (S.wind | 0) * WINDKW * SU.wind : 0), surfKW = () => solarKW() + windKW();
  function buildSurfHall() {
    if (SU.hall) return; const m = M.bigLift(); m.g.position.set(SUHC.x, 0, SUHC.z - 0.8); LG[0].add(m.g); SU.hall = m; TM.signPost('Oberfläche ↑', 'bolt', SUHC.x - 2.7, SUHC.z + 0.4, LG[0]);
  }
  function buildSurface() {
    if (SU.built) return; SU.built = true; const g = LG[SURF], z0 = LZ[SURF];
    const gt = labelTex(512, 512, (c, w, h) => { c.fillStyle = '#4c7a36'; c.fillRect(0, 0, w, h); let s = 7; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      for (let k = 0; k < 70; k++) { const x = r() * w, y = r() * h, rd = 30 + r() * 70, gr = c.createRadialGradient(x, y, 0, x, y, rd), col = ['74,112,50', '86,128,58', '66,100,44', '92,122,62'][k % 4]; gr.addColorStop(0, 'rgba(' + col + ',.55)'); gr.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = gr; c.fillRect(x - rd, y - rd, rd * 2, rd * 2); }
      c.lineWidth = 1.5; for (let k = 0; k < 1400; k++) { const x = r() * w, y = r() * h; c.strokeStyle = k % 3 ? 'rgba(52,84,36,.5)' : 'rgba(120,160,80,.45)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 3, y - 4 - r() * 4); c.stroke(); }
      for (let k = 0; k < 18; k++) { c.fillStyle = ['rgba(255,247,190,.8)', 'rgba(255,255,255,.75)'][k % 2]; c.beginPath(); c.arc(r() * w, r() * h, 1.6, 0, 7); c.fill(); } });
    gt.tex.wrapS = gt.tex.wrapT = T3.RepeatWrapping; gt.tex.repeat.set(7, 3.5);
    const gr = new T3.Mesh(new T3.PlaneGeometry(120, 60), new T3.MeshLambertMaterial({ map: gt.tex })); gr.rotation.x = -Math.PI / 2; gr.position.set(-20, -0.01, z0); gr.receiveShadow = true; g.add(gr);
    box(g, 3.2, 0.03, 22, 0x8a7a5c, -19.5, 0.0, z0 + 1); for (let k = 0; k < 14; k++) box(g, 0.5 + (k % 3) * 0.2, 0.035, 0.4, 0x9a8c70, -20.6 + ((k * 7) % 11) * 0.2, 0.005, z0 - 9 + k * 1.6);
    for (const [x, z, s] of [[-46, z0 - 12, 1.2], [-44, z0 + 9, 1], [4, z0 + 9, 1.1], [7, z0 - 12, 1.3], [-12, z0 - 14, 0.9], [-30, z0 - 14, 1.1], [-2, z0 + 11, 0.8], [-38, z0 + 11, 1]]) {
      cyl(g, 0.18 * s, 0.25 * s, 1.6 * s, 0x6b4a2a, x, 0.8 * s, z, 8); add(g, new T3.ConeGeometry(1.2 * s, 2.6 * s, 9), 0x2f6b2a, x, 2.6 * s, z); add(g, new T3.ConeGeometry(0.9 * s, 2.0 * s, 9), 0x3a7f33, x, 3.6 * s, z); }
    for (const [x, z] of [[-42, z0 - 2], [-26, z0 + 8], [2, z0 + 2], [-13, z0 + 8]]) add(g, new T3.DodecahedronGeometry(0.6, 0), 0x8a8a84, x, 0.3, z);
    const sunM = new T3.Mesh(new T3.SphereGeometry(3, 16, 12), new T3.MeshBasicMaterial({ color: 0xfff2b0, fog: false })); g.add(sunM); SU.sunM = sunM;
    const t = M.bigLift(), c = SUTC(); t.g.position.set(c.x, 0, c.z - 0.8); g.add(t.g); SU.top = t; TM.signPost('Mine ↓', 'lift', c.x + 2.6, c.z + 0.4, g);
    const inv = M.inverter(); inv.g.position.set(-25.5, 0, z0 - 4.5); g.add(inv.g); SU.inv = inv;
    const bl = labelTex(512, 256, () => {}), bm = new T3.Mesh(new T3.PlaneGeometry(2.6, 1.3), new T3.MeshBasicMaterial({ map: bl.tex })); bm.position.set(-25.5, 2.6, z0 - 4.4); g.add(bm);
    box(g, 0.12, 2.0, 0.12, 0x6b6f75, -26.6, 1.0, z0 - 4.6); box(g, 0.12, 2.0, 0.12, 0x6b6f75, -24.4, 1.0, z0 - 4.6); SU.board = bl;
    SU.pads = [{ k: 'sol', x: -25.5, z: z0 + 4.2 }, { k: 'wind', x: -13.5, z: z0 + 4.2 }, { k: 'bat', x: -13.5, z: z0 + 0.6 }].map((p) => { const L2 = labelTex(256, 256, () => {}), m = new T3.Mesh(new T3.PlaneGeometry(2.2, 2.2), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.04, p.z); g.add(m); return Object.assign(p, { m, L: L2, key: '', t: 0, lock: false }); });
    surfSync();
  }
  function surfSync() {
    if (!SU.built) return; const g = LG[SURF];
    while (SU.rows.length < Math.min(SUMAXS, S.solar | 0)) { const k = SU.rows.length, m = M.solarRow(), [x, z] = SUSOL(k); m.g.position.set(x, 0, z); g.add(m.g); SU.rows.push(m); }
    while (SU.bats.length < Math.min(SUMAXB, S.bat | 0)) { const k = SU.bats.length, b = grp(g, SUBAT(k)[0], 0, SUBAT(k)[1]); box(b, 1.5, 0.15, 1.1, 0x5a5f66, 0, 0.07, 0); box(b, 1.3, 1.5, 0.9, 0xe8ecef, 0, 0.9, 0); box(b, 1.34, 0.12, 0.94, 0x2e7d32, 0, 1.45, 0);
      for (let j = 0; j < 4; j++) box(b, 0.18, 0.06, 0.02, 0x7cff7a, -0.4 + j * 0.27, 1.15, 0.46); box(b, 0.5, 0.3, 0.02, 0x30343a, 0, 0.6, 0.46); SU.bats.push(b); }
    while (SU.mills.length < Math.min(SUMAXW, S.wind | 0)) { const k = SU.mills.length, m = M.windmill(), [x, z] = SUWIN(k); m.g.position.set(x, 0, z); m.g.rotation.y = -0.3; g.add(m.g); SU.mills.push(m); }
  }
  function surfObs(out, lv) {
    if (lv === 0 && S.surf) out.push([SUHC.x - 1.6, SUHC.z + 0.4, 0.35], [SUHC.x + 1.6, SUHC.z + 0.4, 0.35], [SUHC.x, SUHC.z - 0.8, 1.3]);
    if (lv !== SURF) return; const c = SUTC(); out.push([c.x - 1.6, c.z + 0.4, 0.35], [c.x + 1.6, c.z + 0.4, 0.35], [c.x, c.z - 0.8, 1.3], [-25.5, LZ[SURF] - 4.5, 0.8]);
    for (let k = 0; k < SU.rows.length; k++) { const [x, z] = SUSOL(k); for (let d = -5; d <= 5; d += 2) out.push([x + d, z, 0.75]); }
    for (let k = 0; k < SU.mills.length; k++) { const [x, z] = SUWIN(k); out.push([x, z, 1.3]); }
    for (let k = 0; k < SU.bats.length; k++) { const [x, z] = SUBAT(k); out.push([x, z, 0.85]); }
  }
  function surfPadDraw(p) {
    const n = suN(p.k), mx = SUK[p.k][1], full = n >= mx, cost = surfCost(p.k), ok = S.money >= cost, key = n + '|' + full + '|' + ok + '|' + Math.round(p.t * 10);
    if (key === p.key) return; p.key = key; const c = p.L.g, w = 256, h = 256; c.clearRect(0, 0, w, h);
    c.fillStyle = full ? 'rgba(60,60,60,.55)' : ok ? 'rgba(46,125,50,.82)' : 'rgba(120,40,40,.75)'; rrect(c, 8, 8, w - 16, h - 16, 34); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; rrect(c, 8, 8, w - 16, h - 16, 34); c.stroke();
    if (p.t > 0 && !full) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(14, h - 30, (w - 28) * Math.min(1, p.t / 0.45), 14); }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 34px Fredoka, sans-serif'; c.fillText(SUK[p.k][3], w / 2, 52);
    paintIcon(c, SUK[p.k][4], w / 2, 112, 56, '#fff', 2.4); c.font = '600 28px Fredoka, sans-serif'; c.fillText(n + ' / ' + mx, w / 2, 166); c.font = '700 32px Fredoka, sans-serif'; c.fillText(full ? 'Voll ausgebaut' : fmt(cost), w / 2, 206);
    p.L.tex.needsUpdate = true;
  }
  function surfPadStep(dt) {
    for (const p of SU.pads) { const on = Math.abs(P.x - p.x) < 1.1 && Math.abs(P.z - p.z) < 1.1;
      if (!on) { p.lock = false; p.t = 0; continue; } if (p.lock) continue;
      p.t += dt; if (p.t < 0.45) continue; p.lock = true; p.t = 0;
      const n = suN(p.k), mx = SUK[p.k][1]; if (n >= mx) { toast('Schon voll ausgebaut.'); continue; }
      const cost = surfCost(p.k); if (S.money < cost) { toast('Zu wenig Geld – du brauchst ' + fmt(cost)); continue; }
      S.money -= cost; S[SUK[p.k][0]] = n + 1; surfSync(); sfx('coin'); toast(p.k === 'sol' ? 'Solarreihe ' + (n + 1) + ' gebaut – bis ' + SOLKW + ' kW bei Sonne' : p.k === 'wind' ? 'Windrad ' + (n + 1) + ' gebaut – bis ' + WINDKW + ' kW bei Wind' : 'Batterie ' + (n + 1) + ' gebaut – speichert überschüssigen Strom für die Nacht'); saveLocal(); }
  }
  const SUBP = { t: 0, lock: false, m: null, L: null, key: '' };
  function surfBuyStep(dt) {
    if (!NEW || S.surf || !BAHN.built) { if (SUBP.m) SUBP.m.visible = false; return; }
    if (!SUBP.m) { SUBP.L = labelTex(256, 256, () => {}); SUBP.m = new T3.Mesh(new T3.PlaneGeometry(2.2, 2.2), new T3.MeshBasicMaterial({ map: SUBP.L.tex, transparent: true, depthWrite: false })); SUBP.m.rotation.x = -Math.PI / 2; SUBP.m.position.set(SUBUY[0], 0.045, SUBUY[1]); LG[0].add(SUBP.m); }
    SUBP.m.visible = true; const cost = surfCost('lift'), ok = S.money >= cost, key = ok + '|' + Math.round(SUBP.t * 10);
    if (key !== SUBP.key) { SUBP.key = key; const c = SUBP.L.g, w = 256, h = 256; c.clearRect(0, 0, w, h); c.fillStyle = ok ? 'rgba(46,125,50,.82)' : 'rgba(120,40,40,.75)'; rrect(c, 8, 8, w - 16, h - 16, 34); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; rrect(c, 8, 8, w - 16, h - 16, 34); c.stroke();
      if (SUBP.t > 0) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(14, h - 30, (w - 28) * Math.min(1, SUBP.t / 0.45), 14); }
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 30px Fredoka, sans-serif'; c.fillText('Aufzug zur', w / 2, 46); c.fillText('Oberfläche', w / 2, 82); paintIcon(c, 'lift', w / 2, 136, 56, '#fff', 2.4); c.font = '700 32px Fredoka, sans-serif'; c.fillText(fmt(cost), w / 2, 200); SUBP.L.tex.needsUpdate = true; }
    const on = Math.abs(P.x - SUBUY[0]) < 1.1 && Math.abs(P.z - SUBUY[1]) < 1.1;
    if (!on) { SUBP.lock = false; SUBP.t = 0; return; } if (SUBP.lock) return; SUBP.t += dt; if (SUBP.t < 0.45) return; SUBP.lock = true; SUBP.t = 0;
    if (S.money < cost) { toast('Zu wenig Geld – du brauchst ' + fmt(cost)); return; }
    S.money -= cost; S.surf = 1; buildSurfHall(); sfx('coin'); toast('Großer Aufzug gebaut! Fahr hoch zur Oberfläche und bau Solar und Wind.'); SUBP.m.visible = false; saveLocal();
  }
  function stepSurf(dt) {
    if (!NEW) return; SU.t += dt; const ph = (SU.t % 240) / 240; SU.sun = Math.max(0, Math.min(1, Math.sin(ph * Math.PI * 2) * 1.4));
    const w = 0.6 + 0.3 * Math.sin(SU.t / 37) + 0.15 * Math.sin(SU.t / 11.3 + 1); SU.wind = Math.max(WINDMIN, Math.min(1, w));
  }
  function renderSurf(dt, now) {
    if (SU.hall && P.lv === 0 && camT.x < 0) { SU.hall.st.work = !!(LIFT.ride && (LIFT.ride.to === SURF)); TM.animate(SU.hall, dt, now); }
    if (P.lv !== SURF || !SU.built) return; const ph = (SU.t % 240) / 240, a = ph * Math.PI * 2, d = SU.sun, z0 = LZ[SURF];
    SU.sky.setHex(0x0b1230).lerp(new T3.Color(0x8ec9f0), Math.min(1, d * 1.5)); if (d > 0 && d < 0.35) SU.sky.lerp(new T3.Color(0xf0a070), (0.35 - d) * 1.4);
    scene.background.copy(SU.sky); scene.fog.color.copy(SU.sky); scene.fog.near = 40; scene.fog.far = 110;
    hemi.intensity = 0.3 + 0.55 * d; sun.intensity = 0.1 + 0.75 * d; headLamp.intensity = d < 0.2 ? 0.9 : 0;
    SU.sunM.position.set(camT.x + Math.cos(a) * 60, Math.sin(a) * 40 + 4, z0 - 50); SU.sunM.material.color.setHex(d > 0 ? 0xfff2b0 : 0xdde6ff); SU.sunM.visible = true;
    for (const m of SU.mills) { m.st.speed = SU.wind; TM.animate(m, dt, now); } if (SU.inv) TM.animate(SU.inv, dt, now); if (SU.top) { SU.top.st.work = !!LIFT.ride; TM.animate(SU.top, dt, now); }
    for (const p of SU.pads) surfPadDraw(p);
    const key = Math.round(solarKW()) + '|' + Math.round(windKW()) + '|' + Math.round(PW.bat || 0) + '|' + (S.bat ? Math.round((S.batE || 0) / (S.bat * BATCAP) * 100) : -1); if (key !== SU.boardKey) { SU.boardKey = key; const c = SU.board.g, w = 512, h = 256; c.fillStyle = '#1d2a22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#9aa3ab'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#7cff7a'; c.font = '700 40px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('Ökostrom', w / 2, 56); c.font = '600 36px Fredoka, sans-serif'; c.fillStyle = '#ffd27a'; c.fillText('Solar: ' + Math.round(solarKW()) + ' kW (' + Math.round(SU.sun * 100) + ' % Sonne)', w / 2, 122); c.fillStyle = '#9fd8ff'; c.fillText('Wind: ' + Math.round(windKW()) + ' kW (' + Math.round(SU.wind * 100) + ' % Wind)', w / 2, 180); c.fillStyle = '#fff'; c.fillText(S.bat ? 'Akku: ' + Math.round((S.batE || 0) / (S.bat * BATCAP) * 100) + ' % (' + (PW.bat > 0 ? '+' + Math.round(PW.bat) : Math.round(PW.bat)) + ' kW)' : 'Gesamt: ' + Math.round(surfKW()) + ' kW', w / 2, 232); SU.board.tex.needsUpdate = true; }
  }

  // ---------- Geld ----------
  const flyCash = [];
  function earn(v, x, z, tgt) {
    if (tgt) { const n = Math.min(8, Math.max(1, Math.round(Math.log10(v + 1) * 1.6))); for (let k = 0; k < n; k++) flyCash.push({ x: x - 0.3 + ((k % 2) - 0.5) * 0.56, y: 0.75 + Math.floor(k / 2) * 0.1, z: z + 0.15, tgt, t: -k * 0.05, ry: k * 0.4 }); }
    S.money += v; addFloat('+' + fmt(v), x, 1.4, z, '#ffe082'); sfx('coin');
  }
  let autoAcc = 0, rateT = 0;
  function sold(v, auto) { S.life += v; if (auto) autoAcc += v; cntAdd('earn', v); }

  // ---------- Strom ----------
  const PW = { sup: NOT, dem: 0, f: 1, short: 0 };
  function stepPower(dt) {
    let dem = 0;
    for (let i = 0; i < NZ; i++) { if (!S.z[i].u) continue; for (const sl of SLOTS[i]) { const l = lvOf(i, sl.k); if (l > 0) dem += powOf(i, sl.kind, l); } }
    if (LIFT.built) dem += 25;
    if (HOCH.built) dem += 10;
    const kw = R[0].mach.kw, kl = lvOf(0, 'kw'), zs0 = S.z[0];
    const kwOn = kw && !kw.broken && zs0.bunk > 0;
    const not = notP() + surfKW(), sup = devPow ? 1e9 : not + (kwOn ? kwOut(kl) : 0);
    if (kwOn) { const load = Math.max(0, Math.min(1, (dem - not) / kwOut(kl))); zs0.bunk = Math.max(0, zs0.bunk - KWBURN[kl - 1] * (1 - 0.08 * rs('v_coal')) * Math.max(0.15, load) * dt); kw.work = true; } else if (kw) kw.work = false;
    let sup2 = sup; const bn = S.surf ? S.bat | 0 : 0;
    if (bn && !devPow) { const cap = bn * BATCAP, rate = bn * BATRATE; S.batE = Math.max(0, Math.min(cap, +S.batE || 0)); const diff = sup - dem;
      if (diff > 0) { const c = Math.min(diff, rate); S.batE = Math.min(cap, S.batE + c * dt); PW.bat = -c; } else { const d = Math.min(-diff, rate, S.batE / Math.max(dt, 1e-3)); S.batE -= d * dt; sup2 += d; PW.bat = d; } } else PW.bat = 0;
    PW.sup = sup2; PW.dem = dem; PW.f = dem > 0 ? Math.min(1, sup2 / dem) : 1;
    if (PW.f < 0.999) { PW.short += dt; if (PW.short > 2) tip(2, 'Zu wenig Strom! Die Maschinen laufen langsamer. Bau das Kraftwerk in der Kohle-Mine und füttere es mit Kohle.'); } else PW.short = 0;
    return PW.f;
  }

  // ---------- Simulation einer Mine ----------
  function poseRest(e) { const r = R[e.i], base = e.m.g.position; if (e.kind === 'arm') TM.armPose(e.m, 0, 1.2, (CZ(e.i) + L.beltZ) - base.z, 0.6); else { const [px, pz] = W(e.i, L.pal[0] - 0.4, L.pal[1]); TM.armPose(e.m, (px - base.x) * 0.5, 1.3, (pz - base.z) * 0.5, 0.6); } }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function armMove(e, from, to, t, open) { const s = t * t * (3 - 2 * t), p = lerp3(from, to, s), base = e.m.g.position; p[1] += Math.sin(Math.PI * t) * 0.55; TM.armPose(e.m, p[0] - base.x, p[1], p[2] - base.z, open); e.tip = p; }
  function stepArm(e, dt, f) {
    const i = e.i, zs = S.z[i], a = e.a, l = lvOf(i, e.key), T = (armT(l) * (e.kind === 'oarm' ? 0.9 : 1)) / (1 + 0.06 * rs('b_arm')), base = e.m.g.position, grip = 1 + 0.1 * rs('b_grip');
    e.work = a.ph !== 'idle'; if (e.broken) { e.work = false; return; }
    const sp = dt * Math.max(0.05, f);
    if (a.ph === 'idle') {
      if (e.kind === 'arm') {
        if (!lvOf(i, 'eb')) return; const k0 = 2 * (+e.key[1]); let src = -1;
        for (const k of [k0, k0 + 1]) if (R[i].mach['d' + k] && zs.hop[k] > 0 && (src < 0 || zs.hop[k] > zs.hop[src])) src = k;
        if (src < 0) return; const [hx, hz] = W(i, L.rock[src], L.hopZ);
        Object.assign(a, { ph: 'go', t: 0, src, from: [base.x, 1.2, CZ(i) + L.beltZ], to: [hx, 0.95, hz] }); sfxAt('servo', e.x, e.z);
      } else {
        if (zs.outA + zs.outP <= 0) return; const [px, pz] = W(i, L.pal[0] - 0.45, L.pal[1]);
        Object.assign(a, { ph: 'go', t: 0, from: e.tip || [base.x, 1.3, base.z + 0.5], to: [px, 0.45 + Math.min(1.2, (zs.outA + zs.outP) / 9 * 0.15), pz] }); sfxAt('servo', e.x, e.z);
      }
    }
    if (a.ph === 'go') { a.t += sp / (T * 0.35); armMove(e, a.from, a.to, Math.min(1, a.t), 0.9); if (a.t >= 1) { a.ph = 'grab'; a.t = 0; } return; }
    if (a.ph === 'grab') { a.t += sp / (T * 0.15); armMove(e, a.to, a.to, 1, 0.9 - Math.min(1, a.t) * 0.8);
      if (a.t >= 1) {
        if (e.kind === 'arm') { const n = Math.min(Math.round(ARMCAP[l - 1] * grip), zs.hop[a.src]); zs.hop[a.src] -= n; a.n = n; a.aa = n; const bx = e.x; a.from = a.to; a.to = [bx, 0.75, CZ(i) + L.beltZ]; }
        else { const n = Math.min(Math.round(OCAP[l - 1] * grip), zs.outA + zs.outP), na = Math.min(n, zs.outA); zs.outA -= na; zs.outP -= n - na; a.n = n; a.aa = na; const [rx, rz] = W(i, L.rutX, L.rutZ0 + 0.25); a.from = a.to; a.to = [rx, 1.0, rz]; }
        a.ph = 'carry'; a.t = 0; } return; }
    if (a.ph === 'carry') { a.t += sp / (T * 0.35); armMove(e, a.from, a.to, Math.min(1, a.t), 0.1); if (a.t >= 1) { a.ph = 'drop'; a.t = 0; } return; }
    if (a.ph === 'drop') { a.t += sp / (T * 0.15); armMove(e, a.to, a.to, 1, 0.1 + Math.min(1, a.t) * 0.8);
      if (a.t >= 1) {
        if (a.n > 0) { if (e.kind === 'arm') R[i].belt.push({ x: e.x, n: a.n, a: a.aa }); else R[i].rut.push({ s: 0, n: a.n, a: a.aa, p: 'p' + i }); }
        a.n = 0; a.aa = 0; a.ph = 'back'; a.t = 0; a.from = a.to; a.to = e.kind === 'arm' ? [e.x, 1.2, CZ(i) + L.beltZ] : [base.x - 0.6, 1.3, base.z + 0.4]; } return; }
    if (a.ph === 'back') { a.t += sp / (T * 0.2); armMove(e, a.from, a.to, Math.min(1, a.t), 0.6); if (a.t >= 1) a.ph = 'idle'; }
  }
  function maybeBreak(e, dt) {
    if (e.broken || !e.work || S.tut < 6 || DBG && QS.has('nobreak')) return;
    let n = 0; for (const z of S.z) for (const k in z.lv) if (z.lv[k] > 0 && k !== 'o1') n++; if (n < 5) return;
    const l = Math.max(1, lvOf(e.i, e.key)); if (Math.random() < dt / (MTBF[l - 1] * (1 + 0.15 * rs('t_mtbf')))) breakDown(e);
  }
  function breakDown(e) { e.broken = true; e.fix = 0; e.work = false; if (e.m) e.m.st.broken = true; sfxAt('alarm', e.x, e.z, 1.4); tip(4, 'Störung! Lauf zur blinkenden Maschine und bleib kurz daneben stehen, um sie zu reparieren – oder kauf einen Wartungs-Roboter.'); }
  function repaired(e) { if (e.i != null && S.z[e.i]) S.z[e.i].fx = (S.z[e.i].fx || 0) + 1; e.broken = false; e.fix = 0; if (e.m) e.m.st.broken = false; sfxAt('clank', e.x, e.z); addFloat('Repariert', e.x, 2.4, e.z, '#9fe8a0'); }
  // Abbau-Art je Mine: Bagger und Förderschacht liefern in Ladungen, Laugung läuft langsam an, Waschrinnen brauchen das Wasserrad,
  // Steinbrecher finden manchmal Edelsteine, Fräsen verschleißen (Walze wechseln = Reparatur), Laser überhitzen und kühlen kurz ab
  const EXB = [1, 4, 1, 1, 1, 6, 1, 1]; while (EXB.length < NZ) EXB.push(1);
  function exF(i, e, dt) {
    e.run = (e.run || 0) + dt;
    switch (i) {
      case 2: return 0.8 + 0.4 * Math.min(1, e.run / 15);
      case 3: return 1;
      case 6: e.wear = (e.wear || 0) + dt / 240; if (e.wear >= 1) { e.wear = 0; breakDown(e); tip(20, 'Die Schneidwalze ist stumpf – stell dich an die Fräse und wechsle sie, oder lass den Wartungs-Roboter ran.'); } return 1.15 - 0.4 * e.wear;
      case 7: e.heat = (e.heat || 0) + dt / 25; if (e.heat >= 1) { e.heat = 0; e.cool = 6; } return 1.22;
      default: return 1;
    }
  }
  function exOut(i, e, n) {
    if (P.lv !== LVL(i) || Math.abs(e.x - P.x) > 24) return;
    if (n > 1) { sfxAt('thunk', e.x, e.z, 0.7); dust(e.x, 0.9, e.z + 1.3, 3, ZN[i].oreC); }
    if (i === 4 && Math.random() < 0.015) { const v = ZN[4].val * 15 * priceM(); S.z[4].cash += v; sold(v, false); addFloat('Edelstein! +' + fmt(v), e.x, 2.4, e.z, '#9fe8ff'); spark(e.x, 1.2, e.z, 10, 0x9fe8ff); sfxAt('coin', e.x, e.z, 2); }
  }
  function stepZone(i, dt, f) {
    const r = R[i], zs = S.z[i]; if (!r.built) return;
    const gf = gasF(i); f *= gf;
    // Felsen wachsen nach (nur ohne Bohrturm)
    for (const rk of r.rocks) { if (!rk.drill && rk.hp <= 0) { rk.t += dt; if (rk.t > 7) { rk.hp = rk.max; rk.t = 0; } } const s = rk.drill ? 0.85 : rk.hp <= 0 ? 0.32 : 0.55 + 0.45 * (rk.hp / rk.max); rk.m.g.scale.setScalar(s * (1 + (rk.hit > 0 ? 0.12 : 0))); rk.m.g.visible = !(rk.drill && i > 0); rk.hit = Math.max(0, rk.hit - dt); }
    // Bohrtürme
    for (let k = 0; k < 6; k++) { const e = r.mach['d' + k]; if (!e) continue; const l = lvOf(i, e.key);
      const hc = hopCap(), B = EXB[i]; e.work = !e.broken && zs.hop[k] < hc && f > 0.02 && !(e.cool > 0); if (e.cool > 0) e.cool -= dt * f; if (e.work) { e.acc = (e.acc || 0) + DRILL[l - 1] * (1 + 0.06 * rs('b_drill')) * f * exF(i, e, dt) * dt; while (e.acc >= B && zs.hop[k] + B <= hc) { e.acc -= B; zs.hop[k] += B; exOut(i, e, B); } } else e.run = Math.max(0, (e.run || 0) - dt * 2); maybeBreak(e, dt); }
    // Greifarme
    for (let k = 0; k < 3; k++) { const e = r.mach['a' + k]; if (e) { stepArm(e, dt, f); maybeBreak(e, dt); } }
    // Erzband → Ofen (in der Kohle-Mine mit Weiche zum Kraftwerk)
    if (lvOf(i, 'eb')) { const end = r.cx + L.beltX0, v = ebV() * f * dt;
      const blk = evOn('cave') && !EV.cur.hb && EV.cur.i === i ? EV.cur.x + 0.55 : null; // Geröll auf dem Erzband: alles dahinter staut sich
      for (const b of r.belt) b.x = blk !== null && b.x >= blk ? Math.max(blk, b.x - v) : b.x - v;
      while (r.belt.length && r.belt[0].x <= end) { const b = r.belt.shift(); let n = b.n, a = b.a;
        if (i === 0 && r.mach.kw) { const capB = KWCAP[lvOf(0, 'kw') - 1]; if (zs.bunk < capB / 2) { const m = Math.min(n, Math.ceil(capB / 2 - zs.bunk)); zs.bunk += m; n -= m; a = Math.max(0, a - m); } }
        zs.inA += a; zs.inP += Math.max(0, n - a); }
      r.belt.sort((p, q) => p.x - q.x); }
    // Öfen
    let rate = 0; for (const k of ['o1', 'o2']) { const e = r.mach[k]; if (e) { e.work = !e.broken && zs.inA + zs.inP > 0 && zs.outA + zs.outP < palCap(); if (e.work) rate += OVEN[lvOf(i, k) - 1] * (1 + 0.06 * rs('v_oven')); } }
    r.ovAcc = (r.ovAcc || 0) + rate * gf * dt;
    while (r.ovAcc >= 1) { if (zs.inA + zs.inP <= 0 || zs.outA + zs.outP >= palCap()) { r.ovAcc = Math.min(r.ovAcc, 1); break; } r.ovAcc -= 1; if (zs.inA > 0) { zs.inA--; zs.outA++; } else { zs.inP--; zs.outP++; } }
    for (const k of ['o1', 'o2']) if (r.mach[k]) maybeBreak(r.mach[k], dt);
    if (r.mach.kw) maybeBreak(r.mach.kw, dt);
    if (r.mach.lab) r.mach.lab.work = !!S.res.cur;
    // Ausgabe-Arm und Rutsche → Verladerampe
    if (r.mach.oa) { stepArm(r.mach.oa, dt, f); maybeBreak(r.mach.oa, dt); }
    if (r.fac) { const sd = FZ - L.rutZ0; for (let k = r.rut.length - 1; k >= 0; k--) { const b = r.rut[k]; if (fMode(r.i) > 0 && b.p === 'p' + r.i && b.s + 1.3 * dt >= sd && b.s < sd && r.fac.a.length < 14) { r.rut.splice(k, 1); r.fac.a.push({ x: FA0, n: b.n, t: 0 }); } } }
    { const len = L.rutZ1 - L.rutZ0; for (const b of r.rut) b.s += 1.3 * dt; while (r.rut.length && r.rut[0].s >= len) { const b = r.rut.shift(); zs.dk[b.p] = (zs.dk[b.p] || 0) + b.n; zs.dkA += b.a; } }
    // Verkauf: mit Hauptband packt die Rampe volle Kisten (Band oder Lore), sonst fährt die Lore lose Waren weg
    const lo = r.lore;
    if (hbActive(i) && lo.st !== 'out' && lo.st !== 'back') stepDock(r, zs, dt);
    else { r.resv = null; stepLore(r, zs, dt); }
    stepFac(r, zs, dt, f);
    // Kasse → Rohrpost
    if (lvOf(i, 'rp') && zs.cash > 0 && f > 0.05) { r.rpT = (r.rpT || 0) + dt * f; if (r.rpT > 1) { r.rpT = 0; const v = zs.cash; zs.cash = 0; sendMail('k' + i, v); if (r.lv === P.lv && Math.abs(r.cx - P.x) < 30) { addFloat('+' + fmt(v), r.cx + L.tube[0], 2.2, r.cz + L.tube[1], '#ffe082'); sfxAt('tube', r.cx + L.tube[0], r.cz + L.tube[1]); } } }
    // Wartungs-Roboter
    if (r.robot) stepRobot(r, dt, f);
  }
  function stepLore(r, zs, dt) {
    const lo = r.lore;
    if (lo.st === 'home') {
      const tot = dockTotal(zs), have = Object.values(lo.load).reduce((a, b) => a + b, 0);
      lo.t += dt;
      if (tot > 0 && have < LORECAP && lo.t > 0.1) { lo.t = 0; let bp = null; for (const p in zs.dk) if (zs.dk[p] > 0) { bp = p; break; } zs.dk[bp]--; if (zs.dk[bp] <= 0) delete zs.dk[bp]; lo.load[bp] = (lo.load[bp] || 0) + 1; if (bp === 'p' + r.i && zs.dkA > 0) { zs.dkA--; lo.loadA++; } lo.idle = 0; }
      if (tot === 0) lo.idle += dt;
      if (have >= LORECAP || (have > 0 && lo.idle > 2.2)) {
        let v = 0, va = 0; for (const p in lo.load) { const pv = ZN[+p.slice(1)].val * priceM() * lo.load[p] * TIERM[p[0] === 'b' ? 1 : p[0] === 'q' ? 2 : 0]; v += pv; if (p === 'p' + r.i && lo.load[p] > 0) va += pv * Math.min(1, lo.loadA / lo.load[p]); }
        for (const p in lo.load) { ctrNote(+p.slice(1), lo.load[p]); const zj = S.z[+p.slice(1)]; zj.sold = (zj.sold || 0) + lo.load[p]; } zs.cash += v; sold(v, false); autoAcc += va; lo.load = {}; lo.loadA = 0; lo.st = 'out'; lo.t = 0; if (r.lv === P.lv && Math.abs(r.cx - P.x) < 30) sfxAt('truck', lo.x, r.cz + L.loreZ);
      }
    } else if (lo.st === 'out') { lo.t += dt; lo.x = lo.home + Math.min(2.5, lo.t) * 9; if (lo.t > 2.5) { lo.st = 'back'; lo.t = 0; } }
    else { lo.t += dt; lo.x = lo.home + Math.max(0, 2.5 - lo.t) * 9; if (lo.t > 2.5) { lo.st = 'home'; lo.t = 0; lo.x = lo.home; lo.idle = 0; } }
  }
  // Verladerampe mit Hauptband: volle Kisten packen, dann abwechselnd aufs Band oder in die Lore
  const DQMAX = 6, CRMAX = 80;
  function stepDock(r, zs, dt) {
    const i = r.i, lo = r.lore, insX = r.cx + L.dock[0];
    if (Object.keys(lo.load).length) { for (const p in lo.load) zs.dk[p] = (zs.dk[p] || 0) + lo.load[p]; zs.dkA += lo.loadA; lo.load = {}; lo.loadA = 0; }
    // packen: Kiste voll (80), oder 6 s seit der letzten Kiste, oder 2,5 s kam nichts Neues
    const tot = dockTotal(zs);
    r.packIdle = tot > (r.lastTot || 0) ? 0 : (r.packIdle || 0) + dt; r.packAge = tot > 0 ? (r.packAge || 0) + dt : 0; r.packT = (r.packT || 0) + dt; r.lastTot = tot;
    if (tot > 0 && r.dq.length < DQMAX && r.packT > 0.3) {
      let bp = null; for (const p in zs.dk) if (zs.dk[p] > 0 && (!bp || zs.dk[p] > zs.dk[bp])) bp = p;
      if (zs.dk[bp] >= CRMAX || r.packAge > 6 || r.packIdle > 2.5) {
        const n = Math.min(zs.dk[bp], CRMAX), aa = bp === 'p' + i ? Math.min(n, zs.dkA) : 0;
        zs.dk[bp] -= n; if (zs.dk[bp] <= 0) delete zs.dk[bp]; zs.dkA -= aa; r.dq.push({ n, p: +bp.slice(1), a: aa, ft: 1 }); ctrNote(+bp.slice(1), n);
        r.packT = 0; r.packAge = 0; r.lastTot = dockTotal(zs); sfxAt('thunk', insX, r.cz + L.dock[1], 0.35);
      }
    }
    // fertige Kisten: abwechselnd Hauptband und Lore – ist das Band belegt, nimmt die Lore sie
    lo.loadT = Math.max(0, lo.loadT - dt);
    for (const c of lo.cr) if (c.ft < 1) c.ft = Math.min(1, c.ft + dt / 0.6);
    if (r.dq.length && !r.fkHold) {
      r.dqW += dt;
      const free = beltFree(r.lv, insX), loreOk = lo.st === 'home' && lo.cr.length < LORECR && lo.loadT <= 0;
      if (loreOk && (lo.alt || (!free && r.dqW > 0.25))) { const c = r.dq.shift(); c.ft = 0; lo.cr.push(c); lo.alt = false; lo.loadT = 0.6; r.dqW = 0; }
      else if (free) { const c = r.dq.shift(); c.x = insX; CR[r.lv].push(c); lo.alt = true; r.dqW = 0; sfxAt('thunk', insX, r.cz + L.hbZ, 0.5); }
    } else r.dqW = 0;
    // Reißverschluss: wartet die Kiste schon länger, halten die Kisten von weiter oben vor der Einfügestelle an
    r.resv = r.dq.length && r.dqW > 0.4 ? insX : null;
    lo.wait = lo.st === 'home' && lo.cr.length ? lo.wait + dt : 0;
  }
  // Wartungs-Roboter: fährt über den Gang (z −2,2) zur Störung
  function stepRobot(r, dt, f) {
    const rb = r.robot, l = lvOf(r.i, 'rb'), sp = RBSPD(l) * Math.max(0.1, f) * dt, lane = r.cz - 2.2, [hx, hz] = W(r.i, ...L.station);
    const moveTo = (x, z) => { const dx = x - rb.x, dz = z - rb.z, d = Math.hypot(dx, dz); if (d < 0.05) return true; const s = Math.min(d, sp); rb.x += (dx / d) * s; rb.z += (dz / d) * s; rb.ang = Math.atan2(dx, dz); return d - s < 0.05; };
    if (!rb.tgt || !rb.tgt.broken) { rb.tgt = null; for (const k in r.mach) { const e = r.mach[k]; if (e.broken && P.fixing !== e) { rb.tgt = e; rb.st = 'go'; break; } }
      if (!rb.tgt && evOn('cave') && EV.cur.i === r.i) { rb.tgt = EV.cur.fx; rb.st = 'go'; } }
    rb.m.st.work = false;
    if (rb.tgt) {
      const e = rb.tgt, fx = e.x, fz = e.z + (e.side || 1) * (e.r + 0.45);
      if (rb.st === 'go') { if (Math.abs(rb.z - lane) > 0.05 && Math.abs(rb.x - fx) > 0.1) moveTo(rb.x, lane); else if (Math.abs(rb.x - fx) > 0.05) moveTo(fx, lane); else if (moveTo(fx, fz)) rb.st = 'fix'; }
      else if (rb.st === 'fix') { rb.ang = e.side < 0 ? 0 : Math.PI; rb.m.st.work = true; e.fix += dt / RBFIX(l); if (Math.random() < 0.3) { if (e.rubble) dust(e.x, 0.8, e.z, 1, 0x8a7a6a); else spark(e.x, 1.0, e.z + e.r * 0.6, 1); } if (e.fix >= 1) { if (!e.rubble) repaired(e); rb.tgt = null; rb.st = 'back'; } }
    } else if (rb.st !== 'home') { if (Math.abs(rb.x - hx) > 0.05 && Math.abs(rb.z - lane) > 0.05) moveTo(rb.x, lane); else if (Math.abs(rb.x - hx) > 0.05) moveTo(hx, lane); else if (moveTo(hx, hz)) rb.st = 'home'; }
    rb.m.g.position.set(rb.x, 0, rb.z); rb.m.g.rotation.y += (((rb.ang - rb.m.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 8);
  }

  // ---------- Hauptband mit Kisten, Hochband, Bahnhof, Lastenaufzug ----------
  // CR[0]: Hauptband Ebene 1 · CR[1]: Hauptband Ebene 2 · CR[2]: Hochband (Kisten der Ebene 2 auf Ebene 1 zum Bahnhof)
  const CR = [[], [], []], GAP = 0.85, HBEND = [-34.5, 111.5], HBV = 2.4, HBMUL = [1, 1.4, 1.8, 2.3, 3.0];
  const HY = 5.5, HZ = -10.0, HX0 = -21.45, HX1 = 127.0, HTX = 127.6, HSELL = -21.3, SHX = -22.0, LIFTV = 2.2;
  const HCOLS = []; for (let x = -16.25; x < 114; x += 6.5) HCOLS.push(x); HCOLS.push(120.25);
  const hbLv = () => Math.max(1, lvOf(0, 'hb')), hbSpeed = () => HBV * HBMUL[hbLv() - 1] * (1 + 0.06 * rs('l_hb')), hbBonus = (l = hbLv()) => HBBONUS + 0.05 * (l - 1);
  const TIERM = [1, 1.8, 3.2], crateVal = (c) => c.n * ZN[c.p].val * priceM() * hbBonus() * TIERM[c.t | 0], crateS = (c) => 0.75 + Math.min(0.35, c.n / 120);
  const FLYC = []; // Kisten, die gerade aus einer Lore aufs Band kippen
  const RESV = [[], [], []]; // Reißverschluss: Stellen, an denen gerade eine Kiste aufs Band will
  const beltFree = (lv, x) => CR[lv].every((c) => Math.abs(c.x - x) > GAP) && FLYC.every((f) => f.lv !== lv || Math.abs(f.x - x) > GAP);
  const HOCH = { built: false, m: null, tower: null, shaft: null, act: 9 };
  // Erlös-Anzeigen; Kran und Schacht schicken ihre Summe als Rohrpost zum Kassierer, der bucht sie
  const PAYP = { lager: { x: -66.5, y: 3.2, z: -2.8, acc: 0, t: 0, mail: 'station' }, crane: { x: -34.5, y: 3, z: 8.6, acc: 0, t: 0, mail: 'station' }, shaft: { x: SHX, y: HY + 1.7, z: HZ, acc: 0, t: 0, mail: 'shaft' }, buero: { x: 6.8, y: 3.1, z: 6.2, acc: 0, t: 0 } };
  function sellCrate(c, where) { const val = crateVal(c) * (where === 'lager' ? MKT.v : 1); cntAdd('crates'); cntAdd('cr' + c.p); S.z[c.p].sold = (S.z[c.p].sold || 0) + c.n; cntAdd('v' + c.p, val); if (where === 'lager' && evOn('gold')) cntAdd('goldSold'); sold(val, false); autoAcc += c.n > 0 ? val * (c.a / c.n) : 0; PAYP[where].acc += val; BAHN.c++; if (where === 'crane') BAHN.last = 0; else HOCH.act = 0; }
  function buildHoch() {
    if (HOCH.built) return; HOCH.built = true;
    HOCH.m = M.hochband(HX1 - HX0, HCOLS.map((x) => x - HX0), HY); HOCH.m.position.set(HX0, 0, HZ); LG[0].add(HOCH.m);
    HOCH.tower = M.crateLift(HY); HOCH.tower.g.position.set(HTX, 0, HZ); LG[0].add(HOCH.tower.g);
    HOCH.shaft = M.dropShaft(HY); HOCH.shaft.g.position.set(SHX, 0, HZ); LG[0].add(HOCH.shaft.g);
    TM.signPost('Kisten-Aufzug', 'lift', HTX - 2.2, HZ + 1.8, LG[0]);
    buildNet(); setFlaps();
  }
  function stepCrates(dt, f) {
    // Reißverschluss-Stellen: wartende Rampen und gerade kippende Loren
    for (const a of RESV) a.length = 0;
    for (const r of R) { if (r.resv != null) RESV[r.lv].push(r.resv); if (r.fac && r.fac.wait) RESV[r.lv].push(r.cx + FBX); }
    if (evOn('cave') && EV.cur.hb) RESV[EV.cur.lv].push(EV.cur.x + 0.06); // Geröll: Kisten stauen sich davor
    if (PR.on) for (let j = 0; j < 2; j++) if (PR.w[j].out.length) RESV[0].push(PRX[j] - 1.7); // fertige Kisten aus dem Werk haben Vorfahrt
    for (let k = FLYC.length - 1; k >= 0; k--) { const fc = FLYC[k]; fc.t += dt / 0.45; if (fc.t >= 1) { FLYC.splice(k, 1); fc.c.x = fc.x; CR[fc.lv].push(fc.c); } else RESV[fc.lv].push(fc.x); }
    const v = hbSpeed() * f * dt;
    for (const lv of [0, 1, 2]) {
      const list = CR[lv], res = RESV[lv]; list.sort((a, b) => a.x - b.x);
      const fk = lv === 0 ? 0 : lv === 2 ? 1 : -1, fx = fk < 0 || !CTR.fl[fk] ? null : fk ? CT.f2 : CT.f1; // Sortier-Klappe auf diesem Band
      for (let k = 0; k < list.length; k++) {
        const c = list[k], ox = c.x; let lim = k === 0 ? -1e9 : list[k - 1].x + GAP;
        for (const rx of res) { const hold = rx + GAP + 0.04; if (c.x >= hold - 1e-6) lim = Math.max(lim, hold); }
        c.x = Math.max(c.x - v, Math.min(c.x, lim));
        if (fx !== null && ox > fx && c.x <= fx && flapTake(fk, c)) { list.splice(k, 1); k--; }
        else if (lv === 0 && PR.on) { let tk = false; for (let j = 0; j < 2 && !tk; j++) if (ox > PRX[j] && c.x <= PRX[j] && procTake(j, c)) tk = true; if (tk) { list.splice(k, 1); k--; } }
      }
      const end = lv === 2 ? HSELL : HBEND[lv];
      while (list.length && list[0].x <= end) { const c = list.shift(); if (lv === 1 && DH[1]) DH[1].belt.push({ x: DHEND + 2.9, c }); else if (lv === 1) LIFT.q.push({ c, t: 0 }); else sellCrate(c, lv === 0 ? 'crane' : 'shaft'); }
    }
    // Lastenaufzug (Ebene 2 → Ebene 1), dann der Kisten-Aufzug hinauf aufs Hochband
    for (const q of LIFT.q) q.t += dt;
    if (HOCH.built) {
      while (LIFT.q.length && LIFT.q[0].t > 2.5 && (!LIFT.up.length || LIFT.up[LIFT.up.length - 1].y > 1.0)) { const { c } = LIFT.q.shift(); c.y = 0; LIFT.up.push(c); }
      const vu = LIFTV * f * dt;
      for (let k = 0; k < LIFT.up.length; k++) { const c = LIFT.up[k], lim = k === 0 ? HY : LIFT.up[k - 1].y - 1.0; c.y = Math.min(c.y + vu, Math.max(c.y, lim)); }
      if (LIFT.up.length && LIFT.up[0].y >= HY - 1e-6 && beltFree(2, HTX)) { const c = LIFT.up.shift(); delete c.y; c.x = HTX; CR[2].push(c); }
    }
    // Erlös an Kran und Schacht gesammelt anzeigen
    for (const k in PAYP) { const p = PAYP[k]; p.t += dt; if (p.t > 1.2 && p.acc > 0) { if (P.lv === 0 && Math.abs(P.x - p.x) < 28) { addFloat('+' + fmt(p.acc), p.x, p.y, p.z, '#ffe082'); sfx('coin'); } if (p.mail) sendMail(p.mail, p.acc); p.acc = 0; p.t = 0; } }
    HOCH.act += dt;
    // Bahnhof-Zug und Kran (Optik)
    if (BAHN.built) {
      BAHN.last += dt;
      const w = Math.min(2, Math.floor((BAHN.c % 36) / 12));
      if (BAHN.st === 'wait') { BAHN.tx = -30.4 + 4 * w; if (BAHN.c >= 36) { BAHN.st = 'out'; BAHN.t = 0; BAHN.c -= 36; if (P.lv === 0 && P.x < 20) sfx('horn'); } }
      else if (BAHN.st === 'out') { BAHN.t += dt; BAHN.tx = -22.4 - BAHN.t * BAHN.t * 4; if (BAHN.t > 3.5) { BAHN.st = 'in'; BAHN.t = 0; } }
      else { BAHN.t += dt; BAHN.tx = -30.4 - Math.max(0, 3 - BAHN.t) * 18; if (BAHN.t >= 3) BAHN.st = 'wait'; }
      const tr = BAHN.train; const prev = tr.position.x; tr.position.x += (BAHN.tx - tr.position.x) * Math.min(1, dt * (BAHN.st === 'wait' ? 2 : 8));
      const dx = tr.position.x - prev; for (const m of [BAHN.loco, ...BAHN.wag]) for (const wh of m.p.all.wheel || []) wh.rotation.y += dx / 0.26;
    }
  }

  // ---------- Sammelzug der Loren ----------
  // Mit Hauptband fahren die Loren Kisten zum Bahnhof (Ebene 1) bzw. zum Lastenaufzug (Ebene 2) und kippen sie aufs letzte Bandstück.
  // Es gibt nur ein Gleis: Die erste Lore koppelt unterwegs die Loren links von ihr an und setzt sie auf dem Rückweg wieder ab.
  const TRAIN = [null, null], SP = 3.0, DEST = [-18.7, 112.2], TVMAX = 11, TACC = 10, LORECR = 4;
  function stepTrains(dt, f) {
    for (const lv of [0, 1]) {
      let T = TRAIN[lv];
      if (!T) {
        let ini = -1;
        for (let j = NZ - 1; j >= 0; j--) { if (LVL(j) !== lv || !R[j].built || !hbActive(j)) continue; const lo = R[j].lore;
          if (lo.st === 'home' && lo.cr.length && (lo.cr.length >= LORECR || lo.wait > 5) && lo.cr.every((c) => c.ft >= 1)) { ini = j; break; } }
        if (ini < 0) continue;
        const lo = R[ini].lore; lo.st = 'train'; T = TRAIN[lv] = { lv, cars: [ini], st: 'out', xf: lo.x, v: 0, stop: 0.25, uT: 0 };
        sfxAt('truck', lo.x, LZ[lv] + L.loreZ);
        if (P.lv === lv && Math.abs(P.x - lo.x) < 26) tip(7, 'Die Loren bringen jetzt Kisten zum Bahnhof – als Sammelzug, der die anderen Loren unterwegs ankoppelt.');
      }
      stepTrain(T, dt, f);
    }
  }
  function stepTrain(T, dt, f) {
    const move = (tgt) => {
      const d = tgt - T.xf, ad = Math.abs(d); if (ad < 0.005) { T.xf = tgt; T.v = 0; return true; }
      T.v = Math.min(T.v + TACC * dt, TVMAX * (1 + 0.15 * rs('l_lore')) * Math.max(0.2, f), Math.sqrt(2 * TACC * ad) + 0.3);
      const s2 = Math.min(ad, T.v * dt); T.xf += Math.sign(d) * s2; if (ad - s2 < 0.005) { T.xf = tgt; T.v = 0; return true; } return false;
    };
    const z = LZ[T.lv] + L.loreZ;
    if (T.stop > 0) T.stop -= dt;
    else if (T.st === 'out') {
      const j = T.cars[0] - 1, nx = j >= 0 && LVL(j) === T.lv && R[j].built && hbActive(j) && R[j].lore.st === 'home' ? j : -1;
      if (move(nx >= 0 ? R[nx].lore.home + SP : DEST[T.lv])) {
        if (nx >= 0) { T.cars.unshift(nx); const lo = R[nx].lore; lo.st = 'train'; T.xf = lo.home; T.stop = 0.45; sfxAt('clank', T.xf, z, 0.6); }
        else { T.st = 'unload'; T.stop = 0.3; T.uT = 0; }
      }
    } else if (T.st === 'unload') {
      T.uT -= dt;
      if (T.uT <= 0) {
        let left = 0, did = false;
        T.cars.forEach((j, k) => { const lo = R[j].lore, c = lo.cr[lo.cr.length - 1], x = T.xf + k * SP;
          if (c && c.ft >= 1 && beltFree(T.lv, x)) { lo.cr.pop(); FLYC.push({ c, lv: T.lv, x, t: 0 }); did = true; }
          left += lo.cr.length; });
        if (did) sfxAt('thunk', T.xf + SP, z, 0.6);
        T.uT = did ? 0.4 : 0.1;
        if (!left && !did) { T.st = 'back'; T.stop = 0.5; }
      }
    } else {
      const j = T.cars[0], lo = R[j].lore;
      if (move(lo.home)) { lo.st = 'home'; lo.x = lo.home; lo.wait = 0; T.cars.shift(); T.stop = 0.35; sfxAt('clank', lo.home, z, 0.5);
        if (!T.cars.length) { TRAIN[T.lv] = null; return; } T.xf = lo.home + SP; }
    }
    T.cars.forEach((j, k) => (R[j].lore.x = T.xf + k * SP));
  }

  // ---------- Rohrpost-Netz: alle Geld-Sauger verbunden, Ziel ist der Kassierer am Büro ----------
  // Sammelrohr an der Rückwand (y TY, z TZ), Zuleitung bei x BX nach vorn in den Kassenschalter, Ebene 2 über den Förderturm
  const TY = 7.0, TZ = -11.2, BX = 7.1, BZ = 6.38, BY = 0.94, MAILV = 24, RIDE = 24;
  const EX1 = 109.2, EZ1 = 73.0, EX0 = 123.4, EZ0 = 3.0, STX = -20.15, STY = 1.0, STZ = 4.25, SHY = HY + 0.95, SHZ = -10.45;
  const NET = { t0: null, e0: null, t1: null, e1: null, feed: null, lift: null, station: null, shaft: null, ctr: null }, MAIL = [], PATHS = {};
  let booting = false;
  const disposeTree = (o) => { o.parent && o.parent.remove(o); o.traverse((q) => q.geometry && q.geometry.dispose()); };
  // baut nur, was die aktiven Quellen brauchen; das Sammelrohr wird neu gebaut, wenn es länger werden muss
  function buildNet() {
    if (booting) return;
    const xs0 = [], xs1 = [];
    for (let i = 0; i < 8; i++) if (S.z[i].u && lvOf(i, 'rp')) (LVL(i) ? xs1 : xs0).push(CX(i) + L.tube[0]);
    if (BAHN.built) xs0.push(STX); if (HOCH.built) xs0.push(SHX); if (CTR.built) xs0.push(CT.rx); if (xs1.length) xs0.push(EX0);
    if (!xs0.length) return;
    xs0.push(BX);
    const trunk = (lv, xs, old, ext) => { const a = Math.min(...xs) - 0.4, b = Math.max(...xs) + 0.4, z = LZ[lv] + TZ;
      if (old && ext && a >= ext[0] && b <= ext[1]) return null; if (old) disposeTree(old);
      return [TM.tubeRun(LG[lv], [[a, TY, z], [b, TY, z]], 0.22, { wall: z - 1.1, caps: true, joints: xs.map((x) => [x, TY, z]) }), [a, b]]; };
    let r0 = trunk(0, xs0, NET.t0, NET.e0); if (r0) [NET.t0, NET.e0] = r0;
    if (!NET.feed) { NET.feed = TM.tubeRun(LG[0], [[BX, TY, TZ], [BX, TY, BZ], [BX, 2.36, BZ]], 0.17);
      if (!(S.tips & (1 << 8))) { S.tips |= 1 << 8; pendingToast = 'Die Rohrpost bringt jetzt alles Geld zum Kassierer am Büro – er zählt es und bucht es auf dein Konto.'; } }
    if (BAHN.built && !NET.station) NET.station = TM.tubeRun(LG[0], [[STX, STY, STZ], [STX, TY, STZ], [STX, TY, TZ]], 0.17);
    if (HOCH.built && !NET.shaft) NET.shaft = TM.tubeRun(LG[0], [[SHX, SHY, SHZ], [SHX, TY, SHZ], [SHX, TY, TZ]], 0.17);
    if (CTR.built && !NET.ctr) NET.ctr = TM.tubeRun(LG[0], [[CT.rx, CT.ry, CT.rz], [CT.rx, TY, CT.rz], [CT.rx, TY, TZ]], 0.17);
    if (xs1.length) {
      xs1.push(EX1); const r1 = trunk(1, xs1, NET.t1, NET.e1); if (r1) [NET.t1, NET.e1] = r1;
      if (!NET.lift) NET.lift = [TM.tubeRun(LG[1], [[EX1, TY, LZ[1] + TZ], [EX1, TY, EZ1]], 0.17), TM.tubeRun(LG[0], [[EX0, TY, EZ0], [EX0, TY, TZ]], 0.17)];
    }
  }
  // Weg eines Geldpakets als Punktliste [x, y, z, Ebene]; zwischen den Ebenen fährt es mit dem Aufzug (feste Zeit, unsichtbar)
  function pathOf(key) {
    if (PATHS[key]) return PATHS[key];
    const tail = [[BX, TY, TZ, 0], [BX, TY, BZ, 0], [BX, BY, BZ, 0]];
    let pts;
    if (key === 'station') pts = [[STX, STY, STZ, 0], [STX, TY, STZ, 0], [STX, TY, TZ, 0], ...tail];
    else if (key === 'shaft') pts = [[SHX, SHY, SHZ, 0], [SHX, TY, SHZ, 0], [SHX, TY, TZ, 0], ...tail];
    else if (key === 'ctr') pts = [[CT.rx, CT.ry, CT.rz, 0], [CT.rx, TY, CT.rz, 0], [CT.rx, TY, TZ, 0], ...tail];
    else { const i = +key.slice(1), x = CX(i) + L.tube[0], z = CZ(i) + L.tube[1];
      pts = LVL(i) ? [[x, 1.0, z, 1], [x, TY, z, 1], [x, TY, LZ[1] + TZ, 1], [EX1, TY, LZ[1] + TZ, 1], [EX1, TY, EZ1, 1], [EX0, TY, EZ0, 0], [EX0, TY, TZ, 0], ...tail]
        : [[x, 1.0, z, 0], [x, TY, z, 0], [x, TY, TZ, 0], ...tail]; }
    const cum = [0]; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; cum.push(cum[k - 1] + (a[3] !== b[3] ? RIDE : Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))); }
    return (PATHS[key] = { pts, cum, len: cum[cum.length - 1] });
  }
  const _mp = { x: 0, y: 0, z: 0, ry: 0, lv: 0 };
  function pathPos(pa, d) {
    const { pts, cum } = pa; let k = 1; while (k < pts.length - 1 && cum[k] < d) k++;
    const a = pts[k - 1], b = pts[k]; if (a[3] !== b[3]) return null;
    const t = Math.max(0, Math.min(1, (d - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1])));
    _mp.x = a[0] + (b[0] - a[0]) * t; _mp.y = a[1] + (b[1] - a[1]) * t; _mp.z = a[2] + (b[2] - a[2]) * t; _mp.lv = a[3];
    _mp.ry = Math.abs(b[1] - a[1]) > 0.5 ? d * 2.5 : Math.abs(b[2] - a[2]) > Math.abs(b[0] - a[0]) ? Math.PI / 2 : 0;
    return _mp;
  }
  // Geldpaket losschicken (1–4 Bündel je nach Betrag); gebucht wird erst beim Kassierer
  function sendMail(key, v) { if (!(v > 0)) return; if (key[0] === 'k' && +key.slice(1) >= 8) { S.money += v; PAYP.buero.acc += v; return; } if (key === 'station') { DESK.last = 0; DESK.pile = Math.min(6, DESK.pile + 2); } MAIL.push({ key, v, d: 0, n: Math.max(1, Math.min(4, Math.round(Math.log10(v + 1) * 0.7))) }); }
  function stepMail(dt) {
    for (let k = MAIL.length - 1; k >= 0; k--) { const m = MAIL[k]; m.d += MAILV * (1 + 0.25 * rs('l_rp')) * dt; if (m.d >= pathOf(m.key).len + (m.n - 1) * 0.42) { MAIL.splice(k, 1); S.money += m.v; PAYP.buero.acc += m.v; KASSE.last = 0; KASSE.pile = Math.min(8, KASSE.pile + m.n); } }
  }
  // Kassierer im Glas-Schalter und Schild „KASSE“ mit Einnahmen pro Minute
  const KASSE = { m: null, last: 9, pile: 0, sign: null, txt: '', t: 0 };
  function buildKasse() {
    const [bx, bz] = W(0, ...L.buero);
    KASSE.m = M.cashier(); KASSE.m.g.position.set(bx - 2.78, 0.11, bz + 0.1); R[0].grp.add(KASSE.m.g);
    const L2 = labelTex(256, 112, () => {}), sm = new T3.Mesh(new T3.PlaneGeometry(1.5, 0.66), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true }));
    sm.position.set(bx - 2.6, 2.72, bz - 1.02); sm.rotation.x = -0.25; R[0].grp.add(sm); KASSE.sign = L2; drawKasseSign();
  }
  function drawKasseSign() {
    const txt = '+' + fmt(S.rate * 60) + ' / min'; if (!KASSE.sign || txt === KASSE.txt) return; KASSE.txt = txt;
    const { g: c, tex } = KASSE.sign, w = 256, h = 112; c.clearRect(0, 0, w, h);
    c.fillStyle = '#1d2a22'; rrect(c, 6, 6, w - 12, h - 12, 16); c.fill(); c.lineWidth = 6; c.strokeStyle = '#c9a24a'; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe082'; c.font = '700 40px Fredoka, sans-serif'; c.fillText('KASSE', w / 2, 38);
    c.fillStyle = '#7cff7a'; c.font = '700 28px Fredoka, sans-serif'; c.fillText(txt, w / 2, 80); tex.needsUpdate = true;
  }

  // ---------- Aufträge: Auftragsbüro, LKW und Sortier-Klappen ----------
  // Im Büro nimmt man Aufträge an. Die Sortier-Klappen am Hauptband (Klappe 1) und am Hochband (Klappe 2) scannen die Kisten und leiten
  // benötigte auf die Ablagen; von dort trägt man sie (bis zu 3) zum LKW. Ist er voll, fährt er los und die Belohnung kommt per Rohrpost.
  const CT = { off: [-37.2, -7.2], pad: [-37.2, -4.6], lane: -33.3, park: -4.0, tx: -10.8, f1: -27.4, r1: [-28.4, 6.25], f2: -18.4, sp: [-19.0, -8.0], r2: [-19.0, -5.9], rx: -35.6, ry: 3.05, rz: -8.2 };
  const FACC = [0.55, 0.7, 0.82, 0.92, 1.0], FCD = [2.5, 1.8, 1.2, 0.8, 0.45], CARRY = 3, RACK = 6, RUSH = 0.35;
  const SZN = ['Kleiner Auftrag', 'Mittlerer Auftrag', 'Großer Auftrag'], SZK = [[2, 3, 4], [6, 10, 14], [75, 150, 240]], SZM = [2.2, 2.6, 3.0]; // Kisten min/max, Sekunden Produktion
  const SPR = 1.05, SPT = 1.5, SPY0 = HY - 0.12, SPY1 = 0.78; // Wendelrutsche: Radius, Windungen, Höhe oben und unten
  const CTR = { built: false, off: null, tun: null, truck: null, sp: null, fl: [null, null], rack: [[], []], slide: [], carry: [], tr: { st: 'none', ph: 0, x: CT.tx - 0.6, v: 0, door: 0, bt: 0, ld: [] }, gate: 0, gateT: 0, pk: 0, ld: 0, rtT: 0, acc: {}, gT: 0, sig: '' };
  const CLIPT = new T3.Plane(new T3.Vector3(0, 0, 1), -CT.tx); // der LKW ist nur vor dem Tunnelmund zu sehen
  function buildTunnel() {
    CTR.tun = M.tunnel(); CTR.tun.g.position.set(CT.lane, 0, CT.tx); CTR.tun.g.rotation.y = -Math.PI / 2; LG[0].add(CTR.tun.g);
    // echter Tunnel hinter dem Portal: Fahrbahn, Wände, Bögen, Lampen – darüber eine Felsdecke, die beim Selberfahren kurz ausblendet
    const g = grp(LG[0]), x = CT.lane, z0 = CT.tx - 0.4, z1 = CT.tx - 22, zc = (z0 + z1) / 2, len = z0 - z1, lampM = new T3.MeshBasicMaterial({ color: 0xffe2a0 });
    box(g, 4.2, 0.05, len, 0x2b2b2e, x, 0.02, zc); for (let z = z0 - 0.6; z > z1; z -= 1.6) box(g, 0.12, 0.06, 0.8, 0xf2c21a, x, 0.05, z);
    for (const sx of [-1, 1]) { box(g, 0.5, 3.2, len, 0x4a4038, x + sx * 2.3, 1.6, zc); box(g, 0.08, 0.2, len, 0x9aa3ab, x + sx * 2.02, 0.9, zc); for (let z = z0 - 1; z > z1; z -= 2.5) { box(g, 0.1, 0.12, 0.6, 0x3a3d42, x + sx * 2.0, 2.6, z); TM.add(g, TM.geo('tunL', () => new T3.BoxGeometry(0.06, 0.08, 0.5)), lampM, x + sx * 1.94, 2.55, z); } }
    for (let z = z0 - 0.5; z > z1; z -= 2.5) { box(g, 4.9, 0.35, 0.35, 0x5d3f25, x, 3.25, z); for (const sx of [-1, 1]) box(g, 0.35, 3.2, 0.35, 0x5d3f25, x + sx * 2.2, 1.6, z); }
    box(g, 4.2, 3.2, 0.3, 0x111111, x, 1.6, z1 - 0.1); TM.bake(g); CTR.tunIn = g;
    let seed = 41; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280), it = [], RC = [0x3a332d, 0x433a32, 0x4a4038, 0x362f2a];
    // Felsen nur oberhalb des Tunneldachs (y > 3,4), damit nichts in die Einfahrt hängt; flache Felsplatte als Decke darunter
    for (let z = z0 - 1.6; z > z1 - 1.0; z -= 1.3) for (let dx = -3.4; dx <= 3.4; dx += 1.4) { const h = 1.2 + rnd() * 1.4 - Math.abs(dx) * 0.08, w = 1.3 + rnd() * 0.4; it.push(['r', x + dx + (rnd() - 0.5) * 0.4, 3.7 + h * 0.4, z + (rnd() - 0.5) * 0.4, w, h, Math.min(w, 1.1), rnd() * 6, RC[Math.floor(rnd() * 4)]]); }
    CTR.tunCap = mergeRocks(it, rnd); box(CTR.tunCap, 5.4, 0.4, len - 0.4, 0x2a2420, x, 3.55, zc - 0.2); LG[0].add(CTR.tunCap);
  }
  function buildCtr() {
    if (!CTR.built) {
      CTR.built = true; const g0 = LG[0], [px, pz] = CT.pad;
      CTR.off = M.ctrOffice(); CTR.off.g.position.set(CT.off[0], 0, CT.off[1]); g0.add(CTR.off.g);
      const g = grp(g0); box(g, 1.6, 0.04, 1.2, 0x5a3a20, px, 0.02, pz); box(g, 1.3, 0.045, 0.9, 0x9a6232, px, 0.025, pz);
      TM.signPost('Aufträge', 'clip', px + 1.75, pz - 0.2, g); TM.signPost('Ladezone', 'truck', CT.lane + 2.4, CT.park + 1.7, g); TM.bake(g);
      const r1 = M.rack(0.2, true); r1.g.position.set(CT.r1[0], 0.3, CT.r1[1]); g0.add(r1.g);
      // LKW: eigene Materialien mit Schnittebene am Tunnelmund (Leuchten sind schon eigene Kopien)
      const t = M.truck(), gl = new Set(t.glows);
      t.g.traverse((o) => { if (!o.isMesh) return; const f = (m) => { const c = gl.has(m) ? m : m.clone(); c.clippingPlanes = [CLIPT]; c.clipShadows = true; return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
      t.g.position.set(CT.lane, 0, CT.tx - 1); t.g.rotation.y = -Math.PI / 2; t.g.visible = false; g0.add(t.g); CTR.truck = t;
      buildNet();
    }
    setFlaps();
  }
  // Klappen in der aktuellen Stufe; Klappe 2 (mit Wendelrutsche und Ablage 2) erst, wenn das Hochband steht
  function setFlaps() {
    if (!CTR.built) return; const l = Math.max(1, Math.min(5, lvOf(0, 'ctr')));
    for (let k = 0; k < 2; k++) {
      if (k === 1 && !HOCH.built) continue;
      const old = CTR.fl[k]; if (old && old.l === l) continue; if (old) old.m.g.parent.remove(old.m.g);
      const m = M.sorter(l, k === 1); if (k) { m.g.position.set(CT.f2, HY - 0.5, HZ); m.g.scale.z = -1; } else m.g.position.set(CT.f1, 0, L.hbZ); LG[0].add(m.g);
      CTR.fl[k] = Object.assign(old || { cd: 0, scan: 0, res: 0, sw: 0 }, { m, l });
      if (k === 1 && !CTR.sp) { CTR.sp = M.spiral(SPY0, SPY1, SPR, SPT); CTR.sp.g.position.set(CT.sp[0], 0, CT.sp[1]); LG[0].add(CTR.sp.g); const r2 = M.rack(0.62); r2.g.position.set(CT.r2[0], 0, CT.r2[1]); r2.g.rotation.y = Math.PI; LG[0].add(r2.g); }
    }
  }
  function ctrObs(out, x) {
    const [ox, oz] = CT.off; if (Math.abs(x - ox) < 14) out.push([ox - 1.2, oz, 1.5], [ox + 1.2, oz, 1.5]);
    const tr = CTR.tr; if (tr.st !== 'none') for (let k = 0; k < 5; k++) { const tx = tr.x - 0.9 - 1.25 * k; if (tx > CT.tx + 0.3) out.push([CT.lane, tx, 1.15]); }
    out.push([CT.r1[0] - 0.5, CT.r1[1], 0.72], [CT.r1[0] + 0.5, CT.r1[1], 0.72]);
    if (CTR.sp) out.push([CT.sp[0], CT.sp[1], 1.5], [CT.r2[0] - 0.5, CT.r2[1], 0.72], [CT.r2[0] + 0.5, CT.r2[1], 0.72]);
  }
  // Lieferrate je Ware (gleitender Mittelwert der gepackten Kisten, Waren/s) und typische Kistengröße – daraus entstehen die Angebote
  function ctrNote(p, n) { CTR.acc[p] = (CTR.acc[p] || 0) + n; const q = S.ctr.rt[p] || (S.ctr.rt[p] = { g: 0, n: 0 }); q.n = q.n > 0 ? q.n * 0.85 + n * 0.15 : n; }
  function ctrRates(dt) {
    CTR.rtT += dt; if (CTR.rtT < 5) return; const T = CTR.rtT; CTR.rtT = 0;
    for (let p = 0; p < NZ; p++) { const q = S.ctr.rt[p]; if (!q) continue; q.g += ((CTR.acc[p] || 0) / T - q.g) * Math.min(1, T / 90); if (q.g < 1e-4) q.g = 0; CTR.acc[p] = 0; }
  }
  const niceN = (x) => { const st = x < 60 ? 5 : x < 300 ? 10 : x < 1500 ? 50 : x < 6000 ? 100 : 500; return Math.max(st, Math.round(x / st) * st); };
  // Angebot: 1–3 Waren (wertvollere öfter), Menge = Produktion von etwa 75 / 150 / 240 s (2–6 / 3–10 / 4–14 Kisten);
  // Eil-Bonus, wenn schneller geliefert wird als erwartet (Erwartung × 1,9 + 4 s je Kiste + 60 s)
  function genOffer(sz) {
    const av = []; for (let p = 0; p < NZ; p++) { const q = S.ctr.rt[p]; if (q && q.g > 0.02 && q.n > 0 && (LVL(p) === 0 || (LVL(p) === 1 && HOCH.built))) av.push(p); }
    if (!av.length) return null;
    let m = Math.min(sz + 1, av.length); const pick = [];
    if (av.length > 1 && S.ctr.offers.some((o) => o.items.every((q) => q.p === 0))) av.splice(av.indexOf(0), av.includes(0) ? 1 : 0);
    const m2 = Math.min(m, av.length); while (pick.length < m2) { const w = (j) => (j + 1) * (j + 1); let tot = 0; av.forEach((p, j) => (tot += w(j))); let r = Math.random() * tot, j = 0; while (j < av.length - 1 && (r -= w(j)) > 0) j++; pick.push(av.splice(j, 1)[0]); }
    let v = 0, exp = 0, cr = 0;
    const items = pick.sort((a, b) => a - b).map((p) => { const q = S.ctr.rt[p], cs = Math.max(3, q.n), need = niceN(Math.max((cs * SZK[0][sz]) / pick.length, Math.min((cs * SZK[1][sz]) / pick.length, (q.g * SZK[2][sz]) / pick.length)));
      v += need * ZN[p].val; exp = Math.max(exp, need / q.g); cr += need / cs; return { p, need, got: 0 }; });
    return { sz, items, v, rush: Math.round(exp * 1.9 + cr * 4 + 60) };
  }
  const ctrRew = (o) => o.v * priceM() * SZM[o.sz];
  const rushF = (cur) => (cur.el <= cur.rush ? 1 : Math.max(0, 1 - (cur.el - cur.rush) / cur.rush));
  const rackUsed = (k) => { let n = CTR.rack[k].length; for (const s of CTR.slide) if (s.k === k) n++; return n; };
  // noch gebraucht = Soll − geliefert − auf den Ablagen − getragen − unterwegs auf der Rampe
  function needOf(p) {
    const cur = S.ctr.cur; if (!cur) return 0; const it = cur.items.find((q) => q.p === p); if (!it) return 0;
    let n = it.got; for (const c of CTR.rack[0]) if (c.p === p) n += c.n; for (const c of CTR.rack[1]) if (c.p === p) n += c.n; for (const c of CTR.carry) if (c.p === p) n += c.n; for (const s of CTR.slide) if (s.c.p === p) n += s.c.n;
    return it.need - n;
  }
  // Kiste kreuzt Klappe k: scannen und – wenn gebraucht, Platz frei, Klappe bereit und getroffen – auf die Ablage leiten
  function flapTake(k, c) {
    const F = CTR.fl[k]; if (!F || !S.ctr.cur || CTR.tr.st === 'out' || c.t) return false;
    F.scan = 0.6;
    if (needOf(c.p) <= 0) { F.res = 0; return false; }
    const full = rackUsed(k) >= RACK; if (full) tip(12, 'Die Ablage ist voll – trag die Kisten zum LKW, sonst fahren die passenden Kisten an der Klappe vorbei.');
    if (full || F.cd > 0 || Math.random() >= FACC[F.l - 1]) { F.res = 1; return false; }
    F.res = 2; F.cd = FCD[F.l - 1]; F.sw = 0.001; CTR.slide.push({ c, k, t: 0, s0: crateS(c) });
    sfxAt('flap', k ? CT.f2 : CT.f1, k ? HZ : L.hbZ, 1.3); return true;
  }
  function stepCtr(dt) {
    ctrRates(dt);
    if (!CTR.built) return;
    const C2 = S.ctr, tr = CTR.tr, cur = C2.cur;
    // Angebote: immer eins je Größe, alle 10 Minuten neue
    { const nw = Object.keys(C2.rt).filter((p) => C2.rt[p].g > 0.02).length; if (nw > (CTR.nw || 0) && CTR.nw) { C2.offers = []; CTR.gT = 0; } CTR.nw = Math.max(CTR.nw || 0, nw); }
    C2.offT += dt; if (C2.offT >= 600) { C2.offT = 0; C2.offers = []; CTR.gT = 0; }
    CTR.gT -= dt;
    if (C2.offers.length < 3 && CTR.gT <= 0) { CTR.gT = 2; const sz = [0, 1, 2].find((s) => !C2.offers.some((o) => o.sz === s)), o = genOffer(sz); if (o) { C2.offers.push(o); C2.offers.sort((a, b) => a.sz - b.sz); } }
    if (cur) cur.el += dt;
    for (const F of CTR.fl) if (F) { F.cd -= dt; F.scan -= dt; if (F.sw > 0) { F.sw += dt / 0.55; if (F.sw >= 1) F.sw = 0; } }
    // Kisten rutschen auf die Ablagen
    for (let k = 0; k < CTR.slide.length; k++) { const s = CTR.slide[k]; s.t += dt / (s.k ? 3.0 : 0.9); if (s.t >= 1) { CTR.slide.splice(k--, 1); CTR.rack[s.k].push(s.c); const [rx, rz] = s.k ? CT.r2 : CT.r1; sfxAt('thunk', rx, rz, 0.5); } }
    // LKW: rückwärts aus dem Tunnel an die Rampe, Heckklappe auf; voll (oder abgebrochen): Klappe zu, vorwärts zurück in den Tunnel
    const blocked = (a, b) => P.lv === 0 && Math.abs(P.x - CT.lane) < 1.35 && P.z > a && P.z < b;
    if (tr.st === 'none') { tr.x = CT.tx - 0.6; tr.door = 0; CTR.gateT = 0; tr.wait = 0; if (cur) { tr.st = 'in'; tr.ld = cur.ld; tr.bt = 0; } }
    else if (tr.st === 'in') {
      if (!cur) { tr.st = 'out'; tr.ph = 1; }
      else {
        CTR.gateT = 1;
        if (CTR.gate > 0.97 && !blocked(tr.x - 6.8, tr.x + 0.9)) tr.x = Math.min(CT.park, tr.x + Math.min(2.6, (CT.park - tr.x) * 1.1 + 0.35) * dt);
        tr.bt -= dt; if (tr.bt <= 0 && CTR.gate > 0.5) { tr.bt = 0.7; sfxAt('beep', CT.lane, tr.x, 1.4); }
        if (tr.x >= CT.park - 1e-3) { tr.x = CT.park; tr.st = 'park'; sfxAt('clank', CT.lane, tr.x, 0.8); }
      }
    } else if (tr.st === 'park') { CTR.gateT = 0; tr.door = Math.min(1, tr.door + dt / 0.8); if (!cur) { tr.st = 'out'; tr.ph = 0; } }
    else if (tr.st === 'out') {
      if (tr.ph === 0) { tr.door = Math.max(0, tr.door - dt / 0.7); if (tr.door <= 0) { tr.ph = 1; sfxAt('truck', CT.lane, tr.x - 3, 1.4); } }
      else if (P.ride && P.ride.k === 'tr') { /* Spieler fährt */ }
      else if (NEW && (tr.wait = (tr.wait || 0) + dt) < 8) { CTR.gateT = 1; }
      else { CTR.gateT = 1; if (CTR.gate > 0.97 && !blocked(CT.tx, tr.x - 6.3)) { tr.v = Math.min(7, tr.v + 3.5 * dt); tr.x -= tr.v * dt; } if (tr.x < CT.tx - 0.6) { tr.st = 'none'; tr.v = 0; tr.ld = []; tr.wait = 0; } }
    }
    CTR.gate = CTR.gateT > CTR.gate ? Math.min(CTR.gateT, CTR.gate + dt / 1.1) : Math.max(CTR.gateT, CTR.gate - dt / 1.1);
  }
  // Spieler in der Halle: Feld am Büro, Kisten von den Ablagen nehmen, am Heck einladen
  function ctrPlayer(dt) {
    if (!CTR.built) return;
    const on = Math.abs(P.x - CT.pad[0]) < 1.0 && Math.abs(P.z - CT.pad[1]) < 0.85;
    if (on && !P.onCtr && !P.walkedOffCtr) openContract(); P.onCtr = on; if (!on) P.walkedOffCtr = false;
    CTR.pk += dt;
    if (CTR.carry.length < CARRY && CTR.pk >= 0.35) for (let k = 0; k < 2; k++) { const [rx, rz] = k ? CT.r2 : CT.r1; if (CTR.rack[k].length && Math.abs(P.x - rx) < 1.75 && Math.abs(P.z - rz) < 1.4) { CTR.carry.push(CTR.rack[k].pop()); CTR.pk = 0; sfx('drop'); break; } }
    const tr = CTR.tr, cur = S.ctr.cur;
    if (cur && tr.st === 'park' && tr.door > 0.9 && P.z > CT.park - 0.3 && P.z < CT.park + 2.2 && Math.abs(P.x - CT.lane) < 1.4) {
      CTR.bg = (CTR.bg || 0) + dt;
      while (CTR.bg >= 0.05) { CTR.bg -= 0.05; const it = cur.items.find((q) => q.got < q.need && S.bag['p' + q.p] > 0); if (!it) { CTR.bg = 0; break; }
        S.bag['p' + it.p]--; it.got++; cur.bgN = (cur.bgN || 0) + 1; if (cur.bgN % 20 === 0) cur.ld.push(it.p); sfx('drop');
        if (cur.items.every((q) => q.got >= q.need)) return ctrFinish(); }
    }
    if (!(cur && tr.st === 'park' && tr.door > 0.9 && CTR.carry.length && P.z > CT.park - 0.3 && P.z < CT.park + 2.2 && Math.abs(P.x - CT.lane) < 1.4)) { CTR.ld = 0.15; return; }
    CTR.ld += dt; if (CTR.ld < 0.3) return; CTR.ld = 0;
    // nur einladen, was der Auftrag noch braucht
    const j = CTR.carry.findIndex(ctrWants); if (j < 0) return;
    ctrLoadCrate(CTR.carry.splice(j, 1)[0]);
  }
  // braucht der laufende Auftrag diese Kiste noch? / Kiste in den LKW laden (Figur und Gabelstapler)
  const ctrWants = (c) => { const cur = S.ctr.cur, it = cur && !c.t && cur.items.find((q) => q.p === c.p); return !!(it && it.got < it.need); };
  function ctrLoadCrate(c) {
    const cur = S.ctr.cur, it = cur.items.find((q) => q.p === c.p), use = Math.min(c.n, it.need - it.got);
    it.got += use; if (c.n > use) cur.exc += (c.n - use) * ZN[c.p].val; autoAcc += c.n > 0 ? crateVal(c) * ((c.a || 0) / c.n) : 0;
    cur.ld.push(c.p); sfx('thunk'); addFloat(fmt(Math.min(it.got, it.need)) + ' / ' + fmt(it.need), CT.lane, 2.3, CT.park + 0.4, '#ffe082');
    if (cur.items.every((q) => q.got >= q.need)) ctrFinish();
  }
  // übrige Kisten (Ablagen, getragen, unterwegs) normal verkaufen
  function ctrSellRest() {
    let v = 0;
    for (const c of [...CTR.rack[0], ...CTR.rack[1], ...CTR.carry, ...CTR.slide.map((s) => s.c)]) { const cv = crateVal(c); v += cv; sold(cv, false); autoAcc += c.n > 0 ? cv * (c.a / c.n) : 0; }
    CTR.rack[0] = []; CTR.rack[1] = []; CTR.carry.length = 0; CTR.slide.length = 0;
    return v;
  }
  function ctrFinish() {
    const cur = S.ctr.cur, rb = rushF(cur), race = cur.gw ? (cur.el <= cur.gw ? 1.3 : 0.85) : 1, pay = (ctrRew(cur) * (1 + RUSH * rb) + cur.exc * priceM() * hbBonus()) * race, rest = ctrSellRest(); CTR.lastPay = pay;
    if (cur.gw && S.gw) { if (race > 1) S.gw.beat = (S.gw.beat | 0) + 1; else S.gw.lost = (S.gw.lost | 0) + 1; }
    S.ctr.cur = null; S.ctr.done = (S.ctr.done | 0) + 1; cntAdd('ctr'); CTR.tr.ld = cur.ld;
    sold(pay, false); sendMail('ctr', pay + rest);
    addFloat('+' + fmt(pay), CT.off[0], 3.6, CT.off[1] + 1.4, '#ffe082');
    toast('Auftrag erledigt! ' + fmt(pay) + (rb > 0 ? ' mit Eil-Bonus +' + Math.round(RUSH * rb * 100) + ' %' : '') + (race > 1 ? ' Schneller als Granitwerk: +30 %!' : race < 1 ? ' Granitwerk war schneller: −15 %.' : '') + ' – das Geld kommt per Rohrpost zum Kassierer.'); toastT = 5.5;
    sfx('unlock'); xp(8 + 6 * cur.sz); saveLocal();
  }
  function ctrCancel() {
    const cur = S.ctr.cur; if (!cur) return;
    let v = cur.exc * priceM() * hbBonus(); for (const it of cur.items) v += Math.min(it.got, it.need) * ZN[it.p].val * priceM() * hbBonus();
    sold(v, false); const rest = ctrSellRest(); S.ctr.cur = null; CTR.tr.ld = [];
    if (v + rest > 0) sendMail('ctr', v + rest);
    toast('Auftrag abgebrochen – die Kisten werden normal verkauft.'); saveLocal();
  }
  function ctrAccept(k) {
    if (COOP && CO.role === 'guest' && CO.mode) coopSend({ k: 'c', c: 'ctr', a: k });
    const o = S.ctr.offers[k]; if (!o || S.ctr.cur || !CTR.built) return false;
    S.ctr.offers.splice(k, 1); S.ctr.cur = { sz: o.sz, items: o.items.map((it) => ({ p: it.p, need: it.need, got: 0 })), v: o.v, rush: o.rush, el: 0, ld: [], exc: 0 }; if (gwActive()) S.ctr.cur.gw = Math.round(o.rush * (0.75 + Math.random() * 0.35));
    CTR.gT = 1.5; sfx('up'); tip(11, 'Der LKW kommt! Die Sortier-Klappe legt passende Kisten auf die Ablage – trag sie zum Heck des LKW, bis zu 3 auf einmal.'); saveLocal(); return true;
  }
  // Auftragsfenster
  let ctrOpen = false;
  function openContract() {
    if (!CTR.built) { toast('Bau zuerst das Auftragsbüro in der Bahnhofshalle.'); return; }
    ctrOpen = true; uiOpen = true; joy.id = null; $('contract').classList.remove('hidden'); drawContract();
  }
  function closeContract() { ctrOpen = false; uiOpen = false; $('contract').classList.add('hidden'); P.walkedOffCtr = true; }
  $('c-close').onclick = closeContract;
  $('contract').addEventListener('pointerdown', (e) => { if (e.target === $('contract')) closeContract(); });
  $('ctrChip').onclick = () => { audioOn(); openContract(); };
  const cssC = (h) => '#' + h.toString(16).padStart(6, '0');
  const ctrSig = () => { const C2 = S.ctr, cur = C2.cur; return [C2.offers.map((o) => o.sz + ':' + o.v).join(','), cur ? cur.items.map((q) => q.got).join(',') : '-', CTR.tr.st, lvOf(0, 'ctr'), HOCH.built].join('|'); };
  function drawContract() {
    const C2 = S.ctr, cur = C2.cur, l = Math.max(1, lvOf(0, 'ctr')); CTR.sig = ctrSig();
    const sw = (p) => `<i class="sw" style="background:${cssC(ZN[p].prodC)}"></i>`;
    let h = '';
    if (cur) {
      h += `<div class="ofr run"><h3><span class="ico">${svgI('truck')}</span>Laufender Auftrag<span class="tag t${cur.sz}">${['Klein', 'Mittel', 'Groß'][cur.sz]}</span></h3>`;
      for (const it of cur.items) { const g = Math.min(it.got, it.need); h += `<div class="it">${sw(it.p)}<span class="nm">${ZN[it.p].prod}</span><span class="pbar"><i style="width:${((g / it.need) * 100).toFixed(1)}%"></i></span><b>${fmt(g)} / ${fmt(it.need)}</b></div>`; }
      h += `<p class="note" id="cRun"></p><button class="wide sec" id="cCancel" type="button">Auftrag abbrechen</button></div>`;
    }
    h += `<div class="ohead"><b>Angebote</b><span id="cOffT"></span></div>`;
    if (!C2.offers.length) h += `<p class="note">Noch keine Angebote – sie kommen, sobald Kisten über das Hauptband zum Bahnhof fahren.</p>`;
    C2.offers.forEach((o, k) => {
      h += `<div class="ofr"><h3>${SZN[o.sz]}<span class="tag t${o.sz}">×${String(SZM[o.sz]).replace('.', ',')} Preis</span></h3>`;
      for (const it of o.items) h += `<div class="it">${sw(it.p)}<span class="nm">${fmt(it.need)} × ${ZN[it.p].prod}</span></div>`;
      h += `<div class="row"><div class="rw">Belohnung <b>${fmt(ctrRew(o))}</b><br>+35 % Eil-Bonus bei Lieferung in ${fmtT(o.rush)}</div><button class="buy" type="button" data-k="${k}" ${cur ? 'disabled' : ''}>Annehmen</button></div></div>`;
    });
    h += `<p class="note">Sortier-Klappe Stufe ${l}: erwischt ${Math.round(FACC[l - 1] * 100)} % der passenden Kisten, höchstens eine alle ${String(FCD[l - 1]).replace('.', ',')} s. ${HOCH.built ? 'Die zweite Klappe am Hochband holt die Waren der Ebene 2.' : 'Mit dem Hochband kommt eine zweite Klappe für die Waren der Ebene 2 dazu.'} Waren aus Minen ohne Hauptband bringst du im Rucksack zum Heck des LKW. Kein Zeitlimit – nur der Eil-Bonus wird mit der Zeit kleiner.</p>`;
    $('cbody').innerHTML = h;
    $('cbody').querySelectorAll('button[data-k]').forEach((b) => (b.onclick = () => { if (ctrAccept(+b.dataset.k)) drawContract(); }));
    const cc = $('cCancel'); if (cc) cc.onclick = () => { if (confirm('Auftrag wirklich abbrechen? Die Kisten werden dann normal verkauft.')) { ctrCancel(); drawContract(); } };
    tickContract(true);
  }
  // nur die laufenden Texte auffrischen – kein Neuaufbau, damit Klicks nicht verloren gehen
  function tickContract(force) {
    if (!force && ctrSig() !== CTR.sig) return drawContract();
    const C2 = S.ctr, cur = C2.cur, t = $('cOffT'); if (t) t.textContent = 'neue in ' + fmtT(600 - C2.offT);
    const r = $('cRun'); if (!r || !cur) return;
    const rb = rushF(cur), st = { none: 'kommt gleich', in: 'fährt gerade vor', park: 'wartet an der Rampe – bring die Kisten zum Heck', out: 'fährt ab' }[CTR.tr.st];
    r.innerHTML = `LKW ${st}.<br>Belohnung <b>${fmt(ctrRew(cur))}</b>` + (rb >= 1 ? ` + Eil-Bonus 35 % (noch ${fmtT(cur.rush - cur.el)})` : rb > 0 ? ` + Eil-Bonus ${Math.round(RUSH * rb * 100)} % (sinkt, noch ${fmtT(2 * cur.rush - cur.el)})` : ' – der Eil-Bonus ist vorbei.') + (cur.gw ? (cur.el <= cur.gw ? `<br><b style="color:#8d4a2a">Granitwerk AG</b> liefert in ${fmtT(cur.gw - cur.el)} – sei schneller für +30 %!` : '<br>Granitwerk AG hat schon geliefert (−15 %).') : '');
  }
  // Darstellung: Plätze auf den Ablagen (zuerst die ferne Reihe), Weg über Rampe bzw. Wendelrutsche
  const RSL = [[-0.62, -1], [0, -1], [0.62, -1], [-0.62, 1], [0, 1], [0.62, 1]];
  function rackPos(k, j) { const [rx, rz] = k ? CT.r2 : CT.r1, sl = RSL[Math.min(5, j)]; return [rx + sl[0], (k ? 0.62 : 0.5) + 0.2, rz + sl[1] * 0.33 * (k ? -1 : 1)]; }
  const spiralPt = (u) => { const a = u * SPT * Math.PI * 2; return [CT.sp[0] + Math.sin(a) * SPR, SPY0 + (SPY1 - SPY0) * u + 0.2, CT.sp[1] - Math.cos(a) * SPR, -a]; };
  function slidePos(s, j) {
    const t = s.t, e = (q) => q * q * (3 - 2 * q), B2 = rackPos(s.k, j);
    if (!s.k) { const A = [CT.f1, 0.52 + 0.24 * s.s0, L.hbZ], M2 = [CT.f1 - 0.8, 0.71, 7.05];
      if (t < 0.4) { const q = e(t / 0.4); return [...lerp3(A, M2, q), s.s0 + (0.8 - s.s0) * q, q * 0.5]; }
      const q = e((t - 0.4) / 0.6); return [...lerp3(M2, B2, q), 0.8, 0.5 * (1 - q)]; }
    const A = [CT.f2, HY + 0.02 + 0.24 * s.s0, HZ], E0 = spiralPt(0);
    if (t < 0.12) { const q = e(t / 0.12); return [...lerp3(A, E0, q), s.s0 + (0.8 - s.s0) * q, 0]; }
    if (t < 0.88) { const p = spiralPt((t - 0.12) / 0.76); return [p[0], p[1], p[2], 0.8, p[3]]; }
    const q = e((t - 0.88) / 0.12); return [...lerp3(spiralPt(1), B2, q), 0.8, 0];
  }
  function renderCtr(dt, now) {
    if (CTR.tun && P.lv === 0 && camT.x < 0) { const tu = CTR.tun; tu.p.door.scale.y = Math.max(0.03, 1 - CTR.gate); tu.st.work = (CTR.gate > 0.02 && CTR.gate < 0.98) || CTR.tr.st === 'in' || CTR.tr.st === 'out'; TM.animate(tu, dt, now); }
    if (!CTR.built || P.lv !== 0 || camT.x > 2) return;
    if (CTR.off) TM.animate(CTR.off, dt, now);
    // Klappen: Schwenkarm und Lichtvorhang (grün = genommen, gelb = verpasst, rot = nicht gebraucht)
    const run = !!S.ctr.cur;
    for (const F of CTR.fl) { if (!F) continue; const p = F.m.p, s = F.sw, a = s <= 0 ? 0 : s < 0.3 ? s / 0.3 : s < 0.6 ? 1 : 1 - (s - 0.6) / 0.4;
      p.flap.rotation.y = -0.85 * a; F.m.st.work = run && F.sw > 0; TM.animate(F.m, dt, now); p.cur.visible = run;
      if (run) { const c = F.scan > 0 ? [[1, 0.22, 0.18], [1, 0.72, 0.12], [0.25, 1, 0.45]][F.res] : [0.2, 0.75, 0.55], f = F.scan > 0 ? 1 : 0.32 + Math.sin(now / 300) * 0.08; p.cur.material.color.setRGB(c[0] * f, c[1] * f, c[2] * f); } }
    // Ablagen und rutschende Kisten
    const cnt = [CTR.rack[0].length, CTR.rack[1].length];
    for (let k = 0; k < 2; k++) CTR.rack[k].forEach((c, j) => { const q = rackPos(k, j); drawCrate(c, q[0], q[1], q[2], 0.8); });
    for (const s of CTR.slide) { const q = slidePos(s, cnt[s.k]++); drawCrate(s.c, q[0], q[1], q[2], q[3], q[4]); }
    // LKW mit Ladung (hinter dem Tunnelmund unsichtbar)
    const tr = CTR.tr, m = CTR.truck; m.g.visible = tr.st !== 'none'; if (!m.g.visible) return;
    m.g.position.z = tr.x; m.p.gate.rotation.z = (-tr.door * Math.PI) / 2; m.st.work = tr.st === 'in' || (tr.st === 'out' && tr.ph === 1); TM.animate(m, dt, now);
    for (let j = 0; j < Math.min(42, tr.ld.length); j++) { const r = j % 21, z = tr.x - 4.15 + Math.floor(r / 3) * 0.6; if (z < CT.tx + 0.25) continue; drawCrate({ p: tr.ld[j] }, CT.lane - ((r % 3) - 1) * 0.68, 1.3 + Math.floor(j / 21) * 0.37, z, 0.75); }
  }

  // ---------- Lagerhaus mit Gabelstaplern (eigener Bereich links hinter der Bahnhofshalle, Ebene 1) ----------
  // Stapler holen Kisten von Rampen, an denen sich Kisten stauen, und lagern sie im Regalfach ein; volle Paletten fahren sie auf die Rampe.
  // Das Lagerhaus verkauft seine Kisten nach und nach über das Export-Tor.
  const LG2 = { x: -57.5, z: -5, m: null, fl: [], sellT: 0, gate: null, built: false }, LANE = 0.5, HLANE = 2.2, ALANE = 1.6, XAISLE = -57.5;
  const lagerCap = () => Math.min(TM.LAGERSLOTS.length, 40 + 30 * lvOf(0, 'lager'));
  // Felswände, Boden, Stützbalken und Lampen des neuen Bereichs (immer da, die Öffnung ist bis zum Kauf mit Brettern zu)
  function buildAnnex() {
    let seed = 77; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280), it = [], RC = [0x3a332d, 0x433a32, 0x4a4038, 0x362f2a];
    const rock = (x, z, h, w) => it.push(['r', x, h * 0.45, z, w * (0.8 + rnd() * 0.5), h, w * (0.8 + rnd() * 0.5), rnd() * 6, RC[Math.floor(rnd() * 4)]]);
    for (let x = -71; x <= -42; x += 1.5 * (0.8 + rnd() * 0.4)) { rock(x, -12 + (rnd() - 0.5) * 0.8, 2.6 + rnd() * 2.2, 1.2 + rnd() * 0.6); rock(x, -14.5, 4.5 + rnd() * 3.5, 1.6); rock(x, 11.9, 0.6 + rnd() * 0.7, 1.1); }
    for (let z = -14; z <= 12; z += 1.4 * (0.8 + rnd() * 0.4)) { rock(-69.4 + (rnd() - 0.5) * 0.6, z, 2.2 + rnd() * 2.4, 1.2 + rnd() * 0.5); rock(-71.8, z, 4 + rnd() * 3, 1.5); }
    // Felswand vor dem Gleis-Tunnel (der Zug fährt dahinter im Berg) und Felsen obendrauf
    for (let x = -70; x <= -42.6; x += 1.3 * (0.8 + rnd() * 0.4)) { rock(x, 8.1 + (rnd() - 0.5) * 0.4, 1.3 + rnd() * 0.6, 1.3 + rnd() * 0.5); rock(x, 10.1 + (rnd() - 0.5) * 1.0, 3.4 + rnd() * 1.0, 1.8 + rnd() * 0.6); }
    // Felsklotz hinter dem LKW-Tunnel
    for (let z = -3.8; z <= 1.8; z += 1.0) for (const x of [-43.4, -44.8]) rock(x + (rnd() - 0.5) * 0.5, z, 4 + rnd() * 1.4, 1.6 + rnd() * 0.5);
    LG[0].add(mergeRocks(it, rnd));
    const fl = new T3.Mesh(new T3.PlaneGeometry(29, 18.5, 20, 10), lam(0x3a3733)); fl.rotation.x = -Math.PI / 2; fl.position.set(-56.4, 0.004, -1.75); fl.receiveShadow = true; LG[0].add(fl);
    const st = grp(LG[0]), lampM = new T3.MeshBasicMaterial({ color: 0xffc46b });
    for (let x = -66; x < -44; x += 8.5) { for (const dx of [-1.4, 1.4]) box(st, 0.28, 3.2, 0.28, 0x5d3f25, x + dx, 1.6, -10.55); box(st, 3.3, 0.3, 0.34, 0x5d3f25, x, 3.2, -10.55); add(st, TM.geo('lampS', () => new T3.SphereGeometry(0.16, 8, 6)), lampM, x, 2.95, -10.3); }
    box(st, 30, 0.5, 4.4, 0x2a2420, -56.2, 3.3, 9.9); // Felsdecke über dem Gleis
    for (const z of [2.3, 6.7]) box(st, 0.35, 2.8, 0.35, 0x6b4a2c, -42.2, 1.4, z); box(st, 0.4, 0.35, 4.8, 0x5d3f25, -42.2, 2.9, 4.5);
    TM.bake(st);
    LG2.gate = M.gate(); LG2.gate.g.position.set(-41.6, 0, 4.5); LG[0].add(LG2.gate.g);
  }
  function buildLager(l) {
    if (LG2.m) LG2.m.g.parent.remove(LG2.m.g);
    LG2.m = M.warehouse(l); LG2.m.g.position.set(LG2.x, 0, LG2.z); LG[0].add(LG2.m.g); LG2.built = true; buildLgSwitch(); if (LG2.gate) LG2.gate.open = true;
    while (LG2.fl.length < l + 1) { const k = LG2.fl.length, m = M.forklift(), f = { m, x: LG2.x - 5.6 + k * 1.3, z: 0.6, ang: Math.PI, path: [], job: null, load: null, ph: 'idle', t: 0, fork: 0, k }; f.home = [f.x, f.z]; m.g.position.set(f.x, 0, f.z); LG[0].add(m.g); LG2.fl.push(f); }
  }
  function lagerObs(out, x) {
    if (!LG2.built || x > -38) return;
    for (const dx of [-1.6, 1.6]) out.push([LGBRD[0] + dx, LGBRD[1], 0.3]);
    for (const z of TM.LAGERROWS) for (const lx of TM.LAGERX) { const wx = LG2.x + lx; if (Math.abs(wx - x) < 10) out.push([wx, LG2.z + z, 0.5]); }
    for (let z = -9.4; z <= -0.6; z += 0.8) for (const wx of [LG2.x - 9.75, LG2.x + 9.75]) if (Math.abs(wx - x) < 10) out.push([wx, z, 0.4]);
  }
  // Wegpunkte: Bereiche Lager (0) · Halle (1) · Minen (2) mit festen Übergängen; im Lager über den Mittelgang zu den Regalgängen
  const reg = (x) => (x < -42.3 ? 0 : x < -12.6 ? 1 : 2), laneOf = (r) => [ALANE, HLANE, LANE][r];
  const GATES = [[[-44.5, ALANE], [-44.5, 4.5], [-39.5, 4.5], [-39.5, HLANE]], [[-14.4, HLANE], [-11.6, HLANE], [-11.6, LANE]]];
  function route(a, b) {
    const ra = reg(a[0]), rb = reg(b[0]), pts = [[a[0], laneOf(ra)]];
    if (ra < rb) for (let r = ra; r < rb; r++) pts.push(...GATES[r]); else for (let r = ra; r > rb; r--) pts.push(...GATES[r - 1].slice().reverse());
    pts.push([b[0], laneOf(rb)], b); return pts;
  }
  const aisleZ = (sl) => LG2.z + TM.LAGERSLOTS[sl][2] + 1.0;
  const toSlot = (a, sl) => [...route(a, [XAISLE, ALANE]), [XAISLE, aisleZ(sl)], [LG2.x + TM.LAGERSLOTS[sl][0], aisleZ(sl)]];
  const fromSlot = (f, b) => [[XAISLE, f.z], [XAISLE, ALANE], ...route([XAISLE, ALANE], b)];
  function freeSlots(n) { const used = new Set(S.lager.map((c) => c.s)); for (const f of LG2.fl) if (f.slots) for (const s2 of f.slots) used.add(s2); const out = []; for (let s2 = 0; s2 < lagerCap() && out.length < n; s2++) if (!used.has(s2)) out.push(s2); return out; }
  // Erzbörse: Großhandelskurs fürs Lager, schwankt um ×1 und springt ab und zu hoch
  // ---------- 3.4 (Dev): KI-Konkurrent Granitwerk AG ----------
  const gwActive = () => NEW && S.gw && !S.gw.own && S.z[2].u > 0;
  const gwPrice = () => Math.max(5e6, S.gw ? S.gw.v * 2.5 : 0);
  function stepGw(dt) {
    if (!NEW) return; if (GWD > 0) GWD -= dt;
    if (!S.gw && S.z[2].u) { S.gw = { v: 0, r: 0, own: 0, beat: 0, lost: 0, next: 150 }; toast('Neue Konkurrenz: Die Granitwerk AG hat nebenan eine Mine eröffnet!'); toastT = 5; }
    const g = S.gw; if (!gwActive()) return;
    const tgt = Math.max(3, S.rate) * (0.8 + 0.3 * Math.sin(simT / 420)); g.r += (tgt - g.r) * Math.min(1, dt * 0.004); g.v += g.r * dt;
    g.next -= dt; if (g.next > 0) return; g.next = 160 + Math.random() * 160;
    if (Math.random() < 0.55 || S.ctr.offers.length < 2) { GWD = 45; toast('Granitwerk AG flutet den Markt – 45 s lang gibt es 12 % weniger und die Erzbörse fällt.'); }
    else { S.ctr.offers.splice(Math.floor(Math.random() * S.ctr.offers.length), 1); toast('Granitwerk AG hat dir einen Auftrag vor der Nase weggeschnappt!'); }
    toastT = 4.5;
  }
  function gwDash() {
    const g = S.gw; if (!NEW || !g) return '';
    if (g.own) return `<p class="note"><b>Granitwerk AG</b> – gehört jetzt dir! Dauerhaft +15 % auf alle Verkäufe.</p>`;
    const me = S.life, mx = Math.max(me, g.v, 1), pr = gwPrice(), ok = S.money >= pr && S.z[4].u;
    return `<p class="note"><b>Konkurrenz: Granitwerk AG</b>${GWD > 0 ? ' – <b style="color:#c62828">drückt gerade die Preise</b>' : ''}</p>
      <table class="st"><tr><td>Du (verdient)</td><td style="width:45%">${bar(me, mx, '#43a047')}</td><td>${fmt(me)}</td></tr><tr><td>Granitwerk</td><td>${bar(g.v, mx, '#8d4a2a')}</td><td>${fmt(g.v)}</td></tr>
      <tr><td>Pro Minute</td><td>Du ${fmt(S.rate * 60)}</td><td>GW ${fmt(g.r * 60)}</td></tr><tr><td>Aufträge-Rennen</td><td>gewonnen ${g.beat | 0}</td><td>verloren ${g.lost | 0}</td></tr></table>
      <button class="wide" id="gwBuy" type="button" ${ok ? '' : 'disabled'}>Granitwerk aufkaufen (${fmt(pr)})</button><p class="note">${S.z[4].u ? 'Aufgekauft gibt es dauerhaft +15 % auf alle Verkäufe – auch nach dem Börsengang.' : 'Aufkaufen geht erst, wenn die Diamant-Mine offen ist.'}</p>`;
  }
  function gwBind() { const b = $('gwBuy'); if (b) b.onclick = () => { const pr = gwPrice(); if (S.money < pr) return; S.money -= pr; S.gw.own = 1; GWD = 0; sfx('unlock'); toast('Übernahme geschafft! Die Granitwerk AG gehört dir: +15 % auf alle Verkäufe.'); toastT = 5; saveLocal(); renderPanel(); }; }
  // Prestige-Laden (Dev): Ruhm gibt es bei jedem Börsengang
  const PERKS = [['start', 'Startkapital', 'Nach dem Börsengang startest du mit 20 K / 500 K / 10 Mio', [2, 5, 12]], ['turbo', 'Turbo-Fahrzeuge', 'Draisine, Stapler, Bohrer und LKW +25 % schneller je Stufe', [3, 7, 15]], ['inc', 'Guter Ruf', '+5 % auf alle Verkäufe je Stufe', [4, 9, 18]]];
  function perkHtml() {
    if (!NEW) return ''; const r = S.ruhm | 0;
    return `<p class="note"><b>Ruhm: ${r}</b> – jeder Börsengang bringt 1 + √(neue Aktien) Ruhm. Die Boni bleiben für immer.</p><table class="st">` + PERKS.map(([k, n, d, c]) => { const l = pk(k), cost = c[l]; return `<tr><td><b>${n}</b> (${l}/3)<br><small>${d}</small></td><td>${l >= 3 ? 'max' : `<button type="button" class="pkB" data-k="${k}" ${r >= cost ? '' : 'disabled'}>${cost} Ruhm</button>`}</td></tr>`; }).join('') + '</table>';
  }
  function perkBind() { document.querySelectorAll('.pkB').forEach((b) => (b.onclick = () => { const pe = PERKS.find((x) => x[0] === b.dataset.k), l = pk(pe[0]), cost = pe[3][l]; if ((S.ruhm | 0) < cost || l >= 3) return; S.ruhm -= cost; S.perk = Object.assign({}, S.perk, { [pe[0]]: l + 1 }); sfx('up'); saveLocal(); renderPanel(); })); }
  const MKT = { v: 1, t: 0, h: [1], hi: false };
  function stepMkt(dt) {
    MKT.t += dt; if (MKT.t < 3) return; MKT.t = 0;
    MKT.v += (1 - MKT.v) * 0.06 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.12;
    const jump = Math.random() < 0.012; if (jump) MKT.v = 1.55 + Math.random() * 0.35;
    if (GWD > 0) MKT.v += (0.65 - MKT.v) * 0.35;
    MKT.v = Math.max(0.6, Math.min(1.9, MKT.v)); MKT.h.push(MKT.v); if (MKT.h.length > 40) MKT.h.shift();
    const hi = MKT.v >= 1.4; if (hi && !MKT.hi && S.lager.length >= 5 && !S.lgSell) { toast('Erzbörse: Kurs ×' + MKT.v.toFixed(2).replace('.', ',') + ' – jetzt wäre ein guter Moment, das Lager zu verkaufen!'); toastT = 4; sfx('coin'); } MKT.hi = hi;
  }
  const LGPAD = [-52.0, 3.75], LGBRD = [-52.0, 2.55];
  function buildLgSwitch() {
    if (LG2.sw) return; const g = grp(LG[0]), [px, pz] = LGPAD, [bx, bz] = LGBRD;
    box(g, 1.7, 0.04, 1.3, 0x2a2622, px, 0.02, pz);
    LG2.swM = new T3.MeshLambertMaterial({ color: 0xd88a2a }); const top = new T3.Mesh(new T3.BoxGeometry(1.4, 0.05, 1.0), LG2.swM); top.position.set(px, 0.03, pz); g.add(top);
    for (const dx of [-1.6, 1.6]) box(g, 0.12, 3.6, 0.12, C.STEEL, bx + dx, 1.8, bz);
    const L2 = TM.labelTex(512, 320, () => {}), pl = new T3.Mesh(new T3.PlaneGeometry(3.2, 2.0), new T3.MeshBasicMaterial({ map: L2.tex }));
    box(g, 3.4, 2.2, 0.08, 0x2a2622, bx, 2.45, bz - 0.06); pl.position.set(bx, 2.45, bz + 0.01); g.add(pl); LG2.brd = L2; LG2.brdTxt = ''; LG2.sw = g; drawLgBoard();
  }
  function drawLgBoard() {
    if (!LG2.brd) return; const gold = evOn('gold'), sell = !!S.lgSell, v = MKT.v * (gold ? 2 : 1), n = S.lager.length, key = [v.toFixed(2), sell, gold, n, lagerCap(), MKT.h.length].join('|');
    if (key === LG2.brdTxt) return; LG2.brdTxt = key;
    const { g: c, tex } = LG2.brd, w = 512, h = 320; c.clearRect(0, 0, w, h);
    c.fillStyle = '#16201b'; TM.rrect(c, 5, 5, w - 10, h - 10, 22); c.fill(); c.lineWidth = 8; c.strokeStyle = '#c9a24a'; c.stroke();
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#ffe082'; c.font = '700 42px Fredoka, sans-serif'; c.fillText('ERZBÖRSE', 28, 48);
    const col = gold ? '#ffd23a' : v >= 1.15 ? '#7cff7a' : v <= 0.9 ? '#ff6a5a' : '#e8e2d0';
    c.textAlign = 'right'; c.fillStyle = col; c.font = '700 66px Fredoka, sans-serif'; c.fillText('×' + v.toFixed(2).replace('.', ','), w - 28, 52);
    // Kursverlauf
    const x0 = 28, x1 = w - 28, y0 = 100, y1 = 200, H = MKT.h, ky = (q) => y1 - ((q - 0.6) / 1.3) * (y1 - y0);
    c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.strokeStyle = 'rgba(232,226,208,.3)'; c.lineWidth = 3; c.setLineDash([10, 10]); c.beginPath(); c.moveTo(x0, ky(1)); c.lineTo(x1, ky(1)); c.stroke(); c.setLineDash([]);
    c.strokeStyle = col; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); H.forEach((q, k) => { const x = x1 - (H.length - 1 - k) * ((x1 - x0) / 39); k ? c.lineTo(x, ky(q)) : c.moveTo(x, ky(q)); }); c.stroke();
    c.textAlign = 'left'; c.font = '700 36px Fredoka, sans-serif'; c.fillStyle = '#e8e2d0'; c.fillText('Kisten ' + n + ' / ' + lagerCap(), 28, 240);
    c.textAlign = 'right'; c.fillStyle = gold ? '#ffd23a' : sell ? '#7cff7a' : '#ffb04a'; c.fillText(gold ? 'GOLDRAUSCH ×2!' : sell ? 'VERKAUFEN' : 'LAGERN', w - 28, 240);
    c.textAlign = 'center'; c.fillStyle = 'rgba(232,226,208,.65)'; c.font = '600 27px Fredoka, sans-serif'; c.fillText('Aufs gelbe Feld stellen = umschalten', w / 2, 288);
    tex.needsUpdate = true;
  }
  // Schalter-Feld: kurz still draufstehen schaltet zwischen LAGERN und VERKAUFEN um
  function lgPadStep(dt) {
    if (!LG2.sw) return; const on = Math.abs(P.x - LGPAD[0]) < 0.9 && Math.abs(P.z - LGPAD[1]) < 0.75;
    P.lgT = on && !P.walk ? (P.lgT || 0) + dt : 0;
    if (on && P.lgT > 0.45 && !P.onLg) { P.onLg = true; S.lgSell = !S.lgSell; sfx('unlock');
      toast(S.lgSell ? 'Lager: VERKAUFEN – die Kisten gehen jetzt zum Börsenkurs ×' + MKT.v.toFixed(2).replace('.', ',') + ' raus.' : 'Lager: LAGERN – die Stapler holen Kisten und heben sie auf. Im Goldrausch verkauft das Lager alles zum doppelten Preis.'); toastT = 4.5; }
    if (!on) P.onLg = false;
  }
  const palSpot = (i) => W(i, L.pal[0], L.pal[1] + 1.45), dockSpot = (i) => W(i, L.dock[0] + 1.45, L.dock[1]);

  // ---------- 3.1 Veredelung (Schmelze, Fabrik) und Vorarbeiter – vorerst nur im Dev-Modus ----------
  // Die Werke stehen über dem Hauptband in der Halle: Erz-Kiste → Barren (×1,8) → Produkt (×3,2)
  const PRX = [-15.0, -19.5], PROD = [['Koks', 'Briketts-Pakete'], ['Stahlbarren', 'Stahlträger'], ['Kupferbarren', 'Kabelrollen'], ['Goldbarren', 'Schmuck'], ['Rohdiamant geschliffen', 'Juwelen'], ['Silberbarren', 'Besteck'], ['Platinbarren', 'Katalysatoren'], ['Kristallscheibe', 'Laserlinsen']];
  const PR = { on: false, w: [{ m: null, q: [], out: [] }, { m: null, q: [], out: [] }] };
  const procLv = (j) => lvOf(0, j ? 'fab' : 'sm'), procCap = (j) => 1 + Math.floor(procLv(j) / 2), procT = (j) => [6, 5, 4, 3.2, 2.5][procLv(j) - 1] * (j ? 1.3 : 1);
  function buildProc(j, l) {
    const w = PR.w[j]; if (w.m) w.m.g.parent.remove(w.m.g);
    w.m = M.proc(j, l); w.m.g.position.set(PRX[j], 0, L.hbZ); LG[0].add(w.m.g); PR.on = true;
  }
  function procTake(j, c) {
    const w = PR.w[j]; if (!w.m || (c.t | 0) !== j || w.q.length >= procCap(j) || w.out.length >= 2) return false;
    w.q.push({ c, t: 0 }); return true;
  }
  function stepProc(dt, f) {
    if (!PR.on) return;
    for (let j = 0; j < 2; j++) { const w = PR.w[j]; if (!w.m) continue;
      for (let k = w.q.length - 1; k >= 0; k--) { const it = w.q[k]; it.t += dt * f; if (it.t >= procT(j)) { w.q.splice(k, 1); it.c.t = j + 1; w.out.push(it.c); } }
      const ox = PRX[j] - 1.7;
      if (w.out.length && beltFree(0, ox)) { const c = w.out.shift(); c.x = ox; CR[0].push(c); cntAdd('proc' + j);
        if (P.lv === 0 && Math.abs(P.x - ox) < 20) { addFloat(PROD[c.p][j], ox, 1.6, L.hbZ, j ? '#9fd0ff' : '#ffcc80'); sfxAt('thunk', ox, L.hbZ, 0.6); } }
      w.m.st.work = w.q.length > 0; }
  }
  function renderProc(dt, now) { if (!PR.on || P.lv !== 0 || camT.x > 0) return; for (const w of PR.w) if (w.m) TM.animate(w.m, dt, now); }
  // Vorarbeiter: erledigt die Handarbeit (Erz vom Trichter in den Ofen, Paletten auf die Rampe) und kostet Lohn
  const foreWage = (i) => Math.round(6 * ZN[i].F * lvOf(i, 'vf'));
  function stepForemen(dt) {
    if (!NEW) return;
    for (let i = 0; i < 5; i++) { const l = lvOf(i, 'vf'), e = R[i].mach.vf, r = R[i]; if (!l || !e || !S.z[i].u) continue;
      const zs = S.z[i], pay = foreWage(i) * dt / 60; if (S.money < pay) { e.work = false; continue; } S.money -= pay;
      // er läuft wirklich: Erz vom Trichter der Abbau-Maschine zum Ofen-Trichter, Produkte von der Palette zur Rampe
      const w = e.fw || (e.fw = { x: -3.4, z: -2.6, ph: 'idle', load: 0, t: 0 }), cap = 3 * l, sp = (2.4 + 0.3 * l) * dt;
      if (w.ph === 'idle') { w.t -= dt; if (w.t > 0) { e.work = false; continue; } w.t = 0.4;
        let k = -1; for (let q = 0; q < 6; q++) if (zs.hop[q] > 0 && (k < 0 || zs.hop[q] > zs.hop[k])) k = q;
        if (k >= 0 && zs.inA + zs.inP < 40) Object.assign(w, { ph: 'src', job: 'ore', k, tx: L.rock[k], tz: L.hopZ + 1.0 });
        else if (zs.outA + zs.outP > 0 && dockTotal(zs) < 160) Object.assign(w, { ph: 'src', job: 'pal', tx: L.pal[0], tz: L.pal[1] + 0.9 });
        else if (Math.hypot(w.x + 3.4, w.z + 2.6) > 0.2) Object.assign(w, { ph: 'home', tx: -3.4, tz: -2.6 }); }
      if (w.ph !== 'idle') { const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
        if (d > sp) { w.x += dx / d * sp; w.z += dz / d * sp; w.ang = Math.atan2(dx, dz); }
        else { w.x = w.tx; w.z = w.tz;
          if (w.ph === 'src') { if (w.job === 'ore') { const n = Math.min(cap, zs.hop[w.k] | 0); zs.hop[w.k] -= n; w.load = n; Object.assign(w, { tx: L.trich[0], tz: L.trich[1] + 0.8 }); }
            else { const n = Math.min(cap, zs.outA + zs.outP), na = Math.min(n, zs.outA); zs.outA -= na; zs.outP -= n - na; w.load = n; Object.assign(w, { tx: L.dock[0] + 1.2, tz: L.dock[1] }); }
            w.ph = w.load > 0 ? 'dst' : 'idle'; if (w.load) sfxAt('drop', r.cx + w.x, r.cz + w.z, 0.4); }
          else if (w.ph === 'dst') { if (w.job === 'ore') zs.inP += w.load; else zs.dk['p' + i] = (zs.dk['p' + i] || 0) + w.load; w.load = 0; w.ph = 'idle'; sfxAt('drop', r.cx + w.x, r.cz + w.z, 0.4); }
          else w.ph = 'idle'; } }
      e.work = w.ph !== 'idle'; e.x = r.cx + w.x; e.z = r.cz + w.z; e.r = 0;
      const g = e.m.g; g.position.set(e.x, 0, e.z); if (w.ang != null) g.rotation.y += ((((w.ang - g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 10)); }
  }
  function renderForemen() { if (!NEW) return; for (let i = 0; i < 5; i++) { const e = R[i].mach.vf, w = e && e.fw; if (!w || !w.load || R[i].lv !== P.lv) continue;
    const k = w.job === 'ore' ? 'o' + i : 'p' + i, a = e.m.g.rotation.y, n = Math.min(4, Math.ceil(w.load / 3)); for (let q = 0; q < n; q++) items.add(k, e.x + Math.sin(a) * 0.35, 0.95 + q * TM.itemH(k), e.z + Math.cos(a) * 0.35, a); } }


  // ---------- 3.2 Fabrikstraße je Mine (nur Dev): Weiche an der Rutsche → Band durch Schmelze und Fabrik → Packstation → Band aufs Hauptband ----------
  const FZ = 0.9, FA0 = -10.6, FA1 = 2.35, FX = [-3.0, 0.6], FBX = 3.3, FBZ1 = 7.3, FV = 1.4; // Straße endet vor dem Büro
  const facT = (i, j) => 0.5 / lvOf(i, j ? 'f2' : 'f1') * (j ? 1.3 : 1); // Sekunden je Stück
  function buildFacLine(i) {
    const r = R[i]; if (r.fac) return; const P0 = r.grp, [ax, az] = W(i, FA0, FZ), [bx, bz] = W(i, FBX, FZ + 0.6);
    // Bänder gedreht, damit die Laufrichtung der Gummimatte zur Ware passt (A nach rechts, B nach vorn zum Hauptband)
    const ma = M.belt(FA1 - FA0, false); ma.position.set(r.cx + FA1, 0, az); ma.rotation.y = Math.PI; P0.add(ma);
    { const mb = M.belt(FBZ1 - FZ - 0.6, false); mb.position.set(bx, 0, r.cz + FBZ1); mb.rotation.y = Math.PI / 2; P0.add(mb); }
    const pk = M.packer(); const [px, pz] = W(i, FBX, FZ); pk.g.position.set(px, 0, pz); P0.add(pk.g); mEntry(i, 'pk', 'pk', px, pz, 1.1, pk).work = false;
    // Schalter an der Weiche: Hebel und Schild, davor ein Feld zum Umschalten
    const [sx, sz] = W(i, SWX, SWZ), sw = new T3.Group(); sw.position.set(sx, 0, sz); sw.scale.setScalar(1.5); P0.add(sw);
    box(sw, 0.9, 0.04, 0.7, 0x2a2622, 0, 0.02, 0.15); const top = new T3.Mesh(new T3.BoxGeometry(0.7, 0.05, 0.5), new T3.MeshLambertMaterial({ color: 0x43a047 })); top.position.set(0, 0.03, 0.15); sw.add(top);
    box(sw, 0.36, 0.5, 0.26, 0x4a4e53, 0, 0.25, -0.3); const lev = new T3.Group(); lev.position.set(0, 0.5, -0.3); sw.add(lev);
    box(lev, 0.05, 0.5, 0.05, C.STEEL, 0, 0.25, 0); TM.add(lev, TM.geo('swKnob', () => new T3.SphereGeometry(0.07, 10, 8)), new T3.MeshLambertMaterial({ color: 0xd32f2f }), 0, 0.52, 0);
    const L2 = TM.labelTex(256, 112, () => {}), pl = new T3.Mesh(new T3.PlaneGeometry(1.1, 0.48), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true }));
    box(sw, 0.06, 1.25, 0.06, C.STEEL, 0.62, 0.62, -0.3); pl.position.set(0.62, 1.38, -0.27); pl.rotation.x = -0.25; sw.add(pl);
    r.fac = { a: [], q: [[], []], pk: [0, 0, 0], pkT: 0, b: [], wait: false, pkM: pk, sw: { lev, top, L2, key: '' } }; drawFacSwitch(r);
  }
  // Schalter-Stellung je Mine: 0 Aus (alles direkt zur Rampe), 1 nur Barren, 2 Produkte (Schmelze und Fabrik)
  const SWX = -7.5, SWZ = 0.0, FMN = (i, m) => (m ? FACN[i][m - 1][1] : 'Aus').toUpperCase(), FMC = ['#e57373', '#ffcc80', '#7fb2ff'];
  const fMode = (i) => (S.z[i].fm == null ? 2 : S.z[i].fm);
  function drawFacSwitch(r) {
    const W2 = r.fac && r.fac.sw; if (!W2) return; const m = Math.min(fMode(r.i), lvOf(r.i, 'f2') > 0 ? 2 : 1), key = m + '|' + lvOf(r.i, 'f2'); if (W2.key === key) return; W2.key = key;
    const { g: c, tex } = W2.L2, w = 256, h = 112; c.clearRect(0, 0, w, h); c.fillStyle = '#1d2a22'; TM.rrect(c, 4, 4, w - 8, h - 8, 14); c.fill(); c.lineWidth = 5; c.strokeStyle = FMC[m]; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(232,226,208,.7)'; c.font = '600 22px Fredoka, sans-serif'; c.fillText('Fabrikstraße', w / 2, 30);
    c.fillStyle = FMC[m]; const tx = FMN(r.i, m); let fs = 38; do { c.font = '700 ' + fs + 'px Fredoka, sans-serif'; } while (c.measureText(tx).width > w - 24 && --fs > 14); c.fillText(tx, w / 2, 74); tex.needsUpdate = true;
    W2.top.material.color.set(FMC[m]);
  }
  // kurz still auf dem Feld stehen: nächste Stellung (ohne Fabrik nur Aus/Barren)
  function facSwitchStep(i, dt) {
    const r = R[i], F = r.fac; if (!F || !F.sw) return; const [sx, sz] = W(i, SWX, SWZ + 0.15), on = Math.abs(P.x - sx) < 0.6 && Math.abs(P.z - sz - 0.08) < 0.45;
    F.swT = on && !P.walk ? (F.swT || 0) + dt : 0;
    if (on && F.swT > 0.45 && !F.swOn) { F.swOn = true; const n = lvOf(i, 'f2') > 0 ? 3 : 2; S.z[i].fm = (Math.min(fMode(i), n - 1) + 1) % n; sfx('flap');
      { const N = FACN[i], m = S.z[i].fm; toast('Fabrikstraße: ' + [`Aus – alles geht direkt zur Rampe.`, `${N[0][1]} – nur ${N[0][0]}, ${N[1][0]} wird übersprungen.`, `${N[1][1]} – ${N[0][0]} und ${N[1][0]} arbeiten.`][m]); } }
    if (!on) F.swOn = false;
  }
  function stepFac(r, zs, dt, f) {
    const F = r.fac; if (!F) return; const i = r.i, v = FV * f * dt;
    // Band A: Stapel fahren nach rechts, halten vor einem Werk, wenn es voll ist, und mit Abstand hintereinander
    F.a.sort((p, q) => q.x - p.x);
    for (let k = 0; k < F.a.length; k++) { const b = F.a[k]; let lim = k ? F.a[k - 1].x - 0.45 : 1e9; const ox = b.x;
      for (let j = 0; j < 2; j++) { const mx = FX[j], built = lvOf(i, j ? 'f2' : 'f1') > 0 && (j === 0 || fMode(i) === 2); if (!built || b.t !== j || ox > mx) continue;
        if (F.q[j].length >= 2) lim = Math.min(lim, mx - 0.05); else if (ox + v >= mx) { F.q[j].push({ n: b.n, t: 0, need: b.n * facT(i, j) }); b.gone = true; } }
      if (!b.gone) b.x = Math.min(b.x + v, lim); }
    F.a = F.a.filter((b) => !b.gone);
    // Werke: verarbeiten und setzen den Stapel eine Stufe höher hinter sich aufs Band
    for (let j = 0; j < 2; j++) { const e = r.mach[j ? 'f2' : 'f1'], q = F.q[j]; if (e) e.work = q.length > 0 && !e.broken;
      if (q.length && e && !e.broken) { q[0].t += dt * f; if (q[0].t >= q[0].need) { const it = q.shift(); F.a.push({ x: FX[j] + 1.0, n: it.n, t: j + 1 }); cntAdd('proc' + j); if (r.lv === P.lv && Math.abs(r.cx - P.x) < 22) addFloat(FACN[i][j][1], r.cx + FX[j] + 1.0, 1.7, r.cz + FZ, j ? '#9fd0ff' : '#ffcc80'); } } }
    // Packstation: je Stufe sammeln, ab 40 Stück (oder nach 6 s) eine Kiste packen
    for (const b of F.a) if (b.x >= FA1) { F.pk[b.t] += b.n; b.gone = true; } F.a = F.a.filter((b) => !b.gone);
    F.pkT += dt; { const e = r.mach.pk; if (e) e.work = F.pk[0] + F.pk[1] + F.pk[2] > 0 || F.pkT < 1.2; } for (let t = 0; t < 3; t++) if (F.pk[t] >= 40 || (F.pk[t] > 0 && F.pkT > 6)) { const n = Math.min(80, F.pk[t]); F.pk[t] -= n; F.pkT = 0; if (i >= 8 && !DH[r.lv]) { const k = (t === 1 ? 'b' : t === 2 ? 'q' : 'p') + i; zs.dk[k] = (zs.dk[k] || 0) + n; if (t === 0) zs.dkA += n; } else F.b.push({ z: FZ + 0.6, c: { n, p: i, a: n, t, ft: 1 } }); if (r.lv === P.lv && Math.abs(r.cx - P.x) < 25) sfxAt('thunk', r.cx + FA1, r.cz + FZ, 0.5); }
    // Band B: Kisten fahren zum Hauptband und reihen sich im Reißverschluss ein
    F.wait = false; for (let k = 0; k < F.b.length; k++) { const it = F.b[k], lim = k ? F.b[k - 1].z - 0.75 : FBZ1; it.z = Math.min(it.z + v, lim); }
    if (F.b.length && F.b[0].z >= FBZ1 - 1e-6) { const x = r.cx + FBX; if (i >= 8) { if (dhFree(r.lv, x)) DH[r.lv].belt.push({ x, c: F.b.shift().c }); } else if (beltFree(r.lv, x)) { const c = F.b.shift().c; c.x = x; CR[r.lv].push(c); } else F.wait = true; }
  }
  function renderFac(r) {
    const F = r.fac; if (!F) return; drawFacSwitch(r); F.sw.lev.rotation.z += ([0.65, 0, -0.65][Math.min(fMode(r.i), lvOf(r.i, 'f2') > 0 ? 2 : 1)] - F.sw.lev.rotation.z) * 0.2; const i = r.i, kinds = ['p' + i, 'ing', 'pkg'], col = [null, ZN[i].prodC, 0x5b8fe0];
    for (const b of F.a) { const m = Math.min(3, Math.ceil(b.n / 4)); for (let q = 0; q < m; q++) items.add(kinds[b.t], r.cx + b.x + (q - 1) * 0.12, 0.5 + q * 0.04, r.cz + FZ + ((q % 2) - 0.5) * 0.12, 0, 1, col[b.t] ?? undefined); }
    for (const it of F.b) drawCrate(it.c, r.cx + FBX, 0.62, r.cz + it.z, 0.8);
    
  }

  // ---------- 3.2 Fahrzeuge (nur Dev): Einsteigen durch kurzes Stehen am Fahrzeug, Aussteigen mit E oder Knopf ----------
  const VEH = { dr: null, bo: null, fk: null, tr: null };
  const drV = () => 10 + 2 * (lvOf(0, 'vd') - 1); // Draisine: Tempo je Stufe
  const drRange = () => { let x1 = -14; for (let i = 0; i < NZ; i++) if (LVL(i) === 0 && S.z[i].u) x1 = Math.max(x1, CX(i) + 11.5); return [-22, x1]; };
  function buildDraisine() {
    if (VEH.dr) return; const m = M.draisine(), sx = S.veh && S.veh.dr ? S.veh.dr.x : -18; m.g.position.set(sx, 0, L.loreZ); LG[0].add(m.g);
    const mk = new T3.Mesh(new T3.PlaneGeometry(1.6, 0.8), new T3.MeshBasicMaterial({ color: 0xffca28, transparent: true, opacity: 0.55 })); mk.rotation.x = -Math.PI / 2; mk.position.set(-18, 0.03, 6.75); LG[0].add(mk);
    VEH.dr = { k: 'dr', m, x: sx, v: 0, mk, t: 0 };
  }
  // Einsteigen: still an der Bahnsteigkante neben der Draisine stehen (gelbe Markierung)
  function buildBorer() {
    if (VEH.bo) return; const sv = S.veh && S.veh.bo, m = M.borer(), x = sv ? sv.x : 9.0, z = sv ? sv.z : 0.9, lv = sv ? sv.lv : 0; m.g.position.set(x, 0, z); LG[lv].add(m.g);
    VEH.bo = { k: 'bo', m, x, z, lv, ang: sv ? sv.ang : 0, v: 0, t: 0, drill: 0, told: '' };
  }
  const boV = () => 5 + 1.2 * (lvOf(0, 'vb') - 1), boT = () => 6 / (1 + 0.35 * (lvOf(0, 'vb') - 1)); // Tempo, Bohrzeit
  const fkV = () => 6 + lvOf(0, 'vs'), fkCap = () => 1 + lvOf(0, 'vs');
  function buildMyFork() {
    if (VEH.fk) return; const m = M.forklift(); m.g.traverse((o) => { if (o.material && o.material.color && o.material.color.getHex() === 0xe0a020) { o.material = o.material.clone(); o.material.color.setHex(0xff6a1a); } });
    const sv = S.veh && S.veh.fk; m.g.position.set(sv ? sv.x : -46, 0, sv ? sv.z : 3.4); LG[0].add(m.g); VEH.fk = { k: 'fk', m, x: sv ? sv.x : -46, z: sv ? sv.z : 3.4, lv: 0, ang: sv ? sv.ang : Math.PI / 2, t: 0, b: 0, load: sv ? sv.load : [] };
  }
  // Einsteigen: neben einem Fahrzeug erscheint der Knopf „Einsteigen“ (oder Taste E)
  const VNAME = { dr: 'Draisine', bo: 'Bohr-Fahrzeug', fk: 'Gabelstapler', tr: 'LKW' };
  function vehBoardStep(dt) {
    VEH.near = null; if (VEH.cool > 0) { VEH.cool -= dt; if (P.walk) VEH.cool = Math.min(VEH.cool, 0.2); }
    const tr = CTR.tr, cand = [];
    const f = VEH.fk; if (f && P.lv === 0) cand.push([Math.hypot(P.x - f.x, P.z - f.z), 1.8, f]);
    if (NEW && CTR.built && tr.st === 'out' && tr.ph === 1 && (tr.wait || 0) < 8 && P.lv === 0) cand.push([Math.hypot(P.x - (CT.lane + 1.5), P.z - (tr.x - 4.6)), 1.6, { k: 'tr', el: 0 }]);
    const b = VEH.bo; if (b && P.lv === b.lv) cand.push([Math.hypot(P.x - b.x, P.z - b.z), 2.0, b]);
    const d = VEH.dr; if (d && P.lv === 0 && P.z > 6.0) cand.push([Math.abs(P.x - d.x), 1.6, d]);
    for (const [dd, r, v] of cand) if (dd < r && (!VEH.near || dd < VEH.near.dd)) VEH.near = { dd, v };
    if (VEH.near && keys.KeyE && !(VEH.cool > 0)) { keys.KeyE = false; board(VEH.near.v); }
    vehUI();
  }
  function vehUI() {
    const bb = $('boardBtn'), show = !P.ride && !!VEH.near && !uiOpen; if (bb) { bb.classList.toggle('hidden', !show); if (show) { const t = 'Einsteigen: ' + VNAME[VEH.near.v.k]; if (bb.textContent !== t) bb.textContent = t; } }
    const rb = $('rideBtn'); if (rb) rb.classList.toggle('hidden', !(COOP && CO.mit) && (!P.ride || P.ride.k === 'tr'));
  }
  function board(v) {
    if (COOP && v && CO.other && CO.other.rv && CO.other.rv.k === v.k) { CO.mit = v.k; VEH.near = null; toast('Du fährst bei ' + CO.other.n + ' mit – Aussteigen mit E oder dem Knopf.'); return; }
    if (!v || P.ride) return; VEH.near = null; P.walk = false; P.ride = v; v.t = 0;
    if (v.k === 'tr') { CTR.tr.wait = 99; toast('LKW: Pfeil hoch = Gas, runter = Bremse. Unter 12 s gibt es einen Eil-Bonus!'); toastT = 4; sfx('truck'); return; }
    toast({ fk: 'Gabelstapler: an Minen-Rampen oder Auftrags-Ablagen anhalten = laden, im Lager oder hinter dem Auftrags-LKW anhalten = abladen.', bo: 'Bohr-Fahrzeug: frei fahren. Vor einem Tor anhalten, dessen Minen-Aufgaben erfüllt sind, dann bohrt es sich durch (20 % billiger).', dr: 'Draisine: links/rechts fahren.' }[v.k] + ' Aussteigen mit E oder dem Knopf.'); toastT = 4.5; sfx('unlock');
  }
  // frei fahren wie die Figur (Grenzen, Tor-Lücken, Hindernisse); Vorderseite = ang (Modell zeigt nach +x bei ang 0)
  function freeDrive(d, dt, mx, mz, top, brd, rad, off = -Math.PI / 2) {
    top *= 1 + 0.25 * pk('turbo');
    const ml = Math.hypot(mx, mz); d.m.st.move = ml > 0.05; if (ml <= 0.05) return;
    const k = Math.min(1, ml), sp = top * k * dt, ux = mx / ml, uz = mz / ml; let nx = d.x + ux * sp, nz = d.z + uz * sp; const z0 = LZ[d.lv], [xa, xb] = xBounds(d.lv);
    nx = Math.max(xa, Math.min(xb, nx)); nz = Math.max(z0 - 9.6, Math.min(z0 + 6.8, nz));
    for (const bd of borders(d.lv)) { const cross = (d.x - bd.x) * (nx - bd.x) <= 0 || Math.abs(nx - bd.x) < brd; if (!cross) continue; const inGap = bd.open && nz > bd.z0 && nz < bd.z1; if (!inGap) nx = d.x < bd.x ? Math.min(nx, bd.x - brd) : Math.max(nx, bd.x + brd); }
    for (const [ox, oz, r] of obstacles(d.lv, nx)) { const dx = nx - ox, dz = nz - oz, dd = Math.hypot(dx, dz), rr = r + rad; if (dd < rr && dd > 0.001) { nx = ox + (dx / dd) * rr; nz = oz + (dz / dd) * rr; } }
    d.x = nx; d.z = nz; d.ang += ((((Math.atan2(ux, uz) + off - d.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * Math.min(1, dt * 6);
  }
  function stepRide(dt, mx, mz) {
    const d = P.ride; if (keys.KeyE) { keys.KeyE = false; return leaveRide(); }
    if (d.k === 'dr') { let [x0, x1] = drRange(); const top = drV(); d.v += ((mx * top) - d.v) * Math.min(1, dt * 2.5);
      d.x = Math.max(Math.min(x0, d.x), Math.min(Math.max(x1, d.x), d.x + d.v * dt)); if ((d.x <= x0 && d.v < 0) || (d.x >= x1 && d.v > 0)) d.v = 0;
      P.x = d.x - 0.35; P.z = L.loreZ; P.ang = d.v < -0.3 ? -Math.PI / 2 : Math.PI / 2; P.walk = false; }
    if (d.k === 'fk') { // eigener Stapler: frei fahren, an Rampen laden, im Lager abladen (Modell zeigt nach +z bei ang 0)
      freeDrive(d, dt, mx, mz, fkV(), 0.6, 0.45, 0); P.x = d.x - Math.sin(d.ang) * 0.35; P.z = d.z - Math.cos(d.ang) * 0.35; P.ang = d.ang; P.walk = false;
      const still = !d.m.st.move; d.t = still ? d.t + dt : 0; if (!still) d.said = ''; if (d.t < 0.8) return; d.t = -0.6;
      const say = (t) => { if (d.said !== t) { d.said = t; toast(t); toastT = 2.6; } };
      const tr = CTR.tr, cur = S.ctr.cur, atTruck = CTR.built && cur && tr.st === 'park' && tr.door > 0.9 && Math.abs(d.x - CT.lane) < 1.8 && d.z > CT.park - 0.5 && d.z < CT.park + 3;
      // 1) am geparkten Auftrags-LKW: einladen, was der Auftrag noch braucht
      if (atTruck && d.load.length) { let n = 0; for (let k = d.load.length - 1; k >= 0 && S.ctr.cur; k--) if (ctrWants(d.load[k])) { ctrLoadCrate(d.load.splice(k, 1)[0]); n++; }
        return say(n ? n + (n > 1 ? ' Kisten' : ' Kiste') + ' in den LKW geladen.' : 'Der Auftrag braucht keine dieser Kisten.'); }
      // 2) im Lagerbereich: einlagern
      if (d.x < -42.3 && LG2.built && d.load.length) { const fs = freeSlots(d.load.length); if (!fs.length) return say('Das Lager ist voll.'); const n = fs.length; d.load.splice(0, n).forEach((c, k) => S.lager.push({ p: c.p, n: c.n, a: c.a || 0, s: fs[k], t: c.t })); sfx('thunk'); return say(n + (n > 1 ? ' Kisten' : ' Kiste') + ' eingelagert.'); }
      if (d.load.length >= fkCap()) return say('Die Gabel ist voll – im Lager oder am Auftrags-LKW abladen.');
      // 3) aufladen: Auftrags-Ablagen der Sortier-Klappen
      const before = d.load.length;
      if (CTR.built) for (let k = 0; k < 2; k++) { const [rx, rz] = k ? CT.r2 : CT.r1; if (Math.hypot(d.x - rx, d.z - rz) < 2.4) while (d.load.length < fkCap() && CTR.rack[k].length) d.load.push(CTR.rack[k].pop()); }
      // … oder Rampen der Minen
      if (d.load.length === before) for (let i = 0; i < 5; i++) { const r = R[i], zs = S.z[i]; if (!zs.u || !r.built || LVL(i) !== d.lv) continue; const [sx, sz] = dockSpot(i); if (Math.hypot(d.x - sx, d.z - sz) > 2.2) continue;
        while (d.load.length < fkCap() && r.dq.length) d.load.push(r.dq.shift());
        while (d.load.length < fkCap() && dockTotal(zs) > 0) { let bp = null; for (const p2 in zs.dk) if (zs.dk[p2] > 0 && (!bp || zs.dk[p2] > zs.dk[bp])) bp = p2; const n = Math.min(80, zs.dk[bp]); zs.dk[bp] -= n; if (zs.dk[bp] <= 0) delete zs.dk[bp]; d.load.push({ n, p: +bp.slice(1), a: 0, t: bp[0] === 'b' ? 1 : bp[0] === 'q' ? 2 : 0 }); } break; }
      const got = d.load.length - before; if (got) { sfx('thunk'); return say(got + (got > 1 ? ' Kisten' : ' Kiste') + ' geladen – ab ins Lager oder zum Auftrags-LKW!'); }
      if (!d.load.length) say('Hier gibt es nichts zu laden – Kisten gibt es an den Minen-Rampen und den Auftrags-Ablagen.');
    }
    if (d.k === 'tr') { // Auftrags-LKW selbst ausliefern: nur die Spur entlang, hoch = Gas Richtung Tunnel
      const tr = CTR.tr; d.el += dt; CLIPT.constant = 30; tr.v = Math.max(0, Math.min(9, tr.v + (mz < -0.2 ? 5 : mz > 0.2 ? -9 : -1.5) * dt)); tr.x -= tr.v * dt; CTR.gateT = 1;
      P.x = CT.lane + 0.4; P.z = tr.x - 4.6; P.ang = Math.PI; P.walk = false;
      if (tr.x < CT.tx - 7 && !d.done) { d.done = true; d.bon = Math.round((CTR.lastPay || 0) * 0.3 * Math.max(0, 1 - d.el / 12)); }
      if (d.done) { tr.v = Math.max(tr.v, 4); d.tun = (d.tun || 0) + dt; if (d.tun < 0.6) return; } // der LKW verschwindet im Tunnel, die Figur bleibt kurz unsichtbar
      if (d.done) { CLIPT.constant = -CT.tx; const bon = d.bon; tr.st = 'none'; tr.v = 0; tr.ld = []; P.ride = null; P.x = CT.lane; P.z = CT.park + 1.2; P.hideT = 0.5;
        if (bon > 0) { sendMail('ctr', bon); sold(bon, false); toast('Selbst ausgeliefert in ' + d.el.toFixed(1) + ' s – Schnelle Lieferung +' + fmt(bon) + '!'); } else toast('Ausgeliefert – für einen Bonus schneller fahren (unter 12 s).'); toastT = 4.5; }
      return;
    }
    if (d.k === 'bo') { // frei fahren wie die Figur (gleiche Grenzen und Hindernisse), dreht sich in Fahrtrichtung
      freeDrive(d, dt, mx, mz, boV(), 1.1, 0.6);
      P.x = d.x - Math.cos(d.ang) * 0.5; P.z = d.z + Math.sin(d.ang) * 0.5; P.ang = d.ang + Math.PI / 2; P.walk = false;
      // vor einem Tor: bohren
      const i = zoneAt(d.lv, d.x); let at = null; if (i >= 0) { const sl = slot(i, 'gate'), [gx, gz] = W(i, ...L.gate); if (sl && !lvOf(i, 'gate') && Math.abs(d.x - gx) < 2.2 && Math.abs(d.z - gz) < 2.2) at = { i, sl }; }
      d.m.st.work = false;
      if (!at) { d.drill = Math.max(0, d.drill - dt); d.told = ''; }
      else { const cost = Math.round(slotCost(at.i, at.sl, 1) * 0.8), why = !mTaskOk(at.i) ? 'Erst die Minen-Aufgaben dieser Mine schaffen.' : S.money < cost ? 'Zum Bohren fehlen ' + fmt(cost - S.money) + '.' : '';
        if (why) { if (d.told !== why) { d.told = why; toast(why); toastT = 3; } }
        else { d.m.st.work = true; d.drill += dt / boT(); const hx = d.x + Math.cos(d.ang) * 1.6, hz = d.z - Math.sin(d.ang) * 1.6; if (Math.random() < dt * 20) { spark(hx, 0.8, hz, 2); dust(hx, 0.6, hz, 1, 0x8a7a6a); }
          if (d.drill >= 1) { d.drill = 0; S.money -= cost; buy(at.i, at.sl); sfx('crash'); toast('Durchgebohrt! ' + fmt(cost) + ' bezahlt (20 % gespart).'); toastT = 4; } } }
    }
  }
  function leaveRide() { const d = P.ride; if (!d) return; if (d.k === 'tr') return; VEH.cool = 2.5; if (d.k === 'fk') { P.x = d.x + 1.2; P.z = d.z; d.m.st.move = false; } P.ride = null; d.v = 0; if (d.k === 'dr') { P.x = d.x; P.z = 6.6; } if (d.k === 'bo') { P.x = d.x; P.z = d.z + 1.5; d.m.st.move = false; d.m.st.work = false; d.drill = 0; } P.walk = false; sfx('drop'); }
  // Fortschrittsbalken über dem Bohr-Fahrzeug (als kleine Instanz-Leiste aus Kisten-Etiketten)
  function drawBar3d(x, z, f) { for (let k = 0; k < 10; k++) items.add('clbl', x - 0.9 + k * 0.2, 2.3, z, 0, 0.55, k < Math.round(f * 10) ? 0xffca28 : 0x444444); }
  function renderVeh(dt, now) {
    const d = VEH.dr; if (d && P.lv === 0) { d.m.g.position.x = d.x; d.mk.position.x = d.x; d.mk.visible = !P.ride; d.m.st.v = d.v; d.m.st.work = Math.abs(d.v) > 0.2; if (Math.abs(d.x - camT.x) < 40) TM.animate(d.m, dt, now); }
    const fk = VEH.fk; if (fk && P.lv === 0) { fk.m.g.position.set(fk.x, 0, fk.z); fk.m.g.rotation.y = fk.ang; fk.m.st.work = !!fk.m.st.move; fk.fork = (fk.fork || 0) + ((fk.load.length ? 0.35 : 0) - (fk.fork || 0)) * Math.min(1, dt * 6); if (fk.m.p.fork) fk.m.p.fork.position.y = 0.12 + fk.fork;
      if (Math.abs(fk.x - camT.x) < 40) TM.animate(fk.m, dt, now); const a = fk.ang, fx = fk.x + Math.sin(a) * 0.85, fz = fk.z + Math.cos(a) * 0.85; fk.load.forEach((c, k) => drawCrate(c, fx, 0.12 + fk.fork + 0.3 + k * 0.38, fz, 0.78, a)); }
    { const tr = CTR.tr, show = NEW && CTR.built && tr.st === 'out' && tr.ph === 1 && (tr.wait || 0) < 8 && !P.ride; if (show) for (let k = 0; k < 4; k++) items.add('clbl', CT.lane + 1.5 + (k % 2 - 0.5) * 0.4, 0.06, tr.x - 4.6 + (k > 1 ? 0.2 : -0.2), 0, 1.2, 0xffca28); }
    const bo = VEH.bo; if (bo && P.lv === bo.lv) { bo.m.g.position.set(bo.x, 0, bo.z); bo.m.g.rotation.y = bo.ang; if (Math.abs(bo.x - camT.x) < 40) TM.animate(bo.m, dt, now); }
    if (bo && P.ride === bo && bo.drill > 0) { const hx = bo.x, hz = bo.z; drawBar3d(hx, hz, bo.drill); }
    if (CTR.tunCap) { const inT = P.ride && P.ride.k === 'tr' && CTR.tr.x < CT.tx + 3.5; CTR.tunA = Math.max(0, Math.min(1, (CTR.tunA ?? 1) + (inT ? -dt * 3 : dt * 2))); CTR.tunCap.visible = CTR.tunA > 0.05; CTR.tunCap.scale.y = 0.15 + 0.85 * CTR.tunA; }
    const b = $('rideBtn'); if (b) b.classList.toggle('hidden', !P.ride);
  }

  // ---------- 3.3 Großer Schacht (Dev): ein Schacht durch alle Tiefen-Ebenen ----------
  // Je Ebene: Sammelband vorn (z +8) von allen Fabrikstraßen nach links → Kisten-Aufzug → Riesen-Wendelrutsche hinab ins Schachtloch → verkauft
  const DH = {}, DHX = 107.5, DHZ = 5.2, DHR = 1.9, DHY0 = 4.6, DHY1 = -1.6, DHT = 2.5, DHEND = 108.5, DHV = 2.2;
  function buildDeepHub(lv) {
    if (DH[lv]) return; const z0 = LZ[lv], g = LG[lv], cz = z0 + DHZ;
    // Schachtloch: dunkle Scheibe mit Verlauf, Warnring, Felskranz
    const ht = labelTex(256, 256, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, '#000'); gr.addColorStop(0.75, '#050404'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    add(g, TM.geo('dhHole', () => new T3.CircleGeometry(2.7, 32)), new T3.MeshBasicMaterial({ map: ht.tex, transparent: true, depthWrite: false }), DHX, 0.015, cz, -Math.PI / 2);
    add(g, TM.geo('dhRing', () => new T3.RingGeometry(2.45, 2.7, 40)), TM.warnM(), DHX, 0.02, cz, -Math.PI / 2);
    let seed = 91 + lv; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280), it = [], RC = (themeOf(lv) || { rc: [0x3a332d, 0x433a32, 0x4a4038, 0x362f2a] }).rc;
    for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2, r = 2.95 + rnd() * 0.3; if (Math.abs(Math.sin(a) - 1) < 0.25) continue; it.push(['r', DHX + Math.cos(a) * r, 0.2, cz + Math.sin(a) * r, 0.45 + rnd() * 0.3, 0.5 + rnd() * 0.4, 0.45 + rnd() * 0.3, rnd() * 6, RC[k % 4]]); }
    g.add(mergeRocks(it, rnd));
    // Riesen-Wendelrutsche (Einlauf vorn, Richtung Band), Kisten-Aufzug am Bandende, Sammelband
    const sp = M.spiral(DHY0, DHY1, DHR, DHT); sp.g.position.set(DHX, 0, cz); sp.g.rotation.y = Math.PI; g.add(sp.g);
    const lift = M.crateLift(DHY0 - 0.2); lift.g.position.set(DHX, 0, z0 + L.hbZ); g.add(lift.g);
    const bm = M.belt(lv === 1 ? 3.1 : 195 - DHEND, true); bm.position.set(DHEND, 0, z0 + L.hbZ); g.add(bm);
    TM.signPost('Großer Schacht', 'box', DHX - 3.3, cz - 2.2, g);
    DH[lv] = { belt: [], up: [], sp: [], lift };
  }
  const dhFree = (lv, x) => DH[lv] && DH[lv].belt.every((q) => Math.abs(q.x - x) > 0.8);
  function stepDeepHubs(dt, f) {
    for (const lv in DH) { const H = DH[lv], v = DHV * f * dt;
      H.belt.sort((a, b) => a.x - b.x); for (let k = 0; k < H.belt.length; k++) { const q = H.belt[k], lim = k ? H.belt[k - 1].x + 0.8 : DHEND; q.x = Math.max(lim, q.x - v); }
      if (H.belt.length && H.belt[0].x <= DHEND + 1e-6 && (!H.up.length || H.up[H.up.length - 1].y > 1.15)) { H.up.push({ c: H.belt.shift().c, y: 0.5 }); }
      for (let k = 0; k < H.up.length; k++) { const q = H.up[k], lim = k ? H.up[k - 1].y - 0.65 : DHY0; q.y = Math.min(lim, q.y + 3.2 * f * dt); }
      if (H.up.length && H.up[0].y >= DHY0 - 1e-6 && (!H.sp.length || H.sp[H.sp.length - 1].t > 0.045)) H.sp.push({ c: H.up.shift().c, t: 0 });
      for (let k = H.sp.length - 1; k >= 0; k--) { const q = H.sp[k]; q.t += dt * f / 4; if (q.t >= 1) { H.sp.splice(k, 1); deepSell(q.c, +lv); } }
      H.lift.st.work = H.up.length > 0; }
  }
  function deepSell(c, lv) {
    const val = crateVal(c); sold(val, true); S.money += val; cntAdd('crates'); cntAdd('cr' + c.p); cntAdd('v' + c.p, val); S.z[c.p].sold = (S.z[c.p].sold || 0) + c.n;
    if (P.lv === lv) { addFloat('+' + fmt(val), DHX, 1.2, LZ[lv] + DHZ, '#ffe082'); sfxAt('thunk', DHX, LZ[lv] + DHZ, 0.4); }
  }
  function renderDeepHubs(dt, now) {
    const H = DH[P.lv]; if (!H) return; const z0 = LZ[P.lv], cz = z0 + DHZ;
    for (const q of H.belt) drawCrate(q.c, q.x, 0.62, z0 + L.hbZ, 0.8);
    for (const q of H.up) drawCrate(q.c, DHX, q.y + 0.25, z0 + L.hbZ, 0.8);
    for (const q of H.sp) { const a = q.t * DHT * Math.PI * 2, y = DHY0 + (DHY1 - DHY0) * q.t + 0.32; if (y < 0.1) continue; drawCrate(q.c, DHX - Math.sin(a) * DHR, y, cz + Math.cos(a) * DHR, 0.7, -a); }
    TM.animate(H.lift, dt, now);
  }
  function stepLager(dt) {
    const l = lvOf(0, 'lager'); if (!l || !LG2.m) return;
    stepMkt(dt);
    // LAGERN: nichts verkaufen (außer im Goldrausch), Stapler holen aktiv Kisten · VERKAUFEN: Lager wird zügig zum Börsenkurs geleert
    const gold = evOn('gold'), hold = !S.lgSell && !gold;
    const iv = Math.min(1.4 / (1 + 0.25 * (l - 1)), 28 / lagerCap()); LG2.sellT = Math.min(LG2.sellT + dt, iv * 4); if (hold || !S.lager.length) LG2.sellT = 0; while (S.lager.length && LG2.sellT > iv) { LG2.sellT -= iv; sellCrate(S.lager.shift(), 'lager'); }
    const sp = (3.6 + 0.4 * l) * dt, cap = l >= 3 ? 2 : 1, capC = [1, 2, 2, 3, 3][l - 1], busy = (k, i) => LG2.fl.some((f) => f.job && f.job.k === k && f.job.i === i);
    for (const f of LG2.fl) {
      if (f.ph === 'idle') {
        f.t -= dt; if (f.t > 0) continue; f.t = 0.5; let best = null, bd = 1e9;
        for (let i = 0; i < 5; i++) { const r = R[i], zs = S.z[i]; if (!zs.u || !r.built) continue;
          const cand = [], jam = r.dq.length >= 3; if (hbActive(i) && (jam || (hold && (r.dq.length || dockTotal(zs) > 0))) && !busy('dock', i) && freeSlots(capC).length === capC) cand.push(['dock', dockSpot(i), !jam]);
          if (zs.outA + zs.outP >= palCap() * 0.6 && !busy('pal', i)) cand.push(['pal', palSpot(i)]);
          for (const [k, at, hj] of cand) { const d = Math.abs(at[0] - f.x); if (d < bd) { bd = d; best = { k, i, at, hold: !!hj }; } } }
        const inAisle = reg(f.x) === 0 && f.z < ALANE - 0.5;
        if (best) { f.job = best; if (best.k === 'dock') f.slots = freeSlots(capC); f.path = inAisle ? fromSlot(f, best.at) : route([f.x, f.z], best.at); f.ph = 'go'; }
        else if (Math.hypot(f.x - f.home[0], f.z - f.home[1]) > 0.1) { f.path = inAisle ? fromSlot(f, f.home) : route([f.x, f.z], f.home); f.ph = 'home'; }
        continue;
      }
      if (f.ph === 'go' || f.ph === 'home' || f.ph === 'back' || f.ph === 'deliver') {
        const tg = f.path[0]; if (!tg) { f.ph = f.ph === 'go' ? 'load' : f.ph === 'home' ? 'idle' : 'unload'; f.t = 0; if (f.ph === 'unload' && f.load && f.load.cr) f.ang = Math.PI; continue; }
        const dx = tg[0] - f.x, dz = tg[1] - f.z, d = Math.hypot(dx, dz);
        if (d <= sp) { f.x = tg[0]; f.z = tg[1]; f.path.shift(); } else { f.x += (dx / d) * sp; f.z += (dz / d) * sp; f.ang = Math.atan2(dx, dz); }
        continue;
      }
      f.t += dt;
      // beim Hamstern hält die Rampe ihre Kisten für den Stapler fest (höchstens 7 s)
      if (f.ph === 'load' && f.job.k === 'dock' && f.job.hold) { const r = R[f.job.i]; r.fkHold = true; if (f.t <= 7 && r.dq.length < f.slots.length) continue; }
      if (f.ph === 'load' && f.t > 1.1) { const j = f.job, r = R[j.i], zs = S.z[j.i]; r.fkHold = false;
        if (j.k === 'dock') { const cr = []; while (cr.length < f.slots.length && r.dq.length) cr.push(r.dq.shift()); f.slots = f.slots.slice(0, cr.length); f.load = cr.length ? { cr } : null; if (f.load) { f.path = toSlot([f.x, f.z], f.slots[0]); f.ph = 'deliver'; } }
        else { const n = Math.min(30 * cap, zs.outA + zs.outP), na = Math.min(n, zs.outA); zs.outA -= na; zs.outP -= n - na; f.load = n > 0 ? { p: 'p' + j.i, n, a: na } : null; if (f.load) { f.path = route([f.x, f.z], dockSpot(j.i)); f.ph = 'back'; } }
        if (f.load) sfxAt('thunk', f.x, f.z, 0.5); else { f.job = null; f.slots = null; f.ph = 'idle'; } }
      else if (f.ph === 'unload' && f.t > 1.4) { const ld = f.load, j = f.job;
        if (ld && ld.cr) ld.cr.forEach((c, k) => S.lager.push({ p: c.p, n: c.n, a: c.a, s: f.slots[k] })); else if (ld) { const zs = S.z[j.i]; zs.dk[ld.p] = (zs.dk[ld.p] || 0) + ld.n; zs.dkA += ld.a; }
        f.load = null; f.job = null; f.slots = null; f.ph = 'idle'; f.t = 0; sfxAt('thunk', f.x, f.z, 0.5); }
    }
  }
  function renderLager(dt, now) {
    if (P.lv !== 0) return;
    if (LG2.sw && camT.x < -30) { LG2.brdT = (LG2.brdT || 0) + dt; if (LG2.brdT > 0.5) { LG2.brdT = 0; drawLgBoard(); } LG2.swM.color.setHex(evOn('gold') ? 0xffd23a : S.lgSell ? 0x4caf50 : 0xd88a2a); }
    if (LG2.m && camT.x < -30) { let n = 0; for (const c of S.lager) { if (n++ >= 160) break; const q = TM.LAGERSLOTS[c.s]; if (q) drawCrate(c, LG2.x + q[0], q[1], LG2.z + q[2], 0.72); } }
    for (const f of LG2.fl) { const m = f.m, mv = f.ph === 'go' || f.ph === 'home' || f.ph === 'back' || f.ph === 'deliver'; m.g.position.set(f.x, 0, f.z); m.g.rotation.y += ((((f.ang - m.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 8));
      const top = f.ph === 'unload' && f.slots ? TM.LAGERSLOTS[f.slots[0]][1] - 0.36 : 0.6, lift = f.ph === 'load' || f.ph === 'unload' ? Math.sin(Math.min(1, f.t / (f.ph === 'unload' ? 1.4 : 1.1)) * Math.PI) * top : f.load ? 0.25 : 0;
      f.fork += (lift - f.fork) * Math.min(1, dt * 6); m.p.fork.position.y = 0.12 + Math.min(1.55, f.fork);
      m.st.work = mv; if (Math.abs(f.x - camT.x) > 34) continue; TM.animate(m, dt, now);
      const a = m.g.rotation.y, fx = f.x + Math.sin(a) * 0.85, fz = f.z + Math.cos(a) * 0.85, fy = 0.12 + Math.min(1.55, f.fork) + 0.06;
      if (f.load && f.load.cr) f.load.cr.forEach((c, k) => drawCrate(c, fx, fy + 0.2 + k * 0.38, fz, 0.78, a));
      else if (f.load) for (let q = 0; q < Math.min(9, Math.ceil(f.load.n / 4)); q++) items.add(f.load.p, fx + ((q % 3) - 1) * 0.2, fy + 0.08 + Math.floor(q / 3) * 0.14, fz + (((q / 3) | 0) % 2 ? 0.12 : -0.12), a); }
  }

  // ---------- Zufällige Ereignisse: Einsturz am Band, Grubengas, Investor-Besuch, Goldrausch ----------
  // Etwa alle 5–8 Spielminuten (nur im Spiel, nicht offline, nie zwei gleichzeitig); die starken (Investor, Goldrausch) kommen seltener.
  const EVW = [['cave', 35], ['gas', 35], ['inv', 18], ['gold', 12]], EVDUR = { cave: 180, gas: 150, inv: 60, gold: 45 };
  const EV = { next: 330 + Math.random() * 150, gap: 0, cur: null };
  const evOn = (k) => EV.cur && EV.cur.k === k && !EV.cur.done;
  const gasF = (i) => (evOn('gas') && EV.cur.i === i ? 0.4 : 1);
  const goldM = () => (evOn('gold') ? 2 : 1);
  const pickW = (list, w) => { let tot = 0; for (const x of list) tot += w(x); let r = Math.random() * tot; for (const x of list) if ((r -= w(x)) <= 0) return x; return list[list.length - 1]; };
  const evMines = (test) => { const out = []; for (let i = 0; i < NZ; i++) if (S.z[i].u && R[i].built && test(i)) out.push(i); return out; };
  const evOk = { cave: () => evMines((i) => hbActive(i) || lvOf(i, 'eb') > 0).length > 0, gas: () => evMines((i) => Object.keys(R[i].mach).length >= 3).length > 0, inv: () => S.life > 500, gold: () => S.life > 500 };
  const invPay = () => Math.max(300, S.rate * 300);
  // freier Platz in der Nähe des Spielers (für den Investor)
  function invSpot() {
    const [xa, xb] = xBounds(P.lv), z0 = LZ[P.lv], bs = borders(P.lv).map((b) => b.x);
    for (const [dx, dz] of [[3.5, 1.5], [-3.5, 1.5], [3.5, -1.5], [-3.5, -1.5], [0, 3], [0, -3], [5, 0], [-5, 0]]) {
      const x = P.x + dx, z = P.z + dz; if (x < xa + 0.5 || x > xb - 0.5 || z < z0 - 9.8 || z > z0 + 6.8 || bs.some((bx) => Math.abs(bx - x) < 1.2)) continue;
      if (obstacles(P.lv, x).every(([ox, oz, r]) => Math.hypot(ox - x, oz - z) > r + 0.6)) return [x, z];
    }
    return null;
  }
  function evStart(k) {
    const sameLv = (i) => (LVL(i) === P.lv ? 3 : 1); let e = null;
    if (k === 'cave') {
      const ms = evMines((i) => hbActive(i) || lvOf(i, 'eb') > 0); if (!ms.length) return false;
      const i = pickW(ms, sameLv), hb = hbActive(i), x = hb ? CX(i) - 12 : CX(i) + L.beltX0 + 5, z = CZ(i) + (hb ? L.hbZ : L.beltZ);
      e = { k, i, hb, x, z, lv: LVL(i), fx: { x, z, r: 0.6, broken: true, fix: 0, rubble: true, side: hb ? -1 : 1 } };
      e.m = M.rubble(); e.m.g.position.set(x, 0.44, z); e.m.g.rotation.y = Math.random() * 6; LG[e.lv].add(e.m.g);
      if (e.lv === P.lv) { for (let q = 0; q < 14; q++) dust(x + rr(1.2), 0.8 + Math.random(), z + rr(0.8), 1, 0x8a7a6a); sfxAt('crash', x, z, 3); }
      toast('Einsturz! Geröll blockiert das ' + (hb ? 'Hauptband' : 'Erzband') + ' der ' + ZN[i].name + '-Mine.');
    } else if (k === 'gas') {
      const ms = evMines((i) => Object.keys(R[i].mach).length >= 3); if (!ms.length) return false;
      const i = pickW(ms, sameLv), [x, z] = W(i, 7.0, 1.2); // freier Platz rechts (Fabrikstraße und Packstation liegen weiter links)
      e = { k, i, x, z, lv: LVL(i), fix: 0 }; e.m = M.vent(); e.m.g.position.set(x, 0, z); LG[e.lv].add(e.m.g);
      toast('Grubengas in der ' + ZN[i].name + '-Mine! Die Maschinen laufen nur noch langsam – stell dich auf den Lüfter-Schacht.'); sfx('gas');
    } else if (k === 'inv') {
      const sp = invSpot(); if (!sp) return false;
      e = { k, x: sp[0], z: sp[1], lv: P.lv, pay: invPay(), paid: false }; e.m = M.investor(); e.m.g.position.set(sp[0], 0, sp[1]); LG[e.lv].add(e.m.g);
      for (let q = 0; q < 10; q++) dust(sp[0] + rr(0.8), 0.3 + Math.random() * 0.8, sp[1] + rr(0.8), 1, 0xd8d0c0); spark(sp[0], 1.6, sp[1], 8, 0xffe082);
      toast('Ein Investor ist zu Besuch – geh zu ihm!'); sfx('fanfare');
    } else { e = { k }; toast('Goldrausch! 45 Sekunden lang sind alle Verkaufspreise doppelt so hoch.' + (S.lager.length && !S.lgSell ? ' Das Lager verkauft jetzt seine ' + S.lager.length + ' Kisten!' : '')); sfx('fanfare'); }
    e.t = 0; e.dur = EVDUR[k]; e.done = false; EV.cur = e; toastT = 4.5; return true;
  }
  // how: true = gelöst (Spieler, Roboter, Lüfter), false = Zeit abgelaufen
  function evEnd(how, msg) {
    const e = EV.cur; if (!e || e.done) return; e.done = true; if (how) cntAdd('ev'); e.out = { cave: 0.5, gas: 2.5, inv: 2.6, gold: 0 }[e.k];
    if (e.fx) e.fx.broken = false;
    if (e.k === 'cave') { if (e.lv === P.lv) { for (let q = 0; q < 12; q++) dust(e.x + rr(1), 0.6, e.z + rr(0.6), 1, 0x8a7a6a); sfxAt('clank', e.x, e.z, 1.2); } msg = msg || (how ? 'Geröll weggeräumt – das Band läuft wieder.' : 'Das Geröll ist von selbst abgerutscht – das Band läuft wieder.'); }
    else if (e.k === 'gas') msg = msg || (how ? 'Der Lüfter saugt das Gas ab – alles läuft wieder normal.' : 'Das Grubengas hat sich verzogen.');
    else if (e.k === 'inv') { msg = msg || 'Der Investor ist wieder gegangen.'; e.away = Math.atan2(e.x - P.x, e.z - P.z); }
    else msg = 'Der Goldrausch ist vorbei.';
    toast(msg);
  }
  function evDrop() { const e = EV.cur; if (!e) return; if (e.fx) e.fx.broken = false; if (e.m) e.m.g.parent.remove(e.m.g); EV.cur = null; EV.gap = 45; }
  function stepEvents(dt) {
    const e = EV.cur; EV.next -= dt; EV.gap -= dt; // der Abstand zählt von Start zu Start
    if (e) {
      e.t += dt;
      if (e.done) {
        e.out -= dt;
        if (e.k === 'inv' && e.m) { e.x += Math.sin(e.away) * 2.4 * dt; e.z += Math.cos(e.away) * 2.4 * dt; e.m.g.position.set(e.x, 0, e.z); e.m.g.rotation.y = e.away; }
        if (e.out <= 0) evDrop(); return;
      }
      if (e.t >= e.dur) return evEnd(false);
      const near = (r) => P.lv === e.lv && Math.hypot(P.x - e.x, P.z - e.z) < r;
      if (e.k === 'cave' && near(1.75)) { // Geröll wegräumen: daneben stehen (der Roboter der Mine hilft mit)
        e.fx.fix += dt / 2.5; P.work = true; if (!P.walk) P.ang = Math.atan2(e.x - P.x, e.z - P.z); if (Math.random() < dt * 6) dust(e.x + rr(0.8), 0.7, e.z + rr(0.5), 1, 0x8a7a6a);
      }
      if (e.k === 'cave' && e.fx.fix >= 1) evEnd(true);
      if (e.k === 'gas') { const on = P.lv === e.lv && Math.abs(P.x - e.x) < 0.85 && Math.abs(P.z - e.z) < 0.85; e.fix = on ? e.fix + dt / 2 : Math.max(0, e.fix - dt * 0.5); if (e.fix >= 1) evEnd(true); }
      if (e.k === 'inv' && near(1.8) && !e.paid) {
        e.paid = true; earn(e.pay, e.x, e.z, P); sold(e.pay, false); sfx('unlock');
        evEnd(true, 'Der Investor ist begeistert und zahlt dir ' + fmt(e.pay) + ' – fünf Minuten Einnahmen auf einmal!');
      }
      return;
    }
    // Planer
    if (EV.next > 0 || EV.gap > 0 || uiOpen || LIFT.ride || S.tut < 9) return;
    let n = 0; for (const z of S.z) for (const k in z.lv) if (z.lv[k] > 0 && k !== 'o1') n++; if (n < 5) { EV.next = 30; return; }
    const opts = EVW.filter(([k]) => evOk[k]()); if (!opts.length) { EV.next = 60; return; }
    EV.next = evStart(pickW(opts, (o) => (o[0] === 'gold' && LG2.built ? 24 : o[1]))[0]) ? 300 + Math.random() * 180 : 20;
  }
  // Ziel für den Hinweis-Pfeil
  function evTarget() {
    const e = EV.cur; if (!e || e.done || e.k === 'gold' || e.lv !== P.lv) return null;
    return e.k === 'cave' ? [e.x, e.z + e.fx.side * 1.2] : [e.x, e.z];
  }
  // Banner unten mit Icon, Text und Restzeit
  let evKey = '';
  function evBanner() {
    const e = EV.cur, el = $('evBan'); if (!e || e.done) { if (evKey) { el.classList.add('hidden'); evKey = ''; } return; }
    const left = e.dur - e.t, nm = e.i != null ? 'der ' + ZN[e.i].name + '-Mine' : '';
    const T = e.k === 'cave' ? ['rubble', '#ff8a50', 'Einsturz in ' + nm + '!', (e.hb ? 'Geröll blockiert das Hauptband' : 'Geröll blockiert das Erzband') + ' – stell dich daneben und räum es weg' + (R[e.i].robot ? ' (oder der Roboter kommt)' : '') + '. Sonst räumt es sich in ' + fmtT(left) + ' selbst.']
      : e.k === 'gas' ? ['gas', '#9ccc65', 'Grubengas in ' + nm + '!', 'Die Maschinen dort laufen nur mit 40 %. Stell dich auf den Lüfter-Schacht – sonst verzieht es sich in ' + fmtT(left) + '.']
      : e.k === 'inv' ? ['investor', '#ffd54f', 'Ein Investor ist da!', 'Geh zu ihm: Er zahlt dir ' + fmt(e.pay) + ' (fünf Minuten Einnahmen). Er wartet noch ' + fmtT(left) + '.']
      : ['gold', '#ffc400', 'Goldrausch!', 'Alle Verkaufspreise ×2 – noch ' + fmtT(left) + '.'];
    if (evKey !== e.k) { evKey = e.k; el.style.setProperty('--evc', T[1]); $('evIco').innerHTML = svgI(T[0], 2.2); $('evT').textContent = T[2]; el.classList.remove('hidden'); }
    $('evS').textContent = T[3]; $('evBar').style.width = (Math.max(0, left / e.dur) * 100).toFixed(1) + '%';
  }

  // ---------- Forschungslabor: dauerhafte Boni, kostet Geld und Zeit (läuft auch offline weiter) ----------
  // Knoten: [id, Name, Tier, Vorgänger, Icon]; je Knoten 3 Stufen, immer nur ein Projekt gleichzeitig, bleibt beim Börsengang
  const RB = [
    { name: 'Bergbau', col: '#e0782a', ang: -90, nodes: [['b_drill', 'Abbau-Tempo', 1, null, 'drill'], ['b_hop', 'Große Bunker', 2, 'b_drill', 'box'], ['b_arm', 'Greifarm-Tempo', 2, 'b_drill', 'arm'], ['b_grip', 'Greifer-Last', 3, 'b_arm', 'arm'], ['b_pick', 'Spitzhacke', 3, 'b_hop', 'pick']] },
    { name: 'Verarbeitung', col: '#e53935', ang: -18, nodes: [['v_oven', 'Ofen-Tempo', 1, null, 'factory'], ['v_pal', 'Größere Paletten', 2, 'v_oven', 'box'], ['v_kw', 'Turbinen', 2, 'v_oven', 'plant'], ['v_coal', 'Sparkessel', 3, 'v_kw', 'plant']] },
    { name: 'Logistik', col: '#1e88e5', ang: 54, nodes: [['l_eb', 'Erzband', 1, null, 'belt'], ['l_bag', 'Rucksack', 2, 'l_eb', 'bag'], ['l_hb', 'Hauptband', 2, 'l_eb', 'belt'], ['l_lore', 'Lorenzug', 3, 'l_hb', 'train'], ['l_rp', 'Rohrpost-Druck', 3, 'l_hb', 'tube']] },
    { name: 'Wirtschaft', col: '#f9a825', ang: 126, nodes: [['w_price', 'Marktanalyse', 1, null, 'tag'], ['w_cost', 'Einkauf', 2, 'w_price', 'cash'], ['w_off', 'Nachtschicht-Plan', 2, 'w_price', 'moon'], ['w_gate', 'Tunnelbau', 3, 'w_cost', 'unlock'], ['w_akt', 'Börsenwissen', 4, 'w_gate', 'chart']] },
    { name: 'Wartung', col: '#43a047', ang: 198, nodes: [['t_mtbf', 'Robuste Bauweise', 1, null, 'wrench'], ['t_rb', 'Roboter-Software', 2, 't_mtbf', 'robot'], ['t_fix', 'Werkzeugkiste', 2, 't_mtbf', 'wrench'], ['t_gen', 'Notstrom', 3, 't_rb', 'bolt']] },
  ];
  const RN = {}; RB.forEach((br, bi) => br.nodes.forEach(([id, name, tier, par, icon]) => (RN[id] = { id, name, tier, par, icon, bi })));
  const RMAX = 3, RCOST = [0, 1.5e4, 5e5, 1.5e7, 5e8], RDUR = [0, 120, 360, 1200, 3600];
  const RDESC = {
    b_drill: (r) => `Abbau-Maschinen +${6 * r} % schneller`, b_hop: (r) => `Bunker fassen +${5 * r} Erz`, b_arm: (r) => `Greifarme +${6 * r} % schneller`, b_grip: (r) => `Greifarme tragen +${10 * r} % mehr`, b_pick: (r) => `Abbauen von Hand +${10 * r} % schneller`,
    v_oven: (r) => `Öfen +${6 * r} % schneller`, v_pal: (r) => `Paletten fassen +${50 * r} Waren`, v_kw: (r) => `Kraftwerk +${10 * r} % Leistung`, v_coal: (r) => `Kraftwerk braucht ${8 * r} % weniger Kohle`,
    l_eb: (r) => `Erzbänder +${10 * r} % schneller`, l_bag: (r) => `Rucksack +${4 * r} Teile`, l_hb: (r) => `Haupt- und Hochband +${6 * r} % schneller`, l_lore: (r) => `Lorenzug +${15 * r} % schneller`, l_rp: (r) => `Rohrpost +${25 * r} % schneller`,
    w_price: (r) => `Verkaufspreis +${5 * r} %`, w_cost: (r) => `Maschinen ${5 * r} % billiger`, w_off: (r) => `Offline-Einnahmen ${50 + 5 * r} % statt 50 %`, w_gate: (r) => `Tore und Aufzug ${8 * r} % billiger`, w_akt: (r) => `Aktien-Bonus +${10 * r} % stärker`,
    t_mtbf: (r) => `Pannen ${15 * r} % seltener`, t_rb: (r) => `Wartungs-Roboter +${15 * r} % schneller`, t_fix: (r) => `Reparieren von Hand ${20 * r} % schneller`, t_gen: (r) => `Notstrom +${10 * r} kW`,
  };
  const rs = (id) => Math.max(0, Math.min(RMAX, (S.res && S.res.r && S.res.r[id]) | 0));
  const rOk = (id) => { const n = RN[id]; return !n.par || rs(n.par) > 0; };
  const labLv = () => lvOf(0, 'lab'), labSpeed = () => 1 + 0.25 * Math.max(0, labLv() - 1);
  const rCost = (id, rk) => Math.round(RCOST[RN[id].tier] * Math.pow(3, rk - 1));
  const rDur = (id, rk) => (RDUR[RN[id].tier] * Math.pow(2, rk - 1)) / labSpeed();
  const fmtT = (s) => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? h + ' h ' + String(m).padStart(2, '0') + ' min' : m + ':' + String(x).padStart(2, '0'); };
  const rDone = () => { let n = 0; for (const id in RN) n += rs(id); return n; };
  function rStart(id) {
    if (COOP && CO.role === 'guest' && CO.mode) coopSend({ k: 'c', c: 'res', a: id });
    const rk = rs(id) + 1; if (rk > RMAX || S.res.cur || !rOk(id) || !labLv()) return false;
    const c = rCost(id, rk); if (S.money < c) return false;
    S.money -= c; const dur = rDur(id, rk); S.res.cur = { id, rk, end: Date.now() + dur * 1000, dur };
    sfx('up'); saveLocal(); return true;
  }
  function stepResearch() {
    const c = S.res.cur; if (!c || Date.now() < c.end) return;
    if (RN[c.id]) S.res.r[c.id] = Math.max(rs(c.id), c.rk); S.res.cur = null;
    const msg = 'Forschung fertig: ' + (RN[c.id] ? RN[c.id].name : '') + ' Stufe ' + c.rk + ' – ' + (RDESC[c.id] ? RDESC[c.id](c.rk) : '');
    if (uiOpen) pendingToast = msg; else { toast(msg); toastT = 6; }
    sfx('unlock'); saveLocal(); if (resOpen) drawResearch();
  }
  // ---------- Forschungsfenster: Sternbaum (SVG, verschieb- und zoombar) ----------
  let rSel = null, rVB = null, resOpen = false; const rLay = {};
  (function layout() {
    const ang = {};
    RB.forEach((br) => { const span = 64, tiers = {}; br.nodes.forEach((n) => (tiers[n[2]] = tiers[n[2]] || []).push(n));
      Object.keys(tiers).map(Number).sort((a, b) => a - b).forEach((t) => {
        const list = tiers[t].map((n, i) => [n, n[3] ? ang[n[3]] + i * 1e-4 : i]).sort((a, b) => a[1] - b[1]);
        list.forEach(([n], i) => { const a = ((br.ang + span * ((i + 0.5) / list.length - 0.5)) * Math.PI) / 180, r = 100 + t * 130; ang[n[0]] = a; rLay[n[0]] = [Math.cos(a) * r, Math.sin(a) * r]; }); }); });
  })();
  function openResearch() {
    if (!labLv()) { toast('Das Forschungslabor steht in der Bahnhofshalle – bau es dort auf dem Feld.'); return; }
    resOpen = true; uiOpen = true; joy.id = null; $('research').classList.remove('hidden'); drawResearch();
  }
  function closeResearch() { resOpen = false; uiOpen = false; $('research').classList.add('hidden'); P.walkedOffLab = true; }
  $('r-close').onclick = closeResearch;
  function drawResearch() {
    const svg = $('r-svg'), NS = 'http://www.w3.org/2000/svg', cur = S.res.cur;
    $('r-lv').textContent = 'Stufe ' + labLv() + ' · Tempo ×' + labSpeed().toFixed(2).replace('.', ',');
    $('r-money').textContent = fmt(S.money);
    $('r-note').textContent = 'Forschung kostet Geld und Zeit, läuft auch offline weiter und bleibt nach dem Börsengang. Immer eine zur Zeit.';
    drawResBar();
    let h = '';
    for (const id in RN) { const n = RN[id], [x, y] = rLay[id], [px, py] = n.par ? rLay[n.par] : [0, 0], on = n.par ? rs(n.par) > 0 : true;
      h += `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="${on ? RB[n.bi].col : 'rgba(255,255,255,.22)'}" stroke-width="${on ? 5 : 3}" stroke-linecap="round" ${on ? '' : 'stroke-dasharray="8 8"'}/>`; }
    h += `<circle r="64" fill="#10302f" stroke="#7ff0e0" stroke-width="5"/><g transform="translate(-17,-38) scale(1.45)"><path d="${TM.ICON.flask}" fill="none" stroke="#7ff0e0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g><text y="24" text-anchor="middle" fill="#fff" font-size="17" font-weight="700">LABOR</text><text y="44" text-anchor="middle" fill="#9fd8d0" font-size="13">${rDone()} / ${Object.keys(RN).length * RMAX}</text>`;
    RB.forEach((br) => { const a = (br.ang * Math.PI) / 180; h += `<text x="${Math.cos(a) * 108}" y="${Math.sin(a) * 108 + 6}" text-anchor="middle" fill="${br.col}" font-size="22" font-weight="700" stroke="#0c2322" stroke-width="6" paint-order="stroke">${br.name}</text>`; });
    for (const id in RN) {
      const n = RN[id], [x, y] = rLay[id], rk = rs(id), ok = rOk(id), col = RB[n.bi].col, busy = cur && cur.id === id;
      h += `<g class="nd" data-id="${id}" transform="translate(${x},${y})"><circle r="40" fill="${rk ? '#f2fbf9' : ok ? '#e3eeec' : '#3d5350'}" stroke="${rSel === id ? '#ffe082' : busy ? '#7ff0e0' : rk ? col : ok ? '#b9cfcb' : '#2c3f3d'}" stroke-width="${rSel === id || busy ? 7 : 5}"/>`;
      h += `<g transform="translate(-15,-25) scale(1.25)" opacity="${ok ? 1 : 0.4}"><path d="${TM.ICON[n.icon] || TM.ICON.flask}" fill="none" stroke="${ok ? col : '#9ab'}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      for (let k = 0; k < RMAX; k++) h += `<circle cx="${(k - 1) * 14}" cy="25" r="5" fill="${k < rk ? col : busy && k === rk ? '#7ff0e0' : '#c8d6d3'}" stroke="#0c2322" stroke-width="1.5"/>`;
      h += `<text y="64" text-anchor="middle" fill="#fff" font-size="19" font-weight="700" stroke="#0c2322" stroke-width="5" paint-order="stroke">${n.name}</text></g>`;
    }
    svg.setAttribute('xmlns', NS); svg.innerHTML = h;
    const rect = svg.getBoundingClientRect(), asp = rect.width / Math.max(1, rect.height);
    if (!rVB) { const xs = Object.values(rLay).map((q) => q[0]), ys = Object.values(rLay).map((q) => q[1]), card = Math.min(0.3, 110 / Math.max(200, rect.height));
      const x0 = Math.min(...xs) - 75, x1 = Math.max(...xs) + 75, y0 = Math.min(...ys) - 50, y1 = Math.max(...ys) + 78, w = Math.max(x1 - x0, ((y1 - y0) * asp) / (1 - card)), hh = w / asp;
      rVB = { x: (x0 + x1) / 2 - w / 2, y: y0 - (hh * (1 - card) - (y1 - y0)) / 2, w }; }
    svg.setAttribute('viewBox', `${rVB.x} ${rVB.y} ${rVB.w} ${rVB.w / asp}`);
    svg.querySelectorAll('.nd').forEach((g) => (g.onclick = (e) => { e.stopPropagation(); rSel = g.dataset.id; drawResearch(); }));
    drawResCard();
  }
  function drawResCard() {
    const c = $('r-card'), cur = S.res.cur;
    if (!rSel) { c.innerHTML = '<div class="tx"><b>Wähle eine Forschung</b><br><small>Jede Forschung hat 3 Stufen. Eine neue wird frei, sobald die vorherige mindestens Stufe 1 hat.</small></div>'; return; }
    const n = RN[rSel], rk = rs(rSel), ok = rOk(rSel), nx = rk + 1, cost = nx <= RMAX ? rCost(rSel, nx) : 0, dur = nx <= RMAX ? rDur(rSel, nx) : 0;
    let btn;
    if (rk >= RMAX) btn = '<button type="button" disabled>Fertig erforscht</button>';
    else if (!ok) btn = `<button type="button" disabled>Erst ${RN[n.par].name}</button>`;
    else if (cur) btn = `<button type="button" disabled>${cur.id === rSel ? 'Läuft …' : 'Labor ist beschäftigt'}</button>`;
    else btn = `<button type="button" id="r-go" ${S.money < cost ? 'disabled' : ''}><i class="coin"></i>${fmt(cost)}<small>${fmtT(dur)}</small></button>`;
    c.innerHTML = `<div class="tx"><b>${n.name}</b> · Stufe ${rk}/${RMAX}<br>${rk ? 'Jetzt: ' + RDESC[rSel](rk) + '<br>' : ''}${rk < RMAX ? 'Nächste Stufe: ' + RDESC[rSel](nx) : 'Alle Stufen erforscht'}</div>${btn}`;
    const go = $('r-go'); if (go) go.onclick = () => { if (rStart(rSel)) drawResearch(); };
  }
  function drawResBar() {
    const cur = S.res.cur, el = $('r-cur'); if (!el) return;
    el.classList.toggle('hidden', !cur); if (!cur) return;
    const left = (cur.end - Date.now()) / 1000, f = Math.max(0, Math.min(1, 1 - left / cur.dur));
    $('r-bar').style.width = (f * 100).toFixed(1) + '%'; $('r-curtx').textContent = RN[cur.id].name + ' Stufe ' + cur.rk + ' · noch ' + fmtT(left);
  }
  // Verschieben und Zoomen im Baum
  (function () {
    const svg = $('r-svg'), pts = new Map(); let st = null;
    const toVB = (cx, cy) => { const r = svg.getBoundingClientRect(); return [rVB.x + ((cx - r.left) / r.width) * rVB.w, rVB.y + ((cy - r.top) / r.height) * ((rVB.w * r.height) / r.width)]; };
    const zoomAt = (f, cx, cy) => { const [ax, ay] = toVB(cx, cy); rVB.w = Math.max(380, Math.min(2200, rVB.w / f)); const [bx, by] = toVB(cx, cy); rVB.x += ax - bx; rVB.y += ay - by; drawResearch(); };
    svg.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) st = { x: e.clientX, y: e.clientY, vx: rVB.x, vy: rVB.y, moved: false }; if (pts.size === 2) { const [a, b] = [...pts.values()]; st = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), w: rVB.w }; } });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !st) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (st.pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt((st.w / rVB.w) * (d / st.pinch), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
      if (st.pinch) return; const r = svg.getBoundingClientRect(), k = rVB.w / r.width;
      if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) st.moved = true;
      if (st.moved) { rVB.x = st.vx - (e.clientX - st.x) * k; rVB.y = st.vy - (e.clientY - st.y) * k; svg.setAttribute('viewBox', `${rVB.x} ${rVB.y} ${rVB.w} ${(rVB.w * r.height) / r.width}`); }
    });
    const end = (e) => { pts.delete(e.pointerId); if (!pts.size) st = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  })();
  $('resChip').onclick = () => { audioOn(); openResearch(); };

  // ---------- Effekte ----------
  const floats = [], bursts = [];
  function addFloat(t, x, y, z, c) { if (c === '#ffe082' && goldM() > 1) c = '#ffc400'; floats.push({ t, x, y, z, c, life: 1.2 }); if (floats.length > 30) floats.shift(); }
  function fxBurst(x, z) { for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; bursts.push({ x, y: 0.4, z, vx: Math.cos(a) * 3, vy: 4 + Math.random() * 2, vz: Math.sin(a) * 3, life: 0.9, c: ['#ffe082', '#81c784', '#64b5f6', '#ffffff'][k % 4] }); } }
  const rr = (a) => (Math.random() - 0.5) * a;
  const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  function spark(x, y, z, n = 3, col = 0xffb340) { const [r, g, b] = hex(col); for (let k = 0; k < n; k++) PA.emit({ x, y, z, vx: rr(4), vy: 1.5 + Math.random() * 3, vz: rr(4), g: 9, drag: 0.5, life: 0.35 + Math.random() * 0.3, s0: 0.09, s1: 0.03, r, gg: g, b }); }
  function dust(x, y, z, n = 2, col = 0x8a7a6a) { const [r, g, b] = hex(col); for (let k = 0; k < n; k++) PS.emit({ x: x + rr(0.4), y, z: z + rr(0.4), vx: rr(0.8), vy: 0.4 + Math.random() * 0.5, vz: rr(0.8), drag: 1.2, life: 1 + Math.random() * 0.6, s0: 0.18, s1: 0.55, r: r * 1.3, gg: g * 1.3, b: b * 1.3, a: 0.55 }); }
  function smoke(x, y, z, dark = 0.35, big = 1) { PS.emit({ x: x + rr(0.2), y, z: z + rr(0.2), vx: rr(0.3) + 0.25, vy: 0.9 + Math.random() * 0.4, vz: rr(0.3) - 0.1, drag: 0.3, life: 2.6 + Math.random(), s0: 0.35 * big, s1: 1.4 * big, r: dark, gg: dark * 0.95, b: dark * 0.92, a: 0.55 }); }
  function steam(x, y, z) { PS.emit({ x: x + rr(0.15), y, z: z + rr(0.15), vx: rr(0.4), vy: 1.6 + Math.random(), vz: rr(0.4), drag: 0.8, life: 1.2 + Math.random() * 0.5, s0: 0.2, s1: 0.9, r: 0.92, gg: 0.94, b: 0.96, a: 0.35 }); }
  function ember(x, y, z) { PA.emit({ x, y, z, vx: rr(0.3), vy: 0.6 + Math.random() * 0.8, vz: rr(0.3), drag: 0.2, life: 1.5 + Math.random() * 1.5, s0: 0.07, s1: 0.02, r: 1, gg: 0.45, b: 0.12 }); }
  // Emitter der sichtbaren Maschinen
  const _e = new T3.Vector3();
  function emitFx(dt) {
    const pr = (p) => Math.random() < p * dt * 60 * Math.min(1, PS.budget + 0.2);
    for (let i = 0; i < NZ; i++) {
      const r = R[i]; if (!r.built || r.lv !== P.lv || Math.abs(r.cx - camT.x) > 44) continue;
      for (const k in r.mach) { const e = r.mach[k]; if (!e.m) continue; const em = e.m.info.emit || {}, gp = e.m.g.position, on = e.work && !e.broken; if (Math.abs(gp.x - camT.x) > 26) continue;
        if (e.broken) { if (pr(0.15)) smoke(gp.x + rr(0.6), (e.m.info.h || 2) * 0.6 + 0.5, gp.z + rr(0.6), 0.2, 0.8); if (pr(0.08)) spark(gp.x + rr(0.8), 1.2, gp.z + e.r * 0.5, 4, 0xffe08a); continue; }
        if (!on) continue;
        for (const s of em.smoke || []) if (pr(k === 'kw' ? 0.35 : 0.12)) smoke(gp.x + s[0], s[1], gp.z + s[2], k === 'kw' ? 0.5 : 0.3, k === 'kw' ? 1.4 : 1);
        for (const s of em.steam || []) if (pr(0.12)) steam(gp.x + s[0], s[1], gp.z + s[2]);
        for (const s of em.spark || []) if (pr(e.kind === 'drill' ? 0.35 : 0.1)) spark(gp.x + s[0], s[1], gp.z + s[2], 2, i === 4 || i === 6 ? 0xbfeaff : i === 7 ? 0xff6ae0 : 0xffb340);
        for (const s of em.dust || []) if (pr(0.15)) dust(gp.x + s[0], s[1], gp.z + s[2], 1, ZN[i].oreC);
      }
      if (i === 0 && R[0].gen && pr(0.08)) { const gp = R[0].gen.g.position; smoke(gp.x - 0.5, 1.55, gp.z - 0.2, 0.25, 0.5); }
    }
    if (P.lv === 1) for (const [x, z] of lavaSpots) if (Math.abs(x - camT.x) < 22 && pr(0.05)) ember(x + rr(2), 0.1, z + rr(1));
    const ev = EV.cur;
    if (ev && ev.k === 'gas' && ev.lv === P.lv) { const r = R[ev.i];
      if (!ev.done && Math.abs(r.cx - camT.x) < 40) for (let q = 0; q < 3; q++) if (pr(0.35)) PS.emit({ x: r.cx + rr(24), y: 0.2 + Math.random() * 1.3, z: r.cz - 2.5 + rr(13), vx: rr(0.3), vy: 0.04 + Math.random() * 0.1, vz: rr(0.3), drag: 0.2, life: 4 + Math.random() * 3, s0: 1.2, s1: 3.2, r: 0.45, gg: 0.85, b: 0.3, a: 0.2 });
      if (ev.done || ev.fix > 0) for (let q = 0; q < 2; q++) if (pr(0.6)) PS.emit({ x: ev.x + 0.62 + rr(0.2), y: 2.3, z: ev.z - 0.62 + rr(0.2), vx: rr(0.4), vy: 2.5 + Math.random(), vz: rr(0.4), drag: 0.6, life: 1.2, s0: 0.3, s1: 1.2, r: 0.6, gg: 0.9, b: 0.5, a: 0.3 }); }
    if (goldM() > 1) for (let q = 0; q < 2; q++) if (pr(0.5)) PA.emit({ x: camT.x + rr(26), y: 0.4 + Math.random() * 4, z: camT.z + rr(16), vx: rr(0.2), vy: 0.6 + Math.random() * 0.5, vz: rr(0.2), drag: 0.5, life: 1 + Math.random(), s0: 0.13, s1: 0.02, r: 1, gg: 0.8, b: 0.25 });
  }

  // ---------- Hinweise und Tutorial ----------
  let toastT = 0; function toast(t) { const el = $('toast'); el.textContent = t; el.style.opacity = 1; toastT = 3.4; }
  function tip(bit, t) { if (S.tips & (1 << bit)) return; S.tips |= 1 << bit; toast(t); toastT = 6; }
  function tipFor(kind) {
    if (kind === 'drill') tip(0, 'Die Abbau-Maschine füllt ihren Bunker. Hol das Erz dort ab – oder kauf ein Erzband und einen Greifarm.');
    else if (kind === 'arm') tip(1, 'Der Greifarm hebt das Erz von den Bohrtürmen aufs Erzband. Es läuft von selbst in den Ofen.');
    else if (kind === 'oarm') tip(3, 'Der Ausgabe-Arm legt die fertigen Waren auf die Rutsche zur Lore.');
    else if (kind === 'kw') tip(5, 'Das Kraftwerk verbrennt Kohle aus dem Erzband (die Weiche füllt es zuerst). Ohne Kohle gibt es nur Notstrom.');
    else if (kind === 'lab') tip(9, 'Das Forschungslabor steht. Stell dich auf das Feld davor, um zu forschen – die Boni bleiben auch nach dem Börsengang.');
    else if (kind === 'robot') tip(6, 'Der Wartungs-Roboter fährt selbst zu Störungen in dieser Mine und repariert sie.');
    else if (kind === 'lager') tip(21, 'Die Lagerhalle steht! Die Stapler holen Kisten von den Rampen und lagern sie. Im Goldrausch verkauft das Lager alles zum doppelten Preis – oder du stellst dich aufs Schalter-Feld und verkaufst, wenn die Erzbörse gut steht.');
    else if (kind === 'ctr') tip(10, 'Das Auftragsbüro steht. Stell dich auf das Feld davor und nimm einen Auftrag an – die Sortier-Klappe am Hauptband legt passende Kisten auf die Ablage am Bahnsteig.');
  }
  const TUT = ['Lauf zu den Kohle-Felsen – stell dich daneben zum Abbauen', 'Bring die Kohle zum Trichter vor dem Ofen', 'Hol die fertigen Briketts von der Palette ab', 'Bring sie zur Verladerampe an der Lore', 'Die Lore bringt das Geld zum Kassentisch – hol es dort ab', 'Kauf deinen ersten Bohrturm auf dem Feld vor dem Felsen'];
  function tutTarget() { switch (S.tut) { case 0: return W(0, L.rock[1], L.rockZ + 1.3); case 1: return W(0, ...L.trich); case 2: return W(0, ...L.pal); case 3: return W(0, ...L.dock); case 4: return W(0, ...L.kasse); case 5: return W(0, L.rock[0], -3.5); default: return null; } }
  function hintTarget() {
    if (S.tut < 6) return P.lv === 0 ? tutTarget() : null;
    let best = null, bd = 1e9;
    for (let i = 0; i < NZ; i++) { const r = R[i]; if (r.lv !== P.lv || !r.built) continue; for (const k in r.mach) { const e = r.mach[k]; if (e.broken && !(r.robot && r.robot.tgt === e)) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = [e.x, e.z]; } } } }
    if (best) return bd > 3 ? best : null;
    { const et = evTarget(); if (et) return Math.hypot(et[0] - P.x, et[1] - P.z) > 2.2 ? et : null; }
    // Auftrag: Kisten von der Ablage holen bzw. zum LKW bringen
    if (S.ctr.cur && CTR.built && P.lv === 0 && (P.x < -12.5 || CTR.carry.length)) {
      let t = null;
      if (CTR.carry.length && CTR.tr.st === 'park') t = [CT.lane, CT.park + 0.9];
      else if (CTR.carry.length < CARRY) { let b2 = 1e9; for (let k = 0; k < 2; k++) if (CTR.rack[k].length) { const [rx, rz] = k ? CT.r2 : CT.r1, d = Math.hypot(rx - P.x, rz - P.z); if (d < b2) { b2 = d; t = [rx, rz + (k ? 1.2 : -1.2)]; } } }
      if (t) return Math.hypot(t[0] - P.x, t[1] - P.z) > 2.2 ? t : null;
    }
    for (let i = 0; i < NZ; i++) for (const k in R[i].pads) { const rec = R[i].pads[k]; if (rec.sl.kind !== 'gate' && rec.sl.kind !== 'lift' && lvOf(i, k) > 0) continue; const c = slotCost(i, rec.sl, lvOf(i, k) + 1) - (S.z[i].paid[k] || 0); if (c <= S.money) { const d = Math.hypot(rec.x - P.x, rec.z - P.z); if (d < bd) { bd = d; best = [rec.x, rec.z]; } } }
    return best && bd > 4 ? best : null;
  }

  // ---------- Ton ----------
  let AC = null, master = null, musicBus = null, sfxBus = null, snd = get('tycoon.snd', 1), loops = null;
  function audioOn() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = snd ? 0.5 : 0; master.connect(AC.destination); musicBus = AC.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master); sfxBus = AC.createGain(); sfxBus.connect(master); makeLoops(); } catch (e) { AC = null; }
  }
  function noiseBuf(sec) { const len = Math.ceil(AC.sampleRate * sec), b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1; return b; }
  function makeLoops() {
    const mk = (type, f, q, base, keepF) => { const src = AC.createBufferSource(); src.buffer = noiseBuf(2); src.loop = true; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = 0; src.connect(fl).connect(g).connect(sfxBus); src.start(); return { g, base, fl }; };
    loops = { drill: mk('bandpass', 1100, 1.5, 0.16, true), rumble: mk('lowpass', 140, 0.7, 0.5), hum: (() => { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 52; const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 180; const g = AC.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(sfxBus); o.start(); return { g, base: 0.05 }; })() };
  }
  function tone(f, d, type = 'sine', v = 0.2, t0 = 0, dest, f2) {
    if (!AC || !snd) return; const t = AC.currentTime + t0, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(dest || master); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d, v = 0.2, f = 1200, t0 = 0) {
    if (!AC || !snd) return; const t = AC.currentTime + t0, s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf(d); fl.type = 'bandpass'; fl.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(fl).connect(g).connect(master); s.start(t);
  }
  const lastS = {};
  function sfx(k, vol = 1) {
    const now = performance.now(); if (lastS[k] && now - lastS[k] < ({ pick: 60, drop: 45, coin: 90, pay: 80, servo: 120, thunk: 90, tube: 200, alarm: 600, beep: 300, flap: 120 }[k] || 0)) return; lastS[k] = now;
    const v = (x) => x * vol;
    if (k === 'pick') { noise(0.07, v(0.35), 2400); tone(320, 0.06, 'square', v(0.04)); }
    else if (k === 'drop') tone(520 + Math.random() * 80, 0.06, 'triangle', v(0.08));
    else if (k === 'coin') { tone(1320, 0.08, 'square', v(0.05)); tone(1760, 0.12, 'square', v(0.05), 0.06); }
    else if (k === 'pay') tone(880, 0.05, 'triangle', v(0.06));
    else if (k === 'buy') [523, 659, 784, 1047].forEach((f, j) => tone(f, 0.18, 'triangle', v(0.12), j * 0.07));
    else if (k === 'unlock') [392, 523, 659, 784, 1047].forEach((f, j) => tone(f, 0.3, 'square', v(0.06), j * 0.1));
    else if (k === 'truck') { tone(90, 0.5, 'sawtooth', v(0.04)); noise(0.5, v(0.08), 300); }
    else if (k === 'up') [659, 880].forEach((f, j) => tone(f, 0.14, 'triangle', v(0.12), j * 0.06));
    else if (k === 'servo') tone(380, 0.35, 'sawtooth', v(0.02), 0, null, 620);
    else if (k === 'thunk') { tone(140, 0.12, 'triangle', v(0.1)); noise(0.08, v(0.06), 500); }
    else if (k === 'tube') { noise(0.35, v(0.12), 1800); tone(900, 0.3, 'sine', v(0.03), 0, null, 1600); }
    else if (k === 'alarm') [880, 660, 880, 660].forEach((f, j) => tone(f, 0.14, 'square', v(0.06), j * 0.16));
    else if (k === 'clank') { noise(0.12, v(0.25), 3000); tone(1200, 0.2, 'triangle', v(0.08), 0.02); tone(700, 0.25, 'triangle', v(0.06), 0.14); }
    else if (k === 'horn') { tone(311, 0.7, 'sawtooth', v(0.06)); tone(392, 0.7, 'sawtooth', v(0.05)); }
    else if (k === 'lift') { tone(160, 1.0, 'sawtooth', v(0.04), 0, null, 90); tone(1046, 0.4, 'sine', v(0.08), 0.9); }
    else if (k === 'beep') tone(1046, 0.22, 'square', v(0.045));
    else if (k === 'crash') { noise(0.9, v(0.4), 180); noise(0.5, v(0.2), 900, 0.05); tone(70, 0.8, 'sawtooth', v(0.06), 0, null, 40); }
    else if (k === 'gas') { noise(1.4, v(0.12), 2600); tone(220, 0.5, 'sine', v(0.05), 0.1, null, 160); }
    else if (k === 'fanfare') [523, 659, 784, 1047, 1319].forEach((f, j) => tone(f, 0.22, 'triangle', v(0.1), j * 0.09));
    else if (k === 'flap') { noise(0.07, v(0.16), 900); tone(260, 0.09, 'triangle', v(0.07)); tone(1568, 0.06, 'sine', v(0.04), 0.02); }
  }
  function sfxAt(k, x, z, boost = 1) { const d = Math.hypot(x - P.x, z - P.z); if (d > 22) return; const v = Math.pow(1 - d / 22, 2) * boost; if (v > 0.03) sfx(k, v); }
  function stepLoops() {
    if (!loops || !snd) return;
    let dr = 0, rum = 0, hum = 0;
    for (let i = 0; i < NZ; i++) { const r = R[i]; if (!r.built || r.lv !== P.lv || Math.abs(r.cx - P.x) > 30) continue;
      for (const k in r.mach) { const e = r.mach[k]; if (!e.work || e.broken) continue; const d = Math.hypot(e.x - P.x, e.z - P.z), a = Math.max(0, 1 - d / 16); if (e.kind === 'drill') dr += a * a; else if (e.kind === 'kw' || e.kind === 'oven') rum += a * a * (e.kind === 'kw' ? 1 : 0.4); }
      if (lvOf(i, 'eb') || lvOf(i, 'hb')) hum += Math.max(0, 1 - Math.abs(r.cx - P.x) / 20) * 0.6; }
    const t = AC.currentTime;
    { const zi = Math.max(0, zoneOfP()); loops.drill.fl.frequency.setTargetAtTime([1100, 260, 2600, 1900, 180, 520, 1500, 3200][ZB(zi)] || 900, t, 0.3); }
    loops.drill.g.gain.setTargetAtTime(Math.min(1, dr) * loops.drill.base * (0.8 + Math.random() * 0.4), t, 0.08);
    loops.rumble.g.gain.setTargetAtTime(Math.min(1, rum) * loops.rumble.base, t, 0.2);
    loops.hum.g.gain.setTargetAtTime(Math.min(1, hum) * loops.hum.base, t, 0.2);
  }
  const CHORDS = [[[220, 277, 330, 415], [196, 247, 294, 370], [175, 220, 262, 330], [196, 247, 294, 349]], [[147, 175, 220, 262], [131, 165, 196, 247], [117, 147, 175, 220], [131, 156, 196, 233]]];
  let musT = 0, musI = 0;
  function music(dt) {
    if (!AC || !snd || get('tycoon.mus', 1) === 0) return; musT -= dt; if (musT > 0) return; musT = 3.2;
    const ch = CHORDS[P.lv][musI++ % 4];
    ch.forEach((f, j) => { const t = AC.currentTime + j * 0.05, o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.8); g.gain.linearRampToValueAtTime(0.0001, t + 3.4); o.connect(g).connect(musicBus); o.start(t); o.stop(t + 3.5); });
    [0, 0.8, 1.6, 2.4].forEach((d, j) => { if (Math.random() < 0.6) tone(ch[(j + musI) % 4] * 2, 0.5, 'triangle', 0.05, d, musicBus); });
  }
  $('sndBtn').onclick = () => { audioOn(); snd = snd ? 0 : 1; put('tycoon.snd', snd); if (master) master.gain.value = snd ? 0.5 : 0; $('sndBtn').classList.toggle('off', !snd); };
  $('sndBtn').classList.toggle('off', !snd);

  // ---------- Menü ----------
  let tab = 'up';

  // ---------- 3.0: Zähler, Tagesaufgaben, Erfolge, Firmen-Dashboard ----------
  function cntAdd(k, n = 1) { const c = S.cnt || (S.cnt = {}); c[k] = (c[k] || 0) + n; }
  const cnt = (k) => (S.cnt && S.cnt[k]) || 0;
  const minesOpen = () => S.z.filter((z) => z.u).length;
  const goalRew = (m) => Math.max(500, Math.round(S.rate * 60 * m));
  const ACH = [];
  { const A = (id, name, d, t) => ACH.push({ id, name, d, t });
    [[1e3, 'Erstes Geld'], [1e4, 'Kleinunternehmer'], [1e5, 'Mittelstand'], [1e6, 'Millionär'], [1e7, 'Bergbau-Baron'], [1e8, 'Erz-Magnat'], [1e9, 'Milliardär'], [1e10, 'Rohstoff-Riese'], [1e12, 'Billionär']]
      .forEach(([v, n]) => A('e' + v, n, 'Insgesamt ' + fmt(v) + ' verdienen', () => S.life >= v));
    for (let i = 1; i < NZ; i++) A('m' + i, ZN[i].name + '-Mine', 'Die ' + ZN[i].name + '-Mine öffnen', () => S.z[i].u > 0);
    [[10, 'Erste Lieferung'], [100, 'Spediteur'], [1000, 'Güterbahnhof'], [10000, 'Logistik-König']].forEach(([v, n]) => A('c' + v, n, v + ' Kisten verkaufen', () => cnt('crates') >= v));
    [[50, 'Hacke in der Hand'], [500, 'Kumpel'], [5000, 'Eiserner Arm']].forEach(([v, n]) => A('h' + v, n, v + '× selbst Erz abbauen', () => cnt('hand') >= v));
    [[1, 'Erster Auftrag'], [10, 'Zuverlässig'], [50, 'Stammlieferant']].forEach(([v, n]) => A('a' + v, n, v + ' Aufträge erledigen', () => (S.ctr.done | 0) >= v));
    [[1, 'Krisenmanager'], [10, 'Feuerwehr'], [25, 'Nichts bringt mich aus der Ruhe']].forEach(([v, n]) => A('v' + v, n, v + ' Ereignisse selbst lösen', () => cnt('ev') >= v));
    [[1, 'Forscher'], [10, 'Tüftler'], [25, 'Professor']].forEach(([v, n]) => A('r' + v, n, v + ' Forschungsstufen', () => rDone() >= v));
    [[10, 'Bauherr'], [50, 'Ingenieur'], [150, 'Großindustrieller']].forEach(([v, n]) => A('b' + v, n, v + ' Maschinen kaufen oder ausbauen', () => cnt('buy') >= v));
    A('ipo1', 'An der Börse', 'Den ersten Börsengang machen', () => (S.ipo | 0) >= 1); A('ipo3', 'Serien-Gründer', '3 Börsengänge', () => (S.ipo | 0) >= 3);
    A('lg', 'Lagerverwalter', 'Das Lagerhaus bauen', () => lvOf(0, 'lager') > 0); A('lgg', 'Goldrichtig', '100 gelagerte Kisten im Goldrausch verkaufen', () => cnt('goldSold') >= 100);
    if (NEW) { A('gw1', 'Schneller als die Konkurrenz', '10 Aufträge vor der Granitwerk AG liefern', () => S.gw && (S.gw.beat | 0) >= 10); A('gw2', 'Feindliche Übernahme', 'Die Granitwerk AG aufkaufen', () => S.gw && S.gw.own); }
    A('kw5', 'Volle Energie', 'Kraftwerk auf Stufe 5', () => lvOf(0, 'kw') >= 5); }
  // Tagesaufgaben: 3 pro Kalendertag, passend zum Spielstand
  const dayKey = () => new Date().toDateString();
  function newQuests() {
    const open = []; for (let i = 0; i < NZ; i++) if (S.z[i].u) open.push(i);
    const T = [
      () => ({ k: 'crates', need: 20 + 10 * open.length, txt: (n) => n + ' Kisten verkaufen' }),
      () => ({ k: 'earn', need: Math.max(3000, Math.round(S.rate * 60 * 15 / 100) * 100), txt: (n) => fmt(n) + ' verdienen' }),
      () => ({ k: 'hand', need: 40 + 10 * Math.min(4, open.length), txt: (n) => n + '× selbst Erz abbauen' }),
      () => { const p = open[Math.floor(Math.random() * open.length)]; return { k: 'cr' + p, need: 10 + 2 * open.length, txt: (n) => n + ' ' + ZN[p].name + '-Kisten verkaufen' }; },
      () => ({ k: 'buy', need: 3, txt: (n) => n + ' Maschinen kaufen oder ausbauen' }),
    ];
    if (CTR.built) T.push(() => ({ k: 'ctr', need: 1 + (Math.random() < 0.4 ? 1 : 0), txt: (n) => n + (n > 1 ? ' Aufträge' : ' Auftrag') + ' erledigen' }));
    if (S.tut >= 9 && open.length >= 2) T.push(() => ({ k: 'ev', need: 1, txt: () => '1 Ereignis selbst lösen' }));
    const list = [], used = new Set();
    while (list.length < 3 && used.size < T.length) { const j = Math.floor(Math.random() * T.length); if (used.has(j)) continue; used.add(j); const q = T[j](); if (list.some((o) => o.k === q.k)) continue;
      list.push({ k: q.k, need: q.need, start: cnt(q.k), t: q.txt(q.need), rew: goalRew(6 + 3 * list.length), done: false }); }
    S.q = { day: dayKey(), list };
  }
  const qProg = (q) => Math.min(q.need, cnt(q.k) - q.start);
  let goalT = 0, histT = 0, histLife = -1;
  function stepGoals(dt) {
    // Einnahmen-Verlauf: jede Spielminute ein Wert
    if (histLife < 0) histLife = S.life; histT += dt;
    if (histT >= 60) { histT = 0; S.hist.push(Math.max(0, S.life - histLife)); histLife = S.life; if (S.hist.length > 60) S.hist.shift(); }
    goalT += dt; if (goalT < 1) return; goalT = 0;
    if (S.tut >= 5 && (!S.q || S.q.day !== dayKey())) { newQuests(); toast('Neue Tagesaufgaben! Schau ins Menü unter „Ziele“.'); }
    if (S.q) for (const q of S.q.list) if (!q.done && qProg(q) >= q.need) { q.done = true; S.money += q.rew; sfx('unlock'); toast('Tagesaufgabe erledigt: ' + q.t + ' – +' + fmt(q.rew)); toastT = 4.5;
      if (S.q.list.every((o) => o.done)) { const b = goalRew(20); S.money += b; setTimeout(() => { toast('Alle 3 Tagesaufgaben geschafft! Bonus +' + fmt(b)); toastT = 4.5; }, 4600); } }
    const silent = !S.achInit; let first = null;
    for (const a of ACH) if (!S.ach[a.id] && a.t()) { S.ach[a.id] = Date.now(); if (!silent && !first) first = a; }
    S.achInit = 1;
    if (first) { const r = goalRew(3); S.money += r; sfx('fanfare'); toast('Erfolg: ' + first.name + ' – ' + first.d + ' (+' + fmt(r) + ')'); toastT = 4.5; }
    drawGoalChip();
    if (uiOpen && tab === 'dash') drawMap();
  }
  function drawGoalChip() {
    const ch = $('goalChip'); if (!ch) return; const on = !!S.q; ch.classList.toggle('hidden', !on); if (!on) return;
    const d = S.q.list.filter((q) => q.done).length; $('goalT').textContent = d + '/' + S.q.list.length; ch.style.opacity = d === S.q.list.length ? 0.6 : 1;
  }
  const bar = (v, mx, col) => `<div style="height:10px;border-radius:5px;background:#eef1e8;overflow:hidden"><div style="height:100%;width:${Math.min(100, (v / Math.max(1e-9, mx)) * 100)}%;background:${col}"></div></div>`;
  function renderGoals(body) {
    const got = ACH.filter((a) => S.ach[a.id]).length;
    let h = '<p class="note" style="margin-top:0"><b>Tagesaufgaben</b> – jeden Tag 3 neue. Wer alle schafft, bekommt einen Bonus.</p>';
    if (!S.q) h += '<p class="note">Kommt nach dem Tutorial.</p>';
    else for (const q of S.q.list) { const pr = qProg(q); h += `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-weight:600"><span style="display:inline-flex;align-items:center;gap:6px">${q.done ? `<span class="ico" style="width:20px;height:20px;border-radius:50%;background:#43a047;color:#fff;padding:3px">${svgI('check', 3)}</span>` : ''}${q.t}</span><span>${q.done ? 'erledigt' : fmt(pr) + ' / ' + fmt(q.need)}</span></div>${bar(pr, q.need, q.done ? '#66bb6a' : '#4fc3f7')}<div class="note" style="margin:2px 0 0">Belohnung ${fmt(q.rew)}</div></div>`; }
    { let ni = -1; for (let i = 1; i < NZ; i++) if (!S.z[i].u) { ni = i; break; } const gi = ni === 5 ? 4 : ni - 1;
      if (ni > 0 && S.z[gi].u) { h += `<p class="note"><b>Minen-Aufgaben</b> – erst dann lässt sich ${ni === 5 ? 'der Aufzug zur Silber-Mine' : 'das Tor zur ' + ZN[ni].name + '-Mine'} kaufen.</p>`;
        for (const [a2, b2, t] of mTaskProg(gi)) { const okk = a2 >= b2; h += `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-weight:600"><span style="display:inline-flex;align-items:center;gap:6px">${okk ? `<span class="ico" style="width:20px;height:20px;border-radius:50%;background:#43a047;color:#fff;padding:3px">${svgI('check', 3)}</span>` : ''}${t}</span><span>${fmt(Math.min(a2, b2))} / ${fmt(b2)}</span></div>${bar(a2, b2, okk ? '#66bb6a' : '#ffb300')}</div>`; } } }
    h += `<p class="note"><b>Erfolge</b> – ${got} / ${ACH.length}</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px">`;
    for (const a of ACH) { const ok = !!S.ach[a.id]; h += `<div style="border-radius:10px;padding:7px 9px;background:${ok ? '#fff6d6' : '#f1f3ed'};border:1px solid ${ok ? '#e8c54a' : '#e2e6dc'};opacity:${ok ? 1 : 0.6}"><b style="font-size:14px;display:flex;align-items:center;gap:6px"><span class="ico" style="width:18px;height:18px;flex:none;color:${ok ? '#c99a12' : '#9aa0a6'}">${svgI(ok ? 'trophy' : 'lock', 2.4)}</span>${a.name}</b><div style="font-size:12px;color:#556">${a.d}</div></div>`; }
    body.innerHTML = h + '</div>';
  }
  function renderDash(body) {
    const H = S.hist, last = H.length ? H[H.length - 1] : 0, avg = H.length ? H.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, H.length) : 0;
    let mines = '', tot = 0; for (let i = 0; i < NZ; i++) tot += cnt('v' + i);
    for (let i = 0; i < NZ; i++) if (S.z[i].u) { const v = cnt('v' + i); mines += `<tr><td>${ZN[i].name}</td><td style="width:45%">${bar(v, tot, '#' + ZN[i].spot.toString(16).padStart(6, '0'))}</td><td>${fmt(v)}</td></tr>`; }
    body.innerHTML = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center">
        <div class="note" style="margin:0"><b style="font-size:20px;color:var(--ink)">${fmt(S.money)}</b><br>Geld</div>
        <div class="note" style="margin:0"><b style="font-size:20px;color:var(--ink)">${fmt(avg)}</b><br>pro Minute (Ø 10 min)</div>
        <div class="note" style="margin:0"><b style="font-size:20px;color:var(--ink)">${fmt(S.life)}</b><br>verdient insgesamt</div></div>
      <p class="note"><b>Einnahmen pro Spielminute</b> (letzte ${H.length} min${H.length ? ', zuletzt ' + fmt(last) : ''})</p><canvas id="dashC" style="width:100%;height:120px;display:block"></canvas>
      <p class="note"><b>Übersichtskarte</b></p><canvas id="dashM" style="width:100%;height:210px;display:block"></canvas>
      <p class="note"><b>Verkäufe je Mine</b> (Kisten am Zug und im Lager)</p><table class="st">${mines || '<tr><td>Noch nichts verkauft</td></tr>'}</table>${gwDash()}`;
    gwBind();
    const fit = (cv) => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d; const g = cv.getContext('2d'); g.scale(d, d); return [g, r.width, r.height]; };
    { const [g, w, h] = fit($('dashC')); g.fillStyle = '#f4f6ef'; g.fillRect(0, 0, w, h); const mx = Math.max(1, ...H), bw = w / 60;
      H.forEach((v, k) => { const x = w - (H.length - k) * bw, bh = (v / mx) * (h - 18); g.fillStyle = k === H.length - 1 ? '#43a047' : '#81c784'; g.fillRect(x + 1, h - bh, bw - 2, bh); });
      g.fillStyle = '#556'; g.font = '600 11px Fredoka, sans-serif'; g.fillText('max ' + fmt(mx), 4, 12); if (!H.length) { g.textAlign = 'center'; g.fillText('Der Verlauf füllt sich jede Spielminute.', w / 2, h / 2); } }
    drawMap();
  }
  // Übersichtskarte: Ebenen als Felsbänder, Minen als Kacheln mit Maschinen-Icon, Hauptband, Aufzug, Spieler
  function drawMap() {
    const cv = $('dashM'); if (!cv || !cv.isConnected) return; const r0 = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = r0.width * d; cv.height = r0.height * d; const g = cv.getContext('2d'); g.scale(d, d); const w = r0.width, h = r0.height;

    const hex = (c) => '#' + c.toString(16).padStart(6, '0'), RR = (x, y, ww, hh, r) => { g.beginPath(); TM.rrect(g, x, y, ww, hh, r); };
    const lighten = (c, f) => { const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255, m = (v) => Math.round(v + (255 - v) * f); return `rgb(${m(r)},${m(gg)},${m(b)})`; };
    const icon = (k, cx, cy, sz, col, lw = 2.4) => { if (TM.ICON[k]) TM.paintIcon(g, k, cx, cy, sz, col, lw); };
    g.clearRect(0, 0, w, h); const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2a2420'); bg.addColorStop(1, '#1a1613'); RR(0, 0, w, h, 12); g.fillStyle = bg; g.fill();
    const topLv = Math.min(NLV - 1, Math.max(1, ...[...Array(NZ).keys()].filter((i) => S.z[i].u).map((i) => LVL(i) + 1))), lvs = [...new Set([...Array(NZ).keys()].map((i) => LVL(i)))].filter((l) => l <= topLv).sort((a, b) => a - b), rows = lvs.length, pad = 8, rh = (h - pad * (rows + 1)) / rows;
    // gleich breite Kacheln je Ebene: [Lager], Halle, Minen; die Spielerposition wird stückweise zwischen den Kachelmitten abgebildet
    let nextGate = -1; for (let i = 1; i < NZ; i++) if (!S.z[i].u) { nextGate = i; break; }
    const rowY = {}; lvs.forEach((lv, r) => (rowY[lv] = pad + r * (rh + pad)));
    const items = {}; lvs.forEach((lv) => { const L2 = []; if (lv === 0) { if (LG2.built) L2.push({ k: 'lager', x: -57 }); L2.push({ k: 'halle', x: -27 }); } for (let i = 0; i < NZ; i++) if (LVL(i) === lv) L2.push({ k: 'm', i, x: CX(i) }); items[lv] = L2; });
    const cols = Math.max(...lvs.map((lv) => items[lv].length)), tw = (w - 20) / cols;
    lvs.forEach((lv) => { const L2 = items[lv], off = lv === 0 ? 0 : cols - L2.length; L2.forEach((it, k) => { it.a = 10 + (off + k) * tw; it.c = it.a + tw / 2; }); });
    const mapX = (lv, x) => { const L2 = items[lv]; if (x <= L2[0].x) return L2[0].c; for (let k = 1; k < L2.length; k++) if (x <= L2[k].x) return L2[k - 1].c + ((x - L2[k - 1].x) / (L2[k].x - L2[k - 1].x)) * (L2[k].c - L2[k - 1].c); return L2[L2.length - 1].c; };
    lvs.forEach((lv) => { const y = rowY[lv];
      const band = g.createLinearGradient(0, y, 0, y + rh); band.addColorStop(0, 'rgba(255,255,255,.07)'); band.addColorStop(1, 'rgba(255,255,255,.02)'); RR(4, y, w - 8, rh, 10); g.fillStyle = band; g.fill();
      g.fillStyle = 'rgba(232,220,200,.55)'; g.font = '700 10px Fredoka, sans-serif'; g.textAlign = 'left'; g.fillText('EBENE ' + (lv + 1), 12, y + 13);
      const ty = y + 19, th = rh - 33, by = y + rh - 7;
      // Hauptband unter den Kacheln mit Hauptband (Ebene 1 bis in die Halle)
      let bx0 = 1e9, bx1 = -1e9; for (const it of items[lv]) if (it.k === 'm' && S.z[it.i].u && lvOf(it.i, 'hb') > 0) { bx0 = Math.min(bx0, it.a + 4); bx1 = Math.max(bx1, it.a + tw - 4); }
      if (lv === 0 && bx1 > bx0) { const hl = items[0].find((it) => it.k === 'halle'); bx0 = Math.min(bx0, hl.a + 4); }
      if (bx1 > bx0) { g.strokeStyle = '#5a5f66'; g.lineWidth = 4; g.beginPath(); g.moveTo(bx0, by); g.lineTo(bx1, by); g.stroke(); g.strokeStyle = '#ffc107'; g.lineWidth = 1; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(bx0, by); g.lineTo(bx1, by); g.stroke(); g.setLineDash([]); }
      const tile = (a, fill, top, ic, label, sub, opt = {}) => { const ww = tw - 4, x = a + 2;
        const gr = g.createLinearGradient(0, ty, 0, ty + th); gr.addColorStop(0, top); gr.addColorStop(1, fill); RR(x, ty, ww, th, 8); g.fillStyle = gr; g.fill();
        if (opt.dash) { g.setLineDash([4, 3]); g.strokeStyle = '#ffca28'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); } else { g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.stroke(); }
        const cx = x + ww / 2, fs = Math.max(8, Math.min(12, ww / 5.2)); icon(ic, cx, ty + th * 0.32, Math.min(24, ww * 0.55, th * 0.36), opt.icol || '#fff', 2.2);
        g.textAlign = 'center'; g.fillStyle = opt.tcol || '#fff'; g.font = `700 ${fs}px Fredoka, sans-serif`; g.fillText(label, cx, ty + th * 0.68, ww - 4);
        if (sub) { g.font = `600 ${Math.max(7, fs - 2.5)}px Fredoka, sans-serif`; g.fillStyle = opt.scol || 'rgba(255,255,255,.75)'; g.fillText(sub, cx, ty + th * 0.68 + fs + 1, ww - 4); } };
      for (const it of items[lv]) {
        if (it.k === 'lager') tile(it.a, '#3e352c', '#5a4c3e', 'box', 'Lager', S.lager.length + ' Kisten');
        else if (it.k === 'halle') tile(it.a, '#4a3a2c', '#6a5440', 'train', 'Halle', lvOf(0, 'lab') ? 'mit Labor' : 'Bahnhof');
        else { const i = it.i;
          if (S.z[i].u) { let n = 0; for (const k in S.z[i].lv) if (S.z[i].lv[k] > 0) n++; tile(it.a, hex(ZN[i].spot), lighten(ZN[i].spot, 0.28), EXI[i], ZN[i].name, n + ' Masch.'); }
          else { const gi = i === 5 ? 4 : i - 1, gs = slot(gi, 'gate'), cost = gs ? slotCost(gi, gs, 1) : 0, nx = i === nextGate;
            tile(it.a, '#2c2a28', '#3a3734', 'lock', ZN[i].name, fmt(cost), { dash: nx, icol: nx ? '#ffca28' : '#8a857e', tcol: '#bdb7ae', scol: nx ? '#ffca28' : '#8a857e' }); } } }
      if (P.lv === lv) { const px = mapX(lv, P.x), py = ty + th + 5, t = (performance.now() / 1000) % 1.2;
        g.strokeStyle = `rgba(255,235,59,${1 - t / 1.2})`; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 5 + t * 8, 0, 7); g.stroke();
        g.fillStyle = '#ffeb3b'; g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); g.strokeStyle = '#3a2a00'; g.lineWidth = 1.5; g.stroke(); } });
    // Aufzug zwischen den Ebenen
    if (LIFT.built && rows > 1) { const lx = mapX(0, 123.4), ya = rowY[0] + rh - 8, yb = rowY[1] + 20; g.strokeStyle = '#90a4ae'; g.lineWidth = 3; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(lx, ya); g.lineTo(lx, yb); g.stroke(); g.setLineDash([]); icon('lift', lx + 10, (ya + yb) / 2, 14, '#cfd8dc', 2); }
  }
  function openPanel(t) { tab = t || tab; uiOpen = true; joy.id = null; $('panel').classList.remove('hidden'); renderPanel(); }
  function closePanel() { uiOpen = false; $('panel').classList.add('hidden'); P.walkedOff = true; }
  $('menuBtn').onclick = () => { audioOn(); openPanel(); };
  $('powChip').onclick = () => { audioOn(); openPanel('strom'); };
  $('goalChip').onclick = () => { audioOn(); openPanel('goal'); };
  $('rideBtn').onclick = () => { if (COOP && CO.mit) { CO.mit = null; P.z += 1.2; VEH.cool = 1.5; return; } leaveRide(); };
  $('boardBtn').onclick = () => { if (VEH.near) board(VEH.near.v); };
  $('pclose').onclick = closePanel;
  $('panel').addEventListener('pointerdown', (e) => { if (e.target === $('panel')) closePanel(); });
  $('ptabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; renderPanel(); } };
  const TT = { dash: 'Firma', goal: 'Ziele', up: 'Büro', strom: 'Strom', st: 'Statistik', ipo: 'Börsengang', koop: 'Koop-Firma', opt: 'Einstellungen', dev: 'Dev-Modus' };
  function renderPanel() {
    document.querySelectorAll('#ptabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    $('ptitle').textContent = TT[tab]; const body = $('pbody');
    if (tab === 'dev') return renderDev();
    if (tab === 'koop') return renderKoop(body);
    if (tab === 'goal') return renderGoals(body);
    if (tab === 'dash') return renderDash(body);
    if (tab === 'up') {
      body.innerHTML = `<p class="note" style="margin-top:0">Maschinen baust und verbesserst du direkt in den Minen auf den Feldern davor. Hier im Büro gibt es Ausrüstung für dich.</p>` + UPS.map((u) => { const l = U(u.k), mx = l >= u.max, c = upCost(u);
        return `<div class="up"><div class="ic" style="background:${UPCOL[u.k]}">${svgI(u.icon)}</div><div class="tx"><b>${u.name}</b><span class="lv">Stufe ${l}${mx ? ' (max)' : ''}</span><div class="d">${mx ? 'Voll ausgebaut' : u.d(l)}</div></div><button class="buy" data-u="${u.k}" type="button" ${mx || S.money < c ? 'disabled' : ''}>${mx ? 'MAX' : '<i class="coin"></i>' + fmt(c)}</button></div>`; }).join('');
      body.querySelectorAll('.buy').forEach((b) => (b.onclick = () => { const u = UPS.find((x) => x.k === b.dataset.u), c = upCost(u); if (S.money < c || U(u.k) >= u.max) return; S.money -= c; S.up[u.k] = U(u.k) + 1; sfx('up'); saveLocal(); renderPanel(); }));
    } else if (tab === 'strom') {
      const kl = lvOf(0, 'kw'), capB = kl ? KWCAP[kl - 1] : 0, pct = Math.round(PW.f * 100), bar = (v, mx, col) => `<div style="height:12px;border-radius:6px;background:#eef1e8;overflow:hidden"><div style="height:100%;width:${Math.min(100, (v / Math.max(1, mx)) * 100)}%;background:${col}"></div></div>`;
      let rows = ''; for (let i = 0; i < NZ; i++) { if (!S.z[i].u) continue; let d = 0; for (const sl of SLOTS[i]) { const l = lvOf(i, sl.k); if (l > 0) d += powOf(i, sl.kind, l); } rows += `<tr><td>${ZN[i].name}-Mine</td><td>${d} kW</td></tr>`; }
      if (LIFT.built) rows += '<tr><td>Aufzug</td><td>25 kW</td></tr>';
      if (HOCH.built) rows += '<tr><td>Hochband + Kisten-Aufzug</td><td>10 kW</td></tr>';
      const eco = S.surf ? `<tr><td>Solarfeld (${S.solar | 0} Reihen, ${Math.round(SU.sun * 100)} % Sonne)</td><td>${Math.round(solarKW())} kW</td></tr><tr><td>Windpark (${S.wind | 0} Windräder, ${Math.round(SU.wind * 100)} % Wind)</td><td>${Math.round(windKW())} kW</td></tr>${S.bat ? `<tr><td>Batterien (${S.bat | 0}, ${Math.round((S.batE || 0) / (S.bat * BATCAP) * 100)} % voll)</td><td>${PW.bat > 0 ? '+' + Math.round(PW.bat) + ' kW' : PW.bat < 0 ? 'lädt ' + Math.round(-PW.bat) + ' kW' : '–'}</td></tr>` : ''}` : '';
      body.innerHTML = `<div class="big" style="color:${PW.f < 1 ? '#c62828' : 'var(--ink)'}"><span class="ico" style="width:30px;height:30px;color:#f2c21a;vertical-align:-3px">${svgI('bolt', 2.4)}</span> ${Math.round(Math.min(PW.sup, 1e7))} / ${Math.round(PW.dem)} kW</div>
        <p class="note" style="text-align:center">${PW.f < 1 ? 'Zu wenig Strom: alle Maschinen laufen mit ' + pct + ' % Tempo.' : 'Genug Strom – alles läuft mit voller Kraft.'}</p>
        ${bar(PW.dem, Math.max(PW.sup, PW.dem), PW.f < 1 ? '#e57373' : '#66bb6a')}
        <table class="st"><tr><td>Notstrom-Generator</td><td>${notP()} kW</td></tr>${eco}<tr><td>Kraftwerk ${kl ? 'Stufe ' + kl : '(nicht gebaut)'}</td><td>${kl ? (S.z[0].bunk > 0 && !(R[0].mach.kw && R[0].mach.kw.broken) ? Math.round(kwOut(kl)) : 0) + ' kW' : '–'}</td></tr>
        ${kl ? `<tr><td>Kohle im Bunker</td><td>${Math.floor(S.z[0].bunk)} / ${capB}</td></tr>` : ''}${rows}</table>
        ${kl ? bar(S.z[0].bunk, capB, '#3a3a40') : ''}
        <p class="note">Das Kraftwerk steht in der Kohle-Mine und verbrennt Kohle. Die Weiche am Erzband füllt den Bunker zuerst bis zur Hälfte, du kannst auch selbst Kohle hineinwerfen. Die Öfen brauchen keinen Strom.</p>`;
    } else if (tab === 'st') {
      const zones = S.z.filter((z) => z.u).length, rm = S.rate * 60;
      let mach = 0; for (const z of S.z) for (const k in z.lv) if (z.lv[k] > 0) mach++;
      body.innerHTML = `<table class="st"><tr><td>Geld</td><td>${fmt(S.money)}</td></tr><tr><td>Verdient insgesamt</td><td>${fmt(S.life)}</td></tr><tr><td>Minen offen</td><td>${zones} / ${NZ}</td></tr><tr><td>Maschinen</td><td>${mach}</td></tr>
        <tr><td>Automatische Einnahmen</td><td>${fmt(rm)} / min</td></tr><tr><td>Offline-Einnahmen</td><td>bis ${OFFH[U('off')]} h (50 %)</td></tr><tr><td>Aktien</td><td>${S.aktien} (${xf(aktM())})</td></tr><tr><td>Börsengänge</td><td>${S.ipo || 0}</td></tr>
        <tr><td>Forschung</td><td>${rDone()} / ${Object.keys(RN).length * RMAX} Stufen</td></tr>${CTR.built ? `<tr><td>Aufträge erledigt</td><td>${S.ctr.done | 0}</td></tr>` : ''}${lvOf(0, 'lager') ? `<tr><td>Lager (${LG2.fl.length} Stapler)</td><td>${S.lager.length} / ${lagerCap()} Kisten · ${S.lgSell ? 'Verkaufen' : 'Lagern'}</td></tr><tr><td>Erzbörse</td><td>×${MKT.v.toFixed(2).replace('.', ',')}</td></tr>` : ''}<tr><td>Verkaufspreis</td><td>×${priceM().toFixed(2).replace('.', ',')}</td></tr>${lvOf(0, 'hb') ? `<tr><td>Hauptband Stufe ${hbLv()}</td><td>×${String(HBMUL[hbLv() - 1]).replace('.', ',')} Tempo · +${Math.round((hbBonus() - 1) * 100)} %</td></tr>` : ''}</table>
        <p class="note">Automatische Einnahmen entstehen, wenn Bohrtürme, Greifarme und Öfen zusammen eine ganze Kette ohne dich schaffen. Nur die zählen für die Offline-Einnahmen.</p>`;
    } else if (tab === 'opt') {
      const bt = (id, t, on) => `<button class="buy" id="${id}" type="button" style="flex:1;${on ? 'background:var(--blue)' : 'background:#c9cfc0'}">${t}</button>`;
      body.innerHTML = `<p class="note"><b>Grafik</b></p><div style="display:flex;gap:6px">${bt('gA', 'Auto', gfx === 'auto')}${bt('gL', 'Niedrig', gfx === 'low')}${bt('gM', 'Mittel', gfx === 'mid')}${bt('gH', 'Hoch', gfx === 'high')}</div>
        <p class="note">Niedrig: keine Schatten, weniger Rauch und Funken – für ältere Geräte. Auto stellt bei Ruckeln selbst herunter. Gerade aktiv: ${['Niedrig', 'Mittel', 'Hoch'][Q]}.</p>
        <button class="wide sec" id="musBtn" type="button">Musik: ${get('tycoon.mus', 1) ? 'an' : 'aus'}</button><button class="wide sec" id="sndBtn2" type="button">Ton: ${snd ? 'an' : 'aus'}</button>`;
      const setG = (g, q) => { gfx = g; put('tycoon2.gfx', g); Q = q; applyQ(); renderPanel(); };
      $('gA').onclick = () => setG('auto', isTouch ? 1 : 2); $('gL').onclick = () => setG('low', 0); $('gM').onclick = () => setG('mid', 1); $('gH').onclick = () => setG('high', 2);
      $('musBtn').onclick = () => { put('tycoon.mus', get('tycoon.mus', 1) ? 0 : 1); renderPanel(); }; $('sndBtn2').onclick = () => { $('sndBtn').onclick(); renderPanel(); };
    } else {
      const tot = aktTotal(), gain = Math.max(0, tot - S.aktien), open = S.z[4].u;
      body.innerHTML = `<div class="big"><span class="ico" style="width:32px;height:32px;color:var(--green);vertical-align:-4px">${svgI('chart', 2.6)}</span> ${S.aktien} Aktien</div><p class="note" style="text-align:center">Aktien-Bonus jetzt: <b>${xf(aktM())}</b> auf alle Verkäufe – nach dem Börsengang ${xf(aktM(Math.max(S.aktien, tot)))}. Mehr Aktien helfen immer, aber jede bringt etwas weniger.</p>
        <table class="st"><tr><td>Verdient insgesamt</td><td>${fmt(S.life)}</td></tr><tr><td>Neue Aktien beim Börsengang</td><td>+${gain}</td></tr><tr><td>Nächste Aktie bei</td><td>${fmt(2e6 * Math.pow(tot + 1, 2))}</td></tr></table>
        <p class="note">Beim Börsengang fängst du von vorne an: Geld, Minen, Maschinen und Upgrades sind weg (die Nachtschicht bleibt). Dafür bekommst du die neuen Aktien und alles bringt mehr Geld. ${open ? '' : '<b>Erst möglich, wenn die Diamant-Mine offen ist.</b>'}</p>
        <button class="wide" id="ipoBtn" type="button" ${open && gain >= 1 ? '' : 'disabled'}>Börsengang (+${gain} Aktien${NEW ? ', +' + (1 + Math.floor(Math.sqrt(gain))) + ' Ruhm' : ''})</button>${perkHtml()}`;
      perkBind();
      $('ipoBtn').onclick = () => { if (!confirm('Wirklich an die Börse? Du fängst mit +' + gain + ' Aktien von vorne an.')) return; doIpo(); };
    }
  }
  function renderDev() {
    const b = $('pbody'), btn = (id, t) => `<button class="wide sec" id="${id}" type="button" style="margin-top:6px">${t}</button>`;
    const row = (h) => `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${h}</div>`, sm = (id, t, on) => `<button class="buy" id="${id}" type="button" style="flex:1;${on ? 'background:var(--blue)' : ''}">${t}</button>`;
    b.innerHTML = `<button class="wide" id="dvToggle" type="button" style="background:${dev ? '#c62828' : 'var(--blue)'}">Dev-Modus: ${dev ? 'AN' : 'AUS'}</button>
      <p class="note">${dev ? 'Eigener Test-Spielstand (nur auf diesem Gerät). Kein Cloud-Speichern, keine Rangliste, keine XP.' : 'Beim Einschalten startet ein eigener Test-Spielstand. Dein echter Spielstand bleibt unberührt.'}</p>`;
    if (dev) b.innerHTML += `<p class="note"><b>Geld</b></p>${row(sm('dv1', '+1 K') + sm('dv2', '+1 Mio') + sm('dv3', '+1 Mrd') + sm('dvInf', 'Unendlich: ' + (devInf ? 'an' : 'aus'), devInf))}
      <p class="note"><b>Tempo</b></p>${row([1, 3, 10].map((t) => sm('dvT' + t, '×' + t, TS === t)).join(''))}
      <p class="note"><b>Teleport</b></p>${row(ZN.map((z, i) => sm('dvP' + i, z.name, false)).join(''))}
      ${btn('dvTut', 'Tutorial überspringen')}${btn('dvGates', 'Alle Minen + Aufzug freischalten')}${btn('dvAll', 'Alles kaufen (Stufe 1)')}${btn('dvMax', 'Alle Maschinen Stufe 5')}
      ${row(sm('dvPow', 'Strom unendlich: ' + (devPow ? 'an' : 'aus'), devPow) + sm('dvBrk', 'Panne auslösen') + sm('dvFix', 'Alles reparieren'))}
      ${row(sm('dvRes', 'Forschung fertig') + sm('dvResAll', 'Alles erforscht'))}
      ${row(sm('dvCtr', 'Auftrag sofort') + sm('dvCtrFull', 'LKW sofort voll') + sm('dvLager', 'Lager füllen'))}
      ${row(sm('dvEvC', 'Einsturz') + sm('dvEvG', 'Grubengas') + sm('dvEvI', 'Investor') + sm('dvEvR', 'Goldrausch') + sm('dvEvX', 'Ereignis aus'))}
      ${row(sm('dvUpMax', 'Büro max') + sm('dvAkt', '+5 Aktien') + sm('dvIpo', 'Börsengang') + sm('dvOff', 'Offline-Fenster'))}
      ${btn('dvReset', 'Test-Spielstand zurücksetzen')}`;
    const on = (id, f) => { const e = $(id); if (e) e.onclick = () => { f(); sfx('up'); renderDev(); }; };
    $('dvToggle').onclick = () => { saveLocal(); try { sessionStorage.setItem('tycoon2.dev', dev ? '0' : '1'); } catch (e) {} reloading = true; location.reload(); };
    on('dv1', () => (S.money += 1e3)); on('dv2', () => (S.money += 1e6)); on('dv3', () => (S.money += 1e9)); on('dvInf', () => (devInf = !devInf));
    for (const t of [1, 3, 10]) on('dvT' + t, () => (TS = t));
    const allGates = () => { for (let j = 0; j < NZ - 1; j++) { const g = slot(j, 'gate'); if (S.z[j].u && g && !lvOf(j, 'gate')) buy(j, g); } };
    ZN.forEach((z, i) => on('dvP' + i, () => { if (!S.z[i].u) allGates(); P.lv = LVL(i); P.x = CX(i) + L.spawn[0]; P.z = CZ(i) + L.spawn[1]; camT.set(P.x, 0, P.z); setLevel(P.lv); closePanel(); }));
    on('dvGates', allGates);
    on('dvTut', () => { S.tut = 9; S.tips = ~0; toast('Tutorial übersprungen.'); renderPanel(); });
    on('dvAll', () => { for (let i = 0; i < NZ; i++) if (S.z[i].u) for (const k of SEQ) { const sl = slot(i, k); if (sl && !lvOf(i, k) && slotReady(i, sl)) buy(i, sl); } S.tut = 9; });
    on('dvMax', () => { for (let i = 0; i < NZ; i++) if (S.z[i].u) for (const sl of SLOTS[i]) { if (sl.kind === 'gate' || sl.kind === 'lift') continue; while (lvOf(i, sl.k) < sl.max && slotReady(i, sl)) { S.z[i].lv[sl.k] = lvOf(i, sl.k) + 1; setMachine(i, sl.k); } } S.tut = 9; });
    on('dvPow', () => (devPow = !devPow));
    on('dvBrk', () => { const z = zoneOfP(); if (z < 0) return; const list = Object.values(R[z].mach).filter((e) => e.m && !e.broken); if (list.length) breakDown(list[Math.floor(Math.random() * list.length)]); });
    on('dvFix', () => { for (const r of R) for (const k in r.mach) if (r.mach[k].broken) repaired(r.mach[k]); });
    on('dvRes', () => { if (S.res.cur) S.res.cur.end = Date.now(); });
    on('dvResAll', () => { for (const id in RN) S.res.r[id] = RMAX; S.res.cur = null; });
    on('dvCtr', () => { if (!BAHN.built) return toast('Erst den Bahnhof bauen.'); if (!lvOf(0, 'ctr')) buy(0, slot(0, 'ctr'));
      if (!S.ctr.cur) { if (!S.ctr.offers.length) S.ctr.offers.push(genOffer(1) || { sz: 1, items: [{ p: 0, need: 40, got: 0 }], v: 40 * ZN[0].val, rush: 240 }); ctrAccept(0); }
      Object.assign(CTR.tr, { st: 'park', x: CT.park, door: 1, ld: S.ctr.cur.ld }); });
    const evF = (k) => { evDrop(); EV.gap = 0; if (!evStart(k)) toast('Geht gerade nicht (dafür fehlt noch etwas).'); closePanel(); };
    on('dvEvC', () => evF('cave')); on('dvEvG', () => evF('gas')); on('dvEvI', () => evF('inv')); on('dvEvR', () => evF('gold')); on('dvEvX', () => evDrop());
    on('dvLager', () => { if (!lvOf(0, 'lager')) return toast('Erst die Lagerhalle bauen.'); { const fs = freeSlots(lagerCap()); for (const s2 of fs) S.lager.push({ p: 0, n: 40, a: 40, s: s2 }); } });
    on('dvCtrFull', () => { const cur = S.ctr.cur; if (!cur) return; for (const it of cur.items) { while (cur.ld.length < 40 && it.got < it.need) { it.got += Math.max(1, Math.ceil(it.need / 4)); cur.ld.push(it.p); } it.got = it.need; } ctrFinish(); });
    on('dvUpMax', () => { for (const u of UPS) S.up[u.k] = u.max; });
    on('dvAkt', () => (S.aktien += 5));
    on('dvIpo', () => { if (confirm('Test-Börsengang?')) doIpo(); });
    on('dvOff', () => { closePanel(); const r = S.rate; S.rate = Math.max(S.rate, 20); offline(Date.now() - 3 * 3600e3, true); S.rate = r; });
    on('dvReset', () => { if (!confirm('Test-Spielstand löschen?')) return; reloading = true; try { localStorage.removeItem(KEY.dev); } catch (e) {} location.reload(); });
  }
  function doIpo(reset) { if (COOP && CO.role === 'guest') { if (CO.mode) { coopSend({ k: 'c', c: 'ipo' }); toast('Der Börsengang wird beim Host ausgeführt …'); } return; } const keep = { reset, gw: S.gw, perk: S.perk, ruhm: (S.ruhm | 0) + (NEW && !reset ? 1 + Math.floor(Math.sqrt(Math.max(0, aktTotal() - S.aktien))) : 0), aktBase: S.aktBase || 0, life: S.life, aktien: reset ? S.aktien : Math.max(S.aktien, aktTotal()), up: S.up, ipo: S.ipo, tips: S.tips, res: S.res, recBase: S.recBase, ach: S.ach, q: S.q, cnt: S.cnt, achInit: S.achInit }; if (!reset) xp(60); S = fresh(keep); P.lv = 0; P.x = L.spawn[0]; P.z = L.spawn[1]; for (const r of R) { r.belt = []; r.rut = []; r.lore.load = {}; r.lore.cr = []; r.dq = []; for (const k in r.mach) if (r.mach[k].a) r.mach[k].a.n = 0; } CR[0] = []; CR[1] = []; CR[2] = []; LIFT.q = []; LIFT.up = []; FLYC.length = 0; MAIL.length = 0; CTR.rack[0] = []; CTR.rack[1] = []; CTR.carry.length = 0; CTR.slide.length = 0; for (const f of LG2.fl) f.load = null; for (const k in PAYP) PAYP[k].acc = 0; saveLocal(); saveCloud(); reloading = true; location.reload(); }

  // ---------- Speichern ----------
  function snapshot() {
    const o = JSON.parse(JSON.stringify(S)); o._t = Date.now(); o.pos = [+P.x.toFixed(2), +P.z.toFixed(2)]; o.plv = P.lv;
    // Fahrzeuge (Dev) mit Position und Ladung; wer gerade fährt, wird neben dem Fahrzeug gespeichert (nie auf dem Gleis)
    { const v = {}, r2 = (n) => +(+n).toFixed(2); if (VEH.dr) v.dr = { x: r2(VEH.dr.x) }; if (VEH.bo) v.bo = { x: r2(VEH.bo.x), z: r2(VEH.bo.z), lv: VEH.bo.lv, ang: r2(VEH.bo.ang) };
      if (VEH.fk) v.fk = { x: r2(VEH.fk.x), z: r2(VEH.fk.z), ang: r2(VEH.fk.ang), load: VEH.fk.load.map((c) => ({ p: c.p, n: c.n, a: c.a || 0, t: c.t || 0 })) }; o.veh = v;
      const d = P.ride; if (d) { if (d.k === 'dr') o.pos = [r2(d.x), 6.6]; else if (d.k === 'bo' || d.k === 'fk') o.pos = [r2(d.x), r2(Math.min(LZ[P.lv] + 7.0, d.z + 1.4))]; else if (d.k === 'tr') o.pos = [CT.lane, CT.park + 1.2]; }
      o.pos[1] = Math.min(LZ[P.lv] + 7.2, o.pos[1]); }
    // Teile unterwegs werden beim Speichern gutgeschrieben
    R.forEach((r, i) => { const z = o.z[i];
      for (const b of r.belt) { z.inA += b.a; z.inP += b.n - b.a; }
      for (const b of r.rut) { z.dk[b.p] = (z.dk[b.p] || 0) + b.n; z.dkA += b.a; }
      for (const k in r.mach) { const e = r.mach[k]; if (e.a && e.a.n > 0) { if (e.kind === 'arm') z.inA += e.a.n; else z.outA += e.a.n; } }
      for (const p in r.lore.load) z.dk[p] = (z.dk[p] || 0) + r.lore.load[p];
      for (const c of [...r.dq, ...r.lore.cr]) { z.dk['p' + c.p] = (z.dk['p' + c.p] || 0) + c.n; z.dkA += c.a; }
    });
    for (const lv of [0, 1, 2]) for (const c of CR[lv]) o.money += crateVal(c);
    for (const q of LIFT.q) o.money += crateVal(q.c);
    for (const c of [...LIFT.up, ...FLYC.map((fc) => fc.c)]) o.money += crateVal(c);
    for (const m of MAIL) o.money += m.v;
    o.money += PAYP.crane.acc + PAYP.shaft.acc + PAYP.lager.acc;
    for (const c of [...CTR.rack[0], ...CTR.rack[1], ...CTR.carry, ...CTR.slide.map((q) => q.c)]) o.money += crateVal(c);
    for (const f of LG2.fl) if (f.load) { if (f.load.cr) for (const c of f.load.cr) o.money += crateVal(c); else { const z = o.z[+f.load.p.slice(1)]; z.dk[f.load.p] = (z.dk[f.load.p] || 0) + f.load.n; z.dkA += f.load.a; } }
    return o;
  }
  let reloading = false, pendingToast = null;
  function saveLocal() { if (reloading || GALLERY) return; S._t = Date.now(); put(dev ? KEY.dev : KEY.local, snapshot()); }
  function saveCloud(force) { if (reloading || GALLERY) return; if (COOP) { if (CO.role === 'host') { put(KEY.local, snapshot()); coopSave(!!force); } return; } if (dev) return saveLocal(); const s = snapshot(); put(KEY.local, s); put(KEY.save, s); const r = Math.floor(S.life - (S.recBase || 0)); if (r > get(KEY.rec, 0)) put(KEY.rec, r); } // Rekord = Verdienst seit dem Rekord-Reset
  function load() {
    const a = get(dev ? KEY.dev : KEY.local, null), b = dev ? null : get(KEY.save, null), sv = a && b ? ((a._t || 0) >= (b._t || 0) ? a : b) : a || b;
    if (!sv || sv.v !== 2 || !Array.isArray(sv.z)) return null;
    const base = fresh(); Object.assign(base, sv); base.up = Object.assign({}, sv.up || {}); base.bag = Object.assign({}, sv.bag || {});
    { const sr = sv.res && typeof sv.res === 'object' ? sv.res : {}, r = {}; for (const id in RN) { const v = (sr.r && sr.r[id]) | 0; if (v > 0) r[id] = Math.min(RMAX, v); }
      const c = sr.cur; base.res = { r, cur: c && RN[c.id] && c.end > 0 && c.rk >= 1 && c.rk <= RMAX ? { id: c.id, rk: c.rk | 0, end: +c.end, dur: +c.dur || 60 } : null }; }
    { const c = sv.ctr && typeof sv.ctr === 'object' ? sv.ctr : {}, okI = (it) => it && Number.isInteger(it.p) && it.p >= 0 && it.p < NZ && it.need > 0;
      const okO = (o) => o && o.sz >= 0 && o.sz <= 2 && Array.isArray(o.items) && o.items.length > 0 && o.items.every(okI) && o.v > 0 && o.rush > 0, rt = {};
      if (c.rt && typeof c.rt === 'object') for (const p in c.rt) { const q = c.rt[p]; if (+p >= 0 && +p < NZ && q) rt[p] = { g: Math.max(0, +q.g || 0), n: Math.max(0, +q.n || 0) }; }
      const cu = okO(c.cur) ? { sz: c.cur.sz, items: c.cur.items.map((it) => ({ p: it.p, need: it.need, got: Math.max(0, +it.got || 0) })), v: c.cur.v, rush: c.cur.rush, el: Math.max(0, +c.cur.el || 0), ld: Array.isArray(c.cur.ld) ? c.cur.ld.filter((p) => p >= 0 && p < NZ).slice(0, 200) : [], exc: Math.max(0, +c.cur.exc || 0) } : null;
      base.ctr = { offers: (Array.isArray(c.offers) ? c.offers : []).filter(okO).slice(0, 3), cur: cu, done: c.done | 0, offT: Math.max(0, +c.offT || 0), rt }; }
    base.z = ZN.map((zn, i) => { const z = Object.assign(fresh().z[i], sv.z[i] || {}); z.lv = Object.assign({ o1: 1 }, z.lv || {}); z.paid = Object.assign({}, z.paid || {}); z.dk = Object.assign({}, z.dk || {}); z.hop = [0, 1, 2, 3, 4, 5].map((k) => Math.max(0, +((sv.z[i] && sv.z[i].hop && sv.z[i].hop[k]) || 0))); return z; });
    // Reparatur: Stufen über dem Maximum (alter Fehler beim Stehenbleiben auf dem Feld) zurücksetzen und erstatten
    let fix = 0;
    base.z.forEach((z, i) => { for (const sl of SLOTS[i]) { const g = sl.kind === 'gate' || sl.kind === 'lift', k = g ? 'gate' : sl.k, mx = g ? 1 : sl.max, l = z.lv[k] | 0;
      if (l > mx) { if (!g) for (let n = mx + 1; n <= l; n++) fix += slotCost(i, sl, n); z.lv[k] = mx; }
      if ((z.lv[k] | 0) >= mx && z.paid[sl.k] > 0) { fix += z.paid[sl.k]; delete z.paid[sl.k]; } } });
    if (fix > 0) { base.money += fix; pendingToast = 'Fehler behoben – ' + fmt(fix) + ' zurückerstattet'; }
    { let back = 0; base.z.forEach((z, i) => { const l = z.lv.sp | 0; for (let n = 1; n <= l; n++) back += 700 * ZN[i].F * Math.pow(3, n - 1); back += z.paid.sp || 0; delete z.lv.sp; delete z.paid.sp; delete z.sp; });
      if (!sv.aktR1) { if ((base.aktien | 0) > 0) pendingToast = 'Alle Aktien wurden zurückgesetzt (du hattest ' + base.aktien + '). Geld und Spielstand bleiben – neue Aktien gibt es beim nächsten Börsengang für den Verdienst ab jetzt.'; base.aktien = 0; base.aktBase = +base.life || 0; base.aktR1 = 1; base.aktBal = 1; }
      if (!base.aktBal && base.aktien > 10) { const w = (base.res.r || {}).w_akt | 0, ol = 1 + (0.1 + 0.01 * w) * base.aktien, nw = aktF(base.aktien, w), f = Math.min(1, nw / ol);
        // Rekord im gleichen Verhältnis kürzen wie die Bestenliste auf dem Server
        if (f < 1) base.recF = f;
        pendingToast = 'Der Aktien-Bonus wurde neu ausbalanciert: jetzt ' + xf(nw) + ' statt ' + xf(ol) + (f < 1 ? '. Dein Rekord wurde im gleichen Verhältnis angepasst.' : '.'); } base.aktBal = 1;
      if (back > 0) { base.money += back; pendingToast = 'Die Sondergebäude wurden entfernt – ' + fmt(back) + ' zurückerstattet.'; } }
    { // Fehler vom 13.12.: In der Kohle-Mine tauchte kurz ein Feld „2. Ofen“ auf (lag auf dem Kraftwerk) – entfernen und erstatten
      const z = base.z[0], l = z.lv.o2 | 0; let back = z.paid.o2 || 0; for (let n = 1; n <= l; n++) back += Math.round(900 * ZN[0].F * Math.pow(3, n - 1));
      if (l || z.paid.o2) { delete z.lv.o2; delete z.paid.o2; base.money += back; pendingToast = 'Fehler behoben: Der 2. Ofen in der Kohle-Mine war ein Versehen – ' + fmt(back) + ' zurückerstattet.'; } }
    if (!dev && get(KEY.rec, null) === null) { const w = (base.res.r || {}).w_akt | 0, A = base.aktien | 0, f = A > 0 ? Math.min(1, (1 + 2 * (1 + 0.1 * w) * Math.log2(1 + A / 10)) / (1 + (0.1 + 0.01 * w) * A)) : 1; put(KEY.rec, Math.floor((+get('tycoon3.rec', 0) || 0) * f)); }
    if (!(base.z[0].lv.ctr > 0)) base.ctr.cur = null;
    // 3.0: Zähler, Erfolge, Tagesaufgaben, Verlauf (alte Stände bekommen ihre schon erreichten Erfolge still nachgetragen)
    base.cnt = sv.cnt && typeof sv.cnt === 'object' ? sv.cnt : {}; base.ach = sv.ach && typeof sv.ach === 'object' ? sv.ach : {};
    base.q = sv.q && typeof sv.q === 'object' && Array.isArray(sv.q.list) ? sv.q : null; base.hist = Array.isArray(sv.hist) ? sv.hist.slice(-60) : []; base.achInit = sv.achInit ? 1 : 0;
    { const v = sv.veh && typeof sv.veh === 'object' ? sv.veh : {}, ok = (n) => Number.isFinite(+n), out = {};
      if (v.dr && ok(v.dr.x)) out.dr = { x: +v.dr.x };
      if (v.bo && ok(v.bo.x) && ok(v.bo.z) && (v.bo.lv === 0 || v.bo.lv === 1)) out.bo = { x: +v.bo.x, z: +v.bo.z, lv: v.bo.lv, ang: ok(v.bo.ang) ? +v.bo.ang : 0 };
      if (v.fk && ok(v.fk.x) && ok(v.fk.z)) out.fk = { x: +v.fk.x, z: +v.fk.z, ang: ok(v.fk.ang) ? +v.fk.ang : 0, load: (Array.isArray(v.fk.load) ? v.fk.load : []).filter((c) => c && Number.isInteger(c.p) && c.p >= 0 && c.p < NZ && c.n > 0).slice(0, 4).map((c) => ({ p: c.p, n: +c.n, a: +c.a || 0, t: [0, 1, 2].includes(c.t) ? c.t : 0 })) };
      base.veh = out; }
    base.recBase = Number.isFinite(sv.recBase) ? sv.recBase : +sv.life || 0; // alte Stände: Rekord zählt ab jetzt
    UPDH = !sv.upd3 && (+sv.life || 0) > 0; base.upd3 = 1;
    if (base.recF) { const rec = Math.max(0, base.life - base.recBase); base.recBase = base.life - rec * base.recF; delete base.recF; } // Aktien-Bremse: Rekord kürzen
    { const used = new Set(); base.lager = (Array.isArray(sv.lager) ? sv.lager : []).filter((c) => c && Number.isInteger(c.p) && c.p >= 0 && c.p < NZ && c.n > 0).slice(0, TM.LAGERSLOTS.length).map((c) => ({ p: c.p, n: +c.n, a: Math.max(0, Math.min(+c.n, +c.a || 0)), s: Number.isInteger(c.s) && c.s >= 0 && c.s < TM.LAGERSLOTS.length && !used.has(c.s) ? (used.add(c.s), c.s) : -1 }));
      for (const c of base.lager) if (c.s < 0) { let k = 0; while (used.has(k)) k++; c.s = k; used.add(k); } }
    return base;
  }
  // Einmaliger Hinweis nach dem großen Update: Neustart empfohlen (Aktien, Forschung und Erfolge bleiben)
  let UPDH = false;
  function updHint() {
    $('dbody').innerHTML = `<div style="display:grid;place-items:center"><span class="ico" style="width:48px;height:48px;color:#43a047">${svgI('trophy', 2)}</span></div><h2 style="text-align:center;margin:4px 0">Großes Update!</h2>
      <p style="text-align:center;margin:6px 0">Der Erz-Tycoon hat viele Neuerungen: Minen-Aufgaben, neue Erfolge, Ziele, Ereignisse und einen neu ausbalancierten Aktien-Bonus.</p>
      <p class="note" style="text-align:center"><b>Reset empfohlen</b>, um das komplette Update von Anfang an zu sehen. Geld, Minen und Maschinen fangen neu an – <b>Aktien (${S.aktien}), Forschung und Erfolge bleiben</b>. Neue Aktien gibt es dabei nicht.</p>
      <button class="wide" id="updReset" type="button">Neu starten (empfohlen)</button><button class="wide" id="updKeep" type="button" style="margin-top:8px;background:#eef1e8;color:var(--ink)">Weiterspielen</button>`;
    $('dlg').classList.remove('hidden'); uiOpen = true;
    $('updKeep').onclick = () => { $('dlg').classList.add('hidden'); uiOpen = false; saveLocal(); };
    $('updReset').onclick = () => { if (!confirm('Wirklich neu starten? Geld, Minen und Maschinen sind dann weg, Aktien, Forschung und Erfolge bleiben.')) return; doIpo(true); };
  }
  function offline(prevT, force) {
    if (dev && !force) return; if (COOP && CO.role === 'guest') return;
    const el = (Date.now() - (prevT || Date.now())) / 1000; if (el < 60 || !(S.rate > 0)) return;
    const capS = OFFH[U('off')] * 3600, used = Math.min(el, capS), share = 0.5 + 0.05 * rs('w_off'), gain = Math.floor(S.rate * used * share); if (gain < 1) return;
    const h = Math.floor(el / 3600), m = Math.floor((el % 3600) / 60);
    $('dbody').innerHTML = `<div style="display:grid;place-items:center"><span class="ico" style="width:48px;height:48px;color:#5c6bc0">${svgI('moon', 2)}</span></div><h2 style="text-align:center;margin:4px 0">Willkommen zurück!</h2>
      <p style="text-align:center;margin:6px 0">Du warst ${h ? h + ' h ' : ''}${m} min weg. Deine Maschinen haben weitergearbeitet:</p>
      <div class="big"><i class="coin" style="transform:scale(1.4);margin:0 10px;vertical-align:4px"></i> ${fmt(gain)}</div>
      <p class="note" style="text-align:center">${el > capS ? 'Gezählt werden höchstens ' + OFFH[U('off')] + ' h – mehr mit dem Upgrade „Nachtschicht“. ' : ''}Offline gibt es ${Math.round(share * 100)} % der automatischen Einnahmen.</p>
      <button class="wide" id="offOk" type="button">Einsammeln</button>`;
    $('dlg').classList.remove('hidden'); uiOpen = true;
    $('offOk').onclick = () => { audioOn(); S.money += gain; S.life += gain; sfx('coin'); $('dlg').classList.add('hidden'); uiOpen = false; saveLocal(); };
  }

  // ---------- Ebene wechseln ----------
  function setLevel(lv) {
    ensureLevel(lv); LG.forEach((g, k) => (g.visible = k === lv)); const th = lv === SURF ? null : themeOf(lv);
    if (lv === SURF) { hemi.color.setHex(0xfff4e0); hemi.groundColor.setHex(0x3a5a2a); sun.color.setHex(0xfff0d8); return; }
    scene.background.setHex(0x0e0c0b); scene.fog.color.setHex(0x0e0c0b); scene.fog.near = 26; scene.fog.far = 58; hemi.intensity = 0.72; sun.intensity = 0.42; sun.color.setHex(0xcfd8ff); headLamp.intensity = 1.15;
    hemi.color.setHex(th ? th.hemi : lv ? 0xffc9a8 : 0xffe6c4); hemi.groundColor.setHex(th ? th.hg : lv ? 0x2a1210 : 0x2a2018); headLamp.color.setHex(th ? th.lamp : lv ? 0xffb06a : 0xffc27a);
    for (const l of zoneLamps) l.color.setHex(th ? th.lamp : lv ? 0xff8a4a : 0xffd29a);
  }

  // ---------- Koop-Firma: 2 Spieler, gemeinsamer Spielstand in der Datenbank ----------
  // Wer zuerst da ist, ist Host: rechnet die Welt, speichert alle 20 s. Der Gast rechnet sichtbar mit, übernimmt aber jede Sekunde
  // den Stand des Hosts und schickt seine eigenen Änderungen (Geld, Erz, Felder, …) als Unterschiede zurück.
  const FLOGO = ['⛏', '💎', '⚙', '⭐', '🔥', '🦅', '⚡', '🏔', '👑', '🐉', '🍀', '🚂'], FCOL = ['#2f7de0', '#e53935', '#43a047', '#ff8f00', '#8e24aa', '#00acc1', '#f2c21a', '#6d4c41', '#ec407a', '#37474f'];
  const CO = { role: '', firm: null, on: false, mode: '', pc: null, dc: null, last: 0, pend: {}, pendN: 0, sendT: 0, snapT: 0, saveT: 0, hbT: 0, other: null, av: null, tag: null, mit: null, relayQ: [], unack: [], dq: 0, gack: 0, relayState: '', busy: false, closed: false, lastSnap: '' };
  const capi = async (d) => { const r = await fetch('/api/arcadia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, code: window.Arcadia && Arcadia.code }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; };
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }], iceCandidatePoolSize: 4 };
  const csleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  function coopFail(msg) { document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:rgba(10,8,6,.9);color:#fff;font:600 18px Fredoka,sans-serif;text-align:center;padding:20px"><div>${msg}<br><br><a href="/tycoon/" style="color:#ffd27a">Zurück zum eigenen Spielstand</a></div></div>`); }
  async function coopBoot() {
    if (!window.Arcadia || !Arcadia.code) { coopFail('Für die Koop-Firma brauchst du ein Arcadia-Konto.'); return false; }
    try { const h = await capi({ action: 'firm_host' }); CO.firm = h.firm; CO.role = h.host === 'me' ? 'host' : 'guest';
      const l = await capi({ action: 'firm_load' }); if (l.save) { const sv = JSON.parse(l.save); sv._t = l.t || sv._t;
        // einmalige Gutschrift: 800 Mrd für die Firma „P&P GmbH“ (18.12.), nur der Host bucht sie, damit sie gespeichert wird
        if (CO.role === 'host' && CO.firm && String(CO.firm.name).toLowerCase().replace(/\s+/g, '') === 'p&pgmbh' && !sv.gift800) { sv.money = (+sv.money || 0) + 8e11; sv.gift800 = 1; CO.gift = 1; }
        put(KEY.local, sv); } else { try { localStorage.removeItem(KEY.local); } catch (e) {} }
      try { localStorage.removeItem(KEY.save); } catch (e) {}
      return true; } catch (e) { coopFail(e.message === 'Du bist in keiner Firma.' ? 'Du bist in keiner Koop-Firma. Gründe eine im Menü unter „Koop“.' : 'Koop-Firma konnte nicht geladen werden: ' + e.message); return false; }
  }
  // Zahlen des Spielstands, die der Gast selbst verändern kann
  function coopFlat() { const o = { m: S.money, lg: S.lgSell ? 1 : 0 };
    S.z.forEach((z, i) => { for (const k of ['inP', 'inA', 'outA', 'outP', 'dkA', 'bunk', 'cash', 'hm', 'fx', 'sold']) if (z[k]) o[i + '.' + k] = +z[k] || 0;
      z.hop.forEach((v, k) => { if (v) o[i + '.h' + k] = v; }); for (const k in z.dk) if (z.dk[k]) o[i + '.d.' + k] = z.dk[k]; for (const k in z.paid) if (z.paid[k]) o[i + '.p.' + k] = z.paid[k]; for (const k in z.lv) if (z.lv[k]) o[i + '.l.' + k] = z.lv[k]; });
    for (const k in S.cnt) if (typeof S.cnt[k] === 'number') o['c.' + k] = S.cnt[k]; return o; }
  function coopDiff(a, b) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = (b[k] || 0) - (a[k] || 0); if (Math.abs(d) > 1e-9) { CO.pend[k] = (CO.pend[k] || 0) + d; CO.pendN++; } } }
  function coopApply(d) {
    for (const k in d) { const v = +d[k]; if (!Number.isFinite(v)) continue;
      if (k === 'm') { S.money = Math.max(0, S.money + v); continue; } if (k === 'lg') { S.lgSell = v > 0; continue; }
      if (k.startsWith('c.')) { const c = k.slice(2); S.cnt[c] = (S.cnt[c] || 0) + v; continue; }
      const [is, f, sub] = k.split('.'), i = +is, z = S.z[i]; if (!z) continue;
      if (f === 'l') { if (v > 0) { const sl = slot(i, sub); if (sl && !maxed(i, sl)) buy(i, sl); } continue; }
      if (f === 'd') { z.dk[sub] = Math.max(0, (z.dk[sub] || 0) + v); continue; }
      if (f === 'p') { const n = Math.max(0, (z.paid[sub] || 0) + v); if (n > 0) z.paid[sub] = n; else delete z.paid[sub]; continue; }
      if (/^h\d$/.test(f)) { z.hop[+f[1]] = Math.max(0, (z.hop[+f[1]] || 0) + v); continue; }
      z[f] = Math.max(0, (+z[f] || 0) + v); }
  }
  // Gast: Stand des Hosts übernehmen und fehlende Gebäude nachbauen
  function coopSync(s) {
    if (!s || !Array.isArray(s.z)) return; const prev = S, bag = S.bag; S = s; S.bag = bag; delete S.pos; delete S.plv;
    CO.hm = s.money; CO.hl = s.life; CO.hr = s.rate; CO.hat = performance.now();
    // kleine Abweichungen bei Zählern behalten, damit Trichter und Bänder nicht zittern
    S.z.forEach((z, i) => { const pz = prev.z[i]; if (!pz) return; for (const k of ['inA', 'inP', 'outA', 'outP', 'bunk']) if (Math.abs((z[k] || 0) - (pz[k] || 0)) <= 2) z[k] = pz[k]; if (Array.isArray(pz.hop)) z.hop = z.hop.map((v, k) => (Math.abs(v - (pz.hop[k] || 0)) <= 2 ? pz.hop[k] : v)); });
    // eigene Änderungen, die der Host noch nicht verbucht hat, wieder draufrechnen (sonst würde z. B. ein Feld doppelt gekauft)
    CO.unack = CO.unack.filter((u) => u.q > (s.ack | 0)); for (const u of CO.unack) coopApplyLocal(u.d); coopApplyLocal(CO.pend);
    for (let i = 0; i < NZ; i++) { const z = S.z[i], pz = prev.z[i] || { lv: {} }; if (!z) continue;
      if (z.u && !R[i].built) { ensureLevel(LVL(i)); buildZone(i); }
      if (!R[i].built) continue;
      for (const sl of SLOTS[i]) { const k = sl.k, a = (pz.lv && pz.lv[k]) | 0, b = (z.lv && z.lv[k]) | 0; if (b <= a) continue;
        if (sl.kind === 'gate') openGate(i); else if (sl.kind === 'lift') { openGate(i); if (i === 4) buildLiftHalls(); else buildDeepLift(LVL(i)); } else { setMachine(i, k); if (k === 'hb') buildHB(i); } } }
    if (S.surf) { buildSurfHall(); surfSync(); }
  }
  function coopApplyLocal(d) { for (const k in d) { const v = d[k]; if (k === 'm') S.money = Math.max(0, S.money + v); else if (k.startsWith('c.')) { const c = k.slice(2); S.cnt[c] = (S.cnt[c] || 0) + v; } else if (k === 'lg') S.lgSell = v > 0; else if (/\.l\./.test(k)) { const [is, , sub] = k.split('.'), z = S.z[+is]; if (z) z.lv[sub] = Math.max(0, (z.lv[sub] | 0) + v); } else { const [is, f, sub] = k.split('.'), z = S.z[+is]; if (!z) continue; if (f === 'd') z.dk[sub] = Math.max(0, (z.dk[sub] || 0) + v); else if (f === 'p') z.paid[sub] = Math.max(0, (z.paid[sub] || 0) + v); else if (/^h\d$/.test(f)) z.hop[+f[1]] = Math.max(0, z.hop[+f[1]] + v); else z[f] = Math.max(0, (+z[f] || 0) + v); } } }
  // Nachrichten
  function coopMyPos() { const rd = P.ride; return { k: 'p', x: +P.x.toFixed(2), z: +P.z.toFixed(2), lv: P.lv, a: +P.ang.toFixed(2), w: P.walk ? 1 : 0, wk: P.work ? 1 : 0, rv: rd && rd.k !== 'tr' ? { k: rd.k, x: +rd.x.toFixed(2), z: +(rd.k === 'dr' ? L.loreZ : rd.z || 0).toFixed(2), a: +(rd.ang || 0).toFixed(2), v: +(rd.v || 0).toFixed(2), lv: rd.lv || 0 } : null, mit: CO.mit || null, n: (window.Arcadia && Arcadia.name) || 'Kollege' }; }
  function coopSend(m) { if (CO.mode === 'rtc' && CO.dc && CO.dc.readyState === 'open') { try { CO.dc.send(JSON.stringify(m)); } catch (e) {} } else if (CO.mode === 'relay') { if (CO.role === 'guest') { CO.relayQ.push(JSON.stringify(m)); if (CO.relayQ.length > 40) CO.relayQ.splice(0, CO.relayQ.length - 40); } else { if (m.k === 's') CO.lastSnap = m; else if (m.k === 'p') CO.relayP = m; else { const E = CO.relayE || (CO.relayE = []); E.push({ id: (CO.eid = (CO.eid || 0) + 1), m }); if (E.length > 30) E.shift(); } CO.relayState = JSON.stringify({ k: 'b', p: CO.relayP || null, s: CO.lastSnap || null, e: CO.relayE || [] }); } } }
  function coopRecv(m) { CO.last = performance.now();
    if (m.k === 'b') { if (m.p) coopRecv(m.p); for (const e of m.e || []) if (e.id > (CO.lastE || 0)) { CO.lastE = e.id; coopRecv(e.m); } if (m.s && m.s.seq !== CO.seq) { CO.seq = m.s.seq; coopRecv(m.s); } CO.last = performance.now(); return; }
    if (m.k === 'p') { const t = performance.now(); CO.other = Object.assign(CO.other || {}, m, { t }); const B = CO.buf || (CO.buf = []); B.push({ t, x: m.x, z: m.z, a: m.a, rv: m.rv }); while (B.length > 30) B.shift(); return; }
    if (m.k === 'e' && CO.role === 'guest') { coopBuild(m.i, m.key, m.lv); return; }
    if (m.k === 's' && CO.role === 'guest') { coopSync(m.s); return; }
    if (m.k === 'd' && CO.role === 'host') { if ((m.q | 0) > CO.gack || !m.q) { coopApply(m.d); CO.gack = m.q | 0; } return; }
    if (m.k === 'c' && CO.role === 'host') { if (m.c === 'res') rStart(m.a); else if (m.c === 'ctr') ctrAccept(m.a); else if (m.c === 'ipo') { saveCloud(); doIpo(false); } return; }
  }
  // Firmenschilder in der Welt, Helmfarbe und HUD-Chip passend zu Logo und Farbe
  function coopStyle() { const f = CO.firm; if (!f) return; const key = f.name + '|' + f.logo + '|' + f.col; if (key === CO.styleK) return; CO.styleK = key; const col = FCOL[f.col | 0] || FCOL[0], lg = FLOGO[f.logo | 0] || FLOGO[0];
    if (CO.capM) CO.capM.color.set(col);
    const draw = (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = col; rrect(g, 6, 6, w - 12, h - 12, 26); g.fill(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 8; rrect(g, 10, 10, w - 20, h - 20, 22); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(96, h / 2, 62, 0, 7); g.fill(); g.font = '84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lg, 96, h / 2 + 6);
      g.font = '700 ' + (f.name.length > 12 ? 56 : 72) + 'px Fredoka, sans-serif'; g.textAlign = 'left'; g.fillText(f.name, 180, h / 2 + 4); };
    if (!CO.signs) { CO.signs = []; for (const [x, y, z, lv] of [[CX(0) - 1, 4.6, CZ(0) - 9.6, 0], [-24.5, 4.8, -9.9, 0]]) { const L2 = labelTex(1024, 200, () => {}), m = new T3.Mesh(new T3.PlaneGeometry(6.4, 1.25), new T3.MeshBasicMaterial({ map: L2.tex, transparent: true })); m.position.set(x, y, z); LG[lv].add(m); for (const dx of [-2.6, 2.6]) box(LG[lv], 0.12, y, 0.12, 0x3a3f4d, x + dx, y / 2, z - 0.05); CO.signs.push(L2); } }
    for (const L2 of CO.signs) { draw(L2.g, 1024, 200); L2.tex.needsUpdate = true; }
    const c = $('firmChip'); if (c) { c.classList.remove('hidden'); c.style.background = col; $('firmN').textContent = lg + ' ' + f.name; }
  }
  function coopStep(dt) {
    if (!COOP) return; const now = performance.now(); coopStyle();
    { const on = !!coopOn(), c = $('coopBonus'); if (c && c.classList.contains('hidden') === on) { c.classList.toggle('hidden', !on); if (on) toast('Koop-Bonus aktiv: +25 % Geld und Tempo, solange ihr zusammen spielt!'); } }
    if (now > (CO.hbAt || 0)) { CO.hbAt = now + 10000; capi({ action: 'firm_host' }).then((h) => { CO.firm = h.firm || CO.firm; const me = h.host === 'me'; if ((CO.role === 'host') !== me) { if (me) { toast('Du bist jetzt Host der Firma.'); reloading = true; location.reload(); } else if (CO.role === 'host') { reloading = true; location.reload(); } } }).catch(() => {}); }
    if (CO.role === 'host') coopSave(false);
    if (!CO.mode) return;
    if (CO.mode === 'relay' && now > (CO.upAt || 0)) { CO.upAt = now + 30000; coopConnect(true); }
    if (CO.role === 'guest' && CO.hat) { let own = CO.pend.m || 0; for (const u of CO.unack) own += u.d.m || 0; const ex = Math.max(0, CO.hr || 0) * 0.9 * Math.min(1.2, (now - CO.hat) / 1000); S.money = Math.max(0, CO.hm + own + ex); S.life = CO.hl + ex; }
    { const c = $('coopBonus'); if (c) { const t = '👥 Koop +25 %' + (CO.mode === 'relay' ? ' · Server' : ''); if (c.textContent !== t) c.textContent = t; } }
    CO.sendT -= dt; if (CO.sendT <= 0) { CO.sendT = P.walk || P.ride || CO.mit ? 0.05 : 0.25; coopSend(coopMyPos()); if (CO.role === 'guest' && CO.pendN) { const q = ++CO.dq; coopSend({ k: 'd', d: CO.pend, q }); CO.unack.push({ q, d: CO.pend }); if (CO.unack.length > 200) CO.unack.shift(); CO.pend = {}; CO.pendN = 0; } }
    if (CO.role === 'host') { CO.snapT -= dt; if (CO.snapT <= 0) { CO.snapT = CO.mode === 'rtc' ? 0.5 : 1; const s = snapshot(); s.seq = (CO.sq = (CO.sq || 0) + 1); s.ack = CO.gack; coopSend({ k: 's', s, seq: s.seq }); } }
    if (now - CO.last > 8000) { toast((CO.other && CO.other.n || 'Kollege') + ' ist nicht mehr verbunden.'); coopClose(); CO.other = null; CO.hbAt = 0; setTimeout(coopConnect, 1500); }
  }
  function coopClose() { CO.mode = ''; CO.closed = true; try { CO.dc && CO.dc.close(); } catch (e) {} try { CO.pc && CO.pc.close(); } catch (e) {} CO.dc = CO.pc = null; }
  const waitIce = async (pc) => { if (pc.iceGatheringState === 'complete') return; await Promise.race([new Promise((ok) => pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok())), csleep(3000)]); };
  function useDc(dc) { CO.dc = dc; dc.onmessage = (e) => { try { coopRecv(JSON.parse(e.data)); } catch (x) {} }; dc.onopen = () => coopUp('rtc'); dc.onclose = () => { if (CO.mode === 'rtc') CO.last = 0; }; }
  function coopUp(mode) { if (CO.mode === 'relay' && mode === 'rtc' && !/relay/.test(location.search)) { CO.mode = 'rtc'; CO.last = performance.now(); toast('Jetzt direkt verbunden – schneller!'); return; } if (CO.mode) return; CO.mode = mode; CO.last = performance.now(); CO.sendT = 0; CO.snapT = 0; toast('Verbunden mit deinem Kollegen!'); sfx('unlock'); if (mode === 'relay') coopRelayLoop(); }
  async function coopConnect(up) {
    if (!COOP || (CO.mode && !up)) return; CO.closed = false; const my = ++CO.gen || (CO.gen = 1);
    try {
      if (CO.role === 'host') {
        const pc = (CO.pc = new RTCPeerConnection(ICE)); useDc(pc.createDataChannel('tyc', { ordered: true }));
        await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc); await capi({ action: 'firm_offer', offer: JSON.stringify(pc.localDescription) });
        for (;;) { await csleep(800); if (CO.mode === 'rtc' || CO.gen !== my) return; const a = await capi({ action: 'firm_poll' }).catch(() => ({}));
          if (a.answer) { await pc.setRemoteDescription(JSON.parse(a.answer)); setTimeout(() => { if (!CO.mode && CO.gen === my) coopUp('relay'); }, /relay/.test(location.search) ? 500 : 6000); return; }
          if ((CO.tick = (CO.tick || 0) + 1) % 70 === 0) { await capi({ action: 'firm_offer', offer: JSON.stringify(pc.localDescription) }).catch(() => {}); } }
      } else {
        for (;;) { const o = await capi({ action: 'firm_getoffer' }).catch(() => ({})); if (CO.gen !== my || CO.mode === 'rtc') return; if (o.offer) {
            const pc = (CO.pc = new RTCPeerConnection(ICE)); pc.ondatachannel = (e) => useDc(e.channel);
            await pc.setRemoteDescription(JSON.parse(o.offer)); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc); await capi({ action: 'firm_answer', answer: JSON.stringify(pc.localDescription) });
            setTimeout(() => { if (!CO.mode && CO.gen === my) coopUp('relay'); }, /relay/.test(location.search) ? 500 : 6000); return; }
          await csleep(800); }
      }
    } catch (e) { setTimeout(coopConnect, 4000); }
  }
  async function coopRelayLoop() {
    if (CO.dc) { CO.dc.onclose = CO.dc.onmessage = CO.dc.onopen = null; } try { CO.pc && CO.pc.close(); } catch (e) {} CO.dc = CO.pc = null; CO.upAt = performance.now() + 20000;
    while (CO.mode === 'relay') { await csleep(180); if (CO.busy) continue; CO.busy = true;
      try { if (CO.role === 'host') { const j = await capi({ action: 'firm_relay_host', state: CO.relayState || '' }); (j.cmds || []).forEach((m) => { try { coopRecv(JSON.parse(m)); } catch (e) {} }); }
        else { const cmds = CO.relayQ.splice(0, 30); const j = await capi({ action: 'firm_relay_guest', cmds }); if (j.state) { try { coopRecv(JSON.parse(j.state)); } catch (e) {} } } } catch (e) {}
      CO.busy = false; }
  }
  function coopSave(force) { if (!COOP || CO.role !== 'host') return; const now = Date.now(); if (!force && now - (CO.saveAt || 0) < 20000) return; CO.saveAt = now;
    const s = snapshot(), body = JSON.stringify({ action: 'firm_save', code: window.Arcadia && Arcadia.code, save: JSON.stringify(s), rec: Math.floor(S.life) });
    if (force && navigator.sendBeacon) { try { navigator.sendBeacon('/api/arcadia', new Blob([body], { type: 'application/json' })); return; } catch (e) {} }
    fetch('/api/arcadia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }).catch(() => {}); }
  // Kollegen-Figur mit blauem Helm und Namensschild
  // Position des Kollegen 120 ms in der Vergangenheit, zwischen zwei Paketen interpoliert (kurz weitergerechnet, wenn eins fehlt)
  function coopSample() { const B = CO.buf; if (!B || !B.length) return null; const T = performance.now() - 120; let i = B.length - 1; while (i > 0 && B[i - 1].t > T) i--;
    const b = B[i], a = B[i - 1] || b; const lerp = (u, v, f) => u + (v - u) * f;
    if (b.t <= T) { const p = B[B.length - 2] || b, q = B[B.length - 1], dtq = Math.max(16, q.t - p.t), f = Math.min(0.15, (T - q.t) / 1000) * 1000 / dtq; const ex = (u, v) => v + (v - u) * f; return { x: ex(p.x, q.x), z: ex(p.z, q.z), rv: q.rv && p.rv && p.rv.k === q.rv.k ? Object.assign({}, q.rv, { x: ex(p.rv.x, q.rv.x), z: ex(p.rv.z, q.rv.z) }) : q.rv }; }
    if (Math.hypot(b.x - a.x, b.z - a.z) > 6) return { x: b.x, z: b.z, rv: b.rv };
    const f = a === b ? 1 : Math.max(0, Math.min(1, (T - a.t) / Math.max(1, b.t - a.t)));
    return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), rv: b.rv && a.rv && a.rv.k === b.rv.k ? Object.assign({}, b.rv, { x: lerp(a.rv.x, b.rv.x, f), z: lerp(a.rv.z, b.rv.z, f) }) : b.rv }; }
  // Gebäude sofort nachbauen (Ereignis vom Host oder Abgleich)
  function coopBuild(i, k, lv) { const z = S.z[i], sl = slot(i, k); if (!z || !sl || !R[i].built) return;
    if (sl.kind === 'gate' || sl.kind === 'lift') { if (z.lv.gate) return; z.lv.gate = 1; openGate(i); if (sl.kind === 'gate') { if (S.z[i + 1] && !S.z[i + 1].u) unlockZone(i + 1); } else { if (i === 4) buildLiftHalls(); else buildDeepLift(LVL(i)); if (S.z[i + 1] && !S.z[i + 1].u) unlockZone(i + 1); } return; }
    if ((z.lv[k] | 0) >= lv) return; z.lv[k] = lv; setMachine(i, k); if (k === 'hb') buildHB(i); }
  function coopRender(dt) {
    if (!COOP) return; const o = CO.other, on = o && CO.mode && performance.now() - o.t < 5000;
    if (!CO.av) { CO.av = M.miner(); scene.add(CO.av.g); const cap = new T3.Mesh(new T3.SphereGeometry(0.27, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T3.MeshLambertMaterial({ color: 0x2f7de0 })); CO.capM = cap.material; cap.position.y = 1.2; CO.av.g.add(cap);
      const L2 = labelTex(256, 64, () => {}), sp = new T3.Sprite(new T3.SpriteMaterial({ map: L2.tex, depthTest: false, transparent: true })); sp.scale.set(1.8, 0.45, 1); sp.position.y = 2.05; CO.av.g.add(sp); CO.tag = L2; CO.tagN = ''; }
    const av = CO.av; av.g.visible = !!(on && o.lv === P.lv && !(o.mit && P.ride && P.ride.k === o.mit && false)); if (!av.g.visible) return;
    if (CO.tagN !== o.n) { CO.tagN = o.n; const g = CO.tag.g; g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(20,30,60,.75)'; rrect(g, 4, 6, 248, 52, 24); g.fill(); g.fillStyle = '#fff'; g.font = '700 32px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.n).slice(0, 14), 128, 33); CO.tag.tex.needsUpdate = true; }
    const smp = coopSample(); if (smp) { o.x = smp.x; o.z = smp.z; if (smp.rv) o.rv = smp.rv; }
    if (o.rv && !(P.ride && P.ride.k === o.rv.k)) { const v = VEH[o.rv.k]; if (v) { v.x = o.rv.x; v.z = o.rv.z; v.ang = o.rv.a; v.v = o.rv.v; if (v.m) v.m.st.move = Math.abs(o.rv.v) > 0.1 || !!o.w; } }
    const ride = o.rv || (o.mit && VEH[o.mit]) || null, rz = ride ? ((ride.k || o.mit) === 'dr' ? L.loreZ : ride.z) : 0, tx = ride ? ride.x + (o.mit ? ((ride.k || o.mit) === 'dr' ? 0.45 : -0.4) : 0) : o.x, tz = ride ? rz + (o.mit && (ride.k || o.mit) !== 'dr' ? 0.5 : 0) : o.z, p = av.g.position;
    p.x = tx; p.z = tz;
    p.y = ride ? ({ dr: 0.32, fk: 0.22, bo: 0.5 }[ride.k || o.mit] ?? 0.3) : 0; av.g.rotation.y = o.a; TM.animMiner(av, !!o.w && !ride, !!o.wk, dt, false, !!ride);
  }
  // Mitfahren: Fahrzeug, das der Kollege gerade fährt
  function coopMitStep() { if (!CO.mit) return false; const v = VEH[CO.mit], o = CO.other; if (!v || !o || !o.rv || o.rv.k !== CO.mit) { CO.mit = null; toast('Ausgestiegen.'); return false; }
    P.x = v.x + (CO.mit === 'dr' ? 0.4 : -0.5); P.z = CO.mit === 'dr' ? L.loreZ : v.z + 0.6; P.lv = v.lv || 0; P.walk = false; if (keys.KeyE) { keys.KeyE = false; CO.mit = null; P.z += 1.2; VEH.cool = 1.5; } return true; }
  // Menü-Reiter „Koop“
  async function renderKoop(body) {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    if (!window.Arcadia || !Arcadia.code) { body.innerHTML = '<p class="note">Für eine Koop-Firma brauchst du ein Arcadia-Konto (auf der Startseite anlegen).</p>'; return; }
    body.innerHTML = '<p class="note">Lade …</p>'; let f = null; try { f = (await capi({ action: 'firm_me' })).firm; } catch (e) { body.innerHTML = '<p class="note">Fehler: ' + esc(e.message) + '</p>'; return; }
    if (tab !== 'koop') return; const err = (e) => { const el = $('kErr'); if (el) el.textContent = e.message; };
    if (!f) { body.innerHTML = `<p class="note" style="margin-top:0">Gründe mit einem Kollegen eine gemeinsame Firma: eigener Spielstand, geteiltes Geld, zu zweit bauen. Die Firma läuft weiter, auch wenn der andere offline ist.</p>
        <p class="note"><b>Neue Firma gründen</b></p><input id="kName" maxlength="20" placeholder="Firmenname" style="width:100%;padding:10px;border-radius:10px;border:1px solid #ccd;font:inherit"><button class="wide" id="kCreate" type="button" style="margin-top:6px">Firma gründen</button>
        <p class="note"><b>Oder einer Firma beitreten</b></p><input id="kCode" maxlength="5" placeholder="Code, z. B. K7F2Q" style="width:100%;padding:10px;border-radius:10px;border:1px solid #ccd;font:inherit;text-transform:uppercase"><button class="wide" id="kJoin" type="button" style="margin-top:6px">Beitreten</button><p class="note" id="kErr" style="color:#c62828"></p>`;
      $('kCreate').onclick = () => capi({ action: 'firm_create', name: $('kName').value }).then(() => renderKoop(body)).catch(err);
      $('kJoin').onclick = () => capi({ action: 'firm_join', fcode: $('kCode').value }).then(() => renderKoop(body)).catch(err); return; }
    const mem = f.members.map((m) => `<tr><td>${m.on ? '🟢' : '⚪'} ${esc(m.name)}${m.me ? ' (du)' : ''}</td><td>${m.on ? 'online' : 'offline'}</td></tr>`).join('');
    const conn = COOP ? `<tr><td>Verbindung</td><td>${CO.mode === 'rtc' ? '⚡ direkt' : CO.mode === 'relay' ? '🌐 über Server' : '– (Kollege nicht da)'}</td></tr>` : '';
    body.innerHTML = `<div class="big" style="font-size:26px"><span style="display:inline-grid;place-items:center;width:46px;height:46px;border-radius:50%;background:${FCOL[f.col | 0]};vertical-align:middle">${FLOGO[f.logo | 0]}</span> ${esc(f.name)}</div>
      <table class="st">${mem}${conn}${f.members.length < 2 ? `<tr><td>Einladungs-Code</td><td><b style="font-size:20px;letter-spacing:2px">${esc(f.code)}</b></td></tr>` : ''}</table>
      ${f.members.length < 2 ? '<p class="note">Gib deinem Kollegen den Code – er gibt ihn bei sich unter „Koop“ ein.</p>' : ''}
      ${COOP ? '<button class="wide" id="kSolo" type="button">Zurück zum eigenen Spielstand</button>' : '<button class="wide" id="kGo" type="button" style="background:#43a047">Zur Firma</button>'}
      <div style="display:flex;gap:6px;margin-top:8px"><input id="kName" maxlength="20" value="${esc(f.name)}" style="flex:1;padding:10px;border-radius:10px;border:1px solid #ccd;font:inherit"><button id="kRen" type="button" style="padding:0 14px;border-radius:10px;border:0;font:inherit">Umbenennen</button></div>
      <p class="note"><b>Logo</b></p><div style="display:flex;flex-wrap:wrap;gap:6px">${FLOGO.map((l, i) => `<button type="button" class="kLogo" data-i="${i}" style="width:44px;height:44px;border-radius:12px;font-size:24px;border:3px solid ${(f.logo | 0) === i ? '#203018' : 'transparent'};background:#f1f3ea">${l}</button>`).join('')}</div>
      <p class="note"><b>Farbe</b></p><div style="display:flex;flex-wrap:wrap;gap:6px">${FCOL.map((c, i) => `<button type="button" class="kCol" data-i="${i}" style="width:36px;height:36px;border-radius:50%;background:${c};border:3px solid ${(f.col | 0) === i ? '#203018' : '#fff'}"></button>`).join('')}</div>
      <button class="wide" id="kLeave" type="button" style="margin-top:12px;background:#eee;color:#a33">Firma verlassen</button><p class="note" id="kErr" style="color:#c62828"></p>`;
    if ($('kGo')) $('kGo').onclick = () => { saveCloud(); reloading = true; location.href = '/tycoon/?firm'; };
    if ($('kSolo')) $('kSolo').onclick = () => { coopSave(true); reloading = true; location.href = '/tycoon/'; };
    body.querySelectorAll('.kLogo').forEach((b) => (b.onclick = () => capi({ action: 'firm_style', logo: +b.dataset.i, col: f.col | 0 }).then((r) => { if (COOP) { CO.firm = r.firm; coopStyle(); } renderKoop(body); }).catch(err)));
    body.querySelectorAll('.kCol').forEach((b) => (b.onclick = () => capi({ action: 'firm_style', logo: f.logo | 0, col: +b.dataset.i }).then((r) => { if (COOP) { CO.firm = r.firm; coopStyle(); } renderKoop(body); }).catch(err)));
    $('kRen').onclick = () => capi({ action: 'firm_rename', name: $('kName').value }).then((r) => { if (COOP) { CO.firm = r.firm; coopStyle(); } renderKoop(body); }).catch(err);
    $('kLeave').onclick = () => { if (!confirm('Firma wirklich verlassen? ' + (f.members.length > 1 ? 'Dein Kollege behält sie.' : 'Die Firma wird gelöscht.'))) return; capi({ action: 'firm_leave' }).then(() => { if (COOP) { reloading = true; location.href = '/tycoon/'; } else renderKoop(body); }).catch(err); };
  }

  // ---------- Start ----------
  document.querySelectorAll('.ico[data-i]').forEach((el) => (el.innerHTML = svgI(el.dataset.i)));
  const camT = new T3.Vector3(P.x, 0, P.z);
  let loaded = null;
  function initWorld() {
    booting = true;
    buildCave(0); buildCave(1); floors(); buildTunnel(); buildAnnex();
    // Absperrungen an den Hallen
    bahnGate = M.gate(); bahnGate.g.position.set(-13, 0, 3.75); LG[0].add(bahnGate.g);
    liftGate = M.gate(); liftGate.g.position.set(117, 0, 0); LG[0].add(liftGate.g);
    loaded = load();
    if (loaded) { S = loaded; P.lv = S.plv | 0; P.x = S.pos[0]; P.z = S.pos[1]; }
    if (lvOf(4, 'gate')) buildLiftHalls();
    S.solar = Math.max(0, Math.min(SUMAXS, S.solar | 0)); S.wind = Math.max(0, Math.min(SUMAXW, S.wind | 0)); S.bat = Math.max(0, Math.min(SUMAXB, S.bat | 0)); if (!NEW) S.surf = 0; if (S.surf) buildSurfHall(); if (P.lv >= NLV && P.lv !== SURF || (P.lv === SURF && !S.surf)) { P.lv = 0; P.x = SUBUY[0]; P.z = SUBUY[1] + 1.5; }
    for (let lv = 1; lv < NLV - 1; lv++) if (lvOf(lvLast(lv), 'gate')) buildDeepLift(lv);
    for (let i = 0; i < NZ; i++) { if (S.z[i].u) { ensureLevel(LVL(i)); buildZone(i); } else R[i].lock = lockDecal(i); }
    for (let i = 0; i < NZ; i++) if (S.z[i].u && lvOf(i, 'hb')) buildHB(i);
    booting = false; buildNet();
    if (BAHN.built) bahnGate.open = true; if (LIFT.built) liftGate.open = true;
    for (let i = 0; i < NZ; i++) if (R[i].gateM && lvOf(i, 'gate')) R[i].gateOpen = true;
    if (S.ctr.cur && CTR.built) Object.assign(CTR.tr, { st: 'park', x: CT.park, door: 1, ld: S.ctr.cur.ld });
    camT.set(P.x, 0, P.z); setLevel(P.lv);
    if (dev && S.tut < 9) S.tut = 9; // Dev-Modus: Tutorial immer übersprungen
    VEH.cool = 3; // nach dem Laden nicht sofort ins Fahrzeug steigen, neben dem man gespeichert wurde
    if (loaded) offline(loaded._t);
    else if (!dev && (get('tycoon.local', null) || get('tycoon.save', null)) && !get('tycoon2.hello', 0)) {
      put('tycoon2.hello', 1);
      $('dbody').innerHTML = `<div style="display:grid;place-items:center"><span class="ico" style="width:48px;height:48px;color:#e0782a">${svgI('drill', 2)}</span></div><h2 style="text-align:center;margin:4px 0">Erz-Tycoon 2.0</h2>
        <p style="text-align:center;margin:6px 0">Großes Update: Statt Arbeitern bauen jetzt <b>Bohrtürme</b>, <b>Greifarme</b> und ein <b>Laufband durch alle Minen</b> für dich. Dazu ein Kraftwerk, Wartungs-Roboter und eine zweite Ebene tief unter der Erde.</p>
        <p class="note" style="text-align:center">Alle starten neu – auch die Rangliste.</p><button class="wide" id="helloOk" type="button">Los geht's</button>`;
      $('dlg').classList.remove('hidden'); uiOpen = true; $('helloOk').onclick = () => { audioOn(); $('dlg').classList.add('hidden'); uiOpen = false; };
    }
    if (dev) $('devChip').classList.remove('hidden');
    (async () => { try { devOk = !!(window.Arcadia && Arcadia.isDev && (await Arcadia.isDev())); } catch (e) {}
      if (devOk && !dev && !COOP && !S.akt120) { S.aktien = (S.aktien | 0) + 120; S.akt120 = 1; toast('+120 Aktien gutgeschrieben'); saveCloud(); } // einmalige Gutschrift für den Haupt-Account (14.12.)
      $('devTab').classList.toggle('hidden', !devOk);
      if (!devOk && dev) { try { sessionStorage.setItem('tycoon2.dev', '0'); } catch (e) {} reloading = true; location.reload(); } })();
    addEventListener('arcadia:save', () => { if (dev) return; const b = get(KEY.save, null); if (b && b.v === 2 && (b._t || 0) > (S._t || 0) + 5000) { reloading = true; put(KEY.local, b); location.reload(); } });
  }

  // ---------- Bild für Bild ----------
  let last = performance.now(), saveT = 0, cloudT = 0, padT = 0, hudT = 0, simT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (dt > 0) { fpsAvg = fpsAvg * 0.95 + (1 / dt) * 0.05; if (gfx === 'auto' && Q > 0) { if (fpsAvg < 34) lowT += dt; else lowT = Math.max(0, lowT - dt); if (lowT > 4) { Q--; lowT = 0; applyQ(); } } }
    if (dev && devInf) S.money = Math.max(S.money, 1e12);
    for (let k = 0; k < TS; k++) {
      const f = stepPower(dt) * coopM();
      { const f0 = COOP && CO.role === 'guest' && CO.mode ? coopFlat() : null; stepPlayer(dt); if (f0) coopDiff(f0, coopFlat()); }
      for (let i = 0; i < NZ; i++) stepZone(i, dt, f);
      stepCrates(dt, f);
      stepTrains(dt, f);
      stepMail(dt);
      stepCtr(dt);
      stepLager(dt);
      stepGoals(dt);
      stepProc(dt, f);
      stepForemen(dt);
      stepDeepHubs(dt, f);
      stepSurf(dt);
      stepGw(dt);
      stepEvents(dt);
      simT += dt;
    }
    rateT += dt * TS; if (rateT >= 1) { S.rate = S.rate * 0.97 + (autoAcc / rateT) * 0.03; autoAcc = 0; rateT = 0; }
    padT += dt; if (padT > 0.1) { padT = 0; syncPads(); }
    saveT += dt; if (saveT > 5) { saveT = 0; saveLocal(); }
    cloudT += dt; if (cloudT > 120) { cloudT = 0; saveCloud(); }
    music(dt); stepLoops();
    stepResearch();
    if (UPDH && !uiOpen && !booting) { UPDH = false; updHint(); }
    if (pendingToast && !uiOpen) { toast(pendingToast); toastT = 7; pendingToast = null; }
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
    if (!NORENDER) render(dt, now);
    hud(); requestAnimationFrame(frame);
  }
  const loreStack = (lo) => Object.values(lo.load).reduce((a, b) => a + b, 0);
  // Kiste mit Etikett in Produktfarbe (yc = Mitte der Kiste)
  const drawCrate = (c, x, yc, z, s, ry = 0) => { items.add(c.t === 2 ? 'crateP' : c.t === 1 ? 'crateB' : 'crate', x, yc, z, ry, s); items.add('clbl', x, yc + 0.245 * s, z, ry, s, ZN[c.p].prodC); };
  // Plätze für fertige Kisten auf der Rampe: [x, z, Lage]
  const DOCKS = [[0.2, -0.42, 0], [0.72, -0.42, 0], [0.2, 0.36, 0], [0.72, 0.36, 0], [0.2, -0.42, 1], [0.72, -0.42, 1]];
  // Weg einer Kiste von der Rampe über die Brücke in die Lore (t 0…1)
  function bridgePath(r, t, lx, ly, lz) {
    const dx = r.cx + L.dock[0], A = [dx + 0.45, 0.6, r.cz + 5.0], B2 = [dx, 0.67, r.cz + 5.75], C2 = [dx, 1.53, r.cz + 8.83], D = [lx, ly, lz];
    return t < 0.2 ? lerp3(A, B2, t / 0.2) : t < 0.8 ? lerp3(B2, C2, (t - 0.2) / 0.6) : lerp3(C2, D, (t - 0.8) / 0.2);
  }
  let brOn = false;
  function render(dt, now) {
    // Bänder: das Muster läuft genau mit den Teilen (im Zeitraffer entsprechend schneller)
    { const sdt = dt * TS, hv = hbSpeed() * PW.f;
      TM.scrollBelt('ore', sdt, ebV() * PW.f); TM.scrollBelt('main', sdt, hv); TM.scrollBelt('hoch', sdt, hv); TM.scrollBelt('lift', sdt, LIFTV * PW.f); TM.scrollBelt('bridge', sdt, brOn ? 1.6 : 0); brOn = false; }
    // Absperrungen öffnen
    const openAnim = (gm, key) => { if (!gm || !gm.open && !gm.isOpen) return; };
    for (const r of R) if (r.gateM && r.gateOpen) { r.gateA = Math.min(1, r.gateA + dt * 1.2); const g = r.gateM.g; g.position.y = -r.gateA * 2.4; g.rotation.x = r.gateA * 0.5; g.visible = r.gateA < 1; }
    for (const gm of [bahnGate, liftGate, LG2.gate]) if (gm && gm.open) { gm.a = Math.min(1, (gm.a || 0) + dt * 1.2); gm.g.position.y = -gm.a * 2.4; gm.g.visible = gm.a < 1; }
    // Spieler
    { const rd = P.ride, seatY = !rd ? 0 : { dr: 0.32, fk: 0.22, bo: 0.5, tr: 0 }[rd.k] ?? 0.3; P.m.g.position.set(P.x, seatY, P.z);
      P.m.g.visible = !(rd && rd.k === 'tr') && !(P.hideT > 0); if (P.hideT > 0) { P.hideT -= dt; if (P.hideT <= 0) { for (let q = 0; q < 8; q++) dust(P.x + rr(0.5), 0.4, P.z + rr(0.5), 1, 0xd8d0c0); sfx('drop'); } } } P.m.g.rotation.y += (((P.ang - P.m.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 14);
    { const tz = Math.max(0, zoneOfP()), tk = ['tPick', 'tShovel', 'tPick', 'tPan', 'tHammer', 'tPick', 'tJack', 'tChisel'][ZB(tz)] || 'tPick'; for (const n of ['tPick', 'tShovel', 'tPan', 'tHammer', 'tJack', 'tChisel']) if (P.m.p[n]) P.m.p[n].visible = n === tk; }
    { const rd = P.ride, seat = rd ? { steer: rd.steer || 0, speed: Math.abs(rd.v || 0) + (rd.m && rd.m.st.move ? 4 : 0) } : null;
      if (rd) { const da = ((((P.ang - (rd.lastA ?? P.ang)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI); rd.steer = (rd.steer || 0) * 0.85 + Math.max(-1, Math.min(1, da / Math.max(1e-3, dt) * 0.25)) * 0.15; rd.lastA = P.ang; }
      TM.animMiner(P.m, P.walk && !rd, P.work && !rd, dt, !rd && (bagCount() > 0 || CTR.carry.length > 0), seat); }
    TM.animate(P.m, dt, now);
    { let h = 0; const a = P.m.g.rotation.y, bx = P.x - Math.sin(a) * 0.45, bz = P.z - Math.cos(a) * 0.45, sway = P.walk ? Math.sin(P.m.ph || 0) * 0.02 : 0;
      for (const c of CTR.carry) { drawCrate(c, bx + sway * h * 4, 0.62 + h + 0.17, bz, 0.7, a); h += 0.35; }
      for (let j = NZ - 1; j >= 0; j--) for (const t of ['o', 'p']) { const k = t + j, n = Math.min(S.bag[k] || 0, 40 - Math.round(h / 0.2)); for (let q = 0; q < n; q++) { const ih = TM.itemH(k); items.add(k, bx + sway * h * 4, 0.62 + h, bz, a); h += ih; } } }
    // Minen
    for (let i = 0; i < NZ; i++) {
      const r = R[i], vis = r.built && r.lv === P.lv && Math.abs(r.cx - camT.x) < 36; r.grp.visible = r.lv === P.lv && Math.abs(r.cx - camT.x) < 40;
      if (r.hbM) r.hbM.visible = r.lv === P.lv;
      if (!vis) continue;
      const zs = S.z[i], oi = 'o' + i, pi = 'p' + i;
      for (const k in r.mach) { const e = r.mach[k]; if (!e.m) continue; e.m.st.work = e.work; e.m.st.broken = e.broken; e.m.st.speed = PW.f; TM.animate(e.m, dt, now); }
      // Bunker der Bohrtürme
      for (let k = 0; k < 6; k++) { if (!r.mach['d' + k]) continue; const [hx, hz] = W(i, L.rock[k], L.hopZ); pileAt(oi, Math.min(zs.hop[k], 12), hx, hz, 2, 2, 12, 0.72); }
      // Erzband
      for (const b of r.belt) { const m = Math.min(3, Math.ceil(b.n / 2)); for (let q = 0; q < m; q++) items.add(oi, b.x + (q - 1) * 0.16, 0.66 + (q % 2) * 0.08, r.cz + L.beltZ + ((q * 37) % 3 - 1) * 0.12, b.x * 3 + q); }
      // Greifarme tragen
      for (const k in r.mach) { const e = r.mach[k]; if (!e.a || !e.a.n || (e.a.ph !== 'carry' && e.a.ph !== 'drop')) continue; const t = TM.armTip(e.m); const kind = e.kind === 'arm' ? oi : pi; for (let q = 0; q < Math.min(3, e.a.n); q++) items.add(kind, t.x, t.y - 0.25 - q * 0.12, t.z, q); }
      pileAt(oi, zs.inA + zs.inP, r.cx + L.trich[0], r.cz + L.trich[1], 3, 3, 36, 0.02);
      pileAt(pi, zs.outA + zs.outP, r.cx + L.pal[0], r.cz + L.pal[1], 3, 3, 45, 0.08);
      renderFac(r);
      // Rutsche
      if (r.rutM) { const y0 = r.rutM.userData.y0, y1 = r.rutM.userData.y1, len = L.rutZ1 - L.rutZ0; for (const b of r.rut) { const t = b.s / len, m = Math.min(3, Math.ceil(b.n / 3)); for (let q = 0; q < m; q++) items.add(b.p, r.cx + L.rutX + (q - 1) * 0.18, y0 + (y1 - y0) * t + 0.12, r.cz + L.rutZ0 + b.s - q * 0.15, 0); } }
      // Verladerampe: lose Waren links, fertige Kisten rechts
      { let off = 0; for (const p in zs.dk) { pileAt(p, zs.dk[p], r.cx + L.dock[0] - 0.55 + off, r.cz + L.dock[1], 2, 3, 24, 0.16); off += 0.3; } }
      r.dq.forEach((c, k) => { const d = DOCKS[Math.min(k, DOCKS.length - 1)], s = 0.82; drawCrate(c, r.cx + L.dock[0] + d[0], 0.26 + (0.5 + d[2]) * 0.48 * s, r.cz + L.dock[1] + d[1], s); });
      if (r.lore.cr.some((c) => c.ft < 1) || (!hbActive(i) && r.lore.st === 'home' && dockTotal(zs) > 0)) brOn = true;
      // Kasse und Rohrpost
      if (zs.cash > 0) pileAt('cash', Math.min(30, Math.max(1, Math.ceil(Math.log2(zs.cash + 1) * 2))), r.cx + L.kasse[0] - 0.3, r.cz + L.kasse[1] + 0.15, 2, 3, 30, 0.5);
      if (r.robot) { TM.animate(r.robot.m, dt, now); }
    }
    // Loren (fahren als Sammelzug auch durch fremde Minen) mit Kisten oder loser Ladung
    for (const r of R) {
      const lo = r.lore; if (!lo.m) continue; lo.m.g.position.x = lo.x; if (r.lv !== P.lv || Math.abs(lo.x - camT.x) > 36) continue;
      const lz = r.cz + L.loreZ;
      if (lo.cr.length) lo.cr.forEach((c, k) => { const s = 0.9, lx = lo.x + (k - 1.5) * 0.56, ly = 0.49 + 0.24 * s; if (c.ft < 1) { const p = bridgePath(r, c.ft, lx, ly, lz); drawCrate(c, p[0], p[1], p[2], s); } else drawCrate(c, lx, ly, lz, s); });
      else { const n = loreStack(lo); for (let q = 0; q < Math.min(n, 18); q++) { const p = Object.keys(lo.load)[0] || 'p' + r.i; items.add(p, lo.x + ((q % 6) - 2.5) * 0.36, 0.75 + Math.floor(q / 6) * 0.17, lz + (q % 2 ? 0.25 : -0.25), q); } }
    }
    // Kisten auf dem Hauptband, beim Kippen aus der Lore, auf Hochband und Kisten-Aufzug
    if (P.lv <= 1) for (const c of CR[P.lv]) { if (Math.abs(c.x - camT.x) > 34) continue; const s = crateS(c); drawCrate(c, c.x, 0.5 + 0.24 * s, LZ[P.lv] + L.hbZ, s); }
    for (const fc of FLYC) { if (fc.lv !== P.lv) continue; const t = Math.min(1, fc.t), s = 0.9 + (crateS(fc.c) - 0.9) * t, z0 = LZ[fc.lv] + L.loreZ, z1 = LZ[fc.lv] + L.hbZ, y0 = 0.49 + 0.216, y1 = 0.5 + 0.24 * s;
      drawCrate(fc.c, fc.x, y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * 1.0, z0 + (z1 - z0) * t, s); }
    if (HOCH.built && P.lv === 0) {
      for (const c of CR[2]) { if (Math.abs(c.x - camT.x) > 34) continue; const s = crateS(c); drawCrate(c, c.x, HY + 0.02 + 0.24 * s, HZ, s); }
      if (Math.abs(HTX - camT.x) < 34) for (const c of LIFT.up) { const s = crateS(c); drawCrate(c, HTX, Math.max(0.24, c.y + 0.02) + 0.24 * s, HZ - 0.12, s); }
      HOCH.tower.st.work = LIFT.up.length > 0 || LIFT.q.length > 0; HOCH.shaft.st.work = HOCH.act < 2; TM.animate(HOCH.tower, dt, now); TM.animate(HOCH.shaft, dt, now);
    }
    if (BAHN.built && P.lv === 0 && camT.x < 10) {
      const n = BAHN.st === 'wait' ? BAHN.c : 0; BAHN.wag.forEach((w, k) => { const m = Math.max(0, Math.min(12, n - k * 12)); const wx = BAHN.train.position.x - 4.1 - 4 * k; for (let q = 0; q < m; q++) items.add('crate', wx + ((q % 3) - 1) * 0.95, 1.0 + Math.floor(q / 6) * 0.5, L.loreZ + (Math.floor(q / 3) % 2 ? 0.33 : -0.33), 0, 0.8); });
      const cr = BAHN.crane, ph = (simT * 0.9) % 1, act = BAHN.last < 3; cr.p.trolley.position.x = act ? (ph < 0.5 ? -0.85 + ph * 2 * 1.7 : 0.85 - (ph - 0.5) * 2 * 1.7) : 0; const drop = act ? Math.abs(Math.sin(ph * Math.PI * 2)) * 2.4 : 0; cr.p.hook.position.y = -0.3 - drop; cr.p.cable.scale.y = 0.3 + drop; cr.p.cable.position.y = -0.1 - drop / 2;
      if (act && ph < 0.5) { const hp = new T3.Vector3(); cr.p.hook.getWorldPosition(hp); items.add('crate', hp.x, hp.y - 0.35, hp.z, 0, 0.75); }
      if (BAHN.sig) { BAHN.sig.st.broken = BAHN.st !== 'wait'; TM.animate(BAHN.sig, dt, now); }
      TM.animate(BAHN.loco, dt, now);
    }
    if (LIFT.built) { const m = P.lv ? LIFT.m1 : LIFT.m0, rd = LIFT.ride; const cy = rd ? (P.lv === rd.to ? Math.max(0, 1 - rd.t) * 0 : 0) : 0; m.p.cage.position.y = 0.2 + cy; m.st.work = !!rd || LIFT.q.length > 0; for (const w of m.p.all.wheel || []) w.rotation.x += (m.st.work ? 3 : 0) * dt; m.p.clift.position.y = 0.2 + (P.lv === 1 && LIFT.q.length ? Math.abs(Math.sin(simT * 1.2)) * 2.6 : 0); TM.animate(m, dt, now);
      if (LIFT.q.length && P.lv === 1) items.add('crate', 110.95, 0.6 + m.p.clift.position.y, 74.9, 0, 0.75); }
    renderCtr(dt, now);
    renderLager(dt, now);
    renderProc(dt, now);
    renderForemen();
    renderDeepHubs(dt, now);
    renderSurf(dt, now);
    coopRender(dt); coopStep(dt);
    renderVeh(dt, now);
    { const e = EV.cur; if (e && e.m && e.lv === P.lv) { const m = e.m; if (e.k === 'gas') m.st.work = e.done || e.fix > 0; else if (e.k === 'inv') { m.st.work = e.done; if (!e.done) m.g.rotation.y += ((((Math.atan2(P.x - e.x, P.z - e.z) - m.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5)); } TM.animate(m, dt, now); } }
    // Geldpakete im Rohrpost-Netz
    for (const m of MAIL) { const pa = pathOf(m.key); for (let b = 0; b < m.n; b++) { const d = m.d - b * 0.42; if (d < 0 || d >= pa.len) continue; const q = pathPos(pa, d); if (q && q.lv === P.lv && Math.abs(q.x - camT.x) < 36) items.add('cash', q.x, q.y, q.z, q.ry, 0.55); } }
    // Kassierer: zählt, solange Geld ankommt, sonst schaut er zum Spieler
    if (KASSE.m && P.lv === 0 && Math.abs(BX - camT.x) < 40) {
      KASSE.last += dt; const st = KASSE.m.st, gp = KASSE.m.g.position; st.work = KASSE.last < 1.6;
      const dx = P.x - gp.x, dz = P.z - gp.z; st.look = st.work ? 0.35 : Math.hypot(dx, dz) < 6 ? Math.max(-1, Math.min(1, Math.atan2(dx, dz))) : 0;
      TM.animate(KASSE.m, dt, now);
      KASSE.pile = Math.max(0, KASSE.pile - dt * 1.2); const n = Math.ceil(KASSE.pile); if (n) pileAt('cash', n, BX, BZ, 1, 2, 8, 0.83);
      KASSE.t += dt; if (KASSE.t > 2) { KASSE.t = 0; drawKasseSign(); }
    }
    // Bahnhofskasse: zählt das Geld vom Kran, dann saugt die Rohrpost es weg
    if (DESK.c && P.lv === 0 && Math.abs(DESK.x - camT.x) < 40) {
      DESK.last += dt; const st = DESK.c.st; st.work = DESK.last < 2.2;
      const dx = P.x - DESK.x, dz = P.z - DESK.z; st.look = st.work ? 0 : Math.hypot(dx, dz) < 6 ? Math.max(-1, Math.min(1, Math.atan2(dx, dz))) : 0;
      TM.animate(DESK.c, dt, now); DESK.m.st.work = DESK.last < 2.6; TM.animate(DESK.m, dt, now);
      DESK.pile = Math.max(0, DESK.pile - dt * 1.4); const n = Math.ceil(DESK.pile); if (n) pileAt('cash', n, DESK.x - 0.35, DESK.z + 0.05, 2, 2, 6, 0.9);
    }
    // fliegende Geldbündel
    for (const f of flyCash) { f.t += dt * 2.4; if (f.t < 0) { items.add('cash', f.x, f.y, f.z, 0); continue; } const t = Math.min(1, f.t), e = t * t * (3 - 2 * t); items.add('cash', f.x + (f.tgt.x - f.x) * e, f.y + (1.1 - f.y) * e + Math.sin(Math.PI * t) * 1.3, f.z + (f.tgt.z - f.z) * e, f.ry + t * 4); }
    for (let k = flyCash.length - 1; k >= 0; k--) if (flyCash[k].t >= 1) flyCash.splice(k, 1);
    items.end();
    emitFx(dt); PS.update(dt); PA.update(dt);
    // Kamera und Licht
    camT.lerp(v3.set(P.x, 0, P.z), Math.min(1, dt * 6));
    const za = zoom * (vw < vh ? 1.45 : 1); camera.position.set(camT.x, 15.5 * za, camT.z + 11.5 * za); camera.lookAt(camT.x, 0, camT.z - 0.5);
    headLamp.position.set(P.x, 3.2, P.z + 0.6);
    { const cand = []; for (let i = 0; i < NZ; i++) if (LVL(i) === P.lv) cand.push(i); cand.sort((a, b) => Math.abs(CX(a) - camT.x) - Math.abs(CX(b) - camT.x)); zoneLamps.forEach((l, k) => { if (k === 1 && P.lv === 0 && camT.x < -40) { l.position.set(-57, 5, -2); l.intensity = 1; l.color.setHex(0xfff0d8); return; } const i = cand[k]; if (i == null) { l.intensity = 0; return; } l.position.set(CX(i) + 1, 5, CZ(i) - 2.5); l.intensity = S.z[i].u ? 1 : 0.12; l.color.setHex([0xffd29a, 0xffc08a, 0xb8ffd8, 0xffdc70, 0xb0e4ff, 0xe8eeff, 0xf4f6ff, 0xff7a5a][i] ?? (themeOf(LVL(i)) || {}).lamp ?? 0xffe0c0); }); }
    sun.position.set(camT.x + 9, 22, camT.z + 7); sun.target.position.set(camT.x, 0, camT.z);
    renderer.render(scene, camera);
    drawOverlay(dt);
  }
  function pileAt(kind, n, x, z, cols = 3, rows = 3, max = 45, y0 = 0) {
    n = Math.min(n, max); const h = TM.itemH(kind), sp = kind[0] === 'o' ? 0.36 : kind === 'cash' ? 0.56 : 0.48;
    for (let k = 0; k < n; k++) { const per = cols * rows, l = Math.floor(k / per), j = k % per, c = j % cols, r = Math.floor(j / cols);
      items.add(kind, x + (c - (cols - 1) / 2) * sp, y0 + 0.08 + l * h, z + (r - (rows - 1) / 2) * sp * (kind === 'cash' ? 0.6 : 1), kind === 'cash' ? ((l * 7 + j) % 3 - 1) * 0.06 : (l % 2) * 0.3); }
  }
  let hudH = 0;
  function hud() {
    hudT++; if (hudT % 6) return;
    if (hudT % 30 === 0) { const hh = $('hud').offsetHeight; if (hh !== hudH) { hudH = hh; $('toast').style.top = Math.max(72, hh + 10) + 'px'; } } // Meldung unter die (evtl. zweizeilige) Leiste
    $('money').textContent = fmt(S.money); $('akt').textContent = S.aktien; $('aktChip').classList.toggle('hidden', !S.aktien);
    const n = bagCount(), c = cap(); $('bag').textContent = n + '/' + c; $('bagChip').style.color = n >= c ? '#ffab91' : '';
    const showPow = PW.dem > 0; $('powChip').classList.toggle('hidden', !showPow); if (showPow) { $('pow').textContent = (PW.sup > 1e6 ? '∞' : Math.round(PW.sup)) + '/' + Math.round(PW.dem) + ' kW'; $('powChip').style.color = PW.f < 1 ? '#ff8a80' : ''; }
    let br = 0; for (const r of R) for (const k in r.mach) if (r.mach[k].broken) br++; $('faultChip').classList.toggle('hidden', !br); $('fault').textContent = br;
    { const rc = S.res.cur; $('resChip').classList.toggle('hidden', !rc); if (rc) $('resT').textContent = fmtT((rc.end - Date.now()) / 1000);
      if (resOpen) { drawResBar(); $('r-money').textContent = fmt(S.money); if (hudT % 30 === 0) drawResCard(); } }
    { const cu = S.ctr.cur; $('ctrChip').classList.toggle('hidden', !cu); if (cu) { let a = 0, b = 0; for (const it of cu.items) { a += Math.min(it.got, it.need); b += it.need; } $('ctrT').textContent = Math.floor((a / b) * 100) + ' %'; }
      if (ctrOpen && hudT % 30 === 0) tickContract(); }
    evBanner();
    const tip2 = $('tip'); if (S.tut < 6 && !uiOpen && P.lv === 0) { tip2.textContent = TUT[S.tut]; tip2.classList.remove('hidden'); } else tip2.classList.add('hidden');
    $('fade').style.opacity = LIFT.ride ? (LIFT.ride.t < 0.6 ? LIFT.ride.t / 0.6 : Math.max(0, 1 - (LIFT.ride.t - 0.6) / 0.7)) : 0;
    if (uiOpen && (tab === 'up' || tab === 'strom') && !$('panel').classList.contains('hidden') && hudT % 30 === 0) renderPanel();
  }
  // runde Hinweis-Blase mit Icon über einem Ort
  function bubble(x, y, z, icon, col) { const [sx, sy, ok] = toScreen(x, y, z); if (!ok) return; const pul = 1 + Math.sin(performance.now() / 180) * 0.08; ctx.save(); ctx.translate(sx, sy); ctx.scale(pul, pul); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); ctx.translate(-11, -11); ctx.scale(22 / 24, 22 / 24); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(new Path2D(TM.ICON[icon])); ctx.restore(); }
  function toScreen(x, y, z) { v3.set(x, y, z).project(camera); return [((v3.x + 1) / 2) * vw, ((1 - v3.y) / 2) * vh, v3.z < 1]; }
  function drawOverlay(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, vw, vh); ctx.textAlign = 'center';
    for (const f of floats) { f.life -= dt; f.y += dt * 1.2; const [sx, sy, ok] = toScreen(f.x, f.y, f.z); if (!ok) continue; ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.5)); ctx.font = '700 22px Fredoka, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(f.t, sx, sy); ctx.fillStyle = f.c; ctx.fillText(f.t, sx, sy); }
    for (let k = floats.length - 1; k >= 0; k--) if (floats[k].life <= 0) floats.splice(k, 1);
    ctx.globalAlpha = 1;
    for (const b of bursts) { b.life -= dt; b.vy -= 12 * dt; b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt; const [sx, sy] = toScreen(b.x, b.y, b.z); ctx.globalAlpha = Math.max(0, b.life); ctx.fillStyle = b.c; ctx.fillRect(sx - 4, sy - 4, 8, 8); }
    for (let k = bursts.length - 1; k >= 0; k--) if (bursts[k].life <= 0) bursts.splice(k, 1);
    ctx.globalAlpha = 1;
    // Störungen: Schraubenschlüssel über der Maschine, Fortschrittsring
    for (const r of R) { if (r.lv !== P.lv || !r.built || Math.abs(r.cx - camT.x) > 30) continue; for (const k in r.mach) { const e = r.mach[k]; if (!e.broken) continue; const [sx, sy, ok] = toScreen(e.x, (e.m.info.h || 2.6) + 0.9, e.z); if (!ok) continue; const pul = 1 + Math.sin(performance.now() / 150) * 0.1;
        ctx.save(); ctx.translate(sx, sy); ctx.scale(pul, pul); ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); ctx.translate(-11, -11); ctx.scale(22 / 24, 22 / 24); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(new Path2D(TM.ICON.wrench)); ctx.restore();
        if (e.fix > 0) { ctx.strokeStyle = '#9fe8a0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(sx, sy, 23, -Math.PI / 2, -Math.PI / 2 + e.fix * Math.PI * 2); ctx.stroke(); } } }
    if (CTR.built && P.lv === 0 && camT.x < 0 && !S.ctr.cur && S.ctr.offers.length) bubble(CT.off[0], 4.9, CT.off[1], 'clip', '#e0782a');
    { const e = EV.cur; if (e && !e.done && e.k !== 'gold' && e.lv === P.lv && Math.abs(e.x - camT.x) < 30) {
      const y = e.k === 'cave' ? 2.3 : e.k === 'gas' ? 3.0 : 2.5, f = e.k === 'cave' ? e.fx.fix : e.k === 'gas' ? e.fix : 0;
      bubble(e.x, y, e.z, e.k === 'cave' ? 'rubble' : e.k === 'gas' ? 'fan' : 'investor', e.k === 'cave' ? '#d84315' : e.k === 'gas' ? '#43a047' : '#c9a24a');
      if (f > 0) { const [sx, sy, ok] = toScreen(e.x, y, e.z); if (ok) { ctx.strokeStyle = '#9fe8a0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(sx, sy, 23, -Math.PI / 2, -Math.PI / 2 + Math.min(1, f) * Math.PI * 2); ctx.stroke(); } } } }
    if (bagCount() >= cap()) { const [sx, sy] = toScreen(P.x, 3.0, P.z); ctx.font = '700 15px Fredoka, sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 4; ctx.strokeText('VOLL', sx, sy); ctx.fillText('VOLL', sx, sy); }
    const tg = !uiOpen && !LIFT.ride && hintTarget();
    if (tg) {
      const [px, py] = toScreen(P.x, 0.1, P.z), [tx, ty, ok] = toScreen(tg[0], 0.1, tg[1]); const a = Math.atan2(ty - py, tx - px), d = Math.hypot(tx - px, ty - py);
      if (ok && d > 70) { const rad = 62, ax = px + Math.cos(a) * rad, ay = py + Math.sin(a) * rad, pul = 1 + Math.sin(performance.now() / 180) * 0.12;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.scale(pul, pul); ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fillStyle = '#ffe082'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill(); ctx.restore(); }
      if (ok && S.tut < 6) { const pul = 0.6 + Math.sin(performance.now() / 200) * 0.25; ctx.globalAlpha = pul; ctx.strokeStyle = '#ffe082'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(tx, ty, 26, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    if (joy.id !== null) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(joy.x0, joy.y0, 52, 0, Math.PI * 2); ctx.fill(); const dx = joy.x - joy.x0, dy = joy.y - joy.y0, d = Math.hypot(dx, dy), k = d > 52 ? 52 / d : 1; ctx.globalAlpha = 0.85; ctx.fillStyle = '#3f6ff0'; ctx.beginPath(); ctx.arc(joy.x0 + dx * k, joy.y0 + dy * k, 24, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  }

  // ---------- Modell-Galerie (nur Test) ----------
  function gallery() {
    $('hud').classList.add('hidden'); scene.fog = null; hemi.intensity = 1.0;
    const g = new T3.Group(); scene.add(g);
    const fl = new T3.Mesh(new T3.PlaneGeometry(160, 120), lam(0x3a3633)); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
    const put2 = (m, x, z, ry = 0) => { m.g.position.set(x, 0, z); m.g.rotation.y = ry; g.add(m.g); m.st.work = true; list.push(m); return m; };
    const list = [];
    for (let zi = 0; zi < 8; zi++) for (let l = 1; l <= 5; l += 2) { put2(M.extract(zi, l, ZN[zi].oreC, ZN[zi].spot), -40 + zi * 8 + (l - 1) * 1.25 * 0, -30 - (l - 1) * 1.6); }
    for (let l = 1; l <= 5; l++) { const a = put2(M.arm(l, 'ore'), -20 + l * 5, -22); a.anim = true; put2(M.arm(l, 'out'), -20 + l * 5, -18).anim = true; }
    for (let zi = 0; zi < 8; zi++) for (const l of [1, 3, 5]) put2(M.oven(zi, l), -40 + zi * 5.5, -10 + (l - 1) * 3.5 * 1.4);
    for (let l = 1; l <= 5; l++) put2(M.kraftwerk(l), -20 + l * 6, 12);
    for (let l = 1; l <= 5; l++) put2(M.robot(l), 18 + l * 1.5, 12);
    put2(M.station(), 18, 15); put2(M.generator(), 22, 15); put2(M.tube(), 25, 15); put2(M.buero(), 30, 13); put2(M.cashier(), 27.22, 13.1).g.position.y = 0.11;
    [1, 3, 5].forEach((l, k) => put2(M.lab(l), 52 + k * 8, 28));
    put2(M.ctrOffice(), 52, 38); put2(M.truck(), 66, 38).st.work = true; put2(M.tunnel(), 70, 46); [1, 3, 5].forEach((l, k) => put2(M.sorter(l), 50 + k * 3, 46)); put2(M.rack(0.62), 60, 46); put2(M.rack(0.2, true), 60, 49); put2(M.spiral(5.38, 0.78, 1.05, 1.5), 76, 34); put2(M.lore(0x8a4b3a), 18, 19); put2(M.loco(), 25, 19); put2(M.wagon(), 30, 19); put2(M.crane(), 36, 19); put2(M.elevator(), 44, 12); put2(M.signal(), 36, 13); put2(M.gate(), 40, 22); put2(M.miner(), 15, 22); put2(M.trichter(), 18, 23); put2(M.palette(), 21, 23); put2(M.dock(), 24, 23); put2(M.kasse(), 28, 23);
    const bl = M.belt(8, false); bl.position.set(-20, 0, 24); g.add(bl); const bw = M.belt(8, true); bw.position.set(-20, 0, 27); g.add(bw); const ru = M.rutsche(6); ru.position.set(-6, 0, 22); g.add(ru);
    const hb2 = M.hochband(14, [2, 8.5], 5.5); hb2.position.set(46, 0, 22); g.add(hb2); put2(M.crateLift(5.5), 60.6, 22); put2(M.dropShaft(5.5), 45.45, 22);
    for (let k = 0; k < 8; k++) { items.add('o' + k, -2 + k * 0.6, 0.2, 26); items.add('p' + k, -2 + k * 0.6, 0.1, 27); items.add('crate', -2 + k * 0.8, 0.25, 28.5); items.add('clbl', -2 + k * 0.8, 0.49, 28.5, 0, 1, ZN[k].prodC); }
    for (let k = 0; k < 4; k++) items.add('cash', 4 + k * 0.6, 0.06, 26);
    items.end();
    let cx = 0, cz = 0, cy = 30, last2 = performance.now();
    window.__g = { view(x, z, h) { cx = x; cz = z; cy = h; } };
    const loop = (now) => { const dt = Math.min(0.05, (now - last2) / 1000); last2 = now; for (const [t, v] of [['ore', 1.6], ['main', 2.4], ['hoch', 2.4], ['lift', 2.2], ['bridge', 1.6]]) TM.scrollBelt(t, dt, v);
      for (const m of list) { if (m.anim) { const t = now / 1000; TM.armPose(m, Math.sin(t) * 1.0, 0.6 + Math.sin(t * 1.3) * 0.3, 1.0 + Math.cos(t) * 0.3, (Math.sin(t * 2) + 1) / 2); } TM.animate(m, dt, now); }
      camera.position.set(cx, cy, cz + cy * 0.75); camera.lookAt(cx, 0, cz); sun.position.set(cx + 9, 30, cz + 7); sun.target.position.set(cx, 0, cz); headLamp.position.set(cx, 6, cz + 2); headLamp.intensity = 0.5;
      renderer.render(scene, camera); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  addEventListener('pagehide', (e) => { saveCloud(e); if (COOP && CO.role === 'host' && navigator.sendBeacon) { try { navigator.sendBeacon('/api/arcadia', new Blob([JSON.stringify({ action: 'firm_host', release: 1, code: window.Arcadia && Arcadia.code })], { type: 'application/json' })); } catch (x) {} } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveCloud(); });
  applyQ(true);
  if (GALLERY) { gallery(); return; }
  if (DBG) window.__t = { get S() { return S; }, CO, coopFlat, board, keys, P, R, CR, SU, openPanel, priceM, gwPrice, BAHN, LIFT, PW, TRAIN, HOCH, FLYC, RESV, MAIL, NET, KASSE, PAYP, pathOf, rs, RN, openResearch, rStart, CTR, CT, ctrAccept, ctrCancel, genOffer, needOf, openContract, stepCtr, flapTake, EV, evStart, evEnd, evDrop, stepEvents, priceM, LG2, MKT, PR, PRX, mTaskProg, VEH, DH, dbg: { slotCost, slotReady, SLOTS, SEQ, CX, CZ, LVL, L, UPS, upCost, GATE, ZN, priceM, spd, cap, U, maxed }, hbSpeed, maxed, get TS() { return TS; }, set TS(v) { TS = v; }, beltOff: TM.beltOffset, saveLocal, saveCloud, give: (n) => { S.money += n; }, set tut(v) { S.tut = v; }, buy: (i, k) => buy(i, slot(i, k)), slot, ipo: doIpo, aktTotal, setLevel, breakDown, camT, lvOf, renderer, scene, get Q() { return Q; }, get simT() { return simT; } };
  if (COOP) coopBoot().then((ok) => { if (!ok) return; initWorld(); requestAnimationFrame(frame); toast('Koop-Firma „' + (CO.firm ? CO.firm.name : '') + '“ – ' + (CO.role === 'host' ? 'du bist Host' : 'du spielst beim Host mit')); if (CO.gift) { pendingToast = '+800 Mrd für die P&P GmbH gutgeschrieben'; coopSave(true); } coopConnect(); });
  else { initWorld(); requestAnimationFrame(frame); }
})();
