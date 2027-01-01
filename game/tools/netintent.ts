// node --experimental-transform-types tools/netintent.ts - ağda karşılıklı: topu söktük, ekranda bunu daha görmeden aynı tuşa bir daha bastık. O basış şut, pas ya da orta olur mu? Topu görüp basınca ilk basış komut mu?
// İki bilgisayar: gerçek klavye ve kol (Controls), Duel.sample, Session (tanışma, ölçülen gecikme, deneme, maç, rövanş), Lockstep, Sim. Yalnız hat ve zaman uydurmadır, ağa çıkılmaz. Tuş, basanın ekranına göre milisaniyeyle iner
// 1 hatlar ve ekranlar  2 maçın içinde değişen gecikme  3 donan hat ve duraklatma: maç dururken topu gören gerçekten görmüştür  4 rövanş ve kayıt
// Her görmeden basışın ikizi vardır: basanın ekranındaki maçın kopyası, aynı karede aynı tuş, ama tek bilgisayarda. Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { registerHooks } from 'node:module';
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import type { Sim } from '../src/game/sim.ts';
import { newInput, type Input } from '../src/game/types.ts';
import { copy, Flow } from '../src/net/flow.ts';
import { decode, digest, encode, FRAME, latch, newHands, STEP } from '../src/net/frames.ts';
import { deal, type Choice } from '../src/net/pact.ts';
import { Session } from '../src/net/session.ts';

registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
const { Duel } = await import('../src/net/duel.ts');

type Key = string | number; type Seat = 0 | 1; const SEATS: readonly Seat[] = [0, 1], MS = STEP * 1000;
/** topla da topsuz da işi olan tuşlar, ve topla verdikleri komut */
interface Button { key: Key; name: string; want: string }
const BUTTONS: readonly Button[] = [{ key: 'KeyD', name: 'klavye D', want: 'shoot' }, { key: 'KeyA', name: 'klavye A', want: 'lob' }, { key: 0, name: 'kol A', want: 'pass' }, { key: 1, name: 'kol B', want: 'shoot' }, { key: 2, name: 'kol X', want: 'shoot' }];
/** top ekranda bizim olduktan kaç ms sonra basılır: 0,2 saniyeden önce kimse görmüş olamaz */
const UNSEEN = [33, 67, 100, 133, 167], SEEN = [234, 300, 500];

let bad = 0; const began = performance.now(), head = (t: string) => console.log(`\n${t}  [${((performance.now() - began) / 1000).toFixed(1)} s]`), info = (t: string) => console.log(`  bilgi   ${t}`);
const check = (name: string, ok: boolean, what: string, odd: readonly string[] = []) => { if (!ok) bad++; console.log(`  ${ok ? 'ok     ' : 'KIRMIZI'} ${name}  (${what})`); for (const o of odd.slice(0, 4)) console.log(`          ${o}`); };

// ------------------------------------------------------------------ eller
type Ears = Record<string, (e: object) => void>; let ears: Ears = {}, plugged: object[] = [], dice = 1;
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: (a: Uint32Array) => { a[0] = dice++; return a; } }, configurable: true });      // maçın zarını Session buradan alır: her çalıştırmada aynı
const ARROWS: readonly (readonly [kb: string, pad: number, x: number, z: number])[] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];

/** bir kişi, önünde klavye ve kol */
class Hands {
  readonly C: Controls; private ears: Ears = {}; private held = new Set<Key>(); private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor() { ears = this.ears; this.C = new Controls(); }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  steer(b: Button, x: number, z: number) { const l = Math.hypot(x, z) || 1; for (const [kb, pad, a, c] of ARROWS) this.key(typeof b.key === 'string' ? kb : pad, (x * a + z * c) / l > 0.38); }
  free() { for (const k of [...this.held]) this.key(k, false); }
  poll(dt: number): Input { plugged = [this.pad]; this.C.poll(dt); return this.C.I; }
}

// ------------------------------------------------------------------ zaman, hat, iki bilgisayar
class World {
  t = 0; private jobs: { t: number; run: () => void }[] = [];
  at(t: number, run: () => void) { const J = this.jobs; let i = J.length; while (i && J[i - 1].t > t) i--; J.splice(i, 0, { t, run }); }
  until(end: number, stop: () => boolean) { const J = this.jobs; while (J.length && J[0].t <= end && !stop()) { const j = J.shift()!; this.t = j.t; j.run(); } }
}
/** sırayı koruyan bir hat, tek yöne `ms`; ölüyken her şeyi saklar */
interface Line { ms: number; dead: boolean }
const written = (I: Input) => { const h = newHands(); latch(h, I); return encode(h); };

