import type { Tell } from './tell.ts';

export interface Btn { down: boolean; pressed: boolean; released: boolean; t: number }
/** with the ball: pass, through, shoot, lob - without it: tackle (shoulder), slide, change (player), dummy (lets a pass run on). holdThrough: a long pass press becomes a through ball (gamepad). A recording has one bit for each of them in this order: new ones go to the end */
export const BTNS = ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change', 'dummy'] as const;
export type BtnName = (typeof BTNS)[number];
export type Input = { mx: number; mz: number; sprint: boolean; holdThrough: boolean } & Record<BtnName, Btn>;
export const newBtn = (): Btn => ({ down: false, pressed: false, released: false, t: 0 });
export const newInput = (): Input => ({ mx: 0, mz: 0, sprint: false, holdThrough: false, pass: newBtn(), through: newBtn(), shoot: newBtn(), lob: newBtn(), tackle: newBtn(), slide: newBtn(), change: newBtn(), dummy: newBtn() });

export type Role = 'GK' | 'DF' | 'MF' | 'FW';
/** his place in the formation: keeper, centre-back, full-back, wing-back, wide and central midfielder, the man in front of the back line, winger, striker */
export type Post = 'gk' | 'cb' | 'fb' | 'wb' | 'wm' | 'cm' | 'dm' | 'wf' | 'st';
export type PState = 'move' | 'kick' | 'slide' | 'block' | 'charge' | 'down' | 'jump' | 'dive' | 'hold' | 'throw' | 'emote' | 'trick';
export type KickKind = 'pass' | 'through' | 'lob' | 'cross' | 'shot' | 'clear' | 'header' | 'volley' | 'bicycle' | 'gkthrow' | 'gkkick' | 'throwin' | 'chip';
/** dribbling tricks: roulette, step-over cut, rainbow flick, drag-back, dropped shoulder, ball past him on one side and round him on the other, between his legs, a shot that is none */
export type Trick = 'spin' | 'step' | 'flick' | 'drag' | 'feint' | 'push' | 'nutmeg' | 'sham';
/** how he means to get past somebody, made up when the trick begins. His own directions: along `Pl.trickH`, and to the left of it */
export interface Ploy {
  /** the man it is meant for, and whether he falls for it */ on: Pl | null; sold: boolean; /** a man who has read it: he holds the way and puts a foot in as soon as the ball is within his reach */ read: Pl | null; /** the side he goes past him himself: 1 = his own left, -1 = right, 0 = straight on */ side: number;
  /** where it began, how fast he was, how far to the side he has to be when he is level with the man, and after how many seconds that is */ x: number; z: number; pace: number; wide: number; level: number;
  /** the ball is on its way past the man, no foot holds it, and the spin that brings it back in, m/s2 */ free: boolean; spin: number;
  /** seconds into a rainbow at which his heel had the ball, -1 = not yet */ heel: number; /** where he looks while he pretends to shoot */ aim: number; /** and that is over: he is on his way with it */ away: boolean;
  /** men of a person whom it has sold in the very step in which they could still go in, or just had: see `surprised` in tricks.ts */ early: Pl[];
}
/** what the computer would rather do, on both sides alike; 1 = neutral. Only what it chooses: nobody runs or strikes any better for it */
export interface Style { press: number; flair: number; shots: number; direct: number }

/** what of the boot meets the ball: the side of it that looks at his other foot, the instep, or the side that looks away */
export type Part = 'inside' | 'laces' | 'outside';
/** at = contact, tot = back in balance, both in seconds of the action's own clock */
export interface KickPlan { kind: KickKind; at: number; tot: number; done: boolean; power: number; ax: number; az: number; target: Pl | null; hot: boolean; fine: number; /** a header to a team-mate or simply away, not a strike at goal */ plain?: boolean; heel?: boolean; /** a keeper bowls it along the turf */ roll?: boolean; /** where a ball in the air is met */ cx?: number; cy?: number; cz?: number; /** and where his body has to be for it */ bx?: number; bz?: number; /** placed with the inside of the foot */ placed?: boolean; /** only the arrow for the corner has turned him away from the goal: no flick (`swung` in strike.ts) */ swung?: boolean; /** with what of the boot, once the leg swings */ part?: Part; /** a shot by foot that has left it: how much of him goes on after the ball, 0..1.3, and how little balance he had, 0..1 */ drive?: number; forced?: number; /** struck out of his own first touch */ own?: boolean; /** struck as it arrives */ first?: boolean; /** seconds he has spent on getting round with the ball before the leg swings; `Pl.t` is negative meanwhile */ wait?: number; /** the other man got there first in the air: how hard he was bumped */ lost?: number }

