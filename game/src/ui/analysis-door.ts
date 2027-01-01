// The match analysis as the game puts it up: the screen itself is analysis.ts, this is who may open it, and with which keys.
//   `free` = nothing else lies over the panel. The note of F8 does: Tab, Y and Enter are about the note then, on the keyboard as well as on a pad.
//   `live` = a match is on and no panel is up, so there is nothing on the page to choose from. Tab would walk out of it into the bar of the browser then, the window would lose the keyboard and the match would be paused: it stays here and does nothing.
//            Shift+Tab is still the way out for whoever looks for one, and in every panel, note and menu Tab does what it always does.
// On the keyboard Y does the same as on a pad. And a key belongs to the screen, or to the match, until it is let go, however long that takes: whoever keeps Tab down does not run through the buttons of the panel that comes up or is left.
import { Analysis } from './analysis.ts';

export class AnalysisDoor extends Analysis {
  private free: () => boolean; private live: () => boolean; /** the key that has opened or closed the screen, was pressed in it, or is the Tab of a running match, as long as it is down */ private held = '';
  constructor(root: HTMLElement, free: () => boolean, live: () => boolean) {
    super(root); this.free = free; this.live = live; addEventListener('keydown', (e) => this.pressed(e), true);      // after the one of the screen, so that it is already known what the key has done there
    addEventListener('keyup', (e) => { if (e.code !== this.held) return; this.held = ''; e.preventDefault(); /* Space would click the button that has the focus now */ }, true);
  }
  override open(): boolean { return this.on || (this.free() && super.open()); }
  private pressed(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || /^F\d/.test(e.code)) return; const mine = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.code === 'Tab' && !e.shiftKey && this.free() && this.live()) { e.preventDefault(); this.held = e.code; return; }      // the game still hears it: any key leads on from a close-up
    if (e.repeat) { if (e.code === this.held) mine(); return; }
    if (e.code === 'KeyY') { if (this.on) this.close(); else if (!this.busy && this.open()) mine(); }
    this.held = this.busy ? e.code : '';
  }
}
