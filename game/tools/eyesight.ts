// node --experimental-transform-types tools/eyesight.ts [matches] [another follow.ts] - does a person see the man he plays? When, where and for how long does he drop out of the picture, could he have been in it, and what does that cost in calm
// 1. whole matches with the slow motion of app.ts and the players of far.ts: one person, against each other, together, and together with one of them always on a run in front of the ball
// 2. the same way at 30, 60 and 144 pictures a second   3. the match does not feel the camera
// With the path of another follow.ts, say the one of the main tree, both cameras film the very same moments: other -> this one. Without it the mark ("iz") tells whether two runs have filmed the same matches.
// The exit code is 1 when the ball is not safe, the rates part or the match feels the camera.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, H = 810, N = +(process.argv[2] ?? 0) || 12, OTHER = process.argv[3], Before = OTHER ? (await import(pathToFileURL(resolve(OTHER)).href)).Follow : null;
type View = [name: string, zoom: number, aspect: number];
const VIEWS: View[] = [['yakın 16:9', 0, 16 / 9], ['orta 16:9', 1, 16 / 9], ['geniş 16:9', 2, 16 / 9], ['yakın 21:9', 0, 21 / 9], ['yakın 4:3', 0, 4 / 3], ['orta 3:4', 1, 3 / 4]];
/** what is going on around the man, and how far he is from the ball, m */
const WHEN = ['yeni seçildi', 'pas ona geliyor', 'arkadaşı sürüyor', 'rakip sürüyor', 'top boşta'], FAR = [8, 14, 20, 28, Infinity];
/** so near to the ball he is in the thick of it, m; so long after the change he is still new, and so long he may be out of the picture before it hurts, s */
const NEAR = 14, NEW = 0.5, BLINK = 0.4;

