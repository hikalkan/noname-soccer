import { clamp } from '../core/math.ts';
import type { Sim } from '../game/sim.ts';
import { newInput, type Input } from '../game/types.ts';
import { STEP } from './frames.ts';
import { copy, Flow } from './flow.ts';
import { DELAY, Lockstep } from './lockstep.ts';
import { deal, readTerms, Trial, type Choice, type Terms } from './pact.ts';

/*
 * Everything two players do with one connection, from the first word to the last: do both have the same game, how long is the line, what is played, does it come out the same on both machines (Trial),
 * are both ready, the match (Lockstep and Flow), and another one. No page and no browser in here: `wire` carries text, somebody calls tick().
 *
 *   greet -> trial -> card -> match -> over -> greet ..       and from everywhere -> end, for one of the reasons in End
 *
 * Whoever has opened the room is the first seat and plays for the club at home. Our own messages are JSON and so begin with {, whatever does not is for Lockstep.
 * The channel keeps the order, so every message has one stage it can come in. Anything else is `odd` and ends it: nobody goes on alone with something the other one has not got.
 */

/** Nobody has to raise the version: Vite puts a fingerprint of everything that decides a match in its place (tools/wire.ts). Without Vite it is what stands here */
export const GAME = 'noname-soccer', VERSION: string = '__WIRE__';
export type Stage = 'greet' | 'trial' | 'card' | 'match' | 'over' | 'end';
/** left = the other one has gone, quit = this one has, lost = not a word any more, late = nothing has come of the beginning, version = another game, check = the two machines do not make the same match, desync = they did not in the middle of it, odd = something came that cannot be, idle = nobody was there for too long */
export type End = 'left' | 'quit' | 'lost' | 'late' | 'version' | 'check' | 'desync' | 'odd' | 'idle';
const ENDS: readonly End[] = ['left', 'lost', 'late', 'version', 'check', 'desync', 'odd', 'idle'];
export interface Wire { /** has opened the room */ host: boolean; send(text: string): void; /** hang up, as soon as what has been sent is on its way */ close(): void }
export interface Home { /** what this side would like to play, asked of the host once */ choice(): Choice; /** may the game change this person's man by itself? */ auto(): boolean; /** ms */ clock(): number; /** a new stage, or somebody has made up his mind */ changed(stage: Stage): void }

/** ms */
export const LIMIT = { /** until the two know what they play */ GREET: 20_000, /** a pause */ PAUSE: 60_000, /** for a page that nobody looks at: it cannot go on by itself */ GRACE: 10_000, /** without a word */ LOST: 20_000, /** he is there, but his match stands still */ STALL: 30_000, /** the last word about the result */ RESULT: 10_000 } as const;
/** ms without a word after which he is asked whether he is still there */
const ASK = 2000;
/** how often the way there and back is measured, steps of the trial in one go, letters in a message */
const ROUNDS = 7, CHUNK = 90, LONGEST = 2000;
/** ms after which he has seen that a rival has lost the ball, even if the match has stood still meanwhile and its own clock says otherwise. A little more than BLIND in control.ts: pictures and steps do not come at the same moment */
const SEEN = 250;
const IDLE = newInput();
type Say = Readonly<Record<string, unknown>>;

export class Session {
  stage: Stage = 'greet'; why: End | '' = ''; readonly seat: 0 | 1; terms: Terms | null = null;
  /** by seat: has said that he is ready, or that he wants another one */ yes: [boolean, boolean] = [false, false];
  /** the match that is on or has just been played */ S: Sim | null = null; net: Lockstep | null = null; /** it is over, and both have the same result. That stays, whoever hangs up afterwards */ settled = false; /** what the last step was given */ given: [Input, Input] = [IDLE, IDLE];
  /** ms the match has been held up for: by a pause, by buttons that do not come */ rest = 0; private stall = 0; /** the last picture in which this one has seen a rival with the ball, by the clock */ private theirs = 0;
  private wire: Wire; private home: Home; private now = -1; /** ms since the last word, since the last question, and in this stage */ private silence = 0; private asked = 0; private age = 0;
  private met = false; private trips: number[] = []; private at = 0; private choice: Choice | null = null; private trial: Trial | null = null; private his = ''; private auto: [boolean, boolean] = [true, true]; private flow = new Flow(); private acc = 0; private n = 0; private seen = 0;

  constructor(wire: Wire, home: Home) { this.wire = wire; this.home = home; this.seat = wire.host ? 0 : 1; this.say({ m: 'hello', game: GAME, v: VERSION }); }

