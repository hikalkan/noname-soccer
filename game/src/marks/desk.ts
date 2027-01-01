import { Board } from './board.ts';
import { button, make, write } from './dom.ts';
import type { Film } from './film.ts';
import { Broken, fileName, NOTE, pack, renamed, tidy, unpack } from './format.ts';
import { download, KEEP, Shelf, type Kept } from './shelf.ts';
import { Way } from './way.ts';
import { texts, type Lang, type Text } from './words.ts';
import type { Take } from '../training/moment.ts';

type Page = '' | 'note' | 'fail' | 'list' | 'watch';
/**
 * What is laid over the standing match: the note for a marked moment, the list of the saved ones, and the board that shows one again. As long as it is open no key gets through to the game,
 * only keys that go up do: whoever let go of one in here is not running on afterwards. It says "saved" when the browser has it on the disk, not before.
 */
export class Desk {
  private root = make('div', 'mk off'); private toast = make('div', 'mk-toast off'); private page: Page = ''; private T!: Text; private film: Film | null = null; private file: { name: string; data: Blob } | null = null; private board: Board | null = null; /** the way back from the board */ private exit: HTMLElement | null = null; private busy = false; private timer = 0;
  private input = make('input', 'mk-in'); private say = make('p', 'mk-say'); /** what the arrows walk through, line by line */ private lines: HTMLElement[][] = []; /** somebody sits at the keyboard, and note, list and board are his until he is done: whatever the other one does with his pad is not about them */ private writing = false;
  private shelf: Shelf; private lang: () => Lang; private closed: () => void; /** Leads from a moment onto the pitch, and the strip under the board that asks for it. null = the pitch is not free: there is a match to go back to */ private play: ((t: Take) => void) | null = null; private way: Way | null = null;
  /** `closed` = the match may go on */
  constructor(parent: HTMLElement, lang: () => Lang, closed: () => void, shelf = new Shelf()) {
    this.lang = lang; this.closed = closed; this.shelf = shelf; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.toast.setAttribute('role', 'status'); this.say.setAttribute('role', 'status'); this.input.type = 'text'; this.input.maxLength = NOTE; this.input.autocomplete = 'off'; this.input.spellcheck = false; this.input.oninput = () => { this.writing = true; }; parent.append(this.root, this.toast);
  }
  get on() { return this.page !== ''; }

  /** a moment has been marked. `typing` = with a key, so somebody sits at the keyboard and is about to write: until he is done the pads mean nothing */
  note(film: Film, typing: boolean) { this.open(); this.film = film; this.input.value = ''; this.writing = typing; this.showNote(); if (!typing) this.lines[1][0].focus({ preventScroll: true }); }
  /** only the saved ones. From the title screen each of them can be played with `play`, once the desk is closed; `from` = the one somebody has just come back from */
  list(typing = false, play: ((t: Take) => void) | null = null, from?: Take) { this.open(); this.writing = typing; this.play = play; if (from) this.showBoard(from.film, from.row, from.side); else void this.showList(); }

