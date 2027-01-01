import type { Sim } from '../game/sim.ts';
import type { Ev, Pl } from '../game/types.ts';
import { clamp, clamp01, hypot } from './math.ts';

export type Beat = 'shot' | 'bump' | 'foul' | 'post' | 'save' | 'goal' | 'against';
/** light and heavy motor, 0..1, and seconds */
export const BEATS: Readonly<Record<Beat, readonly [number, number, number]>> = {
  shot: [0.2, 0.6, 0.14], bump: [0.45, 0.25, 0.18], foul: [0.55, 0.3, 0.22], post: [0.5, 0.9, 0.22], save: [0.3, 0.6, 0.16], goal: [0.7, 1, 0.6], against: [0.25, 0.15, 0.25],
};
/** Who feels a moment of the match, and how hard (0..1): a strike and a shoulder the one whose man it is, a save his side, the post and a goal everybody. Asked right after the step it happened in.
 *  A header to a team-mate, a lost ball or a red card moves him on to another man in that very step: it is still felt by the one who played him when it began */
export function felt(e: Ev, S: Sim): [seat: number, beat: Beat, k: number][] {
  const him = (p: Pl, beat: Beat, k: number): [number, Beat, number][] => { const c = S.people.had(p) ?? S.who(p); return c ? [[c.seat, beat, k]] : []; }, all = (f: (team: number) => Beat | null) => (S.cfg.human ? S.people.all : []).flatMap((c): [number, Beat, number][] => { const b = f(c.team); return b ? [[c.seat, b, 1]] : []; });
  switch (e.e) {
    case 'kick': return e.kind === 'shot' || e.kind === 'volley' || e.kind === 'bicycle' || e.kind === 'header' ? him(e.p, 'shot', clamp(hypot(S.ball.vx, S.ball.vz) / 32, 0.25, 1)) : [];
    case 'clash': return [...him(e.p, 'bump', 0.4 + 0.6 * clamp01(e.s)), ...him(e.on, 'bump', 0.4 + 0.6 * clamp01(e.s))];
    case 'tackle': { const s = clamp01(e.s); return [...him(e.p, 'bump', e.hard ? 0.7 : 0.2 + 0.6 * s), ...him(e.on, 'bump', e.hard ? 1 : clamp(0.2 + 1.2 * s, 0.3, 0.9))]; }      // a boot that brushes him is hardly felt, a shoulder is, and one that floors him goes through the whole hand
    case 'foul': return [...him(e.on, 'foul', 1), ...him(e.by, 'foul', 0.6)];
    case 'post': return all(() => 'post');
    case 'save': return all((t) => (t === e.gk.team ? 'save' : null));
    case 'goal': return all((t) => (t === e.team ? 'goal' : 'against'));
  }
  return [];
}
/** Short beats in the hands of the people who have a pad that can do it. `on` = false switches it off */
export class Rumble {
  private pad: (seat: number) => Gamepad | null; private now: () => number; private busy = [{ till: 0, k: 0 }, { till: 0, k: 0 }]; private yes = true;
  constructor(pad: (seat: number) => Gamepad | null, now = () => performance.now()) { this.pad = pad; this.now = now; }
  get on() { return this.yes; } set on(v) { this.yes = v; if (!v) this.stop(); }
  hear(e: Ev, S: Sim) { if (this.yes) for (const [seat, beat, k] of felt(e, S)) this.play(seat, beat, k); }
  /** a lighter beat never cuts a harder one short: the pad knows only one at a time */
  play(seat: number, beat: Beat, k = 1) {
    const a = this.yes ? this.pad(seat)?.vibrationActuator : null, b = this.busy[seat], [weak, strong, sec] = BEATS[beat], t = this.now(), force = Math.max(weak, strong) * k; if (!a?.playEffect || !b || (t < b.till && force < b.k)) return;
    b.till = t + sec * 1000; b.k = force; a.playEffect('dual-rumble', { startDelay: 0, duration: sec * 1000, weakMagnitude: clamp01(weak * k), strongMagnitude: clamp01(strong * k) })?.catch?.(() => {});
  }
  /** pause, end: silence at once */
  stop() { this.busy.forEach((b, i) => { b.till = b.k = 0; this.pad(i)?.vibrationActuator?.reset?.()?.catch?.(() => {}); }); }
}
