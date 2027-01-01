// node tools/jumpdiag.ts - a ball that somebody has never jumps, neither at a foot nor on its way into a keeper's hands
// 1. a keeper picks it up from every side of him, near and far, low and high, and a person throws it at once
// 2. the matches of tools/touch.ts once more; what happens around every jump is written down
// The exit code is 1 when a limit is broken.
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';

const DT = 1 / 60, FAR = 0.42, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const arrow = (I: Input, deg: number | null) => { I.mx = deg === null ? 0 : Math.cos((deg * Math.PI) / 180); I.mz = deg === null ? 0 : Math.sin((deg * Math.PI) / 180); };
const r = (x: number | undefined) => (x === undefined ? '-' : x.toFixed(3));

// ------------------------------------------------------------------
console.log('1. KALECİ YERDEN ALIR');
/** The ball lies `gap` metres from the keeper of side `team`, `deg` degrees off the way he looks, `y` metres up, and he runs at `vx`. A person presses pass `at` steps later, -1 = nobody does */
function pick(team: Side, deg: number, gap: number, y: number, vx: number, at: number) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: true, seats: [0] }, [0.8, 0.8]), I = newInput(), g = s.gk(team), b = s.ball, d = s.dir[team]; s.set = null; s.setPhase('play');
  for (const q of s.ps) { s.resetTo(q); q.x = -5 * d + q.idx * d; q.z = (q.idx - 5) * 5 + (q.team ? 2 : 0); q.think = 9; }
  Object.assign(g, { x: -45 * d, z: 1, face: (Math.PI / 2) * d, vx: vx * d, vz: 0 }); const a = g.face + (deg * Math.PI) / 180; s.putBall(g.x + Math.sin(a) * gap, g.z + Math.cos(a) * gap); b.y = y; b.lastTeam = 1 - team as Side; s.sinceKick = 1; s.gain(g);
  const out = { hands: false, step: 0, near: 9, there: 9, sent: false, front: true };
  for (let i = 0; i < 60; i++) {
    const x = b.x - g.x, z = b.z - g.z, h = b.y; hold(I, 'pass', at >= 0 && i >= at && i < at + 3); s.step(DT, [I]); const E = s.events.splice(0); if (E.some((e) => e.e === 'kick' && e.p === g)) { out.sent = true; break; } if (b.owner !== g) break;
    const X = b.x - g.x, Z = b.z - g.z, l = hyp(X, Z), off = Math.abs(wrap(Math.atan2(X, Z) - g.face)); if (s.inHands(g)) out.hands = true;
    const ex = X - x, ez = Z - z, u = Math.max(0, Math.min(1, -(x * ex + z * ez) / (ex * ex + ez * ez || 1))); out.step = Math.max(out.step, hyp(ex, b.y - h, ez)); out.near = Math.min(out.near, hyp(x + ex * u, z + ez * u)); /* also on its way through the step */ if (out.there > 8 && out.hands && off < 0.05 && Math.abs(l - 0.34) < 0.02) out.there = (i + 1) * DT; if (g.kick && g.t > 0.28) out.front = off < 0.05 && b.y > 0.3;
  }
  return out;
}
{
  const all: (ReturnType<typeof pick> & { who: string })[] = []; for (const team of [0, 1] as const) for (let deg = 0; deg < 360; deg += 30) for (const gap of [0.28, 0.5, 0.9]) for (const y of [0.125, 0.6, 0.95]) for (const vx of [0, 3]) for (const at of team ? [-1] : [-1, 0, 2, 6, 12]) all.push({ ...pick(team, deg, gap, y, vx, at), who: `${team ? 'bilgisayar' : 'insan'} ${deg}° ${gap} m, ${y} m yüksek, ${vx} m/s, tuş ${at}` });
  const worst = [...all].sort((a, b) => b.step - a.step)[0], near = [...all].sort((a, b) => a.near - b.near)[0], held = all.filter((q) => q.hands), kept = held.filter((q) => !q.sent), late = [...kept].sort((a, b) => b.there - a.there)[0], sent = all.filter((q) => q.sent && q.hands);
  check('eline alır', held.length > all.length * 0.7 && kept.length > 100 && sent.length > 100, `${all.length} topun ${held.length} tanesi, ${sent.length} tanesini hemen oynadı`); check('top ona göre bir adımda sıçramaz', worst.step < 0.2, `en çok ${worst.step.toFixed(2)} m, ${(worst.step / DT).toFixed(1)} m/s: ${worst.who}`);
  check('gövdesinden geçmez', near.near > 0.24, `en yakın ${near.near.toFixed(2)} m: ${near.who}`); check('çeyrek saniyede önündedir', late.there < 0.25, `en geç ${late.there.toFixed(2)} s: ${late.who}`); check('hemen atsa da top elinden, önünden çıkar', sent.every((q) => q.front), `${sent.filter((q) => q.front).length}/${sent.length}`);
}

