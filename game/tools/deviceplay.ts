// node --experimental-transform-types tools/deviceplay.ts - aynı oyuncu kararları klavyeden ve koldan aynı oyunu verir mi, birinci ve ikinci kişide de?
// Her basış gerçek yoldan gider: tuş ya da düğme → Controls.poll → Sim.step. Karşılıklı maçlardan alınan bir an iki kez yaşanır: aynı kişi, aynı an, aynı parmaklar, yalnız elindeki aygıt başka.
// Zarlar oyunun kendi zarlarıdır. İki koşu aygıt yüzünden ayrılmadıkça sayı sayı aynı kalır, o yüzden kesin komutlarda sınır sıfırdır ve hiçbir tohuma bağlı değildir.
// 1 tuştan komuta  2 kesin komutlar  3 iki anlamlı tuşlar  4 yön krizi ve çubuk  5 P1 - P2  6 bütün maçlar  7 maç ortasında aygıt  8 aynı takım
// Kesin = tuşun o anda tek anlamı var. İki anlamlı = topa ve rakibe başka şey diyen tuş: klavyede D şut ve hamle, A orta ve kayma; Klasik kolda B şut ve hamle, A orta ve kayma.
// KIRMIZI: kesin komutta tek bir fark, görülemeyecek kadar yeni bir değişiklikte ters anlam, ya da şansın Z katını aşan üstünlük; çıkış kodu 1.
// FARK: iki anlamlı tuş ya da çubuk iki aygıtta ölçülür biçimde başka davranır; sonda toplanır, çıkış kodunu değiştirmez. eş = fark şanstan ayrılmıyor
import { Binds, type Dev } from '../src/core/binds.ts';
import { Controls, type Act } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { look, xg } from '../src/game/chance.ts';
import type { Control } from '../src/game/control.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import type { BtnName, Ev, Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';

