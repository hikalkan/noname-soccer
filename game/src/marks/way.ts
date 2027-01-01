import type { Side } from '../game/people.ts';
import { man, Moments, type Take } from '../training/moment.ts';
import { button, make, write } from './dom.ts';
import type { Film } from './film.ts';
import type { Text } from './words.ts';

/** what is printed on the four buttons, for whoever has the keyboard or a pad, and what core/input.ts calls the pad's: none of them means anything to the board */
const KEYS = ['P', 'S', 'N', 'T'], CAPS = ['SELECT', 'LT', 'RT', 'L3'], PADS = ['Pad8', 'Pad6', 'Pad7', 'Pad10'];
const seconds = (s: number) => s.toFixed(2).replace('-', '−');

/**
 * The strip under the board: from the frame that is watched into the game. It says with which frame that would begin and what is left out for it, lets somebody choose the side, and leads to the beginning of a shot.
 * It only reads the film. Whoever opens it says what `go` and `jump` do.
 */
export class Way {
  readonly bar: HTMLElement; readonly buttons: HTMLButtonElement[]; private T: Text['way']; private f: Film; private M: Moments; private side: Side; private row = 0; private start = -1; private go: (t: Take) => void; private jump: (row: number) => void;
  private caps: HTMLElement[]; private from = make('b'); private who = make('span');
  constructor(f: Film, T: Text['way'], side: Side, go: (t: Take) => void, jump: (row: number) => void) {
    this.f = f; this.T = T; this.M = new Moments(f); this.side = side; this.go = go; this.jump = jump; this.from.setAttribute('role', 'status'); const acts = [() => this.play(), () => this.shot(), () => this.near(), () => this.turn()];
    this.caps = KEYS.map((k) => make('kbd', '', k)); this.buttons = [T.go, T.shot, T.near, T.side('')].map((text, i) => { const b = button('', i ? '' : 'first', () => { acts[i](); b.blur(); }); b.append(make('span', '', text), this.caps[i]); return b; });
    this.bar = make('div', 'mk-way', make('div', 'mk-ways', ...this.buttons), make('div', 'mk-tell', this.from, this.who, make('small', '', T.note)));
  }
  /** for Board.begins: another frame is on the board */
  at = (row: number) => { this.row = row; this.start = this.M.near(row); this.tell(); return this.start; };
  /** true = it was one of these four */
  key(code: string): boolean { const i = Math.max(KEYS.indexOf(code.replace('Key', '')), PADS.indexOf(code)); if (i < 0) return false; this.buttons[i].click(); return true; }
  /** the caps of the hand that is on the keys */
  hand(pad: boolean) { this.caps.forEach((c, i) => write(c, (pad ? CAPS : KEYS)[i])); }

  private play() { if (this.start >= 0) this.go({ film: this.f, row: this.start, side: this.side }); }
  private shot() { const to = this.M.before(this.row); if (to >= 0) this.jump(to); else if (this.M.fit) write(this.from, this.T.calm); }
  private near() { if (this.start >= 0) this.jump(this.start); }
  private turn() { this.side = this.side ? 0 : 1; this.tell(); }
  private tell() {
    const { T, f, M, row, start, side } = this, { clubs, fps } = f.head, why = M.at(row), can = start >= 0, now = f.v(row, 'dir') * (side ? -1 : 1); write(this.buttons[3].firstElementChild as HTMLElement, T.side(clubs[side].short));
    this.buttons.forEach((b, i) => { const no = !(i === 1 ? M.shots.length : i === 2 ? can && start !== row : can); b.setAttribute('aria-disabled', String(no)); b.classList.toggle('no', no); });
    write(this.from, !M.fit ? T.unfit : !can ? T.none : why ? `${T.why[why]}. ${T.skip(seconds(Math.abs(row - start) / fps), seconds(f.sec(start)))}` : T.here(seconds(f.sec(start)))); write(this.who, can ? `${T.who(f.name(man({ film: f, row: start, side })), clubs[side].name, clubs[side ? 0 : 1].name)} · ${now > 0 ? T.right : T.left}` : '');
  }
}
