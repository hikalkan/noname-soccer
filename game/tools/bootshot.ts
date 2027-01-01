// node tools/bootshot.ts [CPU matches] - with what of the boot does he strike, and does the ball, his body and the picture show it?
// 1. which part he takes: hips, ball, bar and foot decide  2. what it does to the ball: bend, pace, no hard ball against his hips  3. out of balance: weaker, wilder; green: better, but no goal by itself
// 4. what his body does afterwards  5. the real skeleton at contact: which side of the boot the ball lies on, ankle, standing foot, arms  6. the computer's matches, with every way to play and with the plain one
// Everything goes through the buttons. Right foot and left foot, both goals: the same scene mirrored has to give the same strike. art/cache/bootshot/vurus.png shows every kind, from the side and from behind. The exit code is 1 when a limit is broken.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Part } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let R = new Rng(7), bad = 0; Math.random = () => R.next();
// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), dev = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => -most(a.map((x) => -x));

// ------------------------------------------------------------------ one man, one strike
type P3 = [number, number, number];
/** Degrees and metres as he sees them who attacks: + = to the side of his strong foot */
interface Case {
  /** his strong foot, and the goal he attacks */ left?: boolean; end?: 1 | -1; seed?: number; key?: BtnName; /** how long the button is down, in steps: 43 = a full bar, 26-36 is green */ ticks?: number; /** the arrow */ az?: number;
  /** metres to the goal line and off the middle; the way he looks, and runs */ D?: number; L?: number; look?: number; run?: number; /** the pass comes from there, m/s */ from?: number; v?: number;
  /** just before contact somebody takes his balance, 0..1 */ shove?: number; /** a full FIRTINA meter */ hot?: boolean; /** the keeper plays along */ keeper?: boolean; /** with the skeleton */ body?: boolean;
}
interface Frame { t: number; bones: P3[][]; ball: P3; lock: boolean[] }
interface Strike {
  part: Part | undefined; clip: string; /** with his strong foot */ strong: boolean; v: number; fine: number; hips: number; /** the same with its side: + = the ball leaves to the outer side of the foot he strikes with */ open: number; curl: number; forced: number; /** the ball at the goal line: across, + = to his strong side, how high; how far its way bows out of the straight line, + = to his strong side */ z: number; y: number; bow: number; goal: boolean;
  /** m he gets along the way of the ball in 0.35 s after it, and to the side of his strong foot */ on: number; by: number; log: string;
  /** the middle of the ball seen from the ankle: towards the other foot, up, to the toes; air between the two; degrees the toes point down; the standing foot: m from the ball, m/s it slides */ at: P3; gap: number; toes: number; stand: number; slip: number;
  /** how high and how far across, + = to his other side, the boot gets after it; degrees his chest turns against his hips meanwhile */ high: number; across: number; twist: number; film: Frame[];
}
const LIMBS = [['hips', 'chest', 'neck', 'head'], ...['L', 'R'].flatMap((s) => [['neck', 'arm' + s, 'fore' + s, 'hand' + s], ['hips', 'thigh' + s, 'shin' + s, 'foot' + s, 'toe' + s]])];
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };
/** from a point to a chain of points */
const reach = (p: THREE.Vector3, L: THREE.Vector3[]) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) m = Math.min(m, new THREE.Line3(L[i], L[i + 1]).closestPointToPoint(p, true, new V3()).distanceTo(p)); return m; };

