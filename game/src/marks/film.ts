import type { Text } from './words.ts';

/*
 * A marked moment: the last seconds of a match exactly as the simulation had them, one row of numbers for every one of its steps. Nothing is worked out again when it is watched,
 * so whatever becomes of the football later, an old recording still shows what happened. What the numbers mean is written in the recording itself (`cols`, `words`, `keys`, `pitch`).
 * This file, words.ts, dom.ts and board.ts are also put into the page that tools/marks.ts writes: they may only import each other.
 */
const MATCH = ['tick', 'now', 'time', 'minute', 'period', 'phase', 'phaseT', 'score0', 'score1', 'pens0', 'pens1', 'meter0', 'meter1', 'dir', 'set', 'setTeam', 'taker', 'count'];
/** owner, last, target, shot = a man's number 0..21, -1 = nobody */
const BALL = ['bx', 'by', 'bz', 'bvx', 'bvy', 'bvz', 'curl', 'lift', 'wob', 'hot', 'owner', 'last', 'target', 'shot'];
/** the lens of the picture that showed this step: place, direction, opening */
const EYE = ['cx', 'cy', 'cz', 'dx', 'dy', 'dz', 'fov', 'aspect', 'lens'];
/** what the match was given from each person's hands. down, pressed, released = one bit for each of `keys` */
const SEAT = ['man', 'mx', 'mz', 'sprint', 'hold', 'down', 'pressed', 'released', 'charging', 'charge', 'aim', 'cue'];
/** out: 1 = sent off and walking, 2 = gone. kick, at, done, power, to = the kick he is in */
const MAN = ['x', 'z', 'vx', 'vz', 'face', 'wx', 'wz', 'state', 'clip', 't', 'ph', 'run', 'out', 'kick', 'at', 'done', 'power', 'to', 'save', 'trap', 'cool', 'daze', 'poise', 'press'];
const REF = ['x', 'z', 'vx', 'vz', 'face', 'clip'];
const many = (n: number, k: string, L: string[]) => Array.from({ length: n }, (_, i) => L.map((c) => `${k}${i}.${c}`)).flat();
/** the columns in the order in which recorder.ts writes them */
export const COLS: readonly string[] = [...MATCH, ...BALL, ...EYE, ...many(2, 's', SEAT), ...many(22, 'p', MAN), ...many(3, 'r', REF)];
export const SEAT_COLS = SEAT.length;

export interface Man { num: number; name: string; role: string }
export interface Club { name: string; short: string; shirt: string; number: string; gk: string; gkNumber: string; men: Man[] }
/** row, name of the event, what belongs to it; players are numbers 0..21 */
export type Told = [number, string, Record<string, string | number | boolean | null>];
export type Scene = 'live' | 'replay' | 'still' | 'pause';
export interface Pitch { HX: number; HZ: number; GW: number; GH: number; GD: number; BOXX: number; BOXZ: number; SIXX: number; SIXZ: number; SPOT: number; CIRC: number }
export interface Head {
  /** the build of the game that wrote it */ build: string; /** when, ISO */ at: string; note: string;
  fps: number; rows: number; /** the row that was on the screen when it was marked */ mark: number; /** what was on: the match itself, or a replay of it */ scene: Scene;
  match: { mode: string; together: string; seed: number; half: number; difficulty: number; human: boolean; extra: boolean; wet: number; sky: number; /** a level score stands, and the hour of the day: older recordings do not say */ draw?: boolean; time?: string };
  pitch: Pitch; clubs: [Club, Club]; /** the side of each person */ seats: number[]; keys: string[]; cols: string[]; /** every word a column can stand for */ words: string[]; events: Told[];
}

export class Film {
  readonly head: Head; readonly data: Float32Array<ArrayBuffer>; private ix: Map<string, number>;
  constructor(head: Head, data: Float32Array<ArrayBuffer>) { this.head = head; this.data = data; this.ix = new Map(head.cols.map((c, i) => [c, i])); }
  v(row: number, col: string) { return this.data[row * this.head.cols.length + (this.ix.get(col) ?? NaN)] ?? 0; }
  word(row: number, col: string) { return this.head.words[this.v(row, col)] ?? ''; }
  man(id: unknown): Man | null { return typeof id === 'number' && id >= 0 && id < 22 ? this.head.clubs[id < 11 ? 0 : 1].men[id % 11] ?? null : null; }
  name(id: unknown) { const m = this.man(id); return m ? `${m.num} ${m.name}` : ''; }
  /** seconds from the marked moment, before it below 0 */
  sec(row: number) { return (row - this.head.mark) / this.head.fps; }
  /** the minute as the scoreboard has it: 63, 45+1, P in the shoot-out */
  clock(row: number) { const m = this.v(row, 'minute'), cap = [45, 90, 105, 120][this.v(row, 'period') - 1]; return !cap ? 'P' : m < cap ? String(Math.floor(m)) : `${cap}+${Math.floor(m - cap) + 1}`; }
  score(row: number) { return `${this.v(row, 'score0')}-${this.v(row, 'score1')}`; }
  /** one event in words */
  tell([, e, q]: Told, T: Text) {
    const kind = typeof q.kind === 'string' ? T.kinds[q.kind] ?? q.kind : e === 'phase' ? T.phases[String(q.p)] ?? String(q.p) : e === 'goal' ? T.kinds[String(q.how)] ?? '' : '', who = this.name(q.p) || this.name(q.by) || this.name(q.gk) || (typeof q.team === 'number' ? this.head.clubs[q.team ? 1 : 0].short : ''), on = this.name(q.on);
    return [T.events[e] ?? e, who + (on ? ` → ${on}` : ''), kind, e === 'kick' && typeof q.power === 'number' ? T.pct(Math.round(q.power * 100)) : ''].filter(Boolean).join(' · ');
  }
}
