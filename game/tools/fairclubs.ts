// node --experimental-transform-types tools/fairclubs.ts - does it make any difference which clubs play? The same dice, formations, weather and buttons, only other clubs: it has to be the same match, bit by bit
// 1. the sources: the simulation never loads a club, and nobody who starts a match hands one in  2. rules and men of every pair, at every difficulty  3. whole matches: one of every kind is played and written down, then all the other clubs play it with the same buttons
// 4. the counter-test: another seed, another difficulty, a man who is a thousandth quicker and a side that is a thousandth better are found out  5. both sides have the same men in every step, whatever the difficulty, and where nobody has chosen one nothing else is different either. How many clubs there are does not matter here. The exit code is 1 when a limit is broken.
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { posix } from 'node:path';
import { Rng } from '../src/core/math.ts';
import type { Formation } from '../src/game/formation.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';
import { rules, type DrawRule, type Fixture, type Level } from '../src/match.ts';
import { deal } from '../src/net/pact.ts';
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) }); const { TEAMS } = await import('../src/player/kit.ts');

const DT = 1 / 60, N = TEAMS.length, HALF = 20, hyp = Math.hypot, T0 = Date.now(); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
/** every club once at home and once away */
const PAIRS = TEAMS.map((_, i) => [i, (i + 1) % N] as const), named = ([h, a]: readonly [number, number]) => `${TEAMS[h].short}-${TEAMS[a].short}`;
/** what the eleven of a side can do, man by man */
const men = (S: Sim, team: number) => S.ps.slice(team * 11, team * 11 + 11).map((p) => [p.speed, p.skill, p.power, p.left].join()).join(' ');