function strike(c: Case): Strike | null {
  const { left = false, end = 1, seed = 1, key = 'shoot', ticks = 31, az = 0, D = 18, L = 0, look = 0, run = 0 } = c, m = left ? -end : end, s = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8]), I = newInput(), b = s.ball, p = s.ps[9], mate = s.ps[8], gk = s.gk(1); R = new Rng(seed * 31 + 1);
  const way = (deg: number) => [Math.cos(deg / DEG) * end, Math.sin(deg / DEG) * m] as const /* m = across the pitch, to the side of his strong foot */, [lx, lz] = way(c.from ?? look), home = () => { if (!c.keeper) Object.assign(gk, { x: end * 49, z: 30, vx: 0, vz: 0, state: 'move' }); };
  s.dir = [end, -end] as [1, -1]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p; q.x = s.dir[q.team] * -49; q.z = 0; } p.left = left; Object.assign(p, { x: end * (F.HX - D), z: m * L, face: Math.atan2(lx, lz), vx: lx * run, vz: lz * run }); s.ctrl = p; s.now = 1; s.sinceKick = 0; if (c.hot) s.meter[0] = 1;
  if (key === 'pass') Object.assign(mate, { off: false, x: p.x + end * 13, z: p.z }); if (c.from === undefined) { s.putBall(p.x + lx * 0.5, p.z + lz * 0.5); b.lastTeam = 0; s.gain(p); } else { const v = Math.sqrt((c.v ?? 13) ** 2 + 24 * s.fric()); s.putBall(p.x + lx * 12, p.z + lz * 12); Object.assign(b, { vx: -lx * v, vz: -lz * v, lastTeam: 0, target: p }); } home();
  const A: any = c.body ? new Actors(s, TEAM, TEAM) : null, a = A?.a[p.id], G: Rig = a?.view.rig, at = (n: string, x = 0, y = 0, z = 0): THREE.Vector3 => A.joint(a, G.idx[n], new V3(), x, y, z); A?.sync(true);
  let out: Strike | null = null, hit = new V3(), dir = 0, on = 0, struck = 0, px = 0, pz = 0, chest = 0; const film: Frame[] = [], log: number[] = [], path: P3[] = [], emit = s.emit.bind(s), got = () => out as Strike | null, yaw = (n: string) => { const v = at(n, 0, 0, 1).sub(at(n)); return Math.atan2(v.x, v.z); };
  s.emit = (e) => {
    emit(e); if (e.e === 'goal' && got()) got()!.goal = true; if (out || e.e !== 'kick' || e.p !== p) return; const k = p.kick!; dir = Math.atan2(b.vx, b.vz); hit = new V3(b.x, b.y, b.z);
    out = { part: k.part, clip: p.clip, strong: p.clip.endsWith('_M') === left, v: hyp(b.vx, b.vz), fine: k.fine, hips: Math.abs(wrap(dir - p.face)) * DEG, open: wrap(dir - p.face) * DEG * (p.clip.endsWith('_M') ? 1 : -1), curl: b.curl * end * m, forced: k.forced ?? 0, z: 99, y: 0, bow: 0, goal: false, on: 0, by: 0, log: '', at: [0, 0, 0], gap: 0, toes: 0, stand: 0, slip: 0, high: 0, across: 0, twist: 0, film };
  };
  for (let i = 0, after = 0; i < 420 && after < 80; i++) {
    const near = (hyp(b.x - p.x, b.z - p.z) / Math.max(4, hyp(b.vx, b.vz))) * 60; if (on || (i > 8 && (b.owner === p || near <= 28))) on++; const go = run && on < ticks; I.mx = key === 'pass' && on ? end : go ? lx : 0; I.mz = key === 'pass' ? 0 : go ? lz : on > ticks - 4 ? az * m : 0 /* he points at the corner as he lets go, before that the arrow would make him run there */; I.sprint = run > 7; hold(I, key, on > 0 && on <= ticks);
    if (c.shove && p.kick && !p.kick.done && p.t > 0 && p.kick.at - p.t < 3.5 * DT) p.rub.poise = 1 - 0.75 * c.shove;
    A?.prev(); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; if (!after) home(); if (!A) log.push(p.x, p.z, p.face, b.x, b.y, b.z, s.rng.s);
    const o = got(); if (A) {
      A.update(DT, 1, CAM, i * DT, 900); log.push(p.x, p.z, p.face, b.x, b.y, b.z, s.rng.s); film.push({ t: s.now, bones: LIMBS.map((l) => l.map((n) => at(n).toArray() as P3)), ball: [b.x, b.y, b.z], lock: a.ft.map((f: any) => f.lock) }); if (film.length > 60 && !o) film.shift();
      if (o) { // his boot, his other foot and his trunk, from the picture of the strike on
        const M = o.clip.endsWith('_M'), S = M ? 'L' : 'R', O = M ? 'R' : 'L', q = at('foot' + S), axis = (x: number, y: number, z: number) => at('foot' + S, x, y, z).sub(q).normalize(), side = (v: THREE.Vector3) => (v.x * Math.cos(dir) - v.z * Math.sin(dir)) * (M ? -1 : 1);
        if (!after) { const d = hit.clone().sub(q); o.at = [d.dot(axis(M ? -1 : 1, 0, 0)), d.dot(axis(0, 1, 0)), d.dot(axis(0, 0, 1))]; o.toes = -Math.asin(axis(0, 0, 1).y) * DEG; const w = at('foot' + O, 0, -0.02, 0.03); o.stand = hyp(w.x - hit.x, w.z - hit.z); chest = wrap(yaw('chest') - yaw('hips'));
          o.gap = reach(hit, [at('foot' + S, 0, -0.045, -0.045), at('foot' + S, 0, -0.02, 0.03), at('toe' + S, 0, 0.012, 0), at('toe' + S, 0, 0.01, 0.065)]) - 0.05 - F.BALL; }
        else if (after < 3) { const u = film.at(-2)!.bones[M ? 4 : 2][3], w = at('foot' + O); o.slip = Math.max(o.slip, hyp(w.x - u[0], w.z - u[2]) / DT); }
        if (after < 14) { o.high = Math.max(o.high, q.y); const r = side(q.clone().sub(at('hips'))); if (after === 9) o.across = r; o.twist = Math.max(o.twist, wrap(yaw('chest') - yaw('hips') - chest) * (M ? 1 : -1) * DEG); }
      }
    }
    if (!o) continue; if (!after) { struck = i; px = p.x; pz = p.z; } if (i - struck === 21) { const x = p.x - px, z = p.z - pz; o.on = x * Math.sin(dir) + z * Math.cos(dir); o.by = (z * Math.sin(dir) - x * Math.cos(dir)) * end * m; } after++;
    if (o.z === 99) { path.push([b.x, b.y, b.z]); if (F.HX - b.x * end < 0.3 && b.vx) { const [x0, , z0] = path[0], l = hyp(b.x - x0, b.z - z0) || 1; o.z = b.z * m; o.y = b.y; for (const [x, , z] of path) { const w = (((z - z0) * (b.x - x0) - (x - x0) * (b.z - z0)) / l) * end * m; if (Math.abs(w) > Math.abs(o.bow)) o.bow = w; } } }
  }
  const o = got(); if (o) o.log = log.join(); return o;
}
/** the same scene with other luck, by both feet at both goals */
const all = (c: Case, n = 6): Strike[] => { const a: Strike[] = []; for (let i = 0; i < n; i++) for (const left of [false, true]) for (const end of [1, -1] as const) { const r = strike({ ...c, left, end, seed: 11 + i * 7 }); if (r) a.push(r); } return a; };

