// node --experimental-transform-types tools/passguard.ts - bize gelen pası rakip tam ayağımızın dibinde kapar: o pas için basılan şut, orta ya da pas tuşu ne olur?
// Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s). Topu rakip kendisi alır, ona elle verilmez. Her sahne dört aynada oynanır: iki hücum yönü, sahanın iki yanı.
// 1 kapılan pas: kimse görmüş olamadan basılan tuş kayma, omuz ya da pres olmaz, oklar yine dinlenir  2 savunma gecikmez: aynı tuş aynı karede hamledir, rakip tam o karede çalıma başlasa da  3 top gelirken basılan tuş yine ilk vuruştur  4 gecikmeli gözle oynanan maçlar
// Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls, KEYS, PAD } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Input, type Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Key = string | number; type Way = readonly [1 | -1, 1 | -1]; interface Button { dev: Dev; key: Key; name: string; /** topsuzken kayar, yoksa omuz ve pres */ ground: boolean }
const DT = 1 / 60, hyp = Math.hypot, WAYS: Way[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */
const BLIND = 12;
/** m: bundan yakında kapılan top ayağımızın dibinde kapılmıştır; hamlenin menzili (Sim.tackle) */
const FEET = 2, REACH = 2.7;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); }, head = (t: string) => console.log(`\n${t}`);

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
/** topla da topsuz da işi olan tuşlar */
const BOTH: Button[] = [{ dev: 'kb', key: 'KeyD', name: 'klavye D', ground: false }, { dev: 'kb', key: 'KeyA', name: 'klavye A', ground: true }, { dev: 'pad', key: 2, name: 'kumanda X', ground: true }, { dev: 'pad', key: 1, name: 'kumanda B', ground: true }, { dev: 'pad', key: 0, name: 'kumanda A', ground: false }];
const ARROWS: readonly [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];

