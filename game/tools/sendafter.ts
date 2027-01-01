// node --experimental-transform-types tools/sendafter.ts - basılan komutun ardından: pas yolda sekti ya da topu arkadaş kaptıysa komut kaybolur mu, yoksa istenmeyen bir vuruşa mı döner?
// Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s). Her sahne dört aynada oynanır: iki hücum yönü, sahanın iki yanı.
// 1 uzakta sahipsiz kalan pas: görülmeden basılan tuş duyulur, görüldükten sonra basılan hiçbir şey yapmaz  2 bacak yoldayken topu arkadaş alır  3 ayaktan yeni kaçan top  4 hayalet vuruş yok  5 gecikmeli gözle oynanan maçlar
// Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Key = string | number; type Way = readonly [1 | -1, 1 | -1]; interface Button { dev: Dev; key: Key; name: string; want: string; kick: RegExp }
const DT = 1 / 60, hyp = Math.hypot, WAYS: Way[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */ const BLIND = 12;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); }, began = performance.now(), head = (t: string) => console.log(`\n${t}  [${((performance.now() - began) / 1000).toFixed(0)} s]`), some = (L: string[]) => (L.length ? ': ' + L.slice(0, 4).join(' | ') : '');

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const PASS = /^pass$/, THROUGH = /^through$/, SHOT = /^(shot|clear|volley)$/, LOB = /^(lob|cross|chip)$/;
const KEYS: Button[] = [{ dev: 'kb', key: 'KeyS', name: 'klavye S', want: 'pass', kick: PASS }, { dev: 'kb', key: 'KeyW', name: 'klavye W', want: 'through', kick: THROUGH }, { dev: 'kb', key: 'KeyD', name: 'klavye D', want: 'shoot', kick: SHOT }, { dev: 'kb', key: 'KeyA', name: 'klavye A', want: 'lob', kick: LOB }, { dev: 'pad', key: 0, name: 'kumanda A', want: 'pass', kick: PASS }, { dev: 'pad', key: 2, name: 'kumanda X', want: 'shoot', kick: SHOT }, { dev: 'pad', key: 3, name: 'kumanda Y', want: 'lob', kick: LOB }];
const ARROWS: readonly [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];

/** Bir maç ve bir kişinin aygıtı. Yerler ve oklar sahneye göredir, `m` onları sahaya çevirir */
class Game {
  S: Sim; C: Controls; dev: Dev; m: Way; n = 0; ev: Ev[] = []; private full: boolean; private ears: typeof ears = {}; private held = new Set<Key>(); private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(dev: Dev, m: Way, seed: number, full = 0) {
    this.dev = dev; this.m = m; this.full = !!full; ears = this.ears; const S = (this.S = new Sim({ half: full ? 45 : 6000, difficulty: full || 0.76, seed, human: true }, [0.8, 0.8])), C = (this.C = new Controls()); C.ball = () => S.me.onBall; this.poll(); C.used(); if (full) { S.setPhase('kickoff'); return; }
    S.dir = [m[0], m[0] > 0 ? -1 : 1]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) this.put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  }
  /** yerinde durur; yüzü hücum yönüne */
  put(id: number, x: number, z: number): Pl { const { S, m: [d, w] } = this, p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * w, face: (S.dir[p.team] * Math.PI) / 2, think: 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p; }
  /** topun şimdiki yolunda, ondan `l` metre ötede */
  ahead(id: number, l: number): Pl { const b = this.S.ball, v = hyp(b.vx, b.vz), [d, w] = this.m; return this.put(id, (b.x + (b.vx / v) * l) * d, (b.z + (b.vz / v) * l) * w); }
  give(p: Pl) { const { S } = this; S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); S.ball.lastTeam = p.team; S.gain(p); p.ownT = 1; S.sinceKick = 1; S.events.length = 0; }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  arrow(x: number, z: number) { const l = hyp(x, z) || 1, u = (x / l) * this.m[0], v = (z / l) * this.m[1]; if (this.dev === 'pad') { this.pad.axes[0] = u; this.pad.axes[1] = v; } else for (const [k, a, b] of ARROWS) this.key(k, u * a + v * b > 0.38); }
  private poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); }
  step() { this.poll(); if (!this.full) this.S.refs[0].x = -70; this.S.step(DT, this.C.I); this.C.used(); this.n++; this.ev = this.S.events.splice(0); }
}
const lunges = (p: Pl) => p.state === 'slide' || p.state === 'charge', far = (S: Sim, p: Pl) => hyp(S.ball.x - p.x, S.ball.z - p.z);
/** bütün sahanın bir karesi tek sayıda: ikiz koşular aynı kaldıkça aynı sayıları verir */
const mark = (S: Sim) => { let h = S.ctrl.id; const mix = (x: number) => { h = (Math.imul(h, 31) + Math.round(x * 1e6)) | 0; }, b = S.ball; for (const p of S.ps) { mix(p.x); mix(p.z); mix(p.face); mix(p.t); } for (const x of [b.x, b.y, b.z, b.owner ? b.owner.id : -1, S.me.charge, S.me.buf ? 1 : 0, S.rng.s]) mix(x); return h; };

