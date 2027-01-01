import { clamp } from '../core/math.ts';
import type { Sim } from '../game/sim.ts';
import { newInput, type Input } from '../game/types.ts';
import { broken, decode, digest, encode, FRAME, hex, IDLE, latch, newHands, STEP } from './frames.ts';

/*
 * Two machines play one match: each sends the other what its person does, nothing else, and both run the same steps with the same buttons.
 * What a person does is sent `delay` steps ahead of the step it counts for. A step runs once the buttons of both are there, until then the match waits: nothing is guessed and
 * nothing is taken back. Nobody gets further ahead than the other one's buttons reach, so a tab that sleeps stops both, and neither buffers nor packets pile up.
 *
 *   const net = new Lockstep(seat, delay, (p) => { if (channel.readyState === 'open') channel.send(p); });      // the same delay on both sides, about rtt / 2 in steps + 1
 *   channel.onmessage = (e) => net.receive(e.data);
 *
 *   // every picture, during scenes and pauses as well
 *   controls.poll(dt); net.sample(turnedWithTheCamera(controls.I), now); controls.used();      // what was pressed belongs to `net` from here on, whether a step runs or not
 *   acc += Math.min(dt, 0.1) * net.pace;
 *   for (let n = 0; acc >= STEP && n < 7; n++) {
 *     const pair = net.next(); if (!pair) { acc = STEP; break; }                               // wait: the step stays due, and no more than this one. `pace` makes up for the rest
 *     acc -= STEP; sim.step(STEP, pair); net.after(sim);
 *   }
 *   if (net.state !== 'play') tell(net.state, net.fault, net.held, net.quiet);
 *   if (sim.phase === 'full' && net.agreed) result(sim.score);
 *
 * One Lockstep is one match. The packets, all of them short strings:
 *   f tick frame..   buttons for the steps from `tick` on; those of every full second bring a report along: how much time the sender has in hand, and his digest of the match
 *   h count tick     he stops before that step, ffffff = he does not
 *   z tick digest    the match is over for him
 *   k, a             are you there, yes
 *   x fault          he has stopped for good
 */

/** steps between a button and what it does, on both sides alike */
export const DELAY = { MIN: 2, MAX: 10 } as const;
/** Every ROUND steps the two compare the match and settle the delay. The report about it is written after CHECK of them: early enough to go out with the buttons for the last one, whatever the delay */
const ROUND = 60, CHECK = 45;
/** Steps a ring has room for. Nobody can be further ahead than the buttons he has: at most 2 * DELAY.MAX + 1 */
const RING = 32;
/** Steps in hand, both sides together: from ROOM on a step less of delay is enough as well, if it has been so for CALM rounds */
const ROOM = 3, CALM = 8;
/** what a report can say about them */
const LEAST = -5, MOST = 10;
/** how many steps the clock makes up in one round for every step this side has in hand more than the other one */
const EVEN = 1 / 8;
/** How much faster the clock goes after a hitch, three seconds at most. A wait longer than LATE was no hitch, it is not made up for */
const HURRY = 0.08;
/** Milliseconds: a picture that took longer than NAP says that this tab was asleep, not the other one; after ASK without a word he is asked whether he is still there */
const NAP = 250, ASK = 1000;
/** ms: a wait worth telling, and a silence that is no wait any more */
export const LATE = 250, LOST = 5000;
const NEVER = 0xffffff;
const SHAPE = /^(f[\da-f]{17,400}|h[\da-f]{10}|z[\da-f]{14}|k|a|x(desync|packet))$/;

/** play; wait = his buttons are late; pause = one of the two has asked for it; lost = not a word for LOST ms, it may still come back; error = over for good, see `fault` */
export type State = 'play' | 'wait' | 'pause' | 'lost' | 'error';
/** desync = the two matches are not the same any more, packet = he has sent something that cannot be */
export type Fault = '' | 'desync' | 'packet';

const reports = (tick: number) => tick > 0 && tick % ROUND === 0;
const number = (s: string) => parseInt(s, 16);

/** Everything public but the methods is there to be read, not to be written */
export class Lockstep {
  readonly seat: 0 | 1; /** in steps, always the same on both sides */ delay: number;
  /** steps that have been run */ tick = 0;
  fault: Fault = '';
  /** ms since the last word from the other side, and ms the step that is due has been waiting for his buttons. Time this tab has slept does not count */ quiet = 0; waited = 0;

