# Snake
**Ordner:** `snake/` mit `index.html`, `game.js` (Spiellogik), `levels.js` (Level und Parkour), `style.css`.

- Der Klassiker mit 16 Spielmodi, Parkour-Training und 6 Welten.
- **Rekorde:** `snake.rec.<modus>` je Modus. Für die Rangliste `snake` zählt nur der Modus **„rekord“** (`snake.rec.rekord`, siehe `localBest` in `arcadia.js`).
- **Parkour-Fortschritt:** `snake.park` (Zeit und Sterne pro Level), wird per Cloud zusammengeführt (`mergeVal`: beste Zeit, meiste Sterne).
- **Einstellungen:** `snake.*` in localStorage.
- **Rangliste:** `BOARDS.snake` (max. 5000).
