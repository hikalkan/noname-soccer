// node tools/retake.ts - SAHAYA DÖN: işaretli bir pozisyonun içinden oynamak. Gerçek maçlar oynanır, oyunun kendi kaydedicisiyle kaydedilir, dosyadan okunur ve gerçek Sim ile gerçek klavyeden oynanır.
// Başlangıç karesi, yerler ve yönler, hazırlık, basılı tuşlar, tekrar, bozuk kayıtlar, tahtanın altındaki şerit. Aynı sayılar hep aynı sonucu verir
import { createHash } from 'node:crypto';
import { Controls } from '../src/core/input.ts';
import { Rng, wrapPi } from '../src/core/math.ts';
import { FORMATIONS } from '../src/formations.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import type { Side } from '../src/game/people.ts';
import { Rules, type Contact } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { Desk } from '../src/marks/desk.ts';
import { Film, type Head } from '../src/marks/film.ts';
import { pack, unpack } from '../src/marks/format.ts';
import { Recorder, type Extra } from '../src/marks/recorder.ts';
import type { Shelf } from '../src/marks/shelf.ts';
import { texts } from '../src/marks/words.ts';
import type { Kit, Team } from '../src/player/kit.ts';
import { Friendly } from '../src/training/drills.ts';
import { ground, having, man, mine, Moments, type Take } from '../src/training/moment.ts';
import { Retake, type Tell } from '../src/training/retake.ts';
import { LOOP } from '../src/training/session.ts';
import { seeds } from './samples.ts';

const DT = 1 / 60, CAP = 1200, T0 = Date.now(); const dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const pct = (n: number, of: number) => `${n}/${of}`, mean = (L: number[]) => L.reduce((a, b) => a + b, 0) / (L.length || 1), worst = (L: number[], q = 0.95) => [...L].sort((a, b) => a - b)[Math.floor((L.length - 1) * q)] ?? 0;

// ------------------------------------------------------------------ real matches and what F8 keeps of them
const kit = (shirt: string): Kit => ({ shirt, shirt2: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#ffffff', sockBand: '#ffffff', number: '#ffffff', pattern: 'claw' }), team = (name: string, shirt: string): Team => ({ name, short: name.slice(0, 3), city: '', cheer: '', kit: kit(shirt), alt: kit('#f6f3ee'), gk: kit('#17c37b'), players: Array.from({ length: 11 }, (_, i) => `${name[0]}${i + 1}`), skin: [], motto: '', boots: [] });
const NAMES = ['KUZEY', 'GÜNEY', 'DOĞU'], EXTRA: Extra = { teams: [team('GÜNEY', '#c5081c'), team('DOĞU', '#0f7a4c')], nums: [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10], mode: 'quick', together: 'single', sky: 1, time: 'evening', scene: 'live' };
/** somebody who plays through the buttons and nothing else, as in tools/marks.ts */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, p: Pl) {
    const { I, R } = this, b = s.ball, d = s.dir[p.team], gx = s.goalX(p.team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; }; let x = own || set ? gx - d * 5 - p.x : b.x - p.x, z = own || set ? -p.z * 0.5 : b.z - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l; I.sprint = R.chance(0.7); this.wait--;
    if (!this.key && this.wait < 0) { if (set && s.phase !== 'play') press(s.pk || dg < 28 ? 'shoot' : 'pass', R.int(6, 32)); else if (own && dg < 26) press('shoot', R.int(14, 36)); else if (own && R.chance(0.05)) press(R.pick(['pass', 'through', 'lob', 'change']), R.int(4, 24)); else if (!own && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'slide', 'change']), R.int(3, 30)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) { const q = I[k], on = this.key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; } return I;
  }
}
interface Kind { name: string; seats: Side[]; half: number; seed: number; forms: [Formation, Formation]; extra?: boolean }
const KINDS: Kind[] = [{ name: 'tek kişi', seats: [0], half: 60, seed: 901, forms: ['4-3-3', '3-5-2'] }, { name: 'karşılıklı', seats: [0, 1], half: 45, seed: 301, forms: ['4-4-2', '4-3-3'] }, { name: 'aynı takım', seats: [0, 0], half: 45, seed: 505, forms: ['3-5-2', '4-4-2'] }, { name: 'uzatmalı', seats: [0, 1], half: 25, seed: 1301, forms: ['4-4-2', '4-4-2'], extra: true }];
/** a whole match, stepped as app.ts does it, marked whenever twenty more seconds have gone by. Each film comes back out of its file */
async function films(k: Kind) {
  const S = new Sim({ half: k.half, difficulty: 0.76, seed: k.seed, human: true, extra: !!k.extra, style: STYLES[k.seed % 5], seats: k.seats, formations: k.forms }, [0.8, 0.82]), H = [1, 2].map((n) => new Hand(k.seed * 7 + n)), none = [newInput(), newInput()], rec = new Recorder(), L: Film[] = []; S.setPhase('kickoff');
  for (let n = 1; n < 60 * 600 && S.phase !== 'full'; n++) { const live = S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff', I = S.people.all.map((c, i) => (live ? H[i].step(S, c.man) : none[i])), given = I.length > 1 ? I : I[0]; S.step(DT, given); rec.step(S, given); if (!(n % CAP)) L.push(rec.take(S, 200, { ...EXTRA, together: k.name })!); S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
  return Promise.all(L.map(async (f) => unpack(await pack(f))));
}
const print = (f: Film) => createHash('sha256').update(JSON.stringify(f.head)).update(new Uint8Array(f.data.buffer, f.data.byteOffset, f.data.byteLength)).digest('hex');
const SIDES: Side[] = [0, 1], ALL: { k: Kind; f: Film; M: Moments; was: string }[] = []; for (const k of KINDS) for (const seed of seeds(k.seed)) { // one that goes to extra time needs a level score: another one is played as long as there is none
  const L = await films({ ...k, seed }); if (k.extra && !L.some((f) => f.v(f.head.rows - 1, 'period') === 4)) continue; for (const f of L) ALL.push({ k, f, M: new Moments(f), was: print(f) }); break;
}

// ------------------------------------------------------------------ keyboard and pitch
type Hear = (e: unknown) => void;
const on: Record<string, Hear> = {}; Object.assign(globalThis, { addEventListener: (t: string, f: Hear) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
/** a storage that counts whoever wants something of it */
let asked = 0; Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem: () => { asked++; }, removeItem: () => { asked++; } }, configurable: true });
const way = (x: number, z: number) => { const l = Math.hypot(x, z) || 1; return [x / l < -0.38 ? 'ArrowLeft' : x / l > 0.38 ? 'ArrowRight' : '', z / l < -0.38 ? 'ArrowUp' : z / l > 0.38 ? 'ArrowDown' : ''].filter(Boolean); };
/** a keyboard of its own: `step` gets what these keys, and no others, mean while they are down */
class Fingers {
  private C = new Controls(); private keys = { ...on }; private held = new Set<string>();
  hold(keys: string[], step: (I: Input) => void) {
    const tell = (t: string, code: string) => this.keys[t]({ code, repeat: false, preventDefault() {} }); for (const k of this.held) if (!keys.includes(k)) { tell('keyup', k); this.held.delete(k); } for (const k of keys) if (!this.held.has(k)) { tell('keydown', k); this.held.add(k); }
    step(this.C.poll(DT)); this.C.used();
  }
}
/** the moment as app.ts brings it onto the pitch */
class Play {
  S: Sim; r: Retake; told: Tell[] = []; heard: Ev[] = []; private hand = new Fingers();
  constructor(t: Take, seed = 1) { const { config } = ground(t, NAMES); this.S = new Sim({ half: 90, seed, human: true, ...config }); this.r = new Retake(this.S, t); this.r.hear = (n) => this.told.push(n); this.step(); }
  step(keys: string[] = []) { const S = this.S; S.events.length = 0; this.hand.hold(keys, (I) => this.r.step(DT, I)); this.heard.push(...S.events); }
  run(sec: number, keys: string[] | (() => string[]) = [], till: () => unknown = () => false) { for (let i = 0; i < Math.round(sec * 60); i++) { this.step(typeof keys === 'function' ? keys() : keys); if (till()) return true; } return false; }
  /** Enter, and the first step of it */
  go(keys: string[] = []) { this.r.press(); this.step(keys); return this; }
  /** how often this man has kicked */
  kicks(p: Pl) { return this.heard.filter((e) => e.e === 'kick' && e.p === p).length; }
  /** everything there is to see of the place, and what an attempt could leave behind */
  get look() { const { S } = this, b = S.ball; return JSON.stringify([S.phase, S.set, S.dir, S.period, S.time, S.score, S.meter, S.ctrl.id, b.x, b.y, b.z, b.vx, b.vy, b.vz, b.owner?.id, b.last?.id, b.target?.id, b.shot, S.ps.map((p) => [p.id, p.x, p.z, p.vx, p.vz, p.face, p.off, p.leave, p.state, p.cool, p.daze, p.yellow, p.kick, p.save])]); }
}
/** A break in a match with its own referee, played on the keyboard: the ball is with the man in front, the keeper has come out too far, and whoever runs after them slides into the other one. Only the places are arranged, the rest is up to the match.
 *  `foul` = who fouled whom when the advantage was given, `waits` = the card that has not been shown when the ball is in, `shown` = and the first one held up once it is dead again. F8 on the goal, and the film comes back out of its file; `keys` = what was held in each of its steps */
