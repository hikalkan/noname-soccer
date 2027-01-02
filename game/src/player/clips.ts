import { FIST, FLAT } from './fingers.ts';
import { CH, NCH, mirrorPose, newPose, toPose, type Pose, type PoseKeys } from './pose.ts';
import { lerp, smooth, TAU } from '../core/math.ts';
import { BIG, stride } from '../game/gait.ts';
import type { Press } from './brace.ts';

/** plant windows: [foot (0 left, 1 right), from, to, heel rise at the end in degrees, step outwards before it lands] - the foot carries weight and does not move */
type Plant = [number, number, number, number?, number?];
export interface Clip {
  name: string; t: number[]; k: Pose[]; dur: number; loop: boolean; /** moment the ball is met */ hit: number;
  /** upper body only: the legs keep walking underneath. 2 = trunk tilt included */ up: number; /** he bends over his hips and his legs step on as in the run: a boot that leaves the turf is not thrown up behind him by that tilt */ steps: boolean;
  /** how much of the running lean stays */ lean: number; /** how fast the old movement dies away */ blend: number; /** eyes on the ball */ look: number;
  plant?: Plant[]; /** hands that hold him up */ press?: Press[]; /** nothing holds the feet: falls, dives, somersaults */ free: boolean; /** a fall: seconds until he begins to get up */ rises?: number; /** a celebration in which everybody has his own way with his arms, see `glee` in body.ts */ joy: boolean;
  /** the ball rolls along with him until his boot sends it on: that boot goes one way, from where the run has left it to the ball, and the other one carries him. See `feet` in body.ts */ rides: boolean;
  /** a flight in which one glove alone turns the ball away, the one that is up or the one below: his body leaves that arm the room to be long, see LONE in body.ts */ lone?: 'upper' | 'lower';
}
interface Opt { lone?: 'upper' | 'lower'; rides?: boolean; joy?: boolean; loop?: boolean; hit?: number; base?: PoseKeys; up?: number; steps?: boolean; lean?: number; blend?: number; look?: number; plant?: Plant[]; press?: Press[]; free?: boolean; rises?: number }
/** key list: [time, pose]; every key inherits the previous one so only changes are written down */
function clip(name: string, keys: [number, PoseKeys][], o: Opt = {}): Clip {
  let prev = toPose(o.base ?? {});
  const t: number[] = [], k: Pose[] = [];
  for (const [time, p] of keys) {
    prev = toPose(p, prev);
    t.push(time);
    k.push(prev);
  }
  return { name, t, k, dur: t[t.length - 1], loop: !!o.loop, hit: o.hit ?? 0, up: o.up ?? 0, steps: !!o.steps, lean: o.lean ?? 0.3, blend: o.blend ?? 15, look: o.look ?? 0, plant: o.plant, press: o.press, free: !!o.free, rises: o.rises, joy: !!o.joy, rides: !!o.rides, lone: o.lone };
}
/** one fall, two ways back onto his feet: `name` and `name + 2`, see `fallen` */
const falls = (name: string, keys: [number, PoseKeys][], o: Opt, ...ways: { up: [number, PoseKeys][]; press: Press[]; plant: Plant[] }[]): Clip[] => ways.map((w, i) => clip(name + (i ? i + 1 : ''), [...keys, ...w.up], { base: RUNISH, free: true, lean: 0, ...o, press: [...(o.press ?? []), ...w.press], plant: w.plant }));

/** the plant windows of a loop: time runs on through all of its rounds, so they are written down for as many as he does */
const rounds = (n: number, dur: number, P: Plant[]): Plant[] => Array.from({ length: n }, (_, i) => P.map(([foot, from, to, heel, out]): Plant => [foot, from + i * dur, to + i * dur, heel, out])).flat();

export function sampleClip(c: Clip, time: number, out: Pose): Pose {
  const { t, k } = c, n = t.length;
  if (c.loop) { time %= c.dur; if (time < 0) time += c.dur; }
  if (n === 1 || time <= t[0]) { out.set(k[0]); return out; }
  if (time >= t[n - 1]) { out.set(k[n - 1]); return out; }
  let i = 0;
  while (time >= t[i + 1]) i++;
  const h = t[i + 1] - t[i], u = (time - t[i]) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const a = k[i], b = k[i + 1];
  const ip = i > 0 ? i - 1 : c.loop ? n - 2 : -1, inx = i + 2 < n ? i + 2 : c.loop ? 1 : -1;
  const pt = ip < 0 ? 0 : i > 0 ? t[ip] : t[ip] - c.dur, nt = inx < 0 ? 0 : i + 2 < n ? t[inx] : t[inx] + c.dur;
  for (let j = 0; j < NCH; j++) {
    const d = (b[j] - a[j]) / h;
    let m0 = 0, m1 = 0;
    if (ip >= 0) { const e = (a[j] - k[ip][j]) / (t[i] - pt); m0 = d * e > 0 ? (2 * d * e) / (d + e) : 0; }
    if (inx >= 0) { const e = (k[inx][j] - b[j]) / (nt - t[i + 1]); m1 = d * e > 0 ? (2 * d * e) / (d + e) : 0; }
    out[j] = h00 * a[j] + h10 * h * m0 + h01 * b[j] + h11 * h * m1;
  }
  return out;
}

// ------------------------------------------------------------------ locomotion
/** periodic curve through (phase,value) pairs */
function curve(...pts: number[]) {
  const n = pts.length / 2, N = 64, tab = new Float32Array(N + 1);
  const px = (i: number) => pts[(((i % n) + n) % n) * 2] + Math.floor(i / n), py = (i: number) => pts[(((i % n) + n) % n) * 2 + 1];
  for (let s = 0; s <= N; s++) {
    let x = s / N, i = 0;
    if (x < px(0)) x += 1;
    while (x >= px(i + 1)) i++;
    const x0 = px(i - 1), x1 = px(i), x2 = px(i + 1), x3 = px(i + 2), h = x2 - x1, u = (x - x1) / h;
    const m1 = ((py(i + 1) - py(i - 1)) / (x2 - x0)) * h, m2 = ((py(i + 2) - py(i)) / (x3 - x1)) * h, u2 = u * u, u3 = u2 * u;
    tab[s] = (2 * u3 - 3 * u2 + 1) * py(i) + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * py(i + 1) + (u3 - u2) * m2;
  }
  return (p: number) => {
    p = (p - Math.floor(p)) * N;
    const i = p | 0, f = p - i;
    return tab[i] + (tab[Math.min(N, i + 1)] - tab[i]) * f;
  };
}

interface Gait { th: (p: number) => number; sh: (p: number) => number; ft: (p: number) => number; to: (p: number) => number; arm: number; elbow: number; elbowSw: number; lean: number; yaw: number; chest: number; roll: number; fly: number; stride: number; abd: number; bob: number }
const WALK: Gait = {
  th: curve(0, 24, 0.15, 18, 0.32, 2, 0.5, -14, 0.6, -12, 0.72, 10, 0.85, 26),
  sh: curve(0, 5, 0.12, 16, 0.32, 8, 0.48, 14, 0.6, 42, 0.72, 58, 0.86, 24),
  ft: curve(0, -4, 0.08, 3, 0.3, -9, 0.46, -6, 0.6, 20, 0.74, 2, 0.88, -4),
  to: curve(0, 6, 0.1, 0, 0.35, 0, 0.5, 26, 0.6, 18, 0.7, 0), arm: 20, elbow: 20, elbowSw: 10, lean: 2, yaw: 6, chest: 9, roll: 3, fly: 0, stride: 1.55, abd: 2, bob: 0,
};
const JOG: Gait = {
  th: curve(0, 30, 0.1, 25, 0.22, 4, 0.33, -17, 0.4, -16, 0.5, 4, 0.64, 32, 0.78, 44, 0.9, 38),
  sh: curve(0, 18, 0.1, 40, 0.22, 34, 0.32, 17, 0.4, 38, 0.49, 72, 0.6, 90, 0.74, 66, 0.86, 30, 0.94, 17),
  ft: curve(0, -8, 0.12, -17, 0.24, -10, 0.36, 27, 0.5, 22, 0.7, 2, 0.9, -7),
  to: curve(0, 4, 0.12, 0, 0.28, 20, 0.36, 22, 0.46, 0, 0.7, 0), arm: 36, elbow: 84, elbowSw: 14, lean: 7, yaw: 7, chest: 15, roll: 4, fly: 0.05, stride: 2.7, abd: 2, bob: 0,
};
const SPRINT: Gait = {
  th: curve(0, 34, 0.09, 21, 0.19, -20, 0.26, -25, 0.34, -13, 0.44, 14, 0.56, 47, 0.7, 70, 0.8, 68, 0.9, 54),
  sh: curve(0, 20, 0.08, 42, 0.18, 17, 0.25, 25, 0.33, 60, 0.42, 98, 0.52, 121, 0.62, 116, 0.74, 88, 0.86, 44, 0.94, 21),
  ft: curve(0, 2, 0.1, -14, 0.2, -4, 0.3, 36, 0.44, 30, 0.66, 8, 0.86, -8),
  to: curve(0, 6, 0.1, 4, 0.22, 28, 0.3, 26, 0.42, 0, 0.7, 6), arm: 62, elbow: 92, elbowSw: 24, lean: 14, yaw: 10, chest: 22, roll: 5, fly: 0.115, stride: 4.1, abd: 1, bob: 0,
};
const c = CH;
export interface Way { carry?: number; guard?: number; keeper?: boolean; /** 0 straight ahead .. 1 sideways */ side?: number; back?: boolean; /** 0..1: he gets away, he pulls up */ drive?: number; brake?: number; arm?: number; elbow?: number; wide?: number; hunch?: number; bounce?: number }
/** full body run cycle. phase in cycles, v in m/s; the feet are only a wish here, body.ts puts them on the ground */
export function locomotion(out: Pose, phase: number, v: number, time: number, o: Way = {}): Pose {
  out.fill(0); const carry = o.carry ?? 0, gd = o.guard ?? 0, side = o.side ?? 0, arm1 = o.arm ?? 1, wide = o.wide ?? 0, hunch = o.hunch ?? 0;
  const wj = smooth(1.5, 3.4, v), js = smooth(4.4, 8.2, v), idle = 1 - smooth(0.15, 1.1, v), rest = idle * (1 - gd);
  const m = (f: (g: Gait) => number) => lerp(lerp(f(WALK), f(JOG), wj), f(SPRINT), js);
  // his arms are ahead of his legs: bent and swinging wide with the first step, still and in front of him while he pulls up
  const drive = o.drive ?? 0, brake = o.brake ?? 0, work = (x: number, all: number) => lerp(x, Math.max(x, all), drive), reach = work(m((g) => g.arm), 60) * (1 - 0.6 * brake), bent = lerp(work(m((g) => g.elbow), 90), 58 + carry * 14 /* with the ball he keeps them short, he does not spread them */, brake * 0.7), chest = work(m((g) => g.chest), 20) * (1 - 0.5 * brake);
  const amp = 1 - idle, pump = Math.max(amp, drive), hold = Math.max(pump, brake) /* and once he stands they sink, they do not drop */, breathe = Math.sin(time * 1.9), shift = Math.sin(time * 0.42) + 0.5 * Math.sin(time * 0.91 + 1), fid = Math.sin(time * 1.3) * Math.sin(time * 0.37 + 2);
  for (const s of ['L', 'R'] as const) {
    const p = phase + (s === 'L' ? 0 : 0.5), sd = s === 'L' ? 1 : -1;
    out[c['thF' + s]] = lerp(9 - shift * sd * 2.5, m((g) => g.th(p)), amp);
    out[c['shF' + s]] = lerp(13 - shift * sd * 6, m((g) => g.sh(p)), amp);
    out[c['ftF' + s]] = lerp(-4, m((g) => g.ft(p)), amp);
    out[c['toF' + s]] = m((g) => g.to(p)) * amp;
    out[c['thA' + s]] = lerp(6, m((g) => g.abd), amp);
    out[c['thT' + s]] = lerp(8, 3, amp);
    const sw = -Math.cos((p + 0.02) * TAU), fw = Math.max(0, sw), bw = Math.max(0, -sw), A = reach * arm1 * (1 - carry * 0.25) * (1 - side * 0.55) * (o.back ? 0.5 : 1);
    // relaxed at rest, pumping at speed, wide and low when he guards
    out[c['arF' + s]] = lerp(lerp(2 + breathe + shift * sd * 2, 20 + fid * 5, gd), sw * A - 5 + js * 4, hold) + brake * 10;
    out[c['arA' + s]] = lerp(lerp(8, 27, gd), 10 + wide + js * 3 + carry * 8 + side * 16 * (1 - carry * 0.5) /* with the ball they are out already */ - fw * 7 * wj, amp) + gd * amp * 9;
    out[c['arT' + s]] = lerp(6, 12 - fw * 24 * wj + bw * 8 * js, amp);
    out[c['foF' + s]] = lerp(lerp(14 + fid * 4 * sd, 52, gd), bent + (o.elbow ?? 0) + sw * m((g) => g.elbowSw) * (1 - brake) - carry * 4, hold);
    out[c['foT' + s]] = lerp(18, 8, amp);
    out[c['haF' + s]] = lerp(lerp(10, 16, amp), -8, brake); out[c['haS' + s]] = -bw * 10 * wj;
    out[c['clF' + s]] = sw * 8 * Math.max(wj, drive) * pump;
    out[c['clU' + s]] = breathe * rest + 3 * js + gd * 2 + brake * 3;
    if (o.keeper) { const k = (1 - smooth(3.5, 6, v)) * smooth(0.1, 0.9, gd), q = (a: string, x: number) => { out[c[a + s]] = lerp(out[c[a + s]], x, k); }; q('arF', 50 + breathe * 2 + fid * 3); q('arA', 40 + fid * 3 * sd); q('arT', -40); q('foF', 70 + breathe * 3); q('foT', 50); q('haF', -14); }
  }
  const w = phase * TAU, lean = m((g) => g.lean) * amp * (o.back ? 0.5 : 1);
  const kg = o.keeper ? gd * (1 - smooth(4, 6.5, v)) : 0;
  out[c.pitch] = lean * 0.45 + gd * 9 + kg * 11; out[c.spF] = lerp(2, lean * 0.3 + 1, amp) + hunch + gd * 7 + kg * 2; out[c.chF] = lerp(2 + breathe * 1.0, lean * 0.3 + 2, amp) + hunch * 0.6 + gd * 5;
  out[c.nkF] = lerp(2, -lean * 0.35, amp) - hunch * 0.7 - gd * 7 - kg * 3; out[c.hdF] = lerp(-3, -lean * 0.5 + carry * 4, amp) - hunch * 0.6 - gd * 10 - kg * 7;
  const st = 1 - side * 0.7, yaw = m((g) => g.yaw) * Math.cos(w) * -1 * amp * st, ch = chest * Math.cos(w) * pump * st;
  out[c.yaw] = yaw; out[c.spT] = ch * 0.4; out[c.chT] = ch * 0.6; out[c.nkT] = -(yaw + ch) * 0.6; out[c.hdT] = -(yaw + ch) * 0.4;
  // over the standing leg: the free hip drops, the trunk stays above the foot
  const r = m((g) => g.roll) * Math.sin(w + 0.55) * amp;
  out[c.roll] = -r * 0.9 + shift * 1.4 * rest; out[c.spS] = r * 1.05 - shift * 1.6 * rest; out[c.chS] = r * 0.45; out[c.hdS] = -r * 0.35 + shift * 0.8 * rest;
  out[c.x] = 0.016 * Math.sin(w + 0.35) * amp * (1 - js * 0.6) + shift * 0.016 * rest;
  out[c.lift] = m((g) => g.fly) * (o.bounce ?? 1) * Math.pow(Math.abs(Math.sin(w - 0.62 * Math.PI - 0.3)), 1.7) * smooth(2.2, 4.5, v) * (1 - side * 0.6);
  return out;
}

// ------------------------------------------------------------------ actions (right footed)
const STAND: PoseKeys = { thF: 11, shF: 17, ftF: -6, thA: 6.5, thT: 9, arF: 4, arA: 12, arT: 6, foF: 26, haF: 12, spF: 3, chF: 3, hdF: -3 };
const RUNISH: PoseKeys = { pitch: 6, spF: 3, chF: 4, hdF: 2, thFL: 26, shFL: 34, ftFL: -8, thFR: -8, shFR: 40, ftFR: 12, arFL: -22, arFR: 26, arA: 18, foF: 70, haF: 12, thA: 3 };
const PRONE: PoseKeys = { pitch: 88, yaw: 0, roll: 0, spF: -6, chF: -10, nkF: -14, hdF: -18, thF: 2, shF: 8, ftF: 40, thA: 8, arF: 120, arA: 40, foF: 70, haF: 0, toF: 0 };

// Back onto his feet. Every way ends over the right boot and bent forwards, ready to run: palms first, then a knee or the toes of the other leg, then that boot alone
/** the boot that has lifted him is under him, the other leg is still behind */
const FIRST: PoseKeys = { ...RUNISH, roll: 0, pitch: 14, thFL: -4, shFL: 48, ftFL: 14, thFR: 37, shFR: 57, ftFR: -21, thA: 4, thT: 3, arFL: 22, arFR: -18, foF: 64, spF: 8, chF: 5, toF: 0, nkF: -2, hdF: -6 };
/** both palms and the left knee on the turf, the right boot comes down between them */
const onKnee = (t: number, first: PoseKeys = {}): [number, PoseKeys][] => [
  [t, { roll: 24, pitch: 52, spS: 0, chS: 0, arFL: 64, arAL: 20, foFL: 12, arFR: 58, arAR: 14, foFR: 20, thFL: 66, shFL: 118, thFR: 118, shFR: 122, ftFR: -20, thAR: 10, spF: 20, hdF: -22, nkF: -12, nkS: 0, hdS: 0, ...first }],
  [t + 0.18, { roll: 7, pitch: 47, arFL: 46, foFL: 18, arFR: 22, arAR: 20, foFR: 40, haF: -20, thFL: 42, shFL: 98, ftFL: 28, thFR: 102, shFR: 104, ftFR: -20 }],
  [t + 0.38, { roll: 3, pitch: 32, thFL: 22, shFL: 78, ftFL: 24, toFL: 10, thFR: 70, shFR: 70, ftFR: -18, thAR: 6, arFL: 26, arFR: -8, arA: 20, foF: 58, haF: 0, spF: 13, chF: 7, hdF: -12, nkF: -6 }],
  [t + 0.58, { ...FIRST }],
];
/** like a sprinter in his blocks: no knee touches the turf, the left leg pushes from its toes */
const onToes = (t: number, first: PoseKeys = {}): [number, PoseKeys][] => [
  [t, { roll: 6, pitch: 70, spS: 0, chS: 0, arFL: 80, arAL: 16, foFL: 10, arFR: 76, arAR: 16, foFR: 14, haF: -56, thFL: 22, shFL: 30, ftFL: 10, toFL: 30, thFR: 122, shFR: 122, ftFR: -24, thAR: 12, spF: 16, chF: 6, hdF: -24, nkF: -16, nkS: 0, hdS: 0, ...first }],
  [t + 0.18, { roll: 3, pitch: 56, arFL: 50, foFL: 22, arFR: 24, arAR: 22, foFR: 44, haF: -20, thFL: 16, shFL: 36, toFL: 20, thFR: 100, shFR: 94, ftFR: -22 }],
  [t + 0.36, { roll: 1, pitch: 36, thFL: 10, shFL: 56, ftFL: 20, toFL: 8, thFR: 64, shFR: 62, ftFR: -18, thAR: 6, arFL: 30, arFR: -14, arA: 20, foF: 60, haF: 0, spF: 12, chF: 6, hdF: -12, nkF: -8 }],
  [t + 0.56, { ...FIRST, pitch: 16 }],
];
/** the left leg of a man who comes out of his seat: folded, he goes up over that knee, or its boot is on the turf like the other one */
const FOLDED: PoseKeys[] = [{ thFL: 60, shFL: 116, ftFL: 24, thAL: 24, thTL: 78 }, { thFL: 67, shFL: 138, ftFL: 40, thAL: 20, thTL: 66 }, { thFL: 54, shFL: 138, ftFL: 40, thAL: 10, thTL: 16 }, { thFL: 26, shFL: 84, ftFL: 26, toFL: 20 }],
  SQUAT: PoseKeys[] = [{ thFL: 108, shFL: 132, ftFL: 14, thAL: 12, thTL: 8 }, { thFL: 106, shFL: 133, ftFL: -16 }, { thFL: 101, shFL: 132, ftFL: -26 }, { thFL: 64, shFL: 105, ftFL: -14, toFL: 14, thAL: 8 }];
/** the same out of a roll: he has his boot closer under him already, and the arm that has held him comes straight up from the turf, it does not swing back once more */
const ROLLED: PoseKeys[] = [FOLDED[0], { ...FOLDED[1], thFR: 104, arFL: 7, arAL: 28, foFL: 34 }, FOLDED[2], FOLDED[3]];
/** Out of the seat, `k` = how long it takes: the right boot stands close in front of him, and with his knee bent as far as it goes his hips swing up over it, `way` m from `z` on. Only then does the leg stretch */
const over = (t: number, k: number, z: number, way: number, left = FOLDED, seat: PoseKeys = {}, turn = 0): [number, PoseKeys][] => ([
  [t, { z, roll: 6, pitch: -36, yaw: 0, spF: 34, chF: 18, spS: 0, chS: 0, nkF: 6, hdF: 0, thFR: 109, shFR: 131, ftFR: 12, toFR: 0, thAR: 7, thTR: 5, arFL: -44, arAL: 24, foFL: 10, haF: -56, arFR: 44, arAR: 22, foFR: 44, ...left[0], ...seat }],
  [t + 0.15 * k, { z: z + way * 0.25, pitch: -8, spF: 34, chF: 16, nkF: 0, hdF: -8, thFR: 106, shFR: 133, ftFR: -16, arFL: -24, arAL: 30, foFL: 16, arFR: 52, ...left[1] }],
  [t + 0.32 * k, { z: z + way * 0.8, roll: 4, pitch: 24, spF: 26, chF: 10, thFR: 99, shFR: 124, ftFR: -28, arFL: 6, foFL: 34, haF: -20, arFR: 34, hdF: -14, ...left[2] }],
  [t + 0.46 * k, { z: z + way, roll: 3, pitch: 34, spF: 18, thFR: 95, shFR: 106, ftFR: -22, arFL: 24, arFR: 8, arA: 24, foF: 46, haF: 0, hdF: -16, nkF: -8, ...left[3] }],
  [t + 0.64 * k, { roll: 1, pitch: 26, thFL: 8, shFL: 62, ftFL: 22, toFL: 8, thAL: 5, thTL: 4, thFR: 59, shFR: 68, ftFR: -18, arFL: 30, arFR: -12, foF: 58, spF: 13, chF: 6, hdF: -10 }],
  [t + 0.78 * k, { ...FIRST }],
] as [number, PoseKeys][]).map(([at, p]) => [at, { ...p, pitch: p.pitch! + turn }]);
/** a slide for as long as a ball can still meet that boot (OUT in rescue.ts): the leg stays out. Bent any further its heel would lift him out of his seat */
const STRETCHED: PoseKeys = { pitch: -52, spF: 29, thFR: 33, shFR: 7, z: 0 };
/** the end of a slide: the leg that was stretched out comes back along the turf, its boot will stand in front of him. It has a tenth of a second for more than half a metre, so it is as far on its way here as the time is, and does not
 *  run into a wall at the end: FOLDS is that knee where he begins to get up, the last of its bend comes when his weight goes over the boot */
