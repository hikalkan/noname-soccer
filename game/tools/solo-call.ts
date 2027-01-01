// node tools/solo-call.ts [tr|en] - "one on one" is called when it is true, with the same eyes as the picture: with somebody at his shoulder it is a chance, not a man alone with the keeper
// 1. moments put up by hand: towards both goals, for both teams, on both wings, with many voices in both languages
// 2. the one that was seen, in the real match: he gets the ball with one beside him and two at his back and shoots at once
// 3. whole matches: every "one on one" against the test's own eyes, and every time the picture calls it, what the commentator makes of it
import { readFileSync } from 'node:fs';
import { Breakaway } from '../src/game/breakaway.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
const DT = 1 / 60, T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 4).join(' | ')}` : ''), pct = (n: number, of: number) => `${n}/${of} (%${Math.round((100 * n) / (of || 1))})`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- the test's own eyes. They know nothing of breakaway.ts or story.ts
const SOLO = 'one_on_one', CHANCE = 'chance';
const foes = (S: Sim, p: Pl) => S.ps.filter((q) => q.team !== p.team && q.idx && !q.off && q.state !== 'down');
/** metres to the next field player of the others who is on his feet */
const near = (S: Sim, p: Pl) => foes(S, p).reduce((d, q) => Math.min(d, hyp(q.x - p.x, q.z - p.z)), Infinity);
/** somebody stands on the straight line between him and the middle of the goal, 1.5 m to either side */
const shut = (S: Sim, p: Pl) => { const dx = S.goalX(p.team) - p.x, l = hyp(dx, p.z); return foes(S, p).some((q) => { const x = q.x - p.x, z = q.z - p.z, a = (x * dx - z * p.z) / l; return a > 0.6 && a < l && Math.abs(x * p.z + z * dx) / l < 1.5; }); };
/** the rule as it was: whoever has nobody in front of him is alone, whoever is hanging on to him */
const before = (S: Sim, p: Pl) => { const d = S.dir[p.team], x = p.x * d, l = hyp(F.HX - x, p.z), dx = S.goalX(p.team) - p.x; return l > 8 && l < 32 && Math.abs(p.z) < 13 && foes(S, p).filter((q) => q.x * d > x).length < 3 && !foes(S, p).some((q) => { const u = q.x - p.x, w = q.z - p.z, a = (u * dx - w * p.z) / l; return a > 0.6 && a < l && Math.abs(u * p.z + w * dx) / l < 2.2 + a * 0.12; }); };

interface Said { t: number; e: number; kind: string; text: string }
/** one commentator with a clock */
class Ear {
  l: Lang; spk: Commentator; t = 0; said: Said[] = []; torn = 0;
  constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = ['red', 'white']; }
  hear(news: readonly News[]) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text }; this.said.push(s); return s; }
  get kinds() { return this.said.map((s) => s.kind); }
}

// ---------------------------------------------------------------- 1. put up by hand
/** a rival: metres ahead of the man with the ball (- = behind him) and to his side, his speed ahead and sideways */
interface Foe { a: number; s: number; v?: number; w?: number }
/** everybody runs on as he does, the ball at his feet: he touches it when he gets it and every 0.3 s from then on */
class Pitch {
  S: Sim; o: Pl; d: number; w: number; t = 0; private next = 0;
  constructor(team: Side, d: number, w: number, m: number, z: number, v: number, men: Foe[]) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8])); this.d = d; this.w = w; S.dir = team ? [-d, d] : [d, -d]; S.period = 1; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { S.resetPl(p); p.x = p.idx ? -30 * d : -S.dir[p.team] * (F.HX - 1); p.z = p.idx ? 25 * w : 0; }
    const o = (this.o = S.ps[team * 11 + 9]); Object.assign(o, { x: (F.HX - m) * d, z: z * w, vx: v * d, vz: 0 }); men.forEach((f, i) => Object.assign(S.ps[(1 - team) * 11 + 1 + i], { x: o.x + f.a * d, z: o.z + f.s * w, vx: (f.v ?? v) * d, vz: (f.w ?? 0) * w }));
    Object.assign(S.ball, { x: o.x + 0.5 * d, y: F.BALL, z: o.z, vx: o.vx, vy: 0, vz: 0, owner: o, last: o, lastTeam: team, target: null, shot: null }); S.events.length = 0;
  }
  /** one step. Whatever there is to hear in it, the shot as well, if it is time for it */
  step(shot: number): News[] {
    const { S, o } = this, b = S.ball, out: News[] = []; if (b.owner && this.t >= this.next - 1e-9) { out.push(...eventCalls(this.t ? { e: 'touch', p: o, v: 7 } : { e: 'trap', p: o }, S)); this.next += 0.3; }
    if (b.owner && this.t >= shot) { const l = hyp(S.goalX(o.team) - b.x, b.z); S.shotFrom = l; Object.assign(b, { owner: null, vx: (27 * (S.goalX(o.team) - b.x)) / l, vz: (-27 * b.z) / l, vy: 1.5, shot: { by: o, t: 0, on: true, fine: false, dist: l, pen: false } }); S.lastShot = { by: o, t: S.now }; out.push(...eventCalls({ e: 'kick', kind: 'shot', p: o, power: 0.6, hot: false }, S)); }
    this.t += DT; S.now += DT; S.phaseT += DT; for (const p of S.ps) { p.x += p.vx * DT; p.z += p.vz * DT; } if (Math.abs(b.x) < F.HX) { b.x += b.vx * DT; b.z += b.vz * DT; } else if (b.shot) b.vx = b.vz = 0; return out;
  }
}
interface Moment { name: string; m: number; z?: number; v?: number; foes: Foe[]; /** seconds until he shoots, and how long we listen */ shot?: number; len?: number; /** what has to be news, and by when; null = no danger at all has to be told */ want: typeof SOLO | typeof CHANCE | null; by?: number; /** 'one on one' may come, but only from then on */ from?: number; /** so near that a goal could fall before the words are out: then a chance is as good */ close?: boolean }
const QA = (s: number): Foe[] => [{ a: 0, s }, { a: -1.1, s: 0.5 }, { a: -1.8, s: -0.6 }], MOMENTS: Moment[] = [
  ...[0.8, 0.9, 1].flatMap((s) => [13, 17, 21].map((m) => ({ name: `biri ${s} m yanında, ikisi 1-2 m arkasında, ${m} m, hemen vuruyor`, m, z: 3, foes: QA(s), shot: 0.2, want: CHANCE } as Moment))),
  { name: 'aynısı, vurmadan sürüyor', m: 20, z: 3, foes: QA(0.9), len: 1, want: CHANCE }, { name: 'omuz omuza tek rakip', m: 18, foes: [{ a: 0, s: -0.9 }], len: 0.8, want: CHANCE },
  { name: 'tam arkasında, 1,4 m', m: 16, foes: [{ a: -1.4, s: 0 }], len: 0.7, want: CHANCE }, { name: 'yandan uçarak gelen', m: 16, foes: [{ a: 0, s: 3.2, w: -9 }], len: 0.3, want: CHANCE },
  ...[12, 15, 18, 22].map((m) => ({ name: `kaleciyle baş başa, ${m} m`, m, foes: [{ a: -7, s: 2 }, { a: -9, s: -4 }], len: 0.6, want: SOLO, by: 0.1, close: m < 17 } as Moment)), { name: 'baş başa, kovalayan 3,2 m geride', m: 19, z: -4, foes: [{ a: -3.2, s: 0.4 }], len: 0.6, want: SOLO, by: 0.1 },
  { name: 'baş başa, hemen vuruyor', m: 17, foes: [{ a: -6, s: 2 }], shot: 0.25, want: SOLO, by: 0.1 }, { name: 'boş koşu 32 m uzakta başlıyor: söz, görüntüyle birlikte', m: 32, foes: [{ a: -6, s: 2 }], len: 1.7, want: SOLO, from: 0.8, by: 1.5 },
  { name: 'koridor kapalı: 5 m önünde savunmacı', m: 19, foes: [{ a: 5, s: 0.6 }], len: 0.6, want: null }, { name: 'koridor kapalı: savunmacı kale önünde', m: 22, z: 4, foes: [{ a: 14, s: -2, v: 0 }], len: 0.6, want: null },
];
const EVERY = ([0, 1] as const).flatMap((team) => [1, -1].flatMap((d) => [1, -1].map((w) => ({ team, d, w })))), VOICES = 12;
for (const m of MOMENTS) {
  const wrong: string[] = [], first: number[] = [], heard: Record<string, number> = {}; let n = 0, old = 0; for (const e of EVERY) {
    const P = new Pitch(e.team, e.d, e.w, m.m, m.z ?? 0, m.v ?? 7.5, m.foes), ears = LANG.flatMap((l) => Array.from({ length: VOICES }, (_, i) => new Ear(l, i * 37 + 5))), news: string[] = [], T = (m.shot ?? 0) + (m.len ?? 0.9); if (before(P.S, P.o)) old++; let at = Infinity;
    while (P.t < T) { const t = P.t, x = P.step(m.shot ?? Infinity); if (x.some((q) => q.lines.includes(SOLO))) { at = Math.min(at, t); if (m.want !== SOLO) wrong.push('haber: karşı karşıya'); } news.push(...x.filter((q) => q.as === 'danger').flatMap((q) => q.lines)); for (const q of ears) { q.hear(x); q.tick(); } } if (m.want === SOLO) first.push(at);
    if (m.want === CHANCE && !news.includes(CHANCE)) wrong.push('haber: fırsat yok'); if (m.want === SOLO && (at < (m.from ?? 0) || at > m.by!)) wrong.push(`haber ${at.toFixed(2)} s`);
    for (const q of ears) { n++; const k = q.kinds[0] ?? 'sessiz'; heard[`${q.l} ${k}`] = (heard[`${q.l} ${k}`] ?? 0) + 1; if (q.torn || (m.want !== SOLO && q.kinds.includes(SOLO)) || (m.want && k !== m.want && !(m.close && k === CHANCE))) wrong.push(`${q.l}, takım ${e.team}: ${q.said.map((s) => `${s.t.toFixed(2)} ${s.text}`).join(' ') || 'sessiz'}`); }
  }
  check(`${m.name}: ${m.want === SOLO ? 'karşı karşıya' : m.want ? 'fırsat, karşı karşıya değil' : 'karşı karşıya değil'}`, !wrong.length, `${wrong.length ? some(wrong) + ' ... ' : ''}${Object.entries(heard).sort().map(([k, v]) => `${k} ${v}`).join(', ')}${first.length ? `, haber ${Math.min(...first).toFixed(2)}..${Math.max(...first).toFixed(2)} s` : ''}${m.want === SOLO ? '' : `, eski kural ${pct(old, EVERY.length)}`}`);
}

// ---------------------------------------------------------------- 2. the real match: he gets it in the crowd and shoots at once
{
  const wrong: string[] = [], count: Record<string, number> = {}; let shots = 0, told = 0, n = 0, old = 0; for (let i = 0; i < 160; i++) {
    const team = (i % 2) as Side, S = new Sim({ half: 600, difficulty: 0.76, seed: 7300 + i, human: true, seats: [team] }, [0.8, 0.8]), d = S.dir[team], w = i & 2 ? 1 : -1, I = newInput(), o = S.ps[team * 11 + 9], x = (F.HX - 13 - (i % 9)) * d, z = ((i % 7) - 3) * 1.2, ears = LANG.map((l, k) => new Ear(l, i * 7 + k)); S.phase = 'play'; S.phaseT = 5; S.set = null; S.time = 100;
    for (const p of S.ps) [p.x, p.z] = p.idx ? [-10 * d, p.idx * 4 - 22] : [-S.dir[p.team] * (F.HX - 2), 0]; Object.assign(o, { x, z, vx: 6 * d, vz: 0, face: (Math.PI / 2) * d }); QA(0.8 + (i % 3) * 0.1).forEach((f, k) => Object.assign(S.ps[(1 - team) * 11 + 2 + k], { x: x + f.a * d, z: z + f.s * w, vx: 6 * d, vz: 0, face: (Math.PI / 2) * d }));
    S.putBall(x + 0.6 * d, z); S.gain(o); S.sinceKick = 2; S.people.all[0].man = o; S.events.length = 0; S.events.push({ e: 'trap', p: o }); I.mx = d; I.sprint = true; n++; if (before(S, o)) old++;
    for (let k = 0; k < 70 && S.phase === 'play'; k++) {
      const alone = near(S, o) >= 1.6; for (const e of S.events.splice(0)) { if (e.e === 'kick' && e.p === o && S.ball.shot) shots++; const x = eventCalls(e, S); if (!alone && x.some((q) => q.lines.includes(SOLO))) wrong.push(`tohum ${7300 + i}, ${(k * DT).toFixed(2)} s, rakip ${near(S, o).toFixed(1)} m`); for (const q of ears) q.hear(x); } for (const q of ears) q.tick();
      I.shoot.pressed = k === 3; I.shoot.released = k === 15; I.shoot.down = k >= 3 && k < 15; I.shoot.t = I.shoot.down ? (k - 3) * DT : 0; S.step(DT, I);
    }
    for (const q of ears) { const k = q.kinds[0] ?? 'sessiz'; count[k] = (count[k] ?? 0) + 1; if (k !== 'sessiz') told++; }
  }
  check('gerçek maçta kalabalıkta alıp hemen vuran: hiç karşı karşıya değil, yine de sessiz geçmiyor', shots > n * 0.5 && !wrong.length && told > n * LANG.length * 0.9 && !count[SOLO], `${wrong.length ? some(wrong) + ' ... ' : ''}${n} kez, ${shots} şut, ilk söz: ${Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}, eski kural ${pct(old, n)}`);
}

// ---------------------------------------------------------------- 3. whole matches
{
  /** for every language: how often he says the one and the other, what was said when the picture called it (right = the same, near = a chance) and how long after it */
  const GAMES = 120, VOICE = 3, news = { all: 0, close: [] as string[], shut: [] as string[] }, was = { all: 0, close: 0 }, H = Object.fromEntries(LANG.map((l) => [l, { solo: 0, soon: [] as string[], chance: 0, torn: 0, words: 0, right: 0, near: 0, busy: {} as Record<string, number>, mute: [] as string[], lag: [] as number[] }]));
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 88000 + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]), A = new Breakaway(), ears = LANG.flatMap((l, k) => Array.from({ length: VOICE }, (_, v) => new Ear(l, g * 97 + v * 13 + k))), words: number[] = [], none = newInput(); let t = 0, told: Pl | null = null; S.setPhase('kickoff');
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); for (const e of S.events.splice(0) as Ev[]) { const o = S.ball.owner, x = eventCalls(e, S); if (x.some((q) => q.lines.includes(SOLO)) && o) { news.all++; const n = near(S, o), who = `tohum ${88000 + g}, ${t.toFixed(1)} s, ${n.toFixed(1)} m`; if (n < 1.6) news.close.push(who); if (shut(S, o)) news.shut.push(who); } if (o && 'p' in e && e.p === o && ['trap', 'touch', 'juke'].includes(e.e) && S.phase === 'play' && o !== told && before(S, o)) { told = o; was.all++; if (near(S, o) < 1.6) was.close++; } if (e.e === 'steal' || e.e === 'phase') told = null; for (const q of ears) q.hear(x); }
      if (A.step(S, DT)) words.push(t); for (const q of ears) { const s = q.tick(), h = H[q.l]; if (s?.kind === SOLO) { h.solo++; const o = S.ball.owner; if (o && near(S, o) < 1.6) h.soon.push(`tohum ${88000 + g}, ${t.toFixed(1)} s, ${near(S, o).toFixed(1)} m`); } if (s?.kind === CHANCE) h.chance++; }
      t += DT; if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
    for (const q of ears) { const h = H[q.l]; h.torn += q.torn; for (const w of words) { h.words++; const solo = q.said.find((s) => s.kind === SOLO && s.t > w - 1.5 && s.t < w + 0.7); if (solo) { h.right++; h.lag.push(solo.t - w); continue; } if (q.said.some((s) => s.kind === CHANCE && s.t > w - 2.5 && s.t < w + 0.7)) { h.near++; continue; } const other = q.said.find((s) => s.e > w - 0.5 && s.t < w + 0.7); if (other) h.busy[other.kind] = (h.busy[other.kind] ?? 0) + 1; else h.mute.push(`tohum ${88000 + g}, ${w.toFixed(1)} s`); } }
  }
  console.log(`    ${GAMES} maç: ${news.all} karşı karşıya haberi (eski kural ${was.all}, ${was.close} kez dibinde rakip varken)`);
  check('karşı karşıya denince kimse dibinde değil, yol açık', news.all > GAMES / 4 && !news.close.length && !news.shut.length, `${some(news.close)} / ${some(news.shut)}`);
  for (const l of LANG) { const h = H[l], lag = h.lag.sort((a, b) => a - b); check(`${l}: söz ağızdan çıkarken de öyle, cümle kesilmiyor`, h.soon.length <= h.solo * 0.03 && !h.torn, `${pct(h.soon.length, h.solo)} ${some(h.soon)}`); const free = h.right + h.near + h.mute.length, early = lag[Math.floor(lag.length * 0.05)], late = lag[Math.floor(lag.length * 0.95)], per = (n: number) => (n / GAMES / VOICE).toFixed(2);
    // before the two shared their eyes: 66 and 73 of 402 with the same words, 1.57 and 1.48 words of danger a match
    check(`${l}: ekranda KARŞI KARŞIYA çıkınca aynı sözle, aynı anda`, h.right > h.words / 3 && early > -0.35 && late < 0.35, `${pct(h.right, h.words)}, ekrandan ${early.toFixed(2)}..${late.toFixed(2)} s sonra`); check(`${l}: başka bir sözün ortasında değilse o anı geçmiyor`, h.mute.length < free * 0.1, `${h.right} karşı karşıya, ${h.near} fırsat, sessiz ${some(h.mute)}; o sırada başka sözde ${h.words - free}: ${Object.entries(h.busy).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    check(`${l}: heyecan azalmıyor`, (h.solo + h.chance) / GAMES / VOICE > 1.4, `maç başına karşı karşıya ${per(h.solo)}, fırsat ${per(h.chance)}`); }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
