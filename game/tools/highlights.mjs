// node --experimental-transform-types tools/highlights.mjs - gol anlatımı ve kamera geçişleri: gerçek maçlar, app.ts'nin sırasıyla; süre, tekrar açıları, topun ve kalecinin önündeki gövdeler, sevinç, geçme tuşu, topun kadrajı, işaretler; aynı tohumla hep aynı sonuç
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { PerspectiveCamera, Vector3 } from 'three';
import { Controls } from '../src/core/input.ts';
import { clamp, damp, hypot, lerp, Rng, smooth, wrapPi } from '../src/core/math.ts';
import { Director, Grip } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { widen } from '../src/game/follow.ts';
import { BIG } from '../src/game/gait.ts';
import { cast, COVER, GREAT, Party, plan, REACH, Show, Tape, weight } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput } from '../src/game/types.ts';
import { CLIPS, locomotion, sampleClip } from '../src/player/clips.ts';
import { newPose, Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = 24, WIDE = 16 / 9, VIEWS = [['yakın 16:9', 0, WIDE], ['orta 16:9', 1, WIDE], ['geniş 16:9', 2, WIDE], ['orta 4:3', 1, 4 / 3]];
let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r1 = (x) => +x.toFixed(1), r2 = (x) => +x.toFixed(2), at = (a, k) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

// ------------------------------------------------------------------ people without skin: the real poses on a skeleton of ordinary proportions, because the model files are not needed for this
const HALF = [['clav', 'chest', 0.03, 1.42, 0], ['arm', 'clav', 0.17, 1.42, 0], ['fore', 'arm', 0.37, 1.22, 0], ['hand', 'fore', 0.55, 1.04, 0], ['thigh', 'hips', 0.09, 0.92, 0], ['shin', 'thigh', 0.09, 0.5, 0], ['foot', 'shin', 0.09, 0.09, 0], ['toe', 'foot', 0.09, 0.03, 0.12]];
const BONES = [['hips', null, 0.96], ['spine', 'hips', 1.06], ['chest', 'spine', 1.24], ['neck', 'chest', 1.47], ['head', 'neck', 1.56]].map(([n, p, y]) => ({ n, p, j: [0, y, 0] })).concat(...[['L', 1], ['R', -1]].map(([s, m]) => HALF.map(([n, p, x, y, z]) => ({ n: n + s, p: /chest|hips/.test(p) ? p : p + s, j: [x * m, y, z] }))));
class Doll {
  view = { root: { position: new Vector3(), rotation: { y: 0 }, scale: new Vector3(BIG, BIG, BIG), visible: true }, rig: new Rig(BONES) }; pose = newPose(); up = newPose(); x = 0; z = 0; f = 0; vx = 0; vz = 0;
  read(p) { this.x = p.x; this.z = p.z; this.f = p.face; this.vx = p.vx; this.vz = p.vz; this.view.root.position.set(p.x, 0, p.z); this.view.root.rotation.y = p.face; this.p = p; }
  bend(time) { const p = this.p, c = CLIPS[p.clip]; if (c && !c.up) sampleClip(c, p.t, this.pose); else locomotion(this.pose, p.ph, hypot(p.vx, p.vz), time, {}); this.view.rig.apply(this.pose); }
}
const joint = (a, i, o, x = 0, y = 0, z = 0) => { const r = a.view.root, R = a.view.rig, c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y); o.set(x, y, z).applyQuaternion(R.wq[i]).add(R.wp[i]).multiply(r.scale); const X = o.x; return o.set(r.position.x + X * c + o.z * s, r.position.y + o.y, r.position.z - X * s + o.z * c); }, stage = (S) => ({ a: S.ps.map(() => new Doll()), ball: new Vector3(), joint });
const camera = (A, zoom, aspect) => { const cam = new PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} }, A); D.zoom = zoom; D.cut('play'); return { cam, D, dir: new Vector3(), was: new Vector3(), pos: new Vector3(), step: new Vector3() }; };
const v = new Vector3(), see = (q, x, y, z) => { v.set(x, y, z).project(q.cam); return v.z > 1 ? [9, 9] : [v.x, v.y]; };
/** how fast the picture turns, degrees per second of the viewer */
const turned = (q, dt) => { q.cam.getWorldDirection(q.dir); const a = (Math.acos(clamp(q.dir.dot(q.was), -1, 1)) * 180) / Math.PI / dt; q.was.copy(q.dir); return a; };