let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const at = (a: number[], k: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, pm = (x: number, n: number) => (1000 * x) / (n || 1), mix = (h: number, x: number) => Math.imul(h ^ Math.round(x * 1e6), 16777619);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

/** somebody with a pad, as in far.ts. `runs` = while his mate has the ball he goes in front of it to be played, instead of to the ball */
class Hand {
  I = newInput(); private R: Rng; private runs: boolean; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number, runs: boolean) { this.R = new Rng(seed); this.runs = runs; }
  private press(k: BtnName, n: number) { this.key = k; this.left = n; this.wait = n + 12; }
  step(s: Sim, me: { team: Side; man: Pl }) {
    const { I, R } = this, p = me.man, b = s.ball, d = s.dir[me.team], gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, dg = hypot(gx - p.x, p.z);
    let x = own || set ? gx - d * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z;
    if (this.runs && !own && b.owner?.team === me.team) { x = clamp(b.x + d * 13, -46, 46) - p.x; z = b.z + (b.z > 0 ? -9 : 9) - p.z; }
    const l = hypot(x, z) || 1; x /= l; z /= l; if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') this.press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30));
      else if (own && !p.idx) this.press(R.pick(['pass', 'lob', 'shoot'] as const), R.int(4, 25)); else if (own && dg < 23) this.press('shoot', R.int(14, 40));
      else if (own && R.chance(0.03)) this.press(R.pick(['pass', 'pass', 'through', 'lob', 'change'] as const), R.int(4, 24));
      else if (!own && b.owner && b.owner.team !== me.team && l < 5 && R.chance(0.08)) this.press(R.pick(['tackle', 'tackle', 'slide'] as const), R.int(3, 40)); else if (!own && R.chance(0.004)) this.press('change', 3);
    }
    const m = Math.max(1, hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}

const g0 = globalThis as unknown as { window: unknown; __game: { S: Sim; ctl: { bot?: (I: Input) => void } } }; g0.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
interface Play { title: string; seed: number; seats?: readonly Side[]; runs?: boolean }
/** A match, whoever plays it and the clock of app.ts. One person is the scripted player of bot.js, in every second match a restless one: through balls, long balls, sudden turns */
class Match {
  readonly S: Sim; ts = 1; private I = newInput(); private bot: ((I: Input) => void) | null = null; private hands: Hand[]; private rnd: Rng; private restless: boolean; private key = { k: '' as BtnName | '', t: 0, wait: 1, turn: 0, on: false };
  private stop = 0; private slow = 0; private want = 1; private phase = '';
  constructor(g: number, { seed, seats, runs = false }: Play) {
    const foe = 1 + (g % 4), rnd = (this.rnd = new Rng(900 + g)); Math.random = () => rnd.next(); this.restless = g % 2 > 0; this.hands = [1, 2].map((n) => new Hand((seed + g) * 7 + n, runs && n === 2));
    this.S = new Sim({ half: 80, difficulty: 0.76, seed: seed + g, human: true, style: STYLES[foe], seats }, [0.8, 0.8]);
    if (!seats) { g0.__game = { S: this.S, ctl: {} }; (0, eval)(BOT); this.bot = g0.__game.ctl.bot!; } this.S.setPhase('kickoff');
  }
  /** seconds of the match that go by in the next picture */
  tick() { if (this.stop > 0) { this.stop -= DT; this.ts = 0.03; } else if (this.slow > 0) { this.slow -= DT; this.ts = damp(this.ts, this.want, 24, DT); } else this.ts = damp(this.ts, 1, 7, DT); return DT * this.ts; }
  private warp(stop: number, slow = 0, want = 1) { this.stop = Math.max(this.stop, stop); if (slow) { this.slow = slow; this.want = want; } }
  private whim() {
    const { key, I, S, rnd } = this; key.wait -= DT; if (S.ball.owner === S.ctrl && S.phase === 'play' && !key.k && key.wait < 0) { const r = rnd.next(); key.wait = 0.9 + rnd.next() * 1.4; if (r < 0.3) key.turn = 0.9; else { key.k = r < 0.6 ? 'through' : r < 0.85 ? 'lob' : 'pass'; key.t = key.k === 'lob' ? 0.2 + rnd.next() * 0.4 : 0.1; } }
    if ((key.turn -= DT) > 0) { I.mx = -I.mx; I.mz = -I.mz; } if (key.k) { const on = key.t > 0; Object.assign(I[key.k], { pressed: on && !key.on, released: !on, down: on, t: on ? 0.05 : 0 }); key.on = on; key.t -= DT; if (!on) key.k = ''; }
  }
  /** One step. live = it goes on, cut = the picture begins anew here, punch = how hard a shot was struck */
  step() {
    const { S, I } = this; let punch = 0;
    if (this.bot) { this.bot(I); if (this.restless) this.whim(); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; } else S.step(DT, S.people.all.map((c, i) => this.hands[i].step(S, c)));
    const cut = S.phase !== this.phase && (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set!.kind !== 'throwin')); this.phase = S.phase;
    for (const e of S.events) {
      if (e.e === 'kick') { if (['shot', 'volley', 'bicycle', 'clear'].includes(e.kind)) punch = e.power * 0.35; if (e.hot) this.warp(0.11, 0.42, 0.32); else if (e.kind === 'chip') this.warp(0, 0.5, 0.5); }
      else if (e.e === 'beat') this.warp(0, 0.26, 0.42); else if (e.e === 'post') this.warp(0.07, 0.5, 0.4); else if (e.e === 'save') this.warp(0.05);
    }
    S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0);
    const last = S.phase === 'half' && S.next === 'shootout'; if (S.phase === 'half' && !last) S.nextHalf(); return { live: !last && S.phase !== 'full', cut, punch };
  }
}

/** the match camera on a screen of its own; before = with the other way of following */
const make = ([, zoom, aspect]: View, ball: Vector3, before = false) => {
  const cam = new PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as never, { ball } as never); D.zoom = zoom; D.cut('play'); if (before) Object.assign(D, { follow: new Before() }); return { cam, D };
};
const v = new Vector3(), b = new Vector3(), dir = new Vector3(), v2 = new Vector3();
/** is it in the picture? v = where */
const see = (cam: PerspectiveCamera, x: number, y: number, z: number) => { v.set(x, y, z).project(cam); return v.z < 1 && Math.abs(v.x) <= 0.98 && Math.abs(v.y) <= 0.95; };
const safe = (cam: PerspectiveCamera, ball: Vector3) => Math.max(Math.abs(v2.copy(ball).project(cam).x), Math.abs(v2.y)) <= 0.87;
/** Would ball and man both fit into a picture as wide as this one, if only the lens stood elsewhere? In the space of the lens, Y up, D ahead: it may go u metres into the depth, and sideways as far as it likes */
const fits = (cam: PerspectiveCamera, man: Pl, ball: Vector3) => {
  const e = cam.projectionMatrix.elements, se = -cam.getWorldDirection(dir).y, ce = Math.sqrt(1 - se * se), m = v2.set(man.x, 0.4, man.z).applyMatrix4(cam.matrixWorldInverse); b.copy(ball).applyMatrix4(cam.matrixWorldInverse);
  for (let u = -14; u <= 6; u++) { const D = -m.z - u * ce, E = -b.z - u * ce; if (D > 1 && E > 1 && Math.abs(m.y - u * se) * e[5] < 0.95 * D && Math.abs(b.y - u * se) * e[5] < 0.84 * E && Math.abs(m.x - b.x) * e[0] < 0.95 * D + 0.84 * E) return true; }
  return false;
};
const force = ([a, c, d]: Vector3[]) => hypot(a.x - 2 * c.x + d.x, a.y - 2 * c.y + d.y, a.z - 2 * c.z + d.z);

