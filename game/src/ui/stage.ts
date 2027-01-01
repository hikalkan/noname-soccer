// What stands on the stage of the title screen: the two clubs, the people who play them and the road to the cup. They only show, the choices are made in lobby.ts.
import { CUP, newCup, type CupState } from '../cup.ts';
import type { Spot } from '../match.ts';
import { TEAMS } from '../player/kit.ts';
import { colours, light } from '../player/wardrobe.ts';
import { crest } from './hud.ts';
import { icon, type Icon } from './icons.ts';
import { art, attrs, button, draw, h, put, still } from './menu.ts';
import type { Words } from './words.ts';

/** a club as a broadcast shows it: a bar in its colours out of the edge of the picture. Above it the clubs to choose from, or what the cup has to say; under it who plays */
export class Side {
  readonly e: HTMLElement; /** the bar, the part that has the focus */ readonly club: HTMLElement; readonly info = h('div', 'lb-info'); readonly who = h('div', 'lb-who');
  private spot: Spot; private rail: HTMLElement; private minis: HTMLButtonElement[]; private digits = TEAMS.map(() => h('kbd')); private shown = -1;
  private crest = h('span', 'lb-crest'); private name = h('b', 'lb-name an'); private line = h('span', 'lb-style');

  /** for the mouse: `pick` = one of the small crests, `turn` = the arrows beside them */
  constructor(spot: Spot, pick: (club: number, e: MouseEvent) => void, turn: (by: 1 | -1, e: MouseEvent) => void) {
    this.spot = spot; const way = (name: 'left' | 'right', by: 1 | -1) => { const b = button('lb-way', name, art('', icon(name))); b.tabIndex = -1; b.ariaHidden = 'true'; /* the bar does the same */ b.onclick = (e) => turn(by, e); return b; };
    this.minis = TEAMS.map((t, i) => { const b = button('lb-mini', String(i), art('', crest(t)), this.digits[i]); b.tabIndex = -1; b.onclick = (e) => pick(i, e); return b; });
    this.rail = h('div', 'lb-rail', way('left', -1), ...this.minis, way('right', 1));
    this.club = h('div', 'lb-club', h('i', 'lb-bar'), this.crest, h('span', 'lb-id', this.name, this.line));
    this.e = h('div', `lb-side ${spot}`, h('div', 'lb-over', this.rail, this.info), this.club, this.who);
  }

  /** `other` = the club on the other side, nobody can have that one. `fixed` = the cup has chosen both */
  show(club: number, other: number, fixed: boolean, W: Words) {
    const t = TEAMS[club], side = W[this.spot], free = TEAMS.map((_, i) => i).filter((i) => i !== other); if (club !== this.shown) this.dress(club);
    put(this.name, t.name); put(this.line, `${W.city[club]} · ${W.about[club]}`); this.rail.hidden = fixed; this.info.hidden = !fixed;
    this.minis.forEach((b, i) => {
      b.hidden = i === other; b.classList.toggle('on', i === club); attrs(b, { 'aria-label': `${side}: ${TEAMS[i].name}`, 'aria-pressed': i === club });
      put(this.digits[i], this.spot === 'rival' && i !== other ? String(free.indexOf(i) + 1) : '');      // the keys from 1 on choose the rival
    });
    attrs(this.club, fixed
      ? { role: 'group', tabindex: null, 'aria-label': `${side}: ${t.name}`, 'aria-valuenow': null, 'aria-valuemin': null, 'aria-valuemax': null, 'aria-valuetext': null }
      : { role: 'spinbutton', tabindex: 0, 'aria-label': side, 'aria-valuenow': free.indexOf(club) + 1, 'aria-valuemin': 1, 'aria-valuemax': free.length, 'aria-valuetext': `${t.name}, ${W.city[club]}` });
  }

  /** another club: its crest comes in from its own side, its name grows towards the crest. The name must not come from there as well, it would run over the stripe between them */
  private dress(club: number) {
    const t = TEAMS[club], k = colours(t), first = this.shown < 0, side = this.spot === 'home' ? '-22%' : '22%'; this.shown = club; this.crest.innerHTML = crest(t);
    for (const [name, value] of [['--c', k.shirt], ['--c2', k.shirt2], ['--c3', k.accent], ['--ink', light(k.shirt) ? '#0a1122' : '#fff']]) this.e.style.setProperty(name, value);
    if (!first && !still()) for (const [e, from] of [[this.crest, `translateX(${side}) scale(.88)`], [this.name, 'scale(.88)']] as const) e.animate?.([{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.9,.25,1)' });
  }
}

/** one person, or the computer: the mark on the pitch, the device, and whether it is there */
export class Player {
  readonly e: HTMLElement; private tag = h('i', 'who an'); private pic = h('span', 'lb-ic'); private dev = h('span', 'lb-dev'); private word = h('span'); private ok = h('span', 'lb-ready', art('lb-ic', icon('check')), this.word);
  constructor(cls: string) { this.e = h('div', cls, this.tag, this.pic, this.dev, this.ok); }
  /** `ready` = the word for it, '' = something is missing, null = it goes without saying */
  show(tag: string, pic: Icon, dev: string, ready: string | null) { put(this.tag, tag); this.tag.hidden = !tag; draw(this.pic, pic); put(this.dev, dev); put(this.word, ready ?? ''); this.ok.hidden = !ready; this.e.classList.toggle('no', ready === ''); }
}

/** the four rounds of the cup: what is behind us, where we are, who is still to come */
export class Road {
  readonly e: HTMLElement; private stops: { e: HTMLElement; round: HTMLElement }[];
  constructor() {
    this.stops = CUP.map(({ v }) => { const round = h('small'); return { round, e: h('li', '', art('lb-dot', crest(TEAMS[v])), h('span', 'lb-two', round, h('b', '', TEAMS[v].name)), art('lb-ic', icon('check'))) }; });
    this.e = h('ol', 'lb-road', ...this.stops.map((s) => s.e));
  }
  show(r: number, W: Words) {
    this.e.setAttribute('aria-label', W.road); this.stops.forEach(({ e, round }, i) => { put(round, W.round[i][1]); e.className = i < r ? 'won' : i === r ? 'now' : 'next'; attrs(e, { 'aria-current': i === r ? 'step' : null }); });
  }
}

/** what the cup writes above the two bars: how often we may still lose, and which round this is under which sky */
export class CupInfo {
  readonly home: HTMLElement[]; readonly rival: HTMLElement[]; private name = h('small'); private lives = h('span', 'lb-lives', ...Array.from({ length: newCup().lives }, () => art('lb-ic', icon('life'))));
  private round = h('b', 'lb-round an'); private pic = h('span', 'lb-ic'); private sky = h('span'); private rule = h('span', 'lb-rule');
  constructor() { this.lives.setAttribute('role', 'img'); this.home = [this.name, this.lives]; this.rival = [this.round, h('span', 'lb-cond', this.pic, this.sky, this.rule)]; }
  show(cup: Readonly<CupState>, pic: Icon, sky: string, W: Words) {
    put(this.name, W.lives); this.lives.setAttribute('aria-label', W.left(cup.lives)); [...this.lives.children].forEach((e, i) => e.classList.toggle('on', i < cup.lives));
    put(this.round, W.round[cup.r][0]); draw(this.pic, pic); put(this.sky, sky); put(this.rule, W.tie);
  }
}
