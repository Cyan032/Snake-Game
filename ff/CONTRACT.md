# Factory Flow – Schnittstellen-Vertrag

> **WICHTIG – Nachträge am Ende dieser Datei (Abschnitte 11, 12, 13) haben Vorrang vor allen früheren Abschnitten; der spätere vor dem früheren.**

Gilt für alle Dateien in `ff/`. Wer davon abweichen muss, schreibt es in seinen Bericht.
Alle Skripte sind klassische Browser-Skripte (kein `import`), die je **ein globales Objekt** setzen:
`FFSim` (sim.js), `FFModels` (models.js), `FFRender` (render.js); main.js setzt nichts außer `window.__ff` im Debug.
`sim.js` muss zusätzlich in Node laufen: am Ende `if (typeof module !== 'undefined') module.exports = FFSim;`.
three.js ist **r128** (`/vendor/three.min.js`, global `THREE`). Keine weiteren Bibliotheken, kein CDN.

Lade-Reihenfolge in `ff/index.html`: `/arcadia.js?v=35`, `/vendor/three.min.js`, `sim.js?v=1`, `models.js?v=1`, `render.js?v=1`, `main.js?v=1`.

---

## 1. Raster und Koordinaten
- Karte `W = H = 64` Felder. Feld `(x, y)`, `0 ≤ x,y < 64`. Index `i = y * 64 + x`.
- Welt (three.js, Y oben): Feld `(x, y)` hat Mittelpunkt `(x + 0.5, 0, y + 0.5)`. Raster-`y` ist Welt-`z`. Boden liegt bei Welt-y = 0. 1 Feld = 1 Welteinheit.
- **Drehung `r` 0–3**: Richtung „vorn“. `DIR = [[1,0],[0,1],[-1,0],[0,-1]]` → 0 = +x, 1 = +z, 2 = −x, 3 = −z.
  - hinten = `(r+2)%4`, links = `(r+3)%4`, rechts = `(r+1)%4` (von oben gesehen, +x nach rechts, +z nach unten auf dem Bildschirm).
  - three.js: `group.rotation.y = -r * Math.PI / 2` (dreht lokale +x auf die Drehrichtung).
- **Grundfläche**: Jedes Gebäude hat bei r = 0 die Größe `len × wid` (`len` entlang +x = vorn/hinten, `wid` entlang z). Bei r = 1 oder 3 ist die belegte Fläche `wid × len`.
  `b.x, b.y` = kleinste Ecke der belegten Fläche (nach Drehung), `b.w, b.h` = belegte Größe in x und y. Mittelpunkt in Welt: `(b.x + b.w/2, 0, b.y + b.h/2)`.
- Modelle (`FFModels.make`) sind bei r = 0 so gebaut, dass sie die Fläche `len × wid` um den Ursprung füllen (x von −len/2 bis +len/2, z von −wid/2 bis +wid/2), Boden bei y = 0, vorn = +x.

## 2. Gebäude (`FFSim.BUILD`)
Ports lokal bei r = 0: `[lx, lz, dir]` – Feld innerhalb der Grundfläche (`0 ≤ lx < len`, `0 ≤ lz < wid`) und die Richtung, in die der Port nach außen zeigt (0..3, lokal; wird mit r mitgedreht). Eingänge (`in`) hinten, Ausgang (`out`) vorn.

| id | Name | len×wid | in | out | Kosten $ | Strom MW | Besonderes |
|---|---|---|---|---|---|---|---|
| `belt1` | Laufband I | 1×1 | – | – | 1 | 0 | Tempo 0.6 Felder/s |
| `belt2` | Laufband II | 1×1 | – | – | 4 | 0 | Tempo 1.2 |
| `belt3` | Laufband III | 1×1 | – | – | 12 | 0 | Tempo 2.4 |
| `splitter` | Splitter | 1×1 | `[0,0,2]` | `[0,0,0]`,`[0,0,3]`,`[0,0,1]` | 10 | 0 | verteilt reihum auf freie Ausgänge |
| `merger` | Zusammenführer | 1×1 | `[0,0,2]`,`[0,0,3]`,`[0,0,1]` | `[0,0,0]` | 10 | 0 | nimmt reihum |
| `storage` | Lager | 2×3 | `[0,1,2]` | `[1,1,0]` | 40 | 0 | 1 Sorte, max 300 Stück, gibt vorn weiter |
| `drill` | Bohrer | 3×3 | – | `[2,1,0]` | 50 | 3 | Mittelfeld muss auf Erz stehen; 0.5 Stück/s der Erzsorte des Mittelfelds |
| `smelter` | Schmelze | 3×3 | `[0,1,2]` | `[2,1,0]` | 60 | 4 | Rezepte `machine:'smelter'` |
| `press` | Formpresse | 3×3 | `[0,1,2]` | `[2,1,0]` | 120 | 5 | Rezepte `machine:'press'` |
| `assembler` | Montagewerk | 3×3 | `[0,0,2]`,`[0,2,2]` | `[2,1,0]` | 300 | 8 | 2 Eingänge, Rezepte `machine:'assembler'` |
| `plant` | Kohlekraftwerk | 3×3 | `[0,1,2]` | – | 250 | −30 (liefert) | verbrennt 1 Kohle / 5 s, solange Bedarf im Netz > 0; Puffer 10 |
| `pole` | Strommast | 1×1 | – | – | 8 | 0 | Netzknoten, Versorgungs-Reichweite 6, Verbindungs-Reichweite 12 |
| `hq` | Hauptquartier | 5×5 | `[0,2,2]`,`[2,0,3]`,`[2,4,1]`,`[4,2,0]` | – | – | −12 (liefert) | Steht beim Start, nicht abreißbar/drehbar; Netzknoten (Reichweite 8) |
| `sell` | Verkaufsterminal | 3×3 | `[0,1,2]`,`[1,0,3]`,`[1,2,1]` | – | 100 | 0 | verkauft alles sofort zum Preis `ITEMS[id].price` |

`BUILD[id] = { id, name, len, wid, cost, power, ins:[[lx,lz,dir]...], outs:[...], cat, desc }`.
`cat` (Menü-Kategorie): `'logistik'` (Bänder, Splitter, Zusammenführer, Lager), `'abbau'` (Bohrer), `'fertigung'` (Schmelze, Presse, Montagewerk), `'strom'` (Kraftwerk, Mast), `'handel'` (Verkaufsterminal). hq hat `cat: null`.
Abriss erstattet 100 % der Kosten. Inhalte gehen verloren.

