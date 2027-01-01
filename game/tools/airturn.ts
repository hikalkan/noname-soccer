// node --experimental-transform-types tools/airturn.ts [önceki kopya, yoksa ../base] [maç] - havadan alınan top inerken ok başka yere döner: adam ve top yeni yola ne zaman çıkar?
// Gerçek tuş ve düğme (Controls), gerçek oyun (Sim, 1/60 s). Aynı toplar ve aynı parmaklar bir de önceki kopyada oynanır; değişmemesi gereken yerde iki oyun adım adım aynı olmalı
// 1 yerden, bilekten, uyluktan, göğüsten  2 fizik: havada kimse topa yön vermez, iniş süresi aynı  3 E basılı tutan ve bırakan  4 yakında rakip  5 çizgi  6 düğmeler  7 klavye ve kol, karşılıklı  8 maçlar
// Her sınır denetlenir; biri aşılırsa çıkış kodu 1. Topu havadan alma ya da rakipli dönüş tutmazsa ilk bozuk top adım adım yazılır (`trace`)
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Controls } from '../src/core/input.ts';
import { Rng, wrapPi } from '../src/core/math.ts';
import { CUSHION } from '../src/game/cushion.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';      // dribble.ts'den önce: ikisi birbirini yükler, oyun da sim.ts'den girer
import { DRIB } from '../src/game/dribble.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const HERE = import.meta.url, BASE = resolve(process.argv[2] ?? fileURLToPath(new URL('../../base', HERE))), SIM = join(BASE, 'src/game/sim.ts'), MATCHES = +(process.argv[3] ?? 12);
if (!existsSync(SIM)) { console.log(`HATA önceki kopya yok: ${SIM}`); process.exit(1); }
registerHooks({ resolve: (name, from, next) => next(name, name === 'three' ? { ...from, parentURL: HERE } : from) });      // önceki kopyanın kendi node_modules klasörü olmayabilir
const Old = ((await import(pathToFileURL(SIM).href)) as { Sim: typeof Sim }).Sim; type World = typeof Sim;

const DT = 1 / 60, DEG = 180 / Math.PI, NEVER = 90, hyp = Math.hypot, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), 0);
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); return good; }, head = (s: string) => console.log(`\n${s}`);
class Print { h = 2166136261; add(...X: number[]) { for (const x of X) this.h = Math.imul(this.h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; } get text() { return this.h.toString(36); } }

// ------------------------------------------------------------------ eller (tools/firsttouchpad.ts ile aynı yol)
type Dev = 'kb' | 'pad'; type Cmd = 'pass' | 'shoot' | 'lob'; type Key = string | number; type Ears = Record<string, (e: object) => void>;
const newPad = (index: number) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }); type Pad = ReturnType<typeof newPad>;
let ears: Ears = {}, plugged: (Pad | null)[] = []; Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const KEYS: Record<Dev, Record<Cmd | 'run', Key>> = { kb: { pass: 'KeyS', shoot: 'KeyD', lob: 'KeyA', run: 'KeyE' }, pad: { pass: 0, shoot: 2, lob: 3, run: 5 } };
const ARROWS: readonly (readonly [kb: string, pad: number, x: number, z: number])[] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];
class Hands {
  private C: Controls; private devs: readonly Dev[]; private pads: (Pad | null)[]; private ears: Ears; private down = new Set<string>();
  constructor(devs: readonly Dev[]) {
    ears = this.ears = {}; const C = (this.C = new Controls()), two = devs.length > 1, first = devs[0] === 'kb'; this.devs = devs; this.pads = two && !first ? [newPad(0), newPad(1)] : [newPad(0)]; if (two) { C.people = 2; C.layout = first ? 'kb+pad' : 'pad+pad'; }
    this.poll(); this.poll(); C.locked = true; if (two && devs[1] === 'kb') { this.pads[C.seats[1].pad] = null; this.poll(); C.keyboard(1); /* oyun klavyeyi ikinci kişiye yalnız kolu kopunca verir */ } C.rest(); this.poll(); C.used();
  }
  private poll() { plugged = this.pads; this.C.poll(DT); }
  private key(seat: number, k: Key, on: boolean) {
    if (typeof k === 'number') { Object.assign(this.pads[this.C.seats[seat].pad]!.buttons[k], { pressed: on, value: +on }); return; }
    if (on === this.down.has(k)) return; if (on) this.down.add(k); else this.down.delete(k); this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} });
  }
  /** ok (`way` = sahada açı, null = basılı değil), E ya da RB, bir düğme */
  show(seat: number, way: number | null, run: boolean, cmd: Cmd | '' = '') {
    const dev = this.devs[seat], K = KEYS[dev], x = way === null ? 0 : Math.sin(way), z = way === null ? 0 : Math.cos(way); for (const [kb, pad, ax, az] of ARROWS) this.key(seat, dev === 'kb' ? kb : pad, x * ax + z * az > 0.38);
    this.key(seat, K.run, run); for (const c of ['pass', 'shoot', 'lob'] as const) this.key(seat, K[c], c === cmd);
  }
  step(S: Sim) { this.poll(); S.step(DT, this.devs.length > 1 ? this.C.seats.map((s) => s.I) : this.C.I); this.C.used(); return S.events.splice(0); }
}