const DT = 1 / 60, hyp = Math.hypot, began = performance.now();
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0.2 s), oyun da aynı süreyi tanır (BLIND, control.ts) */ const SEEN = 12;
/** şans bu kadar standart hatayı binde birden seyrek aşar */ const Z = 3.3;
/** ilk tohum. Başka maçlarla yinelemek için: tools/deviceplay.ts 1000. Gerçek bir üstünlük orada da görünür */ const FROM = Number(process.argv[2] ?? 300);
let red = 0; const gaps: string[] = [];
const line = (sign: string, name: string, info: unknown = '') => console.log(`  ${sign.padEnd(7)} ${name}${info === '' ? '' : `  (${info})`}`), tell = (t: string) => console.log(`          ${t}`);
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) red++; line(ok ? 'ok' : 'KIRMIZI', name, info); };
const clock = () => `${((performance.now() - began) / 1000).toFixed(1)} s`, head = (t: string) => console.log(`\n${t}  [${clock()}]`);
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0), mean = (a: readonly number[]) => sum(a) / (a.length || 1), pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`;
const middle = (a: readonly number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN;
const tally = (L: readonly string[]) => { const m = new Map<string, number>(); for (const x of L) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'yok'; };
/** Eşli farkların ortalaması kaç standart hata, 0 = hiç fark yok. Az çiftte hatanın kendisi de belirsizdir: Student t normal dağılımdaki karşılığına çevrilir (Wallace), ki Z her örnek sayısında aynı şeyi söylesin */
const sigma = (d: readonly number[]) => { const n = d.length - 1, m = mean(d), v = sum(d.map((x) => (x - m) ** 2)) / Math.max(1, n); return n > 0 && v ? (Math.sign(m) * Math.sqrt(n * Math.log(1 + (m * m * d.length) / v / n)) * (8 * n + 1)) / (8 * n + 3) : 0; };
/** Aynı anlarda klavyede ve kolda oldu mu? Yalnız birinde olanlar yarışır */
function compare(name: string, kb: readonly boolean[], pad: readonly boolean[]) {
  const a = kb.filter((v, i) => v && !pad[i]).length, b = pad.filter((v, i) => v && !kb[i]).length, far = Math.abs(a - b) > Z * Math.sqrt(a + b), info = `klavye ${pc(kb.filter(Boolean).length, kb.length)}, kol ${pc(pad.filter(Boolean).length, pad.length)}, ${kb.length} çift`; line(far ? 'FARK' : 'eş', name, info); if (far) gaps.push(`${name}: ${info}`);
}

// ------------------------------------------------------------------ masa: bir klavye, iki kol, gerçek Controls
type Place = 'kp' | 'pk' | 'pp'; type Style = 'dpad' | 'stick'; type Ears = Record<string, (e: object) => void>; type Pad = ReturnType<typeof newPad>;
let ears: Ears = {}, plugged: (Pad | null)[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const newPad = (index: number) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const ARROWS: readonly (readonly [key: string, button: number, x: number, z: number])[] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];

/** parmakların bir karede yaptığı: yön, depar ve en çok bir komut */
interface Wish { x: number; z: number; run?: boolean; cmd?: Act | '' }
const REST: Wish = { x: 0, z: 0 };

/** Kim neyi tutuyor: k = klavye, p = kol, önce birinci kişi. Oyun klavyeyi ikinci kişiye yalnız kolu kopunca verir, burada da öyle alınır */
class Desk {
  readonly C: Controls; readonly B = new Binds(); private pads: (Pad | null)[]; private style: Style; private heard: Ears = {}; private down = new Set<string>(); private cmd: (Act | '')[] = ['', ''];
  constructor(place: Place, S: Sim | null = null, style: Style = 'dpad') {
    ears = this.heard; const C = (this.C = new Controls()), { B } = this; this.style = style; this.pads = place === 'kp' ? [newPad(0)] : [newPad(0), newPad(1)]; C.wear(B.keyMap, B.fit(0), B.fit(1)); C.people = 2; C.layout = place === 'kp' ? 'kb+pad' : 'pad+pad'; if (S) C.ball = (n) => !!S.people.all[n]?.onBall;
    this.poll(); this.poll(); C.locked = true; if (place === 'pk') { this.pull(1); C.keyboard(1); } C.rest(); this.poll(); C.used();
  }
  poll(dt = DT) { plugged = this.pads; this.C.poll(dt); }
  dev(seat: number): Dev { return this.C.seats[seat].device; }
  /** kolun kablosunu çeker: üstünde ne basılıysa oyun bir daha haber almaz */
  pull(seat: number): number { const n = this.C.seats[seat].pad; this.pads[n] = null; this.cmd[seat] = ''; this.poll(0); return n; }
  plug(n: number) { this.pads[n] = newPad(n); this.poll(0); }
  /** pencere odağı yitirir: klavyede basılı ne varsa bırakılmış sayılır */
  blur(seat: number) { this.down.clear(); this.cmd[seat] = ''; this.heard.blur({}); this.poll(0); }
  key(code: string, on: boolean) { if (on === this.down.has(code)) return; if (on) this.down.add(code); else this.down.delete(code); this.heard[on ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} }); }
  private push(seat: number, button: number, on: boolean) { const p = this.pads[this.C.seats[seat].pad]; if (p) Object.assign(p.buttons[button], { pressed: on, value: +on }); }
  /** oyuncunun ayarındaki tuş: atama değişirse sınama da onunla değişir */
  press(seat: number, act: Act, on: boolean) {
    const dev = this.dev(seat);
    // For a scripted Q press, use the matching shoulder button at the instant of the press.
    // The player may have lost possession since the start of the run.
    if (dev === 'pad' && act === 'change') {
      if (!on || this.C.ball(seat)) this.press(seat, 'trick', on);
      if (!on || !this.C.ball(seat)) this.press(seat, 'switch', on);
      return;
    }
    const { key } = this.B.find(dev, act, seat);
    if (dev === 'kb') this.key(key, on); else this.push(seat, +key, on);
  }
  /** ok ve yön tuşu istenen yöne en yakın sekizde biri gösterir, çubuk tam o yönü */
  steer(seat: number, x: number, z: number) {
    const l = hyp(x, z), on = (a: number, b: number) => l > 0 && (x * a + z * b) / l > 0.38; if (this.dev(seat) === 'kb') { for (const [key, , a, b] of ARROWS) this.key(key, on(a, b)); return; }
    if (this.style === 'dpad') { for (const [, button, a, b] of ARROWS) this.push(seat, button, on(a, b)); return; } const p = this.pads[this.C.seats[seat].pad], k = l > 1 ? 1 / l : 1; if (p) { p.axes[0] = x * k; p.axes[1] = z * k; }
  }
  show(seat: number, w: Wish) { this.steer(seat, w.x, w.z); this.press(seat, 'sprint', !!w.run); const next = w.cmd ?? '', was = this.cmd[seat]; if (next === was) return; if (was) this.press(seat, was, false); if (next) this.press(seat, next, true); this.cmd[seat] = next; }
  step(S: Sim): Ev[] { this.poll(); S.step(DT, this.C.seats.map((s) => s.I)); this.C.used(); return S.events.splice(0); }
}

// ------------------------------------------------------------------ makul bir oyuncu
type Seen = 'bende' | 'bana geliyor' | 'rakipte' | 'ortada' | 'durdu'; interface Spot { x: number; z: number } interface Picture extends Spot { saw: Seen; vx: number; vz: number }
const role = (S: Sim, c: Control): Seen => { const { owner: o, target } = S.ball; return S.phase !== 'play' ? 'durdu' : o ? (o === c.man ? 'bende' : o.team === c.team ? 'bana geliyor' : 'rakipte') : target === c.man ? 'bana geliyor' : 'ortada'; };
const away = (p: Spot, q: Spot) => hyp(q.x - p.x, q.z - p.z), foeOf = (S: Sim, p: Pl) => S.mates(1 - p.team).reduce((m, q) => (away(p, q) < away(p, m) ? q : m));
/** Topu ve kimde olduğunu SEEN kare geç görür, yönünü saniyede on kez biraz yanılarak düzeltir, aynı anda tek düğmeye basar. Elindeki aygıtı bilmez: iki aygıtta da aynı kararları verir */
class Mind {
  cmd: Act | '' = ''; private left = 0; private rest = 20; private n = 0; private x = 0; private z = 0; private run = false; private past: Picture[] = []; private R: Rng;
  constructor(seed: number) { this.R = new Rng(seed); }
  private press(cmd: Act, frames: number) { this.cmd = cmd; this.left = frames; }
  private aim(x: number, z: number) { const a = Math.atan2(z, x) + this.R.gauss() * 0.1; this.x = Math.cos(a); this.z = Math.sin(a); }
  step(S: Sim, c: Control): Wish {
    const { R, past } = this, p = c.man, b = S.ball, set = S.set; past.push({ saw: role(S, c), x: b.x, z: b.z, vx: b.vx, vz: b.vz }); if (past.length > SEEN + 1) past.shift(); const v = past[0], toGoal = hyp(S.goalX(c.team) - p.x, p.z);
    if (this.cmd && --this.left <= 0) { this.rest = this.cmd === 'tackle' || this.cmd === 'slide' ? R.int(18, 40) : R.int(8, 24); this.cmd = ''; } else this.rest--; const free = !this.cmd && this.rest < 0;
    if (S.pk || (set?.ready && set.taker === p && S.phase !== 'play')) { // duran top
      if (this.n++ % 20 === 0) this.aim(S.dir[c.team], R.range(-1.2, 1.2)); if (free && set?.taker === p && S.phaseT > 0.6) this.press(set.kind === 'penalty' || (set.kind === 'freekick' && toGoal < 28) ? 'shoot' : set.kind === 'corner' ? 'lob' : 'pass', R.int(6, 26));
    } else { if (this.n++ % 6 === 0 && !(this.cmd && v.saw === 'bende')) this.steer(S, p, v, toGoal); if (free) this.decide(S, p, v, toGoal); }
    return { x: this.x, z: this.z, run: this.run, cmd: this.cmd };
  }
  /** topla kaleye, yakındaki rakipten kaçarak; topsuz topun gideceği yere, rakipteyse kendi kalesi tarafından */
  private steer(S: Sim, p: Pl, v: Picture, toGoal: number) {
    if (v.saw === 'bende') { const q = foeOf(S, p), l = away(p, q) || 1, k = l < 4 ? ((4 - l) * 5) / l : 0; this.aim(S.goalX(p.team) - p.x + (p.x - q.x) * k, -p.z * (toGoal < 26 ? 1 : 0.2) + (p.z - q.z) * k * 1.6); this.run = l < 7 || toGoal < 30; return; }
    if (v.saw === 'bana geliyor') { this.aim(S.dir[p.team], -p.z / 40); return; }
    const far = away(p, v), T = Math.min(0.9, far / 9), home = v.saw === 'rakipte' ? Math.min(1.6, far * 0.4) : 0, x = v.x + v.vx * T, z = v.z + v.vz * T, own = -S.goalX(p.team), l = hyp(own - x, z) || 1; this.aim(x + ((own - x) / l) * home - p.x, z - (z / l) * home - p.z); this.run = far > 2.5;
  }
  private decide(S: Sim, p: Pl, v: Picture, toGoal: number) {
    const { R } = this, far = away(p, v), challenge = () => this.press(R.chance(0.85) ? 'tackle' : 'slide', R.int(3, 7)); switch (v.saw) {
      case 'bende': if (R.chance(0.045)) this.attack(S, p, toGoal); return;
      case 'bana geliyor': if (R.chance(0.03)) this.press(toGoal < 22 ? 'shoot' : 'pass', R.int(4, 14)); return;
      case 'rakipte': if (far < 2.6) { if (R.chance(0.1)) challenge(); } else if (far < 8 && R.chance(0.015)) this.press('tackle', R.int(25, 50)); else if (far > 14 && R.chance(0.03)) this.press('switch', R.int(3, 6)); return;
      case 'ortada': if (far < 2.6 && away(p, foeOf(S, p)) < 2 && R.chance(0.06)) challenge(); else if (far > 14 && R.chance(0.03)) this.press('switch', R.int(3, 6));      // sahipsiz topa hamle yalnız yanında rakip varken
    }
  }
  private attack(S: Sim, p: Pl, toGoal: number) {
    const { R } = this, gx = S.goalX(p.team) - p.x; if (toGoal < 23 && R.chance(0.75)) { this.aim(gx, R.range(-5, 5) - p.z); this.press('shoot', R.int(12, 36)); return; } if (Math.abs(p.z) > 13 && Math.abs(gx) < 22) { this.aim(S.dir[p.team] * 6, -p.z); this.press('lob', R.int(10, 26)); return; }
    const open = S.mates(p.team).filter((q) => q.idx && q !== p && away(p, q) > 6 && away(p, q) < 26 && S.lane(p.x, p.z, q.x, q.z, 1 - p.team) > 0.4), to = open.length ? R.pick(open) : null; if (!to || (away(p, foeOf(S, p)) < 3 && R.chance(0.3))) { this.press('trick', R.int(3, 6)); return; }
    this.aim(to.x - p.x, to.z - p.z); const how = R.next(); if (how < 0.68) this.press('pass', R.int(4, 12)); else if (how < 0.9) this.press('through', R.int(16, 26)); else this.press('lob', R.int(10, 24));
  }
}

/** bütün sahanın bir karesi tek sayıda */
const mark = (S: Sim) => {
  let h = 2166136261; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }, b = S.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vz, b.owner?.id ?? -1, b.target?.id ?? -1, S.rng.s, S.score[0], S.score[1]]) add(v);
  for (const c of S.people.all) { add(c.man.id); add(c.charge); } for (const p of S.ps) { add(p.x); add(p.z); add(p.face); add(p.t); } return h;
};
/** iki koşunun ayrıldığı ilk kare, -1 = hiç */
const parted = (a: readonly number[], b: readonly number[]) => { const i = a.findIndex((v, k) => v !== b[k]); return i < 0 && a.length !== b.length ? Math.min(a.length, b.length) : i; };

const KICK: Record<string, string> = { pass: 'pas', header: 'kafa', gkthrow: 'pas', throwin: 'pas', through: 'ara pası', lob: 'orta', cross: 'orta', chip: 'orta', shot: 'şut', volley: 'şut', bicycle: 'şut', clear: 'şut', gkkick: 'degaj' }, MOVE: Record<string, string> = { charge: 'hamle', slide: 'kayma', trick: 'çalım' };
const PLAYS = ['pas', 'ara pası', 'orta', 'şut'], CHALLENGES = ['hamle', 'baskı', 'kayma'];
interface Did { t: number; what: string; to: Pl | null }
/** bir kişinin adamının başladığı her iş, karesiyle */
class Diary {
  readonly did: Did[] = []; private c: Control; private man: Pl; private was: string; private hunted = false; private n = 0;
  constructor(c: Control) { this.c = c; this.man = c.man; this.was = c.man.state; }
  look(ev: readonly Ev[]) {
    const { c, man, did, n: t } = this; for (const e of ev) if (e.e === 'kick' && (e.p === man || e.p === c.man)) did.push({ t, what: KICK[e.kind], to: e.p.kick?.target ?? null });
    if (man.state !== this.was && MOVE[man.state]) did.push({ t, what: MOVE[man.state], to: null }); if (c.hunts && !this.hunted) did.push({ t, what: 'baskı', to: null }); this.hunted = c.hunts; this.man = c.man; this.was = c.man.state; this.n++;
  }
  first(from = 0): Did | null { return this.did.find((d) => d.t >= from) ?? null; }
}
/** bu komuttan beklenen işler; başka her iş tuşun öbür anlamıdır */
const WANTED: Partial<Record<Act, readonly string[]>> = { pass: ['pas', 'kafa'], through: ['ara pası', 'pas', 'kafa'], shoot: ['şut', 'kafa', 'degaj'], lob: ['orta', 'kafa', 'pas', 'degaj'], trick: ['çalım'], tackle: ['hamle', 'baskı'], slide: ['kayma'] };

// ------------------------------------------------------------------ maç
interface Press { at: number; seat: number; dev: Dev; cmd: Act; real: Seen; diary: Diary }
/** meant = şut komutuyla kaleye şutların xG'si, loose = hamle tuşundan ya da başka bir basıştan çıkanlarınki; hepsi P1, P2 */
interface Match { S: Sim; marks: number[]; presses: Press[]; meant: number[]; loose: number[]; steals: number[] }
type Watch = (S: Sim, minds: Mind[], ev: Ev[]) => void;
/** oyunun simülasyon çevresinde yaptığı: golden sonra santra, devrede devam */ const usher = (S: Sim) => { if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); };
function match(seed: number, place: Place, style: Style, each?: Watch): Match {
  const S = new Sim({ half: 45, difficulty: 0.76, seed, human: true, draw: true, seats: [0, 1] }, [0.8, 0.8]), D = new Desk(place, S, style), minds = [new Mind(seed * 7 + 1), new Mind(seed * 7 + 2)], M: Match = { S, marks: [], presses: [], meant: [0, 0], loose: [0, 0], steals: [0, 0] }, open: (Press | null)[] = [null, null]; S.setPhase('kickoff');
  for (let t = 0; t < 60 * 400 && S.phase !== 'full'; t++) {
    S.people.all.forEach((c, i) => { const m = minds[i], was = m.cmd, w = m.step(S, c); if (m.cmd && !was) M.presses.push((open[i] = { at: t, seat: i, dev: D.dev(i), cmd: m.cmd, real: role(S, c), diary: new Diary(c) })); D.show(i, w); });
    const ev = D.step(S); for (const e of ev) { if (e.e === 'steal') M.steals[e.p.team]++; if (e.e === 'kick' && S.ball.shot?.by === e.p) (open[e.p.team]?.cmd === 'shoot' ? M.meant : M.loose)[e.p.team] += xg(look(S, e.p)); }
    open.forEach((o, i) => { o?.diary.look(ev); if (o && t - o.at > 70) open[i] = null; }); M.marks.push(mark(S)); each?.(S, minds, ev); usher(S);
  }
  return M;
}

// ------------------------------------------------------------------ bir an, iki aygıt
/** boş, baskı = top ayağında, rakip uzakta ya da dibinde; gelen = pas yolda; rakip = rakip topla yanında; ortada = sahipsiz, ikisi de yakın; kayıp = bildiği topu bu karede kaptırdı; kazanç = kendi hamlesi topu bu karede söktü.
 *  Son ikisi kale önlerinde alınmaz: orada topa değen her ayak doğrudur (Control.duels) */
type Kind = 'boş' | 'baskı' | 'gelen' | 'rakip' | 'ortada' | 'kayıp' | 'kazanç';
interface Moment { id: string; kind: Kind; seat: Side; S: Sim; minds: Mind[] }
const POOL: Moment[] = [], of = (...K: Kind[]) => POOL.filter((m) => K.includes(m.kind)), EACH = 2;
/** Oynanan bir maçtan anlar toplar: kimsenin parmağı düğmede değil, her türden en çok EACH tane, ki hepsi birbirine benzemesin. Kaptırılan ve sökülen toplar seyrektir: onların iki katı alınır, `rare` ise yalnız onlar */
function gather(name: string, rare: boolean): Watch {
  const last = new Map<Kind, number>(), got = new Map<Kind, number>(), had = [-999, -999]; let t = 0, owner: Pl | null = null, since = 0;
  return (S, minds, ev) => {
    t++; const o = S.ball.owner, was = owner, knew = t - since > SEEN; if (o !== was) since = t; owner = o; if (o) had[o.team] = t; if (S.phase !== 'play' || S.pk || S.ball.y > 0.6 || minds.some((m) => m.cmd) || S.people.all.some((c) => c.charging || c.buf)) return;
    for (const c of S.people.all) {
      const p = c.man, far = away(p, S.ball), fresh = t - had[1 - c.team] < 2 * SEEN, field = Math.abs(p.x) < F.HX - 20; let kind: Kind | '' = '';
      if (!p.idx) continue; if (was === p && o !== p && !ev.some((e) => e.e === 'kick')) kind = knew && field ? 'kayıp' : ''; else if (ev.some((e) => e.e === 'steal' && e.p === p)) kind = field ? 'kazanç' : ''; else if (p.state !== 'move') continue;
      else if (o === p) { const near = away(p, foeOf(S, p)); kind = fresh ? '' : near < 2.4 ? 'baskı' : near > 4 ? 'boş' : ''; } else if (o) kind = o.team !== c.team && o.idx && far < 3 ? 'rakip' : ''; else if (S.ball.target === p) kind = far > 4 && !fresh ? 'gelen' : ''; else if (!S.ball.target && S.people.all.every((q) => away(q.man, S.ball) < 7)) kind = 'ortada';
      const seldom = kind === 'kayıp' || kind === 'kazanç'; if (!kind || (rare && !seldom) || t - (last.get(kind) ?? -999) < 90 || (got.get(kind) ?? 0) >= (seldom ? 2 * EACH : EACH)) continue;
      last.set(kind, t); got.set(kind, (got.get(kind) ?? 0) + 1); POOL.push({ id: `${name}, kare ${t}, P${c.seat + 1}`, kind, seat: c.seat as Side, ...copy({ S, minds }) });
    }
  };
}

/** ne zaman ne yapılır: t = andan beri geçen kare, c = kişi */ type Order = (t: number, S: Sim, c: Control) => Wish;
interface Run { S: Sim; c: Control; me: Pl; marks: number[]; diary: Diary; foul: boolean; /** adamının yeri ve hızı, her karede */ path: { x: number; z: number; vx: number }[] }
/** before = karenin başında, daha kimse basmadan; also = düğmelerden sonra araya giren parmak */
interface How { style?: Style; steps?: number; before?: (t: number, D: Desk) => void; also?: (t: number, D: Desk) => void }
function live(m: Moment, place: Place, order: Order, { style = 'dpad', steps = 60, before, also }: How = {}): Run {
  const { S, minds } = copy({ S: m.S, minds: m.minds }), D = new Desk(place, S, style), c = S.people.all[m.seat], other = S.people.all[1 - m.seat], me = c.man, r: Run = { S, c, me, marks: [], diary: new Diary(c), foul: false, path: [] };
  for (let t = 0; t < steps && S.phase === 'play'; t++) { before?.(t, D); D.show(m.seat, order(t, S, c)); D.show(1 - m.seat, minds[1 - m.seat].step(S, other)); also?.(t, D); const ev = D.step(S); r.diary.look(ev); r.foul ||= ev.some((e) => e.e === 'foul' && e.by === me); r.marks.push(mark(S)); r.path.push({ x: me.x, z: me.z, vx: me.vx }); }
  return r;
}
/** aynı kişi klavyeyle ya da kolla; karşısındakinin elinde hep kol var */
const placed = (m: Moment, dev: Dev): Place => (dev === 'pad' ? 'pp' : m.seat ? 'pk' : 'kp'), DEVS = ['kb', 'pad'] as const, both = (m: Moment, order: Order, how?: How) => DEVS.map((dev) => live(m, placed(m, dev), order, how));

/** hücum yönüne göre: ileri, sağa */ const way = (S: Sim, c: Control, u: number, w: number): Spot => { const d = S.dir[c.team]; return { x: u * d, z: w * d }; };
const goal = (S: Sim, c: Control): Spot => ({ x: S.goalX(c.team) - c.man.x, z: -c.man.z }), toBall = (S: Sim, c: Control): Spot => ({ x: S.ball.x + S.ball.vx * 0.2 - c.man.x, z: S.ball.z + S.ball.vz * 0.2 - c.man.z });
/** komut `from`da iner, `n` kare durur */ const held = (t: number, cmd: Act, from: number, n: number): Act | '' => (t >= from && t < from + n ? cmd : '');
const turn = (u: number, w: number, at = 8): Order => (t, S, c) => ({ ...(t < at ? way(S, c, 1, 0) : way(S, c, u, w)), run: true });
const play = (cmd: Act, n: number, u: number, w: number, from = 6): Order => (t, S, c) => ({ ...way(S, c, u, w), run: t < from, cmd: held(t, cmd, from, n) });
const strike = (from: number, n: number, first: readonly [number, number] | null = null): Order => (t, S, c) => ({ ...(first && t < from + 5 ? way(S, c, ...first) : goal(S, c)), run: t < from, cmd: held(t, 'shoot', from, n) });

// ------------------------------------------------------------------ simetrik saha
/** İki takım birbirinin yarım tur dönmüşü; 9 ile 20 aynı futbolcudur, ortada yalnız ikisi var */
function arena(seed: number, seats: readonly Side[] = [0, 1]): { S: Sim; R: Rng } {
  const S = new Sim({ half: 600, difficulty: 0.76, seed, human: true, seats }, [0.8, 0.8]), R = new Rng(seed * 13 + 5); S.set = null; S.setPhase('play'); S.sinceKick = 0; S.now = 5;
  for (let i = 0; i < 11; i++) { const [x0, z0] = S.anchor(S.ps[i], 0, 0, false), x = i ? Math.min(x0, -14) + R.range(-2, 2) : x0, z = i ? z0 + R.range(-2, 2) : z0; for (const k of [1, -1]) { const p = S.ps[k > 0 ? i : 11 + i]; S.resetTo(p); Object.assign(p, { x: x * k, z: z * k, face: (k * Math.PI) / 2 }); } } S.putBall(0, 0); S.events.length = 0; return { S, R };
}
const stand = (p: Pl, x: number, z: number, at: Spot) => Object.assign(p, { x, z, face: Math.atan2(at.x - x, at.z - z) });

// ================================================================== bölümler
function keys() {
  head('1. TUŞTAN KOMUTA  (P1 klavyede, P2 kolda, ikisinin parmakları aynı anda)');
  const D = new Desk('kp'), { C, B } = D, R = new Rng(5), acts = ['pass', 'shoot', 'lob', 'trick', 'dummy', 'tackle', 'slide', 'sprint'] as const, N = 160; let polls = 0, odd = '', heard = 0;
  C.ball = () => true; // RB is a trick only with the ball.
  // basışlar milisaniyeyle verilir, 45 ile 400 arasında; ekran 30, 60 ve 144 Hz
  for (const hz of [30, 60, 144]) for (let i = 0; i < N; i++) {
    const cmd = acts[i % acts.length], a = (R.int(0, 7) * Math.PI) / 4, n = Math.max(1, Math.round((R.range(45, 400) / 1000) * hz)), k = (cmd === 'trick' ? 'change' : cmd) as BtnName; for (let t = 0; t < n + 4; t++) {
      for (const seat of [0, 1]) { D.steer(seat, t < n ? Math.cos(a) : 0, t < n ? Math.sin(a) : 0); D.press(seat, cmd, t < n); } D.poll(1 / hz); polls++;
      const [p, q] = C.seats.map(({ I }) => JSON.stringify([I.mx, I.mz, I.sprint, cmd === 'sprint' ? 0 : I[k]])); if (p !== q) odd ||= `${cmd}, ${hz} Hz, ${t}. kare: ${p} / ${q}`; if (cmd !== 'sprint' && C.seats.every(({ I }) => I[k].pressed)) heard++; C.used();
    }
  }
  check('sekiz yön, depar ve yedi komut aynı karede, aynı süreyle ve aynı büyüklükte gelir', !odd && heard === (3 * N * 7) / 8, odd || `${polls} okuma, ${heard} basış`);
  const E = new Desk('kp', null, 'stick'); let off = 0; for (let i = 0; i < 8; i++) { for (const seat of [0, 1]) E.steer(seat, Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)); E.poll(); const [p, q] = E.C.seats.map((s) => s.I); off = Math.max(off, hyp(p.mx - q.mx, p.mz - q.mz)); } check('sonuna kadar itilen çubuk sekiz yönde oklarla aynı', off < 1e-3, `en çok ${off.toExponential(0)}`);
  for (const dev of DEVS) tell(`${dev === 'kb' ? 'klavye' : 'kol   '} ${(['pass', 'through', 'shoot', 'lob', 'tackle', 'slide'] as const).map((a) => { const { key, hold } = B.find(dev, a); return `${a}: ${key}${hold ? ' uzun' : ''} (${((dev === 'kb' ? B.keyMap[key] : B.padMap[+key]) ?? []).join('+')})`; }).join(' | ')}`);
}

function certain() {
  head('2. KESİN KOMUTLAR  (klavye ile yön tuşlu kol: bütün saha, kare kare)');
  const WITH: Record<string, Order> = {
    'düz depar': turn(1, 0), '45° dönüş': turn(1, 1), '90° dönüş': turn(0, 1), 'geri dönüş': turn(-1, 0), 'durup omuzla saklama': (t, S, c) => (t < 6 ? { ...way(S, c, 1, 0), run: true } : REST),
    'çalım / oyuncu değiştir': play('change', 4, 1, 0), 'kısa pas': play('pass', 7, 0.5, 1), 'kanat pası': play('pass', 11, 0, -1), 'şut': strike(6, 28), 'plase': strike(6, 12), 'orta ve aşırtma': play('lob', 18, 1, -0.6), 'dönüp şut': strike(9, 24, [-0.3, 1]),
    'şut aldatması': (t, S, c) => ({ ...way(S, c, 1, t < 14 ? 0 : 1), cmd: held(t, 'shoot', 4, 9) || held(t, 'trick', 14, 4) }), 'pas dolarken dönen ok': (t, S, c) => ({ ...(t < 10 ? way(S, c, 1, 0.2) : way(S, c, 0, 1)), cmd: held(t, 'pass', 6, 9) }),
  }, COMING: Record<string, Order> = { 'yön vererek al': turn(0, 1), 'geriye al': turn(-1, 0.3), 'hazır pas': play('pass', 7, 0.6, 1, 2), 'hazır şut': strike(2, 14), 'dönüp hazır şut': strike(6, 16, [0, 1]), 'topu arkadaşa bırak': play('dummy', 4, 1, 0, 2) };
  const WITHOUT: Record<string, Order> = { 'topa depar': (_, S, c) => ({ ...toBall(S, c), run: true }), 'önünü kes, bekle': (t, S, c) => (t < 20 ? toBall(S, c) : REST), 'adam değiştir': (t, S, c) => ({ ...toBall(S, c), run: true, cmd: held(t, 'switch', 4, 4) }) };
  for (const [title, L, orders, nth] of [['top ayağında, boşta ve baskı altında', of('boş', 'baskı'), WITH, 4], ['pas geliyor', of('gelen'), COMING, 2], ['top rakipte ya da ortada, düğmesiz ve adam değiştirerek', of('rakip', 'ortada'), WITHOUT, 2]] as const) {
    const odd: string[] = [], did: string[] = []; let n = 0; for (const [i, [name, order]] of Object.entries(orders).entries()) { // her komut her dördüncü ya da ikinci anda, sırayla
      const D: string[] = []; for (const [j, m] of L.entries()) { if ((i + j) % nth) continue; const [kb, pad] = both(m, order), at = parted(kb.marks, pad.marks); n++; D.push(kb.diary.first()?.what ?? '-'); if (at >= 0) odd.push(`${name}, ${m.id}: ${at}. karede, ${kb.diary.first()?.what ?? '-'} / ${pad.diary.first()?.what ?? '-'}`); } if (D.some((x) => x !== '-')) did.push(`${name}: ${tally(D)}`);
    }
    check(title, !odd.length && n > 20, `${n} çift, ayrılan ${odd.length}${odd.length ? `; ${odd.slice(0, 4).join(' | ')}` : ''}`); tell(did.join(' | '));
  }
}

function twofold() {
  head('3. İKİ ANLAMLI TUŞLAR');
  const run = (m: Moment, dev: Dev, cmd: Act, from: number, n: number, to: Order, steps: number) => live(m, placed(m, dev), (t, S, c) => ({ ...to(t, S, c), run: true, cmd: held(t, cmd, from, n) }), { steps }), did = (r: Run, from: number) => r.diary.first(from)?.what ?? '-';
  { // klavyede ara pasının kendi tuşu var, kolda uzun basılan pas ara pası olur
    const L = of('boş', 'baskı'), got = L.map((m, i) => { const w = [0, 0.7, -0.7][i % 3], order: Order = (_, S, c) => way(S, c, 1, w); return { through: DEVS.map((dev) => run(m, dev, 'through', 4, 18, order, 45).diary.first(4)), firm: DEVS.map((dev) => did(run(m, dev, 'pass', 4, 18, order, 45), 4)) }; }), twin = got.filter(({ through: [a, b] }) => a && b);
    line('bilgi', 'ara pası: klavyede kendi tuşu, kolda uzun pas', `ikisi de vuran ${twin.length} çift, aynı vuruş ${twin.filter(({ through: [a, b] }) => a!.what === b!.what).length}, aynı arkadaşa ${twin.filter(({ through: [a, b] }) => a!.to?.id === b!.to?.id).length}`); compare('ayağa sert pas: 0.3 s basılan pas yerden pas kalır', got.map((g) => g.firm[0] === 'pas'), got.map((g) => g.firm[1] === 'pas'));
  }
  // aynı an, dört tuş: klavyede D ile kolda A aynı hamledir, kolda X ise D gibi şut tuşudur
  const KEYS: [string, Dev, Act][] = [['klavye D', 'kb', 'tackle'], ['kol A   ', 'pad', 'tackle'], ['kol X   ', 'pad', 'slide'], ['klavye A', 'kb', 'slide']], ball: Order = (_, S, c) => toBall(S, c), ahead: Order = (_, S, c) => goal(S, c), ours = (r: Run) => (r.S.ball.owner?.team ?? r.S.ball.lastTeam) === r.c.team;
  for (const [title, kind, n] of [['rakip topla yanında, dokunuş', 'rakip', 5], ['rakip topla yanında, basılı', 'rakip', 40], ['sahipsiz top, dokunuş', 'ortada', 5], ['sahipsiz top, basılı', 'ortada', 30]] as const) {
    const L = of(kind); console.log(`  ${title}, ${L.length} an`); const rows = KEYS.map(([name, dev, cmd]) => { const R = L.map((m) => run(m, dev, cmd, 2, n, ball, 65)); tell(`${name} ${tally(R.map((r) => did(r, 2))).padEnd(44)} sonunda top bizde ${pc(R.filter(ours).length, R.length)}, faul ${R.filter((r) => r.foul).length}`); return R; });
    if (kind === 'rakip') check('hamle D ile A, kayma A ile X: aynı iş aynı karede', [[0, 1], [3, 2]].every(([a, b]) => rows[a].every((r, i) => { const p = r.diary.first(2), q = rows[b][i].diary.first(2); return p?.what === q?.what && p?.t === q?.t; })), title);
  }
  /** Top el değiştirdikten `k` kare sonra basılır. Tuşsuz ikizinin de yaptığı iş (ayağa gelen topa kendiliğinden uzanmak) basışın işi değildir */
  const spots: string[] = [], after = (kind: Kind, cmd: Act, to: Order, delays: readonly number[]) => { spots.length = 0; return DEVS.map((dev) => delays.flatMap((k) => of(kind).map((m) => {
    let ball = ''; const d = run(m, dev, cmd, k, cmd === 'through' ? 18 : 6, (t, S, c) => { if (t === k) ball = S.ball.owner ? (S.ball.owner.team === c.team ? 'bizde' : 'rakipte') : 'ortada'; return to(t, S, c); }, k + 32).diary.first(k), own = idle.get(m)!.diary.first(k); if (!d || (own?.what === d.what && own.t === d.t)) return '-';
    if ((kind === 'kayıp' ? CHALLENGES : PLAYS).includes(d.what)) spots.push(`${dev === 'kb' ? 'klavye' : 'kol'}, ${m.id}: top ${ball}yken ${k}. karede basınca ${d.t}. karede ${d.what}`); return d.what; }))); }, idle = new Map(of('kayıp', 'kazanç').map((m) => [m, live(m, 'pp', (t, S, c) => ({ ...(m.kind === 'kayıp' ? ahead : ball)(t, S, c), run: true }), { steps: 55 })]));
  const show = (cmd: Act, [kb, pad]: string[][]) => tell(`${cmd.padEnd(8)} klavye: ${tally(kb).padEnd(38)} kol: ${tally(pad)}`), count = (G: string[], L: readonly string[]) => G.filter((x) => L.includes(x)).length, blind = (cmd: Act, G: string[][], wrong: readonly string[]) => { if (G.some((g) => count(g, wrong))) show(cmd, G); check(`görmeden basılan ${cmd} ters anlama dönmez`, G.every((g) => !count(g, wrong)), `klavye ${count(G[0], wrong)}, kol ${count(G[1], wrong)} / ${G[0].length}`); for (const s of spots.slice(0, 3)) tell(s); }, PLAY = ['pass', 'through', 'shoot', 'lob'] as const;
  console.log(`  topu kaptıran daha görmeden hücum tuşuna basar, ${of('kayıp').length} an`); for (const cmd of PLAY) blind(cmd, after('kayıp', cmd, ahead, [1, 9]), CHALLENGES);
  console.log('  topu kaptıran 0.3 s sonra, rakibin ayağına, hücum tuşuna basar'); for (const cmd of PLAY) { const G = after('kayıp', cmd, ball, [20]); show(cmd, G); compare(`kaptırdıktan sonra ${cmd} hamleye ya da kaymaya döner`, G[0].map((x) => CHALLENGES.includes(x)), G[1].map((x) => CHALLENGES.includes(x))); }
  console.log(`  hamlesi topu söken daha görmeden hamleyi yineler, ${of('kazanç').length} an`); for (const cmd of ['tackle', 'slide'] as const) blind(cmd, after('kazanç', cmd, ball, [1, 9]), PLAYS);
  console.log('  hamlesi topu söken hemen oynamak ister, 1 ve 9 kare sonra'); for (const cmd of PLAY) { const G = after('kazanç', cmd, ahead, [1, 9]); show(cmd, G); compare(`sökülen topla hemen ${cmd}`, G[0].map((x) => PLAYS.includes(x)), G[1].map((x) => PLAYS.includes(x))); }
}

function crisis() {
  head('4. YÖN KRİZİ VE ÇUBUK');
  // İleri koşarken geri dönüş. İnsan parmağı: iki ok bir an birlikte basılı ya da ikisi de boşta, yön tuşu ortadan geçer, çubuk ortadan ya da kenardan döner. `lost` = parmağın kendi kaybettiği kare
  const FLIP = 10, back = (gap: number): Order => (t, S, c) => ({ ...(t < FLIP ? way(S, c, 1, 0) : t < FLIP + gap ? REST : way(S, c, -1, 0)), run: true }), sweep = (rim: boolean): Order => (t, S, c) => { const u = Math.min(1, Math.max(0, (t - FLIP + 1) / 4)), a = u * Math.PI; return { ...(rim ? way(S, c, Math.cos(a), Math.sin(a)) : way(S, c, 1 - 2 * u, 0)), run: true }; };
  const late: Order = (t, S, c) => ({ ...way(S, c, t < FLIP + 3 ? 1 : -1, 0), run: true }), overlap = (t: number, D: Desk) => { if (t >= FLIP && t < FLIP + 3) for (const [key, , x] of ARROWS) if (x) D.key(key, true); };
  const WAYS: { name: string; dev: Dev; order: Order; how?: How; lost: number }[] = [
    { name: 'klavye, tam zamanında', dev: 'kb', order: back(0), lost: 0 }, { name: 'klavye, iki ok 3 kare birlikte', dev: 'kb', order: late, how: { also: overlap }, lost: 3 }, { name: 'klavye, 2 kare boşluk', dev: 'kb', order: back(2), lost: 2 },
    { name: 'yön tuşu, 2 kare boşluk', dev: 'pad', order: back(2), lost: 2 }, { name: 'çubuk ortadan, 4 kare', dev: 'pad', order: sweep(false), how: { style: 'stick' }, lost: 3 }, { name: 'çubuk kenardan, 4 kare', dev: 'pad', order: sweep(true), how: { style: 'stick' }, lost: 3 },
  ];
  for (const [title, L] of [['topla', of('boş', 'baskı')], ['topsuz', of('rakip', 'ortada')]] as const) {
    const half = L.filter((_, i) => i % 2 === 0), rows = WAYS.map(({ dev, order, how }) => half.map((m) => { const r = live(m, placed(m, dev), order, { ...how, steps: 55 }), d = m.S.dir[r.c.team], i = r.path.findIndex((p, t) => t >= FLIP && -p.vx * d > 3); return i < 0 ? 99 : i - FLIP; }));
    check(`${title}: parmağın karışması kendi süresinden fazlasını kaybettirmez`, rows.every((r, i) => middle(r) - middle(rows[0]) <= WAYS[i].lost + 1), `${half.length} an, geri yöne 3 m/s'ye kadar geçen ortanca kare`); tell(WAYS.map(({ name }, i) => `${name} ${middle(rows[i])}`).join(' | '));
  }
  // çubuk her yönü gösterir, klavye sekizini. En çok ne getirir? En ters yönde (22.5°) koşu, ve yakındaki üç arkadaşa pas
  const L = of('boş'), a = Math.PI / 8, far = (['kb', 'pad'] as const).map((dev) => L.map((m) => { const p = m.S.people.all[m.seat].man, d = m.S.dir[p.team], u = { x: Math.cos(a) * d, z: Math.sin(a) * d }, r = live(m, placed(m, dev), (_, S, c) => ({ x: p.x + u.x * 40 - c.man.x, z: p.z + u.z * 40 - c.man.z, run: true }), { style: 'stick' }), q = r.path.at(-1)!; return (q.x - p.x) * u.x + (q.z - p.z) * u.z; })), more = far[1].map((v, i) => v - far[0][i]);
  line(Math.abs(sigma(more)) > Z ? 'FARK' : 'eş', 'iki ok arasındaki bir yöne 1 s koşu', `klavye ${mean(far[0]).toFixed(2)} m, çubuk ${mean(far[1]).toFixed(2)} m, ${sigma(more).toFixed(1)}σ`); if (Math.abs(sigma(more)) > Z) gaps.push(`iki ok arasındaki yöne koşu: 1 saniyede çubuk ${(mean(more) * 100).toFixed(0)} cm ileride`);
  const to = L.flatMap((m) => { const p = m.S.people.all[m.seat].man; return m.S.mates(p.team).filter((q) => q.idx && q !== p && away(p, q) > 6 && away(p, q) < 24).sort((q, r) => away(p, q) - away(p, r)).slice(0, 3).map((q) => ({ m, id: q.id })); }), found = DEVS.map((dev) => to.map(({ m, id }) => live(m, placed(m, dev), (t, S, c) => ({ x: S.ps[id].x - c.man.x, z: S.ps[id].z - c.man.z, cmd: held(t, 'pass', 3, 7) }), { style: 'stick', steps: 28 }).diary.first(3)?.to?.id === id)); compare('pas istenen arkadaşa gider: ok ve çubuk', found[0], found[1]);
}

