import { clamp } from '../core/math.ts';
import type { Sim } from '../game/sim.ts';
import { BTNS, type Input, type Pl } from '../game/types.ts';

/*
 * What two machines tell each other about one match: what a person's hands do in one step, and a short word for the state of the whole match.
 *
 * The hands are eleven hex digits: the stick along x and z in steps of 1/127, sprint and the kind of device, then a bit for every button that is down,
 * was pressed, was let go. How long a button has been down is not sent, both machines count it in steps of the match.
 */
export const STEP = 1 / 60;
export const FRAME = 11;
export const hex = (n: number, width: number) => (n >>> 0).toString(16).padStart(width, '0');

/** What somebody does and has done since his last step was sent */
export interface Hands { mx: number; mz: number; flags: number; down: number; pressed: number; released: number }
export const newHands = (): Hands => ({ mx: 0, mz: 0, flags: 0, down: 0, pressed: 0, released: 0 });

/** The picture has read his keys. What was pressed or let go is kept until a step takes it along, however many pictures that takes */
export function latch(h: Hands, I: Input) {
  h.mx = I.mx; h.mz = I.mz; h.flags = +I.sprint | (+I.holdThrough << 1); h.down = 0;
  BTNS.forEach((k, n) => { const q = I[k], bit = 1 << n; if (q.down) h.down |= bit; if (q.pressed) h.pressed |= bit; if (q.released) h.released |= bit; });
}

/** -1..1 as 01..ff, the middle is 80, and left is as far from it as right */
const axis = (v: number) => { const n = Math.round(clamp(Math.abs(v) || 0, 0, 1) * 127); return hex(128 + (v < 0 ? -n : n), 2); };
export const encode = (h: Hands) => axis(h.mx) + axis(h.mz) + hex(h.flags, 1) + hex(h.down, 2) + hex(h.pressed, 2) + hex(h.released, 2);
export const IDLE = encode(newHands());
/** Hex digits that no `encode` has written: a stick further out than it goes, flags there are none of */
export const broken = (frame: string) => /^(00|..00|....[4-f])/.test(frame);

/** The way back, the same on both machines. `I` is what the step before was given: a button that stays down goes on counting */
export function decode(frame: string, I: Input) {
  const part = (at: number, n = 2) => parseInt(frame.slice(at, at + n), 16), flags = part(4, 1), down = part(5), pressed = part(7), released = part(9);
  I.mx = (part(0) - 128) / 127; I.mz = (part(2) - 128) / 127; I.sprint = !!(flags & 1); I.holdThrough = !!(flags & 2);
  BTNS.forEach((k, n) => {
    const q = I[k], bit = 1 << n, held = q.down; q.down = !!(down & bit); q.pressed = !!(pressed & bit); q.released = !!(released & bit);
    if (q.pressed || !held) q.t = 0; if (q.down) q.t += STEP;
  });
}

// ------------------------------------------------------------------ the match in one word
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
let sum = 0;
/** one word that differs always changes the sum */
const word = (w: number) => { sum = Math.imul(sum ^ w, 0x01000193); sum ^= sum >>> 15; };
/** to the last bit. NaN has many bit patterns, here it is always the same */
const nums = (...L: number[]) => { for (const v of L) { F64[0] = v; const nan = v !== v; word(nan ? 0 : U32[0]); word(nan ? 0x7ff80000 : U32[1]); } };
const text = (s: string) => { for (let i = 0; i < s.length; i++) word(s.charCodeAt(i)); word(-1); };
const id = (p: Pl | null | undefined) => (p ? p.id : -1);

/**
 * Eight hex digits for everything that decides how the match goes on: clock, score, dice, ball, men, what the two people are about to do, restart, penalty and shoot-out.
 * Left out is what is only looked at: referees, clips, events, statistics.
 */
export function digest(S: Sim): string {
  const { ball: b, set, so, pk } = S; sum = 0x811c9dc5;
  text(S.phase); text(S.next);
  nums(S.tick, S.rng.s, S.now, S.time, S.phaseT, S.period, S.count, +S.lastMinute, S.wet, S.aiHold, S.sinceKick, ...S.score, ...S.dir, ...S.meter, ...S.heat, ...S.chain);
  nums(b.x, b.y, b.z, b.vx, b.vy, b.vz, b.curl, b.lift, b.wob, b.hot, b.air, b.lastTeam, id(b.owner), id(b.last), id(b.target), id(b.shot?.by));
  for (const p of S.ps) {
    const k = p.kick, r = p.rub; text(p.state);
    nums(p.x, p.z, p.vx, p.vz, p.face, p.ph, p.wx, p.wz, +p.run, p.t, p.lock, p.cool, p.think, p.react, p.daze, p.juke, p.hurt, p.leap, p.trickCd, p.yellow, +p.off, p.leave, r.poise, r.press, r.grip, k ? k.power : -1, id(k?.target));
  }
  for (const c of S.people.all) { text(c.charging); nums(id(c.man), +c.auto, c.charge, c.fine, c.buf ? c.buf.power : -1); }
  if (set) { text(set.kind); nums(set.team, set.x, set.z, id(set.taker), +set.ready, +set.indirect, set.t); }
  if (pk) nums(id(pk.taker), id(pk.gk), pk.end, pk.look, pk.aim, pk.side ?? 2, pk.at, pk.t, +pk.gone, +pk.fine);
  if (so) { text(so.stage); text(so.how); nums(so.first, so.turn, so.end, so.t, so.won); for (const k of so.kicks) nums(k.length, ...k.map(Number)); }
  return hex(sum, 8);
}