// ------------------------------------------------------------------
head('1. KAYNAK  simülasyon kulüpleri tanımaz');
{
  const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  /** whatever is loaded at run time, as in tools/wire.ts */
  const USES = /(?:^|;)\s*(?:import|export)(?!\s+type\b)[^'";]*?\bfrom\s*['"](\.[^'"]+)|\bimport\s*\(?\s*['"](\.[^'"]+)/gm, files = new Set<string>(), add = (file: string) => { if (files.has(file)) return; files.add(file); for (const [, from, bare] of read(file).matchAll(USES)) add(posix.join(posix.dirname(file), from ?? bare)); }; add('src/game/sim.ts');
  const CLUBS = /\/(identity|kit|wardrobe|match|cup|app)\.ts$/, known = [...files].filter((f) => CLUBS.test(f)); check('sim.ts ve yüklediği her dosya: kadro, forma ya da maç seçimi yok', !known.length && files.has('src/game/ability.ts') && files.size > 30, known.join(' ') || `${files.size} dosya`);
  /** what stands between the brackets */ const args = (src: string) => [...src.matchAll(/new Sim\(/g)].map((m) => { let n = 1, i = m.index + m[0].length; const from = i; for (; n && i < src.length; i++) n += src[i] === '(' ? 1 : src[i] === ')' ? -1 : 0; return src.slice(from, i - 1); });
  const made = (readdirSync(new URL('../src/', import.meta.url), { recursive: true }) as string[]).map((f) => 'src/' + f.replaceAll('\\', '/')).filter((f) => f.endsWith('.ts')).flatMap((f) => args(read(f)).map((a) => [f, a] as const)), told = made.filter(([, a]) => /squad|TEAMS|club|home|away/i.test(a)); check('maçı kuran kimse simülasyona kulüp vermez', made.length > 0 && !told.length, (told.length ? told : made).map(([f]) => f).join(' '));
}

// ------------------------------------------------------------------
head('2. KURALLAR  her eşleşmede aynı');
{
  const f = (o: Partial<Fixture>): Fixture => ({ cup: false, home: 0, away: 1, people: 'single', half: 110, sky: 0, time: 'night', draw: 'pens', level: 1, d: 0, ...o }), sides = new Set<string>(), say = (x: Fixture) => { const S = new Sim({ ...rules(x), seed: 1, human: true }), both = [men(S, 0), men(S, 1)]; for (const m of both) sides.add(m); return JSON.stringify([rules(x), both]); }; let unlike = 0, n = 0; const kinds = new Set<string>();
  for (const level of [0, 1, 2] as const) for (const people of ['single', 'versus', 'coop'] as const) for (const d of [-0.14, 0, 0.1]) { const o = { level, people, d }, want = say(f(o)); kinds.add(want); for (let home = 0; home < N; home++) for (let away = 0; away < N; away++) if (home !== away) { n++; if (say(f({ ...o, home, away })) !== want) unlike++; } }
  check('kurallar ve oyuncular kulübe bakmaz', !unlike && kinds.size > 1, `${N} kulüp, ${n} kurulum, ${kinds.size} çeşit`); check('hangi zorluk, tur ve mod olursa olsun iki takımın on biri de aynı', sides.size === 1, sides.size === 1 ? `${n} kurulum` : `${sides.size} ayrı on bir`);
  const sharp = [0, 1, 2].map((level) => rules(f({ level: level as Level })).difficulty); check('zorluk bilgisayarın kararlarında', sharp[0] < sharp[1] && sharp[1] < sharp[2], sharp.join(' '));
}

// ------------------------------------------------------------------ the match in numbers
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer); let sum = 0;
const word = (w: number) => { sum = Math.imul(sum ^ w, 0x01000193); sum ^= sum >>> 13; }, num = (x: number) => { F64[0] = x; word(U32[0]); word(U32[1]); }, text = (s: string) => { for (let i = 0; i < s.length; i++) word(s.charCodeAt(i)); word(-1); };
/** what everybody can see of it, the dice, the clock and the score: every step */
function glance(S: Sim): number {
  sum = 0x811c9dc5; const b = S.ball; for (const x of [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.curl, S.rng.s, S.time, S.phaseT, S.score[0], S.score[1], S.meter[0], S.meter[1]]) num(x); word(b.owner ? b.owner.id : -1);
  for (const p of S.ps) { num(p.x); num(p.z); num(p.vx); num(p.vz); num(p.face); num(p.t); text(p.state); } for (const e of S.events) text(e.e); return sum >>> 0;
}
/** everything that can be reached from it, as in tools/lockstep.ts: every now and then and at the end */
function whole(S: Sim): number {
  sum = 0x811c9dc5; const met = new Map<object, number>(), read = (x: unknown) => {
    if (typeof x === 'number') { num(x); return; } if (typeof x !== 'object' || x === null) { text(typeof x === 'function' ? 'f' : String(x)); return; }
    const id = met.get(x); if (id !== undefined) { word(~id); return; } met.set(x, met.size);
    if (x instanceof Map) for (const [k, v] of x) { read(k); read(v); } else if (x instanceof Set || Array.isArray(x) || x instanceof Float64Array) for (const v of x as Iterable<unknown>) read(v); else for (const v of Object.values(x)) read(v);
  }; read(S); return sum >>> 0;
}

// ------------------------------------------------------------------ somebody at the keyboard
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** To the ball, with it towards the goal, and every now and then a button. He looks at the match, so he plays only the first one of a kind: whoever comes after him gets what he has pressed */
class Hand {
  private I = newInput(); private seat: number; private R: Rng; private n = 0; private key: BtnName | null = null; private left = 0; private rest = 20;
  constructor(seat: number, seed: number) { this.seat = seat; this.R = new Rng(seed * 10 + seat); }
  press(S: Sim): Input {
    const { I, R } = this, n = this.n++, p = S.people.all[this.seat].man, b = S.ball, gx = S.goalX(p.team) - p.x, dx = b.x - p.x, dz = b.z - p.z, far = hyp(dx, dz), mine = b.owner === p, theirs = !!b.owner && b.owner.team !== p.team;
    if (n % 6 === 0) { const [ax, az] = mine ? [gx, Math.abs(gx) < 26 ? -p.z * 0.6 : Math.sign(p.z || 1) * 9] : far > 0.4 ? [dx, dz] : [0, 0], l = hyp(ax, az) || 1; I.mx = ax / l; I.mz = az / l; I.sprint = Math.sin(n / 70) > 0; }
    if (S.phase === 'play') {
      if (!this.key && --this.rest < 0) { if (mine) { if (R.chance(0.08)) this.key = hyp(gx, p.z) < 24 ? 'shoot' : R.pick<BtnName>(['pass', 'pass', 'through', 'lob', 'change']); } else if (R.chance(0.08)) this.key = theirs ? (far < 3 ? R.pick<BtnName>(['tackle', 'tackle', 'slide']) : 'change') : R.pick<BtnName>(['pass', 'shoot', 'dummy']); if (this.key) this.left = R.int(4, 32); }
      for (const k of BTNS) hold(I, k, k === this.key && this.left > 0); if (this.key && --this.left < 0) { this.key = null; this.rest = R.int(6, 20); }
    } else { this.key = null; const s = S.set, on = s?.taker === p && s.ready && n % 50 > 25 && n % 50 < 42; for (const k of BTNS) hold(I, k, !!on && k === (s!.kind === 'penalty' ? 'shoot' : 'pass')); }
    return structuredClone(I);
  }
}

// ------------------------------------------------------------------ the matches
interface Kind { name: string; /** net = two at two computers, cpu = nobody plays */ who: 'single' | 'versus' | 'coop' | 'net' | 'cpu'; seed: number; lines: [Formation, Formation]; sky: 0 | 1 | 2; draw?: DrawRule; level?: Level; /** a round of the cup, and what it adds to the difficulty */ cup?: number }
const KINDS: Kind[] = [
  { name: 'tek kişi, kolay, açık hava', who: 'single', seed: 11, lines: ['4-4-2', '4-4-2'], sky: 0, level: 0 }, { name: 'tek kişi, orta, yağmur', who: 'single', seed: 12, lines: ['4-3-3', '3-5-2'], sky: 1 }, { name: 'tek kişi, zor, kar', who: 'single', seed: 13, lines: ['3-5-2', '4-4-2'], sky: 2, level: 2 },
  { name: 'kupa maçı, uzatmalı', who: 'single', seed: 14, lines: ['4-4-2', '4-3-3'], sky: 0, draw: 'extra', cup: 0.1 }, { name: 'karşılıklı iki kişi', who: 'versus', seed: 15, lines: ['4-4-2', '4-3-3'], sky: 0, draw: 'pens' }, { name: 'aynı takımda iki kişi, yağmur', who: 'coop', seed: 16, lines: ['4-3-3', '4-4-2'], sky: 1 },
  { name: 'internette iki kişi, yağmur', who: 'net', seed: 17, lines: ['3-5-2', '4-4-2'], sky: 1, draw: 'pens' }, { name: 'bilgisayar bilgisayara', who: 'cpu', seed: 18, lines: ['4-4-2', '4-4-2'], sky: 0, draw: 'pens' }, { name: 'bilgisayar bilgisayara, yağmur', who: 'cpu', seed: 19, lines: ['3-5-2', '4-3-3'], sky: 1 },
  { name: 'aynı takımda iki kişi, zor', who: 'coop', seed: 20, lines: ['4-4-2', '4-3-3'], sky: 0, level: 2 },
];
/** the match as the game makes it: app.ts, and pact.ts for the one over the net */
function kick(c: Kind, home: number, away: number): Sim {
  const { who, seed, lines, sky, draw = 'draw', level = 1, cup } = c; if (who === 'net') return deal({ id: 1, seed, delay: 3, home, away, lines, half: HALF, sky, time: 'night', draw });
  const f: Fixture = { cup: cup !== undefined, home, away, people: who === 'cpu' ? 'single' : who, half: HALF, sky, time: 'night', draw, level, d: cup ?? 0 }, S = new Sim({ ...rules(f), seed, human: who !== 'cpu', formations: lines }); S.wet = sky === 1 ? 1 : 0; S.setPhase('kickoff'); return S;
}
/** in every half the ball lies once in front of a goal, by the clock of the match: short matches have goals as well */
const gift = () => { let half = 0; return (S: Sim) => { if (S.phase !== 'play' || S.so || S.time < 5 || half === S.period) return; half = S.period; const s = half % 2 ? 1 : -1; Object.assign(S.ball, { owner: null, target: null, x: s * 47, y: 0.5, z: 2.5, vx: s * 24, vy: 1, vz: 0 }); }; };
interface Tape { S: Sim; keys: Input[][]; /** every step, and every half second all of it */ steps: number[]; full: number[]; heard: Record<string, number>; /** steps in which the two sides did not have the same */ uneven: number }
/** `keys` = what was pressed in another match, null = he plays it himself; `tap` lays hands on it before the first step */
function play(c: Kind, [home, away]: readonly [number, number], keys: Input[][] | null = null, tap?: (S: Sim) => void): Tape {
  const S = kick(c, home, away), T: Tape = { S, keys: keys ?? [], steps: [], full: [], heard: {}, uneven: 0 }, hands = c.who === 'cpu' ? [] : S.people.all.map((_, i) => new Hand(i, c.seed)), give = gift(), even = c.who === 'cpu' || c.who === 'versus' || c.who === 'net'; S.events.length = 0; tap?.(S);
  for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); else if (S.phase === 'half' && S.phaseT > 0.6) S.nextHalf(); give(S); if (!keys) T.keys.push(hands.map((h) => h.press(S)));
    S.step(DT, T.keys[i] ?? []); T.steps.push(glance(S)); if (i % 30 === 0) T.full.push(whole(S)); for (const e of S.events.splice(0)) T.heard[e.e] = (T.heard[e.e] ?? 0) + 1;
    if (S.sty(0) !== S.sty(1) || S.ps.some((p, k) => { const q = S.ps[(k + 11) % 22]; return p.speed !== q.speed || p.skill !== q.skill || p.power !== q.power || p.left !== q.left || (even && S.legs(p) !== S.legs(q)); }) || (even && (S.rival(0) || S.rival(1) || S.cpu(0) !== S.cpu(1)))) T.uneven++;
  } T.full.push(whole(S)); return T;
}
/** the first step in which they are not the same match, '' = they are */
const parts = (a: Tape, b: Tape): string => { const n = Math.max(a.steps.length, b.steps.length); for (let i = 0; i < n; i++) if (a.steps[i] !== b.steps[i]) return `adım ${i + 1}`; const k = a.full.findIndex((x, i) => x !== b.full[i]); return k >= 0 || a.full.length !== b.full.length ? `iç durum adım ${Math.min(k * 30 + 1, n)}` : a.S.score.join() !== b.S.score.join() || JSON.stringify(a.S.stats) !== JSON.stringify(b.S.stats) ? 'skor' : ''; };

