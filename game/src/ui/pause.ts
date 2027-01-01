// The pause of a match, like the graphics of a broadcast over the picture that stands still: who plays whom and how it stands at the foot of the pitch, what can be done on the sheet at the right. In training the exercise takes the place of the score.
//   Hud.pause() puts this page into the panel of all the others (.pn), so keys, pads and the focus find its buttons as they always do. What a button does, and which of them there are, comes from app.ts; here is only what they look like.
// A button always reads as one line, "KAMERA: GENİŞ" or "AYARLAR · F3", also where its two halves stand apart.
import './pause.css';
import type { Sim } from '../game/sim.ts';
import type { Kit, Team } from '../player/kit.ts';
import { apart, CLASH, light } from '../player/wardrobe.ts';
import { icon, type Icon } from './icons.ts';
import { words } from './match-words.ts';
import { art, attrs, h } from './menu.ts';

/** go = on with the match, set = something to change or to look at, out = this match is over with it, tool = beside the match */
type Role = 'go' | 'set' | 'out' | 'tool';
export interface PauseAct { role: Role; icon: Icon; name: string; /** what is chosen with it by now */ value?: string; /** the key that does the same */ key?: string; /** what it is about */ note?: string; go(): void }
/** one thing both teams are compared in: as it is written, and how the bar is shared out */
export interface Stat { name: string; text: readonly [string, string]; part: readonly [number, number] }
/** how a match stands, or stood when a moment was marked */
export interface Game {
  /** what is being played */ what: string; home: Team; away: Team; score: readonly [number, number]; /** beside the clock: the half, or the kicks from the mark */ half: string; clock: string; /** the minutes that have been added */ plus?: string;
  /** whose team it is, over its name. `people` = the marks P1 and P2 */ who?: readonly [string, string]; people?: boolean; stats?: readonly Stat[]; note?: string;
}
/** an exercise and how far its goals are */
export interface Drill { /** how many of its goals are done */ what: string; /** our own drawing of it */ plan: string; name: string; about: string; goals: readonly { name: string; n: number; of: number }[] }
export type Board = Game | Drill;
export interface Pause {
  title: string; /** somebody's pad has gone: what to do about it comes before everything else */ lost: boolean; /** and it is there again */ back: boolean; /** what has happened, '' = nothing */ say: string;
  /** who plays with what, and the line of the goal video: both are HTML of our own */ seats: string; line: string; board: Board; acts: readonly PauseAct[];
}

/** s: before the ball has been in play for so long nobody has had it more than the other */
const EARLY = 5;
/** the same numbers as in the table of the break, as many as somebody reads in passing */
export function stats(S: Sim): Stat[] {
  const { stats: N, pct } = words(), { shots, on, poss } = S.stats, all = poss[0] + poss[1], count = (name: string, n: readonly number[]): Stat => ({ name, text: [String(n[0]), String(n[1])], part: [n[0], n[1]] });
  const ball = Math.round((poss[0] / (all || 1)) * 100); return [count(N.shots, shots), count(N.on, on), all < EARLY ? count(N.ball, [0, 0]) : { name: N.ball, text: [pct(ball), pct(100 - ball)], part: [ball, 100 - ball] }];
}

/** 0..255: a colour that shines less than that is lost on the night blue */
const DARK = 62, shine = (s: string) => [0.299, 0.587, 0.114].reduce((n, k, i) => n + k * parseInt(s.slice(1 + i * 2, 3 + i * 2), 16), 0);
/** A colour for each side of the bars: the shirts they wear, or what else is on them if a shirt cannot be seen there or both look alike. The home side is the last to give way */
export function pair(home: Kit, away: Kit): [string, string] {
  const of = (k: Kit) => [k.shirt, k.shirt2, k.accent].filter((c) => shine(c) >= DARK), H = of(home), A = of(away); for (let n = 0; n < H.length + A.length; n++) for (let i = 0; i <= n; i++) if (H[i] && A[n - i] && apart(H[i], A[n - i]) >= CLASH) return [H[i], A[n - i]]; return [H[0] ?? '#ffffff', A[0] ?? '#8fa3c7'];
}

/** a bar of pieces, each with its share and its colour. Without any it is only the groove */
const bar = (...L: (readonly [share: number, colour: string])[]) => { const e = h('span', 'ps-bar', ...L.filter(([n]) => n > 0).map(([n, k]) => { const i = h('i'); i.style.flexGrow = String(n); i.style.background = k; return i; })); attrs(e, { 'aria-hidden': true }); return e; };

