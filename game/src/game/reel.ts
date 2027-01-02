import { hypot, smooth } from '../core/math.ts';
import { F } from './field.ts';
import { plan, Tape, weight, type Goal, type P3, type Strike, type Take } from './highlight.ts';
import { moment, stamp } from './ledger.ts';
import { worth } from './savecut.ts';
import { G, type Sim } from './sim.ts';
import type { Ev, KickKind, Pl, Save, SaveKind } from './types.ts';

/*
 * The match once more, at its end: its best moment, and a few others for whoever asks for them. Reel looks on while it is played and keeps the few moments that were worth it, each with a copy of what was recorded of it, because the recording itself forgets after some seconds.
 * Only what has really happened, and the same for both sides: a goal, a save, a ball cleared off the line, the woodwork, a near miss. If there was nothing good, there is nothing to be seen.
 * Nothing in here draws, listens or throws dice, and nothing of it reaches the match, so tools/reel.ts can play it through. app.ts says when it looks on and puts it on the screen, highlight.ts finds the place of the lens as it does for every goal.
 */

/** Frames of a clip. RUN = before the strike, less of it the longer the ball is on its way, TAIL = after the moment itself. With less than LEAST before the strike or REST after the moment nobody could follow it, and a ball that was on its way for longer than FLIGHT was another story */
const RUN = [30, 54], TAIL = 32, LEAST = 12, REST = 8, FLIGHT = 180;
/** seconds one of them is on the screen, and how long before its end the picture begins to go dark for the next (the blink of app.ts) */
export const LOOK = 2.8, DIM = 0.31;
/** POOL = so many are kept, SHOW = so many of them are shown, and fewer than FEW are no review. BAR = so good one has to be to be kept, PLAY = and so good to be the play of the match. APART = frames between two: closer together they belong to the same attack, and nothing is shown twice */
export const POOL = 5, SHOW = 4, FEW = 2, BAR = 0.42, PLAY = 0.5, APART = 90;
/** Which of them tell the match. LATE = what the last minutes add to a goal of an open match when it is chosen, but never beyond PEAK, a plain winner in the last minute: nothing outstanding has to make way for it. ECHO = what a moment loses if another one like it is there already, PLACE = metres: strikes closer together than that came from the same place */
const LATE = 0.25, PEAK = 0.8, ECHO = 0.2, PLACE = 5;
/** metres from the line: a man who gets it away from there has cleared it off the line */
const NEAR = 2.5;

export type Kind = 'goal' | 'save' | 'line' | 'post' | 'miss';
/** a ball somebody has struck: when, from where, how, and how fast it left him, m/s */
export interface Kick { id: number; f: number; kind: KickKind; power: number; hot: boolean; fine: boolean; pen: boolean; v: number; x: number; z: number }
/** What has happened and whose moment it was, with the minute and the score of then. strike = what the cameras want to know: `line` is the frame it is all about, `gk` whoever has to be seen beside the ball then: the man it beat, or the one who has kept it out */
export interface Moment {
  kind: Kind; hero: Pick<Pl, 'team' | 'idx'>; min: number; /** that minute as it is written, 45+2. Empty in the shoot-out */ when: string; /** in the shoot-out */ so: boolean; score: [number, number]; /** 0 .. 1 */ worth: number; /** a goal: how late it came, if the match was open before it or is after it, 0 .. 1 */ late: number; strike: Strike; /** null = nobody has struck it, it came off somebody */ kick: Kick | null; /** how fast the ball came, m/s */ v: number;
  /** a goal of the match, not one of the shoot-out */ ev?: Goal; save?: { kind: SaveKind; caught: boolean; out?: Save['out'] }; /** it was the bar */ bar?: boolean;
}
/** pictures taken out of the recording of actors.ts: every joint of everybody, and the ball. from = the number of the first */
export interface Cut { from: number; n: number; rec: Float32Array; ball: Float32Array }
export interface Source { take(from: number, n: number): Cut | null }
/** a moment that has been kept, with its own piece of the tape for the cameras */
export interface Clip extends Moment { cut: Cut; tape: Tape }

