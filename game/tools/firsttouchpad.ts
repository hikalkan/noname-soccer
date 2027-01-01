// node --experimental-transform-types tools/firsttouchpad.ts - rakipten yeni kazanılan topla pas ve ara pası: kolda A, klavyede S ve W aynı anda basılınca aynı oyunu verir mi?
// Gerçek tuş ve düğme (Controls), gerçek maç (Sim, hep 1/60 s). Oynanan maçlardan topun rakipten bize geçtiği anlar alınır, her an iki aygıtla yeniden yaşanır: aynı kişi, aynı parmaklar, aynı rakip
// Yerler: tek kişi, bir bilgisayarda karşılıklı, bir bilgisayarda aynı takımda, ağda karşılıklı (Session.sample ve Lockstep). Ağda basış `LAG` kare geç duyulur
// 1 topu görüp basan  2 görmeden basan: klavyede S ve W'nin tek anlamı var, kolda A yinelenen hamle de olabilir  3 hamleyi yineleyen ve baskıyı tutan topu vermez  4 ağda görmeden yinelenen hamle topu vermez, görüp basan verir (bütün oturumla: tools/netintent.ts)
//   Basış tam duyulurken devre biterse komut beklenmez: o çiftler ayrı sayılır ve basışın arada da yeni devrede de iz bırakmadığı ölçülür
// KIRMIZI: görülen topta iki aygıt ayrılır ya da hamle pasa döner; çıkış kodu 1. "bilgi" satırları yalnız ölçer
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';
import { copy, Flow } from '../src/net/flow.ts';
import { digest } from '../src/net/frames.ts';
import { Lockstep } from '../src/net/lockstep.ts';
import { Session } from '../src/net/session.ts';

type Dev = 'kb' | 'pad'; type Cmd = 'pass' | 'through' | 'tackle'; type Key = string | number; type Spot = { x: number; z: number };
interface Wish extends Spot { run: boolean; cmd: Cmd | '' }
const DT = 1 / 60, hyp = Math.hypot, away = (p: Spot, q: Spot) => hyp(p.x - q.x, p.z - q.z);
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s; oyunda BLIND) */ const SEEN = 12;
/** ağda basıştan duyulana kadar geçen kare (lockstep.ts, DELAY 2..10) */ const LAG = 4;
/** parmak tuşta kaç kare durur; ara pası kolda uzun basılan A'dır, klavyede de o kadar tutulur */ const HOLD: Record<Cmd, number> = { pass: 6, through: 18, tackle: 5 };
const KEYS: Record<Dev, Record<Cmd | 'run', Key>> = { kb: { pass: 'KeyS', through: 'KeyW', tackle: 'KeyD', run: 'KeyE' }, pad: { pass: 0, through: 0, tackle: 0, run: 5 } };
const ARROWS: readonly (readonly [kb: string, pad: number, x: number, z: number])[] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];

