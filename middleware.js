// Arcadia – Zugangssperre (TEMPORÄR). Zum Entfernen einfach diese Datei löschen und pushen.
// Läuft auf Vercel vor jeder Anfrage: Von 8 bis 14 Uhr (deutsche Zeit) liefert der Server Seiten, Skripte und die
// Bestenliste nur aus, wenn im Browser ein gültiger Zugangscode gespeichert ist (Cookie, 1 Jahr gültig).
// Hier stehen nur SHA-256-Hashes der Codes, nie die Codes selbst. Einen Code sperren = seinen Hash löschen.

export const config = { matcher: ['/((?!sw\\.js$|icons/|manifest\\.webmanifest$).*)'] };

const HASHES = [
  '5b9c6518ae611f51b347c881062f139cc4ce6652ebaf378cbe75a7afd8e312f1',
  'edb76f9c34c6c510692917656c4c40e74c935879dd3c731ea3367896fa3bf258',
  'ea6409ba72f960d40cb175f5bcd61d6817471a56a39e488f94993555854cdacd',
];
const FROM = 8, TO = 14; // Stunden, in denen der Code nötig ist (8:00 bis 13:59)
const COOKIE = 'arc_gate';

const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const valid = async (code) => { const c = norm(code); return c.length >= 6 && HASHES.includes(await sha(c)); };
const HOUR = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' });
export function locked(date = new Date()) { const h = +HOUR.formatToParts(date).find((p) => p.type === 'hour').value; return h >= FROM && h < TO; }
function cookieOf(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim()); }
  return '';
}
const safeTo = (t) => { t = String(t || '/'); return t.startsWith('/') && !t.startsWith('//') && !t.startsWith('/\\') && !t.startsWith('/__gate') ? t : '/'; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pass = () => new Response(null, { headers: { 'x-middleware-next': '1' } });

function gatePage(to, wrong) {
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d0520"><meta name="robots" content="noindex"><title>Arcadia – Zugang</title>
<link rel="icon" type="image/png" href="/icons/favicon-64.png">
<link href="https://fonts.googleapis.com/css2?family=Monoton&family=Fredoka:wght@400;600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{font-family:'Fredoka',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#fff;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;
background:radial-gradient(ellipse at 50% 120%,#5a1a7a 0%,transparent 60%),linear-gradient(#0d0520 0%,#1d0b44 55%,#3a0f5c 100%)}
.card{width:100%;max-width:400px;background:rgba(20,8,48,.82);border:1px solid rgba(139,92,255,.45);border-radius:22px;padding:32px 24px 26px;text-align:center;
box-shadow:0 0 0 1px rgba(41,240,255,.08),0 20px 60px rgba(0,0,0,.5),0 0 60px rgba(255,62,165,.15)}
h1{font-family:'Monoton',cursive;font-weight:400;font-size:44px;margin:0 0 6px;letter-spacing:2px;color:#ff3ea5;text-shadow:0 0 12px rgba(255,62,165,.7),0 0 30px rgba(255,62,165,.35)}
.lock{font-size:34px;margin-bottom:6px}
p{margin:0 0 22px;color:#d8cff5;line-height:1.45;font-size:16px}
input{width:100%;font:600 22px 'Fredoka',monospace;letter-spacing:3px;text-align:center;text-transform:uppercase;color:#fff;background:#0d0520;
border:2px solid ${wrong ? '#ff5a6a' : 'rgba(41,240,255,.5)'};border-radius:14px;padding:14px 12px;outline:none}
input:focus{border-color:#29f0ff;box-shadow:0 0 0 4px rgba(41,240,255,.15)}
button{margin-top:14px;width:100%;font:700 18px 'Fredoka',sans-serif;color:#0d0520;background:linear-gradient(90deg,#29f0ff,#8b5cff);border:0;border-radius:14px;padding:14px;cursor:pointer}
button:active{transform:translateY(1px)}
.err{color:#ff7a88;font-weight:600;margin:12px 0 0;min-height:1em}
.hint{margin-top:18px;font-size:13px;color:#9a8fc4}
</style></head><body>
<form class="card" method="post" action="/__gate" autocomplete="off">
<div class="lock">🔒</div><h1>Arcadia</h1>
<p>Von ${FROM} bis ${TO} Uhr ist Arcadia nur mit Zugangscode nutzbar.</p>
<input name="code" placeholder="ARC-XXXX-XXXX" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="24" required autofocus aria-label="Zugangscode">
<input type="hidden" name="to" value="${esc(to)}">
<button type="submit">Freischalten</button>
<div class="err">${wrong ? 'Falscher Code – bitte nochmal versuchen.' : ''}</div>
<div class="hint">Einmal eingegeben, bleibt dieses Gerät freigeschaltet.</div>
</form></body></html>`;
  return new Response(html, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export default async function middleware(req) {
  try {
    const url = new URL(req.url);
    if (url.pathname === '/__gate') {
      if (req.method !== 'POST') return Response.redirect(new URL('/', url), 303);
      const f = await req.formData(), code = norm(f.get('code')), to = safeTo(f.get('to'));
      if (!(await valid(code))) return gatePage(to, true);
      return new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store',
        'set-cookie': `${COOKIE}=${code}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` } });
    }
    if (!locked()) return pass();
    if (await valid(cookieOf(req, COOKIE))) return pass();
    if (url.pathname.startsWith('/api/')) return new Response(JSON.stringify({ error: 'Zugangscode nötig (8–14 Uhr).' }), { status: 401, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    return gatePage(safeTo(url.pathname + url.search), false);
  } catch (e) {
    return gatePage('/', false);
  }
}
