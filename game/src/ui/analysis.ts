// The match analysis: a screen over the stadium with every shot of the match on the pitch, what each was worth, and who has pressed whom. It is offered at half-time and at the end, next to the panel that is there anyway.
// Tab, Y on a pad or its button open it, the same keys, Esc, Enter, A, B and START close it. While it is open, and a moment longer, nothing that is pressed gets to the panel under it, and the panel gets its focus back.
// The shots are its first page and what it always opens with. Q and E, LB and RB or 1, 2, 3 turn to where the match was played (analysis-field.ts) and to who stood out (analysis-star.ts): what a page shows and does with the arrows is its own business.
//   step(S) after every step of the match, before its events are thrown away · offer(...) when a panel has been put up · hear(...) before the game hears a key
// During the match there are only the two books (game/ledger.ts, game/territory.ts): the page is not touched before somebody opens the screen, and nothing is left on it afterwards.
import './analysis.css';
import { button, type From } from '../core/input.ts';
import { lang, type Lang } from '../core/lang.ts';
import type { How } from '../game/chance.ts';
import { dated, Ledger, minutes, stamp, type Goal, type Moment, type Shot } from '../game/ledger.ts';
import type { Sim } from '../game/sim.ts';
import { Territory } from '../game/territory.ts';
import type { Team } from '../player/kit.ts';
import { course, icon, lettering, mark, onPitch, pitch, sign, SIGNS, size, svg, tints, VIEW, type Sign } from './analysis-draw.ts';
import { FieldPage } from './analysis-field.ts';
import { caps, h, num, pct, press, t, type Page, type Scene } from './analysis-page.ts';
import { StarPage } from './analysis-star.ts';
import { crest, PERSON } from './hud.ts';

