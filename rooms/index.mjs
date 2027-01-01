// The public API never places a room code or a session key in a URL.
// Only the two connection descriptions travel here. The match is peer to peer.
import { DurableObject } from 'cloudflare:workers';

const alphabet = '23456789ACDEFHJKLMNPRTVWXY';
const validCode = new RegExp('^[' + alphabet + ']{8}$');
const token = () => crypto.randomUUID().replaceAll('-', '');
const error = (name, status = 200) => Response.json({ error: name }, { status });
function newCode() {
  let code = '';
  const ceiling = 256 - 256 % alphabet.length;
  while (code.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(12))) {
      if (b < ceiling) code += alphabet[b % alphabet.length];
      if (code.length === 8) break;
    }
  }
  return code;
}

async function read(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return error('odd', 415);
  if (!request.body) return error('odd', 400);
  const reader = request.body.getReader();
  const bytes = new Uint8Array(6000);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > bytes.length) {
      await reader.cancel().catch(() => {});
      return error('odd', 413);
    }
    bytes.set(value, n);
    n += value.length;
  }
  let a;
  try { a = JSON.parse(new TextDecoder().decode(bytes.subarray(0, n))); }
  catch { return error('odd', 400); }
  if (!['open', 'join', 'poll', 'send', 'close'].includes(a?.do)) return error('odd', 400);
  if (a.do !== 'open' && (typeof a.code !== 'string' || !validCode.test(a.code))) return error('gone');
  return a;
}

async function route(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (request.method !== 'POST') return error('odd', 405);
  const key = request.headers.get('CF-Connecting-IP') || 'local';
  if (!(await env.ALL.limit({ key })).success) return error('many', 429);
  const ask = await read(request);
  if (ask instanceof Response) return ask;
  if (['open', 'join'].includes(ask.do) && !(await env.START.limit({ key: ask.do + key })).success) return error('many', 429);
  for (let i = 0; i < 3; i++) {
    if (ask.do === 'open') ask.code = newCode();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(ask.code));
    const answer = await stub.fetch('https://room.internal/', { method: 'POST', body: JSON.stringify(ask) });
    if (answer.status !== 409) return answer;
  }
  return error('many', 429);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/rooms' || url.search) return error('odd', 404);
    const origin = request.headers.get('origin');
    if (!origin || !env.ORIGINS.split(',').map(o => o.trim()).includes(origin)) return error('odd', 403);
    let result;
    try { result = await route(request, env); }
    catch { result = error('service', 503); }
    const reply = new Response(result.body, result);
    reply.headers.set('Access-Control-Allow-Origin', origin);
    reply.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    reply.headers.set('Access-Control-Allow-Methods', 'POST');
    reply.headers.set('Access-Control-Max-Age', '600');
    reply.headers.set('Vary', 'Origin');
    reply.headers.set('Cache-Control', 'no-store');
    reply.headers.set('X-Content-Type-Options', 'nosniff');
    return reply;
  }
};

// One object per code. Serialize requests, including the write that grants the
// guest seat. Polling and retries can never extend either expiry time.
export class Room extends DurableObject {
  async fetch(request) {
    const a = await request.json();
    return this.ctx.blockConcurrencyWhile(async () => {
      const db = this.ctx.storage;
      let room = await db.get('room');
      const now = Date.now();
      if (room && now >= room.until) {
        await db.deleteAll();
        room = null;
      }
      if (a.do === 'open') {
        if (room) return error('used', 409);
        const key = token(), left = 600_000;
        await db.setAlarm(now + left);
        await db.put('room', { keys: [key], mail: [null, null], until: now + left, wide: a.wide === true });
        return Response.json({ code: a.code, key, left, ice: [] });
      }
      if (!room) return a.do === 'close' ? Response.json({}) : error('gone');
      if (a.do === 'join') {
        if (room.keys.length > 1) return error('used');
        if (room.wide && a.wide !== true) return error('wide');
        const key = token(), left = 90_000;
        room.keys.push(key);
        room.until = now + left;
        await db.setAlarm(room.until);
        await db.put('room', room);
        return Response.json({ key, wide: room.wide, left, ice: [] });
      }
      const side = room.keys.indexOf(a.key);
      if (a.do === 'close') {
        if (side >= 0) {
          await db.deleteAll();
          await db.deleteAlarm();
        }
        return Response.json({});
      }
      if (side < 0) return error('gone');
      if (a.do === 'poll') return Response.json({ text: room.mail[side], met: room.keys.length > 1, left: room.until - now });
      if (a.do !== 'send' || typeof a.text !== 'string' || a.text.length > 4000 || !/^[\w-]+$/.test(a.text)) return error('odd', 400);
      if (room.mail[1 - side] || (side === 0 && !room.mail[0])) return error('used');
      room.mail[1 - side] = a.text;
      await db.put('room', room);
      return Response.json({});
    });
  }

  async alarm() {
    const db = this.ctx.storage;
    const room = await db.get('room');
    if (!room || room.until <= Date.now()) await db.deleteAll();
    else await db.setAlarm(room.until);
  }
}
