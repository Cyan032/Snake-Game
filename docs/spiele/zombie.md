# Zombie Defense
**Ordner:** `zombie/index.html` (eine große Datei, ca. 2700 Zeilen, three.js aus `/vendor/three.min.js`).

- Tower-Defense in 3D: Türme bauen und die Zombies Welle für Welle vom Haus fernhalten.
- **Forschung:** `zombie.research` (Cloud), `zombie.xp`, `zombie.stars` (Cloud). Spielstand: `zombie.save`, `zombie.auto`.
- **Koop (2 Spieler online):** Abschnitt „2 Spieler online (Koop, alles geteilt)“, Objekt `NET`.
  - Raum-Code (4 Ziffern) über `room_create`/`room_get`/`room_answer`/`room_poll`.
  - Danach WebRTC-DataChannel, Ersatzweg über `relay_host`/`relay_guest`.
  - Der Host rechnet und schickt 10× pro Sekunde den Stand, der Gast schickt Befehle.
  - Spielstand des Koop: `zombie.coopsave`.
- **Ranglisten:** `zombie2` (Wellen solo), `zcoop2` (Wellen Koop), beide max. 1000.
- **Dev-Modus:** `zombie.dev`, `zombie.devw`, nur für das Dev-Konto (`Arcadia.isDev()`).