/** Tuşun indiği kareden beri: `now` = aynı karede dönüştüğü komut, `kick` = çıkan ilk vuruş, `by` = vuran, `to` = kime gitti, `n` = kaç vuruş */
interface Told { now: string; kick: string; by: Pl | null; to: Pl | null; n: number; lunge: boolean; marks: number[] }
/** `key` = null: aynı eller, tuşsuz. `each` her kareden sonra sahneyi sürdürür */
function press(g: Game, key: Key | null, hold: number, arrow: (t: number) => readonly [number, number], steps = 110, each?: (t: number) => void): Told {
  const { S } = g, r: Told = { now: '', kick: '', by: null, to: null, n: 0, lunge: false, marks: [] }; for (let t = 0; t < steps; t++) {
    g.arrow(...arrow(t)); if (key !== null) g.key(key, t < hold); g.step(); r.marks.push(mark(S)); if (!t) r.now = S.me.wants; if (S.mates(0).some(lunges)) r.lunge = true; for (const e of g.ev) if (e.e === 'kick' && !e.p.team) { r.n++; if (!r.kick) { r.kick = e.kind; r.by = e.p; r.to = S.ball.target; } } each?.(t);
  } if (key !== null) g.key(key, false); return r;
}
const NONE = () => [0, 0] as const, FRONT = () => [1, 0] as const, same = (a: Told, b: Told) => a.marks.every((x, i) => x === b.marks[i]);
/** her tuş, ayna ve değer; `f` '' = tamam, null = sahne kurulamadı */
const every = (name: string, least: number, keys: Button[], values: readonly number[], f: (b: Button, m: Way, v: number, x: number) => string | null) => { let n = 0; const L: string[] = []; for (const b of keys) for (const m of WAYS) for (const v of found) for (const x of values) { const r = f(b, m, v, x); if (r === null) continue; n++; if (r) L.push(`${b.name} sahne ${v} ${m}+${x} ${r}`); } check(name, n >= least && !L.length, `${n - L.length}/${n}${some(L)}`); };