// ------------------------------------------------------------------ what stands in the way: everybody with arms and legs, as he was in that frame of the tape. highlight.ts knows only where they stood, so this does not repeat its own sums
const KEEP = 840, past = [], ghost = Array.from({ length: 22 }, () => new Doll()), flesh = new Map(), LIMB = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => [['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]].map(([a, b, r]) => [a + s, b + s, r]))];
const keep = (S, f) => { past[f % KEEP] = S.ps.map(({ x, z, face, clip, t, ph, vx, vz }) => ({ x, z, face, clip, t, ph, vx, vz })); };
/** the joints of a man on the tape, and his limbs from joint to joint */
const body = (f, i) => { const k = f * 22 + i; if (!flesh.has(k)) { const a = ghost[i], I = a.view.rig.idx, J = {}; a.read(past[f % KEEP][i]); a.bend(0); for (const n in I) joint(a, I[n], (J[n] = new Vector3()), 0, n === 'head' ? 0.1 : 0); flesh.set(k, { J, L: LIMB.map(([p, q, r]) => [J[p], J[q], r * BIG]) }); } return flesh.get(k); };
/** how near the straight way from e to p comes to the limb a-b */
const d1 = new Vector3(), d2 = new Vector3(), d3 = new Vector3(), gap = (e, p, a, b) => { d1.subVectors(p, e); d2.subVectors(b, a); d3.subVectors(e, a); const A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
/** whoever can be in the way from e to p at all */
const between = (f, e, p, skip = -1) => { const dx = p.x - e.x, dz = p.z - e.z, l = dx * dx + dz * dz, M = []; for (let i = 0; i < 22; i++) { if (i === skip) continue; const q = past[f % KEEP][i], u = clamp(((q.x - e.x) * dx + (q.z - e.z) * dz) / l, 0, 1); if (hypot(e.x + dx * u - q.x, e.z + dz * u - q.z) < 1.5) M.push(body(f, i).L); } return M; };
/** the share of these points that somebody hides from the lens */
const hides = (e, pts, M) => (M.length ? pts.filter((p) => M.some((L) => L.some(([a, b, r]) => gap(e, p, a, b) < r))).length / pts.length : 0);
/** Two men stand still between the lens that was chosen and the ball on the line, everything else is the same goal: for how many seconds of the line do they hide it from the choice made without them, and from the one that knows them? */
const backs = (g) => { const { tape, strike: m } = g, k = g.takes[0], e = k.eye(m.line - k.from), b = tape.ball(m.line), l = hypot(b.x - e.x, b.z - e.z), two = [...Array(22).keys()].filter((i) => i !== m.who && i !== m.gk).slice(0, 2), P = [-0.32, 0.32].map((o) => [lerp(e.x, b.x, 0.4) + ((b.z - e.z) / l) * o, lerp(e.z, b.z, 0.4) - ((b.x - e.x) / l) * o]), T = Object.create(tape, { man: { value: (f, i) => (f >= m.hit && two.includes(i) ? P[two.indexOf(i)] : tape.man(f, i)) } }), L = P.map(([x, z]) => [new Vector3(x, 0.3, z), new Vector3(x, 1.75, z), 0.28]);
  return [k, plan(T, m, WIDE, g.big)[0]].map((q) => { let s = 0; for (let t = 0; t < q.secs; t += DT) { const i = q.frame(t), f = q.from + i; if (f > m.line - 4 && f < m.line + 9 && hides(new Vector3().copy(q.eye(i)), [new Vector3().copy(tape.ball(f))], [L])) s += DT; } return s; }); };
/** the ball as the lens sees it: its middle and a ring */
const disc = (e, b) => { const w = new Vector3().subVectors(b, e).normalize(), x = new Vector3(w.z, 0, -w.x).normalize(), y = new Vector3().crossVectors(w, x); return [b, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => b.clone().addScaledVector(x, Math.cos(i * 0.785) * 0.09).addScaledVector(y, Math.sin(i * 0.785) * 0.09))]; }, GRID = [...Array(96).keys()].map((i) => [((i % 12) + 0.5) / 6 - 1, (Math.floor(i / 12) + 0.5) / 4 - 1]);

// ------------------------------------------------------------------ matches, driven by the scripted player of bot.js, told the way app.ts tells them
globalThis.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
const goals = [], took = [], swings = VIEWS.map(() => ({ n: 0, lost: 0, old: 0, max: 0, first: 0, last: 0, turn: [], low: 9, by: {} })), party = { n: 0, crop: 0, worst: 0, frozen: 0, frames: 0, touch: 9, pair: 9, faces: [], inside: 0, face: 0, turn: [], jump: [] }; let sample = null;
for (let g = 0; g < GAMES; g++) {
  const rnd = new Rng(4100 + g), foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = stage(S), eye = VIEWS.map(([, z, a]) => camera(A, z, a)); Math.random = () => rnd.next();      // seeded after the cameras, because three.js draws their ids from it
  const I = newInput(), idle = newInput(), G = (globalThis.__game = { S, ctl: {} }); (0, eval)(BOT); const D = eye[1].D, all = (f) => eye.forEach((q) => f(q.D)), tape = new Tape(), nth = {}; let acc = 0, stop = 0, slow = 0, ts = 1, want = 1, hold = 0, seq = null, kind = '', angle = '', face = '', clip = '', cover = 0, then = null;
  S.setPhase('kickoff'); all((D) => { D.cut('behind'); D.setDir = S.dir[S.set.team]; D.update(0.001, S, 0); D.to('play', 1.7); }); for (const q of eye) { q.pos.copy(q.cam.position); turned(q, 1); } kind = 'başlama';
  for (let t = 0; S.phase !== 'full' && t < 60 * 700; t++) {
    if (stop > 0) { stop -= DT; ts = 0.03; } else if (slow > 0) { slow -= DT; ts = damp(ts, want, 24, DT); } else ts = damp(ts, 1, 7, DT); const taped = seq?.show.takes.length > 0;
    if (!taped) for (acc += DT * ts; acc >= DT; acc -= DT) {
      if (!seq) G.ctl.bot(I); seq?.party.step(DT); S.step(DT, seq ? idle : I); for (const k of BTNS) I[k].pressed = I[k].released = false;
      for (const e of S.events) {
        if (e.e === 'kick') { tape.kick(e.p.id); if (e.hot) { stop = 0.11; slow = 0.42; want = 0.32; } else if (e.kind === 'chip' || e.kind === 'bicycle') { slow = 0.5; want = 0.45; } if (['shot', 'volley', 'clear'].includes(e.kind)) all((D) => D.shake(0.12 + e.power * 0.3)); }
        if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set.kind !== 'throwin'))) tape.cut();
        if (e.e === 'phase' && e.p === 'setpiece') { const s = S.set, dg = hypot(S.goalX(s.team) - s.x, s.z); all((D) => { D.setDir = S.dir[s.team]; }); if (s.kind === 'penalty' || (s.kind === 'freekick' && dg < 31 && !s.indirect)) { all((D) => D.cut('behind')); hold = 1.5; } else if (s.kind === 'corner') { all((D) => D.cut('corner')); hold = 0.12; } else if (s.kind === 'throwin') all((D) => D.mode !== 'play' && D.to('play', 0.5)); else all((D) => D.cut('play')); }
        if (e.e === 'goal') {
          stop = 0.13; slow = 1.1; want = 0.3; const id = e.by.id, hero = e.own ? S.mates(e.team).filter((p) => p.idx).sort((a, b) => hypot(a.x - S.ball.x, a.z - S.ball.z) - hypot(b.x - S.ball.x, b.z - S.ball.z))[0] : e.by; if (!e.own) nth[id] = (nth[id] ?? 0) + 1; const big = weight(e, S, nth[id] ?? 0) >= GREAT, s = Math.sign(S.ball.x);
          clip = S.rng.pick((e.own ? ['roar', 'fistpump', 'badge'] : big ? ['kneeslide', 'belly', 'backflip', 'roar', 'badge', 'ears'] : ['roar', 'fistpump', 'badge', 'kneeslide', 'backflip']).filter((c) => c !== clip)); all((D) => { D.goalX = s * F.HX; D.gz = S.ball.z; D.shake(0.45); D.cut('net'); });
          seq = { e, hero, big, t: 0, show: new Show(big, e.own), party: new Party(S, hero, e.team, s, clip, S.rng.chance(0.6) ? 'wings' : ''), strike: tape.strike(e, s, S.gk(1 - e.team).id) };
        }
      } S.events.length = 0; if (S.phase === 'half') { if (S.next === 'shootout') { t = 1e9; break; } S.nextHalf(); all((D) => D.cut('play')); kind = ''; }
      A.a.forEach((a, i) => a.read(S.ps[i])); A.ball.copy(S.ball); keep(S, tape.total); tape.push(A.ball, A.a);
    }
    if (cover > 0 && (cover -= DT) <= 0) then();
    if (seq) {
      const q = seq, h = q.show; q.t += DT; const c = h.step(DT), hide = (f) => { cover = COVER; then = f; };
      if (c === 'hero') { all((D) => { D.heroId = q.hero.id; D.heroSide = q.party.side; D.top = REACH[q.party.clip] ?? 0; D.cut('hero'); }); }
      if (c === 'cast') { const k = cast(S, q.e, face); q.face = k.p; party.faces.push([face, k.key]); face = k.key; q.party.leave(k.p); }
      if (c === 'react') all((D) => { D.heroId = q.face.id; D.heroSide = D.sideOf(A.a[q.face.id].f, 0.5); D.cut('react'); });
      if (c === 'tape') hide(() => { const t0 = performance.now(), T = plan(tape, q.strike, WIDE, q.big, angle); took.push(performance.now() - t0); angle = T[0].angle; h.roll(T); goals.push({ big: q.big, strike: q.strike, takes: T, slim: plan(tape, q.strike, 4 / 3, q.big), tape, A, S }); shots(goals.at(-1)); if (!sample && q.big && T.length > 1) sample = T; });
      if (c === 'end') hide(() => { goals.at(-1).secs = q.t; seq = null; stop = slow = acc = 0; ts = 1; S.afterGoal(1 - q.e.team); tape.cut(); A.a.forEach((a, i) => a.read(S.ps[i])); all((D) => D.cut('play')); kind = ''; });
      if (seq && D.mode !== 'net') A.a[D.heroId].bend(t * DT);
    }
    if ((D.mode === 'behind' || D.mode === 'corner') && !S.set) { hold -= DT * ts; if ((hold <= 0 || (!S.pk && (S.ball.owner || D.tight))) && S.phase === 'play') { kind = D.mode === 'corner' ? (S.ball.z < 0 || D.P.z < 40 ? 'uzak korner' : 'yakın korner') : 'frikik'; all((D) => D.to('play', D.mode === 'corner' ? 1.1 : 0.95)); } }
    if (!seq?.show.takes.length) { eye.forEach((q, i) => swing(q, swings[i], S, t * DT, ts, A.ball, kind)); if (seq && D.mode !== 'net') watch(seq, S, A, eye); }
  }
}

