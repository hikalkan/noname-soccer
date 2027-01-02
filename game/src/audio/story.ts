// what there is to tell: it reads the events of the match and makes news of them. An attack is a story, as in the old game: a counter, a through ball, a cross, a man alone with the keeper open it, the shot goes on with it, and save, post, miss, block, tackle or goal end it. Both sides are told with the same words. It only looks at the match and never touches it; what it remembers of one is forgotten with it
import { AWAY, breaking } from '../game/breakaway.ts';
import { F } from '../game/field.ts';
import { RUN } from '../game/penalty.ts';
import type { Side } from '../game/people.ts';
import type { Sim } from '../game/sim.ts';
import type { Ev, KickKind, PenWhy, Pl, Route, SetKind, SetPiece } from '../game/types.ts';
import { AGAIN, CORNERED, CRIES, GEMS, HEROIC, LIVE, ONE_TWO, OVERHEAD, PALMED, PRESSING, RECALLED, RESCUED, ROARS, TWICE, URGENT, VOLLEYED, WOODEN, facts, type Fact, type Kind } from './lines.ts';
import { BREATH, RULES, type About, type As, type News } from './commentator.ts';      // the two know each other: nothing of it is asked before a match runs

/** one attack; big = he should score from there */
interface Attack { team: number; t: number; big: boolean }
/** the shot on its way, or on its way until a moment ago; free = straight from a free kick, near = from one he has announced as a danger, over = over the heads of the wall, bent = curled, hard = with everything he has, fine = struck cleanly, second = off the keeper or the frame a moment ago. via = who has turned it since: a man in its way, then it is no longer his work where it goes, or the keeper or the frame, then it is his but no neat finish */
interface Strike { team: number; t: number; story: Attack; how: KickKind; free: boolean; near: boolean; over: boolean; bent: boolean; pen: boolean; hard: boolean; fine: boolean; second: boolean; via?: 'man' | 'frame' }
/** a pass out of play, no restart: who has played it, how far up he stood then (m towards the goal he attacks), and when */
interface Pass { by: Pl; x: number; t: number }
/** The saves of one keeper right behind each other: off his gloves to the next shot, or by way of the corner. time = by the clock of the match, that stands still until the corner is taken. n = how many shots he has stopped in this very attack, now and shot = the last of them. on = that attack has not stopped since: the ball is not dead, and none of his own side has had it */
interface Run { team: number; time: number; n: number; now: number; shot: object | null; on: boolean }
/** least = a sentence this long there always is, however little time there seems to be. later = how much time there is shows only when he begins: until then the ball is safe, or he waits for the right moment anyway */
type Told = News & { least?: number; later?: boolean; /** and in front of a goal there is none that takes longer than the match leaves him */ wary?: boolean; /** no sentence longer than this while the ball is crowded(): there has to be one in every language */ knock?: number; /** it says how something has ended: still open when his time for it is up, it is left out and not guessed at */ firm?: boolean; /** no sentence longer than this either, and that is asked again when he opens his mouth: seconds until something begins that he must not talk into */ spell?: () => number };
const NONE: Told[] = [], DIVE = new Set(['low', 'mid', 'top', 'tip']), STRIKES = new Set<KickKind>(['shot', 'volley', 'bicycle', 'header', 'chip']), hypot = Math.hypot;
/** metres: closer to the frame than this is by inches, and just wide. From here a shot is a big chance, and from here it is a long one */
const INCHES = 0.6, NEAR = 1, BIG = 14, LONG = 23;/** seconds an attack stays one story, those a ball off the keeper or the frame stays a second one, and the sentence there always is for a save or a post, however close the next man is, and for a man alone with the keeper who is not shooting yet */
const FRESH = 8, SECOND = 3, SHORT = 1.32;
/** seconds the plainest word for the post takes, "Direk!" or "The post!", and metres from a loose ball at which a man is next to it */
const KNOCK = 0.92, BESIDE = 2;
/** and when he is about to meet it: so near they pass each other, metres, in so many seconds at most */
const BRUSH = 0.6, SOON = 0.12;
/** seconds a cross or a corner stays in the air, a header on its way included. With such a ball in his hands the keeper has to land and look up first: so long nobody can score, whatever threat() says of the men around him */
const CROSS = 4, LANDING = 2.1;
/** seconds of silence after which even a ball that rolls into his arms is worth a word */
const LULL = 8;
/** passes in a row that are worth a word when they come forward, and those that are possession. He tells how it stands so many seconds after the kick-off at the earliest, and only when nobody has just won the ball: what comes of that is worth more */
const PASSES = 3, KEPT = 5, SETTLED = 40, CALM = 3;
/** metres from the middle at which the last third begins. A move flows as long as a pass takes no more than TEMPO seconds on average. From PUSH m/s up the pitch on it is an attack, as quick as a counter has to be (22 m in 5.5 s) */
const THIRD = 17.5, TEMPO = 3.5, PUSH = 4;
/** seconds for which a pass that has come to him is still what everybody has just seen, and metres from the middle in his own half from which on a lost ball burns at once: no word about the passing there. Nor beyond the halfway line, however short the sentence is in his language: from there on the attack may come before any of them is over */
const SEEN = 2, DEEP = 12;
/** a ball to somebody up there is on with so many seconds in hand, along the grass and through the air: the least the computer plays one in behind for (behind() in choices.ts). RUNS = so many metres in front of a runner it may come down (runInto() in sim.ts) */
const GRASS = 0.06, AIR = 0.3, RUNS = 15;
/** A one-two: the other man plays it back so many seconds after he has got rid of it, has it with him so soon after that, and so many metres further up. Two quick passes on the spot are none, nor is a ball laid back. As small talk it is told up to so many metres beyond the middle: he cannot be in front of the goal from there before it is over */
const WALL = 1.8, RETURN = 2, RAN = 4, AHEAD = 5;
/** seconds between two saves in one attack that are told as one thing */
const DOUBLE = 4;
/** they get forward with it: only true so many metres from where they have won it */
const GAINED = 8, FORWARD: readonly string[] = ['ilerliyor'];
/** a good strike, m/s, and the seconds it takes: as the ball comes, with it at his feet, the run-up to a dead ball, and before that until it has been placed. From further out than RANGE he first carries it closer, STRIDE m/s */
const PACE = 32, FLICK = 0.13, SWING = 0.19, RUNUP = 0.4, PLACED = 1.3, RANGE = 34, STRIDE = 8;
/** out of a keeper's hands into the feet of the wrong man: seconds for the throw, m/s */
const THROW = 0.32, THROWN = 12;
/** metres in front of the middle of him at which a keeper gets his gloves to a shot (FLANK.AHEAD in keeper.ts) */
const GLOVES = 0.25;
/** seconds before the line at which nobody stops any more, and m/s towards his own goal at which a defender takes a loose ball in with him */
const STUCK = 0.3, HEADLONG = 4;
/** a free kick: as near to a man of the wall, seen from above, it is over him and not beside him, metres; the top of his head; and from so much spin on it is bent, m/s2: a driven one gets less (BEND in freekick.ts) */
const ABOVE = 0.4, HEADS = 1.95, BENT = 2.5;
/** What he says of the wall is over when the ball is struck. SET = the computer strikes it no sooner than so many seconds after they have been put there. Nobody knows what a person will do: as long as he has not touched a button there is time for one of the short ones, CALL seconds */
const SET = 1.4, CALL = 1.2;
/** seconds after which a card is an old one, with somebody standing at the dead ball or in play */
const BOOKED = 2;
/** they are only setting out: not true of a side whose attack is still going on, be it by a corner */
const SETTING: readonly string[] = ['atağa kalkıyor', 'push forward'];
/** seconds after which a side that comes forward is called by its colour once more, however many other ways there are left to tell it */
const NAMED = 90;
/** metres from the goal within which an attack that goes on and on is a danger by itself, and the calls that would claim a clear chance there: the way is not open */
const SIEGE = 26, CLEAR: readonly string[] = ['fırsat', 'Gol şansı', 'pozisyon', 'Pozisyon', 'Kale göründü', 'chance', 'Chance', 'in sight'];
/** asked of the man on the ball: not while nobody has it */
const ASKING: readonly string[] = ['Vurur mu', 'Will he shoot'];
/** good defending: not what a man does who wins the ball in front of the goal he attacks */
const GUARD: readonly string[] = ['savunma', 'defending'];
/** a kick from the mark has been decided: its ball changes nothing any more */
const spent = (S: Sim) => S.so?.stage === 'after' || S.so?.stage === 'over';
/** seconds until the man who has the ball has run over the goal line with it, the way the two of them go now: that is a goal as well, and one of his own if it is his net */
const carried = (S: Sim) => { const b = S.ball, o = b.owner; if (!o || S.inHands(o)) return Infinity; const e = Math.sign(b.x), q = o.ownT > 0.1 /* until then it still has the pace it has come with */ && b.vx * e > o.vx * e ? b : o, t = Math.max(0, F.HX + F.BALL - Math.abs(b.x)) / Math.max(0, q.vx * e); return Math.abs(b.z + q.vz * t) < F.GW ? t : Infinity; };
/** seconds until this ball is over the line, if that is where it goes: in a goal, off its frame or close past it. One that dances on the line can drop in at any moment, and whoever runs over it with the ball cannot stop any more STUCK s before */
const flight = (S: Sim) => { const b = S.ball; if (S.phase !== 'play' || spent(S)) return Infinity; if (b.owner) { const t = carried(S); return t < STUCK ? t : Infinity; } if (Math.abs(b.x) > F.HX - 0.5 && b.vx * Math.sign(b.x) > -3 && Math.abs(b.z) < F.GW && b.y < F.GH) return 0; const at = S.reach(Math.sign(b.vx) * (F.HX + F.BALL)); return at && Math.abs(at.z) < F.GW + 1 && at.y < F.GH + 1 ? at.t : Infinity; };
/** in less than a second it is there */
const coming = (S: Sim) => flight(S) < 0.8;
/** it burns in front of a goal: no time for small talk */
const burning = (S: Sim) => { const b = S.ball; return S.phase === 'play' && b.owner?.idx !== 0 && Math.abs(b.x) > F.HX - 24 && Math.abs(b.z) < F.BOXZ; };
/** it burns, or nobody has the ball and the next touch may bring it there: a cross that is still out on the wing */
const restless = (S: Sim) => burning(S) || (S.phase === 'play' && !S.ball.owner);
/** it runs loose right between the posts and somebody is next to it, of either side: it only has to come off his boot or his knee and it is in. threat() knows nothing of that, it asks who can strike the ball and who runs it in */
const crowded = (S: Sim) => { const b = S.ball; return S.phase === 'play' && !b.owner && Math.abs(b.x) > F.HX - F.SIXX && Math.abs(b.z) < F.GW && S.ps.some((p) => p.idx && !p.off && hypot(p.x - b.x, p.z - b.z) < BESIDE); };
/** and in the next few frames he will have touched it, the way the two of them go now. A defender has no time to choose where it goes then: a save is none yet */
const brushed = (S: Sim) => { const b = S.ball; return crowded(S) && b.y < 2.3 && S.ps.some((p) => { if (!p.idx || p.off || p.cool > 0) return false; const x = p.x - b.x, z = p.z - b.z, vx = p.vx - b.vx, vz = p.vz - b.vz, t = Math.min(SOON, Math.max(0, -(x * vx + z * vz) / (vx * vx + vz * vz || 1))); return hypot(x + vx * t, z + vz * t) < BRUSH; }); };
/** outfield defenders between x and the goal this team attacks */
const back = (S: Sim, team: number, x: number) => S.ps.filter((q) => q.team !== team && q.idx && !q.off && q.state !== 'down' && q.x * S.dir[team] > x).length;
/** nobody but the keeper on the way from here to the goal this team attacks, w m to either side and more the further it is */
const free = (S: Sim, team: number, x: number, z: number, w: number) => { const dx = S.goalX(team) - x, l = hypot(dx, z); return !S.ps.some((q) => { if (q.team === team || !q.idx || q.off || q.state === 'down') return false; const a = ((q.x - x) * dx - (q.z - z) * z) / l; return a > 0.6 && a < l && Math.abs((q.x - x) * z + (q.z - z) * dx) / l < w + a * 0.12; }); };
/** Somebody is on up there: a ball to his feet or into his run gets to him in their last third before any of the others. Whether it will be played nobody knows, but everybody in the stands sees that it can be, and what comes of it is worth more than a word about the passes before */
const onward = (S: Sim, p: Pl) => { const d = S.dir[p.team], on = (r: Route) => r.x * d > THIRD && r.m > (r.air ? AIR : GRASS); return S.ps.some((q) => q.team === p.team && q !== p && !!q.idx && !q.off && q.state === 'move' && q.x * d > THIRD - RUNS && !S.rules.beyond(q) && (on(S.runInto(p, q, 0.7)) || on(S.route(p, q)))); };
/** behind the goal line, past the frame: a corner, if the keeper touched it last */
const behind = (S: Sim) => { const b = S.ball, at = b.owner ? null : S.reach(Math.sign(b.x) * (F.HX + F.BALL)); return !!at && at.t < 1 && (Math.abs(at.z) > F.GW + 0.3 || at.y > F.GH + 0.3); };
/** the side that attacks the goal this ball is at */
const end = (S: Sim) => (Math.sign(S.ball.x) === S.dir[0] ? 0 : 1);
/** over one of the lines */
const out = (b: { x: number; z: number }) => Math.abs(b.x) > F.HX + F.BALL || Math.abs(b.z) > F.HZ + F.BALL;
/** a free kick d metres from the goal that can go straight in */
const menacing = (s: SetPiece, d: number) => !s.indirect && d < 30 && Math.abs(s.z) < 18;
/** does the ball that has just been struck fly over the heads of these men? Where they stand proves nothing: it may go round them, or under their boots when they jump. The first of them it gets to decides */
const clears = (S: Sim, men: readonly Pl[]) => { const q = S.ghost(); for (let i = 0; i < 180; i++) { S.fly(q, 1 / 120, false); if (men.some((p) => !p.off && hypot(p.x - q.x, p.z - q.z) < ABOVE)) return q.y > HEADS; } return false; };
/** what can be said of a free kick on its way. The match always knows who stands in the wall; one without names, as a scene put up by hand has it, is taken at its word */
const flown = (S: Sim, wall: SetPiece['wall']) => (wall && !wall.men ? { over: true, bent: true } : { over: !!wall?.men && clears(S, wall.men), bent: Math.abs(S.ball.curl) > BENT });
/** seconds from here to the goal this side attacks */
const way = (S: Sim, team: number, x: number, z: number) => { const d = hypot(S.goalX(team) - x, z); return d / PACE + Math.max(0, d - RANGE) / STRIDE; };
/** seconds until it can be in, struck by a leg of this side that is going back already. pass = by the next man, off a ball that somebody is about to pass or to head on. Once the ball is dead he swings at nothing: that must not cost the shot that has just gone out its word */
const swung = (S: Sim, team: number, pass = false) => { let T = Infinity; if (S.phase === 'dead') return T; for (const p of S.ps) { const k = p.kick; if (k && p.team === team && p.state === 'kick' && !k.done && (k.plain || !STRIKES.has(k.kind)) === pass) T = Math.min(T, k.at - (S.set?.taker === p ? p.t : Math.max(0, p.t)) + (pass ? FLICK : 0) + way(S, team, k.cx ?? S.ball.x, k.cz ?? S.ball.z)); } return T; };
/** Nobody has the ball, and a leg of this side was on its way to it already: in a moment it has met it after all, or nothing but air. Once one of the others has it at his feet that leg comes too late (gets() in contest.ts) */
const swinging = (S: Sim, team: number) => !S.ball.owner && (swung(S, team) < Infinity || swung(S, team, true) < Infinity);
/** Seconds until this side can have scored, as the match stands. Nobody knows what they will do, this is the earliest: he shoots as soon as he has it, whoever gets to a loose ball strikes it as it comes, a defender loses it to the next man or runs into his own goal with it. What becomes of a ball on its way is another matter, that is flight() */
const threat = (S: Sim, team: number) => {
  const b = S.ball, s = S.set, o = b.owner, play = S.phase === 'play'; if (!(play || S.phase === 'dead' || S.phase === 'setpiece') || spent(S) || (play && out(b))) return Infinity; let T = swung(S, team); if (T < Infinity) return T;
  if (!play) { const pen = s?.kind === 'penalty'; return s?.team === team && (pen || (s.kind === 'freekick' && !s.indirect)) ? (S.phase === 'dead' ? Math.max(0, PLACED - S.phaseT) : pen && !S.manned(team) ? Math.max(0, S.aiHold - S.phaseT) /* a person at the spot need not wait */ : 0) + (pen ? RUN : RUNUP) + SWING + way(S, team, s.x, s.z) : T; }
  if (o) return Math.min(carried(S), way(S, team, b.x, b.z) + (o.team === team ? SWING : o.idx ? 0.25 + Math.max(0, nearest(S, team) - 1) / STRIDE + SWING : THROW + nearest(S, team) / THROWN + FLICK));
  const q = S.ghost(), e = S.dir[team], up = S.ps.filter((p) => !p.off && p.state !== 'down'), men = up.filter((p) => p.team === team && p.idx), home = up.filter((p) => p.team !== team && p.vx * e > HEADLONG); T = swung(S, team, true);
  for (let t = 0; t < Math.min(T, 2) && !out(q); t += 0.1) {
    const at = Math.max(FLICK, t) + way(S, team, q.x, q.z), there = (p: Pl) => p.cool <= t && S.eta(p, q.x, q.z) <= t + 0.05; if (q.y < 2.3) { if (at < T && men.some(there)) T = at; if (Math.abs(q.z) < F.GW) for (const p of home) if (there(p)) T = Math.min(T, t + (F.HX - q.x * e) / (p.vx * e)); }
    for (let i = 0; i < 3; i++) S.fly(q, 1 / 30, false);
  }
  return T;
};
/** seconds a sentence may take if a goal is to be called on time that falls in `T`: he may talk on into it, but not beyond the breath before the call (RULES.goal) */
const until = (T: number) => RULES.goal.wait - BREATH + T;
/** the same for one that begins now */
const room = (S: Sim) => until(Math.min(threat(S, end(S)), flight(S)));
/** and for one about something that has just happened. He takes a moment before he begins, and only who can get to the ball matters: for the end of its flight he waits anyway */
const ahead = (S: Sim, as: As) => until(threat(S, end(S)) - RULES[as].wait - 0.02);
/** nothing to guess any more: the ball is on its way to a goal, or the leg is going back for it. Who still swings at a ball the keeper has in his hands comes too late */
const struck = (S: Sim) => coming(S) || (!(S.ball.owner && S.inHands(S.ball.owner)) && swung(S, end(S)) < 0.8);
/** No sentence is longer than the match leaves time for, and that is asked again when he opens his mouth, if it is not at once: with a strike on its way he says nothing that is not over in time, and nothing at all about the shot before it. Only a goal, a break and the end are told whatever happens */
const timed = ({ fit = Infinity, least = 0, later, wary, knock, firm, spell = () => Infinity, ...n }: Told, S: Sim): News => {
  const t = S.now, { p, wait } = RULES[n.as]; if (p >= RULES.half.p) return n; const most = later ? fit : Math.min(fit, spell(), Math.max(least, ahead(S, n.as))), shot = n.about?.shot, past = () => !!shot && S.lastShot !== shot && coming(S), unsure = () => !!firm && !!n.about?.open();
  return wait ? { ...n, get fit() { return S.now === t ? most : past() || unsure() ? 0 : Math.min(most, spell(), struck(S) || (wary && restless(S)) ? room(S) : knock && crowded(S) ? knock : Math.max(least, room(S))); } } : { ...n, fit: most };
};
/** metres from a loose ball to the next man of this side who is on his feet */
const nearest = (S: Sim, team: number) => { const b = S.ball; let m = Infinity; for (const p of S.ps) if (p.team === team && !p.off && p.state !== 'down') { const l = hypot(p.x - b.x, p.z - b.z); if (l < m) m = l; } return m; };
/** whose ball it is, as the players see it too: his who has it, and a loose one is with the side that touched it last. A ball that has just been won off somebody's foot belongs to nobody for a moment, but the attack is over */
const whose = (S: Sim) => S.ball.owner?.team ?? S.ball.lastTeam;
/** Has he fouled somebody in the lunge that wins him the ball? He may take the man first or the ball first, and the whistle waits while there is an advantage, so it is asked again until the sentence is out. Once he is back on his feet his next challenge is a new one */
const unfair = (S: Sim, p: Pl) => { const from = S.now - (p.state === 'slide' || p.state === 'charge' ? p.t : 0); return () => S.foul?.by === p && S.foul.t > from; };
/** one goal can still change it all */
const tight = (S: Sim) => Math.abs(S.score[0] - S.score[1]) < 2;
/** and there are ten minutes left at most: what the keeper holds, a corner and a ball that is cleared weigh more now */
const decisive = (S: Sim) => S.period % 2 === 0 && S.minute > S.cap - 10 && tight(S);
/** The keeper has gone to one side and the penalty in on the other. The match also calls it wrong when he dives and the ball goes straight down the middle, or a little to his own side: then nobody has sent him the wrong way */
const fooled = (S: Sim, why?: PenWhy) => (why === 'wrong' || why === 'early') && Math.abs(S.ball.z) > F.GW / 3 && (S.pk?.side ?? 0) * S.ball.z <= 0;
/** how the match stands, for a quiet moment */
const score = (S: Sim): Told => { const [a, b] = S.score; return a === b ? { as: 'more', lines: [a ? 'level' : 'goalless'], facts: ['on'] } : { as: 'more', lines: ['team_lead'], side: a > b ? 0 : 1 }; };