/** what a keeper does about a ball: scoop/basket/high = stands behind it, low/mid/top = dives, tip = back over the bar, block = with his body, or spread and beaten, leg = with a boot, smother = at the feet, punch/claim = crosses */
export type SaveKind = 'scoop' | 'basket' | 'high' | 'low' | 'mid' | 'top' | 'tip' | 'block' | 'smother' | 'punch' | 'claim' | 'leg';
/** hit = seconds from take-off to the ball, (x,y,z) = where the hands meet it, (px,pz) = where the body is then, land = when it is back on the grass */
export interface Save { kind: SaveKind; side: number; hit: number; x: number; y: number; z: number; x0: number; z0: number; px: number; pz: number; land: number; out: 'catch' | 'parry' | 'tip' | 'miss'; done: boolean; shot: boolean; /** along the grass, from where he lies already (scramble.ts) */ again?: boolean }
/** blow that sent somebody down: direction, strength, low = legs taken away */
export interface Blow { x: number; z: number; s: number; low: boolean }

/** how a man feels a rival at his side. shoulder.ts writes it; his legs, his boots and his trunk read it. All directions are those of the pitch */
export interface Rub {
  /** the man he is body to body with, for how long, the unit vector to him and how far it is, middle to middle */ foe: Pl | null; t: number; x: number; z: number; d: number; /** the way the two of them go */ ux: number; uz: number;
  /** how much body there is in it, 0..1 */ press: number; /** who moves whom: -1 he is pushed off .. 1 he pushes */ edge: number;
  /** he puts his weight on him, 0..1 */ lean: number; /** arm out, body between rival and ball, 0..1 */ hold: number;
  /** balance, 1 = rock solid: pushes and blows eat it, running free brings it back */ poise: number; /** match time at which he last lost his feet */ fell: number;
  /** his boots right after a blow, 0 = no grip .. 1 */ grip: number; /** what the rival adds to the way his legs carry him, m/s */ px: number; pz: number;
  /** the blow he still feels, direction times strength */ jx: number; jz: number;
  /** the ball goes to the foot away from the rival: -1 right .. 1 left */ far: number;
  /** he closes in on somebody at his side and feels for him with his hand, 0..1. Before there is a `foe`, x, z and d are those of that man; nothing but his arm goes by it */ arm: number;
  /** he has the ball and digs his feet in against the weight that has just come on him, 0..1: a step or two, no longer */ dig: number;
}
export const newRub = (): Rub => ({ foe: null, t: 0, x: 0, z: 0, d: 1, ux: 0, uz: 1, press: 0, edge: 0, lean: 0, hold: 0, poise: 1, fell: -9, grip: 1, px: 0, pz: 0, jx: 0, jz: 0, far: 0, arm: 0, dig: 0 });

/** taking a pass: with what, in how many seconds (negative = since then) and where */
export interface Trap { part: 'chest' | 'thigh' | 'foot'; left: boolean; dt: number; x: number; y: number; z: number; done: boolean }

/** a man's last steps, a ring of x, z, vx, vz: where the newest is and how many count */
export interface Steps { at: Float64Array; last: number; n: number }