async function escape(seed: number, dir: 1 | -1, z: number) {
  const S = new Sim({ half: 600, difficulty: 0.76, seed, human: true }, [0.8, 0.82]), rec = new Recorder(), hand = new Fingers(), keys: string[][] = [], [by, on, mate] = [S.ps[3], S.ps[21], S.ps[20]], run = [...way(-dir, 0), 'KeyE'], put = (p: Pl, far: number, side: number, v = 0) => { Object.assign(p, { x: -dir * (F.HX - far), z: side, vx: -dir * v, face: (-dir * Math.PI) / 2 }); };
  S.dir = [dir, -dir]; S.phase = 'play'; S.set = null; S.time = 60; for (const p of S.ps) put(p, 50 + p.idx, p.idx * 5 - 27); put(S.ps[11], 2 * F.HX - 1, 0); put(S.ps[0], 13, -Math.sign(z) * 11); put(by, 22.4, z, 6.96 /* a slide out of this run is worth a yellow card, hardly ever none and hardly ever a red one */); put(on, 20.2, z, 5.5); put(mate, 8, z, 5.5); S.putBall(mate.x - dir * 0.5, z); S.gain(mate, true); S.people.give(S.me, by); S.events.length = 0;
  let foul = '', whistle = false; while (S.phase === 'play' && keys.length < 60 * 8) { const n = keys.length, k = n < 5 ? run : n < 12 ? [...run, 'KeyA'] : []; keys.push(k); S.events.length = 0; hand.hold(k, (I) => { S.step(DT, I); rec.step(S, I); }); const a = S.rules.adv; if (a && S.who(a.by)) foul ||= `${a.by.id}>${a.on.id}`; whistle ||= S.events.some((e) => e.e === 'card' || e.e === 'advback'); }
  const goal = S.phase === 'goal' && S.lastGoal === 1 && S.score.join() === '0,1', waits = S.rules.cards.map((c) => `${c.p.id}:${c.c}`).join(), film = await unpack(await pack(rec.take(S, 0, EXTRA)!)), H = new Hand(seed), none = newInput(); let shown = '';
  for (let n = 0; n < 60 * 120 && !shown && goal; n++) { S.events.length = 0; S.step(DT, S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff' ? H.step(S, S.ctrl) : none); if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); for (const e of S.events) if (e.e === 'card') shown ||= `${e.p.id}:${e.card}`; }
  return { film, keys, foul, whistle, goal, waits, shown };
}
/** frames all over a film, each of them as somebody would ask for it, and what comes of it */
const spread = (M: Moments, f: Film, gap: number) => [...new Set(Array.from({ length: Math.ceil(f.head.rows / gap) }, (_, i) => M.near(i * gap)))].filter((r) => r >= 0);
const TAKES: Take[] = ALL.flatMap(({ f, M }) => spread(M, f, 150).flatMap((row) => SIDES.map((side) => ({ film: f, row, side }))));

// ------------------------------------------------------------------ which frame
head('1. BAŞLANGIÇ KARESİ');
{
  const rows = ALL.reduce((n, { f }) => n + f.head.rows, 0), why: Record<string, number> = {}; let wrong = '', far = 0, open = 0; const phases = new Set<string>(), periods = new Set<number>();
  for (const { f, M } of ALL) for (let r = 0; r < f.head.rows; r++) {
    const w = M.at(r); why[w || 'uygun'] = (why[w || 'uygun'] ?? 0) + 1; const ph = f.word(r, 'phase'), o = f.v(r, 'owner'); phases.add(ph); if (w === 'data') wrong ||= `gerçek karede sayı hatası ${r}`; if (w) continue; open++; periods.add(f.v(r, 'period')); if (ph !== 'play' || f.word(r, 'set') || f.v(r, 'shot') >= 0 || o === 0 || o === 11) wrong ||= `kare ${r}: ${ph}`; if (o >= 0 && f.word(r, `p${o}.state`) !== 'move') wrong ||= `kare ${r}: toptaki ${f.word(r, `p${o}.state`)}`;
  }
  check('uygun kare hep canlı oyunda: duran top, yoldaki şut, kalecideki top, süren hareket değil', !wrong && open > rows * 0.2, wrong || `${ALL.length} kayıt, ${rows} kare: ${Object.entries(why).map(([k, n]) => `${k} ${n}`).join(', ')}`); check('maçın bütün evreleri kayıtlarda var, dört devreden de başlanır', ['play', 'setpiece', 'dead', 'goal'].every((p) => phases.has(p)) && [1, 2, 3, 4].every((p) => periods.has(p)), [...phases].join(' '));
  let off = ''; for (const { f, M } of ALL) for (let r = 0; r < f.head.rows; r += 7) { const s = M.near(r), good = Array.from({ length: f.head.rows }, (_, i) => i).filter((i) => !M.at(i)), cost = (i: number) => (i > r ? 2 * (i - r) : r - i); if (!good.length ? s !== -1 : M.at(s) !== '' || cost(s) !== Math.min(...good.map(cost))) off ||= `${r} → ${s}`; if (!M.at(r) && s !== r) off ||= `uygun kare ${r} yerinde kalmadı`; far = Math.max(far, s < 0 ? 0 : Math.abs(s - r)); }
  check('en yakın kare gerçekten en yakını, uygun kare kendisidir, ileriye gitmek iki kat sayılır', !off, off || `en uzağı ${(far / 60).toFixed(1)} sn`); const calls = ALL.flatMap(({ f, M }) => f.head.events.filter(([r, e]) => ['goal', 'foul', 'card', 'offside'].includes(e) && r + 20 < f.head.rows).map(([r, e]) => ({ e, on: f.word(r + 20, 'phase') === 'play' /* the referee lets them play on */, w: M.at(r + 20), s: M.near(r + 20) }))), stopped = calls.filter((c) => !c.on); check('gol, faul, kart ve ofsayt düdüğünden sonra oyun durmuştur, yine de gidecek kare bulunur', stopped.some((c) => c.e === 'goal') && stopped.some((c) => c.e === 'foul') && calls.every((c) => c.s >= 0 && (c.on ? c.e !== 'goal' : c.w === 'dead')), `${stopped.length} düdük, ${calls.length - stopped.length} avantaj`);
  const t = performance.now(); for (const { f } of ALL) new Moments(f); const ms = (performance.now() - t) / ALL.length; check('kaydı açarken beklenmez', ms < 60, `kayıt başına ${ms.toFixed(1)} ms`);
}
const shots = (L: { f: Film; M: Moments }[]) => L.flatMap(({ f, M }) => M.shots.map((row) => { const kick = f.head.events.find(([r, e, q]) => r > row && e === 'kick' && ['shot', 'header', 'volley', 'bicycle', 'chip'].includes(String(q.kind)))!; return { f, M, row, kick: kick[0], side: (Number(kick[2].p) < 11 ? 0 : 1) as Side, by: Number(kick[2].p) }; })), SHOTS = shots(ALL);
{
  const lead = SHOTS.map((s) => (s.kick - s.row) / 60), usual = lead.filter((t) => Math.abs(t - 0.6) < 0.02).length; check('şuttan önce: vuruştan hemen önceki uygun kare, çoğu tam 0,6 sn', SHOTS.length > 10 && lead.every((t) => t > 0 && t <= 1.61) && usual > SHOTS.length * 0.5, `${SHOTS.length} şut, ${usual} tanesi 0,6 sn, ${Math.min(...lead).toFixed(2)}..${Math.max(...lead).toFixed(2)} sn`);
  const { M } = ALL.find((a) => a.M.shots.length > 1)!, L = M.shots; check('S her basışta bir önceki şuta gider, ilkinden sona döner', M.before(1e9) === L.at(-1) && M.before(L[1]) === L[0] && M.before(L[0]) === L.at(-1), L.join(' '));
}

// ------------------------------------------------------------------ on the pitch as in the film
head('2. SAHA KAYITTAKİ GİBİ');
{
  const wrong = new Map<string, number>(), say = (ok: boolean, what: string) => { if (!ok) wrong.set(what, (wrong.get(what) ?? 0) + 1); }; let att = 0, def = 0, loose = 0; const forms = new Set<string>();
  for (const [n, t] of TAKES.entries()) {
    const { film: f, row, side } = t, P = new Play(t, n + 1), { S } = P, v = (c: string) => f.v(row, c), of = (i: number) => (i < 0 ? undefined : mine(i, side)), k = ALL.find((a) => a.f === f)!.k; forms.add(S.cfg.formations!.join(' '));
    for (let i = 0; i < 22; i++) { const p = S.ps[mine(i, side)], out = v(`p${i}.out`) > 0; say(!!p.off === out, 'kim sahada'); if (!out) { say(p.x === v(`p${i}.x`) && p.z === v(`p${i}.z`), 'yer'); say(Math.abs(wrapPi(p.face - v(`p${i}.face`))) < 1e-6, 'yön'); } say((p.team === 0) === (i < 11 === (side === 0)), 'takım'); say(p.role === f.head.clubs[i < 11 ? 0 : 1].men[i % 11].role, 'mevki'); }
    say(S.dir[0] === v('dir') * (side ? -1 : 1) && S.dir[1] === -S.dir[0], 'hücum yönü'); say(S.ball.owner?.id === of(v('owner')) && S.ball.last?.id === of(v('last')), 'taşıyıcı'); say(Math.hypot(S.ball.x - v('bx'), S.ball.z - v('bz')) < 1e-6 && Math.abs(S.ball.y - v('by')) < 0.02, 'top'); say(S.ctrl.team === 0 && S.ctrl.idx > 0 && !S.ctrl.off && S.ctrl.id === mine(man(t), side), 'atanan adam'); say(v('owner') % 11 < 1 || Math.floor(v('owner') / 11) !== side || S.ball.owner === S.ctrl, 'top bizdeyse taşıyan benim');
    say(S.score[0] === v(`score${side}`) && S.score[1] === v(`score${side ? 0 : 1}`), 'skor'); say(S.period === v('period') && Math.abs(S.minute - Math.min(v('minute'), [45, 90, 105, 120][v('period') - 1] - 2.5 /* never so late that the match would end */)) < 1e-3, 'dakika'); say(S.cfg.formations!.join() === (side ? [k.forms[1], k.forms[0]] : k.forms).join(), 'diziliş'); say(P.r.waiting && S.phase === 'play', 'bekleyiş'); if (v('owner') < 0) loose++; else if (having(f, row) === side) att++; else def++;
  }
  check('yer, yön, takım, hücum yönü, taşıyıcı, skor, dakika ve diziliş iki taraf için de aynı', !wrong.size, wrong.size ? [...wrong].map(([k, n]) => `${k} ${n}`).join(', ') : `${TAKES.length} sahne: top bizde ${att}, rakipte ${def}, boşta ${loose}`); check('hücum, savunma ve boş top, sayılan bütün dizilişlerle', att > 20 && def > 20 && loose > 20 && forms.size >= 5, [...forms].join(', '));
  // the first steps nobody has decided anything yet: whoever ran runs on, and a ball in the air flies the way it did
  const run: number[] = [], ball: number[] = [], still: number[] = []; let soon = 0, n = 0; for (const [i, t] of TAKES.entries()) { const { film: f, row, side } = t, at = row + 15; if (at >= f.head.rows || Array.from({ length: 15 }, (_, d) => f.word(row + d, 'phase')).some((p) => p !== 'play')) continue; n++; const P = new Play(t, i + 1).go(); P.run(14 / 60); if (P.r.end) { soon++; continue; } for (let k = 0; k < 22; k++) if (!f.v(at, `p${k}.out`)) { const p = P.S.ps[mine(k, side)], x = f.v(at, `p${k}.x`), z = f.v(at, `p${k}.z`); run.push(Math.hypot(p.x - x, p.z - z)); still.push(Math.hypot(x - f.v(row, `p${k}.x`), z - f.v(row, `p${k}.z`))); } if ([row, at].every((r) => f.v(r, 'owner') < 0) && !f.head.events.some(([r, e]) => e === 'kick' && r > row && r <= at) && P.S.ball.owner === null) ball.push(Math.hypot(P.S.ball.x - f.v(at, 'bx'), P.S.ball.z - f.v(at, 'bz'), P.S.ball.y - f.v(at, 'by'))); }
  check('başlayınca herkes kayıttaki hızıyla sürer', mean(run) < mean(still) * 0.35 && worst(run) < 1, `0,25 sn sonra adam başına sapma ort. ${mean(run).toFixed(2)} m, %95 ${worst(run).toFixed(2)} m; kayıtta alınan yol ${mean(still).toFixed(2)} m`); check('boştaki top kayıttaki yoldan gider', ball.length > 10 && worst(ball) < 1, `${ball.length} top, sapma ort. ${mean(ball).toFixed(2)} m, %95 ${worst(ball).toFixed(2)} m`); check('başlar başlamaz biten sahne yok denecek kadar az', soon <= n * 0.03, pct(soon, n));
}

// ------------------------------------------------------------------ the person
head('3. HAZIRLIK VE TUŞLAR');
const MINE = TAKES.filter(({ film: f, row, side }) => f.v(row, 'owner') >= 0 && having(f, row) === side), ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
{
  let moved = 0; for (const [i, t] of TAKES.entries()) { const P = new Play(t, i + 1), was = P.look, tick = P.S.tick; P.run(1.5, ['KeyD', 'KeyS', 'KeyE', ARROWS[i % 4]]); if (P.look !== was || P.S.tick !== tick || P.told.map((n) => n.e).join() !== 'place,ready') moved++; } check('Enter gelene kadar hiçbir tuş kimseyi ve topu kımıldatmaz, hazır olduğu bir kez söylenir', !moved, `${TAKES.length} sahne, 1,5 sn`);
  const tries = MINE.slice(0, 60), KEYS: [string, string][] = [['KeyD', 'şut'], ['KeyS', 'pas'], ['KeyA', 'orta'], ['KeyW', 'ara pası']], L = KEYS.map(([k, what]) => {
    let before = 0, after = 0, second = 0; for (const [i, t] of tries.entries()) {
      const A = new Play(t, i + 1), a = A.S.ctrl; A.run(0.3, [k]); A.go([k]); A.run(0.35, [k]); A.run(0.5); before += +!!A.kicks(a);
      const B = new Play(t, i + 1), b = B.S.ctrl; B.run(0.3); B.go(); B.run(0.2, [k]); B.run(0.5); after += +!!B.kicks(b);
      const C = new Play(t, i + 1), c = C.S.ctrl; C.run(0.3, [k]); C.go([k]); C.step(); C.step(); C.run(0.2, [k]); C.run(0.5); second += +!!C.kicks(c);
    } return { what, before, after, second };
  }); check('başlarken basılı tutulan tuş hiç vurdurmaz', L.every((l) => !l.before), L.map((l) => `${l.what} ${l.before}/${tries.length}`).join(', ')); check('başladıktan sonra basılan, ya da bırakılıp yeniden basılan tuş çalışır', L.every((l) => l.after > tries.length * 0.7 && l.second > tries.length * 0.7), L.map((l) => `${l.what} ${l.after} ve ${l.second}`).join(', '));
  let runs = 0; for (const [i, t] of tries.entries()) { const P = new Play(t, i + 1), c = P.S.ctrl, k = P.S.dir[0] > 0 ? 'ArrowRight' : 'ArrowLeft', x = c.x; P.run(0.3, [k, 'KeyE']); P.go([k, 'KeyE']); P.run(0.8, [k, 'KeyE']); runs += +((c.x - x) * P.S.dir[0] > 2); } check('başlarken basılı yön ve depar hemen geçerli', runs > tries.length * 0.85, pct(runs, tries.length));
  // The reason for all this: the shot of the film once more, from its own beginning, by hand. Most shots are blocked or saved, in the films as well, so one try at each of a few says nothing about goals:
  // three more matches, either corner, and the button let go early, in the green and late
  const more = await Promise.all(KINDS.slice(0, 3).map((k) => films({ ...k, seed: k.seed + 1000 }))), all = [...SHOTS, ...shots(more.flat().map((f) => ({ f, M: new Moments(f) })))], have = all.filter((s) => having(s.f, s.row) === s.side).length, ends: Record<string, number> = {}, bars: string[] = []; let n = 0, shot = 0, goal = 0;
  for (const bar of [0.5, 0.7, 0.9]) { let struck = 0, scored = 0; for (const [i, s] of all.entries()) for (const to of ['ArrowUp', 'ArrowDown']) {
    const P = new Play({ film: s.f, row: s.row, side: s.side }, i + 1), S = P.S; P.run(0.5); P.go(); P.run(1.5, () => (S.ball.owner === S.ctrl || (S.ctrl.kick && !S.ctrl.kick.done) ? [to, 'KeyD'] : S.ball.owner?.team === 0 ? [] : way(S.ball.x - S.ctrl.x, S.ball.z - S.ctrl.z)), () => S.ctrl.kick !== null || S.people.all[0].charge > bar); P.run(3, [], () => P.r.end);
    n++; struck += +P.heard.some((e) => e.e === 'kick' && e.p.team === 0 && ['shot', 'header', 'volley', 'bicycle', 'chip'].includes(e.kind)); scored += +(P.r.end === 'goal'); const e = P.r.end ?? 'sürüyor'; ends[e] = (ends[e] ?? 0) + 1;
  } shot += struck; goal += scored; bars.push(`%${bar * 100} ${pct(scored, struck)}`); }
  check('ŞUTTAN ÖNCE ile gelen sahnede D ile yeniden şut atılır, gol de olur', have > all.length * 0.8 && shot > n * 0.6 && goal > n * 0.03, `top vuranın takımında ${pct(have, all.length)}, şut ${pct(shot, n)}, gol ${goal}: ${Object.entries(ends).map(([k, n]) => `${k} ${n}`).join(', ')}; bırakılan bar ve gol ${bars.join(', ')}`);
}

// ------------------------------------------------------------------ again and again
head('4. TEKRAR');
/** keys as they come, but not without sense */
function mash(P: Play, sec: number, R: Rng, each: () => void = () => {}) { let a: string[] = [], k = '', ta = 0, tk = 0; P.run(sec, () => { if (P.r.waiting && P.told.at(-1)?.e === 'ready') P.r.press(); if ((ta -= DT) <= 0) { ta = R.range(0.1, 0.9); a = R.chance(0.15) ? [] : [R.pick(ARROWS), R.pick(ARROWS)].slice(0, R.chance(0.5) ? 1 : 2); } if ((tk -= DT) <= 0) { tk = R.range(0.05, 0.8); k = R.chance(0.4) ? '' : R.pick(['KeyS', 'KeyW', 'KeyD', 'KeyA', 'KeyQ', 'KeyR', 'KeyE']); } return k ? [...a, k] : a; }, each); }
{
  let other = 0, late = 0, n = 0; for (const [i, t] of TAKES.filter((_, i) => i % 5 === 0).entries()) { const P = new Play(t, i + 1), was = P.look, R = new Rng(40 + i); for (let k = 0; k < 4; k++) { P.run(0.05); P.go(); for (let s = 0, m = 0.4 + k * 0.9; s < m && !P.r.end; s += DT) P.step([R.pick(ARROWS), R.pick(['KeyD', 'KeyS', 'KeyA', 'KeyE'])]); if (k % 2) P.r.again(); else P.r.press(); P.step(['KeyD']); n++; if (P.look !== was || !P.r.placed || !P.r.waiting) other++; } if (P.told.filter((e) => e.e === 'place').length !== 5) late++; }
  check('Enter ve BAŞTAN her defasında tıpatıp aynı sahneyi kurar, tek adımda', !other && !late, `${n} tekrar`);
  const R = new Rng(3), ends: Record<string, number> = {}; let nan = 0, wrong = '', back = 0, over = 0, sec = 0; const GONE = new Set<string>(['goal', 'set', 'foul', 'card', 'offside', 'infringe', 'count', 'added', 'lastminute', 'advantage', 'ready', 'wind']), list = TAKES.filter((_, i) => i % 3 === 0);
  for (const [i, t] of list.entries()) {
    const P = new Play(t, i + 1), { S, r } = P, was = P.look, time = S.time, score = S.score.join(), out = S.ps.map((p) => !!p.off).join(); let done = 0; mash(P, 25, R, () => { sec += DT; if (![S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.face])].every(Number.isFinite)) nan++; if (S.time !== time || S.score.join() !== score || S.meter[0] || S.meter[1] || S.lastMinute || S.count >= 0) wrong ||= `saat ${S.time}/${time}, skor ${S.score}`; if (S.ps.map((p) => !!p.off).join() !== out) wrong ||= 'oyuncu sayısı değişti'; if (r.end && !done) { done = 1; over++; ends[r.end] = (ends[r.end] ?? 0) + 1; } else if (r.end) done++; if (r.placed && done) { if (Math.abs(done * DT - LOOP.REST) > 0.05) wrong ||= `${(done * DT).toFixed(2)} sn sonra tekrar`; done = 0; back++; if (P.look !== was) wrong ||= 'kendiliğinden tekrar başka yerde'; } });
    if (P.heard.some((e) => GONE.has(e.e))) wrong ||= `duyuldu: ${P.heard.find((e) => GONE.has(e.e))!.e}`;
  }
  check('rastgele tuşlarla uzun oyun: sayılar sonlu, saat, skor, Fırtına ve kadro yerinde, maçın sunumu yok', !nan && !wrong, wrong || `${(sec / 60).toFixed(0)} dakika`); check('biten deneme kendiliğinden aynı yere döner ve bekler', over > 50 && back >= over - list.length, `${over} son, ${back} dönüş: ${Object.entries(ends).map(([k, n]) => `${k} ${n}`).join(', ')}`); check('gol, yenen gol, kurtarış, dışarı ve faul ayrı ayrı biter', ['goal', 'conceded', 'saved', 'out', 'foul'].every((e) => ends[e]));
  { // He runs after the man on the ball and goes to ground behind him. Every foul is played once more with the referee of a match: until he has sent three men off the sample is worth little, and it goes on with other dice (samples.ts)
    const rough = (t: Take, seed: number, match: boolean) => {
      const P = new Play(t, seed), { S } = P, men = () => S.ps.filter((p) => !p.off).length, all = men(); if (match) S.rules = new Rules(S); P.run(0.1); P.go(); let k = 0, least = all, left = 0;
      P.run(8, () => { const o = S.ball.owner, c = S.ctrl, b = o ?? S.ball, to = way(b.x + b.vx * 0.2 - c.x, b.z + b.vz * 0.2 - c.z); return [...to, 'KeyE', ...(o?.team && Math.hypot(o.x - c.x, o.z - c.z) < 2.2 && k++ % 30 < 8 ? ['KeyA'] : [])]; }, () => P.r.end); const end = P.r.end;
      if (end) P.run(LOOP.REST - 0.05, [], () => { least = Math.min(least, men()); left += +(S.shown > 0 || S.ps.some((p) => p.off && p.leave)); }); return { end, gone: all - least, left };
    }, foes = TAKES.filter(({ film: f, row, side }) => f.v(row, 'owner') >= 0 && having(f, row) !== side); let tries = 0, fouls = 0, red = 0, carded = 0, wrong = 0;
    for (const seed of seeds(1)) { for (const [i, t] of foes.entries()) { const a = rough(t, seed + i, false); tries++; wrong += +(a.gone > 0 || a.left > 0); if (a.end !== 'foul') continue; const m = rough(t, seed + i, true); fouls++; red += +(m.gone > 0); carded += +(m.left > 0); wrong += +(m.end !== 'foul'); } if (red >= 3) break; }
    check('sert faul denemeyi bitirir ama antrenmanda kimse atılmaz, kart da çıkmaz', red >= 3 && !wrong, `${tries} deneme, ${fouls} faul; maç hakemi aynı tuşlarla ${carded} kart, ${red} kırmızı gösterirdi, burada yanlış ${wrong}`);
  }
  const same = [0, 1].map(() => { const P = new Play(MINE[4], 77); mash(P, 12, new Rng(9)); return P.look + JSON.stringify(P.told); }); check('aynı kayıt, aynı tohum, aynı tuşlar: aynı oyun', same[0] === same[1]);
  { // With an advantage the card waits for the next stoppage, and a goal is none: looked at in every step, not only after a whistle. `rules` = another referee than that of training, `first` = the keys of the step that begins it
    const attempt = (t: Take, seed: number, keys: (S: Sim) => string[], rules?: (S: Sim) => Rules, first: string[] = []) => {
      const P = new Play(t, seed), { S } = P, was = P.look, men = () => S.ps.map((p) => !!p.off).join() + S.score.join(), all = men(); if (rules) S.rules = rules(S); let foul = '', card = false, moved = false, back = true;
      const see = () => { const a = S.rules.adv; if (a) foul ||= `${a.by.id}>${a.on.id}`; card ||= S.shown > 0 || S.rules.cards.length > 0 || S.stats.cards.some(Boolean); moved ||= men() !== all; }; P.run(0.1); P.go(first); P.run(8, () => keys(S), () => { see(); return P.r.end; });
      const end = P.r.end; if (end) { back = false; P.run(LOOP.REST + 0.1, [], () => { if (P.r.placed) back = P.look === was; else see(); return P.r.placed; }); } return { goal: end === 'goal' || end === 'conceded', foul, card, moved, back };
    }; let tries = 0, due = 0, goals = 0, card = 0, moved = 0, lost = 0;
    // 1. a goal while the card waits is too rare to be left to chance: four matches in which it happens, both ways and on both sides of the pitch. F8, back to the first frame, and the same keys step by step
    /** the referee of training as he once was: only a whistle made him forget a card */
    class Forgetful extends Friendly { contact(by: Pl, on: Pl, c: Contact) { Rules.prototype.contact.call(this, by, on, c); } }
    const wrong: Record<'match' | 'here', string[]> = { match: [], here: [] }; let n = 0, caught = 0;
    for (const dir of [1, -1] as const) for (const z of [3, -3]) {
      const seed = 11 + n++, m = await escape(seed, dir, z), row = new Moments(m.film).near(0), again = (rules?: (S: Sim) => Rules) => { const L = m.keys.slice(row + 1); return attempt({ film: m.film, row, side: 0 }, seed, () => L.shift() ?? [], rules, L.shift()); }, a = again(), old = again((S) => new Forgetful(S)), by = m.foul.split('>')[0];
      if (!m.foul || !m.goal || m.whistle || m.waits !== `${by}:1` || m.shown !== m.waits) wrong.match.push(JSON.stringify({ seed, ...m, film: '', keys: m.keys.length })); if (row < 0 || a.foul !== m.foul || !a.goal || a.card || a.moved || !a.back) wrong.here.push(JSON.stringify(a)); caught += +(old.foul === m.foul && old.goal && old.card);
    }
    check('maçta kartlık faul avantajla sürer, kart beklerken gerçek gol gelir, kart ancak sonraki duruşta çıkar', !wrong.match.length, wrong.match.join(' ') || `${n} maç`); check('F8 ile aynı tuşlar: aynı faul, aynı avantaj, yine gol; kart, skor ve kadro sızmaz, dönüş aynı sahneye', !wrong.here.length, wrong.here.join(' ') || `${n} sahne`); /* the dice of the new match may find the same foul a shade too light for a card */ check('kartı yalnız düdükte unutan eski antrenman hakemi aynı sahnelerde yakalanır', caught >= 3, `${n} sahnenin ${caught} tanesinde golden sonra kart kalırdı`); goals += caught;
    // 2. and wherever the films of the real matches lead to. The referee of a match says with the same keys which of these fouls were worth a card
    const chase = (t: Take, seed: number, rules?: (S: Sim) => Rules) => { let k = 0; return attempt(t, seed, (S) => { const o = S.ball.owner, c = S.ctrl, b = o ?? S.ball, to = way(b.x + b.vx * 0.2 - c.x, b.z + b.vz * 0.2 - c.z); return [...to, 'KeyE', ...(o?.team && Math.hypot(o.x - c.x, o.z - c.z) < 2.2 && k++ % 30 < 8 ? ['KeyA'] : [])]; }, rules); }, foes = TAKES.filter(({ film: f, row, side }) => f.v(row, 'owner') >= 0 && having(f, row) !== side);
    for (const seed of seeds(1)) { for (const [i, t] of foes.entries()) { const a = chase(t, seed + i); tries++; card += +a.card; moved += +a.moved; lost += +!a.back; if (!a.foul) continue; const m = chase(t, seed + i, (S) => new Rules(S)); if (m.card) { due++; goals += +m.goal; } } if (due >= 3 && goals) break; }
    check('avantajla süren kartlık faul da, golle bitse bile, kart bırakmaz; kadro ve skor yerinde, dönüş aynı sahneye', due >= 3 && goals > 0 && !card && !moved && !lost, `${tries} deneme, avantajda ${due} kartlık faul, kurulan maçlarla ${goals} gol; burada kart ${card}, kadro ya da skor ${moved}, başka sahne ${lost}`);
  }
}