### Bänder
- Ein Band trägt höchstens 3 Items (Mindestabstand `1/3` in p). Item-Position `p` läuft 0 → 1 vom Eintritt zum Austritt (vorn).
- Es nimmt Items an: von hinten (gerade, `shape 'S'`), sonst – wenn hinten nichts hineinliefert – von **einer** Seite: Kurve `'L'` (kommt von links) oder `'R'` (von rechts). Vorrang: hinten > links > rechts. Andere Zulieferer werden blockiert (Zusammenführer benutzen!).
- „liefert hinein“ = Nachbarfeld ist ein Band, dessen vorn auf dieses Feld zeigt, oder ein Gebäude mit Ausgangs-Port auf dem Nachbarfeld, der auf dieses Feld zeigt.
- Bei p ≥ 1 versucht das Band, das Item an das Feld davor zu geben: Band (wenn es aus dieser Richtung annimmt) oder Gebäude-Eingang auf genau diesem Feld mit Port-Richtung entgegengesetzt zur Bandrichtung. Sonst Stau (Items bleiben mit Abstand stehen).
- `b.shape` wird von der Sim bei jeder Bau-Änderung neu berechnet (auch bei Nachbarn) und erhöht dabei `world.ver`.

### Strom
- Knoten: `pole` (Reichweite 6), `plant` (6), `hq` (8). Zwei Knoten sind verbunden, wenn der Abstand ihrer Mittelpunkte ≤ 12 ist → Netze = Zusammenhangskomponenten.
- Ein Verbraucher (power > 0) hängt am Netz, wenn sein Mittelpunkt ≤ Reichweite eines Knotens (zum Knoten-Mittelpunkt, euklidisch) liegt. Ohne Netz: `sat = 0`.
- Je Netz: `supply` = 12 (falls hq drin) + 30 je Kraftwerk mit Kohle; `demand` = Summe der Verbraucher, die gerade arbeiten wollen (haben Eingang und Platz im Ausgang; Bohrer: Platz im Ausgang). `sat = demand ? min(1, supply/demand) : 1`. Maschinen laufen mit Tempo × sat.
- `world.power = { supply, demand, sat }` = Werte des Netzes mit dem hq (für das HUD), `b.sat` je Gebäude.

## 3. Items (`FFSim.ITEMS`)
`ITEMS[id] = { id, name, color: '#rrggbb', price, shape }` – `shape` ist ein Hinweis fürs Modell: `'ore' | 'ingot' | 'plate' | 'rod' | 'screw' | 'coil' | 'cable' | 'block' | 'rplate' | 'rotor' | 'motor'`.

| id | Name | Farbe | Preis $ | shape |
|---|---|---|---|---|
| `ore_iron` | Eisenerz | `#a0583c` | 1 | ore |
| `ore_copper` | Kupfererz | `#3fa88a` | 1 | ore |
| `coal` | Kohle | `#2a2a2e` | 1 | ore |
| `limestone` | Kalkstein | `#e0d6bc` | 1 | ore |
| `ingot_iron` | Eisenbarren | `#9ba5b0` | 3 | ingot |
| `ingot_copper` | Kupferbarren | `#e08a3e` | 3 | ingot |
| `plate` | Eisenplatte | `#c2ccd6` | 6 | plate |
| `rod` | Eisenstange | `#7d8894` | 4 | rod |
| `screw` | Schraube | `#d3d8de` | 2 | screw |
| `wire` | Draht | `#e8a24a` | 2 | coil |
| `cable` | Kabel | `#2f6db5` | 8 | cable |
| `concrete` | Beton | `#a9abaf` | 5 | block |
| `rplate` | Verstärkte Platte | `#56687c` | 60 | rplate |
| `rotor` | Rotor | `#c9a43c` | 70 | rotor |
| `motor` | Motor | `#3a8a5a` | 260 | motor |

Erz-Sorten auf der Karte (`world.ore[i]`): 0 = nichts, 1 = `ore_iron`, 2 = `ore_copper`, 3 = `coal`, 4 = `limestone`. `FFSim.ORE = [null, 'ore_iron', 'ore_copper', 'coal', 'limestone']`.

## 4. Rezepte (`FFSim.RECIPES`)
`RECIPES[id] = { id, name, machine, ins: [[item, n], ...], out: [item, n], time }` (Sekunden bei voller Leistung).

| id | Maschine | Eingang | Ausgang | Zeit |
|---|---|---|---|---|
| `r_ingot_iron` | smelter | 1 ore_iron | 1 ingot_iron | 2 |
| `r_ingot_copper` | smelter | 1 ore_copper | 1 ingot_copper | 2 |
| `r_plate` | press | 3 ingot_iron | 2 plate | 6 |
| `r_rod` | press | 1 ingot_iron | 1 rod | 4 |
| `r_screw` | press | 1 rod | 4 screw | 6 |
| `r_wire` | press | 1 ingot_copper | 2 wire | 4 |
| `r_cable` | press | 2 wire | 1 cable | 2 |
| `r_concrete` | press | 3 limestone | 1 concrete | 4 |
| `r_rplate` | assembler | 6 plate + 12 screw | 1 rplate | 12 |
| `r_rotor` | assembler | 5 rod + 25 screw | 1 rotor | 15 |
| `r_motor` | assembler | 1 rotor + 3 cable | 1 motor | 12 |

- Eingangspuffer je Zutat: max `2 × n` (mindestens 4). Ausgangspuffer: max `max(10, 2 × n)`.
- Ohne Rezept nimmt eine Maschine nichts an – **Ausnahme**: Schmelze ohne Rezept wählt automatisch das passende freigeschaltete Rezept zum ersten ankommenden Erz.
- Beim Montagewerk ist egal, an welchem der beiden Eingänge welche Zutat ankommt.
- Rezeptwechsel leert die Puffer (verloren).

## 5. Meilensteine (`FFSim.MILESTONES`) und Freischaltung
`MILESTONES[i] = { name, desc, need: {item: n}, reward: $, unlock: ['building-id' | 'recipe-id', ...] }`. Index 0 ist der Start (need leer, gilt als erfüllt).

| i | Name | Lieferung ans HQ | Belohnung | schaltet frei |
|---|---|---|---|---|
| 0 | Grundausstattung | – | – | belt1, drill, smelter, sell, pole, r_ingot_iron, r_ingot_copper |
| 1 | Erste Barren | 30 ingot_iron | 300 | press, splitter, merger, r_plate, r_rod |
| 2 | Kupferzeit | 40 ingot_copper, 30 plate | 600 | storage, belt2, r_wire, r_cable, r_screw |
| 3 | Kraftwerk | 60 rod, 150 screw, 50 cable | 1200 | plant, r_concrete |
| 4 | Fundament | 120 concrete, 80 plate | 2500 | assembler, belt3, r_rplate |
| 5 | Präzision | 25 rplate, 300 screw | 5000 | r_rotor |
| 6 | Bewegung | 25 rotor, 150 cable | 9000 | r_motor |
| 7 | Großserie | 50 motor, 50 rplate | 20000 | – (Ziel erreicht) |

- Das HQ nimmt **alles** an. Was der aktuelle Meilenstein braucht und noch fehlt, zählt in `world.msProg`; alles andere wird zu 50 % des Preises verkauft (zählt auch in `earned`).
- Sind alle Mengen erreicht: `world.msReady = true`. Der Spieler schließt per `FFSim.claimMilestone(world)` ab (Belohnung, Freischaltung, `ms++`, `msProg = {}`). Nach dem letzten: `world.ms = MILESTONES.length` (fertig).

