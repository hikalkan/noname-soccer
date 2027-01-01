// node --experimental-transform-types tools/take.ts [maç] - gol tekrarının kamerası (src/game/story.ts): gerçek maçların golleri, gerçek iskeletler, app.ts'nin sırası. "Önce" = highlight.ts'nin seçtiği açı, aynı kareler
// Golün hikayesi (şut, yolda dönen top, kaleciden ya da direkten seken top, asist) okunuyor mu; top ve golcü resimde mi; mercek kimsenin içinde ya da ağın arkasında mı; aynı gol her pencerede, her kare hızında ve atlanıp yeniden açıldığında aynı kamerayla mı anlatılıyor
// Yolda dönen ve seken toplar azdır: onlar için daha çok maç oynanır, yalnız böyle biten gollere bakılır
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { DEG, hypot, lerp, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { GREAT, plan, Tape, weight, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { APART, plain, read, strike, way, type Plot, type Story } from '../src/game/story.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, MATCHES = +(process.argv[2] ?? 10), MORE = MATCHES * 6, RARE = 8, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(); type V = THREE.Vector3;
const WINDOWS: [string, number][] = [['9:16', 9 / 16], ['4:3', 4 / 3], ['16:9', 16 / 9], ['21:9', 21 / 9], ['32:9', 32 / 9]], NAMES: Record<Plot, string> = { shot: 'şut', turned: 'yolda dönen', rebound: 'seken', assist: 'asist' };
let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(70)} ${note}`); }, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), top = (a: number[]) => Math.max(0, ...a);

// the real Actors with real bones; only skin and canvas are left out, as in tools/partycam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

// ------------------------------------------------------------------ the matches
/** a goal: in which match and step, and what the match itself says about it: did somebody touch the ball after the strike, or was it saved or off the wood just before? */
interface Goal { match: number; step: number; truth: 'turned' | 'rebound' | '' }
/** Plays match g to its end or until `done`. From step `eyes` on there are bodies, a tape and a Director for every window that looks on; goal = told one second after each goal */
function play(g: number, eyes: number, goal: (o: { S: Sim; A: any; tape: Tape; m: Strike; big: boolean; at: Goal; eye: Eye[] }) => boolean) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), I = newInput(), game = (G.__game = { S, ctl: {} as any }), aside = <T>(f: () => T) => { const own = dice; dice = new Rng(9); const x = f(); dice = own; return x; }; (0, eval)(BOT); S.setPhase('kickoff');
  /** a touch the eye can see: it takes or gives the ball a good part of its pace */ let vx = 0, vz = 0; const seen = () => hypot(S.ball.vx - vx, S.ball.vz - vz) > 0.35 * hypot(vx, vz);
  let A: any = null, eye: Eye[] = [], tape = new Tape(), turn = -1, wait = 0, o: { m: Strike; big: boolean; at: Goal } | null = null; const cut = () => { tape.cut(); A?.sync(true); };
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (!A && t >= eyes) aside(() => { A = new Actors(S, TEAM, TEAM); A.sync(true); tape = new Tape(); turn = -1; eye = WINDOWS.map(([, a]) => make(A, a)); for (const { D } of eye) D.cut('play'); });
    A?.prev(); if (!o) game.ctl.bot(I); S.step(DT, o ? IDLE : I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of S.events) {
      if (e.e === 'kick') tape.kick(e.p.id); if ((e.e === 'save' && !e.caught) || e.e === 'block' || e.e === 'post') { if (seen()) turn = tape.total; } if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set!.kind !== 'throwin'))) cut();
      if (e.e === 'goal') { const s = Math.sign(S.ball.x), m = tape.strike(e, s, S.gk((1 - e.team) as 0 | 1).id); wait = 60; o = { m, big: weight(e, S, 1) >= GREAT, at: { match: g, step: t, truth: turn > m.hit + 3 ? 'turned' : turn > m.hit - 50 && turn < m.hit - 5 ? 'rebound' : '' } }; for (const { D } of eye) { D.goalX = s * F.HX; D.gz = S.ball.z; D.cut('net'); } }
    } S.events.length = 0; vx = S.ball.vx; vz = S.ball.vz;
    if (A) aside(() => { A.update(DT, 1, CAM, t * DT, 900); A.record(); tape.push(A.ball, A.a); for (const { D } of eye) D.update(DT, S, t * DT); }); else tape.push(S.ball, S.ps);
    if (o && --wait < 0) { const q = o, done = aside(() => goal({ S, A, tape, eye, ...q })); if (done) return; S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); cut(); for (const { D } of eye) D.cut('play'); o = null; turn = -1; }
    if (S.phase === 'half') { if (S.next === 'shootout') return; S.nextHalf(); cut(); }
  }
}

// ------------------------------------------------------------------ what is on the screen
type Eye = { cam: THREE.PerspectiveCamera; D: Director }; const make = (A: any, aspect: number): Eye => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300); return { cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; };
/** what can be in front of the ball: from joint to joint, how thick */
const LIMB: [string, string, number][] = [['hips', 'chest', 0.16], ['chest', 'head', 0.13], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.05], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.06]] as const).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
/** One angle as it was on the screen. out, cut = pictures without the ball, or with the scorer cut off at the strike; near = metres from the lens to the nearest body; net = pictures from behind the goal, or through post and netting; hid = seconds in which somebody hides the ball until it is in; turn = degrees a second, jolt = by how much that changes from one picture to the next; face = degrees beside where the scorer looks, in the first picture; path = the lens every half second */
interface View { out: number; cut: number; near: number; net: number; hid: number; turn: number; jolt: number; face: number; path: V[] }
interface Shown { goal: number; at: Goal; win: string; n: number; story: Story; before: number; after: number; moved: boolean; was: View; now: View; same: boolean; apart: number; ms: number; hit: boolean }
const shown: Shown[] = []; let goals = 0, touched = 0, fps = 0;

/** runs an angle as app.ts does, for `secs` of it at most, and measures the pictures */
function run(S: Sim, A: any, { cam, D }: Eye, k: Take, m: Strike, dt: number, secs = Infinity): View {
  const v: View = { out: 0, cut: 0, near: 99, net: 0, hid: 0, turn: 0, jolt: 0, face: 0, path: [] }, dir = new V3(), was = new V3(), J = (a: any, n: string, y = 0): V => { const q: V = A.joint(a, a.view.rig.idx[n], new V3()); q.y += y; return q; }, edge = (q: V) => { q.project(cam); return q.z > 1 ? 9 : Math.max(Math.abs(q.x) / 0.97, Math.abs(q.y) / 0.88); }, half = Math.round(0.5 / dt); let last = -1; D.take = k; D.cut('replay');
  for (let i = 0; i * dt < Math.min(k.secs, secs); i++) {
    const fr = k.frame(i * dt), f = k.from + fr; D.frame = fr; A.play((A.total - 1 - f) / 60, cam, 1080); D.update(dt, S, 0); const P = cam.position, b: V = A.ball, l = P.distanceTo(b), lx = (b.x - P.x) / l, lz = (b.z - P.z) / l; if (i % half === 0) v.path.push(P.clone());
    if (edge(b.clone()) > 1) v.out++; if (Math.abs(f - m.hit) < 6) { const w = A.a[m.who]; if (Math.max(edge(J(w, 'head', 0.15)), edge(J(w, 'footL')), edge(J(w, 'footR'))) > 1) v.cut++; }
    if (m.s * P.x > F.HX - 1.5) v.net++; else if (m.s * b.x > F.HX + 0.06) { const u = (m.s * F.HX - P.x) / (b.x - P.x); if (Math.abs(lerp(P.z, b.z, u)) > F.GW - 0.08 || lerp(P.y, b.y, u) > F.GH - 0.08) v.net++; }
    const ray = new THREE.Ray(P.clone(), b.clone().sub(P).normalize()), on = new V3(); let hid = false; for (const a of A.a) { const r = a.view.root.position, x = r.x - P.x, z = r.z - P.z, d = hypot(x, z); v.near = Math.min(v.near, d); if (hid || f > m.line + 9 || d > l + 1 || Math.abs(x * lz - z * lx) > 1) continue; hid = LIMB.some(([p, q, r]) => Math.sqrt(ray.distanceSqToSegment(J(a, p), J(a, q), on)) < r && on.distanceTo(P) < l - 0.2); } if (hid) v.hid += dt;
    if (!i) { const r = A.a[m.who].view.root; v.face = Math.abs(wrapPi(Math.atan2(P.x - r.position.x, P.z - r.position.z) - r.rotation.y)) / DEG; }
    cam.getWorldDirection(dir); const t = i ? dir.angleTo(was) / DEG / dt : -1; v.turn = Math.max(v.turn, t); if (last >= 0) v.jolt = Math.max(v.jolt, Math.abs(t - last)); last = t; was.copy(dir);
  }
  return v;
}
const far = (a: V[], b: V[]) => top(a.map((p, i) => (b[i] ? p.distanceTo(b[i]) : 0))), state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.rng.s, S.ps.map((p) => [p.x, p.z, p.vx, p.vz, p.face, p.clip, p.t])]);
/** one goal in every window: as highlight.ts has it, by a Director who has not looked on and so knows no story, and as it is shown */
function tell({ S, A, tape, m, big, at, eye }: { S: Sim; A: any; tape: Tape; m: Strike; big: boolean; at: Goal; eye: Eye[] }) {
  const before = state(S); goals++; WINDOWS.forEach(([win, aspect], w) => {
    const E = eye[w], old = make(A, aspect); let last: Take | null = null; for (const [n, k] of plan(tape, m, aspect, big).entries()) {
      A.play((A.total - 1 - k.from) / 60, E.cam, 1080); const t0 = performance.now(); E.D.take = k; E.D.frame = 0; E.D.cut('replay'); E.D.update(DT, S, 0); const ms = performance.now() - t0, q: Take = (E.D as any).shown, story = read(tape, k), now = run(S, A, E, k, m, DT);
      // skipped on the way and begun again, and at another frame rate
      run(S, A, E, k, m, DT, 0.3); E.D.cut('play'); const again = run(S, A, E, k, m, DT, 1.2), same = far(again.path, now.path) === 0 && (E.D as any).shown === q && q.from === k.from && q.n === k.n && q.over === k.over && q.clock.every((c, i) => c === k.clock[i]); if (win === '16:9') for (const hz of [30, 144]) fps = Math.max(fps, far(run(S, A, E, k, m, 1 / hz).path, now.path));
      shown.push({ goal: goals, at, win, n, story, before: plain(tape, k, story, aspect), after: plain(tape, q, story, aspect), moved: q !== k, was: q === k ? now : run(S, A, old, k, m, DT), now, same, apart: last ? Math.abs(wrapPi(way(tape, q, m.hit) - way(tape, last, m.hit))) : Math.PI, ms, hit: strike(k) === m.hit }); last = q;
    }
  }); if (state(S) !== before) touched++;
}
const all: Goal[] = [], rare = (t: string) => all.filter((g) => g.match >= MATCHES && g.truth === t).slice(0, RARE); for (let g = 0; g < MORE && (g < MATCHES || rare('turned').length < RARE || rare('rebound').length < RARE); g++) play(g, Infinity, ({ at }) => { all.push(at); return false; });
const told = [...all.filter((g) => g.match < MATCHES), ...rare('turned'), ...rare('rebound')]; for (const q of told) play(q.match, q.step - 240, (o) => { if (o.at.step !== q.step) return false; tell(o); return true; });
if (!goals) throw Error('hiç gol olmadı');

// ------------------------------------------------------------------ what it was like
const moved = shown.filter((s) => s.moved), sum = (L: Shown[], f: (s: Shown) => number) => L.reduce((n, s) => n + f(s), 0), who = (L: Shown[], f: (s: Shown) => number, d = 1) => { if (!L.length) return '-'; const s = L.reduce((a, b) => (f(b) > f(a) ? b : a)); return `en çok ${f(s).toFixed(d)} (gol ${s.goal}.${s.n + 1}, ${s.win})`; };
console.log(`\n${goals} gol, ${shown.length} çekim, ${moved.length} tanesi hikayesi için başka yerden\n\nhikaye        çekim  yeni yer  okunurluk önce > şimdi  top gizli sn önce > şimdi`);
for (const p of Object.keys(NAMES) as Plot[]) { const L = shown.filter((s) => s.story.plot === p); if (L.length) console.log(`${NAMES[p].padEnd(12)} ${String(L.length).padStart(6)} ${String(L.filter((s) => s.moved).length).padStart(9)} ${`${mean(L.map((s) => s.before)).toFixed(2)} > ${mean(L.map((s) => s.after)).toFixed(2)}`.padStart(24)} ${`${mean(L.map((s) => s.was.hid)).toFixed(2)} > ${mean(L.map((s) => s.now.hid)).toFixed(2)}`.padStart(25)}`); }
console.log('\n16:9, gol gol'); for (const s of shown) if (s.win === '16:9') console.log(`${String(s.goal).padStart(3)}.${s.n + 1} maç ${String(s.at.match).padEnd(3)} ${NAMES[s.story.plot].padEnd(12)} ${(s.at.truth && NAMES[s.at.truth]).padEnd(12)} okunurluk ${s.before.toFixed(2)} > ${s.after.toFixed(2)}  yüz ${s.was.face.toFixed(0).padStart(3)}° > ${s.now.face.toFixed(0).padStart(3)}°  gizli ${s.was.hid.toFixed(2)} > ${s.now.hid.toFixed(2)} sn  en yakın ${s.now.near.toFixed(1)} m${s.moved ? '  yeni yer' : ''}`);

console.log('\nHikaye'); ok('vuruş karesi bandın saatinden doğru okunur', shown.every((s) => s.hit), `${shown.filter((s) => !s.hit).length} yanlış`);
{ const L = shown.filter((s) => !s.n && s.at.truth), right = L.filter((s) => s.story.plot === s.at.truth), wrong = shown.filter((s) => !s.at.truth && /turned|rebound/.test(s.story.plot)); ok('dönen ve seken topların çoğu maçın dediği gibi okunur, başkası uydurulmaz', L.length > 0 && right.length >= L.length * 0.7 && wrong.length <= shown.length * 0.05, `${right.length} / ${L.length} çekim, uydurulan ${wrong.length}`); }
ok('düz şutta ve zaten okunan golde highlight.ts\'nin açısı kalır', shown.every((s) => s.n > 0 || !s.moved || (s.story.plot !== 'shot' && s.before <= 0.6))); { const L = moved.filter((s) => !s.n); ok('yer değişince hikaye belirgin daha iyi okunur', L.length > 0 && L.every((s) => s.after > s.before) && mean(L.map((s) => s.after)) > mean(L.map((s) => s.before)) + 0.3, `${mean(L.map((s) => s.before)).toFixed(2)} > ${mean(L.map((s) => s.after)).toFixed(2)}`); }
console.log('Kadraj'); { const L = moved.filter((s) => !s.n); ok('yeni yerde golcünün yüzü başta görünür', L.every((s) => s.now.face < 110) && mean(L.map((s) => s.now.face)) < 70, `ortalama ${mean(L.map((s) => s.was.face)).toFixed(0)}° > ${mean(L.map((s) => s.now.face)).toFixed(0)}°, ${who(L, (s) => s.now.face, 0)}`); } ok('top hiç resimden çıkmaz', sum(shown, (s) => s.now.out) === 0, who(shown, (s) => s.now.out, 0)); ok('golcü vuruşta tepeden tırnağa resimde, eskisinden kötü değil', sum(shown, (s) => s.now.cut) <= sum(shown, (s) => s.was.cut), `${sum(shown, (s) => s.now.cut)} kare, önce ${sum(shown, (s) => s.was.cut)}`);
ok('yeni yerde mercek kimsenin gövdesine girmez, en yakın 1,6 m', moved.every((s) => s.now.near > 1.6), `${Math.min(99, ...moved.map((s) => s.now.near)).toFixed(2)} m`); ok('kalenin arkasından, direğin ya da ağın içinden bakmaz', sum(shown, (s) => s.now.net) === 0, `${sum(shown, (s) => s.now.net)} kare`); ok('top yeni yerlerde daha çok gizlenmez', mean(moved.map((s) => s.now.hid)) <= mean(moved.map((s) => s.was.hid)) + 0.02, `${mean(moved.map((s) => s.was.hid)).toFixed(3)} > ${mean(moved.map((s) => s.now.hid)).toFixed(3)} sn`);
console.log('Hareket'); ok('göz izleyebilir: yeni yerde saniyede en çok 150 derece', moved.every((s) => s.now.turn < 150), who(moved, (s) => s.now.turn, 0)); ok('sarsılmaz: yeni yerde bir kareden ötekine en çok 9 derece/sn', moved.every((s) => s.now.jolt < 9), who(moved, (s) => s.now.jolt));
console.log('Düzen'); ok('aynı kareler, aynı hız, aynı sayıda kesme; atlanıp açılınca aynı kamera', shown.every((s) => s.same)); ok('30, 60 ve 144 fps aynı yerden bakar, en çok 5 cm fark', fps < 0.05, `${(fps * 100).toFixed(1)} cm`); ok('yeni yer, golün öteki açısından en az 30 derece ayrı', shown.every((s) => s.apart > APART - 1e-6), `${shown.filter((s) => s.apart <= APART - 1e-6).length} yakın`);
{ const L = shown.map((s) => s.ms).sort((a, b) => a - b), at = (u: number) => L[Math.floor((L.length - 1) * u)]; ok('seçim kısa sürer', at(0.95) < 60, `ortanca ${at(0.5).toFixed(1)}, yüzde 95 ${at(0.95).toFixed(1)}, en çok ${at(1).toFixed(1)} ms`); } ok('simülasyona ve zarlara dokunmaz', touched === 0);
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
