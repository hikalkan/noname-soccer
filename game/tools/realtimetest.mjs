// Offline. No public room, TURN quota, or browser is needed for these checks.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { whole } from '../src/net/code.ts';
import { pair, relay, roomCode, roomEnvelope } from '../src/net/realtime.ts';

const code = roomCode(), other = roomCode();
assert(whole(code) && whole(other));
const host = await roomEnvelope(code), guest = await roomEnvelope(code), wrong = await roomEnvelope(other);
const hello = { op: 'hello', from: randomUUID(), wide: true };
const body = await host.seal(hello);
assert.equal(host.topic, guest.topic);
assert(!host.topic.includes(code));
assert.deepEqual(await guest.read(body), hello);
assert.equal(await wrong.read(body), null);
assert.equal(await host.read(body.slice(0, -8)), null);
assert.equal(await host.read(null), null);
await assert.rejects(roomEnvelope('bad code'), { why: 'gone' });

let requests = 0;
const signal = new AbortController().signal;
globalThis.fetch = async (url, init) => {
  requests++;
  assert(url.endsWith('/functions/v1/turn'));
  assert(init.headers.apikey.startsWith('sb_publishable_'));
  return Response.json({ iceServers: [
    { urls: ['stun:example.org:53', 'stun:example.org:3478', 'https://example.org/'] },
    { urls: 'turn:example.org:53?transport=udp', username: 'u', credential: 'p' },
    { urls: 'turns:example.org:443?transport=tcp', username: 'u', credential: 'p' },
    { urls: 'turn:example.org:3478' }, null,
  ] });
};
assert.deepEqual(await relay(signal), [
  { urls: ['stun:example.org:3478'] },
  { urls: ['turns:example.org:443?transport=tcp'], username: 'u', credential: 'p' },
]);
globalThis.fetch = async () => new Response(null, {status: 429});
assert.deepEqual(await relay(signal), []);
await assert.rejects(relay(AbortSignal.abort()), { why: 'stop' });
requests = 0;

// Realtime delivers each broadcast to every other subscriber on its topic.
const sockets = new Set();
globalThis.WebSocket = class {
  static OPEN = 1;
  readyState = 1;
  constructor() { sockets.add(this); queueMicrotask(() => this.onopen()); }
  send(json) {
    const msg = JSON.parse(json);
    if (msg.event === 'phx_join') {
      this.topic = msg.topic;
      queueMicrotask(() => this.onmessage({ data: JSON.stringify({ ...msg, event: 'phx_reply', payload: { status: 'ok' } }) }));
    } else if (msg.event === 'broadcast') {
      for (const s of sockets) if (s !== this && s.topic === msg.topic) s.onmessage({data: json});
    }
  }
  close() { sockets.delete(this); }
};
globalThis.fetch = async (_, {signal}) => {
  requests++;
  return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
};

const open = Promise.withResolvers(), occupied = Promise.withResolvers();
const abort = new AbortController();
const trip = { signal: abort.signal, wide: true, room: open.resolve, left() {}, met() {} };
const result = p => p.then(() => 'connected', e => e.why ?? e.name);
const waiting = result(pair(trip));
const room = await open.promise;
assert.equal(await result(pair({ ...trip, wide: false }, room)), 'wide');
assert.equal(requests, 0);
const seat = () => result(pair({ ...trip, met: () => occupied.resolve() }, room));
const contenders = [seat(), seat()];
assert.equal(await Promise.race(contenders), 'used');
await occupied.promise;
assert.equal(requests, 2);
abort.abort();
assert.deepEqual((await Promise.all(contenders)).sort(), ['stop','used']);
assert.equal(await waiting, 'stop');
assert.equal(sockets.size, 0);

// A guest who opted into Internet still gets LAN-only policy in a local room.
const lan = Promise.withResolvers(), done = Promise.withResolvers(), leave = new AbortController();
const local = { ...trip, signal: leave.signal, wide: false, room: lan.resolve };
const a = result(pair(local));
const b = result(pair({ ...local, wide: true, met: wide => { done.resolve(wide); leave.abort(); } }, await lan.promise));
assert.equal(await done.promise, false);
await Promise.all([a, b]);
assert.equal(requests, 2);
assert.equal(sockets.size, 0);
console.log('Realtime pairing, consent, concurrent join, ICE filters and cleanup passed');