const DRAWN: PoseKeys = { pitch: -46, spF: 36, thFR: 81, shFR: 85, ftFR: -8, thTR: 10, thFL: 50, shFL: 120, thTL: 74, arFR: 40, arAR: 56, z: -0.1 }, FOLDS: PoseKeys = { thFR: 106, shFR: 121 };
/** from his left side: he pushes himself up over elbow and palm until he is on his knee, or on his toes */
const side = (t: number): [number, PoseKeys][] => [
  [t, { roll: 80, pitch: 32, yaw: 0, lift: 0, spS: -10, chS: -5, clU: 0, spT: 0, chT: 0, spF: 16, chF: 8, nkF: -6, hdF: -10, nkS: -8, hdS: -8, arFL: 72, arAL: 22, foFL: 62, arFR: 72, arAR: 2, foFR: 34, arT: 0, haF: -40, thFL: 64, shFL: 102, thAL: 8, thFR: 92, shFR: 108, thAR: -2, thT: 3, ftF: 14, toF: 0 }],
  [t + 0.18, { roll: 58, pitch: 44, spS: -6, arFL: 68, arAL: 28, foFL: 30, arFR: 74, arAR: 8, foFR: 24, haF: -56, thFL: 80, shFL: 124, ftFL: 30, toFL: 24, thFR: 112, shFR: 126, ftFR: -14, thAR: -2, nkS: -4, hdS: -4, spF: 20 }],
];
const rise = (t: number) => [...side(t), ...onKnee(t + 0.36, { thFR: 120, shFR: 124, ftFR: -22, thAR: -4 })], rise2 = (t: number): [number, PoseKeys][] => [...side(t), [t + 0.28, { roll: 34, pitch: 54, thFL: 48, shFL: 106, ftFL: 20, thFR: 119, shFR: 126, ftFR: -22, thAR: -6 }], ...onToes(t + 0.40, { roll: 12, pitch: 66, thFL: 36, shFL: 64 })];
/** what carries him meanwhile. That boot is still down when the clip is over: he runs off it */
const risePress = (t: number): Press[] => [[0, t, t + 0.50], [1, t, t + 0.40]], risePlant = (t: number): Plant[] => [[1, t + 0.29, t + 1.1]];

/** after a dive: he lies on his own left side. With the ball he curls up around it, looks where everybody is and gets up in his own time */
const curl = (t: number): [number, PoseKeys][] => [
  [t, { roll: 90, pitch: 12, lift: 0, ...HUG, arF: 52, spS: 0, chS: 0, clU: 0, spF: 24, chF: 14, nkF: 8, hdF: 6, nkS: -6, thFL: 66, shFL: 88, thAL: 6, thFR: 88, shFR: 100, thAR: -8, thTR: -8, ftF: 12, haF: 24 }],
  [t + 0.34, { roll: 84, pitch: 20, thFL: 78, shFL: 104, nkF: -4, hdF: -6 }],
  [t + 0.60, { roll: 34, pitch: 44, thFL: 96, shFL: 128, ftFL: 34, toFL: 34, thFR: 74, shFR: 92, ftFR: -18, thAR: 14, thTR: 8, spF: 20, chF: 10, nkS: 0, arF: 44 }],
  [t + 0.84, { roll: 6, pitch: 30, thFL: 40, shFL: 96, ftFL: 24, toFL: 0, thFR: 62, shFR: 74, spF: 14 }],
  [t + 1.06, { ...STAND, ...HUG, roll: 0, pitch: 5, spF: 5, chF: 3, nkF: 0, hdF: -3, thT: 9 }],
];
/** nothing in his hands: palm on the turf, knee under him, up and looking for the ball. `first` = what is different as he lies there */
const scramble = (t: number, first: PoseKeys = {}): [number, PoseKeys][] => [
  [t, { roll: 88, pitch: 12, lift: 0, spS: 0, chS: 0, clU: 0, spF: 10, chF: 4, nkF: -8, hdF: -14, nkS: -10, arFL: 104, arAL: 34, foFL: 26, arFR: 66, arAR: 6, foFR: 34, haF: -20, thFL: 54, shFL: 84, thAL: 6, thFR: 84, shFR: 96, thAR: -6, ftF: 14, ...first }],
  [t + 0.20, { roll: 58, pitch: 42, spT: 0, chT: 0, clU: 0, clF: 0, arFL: 66, arAL: 24, foFL: 36, arFR: 74, arAR: 8, foFR: 18, haF: -50, thFL: 94, shFL: 124, ftFL: 34, toFL: 34, thFR: 76, shFR: 94, nkS: -4, hdT: 0 }],
  [t + 0.38, { roll: 16, pitch: 50, arF: 72, arA: 16, foF: 14, fi: 0, thFL: 70, shFL: 112, thFR: 82, shFR: 92, ftFR: -18, thAR: 14, spF: 14, hdF: -26, nkF: -14, nkS: 0 }],
  [t + 0.56, { ...SET, pitch: 30, roll: 2, haF: -12, ftFL: 6, thFL: 26, shFL: 66, toF: 0, arT: 0 }],
  [t + 0.74, { ...SET, roll: 0 }],
];
/** the ball has gone through: from the moment his hands were there (`hit`) until he is down (`land`) they come out of the stretch, the lower arm takes the fall, the upper one drops, his chest opens after the ball */
const empty = (keys: [number, PoseKeys][], hit: number, land: number): [number, PoseKeys][] => keys.map(([t, p]) => { const u = (t - hit) / (land - hit), k = (a: number, b: number) => lerp(a, b, u); return u <= 0 || u > 1 ? [t, p] : [t, { ...p, arFL: k(156, 104), arAL: k(18, 36), foFL: k(6, 52), arFR: k(146, 52), arAR: k(-14, 12), foFR: k(10, 78), haF: k(-10, -4), clU: k(12, 0), spT: k(0, -10), chT: k(0, -18) }]; });
/** one dive, three endings: `name` with the ball in his hands, `name + 'x'` when he has beaten it away, `name + 'n'` with nothing. `vain` = the whole flight of the last one, a movement of its own: it is over the same spots at the same times. `rests` = how his arms lie after it */
const dive = (name: string, keys: [number, PoseKeys][], end: number, o: Opt, vain: [number, PoseKeys][], rests: PoseKeys = RESTS): Clip[] => { const q: Opt = { base: SET, free: true, lean: 0, blend: 22, ...o }; return [clip(name, [...keys, ...curl(end)], q), clip(name + 'x', [...keys, ...scramble(end)], q), clip(name + 'n', [...vain, ...scramble(end, rests)], q)]; };
/** the lower arm of a vain flight lies flat along the turf, its palm down: it does not press its elbow into it */
const PROPS: PoseKeys = { arAL: 10, haFL: -10 };
/**
 * After a flight that never got there both of them lie further out: the lower arm still points past his head, and the upper hand is flat on the turf in front of his lower ribs. That one has taken his weight: the hand has stayed where it
 * came down, his chest has sunk towards it, so elbow and shoulder have given way a little. Over it he gets up. His neck is tired: his eyes are still on the ball, but his head does not stand up from his shoulders (nkS) before the rest of him
 */
const RESTS: PoseKeys = { nkS: -2, arFL: 120, arAL: 13, foFL: 26, haFL: 4, clUR: 5, arFR: 49, arAR: -19, arTR: -64, foFR: 61, foTR: 8, haFR: -58, fiR: -24 };
/** a keeper in his crouch, ready for a shot */
const SET: PoseKeys = { thF: 50, shF: 84, ftF: -32, thA: 15, thT: 14, pitch: 22, spF: 10, chF: 6, nkF: -10, hdF: -18, arF: 50, arA: 40, arT: -40, foF: 70, foT: 50, haF: -14 };
/*
 * Flights after a ball he does not get. One glove goes for it all alone, at the full length of its arm (`long` in body.ts lays it past his head), the palm to the pitch and the wrist opened to the ball: that takes a forearm turned in,
 * arT + foT about -60. On the way down the lower arm turns in further, to about -130: only then its palm looks at the turf and not at the sky. The other arm keeps his balance: its elbow is bent and stays near his ribs, the forearm is in front
 * of him, palm down. It never stands up from his shoulder, so his chest does not open to the sky by more than a few degrees either. The near leg has pushed him off and trails, long; the far knee is up and open. His trunk bends into the
 * reach and springs back when the ball is through. `roll`, `lift` and the times are those of the save beside it: the simulation throws him the same way, and his boots leave the turf in the same moment. His neck is not turned here: his
 * eyes are on the ball (`follow` in body.ts), a drawn turn on top of that takes it past its end. Along the turf he is down before his head is round, there it helps a little.
 *
 * VAIN_MID and VAIN_TOP also carry the saves that one glove makes (`tipped` below). What belongs to the man who never gets there alone is in VAIN_LOW, LOST_MID and LOST_TOP: when the ball is through he does not take that arm back, it stays
 * long as he falls (`hands` in body.ts holds it there first) and comes down past his head. The other arm never goes back to his hip, and never up to his throat either. In the air it strains against the one that reaches: out from his side, so that
 * there is air between glove and shirt for whoever stands in front of him, and never still, see LOST_MID. On the way down its forearm is turned in across his lower ribs (arT about -70), so it is not parallel to one that reaches straight ahead.
 * From there the whole arm swings over in front of his ribs, nearly all of that is arA: the elbow opens as the hand looks for the turf, fingers spread, the shoulder blade comes round with it (clF), the palm is down when his weight gets there,
 * and then the elbow gives. The shoulder that reaches is up at his ear, the other one is down. What that arm looks like, on his skin as well, is measured in tools/freearm.ts
 */
/** along the turf: the lower glove skims it, the upper arm is thrown up in front of him with the leap, stays above his ribs until the ball is by him and breaks the fall, its hand comes down just after him */
const VAIN_LOW: [number, PoseKeys][] = [
  [0, { ...SET }],
  [0.12, { pitch: 28, roll: 16, thFL: 62, shFL: 98, thAL: 22, thFR: 34, shFR: 50, thAR: 20, ftFR: 12, spS: 2, chS: -2, arFL: 44, arAL: 36, arTL: -26, foFL: 50, foTL: 4, arFR: 44, arAR: 32, arTR: -30, foFR: 66, foTR: 26, hdF: -14, lift: -0.08 }],
  [0.24, { pitch: 20, roll: 48, thFL: 46, shFL: 74, thAL: 14, thFR: 50, shFR: 78, thAR: 16, ftFR: 26, spF: 4, chF: 1, spS: 4, chS: 2, chT: -2, clUL: 9, arFL: 100, arAL: 34, arTL: -24, foFL: 38, foTL: -26, haFL: -20, arFR: 74, arAR: 39, arTR: -35, foFR: 51, foTR: 0, haFR: -19, fiR: -10, lift: -0.16 }],
  [0.36, { pitch: 11, roll: 80, thFL: -12, shFL: 20, ftFL: 40, thAL: 3, thFR: 76, shFR: 100, thAR: 14, ftFR: 28, spF: -2, chF: -4, spS: 6, chS: 5, spT: -3, chT: -5, clUL: 18, clUR: -3, arFL: 154, arAL: 14, foFL: 12, foTL: -46, haFL: -28, fiL: -24, arFR: 45, arAR: 28, arTR: -19, foFR: 61, foTR: -38, haFR: -18, fiR: -16, lift: 0.01 }],
  [0.45, { roll: 88, lift: 0, thFL: 4, shFL: 42, thFR: 58, shFR: 80, thAR: 8, spF: 4, chF: 0, spS: 0, chS: 0, chT: -6, hdF: -8, clUL: 13, clUR: 0, clFR: 5, arFL: 147, arAL: 13, arTL: -42, foFL: 20, foTL: -64, haFL: -14, fiL: -12, arFR: 48, arAR: -2, arTR: -62, foFR: 52, foTR: 4, haFR: -40, fiR: -14 }],
  [0.54, { thFL: 34, shFL: 68, thFR: 66, shFR: 84, thAR: 0, spF: 8, chF: 3, spT: -1, chT: -2, clUL: 4, clFR: 12, arFL: 134, arAL: 12, arTL: -56, foFL: 33, foTL: -76, haFL: 0, fiL: 0, arFR: 50, arAR: -18, arTR: -64, foFR: 54, foTR: 8, haFR: -56, fiR: -24, hdT: -10 }],
];
/** full stretch in the air: the lower glove reaches, the upper arm trails low beside his ribs behind that leap and comes round in front of him on the way down */
const VAIN_MID: [number, PoseKeys][] = [
  [0, { ...SET }],
  [0.14, { pitch: 26, roll: 12, thFL: 68, shFL: 106, thAL: 22, thFR: 30, shFR: 42, thAR: 18, ftFR: 14, spS: -1, chS: -3, arFL: 22, arAL: 36, arTL: -26, foFL: 54, foTL: 10, arFR: 32, arAR: 32, arTR: -30, foFR: 66, foTR: 24, hdF: -16, lift: -0.09 }],
  [0.28, { pitch: 10, roll: 40, thFL: 8, shFL: 14, ftFL: 38, thAL: 14, thFR: 80, shFR: 104, thAR: 10, ftFR: 20, spF: 4, chF: 0, spS: 4, chS: 4, spT: -2, chT: -4, clUL: 8, arFL: 100, arAL: 42, arTL: -22, foFL: 44, foTL: -20, haFL: -20, arFR: 14, arAR: 30, arTR: -24, foFR: 60, foTR: 6, lift: 0.14 }],
  [0.43, { pitch: 2, roll: 70, thFL: -16, shFL: 14, ftFL: 42, thAL: 2, thFR: 70, shFR: 94, thAR: 18, ftFR: 28, spF: -4, chF: -6, spS: 8, chS: 7, spT: -3, chT: -6, nkS: 4, clUL: 16, clUR: 2, arFL: 156, arAL: 14, arTL: -18, foFL: 10, foTL: -40, haFL: -28, fiL: -24, arFR: 6, arAR: 28, arTR: -22, foFR: 54, foTR: -10, haFR: -10, lift: 0.50 }],
  [0.55, { roll: 77, lift: 0.43, thFL: -12, shFL: 28, thFR: 48, shFR: 70, thAR: 22, spF: 0, chF: -3, spS: 3, chS: 2, spT: -5, chT: -9, clUL: 10, arFL: 142, arAL: 20, arTL: -30, foFL: 24, foTL: -54, haFL: -16, fiL: -6, arFR: 20, arAR: 22, foFR: 54, foTR: -16 }],
  [0.65, { roll: 83, lift: 0.27, thFL: 2, shFL: 48, thFR: 36, shFR: 50, thAR: 14, spF: 6, chF: 1, spS: -4, chS: -3, nkS: 0, clUL: 4, arFL: 126, arAL: 18, arTL: -44, foFL: 36, foTL: -68, haFL: -12, fiL: 0, arFR: 38, arAR: 15, arTR: -18, foFR: 52, foTR: -20 }],
  [0.75, { roll: 87, lift: 0.04, thFL: 16, shFL: 52, thFR: 44, shFR: 64, thAR: 4, spT: -3, chT: -6, arFL: 111, arAL: 10, arTL: -54, foFL: 36, foTL: -75, haFL: -8, arFR: 57, arAR: 9, arTR: -12, foFR: 44, foTR: -26, haFR: -18 }],
  [0.81, { roll: 90, lift: 0, thFR: 60, shFR: 86, thAR: -6, spF: 10, chF: 4, spS: 0, chS: 0, nkS: -6, clU: 0, arFL: 106, arAL: 8, arTL: -56, foFL: 32, foTL: -76, arFR: 64, arAR: 7, arTR: -10, foFR: 40, foTR: -28 }],
];
/** up as much as across: only the upper glove gets that high, over his far shoulder. The lower arm is bent under him with its palm down all the way, as if it leant on the air, and is down first */
const VAIN_TOP: [number, PoseKeys][] = [
  [0, { ...SET }],
  [0.15, { pitch: 22, roll: 8, thFL: 70, shFL: 110, thAL: 18, thFR: 34, shFR: 50, thAR: 14, ftFR: 12, spS: 0, chS: -3, arFL: 26, arAL: 38, arTL: -34, foFL: 62, foTL: 10, arFR: 8, arAR: 32, arTR: -22, foFR: 50, foTR: 12, hdF: -24, lift: -0.10 }],
  [0.29, { pitch: 2, roll: 28, thFL: 0, shFL: 6, ftFL: 40, thAL: 10, thFR: 88, shFR: 108, thAR: 8, ftFR: 20, spF: 2, chF: -2, spS: 4, chS: 4, chT: 4, clUR: 8, clUL: 3, arFR: 112, arAR: 30, arTR: -20, foFR: 46, foTR: -18, haFR: -20, arFL: 20, arAL: 42, arTL: -36, foFL: 60, foTL: -36, haFL: -18, lift: 0.26, hdF: -26 }],
  [0.47, { pitch: -4, roll: 52, thFL: -20, shFL: 18, ftFL: 42, thAL: 0, thFR: 66, shFR: 102, thAR: 18, ftFR: 30, spF: -4, chF: -8, spS: 10, chS: 8, spT: 3, chT: 8, nkS: 4, clUR: 17, clUL: 4, arFR: 164, arAR: 12, arTR: -18, foFR: 10, foTR: -40, haFR: -28, fiR: -24, arFL: 12, arAL: 42, arTL: -38, foFL: 56, foTL: -68, haFL: -24, lift: 0.94 }],
  [0.62, { roll: 66, lift: 0.83, thFL: -14, shFL: 36, thFR: 46, shFR: 76, thAR: 24, spF: 0, chF: -4, spS: 4, chS: 3, spT: 0, chT: 0, clUR: 10, arFR: 142, arAR: 25, foFR: 28, foTR: -34, haFR: -12, fiR: -6, arFL: 36, arAL: 38, arTL: -42, foFL: 54, foTL: -72, haFL: -20 }],
  [0.75, { roll: 77, lift: 0.54, thFL: 0, shFL: 48, thFR: 34, shFR: 54, thAR: 18, spF: 5, chF: 0, spS: -2, chS: -2, spT: -3, chT: -6, nkS: 0, clU: 3, arFR: 96, arAR: 14, foFR: 54, foTR: -30, fiR: 0, arFL: 66, arAL: 28, arTL: -48, foFL: 46, foTL: -74, haFL: -14 }],
  [0.88, { roll: 85, lift: 0.08, thFL: 16, shFL: 52, thFR: 44, shFR: 62, thAR: 6, spS: -3, chS: -2, arFR: 76, arAR: 11, arTR: -12, foFR: 46, haFR: -18, arFL: 92, arAL: 14, arTL: -54, foFL: 38, foTL: -76, haFL: -10 }],
  [0.95, { roll: 90, lift: 0, thFR: 60, shFR: 86, thAR: -6, spF: 10, chF: 4, spS: 0, chS: 0, nkS: -6, clU: 0, arFR: 67, arAR: 9, arTR: -10, foFR: 40, arFL: 104, arAL: 8, arTL: -56, foFL: 32, haFL: -8 }],
];
/** the two of them when he never gets there, by the time of the key. In the air the last of the stretch comes after the ball: shoulder and wrist go on, and the leg that has pushed him off trails on behind him.
 *  The other arm flies up in front of him with the leap and is pulled out and down beside him as the ball comes, its elbow opening, then it goes on round into the brace. Up there, where only the upper glove reaches, there is room below the lower
 *  arm: it is thrown out as wide as it gets, against the one over his head. It must not stand up from his shoulder in the middle flight, where it is the upper one, nor hang towards his hips: from the front that is a hand on his shorts.
 *  A ball that is still in front of him has the long arm reach straight ahead (`strain` in body.ts), and pointing ahead as well the two would be side by side: after a middle ball this one goes out to his side then, see SPREADS in body.ts, after a high one its forearm sinks, see HANGS */
const LOST_MID: Record<number, PoseKeys> = {
  0.14: { arFR: 44, arAR: 34, arTR: -36 },
  0.28: { clUL: 9, clFL: 3, arFR: 76, arAR: 33, arTR: -54, foFR: 57, foTR: 9, haFR: -22 },
  0.43: { clUL: 18, clUR: -3, clFL: 6, arFL: 160, foFL: 8, arFR: 36, arAR: 26, arTR: -38, foFR: 45, foTR: -4, haFR: -19, fiR: -16 },
  0.55: { thFL: -15, shFL: 18, spS: 4, chS: 3, clUL: 20, arFL: 156, arAL: 15, arTL: -28, foFL: 13, foTL: -50, haFL: -14, fiL: -14, arFR: 48, arAR: 15, arTR: -38, foFR: 44, foTR: -15, haFR: -18 },
  0.65: { thFL: -6, shFL: 32, clUL: 13, arFL: 147, arAL: 14, foFL: 32, haFL: -8, fiL: -6, clFR: 3, arFR: 45, arAR: 6, arTR: -38, foFR: 41, foTR: 2, haFR: -22 },
  0.75: { thFL: 10, shFL: 46, spT: -2, chT: -4, clUL: 6, clFL: 0, arFL: 138, arAL: 13, foFL: 33, haFL: -2, fiL: 0, clFR: 8, arFR: 55, arAR: -18, arTR: -66, foFR: 37, foTR: 6, haFR: -46, fiR: -14 },
  0.81: { thFL: 16, shFL: 52, spT: -1, chT: -2, nkS: 0, arFL: 131, arAL: 13, foFL: 28, foTL: -78, haFL: 4, clFR: 12, arFR: 52, arAR: -24, arTR: -64, foFR: 47, foTR: 8, haFR: -56, fiR: -24 },
}, /** up there it is the upper glove that stays long, then folds and drops past his face to the same spot in front of his ribs; the lower arm is down first */ LOST_TOP: Record<number, PoseKeys> = {
  0.29: { arAL: 39, arTL: -53, foFL: 66, foTL: -34, haFL: -21 },
  0.47: { clUR: 19, clUL: -2, arFL: -11, arAL: 78, arTL: -30, foFL: 46, foTL: -42, haFL: -11, fiL: -16 },
  0.62: { thFL: -18, shFL: 24, clUR: 20, arFR: 158, arAR: 16, foFR: 14, haFR: -14, fiR: -14, arFL: 33, arAL: 63, arTL: -38, foFL: 42, foTL: -73, haFL: -14 },
  0.75: { thFL: -6, shFL: 38, clUR: 10, arFR: 112, arAR: 10, arTR: -40, foFR: 52, foTR: -14, haFR: -22, clFR: 3, arFL: 70, arAL: 34, fiL: -8 },
  0.88: { spT: -2, chT: -4, clUR: 3, clFR: 8, arFR: 60, arAR: -8, arTR: -58, foFR: 48, foTR: 4, haFR: -44, fiR: -14, arFL: 102, fiL: 0 },
  0.95: { spT: -1, chT: -2, nkS: 0, clFR: 12, arFR: 52, arAR: -28, arTR: -64, foFR: 47, foTR: 8, haFR: -56, fiR: -24, arFL: 114, arAL: 12, foFL: 28, haFL: 2 },
};
/** the flight `keys` with what is different in it */
const redrawn = (keys: [number, PoseKeys][], other: Record<number, PoseKeys>) => keys.map(([t, p]): [number, PoseKeys] => [t, { ...p, ...other[t] }]);
/*
 * The same two flights when that one glove does get there and turns the ball away. Trunk, legs and the arm that balances him are those above, written down here is only what the hand at the ball does, by the time of its key: the wrist is
 * opened on the way, at the ball most of all, then elbow and wrist push through behind it, and from the next key on that arm comes down as above. It is as long at the ball as it is drawn here: body.ts holds his trunk back for that
 * (LONE) and lets him jump only as high as this arm needs it. The little that is left the elbow bends, the way arT + foT turn it: at about -60 it goes out to the side, turned the other way it would come in front of his face.
 * His chin stays lower than in vain, no eyes that follow the ball turn his head here.
 */