  // ------------------------------------------------------------------ keys, pads
  private down = (e: KeyboardEvent) => {
    e.stopPropagation(); if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code, typing = e.target === this.input, stop = () => e.preventDefault();
    if (c === 'Tab') { stop(); const L = this.lines.flat(), i = L.indexOf(document.activeElement as HTMLElement); L[(i + (e.shiftKey ? -1 : 1) + L.length) % L.length]?.focus(); } else if (c === 'Escape') { stop(); if (!e.repeat) this.escape(); }
    else if (this.board) { const W = this.way, at = document.activeElement; W?.hand(false); if ((at === this.exit || W?.buttons.some((b) => b === at)) && /Enter|Space/.test(c)) return; /* the browser presses it */ if ((!e.repeat && W?.key(c)) || this.board?.key(c, e.shiftKey)) stop(); } else if (c === 'Enter' || c === 'NumpadEnter') { stop(); if (!e.repeat) this.enter(); } else if (c === 'ArrowUp' || c === 'ArrowDown') { stop(); this.move(0, c === 'ArrowUp' ? -1 : 1); } else if ((c === 'ArrowLeft' || c === 'ArrowRight') && !typing) { stop(); this.move(c === 'ArrowLeft' ? -1 : 1, 0); }
  };
  /** a button of a pad, named as in core/input.ts */
  pad(c: string) {
    if (this.writing) return; this.way?.hand(true); if (c === 'Pad1') this.back(); else if (c === 'Escape') this.escape(); else if (this.board) { if (!this.way?.key(c)) this.board.key(c); } else if (c === 'Enter') this.enter(); else { const n = ['Pad14', 'Pad15', 'Pad12', 'Pad13'].indexOf(c); if (n >= 0) this.move(n === 0 ? -1 : n === 1 ? 1 : 0, n === 2 ? -1 : n === 3 ? 1 : 0); }
  }
  private move(x: number, y: number) { const L = this.lines, i = L.findIndex((l) => l.includes(document.activeElement as HTMLElement)); if (i < 0) { L[0]?.[0]?.focus(); return; } const j = L[i].indexOf(document.activeElement as HTMLElement), k = Math.max(0, Math.min(L.length - 1, i + y)), l = L[k]; l[y ? Math.min(j, l.length - 1) : (j + x + l.length) % l.length].focus(); }
  private enter() { const b = this.lines.flat().find((e) => e === document.activeElement); if (b && b !== this.input) b.click(); else if (this.page === 'note') void this.save(this.input.value); else this.lines[0]?.[0]?.focus(); }
  private escape() { if (this.page === 'note') void this.save(''); else this.back(); }
  /** one page back, from the first one to the match. What could not be saved is only thrown away with the button that says so */
  private back() { if (this.busy || this.page === 'fail') return; if (this.page === 'watch') void this.showList(); else if (this.page === 'list' && this.film) this.showNote(); else this.leave(); }

  // ------------------------------------------------------------------ pages
  private open() { this.T = texts(this.lang()); if (!this.on) addEventListener('keydown', this.down, true); this.busy = this.writing = false; this.film = this.file = this.play = null; this.hint(''); }
  private leave(text = '') { this.shut(); this.page = ''; this.film = this.file = null; this.lines = []; this.root.className = 'mk off'; this.root.replaceChildren(); removeEventListener('keydown', this.down, true); this.hint(text); this.closed(); }
  private shut() { this.board?.dispose(); this.board = this.way = null; }
  private hint(text: string) { clearTimeout(this.timer); write(this.toast, text); this.toast.className = text ? 'mk-toast' : 'mk-toast off'; if (text) this.timer = setTimeout(() => { this.toast.className = 'mk-toast off'; }, 2600) as unknown as number; }
  private show(page: Page, lines: HTMLElement[][], ...kids: Node[]) { this.shut(); this.page = page; this.lines = lines; write(this.say, ''); this.root.className = `mk ${page}`; this.root.replaceChildren(...kids); }

