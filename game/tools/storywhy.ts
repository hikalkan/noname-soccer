// node --experimental-transform-types tools/storywhy.ts [maç ...] - teşhis, sınav değil: take.ts'nin maçlarında dönen ve seken topların gollerini tek tek gösterir. Maç ne dedi, story.ts ne okudu, dokunuş ölçülerde nerede kaldı
// Maç verilmezse take.ts'nin 11., 28. ve 30. golleri: 3, 36, 53. Maçlar, zarlar ve bant take.ts'nin aynısıdır (play), yalnız kamera yoktur
// "önce" = temastan önceki karede, "adımda" = o adım içinde en yakın: topa dokunan adam ile top arası, metre. story.ts eskiden ilkine bakıyordu, şimdi ikincisine bakıyor
// "hız" ve "değişim" dört karenin ortalamasıdır: bir adım önce vurulmuş ya da bir adım sonra ağa girmiş topta ikisi de yanıltır. Onun için altında adımlar tek tek yazar
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { clamp, hypot, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { GREAT, plan, Tape, weight, type Strike } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { read } from '../src/game/story.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(), asked = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n) && n >= 0), MATCHES = asked.length ? asked : [3, 36, 53], NAMES: Record<string, string> = { shot: 'şut', turned: 'yolda dönen', rebound: 'seken', assist: 'asist', '': 'temassız' }; let dice = new Rng(1); Math.random = () => dice.next();
// the real Actors with real bones, as in tools/take.ts: after a save the ball is drawn at the gloves, and that is what the tape has
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

/** what the match says about a touch: in which frame of the tape it is seen, what it was, who (-1 = the wood), and does it count for take.ts: has it taken or given the ball a good part of its pace? */
interface Touch { f: number; what: string; id: number; seen: boolean }
interface Told { step: number; tape: Tape; m: Strike; big: boolean; truth: string; touches: Touch[] }
/** play() of tools/take.ts without its windows. From step `eyes` on there are bodies, before that the tape has what the simulation has */
function play(g: number, eyes: number, goal: (o: Told) => boolean) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), I = newInput(), game = (G.__game = { S, ctl: {} as any }), aside = <T>(f: () => T) => { const own = dice; dice = new Rng(9); const x = f(); dice = own; return x; }; (0, eval)(BOT); S.setPhase('kickoff');
  let vx = 0, vz = 0, A: any = null, tape = new Tape(), turn = -1, wait = 0, o: Told | null = null, list: Touch[] = []; const seen = () => hypot(S.ball.vx - vx, S.ball.vz - vz) > 0.35 * hypot(vx, vz), cut = () => { tape.cut(); A?.sync(true); };
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (!A && t >= eyes) aside(() => { A = new Actors(S, TEAM, TEAM); A.sync(true); tape = new Tape(); turn = -1; list = []; });
    A?.prev(); if (!o) game.ctl.bot(I); S.step(DT, o ? IDLE : I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of S.events) {
      if (e.e === 'kick') tape.kick(e.p.id); if ((e.e === 'save' && !e.caught) || e.e === 'block' || e.e === 'post') { const yes = seen(); if (yes) turn = tape.total; list.push({ f: tape.total, what: e.e === 'save' ? `kurtarış ${e.kind}/${e.out ?? '?'}` : e.e === 'block' ? 'blok' : e.bar ? 'üst direk' : 'direk', id: e.e === 'save' ? e.gk.id : e.e === 'block' ? e.p.id : -1, seen: yes }); }
      if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set!.kind !== 'throwin'))) cut();
      if (e.e === 'goal') { const m = tape.strike(e, Math.sign(S.ball.x), S.gk((1 - e.team) as 0 | 1).id); wait = 60; o = { step: t, tape, m, big: weight(e, S, 1) >= GREAT, truth: turn > m.hit + 3 ? 'turned' : turn > m.hit - 50 && turn < m.hit - 5 ? 'rebound' : '', touches: list.filter((q) => q.f > m.hit - 50) }; }
    } S.events.length = 0; vx = S.ball.vx; vz = S.ball.vz;
    if (A) aside(() => { A.update(DT, 1, CAM, t * DT, 900); A.record(); tape.push(A.ball, A.a); }); else tape.push(S.ball, S.ps);
    if (o && --wait < 0) { const q = o; if (aside(() => goal(q))) return; S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); cut(); o = null; turn = -1; list = []; }
    if (S.phase === 'half') { if (S.next === 'shootout') return; S.nextHalf(); cut(); }
  }
}
/** The touch as it is on the tape, measured without story.ts: m/s before it, how much of that has changed, and how far the man was from the ball in the frame before it and at the nearest moment of the step */
function measure(T: Tape, { f, id }: Touch) {
  const a = T.ball(f - 5), b = T.ball(f - 1), c = T.ball(f), d = T.ball(f + 4), x = (b.x - a.x) / 4, z = (b.z - a.z) / 4, pace = hypot(x, z), turn = hypot((d.x - c.x) / 4 - x, (d.z - c.z) / 4 - z) / (pace || 1); if (id < 0) return { pace: pace * 60, turn, before: NaN, near: NaN };
  const [px, pz] = T.man(f - 1, id), [qx, qz] = T.man(f, id), rx = b.x - px, rz = b.z - pz, vx = c.x - qx - rx, vz = c.z - qz - rz, u = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz || 1), 0, 1); return { pace: pace * 60, turn, before: hypot(rx, rz), near: hypot(rx + vx * u, rz + vz * u) };
}
/** The steps around it, m/s: three before it, [the step itself], three after it. Where that step begins and ends, metres in front of the line and from the middle. And how near the way before it leads to post or bar if it goes straight on, centimetres from skin to skin: below 0 it cannot miss */
function around(T: Tape, m: Strike, f: number): string {
  const v = (i: number) => { const a = T.ball(i - 1), b = T.ball(i); return (hypot(b.x - a.x, b.z - a.z) * 60).toFixed(0); }, a = T.ball(f - 2), b = T.ball(f - 1), c = T.ball(f); let gap = Infinity;
  for (let u = 0; u <= 1.5; u += 0.01) { const x = Math.abs(b.x + (b.x - a.x) * u) - F.HX, y = b.y + (b.y - a.y) * u - F.GH, z = Math.abs(b.z + (b.z - a.z) * u) - F.GW; if (y < 0) gap = Math.min(gap, hypot(x, z)); if (z < 0) gap = Math.min(gap, hypot(x, y)); }
  return `        adımlar ${[-3, -2, -1].map((i) => v(f + i)).join(' ')} [${v(f)}] ${[1, 2, 3].map((i) => v(f + i)).join(' ')} m/sn   çizgiye ${(F.HX - m.s * b.x).toFixed(2)} > ${(F.HX - m.s * c.x).toFixed(2)} m, ortadan ${b.z.toFixed(2)} > ${c.z.toFixed(2)}, yükseklik ${b.y.toFixed(2)} > ${c.y.toFixed(2)}   düz gitse direğe ${(100 * (gap - F.BALL - F.POST)).toFixed(0)} cm`;
}

