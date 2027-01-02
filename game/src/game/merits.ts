// Who has stood out in a match, and what for. Nothing but what really happened, out of the two books of the match (ledger.ts, territory.ts): no marks out of ten, nothing about fame, strength or who has won.
// To choose, everything is counted in goals: a goal is one, a save is worth what the shot was worth (its xG), and so on. That number is for choosing only, the screen shows the deeds and their own sums.
import { dated, type Ledger, type Moment, type Shot } from './ledger.ts';
import type { Pass, Territory } from './territory.ts';
import type { Pl } from './types.ts';

/** The big ones: goals, last passes before a goal, saves, clear chances blocked, last passes before any other shot. The small ones say what else he has done: shots on target, rivals beaten, balls won, passes */
export type Kind = 'goal' | 'assist' | 'save' | 'block' | 'key' | 'on' | 'beat' | 'win' | 'pass';
export interface Deed {
  kind: Kind; n: number; /** on, pass = out of how many. win = tackles among them, the rest are passes he cut out. save = goals his side has let in, own goals as well: with one of those nobody has kept a clean sheet */ of: number; /** in goals */ worth: number;
  /** when, and the shots it is about: his own, those from his passes, or those he stopped */ at: Moment[]; shots: Shot[]; passes: Pass[];
}
export interface Standout { team: 0 | 1; by: number; worth: number; /** the best first, never more than SHOWN */ deeds: Deed[] }

export const SHOWN = 3;
/** a shot worth this much is a clear chance: in this game at least three in ten of them go in */
export const CLEAR = 0.3;
/** what it takes to stand out: less than one goal, more than one good moment */
export const LEAST = 0.4;
/** in goals. key, block = of what the shot was worth, past = every goal past a keeper that was no penalty and no own goal */
const WORTH = { goal: 1, pen: 0.6, assist: 0.6, key: 0.4, block: 0.8, own: -0.6, past: -0.2, win: 0.03, beat: 0.05, /** all small ones together: they tell two men apart, they never choose one */ small: 0.3 };

const sum = (L: readonly Shot[]) => L.reduce((s, q) => s + q.xg, 0);

/** everything one man has done, the big deeds first */
function judge(p: Pl, book: Ledger, field: Territory): Standout {
  const { team, idx, id } = p, deeds: Deed[] = [], add = (kind: Kind, n: number, worth: number, o: Partial<Deed> = {}) => { if (n) deeds.push({ kind, n, of: 0, worth, at: [], shots: [], passes: [], ...o }); };
  const mine = book.goals.filter((g) => g.by === idx && (g.own ? g.team !== team : g.team === team)), goals = mine.filter((g) => !g.own), past = idx ? [] : book.goals.filter((g) => g.team !== team && !g.own);
  add('goal', goals.length, goals.reduce((s, g) => s + (g.pen ? WORTH.pen : WORTH.goal), 0), { at: goals.map((g) => g.at), shots: goals.flatMap((g) => g.shot ?? []) });
  const fed = field.made.filter((q) => q.team === team && q.by === idx), led = (kind: 'assist' | 'key', passes: Pass[], worth: (L: Shot[]) => number) => { const shots = passes.map((q) => q.shot!); add(kind, passes.length, worth(shots), { at: shots.map((s) => dated(s, book.goals)), shots, passes }); };
  led('assist', fed.filter((q) => q.shot!.end === 'goal'), (L) => L.length * WORTH.assist); led('key', fed.filter((q) => q.shot!.end !== 'goal'), (L) => sum(L) * WORTH.key);
  // a save is a shot that was going in, the match has looked at its way. What else a keeper gets his hands on is no goal he has prevented
  if (!idx) { const shots = book.shots.filter((s) => s.team !== team && s.end === 'save' && s.on); add('save', shots.length, sum(shots), { of: book.goals.filter((g) => g.team !== team).length, at: shots.map((s) => s.at), shots }); }
  else { const shots = field.blocks.filter((s) => s.team !== team && s.foe === idx && s.end === 'block' && s.xg >= CLEAR); add('block', shots.length, sum(shots) * WORTH.block, { at: shots.map((s) => s.at), shots }); }
  deeds.sort((a, b) => b.worth - a.worth);
  const shot = book.shots.filter((s) => s.team === team && s.by === idx), on = shot.filter((s) => s.on), won = field.won[id], wins = won + field.picked[id], beaten = field.beaten[id], sent = field.sent[id], good = field.good[id], small = Math.min(WORTH.small, wins * WORTH.win + beaten * WORTH.beat);
  let worth = small + deeds.reduce((s, d) => s + d.worth, 0) + (mine.length - goals.length) * WORTH.own + past.filter((g) => !g.pen).length * WORTH.past;
  if (on.length > 1 && on.length > goals.length) add('on', on.length, 0, { of: shot.length }); if (beaten > 1) add('beat', beaten, 0); if (wins > 1) add('win', wins, 0, { of: won }); if (sent > 5 && good >= sent * 0.75) add('pass', good, 0, { of: sent });
  // a single one has counted in the choice as well. It is told where he would have one line only; if there was none either, one line it stays
  if (deeds.length < 2) { if (beaten === 1) add('beat', 1, 0); if (wins === 1) add('win', 1, 0, { of: won }); }
  return { team, by: idx, worth, deeds: deeds.slice(0, SHOWN) };
}

/** Those who have stood out, the one who has done most first; empty = nobody has done enough. Whoever was sent off is not among them */
export function standouts(ps: readonly Pl[], book: Ledger, field: Territory, most = 5): Standout[] {
  const good = (s: Standout) => field.good[s.team * 11 + s.by]; return ps.filter((p) => !p.off).map((p) => judge(p, book, field)).filter((s) => s.worth >= LEAST).sort((a, b) => b.worth - a.worth || good(b) - good(a) || a.team - b.team || a.by - b.by).slice(0, most);
}
