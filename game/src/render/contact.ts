// Two men meet. The match only says that it has happened and how hard; what it was, and which boot or body the turf feels it under, is read here once for the ear, the grass and the lens, so that all of them tell the same.
// It only looks at the match: nothing in here changes it, and nobody asks its dice
import { clamp01, hypot, lerp, smooth } from '../core/math.ts';
import type { Ev, Phase, Pl } from '../game/types.ts';

/** nudge = a boot that wants the ball only brushes him, shoulder = both stay on their feet, crash = one of them is floored or they have met at full tilt, legs = his are taken away, body = in the air, or two hands in his chest after the whistle */
export type Meet = 'nudge' | 'shoulder' | 'crash' | 'legs' | 'body';
/** what it was, how hard for one of its kind, 0..1, who gives way and who has moved him, and the way he goes, a unit vector */
export interface Contact { meet: Meet; k: number; out: Pl; by: Pl; x: number; z: number }
/** how much the lens shakes for the softest and the hardest of them, and from which k on somebody groans */
export const FEEL: Readonly<Record<Meet, { shake: readonly [soft: number, hard: number]; groans: number }>> = {
  nudge: { shake: [0, 0.03], groans: 2 }, shoulder: { shake: [0.05, 0.18], groans: 0.5 }, crash: { shake: [0.26, 0.42], groans: 0 }, legs: { shake: [0.1, 0.4], groans: 0.6 }, body: { shake: [0.06, 0.28], groans: 0.5 },
};

/** a clip that ends on the grass. Whoever staggers or trips has not fallen */
const FALLS = /^(fall|tumble)/;
/** s after which the body is down in it, as it is drawn in clips.ts: hip and shoulder, seat, shoulder, chest */
export const impact = (clip: string) => (clip.startsWith('fallside') ? 0.4 : clip.startsWith('fallback') ? 0.28 : clip.startsWith('tumble') ? 0.31 : 0.35);
/** how much of the last blow he still feels */
const felt = (p: Pl) => hypot(p.rub.jx, p.rub.jz);

/** right after the step in which it has happened */
export function meeting(e: Extract<Ev, { e: 'tackle' | 'clash' }>): Contact {
  const { p, on, s } = e, down = (q: Pl) => q.state === 'down', fell = down(on) && FALLS.test(on.clip), foot = e.e === 'tackle' && (p.state === 'slide' || p.clip.startsWith('poke')); let meet: Meet, k: number, out = on, by = p;
  if (e.e === 'clash') { if ([p, on].some((q) => q.state === 'kick' || q.state === 'emote')) { meet = 'body'; k = s * 1.2 - 0.05; } else { meet = 'crash'; k = 0.35 + (s - 0.3) * 2 + (fell ? 0.2 : 0); } }
  else if (p.state === 'slide' || (foot && down(on) && on.blow?.low)) { meet = 'legs'; k = e.hard ? 0.7 + s * 0.3 : 0.15 + s; }
  else if (foot && !down(on)) { meet = 'nudge'; k = smooth(0.18, 0.42, s); }
  else if (e.hard || fell) { meet = 'crash'; k = 0.45 + (s - 0.32) * 1.1; }
  else { if (!foot && felt(p) > felt(on)) { out = p; by = on; } /* it was like running into a wall */ meet = 'shoulder'; k = Math.max((s - 0.16) / 0.62, 0.45 * felt(out)); }
  // a boot pushes the way it goes, a body the way from one to the other
  const v = hypot(p.vx, p.vz), swept = foot && v > 1, x = swept ? p.vx : out.x - by.x, z = swept ? p.vz : out.z - by.z, l = hypot(x, z) || 1; return { meet, k: clamp01(k), out, by, x: x / l, z: z / l };
}

/** the men as they are drawn: is boot i (0 = his left, 1 = his right) of man `id` planted, and where are it and his hips. The point may be the same object every time */
export interface Drawn { planted(id: number, i: number): boolean; boot(id: number, i: number): { x: number; y: number; z: number }; hips(id: number): { x: number; z: number } }
/** what the turf feels in this picture: a boot that slips along (dx, dz), worth a mark or not, or a man who hits it at (vx, vz) m/s */
export type Tell = { what: 'slip'; p: Pl; x: number; z: number; dx: number; dz: number; k: number; marks: boolean } | { what: 'lands'; p: Pl; x: number; z: number; vx: number; vz: number; k: number };
interface Load { p: Pl; /** -1 = whichever he stands on */ foot: number; dx: number; dz: number; k: number; marks: boolean; from: number; till: number }

/** m: an ankle that low belongs to a boot on the grass, and one that high still to a planted boot whose heel comes up. A boot that is to be planted but is drawn above that is not there yet */
const LOW = 0.17, HEEL = 0.24;
/** Two who lean on each other: how much of it there has to be, how near the ball, m, and how long one of them says nothing more after a step or a blow, s. Closer than that nobody could tell it from the next step */
const LEAN = { LEAST: 0.45, BALL: 2.6, AGAIN: 1, AFTER: 1 };
/** The match can tell one blow twice: a shoulder lands, and a step later the same man gives way under it. FOR = s of match time in which a second word about the same two is still the first blow, unless it is felt WORSE times as much.
 *  Match time, because the ear cannot know it (Room in audio.ts): a hard one holds the picture, and what comes a step later is heard a tenth of a second later */
const SAME = { FOR: 0.08, WORSE: 1.5 };