/** one frame of a match camera; while it is on its way to the match camera the ball must not leave the picture. old = the straight line it used to take */
function swing(q, a, S, time, ts, ball, kind) {
  const { D, cam } = q, on = D.ease > 0, step = q.pos.clone().negate(); D.update(DT, S, time, ts); step.add(q.pos.copy(cam.position)); const w = (q.turn = turned(q, DT)), jump = (q.jump = step.distanceTo(q.step)); q.step.copy(step); if (D.mode !== 'play') { q.on = false; return; }
  if (on) {
    const k = (a.by[kind] ??= { n: 0, max: 0 }); if (!q.on) { a.first = Math.max(a.first, jump); a.n++; k.n++; } a.low = Math.min(a.low, cam.position.y); a.turn.push(w);
    if (S.phase === 'play') {
      const [x, y] = see(q, ball.x, ball.y, ball.z), m = Math.max(Math.abs(x), Math.abs(y)); a.max = Math.max(a.max, m); k.max = Math.max(k.max, m); if (m > 0.95) a.lost++;
      const u = smooth(0, D.blendTime, D.blendTime - Math.max(0, D.ease)), c = (q.c ??= cam.clone()); c.position.lerpVectors(D.e0, D.P, u); c.up.set(0, 1, 0); c.fov = lerp(D.fov0, D.fov, u) * widen(cam.aspect); c.updateProjectionMatrix(); c.lookAt(D.g0.clone().lerp(D.L, u)); c.updateMatrixWorld(); v.copy(ball).project(c); if (v.z > 1 || Math.max(Math.abs(v.x), Math.abs(v.y)) > 1) a.old++;
    }
  } else if (q.on && D.t > 0.3 /* not cut short by a whistle */) a.last = Math.max(a.last, jump); q.on = on;
}
/** the celebration as the viewer sees it */
function watch(q, S, A, eye) {
  const h = q.hero, D = eye[1].D, a = A.a[D.heroId], I = a.view.rig.idx, o = new Vector3(); if (q.seen !== D.mode) { q.seen = D.mode; party.n++; } party.frames++;
  for (const e of [eye[1], eye[3]]) { let m = 0; for (const [n, dy] of D.mode === 'hero' ? [['head', 0.24], ['handL', 0], ['handR', 0], ['footL', -0.08], ['footR', -0.08], ['hips', 0]] : [['head', 0.24]]) { A.joint(a, I[n], o); const [x, y] = see(e, o.x, Math.max(0, o.y + dy), o.z); m = Math.max(m, Math.abs(x), Math.abs(y)); } party.worst = Math.max(party.worst, m); if (m > 0.97) party.crop++; if (D.t > 0.05) { party.turn.push(e.turn); party.jump.push(e.jump); } const p = e.cam.position; if (Math.abs(p.x) > F.HX - 0.3 && Math.abs(p.z) < F.GW + 1) party.inside++; if (Math.abs(wrapPi(Math.atan2(p.x - a.x, p.z - a.z) - a.f)) < 1.4) party.face++; }
  // nobody stands in anybody else, nobody is left hanging in the last frame of a gesture
  const L = S.ps.filter((p) => !p.off && p.state === 'emote'), mates = L.filter((p) => p.team === q.e.team && p !== h && p.idx); for (const p of L) { const c = CLIPS[p.clip]; if (c && !c.loop && p.t > c.dur + 0.12) party.frozen++; } if (D.mode === 'hero') for (const p of mates) { party.touch = Math.min(party.touch, hypot(p.x - h.x, p.z - h.z)); if (hypot(p.vx, p.vz) < 0.4) for (const r of mates) if (r.id < p.id && hypot(r.vx, r.vz) < 0.4) party.pair = Math.min(party.pair, hypot(p.x - r.x, p.z - r.z)); }
}
/** runs every angle through a real camera and measures what is on the screen */
function shots(g) {
  flesh.clear(); const dice = Math.random; for (let i = g.big ? 16 : 8; i > 0; i--) dice(); Math.random = () => 0.5;      // the ids of these cameras come out of the same dice as the match, four numbers each: they cost it as many as ever, but no longer more or less when other angles are chosen. So the goals stay the same, and two versions of highlight.ts can be compared
  g.shots =[[g.takes, WIDE], [g.slim, 4 / 3]].flatMap(([T, aspect]) => T.map((k, n) => {
    const { tape, strike: m } = g, A = { a: g.A.a, ball: new Vector3() }, q = camera(A, 1, aspect), r = { n, aspect, angle: k.angle, secs: k.secs, lead: (m.hit - k.from) / 60, slow: 0, out: 0, man: 0, tall: 0, barred: 0, behind: 0, close: 99, turn: 0, jerk: 0, gk: 0, /* seconds on the screen, and how many of them the ball is hidden: at the strike, on its way, on the line; the beaten man; the longest stretch in one piece */ time: { kick: 0, fly: 0, goal: 0, gk: 0 }, hid: { kick: 0, fly: 0, goal: 0, gk: 0 }, run: 0, wall: [], px: 0, y: 0 }; q.D.cut('replay'); q.D.take = k; let w0 = -1, blind = 0, tick = 0;
    for (let s = 0; s < k.secs; s += DT) {
      const f = k.frame(s), a = tape.ball(k.from + Math.floor(f)), b = tape.ball(k.from + Math.floor(f) + 1), u = f % 1, F0 = k.from + f; A.ball.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u)); q.D.frame = f; q.D.update(DT, g.S, s); const [x, y] = see(q, A.ball.x, A.ball.y, A.ball.z), e = q.cam.position; if (Math.abs(x) > 0.97 || Math.abs(y) > 0.872) r.out++;
      const w = turned(q, DT); if (w0 >= 0) { r.turn = Math.max(r.turn, w); if (s > 0.05) r.jerk = Math.max(r.jerk, Math.abs(w - w0)); } w0 = s ? w : -1; if (Math.abs(F0 - m.hit) < 6) { r.slow += DT; const [mx, mz] = tape.man(F0, m.who), hi = see(q, mx, 1.98, mz), lo = see(q, mx, 0, mz); if (Math.max(Math.abs(hi[0]), Math.abs(lo[0])) > 0.97 || Math.max(Math.abs(hi[1]), Math.abs(lo[1])) > 0.9) r.man++; r.tall = Math.max(r.tall, (hi[1] - lo[1]) / 2); }
      if (m.s * e.x > F.HX - 1.5) r.behind++; if (m.s * A.ball.x > F.HX + 0.06) { const t = (m.s * F.HX - e.x) / (A.ball.x - e.x); if (Math.abs(lerp(e.z, A.ball.z, t)) > F.GW - 0.08 || lerp(e.y, A.ball.y, t) > F.GH - 0.08) r.barred++; } if (e.y < 2.4) for (let i = 0; i < 22; i++) { const [px, pz] = tape.man(F0, i); r.close = Math.min(r.close, hypot(px - e.x, pz - e.z)); } { const [kx, kz] = tape.man(F0, m.gk), [gx, gy] = see(q, kx, 1, kz); if (F0 > m.line - 6 && Math.abs(gx) < 0.95 && Math.abs(gy) < 0.87) r.gk++; }
      const f0 = Math.round(F0), go = F0 > m.line + 9 ? '' : F0 > m.line - 4 ? 'goal' : F0 > m.hit + 3 ? 'fly' : F0 > m.hit - 5 ? 'kick' : ''; if (go) { const hid = hides(e, disc(e, A.ball), between(f0, e, A.ball)) > 0.5; r.time[go] += DT; if (hid) r.hid[go] += DT; r.run = Math.max(r.run, (blind = hid ? blind + DT : 0)); if (go === 'goal') { r.px = 540 * (see(q, A.ball.x, A.ball.y + F.BALL, A.ball.z)[1] - see(q, A.ball.x, A.ball.y - F.BALL, A.ball.z)[1]); r.y = e.y; } }
      if (F0 > m.line - 14 && F0 < m.line + 9) { const { J } = body(f0, m.gk); r.time.gk += DT; r.hid.gk += DT * hides(e, [J.head, J.chest, J.hips, J.handL, J.handR, J.shinL, J.shinR], between(f0, e, J.hips, m.gk)); }
      // how much of the picture is somebody's back: whoever stands nearer to the lens than the ball, but neither the striker nor the keeper
      if (F0 < m.line + 9 && tick++ % 6 === 0) { const far = v.copy(A.ball).sub(e).length() - 0.6, M = []; for (let i = 0; i < 22; i++) { const [mx, mz] = tape.man(F0, i); if (i !== m.who && i !== m.gk && hypot(mx - e.x, mz - e.z) < far) M.push(body(f0, i).L); } r.wall.push(M.length ? hides(e, GRID.map(([gx, gy]) => new Vector3(gx, gy * 0.88, 0.5).unproject(q.cam).sub(e).setLength(far).add(e)), M) : 0); }
    } r.wall = at(r.wall, 0.9); return r;
  })); g.backs = backs(g); Math.random = dice;
}

