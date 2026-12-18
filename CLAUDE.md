# Arcadia – Wissen für Claude

Arcadia ist ein Spieleportal im Browser: **https://arcadia032.vercel.app**. Repo `Cyan032/snake-game`.
Ein Push auf `main` löst sofort den Deploy bei Vercel aus, es gibt keine Staging-Umgebung.

**Zu jedem Spiel gibt es eine eigene Wissensdatei: `docs/spiele/<spiel>.md`. Lies sie zuerst, wenn es um ein bestimmtes Spiel geht.**

## Feste Regeln
- Mit dem Nutzer **Deutsch** sprechen. Commit-Nachrichten auf Deutsch mit den Attribution-Zeilen, die die Sitzung vorgibt.
- Bei jeder Änderung die **Cache-Versionen erhöhen**:
  - die `?v=` der Skripte im `index.html` des Spiels (z. B. `game.js?v=`, `models.js?v=` beim Erz-Tycoon),
  - `/arcadia.js?v=` in **allen** `index.html`, wenn `arcadia.js` geändert wurde,
  - `CACHE` in `sw.js` (`arcadia-vNN`).
- Keine Test-Kopien oder Screenshots committen. Testskripte gehören in den Scratchpad, nicht ins Repo (Ausnahme: `tools/devserver.js`).
- E-Mail-Adresse, Konto-Codes (12 Ziffern) und Zugangscodes sind privat. Nie in Commits, Code oder externe Anfragen schreiben.
- Neue Funktionen kommen erst im **Dev-Modus**, wenn der Nutzer nichts anderes sagt. Dev-Konto ist `cyan032` (`DEV_NAME` in `api/arcadia.js`).
- Kein `//`-Kommentar mitten in eine einzeilige Anweisung setzen. Der Rest der Zeile wird sonst zum Kommentar, das gab schon mehrmals SyntaxErrors.
- Vor jedem Commit `node --check` auf geänderte JS-Dateien. Bei Skripten in HTML das `<script>` herausziehen und prüfen.
- Rekorde oder Spielstände anderer Spieler nur zurücksetzen oder umrechnen, wenn der Nutzer das ausdrücklich will.

## Aufbau
| Pfad | Inhalt |
|---|---|
| `index.html` | Startseite mit Spielkacheln (`<a class="game">`, Vorschau per CSS) |
| `arcadia.js` | Gemeinsame Leiste: Konto (Code-Login), XP/Level, Cloud-Speichern (`SAVE_RX`, `mergeVal`), Rekorde senden (`localBest`, `sync`), Wartungs-Schalter `MAINT`/`MAINT_FULL`, Saison `SEASON` |
| `api/arcadia.js` | Vercel-Funktion mit Upstash Redis (REST-Pipeline). `BOARDS` (Ranglisten, `LB = 'lb2:'`), Konto, Speichern (`save3`), XP, Rekorde, Zombie-Räume (`room_*`/`relay_*`), Erz-Tycoon Koop-Firma (`firm_*`), einmalige Migrationen (`mig:*`) |
| `middleware.js` | Zugangssperre zu bestimmten Uhrzeiten (Codes nur als Hash) |
| `sw.js` | Service Worker: `CACHE`, `PAGES` (offline) |
| `rekorde/` | Ranglisten aller Spiele |
| `vendor/three.min.js` | three.js r128 (Zombie, Rail Rush; der Erz-Tycoon lädt es selbst) |
| `tools/devserver.js` | Lokaler Testserver mit Mini-Redis |
| Spiele | `snake/`, `flug/`, `dino/`, `block/`, `solitaire/`, `vier/`, `ttt/`, `fruit/`, `stack/`, `up/`, `zombie/`, `tycoon/`, `rail/` (ausgeblendet), `ff/` (Factory Flow, nur Dev) |

## Konto, Speichern und Rekorde
- Konto = 12-stelliger Code, Server-ID `uidOf(code)`. Im Browser: `localStorage['arcadia.code']`, `Arcadia.code`, `Arcadia.name`.
- Rekorde: jedes Spiel schreibt `<spiel>.rec` in localStorage. `arcadia.js` meldet sie per `submit` (`ZADD GT`). Was schon gemeldet wurde, steht in `arcadia.sent`.
- Cloud-Speichern: Nur Schlüssel, die auf `SAVE_RX` passen (Server **und** Client pflegen), werden synchronisiert. Das Zusammenführen regelt `mergeVal` (Rekorde nach Maximum, Spielstände nach neuerem `_t`).
- XP: `Arcadia.xp(n, 'Spielname')`, höchstens 150 pro Aufruf.
- Neues Spiel einbinden: Kachel in `index.html`, Eintrag in `rekorde/index.html`, `BOARDS` und `SAVE_RX` im Server, `localBest` und `SAVE_RX` im Client, `PAGES` in `sw.js`.

## Testen
- Lokal: `node tools/devserver.js`, dann http://localhost:8124. Das Mini-Redis kann nicht alles (z. B. kein `ZUNIONSTORE`). Der erste API-Aufruf nach dem Start kann deshalb einen Server-Fehler liefern, also vorher einmal „aufwärmen“.
- Browser: Playwright ist vorinstalliert (`require('playwright')`). In der Cloud `chromium.launch({ args: ['--use-gl=swiftshader'] })`. swiftshader ist langsam, Spielzeit läuft deutlich langsamer als echte Zeit.
- Viele Spiele haben einen Debug-Haken über die URL `?tdebug` (Erz-Tycoon: `window.__t`, Rail Rush: `window.__r`).
- Konten für Tests per API anlegen: `{action:'register', name}` liefert `code`. Höchstens 5 pro IP und Stunde, Server neu starten setzt das zurück.
- Nach dem Push lässt sich der Live-Stand prüfen: `curl https://arcadia032.vercel.app/api/arcadia?boards=tycoon3` (öffentliche Ranglisten).