// ------------------------------------------------------------------ bir adam, bir top, iki ok
interface Case {
  /** topun ona vardığı yükseklik, m; 0 = yerden */ y: number; /** nereden, kaleye giden yolun soluna derece, ve varış hızı m/s */ from: number; v: number; /** kaç metreden, yoksa 12: yakından gelen top alçak uçar */ far?: number; /** o sırada kaleye koşusu, m/s */ run: number;
  /** oku, kaleye giden yolun soluna derece; null = dokunana kadar ok yok. Dokunuştan `after` kare sonra `turn` kadar döner */ way: number | null; turn: number; after: number; /** E: hiç, hep, ya da ok dönerken bırakır */ E?: 'hep' | 'bırakır';
  /** saldırdığı kale, tarafı */ g: 1 | -1; side: Side; man: number; seed: number; /** orta çizgiden metre */ z?: number; /** rakip: metre, derece; `live` = bilgisayar oynatır, yoksa yerinde durur */ foe?: [number, number]; live?: boolean;
  /** düğme: dokunuştan (eksi: beklenen dokunuştan) kaç kare sonra, dört kare basılı */ key?: [Cmd, number]; /** karşılıklı iki kişi */ pvp?: boolean; dev: Dev;
}
interface Out {
  got: boolean; /** topu aldığı yer: foot, thigh, chest, yerden gelende boş */ part: string; /** dokunuştan sonra topun yere inmesi, kare; yerden gelende 0 */ land: number; /** ok döndükten sonra, top inmiş ve yanındayken yeni yolda koşana kadar, kare */ go: number; /** topun eski yöne taşması ve adamdan en uzak hali, m */ over: number; gap: number;
  /** dokunuşta gövde topun geldiği yönden ne kadar açık, ve top okun ne kadar uzağına gider, derece (-1 = açılmadı) */ open: number; off: number;
  /** havada, bacağın değmediği yerde bir karede yön ya da hız değişimi, m/s; havadayken yeni yöne en büyük hızı */ ghost: number; back: number; /** ayaktayken adama göre topun en hızlısı, ayak yetişmezken çekim m/s², topun bir karede aldığı yol, adamın bir karede hız değişimi */ foot: number; pull: number; leap: number; body: number;
  /** dokunuşa kadar gövde kaç karedir 40°'den çok açık, beklerken bir karede en çok kaç derece döner */ ready: number; spin: number; /** topun ilk dokunuştan çıkış hızı, m/s; sonraki 24 karede adam oktan ne kadar yana kayar, m */ pace: number; side: number;
  kept: boolean; out: boolean; /** 1,5 s sonra bizde */ ours: boolean; /** ilk vuruş: türü ve karesi; `soon` = düğme daha basılmadan, kendiliğinden */ kick: string; soon: boolean; /** topu alamadıysa nedeni */ why: string; print: string;
}
/** tanı için bir oyun adımı: `at` değişince adamın ya da topun durumu değişmiştir, `over` = aldı ya da vurdu */
interface Step { at: string; text: string; over: boolean }
const unit = (a: number) => [Math.sin(a), Math.cos(a)] as const;
function take(W: World, c: Case, log?: Step[]): Out {
  const S = new W({ half: 6000, difficulty: 0.76, seed: c.seed, human: true, ...(c.pvp && { seats: [0, 1] as Side[] }) }, [0.8, 0.8]), b = S.ball, p = S.ps[c.side * 11 + c.man], seat = c.pvp ? c.side : 0, other: Dev = c.dev === 'kb' ? 'pad' : 'kb', H = new Hands(!c.pvp ? [c.dev] : c.side ? [other, c.dev] : [c.dev, other]);
  S.dir = c.side ? [-c.g, c.g] : [c.g, -c.g]; S.set = null; S.setPhase('play'); S.now = S.sinceKick = 1; S.tick = 4; S.refs.forEach((r) => { r.z = 45; });
  for (const q of S.ps) { S.resetTo(q); const stays = !q.idx || q === p || q.idx === 2 || q.idx === 6; Object.assign(q, { off: !stays, x: c.g * (q.team === c.side ? -48 : 48), z: q.idx ? (q.idx === 2 ? 30 : -30) : 0, think: 1e9 }); }
  const goal = (Math.PI / 2) * c.g, a = goal + c.from / DEG, far = c.far ?? 12, slows = S.fric(), v0 = Math.sqrt(c.v * c.v + 2 * slows * far), T = c.y ? far / c.v : (v0 - c.v) / slows, [ax, az] = unit(a); Object.assign(p, { off: false, x: -14 * c.g, z: c.z ?? 0, face: c.run ? goal : a, vx: c.g * c.run, vz: 0 }); S.people.give(S.people.all[seat], p);
  const X = p.x + c.g * c.run * T; Object.assign(b, { owner: null, x: X + ax * far, z: p.z + az * far, y: F.BALL, vx: -ax * v0, vz: -az * v0, vy: 0, last: S.ps[c.side * 11 + 6], lastTeam: c.side, target: p }); if (c.y) { b.y = 0.6; (S as any).launch(X, c.y, p.z, T); }
  if (c.key) Object.assign(S.ps[c.side * 11 + 8], { off: false, x: X - c.g * 12, z: p.z + 3, face: goal }); const foe = c.foe ? S.ps[(1 - c.side) * 11 + 3] : null, [fx, fz] = unit(goal + (c.foe?.[1] ?? 0) / DEG), spot = { x: X + fx * (c.foe?.[0] ?? 0), z: p.z + fz * (c.foe?.[0] ?? 0) }; if (foe) Object.assign(foe, { ...spot, off: false, face: Math.atan2(-fx, -fz), ...(c.live && { think: 0, cool: 0 }) });
  const first = c.way === null ? null : goal + c.way / DEG, next = (first ?? goal) + c.turn / DEG, [nx, nz] = unit(next), [ox, oz] = first === null ? [-nx, -nz] : unit(first), P = new Print(); const out: Out = { got: false, part: '', land: 0, go: NEVER, over: 0, gap: 0, open: 0, off: -1, ghost: 0, back: 0, foot: 0, pull: 0, leap: 0, body: 0, ready: 0, spin: 0, pace: 0, side: 0, kept: true, out: false, ours: false, kick: '', soon: false, why: '', print: '' }; let t = -1, x0 = 0, z0 = 0, hx = 0, hz = 0, begun = false, asked = false;
  for (let i = 0; i < 260 && t < 90 + c.after && !out.out && !(c.key && out.kick); i++) {
    if (foe && !c.live) Object.assign(foe, { ...spot, vx: 0, vz: 0, wx: 0, wz: 0, cool: 9 }); const on = t >= 0 && t >= c.after, { x, z, vx, vz } = b, px = p.x, pz = p.z, ux = p.vx, uz = p.vz, f0 = p.face, soft = S.soft, lay = soft ? soft.t : 0, since = c.key ? (c.key[1] < 0 ? i - Math.round(T * 60) : t) - c.key[1] : -1; if (on && !begun) { begun = true; x0 = x; z0 = z; }
    const press = !!c.key && since >= 0 && since < 4 && (c.key[1] < 0 || t >= 0); if (press) asked = true;
    H.show(seat, on ? next : first, c.E === 'hep' || (c.E === 'bırakır' && !on), press ? c.key![0] : ''); const E = H.step(S); for (const e of E) if (e.e === 'kick' && e.p === p && !out.kick) { out.kick = `${e.kind} ${i}`; out.soon = !asked; }
    P.add(b.x, b.y, b.z, b.vx, b.vz, p.x, p.z, p.vx, p.vz, p.face); if (S.phase !== 'play') out.out = true; const open = Math.abs(wrapPi(p.face - a)) * DEG;
    if (log) {
      const does = p.state !== 'move' ? `${p.state} ${p.clip}` : p.up ? 'kafaya gidiyor' : p.shuffle ? 'yüzü topta' : 'koşuyor', ball = b.owner === p ? (S.soft ? 'aldı, top iniyor' : 'top onda') : b.owner ? `top ${b.owner.team === c.side ? 'bizden' : 'rakipten'} ${b.owner.idx} numarada` : 'top sahipsiz', news = E.filter((e) => 'p' in e && e.p === p).map((e) => e.e).join(' ');
      log.push({ at: `${does} ${ball} ${news}`, over: b.owner === p || !!out.kick, text: `top ${b.y.toFixed(2)} m yüksekte, adama ${hyp(b.x - p.x, b.z - p.z).toFixed(2)} m, gövde ${open.toFixed(0)}° açık, ${does}, ${ball}${S.opening ? ', boşluğa açtı' : ''}${news && `  [${news}]`}` });
    }
    if (t < 0) {
      out.ready = open > 40 ? out.ready + 1 : 0; out.spin = Math.max(out.spin, Math.abs(wrapPi(p.face - f0)) * DEG); if (b.owner !== p) continue;
      t = 0; hx = p.x; hz = p.z; out.got = !out.kick /* önce kafa vurup sonra yetiştiği top ilk kontrol değildir */; if (S.soft) out.part = p.trap?.part ?? ''; out.open = open; out.pace = hyp(b.vx, b.vz); if (S.opening) out.off = Math.abs(wrapPi(Math.atan2(b.vx, b.vz) - (first ?? next))) * DEG; continue;
    }
    t++; if (soft && !S.soft && !out.land) out.land = t; if (t <= 24 && first !== null) out.side = Math.max(out.side, Math.abs((p.x - hx) * oz - (p.z - hz) * ox));
    if (b.owner !== p) { if (!out.kick) out.kept = false; continue; } if (p.state !== 'move') continue; const gap = hyp(b.x - p.x, b.z - p.z), v = hyp(vx, vz) || 1, al = (b.vx * vx + b.vz * vz) / v;
    if (soft && S.soft && lay >= CUSHION.WITH - 1e-9) { if (gap > 0.7 && hyp(x - px, z - pz) > 0.7) out.ghost = Math.max(out.ghost, hyp(b.vx - vx, b.vz - vz)); if (begun) out.back = Math.max(out.back, b.vx * nx + b.vz * nz); }
    if (!soft) out.foot = Math.max(out.foot, hyp(b.x - x - p.x + px, b.z - z - p.z + pz) / DT); if (gap > 1) out.pull = Math.max(out.pull, hyp(Math.max(0, al - v), (b.vx * vz - b.vz * vx) / v) / DT); out.leap = Math.max(out.leap, hyp(b.x - x, b.z - z)); out.body = Math.max(out.body, hyp(p.vx - ux, p.vz - uz)); out.gap = Math.max(out.gap, gap); if (!begun) continue;
    out.over = Math.max(out.over, (b.x - x0) * ox + (b.z - z0) * oz); const along = p.vx * nx + p.vz * nz; if (out.go === NEVER && !S.soft && !S.opening && along > 2.5 && along > 0.82 * hyp(p.vx, p.vz) && gap < 1.6) out.go = t - c.after;
  }
  if (!out.got) out.why = out.kick ? `${out.soon ? 'düğmesiz ' : ''}${out.kick.split(' ')[0]}` : out.out ? 'top dışarı çıktı' : b.owner ? 'başkası aldı' : 'top ona değmedi';
  out.ours = (b.owner?.team ?? b.lastTeam) === c.side; out.print = P.text; return out;
}

