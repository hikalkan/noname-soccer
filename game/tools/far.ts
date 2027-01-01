// node --experimental-transform-types tools/far.ts - how far the ball gets from the lens of the match camera, one and two people, many more matches than framing.mjs, and what the wide camera pays for it
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { damp, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, H = 810, VIEWS: [string, number, number][] = [['yakın 16:9', 0, 16 / 9], ['orta 16:9', 1, 16 / 9], ['geniş 16:9', 2, 16 / 9], ['geniş 21:9', 2, 21 / 9], ['geniş 4:3', 2, 4 / 3], ['geniş 3:4', 2, 3 / 4]];
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** somebody with a pad, as in localplay.ts */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, me: { team: Side; man: Pl }) {
    const { I, R } = this, p = me.man, b = s.ball, d = s.dir[me.team], gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - d * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30));
      else if (own && !p.idx) press(R.pick(['pass', 'lob', 'shoot'] as BtnName[]), R.int(4, 25)); else if (own && dg < 23) press('shoot', R.int(14, 40)); else if (own && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through', 'lob', 'change'] as BtnName[]), R.int(4, 24));
      else if (!own && b.owner && b.owner.team !== me.team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'tackle', 'slide'] as BtnName[]), R.int(3, 40)); else if (!own && R.chance(0.004)) press('change', 3);
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
interface Tally { n: number; lost: number; edge: number; min: number; px: number[]; dist: number; zoom: number; rate: number[]; acc: number[]; pan: number[]; h: number; off: number; men: number }
const g0 = globalThis as unknown as { window: unknown; __game: { S: Sim; ctl: { bot?: (I: Input) => void } } }; g0.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), at = (a: number[], k: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0;
const run = (title: string, games: number, seats: readonly Side[] | undefined, seed: number) => {
  const T: Tally[] = VIEWS.map(() => ({ n: 0, lost: 0, edge: 0, min: 99, px: [], dist: 0, zoom: 0, rate: [], acc: [], pan: [], h: 2166136261, off: 0, men: 0 })), log: string[] = [], drift: number[] = [];
  for (let g = 0; g < games; g++) {
    const ball = new Vector3(), was = new Vector3(), v = new Vector3(), make = ([, zoom, aspect]: (typeof VIEWS)[number]) => { const cam = new PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as never, { ball } as never); D.zoom = zoom; D.cut('play'); return { cam, D, past: [] as Vector3[], s: 0, bad: false }; }, eye = VIEWS.map(make), half = make(VIEWS[2]);
    const rnd = new Rng(900 + g); Math.random = () => rnd.next(); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: seed + g, human: true, style: STYLES[foe], seats }, [0.8, 0.8]), I = newInput(), G = (g0.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); if (!seats) (0, eval)(BOT);
    const hands = [1, 2].map((n) => new Hand((seed + g) * 7 + n)); S.setPhase('kickoff'); let phase = '', acc = 0, stop = 0, slow = 0, ts = 1, want = 1;
    const key = { k: '' as BtnName | '', t: 0, wait: 1, turn: 0, on: false }, restless = () => { // as in every second match of framing.mjs
      key.wait -= DT; if (S.ball.owner === S.ctrl && S.phase === 'play' && !key.k && key.wait < 0) { const r = rnd.next(); key.wait = 0.9 + rnd.next() * 1.4; if (r < 0.3) key.turn = 0.9; else { key.k = r < 0.6 ? 'through' : r < 0.85 ? 'lob' : 'pass'; key.t = key.k === 'lob' ? 0.2 + rnd.next() * 0.4 : 0.1; } }
      if ((key.turn -= DT) > 0) { I.mx = -I.mx; I.mz = -I.mz; } if (key.k) { const on = key.t > 0; Object.assign(I[key.k], { pressed: on && !key.on, released: !on, down: on, t: on ? 0.05 : 0 }); key.on = on; key.t -= DT; if (!on) key.k = ''; }
    };
    for (let t = 0; S.phase !== 'full' && t < 60 * 500; t++) {
      let cut = false; if (stop > 0) { stop -= DT; ts = 0.03; } else if (slow > 0) { slow -= DT; ts = damp(ts, want, 24, DT); } else ts = damp(ts, 1, 7, DT);
      for (acc += DT * ts; acc >= DT; acc -= DT) {
        was.copy(S.ball as never); if (seats) S.step(DT, S.people.all.map((c, i) => hands[i].step(S, c))); else { G.ctl.bot!(I); if (g % 2) restless(); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; }
        if (S.phase !== phase && (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set!.kind !== 'throwin'))) cut = true; phase = S.phase;
        for (const e of S.events) { const warp = (a: number, b = 0, c = 1) => { stop = Math.max(stop, a); if (b) { slow = b; want = c; } }; if (e.e === 'kick') { if (['shot', 'volley', 'bicycle', 'clear'].includes(e.kind)) for (const q of eye) q.D.kick(e.power * 0.35); if (e.hot) warp(0.11, 0.42, 0.32); else if (e.kind === 'chip') warp(0, 0.5, 0.5); } else if (e.e === 'beat') warp(0, 0.26, 0.42); else if (e.e === 'post') warp(0.07, 0.5, 0.4); else if (e.e === 'save') warp(0.05); } S.events.length = 0;
        if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); if (S.phase === 'half') { if (S.next === 'shootout') { t = 1e9; break; } S.nextHalf(); }
      }
      const b = S.ball, play = S.phase === 'play'; ball.copy(b as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, acc / DT);
      eye.forEach((q, i) => {
        const { cam, D } = q, a = T[i]; if (cut) { D.cut('play'); q.past = []; q.s = 0; } D.update(DT, S, t * DT, ts); if (play) for (const x of [D.P.x, D.P.y, D.P.z]) a.h = Math.imul(a.h ^ Math.round(x * 1e6), 16777619) >>> 0; if (!play) { q.past = []; q.s = 0; q.bad = false; return; }
        const e5 = cam.projectionMatrix.elements[5], far = ball.distanceTo(cam.position), px = (F.BALL * H * e5) / far; a.n++; a.px.push(px); a.min = Math.min(a.min, px); if (px < 10 / 2.1) a.lost++;
        v.copy(ball).project(cam); if (Math.max(Math.abs(v.x), Math.abs(v.y)) > 0.87) a.edge++; for (const { man } of S.people.all) { a.men++; v.set(man.x, 0.4, man.z).project(cam); if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.95) a.off++; }
        if (i === 2 && px < 4.85 && !q.bad && log.length < 60) { const f = D as unknown as { follow: { f: { x: number; z: number; dist: number; u(x: number, z: number): number; r(x: number, z: number): number }; up: { x: number }; mr: number; mu: number } }, { f: fr, up, mr, mu } = f.follow; log.push(`  ${g}:${t} px ${px.toFixed(2)} uzak ${far.toFixed(1)} top ${[ball.x, ball.y, ball.z].map((n) => n.toFixed(1))} hız ${[b.vx, b.vy, b.vz].map((n) => n.toFixed(0))} sahip ${b.owner?.id ?? '-'} bakış ${fr.x.toFixed(1)},${fr.z.toFixed(1)} u ${fr.u(ball.x, ball.z).toFixed(1)} r ${fr.r(ball.x, ball.z).toFixed(1)} dist ${fr.dist.toFixed(1)} up ${up.x.toFixed(1)} yaslan ${mr.toFixed(1)},${mu.toFixed(1)} adam ${S.people.all.map((c) => `${c.man.x.toFixed(0)},${c.man.z.toFixed(0)}`).join(' ')}`); } q.bad = px < 4.85;
        const dist = D.P.distanceTo(D.L), s = Math.log(e5 / dist); a.dist += dist; if (q.s) { a.zoom = Math.max(a.zoom, Math.abs(s - q.s) / DT); a.rate.push(Math.abs(s - q.s) / DT); } q.s = s;
        q.past.unshift(D.P.clone()); const [p0, p1, p2] = q.past; q.past.length = Math.min(2, q.past.length); if (p2) { a.acc.push(hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y, p0.z - 2 * p1.z + p2.z) / DT / DT); a.pan.push(p0.distanceTo(p1) / DT); }
      });
      if (cut) half.D.cut('play'); if (t % 2) { half.D.update(DT * 2, S, t * DT, ts); if (play) drift.push(half.D.L.distanceTo(eye[2].D.L)); }
    }
  }
  console.log(`\n${title}, ${games} maç`); T.forEach((a, i) => console.log(`  ${VIEWS[i][0].padEnd(11)} kare ${a.n}  <4.76px ${a.lost}  en az ${a.min.toFixed(2)}  ‰1 ${at(a.px, 0.001).toFixed(2)}  orta ${at(a.px, 0.5).toFixed(2)}  kenar ${a.edge}  adam dışarıda ‰${((1000 * a.off) / a.men).toFixed(1)}  uzaklık ${(a.dist / a.n).toFixed(2)}  yakınlaşma ${a.zoom.toFixed(2)} (‰999 ${at(a.rate, 0.999).toFixed(2)})  ivme ‰999 ${at(a.acc, 0.999).toFixed(0)} en çok ${at(a.acc, 1).toFixed(0)}  hız ‰500 ${at(a.pan, 0.5).toFixed(1)} ‰999 ${at(a.pan, 0.999).toFixed(1)}  iz ${a.h.toString(16)}`)); if (log.length) console.log(log.join('\n'));
  console.log(`  geniş 30 ve 60 kare/sn arası: ‰990 ${at(drift, 0.99).toFixed(2)} m, en çok ${at(drift, 1).toFixed(2)} m`); if (T.slice(2, 5).some((a) => a.min < 4.8 || a.edge)) { process.exitCode = 1; console.log('  HATA geniş kamerada top 4.8 pikselden küçük ya da resmin kenarında'); }
};
run('1 KİŞİ', 40, undefined, 640); run('KARŞILIKLI', 16, [0, 1], 300); run('AYNI TAKIM', 16, [0, 0], 500);