// ------------------------------------------------------------------
console.log('1. NEYLE VURUYOR  (sağ ve sol ayaklı, iki kale; + = güçlü ayağının yanı)');
/** what it has to be; `any` = with either foot, the one the ball lies at; and how often out of 24, when that also hangs on how far ahead of him the ball rolls just then */
const KINDS: [string, Case, Part | 'not outside', 'any'?, number?][] = [
  ['düz, yeşil bar: ayak üstü', {}, 'laces'], ['düz, kısa basış: iç', { ticks: 12 }, 'inside'], ['kale dış yanında, dönmeden: dış', { look: -45, ticks: 24 }, 'outside'], ['aynısı yeşil barla: dış', { look: -45 }, 'outside'], ['koşarken dışa: dış, top uzaktaysa önce yetişir ve döner', { look: -42, run: 5.8, L: 2 }, 'outside', undefined, 18],
  ['kale öbür yanda, orta basış: iç', { look: 45, ticks: 22 }, 'inside'], ['uzak direğe orta basış: iç', { az: 1, ticks: 22 }, 'inside'], ['öbür köşeye orta basış: ayak üstü', { az: -1, ticks: 22 }, 'laces'], ['yandan gelen topa gelişine, orta basış: iç', { from: 75, D: 14, ticks: 22 }, 'inside'],
  ['yandan gelen topa gelişine, yeşil: ayak üstü', { from: 75, D: 14 }, 'laces'], ['fırtına: hep ayak üstü', { hot: true, look: -45 }, 'laces', 'any'], ['sırtı dönük: önce döner', { look: 180 }, 'laces'], ['kale az yanda: dışı denemez', { look: -20, ticks: 24 }, 'not outside', 'any'],
  ['güçlü ayağının kanadından: dışla kalecinin çevresinden', { look: -26, L: 9, ticks: 24 }, 'outside'], ['aynısı öbür kanattan: dışı denemez', { look: 26, L: -9, ticks: 24 }, 'not outside', 'any'],
];
const SETS = Object.fromEntries(KINDS.map(([name, c, want, any, enough = 24]) => { const a = all(c), n = a.filter((q) => (want === 'not outside' ? q.part !== 'outside' : q.part === want)).length, foot = a.filter((q) => q.strong).length; ok(name, a.length === 24 && n >= enough && (foot === 24 || !!any), `${n}/24, güçlü ayak ${foot}, ${n < 24 ? `[${a.map((q, i) => (q.part === want ? '' : `${i}: ${q.part} ${f1(q.open)}°`)).filter(Boolean).join(', ')}] ` : ''}${f1(mean(a.map((q) => q.v)))} m/s, falso ${f1(mean(a.map((q) => q.curl)))}, yay ${f2(mean(a.map((q) => q.bow)))} m, kalça ${f1(mean(a.map((q) => q.hips)))}°`); return [name, a]; })), set = (i: number) => SETS[KINDS[i][0]];