head(`3. AYNI MAÇ  aynı tohum, diziliş, hava ve tuşlar, ${N} kulübün her biri bir kez evde bir kez dışarıda`);
const first = KINDS.map((c) => play(c, PAIRS[0]));
{
  const heard: Record<string, number> = {}; let steps = 0; for (const [i, c] of KINDS.entries()) {
    const ref = first[i], wrong = PAIRS.map((pair) => [pair, parts(ref, play(c, pair, ref.keys))] as const).filter(([, at]) => at); steps += ref.steps.length * N; for (const [k, n] of Object.entries(ref.heard)) heard[k] = (heard[k] ?? 0) + n;
    check(`${c.name}: fizik ve skor adım adım aynı`, !wrong.length && ref.S.phase === 'full', wrong.map(([pair, at]) => `${named(pair)} ${at}`).join(', ') || `${ref.steps.length} adım, ${ref.S.score.join('-')}${ref.S.so ? ` pen ${ref.S.so.kicks.map((k) => k.filter(Boolean).length).join('-')}` : ''}`);
  }
  const need = ['kick', 'touch', 'tackle', 'save', 'goal', 'set'], none = need.filter((k) => !heard[k]); check('maçlar boş geçmedi: pas, müdahale, kurtarış, gol ve duran top görüldü', !none.length, none.join(' ') || `${steps} adım; ${need.map((k) => `${k} ${heard[k]}`).join(', ')}`);
}

