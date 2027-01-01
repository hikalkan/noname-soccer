// The public site uses the original Supabase project. Only the pairing messages
// go over Realtime. Once the data channel opens it no longer needs the room.
import { ALPHABET, SIZE, whole, unpack } from './code.ts';
import { Dial, Fault, type Why } from './dial.ts';
import type { Trip } from './meet.ts';
import config from './online.json' with { type: 'json' };

const LIFE = 600_000, CONNECT = 10_000, FIND = 8000, PAIR = 60_000;
const event = 'pair', utf8 = new TextEncoder();
const id = () => crypto.randomUUID();

export function roomCode(): string {
  let code = '';
  const n = ALPHABET.length;
  while (code.length < SIZE) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0];
    if (byte < 256 - 256 % n) code += ALPHABET[byte % n];
  }
  return code;
}

// Never use the invitation itself as a public topic. Someone subscribed to
// that topic without the invitation shouldn't get either browser's addresses.
export async function roomEnvelope(code: string) {
  if (!whole(code)) throw new Fault('gone');
  const hash = (use: string) => crypto.subtle.digest('SHA-256', utf8.encode('noname-web-1/' + use + '/' + code));
  const topic = 'realtime:noname-web-1:' + Array.from(new Uint8Array(await hash('room')), b => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', await hash('message'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    topic,
    async seal(message: Message) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8.encode(JSON.stringify(message)));
      return btoa(String.fromCharCode(...iv, ...new Uint8Array(bytes)));
    },
    async read(data: unknown): Promise<Message | null> {
      if (typeof data !== 'string' || data.length > 12_000) return null;
      try {
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
        const m = JSON.parse(new TextDecoder().decode(plain));
        return m && typeof m.from === 'string' && m.from.length === 36 && typeof m.wide === 'boolean' ? m : null;
      } catch { return null; }
    },
  };
}

interface Message {
  op: 'hello' | 'admit' | 'used' | 'wide' | 'offer' | 'answer' | 'leave';
  from: string;
  to?: string;
  wide: boolean;
  card?: string;
}

// One short-lived credential per participant, only after both agreed to Internet.
// If the function is unavailable the existing Dial fallback still tries STUN.
export async function relay(signal: AbortSignal): Promise<RTCIceServer[]> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal.aborted) throw new Fault('stop');
  signal.addEventListener('abort', stop);
  const timer = setTimeout(stop, 5000);
  try {
    const r = await fetch(config.url + '/functions/v1/turn', {
      headers: { apikey: config.publishable, Authorization: 'Bearer ' + config.publishable, Accept: 'application/json' },
      signal: controller.signal, redirect: 'error', cache: 'no-store', credentials: 'omit',
    });
    if (!r.ok) return [];
    const data = await r.json();
    const servers: RTCIceServer[] = [];
    for (const entry of [data.iceServers].flat()) {
      const urls = [entry?.urls].flat().filter((s): s is string => typeof s === 'string'
        && /^(?:stun|turn|turns):[a-z0-9.-]+(:\d+)?(\?transport=(tcp|udp))?$/i.test(s) && !/:53(?:$|\?)/.test(s));
      if (!urls.length) continue;
      if (urls.some(url => /^turns?:/i.test(url))) {
        if (typeof entry.username !== 'string' || typeof entry.credential !== 'string') continue;
        servers.push({ urls, username: entry.username, credential: entry.credential });
      } else servers.push({ urls });
    }
    return servers;
  } catch { return []; }
  finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
}

/** JSON v1 protocol as in the original game. A host admits just one guest.
 * An Internet room stays open when a guest first needs to consent. */
