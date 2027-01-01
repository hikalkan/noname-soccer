// node --experimental-transform-types tools/refinshot.ts - gol tekrarında hakem: merceğin önünü kapatmaz, dibinde durup bir anda kaybolmaz, açı seçimi onsuz kayıtta eskisi gibi kalır. Ondan kaçan mercek çizgide başka bir oyuncunun arkasına da düşmez; topu açıkta gören bir yer var mı, ayrıca fiziksel ölçülür (visible). Aynı tohumla hep aynı sonuç
// Goller gerçek maçlardan, masaüstünde ve telefonun iki duruşunda. ÖNCE = aynı kayıt, yalnız 22 oyuncuyu bilen seçim. Resmi highlight.ts'nin kendi hesabı değil, gerçek bir three.js kamerası ve ayrı bir gövde ölçer
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Ray, Vector3 } from 'three';
import { hypot, lerp, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { GREAT, Party, plan, Tape, weight, type Goal, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = 4, CORNERS = 120, PLAYERS = 22, WIDE = 16 / 9, W = globalThis as any; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const most = (a: number[]) => Math.max(0, ...a), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, pct = (x: number) => `yüzde ${Math.round(100 * x)}`, text = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ------------------------------------------------------------------ what is on the screen
/** so much of the picture may be somebody's back (tools/highlights.mjs); so near to the lens app.ts takes a man out of the picture; the black bars leave so much of its height */
const BACK = 0.15, GONE = 1.6, TALL = 0.872;
/** legs, trunk with arms, head: from, to and how thick, metres */
const BODY = [[0.1, 0.9, 0.15], [0.95, 1.5, 0.24], [1.72, 1.74, 0.13]], GRID = Array.from({ length: 32 * 18 }, (_, i) => [((i % 32) + 0.5) / 16 - 1, TALL * ((Math.floor(i / 32) + 0.5) / 9 - 1)]);
/** What the officials do to one angle: the largest share of the picture behind them, seconds with more than BACK of it, seconds around the line in which they hide the ball and the beaten man, seconds somebody is missing whom the picture should show, how near they come to the lens.
 *  And whoever it is: frames without the ball, seconds on the line in which anybody but the beaten man hides it, and in which anybody else hides that man */
interface Seen { share: number; wall: number; ball: number; gk: number; gone: number; near: number; out: number; lost: number; man: number }
type Spot = [number, number];
const ray = new Ray(), lo = new Vector3(), hi = new Vector3(), on = new Vector3(), P = new Vector3(), L = new Vector3(), v = new Vector3();
/** spare = everybody is so much thicker than he is, metres */
const hides = (e: Vector3, p: Vector3, men: Spot[], spare = 0) => { const far = p.distanceTo(e) - 0.15; ray.origin.copy(e); ray.direction.subVectors(p, e).normalize(); return men.some(([x, z]) => BODY.some(([a, b, r]) => ray.distanceSqToSegment(lo.set(x, a, z), hi.set(x, b, z), on) < (r + spare) ** 2 && on.distanceTo(e) < far)); };
/** Is there any place at all from which the ball can be seen going in? Nothing of highlight.ts is asked: lenses on the pitch around that ball, metres away and metres up, every STEP degrees. All the way over the line and into the net it has to be free of everybody but the beaten man, with SPARE to every body,
 *  through the mouth of the goal and with nobody within ELBOW metres of the lens. Two neighbours have to be free: a crack is no place for a camera */
const AWAY = [9, 13, 18], UP = [1.3, 2.6, 4.4], STEP = 6, SPARE = 0.22, ELBOW = 2, FRAME = 0.14;
function visible(T: Tape, m: Strike): boolean {
  const g = T.ball(m.line), scene = Array.from({ length: 13 }, (_, i) => m.line - 3 + i).filter((f) => f >= T.first && f < T.total).map((f) => { const men = Array.from({ length: T.men(f) }, (_, q) => T.man(f, q)); return { b: new Vector3().copy(T.ball(f)), men, others: men.filter((_, q) => q !== m.gk) }; });
  const mouth = (e: Vector3, b: Vector3) => { if (m.s * b.x < F.HX + 0.06) return true; const u = (m.s * F.HX - e.x) / (b.x - e.x); return Math.abs(lerp(e.z, b.z, u)) < F.GW - FRAME && lerp(e.y, b.y, u) < F.GH - FRAME; };
  return AWAY.some((d) => UP.some((y) => { let was = false; for (let a = -84; a <= 84; a += STEP) { const t = (a * Math.PI) / 180, e = new Vector3(g.x - m.s * Math.cos(t) * d, y, g.z + Math.sin(t) * d), free = m.s * e.x <= F.HX - 2.4 && Math.abs(e.z) <= 34 && scene.every(({ b, men, others }) => mouth(e, b) && men.every(([x, z]) => hypot(x - e.x, z - e.z) > ELBOW) && !hides(e, b, others, SPARE)); if (free && was) return true; was = free; } return false; }));
}
function watch(T: Tape, m: Strike, k: Take, aspect: number): Seen {
  const cam = new PerspectiveCamera(40, aspect, 0.1, 300), r: Seen = { share: 0, wall: 0, ball: 0, gk: 0, gone: 0, near: 99, out: 0, lost: 0, man: 0 }, dt = 1 / 30, e = cam.position, b = new Vector3(), inside = (x: number, y: number, z: number) => { v.set(x, y, z).project(cam); return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < TALL; };
  for (let s = 0; s < k.secs; s += dt) {
    const i = k.frame(s), f = Math.round(k.from + i); cam.fov = (Math.atan(k.at(i, P, L)) * 360) / Math.PI; e.copy(P); cam.lookAt(L); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); b.copy(T.ball(f)); if (!inside(b.x, b.y, b.z)) r.out++;
    const off = ([x, z]: Spot) => hypot(x - e.x, z - e.z), all = Array.from({ length: T.men(f) - PLAYERS }, (_, q) => T.man(f, PLAYERS + q)), far = b.distanceTo(e), men = all.filter((p) => off(p) < far); r.near = Math.min(r.near, ...all.map(off));
    if (f > m.line - 4 && f < m.line + 10) { const others = Array.from({ length: T.men(f) }, (_, q) => T.man(f, q)).filter((_, q) => q !== m.gk), [x, z] = T.man(f, m.gk); if (hides(e, b, others)) r.lost += dt; if (hides(e, v.set(x, 1, z), others)) r.man += dt; }
    if (all.some(([x, z]) => off([x, z]) < GONE && [0.1, 0.5, 1, 1.5, 1.85].some((y) => [-0.25, 0, 0.25].some((o) => inside(x + (o * (z - e.z)) / off([x, z]), y, z - (o * (x - e.x)) / off([x, z])))))) r.gone += dt; if (!men.length) continue;
    const share = GRID.filter(([x, y]) => hides(e, v.set(x, y, 0.5).unproject(cam).sub(e).setLength(far).add(e), men)).length / GRID.length, [x, z] = T.man(f, m.gk); r.share = Math.max(r.share, share); if (share > BACK) r.wall += dt; if (f < m.line - 13 || f > m.line + 9) continue; if (hides(e, b, men)) r.ball += dt; if (hides(e, v.set(x, 1, z), men)) r.gk += dt;
  }
  return r;
}
const fine = (s: Seen) => !s.wall && !s.ball && !s.gone, count = (l: Seen[], k: keyof Seen) => l.filter((s) => s[k]).length, sum = (l: Seen[], k: keyof Seen) => l.reduce((a, s) => a + s[k], 0), row = (l: Seen[]) => `hakem resmin en çok ${pct(most(l.map((s) => s.share)))} kadarı; ${count(l, 'wall')} açıda önü kaplıyor, çizgide ${count(l, 'ball')} açıda topu, ${count(l, 'gk')} açıda kaleciyi örtüyor, ${count(l, 'gone')} açıda resimden siliniyor`;
/** the same recording for a choice that knows only the players, as it was before */
const blind = (T: Tape) => Object.create(T, { men: { value: () => PLAYERS } }) as Tape;
const place = (k: Take) => `${k.angle} ${[0, k.n - 1].map((i) => Object.values(k.eye(i)).map((x) => x.toFixed(3)).join())}`, same = (a: Take[], b: Take[]) => a.map(place).join() === b.map(place).join();

// ------------------------------------------------------------------ 1. the tape
console.log('\n1. KAYIT');
{
  const at = (n: number, f: number) => Array.from({ length: n }, (_, i) => ({ x: i + f / 1024, z: -i })), T = new Tape(), ball = { x: 1, y: 2, z: 3 }, holds = (f: number, n: number) => T.men(f) === n && at(n, f).every((p, i) => { const [x, z] = T.man(f, i); return x === p.x && z === p.z; }) && T.ball(f).z === 3;
  for (let f = 0; f < 900; f++) T.push(ball, at(25, f)); const all = holds(899, 25) && holds(T.first, 25); for (let f = 900; f < 1000; f++) T.push(ball, at(22, f)); check('25 kişi verilince hakemler de kayıtta, 22 verilince eski satırdan hayalet kalmaz', all && holds(999, 22) && holds(900, 22) && holds(899, 25));
  const app = text('../src/app.ts'), actors = text('../src/game/actors.ts'); check('oyun kayda çizdiği herkesi verir, hakemler 22. sıradan başlar', app.split('tape.push(').length === app.split('tape.push(A.ball, A.a)').length && /S\.refs\.forEach\(\(r, i\) => \{ const a = this\.a\[22 \+ i\]/.test(actors));
}

// ------------------------------------------------------------------ goals of real matches, by the scripted player
const goals: { e: Goal; same22: boolean }[] = [], shown: { name: string; screen: string; was: Seen; now: Seen; kept: boolean; /** the first angle, or a second one after the same first: that one has to look from another side */ free: boolean }[] = [], crossed: { was: Seen; now: Seen[] }[] = [], cost = { was: [] as number[], now: [] as number[] }, second = { was: 0, now: 0 };
/** every goal with two angles: how far apart the ball sees the two lenses at the strike, degrees, and is it another kind of angle? */
const pairs: { name: string; screen: string; deg: number; other: boolean }[] = [], bearing = (T: Tape, m: Strike, k: Take) => { const e = k.eye(m.hit - k.from), b = T.ball(m.hit); return new Vector3(e.x - b.x, 0, e.z - b.z); };
/** The referee runs across in front of the lens that was chosen without him, so many metres away from it, and in this frame he is right between it and the ball: the goal after the corner in the 58th minute */
const AHEAD = 2.2, /** in a wider window that much nearer: he takes up the same share of its width */ ahead = (aspect: number) => AHEAD * Math.min(1, WIDE / aspect);
function crossing(T: Tape, k: Take, when: number, on: number): Tape {
  const e = k.eye(when - k.from), b = T.ball(when), l = hypot(b.x - e.x, b.z - e.z), ux = (b.x - e.x) / l, uz = (b.z - e.z) / l, path = (f: number): Spot => { const o = ((f - when) / 60) * 3; return [e.x + ux * on + uz * o, e.z + uz * on - ux * o]; };
  return Object.create(T, { man: { value: (f: number, i: number) => (i === PLAYERS ? path(f) : T.man(f, i)) } });
}
/** Whoever dodges one back must not end up behind the next. Somebody gets into the look to the ball when it has just gone in, BEFORE metres in front of it and for PASSES frames to each side of that moment; then somebody else does the same to the angle that was chosen because of him, and so on. The rest of the time they are where they were, far away */
const DODGES = 3, BEFORE = 1.6, PASSES = 3;
function passing(T: Tape, m: Strike, k: Take, id: number): Tape {
  const at = (f: number): Spot => { const e = k.eye(f - k.from), b = T.ball(f), l = hypot(e.x - b.x, e.z - b.z); return [b.x + ((e.x - b.x) / l) * BEFORE, b.z + ((e.z - b.z) / l) * BEFORE]; };
  return Object.create(T, { man: { value: (f: number, i: number) => (i === id && Math.abs(f - m.line - 2) <= PASSES ? at(f) : T.man(f, i)) } });
}
/** and nobody can dodge this: so many of them shoulder to shoulder, one metre around the ball on the side of the pitch, for the whole moment on the line */
const RING = 10;
function ringed(T: Tape, m: Strike, ids: number[]): Tape {
  return Object.create(T, { man: { value: (f: number, i: number): Spot => { const n = ids.indexOf(i); if (n < 0 || n >= RING || Math.abs(f - m.line - 3) > 7) return T.man(f, i); const b = T.ball(f), a = ((n + 0.5) / RING) * Math.PI; return [b.x - m.s * Math.sin(a), b.z + Math.cos(a)]; } } });
}
/** can = there is a place from which the ball is free, visible() */
const dodged: { name: string; was: Seen; now: Seen[]; can: boolean }[] = [], cornered: { name: string; now: Seen[]; secs: number; can: boolean }[] = []; let cleared = 0;
/** both of them, for one goal on one screen, and once more without them. K = how it is shown without them */
function crowd(T: Tape, m: Strike, big: boolean, aspect: number, name: string, K: Take[]) {
  const b = T.ball(m.line), away = (i: number) => { const [x, z] = T.man(m.line, i); return hypot(x - b.x, z - b.z); }, ids = Array.from({ length: PLAYERS }, (_, i) => i).filter((i) => i !== m.who && i !== m.gk).sort((p, q) => away(q) - away(p)); let C = T, k = K[0];
  for (let n = 0; n < DODGES; n++) { C = passing(C, m, k, ids[n]); const was = watch(C, m, k, aspect), next = plan(C, m, aspect, big); dodged.push({ name: `${name}, ${n + 1}. kişi`, was, now: next.map((q) => watch(C, m, q, aspect)), can: visible(C, m) }); k = next[0]; }
  const R = ringed(T, m, ids), all = plan(R, m, aspect, big); cornered.push({ name, now: all.map((q) => watch(R, m, q, aspect)), secs: Math.min(...all.map((q) => q.secs)), can: visible(R, m) });
  if (same(plan(T, m, aspect, big), K)) cleared++;
}
/** The windows every goal is shown in: how wide the screen is, and the angle of the goal before, which the game does not like to show again */
const SCREENS: [name: string, aspect: number][] = [['16:9', WIDE], ['4:3', 4 / 3], ['yatık telefon', 19.5 / 9], ['dik telefon', 9 / 19.5]], LASTS = ['', 'side', 'behind', 'front'];
/** The control group: for every goal and window all officials stand still, in the one of these places on the pitch that is furthest outside the pictures chosen without them. At least CLEAR radians outside and FAR metres from the lens */
const CLEAR = Math.PI / 18, FAR = 8, CREW = 3, PLACES: Spot[] = Array.from({ length: 11 * 7 }, (_, i) => [((i % 11) / 5 - 1) * F.HX, (Math.floor(i / 11) / 3 - 1) * F.HZ]);
const control: { name: string; men: number; off: number; near: number; kept: boolean }[] = [];
/** how far outside these pictures the officials on the tape stay from head to foot, radians from the circle through the corners of the picture, and how near they come to the lens. Every frame counts */
function outside(T: Tape, takes: Take[], aspect: number) {
  let off = Math.PI, near = 99; for (const k of takes) for (let i = 0; i < k.n; i++) {
    const f = k.from + i, edge = Math.atan(k.at(i, P, L) * hypot(aspect, 1)); L.sub(P);
    for (let q = PLAYERS; q < T.men(f); q++) { const [x, z] = T.man(f, q); near = Math.min(near, hypot(x - P.x, z - P.z)); for (const y of [0, 0.95, 1.9]) off = Math.min(off, L.angleTo(v.set(x, y, z).sub(P)) - edge); }
  }
  return { off, near };
}
function apart(T: Tape, takes: Take[], aspect: number) {
  let best = { tape: T, off: -Math.PI, near: 0 }; for (const spot of PLACES) { const tape = Object.create(T, { man: { value: (f: number, i: number) => (i < PLAYERS ? T.man(f, i) : spot) } }) as Tape, o = outside(tape, takes, aspect); if (o.near > FAR && o.off > best.off) best = { tape, ...o }; }
  return best;
}
function told(e: Goal, big: boolean, T: Tape, m: Strike) {
  // the same goal on a tape that has never seen an official, as the other tools record it
  const old = blind(T), only = new Tape(); for (let f = T.first; f < T.total; f++) only.push(T.ball(f), Array.from({ length: PLAYERS }, (_, i) => { const [x, z] = T.man(f, i); return { x, z }; })); goals.push({ e, same22: same(plan(old, m, WIDE, big), plan(only, { ...m, hit: m.hit - T.first, line: m.line - T.first }, WIDE, big)) });
  for (const [screen, aspect] of SCREENS) for (const last of LASTS) {
    const name = `${goals.length}. gol, ${screen}, önceki açı ${last || 'yok'}`, time = (t: Tape, to: number[]) => { const t0 = performance.now(), k = plan(t, m, aspect, big, last); to.push(performance.now() - t0); return k; }, was = time(old, cost.was), now = time(T, cost.now); second.was += was.length - 1; second.now += now.length - 1;
    if (now[1]) pairs.push({ name, screen, deg: (bearing(T, m, now[0]).angleTo(bearing(T, m, now[1])) * 180) / Math.PI, other: now[0].angle !== now[1].angle });
    now.forEach((k, i) => { const q = was[i] ?? was[0]; shown.push({ name: `${name}, ${k.angle}.${i + 1}`, screen, was: watch(T, m, q, aspect), now: watch(T, m, k, aspect), kept: place(k) === place(q), free: !i || place(now[0]) === place(was[0]) }); });
    const { tape, off, near } = apart(T, was, aspect); control.push({ name, men: tape.men(m.line) - PLAYERS, off, near, kept: same(was, plan(tape, m, aspect, big, last)) });
    // on the line, and once more when the ball lies in the net. Only where the look to the ball goes through him: from further up it passes over his head
    const k = was[0], on = ahead(aspect); for (const when of [m.line, m.line + 18]) { if (when > k.from + k.n - 5) continue; const e = k.eye(when - k.from), b = T.ball(when); if (lerp(e.y, b.y, on / hypot(b.x - e.x, b.z - e.z)) > 1.7) continue; const C = crossing(T, k, when, on); crossed.push({ was: watch(C, m, k, aspect), now: plan(C, m, aspect, big, last).map((q) => watch(C, m, q, aspect)) }); }
    if (!last) crowd(T, m, big, aspect, `${goals.length}. gol, ${screen}`, now);
  }
}
/** Plays on and records as app.ts does; every goal is shown again as soon as everything an angle can show is on the tape. bot = who has the buttons. move = only until the ball is dead or in once more after the first kick */
function play(S: Sim, steps: number, bot: ((I: Input) => void) | null, move = false) {
  const T = new Tape(), I = newInput(); let kicked = false, seq: { e: Goal; m: Strike; big: boolean; party: Party } | null = null;
  for (let i = 0; i < steps && S.phase !== 'full' && !S.so; i++) {
    if (!seq) bot?.(I); seq?.party.step(DT); S.step(DT, seq ? idle : I); for (const b of BTNS) I[b].pressed = I[b].released = false;
    for (const e of S.events) {
      if (e.e === 'kick') { T.kick(e.p.id); kicked = true; } if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set?.kind !== 'throwin'))) T.cut();
      if (e.e === 'goal') { const s = Math.sign(S.ball.x), hero = e.own ? S.mates(e.team).find((p) => p.idx)! : e.by; seq = { e, m: T.strike(e, s, S.gk(1 - e.team).id), big: weight(e, S, 1) >= GREAT, party: new Party(S, hero, e.team, s, 'roar', '') }; }
    } S.events.length = 0; T.push(S.ball, [...S.ps, ...S.refs]);
    if (seq && T.total > seq.m.line + 60) { const own = dice; dice = new Rng(9); told(seq.e, seq.big, T, seq.m); dice = own; if (move) return; S.afterGoal((1 - seq.e.team) as 0 | 1); S.events.length = 0; T.cut(); seq = null; }
    if (S.phase === 'half') { if (S.next === 'shootout') return; S.nextHalf(); T.cut(); } if (move && kicked && S.phase === 'dead') return;
  }
}
const BOT = text('./bot.js'), idle = newInput(); W.window = W;
for (let g = 0; g < GAMES; g++) { dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), game = (W.__game = { S, ctl: {} as any }); (0, eval)(BOT); S.setPhase('kickoff'); play(S, 60 * 500, (I) => game.ctl.bot(I)); }
// Corners between two computers, every end and flag in turn. The referee has come up with the attack, from there he goes where the match sends him
const inPlay = goals.length; for (let n = 0; n < CORNERS; n++) {
  dice = new Rng(n); const d = n % 2 ? -1 : 1, sg = n % 4 < 2 ? -1 : 1, S = new Sim({ half: 6000, difficulty: 0.76, seed: 7100 + n * 31, human: false }, [0.8, 0.8]), gx = d * F.HX; S.dir = [d, -d]; S.set = null; S.setPhase('play');
  for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, gx * 0.8, sg * 20, !p.team); } S.refs[0].x = gx - d * 11; S.refs[0].z = sg * 7; S.dead('corner', 0, gx - d * 0.35, sg * (F.HZ - 0.35)); S.events.length = 0; play(S, 60 * 15, null, true);
}