let right = 0, all = 0, made = 0, goals = 0; for (const g of MATCHES) {
  const steps: number[] = []; play(g, Infinity, ({ step }) => { steps.push(step); return false; }); for (const step of steps) play(g, step - 240, (o) => {
    if (o.step !== step) return false; goals++; const { tape: T, m, truth } = o, t = read(T, plan(T, m, 16 / 9, o.big)[0]), told = t.plot === 'turned' || t.plot === 'rebound', good = t.plot === truth; if (truth) { all++; if (good) right++; } else if (told) made++; if (!truth && !told) return true;
    console.log(`\nmaç ${g}, adım ${step}: maç "${NAMES[truth]}" dedi, okunan "${NAMES[t.plot]}"${truth ? (good ? '' : '  <-- KAÇTI') : '  <-- maçın dokunuş haberi yok'}   kare ${t.at - m.hit} (vuruşa göre), adam ${t.by}, golcü ${t.who}, çizgi +${m.line - m.hit}`);
    for (const q of o.touches) {
      const { pace, turn, before, near } = measure(T, q), b = T.ball(q.f), [x, z] = T.man(q.f, m.who); console.log(`   ${String(q.f - m.hit).padStart(4)}  ${q.what.padEnd(20)} adam ${String(q.id).padStart(2)}  hız ${pace.toFixed(1).padStart(4)} m/sn  değişim ${turn.toFixed(2)}  önce ${before.toFixed(2)}  adımda ${near.toFixed(2)}  yükseklik ${b.y.toFixed(2)}  çizgiye ${(F.HX - m.s * b.x).toFixed(1)} m  ortadan ${b.z.toFixed(1)}  golcü ${hypot(b.x - x, b.z - z).toFixed(1)} m${q.seen ? '' : '  (maç da saymaz: az değişti)'}`); console.log(around(T, m, q.f));
    }
    // what the replay has read and the match has not said: what does the tape look like there?
    if (told && !o.touches.some((q) => Math.abs(q.f - t.at) < 2)) { console.log(`   ${String(t.at - m.hit).padStart(4)}  okunan, maçta yok`); console.log(around(T, m, t.at)); } return true;
  });
}
console.log(`\n${MATCHES.length} maç, ${goals} gol: ${right} / ${all} doğru okundu, maçın dokunuş haberi vermediği ${made}`);
