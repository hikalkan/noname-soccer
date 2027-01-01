// node --experimental-transform-types tools/lens.ts [matches] - whom and what the match camera shows in open play: ball, the man a pass goes to, goal and keeper while a shot flies and when it comes back out, and what that costs in calm
// 1. whole matches with the slow motion of app.ts: one person, against each other, together. Every single picture is taken twice, by the camera of the game and by the one before it, lensBase.ts: so the comparison stays true whatever becomes of the match itself
// 2. the same way at 30, 60 and 144 pictures a second   3. the match does not feel the cameras
// With a number of matches of its own there are too few moments to judge by: what is worse than before is only pointed out ("bak"), and only the limits that need no BEFORE count. The exit code is 1 when one is broken.
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { damp, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { Follow as Before } from './lensBase.ts';

const T0 = Date.now(), DT = 1 / 60, ASKED = +(process.argv[2] ?? 0), VIEWS: [string, number, number][] = [['yakın 16:9', 0, 16 / 9], ['orta 16:9', 1, 16 / 9], ['geniş 16:9', 2, 16 / 9], ['orta 4:3', 1, 4 / 3]];
/** what is measured: name, digits, and how much worse or better than BEFORE it has to be (v = now, o = before, i = view) */
const ROWS: Record<string, [string, number, (v: number, o: number, i: number) => boolean]> = {
  to: ['pasın gittiği adamımız resmin dışında, ‰', 1, (v, o, i) => v <= (i === 2 ? o + 0.2 : o * 0.95)],
  low: ['  bunun yakın taç tarafında, resmin altında kalanı, ‰', 1, (v, o, i) => v <= (i === 2 ? o : o * 0.92)], /* the rest is the way the lens has to go: quicker would only be with a harder start, see force */
  lead: ['vuruşta dışarıdaysa top gelmeden kaç sn önce görünür, orta', 2, (v, o) => v >= o - 0.02],
  me: ['oynadığımız adam resmin dışında, ‰', 1, (v, o) => v <= o + 0.4],
  keeper: ['şut uçarken kaleci resimde, ‰', 0, (v, o) => v >= o],
  mouth: ['şut uçarken bütün kale resimde, ‰', 0, (v, o) => v >= o],
  back: ['direkten, eldivenden, bacaktan dönerken bütün kale resimde, ‰', 0, (v, o) => v >= o],
  dist: ['ortalama uzaklık, m', 2, (v, o) => Math.abs(v / o - 1) < 0.005],
  ahead: ['topu sürenin önünde görünen saha, m', 2, (v, o) => v >= o * 0.995],
  waste: ['bir saniye içinde gidip geri gelinen yol, dakikada m', 1, (v, o) => v <= o * 1.05],
  swing: ['top dönmeden geri dönen kamera, dakikada', 1, (v, o) => v <= o + 0.4],
  force: ['kameranın ivmesi, binde birlik uç, m/sn²', 0, (v, o) => v <= o * 1.03],
  pan: ['kameranın hızı, binde birlik uç, m/sn', 1, (v, o) => v <= o * 1.05],
};
/** what one camera has shown in one view, added up over all matches */
const tally = () => ({ n: 0, men: 0, me: 0, to: 0, low: 0, late: [] as number[], shot: 0, keeper: 0, mouth: 0, loose: 0, back: 0, waste: 0, swing: 0, force: [] as number[], pan: [] as number[], dist: 0, own: 0, ahead: 0, edge: 0 });
const measure = (a: ReturnType<typeof tally>) => {
  const pm = (x: number, n: number) => (1000 * x) / (n || 1), M: Record<string, number> = { to: pm(a.to, a.n), low: pm(a.low, a.n), lead: at(a.late, 0.5), me: pm(a.me, a.men), keeper: pm(a.keeper, a.shot), mouth: pm(a.mouth, a.shot), back: pm(a.back, a.loose), dist: a.dist / a.n, ahead: a.ahead / a.own, waste: (3600 * a.waste) / a.n, swing: (3600 * a.swing) / a.n, force: at(a.force, 0.999), pan: at(a.pan, 0.999) };
  for (const k in M) M[k] = +M[k].toFixed(ROWS[k][1]); return M;
};

const g0 = globalThis as unknown as { window: unknown; __game: { S: Sim; ctl: { bot?: (I: Input) => void } } }; g0.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
const broken: string[] = [], check = (name: string, ok: boolean, info = '') => { if (!ok) broken.push(name); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info && `  (${info})`}`); }, at = (a: number[], k: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** the match camera on a screen of its own; before = with the old way of following. All the rest of the Director is the same for both */
const make = (zoom: number, aspect: number, ball: Vector3, before = false) => {
  const cam = new PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as never, { ball } as never); D.zoom = zoom; D.cut('play');
  if (before) { if (!('follow' in D)) throw new Error('Director.follow yok: lens.ts eski kamerayı takamıyor, karşılaştırma boşa çıkar'); Object.assign(D, { follow: new Before() }); } return { cam, D };
};

/** somebody with a pad, as in far.ts */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  private press(k: BtnName, n: number) { this.key = k; this.left = n; this.wait = n + 12; }
  step(s: Sim, me: { team: Side; man: Pl }) {
    const { I, R } = this, p = me.man, b = s.ball, gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, dg = hypot(gx - p.x, p.z), foe = b.owner && b.owner.team !== me.team;
    let x = own || set ? gx - s.dir[me.team] * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z; const l = hypot(x, z) || 1; x /= l; z /= l;
    if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') this.press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30)); else if (own && dg < 23) this.press('shoot', R.int(14, 40));
      else if (own && R.chance(0.03)) this.press(R.pick(['pass', 'pass', 'through', 'lob'] as const), R.int(4, 24)); else if (foe && l < 5 && R.chance(0.08)) this.press(R.pick(['tackle', 'slide'] as const), R.int(3, 40));
    }
    const m = Math.max(1, hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
/** a match and whoever plays it. One person is the scripted player of bot.js, in every second match a restless one as in framing.mjs: through balls, long balls, sudden turns */
class Match {
  readonly S: Sim; private I = newInput(); private bot: ((I: Input) => void) | null = null; private hands: Hand[]; private rnd: Rng; private key = { k: '' as BtnName | '', t: 0, wait: 1, turn: 0, on: false }; private restless: boolean;
  constructor(g: number, seed: number, seats?: readonly Side[]) {
    const foe = 1 + (g % 4), rnd = (this.rnd = new Rng(900 + g)); Math.random = () => rnd.next(); this.restless = g % 2 > 0; this.hands = [1, 2].map((n) => new Hand((seed + g) * 7 + n));
    this.S = new Sim({ half: 80, difficulty: 0.76, seed: seed + g, human: true, style: STYLES[foe], seats }, [0.8, 0.8]); if (!seats) { g0.__game = { S: this.S, ctl: {} }; (0, eval)(BOT); this.bot = g0.__game.ctl.bot!; } this.S.setPhase('kickoff');
  }
  private whim() {
    const { key, I, S, rnd } = this; key.wait -= DT; if (S.ball.owner === S.ctrl && S.phase === 'play' && !key.k && key.wait < 0) { const r = rnd.next(); key.wait = 0.9 + rnd.next() * 1.4; if (r < 0.3) key.turn = 0.9; else { key.k = r < 0.6 ? 'through' : r < 0.85 ? 'lob' : 'pass'; key.t = key.k === 'lob' ? 0.2 + rnd.next() * 0.4 : 0.1; } }
    if ((key.turn -= DT) > 0) { I.mx = -I.mx; I.mz = -I.mz; } if (key.k) { const on = key.t > 0; Object.assign(I[key.k], { pressed: on && !key.on, released: !on, down: on, t: on ? 0.05 : 0 }); key.on = on; key.t -= DT; if (!on) key.k = ''; }
  }
  /** one step; false = it is over */
  step() {
    const { S, I } = this; if (this.bot) { this.bot(I); if (this.restless) this.whim(); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; } else S.step(DT, S.people.all.map((c, i) => this.hands[i].step(S, c)));
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); if (S.phase === 'half') { if (S.next === 'shootout') return false; S.nextHalf(); } return S.phase !== 'full';
  }
}
/** does the picture begin anew here? */
class Cuts { private phase = ''; now(S: Sim) { const c = S.phase !== this.phase && (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set!.kind !== 'throwin')); this.phase = S.phase; return c; } }

// ------------------------------------------------------------------ 1. whole matches
function matches(title: string, games: number, seed: number, seats?: readonly Side[]) {
  /** view by view: before, now */ const T = VIEWS.map(() => [tally(), tally()]); let passes = 0;
  for (let g = 0; g < games; g++) {
    const ball = new Vector3(), was = new Vector3(), v = new Vector3(), eye = VIEWS.flatMap(([, zoom, aspect], i) => T[i].map((a, now) => ({ a, ...make(zoom, aspect, ball, !now), L: [] as Vector3[], P: [] as Vector3[], dir: 0, dirT: 0, /** when the man of this pass came into the picture, -1 = not yet, 0 = he was in it */ seen: 0 }))), M = new Match(g, seed, seats), S = M.S, cuts = new Cuts();
    /** a pass of ours on its way, and the end of the ground a ball has come back from */ let pass: { p: Pl; t: number } | null = null, end = 0, since = 9, live = true, acc = 0, stop = 0, slow = 0, ts = 1, want = 1, vx = 0, turnT = 9;
    const warp = (a: number, b = 0, c = 1) => { stop = Math.max(stop, a); if (b) { slow = b; want = c; } }, back = () => { since = 0; end = Math.sign(S.ball.x); };
    for (let t = 0; live && t < 60 * 500; t++) {
      let cut = false, struck = false, over = false; if (stop > 0) { stop -= DT; ts = 0.03; } else if (slow > 0) { slow -= DT; ts = damp(ts, want, 24, DT); } else ts = damp(ts, 1, 7, DT);
      for (acc += DT * ts; live && acc >= DT; acc -= DT) {
        was.copy(S.ball as never); live = M.step(); cut = cuts.now(S) || cut; since += DT; if (pass) pass.t += DT;
        for (const e of S.events) { // what app.ts does to the clock
          if (e.e === 'kick') { const to = S.ball.target; if (to && S.people.who(to)) { pass = { p: to, t: 0 }; struck = true; passes++; } if (e.hot) warp(0.11, 0.42, 0.32); else if (e.kind === 'chip') warp(0, 0.5, 0.5); }
          else if (e.e === 'beat') warp(0, 0.26, 0.42); else if (e.e === 'post') { warp(0.07, 0.5, 0.4); back(); } else if (e.e === 'save') { warp(0.05); if (!e.caught) back(); } else if (e.e === 'block' && Math.abs(S.ball.x) > 26) back();
        } S.events.length = 0;
        if (pass && (S.ball.target !== pass.p || S.phase !== 'play')) { over = true; if (S.ball.owner !== pass.p) pass = null; }
      }
      const b = S.ball, play = S.phase === 'play'; ball.copy(b as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, acc / DT); if (Math.abs(b.vx) > 3) { if (b.vx * vx < 0) turnT = 0; vx = b.vx; } turnT += DT;
      eye.forEach((q) => {
        const { a, cam, D, L, P } = q; if (cut) D.cut('play'); D.update(DT, S, t * DT, ts); if (cut || !play) { L.length = P.length = q.dir = 0; } if (!play) return; a.n++;
        const see = (x: number, y: number, z: number) => { v.set(x, y, z).project(cam); return v.z < 1 && Math.abs(v.x) <= 0.98 && Math.abs(v.y) <= 0.95; }, whole = (X: number) => see(X, 0.1, -F.GW) && see(X, 0.1, F.GW) && see(X, F.GH, 0), near = (k: Pl) => see(k.x, 0.9, k.z);
        // whom we play, and the one the pass goes to
        for (const { man } of S.people.all) { a.men++; if (see(man.x, 0.4, man.z)) continue; a.me++; if (b.target === man) { a.to++; if (Math.abs(v.x) <= 0.98 && v.y < 0) a.low++; } }
        if (pass) { const on = see(pass.p.x, 0.4, pass.p.z); if (struck) q.seen = on ? 0 : -1; else if (on && q.seen < 0) q.seen = pass.t; if (over && q.seen) a.late.push(q.seen < 0 ? 0 : pass.t - q.seen); }
        // the shot, and the ball that comes back
        if (b.shot) { const X = S.goalX(b.shot.by.team); if (Math.abs(X - ball.x) < 32) { a.shot++; if (near(S.gk(1 - b.shot.by.team))) a.keeper++; if (whole(X)) a.mouth++; } } if (since < 1.5 && hypot(end * F.HX - ball.x, ball.z) < 22) { a.loose++; if (whole(end * F.HX)) a.back++; }
        // ball, distance, calm
        see(ball.x, ball.y, ball.z); if (!(Math.max(Math.abs(v.x), Math.abs(v.y)) <= 0.87)) a.edge++; if (b.owner) { a.own++; a.ahead += ((1 - S.dir[b.owner.team] * v.x) * -v.copy(ball).applyMatrix4(cam.matrixWorldInverse).z * cam.aspect) / cam.projectionMatrix.elements[5]; } a.dist += D.P.distanceTo(D.L);
        P.unshift(D.P.clone()); P.length = Math.min(3, P.length); const [p0, p1, p2] = P; if (p2) { a.force.push(hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y, p0.z - 2 * p1.z + p2.z) / DT / DT); a.pan.push(p0.distanceTo(p1) / DT); }
        L.unshift(D.L.clone()); L.length = Math.min(61, L.length); if (L.length === 61 && t % 60 === 0) { for (let j = 0; j < 60; j++) a.waste += hypot(L[j].x - L[j + 1].x, L[j].z - L[j + 1].z); a.waste -= hypot(L[0].x - L[60].x, L[0].z - L[60].z); }
        if (L.length > 1) { const u = (L[0].x - L[1].x) / DT, d = Math.sign(u); if (Math.abs(u) > 1) { if (q.dir && d !== q.dir && t - q.dirT < 45 && turnT > 0.8) a.swing++; q.dir = d; q.dirT = t; } }
      });
      if (over) pass = null;
    }
  }
  const M = T.map((c) => c.map(measure)), now = T.map(([, a]) => a); console.log(`\n1. ${title}  ${games} maç, ${now[0].n} kare, ${passes} pas, ${now[0].shot} kare şut, aynı karelerde önce -> şimdi, ! = sınırın dışında\n${''.padEnd(68)}${VIEWS.map(([n]) => n.padStart(18)).join('')}`);
  for (const [k, [name, , fine]] of Object.entries(ROWS)) {
    const off = M.map(([o, v], i) => !fine(v[k], o[k], i)), out = VIEWS.filter((_, i) => off[i]).map(([n]) => n), ok = !out.length; if (!ok && !ASKED) broken.push(`${title}: ${name.trim()} [${out.join(', ')}]`);
    console.log(`  ${ok ? 'ok  ' : ASKED ? 'bak ' : 'HATA'} ${name}`.padEnd(68) + M.map(([o, v], i) => `${o[k]} -> ${v[k]}${off[i] ? '!' : ' '}`.padStart(18)).join(''));
  }
  check('top her karede resmin güvenli yerinde', now.every((a) => a.edge === 0 && a.n > 0), now.map((a) => a.edge).join(', '));
}
const N = ASKED || 12, FEW = Math.ceil(N / 3); matches('TEK KİŞİ', N, 640); matches('KARŞILIKLI', FEW, 300, [0, 1]); matches('AYNI TAKIM', FEW, 500, [0, 0]);

// ------------------------------------------------------------------ 2. pictures a second. One clock ticks 720 times a second: 12 of them are a step of the match, and all three screens show the same moment every sixth of a second
console.log('\n2. SANİYEDE 30, 60 VE 144 KARE');
{
  const FPS = [30, 60, 144], off: number[][] = FPS.map(() => []), force: number[][] = FPS.map(() => []); let edge = 0, n = 0;
  for (let g = 0; g < Math.min(4, N); g++) {
    const ball = new Vector3(), was = new Vector3(), v = new Vector3(), eye = FPS.map(() => ({ ...make(1, 16 / 9, ball), cut: true, P: [] as Vector3[] })), M = new Match(g, 640), S = M.S, cuts = new Cuts();
    for (let k = 1, live = true; live && k < 720 * 400; k++) {
      if (k % 12 === 0) { was.copy(S.ball as never); live = M.step(); S.events.length = 0; if (cuts.now(S)) for (const q of eye) q.cut = true; } ball.copy(S.ball as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, (k % 12) / 12); const play = S.phase === 'play';
      eye.forEach((q, i) => {
        const dt = 1 / FPS[i]; if (k % (720 / FPS[i])) return; if (q.cut || !play) q.P.length = 0; if (q.cut) { q.cut = false; q.D.cut('play'); } q.D.update(dt, S, k / 720); if (!play) return; n++; v.copy(ball).project(q.cam); if (!(Math.max(Math.abs(v.x), Math.abs(v.y)) <= 0.87)) edge++;
        q.P.unshift(q.D.P.clone()); q.P.length = Math.min(3, q.P.length); const [a, b, c] = q.P; if (c) force[i].push(hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y, a.z - 2 * b.z + c.z) / dt / dt);
      });
      if (play && k % 120 === 0) eye.forEach((q, i) => off[i].push(q.D.L.distanceTo(eye[1].D.L)));
    }
  }
  for (const i of [0, 2]) check(`${FPS[i]} kare 60 kareyle aynı yolu izler`, at(off[i], 0.99) < 0.6 && at(off[i], 1) < 1.5, `%99'u ${at(off[i], 0.99).toFixed(2)} m içinde, en çok ${at(off[i], 1).toFixed(2)} m`); check('top hiçbirinde kenara gelmez', edge === 0 && n > 0, `${edge}/${n}`);
  check('144 karede titremez: ivme 60 karedekinden çok değil', at(force[2], 0.99) < at(force[1], 0.99) * 1.25, FPS.map((f, i) => `${f}: %99 ${at(force[i], 0.99).toFixed(0)}`).join(', ') + ' m/sn²');
}

// ------------------------------------------------------------------ 3. the match does not feel it
console.log('\n3. MAÇ');
{
  const play = (lens: boolean) => { const ball = new Vector3(), eye = lens ? [make(1, 16 / 9, ball, true), make(1, 16 / 9, ball)] : [] /* before the match: three.js draws the id of a camera from Math.random, and so does bot.js */, M = new Match(1, 640), S = M.S; let h = 17; for (let i = 0; i < 60 * 400 && M.step(); i++) { S.events.length = 0; ball.copy(S.ball as never); for (const { D } of eye) D.update(DT, S, i * DT); for (const x of [ball.x, ball.y, ball.z, S.rng.s, S.ctrl.x, S.ctrl.z]) h = Math.imul(h ^ Math.round(x * 1e6), 16777619); } return h >>> 0; };
  const a = play(false), b = play(true); check('iki kamerayla ve kamerasız aynı maç, aynı rastgele sayılar', a === b, `${a.toString(16)}, ${b.toString(16)}`);
}
console.log(`\n${broken.length ? `${broken.length} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn${broken.map((b) => `\n  - ${b}`).join('')}`); process.exitCode = broken.length ? 1 : 0;