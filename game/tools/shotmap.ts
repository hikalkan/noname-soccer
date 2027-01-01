// node tools/shotmap.ts [difficulty] [matches] [rival] [first seed, 1300] - what becomes of shots, by distance and by kind (a scripted player against the computer)
// The same arguments always give the same matches: the match has its seed, and bot.js has dice of its own in every match. `iz` stands for every step of all of them: two versions with the same `iz` have played the same football.
// Every shot of the match book (ledger.ts) is one shot here and ends once, whatever happens to the ball: gol = it went in, also off the post, the keeper or a man in its way; tuttu, çeldi = the keeper; blok = somebody else of the other side
// stops it or takes it; direk, dışarı; başka = it comes to nothing among his own, or the whistle goes. A second strike is a shot of its own. Straight from a dead ball it is `penaltı`, `frikik` or `korner`, however it was struck. No shoot-outs.
// The exit code is 1 when the numbers cannot be trusted: events read wrongly, another count than the match has, no final whistle, or another match from the same seed.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { Ledger, type End, type Shot } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Input, type Pl } from '../src/game/types.ts';

const [D, N, RIVAL, SEED] = [0.76, 8, 1, 1300].map((usual, i) => +(process.argv[i + 2] ?? usual)), SIDES = ['ben', 'cpu'], /** steps after which a match that is still on never ends */ LIMIT = 60 * 900;
if (!Number.isFinite(D) || !Number.isInteger(N) || N < 1 || !STYLES[RIVAL] || !Number.isInteger(SEED)) throw Error(`kullanım: node tools/shotmap.ts [zorluk] [maç, en az 1] [rakip 0-${STYLES.length - 1}] [ilk tohum]`);

// ------------------------------------------------------------------ the scripted player
const G: any = globalThis, BOT = new Function('Math', readFileSync(new URL('./bot.js', import.meta.url), 'utf8')); G.window = G;
/** bot.js for this match. Its Math is the real one but for `random`, which is its own: nobody else's dice are touched */
function player(S: Sim, seed: number): (I: Input) => void {
  const dice = new Rng(seed * 7 + 1); G.__game = { S, ctl: {} }; G.__plan = {}; BOT(Object.create(Math, { random: { value: () => dice.next() } })); return G.__game.ctl.bot;
}

// ------------------------------------------------------------------ shots
const FATES = ['gol', 'tuttu', 'çeldi', 'blok', 'direk', 'dışarı', 'başka'] as const; type Fate = (typeof FATES)[number];
const ENDS: Record<End, Fate> = { goal: 'gol', save: 'çeldi', block: 'blok', post: 'direk', off: 'dışarı', lost: 'başka', void: 'başka' };
/** end = the last one the book has given it, held = with that the ball was in a keeper's hands, goal = it has set off a goal */
interface Struck { shot: Shot; kind: string; end: End; held: boolean; goal: boolean }
const fate = ({ shot, held, goal }: Struck): Fate => { const keeper = shot.end === 'save' || (shot.end === 'block' && shot.foe === 0) /* it was not going in, he has dealt with it all the same */; return goal ? 'gol' : keeper ? (held ? 'tuttu' : 'çeldi') : ENDS[shot.end]; };
const kindOf = ({ look: { how } }: Shot, e: Extract<Ev, { e: 'kick' }>, fine: boolean) =>
  how === 'pen' ? 'penaltı' : how === 'free' ? 'frikik' : how === 'corner' ? 'korner' : e.hot ? 'fırtına' : how === 'placed' ? 'plase' : e.kind !== 'shot' ? e.kind : fine ? 'tam vuruş' : how === 'first' ? 'gelişine' : 'şut';