## 6. Datenformat `world`
```js
world = {
  W: 64, H: 64, seed,
  ore: Uint8Array(W*H),          // aus seed erzeugt, nicht gespeichert
  grid: Int32Array(W*H),         // Gebäude-id je Feld, 0 = frei
  blds: { [id]: B },             // alle Gebäude
  list: [B, ...],                // dieselben, in Bau-Reihenfolge (für schnelles Iterieren)
  nextId,
  money, earned,                 // earned = Gesamtverdienst (Verkauf + HQ-Überschuss + Belohnungen) = Rekord ff.rec
  time,                          // Spielzeit s
  ms, msProg: {item: n}, msReady,
  unlocked: { [buildingId|recipeId]: true },
  power: { supply, demand, sat },
  stats: { sold: {item: n}, made: {item: n} },
  ver,                           // +1 bei jeder baulichen Änderung (place/remove/rotate/setRecipe/shape/claim)
  events: [],                    // die Sim hängt an, main leert nach jedem Frame (world.events.length = 0)
}
B = {
  id, type, x, y, r, w, h,
  recipe: null | 'r_...',
  inb: { [item]: n },            // Eingangspuffer (Maschinen, Kraftwerk, Lager)
  outb: { item, n } | null,      // Ausgangspuffer
  prog: 0..1,                    // Fortschritt aktueller Zyklus
  on: bool,                      // arbeitet gerade (für Animationen)
  sat: 0..1,                     // Stromversorgung
  items: [{ id: item, p }],      // nur Bänder, nach p absteigend (vorderstes zuerst); auch Splitter/Zusammenführer halten max. 1 Item mit p
  shape: 'S'|'L'|'R',            // nur Bänder
  tier: 1|2|3,                   // nur Bänder
}
```
Ereignisse (`world.events`): `{ t, x, y, ... }` mit Welt-Mittelpunkt `x, y` (Raster-Koordinaten als Kommazahl, z. B. Gebäudemitte):
- `{t:'sell', item, money}` je verkauftem Item (Terminal oder HQ-Überschuss)
- `{t:'deliver', item}` Lieferung, die für den Meilenstein zählt
- `{t:'ready'}` Meilenstein erfüllt (einmal), `{t:'milestone', ms}` abgeschlossen
- `{t:'place', id, type}`, `{t:'remove', type}`
- `{t:'nopower'}` einmal, wenn das HQ-Netz unter sat < 1 fällt

## 7. `FFSim` (sim.js, reine Logik, kein DOM, kein THREE)
```js
FFSim = {
  W, H, DIR, BUILD, ITEMS, RECIPES, MILESTONES, ORE,
  createWorld(seed?) → world        // Erz-Felder (Eisen+Kupfer nah am HQ, Kohle+Kalk weiter), hq bei (30,30) r=0, money 600, unlocked aus Meilenstein 0
  footprint(type, x, y, r) → { x, y, w, h }   // x,y = gewünschte kleinste Ecke
  canPlace(world, type, x, y, r) → { ok, why }  // why deutsch: 'Kein Platz', 'Außerhalb', 'Kein Erz', 'Zu teuer', 'Gesperrt'
  place(world, type, x, y, r) → B | null       // bucht Geld ab
  remove(world, id) → bool                     // hq: false
  rotate(world, id) → bool                     // dreht um 90° im Uhrzeigersinn (r+1), nur wenn die neue Fläche passt (gleiche Ecke)
  setRecipe(world, id, recipeId|null) → bool
  claimMilestone(world) → bool
  at(world, x, y) → B | null
  ports(B) → [{ x, y, dir, kind:'in'|'out' }]  // absolut: Feld im Gebäude + Richtung nach außen
  tick(world, dt)                              // main ruft fest mit dt = 0.05 auf
  itemPos(B, it) → { x, y, z, a }              // Welt-Position der Item-Unterseite auf dem Band (y = 0.22), a = Blickwinkel (rotation.y) – Kurven als Viertelkreis
  forEachItem(world, fn(itemId, x, y, z, a))   // alle sichtbaren Items (Bänder, Splitter, Zusammenführer)
  recipesFor(world, type) → [recipe]           // freigeschaltete Rezepte dieser Maschine
  serialize(world) → Objekt (JSON-fähig, kompakt, ohne ore/grid)
  deserialize(obj) → world                     // baut ore aus seed und grid aus Gebäuden neu
}
```
Leistung: 300 Gebäude + 1500 Band-Items müssen in < 2 ms pro tick laufen.

## 8. `FFModels` (models.js, braucht THREE)
```js
FFModels = {
  make(type) → { g: THREE.Group, anim(dt, st) }   // type aus BUILD (außer Bänder). st = { on, sat, prog, recipe, outItem }
  belt(tier, shape) → { g, anim(dt) }             // 1×1, Oberfläche bei y = 0.22, Kurve 'L' kommt von links (lokal −z) und geht nach +x; 'R' von +z
  tick(dt)                                        // schiebt die geteilten laufenden Band-Texturen (je Tempo-Stufe passend zu 0.6/1.2/2.4 Felder/s)
  item(id) → { geo: THREE.BufferGeometry, mat: THREE.Material }   // geteilt/gecacht, für InstancedMesh; Unterseite bei y = 0, Größe ~0.22
  ore(kind 1..4) → THREE.Object3D                 // Deko für ein Erzfeld (Steine/Kristalle), 1×1, darf zufällig variieren
  deco(kind) → THREE.Object3D                     // 'tree' | 'rock' | 'bush' | 'grass'
  ghost(ok) → THREE.Material                      // durchsichtig grün (ok) / rot
  ICON: { [type]: '#rrggbb' }                     // Akzentfarbe je Gebäude (fürs Menü)
}
```
- Optik: eigener Stil „warmes Industrie-Low-Poly“: helle Beton-/Sandtöne, Akzentfarbe je Gebäude, Gelb-Schwarz-Streifen sparsam, abgerundet wirkende Formen, MeshStandardMaterial mit flatShading. Keine Namen/Logos anderer Spiele.
- Jedes Modell zeigt sichtbar seine Ports (Eingang: dunkle Öffnung mit Pfeil nach innen, Ausgang: Öffnung mit Pfeil nach außen) an den Feldern aus der Tabelle.
- Schatten: `castShadow`/`receiveShadow` an den Meshes setzen.
- Animationen in `anim`: Bohrer dreht/hebt Bohrkopf, Schmelze glüht, Presse stampft, Montagewerk Roboterarm, Kraftwerk Rauch/Lüfter, Splitter/Zusammenführer kleine Drehscheibe, Terminal blinkt beim Verkauf. Wenn `!st.on` → stillstehen; `sat < 1` → langsamer.