// ------------------------------------------------------------------ files that come from anywhere
head('5. BOZUK VE YABANCI KAYITLAR');
type Change = (set: (row: number, col: string, x: number) => void, head: Head & Record<string, unknown>, f: Film) => void;
const change = (f: Film, how: Change) => { const g = new Film(structuredClone(f.head), f.data.slice()), n = g.head.cols.length; how((r, c, x) => { g.data[r * n + g.head.cols.indexOf(c)] = x; }, g.head as Head & Record<string, unknown>, g); return new Film(g.head, g.data); };
{
  const { f, M } = ALL[1], row = spread(M, f, 30).find((r) => f.v(r, 'owner') >= 0)!, v = (c: string) => f.v(row, c), CASES: [string, string, number][] = [['NaN yer', 'p4.x', NaN], ['sonsuz yer', 'p4.z', Infinity], ['saha dışı', 'p15.x', 400], ['hızlı adam', 'p3.vx', 90], ['yön', 'p3.face', 1e30], ['top hızı', 'bvx', 5000], ['top NaN', 'by', NaN], ['falso', 'curl', 1e6], ['taşıyan 99', 'owner', 99], ['taşıyan 1,5', 'owner', 1.5], ['son dokunan', 'last', -7], ['hedef', 'target', 22], ['yön 0', 'dir', 0], ['yön 3', 'dir', 3], ['devre', 'period', 9], ['skor', 'score0', -3], ['skor', 'score1', 1e9], ['dakika', 'minute', NaN], ['kaleci yok', 'p0.out', 2], ['kırmızı 7', 'p5.out', 7], ['uzaktaki taşıyıcı', `p${v('owner')}.x`, v('bx') > 0 ? -50 : 50]];
  const miss = CASES.filter(([, c, x]) => { const one = new Moments(change(f, (set) => set(row, c, x))), all = new Moments(change(f, (set, h) => { for (let r = 0; r < h.rows; r++) set(r, c, x); })), s = one.near(row); return one.at(row) !== 'data' || s === row || s < 0 || (c !== `p${v('owner')}.x` && (all.fit || all.near(row) !== -1 || all.shots.length > 0)); }).map(([n]) => n); check('hatalı kare seçilmez, yanındakine gidilir; hepsi hatalıysa kayıt oynatılmaz', !miss.length, miss.join(', ') || `${CASES.length} hata`);
  const gone = change(f, (set, h) => { for (let r = 0; r < h.rows; r++) for (const i of [1, 2, 3, 4, 5, 6]) set(r, `p${i}.out`, 2); }), pitch = change(f, (_, h) => { h.pitch.HX += 3; }), bare = change(f, (_, h) => { h.cols = h.cols.map((c) => (c === 'dir' ? 'x' : c)); }), dead = change(f, (set, h) => { for (let r = 0; r < h.rows; r++) set(r, 'phase', h.words.indexOf('dead')); }), D = new Moments(dead); check('eksik kadro, başka saha, eksik sütun reddedilir; hiç canlı kare yoksa bu söylenir', [gone, pitch, bare].every((g) => !new Moments(g).fit) && D.fit && D.near(row) === -1 && D.before(row) === -1 && D.at(row) === 'dead');
  const odd = change(f, (_, h) => { h.clubs[0].name = '<b>YOK</b>'; h.clubs[1].name = '__proto__'; for (const c of h.clubs) for (const m of c.men) m.role = 'XX'; Object.assign(h.match, { difficulty: NaN, sky: 99, time: 'gece yarısı' }); h.seats = [7, -1]; h.events = [[1e9, 'kick', { kind: 'shot', p: 99 }], [5, 'kick', { kind: 'constructor' }], [-4, 'kick', { kind: 'shot' }]] as Head['events']; }), g = ground({ film: odd, row, side: 1 }, NAMES), O = new Moments(odd); check('bilinmeyen kulüp, diziliş, hava, saat, zorluk ve kişi yerine geçerli olanlar gelir', g.clubs[0] !== g.clubs[1] && g.clubs.every((n) => NAMES[n]) && g.sky === 0 && g.time === 'night' && g.config.formations.every((x) => FORMATIONS.includes(x)) && g.config.difficulty === 0.76 && O.near(row) === row, JSON.stringify(g)); { const P = new Play({ film: odd, row, side: 1 }).go(); P.run(2, ['ArrowRight']); check('böyle bir kayıt da oynanır', Number.isFinite(P.S.ball.x) && P.S.ctrl.team === 0); }
  const known = ground({ film: f, row, side: 1 }, NAMES); check('bilinen kulüpler, hava, saat ve zorluk kayıttan', known.clubs.join() === '1,2' && known.sky === 1 && known.time === 'evening' && known.config.difficulty === f.head.match.difficulty && known.level === 1); const old = change(f, (_, h) => { delete h.match.draw; delete h.match.time; }); check('saati yazmayan eski kayıt da oynanır', ground({ film: old, row, side: 0 }, NAMES).time === 'night' && new Moments(old).near(row) === row);
  // numbers from nowhere in places from nowhere: whatever is still taken for fit has to be playable
  const R = new Rng(21), ODD = [NaN, Infinity, -Infinity, 1e30, -1e9, 1e9, 0.5, -1, 0, 99, 21, 5000]; let played = 0, refused = 0, blown = ''; for (let i = 0; i < 160; i++) { const a = ALL[i % ALL.length], c = change(a.f, (set, h) => { for (let r = 0; r < h.rows; r++) for (let k = i % 3; k >= 0; k--) set(r, R.pick(h.cols), R.pick(ODD)); }), m = new Moments(c), L = Array.from({ length: c.head.rows }, (_, r) => r).filter((r) => !m.at(r)); refused += c.head.rows - L.length; for (let k = 0; k < 2 && L.length; k++) { const t = { film: c, row: R.pick(L), side: R.pick(SIDES) }; try { const P = new Play(t, i + 1).go(); P.run(0.6, ['KeyD', R.pick(ARROWS)]); played++; if (![P.S.ball.x, P.S.ball.y, P.S.ball.z, P.S.now, ...P.S.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face])].every(Number.isFinite) || Math.abs(P.S.ball.x) > 80 || Math.abs(P.S.ball.z) > 60) blown ||= `kayıt ${i}, kare ${t.row}`; } catch (e) { blown ||= `kayıt ${i}, kare ${t.row}: ${e}`; } } } check('rastgele bozulan kayıtlarda uygun sayılan her kare sağlam oynanır', !blown && played > 100, blown || `${played} sahne, ${refused} kare reddedildi`);
}