  // ------------------------------------------------------------------ to be asked
  /** a match is being played, and both machines have to run it */ get live() { return this.stage === 'match' && this.S!.phase !== 'full'; }
  /** who holds the match up on purpose, by seat */ get held(): readonly [boolean, boolean] { return this.live ? this.net!.held : [false, false]; }
  /** how far the picture is between the last step and the next one, 0..1 */ get part() { return Math.min(1, this.acc / STEP); }
  /** ms until a pause is over, and until a line that is dead is given up */ get left() { return Math.max(0, LIMIT.PAUSE - this.rest); } get hope() { return Math.max(0, LIMIT.LOST - this.silence); }
  /** ms he has not been heard of */ get quiet() { return this.silence; } /** ms the match has been waiting for his buttons */ get late() { return this.stall; }

  // ------------------------------------------------------------------ what this side does
  /** This one would like to play what is on the card. There is no way back from it but to leave */
  ready() {
    const { seat, terms } = this; if (this.stage === 'over') { if (this.yes[seat]) return; this.yes[seat] = true; this.say({ m: 'again', id: terms!.id }); this.renew(); }
    else if (this.stage === 'card' && !this.yes[seat]) { this.yes[seat] = true; this.auto[seat] = this.home.auto(); this.say({ m: 'ready', id: terms!.id, auto: this.auto[seat] }); this.begin(); } else return; this.home.changed(this.stage);
  }
  pause(on: boolean) { if (this.live) if (on) this.net!.pause(); else this.net!.resume(); }
  /** gone, from wherever it was */
  leave() { this.end('quit'); }

  // ------------------------------------------------------------------ time
  /** With every picture, and by a clock of its own while there are none. `awake` = somebody can see the page */
  tick(awake: boolean) {
    const now = this.home.clock(), dt = this.now < 0 ? 0 : clamp(now - this.now, 0, 1000) /* more than that this machine has slept, not the other one */; this.now = now; if (this.stage === 'end') return;
    this.silence += dt; this.age += dt; this.asked += dt; if (this.silence > LIMIT.LOST) { this.end('lost'); return; } if (this.silence > ASK && this.asked > ASK) { this.asked = 0; this.say({ m: 'ping', n: -1 }); }
    if ((this.stage === 'greet' || this.stage === 'trial') && this.age > LIMIT.GREET) { this.end('late'); return; } if (this.stage === 'trial' && !this.trial!.sum) { this.trial!.run(CHUNK); if (this.trial!.sum) { this.say({ m: 'check', id: this.terms!.id, sum: this.trial!.sum }); this.compare(); } }
    if (this.stage !== 'match') return; if (!this.live) { if (this.age > LIMIT.RESULT) this.end('lost'); return; } this.age = 0;
    const { net } = this, { tick, held } = net!; if (held[0] || held[1]) { this.stall = 0; this.rest += dt; } else { this.rest = 0; this.stall = tick === this.seen ? this.stall + dt : 0; } this.seen = tick;
    if (this.rest > LIMIT.PAUSE && awake) net!.resume(); if (this.rest > LIMIT.PAUSE + LIMIT.GRACE || this.stall > LIMIT.STALL) this.end('idle');
  }
  /** With every picture of a match: what this person does, directions already those of the pitch. Whom a press was meant for is settled here, by the picture he has before him, and not when both machines hear it `delay` steps later: see Control.sends */
  sample(I: Input) {
    if (!this.live) return; const now = this.home.clock(), S = this.S!, me = S.people.all[this.seat], o = S.ball.owner; if (o && o.team !== me.team) this.theirs = now;
    this.net!.sample(now - this.theirs < SEEN ? me.sends(I, STEP) : I, now);
  }
  /** the clock of the match goes on by one picture, `dt` seconds */
  time(dt: number) { if (this.live) { this.acc += Math.min(dt, 0.1) * this.net!.pace; this.n = 0; } }
  /** The next step, if it is due and the buttons of both are there; `first` = right before it. true = it has been run, look at its events and call again */
  step(first?: () => void): boolean {
    const { net, S } = this; if (!this.live || this.acc < STEP) return false; if (this.n === 7) { this.acc = 0; return false; }
    const pair = net!.next(); if (!pair) { this.acc = STEP; this.failed(); return false; } const play = S!.phase === 'play' || S!.phase === 'setpiece' || S!.phase === 'kickoff'; this.given = play ? pair : [IDLE, IDLE]; S!.events.length = 0; first?.();
    this.acc -= STEP; this.n++; this.flow.before(S!); S!.step(STEP, this.given); this.flow.after(S!); net!.after(S!); if (S!.phase === 'full') { this.age = 0; this.finish(); } return !this.failed();
  }
  /** a match that can be played with while the real one goes on, see flow.ts */
  copy(): Sim { const S = copy(this.S!); S.events.length = 0; return S; }