## 9. `FFRender` (render.js)
```js
FFRender = {
  init(canvas, world)            // Szene, Licht, Schatten, Kamera, Gelände; hört selbst nur auf 'resize'
  setWorld(world)                // nach Laden/Neustart
  frame(dt)                      // gleicht world → Meshes ab, wenn world.ver sich geändert hat; Items per InstancedMesh je Item-Sorte; Animationen; Partikel; rendert
  pick(clientX, clientY) → { x, y, wx, wz } | null   // Feld unter dem Zeiger (Schnitt mit y=0)
  setGhost([{ type, x, y, r, ok }])  // Bauvorschau (mehrere für Band-Ziehen), clearGhost()
  highlight(id | null)           // Auswahl-Umriss
  showRange(x, y, radius | null) // Strom-Reichweite als Kreis (Weltkoordinaten Mitte)
  fx(kind, x, y)                 // 'place' | 'remove' | 'sell' | 'milestone' | 'nopower' (x,y Raster als Kommazahl)
  panBy(dxPx, dyPx), zoomBy(factor), rotateBy(rad), focus(x, y)
  getCam() → { x, y, zoom, rot }, setCam(c)   // für Speichern
  toScreen(x, y) → { sx, sy }    // Raster→Bildschirm (für schwebende Texte)
  info() → { calls, tris, fps }
}
```
- Kamera: Perspektive, schräg von oben (~55°), drehbar in 4 freien Winkeln (rotateBy beliebig), Zoom 8…60 Felder Sichtweite, Ziel bleibt in der Karte.
- Gelände: Rasen-Ebene 64×64 mit dezentem Raster (nur im Bau-Modus stärker: `FFRender.grid(on)`), Erzfelder farbig getönt + `FFModels.ore`, Rand-Deko außerhalb der Karte (Bäume/Felsen), Himmel/Nebel.
- Leistung: ≥ 50 fps bei 300 Gebäuden auf einem normalen PC; `renderer.setPixelRatio(Math.min(2, devicePixelRatio))`, auf Handys max 1.5.

## 10. main.js (Bedienung)
- Besitzt alle Eingaben (Pointer/Touch/Tastatur/Rad) und die Schleife: `requestAnimationFrame`, Sim fest mit 20 Hz (`acc += dt; while (acc >= 0.05) { FFSim.tick(world, 0.05); acc -= 0.05 }`, max 10 Ticks pro Frame), dann `FFRender.frame(dt)`, dann Events verarbeiten, dann `world.events.length = 0`.
- Speichern: `localStorage['ff.save'] = JSON.stringify({ ...FFSim.serialize(world), cam, _t: Date.now() })` alle 20 s und bei `visibilitychange`/`pagehide`. Rekord: `localStorage['ff.rec'] = Math.floor(world.earned)` wenn höher, danach `Arcadia.sync()`. XP: `Arcadia.xp(n, 'Factory Flow')` beim Meilenstein (≤ 150).
- Dev-Sperre: beim Start `await Arcadia.isDev()`, sonst Bildschirm „Bald verfügbar“ mit Link zurück zu `/`.
- `?tdebug` → `window.__ff = { world, FFSim, FFRender, give(money), save(), load(), tick(n), ... }`.

---

## 11. Nachtrag 1 – Gebiete, Höhlen, Aufzüge, Farmen (hat Vorrang!)

Der Nutzer wünscht: große Karte, nicht einfach ein Viereck, für jede Erz-Sorte eine **eigene Höhle**, in die man per **Höhleneingang mit Aufzug** hinunter „reist“; oben auf der Oberfläche **Farmen auf Feldern**.

### 11.1 Gebiete (`world.areas`)
- Die Welt besteht aus **5 Gebieten**, jedes mit eigenem Raster. Die Sim tickt immer **alle** Gebiete; die Darstellung zeigt **eines** (das aktive).
  | area-id | Name | Größe | Inhalt |
  |---|---|---|---|
  | `top` | Oberfläche | 96×96 | HQ, Ackerboden, See/Felsen, 4 Höhleneingänge, **kein Erz** |
  | `c_iron` | Eisenhöhle | 48×48 | nur Eisenerz-Flecken |
  | `c_copper` | Kupferhöhle | 48×48 | nur Kupfererz |
  | `c_coal` | Kohlehöhle | 48×48 | nur Kohle |
  | `c_stone` | Kalksteinhöhle | 48×48 | nur Kalkstein |
- `FFSim.AREAS = [{ id, name, W, H, kind: 'top'|'cave', ore: 1..4 (Höhle), unlockMs, unlockCost }]`.
- `area = { id, name, kind, W, H, terr: Uint8Array(W*H), ore: Uint8Array(W*H), grid: Int32Array(W*H), open: bool, lift: {x, y} }`.
- **Gelände `terr`** (wird aus seed erzeugt, nicht gespeichert): 0 = Gras/Boden (bebaubar), 1 = Ackerboden (bebaubar, Farm braucht ihn), 2 = Wasser (gesperrt), 3 = Fels/Wand (gesperrt), 4 = außerhalb (gesperrt, unregelmäßiger Rand: Berge/Wald oben, massiver Fels in Höhlen). In Höhlen: 0 = Höhlenboden, 3 = Felswand. Höhlen sind unregelmäßige, verzweigte Kammern (zusammenhängend erreichbar vom Aufzug), Erzflecken darin.
- Oberfläche: HQ ungefähr in der Mitte, Höhleneingänge in verschiedenen Richtungen am Hang (Eisen nah ~15 Felder, Kupfer ~22, Kohle ~30, Kalk ~30), mehrere Ackerboden-Flächen, ein See, Felsgruppen. Alle bebaubaren Flächen zusammenhängend.
- Alle positionsbezogenen Funktionen bekommen die **area-id als 2. Parameter**:
  `canPlace(world, area, type, x, y, r)`, `place(world, area, type, x, y, r)`, `at(world, area, x, y)`, `footprint` bleibt ohne area. `remove/rotate/setRecipe(world, id)` unverändert. `forEachItem(world, area, fn)` liefert nur Items des Gebiets. `B.area` = area-id.
- Weltkoordinaten pro Gebiet wie bisher (Feld x,y → x+0.5, y+0.5); jedes Gebiet beginnt bei 0,0. `world.W/H` entfällt → `world.areas[id].W/H`.
- Neue `canPlace`-Gründe: `'Gelände gesperrt'`, `'Kein Ackerboden'`, `'Gebiet gesperrt'`.

### 11.2 Aufzug und Höhleneingang
- Neue feste Gebäude (vom Generator gesetzt, nicht bau-/abreiß-/drehbar, `cat: null`, kein Preis):
  - `lift_top` (3×3) auf der Oberfläche am Höhleneingang: **ein Ausgang** `[2,1,0]` vorn (Drehung so, dass vorn auf freies Gelände zeigt). Gibt die heraufgefahrenen Items aus (Puffer 40).
  - `lift_down` (3×3) in der Höhle (bei `area.lift`): **4 Eingänge** `[0,1,2]`, `[1,0,3]`, `[1,2,1]`, `[2,1,0]` (Mitte jeder Seite). Nimmt alles an, solange der Puffer oben (`lift_top`) < 40, Transport 6 Items/s (wirkt sofort, die Fahrt ist nur Optik).
  - Beide sind **Strom-Knoten** (Reichweite 6) und **verbinden die Netze** ihres Paares → Strom von oben reicht in die Höhle.
  - `B.pair` = id des Gegenstücks, `B.link` = area-id der Höhle (bei beiden).
