// Arcadia – Online-Bestenliste und Konten (Vercel-Funktion mit Upstash Redis über die REST-API)
// Konto = 12-stelliger Code. In der Datenbank liegt nur ein Hash davon, nie der Code selbst.
const crypto = require('crypto');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Bestenlisten: Name → { low: kleiner ist besser, max: höchster glaubwürdiger Wert }
const BOARDS = {
  snake: { max: 5000 },
  flug: { max: 5000 },
  dino: { max: 500000 },
  block: { max: 50000000 },
  fruit: { max: 200000 },
  stack: { max: 20000 },
  up: { max: 500000 },
  vier: { max: 1000 },
  ttt: { max: 1000 },
  // Zombie-Rekorde neu seit dem Portal-Wechsel (alte Listen zombie/zcoop bleiben unbenutzt liegen)
  zombie2: { max: 1000 },
  zcoop2: { max: 1000 },
  // Erz-Tycoon 2 (neue Rangliste seit dem Maschinen-Update): Gesamtverdienst
  tycoon3: { max: 1e30 }, // Erz-Tycoon ab dem Rekord-Reset: nur Verdienst ab dann (tycoon2 bleibt unbenutzt liegen)
  sol: { low: true, min: 30, max: 36000 },
  rail: { max: 1e8 },
};
// Bestenlisten der Version 2: nur noch Rekorde aus dem Rekord-Modus (die alten Listen bleiben unbenutzt liegen)
const LB = 'lb2:';
// Saison 3 sollte nur den Erz-Tycoon-Rekord betreffen: Die Ranglisten laufen wieder unter lb2:, einmalig werden die
// Einträge der kurzen lb3:-Zeit dazugemischt (bester Wert gewinnt). Erz-Tycoon zählt in der neuen Liste tycoon3.
// Alte Browser-Skripte ohne season: 3 dürfen weder speichern noch Rekorde melden.
const SEASON = 3, SAVEF = 'save3';

const BAD = ['arsch', 'fick', 'fuck', 'hure', 'nazi', 'hitler', 'nigg', 'neger', 'schwuchtel', 'fotze', 'wichs', 'bitch', 'cunt', 'dick', 'penis', 'vagina', 'sex', 'porn', 'kanake', 'spast', 'missgeburt', 'shit', 'scheiss', 'scheiß', 'hurensohn', 'whore', 'slut', 'faggot', 'retard', 'kkk', 'heil'];

