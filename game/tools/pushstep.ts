// node --experimental-transform-types tools/pushstep.ts - he pushes the ball past a man and runs round the other side of him: the two boots of that one moment, on the real bones, at 60 and 120 pictures a second
// The real keys (arrows, E, Q) in the real match, in four directions over the pitch, past either side, from six points of his step. tools/skillmove.ts looks at all the tricks, but only at 60 pictures and only at how fast a joint is
// 1. no joint is faster than on the run, neither when it begins, nor at the ball, nor when it is over   2. the boot goes one way to the ball and is there when the ball leaves
// 3. the boot that carries him meanwhile stays where it stands, points ahead, and no boot is in the turf
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Seat } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones, as in tools/footload.ts; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); };

const LIMIT = {
  /** times the fastest joint on the run, as in tools/skillmove.ts */ FAST: 1.15,
  /** s into the move at which the ball leaves (BOOT in tricks.ts), and m from its middle to the ankle then: no further, and no nearer, or the boot is in it */ SENT: 0.08, FAR: 0.32, NEAR: 0.17,
  /** m the boot may come back again on its way to the ball */ BACK: 0.03,
  /** a boot that stands: m/s, as in tools/rise.ts, and m its toes are away from where they came down in the end */ SLIDES: 0.6, DRIFT: 0.05, /** m any boot is in the turf */ DEEP: 0.02,
  /** share of the pushes in which a boot carries him at the ball: with the other half both are in the air just then, as twice in every double step of a sprint */ CARRIED: 1 / 3,
};
/** the arrows he runs with and the direction that is, x and z on the pitch */
const WAYS: [string[], number, number][] = [[['ArrowRight'], 1, 0], [['ArrowLeft'], -1, 0], [['ArrowRight', 'ArrowUp'], Math.SQRT1_2, -Math.SQRT1_2], [['ArrowDown'], 0, 1]], JOINTS = ['footL', 'footR', 'head', 'handL', 'handR', 'hips'], Q = 6, LONG = 1.2;
/** one picture. t = s into the move, -1 = not in it; x, z = his middle; feet = both ankles, toes = the joints in front of them, up = how upright a boot is, ahead = whether it points his way, low = the lowest of its sole */
interface Shot { t: number; x: number; z: number; at: THREE.Vector3[]; feet: THREE.Vector3[]; toes: THREE.Vector3[]; up: number[]; ahead: number[]; low: number[]; lock: boolean[]; ball: THREE.Vector3 }
interface Film { name: string; hz: number; kind: string; /** the boot that sends the ball, 0 = his left */ leg: number; ux: number; uz: number; S: Shot[] }