console.log('\n2. TOPA NE YAPIYOR'); {
  const every = KINDS.flatMap((_, i) => set(i)), of = (w: Part) => every.filter((q) => q.part === w && Math.abs(q.curl) > 0.01), n = (a: Strike[]) => mean(a.map((q) => q.bow)), own = (q: Strike) => (q.strong ? 1 : -1) /* seen from the foot he struck with */;
  ok('iç taraf öbür ayağın yanına, dış taraf dışarı büker', of('inside').every((q) => q.curl * own(q) < 0 && q.bow * own(q) > 0) && of('outside').every((q) => q.curl * own(q) > 0 && q.bow * own(q) < 0), `yay ${f2(mean(of('inside').map((q) => q.bow * own(q))))} ve ${f2(mean(of('outside').map((q) => q.bow * own(q))))} m`); ok('göze görünür: 18 m\'den plase ve dış en az 25 cm yay çizer', Math.abs(n(set(1))) > 0.25 && Math.abs(n(set(2))) > 0.25, `${f2(n(set(1)))} ve ${f2(n(set(2)))} m; ayak üstü ${f2(n(set(0)))} m`);
  ok('gövdeye ters sert vuruş yok', every.every((q) => q.hips < 45 && q.v < 48), `kalça en çok ${f1(most(every.map((q) => q.hips)))}°, en hızlı ${f1(most(every.map((q) => q.v)))} m/s`);
  const v = [0, 3, 1].map((i) => mean(set(i).map((q) => q.v))); ok('yeşilde ayak üstü en hızlı, dış ona yakın, plase yumuşak', v[0] > v[1] && v[1] > v[0] * 0.85 && v[2] < v[0] * 0.8, v.map(f1).join(', ') + ' m/s');
  const h = [2, 0, 5].map((i) => mean(set(i).map((q) => q.open))); ok('dışta top kalçanın dış yanına çıkar, ötekilerde kalça topun arkasında', h[0] > 10 && Math.abs(h[1]) < 5 && Math.abs(h[2]) < 5, h.map(f1).join(', ') + '° (dış, üst, iç)');
}