// Cloud-Spielstand: erlaubte Schlüssel und Zusammenführen (es gewinnt immer das Bessere)
const SAVE_RX = /^(snake\.rec\.[a-z]+$|snake\.park$|(flug|dino|block|fruit|stack|up|vier|ttt|sol|zombie2|zcoop2|tycoon3|tycoon3n|rail)\.rec$|(sol|vier|ttt)\.stats$|zombie\.(xp|stars|research)$|tycoon2\.save$|rail\.save$)/;
const num = (x) => (Number.isFinite(+x) ? Math.max(0, +x) : 0);
function mergeVal(k, a, b) {
  if (a === undefined || a === null) return clean(k, b); if (b === undefined || b === null) return clean(k, a);
  a = clean(k, a); b = clean(k, b);
  if (k === 'snake.park') {
    const o = { ...a };
    for (const id in b) { const x = o[id], y = b[id]; o[id] = !x ? y : { t: Math.min(x.t, y.t), s: Math.max(x.s, y.s) }; }
    return o;
  }
  if (k === 'sol.stats') {
    const lo = (x, y) => (x && y ? Math.min(x, y) : x || y || 0);
    return { wins: Math.max(a.wins, b.wins), best1: lo(a.best1, b.best1), best3: lo(a.best3, b.best3) };
  }
  if (k === 'vier.stats' || k === 'ttt.stats') {
    const o = { ...a };
    for (const x in b) { const p = o[x] || { w: 0, l: 0, d: 0 }, q = b[x]; o[x] = { w: Math.max(p.w, q.w), l: Math.max(p.l, q.l), d: Math.max(p.d, q.d) }; }
    return o;
  }
  if (k === 'zombie.stars') { const o = { ...a }; for (const x in b) o[x] = Math.max(o[x] || 0, b[x] || 0); return o; }
  if (k === 'zombie.research') { const n = (b._t || 0) > (a._t || 0) ? { ...b } : { ...a }; if (a.e === b.e && a.e) n.b = Math.max(a.b || 0, b.b || 0); return n; } // Startpunkt der FP: immer der höhere
  if (k === 'tycoon2.save' || k === 'rail.save') return (b._t || 0) > (a._t || 0) ? b : a; // Spielstand: der neuere gewinnt
  if (k === 'sol.rec') return a && b ? Math.min(a, b) : a || b;
  return Math.max(a, b);
}
// Nur erwartete Formen übernehmen, damit niemand Müll speichern kann
// Erz-Tycoon-Spielstand: nur Zahlen, Objekte und kurze Listen mit harmlosen Schlüsseln, begrenzte Größe
function cleanTree(v, d) {
  if (typeof v === 'number') return num(v);
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (d > 3 || !v || typeof v !== 'object') return 0;
  if (Array.isArray(v)) return v.slice(0, 12).map((x) => cleanTree(x, d + 1));
  const o = {}; for (const x of Object.keys(v).slice(0, 40)) if (/^[A-Za-z0-9_]{1,12}$/.test(x)) o[x] = cleanTree(v[x], d + 1);
  return o;
}
function clean(k, v) {
  if (k === 'rail.save') { const o = cleanTree(v, 0); return o && typeof o === 'object' && JSON.stringify(o).length <= 4000 ? o : {}; }
  if (k === 'tycoon2.save') { const o = cleanTree(v, 0); return o && typeof o === 'object' && JSON.stringify(o).length <= 16000 ? o : {}; }
  if (k === 'snake.park') {
    const o = {}; if (v && typeof v === 'object') for (const id of Object.keys(v).slice(0, 100)) if (/^[a-z0-9]{1,8}$/.test(id) && v[id]) o[id] = { t: num(v[id].t), s: Math.min(5, num(v[id].s)) };
    return o;
  }
  if (k === 'zombie.stars') { const o = {}; if (v && typeof v === 'object') for (const x of Object.keys(v).slice(0, 10)) if (/^\d$/.test(x)) o[x] = Math.min(3, num(v[x])); return o; }
  if (k === 'zombie.research') { const o = { _t: num(v && v._t) }; if (v && v.e) o.e = Math.floor(num(v.e)); if (v && v.b) o.b = Math.floor(num(v.b)); if (v && typeof v === 'object') for (const x of Object.keys(v).slice(0, 80)) if (/^[a-z]_[a-z]{2,8}$/.test(x)) o[x] = Math.min(3, Math.floor(num(v[x]))); return o; }
  if (k === 'sol.stats') return { wins: num(v && v.wins), best1: num(v && v.best1), best3: num(v && v.best3) };
  if (k === 'vier.stats' || k === 'ttt.stats') {
    const o = {}; if (v && typeof v === 'object') for (const x of Object.keys(v).slice(0, 30)) if (/^k\d(s\d)?$/.test(x) && v[x]) o[x] = { w: num(v[x].w), l: num(v[x].l), d: num(v[x].d) };
    return o;
  }
  return num(v);
}

async function redis(cmds) {
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('db ' + r.status);
  const out = await r.json();
  return out.map((x) => (x.error ? null : x.result));
}
const xpFor = (L) => 50 * L * (L - 1);
function levelOf(xp) { let L = 1; while (xpFor(L + 1) <= xp) L++; return L; }
const uidOf = (code) => crypto.createHash('sha256').update('arcadia:' + code).digest('hex').slice(0, 20);
const cleanCode = (c) => String(c || '').replace(/\D/g, '');
function cleanName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (n.length < 2) return null;
  const flat = n.toLowerCase().replace(/[^a-zäöüß]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a');
  if (BAD.some((w) => flat.includes(w))) return null;
  return n;
}
function ip(req) { return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x'; }
async function limited(key, max, sec) {
  const [n] = await redis([['INCR', key], ['EXPIRE', key, sec, 'NX']]);
  return n > max;
}
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return new Promise((ok) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { ok({}); } }); });
}