class Machine {
  readonly s: Session; readonly H = new Hands(); readonly late: string[] = []; /** iki makinede de aynı adımdan önce kurulan sahneler */ jobs = new Map<number, (S: Sim) => void>(); /** resimden önce: bakar ve basar */ play: (() => void) | null = null;
  /** basış Session'a sorulmadan, olduğu gibi gider */ raw = false; /** her adımdan sonra maçın özeti, ve o adıma verilen tuşlar */ marks: string[] = []; given: string[] = [];
  /** topu söktüğümüz adım; sonraki basışın duyulduğu adım, dönüştüğü komut ya da vuruş, ve onun adımı */ won = -1; heard = -1; cmd = ''; asked = -1; /** basılan andan beri */ private after = false;
  private S: Sim | null = null; private last = -1; private duel: { s: Session; still: Input } | null = null; private w: World; readonly hz: number;
  constructor(w: World, seat: Seat, hz: number, half: number, send: (t: string) => void) {
    const choice: Choice = { home: 0, away: 3, lines: ['4-4-2', '4-4-2'], half, sky: 0, time: 'day', draw: 'draw' }; this.w = w; this.hz = hz;
    this.s = new Session({ host: !seat, send, close() {} }, { choice: () => choice, auto: () => false, clock: () => w.t, changed() {} });
  }
  get tick() { return this.s.net?.tick ?? 0; } get me() { return this.s.S!.people.all[this.s.seat]; }
  /** bir resim, app.ts'teki gibi */
  frame() {
    const { s, H, w } = this, dt = this.last < 0 ? 0 : (w.t - this.last) / 1000; this.last = w.t; s.tick(true); if (s.stage === 'card' && !s.yes[s.seat]) s.ready(); if (!s.live) return;
    if (this.S !== s.S) { this.S = s.S; this.marks = []; this.given = []; this.jobs.clear(); this.duel = { s, still: newInput() }; H.C.locked = true; H.C.ball = () => this.me.onBall; }
    this.play?.(); const I = H.poll(dt); if (this.raw) s.net!.sample(I, w.t); else Duel.prototype.sample.call(this.duel as never, I, false); H.C.used(); s.time(dt); while (s.step(() => this.jobs.get(this.tick)?.(s.S!))) this.look();
  }
  /** buradan sonrası yeni basışındır */ listen() { this.heard = this.asked = -1; this.cmd = ''; this.after = true; }
  forget() { this.won = -1; this.listen(); this.after = false; this.play = null; this.raw = false; this.H.free(); }
  private look() {
    const { s, tick } = this, S = s.S!, I = s.given[s.seat], { man, wants } = this.me; this.marks.push(digest(S)); this.given.push(s.given.map(written).join('')); if (this.won < 0 && S.events.some((e) => e.e === 'steal' && e.p === man)) this.won = tick;
    if (!this.after) return; if (this.heard < 0 && (I.tackle.pressed || I.slide.pressed)) this.heard = tick; if (this.cmd) return; for (const e of S.events) if (e.e === 'kick' && e.p === man) this.cmd = e.kind; if (wants) this.cmd = wants; if (this.cmd) this.asked = tick;
  }
}

/** Orta saha, yalnız iki kişi: rakip bir saniyedir topla durur, bizimki bir adım önünde. Topu sökmek zara kalır, `v` hangi zar olduğunu söyler */
const scene = (seat: Seat, v: number) => (S: Sim) => {
  const R = new Rng(v * 7 + 1), d = S.dir[seat], x = R.range(-3, 3), z = R.range(-9, 9), put = (id: number, px: number, pz: number) => { const p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: px * d, z: pz, face: (S.dir[p.team] * Math.PI) / 2, think: 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p; };
  S.rng.s = v * 977 + 5; S.set = null; S.setPhase('play'); S.time = 5; S.sinceKick = 1; S.rules.cards.length = 0; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; p.yellow = p.fouls = 0; }
  for (const t of SEATS) for (const [i, w] of [[1, -31], [4, 31]]) put(t * 11 + i, t === seat ? -48.5 : 48.5, w).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  const foe = put((1 - seat) * 11 + 9, x, z), me = put(seat * 11 + 9, x - R.range(1.2, 1.9), z + R.range(-0.7, 0.7)); for (const c of S.people.all) { c.clear(); c.man = c.seat === seat ? me : foe; }
  S.putBall(foe.x + Math.sin(foe.face) * 0.5, foe.z + Math.cos(foe.face) * 0.5); S.ball.lastTeam = foe.team; S.gain(foe); foe.ownT = 1; S.sinceKick = 1; S.events.length = 0;
};