// ------------------------------------------------------------------ 1. uzakta sahipsiz kalan pas
/** Arkadaşın uzun pası bize gelirken yolda duran rakibin ayağından seker (Sim.toe) ve sahipsiz kalır. Topun yeni yolunda bir arkadaş (9) durur. Adamımız `x` metrede, topa en az 15 metre uzakta; null = rakip topu durdurdu ya da kaçırdı */
function stray(dev: Dev, m: Way, v: number, x = 0) {
  const g = new Game(dev, m, 700 + v), { S } = g, me = g.put(8, x, 0), pal = g.put(5, x - 27, 3), foe = g.put(20, x - 20, 3 * (20 / 27) + (v % 5) * 0.1 - 0.2); g.S.me.man = pal; g.give(pal); S.startKick(pal, 'pass', 0.9, 0, 0, me); let hit = false; while (g.n < 90 && !hit && !(S.ball.owner && S.ball.owner !== pal)) { g.step(); hit = g.ev.some((e) => e.e === 'touch' && e.p === foe); }
  if (!hit || S.ball.owner || S.ball.target || S.ctrl !== me || far(S, me) < 15) return null; foe.off = true; const mate = g.ahead(9, 5); return { g, S, me, mate };
}
const found = Array.from({ length: 80 }, (_, v) => v).filter((v) => WAYS.every((m) => stray('kb', m, v))).slice(0, 8);
head('1. BİZE GELEN PAS UZAKTA RAKİPTEN SEKTİ'); check('sahneler gerçek: top rakibin ayağından seker, kimsenin değildir', found.length >= 6, `${found.length} sahne, top bize ${found.map((v) => { const s = stray('kb', WAYS[0], v)!; return far(s.S, s.me).toFixed(0); }).join('/')} m`);
const wait = (s: { g: Game }, n: number) => { for (let i = 0; i < n; i++) { s.g.arrow(0, 0); s.g.step(); } };
for (const hold of [4, 18]) every(`görülmeden basılan tuş aynı karede duyulur, topu alan arkadaş onu bir kez oynar (${hold} kare basılı)`, 300, KEYS, [0, 11],({ dev, key, want, kick }, m, v, after) => {
  const s = stray(dev, m, v); if (!s) return null; wait(s, after); if (s.S.ball.owner) return null; const r = press(s.g, key, hold, FRONT); return r.now !== want ? `komut ${r.now || 'yok'}` : r.lunge ? 'hamle' : !(dev === 'pad' && hold > 12 && want === 'pass' ? /^(pass|through)$/ : kick).test(r.kick) || r.by !== s.mate ? `vuruş ${r.kick || 'yok'}` : r.n > 1 ? `${r.n} vuruş` : '';
});
every('görüldükten sonra uzaktan basılan tuş hiçbir şey yapmaz, tuşsuz ikiziyle kare kare aynı', 200, KEYS, [BLIND + 2, BLIND + 6], ({ dev, key }, m, v, after) => {
  const go = (k: Key | null) => { const s = stray(dev, m, v); if (!s) return null; wait(s, after); return s.S.ball.owner || s.S.inter[0] === s.me || far(s.S, s.me) < 10 ? null : press(s.g, k, 4, NONE, 24); }, a = go(key), b = go(null); return !a || !b ? null : a.now ? `komut ${a.now}` : same(a, b) ? '' : 'ikizinden ayrıldı';
});
every('rakip onu kendi arkadaşına oynadıysa tuş duyulmaz', 200, KEYS, [0, 6], ({ dev, key }, m, v, after) => { const s = stray(dev, m, v); if (!s) return null; const to = s.g.put(21, 0, 25); s.S.ball.target = to; wait(s, after); if (s.S.inter[0] === s.me || far(s.S, s.me) < 10) return null; const r = press(s.g, key, 4, NONE, 20); return r.now ? `komut ${r.now}` : ''; });

// ------------------------------------------------------------------ 2. bacak yoldayken
head('2. BACAK YOLDAYKEN TOPU ARKADAŞ ALIR');
/** Gelen pasa ilk dokunuşta vurulacak: bacak salınmaya başladığı karede arkadaş (9) topun yolunda, bizim bir adım önümüzdedir. `alone` = arkadaş yok. Ok tuşla birlikte kalkar */
function swing({ dev, key, want }: Button, m: Way, v: number, alone: boolean, keep: boolean) {
  const g = new Game(dev, m, 800 + v), { S } = g, shot = want === 'shoot', x = shot ? 33 : 0, me = g.put(8, x, 0), pal = g.put(5, x - 13, shot ? 6 + (v % 3) : 3 - (v % 3)); g.put(10, x + 2, 13); g.put(7, x + 2, -13); g.put(6, x - 9, -16); S.me.man = pal; g.give(pal); S.startKick(pal, 'pass', 0.4, 0, 0, me); while (S.ball.owner === pal && g.n < 60) g.step(); if (shot) me.face = (m[0] * Math.PI) / 2;
  const aim = shot ? FRONT : () => [0, 1] as const, mate = S.ps[9]; let plan: Pl | null = null, legs = false; const r = press(g, key, 5, (t) => (t < 5 || keep ? aim() : [0, 0]), 90, () => { const k = me.kick; if (legs || !k?.first || k.done) return; legs = true; plan = k.target; if (!alone) { const b = S.ball, l = far(S, me); g.put(9, (me.x + ((b.x - me.x) / l) * 0.8) * m[0], (me.z + ((b.z - me.z) / l) * 0.8) * m[1]); } }); return { r, legs, plan: plan as Pl | null, me, mate };
}
for (const keep of [false, true]) every(`komutu o oynar, aynı arkadaşa ya da kaleye, bir kez (ok ${keep ? 'basılı' : 'tuşla kalktı'})`, 50,KEYS.filter((b) => b.want !== 'lob'), [0], (b, m, v) => {
  const lone = swing(b, m, v, true, keep); if (!lone.legs || lone.r.by !== lone.me) return null; const { r, plan, mate } = swing(b, m, v, false, keep); return !b.kick.test(r.kick) || r.by !== mate ? `vuruş ${r.kick || 'yok'} (${r.by?.idx ?? '-'})` : b.want === 'pass' && r.to !== plan ? `pas ${r.to?.idx ?? 'kimseye'}, istenen ${plan?.idx ?? 'kimse'}` : r.by === mate && r.lunge ? 'hamle' : '';
});

