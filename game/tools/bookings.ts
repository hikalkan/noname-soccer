// node tools/bookings.ts [matches per row] - the cards in the table of a match: only what the referee has held up is counted
// 1. one scene for every way a card can go: yellow, straight red, second yellow, kept back by an advantage and shown later or never, two at one whistle, a keeper who has to stay on
// 2. whole matches played by people who go for the legs: the counters are what has been shown, after every single step, and nobody on the pitch ever looks at them
// 3. the row of the fouls at half-time and at the end, in both languages, and whether the small cards can be read
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { setLang } from '../src/core/lang.ts';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Rules } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Ev, type Pl } from '../src/game/types.ts';
import { words } from '../src/ui/match-words.ts';

const MATCHES = +(process.argv[2] ?? 8), DT = 1 / 60, hyp = Math.hypot;
let broken = 0; const check = (what: string, ok: boolean, value = '') => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(74)} ${value}`); };

/** yellow and red cards of both sides */
type Book = [[number, number], [number, number]];
const same = (a: Book, b: Book) => a.join() === b.join(), say = (b: Book) => b.map(([y, r]) => `${y} sarı ${r} kırmızı`).join(' / ');
/** what the counters say, and what has really been held up */
const counted = ({ stats: { cards, reds } }: Sim): Book => [[cards[0] - reds[0], reds[0]], [cards[1] - reds[1], reds[1]]];
const note = (b: Book, events: readonly Ev[]) => { for (const e of events) if (e.e === 'card') b[e.p.team][e.card - 1]++; return b; }, none = (): Book => [[0, 0], [0, 0]], shown = (s: Sim) => note(none(), s.events);

// ------------------------------------------------------------------ 1. scenes. The events of a match are kept here, so that what was shown can be read at the end
/** the challenge in all these scenes is a slide from behind that comes too late. How fast he is decides: a yellow card, one that is enough for somebody who has seen yellow, a straight red */
const HARD = 9.9, HARDER = 11.2, BRUTAL = 17, [A, A2, AM, B, B2, BM, BK] = [7, 5, 9, 18, 16, 20, 11];
const stage = (seed: number) => { const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); live(s); return s; };
/** the ball is in play again, everybody stands aside */
function live(s: Sim) { s.phase = 'play'; s.set = null; s.rules.adv = null; for (const p of s.ps) if (!p.off) { s.resetPl(p); p.x = (p.team ? 1 : -1) * 30 * s.dir[0]; p.z = 14 + (p.idx % 11); } }
/** `by` brings down `on` in midfield, who has long passed the ball. on: a team-mate of his has it and the referee lets them play, or the other side has it and he whistles */
function foul(s: Sim, by: number, on: number, speed: number, advantage = false) {
  const p = s.ps[by], q = s.ps[on], keeps = s.ps[advantage ? (q.team ? BM : AM) : p.team ? BM : AM]; if (s.phase !== 'play') live(s); s.putBall(0, 6); Object.assign(s.ball, { owner: keeps, last: keeps, lastTeam: keeps.team }); Object.assign(keeps, { x: 0, z: 6.5 }); Object.assign(q, { x: 0, z: 0 }); Object.assign(p, { x: 0.6, z: 0 });
  s.rules.contact(p, q, { ball: false, speed, behind: true, late: true, slide: true });
}
/** plays on until this phase has come. False if it never does */
const until = (s: Sim, phase: Sim['phase'], seconds = 9) => { for (let t = 0; t < seconds && s.phase !== phase; t += DT) s.step(DT, newInput()); return s.phase === phase; };
const out = (s: Sim) => { Object.assign(s.ball, { owner: null, target: null, x: 0, z: F.HZ + 1, vx: 0, vz: 3 }); return until(s, 'dead', 1); };
const scores = (s: Sim, team: Side) => { const d = s.dir[team]; Object.assign(s.ball, { owner: null, target: null, last: s.ps[team ? BM : AM], lastTeam: team, x: d * (F.HX - 1), y: 1, z: 0, vx: d * 24, vy: 0, vz: 0 }); return until(s, 'goal', 1); };
const resumes = (s: Sim, conceded: Side) => { s.afterGoal(conceded); live(s); };
/** the referee does not see a foul the same way every time: the first match in which he decides what the scene is about */
function scene(what: string, play: (s: Sim) => boolean, want: Book, also: (s: Sim) => boolean = () => true) {
  for (let seed = 1; seed < 300; seed++) { const s = stage(seed); if (!play(s)) continue; const n = counted(s); check(what, same(n, want) && same(shown(s), want) && also(s), say(n)); return; } check(what, false, 'sahne kurulamadı');
}
const last = (s: Sim) => s.events.findLast((e) => e.e === 'card'), waits = (s: Sim, c: 1 | 2, n = 1) => s.phase === 'play' && !!s.rules.adv && s.rules.cards.length === n && s.rules.cards[n - 1].c === c;

console.log('1. Kartın her yolu (biz / rakip)');
scene('kartsız faul sayılmaz', (s) => { s.rules.contact(s.ps[B], s.ps[A], { ball: false, speed: 5, behind: false, late: true, slide: false }); return s.stats.fouls[1] === 1; }, none());
scene('sarı kart, rakibe', (s) => { foul(s, B, A, HARD); return s.phase === 'dead'; }, [[0, 0], [1, 0]]);
scene('sarı kart, bize', (s) => { foul(s, A, B, HARD); return s.phase === 'dead'; }, [[1, 0], [0, 0]]);
scene('doğrudan kırmızı sarı sayılmaz', (s) => { foul(s, B, A, BRUTAL); return s.phase === 'dead'; }, [[0, 0], [0, 1]], (s) => s.ps[B].off);
scene('ikinci sarı: ilki sarı, ikincisi tek bir kırmızı olay', (s) => { foul(s, B, A, HARD); foul(s, B, A, HARDER); const e = last(s); return e?.e === 'card' && e.second; }, [[0, 0], [1, 1]], (s) => s.stats.cards[1] === 2 && s.ps[B].off);
scene('sarı görmüş oyuncuya doğrudan kırmızı', (s) => { foul(s, B, A, HARD); foul(s, B, A, BRUTAL); return true; }, [[0, 0], [1, 1]], (s) => { const e = last(s); return e?.e === 'card' && !e.second; });
scene('avantaj sürerken kart daha gösterilmemiştir', (s) => { foul(s, B, A, HARD, true); return waits(s, 1); }, none());
scene('avantajdan sonra top durunca gösterilir ve sayılır', (s) => { foul(s, B, A, HARD, true); return waits(s, 1) && out(s); }, [[0, 0], [1, 0]], (s) => !s.rules.cards.length);
scene('avantajda ikinci sarı, top durunca kırmızı', (s) => { foul(s, B, A, HARD); foul(s, B, A, HARDER, true); return waits(s, 2) && out(s); }, [[0, 0], [1, 1]]);
scene('devre biterse gösterilmeyen kart hiç sayılmaz', (s) => { foul(s, B, A, HARD, true); if (!waits(s, 1)) return false; s.time = s.len + 60; if (!until(s, 'half') || last(s)) return false; s.nextHalf(); live(s); return out(s); }, none(), (s) => s.ps[B].yellow === 1);
scene('golden sonra bekleyen sarı ilk duruşta gösterilir', (s) => { foul(s, B, A, HARD, true); if (!waits(s, 1) || !scores(s, 0) || last(s)) return false; resumes(s, 1); return out(s); }, [[0, 0], [1, 0]]);
scene('golle düşen ikinci sarı kırmızı sayılmaz', (s) => { foul(s, B, A, HARD); foul(s, B, A, HARDER, true); if (!waits(s, 2) || !scores(s, 0)) return false; resumes(s, 1); return out(s); }, [[0, 0], [1, 0]], (s) => !s.ps[B].off);
scene('bir düdükte iki takıma birer kart', (s) => { foul(s, B, A, HARD, true); if (!waits(s, 1)) return false; foul(s, A2, B2, HARD); return s.phase === 'dead'; }, [[1, 0], [1, 0]]);
scene('bir düdükte aynı takımdan iki kişi', (s) => { foul(s, B, A, HARD, true); if (!waits(s, 1)) return false; foul(s, B2, A2, BRUTAL); return s.phase === 'dead'; }, [[0, 0], [1, 1]]);
scene('bir düdükte aynı adama önce sarı, sonra ikinci sarı', (s) => { foul(s, B, A, HARD, true); if (!waits(s, 1)) return false; foul(s, B, A2, HARDER); const e = last(s); return s.phase === 'dead' && e?.e === 'card' && e.second; }, [[0, 0], [1, 1]]);
/** on yellow he brings down another one and the referee lets them play: the red is his. The advantage is over, the ball has not been dead yet and he goes on playing */
const going = (s: Sim) => { foul(s, B, A, HARD); foul(s, B, A, HARDER, true); if (!waits(s, 2)) return false; for (let t = 0; t < 4 && s.rules.adv; t += DT) s.step(DT, newInput()); return s.phase === 'play' && !s.rules.adv && s.rules.cards.length === 1 && !s.ps[B].off; };
/** this foul was worth a yellow card, or a straight red, by itself */ const worth = (s: Sim, c: 1 | 2) => s.shown === 2 && (s.foul!.sev > 1.3 ? 2 : 1) === c, times = (s: Sim, id: number) => s.events.filter((e) => e.e === 'card' && e.p.id === id && e.card === 2).length;
scene('kırmızısı beklerken bir sarılık faul daha: tek ihraç, tek kart', (s) => { if (!going(s)) return false; foul(s, B, A2, HARDER); return s.phase === 'dead' && worth(s, 1); }, [[0, 0], [1, 1]], (s) => times(s, B) === 1 && s.ps[B].off && !s.rules.cards.length);
scene('kırmızısı beklerken doğrudan kırmızılık faul: tek ihraç, tek kart', (s) => { if (!going(s)) return false; foul(s, B, A2, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 0], [1, 1]], (s) => times(s, B) === 1 && s.ps[B].off);
scene('kırmızısı beklerken faulde yine avantaj: top durunca tek kırmızı', (s) => { if (!going(s)) return false; foul(s, B, A2, HARDER, true); return s.phase === 'play' && !!s.rules.adv && worth(s, 1) && out(s); }, [[0, 0], [1, 1]], (s) => times(s, B) === 1 && s.ps[B].off);
scene('bir düdükte aynı takımdan iki ihraç: ikisi de sayılır', (s) => { if (!going(s)) return false; foul(s, B2, A2, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 0], [1, 2]], (s) => times(s, B) === 1 && times(s, B2) === 1 && s.ps[B].off && s.ps[B2].off);
scene('bekleyen kırmızısı golle düşen, yeni sarıda yine atılır', (s) => { if (!going(s)) return false; foul(s, B, A2, HARDER, true); if (s.phase !== 'play' || !worth(s, 1) || !scores(s, 0) || s.rules.cards.length) return false; resumes(s, 1); foul(s, B, A, HARDER); return s.phase === 'dead' && worth(s, 1); }, [[0, 0], [1, 1]], (s) => times(s, B) === 1 && s.ps[B].off);
/** a side that has only this many left, those of the scenes among them */ const left = (s: Sim, n: number, team: Side = 1) => { for (const id of [1, 2, 3, 4].slice(0, 11 - n)) s.ps[team * 11 + id].off = true; }, stay = (s: Sim, n: number, team: Side = 1) => s.mates(team).length === n;
scene('yedi kişi kalan takımdan kimse atılmaz, kırmızılık da olsa sarıdır', (s) => { left(s, 7); foul(s, B, A, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 0], [1, 0]], (s) => stay(s, 7) && !s.ps[B].off);
scene('sekiz kişiyken biri beklerken ikinci ihraç: ilki atılır, yedi kişi kalır', (s) => { left(s, 8); if (!going(s)) return false; foul(s, B2, A2, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 0], [2, 1]], (s) => stay(s, 7) && s.ps[B].off && !s.ps[B2].off);
scene('dokuz kişiyken bir düdükte iki ihraç: ikisi de atılır, yedi kişi kalır', (s) => { left(s, 9); if (!going(s)) return false; foul(s, B2, A2, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 0], [1, 2]], (s) => stay(s, 7) && s.ps[B].off && s.ps[B2].off);
scene('iki takım da sekiz kişiyken bir düdükte birer ihraç: ikisi de atılır', (s) => { left(s, 8, 0); left(s, 8); if (!going(s)) return false; foul(s, A2, B2, BRUTAL); return s.phase === 'dead' && worth(s, 2); }, [[0, 1], [1, 1]], (s) => stay(s, 7, 0) && stay(s, 7) && s.ps[B].off && s.ps[A2].off);
scene('sekiz kişiyken bekleyen iki ikinci sarı da golle düşer', (s) => { left(s, 8); foul(s, B2, A2, HARD); if (!going(s)) return false; foul(s, B2, A2, HARDER, true); if (!waits(s, 2, 2) || !scores(s, 0)) return false; resumes(s, 1); return out(s); }, [[0, 0], [2, 0]], (s) => stay(s, 8));
scene('oyunda kalan kaleciye çıkan, kırmızılık da olsa sarıdır', (s) => { foul(s, BK, A, HARD); foul(s, BK, A, BRUTAL); return true; }, [[0, 0], [2, 0]], (s) => !s.ps[BK].off);

// ------------------------------------------------------------------ 2. whole matches
/** somebody who goes for the legs: at whoever has the ball, from any side, and he passes only when he has it himself */
function rough(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, o = b.owner && b.owner.team !== team ? b.owner : null, own = b.owner === p, set = s.set?.taker === p, x = own || set ? s.dir[team] * 8 : (o ? o.x + o.vx * 0.25 : b.x) - p.x, z = own || set ? -p.z * 0.3 : (o ? o.z + o.vz * 0.25 : b.z) - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
    if (!key && --wait < 0) { if (set || (own && R.chance(0.03))) { key = 'pass'; left = R.int(5, 18); } else if (o && hyp(o.x - p.x, o.z - p.z) < 2.6 && R.chance(0.12)) { key = 'slide'; left = 4; } if (key) wait = left + 20; }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
/** a whole match. `start` = what the counters begin with, `yellow` = the cards everybody has seen before it. again = cards for somebody who had been sent off. trail = where everybody has been, in one number, with every throw of the dice in it */
function match(seed: number, seats: readonly Side[], start = 0, yellow = 0) {
  const s = new Sim({ half: 110, difficulty: 0.76, seed, human: true, seats }, [0.8, 0.82]), H = [rough(seed + 1), rough(seed + 2)], book = none(), gone = new Set<Pl>(); let trail = 0, off = 0, again = 0; s.stats.cards = [start, start]; s.stats.reds = [start, start]; for (const p of s.ps) p.yellow = yellow; s.setPhase('kickoff');
  for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
    s.step(DT, s.people.all.map((c, i) => H[i](s, c.man, c.team))); note(book, s.events); for (const e of s.events) if (e.e === 'card') { if (gone.has(e.p)) again++; if (e.card === 2) gone.add(e.p); } s.events.length = 0; for (const p of s.ps) trail = (trail * 1.0000001 + p.x * 3.1 + p.z * p.id) % 1e6; trail += s.ball.x + s.ball.y;
    if (s.stats.cards.some((n, i) => n - start !== book[i][0] + book[i][1]) || s.stats.reds.some((n, i) => n - start !== book[i][1])) off++; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  } return { book, off, again, end: `${trail} ${s.score} ${s.stats.fouls} ${s.rng.next()}` };
}
console.log(`\n2. Bacağa giren oyuncularla maçlar (${MATCHES}'er)`);
{
  let given = 0; const P = Rules.prototype as unknown as { book(p: Pl, c: 1 | 2): void }, book = P.book; P.book = function (p, c) { given++; book.call(this, p, c); };
  for (const [name, seats] of [['tek kişi', [0]], ['karşılıklı', [0, 1]]] as [string, Side[]][]) {
    given = 0; const L = Array.from({ length: MATCHES }, (_, i) => match(61000 + i, seats)), sum = L.reduce<Book>((b, m) => [[b[0][0] + m.book[0][0], b[0][1] + m.book[0][1]], [b[1][0] + m.book[1][0], b[1][1] + m.book[1][1]]], none()), all = sum.flat().reduce((a, n) => a + n, 0);
    check(`${name}: sayaç her adımda gösterilen kartlarla aynı`, all > MATCHES / 2 && L.every((m) => !m.off), `${say(sum)}, verilip gösterilmeyen ${given - all}`); if (seats.length > 1) check(`${name}: iki takıma da kart çıkar, kırmızı da`, sum.every(([y, r]) => y + r > 0) && sum[0][1] + sum[1][1] > 0);
    const again = L.reduce((n, m) => n + m.again, 0); check(`${name}: atılan oyuncuya bir kart daha çıkmaz`, !again, `${again} fazla kart`);
  }
  P.book = book; check('sayaca kimse bakmaz: başka sayıyla başlayan maç adım adım aynı', [0, 1, 2].every((i) => { const [a, b] = [0, 50].map((start) => match(61000 + i, [0, 1], start)); return a.end === b.end && same(a.book, b.book) && !b.off; }));
}
{ // everybody is on yellow from the start: the first match in which somebody whose red card waits earns another one before the ball is dead
  // It is rare: a red card waits in open play about once a match, for a few seconds, and the forty matches this began with can pass without it. So up to eighty in a row, from the same first one; none at all is still an error
  const FIRST = 61008, LIMIT = 80; let more = 0, seed = FIRST, m = { off: 0, again: 0 }; const P = Rules.prototype as unknown as { book(this: Rules, p: Pl, c: 1 | 2): void }, book = P.book; P.book = function (p, c) { if (this.cards.some((k) => k.p === p && k.c === 2)) more++; book.call(this, p, c); };
  for (; seed < FIRST + LIMIT; seed++) { m = match(seed, [0, 1], 0, 1); if (more || m.again || m.off) break; } P.book = book; check('herkes sarıyla başlarsa: kırmızısı bekleyen bir kart daha hak eder, bir kez atılır', more > 0 && !m.again && !m.off, `maç ${seed}, ${more} kez, ${m.again} fazla kart`);
}

// ------------------------------------------------------------------ 3. the table, on a page made of cardboard as in tools/languages.ts
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
class El {
  cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; innerHTML = ''; private found = new Map<string, El>();
  get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  querySelector(s: string): El { if (!this.found.has(s)) this.found.set(s, new El()); return this.found.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { return e; } focus() {}
}
Object.assign(globalThis, { document: { createElement: () => new El() }, location: { search: '' }, localStorage: { getItem: () => null, setItem() {} } });
const { Hud } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts');

console.log('\n3. Faul satırı');
{
  const hud = new Hud(new El() as unknown as HTMLElement), pn = (hud as unknown as { pn: El }).pn, s = stage(1); Object.assign(s.stats, { fouls: [12, 5], shots: [9, 4] });
  /** the table with these cards: all of it, and the row of the fouls */
  const table = (b: Book) => { s.stats.cards = b.map(([y, r]) => y + r); s.stats.reds = b.map(([, r]) => r); hud.panel(words().full, s, TEAMS[0], TEAMS[1], [], []); const all = /<table>.*<\/table>/s.exec(pn.innerHTML)![0]; return { all, row: all.split('<tr>').find((r) => r.includes(`<td>${words().stats.fouls}</td>`))! }; };
  /** what is seen, and what is read out: each card by its name */ const seen = (row: string) => row.replace(/<span class="cd (yellow|red)"[^>]*>(\d+)<\/span>/g, (_, k: string, n: string) => `[${k === 'red' ? 'K' : 'S'}${n}]`).replace(/<\/?t[dr]>/g, ' ').replace(/ +/g, ' ').trim(), named = (row: string) => [...row.matchAll(/role="img" aria-label="([^"]*)" title="([^"]*)"/g)].map(([, a, t]) => (a === t ? a : '?')).join(', ');
  for (const [l, name, label] of [['tr', 'Faul', '2 sarı kart, 1 kırmızı kart, 1 sarı kart, 3 kırmızı kart'], ['en', 'Fouls', '2 yellow cards, 1 red card, 1 yellow card, 3 red cards']] as const) {
    setLang(l); const bare = table(none()), full = table([[2, 1], [1, 3]]); check(`${l}: kart yoksa satır eskisi gibi`, bare.row === `<td>12</td><td>${name}</td><td>5</td></tr>` && !bare.all.includes('cd'), seen(bare.row));
    check(`${l}: sarı sonra kırmızı, faul sayısı kenarda`, seen(full.row) === `12[S2][K1] ${name} [S1][K3]5`, seen(full.row)); check(`${l}: okunan adlar, tekil ve çoğul`, named(full.row) === label, named(full.row)); check(`${l}: ek satır yok, kartlar dışında tablo aynı`, full.all.split('<tr>').length === 9 && full.all.replace(/<span class="cd.*?<\/span>/g, '') === bare.all);
    const some = seen(table([[0, 1], [0, 0]]).row); check(`${l}: yalnız olan kart görünür`, some === `12[K1] ${name} 5`, some);
  }
  const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8'), light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, colours = (k: string) => new RegExp(`\\.pn \\.cd\\.${k}\\{background:(#\\w{6});color:(#\\w{3,6})\\}`).exec(css)!.slice(1).map((c) => (c.length === 4 ? c.replace(/\w/g, '$&$&') : c));
  const [yellow, red] = ['yellow', 'red'].map(colours), text = [yellow, red].map(([bg, ink]) => contrast(bg, ink)), card = [yellow, red].map(([bg]) => contrast(bg, '#121826')), apart = contrast(yellow[0], red[0]);
  check('sayı kartın, kart panelin üstünde okunur; renk görmeyene de ikisi ayrı', Math.min(...text) >= 4.5 && Math.min(...card) >= 3 && apart >= 3, `sayı ${text.map((x) => x.toFixed(1)).join(' / ')}, kart ${card.map((x) => x.toFixed(1)).join(' / ')}, sarı-kırmızı ${apart.toFixed(1)}`);
}
console.log(broken ? `\n${broken} HATA` : '\nhepsi geçti'); if (broken) process.exitCode = 1;