console.log('\n3. DENGESİZ VE YEŞİL'); {
  const N = 40, z = (a: Strike[]) => dev(a.map((q) => q.z).filter((x) => Math.abs(x) < 25)), v = (a: Strike[]) => mean(a.map((q) => q.v)), row = (c: Case) => all({ az: 1, D: 16, ...c }, N), clean = row({ ticks: 24 }), half = row({ ticks: 24, shove: 0.6 }), full = row({ ticks: 24, shove: 1 }), green = row({ ticks: 31 }), over = row({ ticks: 42 });
  ok('dengesi bozulan orantılı olarak daha zayıf vurur', v(clean) > v(half) + 0.5 && v(half) > v(full) + 0.5, [clean, half, full].map((a) => f1(v(a))).join(' > ') + ' m/s'); ok('ve daha dağınık', z(clean) < z(half) && z(half) < z(full), [clean, half, full].map((a) => f2(z(a))).join(' < ') + ' m'); ok('yeşil daha hızlı ve daha düzgün, taşan bar en dağınık', v(green) > v(clean) + 2 && z(green) < z(clean) * 0.6 && z(over) > z(clean), `${f1(v(green))} m/s, ${f2(z(green))} m; taşan ${f2(z(over))} m`);
  const play = [12, 16, 21].map((D) => all({ D, az: 1, ticks: 31, keeper: true }, 12)), g = play.map((a) => a.filter((q) => q.goal).length / a.length); ok('kaleci varken her yeşil gol değil, ama değer', g.every((x) => x < 0.95) && mean(g) > 0.2 && mean(g) < 0.85, `12, 16, 21 m: ${g.map((x) => '%' + Math.round(x * 100)).join(', ')} gol`);
  const fall = [clean, full].map((a) => a.reduce((x, q) => x + q.by, 0) / a.length); ok('dengesiz olan destek ayağının yanına düşer', fall[1] < fall[0] - 0.08, `${f2(fall[0])} ve ${f2(fall[1])} m`);
}

console.log('\n4. SONRASI'); {
  const go = [0, 3, 1].map((i) => mean(set(i).map((q) => q.on))); ok('sert vuran topun ardından gider, plase vuran durur', go[0] > go[2] + 0.12 && go[0] < 1.4, `ayak üstü ${f2(go[0])}, dış ${f2(go[1])}, iç ${f2(go[2])} m`);
  const c: Case = { look: -45, ticks: 24, D: 20 }, x = strike(c), y = strike(c), w = strike({ ...c, body: true }); ok('aynı tohum aynı vuruş, çizim maçı değiştirmez', !!x && x.log === y?.log && x.log === w?.log);
}