export class Story {
  private attack: Attack | null = null; /** the one a corner starts */ private flag: Attack | null = null; private shot: Strike | null = null; private set: { kind: SetKind; indirect: boolean; near?: boolean; wall?: SetPiece['wall'] } | null = null;
  /** the attack a foot has just got in the way of, until somebody has the ball at his feet again or plays it on: a shot before that still belongs to it. And when either side has last struck the ball, shot or pass, or won it off the other */ private nicked: Attack | null = null; private played: [number, number] = [-9, -9];
  /** who has the ball, where he won it (m towards the goal he attacks) and when, and what has been made of it since */
  private side = -1; private from = 0; private since = 0; private box = false; private third = false; private swift = false; private passed = { team: -1, t: -9, /** a cross or a corner */ high: false }; private mess: number[] = []; /** the last kick-off, and when he last had news of a side coming forward */ private began = 0; private came = -9; /** passes the match had counted for this side before it won the ball */ private linked = 0;
  /** the passes since then that nobody has got a foot to: n = what the match had counted before the first of them, t = since when. One story: whether he has praised it already only the commentator knows (News.moot), an offer he had no silence for was no praise */ private move = { n: 0, t: 0 };
  /** when the keeper or the frame last sent a shot back, whose it was until one of the others has the ball at his feet, the goals he has told, and what he tells of the clock since the last kick-off: one story */ private back = -9; private again = -1; private goals = 0; private clock = {}; /** the yellow cards of the last whistle that had any, and when it was */ private yellow = { t: -9, n: 0 };
  /** the last save, with those right before it by the same keeper */ private run: Run | null = null; /** the shot a keeper has just beaten away, what there was to tell of it, and whether it has hit the frame since. Forgotten with the next touch of anybody else */ private glove: { gk: Pl; shot: object; news: Told; rang: boolean } | null = null;
  /** the last two passes, one right behind the other, and whether the last of them has come to somebody already */ private give: Pass | null = null; private take: Pass | null = null; private met = false;
  /** by side: how many of its shots the frame has kept out in this match, and the last of them. It is remembered to the end, however long that takes */ private wood: { n: number; shot: object | null }[] = [{ n: 0, shot: null }, { n: 0, shot: null }];
  /** The last minute had been called before this kick-off, so a goal has fallen since. Then the added time is news again, however the match stands, and he may still be telling that goal when it begins */ private afresh = false;