function seats() {
  head('5. P1 - P2  (yarım tur dönünce aynı saha, oyunun kendi zarları)');
  /** Her tohum iki yerleşimle, her sahne kişilerin yeri değişmiş ikiziyle oynanır. `run` her sahne için artı verir P1 kazanırsa, eksi P2 kazanırsa; `names` başına bir dizi. Aygıt hiçbir sonucu değiştirmediyse true */
  const duel = (names: readonly string[], N: number, run: (seed: number, place: Place) => number[][]) => {
    const seeds = Array.from({ length: N }, (_, i) => FROM + i), A = seeds.map((s) => run(s, 'kp')), B = seeds.map((s) => run(s, 'pk')); names.forEach((name, j) => {
      const a = A.map((r) => r[j]), b = B.map((r) => r[j]), all = [a, b].flat(2), n = all.filter(Boolean).length, s = sigma(a.map((v, i) => sum(v) + sum(b[i]))), d = sigma(a.map((v, i) => sum(v) - sum(b[i])));
      check(name, n > all.length / 2 && Math.abs(s) < Z && Math.abs(d) < Z, `${n}/${all.length} sonuç, P1 ${pc(all.filter((v) => v > 0).length, n)} (${s.toFixed(1)}σ), klavye ${pc(a.flat().filter((v) => v > 0).length + b.flat().filter((v) => v < 0).length, n)} (${d.toFixed(1)}σ)`);
    }); return JSON.stringify(A) === JSON.stringify(B);
  }, team = (t: number) => (t ? -1 : 1);
  /** Ortadaki sahipsiz topa karşılıklı depar, 2.4 metre kala ikisi de aynı komuta dokunur. Kim ilk değer, bir saniye sonra top kimde? İnsanlar aynı anda aynı yerde olmaz: `off` = kaç metre uzakta, kaç kare geç */
  interface Late { far: number; wait: number }
  /** topa ikinci kalan o anda ne yapıyordu, elinde ne vardı */ const second: string[] = [];
  const race = (cmd: Act | '', seed: number, place: Place, off: readonly Late[]) => {
    const { S, R } = arena(seed), r = R.range(7, 13), a = R.range(-1.2, 1.2), D = new Desk(place, S), tap = [999, 999]; let first = 0, end = 200; S.people.all.forEach((c, i) => { const l = (r + off[i].far) * (i ? 1 : -1); c.man = S.ps[i ? 20 : 9]; stand(c.man, Math.cos(a) * l, Math.sin(a) * l, S.ball); });
    for (let t = 0; t < end && S.phase === 'play'; t++) { S.people.all.forEach((c, i) => { if (away(c.man, S.ball) < 2.4) tap[i] = Math.min(tap[i], t); D.show(i, t < off[i].wait ? REST : { ...toBall(S, c), run: true, cmd: cmd && held(t, cmd, tap[i], 5) }); }); let won = null as Pl | null; for (const e of D.step(S)) if (e.e === 'kick') won ??= e.p; won ??= S.ball.owner; if (won && !first) { first = team(won.team); end = t + 60; second.push(`${D.dev(1 - won.team) === 'kb' ? 'klavye' : 'kol'} ${S.ps[won.team ? 9 : 20].state === 'kick' ? 'vuruşa kalkmış' : 'koşuda'}`); } }
    return [first, first && team(S.ball.owner?.team ?? S.ball.lastTeam)];
  };
  const human = (cmd: Act | '') => (seed: number, place: Place) => { const R = new Rng(seed * 31 + 7), [p, q] = [0, 1].map((): Late => ({ far: R.range(0, 0.8), wait: R.int(0, 8) })), x = race(cmd, seed, place, [p, q]), y = race(cmd, seed, place, [q, p]); return x.map((v, j) => [v, y[j]]); }, asks = (what: string) => [`${what}: ilk değen`, `${what}: 1 s sonra top`];
  check('sahipsiz topa yarışta aygıt hiçbir sonucu değiştirmez', duel(asks('sahipsiz topa yalnız depar'), 30, human(''))); second.length = 0; duel(asks('50-50, ikisi de hamleyle'), 60, human('tackle')); tell(`topa ikinci kalan: ${tally(second)}`); duel(asks('50-50, ikisi de şutla'), 30, human('shoot'));
  const tie = [0, 0.001].map((far) => { const L = Array.from({ length: 30 }, (_, i) => [0, 1].map((near) => race('', FROM + i, 'pp', [0, 1].map((s) => ({ far: s === near ? 0 : far, wait: 0 })))[0])).flat(); return pc(L.filter((v) => v > 0).length, L.length); }); line('bilgi', 'uzaklıklar sayı sayı eşitse ilk değen P1', `tam eşit ${tie[0]}, biri 1 mm yakınken ${tie[1]}`);
  // önce P1 hücumda, sonra yarım tur dönmüş sahada P2; hücumcu ve savunmacı hep aynı iki kafa. Dört saniye sonra top hangi yanda?
  duel(['birebir, dört saniye: hücum ve savunma sırayla'], 40, (seed, place) => [([0, 1] as const).map((a) => {
    const { S, R } = arena(seed), k = a ? -1 : 1, D = new Desk(place, S), minds = [0, 1].map((i) => new Mind(seed * 7 + (i === a ? 1 : 2))), z = R.range(-10, 10), men = [S.ps[9], S.ps[20]], at = men[a]; stand(at, -6 * k, z * k, { x: F.HX * k, z: 0 }); stand(men[1 - a], R.range(1, 4) * k, (z + R.range(-3, 3)) * k, at); S.people.all.forEach((c, i) => { c.man = men[i]; }); S.putBall(at.x + 0.5 * k, at.z); S.gain(at);
    for (let t = 0; t < 240 && S.phase === 'play'; t++) { S.people.all.forEach((c, i) => D.show(i, minds[i].step(S, c))); D.step(S); } return team(S.phase === 'goal' ? S.lastGoal : S.ball.owner?.team ?? S.ball.lastTeam);
  })]);
}