// ------------------------------------------------------------------
const few = goals.filter((g) => !g.big && g.secs), big = goals.filter((g) => g.big && g.secs), secs = (L) => L.map((g) => g.secs), span = (a) => `${r1(at(a, 0))}–${r1(at(a, 1))} sn, ortalama ${r1(mean(a))}`;
console.log(`\n1. SÜRE  ${GAMES} maç, ${goals.length} gol (önce her gol 17,35 sn)`);
check('sıradan gol 7–10 sn', few.length > 8 && at(secs(few), 0) >= 7 && at(secs(few), 1) <= 10, `${few.length} gol, ${span(secs(few))}`);
check('özel gol 11–13 sn', big.length > 4 && at(secs(big), 0) >= 10.5 && at(secs(big), 1) <= 13.05, `${big.length} gol, ${span(secs(big))}`);
check('özel gol azınlıkta, iki açı yalnız onda', big.length / goals.length > 0.12 && big.length / goals.length < 0.5 && few.every((g) => g.takes.length === 1), `yüzde ${Math.round((100 * big.length) / goals.length)}; iki açılı ${big.filter((g) => g.takes.length > 1).length}`);
{ const S0 = (a, b, min, x = {}) => ({ score: [a, b], minute: min, period: 2, lastMinute: min > 88, ...x }), E = (x = {}) => ({ team: 0, own: false, pen: false, hot: false, dist: 11, how: 'shot', ...x }), w = (e, s, n = 1) => weight(E(e), s, n); check('değeri maç belirler', w({}, S0(1, 0, 20)) < GREAT && w({}, S0(2, 1, 89)) >= GREAT && w({}, S0(2, 2, 87)) >= GREAT && w({}, S0(4, 0, 89)) < GREAT && w({ how: 'bicycle' }, S0(1, 0, 20)) >= GREAT && w({ hot: true }, S0(1, 0, 20)) >= GREAT && w({ dist: 26 }, S0(1, 1, 30)) >= GREAT && w({ pen: true }, S0(1, 0, 20)) < GREAT && w({}, S0(5, 1, 40), 3) < GREAT + 0.2 && w({}, S0(3, 2, 40), 3) >= GREAT, '88. dakikadaki galibiyet golü özel, 4-0 değil'); }