/** the lower glove: his head leans away from that arm */
const TIPS_MID: Record<number, PoseKeys> = {
  0.14: { arTL: -36, foTL: 22 },
  0.28: { arTL: -36, foTL: -6, haFL: -34 },
  0.43: { arTL: -36, foTL: -22, haFL: -42, hdF: -12, nkS: -6, hdS: -6 },
  0.55: { arFL: 150, arAL: 24, arTL: -36, foFL: 8, foTL: -30, haFL: 10, fiL: -18 },
  0.65: { hdS: 0 },
};
/** the upper glove: up and away from his head, not along it */
const TIPS_TOP: Record<number, PoseKeys> = {
  0.15: { arTR: -36, foTR: 24 },
  0.29: { arTR: -36, foTR: -4, haFR: -34, hdF: -20 },
  0.47: { arAR: 24, arTR: -36, foTR: -22, haFR: -42, hdF: -14 },
  0.62: { arFR: 150, arAR: 22, foFR: 12, foTR: -28, haFR: 10, fiR: -18 },
  0.75: { arTR: -18, haFR: -14 },
};
/** From the turf once more: he gathers his legs under him, pushes himself along the grass and stretches after it */
const AGAIN: [number, PoseKeys][] = [
  [0, { roll: 80, pitch: 22, yaw: 0, lift: 0, spS: 0, chS: 0, spF: 12, chF: 6, nkF: -8, hdF: -14, nkS: -8, clU: 0, arFL: 98, arAL: 34, arT: 0, foFL: 36, arFR: 72, arAR: 4, foFR: 44, foT: 30, haF: -18, thFL: 66, shFL: 100, thAL: 8, thFR: 88, shFR: 106, thAR: -4, thT: 6, ftF: 16, toF: 0 }],
  [0.09, { roll: 74, pitch: 26, thFL: 80, shFL: 114, ftFL: 24, thFR: 94, shFR: 112, arFL: 106, foFL: 44, arFR: 84, foFR: 52 }],
  [0.22, { roll: 84, pitch: 12, spF: 4, chF: 2, spS: 4, chS: 3, nkS: -4, clU: 10, thFL: 26, shFL: 44, ftFL: 32, thFR: 50, shFR: 70, ftFR: 30, thAR: 0, arFL: 134, arAL: 24, foFL: 10, arFR: 120, arAR: -18, foFR: 14, haF: -8 }],
  [0.34, { roll: 88, spS: 0, chS: 0, thFL: 32, shFL: 58, thFR: 60, shFR: 84 }],
];
/**
 * And when he is too late for that one as well. Trunk and legs are those above, written down here is what his arms do, by the time of its key. The lower one holds him: elbow and forearm lie on the turf in front of his ribs, further down than any
 * ball he goes for comes by. The upper one waits bent and low in front of his belly. It only flicks after the ball when that is through, not at full length, and drops again. He does not stretch, and neither glove comes near his face
 */
const GROPES: Record<number, PoseKeys> = {
  0: { arFL: 84, arAL: 16, arTL: -10, foFL: 40, foTL: -40, arFR: 60, arAR: 10, arTR: -12, foFR: 56, foTR: 4 },
  0.09: { arFL: 62, arAL: 2, arTL: -18, foFL: 46, foTL: -70, haFL: -10, arFR: 48, arAR: 13, foFR: 66, foTR: -8, haFR: -12 },
  0.22: { spS: 0, chS: 0, clU: 0, chT: -6, arFL: 52, arAL: -4, foFL: 45, foTL: -82, haFL: -8, arFR: 44, arAR: 14, arTR: -16, foFR: 68, foTR: -14, haFR: -10 },
  0.34: { chT: -10, arFR: 96, arAR: 26, arTR: -14, foFR: 30, foTR: -30, haFR: -22 },
}, /** and so that arm goes on holding him until he gets up over it */ HOLDS: PoseKeys = { arFL: 54, arAL: 0, foFL: 46, haFL: -10 };
/** a flight of `vain` with what the hand at the ball does in it */
const tipped = (name: string, vain: [number, PoseKeys][], hand: Record<number, PoseKeys>, end: number, o: Opt): Clip => clip(name, [...vain.map(([t, p]): [number, PoseKeys] => [t, { ...p, ...hand[t] }]), ...scramble(end, PROPS)], { base: SET, free: true, lean: 0, blend: 22, ...o });

/** the striking leg has just come down in front */
const RUN_R: PoseKeys = { yaw: 0, pitch: 6, roll: 0, spF: 3, chF: 4, chT: 0, spS: 0, nkF: 0, hdF: 2, lift: 0, thFR: 26, shFR: 34, ftFR: -8, thFL: -8, shFL: 40, ftFL: 12, arFR: -22, arFL: 26, arA: 18, foF: 70, haF: 12, thA: 3, thT: 3, toF: 0 };
const HUG: PoseKeys = { arF: 10, arA: 17, arT: -24, foF: 116, foT: 38, haF: 24 };
/** a throw-in: both palms lie on the sides of the ball, in front of his chest and in front of his forehead. Actors puts it between them, tools/throwpose.ts measures it on the skin */
const PALMS: PoseKeys = { clU: 8, clF: -7, arF: 15, arA: 3, arT: -32, foF: 114, foT: -4, haF: -38, haS: 11 }, RAISED: PoseKeys = { clU: 11, clF: 1, arF: 123, arA: 16, arT: -18, foF: 62, foT: 9, haF: -9, haS: 5, spF: 0, chF: -2, hdF: -6 };
/** bent over a ball on the turf */
const DOWN: PoseKeys = { pitch: 42, spF: 22, chF: 13, nkF: -8, hdF: -10, clU: 0, clF: 2, arF: 66, arA: 6, arT: -20, foF: 18, foT: 6, haF: -12, haS: 7 };
const TIP: [number, PoseKeys][] = [ // straight up, a last hand pushes it over
  [0, { ...SET, thF: 54, shF: 90, ftF: -32, arF: -20 }],
  [0.14, { thF: 0, shF: 8, ftF: 38, pitch: -4, arF: 110, foF: 30, lift: 0.22, hdF: -28 }],
  [0.30, { pitch: -12, roll: 14, thFL: -12, shFL: 24, thFR: 30, shFR: 64, ftF: 34, arFL: 172, arAL: 10, foFL: 4, haFL: -30, arFR: 130, arAR: 30, foFR: 30, spF: -10, chF: -12, clUL: 16, lift: 0.74 }],
  [0.44, { pitch: -20, roll: 24, arFL: 186, lift: 0.60 }],
  [0.66, { pitch: -34, roll: 44, thF: 24, shF: 40, arFL: 120, arAL: 50, arFR: 40, arAR: 60, clUL: 0, lift: 0.04 }],
  [0.80, { pitch: -44, roll: 58, thF: 50, shF: 74, spF: 16, chF: 10, arF: 30, lift: 0 }],
  [1.12, { pitch: 14, roll: 24, thFL: 88, shFL: 120, thFR: 50, shFR: 80, spF: 22, spT: 0, chT: 0, arF: 30, arA: 26, foF: 34, haF: -20 }],
  [1.44, { ...STAND, roll: 0, pitch: 4 }],
], OVER: Opt = { hit: 0.30, base: SET, free: true, lean: 0, blend: 22 };
/** the hands of people who greet a stand: arms down and trunk straight again; hands apart before they clap, tired, over the head; one hand round the other wrist, and pulling */
const REST: PoseKeys = { ...STAND, foT: 0, haS: 0, clU: 0, clF: 0, spS: 0, spT: 0, chS: 0, chT: 0, nkF: 0, nkS: 0, hdS: 0 };
const OPEN: PoseKeys = { arFL: 20, arAL: 10, arTL: -24, foFL: 86, foTL: 6, haFL: -6, arFR: 29, arAR: 25, arTR: -22, foFR: 88, foTR: -7, haFR: -4, chF: 0, hdF: -5 };
const LOW: PoseKeys = { arFL: 13, arAL: 7, arTL: -24, foFL: 78, foTL: 10, haFL: 0, arFR: 19, arAR: 17, arTR: -20, foFR: 71, foTR: -8, haFR: 3, spF: 6, chF: 5, hdF: 1 };
const HIGH: PoseKeys = { arFL: 136, arAL: 23, arTL: -8, foFL: 38, haFL: -4, arFR: 148, arAR: 26, arTR: -8, foFR: 24, haFR: -2, foT: 0, chF: -5, spF: 3, hdF: -8, clF: 0, clUL: 4, clUR: 8, spS: 2 };
const GRIP: PoseKeys = { arFL: 25, arAL: -2, arTL: -28, foFL: 74, foTL: -18, haFL: -19, haSL: 6, arFR: 18, arAR: 2, arTR: -43, foFR: 92, foTR: -22, haFR: -3, haSR: 1, spF: 5, chF: 5, nkF: 3, hdF: 1 };
const TUG: PoseKeys = { ...GRIP, foTL: -9, haFL: -12, arFR: 18, arAR: 6, arTR: -52, foFR: 95, haFR: -8, haSR: 4 };