export interface Pl {
  /** what others can have seen of him; sight.ts writes and reads it */ steps?: Steps;
  id: number; team: 0 | 1; idx: number; role: Role; post: Post; fx: number; fz: number; /** what he can do (ability.ts): the same for everybody but the keepers, and for both of those, at every difficulty. `skill` is the same for the keepers as well */ speed: number; skill: number; power: number; /** his strong foot is the left one. False for everybody; the tools turn a man round with it to see the other side of a movement */ left: boolean;
  x: number; z: number; vx: number; vz: number; face: number;
  /** running cycle, 0 = left foot lands, 0.5 = right foot lands */
  ph: number;
  wx: number; wz: number; run: boolean;                       // wish direction (unit*magnitude) + sprint
  state: PState; t: number; clip: string; clipRate: number; lock: number;
  kick: KickPlan | null; save: Save | null; blow: Blow | null; cool: number; think: number; /** where he can meet the loose ball */ tx: number; tz: number; /** the way he faces while he kicks */ aim: number; trap: Trap | null; lookBall: boolean;
  yellow: number; fouls: number; off: boolean; /** sent off: seconds since the red card while he walks away, 0 = gone */ leave: number; react: number; jx: number; jz: number; shuffle: boolean; slideHit: boolean; pressT: number; ownT: number; juke: number; cut: number; shield: number;
  trick: Trick; trickCd: number; trickH: number; trickF: number; /** only during a trick, see tricks.ts */ ploy?: Ploy; runT: number; daze: number;
  /** seconds since he jumped over somebody on the ground, 0 = both feet belong to the turf */ leap: number;
  /** body to body with a rival */ rub: Rub; /** the same in one number: how hard, + = the rival is on his own left */ shove: number; /** the man his shoulder is meant for */ prey: Pl | null;
  /** a nasty one: seconds he stays down holding his leg */ hurt: number;
  /** he goes up for this high ball instead of waiting for it to drop */ up: boolean;
}
export interface Shot { by: Pl; t: number; on: boolean; fine: boolean; dist: number; pen: boolean }
export interface Ball { /** available stretch at this contact with the back net, metres */ netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; /** sideways pull of the spin, m/s2 */ curl: number; /** + = back spin holds it up, - = top spin drags it down, m/s2 */ lift: number; /** struck dead in the middle: how far it wobbles, m */ wob: number; owner: Pl | null; last: Pl | null; lastTeam: 0 | 1; hot: number; target: Pl | null; shot: Shot | null; air: number }

/** how to get the ball to somebody: landing point, seconds, launch speed, m = seconds in hand over the quickest opponent */
export interface Route { x: number; z: number; t: number; v: number; air: boolean; m: number; /** into the space in front of him, not to his feet */ into?: boolean }

export type Phase = 'intro' | 'kickoff' | 'play' | 'dead' | 'setpiece' | 'goal' | 'half' | 'full';
export type SetKind = 'kickoff' | 'throwin' | 'corner' | 'goalkick' | 'freekick' | 'penalty' | 'drop';
export type Why = 'foul' | 'offside' | 'backpass' | 'second' | 'handball' | 'danger' | 'delay' | 'eight' | 'ref' | '';

export interface SetPiece { kind: SetKind; team: 0 | 1; x: number; z: number; taker: Pl; ready: boolean; why: Why; indirect: boolean; t: number; /** the wall: middle, the way it looks, how many men, and who they are */ wall?: { x: number; z: number; a: number; n: number; men?: Pl[] } }
/** kicks from the penalty mark: end = goal used (sign of x), how = what has become of the ball so far, since = when a hand got to it */
export interface Shootout { kicks: [boolean[], boolean[]]; first: 0 | 1; turn: 0 | 1; order: [Pl[], Pl[]]; end: number; stage: 'set' | 'flight' | 'after' | 'over'; t: number; won: 0 | 1 | -1; how: PenHow | ''; since: number }
/** how a kick from the mark ends */
export type PenHow = 'goal' | 'save' | 'post' | 'over' | 'wide';
/** what decided it. Beaten: wrong side, on the right side but short, late, gone too soon and seen, rooted to the spot. Saved: well timed, read, expected, waited for */
export type PenWhy = '' | 'wrong' | 'short' | 'late' | 'early' | 'stood' | 'timed' | 'read' | 'habit';
/** the duel at the mark [14], from the whistle until the ball has been dealt with. Sides run along the goal line, -1 .. 1 in z */
export interface Duel {
  taker: Pl; gk: Pl; /** which goal, sign of x */ end: number; /** which shoulder the lens looks over: never the one he runs up from */ lens: number;
  /** where the taker looks: his body gives it away */ look: number; /** where the ball will go */ aim: number; /** what the keeper makes of the taker's body, and the taker of the keeper's */ gkSees: Tell; takerSees: Tell;
  /** a computer's taker: how long before the strike his body opens, whether it lies, whether he has checked the keeper */ tell: number; fake: boolean; saw: boolean;
  /** the side the keeper goes for, null = on his toes, and since when */ side: number | null; at: number; /** a computer's keeper who cannot stand still: seconds after the whistle at which he steps over or back again. Infinity = he waits for the strike */ nerve: number;
  /** seconds since the strike, -1 before it, and its match time */ t: number; hit: number; /** he has made his move */ gone: boolean;
  /** struck in the green */ fine: boolean; why: PenWhy;
}