/** aynı tohum, aynı iki kafa: önce P1 sonra P2 klavyede */
type Pair = readonly Match[]; const pair = (seed: number, style: Style, each: (place: Place) => Watch | undefined = () => undefined): Pair => (['kp', 'pk'] as const).map((place) => match(seed, place, style, each(place)));
function matches(title: string, pairs: readonly Pair[]) {
  const MEASURES: [string, (M: Match, t: number) => number, number?][] = [['gol', (M, t) => M.S.score[t]], ['şut', (M, t) => M.S.stats.shots[t]], ['xG, şut komutu', (M, t) => M.meant[t], 1], ['xG, başka tuş', (M, t) => M.loose[t], 1], ['topla geçen s', (M, t) => M.S.stats.poss[t]], ['isabetli pas', (M, t) => M.S.stats.passOk[t]], ['top çalma', (M, t) => M.steals[t]], ['faul', (M, t) => M.S.stats.fouls[t]]];
  const over: string[] = [], rows = MEASURES.map(([name, f, digits = 0]) => {
    const dev = pairs.map(([A, B]) => f(A, 0) - f(A, 1) + f(B, 1) - f(B, 0)), seat = pairs.map(([A, B]) => f(A, 0) - f(A, 1) + f(B, 0) - f(B, 1)), all = sum(pairs.flat().map((M) => f(M, 0) + f(M, 1))), two = (d: number[]) => { const s = sigma(d), a = (all + sum(d)) / 2; if (Math.abs(s) >= Z) over.push(name); return [a.toFixed(digits).padStart(5), (all - a).toFixed(digits).padStart(5), `(${s.toFixed(1)}σ)`]; }, [kb, pad, d] = two(dev), [p1, p2, s] = two(seat);
    return `${name.padEnd(15)} klavye ${kb}, kol ${pad} ${d.padEnd(8)}  P1 ${p1}, P2 ${p2} ${s}`;
  });
  check(`${title}: iki aygıt da iki kişi de üstün değil`, !over.length, `${2 * pairs.length} maç${over.length ? `, aşan: ${over.join(', ')}` : ''}`); for (const r of rows) tell(r);
}
/** maçlarda oynanırken basılan her komut: kaç kez istenenden başka işe döndü, neye */
function presses(all: readonly Match[]) {
  const L = all.flatMap((M) => M.presses).filter((p) => p.real !== 'durdu'); console.log('  basılan komut ve tuşun öbür anlamına dönenler'); for (const cmd of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide'] as const) tell(`${cmd.padEnd(8)} ${DEVS.map((dev) => { const did = L.filter((p) => p.cmd === cmd && p.dev === dev).map((p) => p.diary.first()?.what ?? '-'), odd = did.filter((x) => x !== '-' && !WANTED[cmd]!.includes(x)); return `${dev === 'kb' ? 'klavye' : 'kol'} ${did.length}, başka ${pc(odd.length, did.length)} (${tally(odd)})`; }).join(' | ')}`);
}

function midway() {
  head('7. MAÇ ORTASINDA AYGIT');
  const L = of('boş', 'baskı'), CUT = 12, N = L.length, cut = (m: Moment, f: (D: Desk, seat: Side) => void) => (t: number, D: Desk) => { if (t === CUT) f(D, m.seat); }; let stopped = 0, cuts = 0;
  /** oyunun yaptığı: aygıt gidince o karede durur, panelden sürdürülünce C.rest() çağrılır (pause, app.ts) */
  const lost = (D: Desk, seat: Side, then: (n: number) => void) => { const n = D.pull(seat); cuts++; if (!D.C.ready) stopped++; for (let i = 0; i < 10; i++) D.poll(0); then(n); D.C.rest(); }, pause = (D: Desk, seat: Side) => { D.show(seat, REST); D.poll(0); D.C.rest(); };
  const CASES: [string, Dev, (D: Desk, seat: Side) => void][] = [['kol koptu, geri takıldı', 'pad', (D, seat) => lost(D, seat, (n) => D.plug(n))], ['kol koptu, klavyeyle sürdü', 'pad', (D, seat) => lost(D, seat, () => D.C.keyboard(seat))], ['kol, durdurunca düğme kalktı', 'pad', pause], ['klavye, durdurunca tuş kalktı', 'kb', pause], ['klavye, pencere odağı yitirdi', 'kb', (D, seat) => { D.blur(seat); D.C.rest(); }]];
  const shots = CASES.map(([, dev, f]) => L.filter((m) => live(m, placed(m, dev), (t, S, c) => ({ ...goal(S, c), cmd: t < CUT ? held(t, 'shoot', 4, 40) : '' }), { steps: 45, before: cut(m, f) }).diary.did.some((d) => d.what === 'şut')).length); check('yarım kalan şut iki aygıtta da aynı sonuca varır', shots.every((n) => n === shots[0]), `sürerken kendiliğinden çıkan şut, ${N} anda: ${CASES.map(([name], i) => `${name} ${shots[i]}`).join(', ')}`);
  const LATER: [string, Order][] = [['pas', play('pass', 7, 0.5, 1, 22)], ['şut', strike(22, 20)], ['çalım / oyuncu değiştir', play('change', 4, 1, 0, 22)], ['dönüş', turn(0, 1, 22)]], odd: string[] = []; let n = 0;
  for (const [i, m] of L.entries()) { const [name, order] = LATER[i % LATER.length], whole = live(m, 'pp', order); for (const [how, f] of CASES.slice(0, 2).map(([how, , f]) => [how, f] as const)) { const at = parted(whole.marks, live(m, 'pp', order, { before: cut(m, f) }).marks); n++; if (at >= 0) odd.push(`${name}, ${how}, ${m.id}: ${at}. karede`); } }
  check('kopan kol oyunu o karede durdurur', stopped === cuts, `${stopped}/${cuts}`); check('aygıt değişince maç hiç durmamış gibi sürer; sonraki pas, şut, çalım ve dönüş aynıdır', !odd.length, `${n} koşu, ayrılan ${odd.length}${odd.length ? `; ${odd.slice(0, 3).join(' | ')}` : ''}`);
  const D = new Desk('pp'), [a, b] = D.C.seats; D.show(0, { x: 1, z: 0, run: true, cmd: 'tackle' }); for (let i = 0; i < 9; i++) { D.poll(); D.C.used(); } const was = JSON.stringify(a.I); lost(D, 1, () => D.C.keyboard(1)); D.poll(0); check('ötekinin kolu kopunca eldeki düğme, süresi ve yön durur', JSON.stringify(a.I) === was && a.pad === 0 && b.kb);
  D.plug(1); D.poll(0); line('bilgi', `klavyeye geçen kişinin kolu geri gelince ${b.kb && b.pad < 0 ? 'maç bitene kadar klavyede kalır' : 'kola döner'}`);
}

function together() {
  head('8. AYNI TAKIM  (P1 pas verir, P2 topu arkasındakine bırakır, onunla hemen geri oynar)');
  const N = 32, scene = (seed: number, place: Place) => {
    const { S, R } = arena(seed, [0, 0]), a = (seed * Math.PI) / 4, u = { x: Math.cos(a), z: Math.sin(a) }, [A, P, Q] = [7, 8, 9].map((i) => S.ps[i]), gap = R.range(11, 15), on = R.range(6, 9), D = new Desk(place, S), [one, two] = S.people.all, marks: number[] = []; let from = 999, back = false;
    for (const q of S.mates(1)) if (q.idx) q.x = Math.max(q.x, 17); stand(A, -u.x * gap, -u.z * gap, { x: 0, z: 0 }); stand(P, 0, 0, A); stand(Q, u.x * on, u.z * on, A); one.man = A; two.man = P; S.putBall(A.x + u.x * 0.5, A.z + u.z * 0.5); S.gain(A);
    for (let t = 0; t < 110 && S.phase === 'play'; t++) { if (from > t && two.man === Q && S.ball.target === Q) from = Math.min(from, t + SEEN); D.show(0, { ...(t < 14 ? u : REST), cmd: held(t, 'pass', 4, 7) }); D.show(1, { ...(t >= from ? { x: A.x - Q.x, z: A.z - Q.z } : REST), cmd: held(t, 'dummy', 12, 4) || held(t, 'pass', from, 6) }); if (D.step(S).some((e) => e.e === 'kick' && e.p === Q)) back = true; marks.push(mark(S)); }
    return { marks, left: from < 999, back };
  };
  const got = Array.from({ length: N }, (_, i) => (['kp', 'pk', 'pp'] as const).map((place) => scene(FROM + i, place))), same = got.filter(([x, y, z]) => parted(x.marks, y.marks) < 0 && parted(x.marks, z.marks) < 0).length, left = got.filter(([x]) => x.left).length, back = got.filter(([x]) => x.back).length;
  check('üç yerleşimde de kare kare aynı', same === N, `${same}/${N}`); check('top gerçekten bırakılır ve geri oynanır', left > N / 2 && back > N / 3, `bırakılan ${left}, geri oynanan ${back}`);
}

keys();
// anlar her çiftin bir maçından toplanır, sırayla P1 ve P2 klavyedeyken; 14 çiftten sonra yalnız seyrek olanlar
const pairs = (from: number, n: number, style: Style, all: number) => Array.from({ length: n }, (_, i) => pair(from + i, style, (place) => (place === (i % 2 ? 'pk' : 'kp') ? gather(`maç ${from + i}`, i >= all) : undefined)));
const digital = pairs(FROM, 18, 'dpad', 14), analog = pairs(FROM + 100, 14, 'stick', 0); console.log(`\nmaçlardan ${POOL.length} an: ${tally(POOL.map((m) => m.kind))}; kişi P1 ${POOL.filter((m) => !m.seat).length}, P2 ${POOL.filter((m) => m.seat).length}  [${clock()}]`);
certain(); twofold(); crisis(); seats();
head('6. BÜTÜN MAÇLAR  (aynı iki kafa, önce P1 sonra P2 klavyede)'); matches('yön tuşuyla', digital); matches('çubukla', analog); presses([...digital, ...analog].flat());
midway(); together();
if (gaps.length) { head('AYGIT FARKLARI  (iki anlamlı tuşlar ve çubuk)'); for (const g of gaps) console.log(`  ${g}`); }
console.log(`\n${red ? `${red} KIRMIZI` : 'HEPSİ GEÇTİ'}${gaps.length ? `, ${gaps.length} FARK` : ''}, ${clock()}`); process.exitCode = red ? 1 : 0;
