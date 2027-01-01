// Where a match was played, and through whom: how long every man has had the ball in each part of the pitch, and every pass, from whom to whom and what became of it. Like the ledger it reads the match after each step and never touches it, not even its dice.
// It has no opinion of its own about what counts: the seconds are those of `Sim.stats.poss`, the passes and the good ones among them those of `pass` and `passOk`, so everything here adds up to what the panel of the match says.
// Places are kept the way his side attacks: the goal is at x = +F.HX, his left wing at z < 0, whichever end that was. The shoot-out is not in it.
import { F } from './field.ts';
import { minutes, type Ledger, type Moment, type Shot } from './ledger.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/** The time is kept in squares, so many metres along the pitch and across it. The halfway line is the border of two of them */
export const LONG = 5, WIDE = 4, COLS = (2 * F.HX) / LONG, ROWS = (2 * F.HZ) / WIDE, SQUARES = COLS * ROWS;
/** so many passes are kept with their places. In a longer match the oldest ones go, the tallies still know all of them */
export const MOST = 1500;

/** ok = a team-mate has got it, cut = a man of the other side was there first, out = over the line, stopped by the whistle, or nobody's: it has only come off one of his own */
export type Fate = 'ok' | 'cut' | 'out';
/** `by`, `to` = places in their teams, `to` = who got it, on a cut one of the other side, -1 = nobody. (x, z) = where it was played, (tx, tz) = where it was over. shot = what the man who got it has made of it, before anybody else had the ball */
export interface Pass { team: 0 | 1; by: number; to: number; at: Moment; x: number; z: number; tx: number; tz: number; fate: Fate; shot: Shot | null }

const square = (x: number, z: number) => Math.max(0, Math.min(ROWS - 1, Math.floor((z + F.HZ) / WIDE))) * COLS + Math.max(0, Math.min(COLS - 1, Math.floor((x + F.HX) / LONG)));

/** Everything that is counted man by man goes by `Pl.id`: team * 11 + place in the team */
export class Territory {
  /** seconds with the ball, SQUARES for every man */ readonly time = new Float64Array(22 * SQUARES);
  /** his passes, those that got there, and those a rival got to */ readonly sent = new Uint32Array(22); readonly good = new Uint32Array(22); readonly cut = new Uint32Array(22);
  /** good ones: 11 for every man, one for each team-mate they went to */ readonly links = new Uint32Array(22 * 11);
  /** x, z and number of the places at which he has played or got a pass */ readonly spots = new Float64Array(22 * 3);
  /** balls he took off somebody, passes of the other side he got to, rivals he left behind with a trick */ readonly won = new Uint32Array(22); readonly picked = new Uint32Array(22); readonly beaten = new Uint32Array(22);
  passes: Pass[] = []; /** those a shot has come of */ made: Pass[] = []; /** shots a man of the other side, no keeper, has stopped. One that goes on off him to the keeper, the frame or into the goal is taken out again */ blocks: Shot[] = [];
  private S: Sim | null = null; /** who had the ball at the end of the step before */ private holder: Pl | null = null; /** what the match had counted by then */ private poss = [0, 0]; private n = [0, 0]; private ok = [0, 0]; private shots = 0;
  /** the pass that is on its way */ private live: { q: Pass; by: Pl } | null = null; /** the one that has brought the ball to the man who has it */ private fed: Pass | null = null; /** the last shot, until somebody has the ball or kicks it */ private loose: Shot | null = null;