/** Bir maç ve birinci kişinin aygıtı. Yerler ve oklar sahneye göredir, `m` onları sahaya çevirir */
class Game {
  S: Sim; C: Controls; dev: Dev; m: Way; n = 0; ev: Ev[] = []; /** bu karede kaymaya ya da hamleye gerçekten başlayanlar, sonu ne olursa olsun */ went = new Set<Pl>(); /** ikinci kişi: aynı takımda ya da (`rival`) karşımızda */ two: Input | null; private full: boolean; private ears: typeof ears = {}; private held = new Set<Key>();
  private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(dev: Dev, m: Way, seed: number, o: { full?: number; pair?: boolean; rival?: boolean } = {}) {
    this.dev = dev; this.m = m; this.full = !!o.full; this.two = o.pair || o.rival ? newInput() : null; ears = this.ears; const S = (this.S = new Sim({ half: o.full ? 45 : 6000, difficulty: o.full ?? 0.76, seed, human: true, ...(o.pair && { seats: [0, 0] as const }), ...(o.rival && { seats: [0, 1] as const }) }, [0.8, 0.8])), C = (this.C = new Controls()); C.ball = () => S.me.onBall; const set = S.setState.bind(S); S.setState = (p, s, clip, rate) => { if (s === 'slide' || s === 'charge') this.went.add(p); set(p, s, clip, rate); }; this.poll(); C.used(); if (o.full) { S.setPhase('kickoff'); return; }
    S.dir = [m[0], -m[0]]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) this.put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  }
  /** `live` = bilgisayar onu oynatır, yoksa yerinde durur */
  put(id: number, x: number, z: number, vx = 0, vz = 0, live = false): Pl {
    const { S, m: [d, w] } = this, p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * w, vx: vx * d, vz: vz * w, face: hyp(vx, vz) ? Math.atan2(vx * d, vz * w) : (S.dir[p.team] * Math.PI) / 2, think: live ? 0 : 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p;
  }
  give(p: Pl) { const { S } = this; S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); S.ball.vx = p.vx; S.ball.vz = p.vz; S.ball.lastTeam = p.team; S.gain(p); p.ownT = 1; S.sinceKick = 1; S.events.length = 0; }
  /** bizden birinin topu `to`ya gelir: ondan (x, z) ötede, o hızla */
  roll(to: Pl, x: number, z: number, pace: number, y = 0.11, vy = 0) { const { S, m: [d, w] } = this, l = hyp(x, z); S.putBall(to.x + x * d, to.z + z * w); Object.assign(S.ball, { y, vy, vx: (-x / l) * pace * d, vz: (-z / l) * pace * w, lastTeam: 0, target: to }); S.sinceKick = 0; }
  /** Rakip yola son anda girer: top `to`ya `gap` + 1,2 m kala, ondan `gap` metre önde ve yolun `side` metre yanında. Topu aldığı kare, -1 = alamadı */
  cut(to: Pl, id: number, gap: number, side: number, limit = 1e9): { foe: Pl; at: number } {
    const { S } = this, b = S.ball, foe = S.ps[id], over = () => this.n >= limit; while (!over() && this.n < 200 && !b.owner && far(S, to) > gap + 1.2) this.step(); if (over() || b.owner) return { foe, at: -1 };
    const l = far(S, to), x = (b.x - to.x) / l, z = (b.z - to.z) / l, v = -Math.sign(side) * 1.5; this.put(id, 0, 0, 0, 0, true); Object.assign(foe, { x: to.x + x * gap - z * side, z: to.z + z * gap + x * side, vx: -z * v, vz: x * v, face: Math.atan2(x, z) }); while (!over() && this.n < 260 && !b.owner) this.step(); return { foe, at: b.owner === foe ? this.n : -1 };
  }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  arrow(x: number, z: number) { const l = hyp(x, z) || 1, u = (x / l) * this.m[0], v = (z / l) * this.m[1]; if (this.dev === 'pad') { this.pad.axes[0] = u; this.pad.axes[1] = v; } else for (const [k, a, b] of ARROWS) this.key(k, u * a + v * b > 0.38); }
  /** p'den topa */ chase(p: Pl) { const b = this.S.ball; this.arrow((b.x - p.x) * this.m[0], (b.z - p.z) * this.m[1]); }
  private poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); }
  step() { const { S, C, two } = this; this.poll(); this.went.clear(); if (!this.full) S.refs[0].x = -70; S.step(DT, two ? [C.I, two] : C.I); C.used(); this.n++; this.ev = S.events.splice(0); }
}
const far = (S: Sim, p: Pl) => hyp(S.ball.x - p.x, S.ball.z - p.z), lunges = (p: Pl) => p.state === 'slide' || p.state === 'charge';
/** pas ayağına varmak üzere: yerde, dibinde, yaklaşıyor ve adam ayakta (oyunun kendi ölçüsünden ayrı yazıldı) */
const arriving = (S: Sim, p: Pl) => { const b = S.ball, x = p.x - b.x, z = p.z - b.z; return !b.owner && b.target === p && p.state === 'move' && b.y < 0.75 && hyp(x, z) < FEET && (b.vx - p.vx) * x + (b.vz - p.vz) * z > 0; };
/** hamlenin yetişmesi gereken yol, oyunun baktığı gibi: topun sahibiyle birlikte gittiği yere, m */
const range = (S: Sim, p: Pl) => { const b = S.ball, o = b.owner!; return hyp(b.x + 0.16 * (0.3 * b.vx + 0.7 * o.vx) - p.x, b.z + 0.16 * (0.3 * b.vz + 0.7 * o.vz) - p.z); };
/** Bu karede hamleye girdi mi? Gerçekten başlamış olmalı ve karenin sonunda ayakta bekliyor olmamalı: rakibin tam o karede çalıma başlaması mazeret değildir. Yalnız bacak arası çalım ayaklarını o karede alır, ekranda da bacakları açık kalır */
const goes = (g: Game, p: Pl) => (g.went.has(p) && p.state !== 'move') || (p.state === 'down' && g.ev.some((e) => e.e === 'beat' && e.on === p && e.kind === 'nutmeg'));
/** tuş iner: aynı karede hamleye girdi mi? */
const acts = (g: Game, p: Pl, key: Key) => { g.chase(p); g.key(key, true); g.step(); const ok = goes(g, p); g.key(key, false); return ok; };
/** hamle ona yetişir: top menzilin içinde, adam ayakta, soğuması yok */
const ready = (g: Game, p: Pl, foe: Pl) => g.S.ball.owner === foe && g.S.ctrl === p && p.state === 'move' && p.cool <= 0 && range(g.S, p) < REACH - 0.1;

