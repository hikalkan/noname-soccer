// node tools/soloscene.ts - the commentator says "one on one" a moment before the picture does. Is it still so when the picture is sure?
// 1. moments put up by hand: towards both goals, for both teams, on both wings  2. thousands of scenes thrown together, everybody runs on as he does  3. whole matches no other test plays
import { eventCalls, RULES } from '../src/audio/commentator.ts';
import { Breakaway, alone, breaking } from '../src/game/breakaway.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, T0 = Date.now(), hyp = Math.hypot, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 4).join(' | ')}` : ''), pct = (n: number, of: number) => `${n}/${of} (%${Math.round((100 * n) / (of || 1))})`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
/** seconds the two of them may be apart, and the first that has to pass before the picture is sure of anything */
const APART = 0.35, FIRST = 0.15;

// ---------------------------------------------------------------- the test's own eyes
const foes = (S: Sim, p: Pl) => S.ps.filter((q) => q.team !== p.team && q.idx && !q.off && q.state !== 'down');
const near = (S: Sim, p: Pl) => foes(S, p).reduce((d, q) => Math.min(d, hyp(q.x - p.x, q.z - p.z)), Infinity);
/** somebody stands between him and the middle of the goal, 1.5 m to either side */
const shut = (S: Sim, p: Pl) => { const dx = S.goalX(p.team) - p.x, l = hyp(dx, p.z); return foes(S, p).some((q) => { const x = q.x - p.x, z = q.z - p.z, a = (x * dx - z * p.z) / l; return a > 0.6 && a < l && Math.abs(x * p.z + z * dx) / l < 1.5; }); };

/** a man with the ball, m from the goal line, z from the middle, v forward and w sideways, and rivals just the same */
interface Man { m: number; z: number; v?: number; w?: number }
/** nobody changes his mind here */
class Pitch {
  S: Sim; o: Pl;
  constructor(team: Side, d: number, w: number, man: Man, men: Man[]) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8])), put = (p: Pl, q: Man) => Object.assign(p, { x: (F.HX - q.m) * d, z: q.z * w, vx: (q.v ?? 0) * d, vz: (q.w ?? 0) * w }); S.dir = team ? [-d, d] : [d, -d]; S.phase = 'play'; S.set = null;
    for (const p of S.ps) { S.resetPl(p); put(p, { m: p.idx ? 80 : 1, z: p.idx ? 25 : 0 }); } this.o = put(S.ps[team * 11 + 9], man); men.forEach((q, i) => put(S.ps[(1 - team) * 11 + 1 + i], q)); S.ball.owner = this.o; this.o.ownT = 0;
  }
  /** seconds until the picture says it */
  word() { const A = new Breakaway(); for (let t = 0; t < 1; t += DT) { if (A.step(this.S, DT)) return t; this.o.ownT += DT; for (const p of this.S.ps) { p.x += p.vx * DT; p.z += p.vz * DT; } } return Infinity; }
}
const EVERY = ([0, 1] as const).flatMap((team) => [1, -1].flatMap((d) => [1, -1].map((w) => ({ team, d, w }))));

// ---------------------------------------------------------------- 1. put up by hand
const SCENES: [string, Man, Man[], boolean][] = [
  ['bomboş', { m: 17, z: 3, v: 7 }, [], true], ['kanattan içeri, kale boş', { m: 15, z: -10, v: 5, w: 3 }, [{ m: 22, z: -12, v: 6 }], true], ['kovalayan 3 m geride', { m: 18, z: 2, v: 7 }, [{ m: 21, z: 2, v: 7 }], true], ['savunmacı koridordan çıkıyor, ama daha içinde', { m: 18, z: 0, v: 7 }, [{ m: 12, z: 2, w: 4 }], false],
  ['kanatta, savunmacı kale çizgisinde', { m: 15, z: 11, v: 1 }, [{ m: 1.5, z: 0 }], false], ['kanatta, savunmacı altıpasta, topla kale arasında', { m: 14, z: 11 }, [{ m: 3, z: 1.5 }], false], ['savunmacı önüne giriyor', { m: 18, z: 0, v: 5 }, [{ m: 12, z: 4, w: -7 }], false], ['arkadan hızla yetişen', { m: 16, z: 0, v: 5 }, [{ m: 18.9, z: 0, v: 11 }], false], ['daha uzakta, görüntü geç karar verecek', { m: 23.8, z: 0 }, [], false],
];
for (const [name, man, men, yes] of SCENES) { const got = EVERY.map((e) => { const P = new Pitch(e.team, e.d, e.w, man, men), says = breaking(P.S, P.o); return { says, word: P.word() }; }), t = got[0].word; check(`${name}: ${yes ? 'karşı karşıya, görüntü de' : 'karşı karşıya değil'}`, got.every((g) => g.says === yes && (!yes || g.word < APART)), t < 1 ? `görüntü ${t.toFixed(2)} s` : 'görüntü susuyor'); }