console.log('\n5. İSKELET  (temas anı: topun merkezi bilekten, + iç yan / yukarı / parmak ucu, cm)'); const SHOWN: [string, Case][] = [['ayak üstü', {}], ['iç, plase', { ticks: 12 }], ['dış', { look: -45 }], ['dengesiz', { shove: 1 }], ['pas, dış', { key: 'pass', look: -58, ticks: 2 }], ['pas, iç', { key: 'pass', ticks: 5 }], ['koşarak', { run: 7.6 }]]; const film: [string, Strike][] = []; {
  const B = SHOWN.map(([name, c]) => { const a = all({ ...c, body: true }, 2), g = (h: (q: Strike) => number) => mean(a.map(h)); film.push([name, a[0]]); console.log(`  ${name.padEnd(10)} ${a[0].clip.padEnd(10)} top ${[0, 1, 2].map((i) => (100 * g((q) => q.at[i])).toFixed(0).padStart(4)).join('')}   boşluk ${[least, most].map((h) => (100 * h(a.map((q) => q.gap))).toFixed(1).padStart(5)).join(' …')}   uç aşağı ${g((q) => q.toes).toFixed(0).padStart(4)}°   destek ${(100 * g((q) => q.stand)).toFixed(0)} cm, kayma ${f1(most(a.map((q) => q.slip)))} m/s   savuruş ${(100 * g((q) => q.high)).toFixed(0).padStart(3)} cm yüksek, ${(100 * g((q) => q.across)).toFixed(0).padStart(3)} çapraz   gövde ${g((q) => q.twist).toFixed(0)}° karşı`); return a; }), [laces, inside, outside, reel, flick, pass] = B, side = (a: Strike[]) => a.map((q) => q.at[0]);
  ok('her vuruşta krampon topa değer, içine girmez', B.flat().every((q) => q.gap < 0.03 && q.gap > -0.05), `${(100 * least(B.flat().map((q) => q.gap))).toFixed(1)} ile ${(100 * most(B.flat().map((q) => q.gap))).toFixed(1)} cm`); ok('iç vuruşta top ayağın iç yanında, dış vuruşta dış yanında', [...side(inside), ...side(pass)].every((x) => x > 0.06) && [...side(outside), ...side(flick)].every((x) => x < -0.04));
  ok('ayak üstünde top bağcıkların önünde, parmaklar aşağı', laces.every((q) => Math.abs(q.at[0]) < 0.1 && q.at[1] > 0 && q.toes > 30)); ok('plasede bilek dik, dışta ve üstte uzanmış', mean(inside.map((q) => q.toes)) < 20 && mean(outside.map((q) => q.toes)) > 25); ok('destek ayağı topun yanında ve yerinde', B.flat().every((q) => q.stand > 0.15 && q.stand < 0.5) && B.slice(0, 6).flat().every((q) => q.slip < 2));
  const hi = (a: Strike[]) => mean(a.map((q) => q.high)); ok('savuruşlar birbirinden ayrılır: üst yukarı, dış alçak, iç çapraz', hi(laces) > hi(outside) + 0.15 && mean(inside.map((q) => q.across)) > mean(outside.map((q) => q.across)) + 0.05); ok('omuz kalçaya karşı döner, sertte daha çok', laces.every((q) => q.twist > 12) && mean(laces.map((q) => q.twist)) > mean(outside.map((q) => q.twist))); ok('dengesiz vuruşta bacak tam savrulmaz', hi(reel) < hi(laces) - 0.06, `${(100 * hi(laces)).toFixed(0)} ve ${(100 * hi(reel)).toFixed(0)} cm`);
}

for (const real of [true, false]) { console.log(`\n6. BİLGİSAYAR MAÇLARI  (${MATCHES} maç, ${real ? 'oyun tarzı değişir' : 'hep düz oyun'})`);
  const parts: Record<string, number> = {}, hips: number[] = []; let shots = 0, goals = 0, weak = 0, hard = 0; for (let g = 0; g < MATCHES; g++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: (real ? 300 : 50) + g, human: false, style: real ? STYLES : undefined }, [0.8, 0.8]), I = newInput(), b = s.ball, emit = s.emit.bind(s); s.setPhase('kickoff');
    s.emit = (e) => { emit(e); if (e.e !== 'kick' || !e.p.kick?.part) return; const k = e.p.kick, w = e.p.clip.endsWith('_M') !== e.p.left, n = (e.kind === 'shot' ? 'şut ' : 'pas ') + k.part; parts[n] = (parts[n] ?? 0) + 1; if (k.part === 'outside' && w) weak++; if (e.kind !== 'shot') return; shots++; const h = Math.abs(wrap(Math.atan2(b.vx, b.vz) - e.p.face)) * DEG; hips.push(h); if (h > 55 && hyp(b.vx, b.vz) > 12) hard++; };
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } goals += s.score[0] + s.score[1];
  }
  console.log(`  ${Object.entries(parts).sort().map(([k, n]) => `${k} ${n}`).join(', ')}; maç başına ${f2(shots / MATCHES)} şut, ${f2(goals / MATCHES)} gol`); const out = (parts['şut outside'] ?? 0) / (shots || 1); ok('ayak üstü ve iç asıl vuruş, dış ara sıra', out > 0 && out < 0.35 && (parts['şut laces'] ?? 0) > 0 && (parts['şut inside'] ?? 0) > 0, `şutların %${Math.round(out * 100)}'i dışla`); ok('zayıf ayağın dışıyla vuran yok, geriye sert vuran yok', !weak && !hard, `kalça en çok ${f1(most(hips))}°`); ok('gol sayısı sınırda', goals / MATCHES > 1.5 && goals / MATCHES < 4.5);
}