/** referee and his two assistants */
export interface Official { x: number; z: number; vx: number; vz: number; face: number; clip: string; t: number; ph: number }

export type Ev =
  | { e: 'kick'; kind: KickKind; p: Pl; power: number; hot: boolean; /** how fast the ball leaves him, m/s: by the end of the step somebody may have stopped it already */ v?: number } | { e: 'goal'; team: 0 | 1; by: Pl; own: boolean; hot: boolean; dist: number; how: KickKind; pen: boolean }
  | { e: 'save'; gk: Pl; caught: boolean; hot: boolean; by: Pl | null; kind: SaveKind; /** how he has met it, `kind` is only the movement: 'tip' = with the fingers of one glove. Left out = nobody has said, as in films from before */ out?: Save['out'] } | { e: 'post'; hot: boolean; /** it was the bar, not a post or the corner where they meet. Left out = nobody has looked, as in films from before */ bar?: boolean } | { e: 'bounce'; v: number } | { e: 'net' } | { e: 'board' }
  | { e: 'block'; p: Pl; by: Pl; v: number; hot: boolean } | { e: 'clash'; p: Pl; on: Pl; s: number } | { e: 'slide'; p: Pl } | { e: 'leap'; p: Pl; ball: boolean } | { e: 'tackle'; p: Pl; on: Pl; hard: boolean; s: number } | { e: 'foul'; by: Pl; on: Pl; why: Why; sev: number } | { e: 'playon'; by: Pl; on: Pl } | { e: 'advantage'; team: 0 | 1; x: number; z: number } | { e: 'advback' } | { e: 'card'; p: Pl; card: 1 | 2; second: boolean }
  | { e: 'offside'; p: Pl; line: number; team: 0 | 1; /** seconds since the pass */ ago: number } | { e: 'infringe'; p: Pl; why: Why } | { e: 'count'; n: number } | { e: 'added'; n: number } | { e: 'nogoal'; why: Why } | { e: 'steal'; p: Pl }
  | { e: 'set'; kind: SetKind; team: 0 | 1; why: Why } | { e: 'whistle'; n: number } | { e: 'phase'; p: Phase } | { e: 'miss'; by: Pl; close: boolean; pen: boolean } | { e: 'lastminute' } | { e: 'extra' } | { e: 'land'; p: Pl; v: number } | { e: 'trap'; p: Pl } | { e: 'juke'; p: Pl } | { e: 'touch'; p: Pl; v: number }
  /** a man draws back his leg for a storm shot */
  | { e: 'wind'; p: Pl } | { e: 'trick'; p: Pl; kind: Trick } | { e: 'beat'; p: Pl; on: Pl; kind: Trick } | { e: 'perfect'; p: Pl; air: boolean; pen: boolean } | { e: 'ready'; team: 0 | 1 } | { e: 'chain'; p: Pl; n: number }
  /** he has done something with a full meter that has earned its one gust (gust.ts). The kick or the tackle itself has been told before */
  | { e: 'gust'; p: Pl; kind: 'through' | 'cross' | 'tackle' | 'cut' }
  | { e: 'shootout' } | { e: 'so'; team: 0 | 1; by: Pl; gk: Pl; ok: boolean; how: PenHow; why: PenWhy; fine: boolean; last: boolean } | { e: 'sowin'; team: 0 | 1 };
