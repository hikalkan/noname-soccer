// Second page of the match analysis: where the match was played and who fed whom. One side at a time: how long it kept the ball where, its strongest links from man to man, and where its passes were lost. One man of it: his places and every pass of his.
// A whole side has far too many passes to draw them all, so it gets its links and the places where it loses the ball. All counts are those of the match itself, see game/territory.ts.
import { lang, type Lang } from '../core/lang.ts';
import { F } from '../game/field.ts';
import { COLS, ROWS, WIDE, type Pass } from '../game/territory.ts';
import { lettering, onPitch, pitch, svg } from './analysis-draw.ts';
import { arrow, GOOD, heat, loosen, miss, place, sample, scale, stray, word, type Spot } from './analysis-flow.ts';
import { caps, h, listbox, pct, press, row, share, t, type Page, type Scene } from './analysis-page.ts';

/** so many links and places of loss are drawn: the strongest ones, and no link that has happened only once if there are others */
const LINKS = 8, LOSSES = 6;
/** a click means the nearest man, no further away than this, metres on the map */
const NEAR = 4;
/** seconds with the ball in the other half below which nobody can say on which wing it was */
const FEW = 2;
/** further from the middle than this is a wing, metres: a line between two squares */
const WING = 12;
/** what is drawn of the passes */
type Show = 'all' | 'ok' | 'lost'; const SHOWS: readonly Show[] = ['all', 'ok', 'lost'];

interface Words {
  team: string; total: (n: number, ok: number) => string; lost: (cut: number, out: number) => string; ball: (p: string) => string; part: (p: string) => string; rate: string; pair: string; half: string; feeds: string; fed: string; none: string;
  wing: string; wings: [string, string, string]; flank: [string, string]; few: string; list: string; cols: [string, string, string]; walk: string; side: string; show: Record<Show, string>; what: string; heat: [string, string]; /** the signs, for a whole team */ often: string; worst: string; gone: string; /** and for one man */ ok: string; cut: string; out: string; shot: string; empty: string; note: string;
}
const SAY: Record<Lang, Words> = {
  tr: {
    team: 'BÜTÜN TAKIM', total: (n, ok) => `${n} pas, ${ok} isabetli`, lost: (cut, out) => `${cut} kesildi, ${out} dışarı ya da düdük`, ball: (p) => `Topla oynama ${p}`, part: (p) => `Takımın top süresindeki payı ${p}`, rate: 'isabet', pair: 'En işlek bağ', half: 'Rakip yarıda top', feeds: 'En çok beslediği', fed: 'En çok besleyen', none: 'yok',
    wing: 'HANGİ KANATTAN', wings: ['Sol', 'Orta', 'Sağ'], flank: ['SOL KANAT', 'SAĞ KANAT'], few: 'Rakip yarıda top neredeyse hiç kalmadı.', list: 'KİM KİMİ BESLEDİ', cols: ['Pas', 'Aldığı', 'Topla'], walk: 'oyuncu', side: 'Takım', show: { all: 'TÜMÜ', ok: 'İSABETLİ', lost: 'KAYIP' }, what: 'Gösterilen paslar', heat: ['az', 'topla çok kaldı'], often: 'en sık bağlar, sık olan kalın', worst: 'en çok pas kaybedilen yerler', gone: 'burada kaybedilen pas', ok: 'yerini buldu', cut: 'kesildi', out: 'dışarı, düdük', shot: 'kalın: şut getirdi', empty: 'Daha pas yok.',
    note: 'Pas ve isabet maç panelindekiyle aynı sayılır: bilerek bir arkadaşa ya da boşluğa oynanan her top, taç ve orta dahil. Uzaklaştırmalar ve kalecinin degajı pas değildir. Yönler takımın hücum yönüne göredir.',
  },
  en: {
    team: 'WHOLE TEAM', total: (n, ok) => `${n} ${n === 1 ? 'pass' : 'passes'}, ${ok} completed`, lost: (cut, out) => `${cut} cut out, ${out} out or whistled`, ball: (p) => `Possession ${p}`, part: (p) => `Had the ball for ${p} of the team's time`, rate: 'accuracy', pair: 'Busiest link', half: 'Ball in their half', feeds: 'Feeds most', fed: 'Fed most by', none: 'nobody',
    wing: 'DOWN WHICH SIDE', wings: ['Left', 'Centre', 'Right'], flank: ['LEFT WING', 'RIGHT WING'], few: 'Hardly any ball in their half.', list: 'WHO FED WHOM', cols: ['Passes', 'Got', 'On ball'], walk: 'player', side: 'Team', show: { all: 'ALL', ok: 'COMPLETED', lost: 'LOST' }, what: 'Passes shown', heat: ['little', 'long on the ball'], often: 'main links, thicker = more often', worst: 'where most passes were lost', gone: 'passes lost here', ok: 'completed', cut: 'cut out', out: 'out or whistled', shot: 'thick: led to a shot', empty: 'No passes yet.',
    note: 'Passes and accuracy are counted as in the match panel: every ball played on purpose to a team-mate or into space, throw-ins and crosses included. Clearances and long kicks by the keeper are not passes. Left and right are those of the attacking side.',
  },
};