/** He runs with the ball at a man `al` m away who comes at him a bit to one side; 0 = there is nobody, he just runs on and turns off half to one side in every other scene. `live` = one step of the match with his keys, Q goes down in step Q. It returns the trick that has begun in it */
function stage(way: number, side: number, step: number, al: number) {
  const [keys, ux, uz] = WAYS[way], n = way * 12 + (side > 0 ? 6 : 0) + step, s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 8000 + n, human: true, seats: [0] }, [0.8, 0.8]); s.dir = [1, -1]; s.set = null; s.setPhase('play'); s.now = 10; for (const p of s.ps) { s.resetTo(p); p.off = !!p.idx; p.x = s.dir[p.team] * -49; p.z = 0; }
  const put = (p: any, x: number, z: number, v: number) => Object.assign(p, { off: false, x, z, vx: ux * v, vz: uz * v, face: Math.atan2(ux * v, uz * v), juke: -2, trickCd: 0 }), la = side * 0.4;
  const p = put(s.ps[9], 0, 0, 7.5); if (al) put(s.ps[14], ux * al + uz * la, uz * al - ux * la, -3.5); p.ph = step / 6; s.putBall(ux * 0.6, uz * 0.6); Object.assign(s.ball, { vx: p.vx, vz: p.vz }); s.people.all[0].man = p; s.gain(p); s.sinceKick = 1; p.ownT = 1; s.heat[0] = 0;
  const seat = new Seat(), held = new Set(['KeyE', ...keys]), edge = new Set(held), turns = keys.includes('ArrowDown') ? 'ArrowRight' : 'ArrowUp'; seat.kb = true; let steps = 0;
  const live = (): string => {
    if (al && steps === Q) { held.add('KeyQ'); edge.add('KeyQ'); } if (steps === Q + 3) held.delete('KeyQ'); if (!al && step % 2 && steps === 30 && !held.delete(turns)) held.add(turns);
    seat.read(DT, held, edge, undefined, null); edge.clear(); s.step(DT, [seat.I]); for (const b of BTNS) seat.I[b].pressed = seat.I[b].released = false; steps++; return s.events.splice(0).find((e: any) => e.e === 'trick' && e.p === p)?.kind ?? '';
  };
  return { s, p, live, ux, uz, seed: 40 + n, name: `yön ${keys.map((k) => k.slice(5)).join('+')}, adam ${side > 0 ? 'solda' : 'sağda'}, adım ${step}/6` };
}
/** Which trick it is is up to the match: the first of these distances, m, from which Q gives a push here */
const from = (way: number, side: number, step: number) => [4.2, 4, 4.4, 3.8, 3.6].find((al) => { const g = stage(way, side, step, al); let kind = ''; for (let i = 0; i <= Q; i++) kind ||= g.live(); return kind === 'push'; }) ?? 4.2;
function film(way: number, side: number, step: number, hz: number, push: boolean): Film {
  const { s, p, live, ux, uz, seed, name } = stage(way, side, step, push ? from(way, side, step) : 0); R = new Rng(seed); const A: any = new Actors(s, TEAM, TEAM), body = A.a[p.id], G: Rig = body.view.rig, f: Film = { name: `${name}, ${hz} kare`, hz, kind: '', leg: 0, ux, uz, S: [] }; let acc = 0;
  for (let i = 1; i <= LONG * hz; i++) {
    acc += 1 / hz; while (acc >= DT - 1e-9) { acc -= DT; A.prev(); const kind = live(); if (kind) { f.kind = kind; f.leg = p.clip.endsWith('_M') ? 0 : 1; } }
    const k = Math.min(1, Math.max(0, acc / DT)), root = body.view.root; A.update(1 / hz, k, CAM, i / hz, 900); const read = (n: string) => A.joint(body, G.idx[n], new V3()) as THREE.Vector3, sole = (n: string, y: number, z: number) => new V3(0, y, z).applyQuaternion(G.wq[G.idx[n]]);
    f.S.push({
      t: body.clip.startsWith('push') ? p.t - (1 - k) * DT + 1e-9 : -1, x: root.position.x, z: root.position.z, at: JOINTS.map(read), feet: ['footL', 'footR'].map(read), toes: ['toeL', 'toeR'].map(read), ball: A.ball.clone(), lock: body.ft.map((F: any) => F.lock), up: ['footL', 'footR'].map((n) => sole(n, 1, 0).y),
      ahead: ['footL', 'footR'].map((n) => { const v = sole(n, 0, 1), a = root.rotation.y; return (v.x * Math.cos(a) + v.z * Math.sin(a)) * ux + (v.z * Math.cos(a) - v.x * Math.sin(a)) * uz; }), low: ['L', 'R'].map((n) => Math.min(G.lowest(2, G.idx['foot' + n]), G.lowest(2, G.idx['toe' + n])) * root.scale.y),
    });
  }
  return f;
}
/** the pictures in which the move begins and ends, and the one in which the ball leaves */
const first = (f: Film) => f.S.findIndex((q) => q.t >= 0), last = (f: Film) => f.S.findLastIndex((q) => q.t >= 0), sent = (f: Film) => f.S.findIndex((q) => q.t >= LIMIT.SENT - 1e-6), worst = <T,>(L: T[], v: (x: T) => number) => L.reduce((a, b) => (v(b) > v(a) ? b : a), L[0]);
const films = (push: boolean) => [60, 120].flatMap((hz) => WAYS.flatMap((_, way) => [1, -1].flatMap((side) => Array.from({ length: 6 }, (_, step) => film(way, side, step, hz, push))))), all = films(true), P = all.filter((f) => f.kind === 'push' && sent(f) > 0), runs = films(false);
/** the fastest joint between two pictures `pick` takes (it gets the number of the second one), as m in 1/60 s */
interface Fast { v: number; text: string }
const fastest = (L: Film[], pick: (f: Film, i: number) => boolean): Fast => { let w: Fast = { v: 0, text: '-' }; for (const f of L) for (let i = Math.ceil(f.hz * 0.05) + 1; i < f.S.length; i++) if (pick(f, i)) f.S[i].at.forEach((a, j) => { const v = (a.distanceTo(f.S[i - 1].at[j]) * f.hz) / 60; if (v > w.v) w = { v, text: `${v.toFixed(2)} m, ${JOINTS[j]}, ${f.S[i].t >= 0 ? `${f.S[i].t.toFixed(3)}. s` : `${(i / f.hz).toFixed(2)}. s (hareket dışında)`}, ${f.name}` }; }); return w; };