  hear(e: Ev, S: Sim): News[] { return this.news(e, S).map((n) => timed(n, S)); }
  private news(e: Ev, S: Sim): Told[] {
    const b = S.ball; if (b.last !== this.glove?.gk) this.glove = null; switch (e.e) {
      case 'phase': return this.phase(e.p, S);
      case 'kick': return this.kick(e.kind, e.p, e.power, e.hot, S);
      case 'touch': if (b.owner === e.p) return this.carry(e.p, S); this.turned(); return this.loose(S);
      case 'trap': case 'juke': return this.carry(e.p, S);
      case 'chain': { const on = this.carry(e.p, S); return this.side === e.p.team && this.passes(S) >= KEPT && S.now - this.came > 1 /* else that is how they came, he has just been told */ ? [{ as: 'talk', lines: ['passing'], facts: ['kept'], about: this.going(S, e.p.team), story: this.move, moot: true, plain: true, move: this.move }, ...on] : on; }
      case 'clash': return this.loose(S);
      case 'beat': return b.x * S.dir[e.p.team] < -10 ? NONE : [{ as: 'flair', lines: e.kind === 'drag' ? ['what_a_turn'] : e.kind === 'spin' ? ['skill_beat', 'what_a_turn'] : ['skill_beat'], facts: facts({ drag: e.kind === 'drag' }), about: this.going(S, e.p.team), story: this.live(S, e.p.team) }];
      case 'steal': return this.steal(e.p, S);
      case 'block': { const s = this.shot, near = S.shotFrom < 26; this.turned(); this.loose(S); return near ? [{ as: 'block', lines: ['blocked'], later: true, about: { shot: S.lastShot, open: () => room(S) < 0.75, gone: () => S.phase === 'goal' || coming(S) /* it only took a touch */ }, story: s?.story }] : NONE; }
      case 'save': return this.save(e, S);
      case 'post': { const bar = e.bar ?? (Math.abs(b.y - F.GH) < Math.abs(Math.abs(b.z) - F.GW)) /* the ball has already left the frame: only a guess, for an event that does not say */, live = S.so ? S.so.stage === 'flight' : S.phase === 'play' || !S.phaseT, again = live && this.knocked(S), lines: Kind[] = [bar ? 'bar' : 'post']; if (again) lines.push('wood_again'); this.rebound(S); if (this.glove && this.glove.shot === S.lastShot) this.glove.rang = true; return live ? [{ as: 'post', lines, best: again ? WOODEN : undefined, ease: again /* the shot has just been called, but if nobody gets to the ball there is time for it */, least: bar ? 1.6 : SHORT, knock: bar ? undefined /* nobody has recorded a short word for the bar */ : KNOCK, about: this.ball(S), story: this.shot?.story }] : NONE; }      // a dead ball may come back against it
      case 'miss': return this.miss(e, S);
      case 'goal': return this.goal(e, S);
      case 'so': return this.spot(e, S);
      case 'foul': { const at = S.now; return S.so || S.phase !== 'dead' || S.set?.kind === 'penalty' /* that is the news */ || !(e.sev > 0.62 || S.shown) ? NONE : [{ as: 'foul', lines: ['foul_hard'], facts: facts({ late: e.by.state === 'slide' && !e.by.slideHit }), about: { shot: null, open: () => false, gone: () => this.yellow.t === at && this.yellow.n > 1 /* two cards say it all */ } }]; }
      case 'card': return e.card === 1 ? this.card(e.p, S) : NONE;      // the red one is called when the referee holds it up
      case 'offside': return [{ as: 'offside', lines: ['offside'] }];
      case 'set': return this.whistle(e.kind, e.team, e.why === 'foul', S);
      case 'lastminute': return [{ as: 'last', lines: ['final_minutes'], ...(tight(S) ? { least: 1.7, best: PRESSING, then: [{ ...score(S), as: 'aside', about: this.quiet(S) }] } : { least: 2, never: PRESSING }), about: this.safe(S), story: this.clock }];
      case 'added': return S.period % 2 === 0 && (tight(S) || this.afresh /* it waits behind the goal he is still telling and is not lost */) ? [{ as: 'crunch', lines: ['added_time'], least: 1.8, wary: true, about: this.calm(S), story: this.clock }] : [{ as: 'added', lines: ['added_time'], later: true, about: { ...this.quiet(S), open: () => room(S) < 1.8 }, story: this.clock, moot: true }];
    }
    return NONE;
  }

