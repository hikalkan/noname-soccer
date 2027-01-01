import { clamp, hypot, lerp, smooth, type Rng } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import type { Ball, Pl } from './types.ts';

/*
 * A hard shot and a man of the other side who is in its way.
 * Seen from above he is a line with some flesh around it: his shoulders, his two feet on the run, or the leg he has thrown in front of it. Where the ball meets that
 * decides everything else. Straight into it, it comes back and has lost most of its pace; off the edge of him, a calf or the end of a boot, it only changes its way a little
 * and flies on. He is no wall: the way he moves goes into it, and no two shins are the same. It never leaves him faster than it came.
 */
/** metres. From the line to the middle of a ball that touches him: trunk, legs. So much further out it still brushes his shirt, his arm, a stocking. What comes in higher is a matter for his head */
const TRUNK = 0.25, LEGS = 0.22, BRUSH = 0.05, TOP = 1.45;
/** right after the kick only what really hits him counts, metres off all around */
const SUDDEN = 0.06;
/** half the width of his shoulders, half of what is between his feet, and how far they are apart on the run: metres for every m/s, and at most */
const WIDE = 0.16, STANCE = 0.1, STRIDE = 0.04, LONGEST = 0.26;
/** the lunge of the clip `block`, metres towards the leg he throws out and ahead of him: the other knee, and the boot when it is all the way out after so many seconds. The boot is thinner than a pair of legs.
 *  Seen from the front that leg slopes: so high is the thigh, over so much of the line, and from there it goes down to the boot */
const LUNGE = { KNEE: 0.3, BOOT: 0.68, AHEAD: 0.18, OUT: 0.2, THIN: 0.17, THIGH: 0.55, SLOPE: 0.7, ANKLE: 0.1 };
/** nobody is flat: how far the skin turns outwards from the middle of him to his edge */
const ROUND = 0.3;
/** what comes back of the pace that goes straight into bone and into flesh; what is left of the pace along him, when it only brushes him and when it goes right into him; and how fast it leaves him at least, all as shares */
const BONE = 0.36, FLESH = 0.25, SLIP = 0.78, GRIP = 0.68, LEAST = 0.16;
/** how much of his own pace the ball feels, no more than this share of what it came with is left, and off a shin it climbs no faster, m/s */
const CARRY = 0.7, KEEP = 0.88, LOOP = 9.5;
/** radians. How far the skin leans back where it is hit, so that the ball climbs: chest, a leg he stands on, a stretched leg it goes straight into, and one it only catches the top of. And how much one contact differs from the next, brushed and hit */
const LEAN = { CHEST: -0.04, SHIN: 0.12, UNDER: 0.05, OVER: 1.05 }, STRAY = [0.04, 0.11];
/** a shot that has turned by less than this, radians, is still the same shot */
export const TOUCHED = 0.2;

/** `t` = seconds until the ball touches him, below 0 it has done so already, and `out` = until it is out of him on the other side; (nx, nz) = level, from his skin to the ball; `square` = 1 straight into him .. 0 it only brushes him;
 *  `by` = metres its way leads beside the middle of him; `y` = how high it is there; `leg` = 1 his legs .. 0 his trunk; `lean` = see LEAN */
export interface Contact { t: number; out: number; nx: number; nz: number; square: number; by: number; y: number; leg: number; lean: number }

/** the line through him at the height `y`, both ends from the middle of him, metres. The second end is the boot of a lunge */
function outline(p: Pl, y: number) {
  const s = Math.sin(p.face), c = Math.cos(p.face), at = (left: number, ahead: number) => [c * left + s * ahead, -s * left + c * ahead];
  if (p.state === 'block') {
    const lead = p.clip.endsWith('_M') ? -1 : 1, leg = 1 - smooth(0.5, 0.85, y), stretch = leg * smooth(0, LUNGE.OUT, p.t);
    return { a: at(-lead * lerp(WIDE, LUNGE.KNEE, stretch), LUNGE.AHEAD * 0.5), b: at(lead * lerp(WIDE, LUNGE.BOOT, stretch), LUNGE.AHEAD), r: lerp(TRUNK, LUNGE.THIN, leg), leg, lunge: stretch };
  }
  const leg = 1 - smooth(0.6, 0.95, y), left = lerp(WIDE, STANCE, leg), ahead = leg * Math.min(LONGEST, STRIDE * hypot(p.vx, p.vz)) * Math.cos(p.ph * 2 * Math.PI);      // his left foot is in front when it lands
  return { a: at(-left, -ahead), b: at(left, ahead), r: lerp(TRUNK, LEGS, leg), leg, lunge: 0 };
}