interface Try { seat: Seat; b: Button; v: number; /** ms, ekranda top bizim olduktan sonra */ wait: number; raw?: boolean; /** maç, o basmadan önce durur ve durmuşken ya da sürer sürmez basar */ stop?: 'hat' | 'duraklatma' }
interface Did { /** basış neye dönüştü, '' = hiçbir şeye */ cmd: string; /** tek bilgisayarda neye dönüşürdü */ twin: string; /** top ayağımızda kaldı, yoksa sekip açıldı */ stands: boolean; delay: number; /** rakip topu yitireli kaç adım oldu: basanın ekranında, basış duyulduğunda */ on: number; heard: number; /** duyulduğu adımda komut oldu */ atOnce: boolean; text: string }
const SPARE = new Hands();

class Net {
  readonly w = new World(); readonly line: Line; readonly m: readonly [Machine, Machine]; /** topu söken zarlar, bkz. `dice` */ private good = new Map<string, number[]>();
  constructor(ms: number, hz: readonly [number, number] = [60, 60], half = 600) {
    const { w } = this, line = (this.line = { ms, dead: false }), send = (seat: Seat) => (t: string) => { if (line.dead) this.m[seat].late.push(t); else w.at(w.t + line.ms, () => this.m[1 - seat].s.receive(t)); }, make = (seat: Seat) => new Machine(w, seat, hz[seat], half, (t) => (this.m ? send(seat)(t) : w.at(ms, () => send(seat)(t)))); this.m = [make(0), make(1)];
    this.m.forEach((m, i) => { const go = () => { m.frame(); w.at(w.t + 1000 / m.hz, go); }; w.at(i * 5, go); }); this.begin();
  }
  /** ikisi de sahada, ilk saniye geçti */ begin() { this.run('başlangıç', () => this.m.every((m) => m.s.live && m.tick > 60), 30000); this.good.clear(); }
  run(what: string, stop: () => boolean, most = 6000) { this.w.until(this.w.t + most, stop); const why = this.m.map((m) => m.s.why).filter(Boolean); if (why.length || !stop()) throw new Error(`${what}: ${why.join('/') || 'olmadı'}`); }
  /** hat geri gelir: saklananlar yola çıkar */ back() { this.line.dead = false; for (const m of this.m) for (const t of m.late.splice(0)) this.w.at(this.w.t + this.line.ms, () => this.m[1 - m.s.seat].s.receive(t)); }
  /** bir makinenin gördüğü öteki makinenin gördüğü mü: ayrılan ilk adım, -1 = hiç */
  get split() { const [a, b] = this.m.map((m) => m.marks), n = Math.min(a.length, b.length); return a.slice(0, n).findIndex((x, i) => x !== b[i]); }

