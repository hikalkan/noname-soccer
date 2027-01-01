import type { Vector3 } from 'three';
import { hypot, lerp, wrapPi } from '../core/math.ts';
import { CLIPS } from '../player/clips.ts';
import type { Sim } from './sim.ts';
import type { Pl, SetPiece } from './types.ts';

/*
 * What people have to say between the whistle for a foul and the restart. The culprit defends himself, the man he has hit shakes it off or has a word with him, a friend or two stand up for the
 * victim, and whoever is far away minds his own business. Everybody in his own time, nobody with the movement somebody else is in, and nobody over and over again. A picture of the match and no more: nothing
 * flows back, and no dice of the match are thrown. Metres, seconds, radians.
 */
export const TALK = {
  /** severity (rules.ts) from which a foul is a hard one, and from which it is a bad one. A card makes any foul a bad one, the penalty spot at least a hard one */ HARD: 0.62, BAD: 0.95,
  /** light, hard, bad: how many friends speak up for the victim, and how near to the culprit they have to be */ FRIENDS: [1, 2, 3], NEAR: [8, 11, 13], /** a red card costs his side a man: the one next to him cannot believe it, from that far as well */ RED: 30,
  /** after the whistle: when each of them means to begin, and how much later every further friend does */ SOON: { by: [0.2, 0.5], on: [0.5, 0.9], friend: [0.35, 0.65], pal: [0.8, 1.2], far: [0.6, 2.6] }, NEXT: 0.2,
  /** share of all the others who do anything at all with their hands, and only when they stand about */ FAR: 0.2,
  /** what his hands said about the play is over so long after the whistle */ HUSH: [0.1, 0.45],
  /** between the first moments of any two of them, never the same twice: those who have to wait for each other would begin to a beat */ APART: [0.12, 0.26], /** nobody begins that late in the pause: the picture is about to blink */ LATE: 1.05, /** until he says something again, when the scene takes that long */ PAUSE: [1.5, 3.5],
  /** his hands were not free that long: he was on the ground or in a movement of its own. And how long after it he begins */ GAP: 0.15, UP: [0.15, 0.4],
  /** turned that far round in a single step, radians: no legs do that, somebody has stepped up to him (shoulder.ts). His arms come down, or the turn would fling them round */ SPUN: 0.36,
  /** his eyes go there before his hands do */ EYES: 0.25, /** as far round as he looks for somebody, before he has him in sight and from then on: the rest of him does not turn for it */ ROUND: [1.7, 2],
  /** he points at what is in front of him */ AHEAD: 0.9, /** and stands about only below that, m/s */ STILL: 1.5,
};
type Role = keyof typeof TALK.SOON;
/** by how bad it was: light, hard, bad. The first one that nobody else is in and that fits what he does */
const SAY: Record<Role, readonly [string[], string[], string[]]> = {
  by: [['g_open'], ['g_protest'], ['g_head']], on: [['p_loose', 'g_wipe'], ['g_shout', 'g_point', 'p_loose'], ['g_hips', 'g_wipe', 'p_loose']],
  friend: [['g_point', 'g_clap'], ['g_point', 'g_shout', 'g_open'], ['g_protest', 'g_shout', 'g_point', 'g_open']], pal: [[], ['g_clap'], ['g_open']],
  far: [['g_hips', 'g_wipe'], ['g_hips', 'g_wipe'], ['g_hips', 'g_wipe']],
};
/** and after a while once more, if at all */
const AGAIN: Partial<Record<Role, string[]>> = { by: ['g_open'], on: ['g_hips', 'g_wipe'], friend: ['g_open', 'g_hips'] };

/** `due` = when he means to begin, `clip` since `from` = what he is in, `n` = how much he has said, `seen` = the last step in which his hands were free, `face` = where he faced in the last one, `eyes` = he has the one he talks to in sight */
interface Act { who: Role; due: number; clip: string; from: number; n: number; seen: number; face: number; eyes: boolean }

const bare = (clip: string) => clip.replace('_M', '');
/** where `p` has `q`, radians to his own left from where he faces */
const bearing = (p: Pl, q: { x: number; z: number }) => wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face);

export class Protest {
  /** seconds into the movement `read` has just named */ time = 0;
  private set: SetPiece | null = null; private at = 0; private level = 0; /** match time before which nobody else begins */ private next = -9; private acts: (Act | undefined)[] = []; /** match time of the last step it has looked at */ private now = -9;