  /** after every step of the match, once the ledger has read it */
  step(S: Sim, book: Ledger) {
    if (S !== this.S) this.open(S); if (S.so) return; const b = S.ball, { poss, pass } = S.stats; let kick: Pl | null = null, thrown = false;
    for (const e of S.events) switch (e.e) {
      case 'kick': kick = e.p; thrown = e.kind === 'throwin'; this.loose = book.shots.length > this.shots ? book.shots.at(-1)! : null; break; case 'steal': this.won[e.p.id]++; break; case 'beat': this.beaten[e.p.id]++; break;
      case 'block': { const s = this.loose; if (s && e.p.idx && s.team !== e.p.team && s.end === 'block' && s.foe === e.p.idx && this.blocks.at(-1) !== s) this.blocks.push(s); break; }
      case 'goal': if (this.loose && this.blocks.at(-1) === this.loose) this.blocks.pop(); break; // an own goal is not the end of the shot in the ledger, but he has not stopped it either
    }
    const stopped = this.blocks.at(-1); if (stopped && stopped.end !== 'block') this.blocks.pop(); // only the last shot can still change its end
    const h = this.holder; if (h && poss[h.team] > this.poss[h.team]) this.time[h.id * SQUARES + square(b.x * S.dir[h.team], b.z * S.dir[h.team])] += poss[h.team] - this.poss[h.team]; this.poss[0] = poss[0]; this.poss[1] = poss[1]; this.holder = b.owner;
    if (kick) { // whoever strikes it as it comes has got the pass before
      if (this.live) this.end(S, kick); if (book.shots.length > this.shots) { this.shots = book.shots.length; const s = book.shots[this.shots - 1], f = this.fed; if (f && f.team === s.team && f.to === s.by) { f.shot = s; this.made.push(f); } }
      this.fed = null; if (pass[kick.team] > this.n[kick.team]) this.begin(S, kick, thrown);
    }
    const L = this.live; if (L) { if (b.owner || b.last !== L.by) this.end(S, b.owner); else if (S.phase !== 'play') this.end(S, null); }
    const f = this.fed; if (f && (S.phase !== 'play' || b.last?.id !== f.team * 11 + f.to)) this.fed = null;
    if (b.owner || S.phase !== 'play') this.loose = null;
  }

  /** seconds in every square: those of one man, or of the whole side */
  where(team: number, man = -1): Float64Array { const sum = new Float64Array(SQUARES); for (let i = 0; i < 11; i++) if (man < 0 || i === man) for (let k = 0, at = (team * 11 + i) * SQUARES; k < SQUARES; k++) sum[k] += this.time[at + k]; return sum; }
  /** one of the tallies for the whole side */
  all(tally: Uint32Array, team: number) { let n = 0; for (let i = 0; i < 11; i++) n += tally[team * 11 + i]; return n; }
  /** good passes from one man to another of the same side */
  link(team: number, from: number, to: number) { return this.links[(team * 11 + from) * 11 + to]; }
  /** good passes he got */
  got(team: number, man: number) { let n = 0; for (let i = 0; i < 11; i++) n += this.link(team, i, man); return n; }

  // ------------------------------------------------------------------ passes
  private open(S: Sim) {
    this.S = S; this.holder = this.live = this.fed = this.loose = null; this.shots = 0; this.poss = [0, 0]; this.n = [0, 0]; this.ok = [0, 0]; this.passes = []; this.made = []; this.blocks = [];
    for (const L of [this.time, this.sent, this.good, this.cut, this.links, this.spots, this.won, this.picked, this.beaten]) L.fill(0);
  }
  private spot(id: number, x: number, z: number) { this.spots[id * 3] += x; this.spots[id * 3 + 1] += z; this.spots[id * 3 + 2]++; }
  /** A throw-in is taken from the touchline: the hands that hold the ball are behind it, and a man who runs into him pushes him further out */
  private begin(S: Sim, by: Pl, thrown: boolean) {
    const d = S.dir[by.team], x = S.ball.x * d, side = S.ball.z * d, z = thrown ? Math.sign(side) * F.HZ : side, q: Pass = { team: by.team, by: by.idx, to: -1, at: { period: S.period, m: (S.time / S.len) * minutes(S.period) }, x, z, tx: x, tz: z, fate: 'out', shot: null };
    this.n[by.team]++; this.sent[by.id]++; this.spot(by.id, x, z); if (this.passes.length === MOST) this.passes.shift(); this.passes.push(q); this.live = { q, by };
  }
  /** The first one who touches it decides, `p` = who has it or strikes it as it comes. Whether it was a good one the match has said already */
  private end(S: Sim, p: Pl | null) {
    const { q, by } = this.live!, t = q.team, d = S.dir[t], first = p ?? S.ball.last; this.live = null; q.tx = S.ball.x * d; q.tz = S.ball.z * d;
    if (p && p.team === t && p !== by && S.stats.passOk[t] > this.ok[t]) { this.ok[t]++; q.fate = 'ok'; q.to = p.idx; this.good[by.id]++; this.links[by.id * 11 + p.idx]++; this.spot(p.id, q.tx, q.tz); this.fed = q; }
    else if (first && first.team !== t) { q.fate = 'cut'; q.to = first.idx; this.cut[by.id]++; this.picked[first.id]++; }
  }
}
