// Playing a friend, as the game sees it: the button on the title screen, the way to a connection (rooms.ts), the card before the match and whatever holds the match up (table.ts), and the match itself (session.ts) for the loop in app.ts.
//   frame()                  with every picture, whatever is on
//   on                       the match of these two is on the pitch, on its way there, or its result is up
//   live / shared            both machines still run it / until both have the same result it belongs to both, and nothing in it is up to this one alone
//   stopped                  nothing moves at the moment: a pause, buttons that do not come, a line that is dead
//   sample(I), time(dt), while (step(first)) ..       the loop, see session.ts. `S` is the real match: as long as it is live nobody but step() may touch it
//   hear(code, from)         everything Controls hears comes through here first, true = it is not for anybody else
import type { Dev } from '../core/binds.ts';
import type { From } from '../core/input.ts';
import { lang, onLang } from '../core/lang.ts';
import type { Sim } from '../game/sim.ts';
import { BTNS, newInput, type Input } from '../game/types.ts';
import { TEAMS, type Team } from '../player/kit.ts';
import { crest, PERSON } from '../ui/hud.ts';
import { icon } from '../ui/icons.ts';
import { art, attrs, button, h, put } from '../ui/menu.ts';
import { WORDS } from '../ui/words.ts';
import { STEP } from './frames.ts';
import { LOST } from './lockstep.ts';
import type { Choice, Terms } from './pact.ts';
import { invite, Rooms, type Link } from './rooms.ts';
import { Session, type Stage } from './session.ts';
import { Table, type Choice as Button, type Sheet, type Side } from './table.ts';
import { ROOM_WORDS } from './words.ts';

export interface Io {
  /** may the way to a friend be opened right now? */ can(): boolean; /** another screen lies over the match */ covered(): boolean; /** what would be played, if this one opens the room */ choice(): Choice; /** may the game change our man by itself? */ auto(): boolean;
  /** both want this match: on to the pitch with it, then begin() */ start(t: Terms): void; /** after the final whistle: after() says something else now */ news(): void; /** away from a match, back to the title screen */ home(): void; /** nothing has come of it, and the title screen is still there */ back(): void; settings(): void; /** a small sound */ tick(): void;
}
/** ms: buttons that come late are not worth a card before that; and how often the match is looked after while there are no pictures */
const LATE = 1200, BEAT = 500;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, whole = (ms: number) => Math.ceil(ms / 1000), nothing = () => {};

export class Duel {
  /** the button on the title screen, which gives it its place */ readonly launch: HTMLButtonElement; on = false;
  private io: Io; private rooms: Rooms; private table: Table; private s: Session | null = null; private word = h('span', 'nt-word'); private crests = new Map<Team, string>(); /** the curtain is up */ private begun = false; /** he has been asked whether he really wants to go */ private sure = false; /** what the match knows of his buttons */ private still = newInput();

  constructor(root: HTMLElement, io: Io) {
    this.io = io; this.launch = button('lb-set nt-door', 'online', art('lb-ic', icon('globe')), this.word, h('kbd', '', 'F')); this.launch.setAttribute('aria-haspopup', 'dialog'); this.launch.onclick = () => this.open();
    this.rooms = new Rooms((link) => this.meet(link), () => io.back()); this.table = new Table(root); this.words(); onLang(() => { this.words(); this.paint(); });
    setInterval(() => { this.s?.tick(!document.hidden); this.paint(); }, BEAT); /* a page that nobody sees gets no pictures */ addEventListener('pagehide', () => this.s?.leave());
  }
  private get W() { return ROOM_WORDS[lang()].duel; } private words() { put(this.word, this.W.door); attrs(this.launch, { 'aria-label': this.W.about, lang: lang() }); }