  // ------------------------------------------------------------------ the other side
  receive(data: unknown) {
    if (this.stage === 'end') return; this.silence = 0; if (typeof data !== 'string' || data.length > LONGEST) { this.end('odd'); return; }
    if (data[0] !== '{') { if (this.stage === 'match' || this.stage === 'over') { this.net!.receive(data); if (!this.failed()) this.finish(); } else if (!this.net) this.end('odd'); /* else a last word about the match before */ return; }
    let x: Say; try { x = JSON.parse(data); } catch { this.end('odd'); return; } if (!this.hear(x)) this.end('odd');
  }
  /** he has hung up */
  closed() { this.end('left', false); }
  /** false = that makes no sense here */
  private hear(x: Say): boolean {
    const { stage, terms } = this, his = (1 - this.seat) as 0 | 1; if (x.m === 'ping') { this.say({ m: 'pong', n: x.n }); return true; } if (x.m === 'bye') { this.end(ENDS.includes(x.why as End) ? (x.why as End) : 'left', false); return true; }
    if (x.m === 'hello') { if (this.met) return false; this.met = true; if (x.game !== GAME || x.v !== VERSION) this.end('version'); else if (!this.seat) this.measure(); return true; } if (!this.met) return false;
    switch (x.m) {
      case 'pong': if (x.n === -1) return true; if (stage !== 'greet' || x.n !== this.trips.length) return false; this.trips.push(this.home.clock() - this.at); if (this.trips.length < ROUNDS) this.measure(); else this.propose(); return true;
      case 'terms': { const t = this.seat && stage === 'greet' ? readTerms(x) : null; if (!t || t.id !== (terms?.id ?? 0) + 1) return false; this.try(t); return true; }
      case 'check': if (stage !== 'trial' || this.his || x.id !== terms!.id || typeof x.sum !== 'string' || !x.sum) return false; this.his = x.sum; this.compare(); return true;
      case 'ready': if (stage !== 'card' || this.yes[his] || x.id !== terms!.id || typeof x.auto !== 'boolean') return false; this.yes[his] = true; this.auto[his] = x.auto; this.begin(); this.home.changed(this.stage); return true;
      case 'again': if (stage !== 'over' || this.yes[his] || x.id !== terms!.id) return false; this.yes[his] = true; this.renew(); this.home.changed(this.stage); return true;
    }
    return false;
  }
  private say(x: Say) { this.wire.send(JSON.stringify(x)); }

  // ------------------------------------------------------------------ from one stage to the next
  private go(stage: Stage) { this.stage = stage; this.age = 0; }
  private measure() { this.at = this.home.clock(); this.say({ m: 'ping', n: this.trips.length }); }
  /** the host has measured the line: half of the way there and back in steps, and one to be on the safe side */
  private propose() {
    const L = this.trips.sort((a, b) => a - b), delay = clamp(Math.ceil(L[L.length >> 1] / 2 / (STEP * 1000)) + 1, DELAY.MIN, DELAY.MAX), t: Terms = { ...(this.choice ??= this.home.choice()), id: (this.terms?.id ?? 0) + 1, seed: crypto.getRandomValues(new Uint32Array(1))[0], delay }; this.say({ m: 'terms', ...t }); this.try(t);
  }
  private try(t: Terms) { this.terms = t; this.his = ''; this.trial = new Trial(deal(t), t.seed); this.go('trial'); this.home.changed('trial'); }
  /** both have played it. The second match of an evening needs no other yes than the one after the first */
  private compare() {
    const own = this.trial!.sum; if (!own || !this.his) return; if (own !== this.his) { this.end('check'); return; } this.trial = null; const swift = this.yes[0] && this.yes[1]; this.yes = [false, false]; this.go('card'); if (swift) this.ready(); else this.home.changed('card');
  }
  /** Both are ready. This happens while the last yes is being heard or right after it has been sent, so nothing of the match can come too early */
  private begin() {
    if (!this.yes[0] || !this.yes[1]) return; const t = this.terms!; this.settled = false; this.S = deal(t); for (const c of this.S.people.all) c.auto = this.auto[c.seat]; this.flow = new Flow(); this.net = new Lockstep(this.seat, t.delay, (p) => this.wire.send(p)); this.yes = [false, false]; this.acc = this.rest = this.stall = this.seen = 0; this.go('match');
  }
  /** the final whistle counts when both have heard it at the same step */
  private finish() { if (this.stage !== 'match' || !this.net!.agreed) return; this.settled = true; this.go('over'); this.home.changed('over'); }
  /** both want another one: the same two under the same sky, with other dice */
  private renew() { if (!this.yes[0] || !this.yes[1]) return; this.trips = []; this.go('greet'); if (!this.seat) this.measure(); }
  /** did the match come apart? */
  private failed(): boolean { const f = this.net!.fault; if (f) this.end(f === 'packet' ? 'odd' : 'desync'); return !!f; }
  private end(why: End, tell = true) { if (this.stage === 'end') return; this.why = why; this.stage = 'end'; if (tell) this.say({ m: 'bye', why: why === 'quit' ? 'left' : why }); this.wire.close(); this.home.changed('end'); }
}