// ------------------------------------------------------------------ 3. ayaktan yeni kaçan top
head('3. TOP AYAĞIMIZDAN DAHA YENİ KAÇTI');
/** topu rakip dürttü: ayağımızın hemen önünde, yavaşça uzaklaşır */
const poked = (dev: Dev, m: Way, v: number) => { const g = new Game(dev, m, 900 + v), { S } = g, me = g.put(8, 10 + v, 2), b = S.ball; S.me.man = me; g.give(me); for (let i = 0; i < 6 + v; i++) { g.arrow(1, 0); g.step(); } Object.assign(b, { owner: null, last: S.ps[20], lastTeam: 1, target: null, vx: (hyp(me.vx, me.vz) + 2.5) * m[0], vz: 0 }); me.cool = 0.25; S.sinceKick = 0.25; return { g, S, me }; };
every('topu hâlâ ayağında sanan her tuşla duyulur, kaymaz, topa yetişince vurur', 300, KEYS, [0, 4, 8], ({ dev, key, want, kick }, m, v, after) => { const { g, S, me } = poked(dev, m, v % 8); for (let i = 0; i < after; i++) { g.arrow(1, 0); g.step(); } if (S.ball.owner) return null; const r = press(g, key, 4, FRONT); return r.now !== want ? `komut ${r.now || 'yok'}` : r.lunge ? 'hamle' : !kick.test(r.kick) || r.by !== me ? `vuruş ${r.kick || 'yok'}` : ''; });
/** Adamımız topla koşarken düşürülür (`own`: düşmez, topu boşluğa kendisi uzaklaştırır). Artık topa 14 metreden uzaktaki arkadaşı (10) oynuyoruz */
const lost = (dev: Dev, m: Way, v: number, own: boolean) => {
  const g = new Game(dev, m, 930 + v), { S } = g, me = g.put(8, 0, 2), b = S.ball; S.me.auto = false; S.me.man = me; g.give(me); for (let i = 0; i < 8 + v; i++) { g.arrow(1, 0); g.step(); }
  if (own) { S.startKick(me, 'clear', 0.7, m[0], 0, null); while (b.owner === me && g.n < 90) g.step(); } else { S.knock(me, me.vx, me.vz, 0.6, true); Object.assign(b, { vx: 6 * m[0], vz: 0 }); } S.me.man = g.put(10, -14, 8); return { g, S, me };
};
every('adamı düşürülüp değişti, görülmeden basılan tuş duyulur, topu alan arkadaş onu bir kez oynar', 300, KEYS, [0, 5, 10], ({ dev, key, want, kick }, m, v, after) => { const s = lost(dev, m, v % 8, false), mate = s.g.ahead(9, 5); wait(s, after); if (s.S.ball.owner) return null; const r = press(s.g, key, 4, FRONT); return r.now !== want ? `komut ${r.now || 'yok'}` : r.lunge ? 'hamle' : !kick.test(r.kick) || r.by !== mate ? `vuruş ${r.kick || 'yok'}` : r.n > 1 ? `${r.n} vuruş` : ''; });
every('topu kendisi uzaklaştırdıysa ikinci basış duyulmaz', 300, KEYS, [0, 5, 10], ({ dev, key }, m, v, after) => { const s = lost(dev, m, v % 8, true); wait(s, after); if (s.S.ball.owner || s.S.inter[0] === s.S.ctrl) return null; const r = press(s.g, key, 4, NONE, 40); return r.now ? `komut ${r.now}` : r.kick; });