  // ------------------------------------------------------------------ for the title screen
  /** a screen of ours is open, or was only a moment ago */ get busy() { return this.rooms.busy || this.table.busy || (!!this.s && !this.on); }
  /** `code` = of the room somebody has been invited to */
  open(code = '') { if (this.io.can()) { this.io.tick(); this.rooms.open(code); } }
  /** the page has been opened with an invitation: its code is filled in, there is one button left to press */
  invited() { const code = invite(); if (code) this.open(code); }
  hear(code: string, from: From): boolean { const dev: Dev = from === 'kb' ? 'kb' : 'pad'; if (this.rooms.key(code) || this.table.hear(code)) return true; if (code !== 'KeyF' || dev !== 'kb' || !this.io.can()) return false; this.open(); return true; }

  // ------------------------------------------------------------------ for the match
  get S(): Sim | null { return this.on ? this.s!.S : null; } get live() { return this.begun && this.s!.live; } get shared() { return this.begun && !this.s!.settled; }
  /** the place of the one who sits here: 0 is at home and P1, 1 is P2, -1 = no match over the net */ get seat(): -1 | 0 | 1 { return this.on ? this.s!.seat : -1; }
  get stopped() { const { s } = this; return this.live ? s!.held.some(Boolean) || s!.late > LATE || s!.quiet > LOST : this.shared && s!.stage === 'end'; }
  /** how far the picture is between two steps, 0..1, and what the last one was given */ get part() { return this.s!.part; } get given() { return this.s!.given; }
  /** the curtain is up: from now on time runs */ begin() { this.begun = this.on; this.still = newInput(); }
  /** With every picture. `deaf` = he looks at a card or another screen: what he presses there is not for the match, which keeps the buttons it knows of as they are. One that he has let go meanwhile it hears of afterwards */
  sample(I: Input, deaf: boolean) { if (!deaf) for (const k of BTNS) { const now = I[k], was = this.still[k]; if (was.down && !now.down) now.released = true; was.down = now.down; } this.s!.sample(deaf ? this.still : I); }
  time(dt: number) { this.s!.time(dt); } step(first?: () => void) { return this.live && this.s!.step(first); } copy() { return this.s!.copy(); }
  pause() { if (this.on && this.s!.live) { this.s!.pause(true); this.paint(); } }
  /** gone from the match, or from the way there */
  quit() { const { s } = this; this.s = null; this.on = this.begun = this.sure = false; s?.leave(); this.paint(); }
  /** After the final whistle: what there is to say about another match, and the button for it. As long as he waits that one stays where it is: what ENTER does must never be to leave */
  after(rematch: string): { say: string; buttons: [string, string, () => void][] } {
    const { W, s } = this, one = (say: string, name: string, go: () => void): ReturnType<Duel['after']> => ({ say, buttons: [[name, '', go]] }); if (!s || s.stage === 'end') return { say: !s ? '' : s.why === 'left' ? W.gone : W.why[s.why || 'left'], buttons: [] };
    return s.stage !== 'over' ? one(W.soon, W.title.wait, nothing) : s.yes[s.seat] ? one(W.asked, W.title.wait, nothing) : one(s.yes[1 - s.seat] ? W.asks : '', rematch, () => { this.io.tick(); s.ready(); });
  }
  /** who he is and whom he plays for, for the first moment of the match */ side(club: string) { return this.W.side(PERSON[this.seat ? 1 : 0].tag, club); }
  /** the break goes on by itself */ next(sec: number) { return this.W.next(sec); }
  frame() { this.s?.tick(true); this.paint(); }

  // ------------------------------------------------------------------ the two are connected
  private meet(link: Link) {
    const { channel } = link, s: Session = (this.s = new Session({ host: link.host, send: (t) => { if (channel.readyState === 'open') try { channel.send(t); } catch { /* it has just closed, onclose says so */ } }, close: () => { setTimeout(() => link.close(), 400); /* the last word is still on its way */ } }, {
      choice: () => this.io.choice(), auto: () => this.io.auto(), clock: () => performance.now(), changed: (g) => { if (this.s === s) this.turn(g); },
    })); channel.onmessage = (e) => s.receive(e.data); channel.onclose = () => s.closed(); this.paint();
  }
  private turn(stage: Stage) { if (stage === 'match') { this.on = true; this.begun = this.sure = false; this.table.show(null); this.io.start(this.s!.terms!); } else if (this.begun && this.s!.settled) this.io.news(); this.paint(); }