- Gesperrte Höhle (`area.open === false`): `lift_top` steht als verschüttete Ruine da. Freischalten: `FFSim.openArea(world, areaId) → bool` wenn `world.ms ≥ unlockMs` und Geld ≥ `unlockCost`. Werte: `c_iron` offen ab Start, `c_copper` ms 1 / 400 $, `c_coal` ms 2 / 1500 $, `c_stone` ms 3 / 3000 $. Ereignis `{t:'open', area}`.
- Item-Ereignis-Koordinaten bekommen `area`.

### 11.3 Farm und neue Items
- Neues Gebäude `farm` (Farm, 3×3, cat `'abbau'`, 80 $, Strom 2, Ausgang `[2,1,0]`): **Mittelfeld muss Ackerboden sein**, erzeugt 0.25 `wheat`/s. Freigeschaltet ab Meilenstein 1.
- Neue Items: `wheat` Weizen `#e2c25a` Preis 2 shape `'crop'`; `biofuel` Bio-Brikett `#7a9a3a` Preis 6 shape `'block'`.
- Neues Rezept `r_biofuel` (press): 4 wheat → 1 biofuel, 4 s. Freigeschaltet ab Meilenstein 2.
- `plant` verbrennt `coal` (1 / 5 s) **oder** `biofuel` (1 / 10 s).
- Meilenstein 2 braucht zusätzlich 40 wheat. Meilenstein 1 schaltet zusätzlich `farm` frei, 2 zusätzlich `r_biofuel`.
- Startgeld 800 (wegen der größeren Wege).

### 11.4 Darstellung und Reisen
- `FFRender.setArea(areaId)` baut das Gelände des Gebiets und zeigt nur dessen Gebäude/Items; Kamera-Zustand je Gebiet merken. `FFRender.area` = aktives Gebiet. Höhlen-Optik: dunkel, Felswände als hohe Blöcke/Klippen an `terr=3`, warme Lampen-/Kristall-Lichtpunkte, Erzadern glitzern; Oberfläche: hell, Wasser, Felsen, Felder (Ackerboden in Furchen, braun), Bäume am Rand.
- `FFRender.travel(areaId, cb)`: kurzer Übergang (~1 s: Abblenden/Aufzug-Fahrt), wechselt dann `setArea` und ruft `cb()`.
- `FFModels.make('lift_top' | 'lift_down' | 'farm')`, `make('lift_top')` mit `st.open` (false → Ruine/verschüttet); `FFModels.item('wheat'|'biofuel')`; Höhlen-Deko `deco('stalagmite'|'crystal'|'lamp'|'cavewall')`; Oberflächen-Deko `deco('tree'|'rock'|'bush'|'grass'|'reed')`; `FFModels.caveEntrance()` = Felshang mit Tunnelöffnung, um `lift_top` herum (3×3 + Hang dahinter).
- main.js: Gebiets-Leiste (Oberfläche + 4 Höhlen, gesperrte mit Schloss/Preis), Tippen auf einen `lift_top`/`lift_down` → „Hinunterfahren/Hinauffahren“, Freischalten-Knopf im Info-Fenster des Höhleneingangs. HUD zeigt aktuelles Gebiet. Kamera und aktives Gebiet werden mitgespeichert.
- Speichern: `serialize` enthält `areas: {id: {open}}` und Gebäude mit area.

---

## 12. Nachtrag 2 – Überarbeitung Optik, Gelände, Bohrer (hat Vorrang vor allem davor)

Wünsche des Nutzers (wörtlich zusammengefasst): Berge im Hintergrund als richtige 3D-Modelle, Außenbereich der Höhle besser, Wiese besser, Pfeile auf Laufband-Kurven überarbeiten, fahrende Erze auf dem Band überarbeiten, Pflanzen auf Feldern + Traktoren/Animationen überarbeiten, Erzvorkommen und Ackerflächen **gerade/rechteckig parallel zum Raster**, Bohrer in **1×1, 2×2 und 3×3**, Höhlen etwas größer mit besser verteilten Erzvorkommen, Maschinen **fabrikmäßig** (Nieten, Schrauben, Details, Gelb-Schwarz-Warnteile, **nicht bunt**).

### 12.1 Bohrer in drei Größen (sim.js, models.js, main.js)
| id | Name | len×wid | out | Kosten $ | Strom MW | max. Förderung | frei ab |
|---|---|---|---|---|---|---|---|
| `drill1` | Kleiner Bohrer | 1×1 | `[0,0,0]` | 25 | 1 | 0.2 /s | Start |
| `drill2` | Bohrer | 2×2 | `[1,0,0]` | 60 | 2 | 0.5 /s | Start |
| `drill` | Großbohrer | 3×3 | `[2,1,0]` | 150 | 4 | 1.0 /s | Meilenstein 1 |
- Erzsorte = häufigste Erzsorte unter der Grundfläche; mindestens **1** Erzfeld nötig (`why: 'Kein Erz'`). Förderung = max × (Anzahl Erzfelder dieser Sorte / Felder der Grundfläche). `b.ore` (Erzsorte 1..4) und `b.rate` (Stück/s bei voller Leistung) stehen am Gebäude (für Info-Fenster und Modell).
- `drill1`, `drill2` werden **hinten** an `TYPES` angehängt (Speicherformat!). `drill` behält seine id.
- `FFModels.make('drill1' | 'drill2' | 'drill')`; `st.ore` (1..4) darf das Modell nutzen (z. B. Erzbrocken im Trichter in Erzfarbe).

### 12.2 Gelände (sim.js – der Generator; render.js zeichnet nur, was in terr/ore steht)
- **Erzvorkommen und Ackerflächen sind Rechtecke** (achsparallel), z. B. 4×6 bis 8×12 Felder, gelegentlich zwei überlappende Rechtecke (L-Form). Keine ausgefransten Ränder. Rechtecke liegen vollständig auf bebaubarem Boden.
- **Höhlen 64×64** (statt 48). Mehrere Kammern, durch breite Gänge (≥ 5 Felder) verbunden; Wände dürfen unregelmäßig sein, aber die Erz-Rechtecke liegen auf freiem Boden. 5–8 Erzvorkommen je Höhle, **über die ganze Höhle verteilt**, Mindestabstand zwischen Vorkommen ~4 Felder, eines nahe am Aufzug.
- Oberfläche bleibt 96×96. Ackerflächen: 4–6 Rechtecke.
- **Speicherversion 3.** Alte Stände (v2) werden weiter geladen: Geld, Meilenstein, Freischaltungen, offene Höhlen bleiben; Gebäude, die auf gesperrtem Gelände landen oder nicht mehr passen, werden entfernt und **erstattet**; Bohrer ohne Erz ebenso. Aufzüge/HQ neu gesetzt wie bisher.