/** Reads a match after each of its steps. How a shot ends is up to the book, which knows nothing of a keeper who lands on the grass or a ball that bounces. Here it gets its kind, and the goals it has set off */
class Watch {
  readonly shots: Struck[] = []; /** goals of each side that no shot has set off */ readonly bare = [0, 0];
  private book = new Ledger(); /** the shot whose ball nobody has had or struck since */ private fly: Struck | null = null; /** the last one it has only come off since then */ private off: Pl | null = null;
  step(S: Sim) {
    const { book, shots } = this, b = S.ball; let fine = false; book.step(S);
    for (const e of S.events) {
      if (e.e === 'perfect') fine = true;      // told in the same step, just before the kick
      if (e.e === 'touch') this.off = e.p;
      if (e.e === 'kick') { const shot = book.shots.at(shots.length); this.off = null; this.fly = shot ? { shot, kind: kindOf(shot, e, fine), end: 'lost', held: false, goal: false } : null; if (this.fly) shots.push(this.fly); }
      if (e.e === 'goal') { // the book gives it to the man who shot. An own goal, or one for a team-mate it came off, is the end of that shot as well while its ball was still on its way
        const by = book.goals.at(-1)?.shot, set = shots.find((q) => q.shot === by) ?? (this.fly?.shot.team === e.team && (e.own || e.by === this.off) ? this.fly : null); if (set) set.goal = true; else this.bare[e.team]++;
      }
    }
    const q = this.fly; if (q && q.end !== q.shot.end) { q.end = q.shot.end; q.held = b.owner?.idx === 0; } if (b.owner || S.phase !== 'play') this.fly = null;
  }
}

// ------------------------------------------------------------------ the reading itself, on events written by hand
/** What happens after each other (|) or in one and the same step, and how the shots in it end. iniş = the keeper lands on the grass, yer = the ball does, arkadaş = it comes off a team-mate, kendi = an own goal */
const STAGED: [string, string][] = [
  ['şut | iniş | aut', 'dışarı'], ['şut | yer | iniş | gol', 'gol'], ['şut | tuttu | iniş', 'tuttu'], ['şut tuttu', 'tuttu'], ['şut | çeldi | iniş | aut', 'çeldi'], ['şut | blok | iniş | aut', 'blok'],
  ['şut | direk | iniş | aut', 'direk'], ['şut | direk gol', 'gol'], ['şut | çeldi direk | aut', 'çeldi'], ['şut | çeldi | gol', 'gol'], ['şut | blok | gol', 'gol'], ['şut | blok | kendi', 'gol'], ['şut | arkadaş | gol', 'gol'],
  ['şut | çeldi | ikinci | gol', 'çeldi, gol'], ['şut | tuttu | arkadaş | gol', 'tuttu, şutsuz gol'], ['arkadaş | gol', 'şutsuz gol'],
];
function staged(steps: string): string {
  const S = new Sim({ half: 110, difficulty: 0.76, seed: 1, human: false }), watch = new Watch(), b = S.ball, me = S.ps[9], mate = S.ps[10], foe = S.ps[14], gk = S.gk(1); S.phase = 'play'; S.set = null; S.events = []; watch.step(S);
  const shoot = (p: Pl): Ev => { b.owner = null; b.last = p; b.shot = { by: p, t: 0, on: false, fine: false, dist: 20, pen: false }; S.lastShot = { by: p, t: 0 }; return { e: 'kick', kind: 'shot', p, power: 0.7, hot: false }; };
  const turned = (p: Pl, e: Ev): Ev => { b.last = p; b.shot = null; return e; }, save = (caught: boolean): Ev => { S.stats.on[0]++; if (caught) b.owner = gk; return turned(gk, { e: 'save', gk, caught, hot: false, by: me, kind: 'mid' }); };
  const goal = (by: Pl): Ev => { S.phase = 'goal'; return { e: 'goal', team: 0, by, own: by.team === 1, hot: false, dist: 20, how: 'shot', pen: false }; };
  const acts: Record<string, () => Ev> = {
    şut: () => shoot(me), ikinci: () => shoot(mate), tuttu: () => save(true), çeldi: () => save(false), iniş: () => ({ e: 'land', p: gk, v: 3 }), yer: () => ({ e: 'bounce', v: 3 }), direk: () => ({ e: 'post', hot: false }),
    blok: () => turned(foe, { e: 'block', p: foe, by: me, v: 20, hot: false }), arkadaş: () => turned(mate, { e: 'touch', p: mate, v: 20 }), aut: () => { S.phase = 'dead'; return { e: 'miss', by: me, close: false, pen: false }; },
    gol: () => goal(b.shot?.by ?? (b.last!.team ? S.lastShot!.by : b.last!)), kendi: () => goal(foe),
  };
  for (const step of steps.split(' | ')) { S.events = step.split(' ').map((a) => acts[a]()); watch.step(S); }
  return [...watch.shots.map(fate), ...Array<string>(watch.bare[0]).fill('şutsuz gol')].join(', ');
}