  private send: (packet: string) => void;
  /** frames from `tick` on, by tick % RING, '' = not there */ private mine = Array<string>(RING).fill(''); private theirs = Array<string>(RING).fill('');
  /** the first step this side has not sent, and the first one of the other side that is missing */ private sent: number; private ready: number;
  private hands = newHands(); private pair: [Input, Input] = [newInput(), newInput()];
  /** the step before which either of them stops, by seat; how often this side and the other one have changed theirs */ private holds: [number, number] = [NEVER, NEVER]; private asks = 0; private heard = 0;
  /** the two smallest numbers of steps in hand in this round. The second one counts: a single hitch says nothing about the line */ private low = [0, 0]; /** rounds in a row with time to spare, and with too little */ private calm = 0; private tight = 0;
  private sum = ''; /** the final whistle, step and digest: this side, the other one */ private end = ''; private hisEnd = '';
  private now = -1; private fresh = true; private missing = false; /** the pace at which both have the same time in hand; ms short waits have cost and that are still to be made up for */ private even = 1; private owed = 0;

  constructor(seat: 0 | 1, delay: number, send: (packet: string) => void) {
    this.seat = seat; this.send = send; this.sent = this.ready = this.delay = clamp(Math.round(delay), DELAY.MIN, DELAY.MAX);
    for (let i = 0; i < this.delay; i++) this.mine[i] = this.theirs[i] = IDLE;
  }

  get state(): State { return this.fault ? 'error' : this.quiet > LOST ? 'lost' : this.paused ? 'pause' : this.waited > LATE ? 'wait' : 'play'; }
  /** How fast the clock of the match should go, 1 = as usual: a little faster or slower until both have the same time in hand, and faster after a hitch until the lost time is back. Never so much that anybody sees it */
  get pace() { return this.even + (this.owed ? HURRY : 0); }
  /** who has asked for the pause, by seat */
  get held(): [boolean, boolean] { return [this.holds[0] !== NEVER, this.holds[1] !== NEVER]; }
  /** the match is over, and it was the same one on both sides to the end */
  get agreed() { return !this.fault && !!this.end && this.end === this.hisEnd; }
  private get paused() { return this.tick >= Math.min(...this.holds); }

  // ------------------------------------------------------------------ every picture
  /** Once per picture, whatever is on: what the person at this machine does, directions already those of the pitch. `now` = the time of the picture in ms */
  sample(input: Input, now = performance.now()) {
    const dt = this.now < 0 ? 0 : clamp(now - this.now, 0, NAP), was = this.fresh ? 0 : this.quiet; this.now = now; this.quiet = this.fresh ? 0 : was + dt; this.fresh = false;
    this.owed = Math.max(0, this.owed - dt * HURRY); if (this.missing) { if (this.waited) this.owed = Math.min(LATE, this.owed + dt); /* a step that was due only one picture ago is made up for by the loop itself */ this.waited += dt; }
    latch(this.hands, input); if (this.paused || this.held[this.seat]) this.hands.pressed = this.hands.released = 0;      // meant for a menu
    if (!this.fault && Math.floor(this.quiet / ASK) > Math.floor(was / ASK)) this.send('k');
  }

  /** The buttons of both for the next step, in the order of the seats, good until the next call. null = wait and ask again with the next picture, as often as you like */
  next(): [Input, Input] | null {
    if (this.fault || this.paused) { this.missing = false; this.waited = 0; return null; }
    this.commit(); const n = this.tick, i = n % RING, own = this.mine[i], his = this.theirs[i]; if (!his) { this.missing = true; return null; }
    if (reports(n) && !this.settle(own, his)) return null;
    this.weigh(n); if (this.waited > LATE) this.owed = 0; this.mine[i] = this.theirs[i] = ''; this.missing = false; this.waited = 0; this.tick++;
    decode(own, this.pair[this.seat]); decode(his, this.pair[1 - this.seat]); return this.pair;
  }

  /** After every step with what `next` gave, before anything else touches the match */
  after(sim: Sim) {
    if (this.fault) return; if (this.tick % ROUND === CHECK) this.sum = digest(sim);
    if (!this.end && (sim.phase === 'full' || number(this.hisEnd.slice(0, 6)) === this.tick)) { this.end = hex(this.tick, 6) + digest(sim); this.send('z' + this.end); this.close(); }
  }