### 12.3 Optik-Richtlinie für Modelle (models.js)
- Stil „Industrie“: gebürsteter Stahl (hell-/mittelgrau), dunkles Gussgrau, Beton, etwas Rost/Patina, **Gelb-Schwarz-Warnstreifen** an Kanten/Klappen/Gefahrenstellen, sichtbare **Nieten und Schrauben**, Bleche mit Fugen, Lüftungsgitter, Rohre, Flansche, Kabelkanäle, Treppen/Geländer, Warnleuchten. **Keine bunten Flächen**: Akzentfarbe je Gebäude nur klein (Schild, Lampe, schmaler Streifen). `ICON` bleibt als Menü-Farbe.
- Bänder: dunkler Gummi-Belag, Stahlrahmen; Stufen nur durch schmalen Farbstreifen (I gelb, II blau, III rot) unterscheidbar. **Kurven mit echten, dem Bogen folgenden Pfeilen** (Textur/UV entlang des Bogens), Lauf-Richtung und Tempo passend.
- Items: Erze als unregelmäßige Brocken mit Glanz-/Kristallpunkten in Erzfarbe; Barren, Platten usw. metallisch.
- Farm: echte Pflanzenreihen (Weizen mit Ähren, sichtbare Wachstumsstufen über `st.prog`), kleiner Traktor/Erntemaschine, der/die bei `st.on` die Reihen abfährt.
- Farben werden **für sRGB-Ausgabe** gewählt (render.js nutzt `outputEncoding = sRGBEncoding`): Material-Farben mit `color.convertSRGBToLinear()` umrechnen bzw. so wählen, dass sie im Spiel richtig aussehen. Die Galerie nutzt dieselbe Einstellung.
- Leistung: weiterhin geteilte Geometrien/Materialien; Details lieber über zusammengeführte Geometrien (`BufferGeometryUtils` gibt es in r128 nicht global – eigene kleine Merge-Funktion) als über viele Meshes. Ziel ≤ 10 Meshes je Gebäude.

### 12.4 Darstellung (render.js)
- **Berge** am Rand der Oberfläche: echte 3D-Bergmodelle (prozedural, mehrere Gipfel, Felsflanken, Schnee/hellere Spitzen, Geröll, Wald am Fuß), die nahtlos aus dem gesperrten Rand `terr=4` wachsen – keine Klötzchen. Fels-Gruppen auf der Karte (`terr=3`) als natürliche Felsen.
- **Höhle**: Wände als zusammenhängende, zerklüftete Felsmasse mit Überhängen/Schichten, Außenbereich (jenseits der Karte) dunkler Fels mit Tiefe statt flacher Kacheln; Höhlenboden mit Geröll/Pfützen-Variation.
- **Wiese**: mehrere Grüntöne, weiche Flecken, Blumen, instanzierte Grasbüschel (dichter in der Nähe der Kamera bzw. sparsam), Wegspuren; Raster nur dezent.
- **Fahrende Items**: Positionen zwischen den Sim-Ticks **glätten** (Interpolation zwischen letztem und aktuellem Tick, auch in Kurven), leichte Eigendrehung/Wackeln, kein Springen beim Übergang zwischen Bändern.
- API bleibt; `st.ore` an `anim` für Bohrer mitgeben (`b.ore`).

---

## 13. Nachtrag 3 – Flüssigkeiten, Rohre, Aufträge (Fluss + Landstraße), Filter, Band-Upgrade (hat Vorrang vor allem davor)

Wünsche des Nutzers: Öl und Grundwasser mit Pumpen, die man **überall auf der Oberfläche** bauen kann (viele nebeneinander sollen gut aussehen), Tanks, **Rohrleitungen zum Legen**; **Aufträge**: an einer Kartenseite ein **Fluss mit Containerschiff** und Laderampe, an einer anderen Seite eine **Landstraße**, auf der ein **LKW** kommt; **Laufband per Klick upgraden** statt abreißen; **Filter** als neue Logistik. Alles im Industrie-Stil (Nieten, Warnstreifen, Absperrungen).

### 13.1 Flüssigkeiten
- Neue Items mit `fluid: true` (fahren NIE auf Bändern, nur in Rohren): `water` Wasser `#3a8fd6` Preis 0, `oil` Rohöl `#2a2320` Preis 0. `shape: 'fluid'`.
- Neue feste Items: `plastic` Kunststoff `#e8e4d8` 10 $ shape `'plate'`; `rubber` Gummi `#3b3b3b` 8 $ shape `'block'`; `fuel` Treibstoff (Kanister) `#c23b22` 12 $ shape `'canister'`; `circuit` Platine `#2f7d4a` 90 $ shape `'circuit'`.
- **Rohre** `pipe` (Rohrleitung, 1×1, cat `'fluid'`, 3 $, kein Strom). Drehung egal. Ein Rohr verbindet sich automatisch mit benachbarten Rohren und mit Flüssigkeits-Ports von Gebäuden, die auf das Rohrfeld zeigen. `b.mask` (Bits 1<<dir für dir 0..3) = verbundene Seiten → Modell `FFModels.pipe(mask)`. `b.mask` wird bei Bau-Änderungen neu berechnet (+`ver`).
- Flüssigkeits-Ports je Gebäude: `BUILD[t].fins`, `BUILD[t].fouts` (wie ins/outs, lokal `[lx,lz,dir]`), `ports(B)` liefert sie mit `kind: 'fin' | 'fout'`.
- **Netze**: Zusammenhangskomponenten aus Rohren + angeschlossenen Ports (Tanks gehören dazu). Je Netz eine Flüssigkeit (`net.fluid`, null wenn leer), Inhalt `net.amt`, Kapazität `net.cap` = 10 je Rohr + Tankkapazitäten. Erzeuger füllen bis `cap`, Verbraucher nehmen in ihren Eingangspuffer. Andere Flüssigkeit als `net.fluid` → Erzeuger wartet (Info „Falsche Flüssigkeit im Rohr“). Kein Durchsatzlimit.
- Speichern: Netzinhalt wird anteilig auf Rohre/Tanks verteilt gespeichert (`b.fl`, `b.fa`) und beim Laden wieder summiert.
- `FFSim.fluidInfo(world, id) → { fluid, amt, cap }` für Rohr/Tank/Gebäude mit Flüssigkeits-Port (Netz des ersten Ports).