export class FieldPage implements Page {
  readonly parts: HTMLElement[]; readonly list: HTMLElement; private m: Scene; private T = SAY[lang()]; private team: 0 | 1 = 0; /** line of the list: 0 = the whole team, then `men` */ private at = 0; private show: Show = 'all'; private men: number[] = []; /** where they are on the map, as long as the whole team is */ private nodes: { man: number; p: Spot }[] = [];
  private map = h('div', 'map'); private info = h('div', 'info'); private wings = h('div', 'wings'); private clubs: HTMLElement[]; private chips: HTMLElement[];

  constructor(m: Scene) {
    const { T } = this; this.m = m; this.men = this.ranked(); this.clubs = m.teams.map((k, i) => { const b = press('club', () => this.side(i as 0 | 1), t('span', '', k.name)); b.style.setProperty('--c', m.colors[i]); return b; }); this.chips = SHOWS.map((s) => press('chip', () => { this.show = s; this.draw(); }, t('span', '', T.show[s])));
    const pick = h('div', 'clubs', t('kbd', '', '←'), ...this.clubs, t('kbd', '', '→')); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', T.side); this.list = listbox('list men', T.list);
    const cols = h('div', 'cols',t('span', '', ''), ...T.cols.map((c) => t('span', '', c))), hint = h('span', '', t('kbd', '', '↑'), t('kbd', '', '↓'), t('span', '', T.walk)), aside = h('div', 'aside', pick, this.info, this.wings, h('div', 'lh', t('b', 'an', T.list), hint), cols, this.list);
    this.parts = [h('div', 'main flow', this.map, aside), t('p', 'note', T.note)];
  }
  walk(d: number) { const n = this.men.length + 1; this.pick((this.at + d + n) % n); }
  across(d: number) { this.side(d > 0 ? 1 : 0); }
  end(last: boolean) { this.pick(last ? this.men.length : 0); }
  sift() { this.show = SHOWS[(SHOWS.indexOf(this.show) + 1) % SHOWS.length]; this.draw(); }

  /** passes he has played and got */
  private busy(man: number) { const { team, m } = this; return m.field.sent[team * 11 + man] + m.field.got(team, man); }
  /** the men of the side by how much went through them */
  private ranked() { return Array.from({ length: 11 }, (_, i) => i).sort((a, b) => this.busy(b) - this.busy(a) || a - b); }
  /** the other side, from its whole team on */
  private side(team: 0 | 1) { this.team = team; this.at = 0; this.men = this.ranked(); this.draw(); }
  private pick(i: number) { if (i === this.at) return; this.at = i; this.draw(); }
  /** the one the page is about, -1 = all of them */
  private get man() { return this.at ? this.men[this.at - 1] : -1; }
  private name(man: number) { return this.m.teams[this.team].players[man]; }
  /** a click on the map: from the team to a man, and from him back to the team */
  private point(e: PointerEvent, r: DOMRect) { if (this.at) { this.pick(0); return; } const c = onPitch(r, e.clientX, e.clientY); let best = NEAR, man = -1; for (const q of this.nodes) { const d = Math.hypot(q.p.x - c.x, q.p.z - c.z); if (d < best) { best = d; man = q.man; } } if (man >= 0) this.pick(this.men.indexOf(man) + 1); }

