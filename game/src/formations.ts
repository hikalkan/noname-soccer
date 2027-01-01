// How both teams line up: chosen before the match, one formation for each side of the pitch, kept as sd.formations = ["4-4-2","4-3-3"]. No page here: the tactics board (ui/lobby.ts) changes it, whoever builds a match asks for it (app.ts, Game.deal).
// What a formation is and who stands where in it is written down once, where it is played: game/formation.ts. This file only gives the places the names people know them by.
//   const tactics = new Tactics(store);
//   tactics.formations(tie.cup)        [home, rival] of the next match
//   tactics.onChange(() => ...)        somebody has chosen
import { lineup, type Formation } from './game/formation.ts';
import type { Post as Place } from './game/types.ts';
import type { Store } from './match.ts';

export type { Formation };
export type Lineup = [home: Formation, rival: Formation];
/** what a place is called on the board; the words are in ui/words.ts */
export type Post = 'GK' | 'LB' | 'CB' | 'RB' | 'LWB' | 'RWB' | 'DM' | 'CM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST';
/** the game knows a full-back, people know a left one and a right one */
const POST: Readonly<Record<Place, Post | readonly [left: Post, right: Post]>> = { gk: 'GK', cb: 'CB', fb: ['LB', 'RB'], wb: ['LWB', 'RWB'], wm: ['LM', 'RM'], cm: 'CM', dm: 'DM', wf: ['LW', 'RW'], st: 'ST' };
type Spot = readonly [post: Post, along: number, across: number];
/** A formation as it is drawn. On the pitch two men who share a place stand a step apart, on the board they are a pair: each at the mean of himself and the other one in the mirror. Who has nobody opposite is his own mirror */
const drawn = (f: Formation): readonly Spot[] => {
  const men = lineup(f); return men.map((m) => {
    const other = men.filter((o) => o.post === m.post).reduce((a, b) => (Math.abs(b.fz + m.fz) < Math.abs(a.fz + m.fz) ? b : a)), name = POST[m.post]; return [typeof name === 'string' ? name : name[m.fz < 0 ? 0 : 1], (m.fx + other.fx) / 2, (m.fz - other.fz) / 2];
  });
};
/** Where everybody stands: along the attack from the own goal line (-1), across from the left (-1) to the right touchline (1). The order is that of the simulation: keeper, defence, midfield, attack */
export const SPOTS: Readonly<Record<Formation, readonly Spot[]>> = { '4-4-2': drawn('4-4-2'), '4-3-3': drawn('4-3-3'), '3-5-2': drawn('3-5-2') };
/** what can be chosen, in the order it is offered */
export const FORMATIONS = Object.keys(SPOTS) as readonly Formation[];

const SAVE = 'sd.formations', FIRST: Formation = '4-4-2';
const isFormation = (x: unknown): x is Formation => FORMATIONS.includes(x as Formation);
/** What an earlier visit left behind; whatever makes no sense is a 4-4-2, each side for itself */
export function readLineup(text: string | null): Lineup {
  let o: unknown = null; try { o = JSON.parse(text ?? ''); } catch { /* nothing there, or somebody else's data */ }
  const at = (i: number) => (Array.isArray(o) && isFormation(o[i]) ? o[i] : FIRST); return [at(0), at(1)];
}

export class Tactics {
  /** what counts at the moment, for a match in which both sides can be chosen */ now: Readonly<Lineup>;
  private store: Store; private ears = new Set<() => void>();
  constructor(store: Store) { this.store = store; this.now = readLineup(this.ask()); }
  private ask(text?: string) { try { return this.store(SAVE, text); } catch { return null; } }
  /** what both sides play in the next match. In the cup only our own is up to us, the rivals come as they are */
  formations(cup = false): Lineup { return [this.now[0], cup ? FIRST : this.now[1]]; }
  /** true = something is different now */
  set(side: 0 | 1, f: Formation): boolean {
    if (!isFormation(f) || this.now[side] === f) return false;
    this.now = side ? [this.now[0], f] : [f, this.now[1]]; this.ask(JSON.stringify(this.now)); for (const e of [...this.ears]) e(); return true;
  }
  /** `f` hears of every change. Returns the way to stop it */
  onChange(f: () => void): () => void { this.ears.add(f); return () => { this.ears.delete(f); }; }
}
