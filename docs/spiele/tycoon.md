# Erz-Tycoon
**Ordner:** `tycoon/` mit `index.html` (HUD, Menü, Knöpfe), `game.js` (Spiellogik, ca. 3000 Zeilen), `models.js` (3D-Modelle `TM.M`, ca. 1500 Zeilen). three.js r128.

3D-Bergbau-Tycoon: Der Spieler läuft durch Minen, baut auf **Kauf-Feldern** Maschinen und Ausbaustufen. Erz läuft über Bohrturm, Greifarm, Erzband, Ofen und Rutsche zur Lore, dann auf das Hauptband und zum Bahnhof oder Lager.

## Wichtigste Strukturen (`game.js`)
- **Spielstand:** `S` (`fresh()`). Pro Mine `S.z[i]` mit `u` (offen), `lv` (Stufen je Slot), `paid`, `hop`, `inA`/`inP`/`outA`/`outP`, `dk`, `bunk`, `sold`/`hm`/`fx` (Minen-Aufgaben).
- **Minen:** `ZN` (20 Minen). Ebenen: `NLV = 2 + DEEP` (`DEEP = NEW ? 4 : 0`), z-Versatz `LZ[lv]` (70 pro Ebene), Gruppen `LG[lv]`.
  - Ebene 0: Minen 0–4 plus Bahnhofshalle (x < −13) und Lagerhaus.
  - Ebene 1: Silber, Platin, … (5–7).
  - Ab Ebene 2: Tiefen-Ebenen mit `THEMES` und 12 Erzen.
  - Oberfläche: `SURF = NLV`, `LZ` −140.
- **Kauf-Felder:** `SLOTS[i]` (`slotsOf`), Reihenfolge `SEQ`. Neue Keys müssen in `SEQ`, sonst erscheint das Feld nie. Weitere Funktionen: `padWanted`, `slotReady`, `slotCost`, `stepPads`, `buy(i, sl)`, `setMachine(i, k)`, `buildZone`, `unlockZone`, `openGate`, `buildHB`, `buildLiftHalls`, `buildDeepLift`.
- **Minen-Aufgaben vor jedem Tor:** `MTASKS`, `mTaskProg`, `mTaskOk`.
- **Simulation:** `frame` → `stepPower` → `stepPlayer` → `stepZone(i)` → `stepCrates`, `stepTrains`, `stepMail` (Rohrpost), `stepCtr` (Aufträge), `stepLager`, `stepProc`/`stepFac` (Fabriken `f1`/`f2`), `stepForemen`, `stepDeepHubs` (großer Schacht `DH`), `stepSurf`, `stepGw`, `stepEvents`. Mehrfaches Rechnen pro Frame über `TS` (Zeitraffer im Dev-Modus).
- **Strom:** `PW`, `KWOUT`, Notstrom `notP()`. Oberfläche: Solar `SOLKW`, Wind `WINDKW`, Batterien (`S.solar`/`S.wind`/`S.bat`/`S.batE`).
- **Fahrzeuge:** `VEH` mit Draisine `dr` (Slot `vd`), Bohrfahrzeug `bo` (`vb`), Stapler `fk` (`vs`) sowie LKW-Fahren `tr`. Weitere Funktionen: `board`, `stepRide`, `leaveRide`, `freeDrive`, Einsteige-Knopf `#boardBtn`.
- **Weitere Systeme:**
  - Forschung `RN`/`rStart`.
  - Aufträge `CTR`/`genOffer`/`ctrAccept`/`ctrFinish`.
  - Ereignisse `EV`.
  - Erfolge `A(...)` / `S.ach`, Ziele `S.q`.
  - Erzbörse `MKT`.
  - Konkurrent Granitwerk AG `S.gw`/`stepGw`/`gwDash`.
  - Ruhm-Laden `PERKS`/`pk()`.
- **Preise:** `priceM()` = Koop-Bonus × Granitwerk × Büro-Upgrade × `aktM()` × Forschung × Goldrausch.
- **Aktien (Börsengang):** `aktTotal()` = √((life − aktBase) / 2e6). Bonus `aktF(a, w)` = 1 + (1 + 0,1·w)·(0,1·min(a, 20) + 0,6·√(a − 20)).
  - Am 14.12. wurden die Aktien aller Spieler einmalig zurückgesetzt (`aktR1`, `aktBase`).
  - `doIpo(reset)`.

## Modi und Flags
- **`NEW = true`:** Alle 3.x-Inhalte sind für alle freigeschaltet.
- **`dev`:** Dev-Modus (`sessionStorage['tycoon2.dev']`, nur Dev-Konto). Eigener Spielstand `tycoon2.dev`, Dev-Reiter mit Teleport, Geld und Strom.
- **`COOP`:** URL `?firm`, Koop-Firma (siehe unten).
- **Wartung:** steuert `arcadia.js` (`MAINT`, `MAINT_FULL`). Bei voller Wartung kann nur `cyan032` per Knopf trotzdem spielen.

