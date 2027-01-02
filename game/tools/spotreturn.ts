// node --experimental-transform-types tools/spotreturn.ts
// Watch real shoot-outs, including both feet and both teams. The ordinary
// scorer walks off, the winner runs. Never move a taker before the verdict.
import assert from 'node:assert/strict';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { NEXT } from '../src/game/shootout.ts';
import { newInput } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { CH } from '../src/player/pose.ts';

for (const name of ['fistpump', 'fistpump_M']) {
  const c = CLIPS[name];
  assert(c.up && !c.loop && !c.free);
  assert(c.k.every((pose) => pose[CH.lift] === 0));
}
const dt = 1 / 60, input = newInput(), covered = new Set<string>();
let ordinary = 0, winners = 0, misses = 0;
for (let seed = 1; seed <= 32; seed++) {
  const s = new Sim({ half: 110, difficulty: 0.76, seed, human: false, style: STYLES[2] }, [0.8, 0.78]);
  // The regular teams play right-footed. Mirror alternate squads here.
  for (const p of s.ps) p.left = (seed % 2 === 0);
  s.score = [1, 1]; s.period = 2; s.time = s.len; s.phase = 'half'; s.next = 'shootout'; s.nextHalf();
  const so = s.so!;
  let origin = 0, checked = false;
  for (let i = 0; i < 14000 && so.stage !== 'over'; i++) {
    s.events.length = 0;
    s.step(dt, input);
    const t = s.pk!.taker;
    if (so.stage !== 'after') { checked = false; continue; }
    if (so.t < 2 * dt) origin = t.x;
    if (so.how !== 'goal') {
      if (so.t < dt) misses++;
      assert(!t.clip.startsWith('fistpump') && !t.clip.startsWith('wings'));
      continue;
    }
    const won = so.won === t.team;
    if (so.t < dt && Math.abs(s.ball.z) >= 0.25) assert.equal(t.clip.endsWith('_M'), s.ball.z * so.end < 0);
    assert(won ? t.clip.startsWith('wings') : t.clip.startsWith('fistpump'));
    if (so.t > 1.16) assert(Math.sin(t.face) * so.end < -0.9, 'face the team in the reaction shot');
    if (so.t < NEXT - 0.1 || checked) continue;
    checked = true;
    const back = (origin - t.x) * so.end;
    if (won) { assert(back > 7); winners++; }
    else { assert(back > 2 && back < 4.5); ordinary++; covered.add(t.team + '/' + t.left); }
  }
  assert.equal(so.stage, 'over');
}
assert(covered.size === 4 && winners && misses);
console.log({ ordinary, winners, misses });