// ------------------------------------------------------------------ 4. hayalet vuruş yok
head('4. HAYALET VURUŞ YOK');
/** kaleye 28 metredeki forvet basar, top kaleye 46 metreden uzaktaki kendi savunmacımıza (3) seker */
const back = (b: Button, m: Way, v: number) => { const s = stray(b.dev, m, v, 25); if (!s) return null; const { S } = s, ball = S.ball; s.mate.off = true; ball.vx = -Math.abs(ball.vx) * m[0]; const p = s.g.ahead(3, 4); return hyp(S.goalX(0) - p.x, p.z) < 47 ? null : press(s.g, b.key, 6, NONE, 100); };
every('forvetin şutu çok gerideki savunmacıda uzaklaştırmaya dönmez', 20, KEYS.filter((b) => b.want === 'shoot'), [0], (b, m, v) => { const r = back(b, m, v); return !r ? null : r.now !== 'shoot' ? `komut ${r.now || 'yok'}` : r.kick && `${r.kick} (${r.by!.idx})`; });
every('aynı sahnede pası savunmacı oynar', 20, KEYS.filter((b) => b.want === 'pass'), [0], (b, m, v) => { const r = back(b, m, v); return !r ? null : PASS.test(r.kick) && r.by?.idx === 3 ? '' : `vuruş ${r.kick || 'yok'}`; });
/** Topla dönüp pas verecekken top ayağından alınır, `gap` kare sonra arkadaşta */
const broken = ({ dev, key }: Button, m: Way, gap: number, v: number) => { const g = new Game(dev, m, 950 + v), { S } = g, me = g.put(8, 0, 0), mate = g.put(9, 3, 4), b = S.ball; g.put(10, -12, v % 4); S.me.man = me; g.give(me); let lost = -1; const r = press(g, key, 3, () => [-1, 0], 90, (t) => { if (lost < 0 && me.kick && !me.kick.done && me.t < 0) { lost = t; me.cool = 99; Object.assign(b, { owner: null, last: S.ps[20], lastTeam: 1, target: null, vx: 0, vz: 0 }); } if (lost >= 0 && t === lost + gap) { S.putBall(mate.x + 0.4 * m[0], mate.z); b.lastTeam = 0; S.gain(mate); } }); return lost < 0 ? null : { r, mate }; };
every('vuramadan kaptırılan pas: görülmeden arkadaşa geçen topla oynanır', 20, KEYS.filter((b) => b.want === 'pass'), [2, 6], (b, m, v, gap) => { const x = broken(b, m, gap, v); return !x ? null : x.r.kick === 'pass' && x.r.by === x.mate ? '' : `vuruş ${x.r.kick || 'yok'}`; });
every('daha geç geçerse oynanmaz', 20, KEYS.filter((b) => b.want === 'pass'), [16, 40], (b, m, v, gap) => { const x = broken(b, m, gap, v); return !x ? null : x.r.kick; });