// ------------------------------------------------------------------ 1. whole matches
/** what one camera has shown in one view. w = pictures by WHEN and FAR: all, without him, and of those the ones he would have fitted into */
const tally = () => ({ n: 0, men: 0, out: 0, near: 0, nearN: 0, fits: 0, low: 0, long: 0, spells: [] as number[], w: WHEN.map(() => FAR.map(() => [0, 0, 0])), edge: 0, px: 99, dist: 0, own: 0, ahead: 0, shot: 0, mouth: 0, waste: 0, swing: 0, pump: 0, zoom: [] as number[], force: [] as number[], pan: [] as number[] });
type Tally = ReturnType<typeof tally>;
const ROWS: [string, number, (a: Tally) => number][] = [
  ['adam dışarıda, ‰', 1, (a) => pm(a.out, a.men)], [`  topa ${NEAR} m'den yakınken, ‰`, 1, (a) => pm(a.near, a.nearN)], ['  topla birlikte sığardı, ‰', 1, (a) => pm(a.fits, a.men)], ['  yalnız alttan, ‰', 1, (a) => pm(a.low, a.men)], [`  ${BLINK} sn'den uzun süren, ‰`, 1, (a) => pm(a.long, a.men)], ['  en uzun %5, sn', 2, (a) => at(a.spells, 0.95)],
  ['top kenarda, kare', 0, (a) => a.edge], ['top en az, px', 2, (a) => a.px], ['uzaklık, m', 2, (a) => a.dist / a.n], ['topu sürenin önü, m', 2, (a) => a.ahead / a.own], ['şutta bütün kale, ‰', 0, (a) => pm(a.mouth, a.shot)],
  ['boşa gidip gelme, m/dk', 1, (a) => (3600 * a.waste) / a.n], ['top dönmeden dönen kamera, 1/dk', 1, (a) => (3600 * a.swing) / a.n], ['yakınlaşıp uzaklaşma, 1/dk', 1, (a) => (3600 * a.pump) / a.n], ['yakınlaşma hızı ‰999, 1/sn', 2, (a) => at(a.zoom, 0.999)], ['ivme ‰999, m/sn²', 0, (a) => at(a.force, 0.999)], ['hız ‰999, m/sn', 1, (a) => at(a.pan, 0.999)],
];
/** one camera at work: its last places, how long each man has been out of the picture, which way it goes and zooms */
const eyeOf = (view: View, a: Tally, ball: Vector3, before: boolean) => ({ a, ...make(view, ball, before), P: [] as Vector3[], L: [] as Vector3[], gone: [0, 0], s: 0, dir: 0, dirT: 0, zdir: 0, top: 0 });
type Eye = ReturnType<typeof eyeOf>;
/** ball, goal and calm of one picture. t = its number, turnT = seconds since the ball has turned round */
function calm(q: Eye, S: Sim, ball: Vector3, t: number, turnT: number) {
  const { a, cam, D, P, L } = q, B = S.ball, e5 = cam.projectionMatrix.elements[5]; a.n++; if (!safe(cam, ball)) a.edge++; a.px = Math.min(a.px, (F.BALL * H * e5) / ball.distanceTo(cam.position));
  if (B.owner) { see(cam, ball.x, ball.y, ball.z); a.own++; a.ahead += ((1 - S.dir[B.owner.team] * v.x) * -b.copy(ball).applyMatrix4(cam.matrixWorldInverse).z * cam.aspect) / e5; }
  if (B.shot) { const X = S.goalX(B.shot.by.team); if (Math.abs(X - ball.x) < 32) { a.shot++; if (see(cam, X, 0.1, -F.GW) && see(cam, X, 0.1, F.GW) && see(cam, X, F.GH, 0)) a.mouth++; } }
  const r = D.P.distanceTo(D.L), s = Math.log(e5 / r), far = Math.log(r); a.dist += r; if (q.s) a.zoom.push(Math.abs(s - q.s) / DT); q.s = s;
  if (!q.zdir) { q.zdir = 1; q.top = far; } else if ((far - q.top) * q.zdir > 0) q.top = far; else if (Math.abs(far - q.top) > 0.04) { a.pump++; q.zdir = -q.zdir; q.top = far; }
  P.unshift(D.P.clone()); P.length = Math.min(3, P.length); if (P.length > 2) { a.force.push(force(P) / DT / DT); a.pan.push(P[0].distanceTo(P[1]) / DT); }
  L.unshift(D.L.clone()); L.length = Math.min(61, L.length); if (L.length > 60 && t % 60 === 0) { for (let j = 0; j < 60; j++) a.waste += hypot(L[j].x - L[j + 1].x, L[j].z - L[j + 1].z); a.waste -= hypot(L[0].x - L[60].x, L[0].z - L[60].z); }
  if (L.length > 1) { const u = (L[0].x - L[1].x) / DT, d = Math.sign(u); if (Math.abs(u) > 1) { if (q.dir && d !== q.dir && t - q.dirT < 45 && turnT > 0.8) a.swing++; q.dir = d; q.dirT = t; } }
}
function film(play: Play, games: number) {
  const T = VIEWS.map(() => [tally(), tally()]); let mark = 17;
  for (let g = 0; g < games; g++) {
    const ball = new Vector3(), was = new Vector3(), eyes = VIEWS.flatMap((view, i) => T[i].flatMap((a, now) => (now || Before ? [eyeOf(view, a, ball, !now)] : []))), M = new Match(g, play), S = M.S, B = S.ball, men = S.people.all.map((c) => ({ man: c.man, t: 9 })); let acc = 0, live = true, vx = 0, turnT = 9;
    for (let t = 0; live && t < 60 * 500; t++) {
      let cut = false, punch = 0; for (acc += M.tick(); live && acc >= DT; acc -= DT) { was.copy(B as never); const q = M.step(); live = q.live; cut ||= q.cut; punch = Math.max(punch, q.punch); }
      ball.copy(B as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, acc / DT); for (const x of [ball.x, ball.y, ball.z]) mark = mix(mark, x);
      if (Math.abs(B.vx) > 3) { if (B.vx * vx < 0) turnT = 0; vx = B.vx; } turnT += DT; S.people.all.forEach(({ man }, i) => { const q = men[i]; q.t += DT; if (q.man !== man) { q.man = man; q.t = 0; } });
      for (const q of eyes) {
        const { a, cam, D } = q; if (cut) D.cut('play'); if (punch) D.kick(punch); D.update(DT, S, t * DT, M.ts); if (cut || S.phase !== 'play') { q.P.length = q.L.length = q.s = q.dir = q.zdir = 0; q.gone.fill(0); } if (S.phase !== 'play') continue;
        S.people.all.forEach(({ man, team }, i) => {
          const o = B.owner, far = hypot(man.x - ball.x, man.z - ball.z), when = men[i].t < NEW ? 0 : B.target === man ? 1 : !o ? 4 : o.team === team ? 2 : 3, w = a.w[when][FAR.findIndex((f) => far < f)]; a.men++; w[0]++; if (far < NEAR) a.nearN++;
          if (see(cam, man.x, 0.4, man.z)) { if (q.gone[i]) a.spells.push(q.gone[i]); q.gone[i] = 0; return; }
          q.gone[i] += DT; a.out++; w[1]++; if (Math.abs(v.x) <= 0.98 && v.y < 0) a.low++; if (far < NEAR) a.near++; if (q.gone[i] > BLINK) a.long++; if (fits(cam, man, ball)) { a.fits++; w[2]++; }
        });
        calm(q, S, ball, t, turnT);
      }
    }
  }
  console.log(`\n1. ${play.title}  ${games} maç, ${T[0][1].n} kare, iz ${(mark >>> 0).toString(16)}\n${''.padEnd(34)}${VIEWS.map(([n]) => n.padStart(17)).join('')}`);
  for (const [name, digits, f] of ROWS) console.log(name.padEnd(34) + T.map(([o, a]) => `${Before ? `${f(o).toFixed(digits)} -> ` : ''}${f(a).toFixed(digits)}`.padStart(17)).join(''));
  const { w, men } = T[0][1]; console.log(`  ${VIEWS[0][0]}, nerede kayboluyor: bütün karelerin ‰'si (o durumdakilerin ‰'si)\n${'  topa uzaklık'.padEnd(22)}${FAR.map((f, i) => (f < 99 ? `<${f} m` : `>${FAR[i - 1]} m`).padStart(14)).join('')}`);
  w.forEach((row, i) => console.log(`  ${WHEN[i]}`.padEnd(22) + row.map(([n, out]) => `${pm(out, men).toFixed(1)} (${pm(out, n).toFixed(0)})`.padStart(14)).join('')));
  check('top her karede güvenli yerde ve görülecek boyda', T.every(([, a]) => a.n > 0 && a.edge === 0 && a.px >= 4.8), `en az ${Math.min(...T.map(([, a]) => a.px)).toFixed(2)} px`);
}
const FEW = Math.ceil(N / 2), ALONE: Play = { title: 'TEK KİŞİ', seed: 640 }, RUNS: Play = { title: 'YARDIM KOŞUSU', seed: 500, seats: [0, 0], runs: true }; film(ALONE, N); film({ title: 'KARŞILIKLI', seed: 300, seats: [0, 1] }, FEW); film({ title: 'AYNI TAKIM', seed: 500, seats: [0, 0] }, FEW); film(RUNS, FEW);