  // ---- who the news is about, and when it is none any more
  /** the ball after a shot: he waits until it has made up its mind. It is on its way to the goal, or loose in front of it with an attacker there: he puts it in, or somebody else has it */
  private ball(S: Sim): About { return { shot: S.lastShot, open: () => struck(S) || room(S) < 1.2 }; }
  /** an attack: over as soon as the ball is dead, on its way to the goal or with the others */
  private going(S: Sim, team: number): About { return { shot: null, open: () => false, gone: () => S.phase !== 'play' || whose(S) !== team || coming(S) }; }
  /** a ball a keeper holds: true for as long as he has it, also when the whistle for half-time or the end goes with it in his arms, and no longer once he has let it go */
  private hands(S: Sim, gk: Pl): About { return { shot: null, open: () => false, gone: () => S.ball.owner !== gk }; }
  /** something by the way: not while it burns */
  private quiet(S: Sim): About { return { shot: null, open: () => false, gone: () => S.phase !== 'play' || burning(S) || coming(S) }; }
  /** the clock at the end of a match: it waits until nothing burns, and after the whistle it is no news any more */
  private calm(S: Sim): About { return { shot: null, open: () => burning(S) || struck(S), gone: () => S.phase === 'half' || S.phase === 'full' }; }
  /** the last minute has a sentence there always is, so it also waits while a goal could fall before that is over: a keeper with an attacker at his side has the ball, but not peace. Nor has a defender in front of his own goal: he may lose it again before the sentence is out. If it never stops, the time the clock has (RULES.last) runs out and it is told all the same */
  private safe(S: Sim): About { const calm = this.calm(S); return { ...calm, open: () => calm.open() || room(S) < 1.8 }; }
  /** a shot has come back: whoever gets it now has a chance of his own */
  private rebound(S: Sim) { this.back = S.now; this.again = end(S); if (this.attack) this.attack.big = false; if (this.shot) this.shot.via ??= 'frame'; }
  /** somebody it has only hit has sent the shot another way, or taken the pace off it */
  private turned() { if (this.shot) this.shot.via = 'man'; }
  private live(S: Sim, team: number) { const a = this.attack; return a && a.team === team && S.now - a.t < FRESH ? a : null; }
  /** the attack goes on or a new one begins */
  private go(S: Sim, team: number, big = false) { let a = this.live(S, team); if (a) { a.t = S.now; a.big ||= big; } else a = { team, t: S.now, big }; return (this.attack = a); }
  private tell(as: As, line: Kind[], S: Sim, team: number, o: { big?: boolean; fit?: number; facts?: Fact[] } = {}): Told { return { as, lines: line, facts: o.facts, fit: o.fit, about: this.going(S, team), story: this.go(S, team, o.big) }; }

  /** A shot has come off the frame: has another one of this side done so before? One that rings twice is one, a ball a defender has turned was no longer theirs, and the shoot-out is another matter */
  private knocked(S: Sim) {
    const s = this.shot, shot = S.lastShot; if (S.so || !s || !shot || s.via === 'man' || shot.by.team !== s.team || s.team !== end(S)) return false; const w = this.wood[s.team]; if (w.shot !== shot) { w.shot = shot; w.n++; } return w.n > 1;
  }
  /** somebody of this side has the ball: for his keeper the attack is over */
  private held(team: number) { if (this.run?.team === team) this.run.on = false; }

