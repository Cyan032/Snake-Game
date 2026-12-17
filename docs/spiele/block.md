# Blockfall
**Ordner:** `block/`, alles in einer Datei `block/index.html` (Canvas-2D, Skript inline).

- Steine drehen, Reihen füllen, Punkte sammeln – mit Vorschau und Halten (Tetris-artig, eigenes Design).
- **Rekord:** `block.rec` (zählt nur im **Rekord-Modus** mit festen Standard-Einstellungen; „Frei spielen“ zählt nicht).
- **Einstellungen und Ton:** `block.settings`, `block.sound`.
- **Rangliste:** `BOARDS.block` (max. 50000000). XP: 5 + Reihen × 3, über `Arcadia.xp` am Spielende.
- Zum Testen gibt es keinen Debug-Haken. Per Playwright Tasten und Klicks senden.