  /** Hamle, sonra `wait` ms geçince aynı ya da başka bir savunma tuşu. null = hamle topu sökmedi */
  try({ seat, b, v, wait, raw = false, stop }: Try): Did | null {
    const { w, line } = this, M = this.m[seat], O = this.m[1 - seat], { H } = M, S = M.s.S!, d = S.dir[seat], at = Math.max(...this.m.map((m) => m.tick)) + 2, hit: Key = typeof b.key === 'string' ? 'KeyD' : 0; for (const m of this.m) { m.forget(); m.jobs.set(at, scene(seat, v)); } M.raw = raw; this.run('sahne', () => this.m.every((m) => m.tick > at));
    const t = w.t; M.play = () => { const p = M.me.man; H.steer(b, S.ball.x - p.x, S.ball.z - p.z); H.key(hit, w.t >= t + 100 && w.t < t + 170); }; this.run('hamle', () => M.won >= 0 || w.t > t + 1100); if (M.won < 0 || S.phase !== 'play') { M.forget(); return null; }
    let shown = -1, first = 0, pressed = -1, held = 0, on = 0; const twin: Sim[] = [], stands = S.ball.owner === M.me.man;
    M.play = () => {
      const now = w.t; if (shown < 0) { shown = now; first = M.tick; if (!raw && !stop) twin.push(copy(S)); } H.steer(b, d, 0); if (hit !== b.key) H.key(hit, false); const past = now - shown;
      if (stop === 'hat' && pressed < 0) line.dead = past >= 50; if (stop === 'duraklatma' && pressed < 0) O.s.pause(past >= 30 && past < 600);
      if (pressed < 0 && past >= wait && (stop !== 'duraklatma' || !M.s.held.some(Boolean))) { pressed = now; held = M.tick - first; on = M.tick + 1 - M.won; M.listen(); } H.key(b.key, pressed >= 0 && now < pressed + 90); if (stop === 'hat' && pressed >= 0 && now > pressed + 90 && line.dead) this.back();
    };
    this.run('basış', () => pressed >= 0 && M.heard >= 0 && M.tick >= M.heard + 12); const { heard, cmd, asked, won } = M, delay = M.s.net!.delay, alone = twin.length ? this.alone(twin[0], seat, b, held) : ''; M.forget(); this.run('eller', () => M.tick >= heard + 14);
    return { cmd, twin: alone, stands, delay, on, heard: heard - won, atOnce: asked === heard, text: `P${seat + 1} ${b.name}, zar ${v}, +${wait} ms, gecikme ${delay}: ${cmd || 'hiç'}, ekranda ${on}. duyulunca ${heard - won}. adım${raw || stop ? '' : `, tek bilgisayarda ${alone || 'hiç'}`}` };
  }
  /** aynı maç aynı andan sonra tek bilgisayarda: `held` adım sonra aynı tuş, gecikmesiz */
  private alone(S: Sim, seat: Seat, b: Button, held: number): string {
    const H = SPARE, idle = newInput(), me = S.people.all[seat]; H.free(); H.C.locked = true; H.C.ball = () => me.onBall; H.poll(STEP); H.C.used();
    for (let i = 0; i < held + 12; i++) { H.steer(b, S.dir[seat], 0); H.key(b.key, i >= held && i < held + 5); const I = H.poll(STEP); S.events.length = 0; S.step(STEP, seat ? [idle, I] : [I, idle]); H.C.used(); if (i >= held) for (const e of S.events) if (e.e === 'kick' && e.p === me.man) return e.kind; if (i >= held && me.wants) return me.wants; } return '';
  }
  /** topu söken zarlar, bu kişi ve bu aygıtla */
  dice(seat: Seat, b: Button, n: number): number[] { const id = `${seat} ${typeof b.key}`; let L = this.good.get(id); if (!L) { L = []; for (let v = 0; v < 40 && L.length < n; v++) if (this.try({ seat, b, v, wait: 33, raw: true })) L.push(v); this.good.set(id, L); } return L; }
  /** herkes, her tuş, her bekleyiş */
  all(waits: readonly number[], n: number, more: Partial<Try> = {}, buttons = BUTTONS): Did[] { return SEATS.flatMap((seat) => buttons.flatMap((b) => this.dice(seat, b, n).flatMap((v) => waits.map((wait) => this.try({ seat, b, v, wait, ...more }))))).filter((x) => x !== null); }
}
const span = (L: readonly number[]) => { const a = Math.min(...L), b = Math.max(...L); return a === b ? `${a}` : `${a}-${b}`; }, asked = (L: readonly Did[]) => L.filter((x) => x.cmd), texts = (L: readonly Did[]) => L.map((x) => x.text), wants = new Set(BUTTONS.map((b) => b.want));
/** Rakip topu yitireli bu kadar adım olana dek kimse görmüş sayılmaz (control.ts, duels). Yavaş ekranda birkaç adım tek resimde gelir: oradaki son bekleyiş bazen bir adım sonraya düşer, ve o basış görülmüştür */
const BLIND = 12, early = (L: readonly Did[]) => L.filter((x) => x.on <= BLIND);
/** görmeden basılan komut olmaz, ikizinde de; görüp basılan duyulduğu adımda komuttur */
function judge(name: string, soon: readonly Did[], seen: readonly Did[], least: number) {
  const blind = early(soon), wild = asked(blind), apart = soon.filter((x) => x.cmd !== x.twin), own = seen.filter((x) => x.stands), mute = own.filter((x) => !wants.has(x.cmd) || !x.atOnce);
  check(`${name}: görmeden yinelenen hamle topa komut olmaz`, blind.length >= least && !wild.length, `${wild.length}/${blind.length}`, texts(wild)); check(`${name}: tek bilgisayarda da aynı`, !apart.length, `ayrılan ${apart.length}/${soon.length}`, texts(apart));
  check(`${name}: topu görüp basanın ilk basışı, duyulduğu adımda komuttur`, own.length >= least / 4 && !mute.length, `${own.length - mute.length}/${own.length}`, texts(mute));
}

