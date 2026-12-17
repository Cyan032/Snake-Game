// Lokaler Testserver für Arcadia: statische Dateien + /api/arcadia + Mini-Redis im Speicher. Start: node tools/devserver.js → http://localhost:8124
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const db = new Map();
const z = (k) => { if (!db.has(k)) db.set(k, new Map()); return db.get(k); };
const EXP = new Map();
function run([cmd, ...a]) {
  cmd = cmd.toUpperCase();
  for (const [k, t] of EXP) if (t < Date.now()) { db.delete(k); EXP.delete(k); }
  if (cmd === 'HDEL') { const h = db.get(a[0]); let n = 0; if (h) for (const f of a.slice(1)) if (h.delete(f)) n++; return n; }
  if (cmd === 'ZREM') { const s = db.get(a[0]); return s && s.delete(a[1]) ? 1 : 0; }
  if (cmd === 'INCR') { const v = (+db.get(a[0]) || 0) + 1; db.set(a[0], v); return v; }
  if (cmd === 'EXPIRE') { if (!(a[2] === 'NX' && EXP.has(a[0]))) EXP.set(a[0], Date.now() + a[1] * 1000); return 1; }
  if (cmd === 'HSET') { const h = z(a[0]); for (let i = 1; i < a.length; i += 2) h.set(String(a[i]), String(a[i + 1])); return 1; }
  if (cmd === 'HINCRBY') { const h = z(a[0]); const v = (+h.get(a[1]) || 0) + +a[2]; h.set(a[1], String(v)); return v; }
  if (cmd === 'HGET') { const h = db.get(a[0]); return h && h.has(a[1]) ? h.get(a[1]) : null; }
  if (cmd === 'HMGET') { const h = db.get(a[0]) || new Map(); return a.slice(1).map((f) => (h.has(f) ? h.get(f) : null)); }
  if (cmd === 'ZADD') { const s = z(a[0]); const mode = a[1]; const sc = +a[2], m = a[3]; const old = s.get(m);
    if (old === undefined || (mode === 'GT' && sc > old) || (mode === 'LT' && sc < old)) s.set(m, sc); return 1; }
  if (cmd === 'ZSCORE') { const s = db.get(a[0]); return s && s.has(a[1]) ? String(s.get(a[1])) : null; }
  if (cmd === 'ZRANGE') { const s = db.get(a[0]) || new Map(); let e = [...s.entries()].sort((x, y) => x[1] - y[1]);
    if (a.includes('REV')) e.reverse(); e = e.slice(+a[1], +a[2] + 1); return e.flatMap(([m, sc]) => [m, String(sc)]); }
  if (cmd === 'SET') { if (a.includes('NX') && db.has(a[0])) return null; db.set(a[0], String(a[1])); const ei = a.indexOf('EX'); if (ei > 1) EXP.set(a[0], Date.now() + a[ei + 1] * 1000); else EXP.delete(a[0]); return 'OK'; }
  if (cmd === 'GET') { const v = db.get(a[0]); return typeof v === 'string' ? v : v === undefined ? null : String(v); }
  if (cmd === 'DEL') { let n = 0; for (const k of a) { EXP.delete(k); if (db.delete(k)) n++; } return n; }
  if (cmd === 'RPUSH') { const l = db.get(a[0]) || []; l.push(...a.slice(1)); db.set(a[0], l); return l.length; }
  if (cmd === 'LPOP') { const l = db.get(a[0]) || []; const n = +a[1] || 1; const out = l.splice(0, n); return a[1] ? (out.length ? out : null) : out[0] || null; }
  throw new Error('unbekannt ' + cmd);
}
http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    try { const cs = JSON.parse(b); global.CMDS = (global.CMDS || 0) + cs.length; const out = cs.map((c) => ({ result: run(c) })); res.end(JSON.stringify(out)); }
    catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.message })); }
  });
}).listen(8125);

process.env.KV_REST_API_URL = 'http://localhost:8125';
process.env.KV_REST_API_TOKEN = 'test';
const handler = require(ROOT + '/api/arcadia.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__cmds') return res.end(String(global.CMDS || 0));
  if (u.pathname === '/api/arcadia') return handler(req, res);
  let p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(8124, () => console.log('läuft'));
