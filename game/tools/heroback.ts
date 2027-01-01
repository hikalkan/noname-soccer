// node --experimental-transform-types tools/heroback.ts - gol sevincinde kamera golcünün arkasında kalmaz: heroface.ts'nin 47. ve 63. gollerindeki iki hâl, kurulmuş sahnelerle, iki kalede ve iki pencerede. Maç oynatmaz, birkaç saniye sürer
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { DEG, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { Party, REACH } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), IDLE = newInput(), dice = new Rng(1); Math.random = () => dice.next(); let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, deg = (a: number) => `${Math.round(a / DEG)}°`;

// ------------------------------------------------------------------ the real Actors with real bones, without skin and canvas, as in heroface.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const lens = (A: any, aspect: number): { cam: THREE.PerspectiveCamera; D: any } => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300); return { cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; };

// ------------------------------------------------------------------ a goal at the end s = 1 or -1. All x are metres towards that end, and so are the ways he looks: 90 degrees = into the net
/** up = seconds the match still has the scorer, who lies on the turf, foes = rivals who stand near him, sends = radians beside his chest at which the lens is sent off, whatever it would have chosen itself */
interface Scene { name: string; x: number; z: number; looks: number; up: number; clip: string; pal?: [number, number]; foes?: [number, number][]; sends?: number }
/** seconds of the match until the lens is on him, and seconds it stays; how far beside his chest it may get, and for how many seconds further */
const CUT = 0.4, LASTS = 3.1, SIDE = 85 * DEG, SPARE = 0.3, TURN = 90 * DEG, WINDOWS: [string, number][] = [['16:9', 16 / 9], ['9:16', 9 / 16]];
const SCENES: Scene[] = [
  // the match has him until just before he lets go: he slides on the way he lies, and not the way he was going to run
  { name: 'yerde ters yatıyor, oradan kayıyor', x: 36.8, z: -0.6, looks: 0, up: 1.2, clip: 'belly', sends: 3 },
  // right on the line with his face to the net, and the man he thanks behind him: he turns round through the net, where no lens can go
  { name: 'çizgide, ağdan geri pasörüne dönüyor', x: 48.4, z: 1, looks: 90, up: 0.5, clip: 'roar', pal: [43.5, -2.4], foes: [[48.8, -3.4], [47.2, -1.4], [45.2, 1.6], [46.2, 3.6]] },
];
function play(s: number, o: Scene) {
  const S = new Sim({ half: 80, difficulty: 0.76, seed: 5, human: false, style: STYLES[1] }, [0.8, 0.8]), team = (S.dir[0] === s ? 0 : 1) as 0 | 1, own = S.mates(team), foes = S.mates(1 - team), hero = own[9], pal = o.pal ? own[8] : null, put = (p: any, x: number, z: number) => { p.x = s * x; p.z = z; };
  S.setPhase('play'); S.set = null; for (const p of S.ps) { S.resetTo(p); put(p, -10 - p.idx * 3, p.team ? 24 : -24); p.face = 0; } put(hero, o.x, o.z); hero.face = s * o.looks * DEG; if (pal) put(pal, ...o.pal!); (o.foes ?? []).forEach(([x, z], i) => put(foes[i + 1], x, z));
  S.putBall(s * (F.HX + 1), 1); S.score[team] = 1; S.lastShot = { by: hero, t: S.now }; S.shotFrom = 11; S.setPhase('goal'); S.knock(hero, 0, 0, 0.5); hero.lock = o.up; S.events.length = 0;
  const A = new Actors(S, TEAM, TEAM) as any, party = new Party(S, hero, team, s, o.clip, '', { pal, mood: 'lead', unlucky: null }), a = A.a[hero.id]; A.party = party;
  const eyes = WINDOWS.map(([, aspect]) => ({ ...lens(A, aspect), back: 0, most: 0, turn: 0, was: NaN }));
  for (let i = 0, on = Math.round(CUT / DT); i < on + LASTS / DT; i++) {
    A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; A.update(DT, 1, CAM, i * DT, 900); if (i < on) continue;
    for (const e of eyes) {
      const { cam, D } = e; if (i === on) {
        D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero');
        if (o.sends !== undefined) { const plan = D.plan; D.plan = (p: Party) => { plan.call(D, p); D.from = wrapPi(a.f + s * o.sends! - p.outlook.heads); }; }
      }
      D.update(DT, S, i * DT, 1); const P = cam.position, b = Math.abs(wrapPi(Math.atan2(P.x - a.x, P.z - a.z) - a.f)), dir = cam.getWorldDirection(new V3()), yaw = Math.atan2(dir.x, dir.z); if (b > SIDE) e.back += DT; e.most = Math.max(e.most, b); if (i > on) e.turn = Math.max(e.turn, Math.abs(wrapPi(yaw - e.was)) / DT); e.was = yaw; for (const m of A.a) m.view.root.visible = true;
    }
  }
  return eyes;
}
for (const o of SCENES) for (const s of [1, -1]) {
  console.log(`\n${o.name}, ${s > 0 ? 'sağ' : 'sol'} kale`); play(s, o).forEach(({ back, most, turn }, i) => { ok(`${WINDOWS[i][0]}: arkasında en çok ${SPARE} sn`, back <= SPARE, `${back.toFixed(2)} sn, en kötü ${deg(most)}`); ok(`${WINDOWS[i][0]}: çevresinde saniyede en çok 90° döner`, turn < TURN, deg(turn)); });
}

// ------------------------------------------------------------------ the lens alone: it stands beside the goal behind a man who looks along the line, away from it. The short way to his face leads through the net
console.log('\nkısa yol ağdan geçiyor, kamera arkasında');
for (const s of [1, -1]) {
  const A = new Actors(new Sim({ half: 80, difficulty: 0.76, seed: 5, human: false, style: STYLES[1] }, [0.8, 0.8]), TEAM, TEAM) as any, chest = -s * 175 * DEG, wish = chest - s * 0.25, R = 4.9;
  /** seconds of it with him at x metres towards that end. Returns how far beside his chest the lens stands then, which way it has set off, 1 = away from the net, and how fast it was */
  const goes = (x: number, secs: number) => { const { D } = lens(A, 16 / 9), from = s * 15 * DEG; D.snap = false; D.L.set(s * x, 1.1, 2.4); D.oa = D.oy = from; D.ov = 0; D.away.set(R); let way = 0, fast = 0; for (let t = 0; t < secs; t += DT) { D.orbit(wish, R, DT, true, [chest, chest]); way ||= -s * Math.sign(D.ov); fast = Math.max(fast, Math.abs(D.ov)); } return { left: Math.abs(wrapPi(D.oa - chest)), way, fast }; };
  const shut = goes(48.4, 2.2), open = goes(20, 0.5), end = s > 0 ? 'sağ' : 'sol'; ok(`${end} kale: öteki yandan yüzüne gelir`, shut.way > 0 && shut.left < 80 * DEG, `2,2 sn sonra ${deg(shut.left)}`); ok(`${end} kale: bunun için acele etmez`, shut.fast <= 1.4 + 1e-6, `${shut.fast.toFixed(2)} rad/sn`); ok(`${end} yarı, açık çim: kısa yoldan gider`, open.way < 0);
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'}`); process.exit(bad ? 1 : 0);