/** Where the ball meets him on the way it flies now, or where it has met him; null when it goes past him. `sudden` = it has only just been struck, see SUDDEN */
export function contact(b: Ball, p: Pl, sudden = false): Contact | null {
  const x = b.x - p.x, z = b.z - p.z, vx = b.vx - p.vx, vz = b.vz - p.vz, v2 = vx * vx + vz * vz; if (v2 < 1) return null;
  const v = Math.sqrt(v2), y = Math.max(F.BALL, b.y - (b.vy * (x * vx + z * vz)) / v2) /* level with him */; if (y > TOP) return null;
  const { a, b: e, r: skin, leg, lunge } = outline(p, y), r = skin - (sudden ? SUDDEN : 0), lx = e[0] - a[0], lz = e[1] - a[1], l = hypot(lx, lz) || 1;
  /** how far along the line the ball is at the time T: 0 = its first end, 1 = the second */ const along = (T: number) => ((x + vx * T - a[0]) * lx + (z + vz * T - a[1]) * lz) / (l * l);
  let t = Infinity, out = -Infinity, miss = Infinity, pass = 0; const see = (T: number) => { t = Math.min(t, T); out = Math.max(out, T); };
  for (const [ex, ez] of [a, e]) { // round both ends of it
    const near = -((x - ex) * vx + (z - ez) * vz) / v2, side = Math.abs((x - ex) * vz - (z - ez) * vx) / v;
    if (side < r) { const half = Math.sqrt(r * r - side * side) / v; see(near - half); see(near + half); } if (side < miss) { miss = side; pass = near; }
  }
  const off = ((x - a[0]) * lz - (z - a[1]) * lx) / l, to = (vx * lz - vz * lx) / l;      // and the two flat sides
  if (Math.abs(to) > 0.1) for (const side of [-r, r]) { const T = (side - off) / to, k = along(T); if (k > 0 && k < 1) see(T); }
  if (t === Infinity) { if (miss > r + BRUSH) return null; t = out = pass; }
  const k = clamp(along(t), 0, 1), m = lerp(k, 0.5, ROUND), dx = x + vx * t - a[0] - lx * m, dz = z + vz * t - a[1] - lz * m, d = hypot(dx, dz) || 1;
  const above = y - lerp(LUNGE.ANKLE, LUNGE.THIGH, Math.min(1, (1 - k) / LUNGE.SLOPE)), over = clamp(Math.asin(clamp(above / LUNGE.THIN, -1, 1)), LEAN.UNDER, LEAN.OVER);
  return { t, out, nx: dx / d, nz: dz / d, square: clamp(-(dx * vx + dz * vz) / (d * v), 0, 1), by: Math.abs(x * vz - z * vx) / v, y, leg, lean: lerp(lerp(LEAN.CHEST, LEAN.SHIN, leg), over, lunge) };
}

/** how it leaves him, m/s */
export function deflect(b: Ball, p: Pl, c: Contact, R: Rng): [number, number, number] {
  const some = () => clamp(R.gauss(), -2, 2) * lerp(STRAY[0], STRAY[1], c.square), h = Math.atan2(c.nx, c.nz) + some(), tilt = c.lean + some(), up = c.y < 0.2 ? Math.max(0.02, tilt) : tilt;      // off the turf there is no way down
  const nx = Math.sin(h) * Math.cos(up), ny = Math.sin(up), nz = Math.cos(h) * Math.cos(up), came = hypot(b.vx, b.vy, b.vz);
  // as he feels it: what runs into him and what runs along him
  const mx = p.vx * CARRY, mz = p.vz * CARRY, vx = b.vx - mx, vz = b.vz - mz, into = -(vx * nx + b.vy * ny + vz * nz);
  const slip = lerp(SLIP, GRIP, c.square), off = Math.max(LEAST * came, into * lerp(FLESH, BONE, c.leg) * R.range(0.85, 1.15));
  const wx = (vx + nx * into) * slip + nx * off + mx, wy = Math.min(LOOP, (b.vy + ny * into) * slip + ny * off), wz = (vz + nz * into) * slip + nz * off + mz;
  const k = Math.min(1, (KEEP * came) / hypot(wx, wy, wz)); return [wx * k, wy * k, wz * k];
}