// ------------------------------------------------------------------ 5. maçlar
head('5. GECİKMELİ GÖZLE MAÇLAR');
/** Bir hücum basışı ve ardından olan. `idle` = komut ne bekliyor ne oynanıyor, ama oynadığımız adam topla duruyor: kare */
interface Press { id: string; heard: boolean; strayed: boolean; by: Pl; kicks: number; cut: boolean; out: string; end: string; idle: number }
/** Eller BLIND kare önceki resme göre basar: top kendisindeyse ya da ona geliyorsa hücum tuşları, rakipteyse hamle. Bir basış sonuçlanmadan ötekine geçmez */
function match(no: number): Press[] {
  const g = new Game(no % 2 ? 'pad' : 'kb', WAYS[0], 2600 + no, [0.45, 0.76, 0.95][no % 3]), { S } = g, b = S.ball, R = new Rng(no + 31), mine = KEYS.filter((k) => k.dev === g.dev), hit: Key = g.dev === 'kb' ? 'KeyD' : 0, pass = mine[0].key, shot = mine.find((k) => k.want === 'shoot')!.key, past: { saw: string; x: number; z: number }[] = [], list: Press[] = [], /** hiçbir komut beklemezken başlayan vuruş: sıkışan adam yüksek topu kendiliğinden kafayla arkadaşına indirir */ unasked = new WeakSet<object>(); let P: Press | null = null, key: Key | null = null, left = 0, t = 0, kept = 0, rest = 30, came = -99;
  while (g.n < 60 * 260 && S.phase !== 'full' && !S.so) {
    const me = S.ctrl, n = g.n, o = b.owner, saw = S.phase !== 'play' ? '' : o ? (o === me ? 'bende' : o.team ? 'rakipte' : 'bizde') : b.target === me ? 'geliyor' : 'boşta'; if (saw === 'geliyor') came = n; past.push({ saw, x: b.x, z: b.z }); const v = past[Math.max(0, n - BLIND)], gx = S.goalX(0) - me.x, l = hyp(v.x - me.x, v.z - me.z); let fresh = false;
    const strayed = saw === 'boşta' && !b.target && !b.shot && b.last !== me && me.state === 'move' && n - came < BLIND && l > 9 && far(S, me) > 9;      // seyrek bir an: aşağıda basışların bir kısmı bilerek oraya konur
    if (n % 6 === 0) { if (v.saw === 'bende') g.arrow(gx, -me.z * 0.3 + Math.sin(n / 50) * 12); else if (l > 0.4) g.arrow(v.x - me.x, v.z - me.z); } if (key !== null && --left <= 0) { g.key(key, false); key = null; rest = R.int(8, 26); }
    if (S.set?.taker === me && S.set.ready && S.phase !== 'play') { if (!P && key === null && n % 50 === 25) { key = S.set.kind === 'penalty' ? shot : pass; left = 14; } }
    else if (!P && key === null && S.phase === 'play' && --rest < 0 && !S.me.wants && me.state !== 'kick') {
      if (v.saw === 'rakipte' && l < 3 && R.chance(0.14)) { key = hit; left = R.int(2, 6); } else if ((v.saw === 'bende' && R.chance(0.05)) || (v.saw === 'geliyor' && R.chance(strayed ? 0.3 : l > 9 ? 0.01 : 0.1))) { const k = R.pick(mine); key = k.key; left = R.int(3, 14); fresh = true; t = kept = 0; P = { id: `maç ${no}, kare ${n}, ${k.name}`, heard: false, strayed, by: me, kicks: 0, cut: false, out: '', end: '', idle: 0 }; }
    }
    if (key !== null) g.key(key, true); const leg = me.kick && !me.kick.done ? me.kick : null, wanted = !!S.me.wants; g.step(); const p = P as Press | null, c = S.ctrl; if (c.kick && c.kick !== leg && !wanted && !S.me.wants) unasked.add(c.kick); if (p) {
      const now = b.owner; if (fresh) p.heard = !!S.me.wants; for (const e of g.ev) if (e.e === 'kick' && (e.p === me || e.p === c)) { if (!(e.kind === 'header' && e.p.kick && unasked.has(e.p.kick))) p.kicks++; p.out ||= e.kind; p.by = e.p; } if (S.me.buf) kept++; t++; if (leg && !leg.done && me.kick !== leg) p.cut = true;
      if (S.phase !== 'play') p.end ||= 'oyun durdu'; else if (now?.team) p.end ||= 'top rakibe geçti'; else if (now && S.inHands(now)) p.end ||= 'kaleci tuttu'; else if (leg?.done && !p.out) p.end ||= 'boşa sallandı'; else if (p.cut && !p.out && now !== c && !S.me.wants && !c.kick) p.end ||= 'vuramadan kaptırdı'; else if (kept >= 60 && wanted && !S.me.wants && !c.kick) p.end ||= 'süresi doldu';
      if (!p.out && !p.end && key === null && now === c && c.state === 'move' && !S.me.wants && !c.kick) p.idle++; if (key === null && (p.end || p.idle > 15 || (p.out && t > 30 && !S.me.wants && c.state !== 'kick') || t > 400)) { list.push(p); P = null; }
    }
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  if (key !== null) g.key(key, false); return list;
}
{
  const N = 150, L = Array.from({ length: N }, (_, no) => match(no)).flat(), ids = (f: (p: Press) => boolean) => L.filter(f).map((p) => p.id), swallowed = ids((p) => p.idle > 15), twice = ids((p) => p.kicks > 1), strayed = L.filter((p) => p.strayed), deaf = strayed.filter((p) => !p.heard).map((p) => p.id), ends = new Map<string, number>(); for (const p of L) { const k = p.out ? 'oynandı' : p.end || 'sonuçsuz'; ends.set(k, (ends.get(k) ?? 0) + 1); }
  console.log(`  ${N} maç, ${L.length} hücum basışı: ${[...ends].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  check('top ayağımızdayken yutulan komut yok, adam değişse de', L.length > 800 && !swallowed.length, `${swallowed.length}/${L.length}${some(swallowed)}`); check('bir basış en çok bir vuruş çıkarır', !twice.length, `${twice.length}/${L.length}${some(twice)}`); check('uzakta seken pasa görülmeden basılan tuş duyulur', strayed.length > 0 && !deaf.length, `${strayed.length - deaf.length}/${strayed.length}${some(deaf)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