// ------------------------------------------------------------------ matches
/** wrong = why it cannot be trusted */
interface Game { seed: number; iz: number; score: number[]; shots: Struck[]; bare: number[]; wrong: string[] }
function play(seed: number): Game {
  const S = new Sim({ half: 110, difficulty: D, seed, human: true, style: STYLES[RIVAL] }, [0.8, 0.82 + (D - 0.62) * 0.2]), I = newInput(), bot = player(S, seed), watch = new Watch(), wrong: string[] = []; let iz = 2166136261; S.setPhase('kickoff');
  for (let i = 0; i < LIMIT && S.phase !== 'full' && !S.so; i++) {
    bot(I); S.step(1 / 60, I); for (const k of BTNS) I[k].pressed = I[k].released = false; watch.step(S);
    let all = S.ball.x + S.ball.y + S.ball.z; for (const p of S.ps) all += p.x + p.z + p.face; iz = Math.imul(iz ^ Math.round(all * 1e6), 16777619) >>> 0;
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); S.events.length = 0;
  }
  if (S.phase !== 'full' && !S.so) wrong.push('maç bitmedi');
  for (const t of [0, 1]) {
    const his = watch.shots.filter((q) => q.shot.team === t), same = (what: string, here: number, match: number) => { if (here !== match) wrong.push(`${SIDES[t]} ${what} ${here}, maçın kendi sayısı ${match}`); };
    same('şut', his.length, S.stats.shots[t]); same('isabet', his.filter((q) => q.shot.on).length, S.stats.on[t]); same('gol', his.filter((q) => fate(q) === 'gol').length + watch.bare[t], S.score[t]);
  }
  return { seed, iz, score: [...S.score], shots: watch.shots, bare: watch.bare, wrong };
}

// ------------------------------------------------------------------ results
const games = Array.from({ length: N }, (_, m) => play(SEED + m)), rows: Record<string, Struck[]> = {}, far = (d: number) => (d < 11 ? ' 0-11 m' : d < 18 ? '11-18 m' : d < 25 ? '18-25 m' : '25+ m');
for (const q of games.flatMap((g) => g.shots)) for (const r of [far(q.shot.look.dist), `tür: ${q.kind}`, 'toplam']) (rows[`${SIDES[q.shot.team]} ${r}`] ??= []).push(q);
const names = Object.keys(rows).sort(), count = (r: string, f: Fate) => rows[r].filter((q) => fate(q) === f).length, head = FATES.map((f) => f.padStart(7));
console.log(`zorluk ${D} rakip ${RIVAL}`.padEnd(22), 'maçta'.padStart(6), ...head); for (const r of names) console.log(r.padEnd(22), (rows[r].length / N).toFixed(1).padStart(6), ...FATES.map((f) => `${((100 * count(r, f)) / rows[r].length).toFixed(0)}%`.padStart(7)));
console.log(`\n${`ham sayılar, ${N} maç`.padEnd(22)}`, 'şut'.padStart(6), ...head, 'isabet'.padStart(7)); for (const r of names) console.log(r.padEnd(22), String(rows[r].length).padStart(6), ...FATES.map((f) => String(count(r, f)).padStart(7)), String(rows[r].filter((q) => q.shot.on).length).padStart(7));
const both = (f: (g: Game) => number[]) => [0, 1].map((t) => games.reduce((a, g) => a + f(g)[t], 0)).join('-'), iz = games.reduce((a, g) => Math.imul(a ^ g.iz, 16777619) >>> 0, 7).toString(16).padStart(8, '0');
console.log(`\ngoller ben-cpu ${both((g) => g.score)}, bunların şutsuz olanı ${both((g) => g.bare)}   tohum ${SEED}-${SEED + N - 1}   iz ${iz}`);

const bad = STAGED.flatMap(([steps, want]) => { const got = staged(steps); return got === want ? [] : [`${steps}: "${got}" okundu, "${want}" olmalı`]; }); bad.push(...games.flatMap((g) => g.wrong.map((w) => `tohum ${g.seed}: ${w}`)));
if (JSON.stringify(play(SEED)) !== JSON.stringify(games[0])) bad.push(`tohum ${SEED}: ikinci kez oynanınca başka maç oldu`);      // once more, after all the others
for (const w of bad) console.log(`HATA ${w}`); console.log(bad.length ? 'ÖLÇÜM GÜVENİLİR DEĞİL' : `✓ ${STAGED.length} olay sırası doğru okundu, ${N} maçın şut, isabet ve golleri maçın kendi sayılarıyla aynı, aynı tohum aynı maç`); if (bad.length) process.exitCode = 1;