// ================================================================== ölçüler
head('1. HATLAR VE EKRANLAR');
let kept: Net | null = null, wild = 0; for (const [ms, hz] of [[10, [60, 60]], [45, [60, 60]], [110, [144, 60]], [145, [30, 144]]] as const) {
  const N = new Net(ms, hz), raw = N.all(UNSEEN, 3, { raw: true }), blind = N.all(UNSEEN, 3), seen = N.all(SEEN, 3), name = `${ms} ms, ${hz.join('/')} Hz, gecikme ${span([...raw, ...blind, ...seen].map((x) => x.delay))}`; wild += asked(raw).length;
  info(`${name}: basış olduğu gibi gönderilse komut olan ${asked(raw).length}/${raw.length}`); judge(name, blind, seen, 60); check(`${name}: iki uç her adımda aynı maç`, N.split < 0, N.split < 0 ? `${Math.min(...N.m.map((m) => m.marks.length))} adım` : `adım ${N.split}`); if (ms === 45) kept = N;
}
check('ölçü olayı yakalar: olduğu gibi gönderilen basış istemsiz komut olur', wild > 40, `${wild}`);

head('2. MAÇIN İÇİNDE DEĞİŞEN GECİKME');
{
  const N = new Net(10), two = BUTTONS.filter((b) => b.key === 'KeyD' || b.key === 0), blind: Did[] = [], seen: Did[] = []; for (const ms of [10, 60, 105, 20]) { N.line.ms = ms; for (let i = 0; i < 3; i++) { blind.push(...N.all([67, 133, 167], 2, {}, two)); seen.push(...N.all([300, 500], 2, {}, two)); } }
  const delays = new Set([...blind, ...seen].map((x) => x.delay)); check('gecikme gerçekten değişti', delays.size > 3, [...delays].join(' → ')); judge('değişen gecikme', blind, seen, 60); check('değişen gecikme: iki uç her adımda aynı maç', N.split < 0, `${N.m[0].marks.length} adım`);
}

head('3. DONAN HAT, DURAKLATMA');
for (const [stop, wait] of [['hat', 600], ['duraklatma', 600]] as const) {
  // maçın saatiyle daha görülmemiş, ama basan durmuş ekranda topu yarım saniyedir görüyor
  const N = new Net(70), short = early(N.all([wait], 6, { stop })).filter((x) => x.stands && x.heard > BLIND), mute = short.filter((x) => !wants.has(x.cmd) || !x.atOnce);
  check(`${stop}: maç dururken topu görüp basan komut verir`, short.length > 10 && !mute.length, `${short.length - mute.length}/${short.length}, ekranda ${span(short.map((x) => x.on))}. adım`, texts(mute)); const blind = early(N.all([100, 167], 2)); check(`${stop}: sonra yine görmeden basılan komut olmaz`, blind.length > 20 && !asked(blind).length, `${asked(blind).length}/${blind.length}`, texts(asked(blind))); check(`${stop}: iki uç her adımda aynı maç`, N.split < 0, `${N.m[0].marks.length} adım`);
}

head('4. RÖVANŞ VE KAYIT');
{
  const N = new Net(45, [60, 60], 20); N.run('ilk maç', () => N.m.every((m) => m.s.stage === 'over'), 200000); const id = N.m[0].s.terms!.id; for (const m of N.m) m.s.ready(); N.begin();
  judge(`${id + 1}. maç`, N.all(UNSEEN, 3), N.all(SEEN, 3), 60); check('rövanş: iki uç her adımda aynı maç', N.split < 0 && N.m[0].s.terms!.id === id + 1, `${N.m[0].marks.length} adım`);
}
{
  // ağda oynanan maçın yazılan tuşları: aynı sahneler, aynı kareler, ağ yok
  const [a] = kept!.m, S = deal(a.s.terms!), flow = new Flow(), pair: [Input, Input] = [newInput(), newInput()]; for (const c of S.people.all) c.auto = false; let odd = -1, n = 0;
  for (; n < a.given.length && odd < 0; n++) { for (const i of SEATS) decode(a.given[n].slice(i * FRAME, (i + 1) * FRAME), pair[i]); S.events.length = 0; a.jobs.get(n + 1)?.(S); flow.before(S); S.step(STEP, pair); flow.after(S); if (digest(S) !== a.marks[n]) odd = n; } check('kaydedilen tuşlarla ağsız oynanan maç aynı maç', odd < 0 && n > 1000, odd < 0 ? `${n} adım` : `adım ${odd}`);
}
console.log(bad ? `\n${bad} KIRMIZI` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