  // ------------------------------------------------------------------ what lies on the table
  private paint() { this.table.show(this.sheet()); }
  private sheet(): Sheet | null {
    const { s, W, io } = this; if (!s || io.covered() || (this.on && (!this.shared || (s.live ? !this.stopped && !this.sure : s.stage !== 'end')))) return null; const H = ROOM_WORDS[lang()].help, base = { help: [H.walk, H.press, H.back] as const, lang: lang() }, w = W.title, l = W.lead, why = W.why[s.why || 'left'];
    const away = () => { io.tick(); this.quit(); io.back(); }, home = () => { io.tick(); io.home(); }, ask = (on: boolean) => () => { io.tick(); this.sure = on; this.paint(); }, out: Button = { key: 'out', text: W.leave, go: away }, leave: Button = { key: 'leave', text: W.leave, go: ask(true) };
    if (!this.on) {
      if (s.stage === 'end') return { ...base, key: 'off', title: w.off, lead: why, alone: true, back: away, buttons: [{ key: 'room', text: W.room, main: true, go: () => { this.quit(); this.rooms.open(); } }, { key: 'menu', text: W.menu, go: away }] };
      if (s.stage !== 'card') return { ...base, key: 'meet', title: w.meet, lead: l.meet, alone: true, busy: true, back: away, buttons: [out] };
      const mine = s.yes[s.seat]; return { ...base, key: 'card', title: w.card, lead: s.seat ? l.guest : l.host, alone: true, back: away, sides: this.sides(s), facts: this.facts(s.terms!), buttons: [{ key: 'ready', text: mine ? w.wait : W.ready, main: true, go: mine ? nothing : () => { io.tick(); s.ready(); } }, out] };
    }
    if (s.stage === 'end') return { ...base, key: 'end', title: w.end, lead: why, back: home, buttons: [{ key: 'menu', text: W.menu, main: true, go: home }] };
    if (this.sure) return { ...base, key: 'sure', title: w.sure, lead: l.sure, back: ask(false), buttons: [{ key: 'no', text: W.no, main: true, go: ask(false) }, { key: 'yes', text: W.yes, go: home }] };
    const on = () => { io.tick(); s.pause(false); this.paint(); }, wait = (key: 'lost' | 'his' | 'wait', note = ''): Sheet => ({ ...base, key, title: w[key], lead: l[key], note, back: ask(true), buttons: [leave] });
    if (s.quiet > LOST) return wait('lost', W.waits(whole(s.hope))); if (s.held[s.seat]) return { ...base, key: 'pause', title: w.pause, lead: l.pause, note: W.resumes(whole(s.left)), back: on, buttons: [{ key: 'on', text: W.resume, main: true, go: on }, { key: 'settings', text: `${W.settings} · F3`, go: () => io.settings() }, leave] };
    return s.held[1 - s.seat] ? wait('his', W.waits(whole(s.left))) : wait('wait');
  }
  private sides(s: Session): [Side, Side] {
    const { W, crests } = this, t = s.terms!, side = (i: 0 | 1): Side => { const club = TEAMS[i ? t.away : t.home]; if (!crests.has(club)) crests.set(club, crest(club)); return { crest: crests.get(club)!, club: club.name, tag: PERSON[i].tag, who: i === s.seat ? W.you : W.friend, sub: t.lines[i], state: s.yes[i] ? W.set : W.unset, ok: s.yes[i] }; }; return [side(0), side(1)];
  }
  /** what has been agreed on, in the words of the title screen */
  private facts(t: Terms): [string, string][] {
    const { half, time, sky, draw } = WORDS[lang()].line, air = (['clear', 'rain', 'snow'] as const)[t.sky], length = (half.of as Record<string, string>)[t.half]; return [[half.name, [length, clock(t.half)].filter(Boolean).join(' ')], [time.name, time.of[t.time]], [sky.name, sky.of[air]], [draw.name, draw.of[t.draw]], [this.W.lag, `${Math.round(t.delay * STEP * 1000)} ms`]];
  }
}