// ------------------------------------------------------------------ the strip under the board
head('6. TAHTANIN ALTI');
{
  const L: [string, (e: unknown) => void, boolean][] = [], doc: { activeElement: El | null } = { activeElement: null }, ctx = () => new Proxy({} as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : () => {}), set: (o, k, x) => { o[k as string] = x; return true; } });
  /** as much of a browser as desk.ts, board.ts and way.ts ask for */
  class El {
    tag: string; className = ''; style: Record<string, string> = {}; attr: Record<string, string> = {}; kids: (El | string)[] = []; up: El | null = null; value = ''; clientWidth = 900; clientHeight = 500; width = 0; height = 0; onclick?: () => void; onblur?: (() => void) | null;
    constructor(tag: string) { this.tag = tag; } append(...k: (El | string)[]) { for (const e of k) { if (e instanceof El) { e.up?.kids.splice(e.up.kids.indexOf(e), 1); e.up = this; } this.kids.push(e); } } replaceChildren(...k: El[]) { for (const e of this.kids) if (e instanceof El) e.up = null; this.kids = []; this.append(...k); }
    get textContent(): string { return this.kids.map((e) => (e instanceof El ? e.textContent : e)).join(''); } set textContent(s: string) { this.kids = s ? [s] : []; } get firstElementChild() { return this.kids.find((e): e is El => e instanceof El) ?? null; } get isConnected(): boolean { return this.up ? this.up.isConnected : this === root; } setAttribute(k: string, x: string) { this.attr[k] = x; } getContext() { return ctx(); } setPointerCapture() {}
    get classList() { return { toggle: (c: string, on: boolean) => { const s = new Set(this.className.split(' ').filter(Boolean)); if (on) s.add(c); else s.delete(c); this.className = [...s].join(' '); } }; } focus() { if (doc.activeElement !== this) { doc.activeElement?.blur(); doc.activeElement = this; } } blur() { if (doc.activeElement === this) { doc.activeElement = null; this.onblur?.(); } } click() { this.onclick?.(); }
    all(): El[] { return this.kids.flatMap((e) => (e instanceof El ? [e, ...e.all()] : [])); }
  }
  const root = new El('div'); Object.assign(globalThis, { document: Object.assign(doc, { createElement: (t: string) => new El(t) }), devicePixelRatio: 1, addEventListener: (t: string, h: (e: unknown) => void, c = false) => { L.push([t, h, c]); }, removeEventListener: (t: string, h: unknown) => { const i = L.findIndex((l) => l[0] === t && l[1] === h); if (i >= 0) L.splice(i, 1); }, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} });
  const key = (code: string) => { for (const [t, h] of [...L]) if (t === 'keydown') h({ code, target: doc.activeElement, repeat: false, shiftKey: false, preventDefault() {}, stopPropagation() {} }); }, settle = async (ok: () => boolean) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 0)); return ok(); };
  const { f, M } = ALL.find(({ f, M, k }) => k.name === 'karşılıklı' && M.shots.length > 0 && Array.from({ length: f.head.rows }, (_, r) => r).some((r) => M.at(r) === 'dead'))!, text = await pack(f), broken = await pack(change(f, (_, h) => { h.pitch.HX += 3; })), row = (id: number, data: string) => ({ id, at: f.head.at, name: 'x.json', match: '', clock: '', note: '', data: new Blob([data]) }); let wrote = 0, closed = 0, films = [row(1, text)];
  const shelf = { all: async () => films, count: async () => films.length, put: async () => { wrote++; }, drop: async () => { wrote++; } } as unknown as Shelf, W = texts('tr').way, all = () => root.all(), cls = (c: string) => all().find((e) => e.className.split(' ').includes(c)), find = (s: string) => all().find((e) => e.tag === 'button' && e.textContent.startsWith(s)), said = () => cls('mk-tell')?.textContent ?? '', desk = new Desk(root as unknown as HTMLElement, () => 'tr', () => closed++, shelf); let got: Take | null = null; const play = (t: Take) => { got = t; }, taken = () => got as Take | null;
  const watch = async () => { await settle(() => !!find('İZLE')); find('İZLE')!.click(); return settle(() => !!cls('mkb')); };
  desk.list(false, play); check('kayıt listesinden açılan tahtanın altında dört düğme ve açıklama var', (await watch()) && [W.go, W.shot, W.near, W.side(f.head.clubs[0].short)].every((t) => !!find(t)) && said().includes(W.note)); const dead = Array.from({ length: f.head.rows }, (_, r) => r).find((r) => M.at(r) === 'dead')!; key('Home'); for (let i = 0; i < dead; i++) key('ArrowRight'); const from = M.near(dead), skip = said(); check('durmuş oyunda nedenini, atlanan süreyi ve başlangıç anını söyler', skip.includes(W.why.dead) && skip.includes((Math.abs(dead - from) / 60).toFixed(2)) && skip.includes('atlanır'), skip.slice(0, 70));
  key('KeyP'); check('SAHAYA DÖN en yakın uygun kareden başlar, tahta kapanır', taken()?.row === from && taken()?.side === 0 && !desk.on && closed === 1 && !root.all().some((e) => e.className === 'mkb')); const back = taken()!; got = null; desk.list(false, play, back); check('KAYDA DÖN aynı kaydın aynı karesini açar', desk.on && !!cls('mkb') && said().includes(W.here((((back.row - f.head.mark) / 60).toFixed(2)).replace('-', '−'))), said().slice(0, 40));
  key('KeyS'); key('KeyT'); const other = !!find(W.side(f.head.clubs[1].short)); key('KeyP'); check('S şuttan önceye gider, T tarafı değiştirir, ikisi de sahaya geçer', other && taken()?.row === M.before(back.row) && taken()?.side === 1, `kare ${taken()?.row}`); got = null; desk.list(false, play, { ...back, row: dead }); key('KeyN'); key('KeyP'); check('N en yakın kareye gider', taken()?.row === from); got = null; desk.list(false, play, back); for (const c of ['Pad6', 'Pad10', 'Pad8']) desk.pad(c); check('kumandada LT, L3, SELECT aynı işi yapar', taken()?.row === M.before(back.row) && taken()?.side === 1);
  films = [row(2, broken)]; got = null; desk.list(false, play); await watch(); const why = said(); for (const c of ['KeyP', 'KeyS', 'KeyN']) key(c); find(W.go)!.click(); check('oynanamayan kayıt izlenir, düğmeler kapalıdır ve nedeni yazar', why.includes(W.unfit) && !got && desk.on && find(W.go)!.attr['aria-disabled'] === 'true', why.slice(0, 60)); key('Escape'); await settle(() => !!find('İZLE')); key('Escape');
  films = [row(1, text)]; desk.list(false); await watch(); key('KeyP'); check('maç sırasında açılan tahtada sahaya geçiş yok', !find(W.go) && !cls('mk-way') && !got && desk.on); key('Escape'); await settle(() => !!find('İZLE')); key('Escape'); check('kayıtlara, notlara ve tarayıcı deposuna hiç yazılmaz', !wrote && !asked && !desk.on);
}
{ const changed = ALL.filter(({ f, was }) => print(f) !== was).length; check('bütün denemelerden sonra her kayıt bayt bayt aynı', !changed, `${ALL.length} kayıt`); }
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
