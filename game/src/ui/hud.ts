import '@fontsource-variable/saira/index.css';
import './hud.css';
import { Binds } from '../core/binds.ts';
import type { Act } from '../core/input.ts';
import { clamp, clamp01, smooth } from '../core/math.ts';
import { F } from '../game/field.ts';
import { sudden } from '../game/shootout.ts';
import { SWEET, type Sim } from '../game/sim.ts';
import type { BtnName, Pl } from '../game/types.ts';
import type { Team } from '../player/kit.ts';
import { colours, light } from '../player/wardrobe.ts';
import { lang, onLang } from '../core/lang.ts';
import { CAMERAS } from '../preferences.ts';
import { NAME } from './brand.ts';
import { esc, prompt, readLayout } from './keycaps.ts';
import { words } from './match-words.ts';
import { reveal } from './menu.ts';
import { Offer } from './offer.ts';
import { pausePage, type Pause } from './pause.ts';
import { apart, Dodge, pin, type Box, type Pin } from './rim.ts';
import { loading, type Loading } from './words.ts';

const el = (cls: string, html = '', parent?: HTMLElement) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent?.appendChild(d); return d; };
let gid = 0;
/** shirt numbers by place in the team */
const NUM = [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10];
/** how the people at this computer are told apart, on the pitch as well as on the page: gold and round, blue and a diamond (hud.css) */
export const PERSON = [{ tag: 'P1', color: '#ffc531' }, { tag: 'P2', color: '#45c8ff' }] as const;
/** Over the net everybody has the first place at his own computer, with its keys, its pad and its layout, whichever of the two he is in the match (`seat`, -1 = both are at this computer): the person at a place, and the place of a person. -1 = there is nobody, or he is not here */
export const personAt = (place: number, seat: number) => (seat < 0 ? place : place ? -1 : seat), placeOf = (person: number, seat: number) => (seat < 0 ? person : person === seat ? 0 : -1);
/** one person, two against each other, two on one side */
export type Together = 'single' | 'versus' | 'coop';
/** a goal as the panel lists it. min = the minute as it is written, 45+2 (ledger.ts), mark = his own net, or from the spot */
export interface Scored { team: number; name: string; min: string; mark?: 'own' | 'pen' }
/** The goal of a keeper who had gone up for the last corner and was still up there. A long ball out of his own half, one from the mark and one into his own net are none: he is not up there then. Asked while the goal is news, the next step sends him home */
export const keeperScored = (S: Sim, e: { by: Pl; own: boolean }) => !e.own && !e.by.idx && S.raid.plays(e.by);
/** what one person sees of himself: name and gauges, the tag over his man, the pointer to him at the rim */
interface Own { pc: HTMLElement; bar: HTMLElement; tag: HTMLElement; me: HTMLElement }
/** a call-out on the page: middle and foot of it, half its width, its height, when it came up */
interface Word { x: number; y: number; half: number; line: number; t: number }
/** how much call-outs lean, the milliseconds it takes to read one, and the lines of room one needs above another that is already on its way up: all three belong to the animation in pop() */
const LEAN = Math.tan((4 * Math.PI) / 180), READ = 350, RISE = 1.85;
/** ms without a step of the match after which it counts as standing still: longer than any blow holds the picture */
const STILL = 400;
/** the ball of the sign for the last attack */
const BALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.6" fill="#fff"/><path d="m12 7.4 4.4 3.2-1.7 5.1H9.3l-1.7-5.1z" fill="#1a1000"/><g fill="none" stroke="#1a1000" stroke-width="1.5"><circle cx="12" cy="12" r="10.6"/><path d="M12 7.4V3m4.4 7.6 4.1-1.4m-5.8 6.5 2.5 3.6m-7.9-3.6-2.5 3.6m.8-8.7L3.5 9.2"/><circle cx="12" cy="12" r="9.6" stroke-width="2.6" stroke-dasharray="5 7.064" stroke-dashoffset="-6.55"/></g></svg>';
type Hint = '' | 'att' | 'def' | 'pk' | 'gk';
const kbd = (...k: string[]) => k.map((x) => `<kbd>${esc(x)}</kbd>`).join('');
/** something a man can do, as far as it has a key of its own */
type Deed = BtnName | 'sprint';
/** crests are drawn from the club's colours and emblem */
export function crest(t: Team): string {
  const k = colours(t), id = 'c' + gid++, art: Record<string, string> = {
    bolt: `<path d="M29 9 14 33h9l-5 19 19-27H27z" fill="${k.accent}" stroke="#0b0e15" stroke-width="1.6" stroke-linejoin="round"/>`,
    wave: `<path d="M6 34q7-12 15-3t15-3 8-4v24H6z" fill="${k.shirt2}"/><circle cx="25" cy="18" r="7" fill="${k.accent}"/>`,
    fade: `<circle cx="25" cy="28" r="12" fill="${k.shirt2}"/><path d="M12 45 40 11l2 2-27 34z" fill="#fff"/>`,
    chevron: `<path d="M6 16 25 29 44 16v9L25 38 6 25z" fill="${k.shirt2}"/><path d="M6 30 25 43 44 30v8L25 51 6 38z" fill="${k.accent}"/>`,
    halves: `<path d="M25 3v54Q5 47 5 27V8z" fill="${k.shirt2}"/><path d="m25 14 4 9 10-2-5 8 8 6-10 1 1 10-8-6-8 6 1-10-10-1 8-6-5-8 10 2z" fill="${k.accent}"/>`, claw: '',
    // a windmill over its canal
    mill: `<path d="M0 48q6-4 12.5 0t12.5 0 12.5 0 12.5 0v12H0z" fill="${k.shirt2}"/><g transform="translate(25 26) rotate(45)"><path d="M1-19h7V-6H1zM19 1v7H6V1zM-1 19h-7V6h7zM-19-1v-7h13v7z" fill="#fff"/><path d="M0-20V20M-20 0H20M1-12.5h7M12.5 1v7M-1 12.5h-7M-12.5-1v-7" fill="none" stroke="${k.shirt2}" stroke-width="2.4"/></g><circle cx="25" cy="26" r="3.6" fill="${k.accent}" stroke="${k.shirt2}" stroke-width="1.6"/>`,
    // a bee in a cell of its honeycomb
    hive: `<path d="M25 8 42 18v20L25 48 8 38V18z" fill="${k.shirt2}"/><path d="M24 25Q12 11 11 21q0 7 13 6zM26 25Q38 11 39 21q0 7-13 6z" fill="#fff"/><path d="M25 19q6 0 6 11 0 8-6 13-6-5-6-13 0-11 6-11z" fill="${k.shirt}"/><path d="M19.4 26.5h11.2M19 31.5h12M20.2 36.5h9.6" fill="none" stroke="${k.shirt2}" stroke-width="2.4"/><circle cx="25" cy="17.6" r="3.2" fill="${k.shirt}"/>`,
    // a cupola with its lantern, and the river below
    dome: `<path d="M23 9h4v6h-4z" fill="${k.shirt2}"/><path d="M8 35Q9 16 25 14 41 16 42 35z" fill="${k.accent}"/><path d="M25 14v21M25 14Q16 20 16 35M25 14q9 6 9 21M8 35Q9 16 25 14 41 16 42 35z" fill="none" stroke="${k.shirt2}" stroke-width="2"/><path d="M6 35h38v5H6z" fill="${k.shirt2}"/><path d="M0 46q6-4 12.5 0t12.5 0 12.5 0 12.5 0" fill="none" stroke="${k.shirt2}" stroke-width="2.6"/>`,
  };
  return `<svg viewBox="0 0 50 60"><defs><clipPath id="${id}"><path d="M25 2 46 8v20q0 20-21 30Q4 48 4 28V8z"/></clipPath></defs><g clip-path="url(#${id})"><rect width="50" height="60" fill="${k.shirt}"/>${art[k.pattern]}</g><path d="M25 2 46 8v20q0 20-21 30Q4 48 4 28V8z" fill="none" stroke="#fff" stroke-width="2.6"/></svg>`;
}

