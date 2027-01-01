// node --experimental-transform-types tools/panorama.ts [matches] - the panorama, the fourth match camera (src/game/panorama.ts): both touchlines are always in the picture, so the lens only ever goes along the pitch
// 1. what it shows: the lines, both goals, how large the men are, and with the real stadium and its own shader that nothing stands in the way   2. whole matches: ball, men, room to run into, calm, a ball that has gone out
// 3. the same way at 30, 60 and 144 pictures a second   4. into it and out of it   5. nothing else has changed: the three other cameras, every other shot, the match   6. how it is chosen and remembered
// The exit code is 1 when one of the checks fails. The other three cameras have a test of their own, tools/eyesight.ts
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { clamp, damp, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { Follow } from '../src/game/follow.ts';
import type { Side } from '../src/game/people.ts';
import { Retrieve } from '../src/game/retrieve.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { CAMERAS, DEFAULTS, Preferences } from '../src/preferences.ts';
import { icon } from '../src/ui/icons.ts';
import { words } from '../src/ui/match-words.ts';
import { SETTING_WORDS } from '../src/ui/settingwords.ts';
import { assemble, compile, type Program } from './glsl.ts';

const T0 = Date.now(), DT = 1 / 60, LINES = 810, PAN = 3, N = +(process.argv[2] ?? 0) || 6, G = globalThis as any, ROOT = fileURLToPath(new URL('..', import.meta.url)); G.window = globalThis;
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? `  (${info})` : ''}`); }, head = (t: string) => console.log('\n' + t);
const at = (a: number[], k: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), pm = (x: number, n: number) => (1000 * x) / (n || 1), mix = (h: number, x: number) => Math.imul(h ^ Math.round(x * 1e6), 16777619), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type View = [name: string, zoom: number, aspect: number];
const HALLS: View[] = [['panorama 16:9', PAN, 16 / 9], ['panorama 4:3', PAN, 4 / 3], ['panorama 21:9', PAN, 21 / 9], ['panorama 3:4', PAN, 3 / 4]], VIEWS: View[] = [...HALLS, ['geniş 16:9', 2, 16 / 9], ['geniş 4:3', 2, 4 / 3]];

/** a camera with a screen of its own */
const make = (zoom: number, aspect: number, ball: THREE.Vector3, mode = 'play') => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.12, 900), world = { cam, nearCut: false, post: { setDof() {} }, focusShadows() {} }, D = new Director(world as never, { ball, a: [] } as never); D.zoom = zoom; D.cut(mode as never); return { cam, world, D }; };
const v = V(), dir = V(), away = (cam: THREE.Camera, x: number, y: number, z: number) => -v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse).z, see = (cam: THREE.Camera, x: number, y: number, z: number) => v.set(x, y, z).project(cam);
/** Where the touchline at z runs from one edge of the picture to the other, -1 = the bottom and 1 = the top: the two ends of what is seen of it */
const line = (cam: THREE.PerspectiveCamera, z: number) => { const w = away(cam, cam.position.x, 0, z) / cam.projectionMatrix.elements[0]; return [-1, 1].map((s) => see(cam, cam.position.x + s * w, 0, z).y); };
const pitchOf = (cam: THREE.Camera) => { cam.getWorldDirection(dir); return [Math.atan2(dir.x, -dir.z), Math.asin(dir.y)]; };

// ------------------------------------------------------------------ matches: whoever plays them and the clock of app.ts, as in tools/eyesight.ts
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** somebody with a pad. `runs` = while his mate has the ball he goes in front of it to be played */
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
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
interface Play { title: string; seed: number; seats?: readonly Side[]; runs?: boolean }
const ALONE: Play = { title: 'TEK KİŞİ', seed: 640 }, VERSUS: Play = { title: 'KARŞILIKLI', seed: 300, seats: [0, 1] }, RUNS: Play = { title: 'AYNI TAKIM', seed: 500, seats: [0, 0], runs: true };
class Match {
  readonly S: Sim; ts = 1; private I = newInput(); private bot: ((I: Input) => void) | null = null; private hands: Hand[]; private stop = 0; private slow = 0; private want = 1; private phase = '';
  constructor(g: number, { seed, seats, runs = false }: Play) {
    const foe = 1 + (g % 4), rnd = new Rng(900 + g); Math.random = () => rnd.next(); this.hands = [1, 2].map((n) => new Hand((seed + g) * 7 + n, runs && n === 2));
    this.S = new Sim({ half: 80, difficulty: 0.76, seed: seed + g, human: true, style: STYLES[foe], seats }, [0.8, 0.8]); if (!seats) { G.__game = { S: this.S, ctl: {} }; (0, eval)(BOT); this.bot = G.__game.ctl.bot; } this.S.setPhase('kickoff');
  }
  /** seconds of the match that go by in the next picture */
  tick() { if (this.stop > 0) { this.stop -= DT; this.ts = 0.03; } else if (this.slow > 0) { this.slow -= DT; this.ts = damp(this.ts, this.want, 24, DT); } else this.ts = damp(this.ts, 1, 7, DT); return DT * this.ts; }
  private warp(stop: number, slow = 0, want = 1) { this.stop = Math.max(this.stop, stop); if (slow) { this.slow = slow; this.want = want; } }
  /** one step. cut = the picture begins anew here; punch, shake = what app.ts does to the lens */
  step() {
    const { S, I } = this; let punch = 0, shake = 0; if (this.bot) { this.bot(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; } else S.step(DT, S.people.all.map((c, i) => this.hands[i].step(S, c)));
    const cut = S.phase !== this.phase && (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set!.kind !== 'throwin')); this.phase = S.phase;
    for (const e of S.events) {
      if (e.e === 'kick') { if (['shot', 'volley', 'bicycle', 'clear'].includes(e.kind)) { punch = e.power * 0.35; shake += 0.12 + e.power * 0.3; } if (e.hot) this.warp(0.11, 0.42, 0.32); else if (e.kind === 'chip') this.warp(0, 0.5, 0.5); }
      else if (e.e === 'beat') this.warp(0, 0.26, 0.42); else if (e.e === 'post') { this.warp(0.07, 0.5, 0.4); shake += 0.42; } else if (e.e === 'save') { this.warp(0.05); shake += 0.4; } else if (e.e === 'foul') shake += 0.55;
    }
    S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); const last = S.phase === 'half' && S.next === 'shootout'; if (S.phase === 'half' && !last) S.nextHalf(); return { live: !last && S.phase !== 'full', cut, punch, shake };
  }
}
/** a man as he stands at x, z, for a picture without a match */
const still = (x: number, z: number) => { const S: any = new Sim({ half: 110, difficulty: 0.76, seed: 3, human: false }, [0.8, 0.8]); S.phase = 'play'; S.set = null; Object.assign(S.ball, { x, z, y: F.BALL, vx: 0, vy: 0, vz: 0, owner: null }); return S as Sim; };

head('1. KADRAJ');
const placed = HALLS.map(([, zoom, aspect]) => { const ball = V(), q = make(zoom, aspect, ball); return { ...q, ball, put(x: number, z: number) { const S = still(x, z); ball.set(x, F.BALL, z); q.D.cut('play'); q.D.update(DT, S, 0); return S; } }; });
{
  const tall = (cam: THREE.PerspectiveCamera, x: number, z: number) => 50 * (see(cam, x, 1.8, z).y - see(cam, x, 0, z).y);
  HALLS.forEach(([name], i) => {
    const { cam, put } = placed[i]; let low = 1, top = -1, most = 0, goal = 0, ball = 0, px = 99; const seen = new Set<string>();
    for (let x = -50; x <= 50; x += 5) for (let z = -32; z <= 32; z += 8) {
      put(x, z); const [yaw, pitch] = pitchOf(cam), [a, b] = [line(cam, F.HZ), line(cam, -F.HZ)]; low = Math.min(low, ...a); top = Math.max(top, ...b); seen.add([cam.position.y, cam.position.z, yaw, pitch, cam.fov].map((n) => n.toFixed(6)).join()); see(cam, x, F.BALL, z); ball = Math.max(ball, Math.abs(v.x), Math.abs(v.y)); px = Math.min(px, (F.BALL * LINES * cam.projectionMatrix.elements[5]) / hypot(cam.position.x - x, cam.position.y, cam.position.z - z));
      if (Math.abs(x) === 50) for (const g of [-F.GW, F.GW]) for (const y of [0, F.GH]) for (const d of [0, F.GD]) { see(cam, Math.sign(x) * (F.HX + d), y, g); goal = Math.max(goal, Math.abs(v.x), Math.abs(v.y)); }
    }
    put(0, 0); const men = [32, 0, -32].map((z) => tall(cam, 0, z)), wide = [32, 0, -32].map((z) => away(cam, 0, 0, z) / cam.projectionMatrix.elements[0]); most = men[1];
    check(`${name}: iki taç çizgisi de resimde, kamera yalnız yana gider`, low > -0.95 && top < 0.95 && top > 0.3 && seen.size === 1, `yakın çizgi ${low.toFixed(2)}, uzak çizgi ${top.toFixed(2)}; ${seen.size} ayrı yükseklik, derinlik, eğim ve açı`);
    check(`${name}: top çizgideyken bile içeride ve görünür, kale ağıyla bütün`, ball < 0.93 && goal < 1 && px >= 4.85, `top ${ball.toFixed(2)}, kale ${goal.toFixed(2)}, en küçük top ${px.toFixed(2)} px`);
    console.log(`      adam boyu yakında, ortada, uzakta yüzde ${men.map((x) => x.toFixed(1)).join(' / ')}; yarım en ${wide.map((x) => x.toFixed(1)).join(' / ')} m`); if (i < 3) check(`${name}: adamlar geniş kameradakinden küçük değil`, most > 6.4, `ortada yüzde ${most.toFixed(1)}`);
  });
}
{ // the stadium as the GPU gets it, after tools/grandstand.ts: lines of sight through its real triangles, and what is left out of them the shader says itself
  registerHooks({ load(url, ctx, next) {
    if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
    if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
  } });
  const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  const { FRONT, Stadium } = await import('../src/render/stadium.ts'), { Crowd, BLOCKS } = await import('../src/render/crowd.ts'), { cards, FLAG, PERSON } = await import('../src/render/supporters.ts'), { TEAMS } = await import('../src/player/kit.ts');
  const stadium = new Stadium(); await stadium.init(new THREE.Scene()); const shells = stadium.group.children.slice(0, 6) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[], C = THREE.ShaderChunk as any;
  const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec3 normal; attribute vec2 uv;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; vec4 linearToOutputTexel(vec4 v){ return v; }\nvec4 graded(sampler2D t, vec2 p, vec2 a, vec2 b){ return texture2D(t, p); }\n';
  const wall = compile(assemble(FRAG + shells[0].material.fragmentShader.replaceAll('textureGrad(', 'graded('), C, {})), cut = wall.fn('cut'), folk = [cards(BLOCKS), PERSON, FLAG].map((s) => compile(assemble(VERT + s.vertex, C, {}), {}, 'vertex')), inWay = folk.map((p) => p.fn('inWay'));
  const tell = (eye: THREE.Vector3, near: boolean) => { for (const p of [wall, ...folk] as Program[]) { p.set('cameraPosition', eye.toArray()); p.set('uNearCut', near ? 1 : 0); } }, gone = (x: number, y: number, z: number) => { if (z < 0) return false; wall.set('vW', [x, y, z]); try { cut(); return false; } catch (e: any) { if (!e.discard) throw e; return true; } };
  const T: number[] = []; for (const m of [...shells, ...stadium.near.map((o) => (o.visible = false, null))]) { if (!m) continue; const p = m.geometry.attributes.position.array, ix = m.geometry.index!.array; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3]; T.push(p[a], p[a + 1], p[a + 2], p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]); } }
  /** metres to the first thing along the way d from o; Infinity = nothing but the sky */
  const meet = (o: THREE.Vector3, d: THREE.Vector3, from: number) => {
    let best = d.y < 0 ? -o.y / d.y : Infinity; for (let i = 0; i < T.length; i += 9) {
      const ax = T[i + 3], ay = T[i + 4], az = T[i + 5], bx = T[i + 6], by = T[i + 7], bz = T[i + 8], px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-12) continue; const sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (d.x * qx + d.y * qy + d.z * qz) / det; if (w < -1e-6 || u + w > 1 + 1e-6) continue; const t = (bx * qx + by * qy + bz * qz) / det; if (t > from && t < best && !gone(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) best = t;
    }
    return best;
  };
  const crowd = new Crowd(); crowd.build(new THREE.Scene(), TEAMS[0].kit, TEAMS[3].kit, 1); const list = (m: THREE.Mesh) => { const g = m.geometry as THREE.InstancedBufferGeometry, P = g.attributes.iP as THREE.BufferAttribute; return Array.from({ length: g.instanceCount }, (_, i) => V().fromBufferAttribute(P, i)).filter((p) => p.z > FRONT); }, near = [[0, list(crowd.mesh), 2.4], [2, list(crowd.flags), 4.3]] as const;
  const look = (cam: THREE.PerspectiveCamera, W: number, H: number) => { let block = 0, sky = 0; const way = V(), front = cam.getWorldDirection(V()), o = cam.position; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { way.set(((i + 0.5) / W) * 2 - 1, 1 - ((j + 0.5) / H) * 2, 0.5).unproject(cam).sub(o).normalize(); const t = meet(o, way, cam.near / way.dot(front)); if (t === Infinity) sky++; else { const g = way.y < 0 ? -o.y / way.y : Infinity, x = Math.abs(o.x + way.x * g), z = Math.abs(o.z + way.z * g); if (o.z + way.z * t > FRONT || (x < F.HX + 1 && z < F.HZ + 1 && t < g - 0.01)) block++; } } return { block, sky }; };
  const heads = (cam: THREE.PerspectiveCamera) => { let n = 0; for (const [i, L, tall] of near) for (const q of L) if ([0, tall / 2, tall].some((h) => { see(cam, q.x, q.y + h, q.z); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1; }) && !inWay[i]([q.x, q.y + tall, q.z])) n++; return n; };
  let block = 0, sky = 0, people = 0, pics = 0; HALLS.forEach((_, i) => { const { cam, world, put } = placed[i]; for (const x of [-50, -22, 0, 35, 50]) for (const z of [-30, 30]) { put(x, z); tell(cam.position, world.nearCut); const q = look(cam, 24, 14); block += q.block; sky += q.sky; people += heads(cam); pics++; } });
  check('tribün, pano, çatı, seyirci hiçbir pencerede sahanın önüne geçmez, stat deliksiz', !block && !sky && !people, `${pics} resim, ${T.length / 9} üçgen, engel ${block}, delik ${sky}, seyirci ${people}`);
  // on the way there from another camera the lens goes back into that stand
  let on = 0, holes = 0, n = 0; for (const [from, x, z] of [[0, 0, 10], [1, 44, 25], [2, -44, -20]] as const) { const S = still(x, z), ball = V(x, F.BALL, z), { cam, world, D } = make(from, 16 / 9, ball); for (let i = 0; i < 5; i++) D.update(DT, S, 0); D.zoom = PAN; for (let i = 0; i < 52; i++) { D.update(DT, S, 0); if (i % 6) continue; tell(cam.position, world.nearCut); const q = look(cam, 16, 9); on += q.block; holes += q.sky; n++; } } check('oraya giderken de önü açık', !on && !holes, `${n} resim, engel ${on}, delik ${holes}`);
}

// ------------------------------------------------------------------ whole matches
head('2. MAÇLAR');
const tally = () => ({ n: 0, low: 1, top: -1, out: 0, high: 0, edge: 0, px: 99, men: 0, gone: 0, team: 0, teamN: 0, tall: [] as number[], front: 0, frontN: 0, room: [] as number[], swing: 0, force: [] as number[], pan: [] as number[], moved: 0, lost: 0, throws: 0 });
type Tally = ReturnType<typeof tally>;
function film(play: Play, games: number, views: View[]) {
  const sums = views.map(tally); for (let g = 0; g < games; g++) {
    const M = new Match(g, play), S = M.S, B = S.ball, was = V(), now = V(), eyes = views.map(([, zoom, aspect], i) => { const ball = V(); return { a: sums[i], ball, ...make(zoom, aspect, ball), R: new Retrieve(), xs: [] as number[], fix: '', dir: 0, dirT: 0, last: V(), seen: false, set: null as unknown }; }); let acc = 0, live = true, run = 0, way = 0, vx = 0, turnT = 9;
    for (let t = 0; live && t < 60 * 500; t++) {
      let cut = false, punch = 0, shake = 0; for (acc += M.tick(); live && acc >= DT; acc -= DT) { was.copy(B as never); const q = M.step(); live = q.live; cut ||= q.cut; punch = Math.max(punch, q.punch); shake += q.shake; } now.copy(B as never); if (now.distanceTo(was) < 3) now.lerpVectors(was, now, acc / DT);
      const o = B.owner, out = S.set?.kind === 'throwin' && (S.phase === 'dead' || S.phase === 'setpiece') ? S.set : null, open = S.phase === 'play'; run = open && o && Math.abs(o.vx) > 4 && o.vx * way > 0 ? run + DT : 0; way = o?.vx ?? 0; if (Math.abs(B.vx) > 3) { if (B.vx * vx < 0) turnT = 0; vx = B.vx; } turnT += DT; /* as in tools/eyesight.ts */
      for (const q of eyes) {
        const { a, cam, D, R, ball } = q; ball.copy(now); if (R.p && R.set !== out) R.clear(); if (out && R.set !== out) { R.plan(S, out); a.throws++; } if (R.p) { const p = R.p; R.step(DT * M.ts, S, p.x, p.z, p.vx, p.vz, S.now, cam); if (out && (R.left > 0 || R.veiled)) R.ball(ball, S.now); }
        if (out && q.seen && q.set === out && !R.stray.on && ball.distanceTo(q.last) > 2.5) a.lost++;
        if (cut) D.cut('play'); if (punch) D.kick(punch); if (shake) D.shake(shake); D.update(DT, S, t * DT, M.ts); const e = cam.projectionMatrix.elements, pan = D.zoom === PAN; see(cam, ball.x, ball.y, ball.z); const X = v.x, Y = v.y; q.last.copy(ball); q.set = out; q.seen = Math.abs(X) < 0.97 && Math.abs(Y) < 0.97 && !(ball.z < -F.HZ - 5.2 && ball.y < 0.9);
        if (pan) { const [n, f] = [line(cam, F.HZ), line(cam, -F.HZ)]; a.low = Math.min(a.low, ...n); a.top = Math.max(a.top, ...f); const fix = [D.P.y, D.P.z, D.L.y, D.L.z, D.P.x - D.L.x, D.fovE].map((x) => x.toFixed(6)).join(); if (q.fix && fix !== q.fix) a.moved++; q.fix = fix; }
        if (!open) { q.xs.length = 0; q.dir = 0; continue; } a.n++; if (Math.abs(X) > 0.88) a.edge++; if (Math.abs(X) > 1 || Y < -1) a.out++; if (Y > 1) a.high++; a.px = Math.min(a.px, (F.BALL * LINES * e[5]) / ball.distanceTo(cam.position));
        for (const { man } of S.people.all) if (man !== o) { a.men++; see(cam, man.x, 0.4, man.z); if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) a.gone++; }
        if (t % 6 === 0) { for (const p of S.ps) { if (p.off) continue; const d = away(cam, p.x, 0, p.z); a.teamN++; see(cam, p.x, 0.9, p.z); if (d > 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) { a.team++; a.tall.push((50 * 1.8 * e[5] * Math.cos(pitchOf(cam)[1])) / d); } } }
        if (run > 0.9 && Math.abs(ball.x) < 26) { a.frontN++; const s = Math.sign(o!.vx); if (X * s < 0.02) a.front++; a.room.push(((1 - X * s) * away(cam, ball.x, ball.y, ball.z)) / e[0]); }
        const half = away(cam, D.L.x, 0, ball.z) / e[0]; q.xs.unshift(D.L.x); q.xs.length = Math.min(3, q.xs.length); if (q.xs.length > 2) { const [x, y, z] = q.xs, u = (x - y) / DT, d = Math.sign(u); a.force.push((Math.abs(x - 2 * y + z) / half) * 720); a.pan.push(Math.abs(u) / half); if (Math.abs(u) > 1) { if (q.dir && d !== q.dir && t - q.dirT < 45 && turnT > 0.8) a.swing++; q.dir = d; q.dirT = t; } }
      }
    }
  }
  const row = (name: string, f: (a: Tally) => string) => console.log(`    ${name.padEnd(38)}${sums.map((a) => f(a).padStart(15)).join('')}`), num = (f: (a: Tally) => number, d = 1) => (a: Tally) => f(a).toFixed(d);
  console.log(`  ${play.title}  ${games} maç, ${sums[0].n} kare\n${''.padEnd(42)}${views.map(([n]) => n.padStart(15)).join('')}`); row('adam boyu, resmin yüzdesi', num((a) => mean(a.tall))); row('resimdeki oyuncu, yüzde', num((a) => (100 * a.team) / a.teamN, 0)); row('kendi adamı dışarıda, ‰', num((a) => pm(a.gone, a.men))); row('koşanın önündeki yer, m', num((a) => mean(a.room))); row('önü arkasından geniş, yüzde', num((a) => (100 * a.front) / a.frontN, 0)); row('top en az, px', num((a) => a.px, 2)); row('üstten çıkan yüksek top, kare', num((a) => a.high, 0));
  row('top dönmeden dönen kamera, 1/dk', num((a) => (3600 * a.swing) / a.n)); row('sarsılma ‰999, 1280 çizgide px/kare²', num((a) => at(a.force, 0.999), 2)); row('hız ‰999, yarım en/sn', num((a) => at(a.pan, 0.999), 2)); row('taçta resimde kaybolan top', (a) => `${a.lost}/${a.throws}`);
  const H = sums.filter((_, i) => views[i][1] === PAN), W = sums[views.findIndex(([n]) => n === 'geniş 16:9')], W4 = sums[views.findIndex(([n]) => n === 'geniş 4:3')], /** each beside the wide camera in a window like its own; a tall one shows the same metres twice as large */ PAIR: [Tally, number][] = [[W, 1], [W4, 1], [W, 1], [W4, 2]];
  check('her karede iki çizgi de resimde, sarsıntıda bile', H.every((a) => a.low > -1 && a.top < 1), `en dışta ${Math.min(...H.map((a) => a.low)).toFixed(3)} ve ${Math.max(...H.map((a) => a.top)).toFixed(3)}`); check('yükseklik, enine yer, eğim ve açı hiç değişmez', H.every((a) => !a.moved)); check('top yanlardan ve alttan hiç çıkmaz, kenara yapışmaz', H.every((a) => !a.out && !a.edge)); check('yüksek top üstten çıkmaz', H.every((a) => pm(a.high, a.n) < 0.2), H.map((a) => a.high).join(', ')); check('top hiçbir yerde kaybolacak kadar küçülmez', H.every((a) => a.px >= 4.85), H.map((a) => a.px.toFixed(2)).join(', '));
  check('oyuncular geniş kameradakinden büyük, 16:9 resimde onun kadar oyuncu var', H.every((a) => mean(a.tall) > mean(W.tall)) && H[0].team / H[0].teamN > W.team / W.teamN - 0.03, `yüzde ${H.map((a) => mean(a.tall).toFixed(1)).join(', ')}; geniş ${mean(W.tall).toFixed(1)}`); check('koşanın önü açık, dik pencerede de çoğu zaman', H.every((a, i) => a.front > (i < 3 ? 0.85 : 0.5) * a.frontN), H.map((a) => `${((100 * a.front) / a.frontN).toFixed(0)}%`).join(', '));
  check('taçta top geniş kameradakinden sık kaybolmaz', H.every((a) => a.lost <= W.lost), H.map((a) => a.lost).join(', ') + `; geniş ${W.lost}`);
  /** fewer than so many a minute nobody sees, whatever the wide camera has */ const SELDOM = 1.5; check(`boşuna gidip gelmez (dakikada en çok ${SELDOM} ya da geniş kamera kadar), ondan çok sarsılmaz`, H.every((a, i) => (3600 * a.swing) / a.n <= Math.max(SELDOM, (3600 * PAIR[i][0].swing) / PAIR[i][0].n) && at(a.force, 0.999) <= PAIR[i][1] * at(PAIR[i][0].force, 0.999)), `dönüş ${H.map((a, i) => `${((3600 * a.swing) / a.n).toFixed(1)}/${((3600 * PAIR[i][0].swing) / PAIR[i][0].n).toFixed(1)}`).join(', ')}; sarsılma ${H.map((a, i) => `${at(a.force, 0.999).toFixed(2)}/${(PAIR[i][1] * at(PAIR[i][0].force, 0.999)).toFixed(2)}`).join(', ')}`); return sums;
}
film(ALONE, N, VIEWS); film(VERSUS, Math.ceil(N / 2), VIEWS); film(RUNS, Math.ceil(N / 2), VIEWS);

head('3. SANİYEDE 30, 60 VE 144 KARE');
for (const [name, zoom, aspect] of HALLS) {
  const FPS = [30, 60, 144], off: number[][] = FPS.map(() => []), hard: number[][] = FPS.map(() => []); let edge = 0; for (const play of [ALONE, RUNS]) for (let g = 0; g < 2; g++) {
    const ball = V(), was = V(), eyes = FPS.map(() => ({ ...make(zoom, aspect, ball), cut: true, xs: [] as number[] })), M = new Match(g, play), S = M.S;
    for (let k = 1, live = true; live && k < 720 * 400; k++) {
      if (k % 12 === 0) { was.copy(S.ball as never); const q = M.step(); live = q.live; if (q.cut) for (const e of eyes) e.cut = true; } ball.copy(S.ball as never); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, (k % 12) / 12); const open = S.phase === 'play';
      eyes.forEach((q, i) => { const dt = 1 / FPS[i]; if (k % (720 / FPS[i])) return; if (q.cut || !open) q.xs.length = 0; if (q.cut) { q.cut = false; q.D.cut('play'); } q.D.update(dt, S, k / 720); if (!open) return; see(q.cam, ball.x, ball.y, ball.z); if (Math.abs(v.x) > 0.88) edge++; q.xs.unshift(q.D.P.x); q.xs.length = Math.min(3, q.xs.length); if (q.xs.length > 2) hard[i].push(Math.abs(q.xs[0] - 2 * q.xs[1] + q.xs[2]) / dt / dt); });
      if (open && k % 120 === 0) eyes.forEach((q, i) => off[i].push(Math.abs(q.D.P.x - eyes[1].D.P.x)));
    }
  }
  const F99 = hard.map((a) => at(a, 0.99)); check(`${name}: aynı yol, top içeride, titremez`, !edge && [0, 2].every((i) => at(off[i], 0.99) < 0.6 && at(off[i], 1) < 1.5) && F99[2] < F99[1] * 1.25, `60'tan ayrılık en çok 30'da ${at(off[0], 1).toFixed(2)} m, 144'te ${at(off[2], 1).toFixed(2)} m; ivme ‰990 ${F99.map((x) => x.toFixed(0)).join(', ')} m/sn²`);
}