// ------------------------------------------------------------------
console.log('\n2. MAÇLAR');
/** everything that has a say in where the ball goes */
function look(s: Sim) {
  const b = s.ball, o = b.owner, D = s.dr;
  return `top (${r(b.x)} ${r(b.y)} ${r(b.z)}) hız (${r(b.vx)} ${r(b.vz)}) ` + (o ? `sahip ${o.team}/${o.idx} ${o.state}:${o.clip || '-'} t ${r(o.t)} (${r(o.x)} ${r(o.z)}) hız (${r(o.vx)} ${r(o.vz)}) yön ${r(o.face)} ara ${r(hyp(b.x - o.x, b.z - o.z))}` : 'sahipsiz')
    + ` | dr u ${r(D.u)} h ${r(D.h)} push ${r(D.push)} free ${r(D.free)} | açış ${s.opening ? r(s.opening.t) : '-'} | yumuşak ${s.soft ? r(s.soft.t) : '-'}`;
}
let jumps = 0, picks = 0, most = 0;
for (let m = 0; m < 12; m++) {
  const seats = ([[0], [0, 1], [0, 0]] as const)[m % 3] as readonly Side[], s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 640 + m, human: true, seats, style: STYLES[m % 5] }, [0.8, 0.82]), R = new Rng(m + 9), I = seats.map(() => newInput()), key: (BtnName | '')[] = seats.map(() => ''), left = seats.map(() => 0), wait = seats.map(() => 30), log: string[] = [];
  s.wet = m % 2; s.setPhase('kickoff'); let after = 0;
  for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
    s.people.all.forEach((c, n) => {
      const J = I[n], p = c.man, b = s.ball, own = b.owner === p || s.set?.taker === p, gx = s.goalX(c.team), x = own ? gx - p.x : b.x + b.vx * 0.2 - p.x, z = own ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; J.holdThrough = !!n || m % 2 === 1; J.sprint = Math.sin(i * 0.02 + n) > 0;
      if (i % 12 === n) { const a = Math.round(Math.atan2(z, x) / (Math.PI / 4) + (own && R.chance(0.3) ? R.pick([-1, 1]) : 0)) * 45, on = own || hyp(x, z) > 0.5; arrow(J, on ? a : null); }
      if (--left[n] < 0) key[n] = ''; if (!key[n] && --wait[n] < 0 && (own || (b.target === p && R.chance(0.1)) || R.chance(0.004))) { key[n] = own ? (hyp(gx - p.x, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'pass', 'through', 'lob'] as const)) : b.owner && b.owner.team !== c.team ? 'tackle' : 'pass'; left[n] = R.int(3, 34); wait[n] = left[n] + R.int(10, 70); } for (const k of BTNS) hold(J, k, key[n] === k);
    });
    const o = s.ball.owner, bx = s.ball.x, bz = s.ball.z, was = o?.state; s.step(DT, I); for (const J of I) for (const k of BTNS) J[k].pressed = J[k].released = false;
    const b = s.ball, E = s.events.splice(0), d = hyp(b.x - bx, b.z - bz), own = !!o && b.owner === o && s.phase === 'play'; if (own) most = Math.max(most, d); if (own && was === 'move' && o.clip === 'gk_pick') picks++;
    log.push(`${i} ${s.phase} adım ${r(d)} m | ${look(s)} | ${E.map((e) => e.e).join(',')}`); if (log.length > 9) log.shift(); if (own && d > FAR) { jumps++; after = 4; console.log(`\n  MAÇ ${m}, adım ${i}, insan: ${!!s.who(o)}`); for (const l of log) console.log('  ' + l); } else if (after) { after--; console.log('  ' + log.at(-1)); }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
}
check('sahipli top sıçramaz', jumps === 0, `${jumps} sıçrama, bir adımda en çok ${most.toFixed(2)} m, kaleci yerden ${picks} kez aldı`);
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