| id | Name | len×wid | Ports | Kosten $ | Strom | Leistung | frei ab |
|---|---|---|---|---|---|---|---|
| `water_pump` | Brunnenpumpe | 2×2 | fout `[1,0,0]` | 120 | 2 | 2 Wasser/s | Meilenstein 3 |
| `oil_pump` | Ölpumpe | 2×2 | fout `[1,0,0]` | 300 | 4 | 1 Öl/s | Meilenstein 4 |
| `tank` | Tank | 2×2 | fin+fout an allen 8 Randfeld-Seiten (alles ist „fio“: Port gilt als ein- und ausgehend) | 150 | 0 | Kapazität 400 | Meilenstein 3 |
| `refinery` | Raffinerie | 3×3 | fin `[0,1,2]`, out `[2,1,0]` | 600 | 10 | Rezepte `machine:'refinery'` | Meilenstein 4 |
| `mixer` | Mischanlage | 3×3 | in `[0,1,2]`, fin `[1,0,3]`, out `[2,1,0]` | 250 | 5 | Rezepte `machine:'mixer'` | Meilenstein 3 |
- Pumpen: **nur Oberfläche**, auf Gras/Boden (`terr 0`) – nicht Acker, nicht Wasser/Fels/Straße. Keine Quelle nötig.
- Rezepte (Flüssigkeiten in ins wie Items; Puffer je Flüssigkeit max 4 × n):
  | id | Maschine | Eingang | Ausgang | Zeit |
  |---|---|---|---|---|
  | `r_plastic` | refinery | 3 oil | 1 plastic | 4 |
  | `r_rubber` | refinery | 2 oil | 1 rubber | 4 |
  | `r_fuel` | refinery | 2 oil | 1 fuel | 3 |
  | `r_concrete_w` | mixer | 2 limestone + 2 water | 3 concrete | 4 |
  | `r_circuit` | assembler | 2 plastic + 3 cable | 1 circuit | 10 |
- Kraftwerk verbrennt zusätzlich `fuel` (1 je 20 s). Brennstoff-Reihenfolge: coal, biofuel, fuel.

### 13.2 Filter und Band-Upgrade
- `filter` Filter (1×1, cat `'logistik'`, 15 $, frei ab Meilenstein 2): Eingang hinten, Ausgänge vorn/links/rechts wie Splitter. `b.filter` = Item-id oder null. Passende Items gehen **nur nach vorn**, alle anderen reihum nach links/rechts. Ohne Filter verhält er sich wie ein Splitter. `FFSim.setFilter(world, id, item|null) → bool`. Gespeichert.
- `FFSim.upgrade(world, id, tier) → bool`: Band (belt1/2/3) auf andere Stufe setzen, **Items und Drehung bleiben**, kostet die Differenz (bei Abstufung Erstattung der Differenz), braucht Freischaltung. Ereignis `{t:'upgrade'}`. `canUpgrade(world, id, tier) → {ok, why, cost}`.

### 13.3 Gelände: Fluss und Landstraße (Oberfläche)
- **Fluss** entlang der **Ostseite** (ca. x 84..91, ganze Höhe, leicht geschwungen erlaubt, aber Uferlinie auf Feldern): `terr 2` (Wasser). Westlich davon eine **Kaimauer** `terr 6` (befestigter Beton-Kai, bebaubar? NEIN – nur Hafenanlage) ca. 2 Felder breit am Hafen-Abschnitt. Östlich vom Fluss: Ufer + Berge.
- **Landstraße** von der **Westseite** herein (ca. bei y 40..60, 2 Felder breit), `terr 5` (Straße, nicht bebaubar), bis zum LKW-Hof.
- Höhleneingänge, HQ und Äcker dürfen nicht kollidieren (Generator verschiebt bei Bedarf, alte Stände werden wie gehabt bereinigt + erstattet; Speicherversion 4).
- `area.river = { x0, x1, y0, y1, path: [[x,y],…] }` (Mittellinie, für Darstellung/Schiff), `area.road = { cells: [[x,y],…], path: [[x,y],…] }` (Mittellinie von Kartenrand bis Hof, für LKW-Fahrt), beide nur auf `top`.

### 13.4 Aufträge: LKW-Hof und Hafen
- Feste Gebäude (vom Generator gesetzt, `fixed`, `cat: null`):
  - `dock_truck` Laderampe (LKW), 3×3, am Ende der Landstraße; Eingänge an den drei Seiten, die NICHT zur Straße zeigen (je Mitte). Ab Start aktiv.
  - `dock_ship` Hafen-Ladekran, 3×5 (len 3 zum Fluss, wid 5 entlang Ufer), am Kai; Eingänge an der Landseite (3 Stück verteilt) und den Schmalseiten. Aktiv ab **Meilenstein 3** (vorher „Hafen gesperrt“).
- `world.orders = { truck: O, ship: O }`, `O = { phase: 'arrive'|'load'|'leave'|'wait'|'locked', t, items: {id: n}, got: {id: n}, reward, no }`.
  - `arrive` 6 s (LKW) / 12 s (Schiff) → `load` (Dock nimmt nur Items an, die im Auftrag noch fehlen; andere blockieren – Info zeigt das) → wenn alles da: Geld `reward`, Ereignis `{t:'order', src, money}`, `earned` +, → `leave` 6/12 s → `wait` 10/25 s → neuer Auftrag → `arrive`.
  - Auftrag erzeugen (deterministisch aus `world.rng`, gespeichert): nur Items, die der Spieler herstellen kann (freigeschaltetes Rezept bzw. Erz aus offener Höhle, Weizen falls Farm frei), keine Flüssigkeiten. LKW: 1–2 Sorten, kleine Mengen (≈ 20–60 s Produktion einer einfachen Linie), Belohnung ≈ 2,0 × Verkaufswert. Schiff: 2–4 Sorten, große Mengen, Belohnung ≈ 2,6 × Verkaufswert + Bonus. Mengen steigen mit Meilenstein.
  - `FFSim.skipOrder(world, src) → bool`: Auftrag ablehnen (nur in `load`), Fahrzeug fährt leer ab, danach normal `wait`. Kosten: nichts, aber `wait` doppelt so lang.
  - `t` zählt in jeder Phase hoch (Sekunden), damit render.js die Fahrzeuge animieren kann.
- Meilenstein-Änderungen: Meilenstein 2 schaltet zusätzlich `filter` frei; 3 zusätzlich `water_pump`, `pipe`, `tank`, `mixer`, `r_concrete_w` und den Hafen; 4 zusätzlich `oil_pump`, `refinery`, `r_plastic`, `r_rubber`, `r_fuel`; 6 zusätzlich `r_circuit`. Neuer **Meilenstein 8 „Petrochemie“**: 200 plastic, 40 circuit, 100 fuel → 40000 $. (Der alte letzte Meilenstein 7 bleibt davor.)