// ---------------------------------------------------------------- 2. thrown together
{
  let n = 5; const r = (a: number, b: number) => a + ((b - a) * (n = (n * 1664525 + 1013904223) >>> 0)) / 4294967296, lone: string[] = [], late: string[] = [], mute: string[] = [], wall: string[] = []; let yes = 0, was = 0;
  for (let i = 0; i < 6000; i++) {
    const man = { m: r(8, 25), z: r(-14, 14), v: r(-1, 8), w: r(-4, 4) }, men = Array.from({ length: 3 }, () => ({ m: r(0.5, 30), z: r(-16, 16), v: r(-8, 9), w: r(-8, 8) })), e = EVERY[i % 8], P = new Pitch(e.team, e.d, e.w, man, men), now = alone(P.S, P.o) > 0.6, says = breaking(P.S, P.o); if (says && (shut(P.S, P.o) || near(P.S, P.o) < 1.6)) wall.push(`${i}`); const t = P.word(); if (now) was++; if (says) yes++;
    if (says && t === Infinity) lone.push(`${i}`); if (says && t < Infinity && (t < FIRST || t > APART)) late.push(`${i}: ${t.toFixed(2)} s`); if (now && !says && t < 0.25) mute.push(`${i}: ${t.toFixed(2)} s`);
  }
  check('rastgele sahneler: söylediği her an yol açık, kimse dibinde değil', yes > 300 && !wall.length, wall.length ? some(wall) : `${yes} söz, yalnız o ana baksa ${was}`); check('rastgele sahneler: görüntü her seferinde arkasından söylüyor, vaktinde', !lone.length && !late.length, `${some(lone)} / ${some(late)}`); check('rastgele sahneler: görüntünün hemen söylediğini kaçırmıyor', mute.length < yes * 0.02, some(mute));
}

// ---------------------------------------------------------------- 3. whole matches: here they do change their minds
{
  const GAMES = 60, SEED = 91000, lag: number[] = [], wrong: string[] = [], alien: string[] = [], late: string[] = []; let news = 0, words = 0; for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: SEED + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]), A = new Breakaway(), none = newInput(), said: { t: number; /** since when he has the ball */ from: number; who: string }[] = [], seen: number[] = []; let t = 0; S.setPhase('kickoff');
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); for (const e of S.events.splice(0)) { const o = S.ball.owner; if (!eventCalls(e, S).some((n) => n.lines.includes('one_on_one')) || !o) continue; const who = `tohum ${SEED + g}, ${t.toFixed(1)} s, ${e.e}, topta ${o.ownT.toFixed(2)} s, rakip ${near(S, o).toFixed(1)} m`; said.push({ t: t + RULES.danger.wait, from: t - o.ownT, who }); if (shut(S, o) || near(S, o) < 1.6) wrong.push(who); }
      if (A.step(S, DT)) seen.push(t); t += DT; if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
    news += said.length; words += seen.length; for (const s of said) { const w = seen.find((w) => Math.abs(w - s.t) <= APART), before = seen.find((w) => w >= s.from && s.t - w > APART); if (w !== undefined) lag.push(s.t - w); else if (before !== undefined) late.push(`${(s.t - before).toFixed(2)} s sonra: ${s.who}`); else alien.push(s.who); }
  }
  lag.sort((a, b) => a - b); const at = (k: number) => lag[Math.floor((lag.length - 1) * k)].toFixed(2);
  check(`${GAMES} maç: söylediği her an yol açık, kimse dibinde değil`, news > GAMES / 2 && !wrong.length, wrong.length ? some(wrong) : `${news} haber, ${words} yazı`); check(`${GAMES} maç: çoğunda görüntü de söylüyor, aynı anda`, lag.length > news * 0.8, `${pct(lag.length, news)}, yazıdan ${at(0)}..${at(1)} s sonra, ortanca ${at(0.5)}; görüntüsüz ${some(alien)}`); check(`${GAMES} maç: görüntünün arkasından geç kalmıyor`, late.length <= news * 0.02, some(late));
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