/** after closing the press that did it, or a second one in a hurry, must not start the next half, ms */
const CALM = 250;
/** sound and music can be switched from everywhere */
const SOUND = /^Key[MN]$/;
/** the pointer means the nearest shot, no further away than this, metres on the map */
const NEAR = 4;
/** a small picture for each page: a target, a pitch, a star */
const PAGES = ['M1.2 0A1.2 1.2 0 1 1-1.2 0A1.2 1.2 0 1 1 1.2 0M.45 0A.45.45 0 1 1-.45 0A.45.45 0 1 1 .45 0', 'M-1.35-.95H1.35V.95H-1.35ZM0-.95V.95M.4 0A.4.4 0 1 1-.4 0A.4.4 0 1 1 .4 0', 'M0-1.3 .38-.45 1.28-.4 .58.18 .82 1.08 0 .57-.82 1.08-.58.18-1.28-.4-.38-.45Z'];
interface Words {
  title: string; pages: [string, string, string]; turn: string; shut: string; /** by period, at its end */ when: [string, string, string, string]; over: string; period: [string, string, string, string]; pens: string; shots: (n: number, on: number) => string;
  how: Record<How, string>; storm: string; sign: Record<Sign, string>; list: string; walk: string; none: string; loose: string; own: string;
  goal: string; save: (who: string) => string; post: string; block: (who: string) => string; off: string; lost: string; void: string; /** on its way */ framed: string; turned: string;
  dist: string; angle: string; near: string; nobody: string; between: string; keeper: string; down: string; push: string; /** what the chart says, the names of the clubs go in between */ read: [string, string, string]; note: string; apart: string;
}
const SAY: Record<Lang, Words> = {
  tr: {
    title: 'MAÇ ANALİZİ', pages: ['ŞUTLAR', 'BÖLGE VE PAS', 'ÖNE ÇIKANLAR'], turn: 'Analiz sayfaları', shut: 'KAPAT', when: ['Devre arası', '90 dakikanın sonu', 'Uzatma arası', '120 dakikanın sonu'], over: 'Maç sonu', period: ['1. yarı', '2. yarı', 'Uzatma 1', 'Uzatma 2'], pens: 'Penaltılar', shots: (n, on) => `${n} şut, ${on} isabetli`,
    how: { shot: 'Şut', placed: 'Plase', first: 'Gelişine şut', header: 'Kafa', volley: 'Vole', bicycle: 'Röveşata', chip: 'Aşırtma', free: 'Serbest vuruş', corner: 'Köşe vuruşu', pen: 'Penaltı' }, storm: 'Fırtına', sign: { goal: 'Gol', save: 'Kurtarış', post: 'Direk', block: 'Engellendi', off: 'Dışarı', own: 'Kendi kalesine' }, list: 'POZİSYONLAR', walk: 'ile gez', none: 'Şut atılmadı.', loose: 'Şutsuz gol', own: 'Kendi kalesine',
    goal: 'Gol', save: (who) => `Kaleci ${who} kurtardı`, post: 'Direkten döndü', block: (who) => (who ? `${who} engelledi` : 'Savunma engelledi'), off: 'Dışarı gitti', lost: 'Kaleye ulaşmadı', void: 'Gol sayılmadı', framed: 'direğe çarptı', turned: 'yolda sekti',
    dist: 'Mesafe', angle: 'Kale açısı', near: 'En yakın rakip', nobody: 'uzakta', between: 'Aradaki rakip', keeper: 'Kaleci', down: 'yerde', push: 'BASKI', read: ['Yukarı ', ', aşağı ', '. Top rakip kaleye yaklaştıkça ve şut geldikçe yükselir, beyaz çizgi aradaki farktır.'],
    note: 'xG, bu oyunun kendi maçlarından çıkarılmış bir tahmindir: şutun vuruş anındaki yerine, baskıya ve vuruş türüne göre gol olma payı. Gerçek futbol verisi değildir.', apart: 'Seri penaltılar sayılmaz.',
  },
  en: {
    title: 'MATCH ANALYSIS', pages: ['SHOTS', 'TERRITORY AND PASSES', 'STANDOUTS'], turn: 'Pages of the analysis', shut: 'CLOSE', when: ['Half-time', 'End of 90 minutes', 'Extra time break', 'End of 120 minutes'], over: 'Full time', period: ['1st half', '2nd half', 'Extra 1', 'Extra 2'], pens: 'Penalties', shots: (n, on) => `${n} ${n === 1 ? 'shot' : 'shots'}, ${on} on target`,
    how: { shot: 'Shot', placed: 'Placed shot', first: 'First-time shot', header: 'Header', volley: 'Volley', bicycle: 'Overhead kick', chip: 'Chip', free: 'Free kick', corner: 'Corner kick', pen: 'Penalty' }, storm: 'Storm', sign: { goal: 'Goal', save: 'Saved', post: 'Woodwork', block: 'Blocked', off: 'Off target', own: 'Own goal' }, list: 'CHANCES', walk: 'to browse', none: 'No shots yet.', loose: 'Goal without a shot', own: 'Own goal',
    goal: 'Goal', save: (who) => `Saved by ${who}`, post: 'Hit the woodwork', block: (who) => (who ? `Blocked by ${who}` : 'Blocked'), off: 'Off target', lost: 'Never got there', void: 'Goal not given', framed: 'off the woodwork', turned: 'deflected',
    dist: 'Distance', angle: 'Goal angle', near: 'Nearest rival', nobody: 'far away', between: 'Rivals between', keeper: 'Keeper', down: 'on the ground', push: 'PRESSURE', read: ['', ' above, ', ' below. It rises as the ball gets closer to the goal and with every shot, the white line is the difference.'],
    note: 'xG is an estimate made from matches of this game: how likely a shot is to go in, judged by position, pressure and type at the moment of the strike. It is not real football data.', apart: 'Shoot-out kicks are not counted.',
  },
};

/** something on the map and in the list: a shot, or a goal nobody has shot. `x`, `z` = where, `end` = where the ball was when it was over */
interface Item { team: 0 | 1; at: Moment; shot: Shot | null; goal: Goal | null; name: string; sign: Sign; x: number; z: number; end: { x: number; z: number } | null; r: number; spot: SVGElement; row: HTMLElement }

export class Analysis {
  readonly book = new Ledger(); readonly field = new Territory(); /** it is on the screen */ on = false;
  private root: HTMLElement; private match: { S: Sim; teams: readonly [Team, Team]; pads: boolean } | null = null; /** which page is up, the tabs above it, and what stands under them */ private page = 0; private tabs: HTMLElement[] = []; private parts: HTMLElement[] = []; private shots: HTMLElement[] = []; /** the other pages, made when somebody turns to them and kept until the screen is closed */ private others: (Page | undefined)[] = []; private launch: HTMLElement | null = null; private from: HTMLElement | null = null; private until = 0;
  private box: HTMLElement | null = null; private items: Item[] = []; private at = -1; private T: Words = SAY.tr; private colors: [string, string] = ['', ''];
  private info!: HTMLElement; private list!: HTMLElement; private map!: SVGElement; private aim!: SVGElement; private now!: HTMLElement; private when: (m: Moment) => number = () => 0;