  // ---- the ball at somebody's feet
  private carry(p: Pl, S: Sim): Told[] { if (S.ball.owner === p) this.held(p.team); const news = this.feet(p, S); return this.returned(p, S) ? this.exchange(news, p, S) : news; }
  /** He has just got the ball back that he has given away, and has run on meanwhile. Asked once for every pass, when it comes to somebody: what he runs with the ball at his feet is no part of it. And none of the others has touched it on its way */
  private returned(p: Pl, S: Sim) {
    const a = this.give, b = this.take; if (!b || this.met || S.ball.owner !== p) return false; this.met = true;
    return S.phase === 'play' && a?.by === p && b.by !== p && b.by.team === p.team && !!b.by.idx && b.t - a.t < WALL && S.now - b.t < RETURN && p.x * S.dir[p.team] - a.x > RAN && S.chain[p.team] - this.move.n > 1;
  }
  /** A one-two takes the place of what he would say of this moment anyway: that they come forward, that he is in the area, that they keep it in front of the goal. Anything bigger goes before it. In midfield it is small talk like the passing: it waits for a silence, and it is left out where it could cost an attack its word */
  private exchange(news: Told[], p: Pl, S: Sim): Told[] {
    const t = p.team, x = S.ball.x * S.dir[t], n = news.find((n) => n.as === 'siege' || n.lines[0] === 'team_attack' || n.lines[0] === 'in_box'); if (n) { const told: Told = { ...n, lines: [...n.lines, 'give_go'], best: ONE_TWO, plain: false, move: this.move }; return news.map((q) => (q === n ? told : { ...q, plain: false } /* one moment, one answer: none of it is left to the stands */)); }
    if (news.some((q) => q.as !== 'talk' && q.as !== 'pulse') || S.so || x < -DEEP || x > AHEAD || back(S, t, THIRD) < 3 || this.live(S, t) || onward(S, p)) return news;
    return [{ as: 'talk', lines: ['give_go'], about: this.going(S, t), light: true, move: this.move }, ...news];
  }
  private feet(p: Pl, S: Sim): Told[] {
    const b = S.ball, t = p.team, x = b.x * S.dir[t], z = Math.abs(b.z); if (S.so || S.phase !== 'play' || b.owner !== p || !p.idx) return NONE; this.shot = this.nicked = null; const theirs = this.side === 1 - t && this.passed.team === 1 - t, cut = theirs && S.now - this.passed.t < 1.5 && x > -30, cross = theirs && this.crossed(S) && x < SIEGE - F.HX, story = this.live(S, 1 - t);
    if (this.side !== t) { this.swift = this.side < 0; this.won(S, t); if (this.attack?.team !== t) this.attack = null; } if (this.again !== t) this.again = -1;
    const dist = hypot(F.HX - x, z), left = back(S, t, x), a = this.live(S, t), into = x > F.HX - F.BOXX && z < F.BOXZ, entered = into && !this.box, up = x > THIRD && !this.third; this.box = into; if (up) this.third = true;
    const second = S.now - this.back < SECOND, as: As = second ? 'second' : 'danger', best = second || decisive(S) ? URGENT : undefined;
    if (!a?.big && dist > 8) {      // the way is open. Alone with the keeper he is only when the picture is about to say so too: with somebody at his shoulder, or on his way in front of the goal, it is a chance
      const chance = () => ({ ...this.tell(as, ['chance'], S, t, { big: true }), best });
      if (breaking(S, p)) { const solo = { ...this.tell('danger', ['one_on_one'], S, t, { big: true, facts: facts({ alone: !left }) }), least: SHORT /* he still has to look up: there is time for the shortest word for it */ }; return dist < 18 ? [chance(), solo] /* he may shoot at once, even while the commentator finishes another sentence. The latest counts, but once no word for it is short enough it is a chance all the same (Plan.spare) */ : [solo]; }
      if (dist < 32 && z < 13 && left < 3 && free(S, t, b.x, b.z, 2.2)) {
        if (dist < LONG || S.space(p.x, p.z, 1 - t) < AWAY) return [chance()];
        if (up) this.third = false; return NONE;      // nobody is near him, he only has to come closer: a second at most, and until then no sentence that would still be going on
      }
    }
    if (a?.big && left < 3) { const k = S.gk(1 - t), out = F.HX - k.x * S.dir[t]; if (out > 7 && hypot(k.x - p.x, k.z - p.z) < 12) return [{ ...this.tell('danger', ['keeper_out'], S, t, { fit: 1.7 }), sequel: true }]; }
    if (!a?.big && dist > 7 && dist < 18 && z < 10 && left < 5 && S.space(p.x, p.z, 1 - t) > 1.3 && free(S, t, b.x, b.z, 0.5)) return [{ ...this.tell(as, ['chance'], S, t, { big: true, fit: 1.5 }), best }];
    const took = S.now - this.since, fast = !this.swift && this.from < 0 && took > 1 && took < 5.5 && x - this.from > 22, many = () => S.ps.filter((q) => q.team === t && q.idx && !q.off && q.x * S.dir[t] > x - 8).length > 2;
    if (fast && x > 0 && x < F.HX - 18 && left < 4) { this.swift = this.third = true; return [this.tell('build', ['counter'], S, t, { facts: facts({ broke: 1, thin: left < 3, many: many() }) })]; }
    if (entered && dist < 20) return [this.tell('build', ['in_box'], S, t, { fit: 1.6 })];
    if (up) {      // they come forward: who, or how they have got there
      const n = this.passes(S), lines: Kind[] = ['team_attack']; this.came = S.now; if (n >= PASSES) lines.push('passing'); if (fast) lines.push('counter'); if (cut) lines.push('intercept');
      const come: Told = { as: 'build', lines, never: a || (this.again === t && S.now - this.back < FRESH) ? SETTING : undefined, facts: facts({ kept: n >= KEPT, many: fast && many() }), side: t, least: 1.9 /* from out here nobody scores at once: there is time for any of the shirts */, about: this.going(S, t), plain: !fast && !cut /* a counter or a ball just won is news of its own */, move: this.move };
      return lines.length > 1 ? [come, { ...come, lines: ['team_attack'], since: NAMED }] /* the latest counts: it takes the place of the first if he has not called them by their colour for long, else that one stands */ : [come];
    }
    if (cross) return [{ as: 'cut', lines: ['intercept'], about: this.going(S, t), story }];      // a cross that ends at a defender's feet was a danger, whether he has told it or not
    if (cut) return [{ as: 'talk', lines: ['intercept'], about: this.going(S, t) }];
    if (dist < SIEGE && z < F.BOXZ && (into || left > 2 /* with fewer back he may be through at once: that is worth waiting for */)) return [{ as: 'siege', lines: ['chance'], never: CLEAR, about: this.going(S, t), plain: true, move: this.move }];
    if (S.period === 1 && S.minute > 42 && S.time < S.len) { const about = this.quiet(S); return burning(S) ? NONE : [{ as: 'aside', lines: ['near_half_time'], about: { ...about, gone: () => S.time >= S.len /* the added time is the news now */ || about.gone!() }, story: this.clock, moot: true }]; }
    const flow = this.flow(p, S); return S.now - this.began > SETTLED && took > CALM && Math.abs(b.x) < 25 ? [...flow, { ...score(S), as: 'pulse', about: this.quiet(S), plain: true, move: this.move }] /* how it stands is told whenever he does not take the word about the passing */ : flow;
  }
  private won(S: Sim, t: number) { this.side = t; this.from = S.ball.x * S.dir[t]; this.since = S.now; this.linked = S.chain[t]; this.move = { n: this.linked, t: S.now }; this.box = this.third = false; }
  /** passes in a row since they won it or since the whistle */
  private passes(S: Sim) { return S.chain[this.side] - this.linked; }
  /** Good passing in midfield, when there is nothing else to tell: quick passes in a row with none of the others touching the ball in between. It is asked with every touch of the man who has just got it: the silence it needs may be there only a moment after the pass. They are still in their own half, nobody is at him, his leg is not going back, three defenders are at home, no attack is on, they do not storm forward and nobody is on up there. What they make of it is worth more, and in the last third they get their own word */
  private flow(p: Pl, S: Sim): Told[] {
    const t = p.team, n = S.chain[t] - this.move.n, x = S.ball.x * S.dir[t], won = x - this.from, going = this.going(S, t), gone = () => going.gone!() || back(S, t, THIRD) < 3 || !!this.live(S, t);
    if (n < PASSES || S.now - this.move.t > n * TEMPO || x < -DEEP || x > 0 || p.ownT > SEEN || p.state === 'kick' || won > PUSH * (S.now - this.since) || S.space(p.x, p.z, 1 - t) < AWAY || gone() || onward(S, p)) return NONE;
    return [{ as: 'talk', lines: ['passing'], never: won < GAINED ? FORWARD : undefined, about: { ...going, gone }, story: this.move, moot: true, light: true, plain: true, move: this.move }];
  }
  private steal(p: Pl, S: Sim): Told[] {
    const t = p.team, foe = 1 - t, at = S.now, own = hypot(S.goalX(foe) - S.ball.x, S.ball.z), a = this.live(S, foe), foul = unfair(S, p); if (this.run) this.run.on = false; /* one side has had it and now the other: whichever of them is the keeper's, that attack is over */ this.won(S, t); this.swift = false; this.nicked = a; this.attack = null; this.played[t] = at; if (S.phase !== 'play' || foul()) return NONE;
    const won = S.ball.owner?.team === t, slide = p.state === 'slide', going = this.going(S, t);
    if (own < (a ? 32 : 19)) {      // he has stopped them, unless they have it again or have struck it before he can say so. A leg that was on its way already is waited for: that takes a few frames, and only with a loose ball
      const deep = own < 22, open = () => swinging(S, foe), gone = () => S.phase !== 'play' || foul() || S.ball.owner?.team === foe || this.played[foe] >= at || coming(S);
      return [{ as: 'stop', lines: slide ? ['tackle_big', 'great_tackle', 'slide'] : ['tackle_big', 'great_tackle'], facts: facts({ deep, won, rescue: deep && won }), fit: won || open() ? 1.7 : Math.min(1.7, room(S)), later: true, firm: true, about: { shot: null, open, gone }, story: a }];
    }
    const loose = !won && S.ball.x * S.dir[t] > F.HX - SIEGE && Math.abs(S.ball.z) < F.BOXZ;      // it runs free in front of the goal he attacks: no small talk
    return [{ as: loose ? 'siege' : 'talk', lines: slide ? ['slide'] : ['tackle'], never: loose ? GUARD : undefined, facts: facts({ won }), about: { ...going, gone: () => foul() || going.gone!() } }];
  }
  /** a ball that is touched again and again in front of a goal and belongs to nobody */
  private loose(S: Sim): News[] {
    const b = S.ball; if (this.side >= 0 && whose(S) !== this.side) this.move = { n: S.chain[this.side] + 1 /* the one he has got a foot to does not count */, t: S.now }; if (this.side >= 0 && whose(S) !== this.side && S.now - this.back > SECOND /* off the keeper or the frame: that is still the same attack */) this.third = false; /* a foot in between: if they get it back they come again, and he may say so */ if (S.so || S.phase !== 'play' || Math.abs(b.x) < F.HX - F.BOXX || Math.abs(b.z) > 13) { this.mess.length = 0; return NONE; } this.mess.push(S.now); this.mess = this.mess.filter((t) => S.now - t < 2.4); if (b.owner || this.mess.length < 3) return NONE;
    this.mess.length = 0; return [{ ...this.tell('danger', ahead(S, 'danger') < 1.5 ? ['scramble', 'chance'] : ['scramble'], S, end(S)), never: ASKING, about: { shot: null, open: () => false, gone: () => S.phase !== 'play' || !!b.owner || coming(S) } }];
  }