const DEV_NAME = 'cyan032';
module.exports = async (req, res) => {
  const send = (code, data, cache) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', cache || 'no-store');
    res.end(JSON.stringify(data));
  };
  if (!URL_ || !TOKEN) return send(503, { error: 'Datenbank ist nicht verbunden.' });
  try {
    // einmalig: Rekorde aus lb3: zurück in die alten Listen mischen
    const [mig] = await redis([['SET', 'mig:lb3to2', '1', 'NX']]);
    if (mig === 'OK') await redis(Object.keys(BOARDS).map((k) => ['ZUNIONSTORE', 'lb2:' + k, 2, 'lb2:' + k, 'lb3:' + k, 'AGGREGATE', BOARDS[k].low ? 'MIN' : 'MAX']));
    // einmalig (13.12.): Erz-Tycoon-Rekorde an den gebremsten Aktien-Bonus anpassen (alt 1 + 0,1·A, neu 1 + 2·log2(1 + A/10))
    const [mig2] = await redis([['SET', 'mig:aktnerf', '1', 'NX']]);
    if (mig2 === 'OK') {
      const all = (await redis([['ZRANGE', LB + 'tycoon3', 0, -1, 'WITHSCORES']]))[0] || [], ids = all.filter((_, i) => i % 2 === 0);
      const saves = ids.length ? await redis(ids.map((u) => ['HGET', 'u:' + u, SAVEF])) : [], cmds = [];
      ids.forEach((u, i) => { const sc = +all[i * 2 + 1]; let A = Math.floor(Math.sqrt(sc / 2e6)), w = 0;
        try { const sv = JSON.parse(saves[i] || '{}')['tycoon2.save']; const o = typeof sv === 'string' ? JSON.parse(sv) : sv; if (o && o.aktien >= 0) { A = o.aktien | 0; w = (o.res && o.res.r && o.res.r.w_akt) | 0; } } catch (e) {}
        const f = Math.min(1, (1 + 2 * (1 + 0.1 * w) * Math.log2(1 + A / 10)) / (1 + (0.1 + 0.01 * w) * A));
        if (f < 1) cmds.push(['ZADD', LB + 'tycoon3', 'XX', Math.max(1, Math.round(sc * f)), u]); });
      if (cmds.length) await redis(cmds);
    }
    // ---------- Lesen: Top 10 (wird 60 s im Vercel-Cache gehalten, spart Datenbank-Befehle) ----------
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://x').searchParams;
      const boards = String(q.get('boards') || '').split(',').filter((b) => BOARDS[b]).slice(0, 20);
      if (!boards.length) return send(400, { error: 'Unbekannte Liste.' });
      const lists = await redis(boards.map((b) => BOARDS[b].low ? ['ZRANGE', LB + b, 0, 9, 'WITHSCORES'] : ['ZRANGE', LB + b, 0, 9, 'REV', 'WITHSCORES']));
      const uids = [...new Set(lists.flatMap((l) => (l || []).filter((_, i) => i % 2 === 0)))];
      const [names, lvs] = uids.length ? await redis([['HMGET', 'names', ...uids], ['HMGET', 'lv', ...uids]]) : [[], []];
      const nameOf = Object.fromEntries(uids.map((u, i) => [u, names[i] || '???']));
      const lvOf = Object.fromEntries(uids.map((u, i) => [u, +lvs[i] || 1]));
      const result = {};
      boards.forEach((b, i) => {
        const l = lists[i] || [], rows = [];
        for (let j = 0; j < l.length; j += 2) rows.push({ id: l[j].slice(0, 6), name: nameOf[l[j]], lv: lvOf[l[j]], score: +l[j + 1] });
        result[b] = rows;
      });
      return send(200, result, 'public, s-maxage=60, stale-while-revalidate=120');
    }
    if (req.method !== 'POST') return send(405, { error: 'Nur GET oder POST.' });

    const b = await body(req), action = b.action;
    // ---------- 2 Spieler online (Zombie Defense): Raum-Aufbau über Redis, danach direkt per WebRTC ----------
    if (/^(room_|relay_)/.test(action || '')) {
      if (await limited('rlr:' + ip(req), 150, 10)) return send(429, { error: 'Zu viele Anfragen, kurz warten.' });
      const rk = 'room:' + String(b.room || '').replace(/\D/g, '').slice(0, 4), str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
      if (action === 'room_create') {
        if (await limited('rlroom:' + ip(req), 30, 3600)) return send(429, { error: 'Zu viele Räume, später nochmal.' });
        const val = JSON.stringify({ offer: str(b.offer, 20000), name: cleanName(b.name) || 'Spieler' });
        for (let i = 0; i < 12; i++) { const room = String(1000 + crypto.randomInt(9000)); const [ok] = await redis([['SET', 'room:' + room, val, 'EX', 3600, 'NX']]); if (ok) return send(200, { room }); }
        return send(503, { error: 'Kein Raum frei, nochmal versuchen.' });
      }
      if (rk.length !== 9) return send(400, { error: 'Der Raum-Code hat 4 Ziffern.' });
      if (action === 'room_get') { const [v] = await redis([['GET', rk]]); if (!v) return send(404, { error: 'Diesen Raum gibt es nicht (mehr).' }); return send(200, JSON.parse(v)); }
      if (action === 'room_answer') { await redis([['SET', rk + ':a', JSON.stringify({ answer: str(b.answer, 20000), name: cleanName(b.name) || 'Spieler' }), 'EX', 3600]]); return send(200, { ok: 1 }); }
      if (action === 'room_poll') { const [v] = await redis([['GET', rk + ':a']]); return send(200, v ? JSON.parse(v) : { wait: 1 }); }
      // Ersatzweg, falls keine direkte Verbindung klappt: Host legt den Spielstand ab und holt Befehle, Gast umgekehrt
      if (action === 'relay_host') { const out = await redis([['SET', rk + ':s', str(b.state, 60000), 'EX', 120], ['LPOP', rk + ':c', 50]]); return send(200, { cmds: out[1] || [] }); }
      if (action === 'relay_guest') {
        const cmds = Array.isArray(b.cmds) ? b.cmds.slice(0, 20).map((c) => str(c, 2000)).filter(Boolean) : [];
        const q = [['GET', rk + ':s']]; if (cmds.length) q.push(['RPUSH', rk + ':c', ...cmds], ['EXPIRE', rk + ':c', 120]);
        const out = await redis(q); return send(200, { state: out[0] || null });
      }
      return send(400, { error: 'Unbekannte Aktion.' });
    }
    if (await limited('rl:' + ip(req), 60, 60)) return send(429, { error: 'Zu viele Anfragen, kurz warten.' });

    if (action === 'register') {
      const name = cleanName(b.name);
      if (!name) return send(400, { error: 'Dieser Name geht nicht.' });
      if (name.toLowerCase() === DEV_NAME) return send(400, { error: 'Dieser Name ist vergeben.' });
      if (await limited('rlreg:' + ip(req), 5, 3600)) return send(429, { error: 'Zu viele neue Konten, später nochmal.' });
      let code = '';
      for (let i = 0; i < 12; i++) code += crypto.randomInt(10);
      const uid = uidOf(code);
      // Erfahrung, die vorher ohne Konto gesammelt wurde, darf mit (begrenzt)
      const xp = Math.max(0, Math.min(3000, Math.floor(Number(b.xp) || 0)));
      await redis([['HSET', 'u:' + uid, 'name', name, 'created', Date.now(), 'xp', xp], ['HSET', 'names', uid, name], ['HSET', 'lv', uid, levelOf(xp)]]);
      return send(200, { code, name, id: uid.slice(0, 6), xp });
    }

    const code = cleanCode(b.code);
    if (code.length !== 12) return send(400, { error: 'Der Code hat 12 Ziffern.' });
    const uid = uidOf(code);
    const [name] = await redis([['HGET', 'u:' + uid, 'name']]);
    if (!name) {
      await limited('rlbad:' + ip(req), 1000, 3600);
      return send(404, { error: 'Diesen Code gibt es nicht.' });
    }

    if (action === 'login') {
      const keys = Object.keys(BOARDS);
      const scores = await redis([...keys.map((k) => ['ZSCORE', LB + k, uid]), ['HGET', 'u:' + uid, 'xp']]);
      const mine = {}; keys.forEach((k, i) => { if (scores[i] !== null) mine[k] = +scores[i]; });
      return send(200, { name, id: uid.slice(0, 6), scores: mine, xp: +scores[keys.length] || 0 });
    }
    // Entwickler-Modus (Zombie Defense) nur für das Konto des Entwicklers
    if (action === 'dev') return send(200, { dev: name.toLowerCase() === DEV_NAME });
    if (action === 'rename') {
      const n = cleanName(b.name);
      if (!n) return send(400, { error: 'Dieser Name geht nicht.' });
      if (n.toLowerCase() === DEV_NAME && name.toLowerCase() !== DEV_NAME) return send(400, { error: 'Dieser Name ist vergeben.' });
      await redis([['HSET', 'u:' + uid, 'name', n], ['HSET', 'names', uid, n]]);
      return send(200, { name: n });
    }
    if (action === 'save') {
      const incoming = b.data && typeof b.data === 'object' ? b.data : {};
      if (JSON.stringify(incoming).length > 60000) return send(413, { error: 'Spielstand zu groß.' });
      if (await limited('rlsave:' + uid, 20, 60)) return send(429, { error: 'Zu oft gespeichert.' });
      if (b.season !== SEASON) return send(200, { data: {} });
      // alter Cloud-Stand (vor Saison 3) und neuer werden zusammengeführt, damit nichts außer dem Erz-Tycoon-Rekord verloren geht
      const [old, raw] = await redis([['HGET', 'u:' + uid, 'save'], ['HGET', 'u:' + uid, SAVEF]]);
      let stored = {}, prev = {}; try { stored = JSON.parse(raw || '{}'); } catch (e) {} try { prev = JSON.parse(old || '{}'); } catch (e) {}
      for (const k of Object.keys(prev)) if (SAVE_RX.test(k)) stored[k] = mergeVal(k, prev[k], stored[k]);
      const merged = {};
      for (const k of new Set([...Object.keys(stored), ...Object.keys(incoming)])) if (SAVE_RX.test(k)) merged[k] = mergeVal(k, stored[k], incoming[k]);
      const out = JSON.stringify(merged);
      if (out !== raw) await redis([['HSET', 'u:' + uid, SAVEF, out]]);
      return send(200, { data: merged });
    }
    if (action === 'xp') {
      const n = Math.floor(Number(b.n) || 0);
      if (n < 1 || n > 150) return send(400, { error: 'Ungültige XP.' });
      if (await limited('rlxp:' + uid, 30, 60)) return send(429, { error: 'Zu viele XP auf einmal.' });
      const [xp] = await redis([['HINCRBY', 'u:' + uid, 'xp', n]]);
      await redis([['HSET', 'lv', uid, levelOf(+xp)]]);
      return send(200, { xp: +xp, level: levelOf(+xp) });
    }
    if (action === 'submit') {
      // mehrere Rekorde auf einmal: { scores: { board: wert } }
      if (b.season !== SEASON) return send(200, { ok: [] });
      const s = b.scores || {}, cmds = [], done = [];
      for (const [board, raw] of Object.entries(s).slice(0, 25)) {
        const cfg = BOARDS[board], v = Number(raw);
        if (!cfg || !Number.isFinite(v) || v <= 0 || v > cfg.max || (cfg.min && v < cfg.min)) continue;
        cmds.push(['ZADD', LB + board, cfg.low ? 'LT' : 'GT', Math.round(v * 10) / 10, uid]); done.push(board);
      }
      if (cmds.length) await redis(cmds);
      return send(200, { ok: done });
    }
    return send(400, { error: 'Unbekannte Aktion.' });
  } catch (e) {
    return send(500, { error: 'Server-Fehler.' });
  }
};