const R = goals.flatMap((g) => g.shots.map((s) => ({ ...s, g }))), one = R.filter((r) => !r.n), sum = (k) => R.reduce((a, r) => a + r[k], 0), dump = (L, k) => (L.length ? ` → ${L.slice(0, 3).map((r) => `${r.angle} ${r.aspect > 1.5 ? '16:9' : '4:3'} ${r1(r[k])}`).join(', ')}` : '');
console.log(`\n2. TEKRAR  ${R.length} çekim, 16:9 ve 4:3; açı seçimi perdenin altında ortanca ${Math.round(at(took, 0.5))}, en çok ${Math.round(at(took, 1))} ms`);
check('top her karede resimde', sum('out') === 0, `${sum('out')} kare dışarıda${dump(R.filter((r) => r.out), 'out')}`);
check('vuruşta oyuncu tepeden tırnağa resimde', sum('man') === 0, `boyu resmin yüzde ${Math.round(100 * at(R.map((r) => r.tall), 0.1))}–${Math.round(100 * at(R.map((r) => r.tall), 0.9))}'i${dump(R.filter((r) => r.man), 'man')}`);
check('vuruştan önceki hareket görünür', one.every((r) => r.lead > 0.95 || r.lead * 60 >= r.g.strike.hit - r.g.takes[0].from - 1), `ortanca ${r2(at(one.map((r) => r.lead), 0.5))} sn, en az ${r2(at(one.map((r) => r.lead), 0))}; vuruş ${r2(at(one.map((r) => r.slow), 0.5))} sn yavaşlatılmış`);
check('hiçbiri ağın ya da direğin arkasından bakmaz', sum('behind') === 0 && sum('barred') === 0, `${sum('barred')} kare${dump(R.filter((r) => r.barred), 'barred')}`);
check('merceğin dibinde kimse yok', R.filter((r) => r.close < 1.6).length <= R.length * 0.04, `en yakın ${r1(at(R.map((r) => r.close), 0))} m, ${R.filter((r) => r.close < 1.6).length} çekimde 1,6 m'den yakın`);
check('yenilen kaleci sonda resimde', one.filter((r) => r.gk > 5).length / one.length > 0.8, `yüzde ${Math.round((100 * one.filter((r) => r.gk > 5).length) / one.length)}`);
check('kamera gözün izleyebileceği hızda ve yumuşak döner', at(R.map((r) => r.turn), 0.95) < 150 && at(R.map((r) => r.jerk), 0.95) < 9, `derece/sn ortanca ${Math.round(at(R.map((r) => r.turn), 0.5))}, yüzde 95 ${Math.round(at(R.map((r) => r.turn), 0.95))}, en çok ${Math.round(at(R.map((r) => r.turn), 1))}; kareler arası fark yüzde 95 ${r1(at(R.map((r) => r.jerk), 0.95))}`);
{ const c = {}; for (const g of goals) c[g.takes[0].angle] = (c[g.takes[0].angle] ?? 0) + 1; check('açılar değişir, ikinci açı başka yerden', Object.keys(c).length > 2 && Math.max(...Object.values(c)) < goals.length * 0.7 && goals.every((g) => !g.takes[1] || g.takes[1].angle !== g.takes[0].angle), Object.entries(c).map((x) => x.join(' ')).join(', ')); }
{ // being in the picture is not enough: seconds on the screen in which the ball, the beaten man or half the picture is behind somebody. Before the choice knew bodies, in these matches: strike 15, way 8, line 11 %, no ball on the line in 18 % of the angles, blind for 0.3 s in 10 %, 0.65 s at worst, the lens 2.4 m up, and 9 of 48 goals stayed behind the two backs
  const part = (k) => (100 * R.reduce((a, r) => a + r.hid[k], 0)) / R.reduce((a, r) => a + r.time[k], 0), share = (f) => (100 * R.filter(f).length) / R.length, last = (k) => at(R.map(k), 1);
  check('top vuruşta ve kaleye giderken görünür', part('kick') < 12.5 && part('fly') < 6.5, `birinin arkasında kaldığı süre vuruşta yüzde ${r1(part('kick'))}, yolda yüzde ${r1(part('fly'))}`);
  check('top çizgiyi geçerken görünür', part('goal') < 4 && share((r) => r.hid.goal > 0.1) < 5 && last((r) => r.hid.goal) < 0.4, `gizli kaldığı süre yüzde ${r1(part('goal'))}; 0,1 sn'den uzun gizli kalan çekim yüzde ${r1(share((r) => r.hid.goal > 0.1))}, en uzunu ${r2(last((r) => r.hid.goal))} sn`);
  check('göz topu uzun süre kaybetmez', share((r) => r.run > 0.3) < 5 && last((r) => r.run) < 0.6, `0,3 sn'den uzun kayıp yüzde ${r1(share((r) => r.run > 0.3))}, en uzunu ${r2(last((r) => r.run))} sn`);
  check('kalecinin son hamlesi açık, resmi kimsenin sırtı kaplamaz', part('gk') < 2.5 && share((r) => r.wall > 0.15) < 4, `kaleci yüzde ${r1(part('gk'))} kapalı; resmin yüzde 15'inden çoğu sırt olan çekim yüzde ${r1(share((r) => r.wall > 0.15))}`);
  check('bunun için kamera yükselmez, top küçülmez', mean(R.map((r) => r.y)) < 2.35 && share((r) => r.y > 3) < 25 && at(R.map((r) => r.px), 0.5) > 50, `çizgide ortalama ${r2(mean(R.map((r) => r.y)))} m, 3 m'den yüksek yüzde ${r1(share((r) => r.y > 3))}; top 1080 satırda ortanca ${Math.round(at(R.map((r) => r.px), 0.5))}, en az ${Math.round(at(R.map((r) => r.px), 0))}`);
  check('özel golün ikinci açısı kalır', big.filter((g) => g.takes.length > 1).length / big.length > 0.75, `${big.length} golün ${big.filter((g) => g.takes.length > 1).length}'inde`);
  const W = goals.filter((g) => g.backs[0] > 0.1); check('mercekle topun arasına iki sırt girince açı değişir', W.length > goals.length * 0.4 && W.filter((g) => g.backs[1] > 0.1).length <= W.length * 0.04, `${W.length} golde topu kapatırlardı, onları bilen seçimde ${W.filter((g) => g.backs[1] > 0.1).length}`); }