  private showNote() {
    const T = this.T, f = this.film!, m = f.head.mark, H = f.head, many = button(T.list, 'plain', () => void this.showList()), acts = [button(T.save, 'first', () => void this.save(this.input.value)), button(T.plain, '', () => void this.save('')), button(T.drop, '', () => this.back()), many]; acts[0].append(make('kbd', '', 'Enter')); acts[1].append(make('kbd', '', 'Esc'));
    this.input.setAttribute('aria-label', T.ask); this.show('note', [[this.input], acts], make('div', 'mk-card', make('h3', '', T.title), make('p', 'mk-what', `${f.clock(m)}' · ${H.clubs[0].name} ${f.score(m)} ${H.clubs[1].name}`), make('label', '', T.ask, this.input), make('div', 'mk-act', ...acts), this.say)); this.input.focus({ preventScroll: true });
    void this.shelf.count().then((n) => { if (this.page === 'note') write(many, `${T.list} (${n})`); }, () => {});
  }
  private async save(note: string) {
    const f = this.film, T = this.T; if (!f || this.busy) return; this.busy = true; write(this.say, T.saving); f.head.note = tidy(note);
    try { const m = f.head.mark; this.file = { name: fileName(f, this.lang()), data: new Blob([await pack(f)], { type: 'application/json' }) }; await this.shelf.put({ at: f.head.at, ...this.file, match: `${f.head.clubs[0].name} ${f.score(m)} ${f.head.clubs[1].name}`, clock: f.clock(m), note: f.head.note }); this.busy = false; this.leave(T.saved); }
    catch (e) { console.warn('pozisyon saklanamadı', e); this.busy = false; this.showFail(); }
  }
  private showFail() {
    const T = this.T, file = this.file, go = button(T.go, '', () => this.leave()), acts = file ? [button(T.file, 'first', () => { download(file.name, file.data); write(this.say, T.started); go.focus(); }), go] : [go]; this.show('fail', [acts], make('div', 'mk-card', make('h3', '', T.failed), make('p', '', file ? T.why : T.lost), make('div', 'mk-act', ...acts), this.say)); acts[0].focus();
  }
  private async showList(at = 0) {
    const T = this.T, back = button(T.back, '', () => this.back()), body = make('div', 'mk-list'), card = make('div', 'mk-card wide', make('h3', '', T.list), body, make('div', 'mk-act', back), this.say); this.show('list', [[back]], card); back.focus(); let L: Kept[]; try { L = await this.shelf.all(); } catch (e) { console.warn('kayıtlar okunamadı', e); if (this.page === 'list' && body.isConnected) write(this.say, T.unread); return; }
    if (this.page !== 'list' || !body.isConnected) return; const rows = L.map((m, i) => {
      let sure = false; const when = new Date(m.at).toLocaleString(T.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), del = button(T.del, '', () => { if (!sure) { sure = true; write(del, T.sure); del.onblur = () => { sure = false; write(del, T.del); }; return; } del.onblur = null; void this.shelf.drop(m.id).then(() => this.showList(i), () => write(this.say, T.unread)); });
      const acts = [button(T.watch, '', () => void this.watch(m)), button(T.get, '', () => { download(renamed(m.name, this.lang()), m.data); write(this.say, T.started); }), del]; body.append(make('div', 'mk-row', make('b', '', `${m.clock}'`), make('div', '', make('span', '', m.note || T.none), make('small', '', `${m.match} · ${when}`)), ...acts)); return acts;
    }); write(this.say, L.length ? T.keeps(KEEP) : T.empty); this.lines = [...rows, [back]]; (rows[Math.min(at, rows.length - 1)]?.[0] ?? back).focus();
  }
  private async watch(m: Kept) {
    const T = this.T; let f: Film; try { f = await unpack(await m.data.text()); } catch (e) { write(this.say, e instanceof Broken ? T.broken[e.fault] : T.broken.json); return; } if (this.page !== 'list') return; this.showBoard(f);
  }
  private showBoard(f: Film, row = f.head.mark, side = f.head.seats[0] ? 1 as const : 0 as const) {
    const T = this.T, play = this.play, back = (this.exit = button(T.back, 'mk-back', () => this.back())), stage = make('div', play ? 'mk-stage mk-low' : 'mk-stage'), way = play && new Way(f, T.way, side, (t) => { this.leave(); play(t); }, (r) => this.board?.go(r));
    this.show('watch', [], stage, ...(way ? [way.bar] : []), back); const board = (this.board = new Board(stage, f, this.lang())); this.way = way; if (way) { board.begins = way.at; board.go(row); } this.lines = [[...board.buttons, ...(way?.buttons ?? []), back]]; back.blur();
  }
}
