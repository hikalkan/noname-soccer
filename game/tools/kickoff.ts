// node tools/kickoff.ts - does every kick-off leave the boot, whatever happened before the whistle?
// 1. every arrow and button, both teams, both ends, one person, two against each other and together, the computer, with the usual taker and with him sent off
// 2. boot and gloves in the very same step: the keeper goes down at the feet of a man who strikes just then and has it in his hands. After that he must get rid of it, the next half
//    and the shoot-out must begin
// 3. the match in which it was found: bot.js on ORTA against the third rival, the seventh of a row
// Every loop is bounded; the exit code is 1 when something is broken.
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import { plan } from '../src/game/keeper.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BODY } from '../src/game/strike.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), G = globalThis as any, n2 = (x: number) => x.toFixed(2), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
let bad = 0; const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(70)} ${note}`); };
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };

/** what everybody at the computer does: one button from the first step on, for `ticks` steps, '' = nothing at all */
interface Hands { key: BtnName | ''; ticks: number; mx: number; mz: number }
const PASS: Hands = { key: 'pass', ticks: 5, mx: 0, mz: 0 }, NOBODY: Hands = { key: '', ticks: 0, mx: 0, mz: 0 };
/** a kick-off or a penalty: seconds from the whistle and from the beginning of the run-up until it is struck (-1 = never), how far the ball is from him then, his longest and the ball's longest step, metres, and how many kicks the taker needed */
interface Struck { at: number; swing: number; reach: number; step: number; jump: number; kicks: number; into: string }
function strike(s: Sim, h: Hands, limit: number): Struck {
  const I = s.people.all.map(() => newInput()), p = s.set!.taker, b = s.ball, r: Struck = { at: -1, swing: -1, reach: 9, step: 0, jump: 0, kicks: 0, into: '' }; let from = -1;
  for (let i = 0; i < limit * 60 && r.at < 0; i++) {
    for (const q of I) { hold(q, i < h.ticks ? h.key : ''); q.mx = h.mx; q.mz = h.mz; } const { x, z } = p, bx = b.x, bz = b.z, was = p.kick; s.step(DT, I); r.step = Math.max(r.step, hyp(p.x - x, p.z - z)); r.jump = Math.max(r.jump, hyp(b.x - bx, b.z - bz)); if (p.kick && p.kick !== was) { r.kicks++; if (from < 0) from = i; }
    if (s.events.some((e) => e.e === 'kick' && e.p === p)) { r.at = (i + 1) * DT; r.swing = (i + 1 - from) * DT; r.reach = hyp(b.x - p.x, b.z - p.z); r.into = s.phase; } s.events.length = 0;
  }
  return r;
}
const good = (r: Struck, limit: number) => r.at > 0 && r.at <= limit && r.kicks === 1 && r.reach <= BODY.REACH + 0.1 && r.into === 'play';
const world = (seed: number, seats: Side[], human = true) => new Sim({ half: 110, difficulty: 0.76, seed, human, seats }, [0.8, 0.8]);

console.log('santra'); {
  const ARROWS = [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, z]) => { const l = hyp(x, z) || 1; return [x / l, z / l]; }), KEYS: [BtnName, number][] = [['pass', 3], ['pass', 30], ['through', 5], ['lob', 20], ['shoot', 25]], SEATS: Side[][] = [[0], [1], [0, 1], [0, 0]];
  const kicks: Struck[] = [], legs = new Set<string>(); let n = 0, late = 0;
  for (const seats of SEATS) for (const team of [0, 1] as const) { if (!seats.includes(team)) continue; for (const end of [1, -1] as const) for (const off of [false, true]) for (const [key, ticks] of KEYS) for (const [mx, mz] of ARROWS) {
    const s = world(100 + (n++ % 7), seats); s.dir = [end, -end]; s.ps[team * 11 + 9].off = off; s.placeKickoff(team); s.setPhase('kickoff'); s.events.length = 0; const p = s.set!.taker, r = strike(s, { key, ticks, mx, mz }, 3); kicks.push(r); legs.add(p.clip.endsWith('_M') ? 'sol' : 'sağ'); if (r.at > ticks * DT + 0.75) late++;
  } }
  const lost = kicks.filter((r) => !good(r, 3)); check('basılan her düğme ve okla vurulur, ilk adımda basılan da', !lost.length, `${kicks.length} santra, ${lost.length} vurulmayan`); check('hemen vurulur ve iki ayakla da', !late && legs.size === 2, `koşudan vuruşa en çok ${n2(most(kicks.map((r) => r.swing)))} sn, ${[...legs].join(' ve ')}`);
  check('topa yürür, ışınlanmaz; top da vuruştan önce kımıldamaz', most(kicks.map((r) => r.step)) < 9.6 / 60 && most(kicks.map((r) => r.jump)) < 1e-9, `adımda en çok ${n2(most(kicks.map((r) => r.step)))} m, vuruşta topa ${n2(most(kicks.map((r) => r.reach)))} m`);
  const alone: Struck[] = [], asleep: Struck[] = []; for (const end of [1, -1] as const) for (const team of [0, 1] as const) for (let i = 0; i < 6; i++) for (const human of [false, true]) { const s = world(200 + i, [(1 - team) as Side], human); s.dir = [end, -end]; s.placeKickoff(team); s.setPhase('kickoff'); s.events.length = 0; alone.push(strike(s, NOBODY, 3)); if (!human || i > 1) continue; const q = world(200 + i, [team]); q.dir = [end, -end]; q.placeKickoff(team); q.setPhase('kickoff'); q.events.length = 0; asleep.push(strike(q, NOBODY, 16)); }
  check('bilgisayar kendi santrasını yapar', alone.every((r) => good(r, 3)), `${alone.length} santra, en geç ${n2(most(alone.map((r) => r.at)))} sn`); check('kimse basmazsa bilgisayar 14 saniyede devralır, daha önce değil', asleep.every((r) => good(r, 15) && r.at > 14), `${asleep.length} santra, en geç ${n2(most(asleep.map((r) => r.at)))} sn`);
}

console.log('ayak ile eldiven aynı adımda'); {
  interface Scene { kind: KickKind; end: 1 | -1; gap: number; L: number; seed: number }
  const others = (['pass', 'through', 'lob', 'clear', 'chip', 'shot'] as KickKind[]).flatMap((kind, i) => ([1, -1] as const).flatMap((end) => [1, 1.3].map((gap, j): Scene => ({ kind, end, gap, L: (i % 3) * 3 - 3, seed: 300 + i * 4 + j * 2 + (end > 0 ? 1 : 0) }))));
  /** the striker has it nine metres out and strikes; `wait` steps later the keeper goes down at his feet */
  function set({ kind, end, gap, L, seed }: Scene, seats: Side[], wait: number): { s: Sim; g: Pl } | null {
    const s = world(seed, seats), p = s.ps[9], g = s.gk(1), b = s.ball, x = end * (F.HX - 9), I = seats.map(() => newInput()), face = (end * Math.PI) / 2; s.dir = [end, -end]; s.placeKickoff(0); s.set = null; s.setPhase('play'); Object.assign(p, { x, z: L, face }); Object.assign(g, { x: x + end * (0.45 + gap), z: L, face: -face }); s.putBall(x + end * 0.45, L); b.lastTeam = 0; s.gain(p); s.startKick(p, kind, 0.6, end, 0, null);
    for (let i = 0; i < 40; i++) { if (i === wait) plan(s, g, 0.1, b.x, b.y, b.z, 'catch', false, 'smother'); s.events.length = 0; s.step(DT, I); const boot = s.events.some((e) => e.e === 'kick' && e.p === p), hands = s.events.some((e) => e.e === 'save' && e.gk === g && e.caught); if (boot || hands) return boot && hands && b.owner === g ? { s, g } : null; }
    return null;
  }
  const found = others.flatMap((c) => { for (let w = 0; w < 16; w++) if (set(c, [0], w)) return [{ c, w }]; return []; }), again = (seats: Side[]) => found.flatMap(({ c, w }) => set(c, seats, w) ?? []);
  check('olay her vuruşta, iki kalede kurulur', found.length >= 20 && new Set(found.map((q) => q.c.kind)).size === 6 && new Set(found.map((q) => q.c.end)).size === 2, `${found.length}/${others.length}`);
  for (const [who, seats, limit] of [['bilgisayarın', [0], 8], ['insanın', [1], 2]] as [string, Side[], number][]) { // his throw or his punt is the next strike
    let sent = 0, slow = 0; const all = again(seats); for (const { s, g } of all) { const I = newInput(); for (let i = 0; i < limit * 60; i++) { hold(I, i >= 50 && i < 56 ? 'pass' : ''); s.events.length = 0; s.step(DT, I); if (s.events.some((e) => e.e === 'infringe')) break; if (s.events.some((e) => e.e === 'kick' && e.p === g)) { sent++; slow = Math.max(slow, i * DT); break; } } } check(`${who} kalecisi topu elinden çıkarır`, all.length === found.length && sent === all.length, `${sent}/${all.length}, en geç ${n2(slow)} sn`);
  }
  /** the whistle goes while he has it in his hands, and the next period begins */
  const next = (s: Sim, period: number) => { s.period = period; s.time = s.len + 30; const I = s.people.all.map(() => newInput()); for (let i = 0; i < 60 && s.phase !== 'half'; i++) s.step(DT, I); for (let i = 0; i < 30; i++) s.step(DT, I); const held = s.phase === 'half' && s.ball.owner?.idx === 0; if (s.phase === 'half') s.nextHalf(); s.events.length = 0; return held; };
  for (const [who, seats, h, limit] of [['ilk adımda basılan pasla', [0, 1], PASS, 1], ['tek kişiyle', [0], PASS, 1.5], ['bilgisayar devralınca', [0, 1], NOBODY, 15]] as [string, Side[], Hands, number][]) { const teams = new Set<number>(), r = again(seats).map(({ s }) => { const held = next(s, 1); teams.add(s.set!.team); return { held, k: strike(s, h, limit + 1) }; }); check(`devre düdüğü: ikinci yarı santrası ${who} yapılır`, r.length === found.length && r.every((q) => q.held && good(q.k, limit)) && teams.size === 2, `${r.filter((q) => good(q.k, limit)).length}/${r.length}, en geç ${n2(most(r.map((q) => q.k.at)))} sn`); }
  let shot = 0; const all = again([0, 1]); for (const { s } of all) { next(s, 2); const I = [newInput(), newInput()]; let t = -1, ok = false; for (let i = 0; i < 900 && !ok; i++) { if (t < 0 && s.so && s.phase === 'setpiece' && s.phaseT > 0.6) t = 0; else if (t >= 0) t++; for (const q of I) hold(q, t >= 0 && t < 30 ? 'shoot' : ''); s.step(DT, I); ok = !!s.so && s.events.some((e) => e.e === 'kick'); s.events.length = 0; } if (ok) shot++; } check('maç sonu: seri penaltıların ilki atılır', all.length === found.length && shot === all.length, `${shot}/${all.length}`);
}

console.log('takılan maç'); {
  let habit = 2013668247 /* where the bot's dice stood after the six matches before it */, wait = 0, t = 0; const dice = Math.random; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;
  const s = new Sim({ half: 110, difficulty: 0.76, seed: 906, human: true, style: STYLES[3] }, [0.8, 0.82]), I = newInput(); s.setPhase('kickoff'); G.window = G; G.__plan = { skill: 0.04 }; G.__game = { S: s, ctl: {} }; (0, eval)(readFileSync(new URL('./bot.js', import.meta.url), 'utf8'));
  for (; t < 20000 && s.phase !== 'full' && !s.so && wait < 20; t++) { for (const k of BTNS) I[k].pressed = I[k].released = false; G.__game.ctl.bot(I); s.step(DT, I); s.events.length = 0; if (s.phase === 'kickoff') wait = Math.max(wait, s.phaseT); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } Math.random = dice;
  check('sonuna kadar oynanır', (s.phase === 'full' || !!s.so) && wait < 3, `${s.score.join('-')}, ${t} adım, en uzun santra ${n2(wait)} sn`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(1)} s`); process.exitCode = bad ? 1 : 0;