head('4. GEÇİŞLER');
{
  /** L in the middle of a match: from camera to camera in that order, every so many pictures */
  const press = (order: number[], every: number, aspect: number) => { let out = 0, step = 0, turn = 0, n = 0; for (let g = 0; g < 2; g++) { const M = new Match(g, ALONE), S = M.S, ball = V(), { cam, D } = make(order[0], aspect, ball), P = V(), G = V(); let i = 0; for (let t = 0; t < 60 * 90 && M.step().live; t++) { ball.copy(S.ball as never); const was = S.phase === 'play' && t > 60; if (was && t % every === 0) D.zoom = order[++i % order.length]; D.update(DT, S, t * DT); if (!was || t < 62) { P.copy(cam.position); cam.getWorldDirection(G); continue; } n++; see(cam, ball.x, ball.y, ball.z); if (v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 1) out++; step = Math.max(step, P.distanceTo(cam.position)); turn = Math.max(turn, G.angleTo(cam.getWorldDirection(dir))); P.copy(cam.position); G.copy(dir); } } return { out, step, turn, n }; };
  for (const [name, order, every] of [['sırayla Yakın, Orta, Geniş, Panorama', [0, 1, 2, 3], 150], ['Panorama ile Yakın arasında', [3, 0], 120], ['arka arkaya basılınca', [0, 1, 2, 3], 9]] as const) for (const aspect of [16 / 9, 4 / 3]) { const q = press([...order], every, aspect); check(`${name}, ${aspect > 1.5 ? '16:9' : '4:3'}: top hep resimde, kamera sıçramaz`, !q.out && q.step < 5 && q.turn < 0.12, `${q.n} kare, bir karede en çok ${q.step.toFixed(1)} m ve ${(q.turn * 57.3).toFixed(1)}°`); }
  // out of the other shots, and into the end
  const stage = (kind: string, x: number, z: number) => { const S: any = still(x, z); S.phase = 'setpiece'; S.set = { kind, team: 0, x, z, taker: S.nearest(0, x, z, 1), ready: true, why: '', indirect: false, t: 0 }; return S; };
  for (const [mode, x, z, kind] of [['corner', 50, 32, 'corner'], ['corner', -50, -32, 'corner'], ['behind', 28, 12, 'freekick'], ['behind', -28, -20, 'freekick']] as const) {
    const S = stage(kind, x, z), ball = V(x, F.BALL, z), { cam, D } = make(PAN, 16 / 9, ball, mode); D.setDir = Math.sign(x); let out = 0, step = 0; for (let i = 0; i < 20; i++) D.update(DT, S, 0); const P = cam.position.clone(); S.set = null; S.phase = 'play'; D.to('play', 0.95); for (let i = 0; i < 150; i++) { ball.x += (Math.sign(x) * 46 - ball.x) * 0.02; ball.z *= 0.98; Object.assign(S.ball, { x: ball.x, z: ball.z }); D.update(DT, S, 0); see(cam, ball.x, ball.y, ball.z); if (v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 1) out++; step = Math.max(step, P.distanceTo(cam.position)); P.copy(cam.position); }
    check(`${kind === 'corner' ? 'korner' : 'serbest vuruş'} ${x}, ${z}: yumuşak döner, top resimde`, !out && step < 5 && Math.abs(line(cam, F.HZ)[0]) < 0.95 && !D.swinging, `bir karede en çok ${step.toFixed(1)} m`);
  }
  { const S = still(10, 5), ball = V(10, F.BALL, 5), a = make(PAN, 16 / 9, ball), b = make(2, 16 / 9, ball); let step = 0; for (let i = 0; i < 30; i++) for (const q of [a, b]) q.D.update(DT, S, 0); for (const q of [a, b]) q.D.to('end', 2); const P = a.cam.position.clone(); for (let i = 0; i < 200; i++) { for (const q of [a, b]) q.D.update(DT, S, 0); step = Math.max(step, P.distanceTo(a.cam.position)); P.copy(a.cam.position); } check('maç sonu görüntüsü geniş kameranınki, oraya yumuşak gider', a.cam.position.distanceTo(b.cam.position) < 0.3 && step < 3, `fark ${a.cam.position.distanceTo(b.cam.position).toFixed(2)} m, bir karede ${step.toFixed(1)} m`); }
}