const speed = (v: P3) => hypot(v.x, v.y, v.z);
/** the last minutes of an open match count for more: 0 .. 1. d = the lead */
const late = (S: Sim, d = S.score[0] - S.score[1]) => (Math.abs(d) > 1 ? 0 : S.lastMinute || S.period > 2 ? 1 : smooth(60, 88, S.minute));
/** metres between post or bar and the place where a ball at p with v would cross the goal line, s = which one. Below 0 = it would not go in */
function inside(p: P3, v: P3, s: number) { if (s * v.x < 1) return -1; const t = Math.max(0, F.HX - s * p.x) / (s * v.x); return Math.min(F.GW - Math.abs(p.z + v.z * t), F.GH - (p.y + v.y * t - 0.5 * G * t * t)); }
/** which of two that show the same attack: the goal it ended with, else the better one */
const ahead = (a: Moment, b: Moment) => ((a.kind === 'goal') === (b.kind === 'goal') ? a.worth > b.worth : a.kind === 'goal');
/** The same man, the same strike, the same end of it and from the same place: whoever has seen one of them knows the other. They change ends, so the place is where it is for somebody who looks at the goal */
function echo(a: Moment, b: Moment) { const p = a.kick, q = b.kick, s = a.strike.s, t = b.strike.s; return !!p && !!q && a.kind === b.kind && a.so === b.so && a.hero.team === b.hero.team && a.hero.idx === b.hero.idx && p.id === q.id && p.kind === q.kind && p.pen === q.pen && hypot(s * p.x - t * q.x, s * p.z - t * q.z) < PLACE; }
/** what it counts when they are chosen. The kick that ends a shoot-out is the result itself: only the best moment comes before it */
const counts = (m: Moment) => (m.so ? 1 : Math.max(m.worth, Math.min(PEAK, m.worth + LATE * m.late)));
/** The n that tell the match: the best one whatever else there was, then always the one that adds most to those before it. No side comes into it, and of two that count the same it is the better one, then the earlier one */
function tell<M extends Moment>(all: readonly M[], n: number): M[] {
  const left = [...all].sort((a, b) => b.worth - a.worth), out = left.splice(0, 1);
  while (out.length < n && left.length) { const v = left.map((m) => counts(m) - (out.some((q) => echo(q, m)) ? ECHO : 0)); out.push(...left.splice(v.indexOf(Math.max(...v)), 1)); }
  return out;
}
/** the same frames with the same numbers, on a tape of their own */
function copy(T: Tape, from: number, n: number) { const t = new Tape(); t.total = from; t.cut(); for (let f = from; f < from + n; f++) t.push(T.ball(f), Array.from({ length: T.men(f) }, (_, i) => { const [x, z] = T.man(f, i); return { x, z }; })); return t; }

/** Looks on, once after every step and before its events are gone. A new one for every match */
export class Reel {
  /** what has been kept, the best first */ readonly pool: Clip[] = []; /** the play of the match has been on the screen already */ seen = false;
  /** what has just happened: its last pictures are still to come */ private wait: Moment[] = []; private kicks: Kick[] = []; private tally = new Map<number, number>();
  /** ball and pace one step ago: when something is reported it has changed the ball already */ private p: P3 = { x: 0, y: 0, z: 0 }; private v: P3 = { x: 0, y: 0, z: 0 }; private held = false; /** what a kick of the shoot-out has met */ private met: { f: number; v: number; save?: Moment['save']; bar?: boolean } | null = null;

  /** T and A record the same pictures: the one that will show the end of this step has the number T.total */
  step(S: Sim, T: Tape, A: Source) {
    const f = T.total, b = S.ball; for (const e of S.events) switch (e.e) {
      case 'kick': this.cleared(S, e.p, f); this.met = null; if (this.kicks.push({ id: e.p.id, f, kind: e.kind, power: e.power, hot: e.hot, fine: !!b.shot?.fine, pen: !!b.shot?.pen, v: e.v ?? hypot(b.vx, b.vy, b.vz), x: this.p.x, z: this.p.z }) > 8) this.kicks.shift(); break;
      case 'block': case 'touch': this.cleared(S, e.p, f); break;
      case 'goal': this.goal(e, S, f); break;
      case 'save': if (S.so) this.met = { f, v: speed(this.v), save: { kind: e.kind, caught: e.caught, out: e.out } }; else this.save(e, S, f); break;
      case 'post': if (S.so) this.met = { f, v: speed(this.v), bar: e.bar }; else this.post(e, S, f); break;
      case 'miss': if (e.close) { const k = this.sent(e.by.id, f); if (k) this.put(S, 'miss', e.by, 0.3 + (k.kind === 'bicycle' ? 0.25 : 0) + 0.15 * late(S), k, f, S.goalX(e.by.team), S.gk(1 - e.by.team)); } break;
      case 'so': if (e.last) this.decided(e, S, f); break;
      case 'phase': if (e.p === 'kickoff' || (e.p === 'setpiece' && S.set?.kind !== 'throwin')) this.flush(T, A); break;      // everybody has been put somewhere else
    }
    const { p, v } = this; p.x = b.x; p.y = b.y; p.z = b.z; v.x = b.vx; v.y = b.vy; v.z = b.vz; this.held = !!b.owner; while (this.wait.length && f > this.wait[0].strike.line + TAIL) this.keep(this.wait.shift()!, T, A);
  }
  /** nothing more of this will be recorded: what is still running ends here */
  flush(T: Tape, A: Source) { for (const m of this.wait.splice(0)) this.keep(m, T, A); this.kicks.length = 0; }