  constructor(root: HTMLElement) {
    this.root = root; addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); }, true);      // capturing: before anybody else. Letting go of Space would click the button that has the focus by then
    addEventListener('resize', () => { if (this.on) this.fit(); });
  }

  // ------------------------------------------------------------------ what the game tells it
  step(S: Sim) { this.book.step(S); this.field.step(S, this.book); if (this.match && (S !== this.match.S || (S.phase !== 'half' && S.phase !== 'full'))) { this.close(); this.match = this.launch = null; } }
  /** A panel for the break or the end is up: its button is put beside the others. It is none of them, so that arrows and Enter do in the panel what they have always done; `pads` = somebody has one */
  offer(S: Sim, home: Team, away: Team, pads: boolean) {
    const row = this.root.querySelector('.pn .bt'); if (!row) return; const b = (this.launch = h('div', 'ma-go', t('span', '', SAY[lang()].title), t('kbd', '', 'Tab'), ...(pads ? [t('kbd', 'round', 'Y')] : []))); this.match = { S, teams: [home, away], pads };
    b.lang = lang(); b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-haspopup', 'dialog'); b.onclick = (e) => { e.stopPropagation(); this.open(); }; b.onmousedown = (e) => e.preventDefault() /* the focus stays where it is */; row.append(b);
  }
  /** the panel it belongs to is still there */
  private get can() { const pn = this.launch?.closest('.pn'); return !!this.match && !!pn && !pn.classList.contains('off'); }
  /** open, or closed only a moment ago */
  get busy() { return this.on || performance.now() < this.until; }

  // ------------------------------------------------------------------ keys
  /** what Controls has heard, true = it is not for the game. The keyboard gets here only with what typed() has let through */
  hear(code: string, from: From): boolean {
    if (code === 'Blur' || SOUND.test(code)) return false; if (from === 'kb') return this.busy; if (!this.on) return this.busy || (code === 'Pad3' && this.open());
    const n = button(code); if (n === 12 || n === 14) this.arrow(-1, n === 14); else if (n === 13 || n === 15) this.arrow(1, n === 15); else if (n === 4) this.leaf(-1); else if (n === 5) this.leaf(1); else if (n === 2) this.other?.sift(); else if (n === 0 || n === 1 || n === 3 || n === 9) this.close(); return true;
  }
  private typed(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || SOUND.test(e.code)) return;      // shortcuts of the browser are left alone
    if (!this.busy) { const asked = e.code === 'Tab' ? !e.shiftKey : /^(Enter|NumpadEnter|Space)$/.test(e.code) && document.activeElement === this.launch; if (!asked || e.repeat || !this.open()) return; e.preventDefault(); e.stopPropagation(); return; }
    e.stopPropagation(); if (!/^F\d/.test(e.code)) e.preventDefault(); if (!this.on) return;
    switch (e.code) {
      case 'ArrowUp': case 'ArrowLeft': this.arrow(-1, e.code === 'ArrowLeft'); break; case 'ArrowDown': case 'ArrowRight': this.arrow(1, e.code === 'ArrowRight'); break; case 'Home': case 'End': this.end(e.code === 'End'); break;
      case 'KeyQ': case 'PageUp': if (!e.repeat) this.leaf(-1); break; case 'KeyE': case 'PageDown': if (!e.repeat) this.leaf(1); break; case 'Digit1': case 'Digit2': case 'Digit3': this.show(+e.code.slice(5) - 1); break; case 'KeyF': if (!e.repeat) this.other?.sift(); break;
      case 'Tab': case 'Escape': case 'Enter': case 'NumpadEnter': case 'Space': if (!e.repeat) this.close();
    }
  }

  // ------------------------------------------------------------------ open and close
  open(): boolean {
    if (this.on) return true; if (!this.can) return false; this.on = true; this.from = document.activeElement as HTMLElement | null; this.build(); this.root.classList.add('ma-on'); this.root.append(this.box!); this.list.focus({ preventScroll: true });
    this.at = -1; const goals = this.items.map((q) => q.sign === 'goal' || q.sign === 'own'); this.pick(goals.includes(true) ? goals.lastIndexOf(true) : this.items.length - 1); this.fit(); return true;
  }
  close() {
    if (!this.on) return; this.on = false; this.until = performance.now() + CALM; this.root.classList.remove('ma-on'); this.box?.remove(); this.box = null; this.items = []; this.parts = this.shots = this.tabs = []; this.others = [];
    if (this.from?.isConnected) this.from.focus({ preventScroll: true }); this.from = null;
  }

  // ------------------------------------------------------------------ the pages
  /** the page that is up, unless it is the one with the shots */
  private get other() { return this.others[this.page]; }
  private leaf(d: number) { this.show((this.page + d + PAGES.length) % PAGES.length); }
  private show(i: number) {
    if (!this.on || i === this.page) return; this.page = i; const { S, teams, pads } = this.match!, scene: Scene = { S, teams, pads, colors: this.colors, book: this.book, field: this.field }; if (i) this.others[i] ??= i === 1 ? new FieldPage(scene) : new StarPage(scene);
    for (const e of this.parts) e.remove(); this.parts = this.other?.parts ?? this.shots; this.box!.append(...this.parts); this.box!.scrollTop = 0; this.lit(); (this.other?.list ?? this.list).focus({ preventScroll: true }); this.fit();
  }
  /** A page has been put up, or the window has another size: what is written on the map can be read, and what is selected is in sight */
  private fit() {
    const box = this.box!; box.style.setProperty('--k', lettering(box.querySelector('.map')!.getBoundingClientRect().width).toFixed(2)); if (this.other) this.other.draw(); else this.items[this.at]?.row.scrollIntoView?.({ block: 'nearest' });
  }
  private lit() { this.tabs.forEach((b, i) => { const on = i === this.page; b.className = on ? 'tab on' : 'tab'; b.setAttribute('aria-selected', String(on)); }); }
  private arrow(d: number, across: boolean) { const p = this.other; if (!p) this.walk(d); else if (across) p.across(d); else p.walk(d); }
  private end(last: boolean) { if (this.other) this.other.end(last); else this.pick(last ? this.items.length - 1 : 0); }

  // ------------------------------------------------------------------ one shot after the other
  private walk(d: number) { const n = this.items.length; if (n) this.pick((this.at + d + n) % n); }
  private pick(i: number) {
    const q = this.items[i]; if (!q || i === this.at) return; const old = this.items[this.at]?.row; old?.classList.remove('on'); old?.setAttribute('aria-selected', 'false'); this.at = i;
    q.row.classList.add('on'); q.row.setAttribute('aria-selected', 'true'); this.list.setAttribute('aria-activedescendant', q.row.id); q.row.scrollIntoView?.({ block: 'nearest' }); this.now.style.left = pct(this.when(q.at));
    const { x, z, end, r } = q, way = end && Math.hypot(end.x - x, end.z - z) > r + 1 ? [svg('path', { d: `M${x.toFixed(2)} ${z.toFixed(2)}L${end.x.toFixed(2)} ${end.z.toFixed(2)}`, class: 'path' }), svg('circle', { cx: end.x.toFixed(2), cy: end.z.toFixed(2), r: 0.55, class: 'end' })] : [];
    this.aim.replaceChildren(...way, svg('circle', { cx: x.toFixed(2), cy: z.toFixed(2), r: (r * 1.21 + 0.75).toFixed(2), class: 'ring' })); this.map.append(q.spot); this.info.replaceChildren(...this.tell(q));
  }
  /** the nearest one under the pointer */
  private point(e: PointerEvent, r: DOMRect) { const p = onPitch(r, e.clientX, e.clientY); let best = NEAR, i = -1; this.items.forEach((q, k) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < best) { best = d; i = k; } }); this.pick(i); }

  // ------------------------------------------------------------------ what it looks like
  private kind(q: Item) { const l = q.shot?.look; return l ? this.T.how[l.how] + (l.storm ? ` · ${this.T.storm}` : '') : q.goal!.own ? this.T.own : this.T.loose; }
  private ending(q: Item) {
    const T = this.T, s = q.shot; if (!s) return T.goal; const foe = s.foe < 0 ? '' : this.match!.teams[1 - s.team].players[s.foe], end = s.end === 'save' ? T.save(foe) : s.end === 'block' ? T.block(foe) : T[s.end];
    return end + (s.post && s.end !== 'post' ? `, ${T.framed}` : '') + (s.turned && s.end !== 'block' ? `, ${T.turned}` : '');
  }
  /** everything there is to say about one of them */
  private tell(q: Item): Node[] {
    const T = this.T, l = q.shot?.look, L: [string, string][] = l ? [[T.dist, num(l.dist) + ' m'], [T.angle, num((l.angle * 180) / Math.PI) + '°']] : []; if (l && l.how !== 'pen') L.push([T.near, l.near < 30 ? num(l.near, 1) + ' m' : T.nobody], [T.between, String(l.bodies)], [T.keeper, l.floored ? T.down : num(l.keeper) + ' m']);
    const who = h('div', 'said', t('b', 'an', `${stamp(q.at)}' ${q.name}`), t('span', '', this.kind(q)), t('span', 'end', this.ending(q))), worth = h('div', 'worth', t('b', 'an', q.shot ? num(q.shot.xg, 2) : '-'), t('span', '', 'xG')); who.style.setProperty('--c', this.colors[q.team]);
    return [h('div', 'top', who, worth), h('dl', '', ...L.map(([k, v]) => h('div', '', t('dt', '', k), t('dd', '', v))))];
  }
  /** all shots and the goals without one in the order they fell */
  private collect(): Item[] {
    const { shots, goals } = this.book, { teams } = this.match!, turn = (team: number, p: { x: number; z: number }) => (team ? { x: -p.x, z: -p.z } : { x: p.x, z: p.z }), inside = (v: number, a: number, w: number) => Math.max(a + 1, Math.min(a + w - 1, v));
    const make = (team: 0 | 1, at: Moment, name: string, s: Sign, r: number, p: { x: number; z: number }, shot: Shot | null, goal: Goal | null): Item => {
      const c = this.colors[team], end = shot && turn(team, shot.to), at0 = turn(team, p), spot = svg('g', { transform: `translate(${at0.x.toFixed(2)} ${at0.z.toFixed(2)})` }, mark(s, r, c)), row = h('div', 'row', icon(s, c), t('span', 'min', `${stamp(at)}'`), t('span', 'tm', teams[team].short), t('b', '', name));
      return { team, at, shot, goal, name, sign: s, ...at0, end: end && { x: inside(end.x, VIEW.x, VIEW.w), z: inside(end.z, VIEW.y, VIEW.h) }, r, spot, row };
    };
    const L = [...shots.map((s) => make(s.team, dated(s, goals), teams[s.team].players[s.by], sign(s.end), size(s.xg), s, s, null)), ...goals.filter((g) => !g.shot).map((g) => make(g.team, g.at, teams[g.own ? 1 - g.team : g.team].players[g.by], g.own ? 'own' : 'goal', 1.5, g, null, g))].sort((a, b) => a.at.period - b.at.period || a.at.m - b.at.m);
    L.forEach((q, i) => { q.row.append(t('span', 'kind', this.kind(q)), t('span', 'xg', q.shot ? num(q.shot.xg, 2) : '-')); q.row.id = `ma-${i}`; q.row.setAttribute('role', 'option'); q.row.setAttribute('aria-selected', 'false'); q.row.setAttribute('aria-label', `${stamp(q.at)}' ${teams[q.team].name}, ${q.name}, ${this.kind(q)}, ${this.ending(q)}${q.shot ? `, xG ${num(q.shot.xg, 2)}` : ''}`); q.row.onclick = () => this.pick(i); }); return L;
  }
  private build() {
    const l = lang(), T = (this.T = SAY[l]), { S, teams, pads } = this.match!, [H, A] = teams, C = (this.colors = tints(H.kit, A.kit)), st = S.stats, so = S.so?.kicks.map((k) => k.filter(Boolean).length); this.items = this.collect();
    // ---- who against whom. Shots and goals as the panel counts them, only what they were worth is from the book
    const side = (i: 0 | 1) => { const logo = h('span', 'cr'); logo.innerHTML = crest(teams[i]); const seats = S.people.all.length > 1 ? S.people.of(i).map((c) => t('i', 'who an' + (c.seat ? ' two' : ''), PERSON[c.seat].tag)) : [], e = h('div', i ? 'side r' : 'side', h('div', 'name', t('b', 'an', teams[i].name), ...seats), h('p', '', t('b', '', `xG ${num(this.book.xg(i), 2)}`), t('span', '', T.shots(st.shots[i], st.on[i])))); return i ? [logo, e] : [e, logo]; };
    const title = t('h2', 'an', T.title), shut = h('button', 'shut', t('span', '', T.shut), t('kbd', '', 'Esc')), result = h('div', 'res', t('b', 'an', `${S.score[0]} - ${S.score[1]}`), ...(so ? [t('small', '', `${T.pens} ${so.join(' - ')}`)] : [])); title.id = 'ma-title'; shut.type = 'button'; shut.onclick = () => this.close(); shut.tabIndex = -1;
    const head = h('header', '', h('div', 'ttl', title, t('span', '', S.phase === 'full' ? T.over : T.when[Math.min(S.period, 4) - 1])), h('div', 'vs', ...side(0), result, ...side(1)), shut);
    this.page = 0; this.tabs = PAGES.map((d, i) => { const b = press('tab', () => this.show(i), svg('svg', { viewBox: '-1.5 -1.5 3 3', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d })), t('span', '', T.pages[i])); b.setAttribute('role', 'tab'); return b; }); const tabs = h('nav', 'tabs', ...caps('Q', 'LB', pads), ...this.tabs, ...caps('E', 'RB', pads)); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', T.turn); this.lit();
    // ---- the map: small ones over large ones, the selected one over all
    this.map = svg('g', {}, ...[...this.items].sort((a, b) => b.r - a.r).map((q) => q.spot)); this.aim = svg('g'); const field = pitch([H.name, A.name], C, this.aim, this.map), own = this.items.some((q) => q.sign === 'own'), point = (e: PointerEvent) => this.point(e, field.getBoundingClientRect()); field.setAttribute('aria-hidden', 'true'); field.addEventListener('pointermove', point); field.addEventListener('pointerdown', point);
    const legend = h('div', 'legend', ...[...SIGNS, ...(own ? (['own'] as const) : [])].map((s) => h('span', '', icon(s, '#c9d3e6'), t('span', '', T.sign[s]))));
    // ---- the list, the one that is selected above it
    this.info = h('div', 'info'); this.list = h('div', 'list', ...(this.items.length ? this.items.map((q) => q.row) : [t('p', 'none', T.none)])); this.list.tabIndex = 0; this.list.setAttribute('role', 'listbox'); this.list.setAttribute('aria-label', T.list);
    const aside = h('div', 'aside', this.info, h('div', 'lh', t('b', 'an', T.list), h('span', '', t('kbd', '', '↑'), t('kbd', '', '↓'), t('span', '', T.walk))), this.list);
    // ---- pressure
    const { plot, at, parts } = course(this.book.spells, C); this.when = at; this.now = h('i', 'now'); const chart = h('div', 'plot', plot, ...parts.map((p) => { const e = t('span', 'per', T.period[p.period - 1]); e.style.left = pct(p.from); e.style.width = pct(p.to - p.from); return e; })), ticks = h('div', 'ticks');
    for (const g of this.book.goals) { const e = h('i', g.team ? 'g r' : 'g', icon(g.own ? 'own' : 'goal', C[g.team])); e.style.left = pct(at(g.at)); e.style.setProperty('--c', C[g.team]); chart.append(e); } if (this.items.length) chart.append(this.now);
    for (const p of parts) for (let m = 15; m <= minutes(p.period); m += 15) { const e = t('span', '', `${stamp({ period: p.period, m })}'`); e.style.left = pct(at({ period: p.period, m })); ticks.append(e); }
    const club = (i: 0 | 1) => { const e = t('b', '', teams[i].name); e.style.color = C[i]; return e; }, [a, b, c] = T.read, push = h('section', 'push', h('div', 'cap', t('b', 'an', T.push), h('span', '', t('span', '', a), club(0), t('span', '', b), club(1), t('span', '', c))), chart, ticks);
    this.parts = this.shots = [h('div', 'main', h('div', 'map', field, legend), aside), push, t('p', 'note', T.note + (so ? ` ${T.apart}` : ''))]; const box = (this.box = h('div', 'ma', head, tabs, ...this.parts)); box.lang = l; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ma-title');
    box.addEventListener('pointerdown', (e) => e.stopPropagation()); box.addEventListener('mousedown', (e) => { if (!(e.target as Element).closest('.list')) e.preventDefault(); });      // the list keeps the focus
  }
}