head('5. BAŞKA HER ŞEY ESKİSİ GİBİ');
{
  let off = 0, n = 0; for (const zoom of [0, 1, 2]) { const M = new Match(1, ALONE), S = M.S, ball = V(), { D, cam } = make(zoom, 16 / 9, ball), f = new Follow(), P = V(), L = V(); let snap = true; for (let t = 0; t < 60 * 60 && M.step().live; t++) { ball.copy(S.ball as never); D.update(DT, S, t * DT, 1); f.update(DT, S, ball, zoom, 0, cam.aspect, 1, snap, P, L); snap = false; n++; if (!P.equals(D.P) || !L.equals(D.L) || cam.fov !== 40 || cam.near !== 0.12 || D.nearer !== 1) off++; } } check('Yakın, Orta ve Geniş bit bit aynı', !off && n > 9000, `${n} kare`);
  const other: string[] = []; for (const mode of ['title', 'behind', 'corner', 'law'] as const) { const S: any = still(40, 20); if (mode !== 'title') { S.phase = 'setpiece'; S.set = { kind: mode === 'corner' ? 'corner' : 'freekick', team: 0, x: mode === 'corner' ? 50 : 30, z: mode === 'corner' ? 32 : 9, taker: S.ps[9], ready: true, why: '', indirect: false, t: 0 }; } const ball = V(S.set?.x ?? 0, F.BALL, S.set?.z ?? 0), q = [DEFAULTS.camera, PAN].map((zoom) => make(zoom, 16 / 9, ball, mode)); for (let i = 0; i < 90; i++) { for (const { D } of q) { if (i % 20 === 0) D.shake(0.5); D.update(DT, S, i * DT); } if ([...q[0].cam.matrixWorld.elements, q[0].cam.fov, q[0].cam.near].join() !== [...q[1].cam.matrixWorld.elements, q[1].cam.fov, q[1].cam.near].join()) { other.push(mode); break; } } } check('duran top, penaltı yeri, başlık ve ofsayt çekimleri kamera seçimini bilmez', !other.length, other.join());
  for (const play of [ALONE, RUNS]) { const run = (lens: boolean) => { const ball = V(), eye = lens ? make(PAN, 16 / 9, ball) : null, M = new Match(1, play), S = M.S; let h = 17; for (let i = 0; i < 60 * 400 && M.step().live; i++) { ball.copy(S.ball as never); eye?.D.update(DT, S, i * DT); for (const x of [ball.x, ball.y, ball.z, S.rng.s, ...S.people.all.flatMap(({ man }) => [man.x, man.z])]) h = mix(h, x); } return h >>> 0; }, a = run(false), b = run(true); check(`${play.title}: maç kamerayı hissetmez`, a === b, `${a.toString(16)}, ${b.toString(16)}`); }
}

