// node tools/keys.mjs [outDir] - presses every key of the layout in a real match and checks what the player does
import { chromium } from 'playwright-core';
const out = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } }), err = [];
p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text()); });
await p.goto((process.env.BASE ?? 'http://localhost:5180/') + '?rakip=1&seed=5&yagmur=0&sure=600&intro=0'); await p.waitForFunction('window.__ready === true', null, { timeout: 45000 }); await p.waitForTimeout(600); if (out) await p.screenshot({ path: out + '/keys_title.png' });
await p.keyboard.press('Enter'); await p.waitForFunction("['kickoff','play'].includes(__game.S.phase)", null, { timeout: 15000 }); await p.waitForTimeout(2300); if (out) await p.screenshot({ path: out + '/keys_hint.png' });
await p.evaluate(() => {
  const g = __game, o = g.events.bind(g); window.__k = [];
  // the match comes by here after every single step, however many of them one picture shows: `held` = since the scene was set the same man has had the ball, and ours has been on his feet and the one we play
  g.events = () => {
    const S = g.S, on = window.__on; for (const e of S.events) if (e.e === 'kick' && e.p.team === 0) window.__k.push(e.kind);
    if (on?.held) on.held = S.phase === 'play' && S.ball.owner === on.has && S.ctrl === on.me && on.me.state === 'move'; o();
  };
  window.__scene = (mine) => { const S = g.S; S.set = null; S.setPhase('play'); const me = S.ps.find((q) => q.team === 0 && q.role === 'MF'), op = S.ps.find((q) => q.team === 1 && q.role === 'MF'), d = S.dir[0]; for (const q of S.ps) { q.state = 'move'; q.kick = null; q.cool = 0; q.vx = q.vz = 0; if (q.team === 1) { q.x = d * 40; q.z = -20 + q.idx * 4; } } const h = mine ? me : op; me.x = d * 12; me.z = 0; me.face = Math.atan2(d, 0); op.x = mine ? d * 40 : me.x + d * 2.4; op.z = 0; S.ctrl = me; S.ball.x = h.x; S.ball.z = h.z; S.ball.y = 0.11; S.ball.vx = S.ball.vy = S.ball.vz = 0; if (!mine) S.ball.owner = null; /* an opponent who has it already gets it anew, or he would soon play it on */ S.gain(h); S.ctrl = me; window.__k.length = 0; window.__on = { me, has: h, at: S.now, held: true }; return me.id; };
});
/** open play with the ball at one of our midfielders, or at an opponent 2.4 m in front of ours */
const scene = (mine) => p.evaluate((mine) => __scene(mine), mine);
/** The opponent's scene with a known past: ours had the ball until this very moment (`mine`), or has been without it all the time, for `secs` of match time in one go. If anything gets in the way it begins again */
const defend = async (mine, secs) => {
  await scene(mine);
  const id = await p.waitForFunction(([mine, secs]) => { const on = window.__on; if (!on.held) { __scene(mine); return 0; } return __game.S.now - on.at >= secs && __scene(false); }, [mine, secs], { timeout: 15000 });
  return id.jsonValue();
};
const tap = async (k, ms = 70) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); }; let bad = 0;
const check = (name, got, ok) => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, '->', got); };
for (const mine of [true, false]) {
  const id = await scene(mine);
  await p.keyboard.down('KeyE');
  await p.waitForTimeout(90);
  const run = await p.evaluate(id => __game.S.ps[id].run, id);
  check(mine ? 'topla E' : 'topsuz E', run, run);
  await p.keyboard.up('KeyE');
}
for (const key of ['ShiftLeft', 'ShiftRight', 'Space']) {
  await p.keyboard.down(key);
  await p.keyboard.down('KeyE');
  await p.keyboard.up('KeyE');
  await p.waitForTimeout(80);
  const held = await p.evaluate(() => __game.ctl.I.sprint);
  await p.keyboard.up(key);
  await p.waitForTimeout(80);
  const released = await p.evaluate(() => !__game.ctl.I.sprint);
  check('E + ' + key, [held, released], held && released);
}
for (const [k, ms, want] of [['KeyS', 70, ['pass', 'lob']], ['KeyS', 420, ['pass', 'lob']], ['KeyW', 70, ['through']], ['KeyD', 350, ['shot']], ['KeyA', 200, ['lob', 'cross']], ['KeyL', 70, []], ['KeyJ', 70, []], ['KeyK', 70, []]]) { await scene(true); await tap(k, ms); await p.waitForTimeout(320); const g = await p.evaluate('window.__k[0] ?? "-"'); check(`topla ${k} ${ms}ms`, g, want.length ? want.includes(g) : g === '-'); }
for (const [dir, want] of [[null, 'spin'], ['ArrowUp', 'step'], ['ArrowDown', 'step'], ['ArrowLeft', 'drag'], ['ArrowRight', 'spin']]) { const id = await scene(true); await p.evaluate(() => { __game.S.ctrl.trickCd = 0; }); if (dir) await p.keyboard.down(dir); await p.keyboard.down('KeyQ'); await p.waitForTimeout(60); const g = await p.evaluate((id) => __game.S.ps[id].state + ':' + __game.S.ps[id].trick, id); await p.keyboard.up('KeyQ'); if (dir) await p.keyboard.up(dir); check(`topla KeyQ ${dir ?? ''}`, g, g === 'trick:' + want); await p.waitForTimeout(200); }
// for BLIND = 0.2 s after a ball of his own a challenge does not count (src/game/control.ts): what the buttons do without the ball is measured when that is over
for (const [k, want] of [['KeyD', 'charge'], ['KeyA', 'slide'], ['KeyS', 'move'], ['KeyW', 'move']]) { const id = await defend(false, 0.25); await p.keyboard.down(k); await p.waitForTimeout(60); const g = await p.evaluate((id) => __game.S.ps[id].state, id); await p.keyboard.up(k); check(`topsuz ${k}`, g, g === want); await p.waitForTimeout(200); }
// And inside that time the same two buttons were meant for the ball he had: he stays on his feet. It only says something if the match has looked at the press before the time was over; on a slow machine once more
for (const [k, btn] of [['KeyD', 'tackle'], ['KeyA', 'slide']]) {
  let g;
  for (let n = 0; n < 5 && !g?.early; n++) {
    const id = await defend(true, 0.1); await p.keyboard.down(k); await p.waitForTimeout(60);
    g = await p.evaluate(([id, btn]) => { const S = __game.S, b = __game.ctl.I[btn], since = S.now - window.__on.at; return { state: S.ps[id].state, since, early: b.down && !b.pressed && S.ctrl.id === id && since < 0.2 }; }, [id, btn]);
    await p.keyboard.up(k); await p.waitForTimeout(200);
  }
  check(`top yeni gitmişken ${k}`, `${g.state}, ${g.since.toFixed(2)} sn${g.early ? '' : ', geç ölçüldü'}`, g.early && g.state === 'move');
}
{ const id = await defend(false, 0.25); await tap('KeyQ', 50); const c = await p.evaluate('__game.S.ctrl.id'); check('topsuz KeyQ', `${id} => ${c}`, c !== id); }
for (const [k, want] of [['ArrowRight', [1, 0]], ['ArrowLeft', [-1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]], ['KeyW', [0, 0]], ['KeyA', [0, 0]], ['KeyS', [0, 0]], ['KeyD', [0, 0]]]) { await scene(true); await p.keyboard.down(k); await p.waitForTimeout(50); const g = await p.evaluate(() => { const { mx, mz } = __game.S.ctrl ? window.__game.lastInput ?? { mx: __game.S.ctrl.wx, mz: __game.S.ctrl.wz } : {}; return [mx, mz]; }); await p.keyboard.up(k); check('yön ' + k, g.join(), g[0] === want[0] && g[1] === want[1]); }
for (const k of ['Escape', 'KeyP']) { await tap(k); await p.waitForTimeout(150); const a = await p.evaluate('__game.paused'); await tap(k); await p.waitForTimeout(150); check('duraklat ' + k, a, a === true && !(await p.evaluate('__game.paused'))); }
console.log(bad ? bad + ' HATA' : 'hepsi doğru', err.length ? err : 'konsol temiz'); await b.close();
if (bad || err.length) process.exitCode = 1;