function side(b: Game, t: Team, i: 0 | 1, crest: (t: Team) => string) {
  const { shirt, shirt2, accent } = t.kit, who = b.who ? [h('i', b.people ? `who an${i ? ' two' : ''}` : 'ps-who', b.who[i])] : [], e = h('div', `ps-team${i ? ' away' : ''}`, art('ps-crest', crest(t)), h('span', 'ps-id', ...who, h('b', 'an', t.name)));
  for (const [k, v] of [['--c', shirt], ['--c2', shirt2], ['--c3', accent], ['--ink', light(shirt) ? '#10141c' : '#fff']]) e.style.setProperty(k, v); return e;
}
function game(b: Game, crest: (t: Team) => string) {
  const { score, half, clock, plus } = b, [H, A] = pair(b.home.kit, b.away.kit), time = h('div', 'ps-time', ...(half ? [h('span', '', half)] : []), ...(clock ? [h('b', 'an', clock)] : []), ...(plus ? [h('em', '', plus)] : []));
  const sum = h('div', 'ps-score', side(b, b.home, 0, crest), h('div', 'ps-mid', h('b', 'an', String(score[0])), h('i', 'ps-to'), h('b', 'an', String(score[1]))), side(b, b.away, 1, crest), time);
  attrs(sum, { role: 'img', 'aria-label': `${b.who ? b.who[0] + ' ' : ''}${b.home.name} ${score[0]} - ${score[1]} ${b.who ? b.who[1] + ' ' : ''}${b.away.name}, ${[half, clock, plus].filter(Boolean).join(' ')}` });
  const row = ({ name, text, part }: Stat) => { const n = (i: 0 | 1) => h('td', part[i] < part[1 - i] ? 'an less' : 'an', text[i]), what = h('th', '', name, bar([part[0], H], [part[1], A])); what.scope = 'row'; return h('tr', '', n(0), what, n(1)); };
  const more = [...(b.stats ? [h('table', 'ps-stats', h('tbody', '', ...b.stats.map(row)))] : []), ...(b.note ? [h('p', 'ps-note', b.note)] : [])]; return [h('p', 'ps-what', b.what), sum, ...(more.length ? [h('div', 'ps-body', ...more)] : [])];
}
function drill(b: Drill) {
  const goals = b.goals.map(({ name, n, of }) => h('li', n >= of ? 'done' : '', h('span', '', name), h('b', 'an', `${n}/${of}`), bar(...Array.from({ length: of }, (_, i) => [1, i < n ? 'var(--tone)' : '#ffffff2e'] as const))));
  return [h('p', 'ps-what', b.what), h('div', 'ps-body ps-solo', h('div', 'ps-lead', art('ps-plan', b.plan), h('div', '', h('b', 'an', b.name), h('p', '', b.about))), h('ul', 'ps-goals', ...goals))];
}

function button(a: PauseAct) {
  const name = h('span', 'ps-name', a.name), text = h('span', 'ps-text', name), b = h('button', `ps-${a.role}${a.role === 'go' && a.name.length > 12 ? ' long' : ''}`, art('ps-ic', icon(a.icon)), text); b.type = 'button';
  if (a.value !== undefined) { name.append(h('i', '', ':')); text.append(' ', h('b', '', a.value)); } else if (a.key || a.note) text.append(' ', h('i', '', '·'), ' ', a.key ? h('kbd', '', a.key) : h('em', '', a.note!)); text.classList.toggle('two', text.childNodes.length > 1);
  b.onclick = (e) => { e.stopPropagation(); a.go(); }; b.onkeydown = (e) => { if (e.repeat && /Enter|Space/.test(e.code)) e.preventDefault(); /* held since before the panel was there: that was about something else */ }; return b;
}

/** `crest` draws the crest of a club (hud.ts) */
export function pausePage(v: Pause, crest: (t: Team) => string): HTMLElement {
  const own = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return [...t.content.childNodes]; }, of = (r: Role) => v.acts.filter((a) => a.role === r).map(button), board = h('div', 'ps-card', ...('plan' in v.board ? drill(v.board) : game(v.board, crest)));
  const say = v.say ? [h('p', v.back ? 'say good' : 'say', ...(v.back ? [art('ps-ic', icon('check'))] : []), v.say)] : [], head = h('header', 'ps-head', h('h3', 'an', v.lost ? art('ps-sign', icon('unplug')) : h('span', 'ps-sign'), v.title), h('i', 'ps-line'), ...say, ...own(v.seats)); for (const p of say) attrs(p, { id: 'ps-say', role: 'status' });
  const box = h('div', v.lost ? 'bx ps-lost' : 'bx', head, h('section', 'ps-board', board), h('div', 'ps-side', h('div', 'bt', h('div', 'ps-main', ...of('go'), h('div', 'ps-sets', ...of('set')), h('div', 'ps-outs', ...of('out'))), h('div', 'ps-tools', ...of('tool'))), ...own(v.line)));
  attrs(box, { role: 'dialog', 'aria-modal': true, 'aria-label': v.title, 'aria-describedby': v.say ? 'ps-say' : null });
  // The mouse beside a button takes the focus from none of them, and Tab stays on this page: behind the last button comes the first one again
  box.onmousedown = (e) => { if (!(e.target as Element).closest('button')) e.preventDefault(); };
  box.onkeydown = (e) => { if (e.code !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return; const L = [...box.querySelectorAll('button')], [end, to] = e.shiftKey ? [L[0], L.at(-1)] : [L.at(-1), L[0]]; if (document.activeElement === end) { e.preventDefault(); to?.focus(); } };
  return box;
}