export async function pair(t: Trip, invitation?: string): Promise<void> {
  if (t.signal.aborted) throw new Fault('stop');
  const host = invitation === undefined, code = invitation ?? roomCode();
  const { topic, seal, read } = await roomEnvelope(code);
  if (t.signal.aborted) throw new Fault('stop');
  const self = id(), life = new AbortController();
  const socket = new WebSocket(config.url.replace(/^https:/, 'wss:') +
    '/realtime/v1/websocket?apikey=' + encodeURIComponent(config.publishable) + '&vsn=1.0.0');
  let dial: Dial | undefined, other = '', wide = t.wide, ref = 0;
  let joined = false, started = false, finished = false;
  let ice: Promise<RTCIceServer[]> = Promise.resolve([]);
  let deadline: ReturnType<typeof setTimeout>, tick: ReturnType<typeof setInterval>, heartbeat: ReturnType<typeof setInterval>;
  let cancel: () => void;
  const push = (event: string, payload: object, channel = topic) => {
    if (socket.readyState !== WebSocket.OPEN) throw new Fault('offline');
    socket.send(JSON.stringify({ topic: channel, event, payload, ref: String(++ref), join_ref: channel === topic ? '1' : null }));
  };
  async function send(op: Message['op'], to = other, card?: string) {
    const data = await seal({ from: self, to, op, wide, card });
    if (!finished) push('broadcast', { type: 'broadcast', event, payload: { data } });
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = (why: Why) => reject(new Fault(why));
      const expire = (ms: number, why: Why) => {
        clearTimeout(deadline);
        deadline = setTimeout(() => fail(why), ms);
      };
      cancel = () => fail('stop');
      t.signal.addEventListener('abort', cancel);
      expire(CONNECT, 'offline');
      socket.onerror = socket.onclose = () => fail('offline');
      socket.onopen = () => push('phx_join', {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: false, key: self }, postgres_changes: [], private: false },
        access_token: config.publishable,
      });
      function onJoin() {
        joined = true;
        heartbeat = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) push('heartbeat', {}, 'phoenix');
        }, 20_000);
        if (host) {
          const end = Date.now() + LIFE;
          expire(LIFE, 'late');
          t.room(code); t.left(LIFE);
          tick = setInterval(() => t.left(Math.max(0, end - Date.now())), 1000);
        } else {
          expire(FIND, 'gone');
          void send('hello').catch(reject);
          tick = setInterval(() => void send('hello').catch(reject), 1600);
        }
      }
      async function receive(m: Message) {
        if (m.from === self || (m.to && m.to !== self) || finished) return;
        if (host && m.op === 'hello') {
          if (other) {
            if (other !== m.from) await send('used', m.from);
            return;
          }
          if (wide && !m.wide) return send('wide', m.from);
        } else if (!host && !other && m.to === self) {
          if (m.op === 'used') return fail('used');
          if (m.op === 'wide' || (m.op === 'admit' && m.wide && !t.wide)) return fail('wide');
          if (m.op !== 'admit') return;
          wide = m.wide;
        } else {
          if (!other || m.from !== other || m.to !== self) return;
          if (m.op === 'leave') return fail('left');
          const kind = host ? 'offer' : 'answer';
          if (m.op !== kind || started) return;
          started = true;
          if (typeof m.card !== 'string' || unpack(kind, m.card)?.wide !== wide) return fail('odd');
          if (host) {
            const servers = await ice;
            if (finished) return;
            dial = new Dial(true, wide, servers, t.ready);
            await send('answer', other, await dial.answer(m.card));
          } else {
            if (!dial) return fail('odd');
            await dial.accept(m.card);
          }
          await dial.reach(life.signal);
          resolve();
          return;
        }
        // Claim the seat before the first await, even for simultaneous joins.
        other = m.from;
        clearInterval(tick);
        expire(PAIR, 'blocked');
        t.met(wide);
        if (wide) ice = relay(life.signal);
        if (host) return send('admit');
        const servers = await ice;
        if (finished) return;
        dial = new Dial(false, wide, servers, t.ready);
        await send('offer', other, await dial.offer());
      }
      socket.onmessage = ({ data }) => {
        if (typeof data !== 'string' || data.length > 20_000 || finished) return;
        let msg;
        try { msg = JSON.parse(data); } catch { return; }
        if (msg?.topic !== topic) return;
        if (msg.event === 'phx_error' || msg.event === 'phx_close') return fail('offline');
        if (!joined && msg.event === 'phx_reply' && msg.ref === '1') {
          if (msg.payload?.status !== 'ok') return fail('offline');
          onJoin();
        } else if (joined && msg.event === 'broadcast' && msg.payload?.event === event) {
          void read(msg.payload.payload?.data).then(m => m && receive(m)).catch(reject);
        }
      };
    });
  } finally {
    finished = true;
    clearTimeout(deadline!); clearInterval(tick!); clearInterval(heartbeat!);
    t.signal.removeEventListener('abort', cancel!);
    life.abort(); dial?.close();
    try {
      if (t.signal.aborted && other && socket.readyState === WebSocket.OPEN) {
        const data = await seal({ from: self, to: other, op: 'leave', wide });
        if (socket.readyState === WebSocket.OPEN) push('broadcast', { type: 'broadcast', event, payload: { data } });
      }
      if (joined && socket.readyState === WebSocket.OPEN) push('phx_leave', {});
    } finally { socket.close(); }
  }
}