// ------------------------------------------------------------------ 1. ayağının dibinde kapılan pas
/** Arkadaşın pası sekiz ayrı yerden, üç hızda gelir, rakip onu adamımızın bir adım önünde kapar. `at` = topun onda olduğu ilk kare, -1 = kapamadı; `till` = o karede dur */
function theft(dev: Dev, m: Way, v: number, till?: number) {
  const g = new Game(dev, m, 300 + v), a = (v % 8) * 0.785 + 0.2, D = [8, 11, 14][v % 3], me = g.put(8, 0, 0), pal = g.put(5, Math.cos(a) * D, Math.sin(a) * D); me.face = Math.atan2(pal.x - me.x, pal.z - me.z); pal.face = me.face + Math.PI; g.S.me.man = pal; g.give(pal); g.S.startKick(pal, 'pass', [0.15, 0.4, 0.7][(v >> 1) % 3], 0, 0, me); while (g.S.ball.owner === pal && g.n < 60) g.step();
  return { g, me, ...g.cut(me, 20, [0.8, 1, 1.2, 1.4][(v >> 2) % 4], v & 1 ? 0.3 : -0.3, till) };
}
head('1. PAS AYAĞININ DİBİNDE KAPILDI');
const scenes = Array.from({ length: 32 }, (_, v) => v).filter((v) => theft('kb', WAYS[0], v).at > 0), gaps = scenes.map((v) => { const { g, me } = theft('kb', WAYS[0], v); return far(g.S, me); });
check('sahneler gerçek: topu rakip kendisi kapar', scenes.length >= 20 && Math.max(...gaps) < FEET, `${scenes.length}/32 sahne, top bize ${Math.min(...gaps).toFixed(1)}-${Math.max(...gaps).toFixed(1)} m`);
/** Tuş, topun el değiştirdiğini gösteren resimden `after` kare sonra iner, `hold` kare durur; null = aynı sahne tuşsuz */
function press(dev: Dev, key: Key | null, m: Way, v: number, after: number, hold: number) {
  const { g, me, foe } = theft(dev, m, v), r = { lunge: false, hunt: false, foul: 0, x: 0, z: 0, again: true }, go = () => { g.arrow(-1, 1); g.step(); }; for (let i = 0; i < after; i++) go(); if (me.state !== 'move' || g.S.ball.owner !== foe || g.S.ctrl !== me) return null;
  for (let i = 0; i < hold + 8; i++) { if (key !== null) g.key(key, i < hold); go(); if (g.S.ctrl !== me) break; if (lunges(me)) r.lunge = true; if (g.S.me.hunts) r.hunt = true; for (const e of g.ev) if (e.e === 'foul' && e.by === me) r.foul++; } r.x = me.x * m[0]; r.z = me.z * m[1]; if (key !== null && ready(g, me, foe)) r.again = acts(g, me, key); return r;
}
/** aynı sahne tuşsuz: ayağının dibinden açılan topa adam kendiliğinden de uzanır, o hamle tuşun değildir */
const twins = new Map<string, ReturnType<typeof press>>(), twin = (dev: Dev, m: Way, v: number, after: number, hold: number) => { const id = [dev, m, v, after, hold].join(); if (!twins.has(id)) twins.set(id, press(dev, null, m, v, after, hold)); return twins.get(id)!; };
for (const { dev, key, name } of BOTH) {
  let n = 0, lunge = 0, hunt = 0, foul = 0, drift = 0, stuck = 0; const each = [0, 0, 0, 0];
  for (const v of scenes) for (let after = 0; after < BLIND - 1; after++) for (const hold of [4, 40]) WAYS.forEach((m, i) => {
    const r = press(dev, key, m, v, after, hold); if (!r) return; const t = twin(dev, m, v, after, hold); n++; each[i]++; if (r.lunge && !t.lunge) lunge++; if (r.hunt) hunt++; if (r.foul > t.foul) foul++; if (hyp(t.x - r.x, t.z - r.z) > 1e-9) drift++; if (!r.again) stuck++;
  });
  check(`${name}: görülmeden basılan kayma, omuz ya da pres olmaz`, n > 1000 && !lunge && !hunt && !foul, `${n} basış, aynalarda ${each.join('/')}: ${lunge} hamle, ${hunt} pres, ${foul} faul`); check(`${name}: oklar tuşsuzken olduğu gibi dinlenir, yeniden basınca hamle eder`, !drift && !stuck, `${drift} sapma, ${stuck} duyulmayan`);
}

