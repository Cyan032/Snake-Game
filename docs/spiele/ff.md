# Factory Flow (nur Dev-Modus)
**Ordner:** `ff/` – `index.html`, `style.css`, `sim.js` (Logik, auch in Node), `models.js` (3D-Modelle), `render.js` (Szene/Kamera), `main.js` (Eingaben, HUD, Schleife), `sim.test.js`, `gallery.html` (Modell-Galerie), `CONTRACT.md` (**verbindliche Schnittstellen, zuerst lesen**). three.js r128 aus `/vendor/three.min.js`.

- Eigenes Fabrik-Automatisierungsspiel, 3D von schräg oben, Bauen auf einem Raster (Maus und Touch).
- **Nur Dev:** `main.js` prüft `Arcadia.isDev()`, sonst Bildschirm „Bald verfügbar“. **Keine Kachel** auf der Startseite und kein Eintrag in `rekorde/index.html`. Beim Freigeben beides ergänzen.
- **Gebiete** (`FFSim.AREAS`):
  - Oberfläche `top` (96×96): HQ bei (46,46), Ackerboden, See, Felsen, unregelmäßiger Rand.
  - 4 Höhlen `c_iron`, `c_copper`, `c_coal`, `c_stone` (48×48), Erz gibt es **nur** dort.
  - Jede Höhle hat ein festes Aufzug-Paar `lift_down` (unten, 4 Eingänge) → `lift_top` (oben am Höhleneingang, 1 Ausgang). Durchsatz 6/s, Puffer 40; das Paar verbindet auch die Stromnetze.
  - Höhlen außer Eisen werden mit Meilenstein und Geld freigeschaltet (`openArea`).
  - Reisen zwischen Gebieten über `FFRender.travel`.
- **Spielablauf:**
  - Bohrer (auf Erz) und Farm (auf Ackerboden) liefern Rohstoffe. Bänder I/II/III (0.6/1.2/2.4 Felder/s, 3 Items je Feld), Splitter, Zusammenführer, Lager.
  - Fertigung in Schmelze, Formpresse und Montagewerk.
  - Strom: HQ liefert 12 MW, Kohlekraftwerk 30 MW (Kohle oder Bio-Brikett), Masten mit Reichweite 6 und Verbindung 12.
  - 7 Meilensteine: Lieferungen ans HQ schalten Gebäude und Rezepte frei; Überschuss am HQ wird zu 50 % verkauft. Geld kommt vom Verkaufsterminal.
- **Speichern:**
  - `ff.save = {_t, z}`, wobei `z` der kompakte Text aus `serialize` + `cam` + `area` ist (Speicherversion `SAVE_VERSION`; `deserialize` gibt bei falscher Version `null` zurück).
  - Der Server nimmt `z` bis 90000 Zeichen; der Client schickt Werte über 95000 Zeichen gar nicht in die Cloud. Das Limit für einen ganzen Cloud-Spielstand wurde dafür auf 160000 erhöht.
  - Rekord `ff.rec` = Gesamtverdienst `world.earned` (Rangliste `ff`, max. 1e15).
- **Erweitern:** Neue Gebäude-Typen nur **hinten** an `TYPES` in `sim.js` anhängen (Speicherformat nutzt Indizes). Gleiches gilt für Items und Rezepte.
- **Testen:**
  - `node ff/sim.test.js` (18 Tests, u. a. Durchsatz, Stau, Kurven, Splitter, Strom, Aufzug, Speichern, Leistung).
  - Browser: `?tdebug` gibt `window.__ff` (`world`, `FFSim`, `FFRender`, `give`, `unlockAll`, `save`, `load`, `tick`, `state`). Dev-Login simulieren wie in `tycoon.md`, zusätzlich `localStorage['arcadia.skip'] = 'true'`.
  - Bewährt: Ende-zu-Ende per Klick (Höhle → Bohrer → Band → Aufzug → Schmelze → HQ → Meilenstein → Freischalten → Neuladen) und ein Leistungstest mit ~300 Gebäuden per `FFSim.place` (frame ≈ 2–4 ms in swiftshader).
- **Offen:**
  - Balance ungeprüft (Zeiten bis zu den Meilensteinen, Preise).
  - Auf echten Handys noch nicht getestet.
  - Kein Sortierer und keine Untergrund-Bänder.
  - Modelle sind für Farben ohne sRGB-Ausgabe gebaut, `render.js` nutzt sRGB (Farben wirken etwas heller).