let red = 0; const began = performance.now(), head = (t: string) => console.log(`\n${t}  [${((performance.now() - began) / 1000).toFixed(1)} s]`), tell = (t: string) => console.log(`          ${t}`);
const check = (name: string, ok: boolean, info: string, odd: readonly string[] = []) => { if (!ok) red++; console.log(`  ${ok ? 'ok     ' : 'KIRMIZI'} ${name}  (${info})`); for (const o of odd.slice(0, 4)) tell(o); };
const pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`, middle = (a: readonly number[]) => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1] ?? NaN;

// ------------------------------------------------------------------ eller
type Ears = Record<string, (e: object) => void>; type Pad = ReturnType<typeof newPad>; let ears: Ears = {}, plugged: (Pad | null)[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const newPad = (index: number) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });

/** bir bilgisayar, önünde bir ya da iki kişi */
class Machine {
  readonly C: Controls; private devs: readonly Dev[]; private ears: Ears = {}; private pads: (Pad | null)[]; private down = new Set<string>(); private cmd: (Cmd | '')[] = ['', ''];
  constructor(devs: readonly Dev[], ball: (seat: number) => boolean) {
    ears = this.ears; const C = (this.C = new Controls()); C.ball = ball; this.devs = devs; const two = devs.length > 1, first = devs[0] === 'kb'; this.pads = two && !first ? [newPad(0), newPad(1)] : [newPad(0)]; if (two) { C.people = 2; C.layout = first ? 'kb+pad' : 'pad+pad'; }
    this.poll(); this.poll(); C.locked = true; if (two && devs[1] === 'kb') { this.pads[C.seats[1].pad] = null; this.poll(); C.keyboard(1); /* oyun klavyeyi ikinci kişiye yalnız kolu kopunca verir */ } C.rest(); this.poll(); C.used();
  }
  poll() { plugged = this.pads; this.C.poll(DT); }
  private key(seat: number, k: Key, on: boolean) {
    if (typeof k === 'number') { Object.assign(this.pads[this.C.seats[seat].pad]!.buttons[k], { pressed: on, value: +on }); return; }
    if (on === this.down.has(k)) return; if (on) this.down.add(k); else this.down.delete(k); this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} });
  }
  show(seat: number, w: Wish) {
    const dev = this.devs[seat], K = KEYS[dev], l = hyp(w.x, w.z), was = this.cmd[seat]; for (const [kb, pad, x, z] of ARROWS) this.key(seat, dev === 'kb' ? kb : pad, l > 0 && (w.x * x + w.z * z) / l > 0.38); this.key(seat, K.run, w.run);
    if (w.cmd === was) return; if (was) this.key(seat, K[was], false); if (w.cmd) this.key(seat, K[w.cmd], true); this.cmd[seat] = w.cmd;
  }
}
/** Bütün eller ve maçın onlardan duyduğu. `lag` > 0 = ağda: herkesin kendi bilgisayarı vardır, basışlar oyundaki gibi Session.sample ile iki Lockstep'ten geçer ve o kadar kare geç duyulur */
class Desk {
  private M: Machine[]; private nets: Lockstep[] = []; /** Session'ın basışı gönderirken baktığı her şey */ private lines: object[]; private now = 0;
  constructor(S: Sim, devs: readonly Dev[], lag = 0) {
    const ball = (n: number) => S.people.all[n].onBall; this.M = lag ? devs.map((d, i) => new Machine([d], () => ball(i))) : [new Machine(devs, ball)]; if (lag) this.nets = [0, 1].map((i) => new Lockstep(i as Side, lag, (p) => this.nets[1 - i].receive(p)));
    this.lines = this.nets.map((net, seat) => ({ live: true, S, seat, net, theirs: 0, home: { clock: () => this.now } }));
  }
  show(seat: number, w: Wish) { if (this.nets.length) this.M[seat].show(0, w); else this.M[0].show(seat, w); }
  /** basılı tuş, inişi daha önce olmuş gibi: maç onu yeni bir basış olarak görmez */
  carry(seat: number, w: Wish) { this.show(seat, w); for (const m of this.M) { m.poll(); m.C.used(); } }
  step(S: Sim) {
    for (const m of this.M) m.poll(); const { C } = this.M[0]; if (!this.nets.length) { S.step(DT, S.people.all.length > 1 ? C.seats.map((s) => s.I) : C.I); C.used(); return S.events.splice(0); }
    this.now += 1000 * DT; this.lines.forEach((l, i) => { Session.prototype.sample.call(l as never, this.M[i].C.I); this.M[i].C.used(); }); const [pair] = this.nets.map((n) => n.next()); if (!pair) throw new Error('ağ durdu'); S.step(DT, pair); for (const n of this.nets) n.after(S); return S.events.splice(0);
  }
}

// ------------------------------------------------------------------ oyuncu
/** Topu SEEN kare geç görür. Rakipteyse ona koşar, yanındayken hamleye dokunur ya da uzaktan baskıyı tutar; kendisindeyse ilerler ve arada pas verir */
class Mind {
  cmd: Cmd | '' = ''; private left = 0; private rest = 20; private past: (Spot & { who: string })[] = []; private R: Rng;
  constructor(seed: number) { this.R = new Rng(seed); }
  private press(cmd: Cmd, frames: number) { this.cmd = cmd; this.left = frames; }
  step(S: Sim, c: Control): Wish {
    const { R, past } = this, { ball: b, set } = S, o = b.owner, p = c.man; past.push({ x: b.x, z: b.z, who: !o ? '' : o === p ? 'ben' : o.team === c.team ? 'biz' : 'rakip' }); if (past.length > SEEN + 1) past.shift(); const v = past[0], far = away(p, v), d = S.dir[c.team];
    if (this.cmd && --this.left <= 0) { this.cmd = ''; this.rest = R.int(10, 30); } else this.rest--; const free = !this.cmd && this.rest < 0;
    if (S.phase !== 'play') { if (free && set?.ready && set.taker === p) this.press('pass', R.int(4, 10)); return { x: d, z: 0, run: false, cmd: this.cmd }; }
    if (v.who === 'ben' || v.who === 'biz') { if (free && v.who === 'ben' && R.chance(0.04)) this.press('pass', R.int(4, 12)); return { x: S.goalX(c.team) - p.x, z: -p.z * 0.4, run: true, cmd: this.cmd }; }
    if (free && v.who === 'rakip') { if (far < 2.6 ? R.chance(0.12) : far < 6 && R.chance(0.02)) this.press('tackle', far < 2.6 ? R.int(3, 6) : R.int(25, 60)); } const home = v.who ? Math.min(1.5, far * 0.3) : 0; return { x: v.x - d * home - p.x, z: v.z - p.z, run: far > 2.5, cmd: this.cmd };
  }
}

// ------------------------------------------------------------------ anlar
/** ayakta = hamlemiz söktü, top ayağımızda; seken = söktü, top açıldı; arkadaş = bilgisayarın oynattığı arkadaş söktü, adam bize verildi; gelen = hamlesiz bize geldi */
type Kind = 'ayakta' | 'seken' | 'arkadaş' | 'gelen'; type Place = 'tek' | 'karşılıklı' | 'aynı takım';
interface Moment { id: string; kind: Kind; seat: number; /** hamle tuşu hâlâ basılı */ held: boolean; S: Sim; minds: Mind[] }
const SEATS: Record<Place, readonly Side[]> = { tek: [0], karşılıklı: [0, 1], 'aynı takım': [0, 0] };
/** bir maçta her türden en çok EACH an, aralarında en az bir buçuk saniye; topun kaleci eline geçtiği ve kale önü anları sayılmaz: orada topa değen her ayak doğrudur (Control.duels) */
const EACH = 3;
function gather(place: Place, seed: number): Moment[] {
  const seats = SEATS[place], S = new Sim({ half: 60, difficulty: 0.76, seed, human: true, draw: true, seats }, [0.8, 0.8]), D = new Desk(S, seats.map(() => 'pad')), minds = seats.map((_, i) => new Mind(seed * 7 + i)), L: Moment[] = [], last = new Map<string, number>(), foe = [-999, -999]; S.setPhase('kickoff');
  for (let t = 0; t < 60 * 400 && S.phase !== 'full'; t++) {
    const men = S.people.all.map((c) => c.man); S.people.all.forEach((c, i) => D.show(i, minds[i].step(S, c))); const ev = D.step(S), o = S.ball.owner; if (o && !S.inHands(o)) foe[1 - o.team] = t;
    if (S.phase === 'play' && !S.pk) for (const [i, c] of S.people.all.entries()) {
      const p = c.man, stole = ev.some((e) => e.e === 'steal' && e.p === p), kind: Kind | '' = !p.idx || Math.abs(p.x) > F.HX - 20 || t - foe[c.team] > SEEN ? '' : stole ? (o === p ? 'ayakta' : o ? '' : 'seken') : o !== p || p.ownT > 0 ? '' : men[i] === p ? 'gelen' : 'arkadaş', held = minds[i].cmd === 'tackle', key = `${kind} ${held}`;
      if (!kind || c.wants || minds.some((m, j) => m.cmd && (j !== i || !held)) || t - (last.get(key) ?? -999) < 90 || L.filter((m) => m.kind === kind && m.held === held).length >= EACH) continue; last.set(key, t); L.push({ id: `${place}, maç ${seed}, kare ${t}, P${i + 1}, ${kind}`, kind, seat: i, held, ...copy({ S, minds }) });
    }
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  return L;
}

/** ne basılır: `at` = topu kazandıktan kaç kare sonra, `n` = kaç kare; `again` = o karede bir kez daha */
interface Order { cmd: Cmd; at: number; n?: number; again?: number }
interface Run { /** her karenin özeti */ marks: string[]; /** onun ilk vuruşu */ kick: string; out: number; to: number; /** basış duyulduğunda top onun ayağındaydı */ own: boolean; /** basış topa verilen bir komut oldu */ asked: boolean; /** devre, basışın duyulacağı adımda bitti. Saate düğmelerden önce bakılır (Sim.step): basış oyuna yetişemedi */ late: boolean }
const over = (S: Sim) => S.phase === 'half' || S.phase === 'full'; /** yeni devreden kaç kare izlenir; santra 0,4 saniyede hazırdır, kalmış bir düğme o zaman vurur */ const NEXT = 60;
/** Anı bir aygıtla yeniden yaşar. Pas isteyenin oku kalededir, hamle edeninki ve top ayağında değilken herkesinki toptadır; öteki kişi kendi kafasıyla kolla oynar. `on` = basış geç kaldıysa ara ve yeni devrenin başı da oynanır */
function live(m: Moment, dev: Dev, { cmd, at, n = HOLD[cmd], again = -1 }: Order, lag = 0, on = false): Run {
  const { S, minds } = copy({ S: m.S, minds: m.minds }), all = S.people.all, c = all[m.seat], D = new Desk(S, all.map((_, i) => (i === m.seat ? dev : 'pad')), lag), r: Run = { marks: [], kick: '', out: -1, to: -1, own: false, asked: false, late: false }, end = Math.max(at, again) + n + lag + 40, flow = new Flow();
  const wish = (t: number): Wish => { const p = c.man, b = S.ball, ahead = cmd !== 'tackle' && b.owner?.team === c.team, on = (from: number) => from >= 0 && t >= from && t < from + n; return { x: ahead ? S.goalX(c.team) - p.x : b.x + b.vx * 0.2 - p.x, z: ahead ? -p.z : b.z + b.vz * 0.2 - p.z, run: true, cmd: on(at) || on(again) ? cmd : '' }; };
  const step = (t: number) => {
    const men: Pl[] = [c.man]; all.forEach((q, i) => D.show(i, i === m.seat ? wish(t) : minds[i].step(S, q))); const ev = D.step(S); men.push(c.man); r.marks.push(digest(S)); if (c.wants) r.asked = true;
    for (const e of ev) if (e.e === 'kick' && r.out < 0 && men.includes(e.p)) { r.kick = e.kind; r.out = t; r.to = e.p.kick?.target?.id ?? -1; }
  };
  if (m.held) D.carry(m.seat, wish(at)); let t = 0; for (; t < end && S.phase === 'play'; t++) { const heard = t === at + lag; if (heard) r.own = S.ball.owner === c.man; step(t); if (heard) r.late = over(S); }
  if (on && r.late) for (let left = NEXT; left > 0 && S.phase !== 'full'; t++) { flow.before(S); /* ara, ağdaki maçta sürdüğü kadar */ if (!over(S)) left--; step(t); }
  return r;
}
/** Geç kalan basış hiçbir şey yapmamış olmalı: ne komut ne vuruş, ve maç düdükten yeni devreye kadar o tuşa hiç basılmamış gibi kare kare aynı */
function traceless(m: Moment, dev: Dev, o: Order, lag: number): boolean { const a = live(m, dev, o, lag, true), b = live(m, dev, { ...o, n: 0 }, lag, true); return a.late && !a.asked && !a.kick && a.marks.join() === b.marks.join(); }
const PASSES = /^(pass|through)$/, went = (r: Run) => PASSES.test(r.kick), both = (m: Moment, o: Order, lag = 0) => [live(m, 'kb', o, lag), live(m, 'pad', o, lag)] as const, count = <T>(L: readonly T[], f: (x: T) => boolean) => L.filter(f).length;

// ================================================================== ölçüler
const POOL = new Map<Place, Moment[]>((Object.keys(SEATS) as Place[]).map((place) => [place, Array.from({ length: 10 }, (_, i) => gather(place, 500 + i)).flat()])), free = (place: Place) => POOL.get(place)!.filter((m) => !m.held), KINDS: readonly Kind[] = ['ayakta', 'seken', 'arkadaş', 'gelen'];
for (const [place, L] of POOL) console.log(`${place}: ${KINDS.map((k) => `${k} ${L.filter((m) => m.kind === k && !m.held).length}`).join(', ')}; hamle tuşu basılıyken ${L.filter((m) => m.held).length}`);
const LOCAL: readonly (readonly [string, Place, number])[] = [['tek kişi', 'tek', 0], ['yerel, karşılıklı', 'karşılıklı', 0], ['yerel, aynı takım', 'aynı takım', 0]], PLACES = [...LOCAL, ['ağda karşılıklı', 'karşılıklı', LAG] as const];
type Twin = readonly [kb: Run, pad: Run, m: Moment, at: number]; const twins = (L: readonly Moment[], ats: readonly number[], o: Omit<Order, 'at'>, lag = 0): Twin[] => L.flatMap((m) => ats.map((at) => [...both(m, { ...o, at }, lag), m, at] as const));
const rates = (T: readonly Twin[]) => `${T.length} çift, klavye ${pc(count(T, ([a]) => went(a)), T.length)}, kol ${pc(count(T, ([, b]) => went(b)), T.length)}`, name = ([a, b, m, at]: Twin) => `${m.id}, +${at}: klavye ${a.kick || '-'} ${a.out}, kol ${b.kick || '-'} ${b.out}`;

head('1. TOPU GÖRÜP BASAN  (kazandıktan 12, 15 ve 30 kare sonra, elleri boştu)');
for (const [place, where, lag] of PLACES) for (const cmd of ['pass', 'through'] as const) {
  // ara pasında kolun halkası önce pasın adamını gösterir ve ona biraz daha sıkı tutunur: başka arkadaşa giden vuruş başka karede çıkabilir
  const all = twins(free(where), [SEEN, 15, 30], { cmd }, lag), own = all.filter(([a]) => a.own), loose = all.filter(([a]) => !a.own), same = count(own, ([a, b]) => a.to === b.to), odd = own.filter(([a, b]) => a.kick !== b.kick || (a.to === b.to && a.out !== b.out) || (cmd === 'pass' && a.marks.some((x, i) => x !== b.marks[i])));
  check(`${place}, ${cmd}, top ayağında: aynı basış aynı vuruştur`, !odd.length && own.length > 40 && count(own, ([a]) => went(a)) > 0.8 * own.length, `${rates(own)}, aynı arkadaşa ${same}/${own.length}, ayrılan ${odd.length}`, odd.map(name)); tell(`top henüz sahipsizken basılınca (kolda kısa A omuzdur): ${rates(loose)}`);
}

head('2. GÖRMEDEN BASAN  (1, 5 ve 9 kare sonra; yineleyen parmağını kaldırdıktan 4 kare sonra, en erken 16. karede yeniden basar)');
for (const [place, where] of LOCAL) for (const cmd of ['pass', 'through'] as const) {
  const once = twins(free(where), [1, 5, 9], { cmd }), seen = new Map(free(where).map((m) => [m, live(m, 'pad', { cmd, at: SEEN })])), three = once.map(([a, , m, at]) => [a, seen.get(m)!, live(m, 'pad', { cmd, at, again: Math.max(16, at + HOLD[cmd] + 4) })] as const).filter((R) => R.every(went)), out = (i: 0 | 1 | 2) => middle(three.map((R) => R[i].out));
  console.log(`  bilgi   ${place}, ${cmd}: ${rates(once)}`); tell(`top ayaktan kaçıncı karede çıkar (ortanca, ${three.length} an): klavye görmeden ${out(0)}, kol görünce basar ${out(1)}, kol görmeden basar ve yineler ${out(2)}`);
}

head('3. HAMLEYİ YİNELEYEN, BASKIYI TUTAN');
for (const [place, where] of LOCAL) {
  const own = free(where).filter((m) => m.kind === 'ayakta' || m.kind === 'seken'), held = POOL.get(where)!.filter((m) => m.held); for (const [what, T] of [['görmeden yinelenen hamle, 5, 16 ve 40 kare', [5, 16, 40].flatMap((n) => twins(own, [0, 6, 11], { cmd: 'tackle', n }))], ['top kazanılırken basılı tuş, 1, 12, 30 ve 60 kare daha', [1, 12, 30, 60].flatMap((n) => twins(held, [0], { cmd: 'tackle', n }))]] as const) {
    const wild = T.filter(([a, b]) => a.asked || b.asked); check(`${place}, ${what}: topa komut olmaz`, !wild.length && T.length > 40, `${T.length} çift, klavye ${count(T, ([a]) => a.asked)}, kol ${count(T, ([, b]) => b.asked)}`, wild.map(name));
  }
}

head('4. AĞDA GÖRMEDEN YİNELENEN HAMLE  (ekranda 0,2 saniyeden yeni olan her şey görülmemiştir)');
for (const lag of [2, LAG, 8]) {
  const own = free('karşılıklı').filter((m) => m.kind === 'ayakta'), said = (T: readonly Twin[]) => `${T.length} çift, klavyede (D, şut) ${count(T, ([a]) => a.asked)}, kolda (A, pas) ${count(T, ([, b]) => b.asked)}`, T = twins(own, [1, 3, 5, 7, 9, 11], { cmd: 'tackle' }, lag), wild = T.filter(([a, b]) => a.asked || b.asked); check(`${lag} kare gecikme, görmeden yinelenen hamle: topa komut olmaz`, !wild.length && T.length > 40, said(T), wild.map(name));
  // yalnız iki aygıtta da tam duyulduğu adımda devre biten basış ayrılır; başka her sessiz basış kırmızıdır
  const seen = twins(own, [SEEN, 30], { cmd: 'tackle' }, lag).filter(([a]) => a.own), late = seen.filter(([a, b]) => a.late && b.late), due = seen.filter((T) => !late.includes(T)), mute = due.filter(([a, b]) => !a.asked || !b.asked);
  check(`${lag} kare gecikme, aynı tuşa topu görüp basan: komuttur`, !mute.length && due.length > 20, said(due), mute.map(name));
  const leaks = late.filter(([, , m, at]) => !(['kb', 'pad'] as const).every((dev) => traceless(m, dev, { cmd: 'tackle', at }, lag))); if (!late.length) tell('basış duyulurken devre biten: 0 çift');
  else check(`${lag} kare gecikme, basış duyulurken devre bitti: iki aygıtta da iz bırakmaz`, !leaks.length, `${late.length} çift, iz bırakan ${leaks.length}`, leaks.map(name));
}

console.log(red ? `\n${red} KIRMIZI` : '\nHEPSİ GEÇTİ'); process.exitCode = red ? 1 : 0;