console.log(`\n3. SEVİNÇ  ${party.n} çekim, ${party.frames} kare`);
check('eller ve ayaklar hep resimde', party.crop === 0, `kenara en çok yüzde ${Math.round(party.worst * 100)}, ${party.crop} kare taştı`);
check('kimse kimsenin içinde durmaz', party.touch > 0.88 && party.pair > 0.88, `golcüye en yakın ${r2(party.touch)} m, birbirlerine ${r2(party.pair)} m`);
check('kimse hareketin son karesinde donmaz', party.frozen === 0, `${party.frozen} kare`); check('yüzü görünür', party.face / party.frames / 2 > 0.9, `karelerin yüzde ${Math.round((50 * party.face) / party.frames)}'inde kamera önünde`); check('kamera kaleye girmez, yumuşak izler', party.inside === 0 && at(party.turn, 0.99) < 90 && at(party.jump, 1) < 0.1, `yüzde 99'u ${Math.round(at(party.turn, 0.99))} derece/sn altında, karede hız değişimi ${r1(at(party.jump, 0.99) * 100)} cm, en çok ${r1(at(party.jump, 1) * 100)}`);
check('aynı yüz ve aynı hareket arka arkaya gelmez', party.faces.length > 4 && party.faces.every(([a, b]) => a !== b) && new Set(party.faces.map((f) => f[1])).size > 3, `${party.faces.length} tepki, ${new Set(party.faces.map((f) => f[1].split(' ')[1])).size} hareket`);