/** From the blow to the boot that takes it. Whoever is thrown is caught by the foot on that side, and it is not always down yet; the other one has pushed himself off the foot that is away from him. A man on his way down meets the grass a third of a second later */
export class Contacts {
  private loads: Load[] = []; /** match time at which each of them last hit the ground, which boots he stood on in the last picture, and until when his steps are only steps */ private fell: number[] = []; private stood: number[] = []; private quiet: number[] = [];
  /** who has just met, when, and how much of it was felt, on the one scale all kinds share: that of the lens */ private told: { out: Pl; by: Pl; at: number; jolt: number }[] = [];
  /** another match, or another time of it */
  clear() { this.loads.length = this.fell.length = this.stood.length = this.quiet.length = this.told.length = 0; }
  /** False = it is the blow these two have just been told of, whichever of them gives way now: nothing of it is heard, seen or felt again. Counted from the first word, so a scuffle that goes on is not swallowed */
  add({ meet, k, out, by, x, z }: Contact, now: number): boolean {
    this.told = this.told.filter((q) => now >= q.at && now - q.at < SAME.FOR); const jolt = lerp(...FEEL[meet].shake, k), was = this.told.find((q) => (q.out === out && q.by === by) || (q.out === by && q.by === out));
    if (was) { if (jolt <= was.jolt * SAME.WORSE) return false; was.at = now; was.jolt = jolt; } else this.told.push({ out, by, at: now, jolt });
    /** the foot of his that is on the side (x, z) lies on */
    const side = (p: Pl, x: number, z: number) => { const s = x * Math.cos(p.face) - z * Math.sin(p.face); return Math.abs(s) < 0.3 ? -1 : s > 0 ? 0 : 1; };
    const load = (p: Pl, foot: number, dx: number, dz: number, k: number, marks: boolean, wait: number) => { this.loads = this.loads.filter((q) => q.p !== p); this.loads.push({ p, foot, dx, dz, k: k * lerp(0.7, 1, smooth(1.5, 6.5, hypot(p.vx, p.vz))), marks, from: now, till: now + wait }); };
    for (const p of [out, by]) this.quiet[p.id] = now + LEAN.AFTER;
    if (meet === 'nudge') load(by, by.clip.endsWith('_M') ? 0 : 1, x, z, 0.06 + 0.12 * k, false, 0.2); // the leg he has put in
    else if (meet === 'legs') load(out, -1, x, z, 0.8 * k, k > 0.6, 0.12);
    else if (meet === 'body') { if (k > 0.3) load(out, -1, x, z, 0.5 * k, false, 0.6); } // when he comes down again
    else { const hard = meet === 'crash' ? lerp(0.6, 1, k) : lerp(0.16, 0.7, k); load(out, side(out, x, z), x, z, hard, meet === 'crash' || k > 0.5, 0.34); load(by, side(by, -x, -z), -x, -z, hard * 0.45, false, 0.2); }
    return true;
  }
  /** once per picture, after everybody has been drawn */
  step(S: { now: number; phase: Phase; ps: readonly Pl[]; ball: { x: number; z: number } }, D: Drawn): Tell[] {
    const tells: Tell[] = [], slip = (p: Pl, i: number, dx: number, dz: number, k: number, marks: boolean) => { const { x, z } = D.boot(p.id, i); tells.push({ what: 'slip', p, x, z, dx, dz, k, marks }); }, stands = (id: number, i: number) => D.planted(id, i) && D.boot(id, i).y < HEEL;
    this.loads = this.loads.filter((q) => {
      const { p } = q, on = (i: number) => stands(p.id, i) || (p.state !== 'move' /* only his run plants a boot for good, in a tackle or on the way down it just has to be there */ && D.boot(p.id, i).y < LOW), i = q.foot >= 0 ? q.foot : on(0) ? 0 : 1; if (on(i)) { slip(p, i, q.dx, q.dz, q.k, q.marks); return false; }
      return S.now >= q.from && S.now < q.till; // nobody stands on it in time: then there is nothing to slip
    });
    for (const p of S.ps) {
      const { id } = p, was = this.stood[id] ?? 3, now = (stands(id, 0) ? 1 : 0) | (stands(id, 1) ? 2 : 0); this.stood[id] = now;
      if (p.state === 'down') { // he falls: told once, when the body is there, and not at all if nobody has seen it
        const late = p.t - impact(p.clip), ago = S.now - (this.fell[id] ?? -9); if (!p.blow || !FALLS.test(p.clip) || late < 0 || late > 0.25 || (ago >= 0 && ago < 1)) continue;
        this.fell[id] = S.now; const { x, z } = D.hips(id); tells.push({ what: 'lands', p, x, z, vx: p.vx, vz: p.vz, k: clamp01(0.25 + (p.blow.s - 0.42) + 0.4 * smooth(2.5, 8, hypot(p.vx, p.vz))) }); continue;
      }
      // he leans on somebody or is leant on: with a new step, and only where it is about the ball. Whoever holds his ground digs in, whoever is moved off his line slips further
      const r = p.rub, fresh = now & ~was; if (!fresh || !r.foe || S.phase !== 'play' || p.state !== 'move' || S.now < (this.quiet[id] ?? 0) || hypot(p.x - S.ball.x, p.z - S.ball.z) > LEAN.BALL || hypot(p.vx, p.vz) < 1.5) continue;
      const strain = clamp01(r.press) * clamp01(Math.max(r.lean, r.dig, 0.8 * r.hold, -r.edge)); if (strain < LEAN.LEAST) continue; const gives = r.edge < -0.25;
      this.quiet[id] = S.now + LEAN.AGAIN; slip(p, fresh & 1 ? 0 : 1, -r.x, -r.z, gives ? 0.16 + 0.22 * strain : 0.06 + 0.12 * strain, false);
    }
    return tells;
  }
}