// ------------------------------------------------------------------ 2. savunma gecikmez
head('2. SAVUNMA GECİKMEZ: TUŞLA AYNI KAREDE');
/** null = sahne kurulamadı */
const every = (name: string, least: number, f: (b: Button, m: Way, v: number) => boolean | null, keys = BOTH) => { let n = 0, k = 0; for (const b of keys) for (const m of WAYS) for (const v of scenes.slice(0, 16)) { const r = f(b, m, v); if (r === null) continue; n++; if (r) k++; } check(name, n >= least && k === n, `${k}/${n}`); };
every('kapılan pastan 0,2 s sonra, artık görmüşken', 100, ({ dev, key }, m, v) => { const { g, me, foe } = theft(dev, m, v); for (let i = 0; i < BLIND; i++) { g.chase(me); g.step(); } return ready(g, me, foe) ? acts(g, me, key) : null; });
every('rakip topla üstümüze geliyor', 100, ({ dev, key }, m, v) => { const g = new Game(dev, m, 500 + v), foe = g.put(20, 5, (v % 5) * 0.4 - 0.8, -5, 0, true), me = g.put(8, 0, 0); g.S.me.man = me; g.give(foe); while (g.n < 90 && !ready(g, me, foe)) { g.chase(me); g.step(); } for (let i = 0; i < v % 4; i++) { g.chase(me); g.step(); } return ready(g, me, foe) ? acts(g, me, key) : null; });
every('pas bizden uzakta kesildi: kayarak giren', 60, ({ dev, key }, m, v) => { const g = new Game(dev, m, 600 + v), me = g.put(8, 0, 0); g.S.me.man = me; g.roll(me, 9, 0, 8); const { foe, at } = g.cut(me, 20, 3.6 + (v % 4) * 0.3, 0.2); return at < 0 || far(g.S, me) < FEET + 0.3 || g.S.ball.owner !== foe || g.S.ctrl !== me ? null : acts(g, me, key); }, BOTH.filter((b) => b.ground));
every('top az önce rakipteydi: hamle, topu yeni kapana da', 100, ({ dev, key }, m, v) => { const g = new Game(dev, m, 700 + v), me = g.put(8, 0, 0), one = g.put(21, 2.6, 0.3); g.S.me.man = me; g.give(one); g.step(); one.cool = 9; g.roll(me, 2, 0, 8); const { foe, at } = g.cut(me, 20, 1 + (v % 3) * 0.1, 0.1); if (at < 0 || at > 8) return null; for (let i = 0; i < v % 3; i++) g.step(); return ready(g, me, foe) ? acts(g, me, key) : null; });
every('Q ile başka adam alıp basan', 60, ({ dev, key }, m, v) => {
  const { g, me, foe } = theft(dev, m, v), other = g.put(6, 0, 0), q = dev === 'kb' ? 'KeyQ' : 4; other.x = foe.x + 1.2 * m[0]; other.z = foe.z + 1.2 * m[1]; g.step(); g.key(q, true); g.step(); g.key(q, false); g.step(); return g.S.ctrl !== me && ready(g, g.S.ctrl, foe) ? acts(g, g.S.ctrl, key) : null;
});
every('havadan gelen topu rakip göğsüyle aldı', 60, ({ dev, key }, m, v) => { const g = new Game(dev, m, 800 + v), me = g.put(8, 0, 0); g.S.me.man = me; g.roll(me, 4, 0, 8, 1.2, 1.4 + (v % 3) * 0.2); let low = false; const step = g.step.bind(g); g.step = () => { step(); low ||= arriving(g.S, me); }; const { foe, at } = g.cut(me, 20, 1 + (v % 4) * 0.1, 0.1); return at < 0 || low || !ready(g, me, foe) ? null : acts(g, me, key); });
every('yalnız hamleye ayrılmış tuş', 60, ({ dev, key }, m, v) => { const { g, me, foe } = theft(dev, m, v); g.C.wear({ ...KEYS, KeyF: ['slide'], KeyG: ['tackle'] }, { ...PAD, 10: ['slide'] }); g.step(); return ready(g, me, foe) ? acts(g, me, key) : null; }, [{ dev: 'kb', key: 'KeyF', name: '', ground: true }, { dev: 'kb', key: 'KeyG', name: '', ground: false }, { dev: 'pad', key: 10, name: '', ground: true }]);
{ // iki kişi aynı takımda: pas birincinin adamına geliyordu, ikincisi zaten savunuyor
  let n = 0, k = 0, first = 0; for (const { dev, key, ground } of BOTH) for (const m of WAYS) for (let v = 0; v < 8; v++) {
    const g = new Game(dev, m, 900 + v, { pair: true }), me = g.put(8, 0, 0), mate = g.put(6, 1.6, 1.6), [one, two] = g.S.people.all, I = g.two!; one.man = me; two.man = mate; g.roll(me, 5, 0, 7 + (v % 3)); const { foe } = g.cut(me, 20, 1 + (v % 4) * 0.1, -0.2); for (let i = 0; i < v % 3; i++) g.step(); if (!ready(g, me, foe) || two.man !== mate || mate.state !== 'move' || far(g.S, mate) > REACH - 0.5) continue;
    for (const q of [I.shoot, ground ? I.slide : I.tackle]) q.pressed = q.down = true; n++; if (acts(g, me, key)) first++; if (lunges(mate)) k++;
  }
  check('iki kişi: pası bekleyenin tuşu hamle olmaz, yanındakininki hemen olur', n > 60 && k === n && !first, `${k}/${n}, bekleyen ${first}`);
}
/** Rakip topla üstümüze gelir, biz ona koşarız; 4 metreden 2 metreye kadar değişik yerlerde basmaya hazırız. `rival` = topu süren de bir kişi */
function facing(dev: Dev, m: Way, v: number, rival = false) {
  const g = new Game(dev, m, 1000 + v, { rival }), foe = g.put(20, 5, (v % 5) * 0.4 - 0.8, -5, 0, true), me = g.put(8, 0, 0), go = () => { g.chase(me); g.step(); }; g.S.me.man = me; if (g.two) { g.S.people.all[1].man = foe; g.two.mx = -m[0]; } g.give(foe); while (g.n < 90 && !ready(g, me, foe)) go(); for (let i = 0; i < (v * 3) % 14; i++) go(); return { g, me, foe };
}
/** Basacağımız adımın başında rakip çalıma başlar: bilgisayar da tuşlardan önce karar verir. Yakındayken yana da çıkar. false = başlayamadı, tutmadı ya da bacak arası oldu */
const feints = (g: Game, me: Pl, foe: Pl, v: number) => { const { S, m: [d, w] } = g, [x, z] = [[1, 0], [0.35, 1], [0.35, -1]][hyp(me.x - foe.x, me.z - foe.z) > 2.6 ? 0 : v % 3]; return ready(g, me, foe) && S.skill(foe, -d * x, w * z) && me.state === 'move' && S.events.some((e) => e.e === 'beat' && e.on === me); };
every('rakip tam o karede çalıma başlar: tuş yutulmaz, hamle yine o karede çıkar', 150, ({ dev, key }, m, v) => { const { g, me, foe } = facing(dev, m, v); return feints(g, me, foe, v) ? acts(g, me, key) : null; });
every('o hamle bedava değildir: çalım sürerken topu alamaz, adam bir kez geçilmiş sayılır', 150, ({ dev, key }, m, v) => {
  const { g, me, foe } = facing(dev, m, v); if (!feints(g, me, foe, v)) return null; let beats = 0, won = false; const tell = () => { for (const e of g.ev) if (e.e === 'beat' && e.on === me) beats++; else if (e.e === 'steal' && e.p === me) won = true; won ||= g.S.ball.owner === me; }; acts(g, me, key); tell(); for (let i = 0; i < 60 && foe.state === 'trick'; i++) { g.chase(me); g.step(); tell(); } return beats === 1 && !won;
});
every('basmayan kendiliğinden atlamaz, bir kare sonra basan önce toparlanır', 150, ({ dev, key }, m, v) => { const { g, me, foe } = facing(dev, m, v); if (!feints(g, me, foe, v)) return null; g.chase(me); g.step(); return !g.went.has(me) && me.cool > 0.1 && !acts(g, me, key); });
{ // karşılıklı iki kişi aynı karede basar, biri çalıma biri hamleye: adımda kimin önce geldiği (sırayla) tuşu yutmaz
  let n = 0, k = 0; const turn = [0, 0]; for (const { dev, key } of BOTH) for (const m of WAYS) for (const v of scenes) {
    const { g, me, foe } = facing(dev, m, v, true), q = g.two!.change, first = (g.S.tick + 1) & 1; if (!ready(g, me, foe)) continue; q.pressed = q.down = true; const ok = acts(g, me, key); q.pressed = q.down = false; if (!g.ev.some((e) => e.e === 'trick' && e.p === foe)) continue; n++; turn[first]++; if (ok) k++;
  }
  check('karşılıklı iki kişi: aynı karede çalım ve hamle, önce kim okunursa okunsun', turn[0] > 50 && turn[1] > 50 && k === n, `${k}/${n}, önce savunan ${turn[0]}, önce çalım ${turn[1]}`);
}