// ------------------------------------------------------------------ real key events through the real controls
console.log('\n4. GEÇME');
{
  const on = {}, pad = { connected: true, mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; let pads = []; globalThis.addEventListener = (t, f) => { on[t] = f; }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true }); const ctl = new Controls();
  /** plays one goal; keys: [second, code or pad button]. Returns when the match goes on and how often it was told to */
  const run = (keys, isBig = true) => { const h = new Show(isBig, false); ctl.onKey = (c) => h.press(c, ctl.device === 'pad'); let wait = 0, f = null, ends = 0, live = -1; const K = keys.map((k) => [...k]); for (let i = 0; i < 60 * 20 && live < 0; i++) { const t = i * DT; for (const k of K) if (t >= k[0] && !k.done) { k.done = true; if (typeof k[1] === 'number') { pad.buttons[k[1]].pressed = true; ctl.poll(DT); pad.buttons[k[1]].pressed = false; ctl.poll(DT); } else if (k[1] === 'Click') h.press('Click'); else { on.keydown({ code: k[1], preventDefault() {} }); on.keydown({ code: k[1], repeat: true, preventDefault() {} }); on.keyup({ code: k[1] }); } } ctl.poll(DT); if (wait > 0 && (wait -= DT) <= 0) f(); const c = h.step(DT); if (c === 'tape') { wait = COVER; f = () => { if (h.skip) live = t; else h.roll(sample); }; } if (c === 'end') { ends++; wait = COVER; f = () => { live = t; }; } } return { live, ends }; };
  const full = run([]).live, all = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyD', 'KeyS', 'KeyW', 'KeyA', 'KeyQ'], game = all.map((c) => [0, 0.9, 2, 5, 7, 9].map((t) => [t, c])).flat(); check('oklar, depar, şut ve paslar sevinci atlatmaz', run(game).live === full, `${all.length} tuş, ${r1(full)} sn sürdü`);
  const times = [0.1, 0.6, 1.3, 3, 5, 5.9, 6.1, 6.4, 8, 10], once = times.map((t) => ({ t, ...run([[t, 'Enter']]) })); check('tek ENTER her anda maça döndürür', once.every((r) => r.ends <= 1 && r.live - Math.max(r.t, 0.5) < 0.85), `en geç ${r2(Math.max(...once.map((r) => r.live - r.t)))} sn sonra`);
  check('art arda basmak ikinci kez başlatmaz', [2, 6, 8].every((t) => run([[t, 'Enter'], [t + 0.15, 'Enter'], [t + 0.3, 'Enter']]).ends <= 1)); check('tıklama da yeter', run([[3, 'Click']]).live < 3.6);
  pads = [pad]; check('kumandada A geçer, golü atan pas ya da şut basışı geçmez', run([[0.2, 0], [0.8, 0], [0.4, 2], [3, 2], [3.5, 5], [4, 3]]).live === full && run([[3, 0]]).live < 3.6);
  { const m = ctl.poll(DT); on.keydown({ code: 'KeyS', preventDefault() {} }); ctl.poll(DT); const was = m.pass.pressed; ctl.used(); on.keyup({ code: 'KeyS' }); ctl.poll(DT); check('tekrar sırasındaki basış santrayı vurdurmaz', was && !m.pass.pressed); }
}