  /** After every step of the match, once: the next step asks for it or a picture, whichever comes first. Who begins and who is done is settled here and never by a picture, so it is the same man at the same
   *  moment on every screen. false = there is no foul to talk about */
  step(S: Sim): boolean {
    const s = S.set, t = S.now; if (S.phase !== 'dead' || s?.why !== 'foul' || !S.foul) return false;
    if (s !== this.set) this.begin(S, s); else if (t === this.now) return true; this.now = t;
    for (const p of S.ps) {
      const a = this.acts[p.id]; if (!a || p.off) continue; const spun = Math.abs(wrapPi(p.face - a.face)) > TALK.SPUN; a.face = p.face;
      if (p.state !== 'move' || p.leap || p.trap) continue; const cut = spun || t - a.seen > TALK.GAP; a.seen = t;
      if (a.clip && (cut || t - a.from > CLIPS[a.clip].dur)) { a.clip = ''; a.n++; a.due = AGAIN[a.who] ? t + this.between(TALK.PAUSE, p.id, 10 + a.n) : Infinity; }
      else if (cut) a.due = Math.max(a.due, t + this.between(TALK.UP, p.id, 3));
      if (!a.clip && t >= a.due && t >= this.next && S.phaseT < TALK.LATE) { a.clip = this.choose(S, p, a, t); if (a.clip) { a.from = t; this.next = t + this.between(TALK.APART, p.id, 20 + a.n); } }
      a.eyes = a.who !== 'far' && (!!a.clip || t > a.due - TALK.EYES) && Math.abs(bearing(p, this.whom(S, a))) < TALK.ROUND[a.eyes ? 1 : 0];
    }
    return true;
  }
  /** `t` = match time of the picture. The movement his hands are in, '' = none, null = there is no foul to talk about. Leaves in `look` whom he talks to */
  read(S: Sim, p: Pl, t: number, look: Vector3): string | null {
    if (!this.step(S)) return null; const a = this.acts[p.id]; if (!a || p.off) return '';
    if (a.eyes) { const q = this.whom(S, a); look.set(q.x, 1.6, q.z); }
    if (!a.clip || t < a.from - 1e-6 /* the picture is still on its way to that step */) { this.time = 0; return ''; } this.time = Math.max(0, t - a.from); return a.clip;
  }
  /** match time until which he may finish what his hands said about the play */
  hush(p: Pl) { return this.at + this.between(TALK.HUSH, p.id, 4); }

  /** The whistle, not the foul: with an advantage in between they are two moments. Who has something to say about it */
  private begin(S: Sim, s: SetPiece) {
    const { by, on, sev } = S.foul!; this.set = s; this.at = S.now - S.phaseT; this.next = -9; this.acts = [];
    this.level = S.shown || sev >= TALK.BAD ? 2 : sev >= TALK.HARD || s.kind === 'penalty' ? 1 : 0;
    const far = (q: Pl) => hypot(q.x - by.x, q.z - by.z), near = (side: Pl, who: Role) => S.mates(side.team).filter((q) => q !== side && q.idx && far(q) < this.reach(S, who)).sort((a, b) => far(a) - far(b));
    const cast = (p: Pl, who: Role, late = 0) => { this.acts[p.id] = { who, due: this.at + this.between(TALK.SOON[who], p.id, 1) + late, clip: '', from: 0, n: 0, seen: this.at, face: p.face, eyes: false }; };
    for (const p of S.ps) if (p.idx && this.dice(p.id, 2) < TALK.FAR) cast(p, 'far');
    near(on, 'friend').slice(0, TALK.FRIENDS[this.level]).forEach((p, i) => cast(p, 'friend', i * TALK.NEXT));
    if (this.level) near(by, 'pal').slice(0, 1).forEach((p) => cast(p, 'pal'));
    cast(by, 'by'); cast(on, 'on');
  }
  /** so near to the culprit he has to be, m */
  private reach(S: Sim, who: Role) { return who === 'pal' && S.shown === 2 ? TALK.RED : TALK.NEAR[this.level]; }
  /** '' = there is nothing for him now, he waits */
  private choose(S: Sim, p: Pl, a: Act, t: number) {
    const by = S.foul!.by; if ((a.who === 'friend' || a.who === 'pal') && hypot(p.x - by.x, p.z - by.z) > this.reach(S, a.who)) return '';      // he has run on meanwhile: nobody complains from far away
    const side = bearing(p, by), still = hypot(p.vx, p.vz) < TALK.STILL, taken = (n: string) => this.acts.some((q) => q && q.clip && bare(q.clip) === n && t - q.from < CLIPS[n].dur);
    const fits = (n: string) => (n === 'g_point' ? Math.abs(side) < TALK.AHEAD : (n !== 'g_hips' && n !== 'g_wipe') || still), n = (a.n ? AGAIN[a.who]! : SAY[a.who][this.level]).find((n) => fits(n) && !taken(n));
    return !n ? '' : (n === 'g_point' ? side > 0 : this.dice(p.id, 5 + a.n) < 0.5) ? n + '_M' : n;
  }
  /** The man he has hit looks at the culprit unless it was a bad one, everybody else who complains at the referee. Whoever has him behind his back keeps his eyes on the ball */
  private whom(S: Sim, a: Act) { return a.who === 'on' && this.level < 2 ? S.foul!.by : S.refs[0]; }
  private between([a, b]: number[], id: number, k: number) { return lerp(a, b, this.dice(id, k)); }
  /** the same man says the same thing at the same moment in the same match */
  private dice(id: number, k: number) { const x = Math.sin(id * 12.9898 + Math.round(this.at * 60) * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); }
}
