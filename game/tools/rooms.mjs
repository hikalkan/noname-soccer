// The place where two players find each other. It opens a room, hands the card of one browser to the other and the answer back, and forgets both. The match never comes through here: from then on the two browsers talk to each other directly (src/net/).
//   npm run dev, npm run preview         have it built in, see vite.config.ts
//   node tools/rooms.mjs [port] [host]   the same on its own, 5181 on 127.0.0.1: for a web server that serves dist/ and passes /api/rooms on to it, with Host as it came
// One route, POST with JSON only: { do: 'open' | 'join' | 'send' | 'poll' | 'close', … }. Codes and keys travel in the body, never in an address, and nothing is logged or written to a disk. HTTP tells whether the request was in order, `error` in a good answer what has become of the room.
// Environment, all of it optional:
//   ROOM_ORIGIN       https://oyun.example      only pages from there, where Host does not come through. Several with commas, as below
//   ROOM_PROXY        1                         there is a proxy in front: the last entry of X-Forwarded-For is the visitor
//   ROOM_STUN         stun:stun.example:3478    for rooms over the internet
//   ROOM_TURN         turn:turn.example:3478    a relay for networks that let nobody through, with
//   ROOM_TURN_SECRET  …                         the shared secret of coturn (use-auth-secret). It stays here: every player gets a password of his own that is good for two hours
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const ROUTE = '/api/rooms';
/** Nothing that looks like something else: of 8 and B, 6 and G, 5 and S, 2 and Z, V and U one is there, of 0 O Q 1 I none. The same as in src/net/code.ts */
export const ALPHABET = '23456789ACDEFHJKLMNPRTVWXY', SIZE = 8;
const MINUTE = 60_000;
/** body, text = how long they may be. rooms, mine = open at a time, all of them and of one visitor. life = how long a room waits for the second player, meet = how long the two have from then on, ms. any, open, join = requests of one visitor in a minute */
export const LIMITS = { body: 6000, text: 4000, rooms: 500, mine: 40, life: 10 * MINUTE, meet: 90_000, any: 600, open: 30, join: 30 };
/** a password for the relay, seconds */
const TURN_LIFE = 2 * 3600;

const no = (status, error) => Object.assign(new Error(error), { status });
const secretKey = () => randomBytes(16).toString('base64url');
const newCode = () => Array.from({ length: SIZE }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

const read = (req) => new Promise((go, stop) => {
  const parts = []; let size = 0;
  req.on('data', (part) => { size += part.length; if (size > LIMITS.body) stop(no(413, 'odd')); else parts.push(part); });
  req.on('end', () => go(Buffer.concat(parts).toString('utf8'))); req.on('error', stop);
});
const reply = (res, status, body) => {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }; if (status === 405) headers.allow = 'POST'; if (status === 413) headers.connection = 'close'; // the rest of it is not waited for
  res.writeHead(status, headers); res.end(JSON.stringify(body));
};