const RAW: Clip[] = [
  // ---------------------------------------------------------------- striking the ball: hips back, knee bent, opposite arm away - then everything unwinds
  clip('pass', [
    [0, { yaw: -16, pitch: 5, roll: 4, thFR: -24, shFR: 60, ftFR: -4, thTR: 30, thAR: 8, thFL: 24, shFL: 34, ftFL: -12, arFL: -14, arAL: 40, foFL: 36, arFR: 16, arAR: 26, foFR: 46, chT: 12, hdF: 20, nkF: 6 }],
    [0.11, { yaw: -8, pitch: 4, roll: 8, thFR: 20, shFR: 24, ftFR: -14, thTR: 60, thAR: 4, thFL: 6, shFL: 30, ftFL: -14, arFL: 14, arAL: 42, arFR: -8, arAR: 34, chT: 0, hdF: 24 }],
    [0.22, { yaw: 4, pitch: 2, roll: 5, thFR: 44, shFR: 16, thTR: 48, thAR: -4, thFL: -8, shFL: 18, arFL: 30, arAL: 30, arFR: -24, chT: -10, hdF: 10 }],
    [0.42, { ...RUN_R }],
  ], { hit: 0.11, base: RUNISH, blend: 26, lean: 0.5, look: 0.6 }),
  clip('pass_out', [ // a flick from the outer edge: the knee turns in, toes down and in, hardly any swing, and it is gone while he still looks elsewhere
    [0, { yaw: -4, pitch: 6, roll: 4, thFR: -16, shFR: 64, ftFR: 14, thTR: -8, thAR: 6, thFL: 24, shFL: 34, ftFL: -12, arFL: -10, arAL: 38, foFL: 40, arFR: 12, arAR: 34, foFR: 46, chT: 6, hdF: 20, nkF: 6 }],
    [0.11, { yaw: 10, pitch: 5, roll: 9, thFR: 22, shFR: 32, ftFR: 28, ftRR: -12, thTR: -40, thAR: 12, thFL: 6, shFL: 30, ftFL: -14, arFL: 10, arAL: 38, arFR: -6, arAR: 48, chT: -2, hdF: 22 }],
    [0.21, { yaw: 8, roll: 6, thFR: 38, shFR: 30, ftFR: 20, thTR: -22, thAR: 18, thFL: -6, shFL: 20, arFL: 24, arFR: -18, chT: -8, hdF: 10 }],
    [0.42, { ...RUN_R, ftRR: 0 }],
  ], { hit: 0.11, base: RUNISH, blend: 26, lean: 0.5, look: 0.6 }),
  clip('heel', [
    [0, { yaw: 0, pitch: 10, thFR: 34, shFR: 40, ftFR: -16, thFL: 14, shFL: 34, ftFL: -12, arFL: 20, arFR: 16, arA: 40, foF: 44, hdF: 24 }],
    [0.11, { pitch: 16, thFR: -6, shFR: 42, ftFR: -18, thFL: 20, shFL: 42, arFL: -20, arFR: 30, spF: 10, chT: -12, hdT: -24 }],
    [0.21, { pitch: 14, thFR: -22, shFR: 74, ftFR: 8, thFL: 12, shFL: 30, hdT: -30 }],
    [0.42, { ...RUNISH, chT: 0, hdT: 0 }],
  ], { hit: 0.11, base: RUNISH, blend: 26, lean: 0.4 }),
  clip('shoot', [
    [0, { yaw: -30, pitch: 2, roll: 10, spF: -8, chF: -8, chT: 28, thFR: -34, shFR: 98, ftFR: 34, thAR: 14, thFL: 36, shFL: 38, ftFL: -6, arFL: -36, arAL: 84, foFL: 22, arFR: 26, arAR: 34, foFR: 52, hdF: 22, nkF: 8 }],
    [0.10, { yaw: -16, pitch: -4, roll: 14, spF: 2, chT: 17, thFR: 2, shFR: 96, ftFR: 48, arFL: -20, arAL: 80 }],
    [0.19, { yaw: 2, pitch: -9, roll: 19, spF: 13, chF: 9, chT: -4, spS: -6, thFR: 33, shFR: 42, ftFR: 54, thAR: 12, thFL: 6, shFL: 34, ftFL: -18, arFL: 8, arAL: 64, arFR: -14, arAR: 44, hdF: 24 }],
    [0.30, { yaw: 24, pitch: -8, roll: 14, spF: 24, chF: 13, chT: -26, thFR: 94, shFR: 8, ftFR: 46, thAR: -4, thFL: -8, shFL: 16, ftFL: 14, toFL: 22, arFL: 52, arAL: 34, foFL: 32, arFR: -54, arAR: 42, foFR: 28, hdF: 6, nkF: 2, lift: 0.04 }],
    [0.42, { yaw: 29, pitch: -1, roll: 8, thFR: 86, shFR: 24, ftFR: 28, thFL: -16, shFL: 28, lift: 0.065 }],
    [0.58, { yaw: 12, pitch: 7, roll: 2, spS: 0, spF: 14, thFR: 40, shFR: 32, ftFR: -6, thFL: -12, shFL: 50, toFL: 0, chT: -10, arFL: 26, arFR: -26, lift: 0 }],
    [0.78, { ...RUN_R }],
  ], { hit: 0.19, base: RUNISH, blend: 24, lean: 0.35 }),
  clip('shoot_out', [ // outside of the boot: his hips stay shut and the knee turns in, toes down and inwards; the leg cuts across the ball and stays low, the arm on that side goes out and his trunk falls away over the standing foot
    [0, { yaw: -12, pitch: 3, roll: 8, spF: -3, chF: -4, chT: 14, thFR: -32, shFR: 94, ftFR: 30, thAR: 10, thTR: -6, thFL: 34, shFL: 38, ftFL: -8, arFL: -26, arAL: 60, foFL: 36, arFR: 20, arAR: 46, foFR: 46, hdF: 22, nkF: 8 }],
    [0.10, { yaw: -2, pitch: 0, roll: 13, spF: 4, chT: 8, thFR: 0, shFR: 90, ftFR: 40, thTR: -18, arFL: -10, arAR: 56 }],
    [0.19, { yaw: 12, pitch: -4, roll: 20, spF: 12, chF: 6, chT: -6, spS: -7, thFR: 30, shFR: 28, ftFR: 46, ftRR: -12, thTR: -42, thAR: 14, thFL: 8, shFL: 36, ftFL: -18, arFL: 10, arAL: 52, arFR: -8, arAR: 66, foFR: 30, hdF: 24 }],
    [0.30, { yaw: 14, pitch: -3, roll: 20, spF: 16, chT: -15, thFR: 62, shFR: 30, ftFR: 40, thTR: -34, thAR: 6, thFL: -4, shFL: 22, ftFL: 6, toFL: 12, arFL: 34, arAL: 40, arFR: -28, arAR: 80, foFR: 22, hdF: 8, nkF: 3 }],
    [0.42, { yaw: 14, pitch: 0, roll: 12, thFR: 54, shFR: 50, ftFR: 18, thTR: -20, arAR: 62, lift: 0.02 }],
    [0.58, { yaw: 6, pitch: 5, roll: 2, spS: 0, spF: 10, thFR: 30, shFR: 40, ftFR: -6, ftRR: 0, thTR: 0, thFL: -10, shFL: 44, toFL: 0, chT: -6, arFL: 22, arFR: -22, arA: 28, lift: 0 }],
    [0.78, { ...RUN_R }],
  ], { hit: 0.19, base: RUNISH, blend: 24, lean: 0.35 }),
  clip('clear', [
    [0, { yaw: -26, pitch: -2, roll: 12, spF: -10, chF: -8, chT: 24, thFR: -36, shFR: 90, ftFR: 26, thAR: 18, thFL: 32, shFL: 34, ftFL: -6, arFL: -30, arAL: 86, foFL: 18, arFR: 22, arAR: 44, foFR: 44, hdF: 22 }],
    [0.17, { yaw: 2, pitch: -16, roll: 20, spF: 4, chT: -4, spS: -6, thFR: 34, shFR: 22, ftFR: 30, thAR: 14, thFL: 2, shFL: 30, ftFL: -16, arFL: 10, arAL: 72, arFR: -14, arAR: 54, hdF: 22 }],
    [0.30, { yaw: 26, pitch: -20, roll: 14, spF: 18, chT: -24, thFR: 116, shFR: 6, ftFR: 30, thAR: -2, thFL: -14, shFL: 10, ftFL: 24, toFL: 22, arFL: 58, arAL: 44, arFR: -44, hdF: -6, lift: 0.07 }],
    [0.48, { yaw: 22, pitch: -4, roll: 4, spS: 0, thFR: 66, shFR: 34, ftFR: 6, thFL: -8, shFL: 34, toFL: 0, lift: 0.02, arFL: 34, arFR: -20 }],
    [0.72, { ...RUN_R }],
  ], { hit: 0.17, base: RUNISH, blend: 24, lean: 0.35 }),
  clip('lob', [
    [0, { yaw: -24, pitch: -4, roll: 12, spF: -6, chF: -6, chT: 20, thFR: -28, shFR: 76, ftFR: 14, thAR: 16, thFL: 28, shFL: 32, ftFL: -6, arFL: -26, arAL: 82, foFL: 20, arFR: 20, arAR: 40, foFR: 40, hdF: 22 }],
    [0.15, { yaw: -2, pitch: -14, roll: 18, spF: 2, chT: 0, spS: -5, thFR: 28, shFR: 24, ftFR: 6, thTR: 26, thAR: 10, thFL: 4, shFL: 32, ftFL: -16, arFL: 6, arAL: 70, arFR: -10, arAR: 50, hdF: 24 }],
    [0.29, { yaw: 16, pitch: -13, roll: 12, spF: 10, chT: -16, thFR: 74, shFR: 14, ftFR: -2, thFL: -8, shFL: 16, ftFL: 8, arFL: 34, arAL: 46, arFR: -34, hdF: -8 }],
    [0.55, { ...RUN_R }],
  ], { hit: 0.15, base: RUNISH, blend: 25, lean: 0.35 }),
  clip('placed', [ // inside of the foot, hips wide open, the leg wraps around the ball
    [0, { yaw: -34, pitch: 2, roll: 10, spF: -4, chF: -4, chT: 24, thFR: -26, shFR: 72, ftFR: 2, thAR: 24, thTR: 34, thFL: 30, shFL: 36, ftFL: -8, arFL: -20, arAL: 86, foFL: 18, arFR: 20, arAR: 40, foFR: 46, hdF: 20, nkF: 6 }],
    [0.10, { yaw: -22, pitch: -2, roll: 15, chT: 16, thFR: 0, shFR: 66, ftFR: -6, thTR: 52, arAL: 84 }],
    [0.19, { yaw: -6, pitch: -7, roll: 20, spF: 6, chT: 2, spS: -7, thFR: 30, shFR: 26, ftFR: -12, thTR: 62, thAR: 16, thFL: 4, shFL: 32, ftFL: -16, arFL: 4, arAL: 78, arFR: -10, arAR: 46, hdF: 24 }],
    [0.31, { yaw: 28, pitch: -7, roll: 17, spF: 12, chT: -22, thFR: 70, shFR: 16, ftFR: -8, thTR: 40, thAR: -18, thFL: -8, shFL: 18, ftFL: 12, arFL: 36, arAL: 66, foFL: 20, arFR: -42, arAR: 50, hdF: 6 }],
    [0.44, { yaw: 36, pitch: -1, roll: 10, thFR: 60, shFR: 28, thTR: 22, thAR: -22, spS: 0, arAL: 54, lift: 0.02 }],
    [0.60, { yaw: 14, pitch: 5, roll: 2, thFR: 30, shFR: 40, thTR: 6, thAR: 0, chT: -8, lift: 0 }],
    [0.78, { ...RUN_R }],
  ], { hit: 0.19, base: RUNISH, blend: 24, lean: 0.35 }),
  clip('block', [ // a long low lunge to his own left, sole and shin across the path, hands behind his back
    [0, { pitch: 12, thF: 34, shF: 58, ftF: -24, arF: -24, arA: 14, foF: 46, hdF: -8 }],
    [0.10, { pitch: 14, roll: 8, thFL: 36, thAL: 30, thTL: 14, shFL: 34, ftFL: -8, thFR: 30, thAR: 14, shFR: 66, ftFR: -26, arF: -48, arA: 14, arT: 34, foF: 58 }],
    [0.22, { pitch: 16, roll: 12, yaw: -8, spS: -8, thFL: 30, thAL: 62, thTL: 26, shFL: 6, ftFL: -10, thFR: 72, thAR: 26, thTR: 10, shFR: 112, ftFR: -18, arF: -56, arA: 16, foF: 66, chF: 12, nkF: 8, hdF: -6 }],
    [0.44, { pitch: 18, roll: 10, thFL: 32, thAL: 58, shFL: 12, thFR: 76, shFR: 116, arF: -40, arA: 26 }],
    [0.72, { pitch: 20, roll: 2, yaw: 0, spS: 0, thFL: 40, thAL: 26, thTL: 0, shFL: 56, ftFL: -16, thFR: 46, thAR: 10, thTR: 0, shFR: 72, ftFR: -24, arF: 6, arA: 30, arT: 0, foF: 50, chF: 4 }],
    [1.02, { ...STAND }],
  ], { hit: 0.22, base: STAND, blend: 22, lean: 0.3, look: 0.6 }),
  clip('wall', [ // straight up out of the wall, hands together in front of him, chin on his chest: it may hit him anywhere
    [0, { thF: 40, shF: 66, ftF: -26, pitch: 10, arF: 14, arA: 6, arT: -34, foF: 58, spF: 10, hdF: -8 }],
    [0.10, { thF: 6, shF: 12, ftF: 34, pitch: 2, spF: 2, hdF: -4, lift: 0.04 }],
    [0.21, { thFL: 12, shFL: 34, thFR: 6, shFR: 26, ftF: 28, spF: 6, chF: 6, nkF: 8, hdF: 8, lift: 0.32 }],
    [0.32, { thFL: 18, shFL: 40, thFR: 12, shFR: 34, lift: 0.42 }],
    [0.43, { thF: 14, shF: 26, ftF: 20, lift: 0.32 }],
    [0.54, { thF: 18, shF: 26, ftF: 8, nkF: 0, hdF: 0, lift: 0.03 }],
    [0.63, { thF: 38, shF: 62, ftF: -24, pitch: 10, lift: 0 }],
    [0.80, { ...STAND, pitch: 0, chF: 3 }],
  ], { base: STAND, blend: 20, lean: 0.2, plant: [[0, 0, 0.09, 35], [1, 0, 0.09, 35], [0, 0.58, 0.80], [1, 0.58, 0.80]] }),
  clip('cross', [
    [0, { yaw: -36, pitch: 0, roll: 14, spF: -6, chF: -6, chT: 28, thFR: -26, shFR: 84, ftFR: 18, thAR: 26, thFL: 30, shFL: 34, ftFL: -6, arFL: -36, arAL: 88, foFL: 16, arFR: 28, arAR: 36, foFR: 44, hdF: 20 }],
    [0.16, { yaw: 4, pitch: -10, roll: 22, spF: 4, chT: -2, spS: -8, thFR: 30, shFR: 24, ftFR: 18, thTR: 18, thAR: 20, thFL: 4, shFL: 34, ftFL: -16, arFL: 8, arAL: 70, arFR: -14, arAR: 52, hdF: 24 }],
    [0.30, { yaw: 38, pitch: -8, roll: 16, spF: 14, chT: -28, thFR: 78, shFR: 12, ftFR: 14, thAR: -8, thFL: -8, shFL: 16, ftFL: 12, arFL: 48, arAL: 40, arFR: -46, hdF: -4, hdT: 12 }],
    [0.44, { yaw: 34, roll: 6, spS: 0, thFR: 48, shFR: 32, lift: 0.02 }],
    [0.62, { ...RUN_R, hdT: 0 }],
  ], { hit: 0.16, base: RUNISH, blend: 25, lean: 0.35 }),
  clip('chip', [
    [0, { yaw: -12, pitch: 4, roll: 8, thFR: -14, shFR: 58, ftFR: 0, thAR: 8, thFL: 28, shFL: 40, ftFL: -14, arFL: -16, arAL: 66, foFL: 24, arFR: 14, arAR: 50, foFR: 30, chT: 10, hdF: 26 }],
    [0.15, { yaw: 0, pitch: -6, roll: 12, thFR: 24, shFR: 34, ftFR: -12, thFL: 10, shFL: 38, arFL: 10, arFR: -4, chT: 0 }],
    [0.25, { pitch: -8, thFR: 40, shFR: 44, ftFR: -20, arAL: 74, arAR: 66, hdF: -4 }],
    [0.55, { ...RUN_R }],
  ], { hit: 0.15, base: RUNISH, blend: 25, lean: 0.35 }),
  clip('volley', [
    [0, { yaw: -36, pitch: -4, roll: 20, spS: -4, chT: 24, thFR: -8, thAR: 36, shFR: 98, ftFR: 28, thFL: 14, shFL: 26, ftFL: -14, arFL: -24, arAL: 90, foFL: 18, arFR: 22, arAR: 44, foFR: 44, hdF: 12 }],
    [0.12, { yaw: -18, roll: 34, spS: -10, thFR: 26, thAR: 50, shFR: 92, ftFR: 40, chT: 12 }],
    [0.22, { yaw: 10, roll: 44, spS: -14, chS: -6, chT: -6, thFR: 60, thAR: 44, shFR: 20, ftFR: 44, thFL: 2, shFL: 18, ftFL: 2, arFL: 6, arAL: 72, arFR: -14, arAR: 62, lift: 0.03 }],
    [0.34, { yaw: 52, roll: 32, spS: -8, chT: -30, thFR: 82, thAR: 18, shFR: 16, ftFR: 34, thFL: -8, shFL: 22, ftFL: 14, arFL: 48, arAL: 48, arFR: -46, hdF: 2, lift: 0.06 }],
    [0.54, { yaw: 44, roll: 8, spS: 0, chS: 0, chT: -16, thFR: 42, thAR: 6, shFR: 36, ftFR: -4, lift: 0 }],
    [0.80, { ...RUN_R }],
  ], { hit: 0.22, base: RUNISH, blend: 22, lean: 0.3 }),
  clip('bicycle', [
    [0, { pitch: -8, thF: 40, shF: 72, ftF: -30, arF: -44, arA: 36, foF: 20, spF: 10, hdF: -26 }],
    [0.12, { pitch: -34, thFL: 60, shFL: 74, thFR: 2, shFR: 22, ftFR: 34, arF: 40, arA: 66, spF: -6, chF: -8, hdF: 0, lift: 0.26 }],
    [0.27, { pitch: -82, thFL: 96, shFL: 48, thFR: 2, shFR: 84, ftFR: 36, arF: 24, arA: 86, foF: 24, spF: 0, chF: 2, nkF: 14, hdF: 16, lift: 0.88 }],
    [0.36, { pitch: -104, thFL: 62, shFL: 60, thFR: 44, shFR: 74, ftFR: 44, lift: 1.04 }],
    [0.42, { pitch: -112, thFL: 22, shFL: 74, thFR: 96, shFR: 10, ftFR: 46, spF: 18, chF: 14, arF: -20, arA: 88, lift: 1.06 }],
    [0.55, { pitch: -116, thFL: 6, shFL: 84, thFR: 112, shFR: 28, ftFR: 30, arF: -46, arA: 64, foF: 12, lift: 0.80 }],
    [0.76, { pitch: -94, thF: 48, shF: 60, thA: 14, ftF: 10, arF: -26, arA: 56, foF: 26, haF: -30, spF: 20, chF: 14, nkF: 24, hdF: 14, lift: 0 }],
    [1.05, { pitch: -86, thF: 38, shF: 56, spF: 12, chF: 8, arF: -6 }],
    [1.38, { pitch: -44, spF: 34, chF: 18, thF: 84, shF: 112, ftF: 10, arF: -48, arA: 26, foF: 10, haF: -50, nkF: 0, hdF: 0 }],
    [1.66, { pitch: 18, spF: 22, chF: 10, thF: 84, shF: 118, ftF: -20, arF: 30, arA: 24, foF: 34, haF: 0 }],
    [2.0, { ...STAND, pitch: 3, nkF: 0 }],
  ], { hit: 0.42, base: STAND, free: true, lean: 0, blend: 18 }),
  clip('header', [
    [0, { thF: 54, shF: 86, ftF: -32, pitch: 20, arF: -54, arA: 26, foF: 34, spF: 10, hdF: -34 }],
    [0.11, { thF: 4, shF: 14, ftF: 36, pitch: -2, arF: 44, arA: 44, foF: 56, spF: -8, chF: -8, hdF: -28, lift: 0.14 }],
    [0.21, { thFL: -14, shFL: 52, thFR: -4, shFR: 34, ftF: 32, pitch: -14, arF: 58, arA: 58, foF: 72, spF: -18, chF: -18, nkF: -14, hdF: -14, lift: 0.42 }],
    [0.30, { thFL: 24, shFL: 56, thFR: 16, shFR: 40, pitch: 6, arF: -10, arA: 60, foF: 88, spF: 16, chF: 14, nkF: 14, hdF: 12, lift: 0.50 }],
    [0.41, { thF: 34, shF: 46, pitch: 12, spF: 24, chF: 18, nkF: 10, arF: -30, lift: 0.37 }],
    [0.55, { thF: 16, shF: 22, ftF: 24, arF: 0, arA: 48, foF: 50, spF: 14, chF: 8, nkF: 0, hdF: 0, lift: 0.03 }],
    [0.65, { thF: 48, shF: 78, ftF: -30, pitch: 16, lift: 0 }],
    [0.86, { ...RUNISH, chT: 0 }],
  ], { hit: 0.30, base: STAND, blend: 24, lean: 0.2, plant: [[0, 0, 0.09, 40], [1, 0, 0.09, 40], [0, 0.60, 0.80], [1, 0.60, 0.80]] }),
  clip('diveheader', [
    [0, { pitch: 30, thFL: 44, shFL: 62, ftFL: -10, thFR: -14, shFR: 22, ftFR: 30, arF: -36, arA: 30, foF: 34, spF: 8, hdF: -26 }],      // out of the run: his trunk drops over the last step
    [0.09, { pitch: 56, thFL: 22, shFL: 62, ftFL: 10, thFR: -26, shFR: 8, ftFR: 46, toFR: 20, arF: 6, arA: 46, foF: 36, spF: -4, chF: -6, nkF: -16, hdF: -30, lift: 0.26 }],      // that leg pushes him off
    [0.18, { pitch: 78, thFL: -6, shFL: 30, thFR: -20, shFR: 24, ftF: 46, toF: 0, arF: 40, arA: 66, foF: 34, spF: -12, chF: -14, nkF: -24, hdF: -28, lift: 0.56 }],
    [0.26, { pitch: 86, spF: 0, chF: -2, nkF: -4, hdF: -10, lift: 0.62 }],      // the whole trunk goes into it, forehead first
    [0.34, { pitch: 91, thF: -12, shF: 30, arF: 78, arA: 52, foF: 40, haF: -20, spF: 2, nkF: -4, hdF: -4, lift: 0.44 }],
    [0.47, { ...PRONE, pitch: 95, thF: -8, shF: 30, arF: 106, arA: 36, foF: 56, haF: -46, hdF: -22, lift: 0.09 }],      // his hands are down first, then chest and belly, as thick as they are in front of the bones
    [0.60, { ...PRONE, pitch: 91, spF: -12, chF: -14, shFL: 48, shFR: 36, arF: 84, arA: 42, foF: 100, haF: -56, lift: 0.07 }],
    [0.76, { ...PRONE, shF: 14, arF: 42, arA: 34, foF: 136, haF: -60 }],      // he slides on until they are beside his chest: there they can push
    [0.92, { pitch: 80, spF: 0, chF: -2, thFL: 26, shFL: 72, ftFL: 34, thFR: 10, shFR: 58, ftFR: 34, arF: 60, arA: 28, foF: 70, haF: -60, lift: 0 }],
    [1.14, { pitch: 78, spF: 8, chF: 4, nkF: -14, hdF: -24, thFL: 70, shFL: 104, ftFL: 30, toFL: 20, thFR: 60, shFR: 134, ftFR: -24, arF: 82, arA: 18, foF: 14 }],
    ...onKnee(1.33, { roll: 5, pitch: 68, spF: 14, thFL: 60, shFL: 106, thFR: 126, shFR: 136, ftFR: -26 }),
  ], { hit: 0.26, base: STAND, free: true, lean: 0, blend: 22, rises: 0.70, press: [[0, 0.82, 1.47], [1, 0.82, 1.41]], plant: [[1, 1.27, 1.95]] }),
  // ---------------------------------------------------------------- winning it back
  ...falls('slide', [ // right leg leads close to the grass, he sits on the folded left one, the left hand brakes. What is left of his pace takes him up over that leg
    [0, { pitch: -10, roll: 6, thFR: 44, shFR: 40, ftFR: -10, thFL: 14, shFL: 74, ftFL: 14, arFL: -30, arFR: 34, arA: 44, foF: 40, hdF: 6 }],
    [0.11, { pitch: -34, roll: 14, thFR: 48, shFR: 12, ftFR: -12, thAR: 6, thTR: 14, thFL: 34, shFL: 108, ftFL: 34, thAL: 24, thTL: 50, arFL: -52, arAL: 42, foFL: 14, haFL: -46, arFR: 44, arAR: 70, foFR: 34, spF: 12, chF: 10, nkF: 12, hdF: 10 }],
    [0.24, { pitch: -54, roll: 20, thFR: 33, shFR: 3, ftFR: -18, thFL: 42, shFL: 112, thAL: 22, thTL: 78, spF: 24, chF: 14, spS: -8, arFL: -26, arAL: 16, foFL: 6, arFR: 30, arAR: 88, nkF: 16 }],
  ], { hit: 0.2, blend: 20 },
  { up: [[0.60, STRETCHED], [0.65, DRAWN], ...over(0.69, 0.6, -0.19, 0.28, FOLDED, FOLDS)], press: [[0, 0.14, 0.75]], plant: [[1, 0.73, 1.2]] },      // the hand that has braked pushes him off
  { up: [[0.60, { ...STRETCHED, arFL: 0, arAL: 56, foFL: 50 }], [0.65, DRAWN], ...over(0.69, 0.6, -0.19, 0.28, FOLDED, { ...FOLDS, spF: 38, arFL: 40, arAL: 44, foFL: 40, arFR: 62 })], press: [[0, 0.14, 0.42]], plant: [[1, 0.73, 1.2]] }),      // both arms go forward and take him up
  clip('poke', [ // a long step into the tackle, sole down, weight behind it
    [0, { pitch: 14, roll: 2, thFR: -6, shFR: 58, ftFR: 4, thFL: 34, shFL: 52, ftFL: -14, arFL: 16, arFR: -10, arA: 40, foF: 54, spF: 10, hdF: 16 }],
    [0.14, { pitch: 8, roll: 8, yaw: 12, thFR: 64, shFR: 22, ftFR: -14, thTR: 24, thAR: 4, thFL: -4, shFL: 66, ftFL: 14, arFL: 40, arAL: 52, arFR: -34, arAR: 58, foF: 40, spF: 18, chF: 8, chT: -14 }],
    [0.26, { pitch: 16, thFR: 56, shFR: 44, thFL: -12, shFL: 62, arFL: 26, arFR: -24 }],
    [0.46, { ...RUN_R }],
  ], { hit: 0.14, base: RUNISH, blend: 24, lean: 0.4 }),
  clip('barge', [ // shoulder into shoulder on his own left
    [0, { roll: -6, thFR: -10, shFR: 44, thFL: 40, shFL: 52, arAL: 26, arFL: -10, foFL: 90, arAR: 30, arFR: 14, foFR: 60, spF: 12, chT: -10 }],
    [0.09, { roll: 15, spS: 8, chS: 5, chT: 12, thFR: 30, shFR: 46, thAR: 12, thFL: 10, shFL: 34, ftFL: -14, arAL: 6, arFL: 4, foFL: 112, arAR: 58, arFR: -20, clUL: 14, clFL: 10, nkS: -12, hdS: -20, pitch: 12 }],
    [0.16, { roll: 17, spS: 9 }],
    [0.26, { roll: 10, spS: 4, chS: 2, arAR: 48, nkS: -4, hdS: -8 }],
    [0.46, { ...RUNISH, roll: 0, spS: 0, chS: 0, chT: 0, nkS: 0, hdS: 0, clUL: 0, clFL: 0, thAR: 3 }],
  ], { hit: 0.11, base: RUNISH, blend: 24, up: 2, steps: true }),
  clip('stumble', [
    [0, { pitch: 16, roll: -12, arA: 74, arFL: 34, arFR: -14, foF: 40, spF: 12, hdF: -10 }],
    [0.14, { pitch: 36, roll: 12, arA: 92, arFL: -26, arFR: 46, foF: 24, spF: 20, chF: 10 }],
    [0.32, { pitch: 24, roll: -8, arA: 66, arFL: 40, arFR: -20, spF: 14 }],
    [0.60, { ...RUNISH, roll: 0 }],
  ], { base: RUNISH, up: 2, blend: 22 }),
  clip('stumble_side', [ // thrown to his own left: the trunk goes over that side first, the arm there reaches out for a hold, then the other one pulls him back over his feet
    [0, { pitch: 12, roll: 5, spS: 4, chS: 2, arAL: 50, arFL: 12, foFL: 30, arAR: 34, arFR: 16, foFR: 46, spF: 10, hdS: -8 }],
    [0.12, { pitch: 20, roll: 13, spS: 7, chS: 4, hdS: -16, nkS: -5, arAL: 72, arFL: -6, foFL: 18, arAR: 44, arFR: 38, foFR: 34, clUL: 6, spF: 17, chF: 8 }],
    [0.30, { pitch: 25, roll: 3, spS: -4, chS: -3, hdS: -2, nkS: 0, arAL: 52, arFL: 26, foFL: 30, arAR: 70, arFR: -16, foFR: 24, clUL: 0, spF: 19 }],
    [0.44, { pitch: 14, roll: -5, spS: -3, chS: -2, hdS: 3, arAL: 38, arFL: -8, arAR: 46, arFR: 14, spF: 12, chF: 4 }],
    [0.60, { ...RUNISH, roll: 0, spS: 0, chS: 0, hdS: 0 }],
  ], { base: RUNISH, up: 2, steps: true, blend: 22 }),
  clip('trip', [ // both feet caught for a moment: a dive that turns into three wild steps
    [0, { pitch: 20, roll: 6, arF: 50, arA: 50, foF: 34, spF: 8, hdF: -14 }],
    [0.13, { pitch: 50, roll: -8, arFL: 96, arFR: 70, arA: 40, foF: 24, haF: -30, spF: 22, chF: 12, hdF: -26, nkF: -12 }],
    [0.28, { pitch: 56, roll: 6, arFL: 66, arFR: 98, arA: 34, foF: 18, spF: 26, chF: 14 }],
    [0.46, { pitch: 34, roll: -4, arFL: 30, arFR: -20, arA: 60, foF: 40, spF: 14, chF: 8, haF: 0 }],
    [0.72, { ...RUNISH, roll: 0, nkF: 0 }],
  ], { base: RUNISH, up: 2, blend: 22 }),
  clip('tumble', [   // taken out at full speed: flies, rolls over the shoulder, the momentum throws him back on his feet
    [0, { pitch: 30, thFL: -10, shFL: 60, thFR: -30, shFR: 70, ftF: 30, arF: 60, arA: 52, foF: 40, spF: -6, hdF: -20 }],
    [0.15, { pitch: 68, roll: 8, thFL: -6, shFL: 40, thFR: -24, shFR: 56, arFL: 122, arFR: 96, arA: 34, foF: 30, haF: -40, lift: 0.38 }],
    [0.31, { pitch: 108, roll: 24, thFL: 26, shFL: 60, thFR: 4, shFR: 50, arFL: 104, arFR: 120, arAL: 8, arAR: 30, foF: 70, haF: -78, spF: 28, chF: 20, nkF: 34, hdF: 26, lift: 0.02 }],
    [0.47, { pitch: 192, roll: 30, thFL: 80, shFL: 90, thFR: 56, shFR: 60, thA: 8, spF: 38, chF: 26, arF: 50, arA: 40, foF: 60, nkF: 34, lift: 0 }],
    // off his back: the left elbow is bent and that palm is down beside his hip, where his shoulder will come past it, so his arm is long enough for it until the boot has him
    [0.64, { pitch: 272, roll: 16, thFL: 74, shFL: 104, thFR: 72, shFR: 84, spF: 32, chF: 18, arFL: -32, arFR: 30, arAL: 26, arAR: 48, foFL: 75, foFR: 26, haF: -40, nkF: 20, hdF: 10 }],
    // the right boot meets the turf here, flat and as low as his seat, and from now on it carries him. All the rest of him is only on its way from the last picture to the next one
    [0.745, { pitch: 307.5, roll: 14.3, z: -0.044, spF: 33.5, nkF: 10.4, hdF: 3.4, thFR: 84.5, shFR: 132, ftFR: 6, thAR: 7.3, thTR: 3.6, thFL: 63, shFL: 111, ftFL: 25.6, thAL: 19.6, thTL: 56.6, arFL: 3, arAL: 26, foFL: 34, arFR: 38, arAR: 29, foFR: 39, haF: -51.6 }],
    ...over(0.80, 0.69, -0.06, 0.18, ROLLED, { roll: 14, thFR: 102, shFR: 132, ftFR: 6, arFL: 8, arAL: 24, foFL: 33 }, 360),
  ], { base: RUNISH, free: true, lean: 0, blend: 20, rises: 0.66, press: [[0, 0.67, 0.80]], plant: [[1, 0.80, 1.4]] }),      // the palm goes when that boot stands, not before
  ...falls('fall', [ // his legs are gone: hands first, chest and belly slide over the grass
    [0, { pitch: 18, thFL: 20, shFL: 66, thFR: -20, shFR: 60, ftF: 20, arF: 40, arA: 42, foF: 40, spF: 4, hdF: -6 }],
    [0.12, { pitch: 44, roll: -5, thFL: 30, shFL: 58, thFR: -16, shFR: 62, arFL: 92, arFR: 74, arA: 36, foF: 30, haF: -40, spF: -2, hdF: -20, lift: 0.07 }],
    [0.25, { pitch: 74, roll: 6, thFL: 6, shFL: 50, thFR: -10, shFR: 34, ftF: 34, arFL: 108, arFR: 100, arA: 36, foF: 34, haF: -64, spF: -10, chF: -8, nkF: -12, hdF: -22, lift: 0.12 }],
    [0.37, { pitch: 88, roll: 2, arF: 94, arA: 46, foF: 88, thFL: 2, shFL: 44, thFR: -4, shFR: 58, lift: 0.07 }],      // as thick as chest and thighs are in front of the bones
    [0.54, { ...PRONE, pitch: 91, roll: 0, arF: 74, arA: 44, foF: 112, shFL: 22, shFR: 34, spF: -10, chF: -10 }],
    [0.68, { ...PRONE, shF: 12, arF: 40, arA: 34, foF: 136, haF: -60 }],
  ], { blend: 22, rises: 0.62, press: [[0, 0.32, 0.46], [1, 0.34, 0.46]] },      // he slides on over his hands until they are beside his chest: there they can push
  { up: [ // chest up, both knees under him, then the right boot comes through between his hands
    [0.86, { pitch: 80, spF: 0, chF: -2, thFL: 26, shFL: 72, ftFL: 34, thFR: 10, shFR: 58, ftFR: 34, arF: 60, arA: 28, foF: 70, haF: -60, lift: 0 }],
    [1.09, { pitch: 78, spF: 8, chF: 4, nkF: -14, hdF: -24, thFL: 70, shFL: 104, ftFL: 30, toFL: 20, thFR: 60, shFR: 134, ftFR: -24, arF: 82, arA: 18, foF: 14 }],
    ...onKnee(1.28, { roll: 5, pitch: 68, spF: 14, thFL: 60, shFL: 106, thFR: 126, shFR: 136, ftFR: -26 }),
  ], press: [[0, 0.77, 1.42], [1, 0.77, 1.36]], plant: [[1, 1.22, 1.9]] },
  { up: [ // his left toes stay behind, the right knee goes up to his chest
    [0.86, { pitch: 83, spF: -2, chF: -4, thFL: 6, shFL: 24, ftFL: 6, toFL: 30, thFR: 18, shFR: 62, ftFR: 30, thAR: 16, arF: 60, arA: 28, foF: 70, haF: -60, lift: 0 }],
    [1.09, { pitch: 80, spF: 6, chF: 2, nkF: -16, hdF: -24, thFL: 18, shFL: 14, ftFL: 8, thFR: 80, shFR: 132, ftFR: -24, thAR: 20, arF: 82, arA: 18, foF: 14 }],
    ...onToes(1.27, { pitch: 80, spF: 10, thFL: 22, shFL: 18, thFR: 124, shFR: 134 }),
  ], press: [[0, 0.77, 1.40], [1, 0.77, 1.35]], plant: [[1, 1.26, 1.9]] }),
  // thrown to his left: the left leg goes out to catch him and gives way, his hand is down first, then hip and forearm, last the shoulder; what is left of his pace rolls him on, and he is getting his legs under him while he still slides
  ...falls('fallside', [
    [0, { pitch: 9, roll: 8, spS: 7, chS: 6, hdS: -12, thFL: 26, shFL: 36, thAL: 10, thFR: 4, shFR: 56, arFL: 14, arAL: 46, arFR: 6, arAR: 52, foF: 44, spF: 5, hdF: 2 }],
    [0.11, { pitch: 12, roll: 25, spS: 5, chS: 4, hdS: -16, thFL: 42, shFL: 66, thAL: 26, thFR: 6, shFR: 72, thAR: 6, ftFR: 20, arFL: 34, arAL: 72, foFL: 30, arFR: 26, arAR: 66, foFR: 34 }],
    [0.23, { pitch: 15, roll: 45, spS: -4, chS: -2, thFL: 60, shFL: 100, thAL: 26, ftFL: 6, thFR: 28, shFR: 78, thAR: 6, arFL: 50, arAL: 84, foFL: 16, haFL: -56, arFR: 52, arAR: 42, foFR: 36 }],
    [0.34, { pitch: 16, roll: 66, spS: -12, chS: -6, hdS: -18, nkS: -8, thFL: 62, shFL: 104, thAL: 16, ftFL: 20, thFR: 48, shFR: 74, arFL: 62, arAL: 70, foFL: 44, arFR: 72, arAR: 16, foFR: 38, haFR: -40 }],
    [0.44, { pitch: 24, roll: 82, spS: -10, chS: -5, thFL: 46, shFL: 76, thAL: 8, thFR: 56, shFR: 62, thAR: 4, arFL: 76, arAL: 52, foFL: 72, haFL: -20, arFR: 78, arAR: 4, foFR: 40 }],
    [0.56, { pitch: 42, roll: 89, lift: 0.015, spS: -2, chS: 0, spF: 12, chF: 8, thFL: 42, shFL: 70, thFR: 78, shFR: 86, thAR: 0, arFL: 82, arAL: 32, foFL: 80, arFR: 74, foFR: 46 }],
  ], { blend: 22, rises: 0.74, press: [[0, 0.32, 0.74], [1, 0.46, 0.74]] }, { up: rise(0.74), press: risePress(0.74), plant: risePlant(0.74) }, { up: rise2(0.74), press: risePress(0.74), plant: risePlant(0.74) }),
  ...falls('fallback', [  // bounced off: sits down, rolls onto his back, legs in the air, and rocks forward again
    [0, { pitch: -4, thFL: 34, shFL: 40, thFR: 6, shFR: 36, ftF: -4, arA: 58, arF: 44, foF: 30, spF: 12, hdF: 10 }],
    [0.14, { pitch: -16, roll: 4, thFL: 58, shFL: 70, thFR: 40, shFR: 62, ftF: -12, arF: 56, arA: 62, foF: 22, spF: 22, chF: 10, nkF: 10, hdF: 12 }],
    [0.27, { pitch: -38, roll: 6, thFL: 88, shFL: 74, thFR: 74, shFR: 62, ftF: 0, arF: -24, arA: 46, foF: 14, haF: -54, spF: 28, chF: 16, nkF: 18, hdF: 14, z: -0.08 }],
    [0.42, { pitch: -76, roll: 2, thFL: 88, shFL: 52, thFR: 68, shFR: 46, ftF: 14, arF: 4, arA: 72, foF: 14, haF: 0, spF: 20, chF: 14, nkF: 28, hdF: 16, z: -0.2 }],
    [0.50, { pitch: -91, roll: 0, thFL: 82, shFL: 66, thFR: 54, shFR: 64, arA: 62, spF: 12, chF: 8, nkF: 22, hdF: 10, z: -0.27 }],
    [0.58, { pitch: -88, spF: 16, chF: 10, thF: 64, shF: 80, arF: -14, arA: 12, foF: 12, haF: -40, nkF: 20, z: -0.3 }],
    [0.77, { pitch: -75, spF: 25, chF: 15, thFL: 62, shFL: 102, thAL: 20, thTL: 60, thFR: 78, shFR: 104, arFR: 20, foFR: 34, nkF: 12 }],
  ], { blend: 20, rises: 0.58, press: [[0, 0.26, 0.40], [1, 0.26, 0.40]] },
  { up: over(0.96, 1, -0.3, 0.34, FOLDED, { arAL: 14 }), press: [[0, 0.68, 1.03]], plant: [[1, 0.98, 1.8]] },      // past the folded leg, off one hand
  { up: over(0.96, 1, -0.3, 0.38, SQUAT, { thFR: 104, shFR: 123, arAL: 14, arFR: -44, arAR: 14, foFR: 10 }), press: [[0, 0.68, 1.03], [1, 0.68, 1.03]], plant: [[0, 0.98, 1.38], [1, 0.98, 1.8]] }),      // off both hands onto both boots
  ...falls('rise', [], { base: STAND, blend: 14 }, { up: rise(0), press: risePress(0), plant: risePlant(0) }, { up: rise2(0), press: risePress(0), plant: risePlant(0) }),
  clip('pain', [ // on his side with both hands on the shin, rocking
    [0, { roll: 88, pitch: 18, thFL: 48, shFL: 72, thFR: 74, shFR: 86, arF: 70, arA: 10, foF: 40, spF: 16, chF: 8, ftF: 14 }],
    [0.30, { roll: 82, pitch: 24, thFL: 40, shFL: 66, thFR: 108, shFR: 118, thAR: 4, arFL: 44, arAL: 4, foFL: 26, arFR: 40, arAR: 6, foFR: 34, arT: -10, spF: 38, chF: 24, nkF: 16, hdF: 14 }],
    [0.75, { roll: 112, pitch: 20, thFR: 112, nkF: -6, hdF: -16 }],
    [1.25, { roll: 78, pitch: 26, thFR: 104, thFL: 58, shFL: 84, nkF: 16, hdF: 14 }],
    [1.80, { roll: 104, thFL: 36, shFL: 60, nkF: 0, hdF: -10 }],
    [2.35, { roll: 82, thFL: 48, shFL: 72, nkF: 14, hdF: 12 }],
    [2.95, { roll: 100, nkF: -4, hdF: -12 }],
    [3.60, { roll: 84, nkF: 10, hdF: 10 }],
  ], { base: STAND, free: true, lean: 0, blend: 9 }),
  clip('hurdle', [ // over a leg or a man on the ground, without losing speed
    [0, { pitch: 8, thFL: -8, shFL: 26, ftFL: 24, thFR: 34, shFR: 74, ftFR: 6, arFL: -20, arFR: 30, arA: 34, foF: 72, spF: 6 }],
    [0.10, { pitch: 4, thFL: -26, shFL: 16, ftFL: 42, toFL: 20, thFR: 84, shFR: 100, arFL: 46, arFR: -40, arA: 46, lift: 0.14 }],
    [0.23, { pitch: 12, thFL: 4, shFL: 92, ftFL: 24, toFL: 0, thAL: 18, thFR: 84, shFR: 62, ftFR: 0, arFL: 60, arFR: -30, arA: 64, foF: 54, spF: 12, lift: 0.42 }],
    [0.36, { pitch: 10, thFL: 66, shFL: 112, thAL: 14, thFR: 50, shFR: 24, ftFR: -8, arFL: 10, arFR: 10, arA: 56, lift: 0.26 }],
    [0.48, { ...RUN_R, thAL: 3, thFR: 30, shFR: 40, thFL: 22, shFL: 90, lift: 0 }],
    [0.58, { ...RUN_R, thFL: 46, shFL: 84, thFR: 4, shFR: 34 }],
  ], { base: RUNISH, lean: 0.5, blend: 26, plant: [[0, 0, 0.08, 45], [1, 0.46, 0.58]] }),
  // ---------------------------------------------------------------- dribbling tricks (the turn itself comes from the simulation)
  clip('spin', [
    [0, { pitch: 8, thFR: 38, shFR: 52, ftFR: 10, thFL: 14, shFL: 34, ftFL: -14, arA: 58, arFL: 24, arFR: -20, foF: 44, spF: 6, hdF: 18 }],
    [0.12, { pitch: 4, roll: 8, thFR: 30, shFR: 40, ftFR: 24, thTR: 30, thFL: 22, shFL: 44, arAL: 82, arAR: 74, foF: 26, chT: 16 }],
    [0.26, { roll: -8, thFR: 6, shFR: 38, ftFR: -12, thTR: 4, thFL: 36, shFL: 58, ftFL: 20, thTL: 34, arAL: 78, arAR: 84, chT: -14 }],
    [0.40, { roll: 0, pitch: 12, thFL: -8, shFL: 46, ftFL: 14, thTL: 6, thFR: 40, shFR: 44, arA: 48, foF: 56, chT: 0, hdF: 8 }],
    [0.50, { ...RUNISH, roll: 0 }],
  ], { base: RUNISH }),
  clip('step', [
    [0, { pitch: 8, roll: -10, thFR: 44, shFR: 40, thAR: 22, thTR: 20, ftFR: 6, thFL: 16, shFL: 46, ftFL: -18, arA: 52, foF: 48, spS: -8, hdF: 20 }],
    [0.09, { roll: -16, thFR: 52, shFR: 26, thAR: -14, chT: -16, arFL: 30, arFR: -26 }],
    [0.17, { roll: 14, thFR: 14, shFR: 44, ftFR: -16, thAR: 20, thFL: 40, shFL: 52, thAL: 18, spS: 10, chT: 14, arFL: -20, arFR: 34 }],
    [0.27, { roll: 20, pitch: 14, thFR: -24, shFR: 34, ftFR: 34, thAR: 26, thFL: 52, shFL: 60, ftFL: -6, thAL: 6, spS: 6, hdF: 8 }],
    [0.42, { ...RUNISH, roll: 0, spS: 0, chT: 0, thA: 3, thTR: 3 }],
  ], { base: RUNISH }),
  clip('flick', [
    [0, { pitch: 14, thFR: -8, shFR: 66, ftFR: 6, thFL: 18, shFL: 48, ftFL: -14, arA: 44, arF: -16, foF: 40, hdF: 24 }],
    [0.10, { pitch: 26, thFR: -30, shFR: 112, ftFR: 30, thFL: 10, shFL: 40, arA: 62, arF: -34, spF: 14, hdF: 4 }],
    [0.24, { pitch: 10, thFR: 34, shFR: 60, ftFR: 0, thFL: -18, shFL: 40, ftFL: 24, arFL: 30, arFR: -30, hdF: -34, nkF: -14, spF: 0 }],
    [0.42, { pitch: 12, thFR: -16, shFR: 44, ftFR: 24, thFL: 48, shFL: 60, ftFL: -6, arFL: -30, arFR: 36, hdF: -30 }],
    [0.66, { ...RUNISH, hdF: 8, nkF: 0, spF: 3 }],
  ], { base: RUNISH }),
  clip('drag', [
    [0, { pitch: -6, thFR: 52, shFR: 28, ftFR: 4, thFL: 24, shFL: 58, ftFL: -20, arA: 54, arF: 10, foF: 40, spF: 12, hdF: 24 }],
    [0.13, { pitch: -14, thFR: 34, shFR: 60, ftFR: 16, thFL: 34, shFL: 74, spF: 18, arFL: 34, arFR: -30 }],
    [0.26, { pitch: 12, roll: 12, thFR: -14, shFR: 60, ftFR: 20, thFL: 42, shFL: 62, arFL: -16, arFR: 24 }],
    [0.44, { ...RUNISH, roll: 0 }],
  ], { base: RUNISH }),
  clip('feint', [ // the shoulder drops to his right, all of his weight seems to go there, then he pushes off that leg and is away to his left
    [0, { pitch: 9, roll: -5, thFR: 30, shFR: 36, ftFR: -8, thAR: 10, thFL: 8, shFL: 44, ftFL: 8, arA: 34, arFL: 10, arFR: -8, foF: 52, spF: 6, hdF: 12 }],
    [0.12, { pitch: 13, roll: -18, spS: -9, chS: -5, chT: -15, spF: 11, thFR: 22, shFR: 46, ftFR: -14, thAR: 30, thFL: 14, shFL: 62, ftFL: 10, thAL: 0, arFL: 30, arAL: 34, arFR: -22, arAR: 66, foF: 44, hdS: 8, hdF: 6 }],
    [0.24, { pitch: 14, roll: 15, spS: 8, chS: 4, chT: 14, thFR: -16, shFR: 28, ftFR: 30, thAR: 26, thFL: 48, shFL: 64, ftFL: -8, thAL: 14, arFL: -24, arAL: 52, arFR: 32, arAR: 40, hdS: -6 }],
    [0.36, { pitch: 12, roll: 10, spS: 3, chS: 0, chT: 4, thFR: 26, shFR: 78, ftFR: 6, thAR: 8, thFL: -4, shFL: 34, ftFL: 12, thAL: 4, arFL: 20, arFR: -18, arA: 26, hdS: 0 }],
    [0.50, { ...RUNISH, roll: 0, spS: 0, chT: 0 }],
  ], { base: RUNISH, blend: 20, lean: 0.4 }),
  clip('push', [ // the outside of his right boot sends it past the man on that side, he himself is already off to his left
    [0, { pitch: 8, roll: 2, thFR: 18, shFR: 48, ftFR: 2, thAR: 6, thFL: 18, shFL: 36, ftFL: -12, arFL: 18, arAL: 30, arFR: -14, arAR: 30, foF: 56, hdF: 16 }],
    [0.085, { pitch: 8, roll: 5, thFR: 38, shFR: 24, ftFR: 6, thAR: 18, thTR: -14, thFL: 8, shFL: 32, chT: -8 }],
    [0.18, { pitch: 14, roll: 14, spS: 6, chT: 10, thFR: 20, shFR: 38, ftFR: -8, thAR: 24, thTR: 0, thFL: 40, shFL: 74, ftFL: 0, thAL: 10, arFL: -26, arFR: 32, arA: 36, hdF: 8 }],
    [0.31, { ...RUNISH, roll: 8, spS: 0, chT: 0, pitch: 13, thTR: 3, thA: 4 }],
  ], { hit: 0.085, base: RUNISH, blend: 24, lean: 0.5, look: 0.5, rides: true }),
  clip('nutmeg', [ // a short dab with the inside of the boot, straight on
    [0, { pitch: 7, roll: 4, thFR: 2, shFR: 52, ftFR: -6, thTR: 34, thAR: 8, thFL: 18, shFL: 38, ftFL: -12, arFL: 8, arAL: 40, arFR: 6, arAR: 30, foF: 48, hdF: 22 }],
    [0.085, { roll: 7, thFR: 34, shFR: 20, ftFR: -14, thTR: 52, thAR: 4, thFL: 8, shFL: 34 }],
    [0.19, { pitch: 13, roll: 13, spS: 5, thFR: 22, shFR: 36, thTR: 16, thAR: 18, thFL: 38, shFL: 72, ftFL: 0, arFL: -22, arFR: 28, hdF: 8 }],
    [0.31, { ...RUNISH, roll: 8, spS: 0, pitch: 13, thTR: 3, thA: 4 }],
  ], { hit: 0.085, base: RUNISH, blend: 24, lean: 0.5, look: 0.5, rides: true }),
  clip('sham', [ // everything says shot, up to the last moment: then the boot comes down on the ball and drags it along
    [0, { yaw: -28, pitch: 2, roll: 10, spF: -7, chF: -7, chT: 25, thFR: -32, shFR: 96, ftFR: 28, thAR: 14, thFL: 34, shFL: 38, ftFL: -8, arFL: -34, arAL: 78, foFL: 24, arFR: 26, arAR: 34, foFR: 52, hdF: 22, nkF: 8 }],
    [0.10, { yaw: -17, pitch: -2, roll: 13, spF: 2, chT: 16, thFR: 0, shFR: 94, ftFR: 34, arFL: -16, arAL: 72 }],
    [0.20, { yaw: -6, pitch: 6, roll: 8, spF: 12, chF: 5, chT: 2, thFR: 40, shFR: 46, ftFR: 2, thAR: 8, thTR: 20, thFL: 12, shFL: 48, ftFL: -20, arFL: 6, arAL: 56, arFR: -4, arAR: 48, hdF: 20 }],
    [0.31, { yaw: 0, pitch: 13, roll: -4, spF: 9, chT: -8, thFR: 16, shFR: 40, ftFR: -10, thTR: 6, thAR: 14, thFL: 34, shFL: 72, ftFL: 4, arFL: 24, arAL: 36, arFR: -20, arAR: 36, foF: 60, hdF: 8, nkF: 2 }],
    [0.46, { ...RUNISH, yaw: 0, roll: 0, chT: 0, nkF: 0, thTR: 3 }],
  ], { hit: 0.20, base: RUNISH, blend: 24, lean: 0.35, look: 0.4 }),
  clip('stumble_wide', [ // it has gone between his legs: they are still apart, and he looks down where it was
    [0, { pitch: 10, thF: 24, shF: 40, ftF: -16, thA: 16, arA: 40, arF: 14, foF: 48, spF: 8, hdF: 14 }],
    [0.10, { pitch: 18, thF: 20, shF: 32, ftF: -12, thA: 30, arA: 58, arF: 22, foF: 40, spF: 18, chF: 10, nkF: 8, hdF: 26 }],
    [0.32, { pitch: 26, thF: 26, shF: 40, ftF: -14, thA: 29, arA: 44, arF: 30, spF: 24, chF: 14, nkF: 14, hdF: 34 }],
    [0.48, { pitch: 10, thF: 20, shF: 34, thA: 16, arA: 30, arF: 10, spF: 8, chF: 5, nkF: 0, hdF: 0 }],
    [0.62, { ...STAND, pitch: 0 }],
  ], { base: STAND, blend: 24 }),
  clip('chest', [ // arms out and chest up while it is on its way, hollow with it as it lands, and tall over it until it is past his belt: `Body.bosom` puts his shirt where the ball is
    [0, { pitch: 2, spF: 0, chF: -2, arA: 26, arF: 0, arT: 4, foF: 46, clU: 2, clF: -2, nkF: 0, hdF: 0 }],
    [0.15, { pitch: -5, spF: -9, chF: -11, arA: 60, arF: -14, arT: 14, foF: 44, clU: 6, clF: -8, nkF: 8, hdF: 8 }],
    [0.22, { pitch: -7, spF: -11, chF: -14, arA: 66, arF: -16, foF: 40, clF: -10, nkF: 12, hdF: 12 }],
    [0.29, { pitch: 0, spF: 4, chF: 9, arA: 60, arF: 4, arT: 4, foF: 52, clU: 8, clF: 8, nkF: 14, hdF: 14 }],
    [0.44, { pitch: -2, spF: 0, chF: 5, arA: 50, arF: 0, foF: 48, clU: 3, clF: 2, nkF: 14, hdF: 14 }],
    [0.62, { pitch: 2, spF: 3, chF: 5, arA: 34, arF: 4, foF: 50, clU: 0, clF: 0, nkF: 8, hdF: 8 }],
    [0.76, { pitch: 5, arA: 22, foF: 60, nkF: 0, hdF: 2 }],
  ], { hit: 0.22, base: STAND, up: 2, blend: 24 }),

  // ---------------------------------------------------------------- keeper, everything sideways goes to his own left
  ...dive('gk_low', [ // collapses onto his side: short step, the near knee folds, hands lead along the turf
    [0, { ...SET }],
    [0.12, { pitch: 28, roll: 16, thFL: 62, shFL: 98, thAL: 22, thFR: 34, shFR: 50, thAR: 20, ftFR: 12, spS: 4, arFL: 48, arAL: 40, arT: 0, foFL: 34, arFR: 58, arAR: 4, foFR: 44, hdF: -14, lift: -0.08 }],
    [0.24, { pitch: 22, roll: 48, thFL: 48, shFL: 78, thAL: 14, thFR: 34, shFR: 58, thAR: 10, ftFR: 26, arFL: 98, arAL: 38, foFL: 16, arFR: 96, arAR: -14, foFR: 28, lift: -0.16 }],
    [0.36, { pitch: 12, roll: 80, thFL: 24, shFL: 54, thAL: 6, thFR: 52, shFR: 74, thAR: 2, ftF: 30, arFL: 142, arAL: 22, foFL: 8, arFR: 126, arAR: -22, foFR: 14, haF: -8, spS: 4, chS: 3, clU: 10, lift: 0.01 }],
    [0.45, { roll: 88, lift: 0, spS: 0, chS: 0, thFR: 58, shFR: 84, thAR: -6, hdF: -8 }],
  ], 0.62, { hit: 0.36, plant: [[0, 0.10, 0.33, 40, 0.24], [1, 0, 0.14, 40]] }, VAIN_LOW),
  ...dive('gk_mid', [ // step, drives off the near leg, the far knee comes up and over
    [0, { ...SET }],
    [0.14, { pitch: 26, roll: 12, thFL: 68, shFL: 106, thAL: 22, thFR: 30, shFR: 42, thAR: 18, ftFR: 14, spS: 4, arFL: 6, arAL: 40, arT: 0, foFL: 44, arFR: 8, arAR: 20, foFR: 52, hdF: -16, lift: -0.09 }],
    [0.28, { pitch: 10, roll: 40, thFL: 10, shFL: 16, ftFL: 36, thAL: 16, thFR: 74, shFR: 98, thAR: 2, arFL: 92, arAL: 50, foFL: 18, arFR: 98, arAR: -6, foFR: 30, chS: 3, lift: 0.14 }],
    [0.43, { pitch: 2, roll: 70, thFL: -10, shFL: 26, thAL: 2, thFR: 50, shFR: 82, ftF: 34, arFL: 152, arAL: 18, foFL: 6, arFR: 144, arAR: -20, foFR: 10, haF: -10, spS: 6, chS: 5, nkS: 4, clU: 13, lift: 0.50 }],
    [0.55, { roll: 77, lift: 0.43, thFR: 42, shFR: 70, spS: 2, chS: 2 }],
    [0.65, { roll: 83, lift: 0.27, thFR: 38, shFR: 60, thFL: 4, shFL: 34, spS: -3, chS: -2, nkS: 0 }],
    [0.75, { roll: 87, lift: 0.04, thFL: 14, shFL: 46, thFR: 46, shFR: 68, foF: 20 }],
    [0.81, { roll: 90, lift: 0, spS: 0, chS: 0, nkS: -6, thFR: 60, shFR: 86, thAR: -6 }],
  ], 0.96, { hit: 0.43, plant: [[0, 0.12, 0.29, 48, 0.26], [1, 0, 0.12, 40]] }, redrawn(VAIN_MID, LOST_MID)),
  ...dive('gk_top', [ // up as much as across
    [0, { ...SET }],
    [0.15, { pitch: 22, roll: 8, thFL: 70, shFL: 110, thAL: 18, thFR: 34, shFR: 50, thAR: 14, ftFR: 12, spS: 3, arFL: -18, arAL: 34, arT: 0, foFL: 36, arFR: -14, arAR: 26, foFR: 42, hdF: -24, lift: -0.10 }],
    [0.29, { pitch: 2, roll: 28, thFL: 0, shFL: 6, ftFL: 38, thAL: 10, thFR: 84, shFR: 104, thAR: 2, arFL: 120, arAL: 34, foFL: 18, arFR: 122, arAR: -4, foFR: 30, chS: 4, lift: 0.26, hdF: -26 }],
    [0.47, { pitch: -4, roll: 52, thFL: -16, shFL: 28, thAL: 0, thFR: 48, shFR: 92, ftF: 36, arFL: 166, arAL: 16, foFL: 6, arFR: 160, arAR: -16, foFR: 8, haF: -14, spS: 10, chS: 8, nkS: 6, clU: 16, lift: 0.94 }],
    [0.62, { roll: 66, lift: 0.83, thFR: 38, shFR: 74, spS: 5, chS: 4 }],
    [0.75, { roll: 77, lift: 0.54, thFR: 34, shFR: 60, thFL: 0, shFL: 32, spS: 0, chS: 0, nkS: 0 }],
    [0.88, { roll: 85, lift: 0.08, thFL: 14, shFL: 44, thFR: 44, shFR: 66, foF: 20, spS: -3 }],
    [0.95, { roll: 90, lift: 0, spS: 0, nkS: -6, thFR: 60, shFR: 86, thAR: -6 }],
  ], 1.10, { hit: 0.47, plant: [[0, 0.12, 0.30, 50, 0.22], [1, 0, 0.13, 40]] }, redrawn(VAIN_TOP, LOST_TOP)),
  // one glove alone turns it away: over the same spots at the same times as 'gk_midx' and 'gk_topx'
  tipped('gk_midt', VAIN_MID, TIPS_MID, 0.96, { lone: 'lower', hit: 0.43, plant: [[0, 0.12, 0.29, 48, 0.26], [1, 0, 0.12, 40]] }),
  tipped('gk_topt', VAIN_TOP, TIPS_TOP, 1.10, { lone: 'upper', hit: 0.47, plant: [[0, 0.12, 0.30, 50, 0.22], [1, 0, 0.13, 40]] }),
  clip('gk_tip', TIP, OVER), clip('gk_tipn', empty(TIP, 0.30, 0.66), OVER),
  clip('gk_high', [
    [0, { ...SET, thF: 50, shF: 84, ftF: -30, arF: 10, arA: 24, hdF: -26 }],
    [0.13, { thF: 2, shF: 10, ftF: 36, pitch: -2, arF: 120, arA: 14, foF: 46, foT: 0, lift: 0.12 }],
    [0.24, { thFL: -6, shFL: 14, thFR: 52, shFR: 78, ftF: 30, pitch: -5, arF: 160, arA: 4, foF: 20, haF: -12, spF: -6, chF: -8, hdF: -24, clU: 14, lift: 0.34 }],
    [0.40, { arF: 128, foF: 66, thFR: 30, shFR: 48, lift: 0.18, clU: 4 }],
    [0.52, { ...HUG, arF: 60, thF: 18, shF: 26, ftF: 14, lift: 0.02, hdF: 6, clU: 0, spF: 6, chF: 6 }],
    [0.62, { thF: 46, shF: 76, ftF: -28, pitch: 12, arF: 40, lift: 0 }],
    [0.86, { ...STAND, ...HUG, pitch: 4 }],
  ], { hit: 0.24, base: SET, lean: 0.2, blend: 22, plant: [[0, 0, 0.11, 45], [1, 0, 0.11, 45], [0, 0.56, 0.9], [1, 0.56, 0.9]] }),
  clip('gk_claim', [ // off one leg, knee up, takes it at the highest point
    [0, { ...SET, pitch: 10, thFL: 40, shFL: 66, thFR: -4, shFR: 40, arF: -30, arA: 24, hdF: -26 }],
    [0.12, { pitch: -2, thFL: 0, shFL: 10, ftFL: 38, thFR: 60, shFR: 92, arF: 110, arA: 14, foF: 44, foT: 0, lift: 0.16 }],
    [0.30, { pitch: -6, thFL: -8, shFL: 22, thFR: 86, shFR: 98, ftF: 26, arF: 166, arA: 3, foF: 14, haF: -12, spF: -8, chF: -8, hdF: -26, clU: 15, lift: 0.60 }],
    [0.44, { arF: 140, foF: 58, lift: 0.46, clU: 6 }],
    [0.62, { ...HUG, arF: 58, thFL: 14, shFL: 22, ftFL: 16, thFR: 48, shFR: 60, lift: 0.03, hdF: 6, clU: 0, spF: 8, chF: 8 }],
    [0.72, { thF: 48, shF: 78, ftF: -28, pitch: 14, arF: 40, lift: 0 }],
    [0.98, { ...STAND, ...HUG, pitch: 4 }],
  ], { hit: 0.30, base: SET, lean: 0.3, blend: 22, plant: [[0, 0, 0.10, 45], [0, 0.66, 1], [1, 0.66, 1]] }),
  clip('gk_punch', [
    [0, { ...SET, pitch: 12, thFL: 40, shFL: 66, thFR: -4, shFR: 40, arF: 20, foF: 110, haF: 70, hdF: -24 }],
    [0.13, { pitch: -4, thFL: 0, shFL: 10, ftFL: 38, thFR: 60, shFR: 92, arF: 70, arA: 10, foF: 126, foT: 20, lift: 0.20 }],
    [0.30, { pitch: 4, thFL: -6, shFL: 24, thFR: 80, shFR: 94, arF: 150, arA: 0, foF: 8, spF: 4, clU: 14, lift: 0.56, hdF: -20 }],
    [0.42, { arF: 128, foF: 14, lift: 0.44 }],
    [0.62, { arF: 60, arA: 34, foF: 50, haF: 10, clU: 0, thF: 18, shF: 26, ftF: 16, lift: 0.03 }],
    [0.72, { thF: 46, shF: 76, ftF: -28, pitch: 14, lift: 0 }],
    [0.96, { ...SET }],
  ], { hit: 0.30, base: SET, lean: 0.3, blend: 22, plant: [[0, 0, 0.11, 45], [0, 0.66, 1], [1, 0.66, 1]] }),
  clip('gk_basket', [ // into the stomach, body wraps around it
    [0, { ...SET }],
    [0.14, { arF: 52, arA: 10, foF: 40, foT: 52, haF: 0, spF: 12, thF: 34, shF: 58 }],
    [0.24, { ...HUG, arF: 30, foF: 96, spF: 24, chF: 20, nkF: 6, hdF: 10, thF: 44, shF: 74, pitch: 10 }],
    [0.48, { spF: 18, chF: 12, thF: 28, shF: 46, ftF: -18 }],
    [0.74, { ...STAND, ...HUG, pitch: 4, nkF: 0 }],
  ], { hit: 0.14, base: SET, lean: 0.2, blend: 22, plant: [[0, 0, 1], [1, 0, 1]] }),
  clip('gk_scoop', [ // one knee in, long arms, gathers it off the grass
    [0, { ...SET }],
    [0.14, { pitch: 40, thFL: 84, shFL: 100, ftFL: -14, thFR: 40, shFR: 104, ftFR: 34, toFR: 34, spF: 26, chF: 16, arF: 58, arA: 4, foF: 14, foT: 60, haF: -6, hdF: 0, nkF: 0 }],
    [0.30, { arF: 46, foF: 70, spF: 34, chF: 22 }],
    [0.52, { ...HUG, pitch: 24, thFL: 66, shFL: 84, thFR: 26, shFR: 80, spF: 22, chF: 14 }],
    [0.86, { ...STAND, ...HUG, pitch: 4, thT: 8 }],
  ], { hit: 0.14, base: SET, lean: 0.2, blend: 22, plant: [[0, 0, 1], [1, 0.05, 0.6]] }),
  clip('gk_push', [ // strong hands: beats it away in front of him
    [0, { ...SET }],
    [0.08, { arF: 58, arA: 14, arT: -20, foF: 64, foT: 30, haF: -30, pitch: 14 }],
    [0.16, { arF: 86, arA: 10, arT: -10, foF: 8, haF: -40, spF: 12, chF: 10, pitch: 18, thF: 34, shF: 56 }],
    [0.30, { arF: 78, arA: 30, foF: 16, haF: -16 }],
    [0.58, { ...SET }],
  ], { hit: 0.16, base: SET, lean: 0.2, blend: 24, plant: [[0, 0, 1], [1, 0, 1]] }),
  clip('gk_block', [ // no time: makes himself as big as he can
    [0, { ...SET }],
    [0.10, { pitch: 10, roll: 4, thFL: 34, shFL: 26, thAL: 46, ftFL: -10, thFR: 46, shFR: 96, thAR: 26, arFL: 44, arAL: 70, arT: 0, foFL: 8, arFR: 40, arAR: 74, foFR: 10, haF: -24, spF: 6, hdF: -8 }],
    [0.30, { roll: 6, thFL: 38, shFL: 22, thAL: 52, thFR: 60, shFR: 122, ftFR: 30, toFR: 30 }],
    [0.62, { ...SET, roll: 0, toF: 0 }],
  ], { hit: 0.10, base: SET, lean: 0.2, blend: 28, plant: [[0, 0.09, 1, 0, 0.34], [1, 0, 0.4, 20]] }),
  clip('gk_body', [ // point-blank: knees together, he folds around it, the far arm stays out wide. It knocks him upright, then he is ready again
    [0, { ...SET }],
    [0.05, { pitch: 26, spF: 14, chF: 8, thF: 56, shF: 94, thA: 7, thT: 2, arFL: 44, arAL: 30, foFL: 62, arFR: 34, arAR: 52, arTR: -14, foFR: 50 }],
    [0.10, { pitch: 24, spF: 22, chF: 15, hdF: -8, thF: 58, shF: 96, ftF: -36, thA: 2, thT: -4, arFL: 38, arAL: 22, foFL: 74, arFR: 24, arAR: 58, foFR: 44 }],
    [0.20, { pitch: 9, spF: 25, chF: 18, thF: 42, shF: 70, ftF: -28, arFL: 48, arAL: 32, foFL: 62, arFR: 30, arAR: 62, foFR: 34 }],
    [0.38, { pitch: 25, spF: 13, chF: 8, hdF: -16, thF: 52, shF: 88, ftF: -33, thA: 10, thT: 9, arF: 48, arA: 42, arTR: -40, foF: 66 }],
    [0.62, { ...SET }],
  ], { hit: 0.10, base: SET, lean: 0.2, blend: 28, plant: [[0, 0, 1], [1, 0, 1]] }),
  ...dive('gk_again', AGAIN, 0.48, { hit: 0.22 }, AGAIN.map(([t, p]): [number, PoseKeys] => [t, { ...p, ...GROPES[t] }]), HOLDS),
  clip('gk_legin', [ // straight at his shins: no swing, the near boot only turns out in front of him, he sits behind it with his hands low
    [0, { ...SET }],
    [0.10, { pitch: 20, spF: 16, chF: 8, hdF: -10, thFL: 58, shFL: 62, ftFL: -14, thAL: 5, thTL: 24, thFR: 54, shFR: 92, ftFR: -34, thAR: 8, arF: 44, arA: 26, foF: 44 }],
    [0.24, { pitch: 14, thFL: 52, shFL: 60, thFR: 56, shFR: 96, arF: 40, arA: 34, foF: 36 }],
    [0.58, { ...SET }],
  ], { hit: 0.10, base: SET, lean: 0.2, blend: 28, plant: [[1, 0, 1]] }),
  clip('gk_leg', [ // reflex: the near foot shoots out sideways, he sits down over the other one
    [0, { ...SET }],
    [0.10, { pitch: 0, roll: -10, thFL: 30, thAL: 50, shFL: 12, ftFL: -12, thFR: 52, shFR: 98, thAR: 22, arFL: 30, arAL: 58, arT: 0, foFL: 18, arFR: 22, arAR: 72, foFR: 20, spF: 12, hdF: -4 }],
    [0.26, { roll: -14, thFL: 36, thAL: 56, thFR: 62, shFR: 112, ftFR: 10 }],
    [0.62, { ...SET, roll: 0 }],
  ], { hit: 0.10, base: SET, lean: 0.2, blend: 28, plant: [[1, 0, 1]] }),
  // too late, and he stays on his feet. The ball goes by on his own left: his weight is on the other leg and lets it through, the near glove comes, elbow first, and is short
  clip('gk_late_low', [ // the near foot is caught on the way in, the knees give way, a hand stabs down beside it
    [0, { ...SET }],
    [0.05, { x: -0.06, pitch: 26, thAL: 6, arFL: 48, arAL: 36, foFL: 62 }],
    [0.12, { x: -0.16, pitch: 34, roll: -3, spF: 16, chF: 10, chT: 10, thFL: 52, shFL: 90, thAL: -2, thTL: 0, ftFL: -34, thFR: 70, shFR: 112, ftFR: -40, arFL: 44, arAL: 34, arTL: -10, foFL: 26, foTL: 10, haFL: -20, arFR: 46, arAR: 26, foFR: 84, clUL: -4 }],
    [0.28, { x: -0.10, pitch: 26, yaw: 8, chT: 20, arFL: 12, arAL: 40, foFL: 30, arFR: 36, arAR: 22, foFR: 74 }],
  ], { hit: 0.12, base: SET, lean: 0.2, blend: 26, plant: [[0, 0.10, 1, 0, -0.15], [1, 0, 1]] }),
  clip('gk_late_open', [ // between his legs: he is still spreading them when it is through, and both hands come down behind it
    [0, { ...SET }],
    [0.05, { x: 0.02, pitch: 26, thA: 24, arFL: 48, arAL: 30, foFL: 60 }],
    [0.12, { x: 0.08, pitch: 34, spF: 18, chF: 12, hdF: -8, thF: 56, shF: 88, thA: 32, thT: 24, ftF: -30, arFL: 46, arAL: 22, arTL: -20, foFL: 24, foTL: 40, haFL: -10, arFR: 46, arAR: 22, foFR: 52, clU: -4 }],
    [0.28, { x: 0.06, pitch: 30, spF: 22, chF: 16, chT: 12, thA: 24, arFL: 20, arAL: 34, foFL: 30, arFR: 34, foFR: 62 }],
  ], { hit: 0.12, base: SET, lean: 0.2, blend: 26, plant: [[0, 0.10, 1, 0, 0.20], [1, 0, 1]] }),
  clip('gk_late_mid', [ // the shoulder turns away, the forearm flies out after it
    [0, { ...SET }],
    [0.05, { x: -0.05, pitch: 20, chT: 5, arFL: 40, arAL: 50, foFL: 84 }],
    [0.12, { x: -0.13, roll: -8, pitch: 15, yaw: 5, chT: 15, thFL: 38, shFL: 62, ftFL: -25, thFR: 60, shFR: 98, ftFR: -36, arFL: 28, arAL: 62, arTL: -14, foFL: 52, foTL: 12, haFL: -24, arFR: 40, arAR: 22, foFR: 94, clUL: 8 }],
    [0.28, { x: -0.10, roll: -2, yaw: 13, chT: 26, arFL: -6, arAL: 52, foFL: 38, haFL: -4, arFR: 32, arAR: 18, foFR: 76, clUL: 2 }],
  ], { hit: 0.12, base: SET, lean: 0.2, blend: 26, plant: [[0, 0, 1], [1, 0, 1]] }),
  clip('gk_late_duck', [ // at his head, too quick for his hands: he sways out of its way, the glove comes up beside his face when it is gone
    [0, { ...SET }],
    [0.05, { x: -0.06, pitch: 24, roll: -10, thF: 56, shF: 92, ftF: -34, arFL: 34, arAL: 34, foFL: 88 }],
    [0.12, { x: -0.16, pitch: 28, roll: -22, spF: 14, spS: -9, chS: -8, chT: 8, nkS: -6, thFL: 52, shFL: 86, thFR: 72, shFR: 114, ftFR: -40, arFL: 20, arAL: 34, foFL: 104, haFL: -20, arFR: 40, arAR: 20, foFR: 92, clUL: -4 }],
    [0.28, { x: -0.12, pitch: 22, roll: -8, yaw: 9, spS: -3, chS: -2, chT: 20, nkS: 0, arFL: 52, arAL: 48, foFL: 74, arFR: 34, foFR: 78, clUL: 4 }],
  ], { hit: 0.12, base: SET, lean: 0.2, blend: 30, plant: [[0, 0, 1], [1, 0, 1]] }),
  clip('gk_late_high', [ // up on his toes, one arm goes up beside his head
    [0, { ...SET }],
    [0.05, { x: -0.03, pitch: 15, thF: 38, shF: 62, ftF: -24, arFL: 74, arAL: 40, foFL: 96, chF: 0 }],
    [0.12, { x: -0.08, roll: -5, pitch: 5, spF: 0, chF: -8, chT: 10, thF: 20, shF: 32, ftF: -12, arFL: 128, arAL: 34, arTL: -10, foFL: 42, foTL: 0, haFL: -26, arFR: 62, arAR: 28, foFR: 88, clUL: 14, hdF: -22 }],
    [0.28, { x: -0.06, yaw: 10, chT: 22, chF: -4, thF: 26, shF: 42, ftF: -16, arFL: 92, arAL: 56, foFL: 50, arFR: 38, arAR: 24, foFR: 72, clUL: 4 }],
  ], { hit: 0.12, base: SET, lean: 0.2, blend: 26, plant: [[0, 0, 1], [1, 0, 1]] }),
  clip('gk_late_leg', [ // the near foot goes out along the turf, he sits down over the other one and his hands follow
    [0, { ...SET }],
    [0.10, { pitch: 10, roll: -9, thFL: 30, thAL: 46, shFL: 16, ftFL: -12, thFR: 54, shFR: 98, thAR: 22, arFL: 34, arAL: 36, arTL: -10, foFL: 40, foTL: 10, arFR: 34, arAR: 40, foFR: 78, spF: 14, chF: 8, chT: 8 }],
    [0.26, { roll: -5, thFL: 38, shFL: 40, thAL: 40, thFR: 58, shFR: 102, chT: 20, arFL: 8, arAL: 40, foFL: 36, arFR: 34, arAR: 26, foFR: 72 }],
  ], { hit: 0.10, base: SET, lean: 0.2, blend: 28, plant: [[1, 0, 1]] }),
  // it is in: a breath, then everything he has held up drops. His legs turn him after it meanwhile
  clip('gk_let', [
    [0, { ...SET, pitch: 14, spF: 8, chF: 3, arFL: 10, arAL: 40, arT: -14, foFL: 44, arFR: 34, arAR: 24, foFR: 74, foT: 24 }],
    [0.16, { pitch: 9, spF: 3, chF: -2, clU: 9, arFL: 2, arAL: 32, foFL: 50, arFR: 22, foFR: 64, haF: 0 }],
    [0.42, { pitch: 10, spF: 14, chF: 12, clU: -3, arF: -8, arA: 15, arT: 0, foF: 12, foT: 18, haF: 14 }],
    [0.70, { pitch: 5, spF: 12, chF: 10, arF: 9, arA: 10, arT: 6, foF: 22 }],
    [1.15, { pitch: 3, spF: 9, chF: 8, arF: 3, foF: 16, clU: 0 }],
  ], { base: STAND, up: 2 }),
  clip('gk_curse', [ // both fists down
    [0, { ...SET, pitch: 14, spF: 8, chF: 3, arFL: 10, arAL: 40, arT: -14, foFL: 44, arFR: 34, arAR: 24, foFR: 74, foT: 24 }],
    [0.20, { pitch: 7, spF: 3, chF: 0, clU: 8, arF: 34, arA: 24, foF: 100, haF: 40 }],
    [0.38, { pitch: 17, spF: 19, chF: 13, clU: -3, arF: 14, arA: 17, foF: 16, haF: 46 }],
    [0.68, { pitch: 7, spF: 13, chF: 10, arF: 5, arA: 11, arT: 6, foF: 28, foT: 18, haF: 30 }],
    [1.15, { pitch: 3, spF: 9, chF: 8, arF: 3, foF: 16, haF: 12, clU: 0 }],
  ], { base: STAND, up: 2 }),
  clip('gk_smother', [ // down sideways at the striker's feet, long barrier, ball into the chest
    [0, { ...SET, pitch: 28, thFL: 60, shFL: 90, thFR: -6, shFR: 36, arF: 50 }],
    [0.12, { pitch: 44, roll: 40, thFL: 50, shFL: 84, thFR: 8, shFR: 26, ftFR: 34, arF: 92, arA: 16, foF: 20, spF: 6, hdF: -14, lift: 0.05 }],
    [0.22, { pitch: 34, roll: 78, thFL: 40, shFL: 60, thFR: 14, shFR: 24, arFL: 118, arAL: 20, arFR: 104, arAR: -14, foF: 16, lift: 0 }],
    [0.42, { pitch: 20, roll: 92, ...HUG, arF: 70, spF: 34, chF: 20, nkF: 20, hdF: 16, thF: 82, shF: 106, ftF: 14 }],
    [0.92, { roll: 88 }],
    [1.18, { roll: 38, pitch: 42, thFL: 94, shFL: 126, ftFL: 20, thFR: 60, shFR: 88, ftFR: -16, spF: 24, nkF: 0, hdF: 0, arF: 44 }],
    [1.50, { ...STAND, ...HUG, roll: 0, pitch: 5, spF: 5, thT: 8 }],
  ], { hit: 0.22, base: SET, free: true, lean: 0, blend: 22 }),
  clip('gk_pick', [[0, { ...STAND, ...HUG }], [1, { ...DOWN, pitch: 44, spF: 20, chF: 12 }]], { base: STAND, up: 2, steps: true }),      // a ball off the turf. Like 'stoop' it is played by how far he is bent, his gloves and his knees are up to Body
  clip('gk_hold', [[0, { ...STAND, ...HUG }]], { base: STAND, up: 1 }),
  clip('gk_cuff', [[0, { ...REST, ...GRIP }], [0.30, { ...GRIP }], [0.48, { ...TUG }], [0.70, { ...GRIP }]], { base: STAND, up: 1 }),      // he pulls one glove tight while he waits
  clip('gkthrow', [ // long arm, step, over the top
    [0, { yaw: -30, chT: -18, arFR: -34, arAR: 70, foFR: 40, arFL: 76, arAL: 14, foFL: 20, thFL: 26, shFL: 34, thFR: -4, shFR: 40, roll: -8, spF: -4 }],
    [0.16, { yaw: -36, chT: -24, arFR: -20, arAR: 104, foFR: 24, thFL: 52, shFL: 30, ftFL: -14, thFR: -14, shFR: 34 }],
    [0.32, { yaw: 14, chT: 16, arFR: 150, arAR: 30, foFR: 16, arFL: 4, arAL: 34, spF: 14, chF: 10, thFL: 34, shFL: 40, thFR: -26, shFR: 34, ftFR: 30, roll: 6 }],
    [0.46, { yaw: 34, chT: 22, arFR: 64, arAR: -4, foFR: 14, spF: 26, pitch: 14, thFR: 6, shFR: 64 }],
    [0.80, { ...STAND, yaw: 0, chT: 0, roll: 0, pitch: 2 }],
  ], { hit: 0.32, base: STAND, plant: [[0, 0.18, 0.62]], look: 0.4 }),
  clip('gkroll', [ // bowls it out: long step, deep behind the front knee, the arm swings through low
    [0, { ...STAND, ...HUG }],
    [0.15, { yaw: -22, pitch: 16, spF: 10, thFL: 58, shFL: 48, ftFL: -14, thFR: -12, shFR: 42, ftFR: 16, arFR: -46, arAR: 18, arT: 0, foFR: 8, foT: 10, haF: 0, arFL: 44, arAL: 24, foFL: 30, hdF: -16 }],
    [0.34, { yaw: 6, pitch: 40, spF: 24, chF: 12, thFL: 86, shFL: 92, ftFL: -22, thFR: -4, shFR: 88, ftFR: 30, toFR: 34, arFR: 60, arAR: 2, foFR: 4, arFL: -10, arAL: 46, foFL: 26, nkF: -10, hdF: -32 }],
    [0.48, { yaw: 14, pitch: 34, spF: 18, arFR: 112, foFR: 12, arFL: -24 }],
    [0.84, { ...STAND, yaw: 0, pitch: 2, chF: 3, nkF: 0, toF: 0, foT: 18 }],
  ], { hit: 0.34, base: STAND, lean: 0.2, blend: 18, plant: [[0, 0.17, 0.66], [1, 0, 0.12, 30]] }),
  clip('gkkick', [ // drops it and drives through
    [0, { arF: 48, arA: 6, foF: 60, thFL: 30, shFL: 34, thFR: -10, shFR: 44, spF: 8, hdF: 16 }],
    [0.24, { yaw: -26, chT: 22, arFR: 46, arAR: 10, foFR: 24, arFL: -20, arAL: 80, foFL: 18, thFL: 30, shFL: 30, ftFL: -8, thFR: -40, shFR: 98, ftFR: 34, spF: -10, chF: -8, roll: 10, hdF: 20 }],
    [0.42, { yaw: 2, chT: -4, roll: 16, thFR: 56, shFR: 12, ftFR: 44, thFL: -2, shFL: 26, spF: 14, arFL: 12, arAL: 64, arFR: -16, arAR: 54, pitch: -10 }],
    [0.56, { yaw: 26, chT: -24, thFR: 96, shFR: 20, thFL: -14, shFL: 12, ftFL: 28, toFL: 20, arFL: 60, arAL: 40, arFR: -46, lift: 0.10, hdF: -12 }],
    [0.78, { thFR: 44, shFR: 40, ftFR: -4, thFL: 6, shFL: 34, ftFL: -10, toFL: 0, lift: 0, yaw: 14, roll: 2, pitch: 0 }],
    [1.05, { ...STAND, yaw: 0, pitch: 0, roll: 0, chT: 0 }],
  ], { hit: 0.42, base: STAND, plant: [[0, 0.30, 0.50, 30]] }),
  clip('stoop', [[0, { ...STAND, arF: 22, foF: 44 }], [1, { ...DOWN }]], { base: STAND, up: 2 }), clip('stoop_up', [[0, { ...STAND, ...PALMS }], [1, { ...DOWN }]], { base: STAND, up: 2 }),      // down for a ball that lies in front of him, both hands to it, and up again with it. Played by how far he is bent; how low he gets on his knees is up to Body
  clip('throwhold', [ // waiting on the touchline: the ball between his palms in front of his chest, and he breathes
    [0, { ...STAND, ...PALMS }], [1.6, { spF: 2.4, chF: 1.2, clU: 10 }], [3.7, { spF: 3, chF: 3, clU: 8 }],
  ], { base: STAND, up: 1, loop: true }),
  clip('throwlift', [[0, { ...STAND, ...PALMS }], [1, { ...RAISED }]], { base: STAND, up: 1 }),      // he has made up his mind: up in front of his forehead with it
  clip('throwin', [ // both feet on the turf: over the head, behind it, and the whole body whips it out
    [0, { ...STAND, ...PALMS }],
    [0.13, { ...RAISED }],
    [0.19, { clU: 12, clF: -3, arF: 135, arA: 12, arT: -12, foF: 72, foT: -10, haF: -21, haS: 7, spF: -5, chF: -7, pitch: -3, nkF: 4, hdF: 0, z: 0.03, thF: 11, shF: 24 }],
    [0.25, { clU: 11, clF: -7, arF: 145, arT: -10, foF: 88, foT: -15, haF: -24, haS: 6, spF: -8, chF: -12, pitch: -5, nkF: 9, hdF: 6, z: 0.07, thF: 10, shF: 30 }],
    [0.345, { clF: -9, arF: 138, arA: 10, arT: -13, foF: 65, foT: -11, haF: -13, haS: 7, spF: -3, chF: -5, pitch: -2, nkF: 6, hdF: 4, z: 0.08, shF: 20, ftF: 0 }],
    [0.41, { clU: 7, clF: -15, arF: 145, arT: -17, foF: 61, foT: 2, haF: 0, haS: 3, spF: 7, chF: 5, pitch: 3, nkF: 0, hdF: -6, thF: 6, shF: 10, ftF: 10 }],
    [0.55, { clU: 3, clF: 5, arF: 92, arA: 15, arT: -8, foF: 24, foT: 0, haF: 14, haS: 0, spF: 17, chF: 10, pitch: 8, nkF: -5, hdF: -12, z: 0.09, thF: 14, shF: 22, ftF: 2 }],
    [0.73, { clU: 0, clF: 2, arF: 40, arA: 14, arT: 2, foF: 34, foT: 4, haF: 14, spF: 9, chF: 6, pitch: 4, nkF: -2, hdF: -7, z: 0.04 }],
    [0.95, { ...STAND, clF: 0, foT: 0, pitch: 0, nkF: 0, z: 0 }],
  ], { hit: 0.41, base: STAND, look: 0.6, plant: [[0, 0, 0.9], [1, 0, 0.9]] }),

  // ---------------------------------------------------------------- emotion
  clip('kneeslide', [
    [0, { ...RUNISH, arA: 40 }],
    [0.16, { pitch: 14, thF: 34, shF: 96, ftF: 30, arF: -10, arA: 70, foF: 20, fi: -10, lift: 0.10, hdF: -10 }],
    [0.34, { pitch: -20, thF: 18, shF: 124, ftF: 56, thA: 14, arF: -8, arA: 96, foF: 14, haF: -12, fi: FLAT, spF: -12, chF: -16, nkF: -14, hdF: -18, lift: 0 }],
    [0.90, { pitch: -28, arA: 118, foF: 24, spF: -14, chF: -18 }],      // from here to the end both fists beat, never quite together
    [1.30, { pitch: -16, arA: 60, foFL: 122, foFR: 128, arFL: 43, arFR: 40, foT: 20, haF: -4, fi: FIST, spF: 4, chF: 4, nkF: 0, hdF: -14 }],
    [1.55, { arA: 60, foFL: 108, foFR: 94, arFL: 47, arFR: 53, spF: -4 }], [1.80, { foFL: 130, foFR: 124, arFL: 37, arFR: 39, spF: 6 }], [2.05, { foFL: 96, foFR: 106, arFL: 52, arFR: 48, spF: -4 }], [2.40, { foF: 126, arFL: 40, arFR: 42, spF: 4 }],
    [3.00, { arA: 104, foF: 20, arF: 0, haF: -12, fi: FLAT, spF: -12, chF: -14, nkF: -10 }],
  ], { base: RUNISH, joy: true }),
  clip('fistpump', [
    [0, { ...STAND, arFR: 60, arAR: 30, foFR: 120, arFL: 40, arAL: 30, foFL: 110, haF: -6, fi: FIST }],
    [0.18, { thF: 52, shF: 80, ftF: -26, pitch: 14, arFR: -22, foFR: 88, arFL: -20, foFL: 80, spF: 14 }],
    [0.36, { thF: -8, shF: 18, ftF: 34, thFL: 52, shFL: 92, pitch: -8, arFR: 168, arAR: 16, foFR: 24, haFR: 4, arFL: 20, arAL: 30, foFL: 90, spF: -10, chF: -10, hdF: -16, lift: 0.52 }],
    [0.60, { thF: 10, shF: 22, ftF: 18, lift: 0.10 }],
    [0.72, { thF: 46, shF: 76, ftF: -28, pitch: 10, arFR: 70, foFR: 120, lift: 0, spF: 10, chF: 4 }],
    [0.95, { ...STAND, pitch: 0, arFR: 60, arAR: 30, foFR: 120, arFL: 40, arAL: 30, foFL: 110, haF: -6 }],
  ], { loop: true, joy: true, base: STAND, plant: rounds(2, 0.95, [[0, 0, 0.21, 40], [1, 0, 0.21, 40], [0, 0.66, 0.95], [1, 0.66, 0.95]]) }),      // off both boots, and down on both: he gathers himself over them, they do not slip under him
  // He draws breath over his fists and lets it out with his whole body, gathers himself again, and this one goes to somebody on his right, fist in the air. Then he has to breathe, and opens his arms.
  // Here and in 'hug' and 'clapup' a knee gives exactly as much as keeps the boot under it where it is
  clip('roar', [
    [0, { ...STAND, arF: 14, arA: 20, foF: 64, haF: 0, fi: 80 }],
    [0.24, { arF: 34, arA: 14, arT: -22, foF: 118, haF: 8, fi: FIST, spF: 12, chF: 12, nkF: 8, hdF: 6, clU: 8, thF: 34, shF: 63, ftF: -29 }],
    [0.44, { arF: -34, arA: 42, arT: 0, foF: 30, haF: -4, spF: -5, chF: -12, nkF: -6, hdF: -14, clU: 2, thF: 7, shF: 9, ftF: -2 }], [0.61, { arFL: -22, foFL: 52, arFR: -27, foFR: 40, chF: -8, hdF: -9, thF: 12, shF: 19, ftF: -7 }], [0.76, { arF: -35, arA: 46, foF: 27, chF: -12, hdF: -15, thF: 7, shF: 9, ftF: -2 }],
    [0.98, { arF: 30, arA: 18, arT: -18, foF: 112, spF: 11, chF: 9, chT: 5, nkF: 6, hdF: 2, clU: 7, thF: 30, shF: 55, ftF: -25 }],
    [1.18, { arFR: 132, arAR: 26, arTR: 0, foFR: 34, arFL: -22, arAL: 34, arTL: 0, foFL: 82, spF: -3, spT: -5, chF: -9, chT: -13, nkF: -3, nkT: -5, hdF: -10, hdT: -10, clU: 2, clUR: 9, thF: 7, shF: 9, ftF: -2 }], [1.36, { arFR: 110, foFR: 74, chF: -4, hdF: -6, thF: 14, shF: 23, ftF: -9 }], [1.52, { arFR: 136, foFR: 28, chF: -10, hdF: -11, thF: 7, shF: 9, ftF: -2 }],
    [1.92, { arFR: 30, arAR: 20, foFR: 70, arFL: 4, arAL: 18, foFL: 56, haF: 4, fi: 70, spF: 9, spT: 0, chF: 9, chT: -3, nkF: 4, nkT: 0, hdF: 2, hdT: -4, clU: -2, thF: 15, shF: 25, ftF: -10 }],
    [2.30, { arFR: 40, arAR: 46, foFR: 34, arFL: 34, arAL: 40, foFL: 42, haF: -10, fi: FLAT, spF: 0, chF: -8, chT: 0, nkF: 0, hdF: -10, hdT: 0, clU: 1, thF: 10, shF: 15, ftF: -5 }], [2.70, { arFR: 33, arFL: 28, foF: 52, chF: -3, hdF: -5 }],
  ], { base: STAND, joy: true }),
  clip('backflip', [
    [0, { thF: 60, shF: 96, ftF: -34, pitch: 22, arF: -50, arA: 16, foF: 10, fi: FLAT, spF: 14 }],
    [0.16, { thF: -10, shF: 10, ftF: 36, pitch: -16, arF: 168, foF: 10, spF: -14, chF: -12, lift: 0.34 }],
    [0.34, { pitch: -130, thF: 92, shF: 104, ftF: 30, arF: 60, foF: 40, fi: 60, spF: 22, chF: 14, lift: 1.05 }],
    [0.52, { pitch: -262, thF: 88, shF: 92, spF: 18, lift: 0.86 }],
    [0.70, { pitch: -346, thF: 26, shF: 28, ftF: 14, arF: 40, arA: 60, haF: -8, fi: FLAT, spF: 8, chF: 4, lift: 0.12 }],
    [0.78, { pitch: -342, thF: 62, shF: 92, ftF: -30, lift: 0 }],
    [1.10, { ...STAND, pitch: -360, arA: 96, arF: 0, foF: 16, haF: -8, chF: -10, hdF: -12 }],
    [1.80, { arA: 110, foF: 20, chF: -14 }],
  ], { base: STAND, joy: true }),
  clip('handshead', [ // here and in 'g_head' and 'g_wipe' his hands stop short of his head: headhold.ts lays them on it
    [0, { ...STAND }],
    [0.45, { arF: 98, arA: 28, arT: -12, foF: 114, foT: 18, haF: -12, spF: 10, chF: 8, nkF: 14, hdF: 12, clU: 10 }],
    [1.4, { arF: 94, spF: 14, chF: 10, nkF: 20, hdF: 16 }],
    [2.6, { arF: 118, spF: 6, chF: 2, nkF: 0, hdF: 4 }],
  ], { base: STAND }),
  clip('despair', [
    [0, { ...STAND }],
    [0.5, { thF: 40, shF: 122, ftF: 46, pitch: 8, arF: 20, arA: 14, foF: 30, spF: 16, chF: 12, nkF: 20, hdF: 14 }],
    [0.9, { pitch: 26, thF: 62, shF: 132, ftF: 50, arF: 66, arA: 14, foF: 26, haF: -40, spF: 26, chF: 18, nkF: 24 }],
    [2.6, { pitch: 28, chF: 20 }],
  ], { base: STAND }),
  clip('handship', [[0, { ...STAND }], [0.4, { arF: -8, arA: 40, arT: -60, foF: 84, haF: 20, nkF: 10, hdF: 14, spF: 6 }], [3, { hdF: 18 }]], { base: STAND }),
  // over his head, one hand beats on the other, and he goes with it in his knees and his back. The arms take their time on the way up
  clip('clapup', [
    [0, { ...STAND, ...HIGH, fi: FLAT, spS: 4, hdS: -3 }], [0.27, { arFL: 133, arAL: -7, arTL: -1, foFL: 44, arFR: 139, arAR: -7.5, arTR: -1, foFR: 34, clUL: 8, clUR: 11, spF: 6, spS: -1, hdS: 0, thF: 20, shF: 35, ftF: -15 }], [0.34, { arAL: -6.5, arAR: -7 }], [0.72, { ...STAND, ...HIGH, spS: 4, hdS: -3 }],
  ], { loop: true, base: STAND, blend: 10 }),
  // arms out like an aeroplane, banking left and right while the legs keep running
  clip('wings', [
    [0, { ...STAND, arA: 88, arF: 2, arT: 0, foF: 8, haF: -6, fi: FLAT, foT: 0, spS: 7, chS: 5, chF: -6, hdF: -10, hdS: -6 }], [0.7, { spS: -7, chS: -5, hdS: 6 }], [1.4, { spS: 7, chS: 5, hdS: -6 }],
  ], { loop: true, base: STAND, up: 1 }),
  // head first onto the grass and sliding on the belly, then up on the knees with both fists in the air
  clip('belly', [
    [0, { ...RUNISH, arA: 30 }],
    [0.16, { pitch: 44, thFL: 6, shFL: 20, ftFL: 40, thFR: -12, shFR: 30, ftFR: 40, arF: 128, arA: 34, foF: 14, haF: -20, fi: FLAT, spF: -8, chF: -12, nkF: -16, hdF: -20, lift: 0.34 }],
    [0.34, { ...PRONE, pitch: 82, thF: -4, shF: 14, arF: 118, arA: 58, foF: 10, haF: -20, spF: -14, chF: -18, nkF: -20, hdF: -24, lift: 0.05 }],
    [0.46, { pitch: 88, shF: 42, lift: 0 }], [1.05, { arA: 78, arF: 104, shF: 66 }], [1.55, { arA: 70, shF: 54 }],
    [1.95, { pitch: 52, thF: 30, shF: 96, ftF: 50, arF: 86, arA: 26, foF: 30, spF: 6, chF: 0, nkF: -8, hdF: -12 }],
    [2.4, { pitch: -4, thF: 6, shF: 108, ftF: 52, thA: 14, arF: 40, arA: 50, foF: 96, haF: -4, fi: FIST, spF: -4, chF: -8, nkF: -8, hdF: -8 }],
    [2.7, { arFL: 142, arFR: 150, arA: 34, foFL: 46, foFR: 36, spF: -8, chF: -12 }], [3.0, { arFL: 132, arFR: 126, foFL: 64, foFR: 74 }], [3.3, { arFL: 152, arFR: 146, foFL: 34, foFR: 42 }], [3.6, { arFL: 126, arFR: 131, foFL: 74, foFR: 66 }], [3.9, { arFL: 148, arFR: 152, foFL: 40, foFR: 34 }],
  ], { base: RUNISH, joy: true }),
  // fist on the badge, three times, then the arm goes out to the stand
  clip('badge', [
    [0, { ...STAND }], [0.22, { arFR: 44, arAR: 26, arTR: -62, foFR: 112, haF: 6, fiR: FIST, fiL: 60, chF: -6, hdF: -6, arFL: -10, arAL: 34, foFL: 50 }], [0.34, { arFR: 36, arAR: 14, foFR: 130, chF: -2 }], [0.52, { arFR: 46, arAR: 30, foFR: 108, chF: -7 }], [0.64, { arFR: 36, arAR: 14, foFR: 130, chF: -2 }], [0.82, { arFR: 46, arAR: 30, foFR: 108, chF: -7 }], [0.94, { arFR: 36, arAR: 14, foFR: 130, chF: -2 }],
    [1.35, { arFR: 118, arAR: 34, arTR: 0, foFR: 6, foTR: -40, haFR: -8, fiR: FLAT, chF: -10, hdF: -10, chT: 8 }], [2.3, { arFR: 124, arAR: 40 }], [2.7, { arFR: 60, foFR: 90, foTR: 0, fi: 0 }],
  ], { base: STAND, joy: true }),
  // I cannot hear you
  clip('ears', [
    [0, { ...STAND }], [0.35, { arFR: 74, arAR: 62, arTR: -30, foFR: 138, haFR: -10, arFL: -8, arAL: 40, arTL: -60, foFL: 84, haFL: 20, spS: -6, chS: -4, hdS: -8, hdT: 14, thF: 16, shF: 26 }], [1.0, { spS: -8, hdS: -12 }], [1.5, { spS: 6, chS: 4, hdS: 8, hdT: -14, arFL: 74, arAL: 62, arTL: -30, foFL: 138, haFL: -10, arFR: -8, arAR: 40, arTR: -60, foFR: 84, haFR: 20 }], [2.3, { spS: 8, hdS: 12 }],
    [2.8, { spS: 0, chS: 0, hdS: 0, hdT: 0, arF: 146, arA: 46, arT: 0, foF: 20, haF: -6, fi: FLAT, chF: -10, hdF: -12 }], [3.6, { arA: 56 }],
  ], { base: STAND, joy: true }),
  // arms wide for a friend on his right: come here, come on! Then both fists down
  clip('hug', [
    [0, { ...STAND, arF: 28, arA: 18, arT: -16, foF: 104, haF: 4, fi: 90, spF: 9, chF: 8, nkF: 4, hdF: 0, clU: 5, thF: 24, shF: 43, ftF: -19 }],
    [0.30, { arFR: 54, arAR: 42, arTR: 0, foFR: 22, haFR: -14, arFL: 58, arAL: 26, arTL: 0, foFL: 44, haFL: -10, fi: FLAT, spF: 0, spT: -6, chF: -8, chT: -13, nkF: 0, nkT: -6, hdF: -8, hdT: -12, clU: 3, thF: 10, shF: 15, ftF: -5 }], [0.54, { foFR: 64, foFL: 84, haF: 16, fi: 24, chF: -3, hdF: -4, thF: 14, shF: 23, ftF: -9 }], [0.74, { arFR: 60, foFR: 20, foFL: 40, haF: -12, fi: FLAT, chF: -9, hdF: -9, thF: 10, shF: 15, ftF: -5 }], [0.98, { foFR: 60, foFL: 86, haF: 18, fi: 30, chF: -3, hdF: -4, thF: 14, shF: 23, ftF: -9 }],
    [1.24, { arFR: 52, arAR: 22, foFR: 116, arFL: 20, arAL: 24, foFL: 100, haF: 6, fi: FIST, spF: 8, spT: -2, chF: 5, chT: -5, nkT: -2, hdF: 0, hdT: -5, thF: 24, shF: 43, ftF: -19 }], [1.44, { arF: -26, arA: 36, foF: 40, haF: -4, spF: -4, spT: 0, chF: -10, chT: 0, nkT: 0, hdF: -12, hdT: 0, thF: 7, shF: 9, ftF: -2 }],
    [1.85, { ...STAND, arF: 8, arA: 18, foF: 48, fi: 40, clU: 0 }],
  ], { base: STAND, joy: true }),
  // the keeper on his knees: a fist into the turf
  clip('pound', [
    [0, { thF: 62, shF: 128, ftF: 50, pitch: 20, arF: 50, arA: 14, foF: 30, haF: -30, spF: 20, chF: 14, nkF: 18, hdF: 14 }],
    [0.55, { arFR: 128, arAR: 24, foFR: 84, haFR: 10, clUR: 10, pitch: 8, spF: 6, chF: 2, nkF: 4, hdF: 2 }], [0.70, { arFR: 62, arAR: 8, foFR: 14, clUR: 0, pitch: 30, spF: 28, chF: 20, nkF: 22 }],
    [1.05, { arFR: 122, arAR: 22, foFR: 84, clUR: 9, pitch: 12, spF: 10, chF: 6 }], [1.20, { arFR: 62, arAR: 8, foFR: 14, clUR: 0, pitch: 31, spF: 28, chF: 20 }], [1.8, { arF: 70, foF: 10, pitch: 34, nkF: 28, hdF: 20 }], [3.2, { pitch: 35 }],
  ], { base: STAND }),
  // it takes the legs from under him: down on his knees, one fist into the turf, his head stays down. Then both palms, a boot under him, and up over it: nobody floats back onto his feet
  clip('sink', [
    [0, { ...STAND }], [0.30, { thF: 46, shF: 90, ftF: -14, toF: 30, pitch: 10, arF: 22, arA: 18, foF: 40, haF: 0, spF: 14, chF: 10, nkF: 10, hdF: 8 }],
    [0.62, { thF: 62, shF: 128, ftF: 50, toF: 0, pitch: 18, arF: 46, arA: 14, foF: 34, haF: -20, spF: 18, chF: 13, nkF: 18, hdF: 14, fiR: FIST }],
    [0.96, { arFR: 118, arAR: 24, foFR: 84, haFR: 10, pitch: 10, spF: 8, chF: 4, nkF: 8, hdF: 4 }], [1.13, { arFR: 62, arAR: 8, foFR: 14, pitch: 30, spF: 28, chF: 20, nkF: 22, hdF: 12 }],
    [1.80, { arF: 68, arA: 12, foF: 12, pitch: 43, nkF: 28, hdF: 18, fiR: 0 }], [2.15, { arF: 70, pitch: 52, spF: 24, chF: 14, nkF: 10, hdF: 4 }],
    ...onKnee(2.50, { roll: 5, pitch: 60, spF: 25, arFL: 74, arFR: 70, arA: 14 }),
  ], { base: STAND, press: [[0, 1.80, 2.66], [1, 1.80, 2.56]], plant: [[1, 2.44, 3.08]] }),
  // both hands on his knees, his back gives, he breathes, looks up once and straightens
  clip('winded', [
    [0, { ...STAND }], [0.50, { z: -0.10, pitch: 34, thF: 69, shF: 63, ftF: -28, thA: 9, spF: 20, chF: 14, nkF: 8, hdF: 8, arF: 53, arA: -9, arT: -12, foF: 10, haF: 4, clU: 5 }],
    [1.00, { spF: 23, chF: 17, nkF: 14, hdF: 11, clU: 8 }], [1.45, { spF: 20, chF: 13, nkF: 4, hdF: 2, clU: 5 }], [1.85, { nkF: -10, hdF: -14 }], [2.10, { nkF: -8, hdF: -10 }], [2.65, { ...STAND, z: 0, pitch: 0, nkF: 0, clU: 0 }],
  ], { base: STAND, plant: [[0, 0.22, 2.65], [1, 0.34, 2.65]] }),
  // two hands into another man's chest, and what that does to him. The simulation calls it a push, like the trick with the outside of the boot: see `acted`
  clip('shove', [
    [0, { ...STAND, chF: -4, hdF: -6 }], [0.20, { arF: 60, arA: 20, arT: -10, foF: 116, haF: -50, spF: -6, chF: -6, pitch: -4, thFL: 22, shFL: 28 }], [0.31, { arF: 80, arA: 6, foF: 14, haF: -70, spF: 12, chF: 8, pitch: 12, thFL: 34, shFL: 34, thFR: -16, shFR: 14, ftFR: 22 }], [0.50, { arF: 78, foF: 20 }],
    [0.85, { ...STAND, thFL: 18, shFL: 22, arF: 30, arA: 34, foF: 50, haF: -20, spF: 5, chF: 4, nkF: 6, hdF: -8 }], [1.7, { arA: 40, foF: 40 }],
  ], { base: STAND, up: 2 }),
  clip('shoved', [
    [0, { ...STAND }], [0.12, { pitch: -14, chF: -10, spF: 6, nkF: 14, hdF: 8, arF: 46, arA: 34, foF: 40, thFL: 30, shFL: 44 }], [0.34, { pitch: -8, arF: 10, arA: 62, foF: 34, thFL: -10, shFL: 24, thFR: 34, shFR: 52 }], [0.58, { pitch: 4, thFR: -8, shFR: 26, thFL: 20, shFL: 32, arA: 50, chF: 4, nkF: 0 }],
    [0.95, { ...STAND, arF: 44, arA: 46, foF: 40, haF: -30, foT: -60, spF: -4, hdF: -8 }], [1.8, { arF: 52, arA: 40, foF: 52 }],
  ], { base: STAND }),
  // both hands on the cup, up it goes, and again
  clip('lift', [
    [0, { ...STAND, arF: 60, arA: -8, foF: 70, thF: 30, shF: 52, ftF: -22, pitch: 8, hdF: 6 }], [0.55, { arF: 60, foF: 72 }], [0.85, { arF: 162, arA: -11, foF: 26, thF: 0, shF: 6, ftF: 0, pitch: -3, chF: -8, hdF: -20 }], [1.35, { arF: 162, foF: 20 }],
    [1.55, { arF: 146, foF: 44, thF: 16, shF: 26, ftF: -10 }], [1.75, { arF: 163, foF: 18, thF: 0, shF: 6, ftF: 0 }], [2.1, { arF: 146, foF: 44, thF: 16, shF: 26, ftF: -10 }], [2.3, { arF: 163, foF: 18, thF: 0, shF: 6, ftF: 0 }], [6, { arF: 160, foF: 22 }],
  ], { base: STAND }),
  // ---------------------------------------------------------------- hands of people who wait, call and complain (upper body, the legs do what they like)
  clip('g_hips', [[0, { ...STAND }], [0.45, { arF: -8, arA: 40, arT: -60, foF: 84, haF: 20, spF: 5, chF: 4 }], [2.4, { chF: 7, hdF: 4 }], [3.6, { chF: 3 }], [4.0, { ...STAND }]], { base: STAND, up: 1 }),
  clip('g_hip', [[0, { ...STAND }], [0.5, { arFR: -8, arAR: 44, arTR: -60, foFR: 82, haFR: 18, arFL: 1, foFL: 16, spF: 7, chF: 6, chS: -3, nkF: 13, hdF: 10 }], [1.4, { nkF: 17, hdF: 14, hdT: 7 }], [2.1, { nkF: 12, hdF: 9, hdT: -8 }], [2.9, { ...STAND, chS: 0, nkF: 0, hdT: 0 }]], { base: STAND, up: 1 }),      // one hand on his hip, the other one hangs, his head as well
  clip('g_face', [[0, { ...STAND }], [0.42, { arFR: 78, arAR: 12, arTR: -45, foFR: 90, foTR: 80, haFR: 18, nkF: 10, hdF: 6 }], [0.80, { arFR: 76, foFR: 91, hdF: 8 }], [1.12, { arFR: 65, foFR: 96, nkF: 12 }], [1.65, { ...STAND, foT: 0, nkF: 0 }]], { base: STAND, up: 1 }),      // his palm in front of his eyes, and down past his mouth. It faces him, thumb up, and stays a hand's breadth off: his mood and what he looks at bow his head a good deal further than this
  clip('g_call', [[0, { ...STAND }], [0.22, { arFR: 140, arAR: 24, foFR: 34, haFR: -14, chF: -4 }], [0.42, { arFR: 164, foFR: 10 }], [0.62, { arFR: 146, foFR: 30 }], [0.82, { arFR: 166, foFR: 8 }], [1.02, { arFR: 148, foFR: 28 }], [1.4, { ...STAND }]], { base: STAND, up: 1 }),
  clip('g_open', [[0, { ...STAND }], [0.25, { arF: 34, arA: 34, foF: 46, haF: -26, foT: -50 }], [0.7, { arF: 40, arA: 40, foF: 36 }], [1.2, { ...STAND, foT: 0 }]], { base: STAND, up: 1 }),
  clip('g_point', [[0, { ...STAND }], [0.24, { arFR: 82, arAR: 26, foFR: 6, haFR: 0, chT: 8 }], [0.9, { arFR: 86, arAR: 32 }], [1.25, { ...STAND, chT: 0 }]], { base: STAND, up: 1 }),
  clip('g_shout', [[0, { ...STAND }], [0.3, { arF: 83, arA: 30, arT: -30, foF: 132, haF: 0, chF: -4, hdF: -6 }], [1.0, { chF: 2 }], [1.4, { ...STAND, arT: 6 }]], { base: STAND, up: 1 }),
  clip('g_clap', [[0, { ...STAND }], [0.25, { arF: 27, arA: 26, arT: -20, foF: 96, foT: 0, haF: 0 }], [0.38, { arA: 7, arT: -30 }], [0.52, { arA: 24, arT: -20 }], [0.66, { arA: 7, arT: -30 }], [0.80, { arA: 24, arT: -20 }], [0.94, { arA: 7, arT: -30 }], [1.3, { ...STAND, foT: 0 }]], { base: STAND, up: 1 }),
  clip('g_wipe', [[0, { ...STAND }], [0.4, { arFR: 107, arAR: 15, arTR: -57, foFR: 87, foTR: 80, haFR: 4, nkF: 12, hdF: 10 }], [0.7, { arFR: 103, arAR: 20, foFR: 92, hdS: 8 }], [1.0, { arFR: 114, arAR: 38, foFR: 96, hdS: -6 }], [1.4, { ...STAND, arT: 6, foT: 0, nkF: 0, hdS: 0 }]], { base: STAND, up: 1 }),
  clip('g_protest', [[0, { ...STAND }], [0.2, { arF: 42, arA: 46, foF: 40, haF: -30, foT: -60, spF: -4, hdF: -8 }], [0.5, { arF: 60, arA: 36, foF: 56, spF: 6 }], [0.75, { arF: 40, arA: 52, foF: 34, spF: -4 }], [1.1, { arF: 58, arA: 38, foF: 56 }], [1.7, { ...STAND, foT: 0 }]], { base: STAND, up: 1 }),
  clip('g_head', [[0, { ...STAND }], [0.36, { arF: 102, arA: 28, arT: -12, foF: 114, foT: 18, haF: -12, chF: 5, nkF: 8, hdF: 6, clU: 10 }], [1.05, { arF: 98, spF: 4, chF: 7, nkF: 13, hdF: 10 }], [1.65, { ...STAND, arT: 6, foT: 0, clU: 0, nkF: 0 }]], { base: STAND, up: 1 }),      // so close: both hands to his head while his legs go on with the match
  // ---------------------------------------------------------------- before and after the match (parade.ts): hands for the stand, the legs walk or stand underneath
  // Nobody has two equal arms: one leads and goes higher, the other one follows. Before a hand goes up his chest gives a little and that shoulder goes back. The crest is on the left of the shirt, so only the right hand goes there
  clip('p_clap', [ // the left hand lies open, the right one beats on it
    [0, { ...REST, ...OPEN }], [0.19, { arFL: 22, arAL: 0, arTL: -30, foFL: 91, arFR: 19, arAR: 0, arTR: -32, foFR: 94 }], [0.25, { arAL: 1, arAR: 2 }], [0.46, { ...OPEN }],
  ], { loop: true, base: STAND, up: 1 }),
  clip('p_low', [ // tired, in front of the belly
    [0, { ...REST, ...LOW }], [0.24, { arFL: 14, arAL: 2, arTL: -29, arFR: 11, arAR: -3, arTR: -30, foFR: 79 }], [0.34, { arAR: -2 }], [0.68, { ...LOW }],
  ], { loop: true, base: STAND, up: 1 }),
  clip('p_up', [ // from the chest to the first clap over the head
    [0, { ...REST, arF: 18, arA: 14, arT: -16, foF: 78, chF: 3 }], [0.16, { arFR: 26, foFR: 96, arFL: 16, chF: 6, spF: 5, hdF: 2, clF: 4 }], [0.42, { arFR: 118, arAR: 30, arTR: -8, foFR: 58, arFL: 56, arAL: 22, foFL: 88, chF: -3, spF: 3, hdF: -6, clF: 0, clUR: 9, spS: 3 }],
    [0.62, { arFR: 146, arAR: 27, foFR: 28, arFL: 112, arAL: 25, foFL: 58, clUL: 4 }], [0.84, { ...HIGH }],
  ], { base: STAND, up: 1 }),
  clip('p_over', [
    [0, { ...REST, ...HIGH }], [0.36, { arAR: 23, arAL: 21, spS: 0 }], [0.52, { arFL: 133, arAL: -8, arTL: -1, foFL: 44, arFR: 139, arAR: -9, arTR: -1, foFR: 34, clUL: 8, clUR: 11 }], [0.60, { arAL: -7, arAR: -8 }], [0.80, { arFR: 146, arAR: 17, foFR: 27, arAL: 6, clUR: 9 }], [1.0, { ...HIGH }],
  ], { loop: true, base: STAND, up: 1 }),
  clip('p_wave', [
    [0, { ...REST }], [0.16, { arFR: -8, arAR: 16, foFR: 38, chT: -5, clFR: -3, chF: 5 }], [0.46, { arFR: 116, arAR: 34, arTR: -6, foFR: 68, foTR: -34, haFR: -10, chT: 4, clFR: 4, clUR: 8, chF: -4, hdF: -6, spS: 3, arFL: -3, foFL: 34 }],
    [0.68, { arFR: 140, arAR: 40, arTR: -11, foFR: 31, foTR: -41, haFR: -2 }], [0.92, { arFR: 136, arAR: 27, foFR: 46, haFR: 5 }], [1.16, { arFR: 139, arAR: 39, foFR: 32, haFR: -4 }], [1.40, { arFR: 133, arAR: 28, foFR: 45, haFR: 4 }], [1.70, { arFR: 78, arAR: 25, foFR: 62, chT: 1, clUR: 3, spS: 1 }], [2.15, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_hail', [ // an open hand beside his head, no more than that
    [0, { ...REST }], [0.15, { arFR: -6, foFR: 44, chT: -4, chF: 5 }], [0.48, { arFR: 66, arAR: 40, arTR: 4, foFR: 102, foTR: -32, haFR: -13, clUR: 4, chT: 3, chF: 0, hdF: -5, hdS: 3 }], [0.66, { arFR: 73, arAR: 45, foFR: 91, haFR: -5 }], [1.0, { arFR: 70, arAR: 43, foFR: 96, haFR: -9 }], [1.24, { arFR: 46, arAR: 30, foFR: 86, clUR: 2 }], [1.7, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_badge', [
    [0, { ...REST }], [0.13, { arFR: 2, arAR: 20, foFR: 48, chT: -4 }], [0.36, { arFR: 44, arAR: 24, arTR: -62, foFR: 114, haFR: 20, chF: -4, hdF: -4, chT: 3 }], [0.52, { arFR: 37, arAR: 14, foFR: 129 }], [0.70, { arFR: 45, arAR: 25, foFR: 112 }], [0.86, { arFR: 37, arAR: 14, foFR: 129 }], [1.12, { arFR: 38 }], [1.55, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_crest', [ // the flat hand lies on it for a moment
    [0, { ...REST }], [0.14, { arFR: 8, arAR: 22, foFR: 52, chT: -4 }], [0.46, { arFR: 42, arAR: 12, arTR: -60, foFR: 110, foTR: 13, haFR: 0, chT: 3, chF: -2 }], [0.62, { arFR: 34, arAR: 3, arTR: -67, foFR: 120, foTR: 15, haFR: 5 }], [1.0, { nkF: 5, hdF: 5 }], [1.35, { arFR: 33, nkF: 2, hdF: -2 }], [1.58, { arFR: 40, arAR: 18, arTR: -40, foFR: 96, nkF: 0 }], [2.05, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_cuff', [ // right hand on the left wrist: he pulls the strap of his glove, or the tape, tight and tries the hand
    [0, { ...REST }], [0.22, { arFL: 15, arAL: 11, arTL: -18, foFL: 54, arFR: 14, arTR: -20, foFR: 46, nkF: 3 }], [0.46, { ...GRIP }], [0.70, { ...TUG }], [0.92, { ...GRIP }], [1.16, { ...TUG, foTL: -12 }], [1.36, { ...GRIP }],
    [1.62, { arFR: 16, arAR: 13, arTR: -24, foFR: 60, foTR: 0, haFL: -26, haSL: 0, nkF: 2 }], [1.80, { haFL: 12, foTL: -34, hdF: -1 }], [2.2, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_loose', [ // shoulders up and down, then he shakes his arms out
    [0, { ...REST }], [0.28, { clU: 11, clF: -4, chF: -2, arF: -3, foF: 18, hdS: 5 }], [0.56, { clU: 0, clF: 2, hdS: -5, arAR: 17, foFR: 30, foTR: -20, foFL: 13, foTL: 26 }], [0.70, { foFR: 15, foTR: 26, foFL: 26, foTL: -14 }], [0.84, { foFR: 31, foTR: -20, foFL: 13, foTL: 26 }], [0.98, { foFR: 16, foTR: 24, foFL: 25, foTL: -12, hdS: 2 }], [1.12, { foFR: 28, foTR: -14, foFL: 15, foTL: 20 }], [1.6, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_fist', [
    [0, { ...REST }], [0.16, { arFR: -12, arAR: 18, foFR: 62, fiR: 80, chT: -6, clFR: -3, chF: 5 }], [0.44, { arFR: 104, arAR: 28, arTR: 8, foFR: 92, foTR: 12, haFR: 0, fiR: FIST, clUR: 8, clFR: 3, chT: 4, chF: -5, hdF: -7, spS: 3, arFL: -8, arAL: 17, foFL: 58 }],
    [0.62, { arFR: 118, foFR: 68 }], [0.80, { arFR: 98, foFR: 100 }], [0.98, { arFR: 120, foFR: 66 }], [1.18, { arFR: 100, foFR: 98 }], [1.36, { arFR: 112, foFR: 78 }], [1.9, { ...REST, fi: 0 }],
  ], { base: STAND, up: 1 }),
  clip('p_both', [ // open arms for all of them
    [0, { ...REST }], [0.16, { spF: 6, chF: 6, hdF: 2, arFR: -9, arFL: -4, foF: 36, clF: 4 }], [0.44, { arFR: 92, arAR: 32, arTR: 0, foFR: 60, foTR: -14, haF: 0, arFL: 36, arAL: 24, foFL: 66, spF: 3, chF: -2, hdF: -6, clF: 0, clUR: 6 }], [0.66, { arFR: 122, arAR: 33, foFR: 36, arFL: 94, arAL: 33, arTL: 0, foFL: 54, foTL: -10, chF: -7, hdF: -9, clUL: 3 }],
    [0.88, { arFL: 112, arAL: 35, foFL: 45 }], [1.20, { arFR: 115, foFR: 44, arFL: 115, foFL: 40, hdS: 3 }], [1.52, { arFR: 124, foFR: 33, arFL: 106, foFL: 50, hdS: -2 }], [1.90, { arFR: 86, arAR: 27, foFR: 64, arFL: 38, arAL: 20, foFL: 56, chF: -1, clUR: 2, clUL: 0 }], [2.4, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_sorry', [ // a low hand and a bowed head: we have lost, and they came all this way
    [0, { ...REST }], [0.55, { arFR: 26, arAR: 18, arTR: 6, foFR: 108, foTR: -40, haFR: -20, spF: 6, chF: 5, nkF: 5, hdF: 3 }], [0.80, { arFR: 29, foFR: 113, haFR: -28 }], [1.25, { arFR: 27, foFR: 110, nkF: 7 }], [1.9, { ...REST }],
  ], { base: STAND, up: 1 }),
  clip('p_shake', [[0, { ...STAND, arFR: 30, arAR: 8, arTR: -6, foFR: 58, foTR: 0, haFR: 0, spF: 5, chF: 4, hdF: -4 }]], { base: STAND, up: 1 }),
  clip('p_carry', [[0, { ...STAND, arFR: -19, arAR: 25, arTR: 9, foFR: 97, foTR: -7, haFR: 52, chF: 1 }]], { base: STAND, up: 1 }),
  // ---------------------------------------------------------------- officials: the signals of the book, legs keep moving underneath
  clip('ref_whistle', [[0, { ...STAND }], [0.14, { arFR: 92, arAR: 20, arTR: -50, foFR: 118, hdF: -4 }], [0.9, { arFR: 92 }], [1.3, { ...STAND, arT: 6 }]], { base: STAND, up: 1 }),
  clip('ref_direct', [[0, { ...STAND }], [0.12, { arFR: 92, arAR: 20, arTR: -50, foFR: 118 }], [0.45, { arFR: 92, arFL: 30 }], [0.62, { arFL: 92, arAL: 12, foFL: 2, haFL: 0, chT: -6 }], [1.4, { arFL: 92 }], [1.7, { ...STAND, arT: 6, chT: 0 }]], { base: STAND, up: 1 }),
  // an arm that points straight up takes its shoulder and collar bone along, and its palm looks forward: in this one and in the raised flag, as with the card
  clip('ref_indirect', [[0, { ...STAND }], [0.3, { arFR: 174, arAR: 22, arTR: -60, foFR: 2, haFR: 0, clUR: 18 }], [6, { arFR: 174 }]], { base: STAND, up: 1 }),
  clip('ref_advantage', [[0, { ...STAND }], [0.18, { arF: 30, arA: 20, foF: 30 }], [0.4, { arF: 78, arA: 12, foF: 6, haF: 0 }], [1.2, { arF: 84 }], [1.6, { ...STAND }]], { base: STAND, up: 1 }),
  clip('ref_playon', [[0, { ...STAND }], [0.2, { arF: 46, arA: 14, foF: 40 }], [0.4, { arF: 34, arA: 62, foF: 14, haF: 0 }], [0.7, { arF: 46, arA: 14, foF: 30 }], [0.92, { arF: 34, arA: 62, foF: 14 }], [1.4, { ...STAND }]], { base: STAND, up: 1 }),
  clip('ref_penalty', [[0, { ...STAND }], [0.1, { arFR: 92, arAR: 20, arTR: -50, foFR: 118 }], [0.5, { arFL: 58, arAL: 4, foFL: 2, haFL: 0, spF: 6 }], [1.6, { arFL: 56 }], [2, { ...STAND, arT: 6 }]], { base: STAND, up: 1 }),
  clip('ref_corner', [[0, { ...STAND }], [0.35, { arFL: 104, arAL: 6, foFL: 2, haFL: 0 }], [1.3, { arFL: 104 }], [1.6, { ...STAND }]], { base: STAND, up: 1 }),
  clip('ref_drop', [[0, { ...STAND, arFR: 74, arAR: 4, foFR: 6, haFR: 0, spF: 10, thF: 14, shF: 22, ftF: -8 }], [0.92, { arFR: 74, foFR: 6 }], [1.0, { arFR: 84, foFR: 0 }], [1.35, { ...STAND, arT: 6 }]], { base: STAND, up: 1 }),
  // the hand that counts is held up to the man with the ball, a little forwards and outwards, not straight over his own shoulder: there the front of the shoulder was folded onto its armpit
  clip('ref_count', [[0, { ...STAND }], [0.25, { arFL: 150, arAL: 32, arTL: -45, foFL: 10, haFL: -20, clUL: 18 }], [1, { arFL: 154 }], [1.15, { arFL: 134, foFL: 34, clUL: 12 }], [1.3, { arFL: 152, foFL: 10, clUL: 18 }]], { base: STAND, up: 1 }),
  clip('ref_card', [ // out of the pocket on his breast, up beside his face and not in front of it, a little too far, and there it stays: shoulder and collar bone go up with the arm, his palm looks at the man he means. Then back into the pocket. When the card is to be seen: card.ts
    [0, { ...STAND }], [0.28, { arFR: 32, arAR: 14, arTR: -75, foFR: 112, haFR: 8 }], [0.42, { arFR: 34, foFR: 108 }],
    [0.62, { arFR: 104, arAR: 30, arTR: -38, foFR: 84, foTR: -4, haFR: -6, haSR: 6, clUR: 10, chF: -2 }],
    [0.86, { arFR: 169, arAR: 28, arTR: -68, foFR: 9, foTR: -10, haFR: -21, haSR: 13, clUR: 25, chF: -8, hdF: -2 }],
    [1.06, { arFR: 163, arTR: -70, foFR: 15, haFR: -15, haSR: 12, clUR: 22, chF: -6, hdF: -4 }], [1.5, { arFR: 165, foFR: 13 }], [2.14, { arFR: 163, foFR: 15 }],
    [2.4, { arFR: 100, arAR: 29, arTR: -40, foFR: 84, foTR: -4, haFR: -4, haSR: 4, clUR: 8, chF: 0 }], [2.62, { arFR: 33, arAR: 14, arTR: -74, foFR: 110, foTR: 0, haFR: 8, haSR: 0, clUR: 0, chF: 3, hdF: -3 }], [2.72, { arFR: 32 }],
    [3.05, { ...STAND }],
  ], { base: STAND, up: 1 }),
  // his forearm turns the hand back as far as the upper arm turns out: the cloth is seen from its broad side
  clip('flag_offside', [[0, { ...STAND }], [0.22, { arFR: 173, arAR: 22, arTR: -50, foFR: 2, foTR: 56, haFR: 0, clUR: 18 }], [1.2, { arFR: 173 }], [1.45, { arFR: 92, arAR: 4, arTR: 6, foTR: 0, clUR: 0 }], [1.9, { arFR: 92 }]], { base: STAND, up: 1 }),
  clip('flag_throw', [[0, { ...STAND }], [0.25, { arFR: 20, arAR: 128, foFR: 2, haFR: 0 }], [1.6, { arAR: 130 }], [1.9, { ...STAND }]], { base: STAND, up: 1 }),
  clip('flag_corner', [[0, { ...STAND }], [0.25, { arFR: 30, arAR: 46, foFR: 2, haFR: 0 }], [1.6, { arAR: 46 }], [1.9, { ...STAND }]], { base: STAND, up: 1 }),
  clip('flag_goalkick', [[0, { ...STAND }], [0.25, { arFR: 90, arAR: 4, foFR: 2, haFR: 0 }], [1.6, { arFR: 90 }], [1.9, { ...STAND }]], { base: STAND, up: 1 }),

  // ---------------------------------------------------------------- crowd (rendered into the spectator atlas)
  clip('cJump', [
    [0, { ...STAND, thF: 34, shF: 60, ftF: -26, arF: 130, arA: 34, foF: 50, hdF: -10 }],
    [0.25, { thF: 0, shF: 8, ftF: 30, arF: 168, arA: 26, foF: 16, chF: -10, lift: 0.16 }],
    [0.5, { thF: 34, shF: 60, ftF: -26, arF: 130, arA: 34, foF: 50, chF: 3, lift: 0 }],
  ], { loop: true, base: STAND }),
  clip('cClap', [
    [0, { ...STAND, arF: 44, arA: 26, arT: -20, foF: 98, foT: 0, haF: 0 }], [0.2, { arA: 7, arT: -30 }], [0.4, { arA: 26, arT: -20 }],
  ], { loop: true, base: STAND }),
  clip('cScarf', [
    [0, { ...STAND, arF: 150, arA: 50, foF: 24, roll: 7, hdF: -8 }], [0.5, { roll: -7 }], [1.0, { roll: 7 }],
  ], { loop: true, base: STAND }),
  clip('cSit', [
    [0, { thF: 86, shF: 84, ftF: -2, thA: 10, arF: 34, arA: 14, foF: 62, haF: 20, spF: 6, chF: 8 }], [0.8, { spF: 9, hdT: 8 }], [1.6, { spF: 6, hdT: 0 }],
  ], { loop: true }),
];

/** the walk of the teams before the match: m/s, seconds of a double step, and at which point of it a gesture of the right hand begins. That arm is on its way back then and goes up as it swings forward. The left one is there half a double step later */
export const WALKING = { v: 1.42, cycle: (stride(1.42) * BIG) / 1.42, from: 0.36 };
/** a gesture of the right hand for somebody who walks: his left arm and his trunk go on swinging with his legs, as long as he begins it in step */
function walking(g: Clip): Clip {
  const n = Math.ceil(g.dur / 0.05), t = Array.from({ length: n + 1 }, (_, i) => (i / n) * g.dur), rest = toPose(REST), w = newPose();
  const k = t.map((at) => { const p = sampleClip(g, at, newPose()); locomotion(w, WALKING.from + at / WALKING.cycle, WALKING.v, 0); for (const q in CH) if (!q.endsWith('R')) p[CH[q]] = q.endsWith('L') ? w[CH[q]] : p[CH[q]] + w[CH[q]] - rest[CH[q]]; return p; });
  return { ...g, name: g.name + '_go', t, k };
}
RAW.push(...RAW.filter((r) => /^p_(wave|hail|badge|crest)$/.test(r.name)).map(walking));

export const CLIPS: Record<string, Clip> = {};
for (const r of RAW) {
  CLIPS[r.name] = r;
  CLIPS[r.name + '_M'] = { ...r, name: r.name + '_M', k: r.k.map((p) => mirrorPose(p, newPose())), plant: r.plant?.map(([f, a, b, h, w]) => [1 - f, a, b, h, w] as Plant), press: r.press?.map(([h, a, b]) => [1 - h, a, b] as Press) };
}
/** a fall ends in one of two ways, and everybody has his own: `who` = his number */
export const fallen = (name: string, who: number): Clip | undefined => ((who >> 1) % 2 && CLIPS[name.replace(/(_M)?$/, '2$1')]) || CLIPS[name];
/** The clip of an emote. For the simulation, for replays and records a push is a push; with nothing at his feet it is two hands in another man's chest and not the trick */
export const acted = (name: string) => name.replace(/^push/, 'shove');
/** How far into a fall he is `t` s after he has lost his feet, when he can run again after `lock` s. He goes down as it is drawn. With more time than that he lies longer, he never gets up in slow motion; with less he hurries with all of it */
export function getsUp(c: Clip, t: number, lock: number): number {
  if (t < 0.5) return t; const from = c.rises ?? c.dur, k = Math.min(1, Math.max(0.3, lock - 0.5) / (c.dur - 0.5)), left = Math.max(0.3, lock - 0.5) + 0.5 - t, up = (c.dur - from) * k; return left < up ? c.dur - left / k : 0.5 + ((t - 0.5) * (from - 0.5)) / (Math.max(0.3, lock - 0.5) - up);
}
