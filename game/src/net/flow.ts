import { clamp } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Sim } from '../game/sim.ts';
import { STEP } from './frames.ts';

/*
 * What happens between two whistles of a match over the net. Alone at one computer the pictures decide when it goes on after a goal, a card or the break, and somebody may cut them short.
 * Here two machines have to agree without asking each other: everything takes a fixed number of steps, and what is shown meanwhile must never touch the match.
 */

/** Seconds of the match: from the line to the kick-off (the celebration and the longest replay, highlight.ts), the break, a card that is shown, the line of an offside. The pictures in app.ts keep to these */
export const FLOW = { GOAL: 7.6, BREAK: 9, CARD: 1.5, OFFSIDE: 2.3 } as const;
/** the dead ball goes on from here: what is left is the blink in which everybody finds his place */
const ON = 1.05;

export class Flow {
  /** steps the restart still has to wait */ private hold = 0;
  /** right before every step */
  before(S: Sim) {
    if (S.phase === 'goal') { if (S.phaseT >= FLOW.GOAL) S.afterGoal(S.lastGoal ? 0 : 1); } else if (S.phase === 'half') { if (S.phaseT >= FLOW.BREAK) S.nextHalf(); }
    if (S.phase !== 'dead') this.hold = 0; else if (this.hold) S.phaseT = --this.hold ? 0 : ON;
  }
  /** right after it, as long as its events are there */
  after(S: Sim) {
    for (const e of S.events) if (e.e === 'card') { const r = S.refs[0], p = e.p; Object.assign(r, { vx: 0, vz: 0, clip: 'ref_card', t: 0.12, face: Math.atan2(p.x - r.x, p.z - r.z) }); this.wait(FLOW.CARD); } else if (e.e === 'offside') this.wait(FLOW.OFFSIDE);
  }
  private wait(sec: number) { this.hold = Math.max(this.hold, Math.round(sec / STEP)); }
}
/** whole seconds until the break is over */
export const rest = (S: Sim) => Math.ceil(clamp(FLOW.BREAK - S.phaseT, 0, FLOW.BREAK));

/**
 * A second match that is exactly this one and shares nothing with it. The men of a goal celebrate, turn round and lie in the replay as long as each machine likes: that is done with the copy,
 * and the real match goes on underneath in its own steps.
 */
export function copy<T>(x: T): T {
  const met = new Map<object, object>(); const of = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v; const was = met.get(v); if (was) return was; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); met.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); met.set(v, c); for (const [k, w] of v) c.set(of(k), of(w)); return c; } if (v instanceof Set) { const c = new Set(); met.set(v, c); for (const w of v) c.add(of(w)); return c; }
    const c = Array.isArray(v) ? new Array(v.length) : Object.create(Object.getPrototypeOf(v)); met.set(v, c); for (const k of Object.keys(v)) c[k] = of((v as Record<string, unknown>)[k]); return c;
  }; return of(x) as T;
}
