// node --experimental-transform-types tools/arm.ts [all] - a man who is turned round in a single step after a foul, because somebody has stepped up to him (shoulder.ts): do his hands fly?
// The 48 fouls of tools/protest.ts part 1 with the real Actors and real bones, on screens of 30, 60 and 144 Hz. For 0.6 s after the turn, the shove included: hands against the hips, m/s, head on the pitch, degrees/s. `all` = every picture of the one with the fastest hand.
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, hyp = Math.hypot; let bad = 0, luck = new Rng(5); Math.random = () => luck.next();
const top = (a: number[], u = 1) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${info}`); };

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/protest.ts
const json = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: json('player.json'), keeper: json('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { TALK } = await import('../src/game/protest.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** the same foul as `stage` of tools/protest.ts */
function stage(seed: number, place: string, side: 0 | 1, sev: number, falls: boolean) {
  luck = new Rng(seed); const s: any = new Sim({ half: 600, difficulty: 0.76, seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), b = s.ball; s.setPhase('kickoff');
  for (let n = 0; n < 60 * 40 && !(n > 60 * 7 && s.phase === 'play' && b.owner?.idx); n++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  const near = (t: number, not: Pl | null, q: { x: number; z: number }) => (s.mates(t) as Pl[]).filter((p) => p.idx && p !== not).sort((a, c) => hyp(a.x - q.x, a.z - q.z) - hyp(c.x - q.x, c.z - q.z)), on = near(side, null, b)[0], by = near(1 - side, null, on)[0], d = s.dir[side];
  const [X, Z] = ({ orta: [2, 3], çizgi: [-14 * d, F.HZ - 1.5], köşe: [(F.HX - 4) * d, F.HZ - 5], ceza: [(F.HX - 9) * d, 4] } as any)[place], dx = X - on.x, dz = Z - on.z;
  for (const p of [...s.ps, s.refs[0]]) if (p.idx !== 0) { p.x = Math.max(-F.HX + 1, Math.min(F.HX - 1, p.x + dx)); p.z = Math.max(-F.HZ + 1, Math.min(F.HZ - 1, p.z + dz)); } for (const p of [by, on]) { s.resetTo(p); p.yellow = p.fouls = 0; } by.x = on.x - 0.8 * d; by.z = on.z + 0.3; by.face = on.face = d > 0 ? Math.PI / 2 : -Math.PI / 2; s.putBall(on.x + d, on.z); b.owner = by; b.last = by; b.lastTeam = by.team;
  A.sync(true); let time = 0; for (let i = 0; i < 20; i++) A.update(DT, 1, CAM, (time += DT), 900); s.knock(on, on.vx, on.vz, falls ? 0.6 : 0.3, false, by); const old = s.rng.s, noise = (s.rng.next() - 0.5) * 0.34; s.rng.s = old; s.rules.contact(by, on, { ball: false, speed: 7 + (sev - 0.24 - noise) / 0.05, behind: false, late: false, slide: false }); s.events.length = 0; return { s, A, by, on, time };
}

/** `hand`, `head` = the fastest as long as nobody has pushed him yet, `handAll`, `headAll` = in the shove as well; `stale` = pictures in which his hands go on with a complaint that is over; `front` = how far his chest is from the man who pushes him when that one's hands land, degrees */
interface Turn { who: string; /** radians he is turned round */ a: number; hand: number; head: number; handAll: number; headAll: number; stale: number; front: number; log: string[] }
/** Every man who is turned round while the foul is talked about, on a screen of `hz`. `old` = without a turn of his own in the picture (Actors.faced), as it was before */
function turns(hz: number, old = false) {
  const all: Turn[] = []; let n = 0; for (const place of ['orta', 'çizgi', 'köşe', 'ceza']) for (const side of [0, 1] as const) for (const sev of [0.47, 0.78, 1.12]) for (const falls of [false, true]) {
    const seed = 60 + n++, { s, A, by, on, time } = stage(seed, place, side, sev, falls), I = newInput(), dt = 1 / hz, face: number[] = [], at: ({ t: number; T: Turn } | undefined)[] = [], was: ({ h: THREE.Vector3[]; y: number } | undefined)[] = []; let acc = 0, clock = time; if (old) A.faced = () => {};
    for (let t = 0; t < 5 && s.phase !== 'play'; t += dt) {
      acc += dt; while (acc >= DT - 1e-9) { acc -= DT; A.prev(); const phase = s.phase; s.step(DT, I); s.events.length = 0; if (phase === 'dead' && s.phase === 'setpiece') A.sync(true); if (s.phase === 'dead') for (const p of s.ps as Pl[]) { const a = wrapPi(p.face - (face[p.id] ?? p.face)); if (Math.abs(a) > TALK.SPUN && (p.state === 'move' || p.clip === 'push')) { const T: Turn = { who: `${seed} ${place} ${sev}${falls ? ' düşen' : ''}: ${p === by ? 'ihlali yapan' : p === on ? 'mağdur' : 'başkası'} ${p.id} ${p.clip}`, a, hand: 0, head: 0, handAll: 0, headAll: 0, stale: 0, front: NaN, log: [] }; at[p.id] = { t: s.now, T }; all.push(T); } face[p.id] = p.face; } }
      A.update(dt, Math.max(0, acc) * 60, CAM, (clock += dt), 900);
      for (const p of s.ps as Pl[]) {
        if (s.phase !== 'dead' || (p.state !== 'move' && p.clip !== 'push' && p.clip !== 'shoved') || p.off) { was[p.id] = undefined; continue; } const a = A.a[p.id], R = a.view.rig, J = R.idx, hip = A.joint(a, J.hips, new V3()), h = ['handL', 'handR'].map((k) => (A.joint(a, J[k], new V3()) as THREE.Vector3).sub(hip)), v = new V3(0, 0, 1).applyQuaternion(R.wq[J.head]), y = Math.atan2(v.x, v.z) + a.view.root.rotation.y, w = was[p.id], c = at[p.id]; was[p.id] = { h, y };
        if (!w || !c || s.now - c.t > 0.6) continue; const m = h.map((q, i) => q.distanceTo(w.h[i]) / dt), g = A.ges[p.id], e = (Math.abs(wrapPi(y - w.y)) / dt) * 57.3; c.T.handAll = Math.max(c.T.handAll, ...m); c.T.headAll = Math.max(c.T.headAll, e); if (p.state === 'move') { c.T.hand = Math.max(c.T.hand, ...m); c.T.head = Math.max(c.T.head, e); if (g.foul && g.n && !A.protest.acts[p.id]?.clip) c.T.stale++; }
        const q = p.clip === 'shoved' && Number.isNaN(c.T.front) && (s.ps as Pl[]).find((q) => q.clip === 'push'); if (q) { const f = new V3(0, 0, 1).applyQuaternion(R.wq[J.chest]); c.T.front = Math.abs(wrapPi(Math.atan2(f.x, f.z) + a.view.root.rotation.y - Math.atan2(q.x - p.x, q.z - p.z))) * 57.3; }
        c.T.log.push(`${(s.now - c.t + (acc * 60 - 1) * DT).toFixed(3)} ${(p.clip || p.state).padEnd(6)}  el ${m.map((x) => x.toFixed(1).padStart(5)).join(' ')}  baş ${e.toFixed(0).padStart(4)}  yön ${wrapPi(a.f).toFixed(2)} (maçta ${wrapPi(p.face).toFixed(2)})  üst ${a.upW.toFixed(2)} ${g.n || '-'} ${g.t.toFixed(2)}  koşu ${hyp(p.vx, p.vz).toFixed(1)}`);
      }
    }
  }
  return all;
}

console.log('\nTEK ADIMDA DÖNDÜRÜLEN');
for (const hz of [60, 30, 144]) {
  const was = turns(hz, true), L = turns(hz), two = (f: (t: Turn) => number, d = 1) => [was, L].map((T, i) => `${i ? 'şimdi' : 'önce'} ${top(T.map(f), 0.5).toFixed(d)} / ${top(T.map(f)).toFixed(d)}`).join(', '), most = (f: (t: Turn) => number) => top(L.map(f));
  check(`${hz} Hz: el savrulmuyor, m/s`, L.length > 0 && most((t) => t.hand) < 14, `${two((t) => t.hand)}, ${L.length} dönüş`); check(`${hz} Hz:   itilirken de`, most((t) => t.handAll) < 14, two((t) => t.handAll));
  check(`${hz} Hz: baş savrulmuyor, derece/s`, most((t) => t.head) < 720, two((t) => t.head, 0)); check(`${hz} Hz:   itilirken öncekinden hızlı değil`, most((t) => t.headAll) <= top(was.map((t) => t.headAll)), two((t) => t.headAll, 0)); check(`${hz} Hz: yarım kalan itiraz sürmüyor, kare`, L.every((t) => !t.stale), `${L.reduce((n, t) => n + t.stale, 0)}`);
  L.forEach((t, i) => console.log(`       ${t.a.toFixed(2).padStart(5)} radyan, el ${was[i].handAll.toFixed(1)} → ${t.handAll.toFixed(1)}, baş ${was[i].headAll.toFixed(0)} → ${t.headAll.toFixed(0)}${Number.isNaN(t.front) ? '' : `, itildiği an göğsü itenden ${was[i].front.toFixed(0)}° → ${t.front.toFixed(0)}°`}, ${t.who}`));
  if (process.argv[2] === 'all') for (const l of [...L].sort((a, b) => b.handAll - a.handAll)[0]?.log ?? []) console.log('         ' + l);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exitCode = bad ? 1 : 0;