  /** the moment that says most about this match, null = there was none */
  best(): Clip | null { const c = this.pool[0]; return c && c.worth >= PLAY ? c : null; }
  /** The review: the few that tell the match, in its order. The play of the match is always one of them, and if it has not been on the screen yet, it comes first */
  show(): Clip[] { const top = this.pool[0], L = tell(this.pool, SHOW).sort((a, b) => a.cut.from - b.cut.from); return this.seen || !top ? L : [top, ...L.filter((c) => c !== top)]; }

  /** his last kick, if it can still be the ball that is on its way */
  private sent(id: number, f: number, most = FLIGHT) { for (let i = this.kicks.length - 1; i >= 0; i--) { const k = this.kicks[i]; if (k.id === id) return f - k.f <= most ? k : null; } return null; }
  /** gx = the goal it went for, by = the man beside the ball at the end */
  private put(S: Sim, kind: Kind, hero: Pl, worth: number, kick: Kick | null, line: number, gx: number, by: Pl, more: Partial<Moment> = {}) {
    if (worth >= BAR) this.wait.push({ kind, hero: { team: hero.team, idx: hero.idx }, min: Math.max(1, Math.ceil(S.minute)), when: S.so ? '' : stamp(moment(S)), so: !!S.so, score: [S.score[0], S.score[1]], worth: Math.min(1, worth), late: 0, kick, v: speed(this.v), strike: { who: kick?.id ?? hero.id, hit: kick ? Math.min(kick.f, line - 2) : line - 30, line, s: Math.sign(gx), gk: by.id }, ...more });
  }
  private goal(e: Goal, S: Sim, f: number) {
    const n = (this.tally.get(e.by.id) ?? 0) + (e.own ? 0 : 1), last = this.kicks.at(-1); this.tally.set(e.by.id, n); const k = (e.own ? null : this.sent(e.by.id, f)) ?? (last && f - last.f <= FLIGHT ? last : null);
    this.put(S, 'goal', e.by, (0.45 + 0.55 * weight(e, S, n)) * (e.own ? 0.8 : 1), k, f, this.p.x, S.gk(1 - e.team), { ev: e, late: Math.max(late(S), late(S, S.score[e.team] - 1 - S.score[1 - e.team])) /* also the answer to a rival who had come back to within one */ });
  }
  /** A flying one is judged as in savecut.ts, held or not. One from close by is quick instead: he has hardly had time for it */
  private save(e: Extract<Ev, { e: 'save' }>, S: Sim, f: number) {
    const { gk, by } = e, q = gk.save, k = by && this.sent(by.id, f); if (!q || !k) return; const gx = S.goalX(1 - gk.team), far = hypot(gx - k.x, k.z), flies = Math.min(1, worth({ ...q, out: q.out === 'catch' ? 'parry' : q.out }, this.v, S)) * (e.caught ? 0.7 : 0.85);
    const quick = !e.caught && far < 11 && inside(this.p, this.v, Math.sign(gx)) > 0 ? 0.3 + 0.25 * (1 - smooth(5, 11, far)) + 0.15 * smooth(14, 27, speed(this.v)) : 0; this.put(S, 'save', gk, Math.max(flies, quick, k.pen ? 0.75 : 0) + (k.kind === 'bicycle' ? 0.2 : 0) + 0.12 * late(S), k, f, gx, gk, { save: { kind: e.kind, caught: e.caught, out: e.out } });
  }
  private post(e: Extract<Ev, { e: 'post' }>, S: Sim, f: number) {
    const by = S.lastShot?.by, k = by && this.sent(by.id, f, 150), gx = by ? S.goalX(by.team) : 0; if (!by || !k || gx * S.ball.x < 0) return; this.put(S, 'post', by, 0.42 + 0.13 * smooth(14, 28, speed(this.v)) + (k.kind === 'bicycle' ? 0.2 : 0) + 0.12 * late(S), k, f, gx, S.gk(1 - by.team), { bar: e.bar });
  }
  /** One of the men in front of the keeper has met a ball that was about to go in, right on his own line, and it does not go in any more */
  private cleared(S: Sim, p: Pl, f: number) {
    if (S.phase !== 'play' || S.so || !p.idx || this.held) return; const gx = S.goalX(1 - p.team), s = Math.sign(gx), off = F.HX - s * this.p.x, by = S.lastShot?.by, b = S.ball; if (off > NEAR || !by || by.team === p.team || inside(this.p, this.v, s) <= 0 || inside(b, { x: b.vx, y: b.vy, z: b.vz }, s) > 0) return;
    const k = this.sent(by.id, f, 150), g = S.gk(p.team), beaten = s * g.x < s * this.p.x - 0.5 || Math.abs(g.z - this.p.z) > 1.6; if (k) this.put(S, 'line', p, 0.55 + 0.25 * (1 - smooth(0.3, NEAR, off)) + (beaten ? 0.1 : -0.1) + 0.12 * late(S), k, f, gx, p);
  }
  /** The kick that ends a shoot-out belongs to whoever has scored or saved it. One that goes over the bar is nobody's moment */
  private decided(e: Extract<Ev, { e: 'so' }>, S: Sim, f: number) {
    const k = this.sent(e.by.id, f, 240), q = this.met, saved = e.how === 'save', gx = S.so!.end; if (!k) return; if (e.ok) this.put(S, 'goal', e.by, 0.8, k, f, gx, e.gk); else if (q && (saved || e.how === 'post')) this.put(S, saved ? 'save' : 'post', saved ? e.gk : e.by, saved ? 0.8 : PLAY, k, q.f, gx, e.gk, q.save ? { v: q.v, save: q.save } : { v: q.v, bar: q.bar });
  }
  /** Asked first whether it is wanted at all: only then its pictures are copied. The one that tells least makes room */
  private keep(m: Moment, T: Tape, A: Source) {
    const { hit, line } = m.strike, from = Math.max(T.first, hit - Math.round(Math.min(RUN[1], Math.max(RUN[0], 84 - (line - hit))))), to = Math.min(T.total - 1, line + TAIL), n = to - from + 1, { pool } = this; if (hit - from < LEAST || to - line < REST) return;
    const same = pool.filter((q) => q.cut.from - APART < to && from - APART < q.cut.from + q.cut.n); if (same.some((q) => !ahead(m, q))) return; const stay = tell<Moment>([...pool.filter((q) => !same.includes(q)), m], POOL); if (!stay.includes(m)) return;
    const cut = A.take(from, n); if (!cut) return; pool.splice(0, pool.length, ...pool.filter((q) => stay.includes(q)), { ...m, cut, tape: copy(T, from, n) }); pool.sort((a, b) => b.worth - a.worth);
  }
}