// ------------------------------------------------------------------
head('4. SAĞLAMA  gerçek bir fark hemen görülür');
for (const i of [KINDS.findIndex((c) => c.who === 'single' && c.sky === 1), KINDS.findIndex((c) => c.who === 'cpu')]) {
  const c = KINDS[i], ref = first[i], say = (name: string, t: Tape) => { const at = t.steps.findIndex((x, k) => x !== ref.steps[k]); check(`${c.name}, ${name}: başka maç`, at >= 0, at < 0 ? 'fark yakalanmadı' : `adım ${at + 1}`); };
  say('başka tohum', play({ ...c, seed: c.seed + 100 }, PAIRS[0], ref.keys)); if (c.who === 'single') say('başka zorluk', play({ ...c, level: 2 }, PAIRS[0], ref.keys)); say('konuk takımda binde bir daha hızlı biri', play(c, PAIRS[0], ref.keys, (S) => { S.ps[17].speed *= 1.001; })); say('binde bir daha becerikli konuk takım', play(c, PAIRS[0], ref.keys, (S) => { for (const p of S.ps) if (p.team) p.skill *= 1.001; }));
}

// ------------------------------------------------------------------
head('5. İKİ TARAF  kişi karşısındaki bilgisayarın zorluğundan başka fark yok');
check('her adımda iki taraf aynı futbolu oynar ve oyuncuları birebir aynı; karşılıklı, internette ve bilgisayar bilgisayara zorluk da kimsede yok', first.every((t) => !t.uneven), KINDS.filter((_, i) => first[i].uneven).map((c) => c.name).join(', ') || `${first.reduce((n, t) => n + t.steps.length, 0)} adım`);
check('zorluk ne olursa olsun hız, beceri, güç ve ayak bütün maçlarda ve iki tarafta aynı', new Set(first.flatMap((t) => [men(t.S, 0), men(t.S, 1)])).size === 1, `${first.length} maç`);

console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'}  (${((Date.now() - T0) / 1000).toFixed(0)} s)`); process.exitCode = bad ? 1 : 0;