  // ---- the ball leaves somebody's foot
  private kick(kind: KickKind, p: Pl, power: number, hot: boolean, S: Sim): Told[] {
    this.played[p.team] = S.now; this.glove = null; const set = this.set, first = !S.time, pass = !set && (kind === 'pass' || kind === 'through' || (kind === 'lob' && !!S.ball.target)); this.set = null; this.give = this.take; this.take = pass ? { by: p, x: p.x * S.dir[p.team], t: S.now } : null; this.met = false; this.held(p.team); if (S.so) return NONE; if (set?.kind === 'kickoff' || !set) { if (first && S.period === 1) return [{ as: 'kickoff', lines: ['kickoff'] }]; if (first && S.period === 2) return [{ as: 'kickoff', lines: ['second_half'] }]; }
    const b = S.ball, t = p.team; if (b.shot?.by === p) return this.shoot(kind, p, power, hot, set, S); this.shot = this.nicked = null;
    const x = b.x * S.dir[t], own = this.live(S, 1 - t); if (this.side !== t) { this.won(S, t); this.swift = true; } if ((kind === 'clear' || kind === 'header') && x < -F.HX + 24 && own) { this.attack = null; const end: Told = { as: 'stop', lines: ['clearance'], later: true, about: { shot: null, open: () => room(S) < 1.25 /* it is not away yet */, gone: () => S.phase !== 'play' || !!b.shot || b.owner?.team === 1 - t || swung(S, 1 - t, true) < 1 || struck(S) /* it comes straight back */ }, story: own }, late = decisive(S), cross = this.passed.team !== t && this.crossed(S); return [{ ...end, sequel: !late }, ...(cross && !late ? [{ ...end, as: 'cut' as const, fit: 1.7, moot: true }] : []) /* a cross was a danger, even if he has told nothing of it */]; } if (own) this.attack = null;
    this.passed = { team: t, t: S.now, high: kind === 'cross' || set?.kind === 'corner' || (kind === 'header' && this.crossed(S)) }; const q = b.target; if (!q?.idx || q.team !== t || kind === 'throwin' || kind === 'gkthrow' || kind === 'gkkick') return NONE;
    const ground = kind === 'pass' || kind === 'through', tx = ground ? q.tx : q.x + q.vx * 0.7, tz = ground ? q.tz : q.z + q.vz * 0.7, to = tx * S.dir[t], far = hypot(tx - b.x, tz - b.z), fit = 0.95 + far * 0.021, area = to > F.HX - F.BOXX - 1 && Math.abs(tz) < 13;
    if (set?.kind === 'corner' && this.flag) this.flag.t = S.now, this.attack = this.flag; if (set?.kind === 'corner') return area ? [this.tell('build', ['corner_in'], S, t, { fit })] : NONE;
    if (x > F.HX - 9 && Math.abs(b.z) > 5 && to < x - 2.5 && area && ground) return [this.tell('build', ['cutback'], S, t, { fit: 1.5, facts: facts({ byline: x > F.HX - 4.5, mark: hypot(to - F.HX + F.SPOT, tz) < 4 }) })];
    if (kind === 'cross' && area && Math.abs(b.z) > 9) return [this.tell('build', ['cross_in'], S, t, { fit, facts: facts({ high: b.vy > 5 }) })];
    if (to < 12 || to - x < 9 || back(S, t, to) > 1 || set) return NONE;
    const ux = (tx - b.x) / far, uz = (tz - b.z) / far, at = S.ps.filter((o) => o.team !== t && o.idx && !o.off).map((o) => ({ on: (o.x - b.x) * ux + (o.z - b.z) * uz, by: (o.x - b.x) * uz - (o.z - b.z) * ux })).filter((o) => o.on > 1 && o.on < far && Math.abs(o.by) < 9);
    return [this.tell('build', ['through'], S, t, { fit: 1.6, facts: facts({ split: ground && at.some((o) => o.by > 0) && at.some((o) => o.by < 0) }) })];
  }
  /** a shot is only called if the word is out by the time there is something to say about how it ended. A storm shot and an overhead kick are shown in slow motion, that gives him a little longer */
  private shoot(kind: KickKind, p: Pl, power: number, hot: boolean, set: Story['set'], S: Sim): News[] {
    if (this.nicked?.team === p.team) this.attack ??= this.nicked; this.nicked = null;      // the foot in between has not ended it: whatever becomes of this shot is the end of what he has told
    const t = p.team, story = this.go(S, t, S.shotFrom < 11), pen = !!S.ball.shot?.pen, hard = power > 0.6 || hot, free = set?.kind === 'freekick' && !set.indirect; this.shot = { team: t, t: S.now, story, how: kind, free, near: !!set?.near, ...(free ? flown(S, set?.wall) : { over: false, bent: false }), pen, hard, fine: !!S.ball.shot?.fine, second: S.now - this.back < SECOND }; if (pen) return NONE;
    const overhead = kind === 'bicycle', slow = hot || overhead ? 0.4 : 0.08, fly = (S.reach(S.goalX(t))?.t ?? 1.4) + slow, gloves = overhead ? S.reach(S.gk(1 - t).x - S.dir[t] * GLOVES) : null /* he stands in front of his line, so a save comes sooner than a goal */, about: About = { shot: null, open: () => false, gone: () => S.phase !== 'play' || S.ball.shot?.by !== p };
    return [{ as: 'shot', lines: kind === 'header' ? [p.clip.startsWith('diveheader') ? 'diving_header_shot' : 'header_shot'] : overhead ? ['volley_shot', 'shoots'] : kind === 'volley' ? ['volley_shot'] : S.shotFrom > LONG ? ['from_range'] : ['shoots'], facts: facts({ hard, volley: kind === 'volley' }), best: overhead ? OVERHEAD : undefined, fit: fly, soon: gloves ? gloves.t + slow : undefined, about, story }];
  }

