# Rail Rush (zurzeit ausgeblendet)
**Ordner:** `rail/index.html` (eine Datei, three.js aus `/vendor/three.min.js`).

- Eigener 3-Spur-Endless-Runner (Thema Stadt-Gleise). Ein Graffiti-Kid flieht vor Bahnwärter und Hund.
- **Ausgeblendet:** Die Kachel in `index.html` ist auskommentiert („Rail Rush (vorerst ausgeblendet)“), der Eintrag in `rekorde/index.html` ist entfernt. Die Seite `/rail/` funktioniert trotzdem. Zum Einblenden beides zurücknehmen.
- **Spiel:**
  - Spuren `LANES = [-2.3, 0, 2.3]`, Abschnitte von 18 m (`genChunk`, immer eine sichere Spur, entgegenkommende Züge nie in den letzten sicheren Spuren).
  - Züge mit Rampen (Dach begehbar, `top: 3.05`), Schranken `low` (springen) und `high` (rutschen).
  - Münzen, Power-ups `mag`/`shoe`/`x2`/`hb`.
  - Shop mit Upgrades, Hoverboards, Startbonus und Figuren-Farben (`SKINS`).
  - Missionen erhöhen den Multiplikator dauerhaft.
- **Modelle:** Läufer mit Gelenken (`makeRunner`, Animation `pose`), Wärter und Hund (`GP`, `DP`, `animChasers`), Waggons (`wagon`/`makeTrain`), Partikel (`emit`).
- **Speichern:** `rail.rec` (Rangliste `rail`, max. 1e8) und `rail.save` (Münzen, Shop, Missionen; Cloud nach `_t`).
- **Test-Haken:** `?tdebug` gibt `window.__r` (`G`, `SV`, `act`, `start`, `obs`, `coins`, `buy`, `crash`, `camera`, `scene`, `guard`, `dog`).
- **Offen:** Leistung auf echten Handys ungeprüft. Der Nutzer will „später weitermachen“.