/** A new house without rooms. Returns what answers a request, as Node and Connect want it: whatever is not for ROUTE goes on to `next` */
export function rooms(env = process.env) {
  const list = (name) => (env[name] ?? '').split(',').map((s) => s.trim()).filter(Boolean), origins = list('ROOM_ORIGIN'), stun = list('ROOM_STUN'), turn = list('ROOM_TURN'), secret = env.ROOM_TURN_SECRET, proxy = env.ROOM_PROXY === '1';
  /** by its code: keys and mail of both sides, 0 = who has opened it */ const all = new Map();
  /** who has asked how often since `since` */ const tally = new Map(); let since = 0;

  const often = (ip, what) => { const who = `${what} ${ip}`, n = (tally.get(who) ?? 0) + 1; tally.set(who, n); if (n > LIMITS[what]) throw no(429, 'many'); };
  /** nothing runs by itself: what is over goes with the next request */
  const sweep = () => { const now = Date.now(); if (now - since >= MINUTE) { since = now; tally.clear(); } for (const [code, room] of all) if (room.until <= now) all.delete(code); };
  const ice = (wide) => {
    const L = []; if (!wide) return L; if (stun.length) L.push({ urls: stun });
    if (turn.length && secret) { const username = `${Math.floor(Date.now() / 1000) + TURN_LIFE}:${randomBytes(6).toString('hex')}`; L.push({ urls: turn, username, credential: createHmac('sha1', secret).update(username).digest('base64') }); } return L;
  };
  /** the room somebody has the key of, and on which side of it he is */
  const seat = ({ code, key }) => { const room = all.get(code), side = room && typeof key === 'string' ? room.keys.findIndex((k) => same(k, key)) : -1; return side < 0 ? null : { room, side }; };
  const mustSeat = (ask) => { const s = seat(ask); if (!s) throw no(200, 'gone'); return s; };

  const DO = {
    open({ wide }, ip) {
      often(ip, 'open'); if (all.size >= LIMITS.rooms || [...all.values()].filter((r) => r.ip === ip).length >= LIMITS.mine) throw no(429, 'many');
      let code = newCode(); while (all.has(code)) code = newCode(); const key = secretKey(); all.set(code, { ip, wide: wide === true, until: Date.now() + LIMITS.life, keys: [key], mail: [null, null] }); return { code, key, left: LIMITS.life, ice: ice(wide === true) };
    },
    /** There is one chair. Whoever has not agreed to the internet is told before he takes it */
    join({ code, wide }, ip) {
      often(ip, 'join'); const room = all.get(code); if (!room) throw no(200, 'gone'); if (room.keys.length > 1) throw no(200, 'used'); if (room.wide && wide !== true) throw no(200, 'wide');
      const key = secretKey(); room.keys.push(key); room.until = Date.now() + LIMITS.meet; return { key, wide: room.wide, left: LIMITS.meet, ice: ice(room.wide) };
    },
    /** for the other side, once: first the offer of the second player, then the answer of the first. What it means is up to the browser, which reads it with care (src/net/code.ts) */
    send(ask) { const { room, side } = mustSeat(ask), { text } = ask; if (typeof text !== 'string' || text.length > LIMITS.text || !/^[\w-]+$/.test(text)) throw no(400, 'odd'); if (room.mail[1 - side] || (!side && !room.mail[0])) throw no(200, 'used'); room.mail[1 - side] = text; return {}; },
    poll(ask) { const { room, side } = mustSeat(ask); return { text: room.mail[side], met: room.keys.length > 1, left: room.until - Date.now() }; },
    close(ask) { if (seat(ask)) all.delete(ask.code); return {}; },
  };

  /** Only our own page: its origin is where it asks. A browser sends that with every POST, and nobody else's page can change it */
  const ours = ({ headers: { origin, host, 'sec-fetch-site': site } }) => !!origin && (!site || site === 'same-origin') && (origins.length ? origins.includes(origin) : URL.canParse(origin) && new URL(origin).host === host);
  const visitor = (req) => (proxy && (req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || req.socket?.remoteAddress || '?';
  const answer = async (req) => {
    if (req.method !== 'POST') throw no(405, 'odd'); if (!ours(req)) throw no(403, 'odd'); if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw no(415, 'odd');
    sweep(); const ip = visitor(req); often(ip, 'any'); const text = await read(req); let ask; try { ask = JSON.parse(text); } catch { throw no(400, 'odd'); }
    if (!ask || typeof ask !== 'object' || !Object.hasOwn(DO, ask.do)) throw no(400, 'odd'); return DO[ask.do](ask, ip);
  };
  return async function serve(req, res, next) {
    if ((req.url ?? '').split('?')[0] !== ROUTE) { if (next) next(); else reply(res, 404, {}); return; }
    try { reply(res, 200, await answer(req)); } catch (e) { reply(res, e.status ?? 500, { error: e.status ? e.message : 'odd' }); }
  };
}

/** for vite.config.ts: the same in both of its servers. A build has nothing of it */
export const roomService = () => { const add = (server) => { server.middlewares.use(rooms()); }; return { name: 'noname-soccer-rooms', configureServer: add, configurePreviewServer: add }; };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [port = '5181', host = '127.0.0.1'] = process.argv.slice(2), serve = rooms(); createServer({ requestTimeout: 10_000 }, (req, res) => void serve(req, res)).listen(+port, host, () => console.log(`http://${host}:${port}${ROUTE}`));
}
