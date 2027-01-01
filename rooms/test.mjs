import test from 'node:test';
import assert from 'node:assert/strict';
import { unstable_dev } from 'wrangler';

test('two browsers, one room, no external calls', async t => {
  const server = await unstable_dev('index.mjs', {
    local: true, persist: false, ip: '127.0.0.1', port: 0,
    experimental: { disableExperimentalWarning: true },
  });
  t.after(() => server.stop());
  const origin = 'https://nonamesoccer.com';
  const post = (body, site = origin, method = 'POST') => server.fetch('/api/rooms', {
    method, headers: { origin: site, 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  const ask = async a => (await post(a)).json();
  assert.equal((await post({}, 'https://example.org')).status, 403);
  assert.equal((await post({}, origin, 'GET')).status, 405);
  assert.equal((await post({ do: 'open', extra: 'a'.repeat(6200) })).status, 413);
  const pre = await post({}, origin, 'OPTIONS');
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), origin);
  const host = await ask({ do: 'open', wide: true });
  assert.match(host.code, /^[23456789ACDEFHJKLMNPRTVWXY]{8}$/);
  const { code, key } = host;
  const join = { do: 'join', code, wide: true };
  assert.equal((await ask({ ...join, wide: false })).error, 'wide');
  const seats = await Promise.all([ask(join), ask(join)]);
  assert.equal(seats.filter(s => s.error === 'used').length, 1);
  const guest = seats.find(s => s.key);
  assert.notEqual(key, guest.key);
  assert.equal(guest.left, 90000);
  const poll = { do: 'poll', code, key };
  assert.equal((await ask({ ...poll, key: 'not-a-seat' })).error, 'gone');
  const send = { do: 'send', code, key: guest.key, text: 'offer_1' };
  assert.deepEqual(await ask(send), {});
  assert.equal((await ask(send)).error, 'used');
  assert.equal((await ask(poll)).text, 'offer_1');
  assert.deepEqual(await ask({ ...send, key, text: 'answer_2' }), {});
  assert.equal((await ask({ ...poll, key: guest.key })).text, 'answer_2');
  await ask({ do: 'close', code, key });
  assert.equal((await ask(poll)).error, 'gone');
});