console.log(`TOPU YANINDAN İTME  (${all.length} deneme: dört yön, iki yan, altı adım anı, 60 ve 120 kare)`);
check('Q gerçekten itme verir: her karede, iki ayakla da', [60, 120].every((hz) => [0, 1].every((leg) => P.filter((f) => f.hz === hz && f.leg === leg).length >= 6)), `${P.length} itme; sol ayak ${P.filter((f) => !f.leg).length}, sağ ayak ${P.filter((f) => f.leg).length}`);
if (P.length) {
  console.log('\n1. EKLEM HIZI  (saniyenin altmışta birinde m)');
  for (const hz of [60, 120]) {
    const L = P.filter((f) => f.hz === hz), run = fastest(runs.filter((f) => f.hz === hz), () => true), top = run.v * LIMIT.FAST; console.log(`  ${hz} kare: koşu en çok ${run.text}`);
    for (const [name, pick] of [['başlarken', (f, i) => i >= first(f) && i < sent(f) - f.hz * 0.03], ['topa varırken ve değerken', (f, i) => i >= sent(f) - f.hz * 0.03 && i <= sent(f) + f.hz * 0.03], ['ayak dönerken', (f, i) => i > sent(f) + f.hz * 0.03 && i <= last(f)], ['bittikten sonra koşuya dönerken', (f, i) => i > last(f) && i <= last(f) + f.hz * 0.25]] as [string, (f: Film, i: number) => boolean][]) { const w = fastest(L, pick); check(`${hz} kare, ${name}`, w.v < top, `${w.text}; sınır ${top.toFixed(2)}`); }
  }

  console.log('\n2. TOPA GİDEN AYAK');
  const met = P.map((f) => { const q = f.S[sent(f)]; return { f, d: q.feet[f.leg].distanceTo(q.ball) }; }), far = worst(met, (m) => m.d), near = worst(met, (m) => -m.d);
  check('top ayrılırken bilek topun yanında', far.d <= LIMIT.FAR && near.d >= LIMIT.NEAR, `${near.d.toFixed(2)} ile ${far.d.toFixed(2)} m arası (en uzak: ${far.f.name})`);
  /** how far ahead of his middle that boot is, along his way: from where it is furthest back it only comes forward until the ball leaves */
  const back = worst(P.map((f) => { const ahead = f.S.slice(first(f), sent(f) + 1).map((q) => (q.feet[f.leg].x - q.x) * f.ux + (q.feet[f.leg].z - q.z) * f.uz), from = ahead.indexOf(Math.min(...ahead)); let top = -9, b = 0; for (const a of ahead.slice(from)) { top = Math.max(top, a); b = Math.max(b, top - a); } return { f, b }; }), (x) => x.b);
  check('ayak topa tek yolda gider, geri sıçramaz', back.b <= LIMIT.BACK, `en çok ${(back.b * 100).toFixed(1)} cm geri (${back.f.name})`);

  console.log('\n3. TAŞIYAN AYAK VE ÇİM');
  /** every picture in which the other boot stands while the move lasts, and how it got on since the one before */
  const stands = P.map((f) => { const o = 1 - f.leg; let slides = 0, drift = 0, up = 1, ahead = 1, spot: THREE.Vector3 | null = null; for (let i = first(f); i <= last(f); i++) { const q = f.S[i], was = f.S[i - 1]; if (!q.lock[o]) { spot = null; continue; } const go = (a: THREE.Vector3, b: THREE.Vector3) => hyp(a.x - b.x, a.z - b.z); up = Math.min(up, q.up[o]); ahead = Math.min(ahead, q.ahead[o]); spot ??= q.toes[o]; drift = Math.max(drift, go(q.toes[o], spot)); if (was?.lock[o]) slides = Math.max(slides, Math.min(go(q.toes[o], was.toes[o]), go(q.feet[o], was.feet[o])) * f.hz); } return { f, slides, drift, up, ahead, carried: f.S[sent(f)].lock[o] }; });
  const slide = worst(stands, (x) => x.slides), drift = worst(stands, (x) => x.drift), flat = worst(stands, (x) => -x.up), turned = worst(stands, (x) => -x.ahead), carried = stands.filter((x) => x.carried).length, deep = worst(P.map((f) => ({ f, low: Math.min(...f.S.slice(first(f), last(f) + Math.ceil(f.hz * 0.1)).flatMap((q) => q.low)) })), (x) => -x.low);
  check('basan ayak kaymaz', slide.slides <= LIMIT.SLIDES, `en çok ${slide.slides.toFixed(2)} m/s (${slide.f.name})`); check('burnu bastığı yerde kalır', drift.drift <= LIMIT.DRIFT, `en çok ${(drift.drift * 100).toFixed(1)} cm (${drift.f.name})`);
  check('basan ayak ters dönmez', flat.up > 0.4 && turned.ahead > 0, `en dik taban ${((Math.acos(Math.min(1, flat.up)) * 180) / Math.PI).toFixed(0)}° (${flat.f.name})`); check('hiçbir ayak çime gömülmez', deep.low >= -LIMIT.DEEP, `en alçak ${(deep.low * 100).toFixed(1)} cm (${deep.f.name})`);
  check('top ayrılırken öteki ayak çoğu zaman yerde', carried >= P.length * LIMIT.CARRIED, `${carried}/${P.length} itmede; kalanında iki ayak da havada`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