  // ---- how it ended. Easy catches and wild shots only end a story he has begun
  /** a cross or a corner is still in the air, or has only just come down */
  private crossed(S: Sim) { return this.passed.high && S.now - this.passed.t < CROSS; }
  private save(e: Extract<Ev, { e: 'save' }>, S: Sim): Told[] {
    this.glove = null; if (S.so) return NONE; const s = this.shot, on = !!this.run?.on, a = s?.story ?? this.live(S, 1 - e.gk.team), loose = this.ball(S), about: About = { ...loose, open: () => loose.open() || brushed(S) }, dive = DIVE.has(e.kind), out = !e.caught, reflex = !!e.by && S.shotFrom < BIG, great = s?.story.big || reflex, late = decisive(S); if (out) this.rebound(S); this.loose(S); if (e.caught) { this.attack = null; this.won(S, e.gk.team); this.swift = false; }
    const last = this.run?.team === e.gk.team && S.time - this.run.time < FRESH ? this.run : null;      // he has only just made another one
    const twice = !!last && on && !!e.by && last.n === 1 && last.shot !== S.lastShot && S.now - last.now < DOUBLE;      // and that was another shot of this very attack: a corner in between makes it a new one, and a ball that touches him twice is one save
    const kept = (n: Pick<Told, 'lines' | 'best' | 'never' | 'facts' | 'least'>): Told[] => { const run: Run = (this.run = last ?? { team: e.gk.team, time: 0, n: 0, now: -9, shot: null, on: false }); if (!on) run.n = 0; if (e.by && run.shot !== S.lastShot) { run.n++; run.shot = S.lastShot; } run.time = S.time; run.now = S.now; run.on = out; const news: Told = { as: 'save', least: SHORT, later: e.caught, about, story: a, run, ...n }; if (out && e.by && S.lastShot) this.glove = { gk: e.gk, shot: S.lastShot, news, rang: false }; return [news]; };
    if (s?.pen && e.by) return kept({ lines: ['pen_saved'], least: 1.7 });
    if (e.kind === 'smother') return kept({ lines: last ? ['save_big', 'save'] /* with the other man right at the ball there is only one short word in the first of them, and he may just have used it */ : ['save_big'], best: last ? AGAIN : undefined });
    const up = e.kind === 'claim' || e.kind === 'high';
    if (!e.by) {
      if (e.kind === 'punch') return [{ as: 'stop', lines: ['punched'], least: 1.4, about: { shot: null, open: () => false, gone: () => S.phase === 'goal' || !!S.ball.shot || coming(S) /* it fell to somebody who shoots at once: that is the news now */ }, story: a }];
      if (out) return dive ? kept({ lines: ['save'], best: PALMED, facts: ['hand', 'out'] }) : NONE /* it has slipped out of his hands: nobody has it */;
      const leap = up && this.crossed(S); if (leap || (dive && S.now - this.back > SECOND /* else it is the ball he has just saved */)) return [{ as: 'claim', lines: leap ? ['claimed', 'catch_save'] : ['catch_save'], facts: facts({ air: leap }), least: LANDING, later: true, about: this.hands(S, e.gk), story: a }];
      return [{ as: 'stop', lines: ['claimed'], facts: facts({ air: e.kind === 'claim', easy: !up && !dive }), about: this.hands(S, e.gk), story: a, sequel: true, lull: a ? undefined : LULL }];
    }
    if (!e.hot && e.caught && !dive && S.shotFrom >= 12) { const told = s?.near /* the free kick and its wall were the beginning */ || late; return [{ as: 'stop', lines: ['catch_save'], facts: facts({ easy: !told || !up /* he had to go up for it */ }), about: this.hands(S, e.gk), story: a, sequel: !told }]; }
    const corner = out && dive && behind(S), tipped = corner || (out && e.kind === 'tip'), lines: Kind[] = tipped ? ['tip_save', 'save'] : great || late || last ? ['save_big', 'save'] : ['save']; if (twice) lines.push('double_save'); return kept({ lines, best: twice ? TWICE : tipped ? undefined : late ? HEROIC : last ? AGAIN : undefined, never: out && !corner ? RESCUED : undefined, facts: facts({ dive: dive && e.kind !== 'tip', hand: out && e.kind !== 'leg' && e.kind !== 'block', out, reflex, behind: corner }) });
  }
  private miss(e: Extract<Ev, { e: 'miss' }>, S: Sim): News[] {
    const b = S.ball, up = b.y - F.GH, side = Math.abs(b.z) - F.GW, off = Math.max(up, side), over = up > 0 && up >= side, s = this.shot, story = s?.story, big = S.shotFrom < BIG, about = { shot: S.lastShot, open: () => false }, f = facts({ inches: off < INCHES, near: off < NEAR, far: over ? up > 2.5 : side > 5, stands: over && up > 3.5 });
    if (e.pen) return [{ as: 'spot', lines: ['pen_missed'], facts: facts({ off: 1, wide: !over }), about, story }];
    if (e.close) return [{ as: 'miss', lines: big ? [over ? 'over_big' : 'wide_big', 'miss_big'] : [over ? 'over' : 'wide', 'near_miss'], facts: f, about, story }];
    return S.shotFrom < 11 && s?.how !== 'header' ? [{ as: 'miss', lines: ['miss_big'], about, story }] : [{ as: 'miss', lines: [over ? 'over_far' : 'wide_far'], facts: f, about, story, sequel: true }];
  }
  /** The goal itself, then how it was scored and what it means. One after the other they would sound the same three times over: what it means may come first, and a plain goal is not explained every time. More than these two would only be one more "gol". What few goals have goes before everything else: a free kick, an overhead kick, a good volley that was in before he could say so. A late one that can still decide the match is told as such, with everything he has, unless it is one of those. And how well it was struck is only told if it went where he sent it */
  private goal(e: Extract<Ev, { e: 'goal' }>, S: Sim): News[] {
    const s = this.shot?.team === e.team && S.now - this.shot.t < 4 ? this.shot : null, lead = S.score[e.team] - S.score[1 - e.team], about = { shot: null, open: () => false, gone: () => S.phase !== 'goal' }, more = (lines: Kind[], f: Fact[] = []): News => ({ as: 'more', lines, facts: f, side: e.team, about }), corner = Math.abs(S.ball.z) > 2.4 && !s?.via, overhead = e.how === 'bicycle', air = e.how === 'volley' || overhead, force = { driven: s?.hard, placed: s && !s.hard && !air };
    const open = !e.own && !e.pen, his = open && s?.via !== 'man', free = his && s?.free ? s : null, rare = his && (e.dist > LONG || overhead), great = rare || (his && (e.hot || (air && e.dist > BIG))), close = !s?.via && e.dist < 19 && (s?.story.big || s?.second || air), late = S.period % 2 === 0 && S.minute > S.cap - 6 && tight(S);
    const how = e.own ? null : e.pen ? more(['pen_scored'], facts({ corner, wrong: fooled(S, S.pk?.why) })) : !his ? more(['team_goal']) : free ? more(['goal_free_kick'], facts({ wall: free.over, bent: free.bent })) : great ? { ...more(['what_a_goal'], facts({ struck: e.how !== 'header' && e.how !== 'chip', gem: overhead || e.dist > 27, clean: s && !s.via })), best: overhead ? GEMS : undefined } : e.how === 'header' ? more(['goal_header'], facts(force)) : close ? more(['goal_finish'], facts({ corner, ...force })) : more(['team_goal']);
    const volley = his && e.how === 'volley' && !!s && (s.fine || s.hard || e.dist > BIG), story = late && !free && !(his && overhead) ? more(['late_goal'], facts({ last: S.lastMinute, left: S.time < S.len })) : how;
    /** the volley, or what there is to tell without it: if he has called it already, or its words are resting */
    const tells: News | null = story && volley ? { ...story, lines: ['volley_shot', ...story.lines], facts: [...(story.facts ?? []), 'volley'], best: RECALLED, never: LIVE, known: VOLLEYED } : story, first = late || great || !!free || volley, plain = open && !first && (!his || e.how !== 'header');
    const means = more([lead ? (lead < 0 ? 'pull_back' : lead > 1 ? 'extends_lead' : 'go_ahead') : 'equaliser'], facts({ one: lead === -1, two: lead === 2, three: lead > 2 })), turn = this.goals++ % 3, far = lead < -1; /* there is only one sentence for a goal that still leaves them that far behind, and it may be resting: then there has to be something else to add */
    const then = !tells || (plain && turn === 1 && !far) ? [means] : first || !turn ? [tells, means] : [means, tells];
    const w = this.wood[e.team]; if (w.shot && w.shot === S.lastShot) { w.n--; w.shot = null; } /* that one has gone in off the frame: it has kept nothing out */ this.reset(); return [{ as: 'goal', lines: rare || late ? ['goal', 'goal_long'] : ['goal'], best: late && S.lastMinute ? ROARS : great ? CRIES : undefined, facts: facts({ scorer: !e.own }), then }];
  }
  /** a kick of the shoot-out. The post is said when it rings, the goal that decides it is a goal like any other */
  private spot(e: Extract<Ev, { e: 'so' }>, S: Sim): News[] {
    const z = Math.abs(S.ball.z), scored: News = { as: 'spot', lines: ['pen_scored'], facts: facts({ first: 1, corner: z > 2.4, wrong: fooled(S, e.why) }) };
    return e.how === 'goal' ? [e.last ? { as: 'goal', lines: ['goal'], best: ROARS, facts: ['scorer'] } : scored] : e.how === 'save' ? [{ as: 'spot', lines: ['pen_saved'] }] : e.how === 'post' ? NONE : [{ as: 'spot', lines: ['pen_missed'], facts: facts({ off: 1, wide: e.how === 'wide' }) }];
  }