export class Hud {
  root: HTMLElement; private sb: HTMLElement; private s: HTMLElement[]; private ck: HTMLElement; private pd: HTMLElement; private oc: HTMLElement; private radar: HTMLCanvasElement; private own: Own[]; private bn: HTMLElement; private gl: HTMLElement; private rp: HTMLElement; private wp: HTMLElement; /** the place of the title screen, under the wipe and the panels: lobby.ts fills it */ readonly tt: HTMLElement; private ld: HTMLElement; private ht: HTMLElement; private pn: HTMLElement; private mt: HTMLElement[] = []; private pops: HTMLElement[] = []; /** where each call-out stands and since when */ private said = new Map<HTMLElement, Word>(); private cue: HTMLElement; private htM = ''; private ci: HTMLElement; private ciT = 0; private hb: HTMLElement; private ea: HTMLElement[] = [];
  private last: Record<string, string> = {}; private bnT = 0; private bnQ = 0; private live = false; /** the man we play while he is outside the picture */ private me: HTMLElement;
  private binds: Binds; /** counts the layouts it has shown: a new one has to be drawn again */ private look = 0; /** what it says, in the language of the screen. update() writes in every frame, so they are not asked for each time */ private T = words();  constructor(app: HTMLElement, binds = new Binds()) {
    this.binds = binds; onLang(() => this.translate()); void readLayout().then((news) => { if (news) this.rekey(); }); this.root = el('', '', app); this.root.id = 'hud'; const R = this.root;
    this.radar = document.createElement('canvas'); this.radar.className = 'radar off'; R.appendChild(this.radar);
    const tags = PERSON.map(({ tag }, i) => el(`tag${i ? ' two' : ''} off`, `<b class="an"><i class="who">${tag}</i><span></span></b>`, R)); this.sb = el('sb off', '', R); this.s = []; this.ck = this.pd = this.sb;
    this.la = el('la off', `<div role="status"><span class="an"></span><div>${BALL}<b class="an">${this.T.lastBall}</b></div></div>`, R);
    this.own = PERSON.map(({ tag }, i) => { const pc = el(`pc${i ? ' two' : ''} off`, `<div class="n an"></div><div><div class="nm an"><i class="who">${tag}</i><span></span></div><div class="bar"><u></u><i></i></div><div class="mt"><i></i><b class="an">${this.T.storm}</b></div></div>`, R); return { pc, bar: pc.querySelector<HTMLElement>('.bar')!, tag: tags[i], me: tags[i] }; }); this.oc = el('oc off', `<div class="ow"><div class="nm an"></div><div class="n an"></div></div><div class="mt r"><i></i><b class="an">${this.T.storm}</b></div>`, R);
    this.mt = [this.own[0].pc, this.oc, this.own[1].pc].map((e) => e.querySelector<HTMLElement>('.mt')!); for (const { bar } of this.own) { const u = bar.querySelector<HTMLElement>('u')!; u.style.left = SWEET[0] * 100 + '%'; u.style.width = (SWEET[1] - SWEET[0]) * 100 + '%'; }
    for (let i = 0; i < 4; i++) this.pops.push(el('po off', '<b class="an"></b>', R)); for (let i = 0; i < 3; i++) this.ea.push(el('ea off', '<i></i><b class="an"></b>', R)); this.own.forEach((o, i) => { o.me = el(`ea me${i ? ' two' : ''} off`, '<i></i><b class="an"></b>', R); }); this.me = this.own[0].me; this.cue = el('cue off', '<i></i><u></u>', R);
    this.vs = el('vs off', '', R); this.nt = el('nt off', '', R); this.cn = el('cn off', `<small>${this.T.count}</small><b class="an"></b>`, R); this.sh = el('sh off', '', R); this.to = el('to off', '', R); this.ht = el('ht off', '', R); this.bn = el('bn', '', R); this.hb = el('hb', '', R); this.ci = el('ci off', '<i class="g t"></i><i class="d t"></i><i class="g b"></i><i class="d b"></i><div class="nm an"><b></b><span></span></div><div class="bg an"></div>', R); this.gl = el('gl off', '', R); this.rp = el('rp off', `<div class="r an">${this.T.replay}</div><div class="hd an" role="status"></div>`, R); this.sk = el('sk off', '', R); this.tt = el('tt', '', R); this.tt.hidden = true; this.wp = el('wp off', '<i></i><i></i><i></i><em class="an"></em>', R);
    this.panels = [this.ht, this.own[0].pc, this.oc, this.radar, this.sb, this.own[1].pc, this.la]; this.pn = el('pn off', '', R); this.ld = el('ld', `<div class="b"><h2 class="brand" aria-label="${NAME}"></h2><div class="p"><i></i></div><div class="m" role="status">${loading('Hazırlanıyor', lang())}</div></div>`, R);
  }
  private txt(k: string, e: Element, v: string) { if (this.last[k] !== v) { this.last[k] = v; e.textContent = v; } }
  /** Another language. What is written when it happens asks for its words then; these stand on the page all the time, and the strip and the half are written again by themselves */
  private translate() { const T = (this.T = words()); for (const e of this.mt) e.querySelector('b')!.textContent = T.storm; this.la.querySelector('b')!.textContent = T.lastBall; this.cn.querySelector('small')!.textContent = T.count; this.rp.querySelector('.r')!.textContent = T.replay; if (this.upFor) this.noteOff(); /* and markKeeper() says it again */ this.rekey(); }
  progress(p: number, m: Loading) { (this.ld.querySelector('.p i') as HTMLElement).style.transform = `scaleX(${p})`; this.ld.querySelector('.m')!.textContent = loading(m, lang()); }
  fail(m: Loading) { this.ld.classList.remove('off'); this.ld.querySelector('.m')!.textContent = loading(m, lang()); }
  loaded() { this.ld.classList.add('off'); }
  teams(h: Team, a: Team) {
    for (const [k, t] of [['h', h], ['a', a]] as const) { this.root.style.setProperty('--' + k, t.kit.shirt); this.root.style.setProperty(`--${k}i`, light(t.kit.shirt) ? '#10141c' : '#fff'); } this.names = [h.short, a.short];
    this.sb.innerHTML = `<div class="tm" style="--c:${h.kit.shirt}">${crest(h)}<span class="an">${h.short}</span></div><div class="sc"><span class="an">0</span></div><div class="sc"><span class="an">0</span></div><div class="tm" style="--c:${a.kit.shirt}"><span class="an">${a.short}</span>${crest(a)}</div><div class="ck"><span class="an">00:00</span></div><div class="pd"><span>${this.T.period[0]}</span></div>`;
    this.s = [...this.sb.querySelectorAll<HTMLElement>('.sc')]; this.ck = this.sb.querySelector('.ck')!; this.pd = this.sb.querySelector('.pd span')!; this.last = {};
  }
  /** How late it is, on the scoreboard and in the pause: the clock stops at the end of a half, `plus` = what is played on top of it, '' = nothing yet */
  clock(S: Sim) { const { T } = this, { cap, minute, period, so } = S, m = Math.min(minute, cap), mm = Math.floor(m), two = (n: number) => String(n).padStart(2, '0'); return { time: `${two(mm)}:${two(Math.floor((m - mm) * 60))}`, half: so && sudden(so) ? T.sudden : T.period[period - 1], plus: minute >= cap && period < 5 ? T.plus(Math.max(1, this.plus)) : '' }; }
  /** the keys have changed, or what is printed on them: the key strip shows the new ones */
  rekey() { this.look++; }
  /** who plays: decides which of the marks, panels and names of the second person are there at all */
  people(mode: Together) { if (mode === 'single') delete this.root.dataset.p; else this.root.dataset.p = mode; this.duo = mode; }
  private duo: Together = 'single';
  /** the browser compiles its own GPU programs the first time each kind of HUD element is painted: get that over with under the loading screen */
  async warm(S: Sim, h: Team, a: Team) {
    const { T } = this, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), rnd = () => [200 + Math.random() * 900, 200 + Math.random() * 400, true] as [number, number, boolean], ld = this.ld; ld.style.opacity = '.985'; this.play(true); this.hint(false, 'att');
    const own = S.ball.owner, men = S.people.all.map((c) => c.man); for (let i = 0; i < 12; i++) { S.ctrl = S.ps[1 + i % 10]; S.ball.owner = i % 3 ? S.ps[12 + i % 10] : null; S.charging = 'shoot'; S.charge = i / 11; S.meter = [i / 11, 1 - i / 11]; S.cue = i % 4 ? i / 14 : -1; if (i % 3 === 0) this.pop(T.trick.step, () => [300 + i * 40, 300, true], i % 2 ? '#ffc531' : '#ff5a2a'); this.hint(i % 4 === 1, i % 2 ? 'att' : 'def'); S.ball.x = i * 4; S.time = i * 0.4; S.lastMinute = i > 9; this.tense(i > 9); if (i === 4) this.cutin(T.wind, h.name, '9'); if (i === 6) this.cutin(); this.update(S, h, a, rnd); if (i === 10) this.lastBall(0); this.focus(i === 2 || i === 3 ? 'set' : i === 7 ? 'cut' : ''); if (i === 1) this.banner(T.saved, h.name, h.kit.shirt, 150); if (i === 4) this.banner(T.yellow, h.name, '#0b0e15', 200, '#ffd21f'); if (i === 5) { this.note(T.advantage, h.name, h.kit.shirt, 200); this.count(3); } if (i === 7) this.count(-1); if (i === 6) this.goal(T.goal, h.name, "9'", h.kit.shirt, h.kit.accent); if (i === 8) this.replay(true); if (i === 9) this.wipe(h.kit.shirt, T.replay, () => {}); await wait(55); }
    this.panel(T.half.second[0], S, h, a, [], [[T.resume, '', () => {}], [T.menu, 'g', () => {}]]); await wait(120); this.panelOff(); await wait(300);
    S.people.all.forEach((c, i) => { c.man = men[i]; }); S.ball.owner = own; S.charging = ''; S.charge = 0; S.meter = [0, 0]; S.cue = -1; S.ball.x = 0; this.clearPops(); this.cue.classList.add('off'); S.time = 0; S.lastMinute = false; this.tense(false); this.ci.className = 'ci off'; this.focus(''); this.clearBanner(); this.replay(false); this.hint(false, ''); this.gl.className = 'gl off'; this.gl.innerHTML = ''; this.play(false); this.last = {}; ld.style.opacity = '';
  }
  play(on: boolean) { if (this.live === on) return; this.live = on; this.undim(); if (!on) this.away(); for (const e of [this.sb, this.oc, this.radar, ...this.own.map((o) => o.pc)]) e.classList.toggle('off', !on); if (!on) for (const o of this.own) o.tag.classList.add('off'); }
  /** nothing points at the pitch any more */
  private away() { for (const e of [this.cue, ...this.own.map((o) => o.me), ...this.ea]) e.classList.add('off'); }
  score(on: boolean) { this.sb.classList.toggle('off', !on); }
  focus(m: string) { if (this.root.dataset.m !== m) this.root.dataset.m = m; }
  /** blood pounds at the edge of the picture: everything is still open and there is no time left */
  tense(on: boolean) { this.hb.classList.toggle('on', on); }
  private la!: HTMLElement; /** whose last attack the sign has come in for, -1 = nobody's */ private laFor = -1; /** the step of the match it has seen last, and when */ private laTick = -1; private laT = 0;
  /** The sign comes in, once for every last attack: whose it is, of two against each other also who that is */
  private lastBall(t: number) {
    const e = this.la; this.laFor = t; e.querySelector('span')!.innerHTML = (this.duo === 'versus' ? `<i class="who${t ? ' two' : ''}">${PERSON[t].tag}</i>` : '') + this.names[t];
    e.className = 'la'; void e.offsetWidth; e.className = `la in${t ? ' away' : ''}`;
  }
  /** It is there only under the board and only while that attack is really played: not in a cut, not with the ball dead, and not while the match stands still, whatever has stopped it. Afterwards it is simply back */
  private markLast(S: Sim) {
    const t = S.lastAttack, now = performance.now(); if (S.tick !== this.laTick) { this.laTick = S.tick; this.laT = now; }
    const on = t >= 0 && S.phase === 'play' && this.live && !this.panelOn && now - this.laT < STILL && this.root.dataset.m !== 'cut' && !this.sb.classList.contains('off');
    if (t < 0) this.laFor = -1; else if (on && t !== this.laFor) this.lastBall(t); this.la.classList.toggle('off', !on);
  }
  scoreOnly() { this.live = false; this.sb.classList.remove('off'); for (const e of [this.oc, this.radar, ...this.own.flatMap((o) => [o.pc, o.tag])]) e.classList.add('off'); this.away(); this.undim(); }
  /** panels that would hide the ball or the man we play fade while he is under them. Where they are is asked four times a second, the browser has to lay out the page for it */
  private panels: HTMLElement[]; private boxes: (Box | null)[] = []; private way = new Dodge(); private seen = 0; private asked = 0;
  private dodge(spots: Box[]) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.seen) / 1000); this.seen = now; if (now > this.asked) { this.asked = now + 250; this.boxes = this.panels.map((e): Box | null => { if (e.classList.contains('off')) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }); }
    this.way.step(dt, this.boxes, spots, innerHeight * 0.015).forEach((on, i) => { if (on !== this.panels[i].classList.contains('dim')) this.panels[i].classList.toggle('dim', on); });
  }
  private undim() { this.way = new Dodge(); for (const e of this.panels) e.classList.remove('dim'); }
  /** the key strip has made room for the game */
  get aside() { return !!this.way.on[0]; }
  /** shows only the keys that mean something right now: 'att' with the ball, 'def' without it, 'pk' at the penalty mark, 'gk' between the posts, '' hides the strip */
  hint(pad: boolean, mode: Hint) { const run = mode === 'att' && !this.offer.seat; this.show(mode && mode + pad + run, () => this.keys(pad, mode) + (run ? this.now(pad) : '')); }
  /** the one of the two who sits here when the other one plays on his own machine: only he has bars, pointers and keys. -1 = everybody is here */ seat = -1;
  private here(i: number) { return this.seat < 0 || i === this.seat; }
  /** two people: a line for each, whoever has nothing to press has none */
  hints(rows: { pad: boolean; mode: Hint }[]) {
    const { seat } = this.offer, L = this.loose ? rows.map((r, i) => (i === seat ? { pad: r.pad, mode: 'att' as const } : r)) : rows, on = L.some((r) => r.mode), run = on && this.here(seat) ? seat : -1;
    this.show(on ? L.map((r) => r.mode + r.pad).join() + run : '', () => L.map((r, i) => (r.mode ? `<div class="row${i ? ' two' : ''}"><i class="who an">${PERSON[i].tag}</i>${this.keys(r.pad, r.mode, i)}</div>` : '')).join('') + (run < 0 ? '' : this.now(L[run].pad, run)));
  }
  /** who can let a pass run on */ private offer = new Offer(); /** Two on one side have no line while the ball is nobody's. If the strip was `lined` when it was played, whoever gets it has his until it arrives */ private loose = false; private lined = false;
  /** The button for that. It stands above the strip, so that nothing moves when it comes and goes; of two people it says whose it is */
  private now(pad: boolean, seat = -1) { return `<div class="now">${seat < 0 ? '' : `<i class="who an${seat ? ' two' : ''}">${PERSON[seat].tag}</i>`}${this.cap(pad, 'dummy', Math.max(0, seat))}${this.T.strip.dummy}</div>`; }
  /** asked every frame, written only when it says something else or the keys have changed */
  private show(what: string, html: () => string) { const k = what && what + this.look; if (k === this.htM) return; this.htM = k; this.asked = 0; if (k) this.ht.innerHTML = html(); this.ht.classList.toggle('off', !k); }
  /** the key of this person for something, in the layout of the place where he sits */
  private cap(pad: boolean, act: Act, seat: number) { const { name, hold } = prompt(this.binds, pad ? 'pad' : 'kb', act, placeOf(seat, this.seat)); return kbd(hold ? this.T.strip.hold(name) : name); }
  private keys(pad: boolean, mode: Hint, seat = 0) {
    const T = this.T.strip, key = (d: Deed) => this.cap(pad, d !== 'change' ? d : mode === 'att' ? 'trick' : 'switch', seat), way = kbd(pad ? T.stick : '← →'); if (mode === 'pk') return `<span>${way}${T.aim}</span><span>${key('shoot')}${T.power}</span><em>${T.looked}</em>`; if (mode === 'gk') return `<span>${way}${T.dive}</span><em>${T.moved}</em>`;
    return (Object.entries(mode === 'att' ? T.att : T.def) as [Deed, string][]).map(([d, t]) => `<span>${key(d)}${t}</span>`).join('');
  }
  /** small notice at the top for settings changed mid-match */
  toast(t: string, v: string, lit: number) { const e = this.to; e.innerHTML = `<b class="an">${t}</b> ${v} <i>${CAMERAS.map((i) => (i <= lit ? '●' : '○')).join('')}</i>`; e.classList.remove('off'); clearTimeout(this.toT); this.toT = window.setTimeout(() => e.classList.add('off'), 1300); }
  private to!: HTMLElement; private toT = 0; private nt!: HTMLElement; private ntT = 0; private cn!: HTMLElement; private sh!: HTMLElement; private plus = 0;
  /** slim ribbon at the top: what the referee gave and why. Never covers the ball */
  note(t: string, sub: string, color: string, ms: number) { const e = this.nt; this.noteOff(); e.innerHTML = `<div style="--c:${color}"><b class="an">${t}</b>${sub ? `<span>${sub}</span>` : ''}</div>`; e.classList.remove('off'); this.ntT = window.setTimeout(() => e.classList.add('off'), ms); }
  private noteOff() { clearTimeout(this.ntT); this.nt.classList.add('off'); this.upFor = null; this.due = false; }
  /** The ribbon that says whose turn it is at a set piece. It is about what comes: in the very picture the ball is struck in it goes, however much of its time is left. Any other line that has taken its place stays */
  turn(t: string, sub: string, color: string, ms: number) { this.note(t, sub, color, ms); this.due = true; }
  /** the ribbon waits for a set piece to be taken, turn() */ private due = false;
  /** the keeper the ribbon speaks of, null = it says something else, or nothing */ private upFor: Pl | null = null;
  /** The last corner, and the keeper has gone up for it: until it is taken its ribbon says so, and whose he is. Read off the match itself, so it is the same for both sides, at either end and whoever takes it */
  private markKeeper(S: Sim, home: Team, away: Team) {
    const up = S.phase === 'setpiece' && S.set?.kind === 'corner' ? S.raid.man : null; if (up === this.upFor) return; if (!up) { this.noteOff(); return; }
    const { T } = this, c = S.people.all.length > 1 ? S.who(S.set!.taker) : null; this.note(T.keeperUp, [T.set.corner, (up.team ? away : home).name, c && T.takes(PERSON[c.seat].tag)].filter(Boolean).join(' · '), `var(--${up.team ? 'a' : 'h'})`, 36e5); this.upFor = up;
  }
  /** the referee's raised hand, last five seconds */
  count(n: number) { const e = this.cn; e.classList.toggle('off', n <= 0); if (n > 0) { const b = e.lastElementChild as HTMLElement; b.textContent = String(n); b.getAnimations().forEach((a) => a.cancel()); b.animate([{ transform: 'scale(2.2)', opacity: 0.2 }, { transform: 'scale(1)', opacity: 1, offset: 0.25 }, { transform: 'scale(1)', opacity: 1 }], { duration: 900 }); } }
  added(n: number) { this.plus = n; }
  /** kicks from the mark: a row of lamps per team, apart from the score of the match. The lamp of the kick that is being taken blinks, also past the fifth */
  shootout(S: Sim | null) {
    const so = S?.so, e = this.sh; e.classList.toggle('off', !so); if (!so) return; const now: number = so.stage === 'set' || so.stage === 'flight' ? so.turn : -1, n = Math.max(5, so.kicks[0].length, so.kicks[1].length, now < 0 ? 0 : so.kicks[now].length + 1), from = Math.max(0, n - 7);
    e.innerHTML = [0, 1].map((t) => `<div class="${now === t ? 'up' : ''}" style="--c:var(--${t ? 'a' : 'h'})"><span class="an">${this.duo === 'versus' ? PERSON[t].tag + ' ' : ''}${this.names[t]}</span>${Array.from({ length: n - from }, (_, i) => { const k = so.kicks[t][i + from]; return `<i class="${k === undefined ? (now === t && so.kicks[t].length === i + from ? 'now' : '') : k ? 'ok' : 'no'}"></i>`; }).join('')}<b class="an">${so.kicks[t].filter(Boolean).length}</b></div>`).join('');
  }
  private names = ['', ''];
  /** Arcade call-out that floats up from a place on the pitch. Where another word still stands the new one takes over at once; only if that one has just come up and nobody can have read it yet, it goes above it. What is said elsewhere stays */
  pop(text: string, at: () => [number, number, boolean], color = '#ffc531') {
    const now = performance.now(), W = innerWidth, said = (q: HTMLElement) => this.said.get(q)!, live = this.pops.filter((q) => !q.classList.contains('off')).sort((p, q) => said(p).t - said(q).t), e = live.find((q) => q.textContent === text) ?? this.pops.find((q) => !live.includes(q)) ?? live[0], b = e.firstElementChild as HTMLElement; b.textContent = text; b.style.color = color;
    // inside the window, however long it is, and clear of the names over the men
    const wide = b.offsetWidth, k = Math.min(1, (W * 0.92) / wide), half = (wide * k) / 2, line = b.offsetHeight * k, [x0, y0] = at(), rim = Math.max(W * 0.09, half + W * 0.02), x = clamp(x0, rim, W - rim), top = line * 1.45 + half * LEAN; let y = clamp(y0, top, innerHeight * 0.8);
    for (const { tag } of this.own) { if (tag.classList.contains('off')) continue; const r = tag.firstElementChild!.getBoundingClientRect(); if (r.left < x + half && r.right > x - half && r.top < y + line * 0.2 && r.bottom > y - line) y = Math.max(top, Math.min(y, r.top - line * 0.2 - Math.max(0, x - r.left) * LEAN)); }
    const off = (q: HTMLElement) => { q.classList.add('off'); live.splice(live.indexOf(q), 1); }, below = (q: HTMLElement) => said(q).y - (x - said(q).x) * LEAN, close = () => live.filter((q) => { const d = below(q) - y, l = Math.max(line, said(q).line); return q !== e && Math.abs(said(q).x - x) < said(q).half + half && d > -1.3 * l && d < RISE * l - 1; });
    let near = close(); if (near.length > 1) { off(near[0]); near = close(); } /* never more than two in one place */ if (near.length === 1 && now - said(near[0]).t < READ) { const own = y; y = below(near[0]) - RISE * Math.max(line, said(near[0]).line); if (y < top || close().length) y = own; else near = []; } near.forEach(off);
    this.said.set(e, { x, y, half, line, t: now }); e.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) scale(${k.toFixed(3)})`; e.classList.remove('off'); b.getAnimations().forEach((a) => a.cancel());
    b.animate([{ transform: 'translate(-50%,-60%) scale(2.1) rotate(-7deg)', opacity: 0 }, { transform: 'translate(-50%,-100%) scale(1) rotate(-4deg)', opacity: 1, offset: 0.16 }, { transform: 'translate(-50%,-125%) scale(1) rotate(-4deg)', opacity: 1, offset: 0.72 }, { transform: 'translate(-50%,-190%) scale(.9) rotate(-4deg)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => e.classList.add('off');
  }
  /** all call-outs go at once: what they were about is over */
  clearPops() { for (const e of this.pops) { e.getAnimations({ subtree: true }).forEach((x) => x.cancel()); e.classList.add('off'); } }

  /** the pointer at the rim says who of them a pass would go to, as the ring on the grass does */ aims = true;
  /** who takes the free kick, or has just taken it, by his number in the match. -1 = the last set piece was another one */ private striker = -1;
  update(S: Sim, home: Team, away: Team, project: (x: number, y: number, z: number) => [number, number, boolean]) {
    this.offer.step(S); if (S.ball.owner) this.lined = this.duo === 'coop' && !!this.htM; this.loose = !S.ball.owner && this.lined;
    for (const i of [0, 1]) { const v = String(S.score[i]); if (this.last['s' + i] !== v) { const first = this.last['s' + i] === undefined; this.last['s' + i] = v; this.s[i].firstElementChild!.textContent = v; if (!first) { this.s[i].classList.remove('pop'); void this.s[i].offsetWidth; this.s[i].classList.add('pop'); } } }
    const { time, half, plus } = this.clock(S); this.txt('ck', this.ck.firstElementChild!, time); if (!plus) this.plus = 0; this.txt('pd', this.pd, plus || half); this.ck.classList.toggle('hot', S.lastMinute || !!plus);
    this.markLast(S); if (this.due && S.phase !== 'setpiece') this.noteOff(); this.markKeeper(S, home, away); if (S.set) this.striker = S.set.kind === 'freekick' ? S.set.taker.id : -1; if (!this.live) return;
    const P = S.people.all, W = innerWidth, H = innerHeight, calm = !!this.root.dataset.m, spots: Box[] = []; let cue = -1;      // calm: close-up or set piece camera, nothing points at places that are not in this picture
    const flies = !S.set && this.root.dataset.m === 'set';      // a free kick is on its way and still seen from behind: he runs after it right in front of the goal, and his name would hide keeper and ball. The match camera gives it back
    const tags = P.map(({ man }) => project(man.x, 2.12, man.z)); if (P.length > 1) { // side by side in a duel: the second name moves up above the first one, softly
      const [a, b] = tags, gap = H * 0.052, k = smooth(H * 0.2, H * 0.12, Math.abs(a[0] - b[0])) * smooth(gap * 2.2, gap * 1.2, b[1] - a[1]); b[1] += (Math.min(b[1], a[1] - gap) - b[1]) * k;
    }
    P.forEach((c, i) => {
      const { pc, bar, tag } = this.own[i], p = c.man, name = (p.team ? away : home).players[p.idx], [x, y, ok] = tags[i], [fx, fy] = project(p.x, 0, p.z), w = Math.abs(fy - y) * 0.2, own = this.here(i), v = own && c.charging ? c.charge : 0, sh = own && c.charging === 'shoot'; if (own && c.cue >= 0) cue = c.cue; spots.push([fx - w, y, fx + w, fy]);
      this.txt('pn' + i, pc.querySelector('.n')!, String(NUM[p.idx])); this.txt('pm' + i, pc.querySelector('.nm span')!, name); this.txt('tg' + i, tag.querySelector('span')!, name); tag.classList.toggle('off', !ok || (flies && p.id === this.striker)); tag.style.transform = `translate(${x.toFixed(1)}px,${Math.max(y, H * 0.036).toFixed(1)}px)`;
      (bar.lastElementChild as HTMLElement).style.transform = `scaleX(${v})`; bar.classList.toggle('sw', sh); bar.classList.toggle('hit', sh && v >= SWEET[0] && v <= SWEET[1]); bar.classList.toggle('max', sh && v > 0.94);
    });
    this.mt.forEach((e, i) => { const m = S.meter[i && 1]; (e.firstElementChild as HTMLElement).style.transform = `scaleX(${m.toFixed(3)})`; e.classList.toggle('on', m >= 1); });
    const o = S.ball.owner?.team === 1 ? S.ball.owner : null; if (o) { this.txt('on', this.oc.querySelector('.n')!, String(NUM[o.idx])); this.txt('om', this.oc.querySelector('.nm')!, away.players[o.idx]); } (this.oc.firstElementChild as HTMLElement).style.opacity = o ? '1' : '0';
    if (!calm && cue >= 0 && cue < 0.75) { const [cx, cy, on] = project(S.ball.x, S.ball.y, S.ball.z); this.cue.classList.toggle('off', !on); this.cue.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`; (this.cue.firstElementChild as HTMLElement).style.transform = `scale(${(1 + cue * 4.2).toFixed(3)})`; this.cue.classList.toggle('now', cue < 0.3); } else this.cue.classList.add('off');
    { const [bx, by] = project(S.ball.x, S.ball.y, S.ball.z), r = H * 0.012; this.dodge(calm ? [] : [[bx - r, by - r, bx + r, by + r], ...spots]); }
    // who waits outside the picture: the men we play before anybody else, then the team-mates the one with the ball could pass to
    const play = S.phase === 'play' && !calm, t = S.ball.owner?.team ?? S.ball.lastTeam, taken: Pin[] = []; let k = 0;
    const point = (e: HTMLElement, key: string, q: Pl, inset = 0, name = String(NUM[q.idx])) => { const [ex, ey] = project(q.x, 1, q.z), r = pin(ex, ey, W, H, inset); if (!r) return false; taken.push(apart(r, taken, H)); e.classList.remove('off'); e.style.transform = `translate(${r.x.toFixed(0)}px,${r.y.toFixed(0)}px)`; (e.firstElementChild as HTMLElement).style.transform = `rotate(${r.a.toFixed(2)}rad)`; this.txt(key, e.lastElementChild!, name); return true; };
    P.forEach((c, i) => { const e = this.own[i].me; if (!play || !this.here(i) || !point(e, 'me' + i, c.man, e.classList.contains('off') ? 0 : H * 0.03, P.length > 1 ? PERSON[i].tag : undefined)) e.classList.add('off'); });
    if (play && this.here(t) && (!t || S.manned(t))) {
      const c = S.who(S.ball.owner) ?? P.find((c) => c.team === t) ?? P[0], p = c.man, to = this.aims ? c.aimAt : null; for (const { q } of S.ps.filter((q) => q.team === t && q.idx > 0 && !q.off && !P.some((c) => c.man === q)).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) - (q === to ? 99 : 0) - (q.x - p.x) * S.dir[t] * 0.4 })).sort((a, b) => a.d - b.d)) {
        if (k > 2) break; const e = this.ea[k]; if (!point(e, 'ea' + k, q)) continue; e.classList.toggle('to', q === to); e.classList.toggle('two', c.seat === 1); e.classList.toggle('away', t === 1); k++;
      }
    }
    for (; k < 3; k++) this.ea[k].classList.add('off');
    this.drawRadar(S, home, away);
  }
  private drawRadar(S: Sim, h: Team, a: Team) {
    const c = this.radar, r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), H = Math.round(c.clientHeight * r); if (!w) return; if (c.width !== w || c.height !== H) { c.width = w; c.height = H; }
    const g = c.getContext('2d', { willReadFrequently: true })!; g.clearRect(0, 0, w, H); const X = (x: number) => ((x + F.HX + 3) / (F.HX * 2 + 6)) * w, Y = (z: number) => ((z + F.HZ + 3) / (F.HZ * 2 + 6)) * H, s = w / 210;
    g.fillStyle = 'rgba(7,30,16,.93)'; g.fillRect(0, 0, w, H); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = s * 1.1; const box = (x0: number, z0: number, x1: number, z1: number) => g.strokeRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0));
    box(-F.HX, -F.HZ, F.HX, F.HZ); box(-F.HX, -F.BOXZ, -F.HX + F.BOXX, F.BOXZ); box(F.HX - F.BOXX, -F.BOXZ, F.HX, F.BOXZ); g.beginPath(); g.moveTo(X(0), Y(-F.HZ)); g.lineTo(X(0), Y(F.HZ)); g.stroke(); g.beginPath(); g.arc(X(0), Y(0), X(F.CIRC) - X(0), 0, 7); g.stroke();
    for (const p of S.ps) { if (p.off) continue; const t = p.team ? a : h, who = S.people.all.findIndex((c) => c.man === p); g.beginPath(); g.arc(X(p.x), Y(p.z), s * (who >= 0 ? 4.8 : 3.5), 0, 7); g.fillStyle = p.idx ? t.kit.shirt : t.gk.shirt; g.fill(); g.lineWidth = s * (who >= 0 ? 2 : 1); g.strokeStyle = who >= 0 ? PERSON[who].color : p.team ? '#ffffffb0' : '#fff'; g.stroke(); }
    g.beginPath(); g.arc(X(S.ball.x), Y(S.ball.z), s * 2.7, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = s; g.strokeStyle = '#000'; g.stroke();
  }
  banner(t: string, sub = '', color = '#0b0e15', ms = 1500, card = '') {
    clearTimeout(this.bnT); clearTimeout(this.bnQ); this.bn.innerHTML = `<div class="in" style="--c:${color}"><div class="t an">${card ? `<span class="cd" style="background:${card}"></span>` : ''}${t}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
    this.bnT = window.setTimeout(() => { this.bn.firstElementChild?.classList.add('out'); this.bnQ = window.setTimeout(() => (this.bn.innerHTML = ''), 240); }, ms);
  }
  clearBanner() { this.noteOff(); clearTimeout(this.bnT); clearTimeout(this.bnQ); this.bn.innerHTML = ''; }
  /** The big word on its two stripes, and whose it is. side = over the scorer, across the foot of the picture or its top, wherever his face is not: there every word, long or short, is up equally soon. Without it the word has the screen to itself */
  goal(word: string, name: string, info: string, color: string, color2: string, side: '' | 'up' | 'down' = '') {
    const L = [...word], [from, each] = side ? [0.06, 0.2 / L.length] : [0.12, 0.05]; this.clearBanner(); this.gl.className = 'gl ' + side; for (const [k, v] of [['--c', color], ['--c2', color2], ['--n', String(L.length)]]) this.gl.style.setProperty(k, v);
    this.gl.innerHTML = `<div class="st"></div><div class="st two"></div><div class="w an">${L.map((ch, i) => `<span style="animation-delay:${(from + i * each).toFixed(2)}s,${(i * 0.09).toFixed(2)}s">${ch}</span>`).join('')}</div><div class="by"><div class="an">${name}<small>${info}</small></div></div>`;
  }
  /** the screen narrows to a slanted band with one man's eyes in it; without arguments it opens again */
  cutin(big = '', name = '', num = '', color = '#c40d12') {
    const e = this.ci; clearTimeout(this.ciT); if (!name) { if (e.classList.contains('off')) return; e.classList.add('out'); this.ciT = window.setTimeout(() => { e.className = 'ci off'; }, 170); return; }
    this.clearBanner(); e.className = 'ci off'; e.style.setProperty('--c', color); e.querySelector('.nm b')!.textContent = num; e.querySelector('.nm span')!.textContent = name; e.querySelector('.bg')!.textContent = big; void e.offsetWidth; e.className = 'ci'; this.clearPops(); this.away();
  }
  /** clear the face of the man with the cup: the word shrinks into the lower third */
  goalLow() { this.gl.classList.add('low'); }
  goalOff() { this.gl.classList.add('out'); setTimeout(() => { if (this.gl.classList.contains('out')) { this.gl.className = 'gl off'; this.gl.innerHTML = ''; } }, 380); }
  /** black bars and the word; hint = how to get out of it, unless skip() has said so already */
  replay(on: boolean, hint = true) { this.rp.classList.toggle('off', !on); if (hint) this.skip(on ? this.T.skip : ''); }
  /** a moment of the match that is shown again at its end has a word of its own, and in the lower bar what it was and whose. Without them it is an ordinary replay */
  reel(word = '', what = '') { this.rp.querySelector('.r')!.textContent = word || this.T.replay; this.rp.querySelector('.hd')!.textContent = what; }
  private sk!: HTMLElement; private vs!: HTMLElement;
  /** small line at the bottom right: which key leads on. '' hides it */
  skip(html: string) { if (html) this.sk.innerHTML = html; this.sk.classList.toggle('off', !html); }
  /** who meets whom, for as long as they come out: home on the left as on the scoreboard, far above their heads. Without teams it goes */
  versus(h?: Team, a?: Team, sub = '') { const who = (i: number) => (this.duo === 'versus' ? `<i class="who an${i ? ' two' : ''}">${PERSON[i].tag}</i>` : ''); if (h && a) this.vs.innerHTML = `<div class="tm" style="--c:${h.kit.shirt}">${who(0)}${crest(h)}<b class="an">${h.name}</b></div><div class="tm" style="--c:${a.kit.shirt}"><b class="an">${a.name}</b>${crest(a)}${who(1)}</div>${sub ? `<small>${sub}</small>` : ''}`; this.vs.classList.toggle('off', !h); }
  /** diagonal colour wipe; `mid` runs while the screen is covered */
  wipe(color: string, text: string, mid: () => void) { const w = this.wp; clearTimeout(this.wpT); w.style.setProperty('--c', color); w.querySelector('em')!.textContent = text; w.className = 'wp'; void w.offsetWidth; w.className = 'wp go'; setTimeout(mid, 390); this.wpT = window.setTimeout(() => (w.className = 'wp off'), 960); }
  private wpT = 0;
  panel(title: string, S: Sim | null, h: Team, a: Team, goals: Scored[], buttons: [string, string, () => void][], extra = '') {
    const { T } = this, N = T.stats, pct = (i: number) => { const t = S!.stats.poss[0] + S!.stats.poss[1] || 1; return T.pct(Math.round((S!.stats.poss[i] / t) * 100)); }, st = S?.stats, L = (t: number) => goals.filter((g) => g.team === t).map((g) => `${g.name}${g.mark ? ' ' + T.mark[g.mark] : ''} ${g.min}'`).join('<br>'), pa = (i: number) => T.pct(st!.pass[i] ? Math.round((st!.passOk[i] / st!.pass[i]) * 100) : 0);
    /** the cards a side was shown: small ones with their number on them, yellow before red, nothing where there were none */
    const booked = (i: number) => { const red = st!.reds[i]; return ([['yellow', st!.cards[i] - red], ['red', red]] as const).map(([kind, n]) => { const say = T.booked[kind](n); return n ? `<span class="cd ${kind}" role="img" aria-label="${say}" title="${say}">${n}</span>` : ''; }).join(''); };
    const row = (n: string, x: string | number, y: string | number) => `<tr><td>${x}</td><td>${n}</td><td>${y}</td></tr>`;
    this.plain(); this.pn.innerHTML = `<div class="bx" role="dialog" aria-label="${title}"><h3 class="an">${title}</h3>${S ? `<div class="big"><div>${crest(h)}<br>${h.name}</div><span class="an">${S.score[0]} - ${S.score[1]}${S.so ? `<small>${T.pens} ${S.so.kicks.map((k) => k.filter(Boolean).length).join(' - ')}</small>` : ''}</span><div>${crest(a)}<br>${a.name}</div></div><div class="sc2"><div>${L(0)}</div><div>${L(1)}</div></div><table>${row(N.shots, st!.shots[0], st!.shots[1])}${row(N.on, st!.on[0], st!.on[1])}${row(N.ball, pct(0), pct(1))}${row(N.passes, pa(0), pa(1))}${row(N.saves, st!.saves[0], st!.saves[1])}${row(N.fouls, st!.fouls[0] + booked(0), booked(1) + st!.fouls[1])}${row(N.offs, st!.offs[0], st!.offs[1])}${row(N.corners, st!.corners[0], st!.corners[1])}</table>` : ''}${extra}<div class="bt"></div></div>`;
    const bt = this.pn.querySelector('.bt')!; buttons.forEach(([t, cls, fn]) => { const b = document.createElement('button'); b.textContent = t; b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; b.onkeydown = (e) => { if (e.repeat && /Enter|Space/.test(e.code)) e.preventDefault(); /* held since before the panel was there: that was about something else */ }; bt.appendChild(b); }); if (!this.panelOn) this.pn.scrollTop = 0; /* opened anew: from the headline on */ this.pn.classList.remove('off'); (bt.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  }
  /** The pause of a match has a page of its own in here (pause.ts), and while it is up the picture under it is free of everything else. It slides in once: written anew, with another value on a button, it simply stands there */
  pause(v: Pause) {
    const { pn, root } = this, anew = !this.panelOn || !pn.classList.contains('ps'); pn.replaceChildren(pausePage(v, crest)); pn.classList.add('ps'); pn.classList.toggle('ps-in', anew); root.classList.add('ps-on'); if (anew) pn.scrollTop = 0;
    pn.classList.remove('off'); this.btns[0].focus({ preventScroll: true });
  }
  /** any other panel is none of that */
  private plain() { this.pn.classList.remove('ps'); this.pn.classList.remove('ps-in'); this.root.classList.remove('ps-on'); }
  panelOff() { this.chosen?.blur(); this.pn.classList.add('off'); this.root.classList.remove('ps-on'); }
  private get btns() { return [...this.pn.querySelectorAll('button')]; }
  /** the button of the panel that has the focus */
  get chosen() { return this.btns.find((x) => x === document.activeElement) ?? null; }
  /** whatever was laid over the panel is gone: the button it was taken from has the focus again */
  regain(b: HTMLElement | null) { if (this.panelOn) (b?.isConnected ? b : this.btns[0])?.focus({ preventScroll: true }); }
  /** keyboard and gamepad walk through the panel buttons. In a low window the panel comes along, never the picture behind it */
  move(d: number) { const b = this.btns, i = b.indexOf(document.activeElement as HTMLButtonElement), to = b[(i + d + b.length) % b.length]; if (!to) return; to.focus({ preventScroll: true }); reveal(this.pn, to); }
  press() { (this.chosen ?? this.btns[0])?.click(); }
  get panelOn() { return !this.pn.classList.contains('off'); }
  charge(v: number) { return clamp01(v); }
}
