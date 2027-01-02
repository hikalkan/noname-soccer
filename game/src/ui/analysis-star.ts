// Third page of the match analysis: the man of the match and those next to him, each with two or three things he has really done and the sum behind every one of them. Who that is, and why, is decided in game/merits.ts; there are no marks.
import { lang, type Lang } from '../core/lang.ts';
import { dated, stamp, type Shot } from '../game/ledger.ts';
import { SHOWN, standouts, type Deed, type Kind, type Standout } from '../game/merits.ts';
import type { Pass } from '../game/territory.ts';
import type { Role } from '../game/types.ts';
import { icon, mark, pitch, sign, size, svg } from './analysis-draw.ts';
import { arrow, GOOD, heat, place, sample, scale } from './analysis-flow.ts';
import { h, listbox, num, row, share, t, type Page, type Scene } from './analysis-page.ts';

/** longer sums are not written out */
const TERMS = 4;

interface Words {
  first: string; /** before the last whistle */ sofar: string; next: string; role: Record<Role, string>; list: string; walk: string; none: string; why: string; heat: string; pass: string; note: string;
  /** what he has done, below the number: n = how often */ deed: Record<Kind, (n: number) => string>; saves: (n: number, past: number) => string; on: string; beat: string; wins: (won: number, cut: number) => string; accuracy: (p: string) => string; total: (n: number) => string;
  /** for what is shown as long as nobody has stood out */ chance: string; from: (who: string) => string;
}
/** how many of each, without what has not happened */
const tally = (...L: [n: number, what: string][]) => L.filter(([n]) => n).map((p) => p.join(' ')).join(' + ');
/** the caption of the last whistle says the same with the same words (honour.ts) */
export const SAY: Record<Lang, Words> = {
  tr: {
    first: 'MAÇIN OYUNCUSU', sofar: 'ŞU ANA KADAR EN İYİSİ', next: 'ÖNE ÇIKANLARDAN', role: { GK: 'Kaleci', DF: 'Savunma', MF: 'Orta saha', FW: 'Forvet' }, list: 'ÖNE ÇIKANLAR', walk: 'oyuncu', none: 'Henüz kimse öne çıkmadı.', why: 'Bunun için gol, gol pası, değerli bir kurtarış ya da net bir pozisyonu engellemek gerekir.', heat: 'topla olduğu yerler', pass: 'şut getiren pas',
    note: 'Seçimde goller, son paslar, kurtarılan ve engellenen şutların xG değeri sayılır; kalecinin yediği goller düşülür. Skor, takım ve ün sayılmaz, oyuncuya puan verilmez.',
    deed: { goal: () => 'GOL', assist: () => 'GOL PASI', save: () => 'KURTARIŞ', block: () => 'NET POZİSYON ENGELİ', key: () => 'ŞUT PASI', on: () => 'İSABETLİ ŞUT', beat: () => 'GEÇİLEN RAKİP', win: () => 'KAZANILAN TOP', pass: () => 'İSABETLİ PAS' },
    saves: (n, past) => `Kaleyi bulan ${n === 1 ? 'şutu' : 'şutları'} çıkardı, ${past ? `${past} gol yedi` : 'gol yemedi'}`, on: 'Gol olan ya da kalecinin çıkardığı', beat: 'Çalımla', wins: (won, cut) => tally([won, 'müdahale'], [cut, 'pas arası']), accuracy: (p) => `Pas isabeti ${p}`, total: (n) => `${n} şut, toplam`, chance: 'EN İYİ FIRSAT', from: (who) => `Şut: ${who}`,
  },
  en: {
    first: 'PLAYER OF THE MATCH', sofar: 'BEST SO FAR', next: 'ALSO STOOD OUT', role: { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' }, list: 'STANDOUTS', walk: 'player', none: 'Nobody has stood out yet.', why: 'It takes a goal, an assist, a save that mattered or a clear chance blocked.', heat: 'time on the ball', pass: 'pass that led to a shot',
    note: 'The choice counts goals, final passes and the xG of shots saved and blocked; goals conceded count against a keeper. Score, club and fame do not count, and nobody is given marks.',
    deed: { goal: (n) => (n === 1 ? 'GOAL' : 'GOALS'), assist: (n) => (n === 1 ? 'ASSIST' : 'ASSISTS'), save: (n) => (n === 1 ? 'SAVE' : 'SAVES'), block: (n) => (n === 1 ? 'CLEAR CHANCE BLOCKED' : 'CLEAR CHANCES BLOCKED'), key: (n) => (n === 1 ? 'PASS TO A SHOT' : 'PASSES TO A SHOT'), on: () => 'SHOTS ON TARGET', beat: (n) => (n === 1 ? 'RIVAL BEATEN' : 'RIVALS BEATEN'), win: (n) => (n === 1 ? 'BALL WON' : 'BALLS WON'), pass: () => 'PASSES COMPLETED' },
    saves: (n, past) => `${n === 1 ? 'A shot that was' : 'Shots that were'} going in, ${past ? `${past} conceded` : 'none conceded'}`, on: 'Scored or saved by the keeper', beat: 'With a trick', wins: (won, cut) => tally([won, won === 1 ? 'tackle' : 'tackles'], [cut, cut === 1 ? 'interception' : 'interceptions']), accuracy: (p) => `Pass accuracy ${p}`, total: (n) => `${n} shots, total`, chance: 'BEST CHANCE', from: (who) => `Shot: ${who}`,
  },
};

/** One moment that is shown as long as nobody has stood out. pass = the one that led to the shot, if it is about that */
interface Glimpse { kind: 'save' | 'key' | 'chance'; shot: Shot; pass?: Pass }

/** a sign below the map and what it means */
const legend = (what: SVGElement, text: string) => h('span', '', what, t('span', '', text));
const passSign = (text: string) => legend(sample(arrow({ x: -1.6, z: 0 }, { x: 1.6, z: 0 }, 0.4)), text);
/** one deed: a number or a minute, what it was, and the sums or names behind it */
const deed = (big: string, title: string, ...more: string[]) => h('li', '', t('b', 'an', big), h('div', '', t('b', 'an', title), ...more.map((s) => t('span', '', s))));

/** what his shots, or those he stopped, were worth. The sum is that of the numbers as they are written: whoever adds them up gets the same */
function worth(L: readonly Shot[], total: (n: number) => string): string {
  const V = L.map((s) => Math.round(s.xg * 100) / 100), sum = num(V.reduce((a, b) => a + b, 0), 2); return !V.length ? '' : `xG ${V.length === 1 ? sum : V.length > TERMS ? `${total(V.length)} ${sum}` : `${V.map((v) => num(v, 2)).join(' + ')} = ${sum}`}`;
}

export class StarPage implements Page {
  readonly parts: HTMLElement[]; readonly list: HTMLElement; private m: Scene; private T = SAY[lang()]; private men: Standout[]; private at = 0; private map = h('div', 'map'); private info = h('div', 'info');
  constructor(m: Scene) {
    const { T } = this; this.m = m; this.men = standouts(m.S.ps, m.book, m.field); this.list = listbox('list stars', T.list);
    this.parts = [h('div', 'main star', this.map, h('div', 'aside', this.info, h('div', 'lh', t('b', 'an', T.list), h('span', '', t('kbd', '', '↑'), t('kbd', '', '↓'), t('span', '', T.walk))), this.list)), t('p', 'note', T.note)];
  }
  walk(d: number) { const n = this.men.length; if (n) this.pick((this.at + d + n) % n); }
  across(d: number) { this.walk(d); }
  end(last: boolean) { this.pick(last ? this.men.length - 1 : 0); }
  sift() {}
  private pick(i: number) { if (i === this.at || !this.men[i]) return; this.at = i; this.draw(); }
  private name({ team, by }: Pick<Standout, 'team' | 'by'>) { return this.m.teams[team].players[by]; }

  // ------------------------------------------------------------------ what it looks like
  draw() {
    const { T, m } = this, { teams, colors, field } = m, q = this.men[this.at] as Standout | undefined; if (!q) { this.quiet(); return; }
    const dim = '#ffffff40'; this.show(q.team ? [dim, colors[1]] : [colors[0], dim], [heat(field.where(q.team, q.by), q.team, colors[q.team]), ...this.deeds(q)], [
      legend(scale(colors[q.team]), T.heat), ...q.deeds.flatMap((d) => (d.kind === 'goal' || d.kind === 'save' || d.kind === 'block' ? [legend(icon(d.kind, colors[d.kind === 'goal' ? q.team : 1 - q.team]), T.deed[d.kind](d.n))] : [])), ...(q.deeds.some((d) => d.passes.length) ? [passSign(T.pass)] : []),
    ]);
    const who = h('div', 'said', t('span', 'crown', this.at ? T.next : m.S.phase === 'full' ? T.first : T.sofar), t('b', 'an', this.name(q)), t('span', '', `${teams[q.team].name} · ${T.role[m.S.ps[q.team * 11 + q.by].role]}`)); who.style.setProperty('--c', colors[q.team]);
    this.info.replaceChildren(h('div', 'top', who), h('ul', 'deeds', ...q.deeds.map((d) => deed(d.kind === 'on' || d.kind === 'pass' ? `${d.n}/${d.of}` : String(d.n), T.deed[d.kind](d.n), ...this.why(d, q)))));
    const rows = this.men.map((s, i) => row(`ms-${i}`, i === this.at, `${teams[s.team].name}, ${this.name(s)}`, () => this.pick(i), t('b', '', this.name(s)), t('span', 'tm', teams[s.team].short), t('span', 'kind', `${s.deeds[0].n} ${T.deed[s.deeds[0].kind](s.deeds[0].n)}`)));
    this.list.replaceChildren(...rows); this.list.setAttribute('aria-activedescendant', `ms-${this.at}`); rows[this.at].scrollIntoView?.({ block: 'nearest' });
  }
  private show(names: [string, string], L: SVGElement[], signs: HTMLElement[]) { const { teams } = this.m, net = pitch([teams[0].name, teams[1].name], names, ...L); net.setAttribute('aria-hidden', 'true'); this.map.replaceChildren(net, h('div', 'legend', ...signs)); }
  /** Nobody has stood out yet. The page says so, and shows the best of what there was: that makes nobody a standout, and without a single shot the pitch stays empty */
  private quiet() {
    const { T } = this, { teams, colors } = this.m, L = this.glimpses(), shots = L.filter((g) => !g.pass), what = ({ kind }: Glimpse) => (kind === 'chance' ? T.chance : T.deed[kind](1)), man = (team: number, by: number) => teams[team].players[by];
    const way = ({ shot: s }: Glimpse) => { const a = place(s.team, s.x, s.z), b = place(s.team, s.to.x, s.to.z); return [svg('path', { d: `M${a.x.toFixed(2)} ${a.z.toFixed(2)}L${b.x.toFixed(2)} ${b.z.toFixed(2)}`, class: 'path' }), svg('circle', { cx: b.x.toFixed(2), cy: b.z.toFixed(2), r: 0.55, class: 'end' })]; };
    this.show(colors, [...shots.filter((g) => g.kind === 'save').flatMap(way), ...this.drawn(L.flatMap((g) => g.pass ?? []), shots.map((g) => g.shot))], [...shots.map((g) => legend(icon(sign(g.shot.end), '#c9d3e6'), what(g))), ...(L.length > shots.length ? [passSign(T.pass)] : [])]);
    const told = (g: Glimpse) => {
      const { team, by, foe } = g.shot, at = dated(g.shot, this.m.book.goals), xg = worth([g.shot], T.total), his = `${man(team, by)}, ${teams[team].name}`;
      return deed(`${stamp(at)}'`, what(g), ...(g.kind === 'save' ? [`${man(1 - team, foe)}, ${teams[1 - team].name}`, `${T.from(man(team, by))}, ${xg}`] : [g.pass ? `${man(team, g.pass.by)} → ${his}` : his, xg]));
    };
    this.info.replaceChildren(h('div', 'none', t('b', '', T.none), t('p', '', T.why)), ...(L.length ? [h('ul', 'deeds', ...L.map(told))] : [])); this.list.replaceChildren();
  }
  /** the save that has prevented most and the best passes to a shot. If there was neither, the best chance */
  private glimpses(): Glimpse[] {
    const { book, field } = this.m, best = (L: Glimpse[], n: number) => L.sort((a, b) => b.shot.xg - a.shot.xg).slice(0, n), saves = book.shots.filter((s) => s.end === 'save' && s.on);
    const L = [...best(saves.map((shot) => ({ kind: 'save', shot })), 1), ...best(field.made.map((pass) => ({ kind: 'key', shot: pass.shot!, pass })), SHOWN - 1)]; return L.length ? L : best(book.shots.map((shot) => ({ kind: 'chance', shot })), 1);
  }
  /** the sum behind a deed: when, who else was in it, and what the shots were worth */
  private why(d: Deed, q: Standout): string[] {
    const { T } = this, rest = d.at.length > TERMS ? ' …' : '', when = (who: (i: number) => string) => d.at.slice(0, TERMS).map((at, i) => `${stamp(at)}'${who(i)}`).join(', ') + rest, by = (team: number) => (i: number) => ` ${this.m.teams[team].players[d.shots[i].by]}`;
    switch (d.kind) {
      case 'goal': return [when(() => ''), worth(d.shots, T.total)].filter(Boolean); case 'assist': return [when(by(q.team))]; case 'key': return [when(by(q.team)), worth(d.shots, T.total)]; case 'block': return [when(by(1 - q.team)), worth(d.shots, T.total)];
      case 'save': return [T.saves(d.n, d.of), worth(d.shots, T.total)]; case 'on': return [T.on]; case 'beat': return [T.beat]; case 'win': return [T.wins(d.of, d.n - d.of)]; case 'pass': return [T.accuracy(share(d.n / d.of))];
    }
  }
  /** the same on the map: his passes that led to a shot, the shots he took part in with the signs of the shot map, each where it was struck */
  private deeds(q: Standout) { const L = q.deeds.filter((d) => d.kind !== 'on'); return this.drawn(L.flatMap((d) => d.passes), L.filter((d) => !d.passes.length).flatMap((d) => d.shots)); }
  private drawn(passes: Pass[], shots: Shot[]): SVGElement[] {
    const { colors } = this.m, ways = passes.flatMap((k) => { const a = place(k.team, k.x, k.z); return [arrow(a, place(k.team, k.tx, k.tz), 0.6), svg('circle', { cx: a.x.toFixed(2), cy: a.z.toFixed(2), r: 0.6, fill: GOOD })]; });
    const marks = shots.sort((a, b) => b.xg - a.xg).map((s) => { const p = place(s.team, s.x, s.z); return svg('g', { transform: `translate(${p.x.toFixed(2)} ${p.z.toFixed(2)})` }, mark(sign(s.end), size(s.xg), colors[s.team])); }); return [...ways, ...marks];
  }
}