  /** Off his gloves, off the frame and out: the corner says it was his. Before that nobody knew: it could have dropped in, or come back for the next shot. He gets the words of his save, but for those that name the corner: it did not go there off his hand alone. Woodwork without him never gets here, nor does a ball somebody else has touched since */
  private credit(S: Sim): Told[] {
    const q = this.glove; this.glove = null; if (!q?.rang || q.shot !== S.lastShot) return NONE;
    return [{ ...q.news, as: 'post', credit: true, never: [...RESCUED, ...CORNERED], about: { shot: q.shot, open: () => false, gone: () => S.phase === 'play' } }];
  }

  // ---- the ball is dead
  private reset() { this.attack = this.shot = this.nicked = null; this.give = this.take = null; this.side = -1; this.box = this.third = false; this.mess.length = 0; if (this.run) this.run.on = false; }
  /** A yellow card. Every one of a whistle is told, but not behind a penalty: there one sentence does for all of them */
  private card(p: Pl, S: Sim): Told[] {
    if (p.off) return NONE; /* his second one came at the same whistle: only the red counts */ if (this.yellow.t !== S.now) this.yellow = { t: S.now, n: 0 }; if (this.yellow.n++ && S.set?.kind === 'penalty') return NONE;
    return [{ as: 'card', lines: ['yellow_card'], later: true, about: { shot: null, open: () => struck(S) || room(S) < 1.7 /* they have played on */, gone: () => p.off || ((S.phase === 'setpiece' || S.phase === 'play') && S.phaseT > BOOKED) } }];
  }
  private whistle(kind: SetKind, team: number, foul: boolean, S: Sim): Told[] {
    if (S.so) return NONE; const s = S.set; if (kind === 'penalty') return [{ as: 'penalty', lines: ['penalty'], least: 1.3, fit: S.shown ? 1.5 /* a card comes right behind it */ : undefined }]; if (kind === 'corner') return [...this.credit(S), { as: decisive(S) ? 'push' : 'restart', lines: ['corner'], known: CORNERED, about: { shot: null, open: () => false, gone: () => S.phase === 'play' }, story: (this.flag = { team, t: S.now, big: false }) }]; if (kind !== 'freekick' || !s || s.why === 'offside') return NONE; const d = hypot(S.goalX(team) - s.x, s.z);
    return menacing(s, d) ? [{ as: 'restart', lines: ['free_kick_danger'], facts: facts({ range: d < 26, edge: d < 21 }) }] : foul && s.x * S.dir[team] > 0 ? [{ as: 'talk', lines: ['free_kick'], facts: ['foul'] }] : NONE;
  }
  private phase(p: string, S: Sim): Told[] {
    if (p === 'play') return NONE; this.reset(); this.set = null; const s = S.set;
    if (p === 'kickoff') { this.began = S.now; this.clock = {}; this.afresh = S.lastMinute; this.run = null; if (s) this.set = { kind: 'kickoff', indirect: false }; }
    if (p === 'setpiece' && s) {
      this.set = { kind: s.kind, indirect: s.indirect, near: s.kind === 'freekick' && menacing(s, hypot(S.goalX(s.team) - s.x, s.z)), wall: s.wall }; const so = S.so, wait = { shot: null, open: () => false, gone: () => S.phase !== 'setpiece' };
      const n = so ? so.kicks[0].length + so.kicks[1].length : 0; if (s.kind === 'penalty') return !n || n >= 7 /* from here on one kick can decide it */ ? [{ as: 'restart', lines: ['penalty_up'], later: true, about: { ...wait, gone: () => wait.gone() || S.phaseT > 1 /* the run-up is near */ } }] : NONE;
      const spell = () => (s.taker.kick || S.who(s.taker)?.charging ? 0 : S.manned(s.team) ? CALL : SET - Math.max(S.phaseT, RULES.wall.wait)); return s.kind === 'freekick' && s.wall ? [{ as: 'wall', lines: ['wall'], about: wait, spell }] : NONE;
    }
    if (p === 'half' && S.next === 'second') return [{ as: 'half', lines: ['half_time'], then: [score(S)] }]; if (p === 'half' && S.next === 'extra2') return [{ as: 'half', lines: ['extra_time_half'], then: [score(S)] }];
    return p === 'full' ? [this.over(S)] : NONE;
  }
  /** the whistle, and then who has won, or that nobody has */
  private over(S: Sim): News {
    const won = S.winner, end = (facts: Fact[], ...then: News[]): News => ({ as: 'end', lines: ['full_time'], facts, then }), more = (line: Kind, side?: Side): News => ({ as: 'more', lines: [line], side });
    if (won === -1) return end([], more('draw')); if (S.manned(0) && S.manned(1)) return end(['decided'], more(S.people.of(won)[0].seat ? 'p2_wins' : 'p1_wins'));      // two against each other: neither "you" nor the shirts, he calls the one who sits there
    return end(['decided'], more('team_win', won), ...(S.cfg.human ? [more(won ? 'you_lose' : 'you_win')] : []));
  }
}
const stories = new WeakMap<Sim, Story>();
/** what the commentator has to say about an event, asked right after the step it happened in, for every event in its turn */
export function eventCalls(e: Ev, S: Sim): News[] { let s = stories.get(S); if (!s) stories.set(S, (s = new Story())); return s.hear(e, S); }
/** A yellow card that gets a scene of its own (app.ts): what there is to say about it is kept until that begins, and said then. Foul, quarrel and replay come first, and that takes as long as it takes. With a red one at the same whistle it gets a short word, so it does not hold that up */
export const staged = (card: News[], S: Sim): News[] => card.map((n) => Object.assign(n, { as: 'booked' as const, brief: S.events.some((e) => e.e === 'card' && e.card === 2) }));