// ------------------------------------------------------------------ 3. gelen top
head('3. TOP GELİRKEN BASILAN TUŞ');
{
  let n = 0, k = 0, early = 0, wild = 0; const L: string[] = []; for (const { dev, key, name } of BOTH) for (const m of WAYS) {
    const go = (till: number) => { const g = new Game(dev, m, 41), me = g.put(8, 20, 3), pal = g.put(5, 10, -2); g.S.me.man = pal; g.give(pal); g.S.startKick(pal, 'pass', 0.3, 0, 0, me); while (g.n < till && g.S.ball.owner !== me) g.step(); return { g, me }; }, at = go(200).g.n;
    for (const lead of [2, 5, 9]) { const { g, me } = go(at - lead); let out = ''; g.arrow(1, 0); for (let i = 0; i < 100 && !out; i++) { g.key(key, i < 6); g.step(); if (lunges(me)) out = 'hamle'; for (const e of g.ev) if (e.e === 'kick' && e.p === me) out = e.kind; } n++; if (out && out !== 'hamle') k++; else L.push(`${name} ${lead}: ${out || 'hiç'}`); }
    for (const v of scenes) { const { at: x } = theft(dev, m, v); for (const lead of [1, 3, 6]) { const { g, me } = theft(dev, m, v, x - lead); early++; for (let i = 0; i < 20; i++) { g.key(key, i < 12); g.step(); if (lunges(me)) { wild++; break; } } } }
  }
  let away = 0, balls = 0; for (const { dev, key, name } of BOTH.filter((b) => ['KeyD', 2, 1].includes(b.key))) for (const m of WAYS) for (const pace of [10, 14, 18]) { // kendi kalemizin önünde, top rakipten geliyor, şut tuşu
    const g = new Game(dev, m, 61), me = g.put(8, -43, 3), b = g.S.ball; g.S.me.man = me; g.roll(me, 9, 2, pace); b.target = null; b.lastTeam = 1; b.last = g.S.ps[20]; let hit = false; balls++; for (let i = 0; i < 90 && !hit; i++) { g.key(key, i >= 4 && i < 9); g.step(); hit = g.ev.some((e) => e.e === 'kick' && e.p === me) || lunges(me); } if (hit) away++; else L.push(`${name} ${pace} m/s: hiç`);
  }
  check('kendi kalemizin önünde rakipten gelen top uzaklaştırılır', away === balls, `${away}/${balls}`); check('hazır edilen vuruş çıkar', k === n, `${k}/${n}${L.length ? ': ' + L.slice(0, 3).join(', ') : ''}`); check('kapılmadan hemen önce basılıp tutulan da hamle olmaz', early > 200 && !wild, `${wild}/${early}`);
}