// ------------------------------------------------------------------ 2. pictures a second. One clock ticks 720 times a second: 12 of them are a step of the match, and all three screens show the same moment every thirtieth of a second
console.log('\n2. SANİYEDE 30, 60 VE 144 KARE');
for (const view of [VIEWS[0], VIEWS[2], VIEWS[4], VIEWS[5]]) {
  const FPS = [30, 60, 144], off: number[][] = FPS.map(() => []), hard: number[][] = FPS.map(() => []), out = FPS.map(() => [0, 0]); let edge = 0;
  for (const play of [ALONE, RUNS]) for (let g = 0; g < Math.min(3, N); g++) {
    const ball = new Vector3(), was = new Vector3(), eyes = FPS.map(() => ({ ...make(view, ball), cut: true, P: [] as Vector3[] })), M = new Match(g, play), S = M.S;
    for (let k = 1, live = true; live && k < 720 * 400; k++) {
      if (k % 12 === 0) { was.copy(S.ball as never); const q = M.step(); live = q.live; if (q.cut) for (const e of eyes) e.cut = true; } ball.copy(S.ball as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, (k % 12) / 12); const open = S.phase === 'play';
      eyes.forEach((q, i) => {
        const dt = 1 / FPS[i]; if (k % (720 / FPS[i])) return; if (q.cut || !open) q.P.length = 0; if (q.cut) { q.cut = false; q.D.cut('play'); } q.D.update(dt, S, k / 720); if (!open) return; if (!safe(q.cam, ball)) edge++;
        for (const { man } of S.people.all) { out[i][0]++; if (!see(q.cam, man.x, 0.4, man.z)) out[i][1]++; } q.P.unshift(q.D.P.clone()); q.P.length = Math.min(3, q.P.length); if (q.P.length > 2) hard[i].push(force(q.P) / dt / dt);
      });
      if (open && k % 120 === 0) eyes.forEach((q, i) => off[i].push(q.D.L.distanceTo(eyes[1].D.L)));
    }
  }
  const part = [0, 2].map((i) => [at(off[i], 0.99), at(off[i], 1)]), F99 = hard.map((a) => at(a, 0.99));
  check(`${view[0]}: aynı yol, top içeride, titremez`, edge === 0 && part.every(([a, z]) => a < 0.6 && z < 1.5) && F99[2] < F99[1] * 1.25, `60'tan ayrılık ‰990/en çok: 30'da ${part[0].map((x) => x.toFixed(2)).join('/')} m, 144'te ${part[1].map((x) => x.toFixed(2)).join('/')} m; adam dışarıda ‰ ${out.map(([n, x]) => pm(x, n).toFixed(1)).join(', ')}; ivme ‰990 ${F99.map((x) => x.toFixed(0)).join(', ')}`);
}

// ------------------------------------------------------------------ 3. the match does not feel it
console.log('\n3. MAÇ');
for (const play of [ALONE, RUNS]) {
  let spent = 0, n = 0; const run = (lens: boolean) => { const ball = new Vector3(), eye = lens ? make(VIEWS[0], ball) : null /* before the match: three.js draws the id of a camera from Math.random, and so does bot.js */, M = new Match(1, play), S = M.S; let h = 17; for (let i = 0; i < 60 * 400 && M.step().live; i++) { ball.copy(S.ball as never); if (eye) { const t = performance.now(); eye.D.update(DT, S, i * DT); spent += performance.now() - t; n++; } for (const x of [ball.x, ball.y, ball.z, S.rng.s, ...S.people.all.flatMap(({ man }) => [man.x, man.z])]) h = mix(h, x); } return h >>> 0; };
  const a = run(false), c = run(true); check(`${play.title}: kamerayla ve kamerasız aynı maç`, a === c, `${a.toString(16)}, ${c.toString(16)}; kamera karede ${((1000 * spent) / n).toFixed(0)} µs`);
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