type Pair = { c: Case; a: Out; b: Out }; const both = (C: Case[]): Pair[] => C.map((c) => ({ c, a: take(Old, c), b: take(Sim, c) }));
/** Tutmayan denetimin topu, iki oyunda adım adım: altı karede bir ve bir şeyin değiştiği her karede, aldıktan ya da vurduktan 12 kare sonrasına dek */
const trace = (name: string, q: Pair | undefined) => {
  if (!q) return; const { c } = q; console.log(`       tanı, ${name}: top ${c.far ?? 12} m'den ${c.y} m yüksekliğe, ${c.way === null ? 'ok yok' : `ok ${c.way}°`}${c.foe ? `, rakip ${c.foe[0]} m'de ${c.foe[1]}°` : ''}, kale ${c.g}`);
  for (const [which, W] of [['önceki', Old], ['şimdi', Sim]] as const) {
    const L: Step[] = [], o = take(W, c, L), end = L.findIndex((s) => s.over); console.log(`         ${which}: ${o.got ? `aldı (${o.part || 'yerden'})` : `alamadı, ${o.why}`}`);
    L.forEach((s, n) => { if (n <= (end < 0 ? 90 : end + 12) && (n % 6 === 0 || s.at !== L[n - 1].at)) console.log(`         ${String(n).padStart(4)}  ${s.text}`); });
  }
};
/** aynı top iki adama, iki kaleye, iki yana */
const each = (o: Partial<Case>, after = [2, 4, 6, 9]): Case[] => { const L: Case[] = []; for (const n of after) for (const man of [7, 9]) for (const g of [1, -1] as const) for (const hand of [1, -1]) { const c: Case = { y: 0.9, from: 180, v: 10, run: 0, way: 90, turn: 180, g, side: 0, dev: 'kb', ...o, after: n, man, seed: 40 + (L.length >> 2) }; L.push({ ...c, from: c.from * hand, way: c.way === null ? null : c.way * hand, turn: c.turn * hand, z: (o.z ?? 0) * hand * g, ...(c.foe && { foe: [c.foe[0], c.foe[1] * hand] as [number, number] }) }); } return L; };
const mid = (L: Pair[], g: (o: Out) => number, u = 0.5) => [at(L.map((q) => g(q.a)), u), at(L.map((q) => g(q.b)), u)] as const, two = ([a, b]: readonly [number, number], d = 0) => `${a.toFixed(d)} -> ${b.toFixed(d)}`, same = (L: Pair[]) => L.filter((q) => q.a.print === q.b.print).length, count = (L: Pair[], g: (o: Out) => boolean) => [L.filter((q) => g(q.a)).length, L.filter((q) => g(q.b)).length] as const;
/** top indikten kaç kare sonra serbest */ const after = (q: Pair, o: Out) => o.go + q.c.after - o.land, frees = (L: Pair[]) => [at(L.map((q) => after(q, q.a)), 0.5), at(L.map((q) => after(q, q.b)), 0.5)] as const;
const row = (name: string, L: Pair[]) => { console.log(`  ${name.padEnd(34)} ${String(L.length).padStart(3)}  ${two(mid(L, (o) => o.land)).padStart(9)}  ${two(mid(L, (o) => o.go)).padStart(9)}  ${two(mid(L, (o) => o.go, 1)).padStart(9)}  ${two(frees(L)).padStart(9)}  ${two(mid(L, (o) => o.over), 2).padStart(13)}  ${two(mid(L, (o) => o.gap, 1), 2).padStart(13)}  ${two(mid(L, (o) => o.foot, 1), 1).padStart(13)}`); return L; };

/** Adam havadan gelen topu durduğu yerde beklemez, 1.42 m'nin altına indiği ilk yere yürür (`read` ve `meet`, ai.ts). 12 m'den aşırılan top nereye inerse insin bu yüzden göğsüne gelir; BODY'nin iki yüksekliği de öyledir.
 *  Uyluğuna ve ayağına ancak yolu boyunca o kadar yükselmeyen top gelir: yakından ve sert, tools/cushion.ts'deki gibi */
const CHEST = 0.95, BODY = [0.6, CHEST], FLAT = { far: 6, v: 13 }, HIGH: [name: string, y: number, part: string, how: Partial<Case>][] = [['ayaktan', 0.3, 'foot', FLAT], ['uyluktan', 0.75, 'thigh', FLAT], ['göğüsten', CHEST, 'chest', {}]], SEEN: Pair[] = [];
head('1. TOP HAVADAN ALINDI, OK 2-9 KARE SONRA DÖNER  (kare, 60 Hz; önceki -> şimdi)'); console.log(`  ${''.padEnd(34)}   n   iner       yeni yolda  en geç     indikten s.  taşar m        en uzak m      ayakta m/s`);
{
  const ground = [180, 90, 0].flatMap((turn) => row(`yerden, ${turn}°`, both(each({ y: 0, turn })))); ok('yerden gelen top adım adım aynı', same(ground) === ground.length, `${same(ground)}/${ground.length}`);
  for (const [name, y, part, how] of HIGH) {
    const back = row(`${name}, 180°`, both(each({ ...how, y }))), side = row(`${name}, 90°, iki yana`, both([90, -90].flatMap((turn) => each({ ...how, y, turn })))), late = row(`${name}, ok sonradan, arkaya`, both(each({ ...how, y, way: null, turn: 0 }))), straight = row(`${name}, düz`, both(each({ ...how, y, turn: 0 }))), [was, now] = mid(back, (o) => o.go), free = frees(back), turned = [...back, ...side]; SEEN.push(...back, ...side, ...late, ...straight); const all = [...turned, ...late, ...straight], other = all.filter((q) => q.a.part !== part || q.b.part !== part); if (!ok(`${name}: top gerçekten oradan alınır`, !other.length, `${all.length - other.length}/${all.length}`)) trace(name, other[0]);
    ok(`${name}: ters dönen belirgin önce yeni yolda`, now <= was - (part === 'foot' ? 5 : 8), `orta ${was} -> ${now} kare`); ok(`${name}: indikten sonra kilitli kalmaz`, free[1] <= 10 && free[1] < free[0], `${two(free)} kare`);
    ok(`${name}: yana dönen de önce, kimse eskisinden geç değil`, mid(side, (o) => o.go)[1] <= mid(side, (o) => o.go)[0] - 3 && turned.every((q) => q.b.go <= q.a.go + 2), `yana ${two(mid(side, (o) => o.go))}`); ok(`${name}: top eski yöne daha az taşar`, mid(back, (o) => o.over)[1] < mid(back, (o) => o.over)[0] && mid(back, (o) => o.over, 1)[1] <= mid(back, (o) => o.over, 1)[0] + 0.02, `${two(mid(back, (o) => o.over), 2)} m`);
    ok(`${name}: ok yokken alıp sonra dönen eskisinden geç değil`, mid(late, (o) => o.go)[1] <= mid(late, (o) => o.go)[0], `${two(mid(late, (o) => o.go))} kare`); ok(`${name}: oku dönmeyen adım adım eskisi`, same(straight) === straight.length, `${same(straight)}/${straight.length}`);
  }
}

head('2. FİZİK');
{
  const turned = SEEN.filter((q) => Math.abs(q.c.turn) === 180); ok('her topu alır, hiçbiri kopmaz', SEEN.every((q) => q.a.got && q.b.got && q.b.kept), `${SEEN.filter((q) => q.b.got && q.b.kept).length}/${SEEN.length}`);
  ok('havada kalma süresi topu topuna aynı', SEEN.every((q) => q.a.land === q.b.land && q.b.land > 0), `en kısa ${Math.min(...SEEN.map((q) => q.b.land))}, en uzun ${most(SEEN.map((q) => q.b.land))} kare; ayrılan ${SEEN.filter((q) => q.a.land !== q.b.land).length}`); ok('hiç kimse top inmeden serbest sayılmaz', SEEN.every((q) => after(q, q.b) >= 0));
  ok('havada, bacak değmeden top ne yön ne hız değiştirir', most(SEEN.map((q) => q.b.ghost)) < 1e-9, `${most(SEEN.map((q) => q.b.ghost)).toExponential(1)} m/s`); ok('havadayken ters yöne gitmez', most(turned.map((q) => q.b.back)) < 0.5, `yeni yöne en çok ${most(turned.map((q) => q.b.back)).toFixed(2)} m/s`);
  ok('ayak topu olağan sınırından hızlı çekmez (fetch, 12 m/s)', most(SEEN.map((q) => q.b.foot)) <= 12.01, `${two([most(SEEN.map((q) => q.a.foot)), most(SEEN.map((q) => q.b.foot))], 1)} m/s`); ok('ayak yetişmezken top çekilmez', most(SEEN.map((q) => q.b.pull)) < 25, `${most(SEEN.map((q) => q.b.pull)).toFixed(1)} m/s²`);
  ok('top sıçramaz', most(SEEN.map((q) => q.b.leap)) < 0.42, `bir karede ${most(SEEN.map((q) => q.b.leap)).toFixed(2)} m`); ok('adam bacaklarının verdiğinden sert dönmez (36 m/s²)', most(SEEN.map((q) => q.b.body)) <= 0.601, `bir karede ${two([most(SEEN.map((q) => q.a.body)), most(SEEN.map((q) => q.b.body))], 2)} m/s`); ok('top indiğinde bacak boyunda', at(turned.map((q) => q.b.gap), 0.95) < DRIB.LEG + 0.15, `en uzak %95 ${at(turned.map((q) => q.b.gap), 0.95).toFixed(2)} m`);
}

head('3. E  (depardayken göğse ya da uyluğa gelen topla 180°)');
{
  const dash = (E: Case['E']) => BODY.flatMap((y) => both(each({ y, from: 0, way: 0, run: 8.2, E }))), held = row('E hep basılı', dash('hep')), let_ = row('E ok dönerken bırakılır', dash('bırakır')), stood = row('dururken, E hep basılı', BODY.flatMap((y) => both(each({ y, E: 'hep' })))); ok('depardaki de topu havadan alır', [...held, ...let_].every((q) => q.b.got && q.b.part), `${[...held, ...let_].filter((q) => q.b.got && q.b.part).length}/${held.length + let_.length}`);
  ok('E basılı tutana hiçbir kolaylık yok: adım adım eskisi', same([...held, ...stood]) === held.length + stood.length, `${same([...held, ...stood])}/${held.length + stood.length}`); const go = [mid(held, (o) => o.go)[1], mid(let_, (o) => o.go)[1]], over = [mid(held, (o) => o.over)[1], mid(let_, (o) => o.over)[1]];
  ok('E bırakan, tutandan önce döner ve topu daha az taşırır', go[1] < go[0] && over[1] < over[0], `tutan ${go[0]} kare ${over[0].toFixed(2)} m, bırakan ${go[1]} kare ${over[1].toFixed(2)} m`); ok('bırakan topu eskisinden çok yitirmez', count(let_, (o) => !o.kept)[1] <= count(let_, (o) => !o.kept)[0], count(let_, (o) => !o.kept).join(' -> '));
}

head('4. YAKINDA RAKİP  (ok baştan basılı, top karşıdan)');
{
  // 12 m'den aşırılan top 2.6 m'yi aşar. 2.2 m'nin üstünden düşen bir topa rakip de yetişebiliyorsa adam düğmesiz kafaya çıkar (`up`, ai.ts): onu hiç indirmez, ilk dokunuşu da yoktur. O eski kural aşağıda yalnız sayılır.
  // Burada top 9 m'den gelir ve 2.1 m'yi geçmez: kafaya çıkılmaz, göğse iner. Adam yerinden en çok bir metre oynar, rakip de gerçekten yazılan yerdedir; önündeki topun yolunda değil yanındadır, yoksa top onun başının içinden geçerdi
  const FRONT: [number, number] = [2.8, 145], still = (way: number, foe: [number, number], E?: Case['E']) => [CHEST, 1.2].flatMap((y) => both(each({ y, far: 9, way, turn: 0, foe, E }, [0]))), took = (o: Out) => o.got && !!o.part, opened = (o: Out) => o.off >= 0;
  /** topun okun ne kadar yanına gittiği, yalnız açılan toplarda */ const beside = (L: Pair[]) => [at(L.map((q) => q.a).filter(opened).map((o) => o.off), 0.5), at(L.map((q) => q.b).filter(opened).map((o) => o.off), 0.5)] as const;
  const show = (name: string, L: Pair[]) => { const why = [...new Set(L.flatMap((q) => [q.a.why && `önceki ${q.a.why}`, q.b.why && `şimdi ${q.b.why}`]).filter(Boolean))]; console.log(`       ${name.padEnd(29)} aldı ${count(L, took).join(' -> ')} / ${L.length}, açtı ${count(L, opened).join(' -> ')}; gövde ${two(mid(L, (o) => o.open))}°, ${two(mid(L, (o) => o.ready))} karedir açık; top okun ${two(beside(L))}° yanına, ${two(mid(L, (o) => o.pace), 1)} m/s, en uzak ${two(mid(L, (o) => o.gap), 2)} m${why.length ? `; alamayan: ${why.join(', ')}` : ''}`); return L; };
  const away = show('rakip önünde, arkaya döner', still(0, FRONT)), aside = show('rakip yanda, öbür yana döner', still(90, [2.8, -90])), into = show('rakibe doğru', still(0, [2.8, 0])), held = show('arkaya, E basılı', still(0, FRONT, 'hep')), alone = both(each({ way: 0, turn: 0 }, [0])), turns = [...away, ...aside];
  /* Top alınmadıysa ne açı ne sapma vardır: aşağıdaki her sınır önce bunu ister */ const scenes = [...turns, ...into, ...held], idle = scenes.filter((q) => !took(q.a) || !took(q.b) || !(q.b.kept || into.includes(q) /* o rakibin üstüne koşar, çarpınca yitirebilir */)), real = ok('rakip varken de topu düğmesiz, havadan indirir ve onda kalır', !idle.length, `${scenes.length - idle.length}/${scenes.length}`); if (!real) trace('rakipli top', idle[0]);
  if (!ok('rakip varken top inmeden yan döner', real && mid(away, (o) => o.open)[1] > 40 && mid(aside, (o) => o.open)[1] > 40 && mid(away, (o) => o.open)[0] < 20, `${two(mid(away, (o) => o.open))}°, ${two(mid(aside, (o) => o.open))}°`)) trace('yan dönüş', turns.find((q) => q.b.open <= 40)); ok('ama topa sırtını dönmez', real && most([...turns, ...into].map((q) => q.b.open)) < 65, `en çok ${most([...turns, ...into].map((q) => q.b.open)).toFixed(0)}°`);
  ok('dönüş top daha yoldayken, yavaş yavaş olur', real && turns.every((q) => q.b.ready >= 10) && most(turns.map((q) => q.b.spin)) <= 10.6 /* 11 rad/s, tools/touch.ts'deki sınır */, `dokunuştan en az ${Math.min(...turns.map((q) => q.b.ready))} kare önce yan durur, bir karede en çok ${most(turns.map((q) => q.b.spin)).toFixed(1)}°`);
  const off = beside(away), wide = beside(aside), hand = [1, -1].map((s) => beside(aside.filter((q) => q.c.way! * s > 0))[1]); if (!ok('ilk dokunuş okun gösterdiği boşluğa', real && away.every((q) => opened(q.b)) && count(away, opened)[0] > 0 && off[1] <= off[0] - 25, `${two(off)}°, açan ${count(away, opened).join(' -> ')} / ${away.length}`)) trace('ilk dokunuş', away.find((q) => !opened(q.b) || q.b.off > 35) ?? away[0]);
  ok('geriye de yana da dengeli: ok yönünde, iki yana aynı, sert değil', real && turns.every((q) => opened(q.b) && q.b.off <= 35 && q.b.pace < 6) && off[1] <= 20 && wide[1] <= 20 && Math.abs(hand[0] - hand[1]) <= 8, `geriye ${off[1].toFixed(0)}°, yana ${wide[1].toFixed(0)}° (sol ${hand[0].toFixed(0)}°, sağ ${hand[1].toFixed(0)}°), en sert ${most(turns.map((q) => q.b.pace)).toFixed(1)} m/s`);
  ok('rakibe doğru topu öne açmaz', real && mid(into, (o) => o.gap, 1)[1] <= Math.max(1, mid(into, (o) => o.gap, 1)[0] + 0.05), `${two(mid(into, (o) => o.gap, 1), 2)} m, sonuna dek onda ${count(into, (o) => o.kept).join(' -> ')} / ${into.length}`); ok('rakibe doğru giderken oktan kendiliğinden kaçmaz', real && mid(into, (o) => o.side)[1] <= mid(into, (o) => o.side)[0] + 0.1, `yana ${two(mid(into, (o) => o.side), 2)} m`); ok('E basılıyken ve rakip yokken eskisi gibi', real && same(held) === held.length && same(alone) === alone.length, `${same(held)}/${held.length}, ${same(alone)}/${alone.length}`);
  const nods = (L: Pair[]) => count(L, (o) => !o.got && o.soon && o.kick.startsWith('header')).join(' -> '), lofted = BODY.flatMap((y) => both(each({ y, way: 0, turn: 0, foe: [2.8, 180] }, [0]))); console.log(`       bilgi: 2.6 m'yi aşan topta rakip topun altındaysa düğmesiz kafa ${nods(lofted)} / ${lofted.length}, indirdiği ${count(lofted, took).join(' -> ')} (eski kural, ai.ts)`);
  const live = ([[2, 180], [3, 180], [3.5, 90], [3, -90], [4, 0], [5, 45]] as [number, number][]).flatMap((foe) => BODY.flatMap((y) => [...both(each({ y, way: 0, turn: 0, foe, live: true }, [0])), ...both(each({ y, foe, live: true }, [2, 6]))])), ours = count(live, (o) => o.ours); ok('bilgisayarın rakibine karşı top eskisi kadar bizde', ours[1] >= ours[0] - live.length * 0.04, `1,5 s sonra ${ours.join(' -> ')} / ${live.length}`);
  const lost = live.filter((q) => q.a.ours && !q.b.ours), where: Record<string, number> = {}; for (const q of lost) { const k = `${q.c.foe![0]} m ${Math.abs(q.c.foe![1])}°${took(q.b) ? '' : ' (indirmeden)'}`; where[k] = (where[k] ?? 0) + 1; }
  console.log(`       bilgi: bu topların indirdiği ${count(live, took).join(' -> ')}, düğmesiz kafa ${nods(live)}; indirdiklerinden bizde kalan ${count(live, (o) => took(o) && o.ours).join(' -> ')}; yalnız şimdi yitirilen ${lost.length}${lost.length ? ` (${Object.entries(where).map(([k, n]) => `${k}: ${n}`).join(', ')})` : ''}`);
}

head('5. ÇİZGİ');
{ const L = [2.6, 1.8, 1.2].flatMap((d) => BODY.flatMap((y) => [180, 90, -90].flatMap((turn) => both(each({ y, turn, z: -(F.HZ - d) }, [2, 6]))))), out = count(L, (o) => o.out); ok('çizgiye açılıp dönen top eskisinden çok dışarı kaçmaz', out[1] <= out[0], `${out.join(' -> ')} / ${L.length}`); }

head('6. DÜĞME  (pas, şut, hava pası; topun gelişinden 20 ve 8 kare önce, 3 ve 10 kare sonra; 0.3 - 1.9 m)');
{
  const keys = (more: Partial<Case> = {}, ys = [0.3, 0.9, 1.3, 1.9]) => (['pass', 'shoot', 'lob'] as const).flatMap((k) => [-20, -8, 3, 10].flatMap((n) => ys.flatMap((y) => [0, 90, 180].map((way, i): Case => ({ y, from: 180, v: 10, run: 0, way, turn: 0, after: 0, g: i % 2 ? 1 : -1, side: 0, man: 9, seed: 70 + i, key: [k, n], dev: i % 2 ? 'pad' : 'kb', ...more }))))), free = both(keys()), near = both(keys({ foe: [2.8, 180] })), level = both(keys({ foe: [2.8, 145], far: 9 }, [CHEST, 1.2])), diff = free.filter((q) => q.a.kick !== q.b.kick), none = count(near, (o) => !o.kick), frame = (o: Out) => +(o.kick.split(' ')[1] ?? 999);
  ok('bekleyen ve havada basılan düğme: aynı vuruş, aynı kare', !diff.length && free.every((q) => q.b.kick && !q.b.soon) /* 1.9 m'deki de: geri çekilip onu da indirir */, `${free.length - diff.length}/${free.length} aynı, vuran ${free.filter((q) => q.b.kick).length}${diff.length ? `; ${diff.slice(0, 3).map((q) => `${q.c.key} ${q.c.y} m: ${q.a.kick || '-'} / ${q.b.kick || '-'}`).join(', ')}` : ''}`); ok('yakında rakip varken de yutulmaz ve gecikmez', none[1] <= none[0] && mid(near, frame)[1] <= mid(near, frame)[0] + 2, `yutulan ${none.join(' -> ')} / ${near.length}, orta kare ${two(mid(near, frame))}; düğmeden önce kendiliğinden ${count(near, (o) => o.soon).join(' -> ')}`);
  // Yukarıdaki yüksek toplara rakip yüzünden düğmesiz de kafa vurulur (sayısı yanında), o vuruş düğmenin değildir. Düğmeyi ancak indirdiği top sınar
  const mute = count(level, (o) => !o.kick), self = count(level, (o) => o.soon); if (!ok('rakip varken göğse gelen topta vuran düğmedir: yutulmaz, gecikmez', !mute[1] && !self[0] && !self[1] && mid(level, frame)[1] <= mid(level, frame)[0] + 2, `yutulan ${mute.join(' -> ')} / ${level.length}, kendiliğinden ${self.join(' -> ')}, orta kare ${two(mid(level, frame))}`)) trace('düğme', level.find((q) => !q.b.kick || q.b.soon) ?? level.find((q) => frame(q.b) > frame(q.a) + 2));
}

head('7. KLAVYE VE KOL, KARŞILIKLI');
{
  const list = BODY.flatMap((y) => [180, 90].flatMap((turn) => each({ y, turn, pvp: true }))), play = (side: Side, dev: Dev) => list.map((c) => take(Sim, { ...c, side, dev })), L = [play(0, 'kb'), play(0, 'pad'), play(1, 'kb'), play(1, 'pad')], twins = (a: Out[], b: Out[]) => a.filter((o, i) => o.print === b[i].print).length, go = L.map((o) => at(o.map((q) => q.go), 0.5)), gap = most(L[0].map((o, i) => Math.abs(o.go - L[2][i].go)));
  ok('aynı parmak iki aygıtta adım adım aynı', twins(L[0], L[1]) === list.length && twins(L[2], L[3]) === list.length, `${twins(L[0], L[1])} ve ${twins(L[2], L[3])} / ${list.length}`); ok('iki kişiye aynı dönüş', gap <= 3 && L[0].every((o, i) => o.land === L[2][i].land), `orta ${go.join(' / ')} kare, tek topta fark en çok ${gap}`);
}

head(`8. MAÇLAR  (${MATCHES} maç; havadan aldığı her topta 2-9 kare sonra E'yi bırakıp geri döner)`);
{
  const season = (W: World) => {
    const out = { up: [] as number[], turns: 0, lost: 0, leaps: 0 }; for (let m = 0; m < MATCHES; m++) {
      const S = new W({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 3300 + m, human: true, style: STYLES[m % 5] }, [0.8, 0.8]), H = new Hands([m % 2 ? 'pad' : 'kb']), R = new Rng(m + 21), b = S.ball; S.setPhase('kickoff'); let way = 0, cmd: Cmd | '' = '', left = 0, wait = 30, T: { p: Pl; t: number; after: number; way: number; done: boolean } | null = null;
      for (let i = 0; i < 60 * 300 && S.phase !== 'full' && !S.so; i++) {
        const p = S.ctrl, own = b.owner === p || S.set?.taker === p, comes = b.target === p && !b.owner, gx = S.goalX(0) - p.x, x = own || comes ? gx : b.x + b.vx * 0.2 - p.x, z = own || comes ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; if (i % 12 === 0) way = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * (Math.PI / 4);
        if (--left < 0) cmd = ''; if (!cmd && !T && --wait < 0 && own) { cmd = hyp(gx, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'lob'] as const); left = R.int(3, 20); wait = left + R.int(30, 90); } const back = !!T && T.t >= T.after, o = b.owner, bx = b.x, bz = b.z;
        H.show(0, back ? T!.way : way, !back && Math.sin(i * 0.02) > 0.3, cmd); H.step(S); if (o && b.owner === o && S.phase === 'play' && hyp(b.x - bx, b.z - bz) > 0.42) out.leaps++;
        if (S.opening?.t === 0 && S.soft && !T) { out.turns++; T = { p: S.opening.by, t: 0, after: R.int(2, 9), way: S.opening.way + Math.PI, done: false }; }
        else if (T) { T.t++; const q = T.p, [nx, nz] = unit(T.way), on = T.t - T.after, along = q.vx * nx + q.vz * nz; if (!T.done && on > 0 && b.owner === q && !S.soft && !S.opening && along > 2.5 && along > 0.82 * hyp(q.vx, q.vz) && hyp(b.x - q.x, b.z - q.z) < 1.6) { T.done = true; out.up.push(on); } if (on > 70 || S.phase !== 'play' || (b.owner && b.owner !== q)) { if (!T.done && on > 70 && b.owner === q) out.up.push(NEVER); if (S.phase === 'play' && b.owner?.team === 1) out.lost++; T = null; } }
        if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
      }
    } return out;
  };
  const a = season(Old), b = season(Sim), go = [at(a.up, 0.5), at(b.up, 0.5)] as const; ok('maçta da havadan alıp dönen daha önce yeni yolda', a.up.length >= 6 && b.up.length >= 6 && go[1] < go[0], `orta ${two(go)} kare, %90 ${two([at(a.up, 0.9), at(b.up, 0.9)])}; ${a.up.length} -> ${b.up.length} dönüş`); console.log(`       bir saniye içinde rakibe geçen: ${a.lost}/${a.turns} -> ${b.lost}/${b.turns} (az örnek, yalnız bilgi)`); ok('top sıçramaz', b.leaps === 0, `${b.leaps}`);
  const cpu = (W: World) => { const P = new Print(), I = newInput(); for (let m = 0; m < 3; m++) { const S = new W({ half: 45, difficulty: 0.76, seed: 5200 + m, human: false, style: STYLES[m % 5] }, [0.8, 0.8]); S.setPhase('kickoff'); for (let i = 0; i < 60 * 240 && S.phase !== 'full' && !S.so; i++) { S.step(DT, I); S.events.length = 0; if (i % 10 === 0) P.add(S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.face])); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); } } return P.text; }, c = cpu(Old), d = cpu(Sim); ok('bilgisayar maçları adım adım aynı', c === d, `${c} / ${d}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