  // ------------------------------------------------------------------ pause
  /** Both stop before the same step, `delay` steps from now at the latest. It goes on when nobody asks for a pause any more */
  pause() { if (!this.held[this.seat]) this.hold(this.sent); }
  resume() { if (this.held[this.seat]) this.hold(NEVER); }
  /** nothing has been sent for the step `tick`, so the other side cannot have run it, whenever it hears of this */
  private hold(tick: number) { if (this.fault) return; this.holds[this.seat] = tick; this.send('h' + hex(++this.asks, 4) + hex(tick, 6)); }

  // ------------------------------------------------------------------ the other side
  /** a packet has come. Twice or in another order does no harm */
  receive(packet: string) {
    if (this.fault) return; if (!SHAPE.test(packet)) { this.fail('packet'); return; } const body = packet.slice(1); this.fresh = true;
    switch (packet[0]) {
      case 'f': if (!this.take(body)) this.fail('packet'); break;
      case 'h': { const count = number(body.slice(0, 4)); if (count > this.heard) { this.heard = count; this.holds[1 - this.seat] = number(body.slice(4)); } break; }
      case 'z': this.hisEnd ||= body; this.close(); break;
      case 'k': this.send('a'); break;      // from here and not with the next picture: a tab nobody looks at has none
      case 'x': this.fault = body as Fault;
    }
  }

  /** his frames find their places, false = there is something wrong with them */
  private take(body: string): boolean {
    let tick = number(body.slice(0, 6));
    for (let at = 6; at < body.length; tick++) {
      const frame = body.slice(at, (at += FRAME + (reports(tick) ? 9 : 0))), i = tick % RING; if (at > body.length || broken(frame) || tick > this.sent + DELAY.MAX) return false;
      if (tick < this.tick) continue; if (this.theirs[i] && this.theirs[i] !== frame) return false; this.theirs[i] = frame;
    }
    while (this.theirs[this.ready % RING]) this.ready++; return true;
  }

  // ------------------------------------------------------------------ this side
  /** Sends what is still missing up to `delay` steps ahead, for every step once: the first one takes what has been pressed, after a longer delay the others only what is held */
  private commit() {
    const from = this.sent, h = this.hands; let out = '';
    for (; this.sent <= this.tick + this.delay && this.sent < this.holds[this.seat]; this.sent++) { const frame = encode(h) + (reports(this.sent) ? this.report() : ''); this.mine[this.sent % RING] = frame; out += frame; h.pressed = h.released = 0; }
    if (out) this.send('f' + hex(from, 6) + out);
  }
  private report() {
    const { sum } = this; if (!sum) throw new Error('Lockstep: after(sim) has to follow every step'); this.sum = ''; return hex(clamp(this.low[1], LEAST, MOST) - LEAST, 1) + sum;
  }

  /** How many of his steps were in hand when step n was due? Below 0: it had to wait so long. Not right after a new delay, it takes a while until that is felt */
  private weigh(n: number) {
    const at = n % ROUND; if (at <= DELAY.MAX || at >= CHECK) return; if (at === DELAY.MAX + 1) this.low = [MOST, MOST];
    const v = this.waited ? -Math.max(1, Math.round(this.waited / (STEP * 1000))) : this.ready - n - 1, [a, b] = this.low; this.low = v < a ? [v, a] : [a, Math.min(b, v)];
  }

  /** Both reports are there, and both sides read the same in them: is it still one match, and is the delay the right one? Whoever has more time in hand is behind and hurries a little */
  private settle(own: string, his: string): boolean {
    if (own.slice(FRAME + 1) !== his.slice(FRAME + 1)) { this.fail('desync'); return false; }
    const mine = number(own[FRAME]) + LEAST, theirs = number(his[FRAME]) + LEAST, both = mine + theirs; this.even = 1 + ((mine - theirs) * EVEN) / ROUND; this.calm = both >= ROOM ? this.calm + 1 : 0; this.tight = both < 0 ? this.tight + 1 : 0;
    if (this.tight > 1) this.delay = Math.min(DELAY.MAX, this.delay + Math.ceil(-both / 2)); else if (this.calm > CALM && this.delay > DELAY.MIN) this.delay--;      // one bad round is chance, two in a row are the line
    return true;
  }

  /** The last word on the match. He is through with it at a step this side has run already, and here it went on: that was not the same one */
  private close() { const { end, hisEnd } = this; if (end && hisEnd ? end !== hisEnd : hisEnd && number(hisEnd.slice(0, 6)) <= this.tick) this.fail('desync'); }
  private fail(fault: Fault) { if (this.fault) return; this.fault = fault; this.send('x' + fault); }
}