head('6. SEÇİM VE KAYIT');
{
  const kept = new Map<string, string>(), store = (k: string, s?: string) => { if (s !== undefined) kept.set(k, s); return kept.get(k) ?? null; }, visit = (cam?: string) => { kept.clear(); if (cam !== undefined) kept.set('sd.cam', cam); return new Preferences(store).now.camera; };
  check('ilk açılış Geniş, eski kayıtlar olduğu gibi, 3 Panorama', visit() === 2 && ['0', '1', '2', '3'].every((s) => visit(s) === +s) && ['4', '-1', '03', ''].every((s) => visit(s) === 2)); { kept.clear(); const p = new Preferences(store); p.set('camera', 3); check('seçilince saklanır, sonraki ziyarette yerinde', kept.get('sd.cam') === '3' && new Preferences(store).now.camera === 3); p.reset(); check('varsayılana dönünce Geniş', p.now.camera === 2); }
  let c: number = DEFAULTS.camera; const round = [0, 1, 2, 3].map(() => (c = CAMERAS[(c + 1) % CAMERAS.length])); check('L: Panorama, Yakın, Orta, Geniş', round.join() === '3,0,1,2', round.join()); check('adı Türkçe Panorama, İngilizce Panoramic, her kameranın adı ve çizimi var', ([['tr', 'Panorama'], ['en', 'Panoramic']] as const).every(([l, name]) => words(l).cams[PAN] === name &&words(l).cams.length === CAMERAS.length && SETTING_WORDS[l].line.camera.of.join() === words(l).cams.join()) && !icon('panorama').includes('undefined'));
  const { Hud } = await import('../src/ui/hud.ts'), shown = CAMERAS.map((i) => { const me = { to: { innerHTML: '', classList: { add() {}, remove() {} } }, toT: 0 }; (Hud.prototype.toast as (...a: unknown[]) => void).call(me, 'KAMERA', words('tr').cams[i], i); clearTimeout(me.toT); return /<i>(.*)<\/i>/.exec(me.to.innerHTML)![1]; }); check('bildirimde dört nokta', shown.join(' ') === '●○○○ ●●○○ ●●●○ ●●●●', shown.join(' '));
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