// ------------------------------------------------------------------
console.log(`\n5. GEÇİŞLER  maç kamerasına dönüş, ${swings[0].n} geçiş\n` + ' '.repeat(44) + VIEWS.map(([n]) => n.padStart(12)).join('')); const row = (name, f, ok) => { const o = swings.every(ok); if (!o) bad++; console.log(`  ${o ? '✓' : '✗ HATA'} ${name}`.padEnd(44) + swings.map((a) => String(f(a)).padStart(12)).join('')); };
row('top resmin dışında, kare (eski yol)', (a) => `${a.lost} (${a.old})`, (a) => a.lost === 0 && a.old > 0); row('kenara en çok yaklaştığı yer, yüzde', (a) => Math.round(a.max * 100), (a) => a.max < 0.93); row('ilk ve son karede hızının sıçraması, cm', (a) => `${Math.round(a.first * 100)} / ${Math.round(a.last * 100)}`, (a) => a.first < 0.12 && a.last < 0.12); row('dönüş hızı, yüzde 99, derece/sn', (a) => Math.round(at(a.turn, 0.99)), (a) => at(a.turn, 0.99) < 170); row('en alçak yeri, m', (a) => r1(a.low), (a) => a.low > 1.2);
for (const k of ['başlama', 'yakın korner', 'uzak korner', 'frikik']) console.log(`    ${k.padEnd(40)}` + swings.map((a) => (a.by[k] ? `${a.by[k].n}x ${Math.round(a.by[k].max * 100)}` : '-').padStart(12)).join(''));
{ // whatever the ball does in that second, also straight at the lens
  const rnd = new Rng(77), S = new Sim({ half: 80, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), A = stage(S); let lost = 0, max = 0, n = 0, low = 9; for (let i = 0; i < 600; i++) {
    const kinds = ['kickoff', 'corner', 'freekick'], kind = kinds[i % 3], sx = i % 2 ? 1 : -1, x = kind === 'kickoff' ? 0 : kind === 'corner' ? sx * 49.65 : sx * (22 + rnd.next() * 14), z = kind === 'kickoff' ? 0 : kind === 'corner' ? (i % 4 < 2 ? 31.65 : -31.65) : (rnd.next() - 0.5) * 36, q = camera(A, (i >> 2) % 3, i % 5 ? WIDE : 4 / 3), D = q.D, a = rnd.next() * Math.PI * 2, sp = 6 + rnd.next() * 24, vy0 = rnd.next() * 11; S.phase = 'setpiece'; S.set = { kind, team: 0, x, z, taker: S.ps[9], ready: true, why: '', indirect: false, t: 0 }; Object.assign(S.ball, { x, y: 0.125, z, vx: 0, vy: 0, vz: 0, owner: null }); A.ball.set(x, 0.125, z); D.cut(kind === 'corner' ? 'corner' : 'behind'); D.setDir = kind === 'kickoff' ? 1 : sx; for (let k = 0; k < 20; k++) D.update(DT, S, k * DT);
    S.set = null; S.phase = 'play'; let vy = vy0; const wait = kind === 'freekick' ? Math.floor(rnd.next() * 40) : kind === 'corner' ? 7 : 0; for (let k = 0; k < 130; k++) { const b = S.ball; b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp; b.x = clamp(b.x + b.vx * DT, -51, 51); b.z = clamp(b.z + b.vz * DT, -33, 33); vy -= 9.8 * DT; b.y = Math.max(0.125, b.y + vy * DT); if (b.y === 0.125) vy = 0; S.pred.length = 0; A.ball.set(b.x, b.y, b.z); if (D.mode !== 'play' && (k >= wait || D.tight)) D.to('play', kind === 'kickoff' ? 1.7 : kind === 'corner' ? 1.1 : 0.95); D.update(DT, S, k * DT); if (D.mode === 'play') { const [px, py] = see(q, b.x, b.y, b.z), m = Math.max(Math.abs(px), Math.abs(py)); n++; max = Math.max(max, m); if (m > 0.97) lost++; low = Math.min(low, q.cam.position.y); } }
  } check('rastgele 600 vuruşta da top resimde kalır, kamera yere inmez', lost === 0 && low > 1.2, `${n} kare, kenara en çok yüzde ${Math.round(max * 100)}, en alçak ${r1(low)} m`); }
{ const g = new Grip(), I = (mx, mz) => ({ mx, mz }), go = (i, rel, h) => { g.turn(i, rel, h); return i; }, h = Math.PI / 2, a = go(I(0, -1), true, h), b = go(I(0, -1), false, Math.PI), c = go(I(1, 0), false, Math.PI), d = go(I(0, -1), false, Math.PI); check('basılı yön geçişte dönmez, yeni basılan maç kamerasına göredir', a.mx > 0.99 && b.mx > 0.99 && Math.abs(b.mz) < 1e-6 && c.mx === 1 && d.mz === -1 && d.mx === 0, 'yukarı = kale, bırakınca yine yukarı'); }

// ------------------------------------------------------------------ the HUD on a page made of cardboard
console.log('\n6. İŞARETLER');
{
  registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
  class El { cls = new Set(); style = { setProperty() {} }; dataset = {}; kids = new Map(); get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x), toggle: (x, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; } querySelector(s) { if (!this.kids.has(s)) this.kids.set(s, new El()); return this.kids.get(s); } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e) { return e; } getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; } }
  globalThis.document = { createElement: () => new El() }; globalThis.innerWidth = 1440; globalThis.innerHeight = 810; globalThis.devicePixelRatio = 1; const { Hud } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts'), hud = new Hud(new El()), S = new Sim({ half: 80, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), out = () => [...hud.ea, hud.me, hud.cue].filter((e) => !e.cls.has('off')).length, far = (x) => [x > 0 ? 3000 : -900, 500, false], draw = () => hud.update(S, TEAMS[0], TEAMS[1], far);
  hud.teams(TEAMS[0], TEAMS[1]); hud.play(true); S.phase = 'play'; S.set = null; S.ball.owner = S.ps[9]; S.ctrl = S.ps[9]; draw(); const before = out(); hud.cutin('FIRTINA!', 'RÜZGAR', '10'); const at0 = out(); hud.focus('cut'); draw(); const during = out(); hud.focus('set'); draw(); const set = out(); hud.focus(''); hud.cutin(); draw(); const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8');
  check('yakın çekimde kenardaki arkadaş ve oyuncu işareti kaybolur', before > 2 && at0 === 0 && during === 0 && set === 0 && out() === before && /\[data-m='cut'\] :is\([^)]*\.ea/.test(css), `açık oyunda ${before}, perde inince ${at0}, sonra ${during}, perde açılınca ${out()}`);
  hud.replay(true); const foul = !hud.sk.cls.has('off'); hud.replay(false); hud.skip('<kbd>ENTER</kbd> Maça dön'); hud.replay(true, false); check('geçme tuşu adıyla yazılı kalır', foul && !hud.sk.cls.has('off') && /ENTER/.test(hud.sk.innerHTML)); hud.replay(false); check('maç başlayınca kaybolur', hud.sk.cls.has('off'));
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
