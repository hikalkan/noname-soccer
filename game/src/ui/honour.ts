// The man of the match as a caption over the farewell, the way television does it: his number, his name and what he has done. He is the one the third page of the analysis begins with (game/merits.ts), and every word is one the game has said already: those of that page, and what the screen called his goal when it fell.
// It knows no clock and no keys. app.ts puts it up during the scene, `when` says how far into it, and takes it away again, at the latest with the scene.
import './honour.css';
import { lang, onLang } from '../core/lang.ts';
import type { How } from '../game/chance.ts';
import { stamp, type Ledger } from '../game/ledger.ts';
import { standouts, type Deed, type Standout } from '../game/merits.ts';
import type { Sim } from '../game/sim.ts';
import type { Territory } from '../game/territory.ts';
import type { Team } from '../player/kit.ts';
import { SAY } from './analysis-star.ts';
import { crest } from './hud.ts';
import { words } from './match-words.ts';

/** seconds it stays, if the picture does; and how long before the next picture it begins to go: the fade of honour.css and a frame or two */
export const STAY = 2.8, FADE = 0.3;
/** Seconds into the farewell until it comes, always over a picture his own side is in (`cuts` in parade.ts): the winners are seen first and the losers after them, after a draw both of them together once they have shaken hands. won = -1: nobody has */
export const when = (team: number, won: number) => (won < 0 ? 3.1 : team === won ? 1.1 : 2.9);
/** and until it goes, if it has come at `t`: it belongs to that picture and is gone when the next one shows the other side. `cuts` = when the pictures change */
export const until = (t: number, cuts: readonly number[]) => Math.min(t + STAY, (cuts.find((c) => c > t) ?? Infinity) - FADE);

/** what people remember of a match. Somebody who has only passed, run and won the ball gets no caption */
const big = (d: Deed) => /^(goal|assist|save|block)$/.test(d.kind);
/** whom it is for, null = nobody has stood out like that, and then there is no caption */
export function hero(S: Sim, book: Ledger, field: Territory): Standout | null { const q = standouts(S.ps, book, field, 1).at(0); return q?.deeds.some(big) ? q : null; }

/** how he has scored, '' = there is no word of its own for it */
function how({ kind, shots }: Deed): string {
  const T = words(), l = kind === 'goal' ? shots.at(0)?.look : undefined, named: Partial<Record<How, string>> = { ...T.how, pen: T.penalty, free: T.set.freekick }; return l ? named[l.how] ?? (l.storm ? T.storm : '') : '';
}
const minutes = (d: Deed) => d.at.map((m) => `${stamp(m)}'`).join(' ');
/** The best two things he has done: what has happened once with its minute, the rest with its number. Two or three goals and nothing else: when they fell */
export function told(q: Standout): string[] {
  const L = q.deeds.filter(big).slice(0, 2), [a] = L, says = L.map((d) => (d.n > 1 ? `${d.n} ${SAY[lang()].deed[d.kind](d.n)}` : `${minutes(d)} ${how(d) || SAY[lang()].deed[d.kind](1)}`)); if (L.length === 1 && a.kind === 'goal' && (a.n === 2 || a.n === 3)) says.push(minutes(a)); return says;
}

export class Honour {
  private e = document.createElement('div'); /** who is up */ private up: { q: Standout; team: Team; num: number } | null = null;
  /** `over` = the first thing on the page that has to lie over it: the title screen, after which come the curtain and the panels */
  constructor(over: HTMLElement) { this.e.className = 'hn off'; this.e.setAttribute('role', 'status'); over.before(this.e); onLang(() => this.write()); }
  show(q: Standout, team: Team, num: number) { this.up = { q, team, num }; this.write(); this.e.className = q.team ? 'hn away' : 'hn'; }
  off() { this.up = null; this.e.classList.add('off'); }
  private write() {
    if (!this.up) return; const { q, team, num } = this.up; this.e.lang = lang();
    this.e.innerHTML = `<div class="nr">${crest(team)}<b class="an">${num}</b></div><div class="nm"><small>${SAY[lang()].first}</small><b class="an">${team.players[q.by]}</b></div><div class="dd">${told(q).map((s) => `<b class="an">${s}</b>`).join('')}</div>`;
  }
}