// ------------------------------------------------------------------ the picture: every kind from the side and from behind. Striking leg yellow, the other one blue, a boot that carries him white
{
  const w = 112, h = 176, cols = 13, K = 78, rows = film.flatMap(([, q]) => [0, 1].map((back) => ({ q, back }))), wide = w * cols, H = h * rows.length, rgb = new Uint8Array(wide * H * 3).fill(34);
  rows.forEach(({ q, back }, j) => { const n0 = q.film.length - 80, near = new Float32Array(wide * h).fill(1e9), M = q.clip.endsWith('_M'); for (let i = 0; i < cols; i++) {
    const f = q.film[Math.max(0, Math.min(q.film.length - 1, n0 + [-12, -9, -6, -4, -2, 0, 2, 4, 7, 10, 14, 20, 28][i]))]; if (!f) continue; const hip = f.bones[0][0], dot = (x: number, y: number, r: number, d: number, col: number[]) => { for (let v = Math.ceil(-r); v <= r; v++) for (let u = Math.ceil(-r); u <= r; u++) { const X = Math.round(x + u), Y = Math.round(y + v), e = r * r - u * u - v * v; if (e < 0 || X < i * w || X >= (i + 1) * w - 1 || Y < 0 || Y >= h) continue; const k = Y * wide + X, z = d - Math.sqrt(e) / K; if (z > near[k]) continue; near[k] = z; for (let c = 0; c < 3; c++) rgb[(j * wide * h + k) * 3 + c] = col[c] * (0.55 + 0.45 * Math.sqrt(e) / (r + 0.01)); } };
    const at = (p: P3): P3 => { const x = p[0] - hip[0], z = p[2] - hip[2]; return back ? [i * w + w / 2 + z * K, h - 14 - p[1] * K, x] : [i * w + w / 2 + x * K, h - 14 - p[1] * K, -z]; };
    for (let g = -6; g <= 6; g++) { const p = back ? at([hip[0], 0, Math.round(hip[2] * 4) / 4 + g / 4]) : at([Math.round(hip[0] * 4) / 4 + g / 4, 0, hip[2]]); dot(p[0], p[1], 1, 9, [90, 150, 90]); }
    f.bones.forEach((l, k) => { const foot = k === 2 ? 0 : k === 4 ? 1 : -1, hits = foot === (M ? 0 : 1); for (let e = 0; e + 1 < l.length; e++) { const a = at(l[e]), b = at(l[e + 1]), r = !k ? 8 - e * 2 : foot < 0 ? 3 : [6, 5, 4][e] ?? 3; for (let n = 0; n <= 14; n++) dot(a[0] + ((b[0] - a[0]) * n) / 14, a[1] + ((b[1] - a[1]) * n) / 14, r, a[2] + ((b[2] - a[2]) * n) / 14, foot >= 0 && e === 3 && f.lock[foot] ? [255, 255, 255] : !k ? [210, 210, 200] : hits ? [245, 200, 70] : foot < 0 ? [225, 130, 110] : [90, 140, 245]); } });
    { const p = at(f.bones[0][3]); dot(p[0], p[1] - 8, 8, p[2], [230, 190, 150]); const b = at(f.ball); dot(b[0], b[1], F.BALL * K, b[2], [250, 250, 250]); }
  } });
  const raw = Buffer.alloc((wide * 3 + 1) * H); for (let y = 0; y < H; y++) raw.set(rgb.subarray(y * wide * 3, (y + 1) * wide * 3), y * (wide * 3 + 1) + 1); const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(wide, 0); I.writeUInt32BE(H, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/bootshot/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL('vurus.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