### 13.5 Modelle (models.js) – alles im Industrie-Stil
- `make(type)` für `water_pump` (Brunnenbohrturm, Pumpe, kleiner Druckkessel, Wasserzähler), `oil_pump` (nickende Pferdekopfpumpe mit Gegengewicht, Kurbel, Motor, Absperrgitter – mehrere nebeneinander müssen schön aussehen), `tank` (großer genieteter Zylindertank, Leiter, Geländer, Füllstandsanzeige über `st.fill` 0..1, Farbe der Flüssigkeit über `st.fluid`), `refinery` (Destillationskolonnen, Rohrbrücken, Fackel mit Flamme), `mixer` (drehende Mischtrommel, Silo, Förderband-Schütte), `filter` (wie Splitter, mit Sieb/Klappe und farbigem Anzeigeschild `st.filterItem`), `dock_truck` (Laderampe mit Rolltor, Puffern, Warnstreifen, Ampel), `dock_ship` (Kai-Containerkran / Portalkran mit Laufkatze, Poller, Container-Stapel).
- `pipe(mask)` → `{ g }`: Rohr-Stücke für alle 16 Masken (gerade, Bogen, T, Kreuz, Endkappe, einzeln), Flansche mit Schrauben, Rohrstützen am Boden, Rohr-Achse auf Höhe ~0.45, Farbe Stahl mit Farbring je Inhalt optional (`st`). Geteilte Geometrien je Maske.
- `vehicle('truck')` → `{ g, anim(dt, st) }` Sattelzug mit Container-Auflieger (Räder drehen bei `st.speed`), `vehicle('ship')` → Containerschiff (Rumpf, Brücke, Containerreihen; `st.load` 0..1 zeigt mehr/weniger Container).
- `item()` für plastic, rubber, fuel (Kanister), circuit (Platine mit Chips).
- Deko für Straße/Fluss: `deco('streetlight' | 'guardrail' | 'bollard' | 'buoy' | 'sign')`.
- Kein Preis/ICON-Verlust: `ICON` für alle neuen Typen.

### 13.6 Darstellung (render.js)
- Fluss: fließendes Wasser (animierte Textur entlang `river.path`), Uferböschung, Kaimauer aus Beton mit Pollern und Fendern am Hafen, Bojen. Gegenüber Ufer + Berge.
- Landstraße: Asphalt mit Mittellinie/Randlinien, Leitplanken, Straßenlaternen, führt sichtbar aus der Karte hinaus in die Berge (Tunnel- oder Passstraße).
- LKW fährt nach `world.orders.truck` (`phase`, `t`): `arrive` vom Kartenrand entlang `road.path` zur Rampe, `load` steht an der Rampe (rückwärts angedockt), `leave` fährt zurück/weg, `wait` unsichtbar. Schiff analog entlang `river.path` zum Kran, `st.load` = Fortschritt.
- Rohre über `FFModels.pipe(b.mask)` (Instancing je Maske empfohlen). Tank-`anim` mit `st.fill`, `st.fluid`. Filter mit `st.filterItem = b.filter`.
- Gebäude-`st` bekommt zusätzlich: `fill`, `fluid` (aus `FFSim.fluidInfo`), `filterItem`.

### 13.7 Bedienung (main.js, index.html, style.css)
- Neue Bau-Kategorie **„Flüssig“** (`cat 'fluid'`): Brunnenpumpe, Ölpumpe, Rohr, Tank, Raffinerie, Mischanlage. Filter unter Logistik.
- **Rohre ziehen** wie Bänder (L-Pfad), ohne Drehung; Vorschau. Ersetzt nichts.
- **Band-Upgrade**: (a) Info-Fenster eines Bandes: Knöpfe „Stufe II (+$x)“/„Stufe III“; (b) Werkzeug: im Bau-Modus mit Band II/III über bestehende Bänder ziehen → `FFSim.upgrade` statt Abriss (Items bleiben), Kosten-Vorschau.
- **Filter**: Info-Fenster mit Item-Auswahl (Raster aller festen Items mit Farbe, „Kein Filter“).
- **Aufträge**: HUD-Chip „Aufträge“ (LKW- und Schiff-Symbol mit Fortschritt) → Fenster mit beiden Aufträgen (benötigte Items mit Fortschritt, Belohnung, Phase-Text „LKW kommt in 4 s“, „Wird beladen“, „Hafen ab Meilenstein 3“), Knopf „Ablehnen“. Tippen auf Rampe/Kran öffnet dasselbe Info. Abschluss: Geld-Effekt + Toast.
- Flüssigkeits-Anzeige im Info-Fenster (Netz: Inhalt/Kapazität, Flüssigkeit) für Pumpen, Rohre, Tanks, Raffinerie, Mischanlage. Zustände: „Kein Rohr angeschlossen“, „Rohr voll“, „Falsche Flüssigkeit im Rohr“.
- Tipps/Hilfe kurz um Rohre und Aufträge ergänzen.

---

## 14. Nachtrag 4 – Leistung, Balance, Komfort (hat Vorrang vor allem davor)

### 14.1 Instancing statischer Gebäudeteile (models.js + render.js)
- `FFModels.parts(type) → { statics: [{ geo, mat }], dyn: { g, anim } | null }` (optional `castShadow`): `statics` = alle unbeweglichen Teile des Modells bei r = 0, im Modell-Koordinatensystem (Ursprung Mitte der Grundfläche), je Material EINE zusammengeführte Geometrie, geteilt und gecacht je `type`; `dyn` = nur die beweglichen/leuchtenden Teile mit ihrer Animation (gleiche `anim(dt, st)`-Signatur wie bei `make`). `make(type)` bleibt unverändert und funktioniert weiter (z. B. für Geister und Galerie).
- render.js zeichnet `statics` je (type, Teil) als **ein InstancedMesh für alle Gebäude dieses Typs** (Matrix aus Position + Drehung) und hängt nur `dyn` als einzelne Gruppe an. Ziel: Draw-Calls bei 300 Gebäuden < 250. Fehlt `parts` (alte models.js), wie bisher `make` verwenden.
- Höhleneingang-Hang (`caveEntrance`) und feste Gebäude dürfen weiter einzeln bleiben.

### 14.2 Balance (sim.js)
- Ziel-Zeiten für einen geübten Spieler (inkl. Bauzeit, grob): Meilenstein 1 ≈ 3–5 min, 2 ≈ 8–12 min, 3 ≈ 18–25 min, 4 ≈ 30–40 min, 5–6 ≈ 50–75 min, 7 ≈ 90–120 min, 8 ≈ 150 min. Anpassen über Mengen (`need`), Belohnungen, Kosten, Raten – **keine** neuen Gebäude/Items. Höhlen-Freischaltpreise prüfen.
- Aufträge sollen sich lohnen (≈ 2× Verkauf), aber nicht den Fortschritt ersetzen.
- Neue Funktion `FFSim.stats(world) → { made: {item: n/min}, used: {item: n/min}, sold: {item: n/min} }` – gleitender Durchschnitt über die letzten ~60 s Spielzeit (Ringpuffer, sparsam). `world.stats.made/sold` bleiben Gesamtzähler.

### 14.3 Komfort (main.js)
- **Statistik-Fenster** (Menü + HUD-Knopf): Produktion/Verbrauch/Verkauf pro Minute je Item (aus `FFSim.stats`), Gesamtverdienst, Gebäudezahlen je Typ, Strom.
- **Pipette**: Werkzeug (Taste Q ist Kamera – nimm **P**) bzw. Knopf im Info-Fenster „Gleiches bauen“: übernimmt Typ, Drehung, Rezept/Filter des gewählten Gebäudes in den Bau-Modus; beim Bauen wird Rezept/Filter direkt gesetzt.
- **Mehrfach-Abriss**: im Abriss-Modus über ein Rechteck ziehen → Bestätigung „N Gebäude abreißen (+$x)?“ (feste Gebäude ausgenommen).