## Speichern und Rangliste
- **Solo:** `tycoon2.local` / `tycoon2.save` (Cloud über `SAVE_RX`, neuerer `_t` gewinnt). Rekord `tycoon3n.rec` → Rangliste **`tycoon3`** (Verdienst seit dem Rekord-Reset `recBase`).
  - Der alte Schlüssel `tycoon3.rec` wird nicht mehr benutzt, seit die Aktien-Bremse ihn umgerechnet hat.
- **Einmal-Migrationen beim Laden (`load()`):** Bugfix-Erstattungen, `aktBal`, `aktR1`, `upd3` (Update-Fenster mit „Neu starten (empfohlen)“ = `doIpo(true)`), `akt120` (einmalig 120 Aktien für den Haupt-Account).

## Koop-Firma (2 Spieler)
- **Server** `api/arcadia.js`, Aktionen `firm_*`:
  - `firm_create`/`firm_join` (5-stelliger Code)/`firm_rename`/`firm_style` (Logo 0–11, Farbe 0–9)/`firm_leave`.
  - `firm_host` (Host-Sperre `firm:<id>:host`, EX 25, Herzschlag alle 10 s), `firm_load`/`firm_save` (nur der Host).
  - Signalisierung `firm_offer`/`firm_getoffer`/`firm_answer`/`firm_poll`, Ersatzweg `firm_relay_host`/`firm_relay_guest`.
  - Rangliste **`tycoonfirm`** (Eintrag `f:<id>`).
  - Eigene Rate-Grenzen: Koop ist von der IP-Grenze (60 pro Minute) ausgenommen, weil zwei Geräte im selben WLAN eine IP teilen.
- **Client:** Objekt `CO`, Funktionen `coop*`.
  - Wer zuerst da ist, ist Host: Er rechnet die Welt und speichert alle 20 s.
  - Der Gast rechnet sichtbar mit. Er übernimmt alle 0,5 s den Host-Stand (`coopSync`) und schickt eigene Änderungen als Unterschiede (`coopFlat`/`coopDiff`, bestätigt per `ack`).
  - Käufe des Hosts kommen sofort als Ereignis `{k:'e'}` an (`coopBuild`).
  - Kollegen-Figur mit Interpolation (`coopSample`), Mitfahren (`CO.mit`, `coopMitStep`).
  - Koop-Bonus +25 % (`coopM`). Firmenschild, Logo und Farbe (`coopStyle`, `FLOGO`, `FCOL`).
  - Menü-Reiter `koop` (`renderKoop`).

## Testen
- **Debug-Haken:** `?tdebug&nobreak` gibt `window.__t` mit `S`, `P`, `R`, `CR`, `CO`, `VEH`, `board`, `keys`, `give`, `buy(i, k)`, `setLevel`, `camT`, `saveLocal`, `openPanel`, `priceM`, `dbg{SLOTS, SEQ, CX, CZ, LVL, slotReady, slotCost}` und weitere.
- **Dev-Login im Test simulieren:** `Object.defineProperty(window, 'Arcadia', { set(v) { v.isDev = async () => true } })` und `sessionStorage['tycoon2.dev'] = '1'`. Wartung überspringen mit `sessionStorage['arcadia.maint'] = '1'`.
- **Koop mit zwei Playwright-Kontexten:** Konten per API anlegen, `arcadia.code`/`arcadia.name` per Init-Skript setzen, `/tycoon/?firm&tdebug` öffnen. `&relay` erzwingt den Ersatzweg.
- **Bewährte Testskripte** (jeweils neu im Scratchpad anlegen):
  - Rauchtest normal und Dev: alles kaufen, Ereignisse, Lager, Aufträge, Speichern und Neuladen.
  - Felder-Test: „sind alle Felder sichtbar und erreichbar“.
  - Balance-Bot: spielt im Zeitraffer und misst die Minuten bis zu jeder Mine.

## Offen und Ideen
- Balance der Tiefen-Ebenen (Minen 9–20) ist für normale Spieler noch nicht gemessen.
- Aktien-Kurve hat einen Sprung nach Aktie 20 (die 21. Aktie bringt +60 %), Glätten wurde angeboten.
- Koop-Ideen: Teamwork-Aufgaben, Emotes und Ping, Statistik „Wer hat was gemacht“, bis zu 4 Spieler.
- Mitfahren im Stapler und Bohrfahrzeug nicht einzeln getestet.