/** Some of them on the screen, one after the other and each once: which one, how far it is, and what there is to be heard. It has a clock of its own and stands still with the picture */
export class Screening {
  /** which one, how many seconds into it, which frame of its take, and how fast it runs */ n = 0; sec = 0; frame = 0; rate = 1; /** the angle it is shown from, for GoalNews and the director */ takes: Take[] = [];
  /** in this picture: the ball has been struck, and it has met glove, wood or net */ struck = false; met = false; private over = 0; private dim = false; private last = '';
  constructor(readonly clips: readonly Clip[]) {}
  get clip() { return this.clips[this.n]; }
  /** Does the stadium know of the goal in the picture? All other moments leave it in the time before there was anything to know */
  get known() { return this.frame >= this.over; }
  /** the ball has left the boot */
  get sent() { return this.takes[0].from + this.frame >= this.clip.strike.hit; }
  /** the same frame, counted in the clip */
  get at() { return this.takes[0].from - this.clip.cut.from + this.frame; }
  /** looks for the best place for the one that is on now. Its pictures begin */
  load(aspect: number): Take {
    const c = this.clip, k = plan(c.tape, c.strike, aspect, false, this.last)[0], g = LOOK / k.secs; for (let i = 0; i < k.n; i++) k.clock[i] *= g; this.over = c.ev ? k.over : Infinity; k.over = 0; /* the take is what it is: no other story is looked for in it (story.ts) */
    this.last = k.angle; this.takes = [k]; this.sec = this.frame = 0; this.rate = 1; this.dim = this.struck = this.met = false; return k;
  }
  /** Says what has to happen now, each thing once: 'dark' = the blink begins, 'next' = the next one has to be loaded, 'end' = that was the last */
  step(dt: number): '' | 'dark' | 'next' | 'end' {
    this.struck = this.met = false; const k = this.takes[0]; if (!k || dt <= 0) return ''; const { hit, line } = this.clip.strike, was = this.frame, f = k.frame((this.sec += dt)), over = (n: number) => was < n - k.from && f >= n - k.from;
    this.rate = Math.max(0.05, (f - was) / (60 * dt)); this.frame = f; this.struck = over(hit); this.met = over(line); if (this.sec >= k.secs) { if (this.n >= this.clips.length - 1) return 'end'; this.n++; return 'next'; }
    if (this.dim || this.sec < k.secs - DIM) return ''; return (this.dim = true) && 'dark';
  }
}