  // ------------------------------------------------------------------ what it looks like
  /** how large the letters on the map are, a name needs more room then */
  private get k() { return lettering(this.map.getBoundingClientRect().width); }
  draw() {
    const { T, team, man, m } = this, { teams, colors, field } = m, time = field.where(team, man), dim = '#ffffff40'; this.clubs.forEach((b, i) => { b.className = i === team ? 'club on' : 'club'; b.setAttribute('aria-pressed', String(i === team)); }); this.chips.forEach((b, i) => { const on = SHOWS[i] === this.show; b.className = on ? 'chip on' : 'chip'; b.setAttribute('aria-pressed', String(on)); });
    const wing = (z: number, i: number) => word('wing', team ? F.HX - 1.5 : 1.5 - F.HX, z, T.flank[i], team ? 'end' : 'start');      // written behind him, and what is up here is the left of a side that attacks to the right
    const net = pitch([teams[0].name, teams[1].name], team ? [dim, colors[1]] : [colors[0], dim], heat(time, team, colors[team]), wing(2.8 - F.HZ, team), wing(F.HZ - 1.1, 1 - team),...(man < 0 ? this.links() : this.passes(man))); net.setAttribute('aria-hidden', 'true'); net.addEventListener('pointerdown', (e) => this.point(e as PointerEvent, net.getBoundingClientRect()));
    const chips = h('span', 'chips', ...caps('F', 'X', m.pads), ...this.chips); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', T.what); const sign = (what: SVGElement, text: string) => h('span', '', sample(what), t('span', '', text));
    this.map.replaceChildren(net, h('div', 'legend', chips, h('span', '', t('span', '', T.heat[0]), scale(colors[team]), t('span', '', T.heat[1])), sign(arrow({ x: -1.6, z: 0 }, { x: 1.6, z: 0 }, 0.4), man < 0 ? T.often : T.ok), sign(miss({ x: 0, z: 0 }, true, 1), man >= 0 ? T.cut : this.show === 'lost' ? T.gone : T.worst), ...(man < 0 ? [] : [sign(miss({ x: 0, z: 0 }, false, 1), T.out), h('span', '', t('span', '', T.shot))])));
    this.tell(time); this.lines();
  }
  /** the men where they had the ball on average, and the strongest ways it took between them */
  private links(): SVGElement[] {
    const { team, show, k: large } = this, { field } = this.m, most = Math.max(1, ...this.men.map((i) => this.busy(i)));
    this.nodes = this.men.filter((i) => field.spots[(team * 11 + i) * 3 + 2]).map((man) => { const k = (team * 11 + man) * 3, n = field.spots[k + 2]; return { man, p: place(team, field.spots[k] / n, field.spots[k + 1] / n) }; }); loosen(this.nodes.map((q) => q.p), 11 * large, 5.4 * large);
    const size = (man: number) => 0.8 + 1.3 * Math.sqrt(this.busy(man) / most), L = this.pairs(), top = L[0]?.n ?? 0, dots = this.nodes.map(({ man, p }) => svg('g', { class: 'node' }, svg('circle', { cx: p.x.toFixed(2), cy: p.z.toFixed(2), r: size(man).toFixed(2) }), word('', p.x, p.z + size(man) + 2.1 * large, this.name(man))));
    const ways = show === 'lost' ? [] : L.filter((q) => q.n > 1 || top < 2).slice(0, LINKS).reverse().map(({ a, b, n }) => arrow(this.nodes.find((q) => q.man === a)!.p, this.nodes.find((q) => q.man === b)!.p, 0.25 + 0.95 * (n / top), 3, [size(a) + 0.4, size(b) + 0.5]));
    return [...ways, ...(show === 'ok' ? [] : this.losses()), ...dots];
  }
  /** from whom to whom how often, the strongest first */
  private pairs() { const { field } = this.m, L: { a: number; b: number; n: number }[] = []; for (let a = 0; a < 11; a++) for (let b = 0; b < 11; b++) { const n = field.link(this.team, a, b); if (n) L.push({ a, b, n }); } return L.sort((x, y) => y.n - x.n || x.a - y.a || x.b - y.b); }
  /** the parts of the pitch in which most passes were lost, a cross with their number in each */
  private losses(): SVGElement[] {
    const large = this.k, zones = new Map<number, { n: number; x: number; z: number }>(); for (const q of this.m.field.passes) { if (q.team !== this.team || q.fate === 'ok') continue; const p = this.spot(q.tx, q.tz), k = Math.min(5, Math.floor(((p.x + F.HX) / (2 * F.HX)) * 6)) * 3 + Math.min(2, Math.floor(((p.z + F.HZ) / (2 * F.HZ)) * 3)), o = zones.get(k) ?? { n: 0, x: 0, z: 0 }; o.n++; o.x += p.x; o.z += p.z; zones.set(k, o); }
    const L = [...zones.values()].sort((a, b) => b.n - a.n || a.x - b.x).slice(0, this.show === 'lost' ? zones.size : LOSSES).map(({ n, x, z }) => ({ n, p: { x: x / n, z: z / n } })); loosen(L.map((q) => q.p), 7.5 * large, 4.2 * large, this.nodes.map((q) => q.p));
    return L.map(({ n, p }) => { const r = 0.7 + 0.3 * Math.sqrt(n); return svg('g', {}, miss(p, true, r), word('count', p.x + r + 0.6, p.z + 0.9 * large, String(n), 'start')); });
  }
  /** on the map, and on the grass: a ball that went out is drawn where it crossed the line */
  private spot(x: number, z: number): Spot { const on = (v: number, most: number) => Math.max(-most, Math.min(most, v)); return place(this.team, on(x, F.HX), on(z, F.HZ)); }
  /** every pass of one man: the lost ones below, those that led to a shot on top */
  private passes(man: number): SVGElement[] {
    const { show, team } = this, rank = (q: Pass) => (q.fate === 'ok' ? (q.shot ? 2 : 1) : 0); this.nodes = []; return this.m.field.passes.filter((q) => q.team === team && q.by === man && (show === 'all' || (show === 'ok') === (q.fate === 'ok'))).sort((a, b) => rank(a) - rank(b)).flatMap((q) => {
      const a = this.spot(q.x, q.z), b = this.spot(q.tx, q.tz), from = svg('circle', { cx: a.x.toFixed(2), cy: a.z.toFixed(2), r: 0.45, fill: GOOD }); return q.fate === 'ok' ? [arrow(a, b, q.shot ? 0.8 : 0.28), from] : [stray(a, b), miss(b, q.fate === 'cut'), from];
    });
  }
  /** the numbers beside the map */
  private tell(time: Float64Array) {
    const { T, team, man, m } = this, { field, teams } = m, id = team * 11 + man, [n, ok, cut] = [field.sent, field.good, field.cut].map((L) => (man < 0 ? field.all(L, team) : L[id])), { poss } = m.S.stats, sum = (L: Float64Array) => L.reduce((a, b) => a + b, 0), kept = sum(time);
    const who = h('div', 'said', t('b', 'an', man < 0 ? teams[team].name : this.name(man)), t('span', '', n ? T.total(n, ok) : T.empty), ...(n ? [t('span', 'end', T.lost(cut, n - ok - cut))] : [])), rate = h('div', 'worth', t('b', 'an', n ? share(ok / n) : '-'), t('span', '', T.rate)); who.style.setProperty('--c', m.colors[team]);
    let ahead = 0; const side = [0, 0, 0]; for (let r = 0; r < ROWS; r++) for (let c = COLS / 2; c < COLS; c++) { const z = (r + 0.5) * WIDE - F.HZ, v = time[r * COLS + c]; ahead += v; side[z < -WING ? 0 : z > WING ? 2 : 1] += v; }
    const L = this.pairs(), pair = (k: { a: number; b: number; n: number } | undefined, own: 'a' | 'b') => (k ? `${this.name(k[own])} ${k.n}` : T.none), facts: [string, string][] = man < 0 ? [[T.pair, L.length ? `${this.name(L[0].a)} → ${this.name(L[0].b)} ${L[0].n}` : T.none], [T.half, share(ahead / (kept || 1))]] : [[T.feeds, pair(L.find((q) => q.a === man), 'b')], [T.fed, pair(L.find((q) => q.b === man), 'a')]];
    this.info.replaceChildren(h('div', 'top', who, rate), t('p', 'kept', man < 0 ? T.ball(share(poss[team] / (poss[0] + poss[1] || 1))) : T.part(share(kept / (sum(field.where(team)) || 1)))), h('dl', '', ...facts.map(([k, v]) => h('div', '', t('dt', '', k), t('dd', '', v)))));
    const left = side[0] / (ahead || 1), right = side[2] / (ahead || 1), parts = [left, Math.max(0, 1 - Math.round(left * 100) / 100 - Math.round(right * 100) / 100), right], best = parts.indexOf(Math.max(...parts));
    this.wings.replaceChildren(t('b', 'an', T.wing), ahead < FEW ? t('p', 'few', T.few) : h('div', 'split', ...parts.map((v, i) => { const e = h('div', i === best ? 'part best' : 'part', t('span', '', `${T.wings[i]} ${share(v)}`)); e.style.setProperty('--w', pct(v)); return e; }))); this.wings.style.setProperty('--c', m.colors[team]);
  }
  /** the whole team first, then its men */
  private lines() {
    const { T, team, m } = this, { field } = m, all = field.where(team).reduce((a, b) => a + b, 0) || 1, line = (i: number, name: string, sent: number, good: number, got: number, part: string) => row(`mf-${i}`, i === this.at, `${name}, ${T.total(sent, good)}`, () => this.pick(i), t('b', '', name), t('span', '', sent ? `${good}/${sent}` : '-'), t('span', '', String(got)), t('span', '', part));
    const rows = [line(0, T.team, field.all(field.sent, team), field.all(field.good, team), field.all(field.good, team), ''), ...this.men.map((man, k) => line(k + 1, this.name(man), field.sent[team * 11 + man], field.good[team * 11 + man], field.got(team, man), share(field.where(team, man).reduce((a, b) => a + b, 0) / all)))];
    this.list.replaceChildren(...rows); this.list.setAttribute('aria-activedescendant', `mf-${this.at}`); rows[this.at].scrollIntoView?.({ block: 'nearest' });
  }
}