// ------------------------------------------------------------------ 4. maçlar
head('4. GECİKMELİ GÖZLE MAÇLAR');
{
  /** Eller BLIND kare önceki resme göre basar, gelen pasa ise hiç basmaz: `thefts` = pasın dibinde kapıldığı kareler, `own` = menzildeki hamleler, `late` = aynı karede başlamayanları, `met` = rakibin çalımıyla aynı kareye gelenleri. `till` = o karede dur: aynı maç hep aynı yere gelir */
  const match = (no: number, till = 60 * 240) => {
    const thefts: number[] = [], late: string[] = []; let own = 0, met = 0; const g = new Game(no % 2 ? 'pad' : 'kb', WAYS[0], 1500 + no, { full: [0.45, 0.76, 0.95][no % 3] }), { S } = g, R = new Rng(no + 5), mine = BOTH.filter((b) => b.dev === g.dev), kick: Key = g.dev === 'kb' ? 'KeyS' : 0, shot: Key = g.dev === 'kb' ? 'KeyD' : 2, past: { saw: string; x: number; z: number }[] = []; let key: Key | null = null, left = 0, rest = 30, came = -99, to: Pl | null = null, foe = -99, had = -99;
    while (g.n < till && S.phase !== 'full' && !S.so) {
      const me = S.ctrl, b = S.ball, o = b.owner, n = g.n; past.push({ saw: S.phase !== 'play' ? '' : o ? (o === me ? 'bende' : o.team ? 'rakipte' : 'bizde') : b.target === me ? 'geliyor' : 'boşta', x: b.x, z: b.z }); const v = past[Math.max(0, n - BLIND)], gx = S.goalX(0) - me.x, l = hyp(v.x - me.x, v.z - me.z); if (n % 6 === 0) { if (v.saw === 'bende') g.arrow(gx, -me.z * 0.3 + Math.sin(n / 50) * 12); else if (l > 0.4) g.arrow(v.x - me.x, v.z - me.z); }
      if (arriving(S, me) && n - foe >= BLIND) { came = n; to = me; } if (o === me) had = n; const guarded = to === me && n - came < BLIND; if (o?.team && came === n - 1 && guarded) thefts.push(n); if (o?.team && !S.inHands(o)) foe = n;
      let fresh = false; if (key !== null && --left <= 0) { g.key(key, false); key = null; rest = R.int(6, 20); }
      if (S.set?.taker === me && S.set.ready && S.phase !== 'play') { if (key === null && n % 50 === 25) { key = S.set.kind === 'penalty' ? shot : kick; left = 14; } }
      else if (key === null && S.phase === 'play' && --rest < 0) { if (v.saw === 'rakipte' && l < 3 && R.chance(0.14)) { key = R.pick(mine).key; left = R.int(3, 16); fresh = true; } else if (v.saw === 'bende' && R.chance(0.05)) { key = Math.abs(gx) < 24 ? shot : kick; left = R.int(4, 18); } }
      if (key !== null) g.key(key, true); const near = !!o?.team && !S.inHands(o) && !!me.idx && ready(g, me, o); g.step();
      if (fresh && near && !guarded && n - had >= BLIND && S.ctrl === me && S.phase === 'play') { own++; if (g.ev.some((e) => e.e === 'beat' && e.on === me)) met++; if (!goes(g, me)) late.push(`maç ${no}, kare ${n}, tuş ${key}, adam ${me.id}, rakip ${o!.id}, ${me.state}, soğuma ${me.cool.toFixed(2)}`); }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    if (key !== null) g.key(key, false); return { g, mine, thefts, own, met, late };
  };
  const N = 24, all = Array.from({ length: N }, (_, no) => match(no)), sum = (f: (r: (typeof all)[number]) => number) => all.reduce((n, r) => n + f(r), 0), own = sum((r) => r.own), late = all.flatMap((r) => r.late); let n = 0, wild = 0; const tell: string[] = [];
  // aynı maç aynı kareye kadar yeniden oynanır, tuş bu kez kapılan pas için iner; '' = tuşsuz
  all.forEach(({ thefts, mine }, no) => { for (const x of thefts) for (const after of [0, 5, 10]) { const go = (key: Key | null) => { const { g } = match(no, x + after), me = g.S.ctrl; if (me.state !== 'move' || !g.S.ball.owner?.team) return null; for (let i = 0; i < 24; i++) { if (key !== null) g.key(key, i < 16); g.step(); if (lunges(me) || g.S.me.hunts) return true; } return false; }, idle = go(null); if (idle !== false) continue; for (const { key, name } of mine) { n++; if (go(key)) { wild++; tell.push(`maç ${no}, kare ${x}+${after}, ${name}`); } } } });
  console.log(`  ${N} maç, ${sum((r) => r.g.n)} kare, ${sum((r) => r.thefts.length)} pas ayağının dibinde kapıldı`); check('maçta kapılan pas için basılan tuş hamle olmaz', n >= 20 && !wild, `${wild}/${n}${tell.length ? ': ' + tell.slice(0, 4).join(' | ') : ''}`); check('menzildeki her başka hamle aynı karede başlar', own > 100 && !late.length, `${own - late.length}/${own}, ${sum((r) => r.met)} tanesi rakibin çalımıyla aynı karede${late.length ? ': ' + late.slice(0, 4).join(' | ') : ''}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