// ------------------------------------------------------------------
const was = shown.map((s) => s.was), now = shown.map((s) => s.now), wall = crossed.map((s) => s.was), open = crossed.flatMap((s) => s.now);
console.log(`\n2. GERÇEK GOLLER  ${GAMES} maçta ${inPlay}, ${CORNERS} kornerde ${goals.length - inPlay} gol (${goals.filter((g) => g.e.how === 'header').length} kafa), ${shown.length} açı\n     önce:  ${row(was)}\n     şimdi: ${row(now)}`);
for (const [screen] of SCREENS) { const L = shown.filter((s) => s.screen === screen), a = L.map((s) => s.was), b = L.map((s) => s.now); console.log(`     ${screen.padEnd(14)} ${String(L.length).padStart(3)} açı, ${String(pairs.filter((p) => p.screen === screen).length).padStart(2)} golde iki; çizgide birinin arkasında top ${sum(a, 'lost').toFixed(1)} > ${sum(b, 'lost').toFixed(1)}, kaleci ${sum(a, 'man').toFixed(1)} > ${sum(b, 'man').toFixed(1)} sn`); }
check('yeterince örnek, kornerden kafa golü de var', inPlay > 5 && goals.slice(inPlay).some((g) => g.e.how === 'header') && shown.length > 100); check('hakem resmi kaplamaz, çizgide topu ve kaleciyi örtmez, çekim ortasında silinmez', now.every((s) => fine(s) && !s.gk), `en çok ${pct(most(now.map((s) => s.share)))}`);
console.log(`\n3. HAKEM ALÇAK MERCEĞİN TAM ÖNÜNDEN GEÇERKEN  ${crossed.length} gol ve pencere\n     önce:  ${row(wall)}\n     şimdi: ${row(open)}`);
check('eski açıyı gerçekten kapatır', crossed.length > 30 && wall.every((s) => s.wall > 0), `ortanca ${pct(mid(wall.map((s) => s.share)))}, ${mid(wall.map((s) => s.wall)).toFixed(1)} sn`); check('yeni açılarda önü ve top açık, kimse silinmez', open.every(fine), `en çok ${pct(most(open.map((s) => s.share)))}`); check('kaleci çok seyrek ve kısa örtülür', count(open, 'gk') <= open.length * 0.02 && most(open.map((s) => s.gk)) < 0.4, `${open.length} açının ${count(open, 'gk')} tanesinde, en uzunu ${most(open.map((s) => s.gk)).toFixed(1)} sn`);
console.log('\n4. TEKRARIN KENDİSİ');
const clear = shown.filter(({ was: s, free }) => free && !s.share && s.near > 2.7); check('22 kişilik kayıtta seçim, hakemi hiç bilmeyenle birebir aynı', goals.every((g) => g.same22));
// how often the referee happens to be out of the way is up to the matches: all of those count, however many. The control group does not depend on it
check('doğal gollerde hakem yolda değilse açı değişmez', clear.length > 0 && clear.every((s) => s.kept), `${clear.filter((s) => s.kept).length}/${clear.length}, bakılan ${shown.length} açıdan`);
{
  const all = goals.length * SCREENS.length * LASTS.length, aside = control.filter((s) => s.men === CREW && s.off > CLEAR && s.near > FAR), kept = aside.filter((s) => s.kept), rest = (l: typeof control) => { const r = control.filter((s) => !l.includes(s)).map((s) => s.name); return r.length ? `; olmayan: ${r.slice(0, 5).join(' | ')}${r.length > 5 ? ` ve ${r.length - 5} tane daha` : ''}` : ''; };
  check('kontrol: her golde ve pencerede üç hakem de sabit, hep kadrajın dışında', control.length === all && aside.length === all, `${aside.length}/${all} (${goals.length} gol × ${SCREENS.length} ekran × ${LASTS.length} önceki açı), kadraja en az ${Math.round((Math.min(...control.map((s) => s.off)) * 180) / Math.PI)} derece, merceğe en az ${Math.min(...control.map((s) => s.near)).toFixed(1)} m${rest(aside)}`);
  check('kontrol: hepsinde açı hakemsiz seçimle birebir aynı', kept.length === all, `${kept.length}/${all}${rest(kept)}`);
}
check('özel golün ikinci açısı kalır', second.was > 0 && second.now >= second.was * 0.9, `${second.was} > ${second.now}`); { const L = pairs.filter((p) => !p.other || p.deg < 30 - 0.01); check('ikinci açı gerçekten başka yerden', pairs.length > 0 && !L.length, `${pairs.length} golde, topa göre en az ${Math.min(...pairs.map((p) => p.deg)).toFixed(0)} derece ayrı${L.length ? `; ${L.slice(0, 5).map((p) => p.name).join(' | ')}` : ''}`); } check('top her karede resimde', [...now, ...open].every((s) => !s.out)); {
  const [a, b, c, d] = [was, now, wall, open].map((l) => sum(l, 'lost')), worst = [...shown].sort((p, q) => q.now.lost - p.now.lost)[0]; check('hakemin yerine bir oyuncu topu kapatmaz', b <= a, `çizgide herhangi birinin arkasında ${a.toFixed(1)} > ${b.toFixed(1)} sn, en uzunu ${worst.now.lost.toFixed(2)} (${worst.name})`);
  // by the second alone the lens that got out of his way left 3.6 of 22.7 seconds behind a player, a sixth
  check('hakem önden geçerken de kapatmaz: en çok onda biri kalır', c > 0 && d <= c * 0.1, `${c.toFixed(1)} > ${d.toFixed(1)} sn`);
} check('seçim hafif kalır', mid(cost.now) < mid(cost.was) * 1.5, `ortanca ${mid(cost.was).toFixed(1)} > ${mid(cost.now).toFixed(1)} ms`);
{
  const hid = dodged.filter((d) => d.was.lost > 0.1), behind = hid.filter((d) => d.now[0].lost > 0.1), names = (l: { name: string }[]) => (l.length ? `; ${l.slice(0, 5).map((d) => d.name).join(' | ')}${l.length > 5 ? ` ve ${l.length - 5} tane daha` : ''}` : ''), secs = (l: Seen[]) => sum(l, 'lost').toFixed(1);
  console.log(`\n5. TOPUN ÖNÜ KAPANIRSA  her golde ve ekranda art arda ${DODGES} kişi, her biri bir önceki yüzünden seçilen açının önüne`); check('seçilmiş açıyı gerçekten kapatır', hid.length > dodged.length * 0.5, `${hid.length}/${dodged.length}, ${secs(hid.map((d) => d.was))} sn`);
  // the same bound as for the two backs in tools/highlights.mjs
  check('yeni açı bir başkasının arkasına düşmez', behind.length <= hid.length * 0.04, `${behind.length}/${hid.length} golde 0,1 sn'den uzun, toplam ${secs(hid.map((d) => d.was))} > ${secs(hid.map((d) => d.now[0]))} sn${names(behind)}`); { const L = dodged.filter((d) => !d.now.every(fine)); check('ondan kaçarken hakemin arkasına da girmez', !L.length, `${L.length}/${dodged.length}${names(L)}`); } { const L = dodged.filter((d) => d.now.some((s) => s.out)); check('top yine her karede resimde', !L.length, `${L.length}/${dodged.length}${names(L)}`); }
  // the same bound again, but only where a lens is known to be possible: whoever hides the ball there could have been got round
  const could = [...hid, ...cornered].filter((d) => d.can), stuck = could.filter((d) => d.now[0].lost > 0.1), never = hid.length + cornered.length - could.length; check('topu açıkta gören gerçek bir yer varsa açı da açıktır', could.length > hid.length * 0.5 && stuck.length <= could.length * 0.04, `${stuck.length}/${could.length} golde yine kapalı; ${never} örnekte hiçbir yerden görünmüyor${names(stuck)}`);
  check('engel kalkınca ilk açılara döner', cleared === cornered.length, `${cleared}/${cornered.length}`);
  const shut = cornered.filter((d) => d.now[0].lost > 0.1), lame = cornered.filter((d) => !d.now.length || !(d.secs > 2) || d.now.some((s) => s.out)); check('geri dönüş: topun çevresinde açık yer yokken de gol gösterilir, top kadrajda', shut.length > cornered.length * 0.5 && !lame.length, `${cornered.length} golün ${shut.length} tanesinde kaçacak yer yok${names(lame)}`);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
