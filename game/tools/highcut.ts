// node --experimental-transform-types tools/highcut.ts - arkadaşımızın havadan pası bize inerken rakip onu önümüzde göğsüyle ya da dizinde keser: o top için basılan şut, orta ya da pas tuşu ne olur?
// Yerdeki pasın eşi passguard.ts'tir. Burada pası arkadaşımız gerçekten vurur (alçak orta, yüksek orta, uzun top), top herkesin boyunu aşıp iner, rakip onu kendisi alır. Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s)
// Her sahne dört aynada oynanır: iki hücum yönü, sahanın iki yanı. Aynı sahne bir de rakipsiz oynanır: top gerçekten, hem de kimse kesildiğini göremeden bize varacaktı
// 1 kesilen yüksek pas  2 savunma gecikmez  3 yüksekten gelen topa vuruş  4 gecikmeli gözle oynanan maçlar
// Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls, KEYS, PAD } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Input, type KickKind, type Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Key = string | number; type Way = readonly [1 | -1, 1 | -1]; interface Button { dev: Dev; key: Key; name: string; /** topsuzken kayar, yoksa omuz ve pres */ ground: boolean }
const DT = 1 / 60, hyp = Math.hypot, WAYS: Way[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */
const BLIND = 12;
/** m: bundan yüksekteki topu kimse göğsüyle alamaz, bundan alçaktaki yerdeki top sayılır (passguard.ts); hamlenin menzili (Sim.tackle) */
const CHEST = 1.45, LOW = 0.75, REACH = 2.7;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); }, head = (t: string) => console.log(`\n${t}`);

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
/** topla da topsuz da işi olan tuşlar */
const BOTH: Button[] = [{ dev: 'kb', key: 'KeyD', name: 'klavye D', ground: false }, { dev: 'kb', key: 'KeyA', name: 'klavye A', ground: true }, { dev: 'pad', key: 2, name: 'kumanda X', ground: true }, { dev: 'pad', key: 1, name: 'kumanda B', ground: true }, { dev: 'pad', key: 0, name: 'kumanda A', ground: false }];
const ARROWS: readonly [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];

/** Bir maç ve birinci kişinin aygıtı. Yerler ve oklar sahneye göredir, `m` onları sahaya çevirir */
class Game {
  S: Sim; C: Controls; dev: Dev; m: Way; n = 0; ev: Ev[] = []; /** top son vuruştan beri en çok bu kadar yükseldi, m */ peak = 0; /** aynı takımdaki ikinci kişi */ two: Input | null; private full: boolean; private ears: typeof ears = {}; private held = new Set<Key>();
  private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(dev: Dev, m: Way, seed: number, o: { full?: number; pair?: boolean } = {}) {
    this.dev = dev; this.m = m; this.full = !!o.full; this.two = o.pair ? newInput() : null; ears = this.ears; const S = (this.S = new Sim({ half: o.full ? 45 : 6000, difficulty: o.full ?? 0.76, seed, human: true, ...(o.pair && { seats: [0, 0] as const }) }, [0.8, 0.8])), C = (this.C = new Controls()); C.ball = () => S.me.onBall; this.poll(); C.used(); if (o.full) { S.setPhase('kickoff'); return; }
    S.dir = [m[0], -m[0]]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) this.put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  }
  /** `live` = bilgisayar onu oynatır, yoksa yerinde durur */
  put(id: number, x: number, z: number, vx = 0, vz = 0, live = false): Pl {
    const { S, m: [d, w] } = this, p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * w, vx: vx * d, vz: vz * w, face: hyp(vx, vz) ? Math.atan2(vx * d, vz * w) : (S.dir[p.team] * Math.PI) / 2, think: live ? 0 : 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p;
  }
  /** `by` topu ayağına alıp `to`ya vurur; top ayağından çıkana kadar oynanır */
  send(by: Pl, to: Pl, kind: KickKind, power: number, each = () => {}) {
    const { S } = this, b = S.ball; by.face = Math.atan2(to.x - by.x, to.z - by.z); S.putBall(by.x + Math.sin(by.face) * 0.5, by.z + Math.cos(by.face) * 0.5); b.lastTeam = by.team; S.gain(by); by.ownT = 1; S.sinceKick = 1; S.events.length = 0; S.startKick(by, kind, power, 0, 0, to); for (let i = 0; i < 60 && b.owner === by; i++) { each(); this.step(); }
  }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  arrow(x: number, z: number) { const l = hyp(x, z) || 1, u = (x / l) * this.m[0], v = (z / l) * this.m[1]; if (this.dev === 'pad') { this.pad.axes[0] = u; this.pad.axes[1] = v; } else for (const [k, a, b] of ARROWS) this.key(k, u * a + v * b > 0.38); }
  /** p'den topa */ chase(p: Pl) { const b = this.S.ball; this.arrow((b.x - p.x) * this.m[0], (b.z - p.z) * this.m[1]); }
  private poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); }
  step() { const { S, C, two } = this, b = S.ball; this.poll(); if (!this.full) S.refs[0].x = -70; S.step(DT, two ? [C.I, two] : C.I); C.used(); this.n++; this.ev = S.events.splice(0); if (this.ev.some((e) => e.e === 'kick')) this.peak = 0; if (!b.owner) this.peak = Math.max(this.peak, b.y); }
}
const far = (S: Sim, p: Pl) => hyp(S.ball.x - p.x, S.ball.z - p.z), lunges = (p: Pl) => p.state === 'slide' || p.state === 'charge';
/** hamlenin yetişmesi gereken yol, oyunun baktığı gibi: topun sahibiyle birlikte gittiği yere, m */
const range = (S: Sim, p: Pl) => { const b = S.ball, o = b.owner!; return hyp(b.x + 0.16 * (0.3 * b.vx + 0.7 * o.vx) - p.x, b.z + 0.16 * (0.3 * b.vz + 0.7 * o.vz) - p.z); };
/** sahipsiz top bu hızla kaç saniye sonra onda olur, 9 = ona gelmiyor (oyunun kendi ölçüsünden ayrı yazıldı) */
const arrives = (S: Sim, p: Pl) => { const b = S.ball, x = p.x - b.x, z = p.z - b.z, d = hyp(x, z), v = ((b.vx - p.vx) * x + (b.vz - p.vz) * z) / (d || 1); return v > 0 ? (d - 0.4) / v : 9; };
/** tuş iner: aynı karede hamleye girdi mi? Rakibin tam o karede çalıma başlaması mazeret değildir (passguard.ts), yalnız bacak arası ayaklarını o karede alır */
const acts = (g: Game, p: Pl, key: Key) => { g.chase(p); g.key(key, true); g.step(); const ok = lunges(p) || (p.state === 'down' && g.ev.some((e) => e.e === 'beat' && e.on === p && e.kind === 'nutmeg')); g.key(key, false); return ok; };
/** hamle ona yetişir: top menzilin içinde, adam ayakta, soğuması yok */
const ready = (g: Game, p: Pl, foe: Pl) => g.S.ball.owner === foe && g.S.ctrl === p && p.state === 'move' && p.cool <= 0 && range(g.S, p) < REACH - 0.1;

// ------------------------------------------------------------------ sahne
const KICKS: readonly [KickKind, number][] = [['cross', 0.15], ['cross', 0.15], ['cross', 0.6], ['lob', 0.3], ['lob', 0.8]], TRIES = 240;
interface Setup { pair?: boolean; /** rakip yola girerken topu keseceği yerden bu kadar metre geride dururuz */ away?: number; /** o karede dur */ till?: number }
/** Top havada, bize geliyor. Kimin nereden ve nasıl vurduğu, bizim koşup koşmadığımız, rakibin topu nerede ve hangi yükseklikte keseceği `v`den çıkar */
function flight(dev: Dev, m: Way, v: number, o: Setup = {}) {
  const g = new Game(dev, m, 300 + v, o), R = new Rng(v * 7 + 1), [kind, power] = R.pick(KICKS), a = R.range(0, 6.28), D = R.range(20, 28), run = R.chance(0.5) ? 5 : 0, me = g.put(9, 0, 0, run), pal = g.put(5, Math.cos(a) * D, Math.sin(a) * D), go = () => g.arrow(run, 0), gap = R.range(1, 3.6), side = R.range(-0.35, 0.35), top = Math.min(CHEST - 0.03, R.range(1.1, 1.7)), back = R.range(0, 2) /* top biraz önümüze düşer */;
  if (o.pair) { g.S.me.man = me; g.S.people.all[1].man = g.put(6, -25, 25); } else g.S.me.man = pal; g.send(pal, me, kind, power, go); me.x -= Math.cos(a) * back * m[0]; me.z -= Math.sin(a) * back * m[1]; return { g, me, go, run, gap, side, top };
}
/** Rakip son anda yola girer: en geç dokuz kare sonra topun `gap` metre önümüzden `top`tan alçakta geçeceği yere. `at` = topun onda olduğu ilk kare, -1 = alamadı; `brushed` = alamadı, yalnız dokundu; `y` ve `left` = topun kesilmeden önceki yüksekliği ve bize kalan süresi */
function theft(dev: Dev, m: Way, v: number, o: Setup = {}) {
  const s = flight(dev, m, v, o), { g, me, go, run, gap, side, top } = s, { S } = g, b = S.ball, foe = S.ps[20], till = o.till ?? 300; let put = false, y = 0, left = 9;
  while (g.n < till && !b.owner && (!put || b.last !== foe)) {
    const q = S.ghost(); for (let k = 1; k <= 9 && !put; k++) {
      S.fly(q, DT, false); const dx = me.x + me.vx * k * DT - q.x, dz = me.z + me.vz * k * DT - q.z; if (q.vy >= 0 || q.y > top || q.y < LOW || hyp(dx, dz) > gap || dx * q.vx + dz * q.vz < 0.4 * hyp(q.vx, q.vz) /* bizi geçmiş */) continue; put = true;
      const l = hyp(q.vx, q.vz), x = q.vx / l, z = q.vz / l, w = -Math.sign(side) * 1.5, vx = me.vx - z * w, vz = me.vz + x * w; g.put(20, 0, 0); Object.assign(foe, { x: q.x - me.vx * k * DT - z * side, z: q.z - me.vz * k * DT + x * side, vx, vz, face: run ? Math.atan2(vx, vz) : Math.atan2(-x, -z) }); Object.assign(S.plan[20], { x: q.x, z: q.z }); if (o.away) { me.x = q.x + x * o.away; me.z = q.z + z * o.away; }
    }
    y = b.y; left = arrives(S, me); go(); g.step();
  }
  foe.think = 0;      // topu aldı: bundan sonrası bilgisayarın
  return { ...s, foe, y, left, at: b.owner === foe ? g.n : -1, brushed: put && !b.owner && b.last === foe };
}
const known = new Map<string, number>(), once = (id: string, f: () => number) => { let x = known.get(id); if (x === undefined) known.set(id, (x = f())); return x; };
/** rakip olmasaydı top hangi karede bizde olurdu; 999 = hiç */
const due = (dev: Dev, m: Way, v: number) => once(['due', dev, m, v].join(), () => { const { g, me, go } = flight(dev, m, v); while (g.n < 300 && !g.S.ball.owner) { go(); g.step(); } return g.S.ball.owner === me ? g.n : 999; });
/** Sahne aradığımız sahne mi: top herkesin boyunu aştı, yerdeki top olmadan kesildi, rakipsiz en çok `BLIND` kare içinde bizdeydi. Kesildiği kare, -1 = değil */
const sudden = (dev: Dev, m: Way, v: number) => once(['kesik', dev, m, v].join(), () => { const { g, at, y } = theft(dev, m, v); return at > 0 && g.peak > CHEST && y > LOW && due(dev, m, v) - at < BLIND ? at : -1; });
const TRY = Array.from({ length: TRIES }, (_, v) => v), scenes = TRY.filter((v) => sudden('kb', WAYS[0], v) > 0);

// ------------------------------------------------------------------ 1. kesilen yüksek pas
head('1. YÜKSEKTEN İNEN PAS ÖNÜMÜZDE KESİLDİ');
{
  const L = scenes.map((v) => { const { g, me, y } = theft('kb', WAYS[0], v); return [far(g.S, me), y, g.peak]; }), span = (i: number) => `${Math.min(...L.map((s) => s[i])).toFixed(1)}-${Math.max(...L.map((s) => s[i])).toFixed(1)}`;
  check('sahneler gerçek: arkadaş vurur, rakip kendisi alır, yoksa top bize varırdı', scenes.length >= 20 && Math.max(...L.map((s) => s[0])) > 2.5, `${scenes.length}/${TRIES} sahne, top bize ${span(0)} m, ${span(1)} m yüksekte, ondan önce ${span(2)} m'ye çıkmıştı`);
}
/** ne yaptı: kayma, omuz ya da uzanan ayak */
const lunge = (p: Pl) => (p.state === 'slide' ? 'kayma' : p.clip.startsWith('barge') ? 'omuz' : 'ayak');
/** Tuş, topun el değiştirdiğini gösteren resimden `after` kare sonra iner, `hold` kare durur; null = aynı sahne tuşsuz */
function press(dev: Dev, key: Key | null, m: Way, v: number, after: number, hold: number) {
  if (sudden(dev, m, v) < 0) return null; const { g, me, foe, run } = theft(dev, m, v), r = { did: '', hunt: false, foul: 0, x: 0, z: 0, again: true }, go = () => { if (run) g.arrow(1, 0); else g.arrow(-1, 1); g.step(); }; for (let i = 0; i < after; i++) go(); if (me.state !== 'move' || g.S.ball.owner !== foe || g.S.ctrl !== me) return null;
  for (let i = 0; i < hold + 8; i++) { if (key !== null) g.key(key, i < hold); go(); if (g.S.ctrl !== me) break; if (lunges(me)) r.did ||= lunge(me); if (g.S.me.hunts) r.hunt = true; for (const e of g.ev) if (e.e === 'foul' && e.by === me) r.foul++; } r.x = me.x * m[0]; r.z = me.z * m[1]; if (key !== null && ready(g, me, foe)) r.again = acts(g, me, key); return r;
}
/** aynı sahne tuşsuz: ayağının dibinden açılan topa adam kendiliğinden de uzanır, o hamle tuşun değildir */
const twins = new Map<string, ReturnType<typeof press>>(), twin = (dev: Dev, m: Way, v: number, after: number, hold: number) => { const id = [dev, m, v, after, hold].join(); if (!twins.has(id)) twins.set(id, press(dev, null, m, v, after, hold)); return twins.get(id)!; };
for (const { dev, key, name } of BOTH) {
  let n = 0, hunt = 0, foul = 0, drift = 0, stuck = 0; const each = [0, 0, 0, 0], did: Record<string, number> = { kayma: 0, omuz: 0, ayak: 0 };
  for (const v of scenes) for (let after = 0; after < BLIND - 1; after++) for (const hold of [4, 40]) WAYS.forEach((m, i) => {
    const r = press(dev, key, m, v, after, hold); if (!r) return; const t = twin(dev, m, v, after, hold); n++; each[i]++; if (r.did && !t.did) did[r.did]++; if (r.hunt) hunt++; if (r.foul > t.foul) foul++; if (hyp(t.x - r.x, t.z - r.z) > 1e-9) drift++; if (!r.again) stuck++;
  });
  check(`${name}: görülmeden basılan kayma, omuz ya da pres olmaz`, Math.min(...each) > 200 && !did.kayma && !did.omuz && !did.ayak && !hunt && !foul, `${n} basış, aynalarda ${each.join('/')}: ${did.kayma} kayma, ${did.omuz} omuz, ${did.ayak} ayak, ${hunt} pres, ${foul} faul`); check(`${name}: oklar tuşsuzken olduğu gibi dinlenir, yeniden basınca hamle eder`, !drift && !stuck, `${drift} sapma, ${stuck} duyulmayan`);
}
{ // rakip topu alamadı, yalnız yolunu değiştirdi
  let n = 0; const wild: string[] = []; for (const { dev, key, name } of BOTH) for (const m of WAYS) for (const v of TRY) for (const after of [0, 5, 10]) {
    const go = (k: Key | null) => { const { g, me, brushed, run, y } = theft(dev, m, v); if (!brushed || g.peak < CHEST || y < LOW) return null; for (let i = 0; i < after + 16; i++) { if (k !== null && i >= after) g.key(k, i < after + 10); if (run) g.arrow(1, 0); else g.arrow(-1, 1); g.step(); if (g.S.ctrl !== me) return ''; if (lunges(me)) return lunge(me); } return ''; }, r = go(key); if (r === null) continue; n++; if (r && !go(null)) wild.push(`${name} ${r}, sahne ${v} ${m}+${after}`);
  }
  check('rakip yalnız dokunduysa da hamle olmaz', n > 200 && !wild.length, `${wild.length}/${n}${wild.length ? ': ' + wild.slice(0, 4).join(' | ') : ''}`);
}

// ------------------------------------------------------------------ 2. savunma gecikmez
head('2. SAVUNMA GECİKMEZ: TUŞLA AYNI KAREDE');
/** null = sahne kurulamadı */
const every = (name: string, least: number, f: (b: Button, m: Way, v: number) => boolean | null, keys = BOTH, from = scenes) => { let n = 0, k = 0; for (const b of keys) for (const m of WAYS) for (const v of from) { const r = f(b, m, v); if (r === null) continue; n++; if (r) k++; } check(name, n >= least && k === n, `${k}/${n}`); };
every('kesilen yüksek pastan 0,2 s sonra, artık görmüşken', 100, ({ dev, key }, m, v) => { if (sudden(dev, m, v) < 0) return null; const { g, me, foe } = theft(dev, m, v); for (let i = 0; i < BLIND; i++) { g.chase(me); g.step(); } return ready(g, me, foe) ? acts(g, me, key) : null; });
every('ağır uzun top uzağımızda kesildi, daha varmazdı: kayarak giren', 60, ({ dev, key }, m, v) => { const { g, me, at, left } = theft(dev, m, v, { away: 4.6 + (v % 4) * 0.3 }); return at < 0 || g.peak < CHEST || left < (BLIND + 1) * DT || far(g.S, me) > 5.8 || g.S.ctrl !== me ? null : acts(g, me, key); }, BOTH.filter((b) => b.ground), TRY);
every('rakibin kendi yüksek pası: alan rakibe hamle', 100, ({ dev, key }, m, v) => {
  const g = new Game(dev, m, 700 + v), a = v * 0.7, me = g.put(8, -12, 0), from = g.put(21, Math.cos(a) * 20, Math.sin(a) * 20), foe = g.put(20, 0, 0); g.S.me.man = me; g.send(from, foe, 'lob', 0.3); while (g.n < 200 && !g.S.ball.owner) g.step(); if (g.S.ball.owner !== foe || g.peak < CHEST || g.S.ctrl !== me) return null;
  me.x = foe.x - 1.5 * m[0]; me.z = foe.z + 0.4 * m[1]; me.vx = me.vz = 0; return ready(g, me, foe) ? acts(g, me, key) : null;
}, BOTH, TRY.slice(0, 16));
every('Q ile başka adam alıp basan', 60, ({ dev, key }, m, v) => {
  if (sudden(dev, m, v) < 0) return null; const { g, me, foe } = theft(dev, m, v), other = g.put(6, 0, 0), q = dev === 'kb' ? 'KeyQ' : 4; other.x = foe.x + 1.2 * m[0]; other.z = foe.z + 1.2 * m[1]; g.step(); g.key(q, true); g.step(); g.key(q, false); g.step(); return g.S.ctrl !== me && ready(g, g.S.ctrl, foe) ? acts(g, g.S.ctrl, key) : null;
});
every('yalnız hamleye ayrılmış tuş', 60, ({ dev, key }, m, v) => { if (sudden(dev, m, v) < 0) return null; const { g, me, foe } = theft(dev, m, v); g.C.wear({ ...KEYS, KeyF: ['slide'], KeyG: ['tackle'] }, { ...PAD, 10: ['slide'] }); g.step(); return ready(g, me, foe) ? acts(g, me, key) : null; }, [{ dev: 'kb', key: 'KeyF', name: '', ground: true }, { dev: 'kb', key: 'KeyG', name: '', ground: false }, { dev: 'pad', key: 10, name: '', ground: true }]);
{ // iki kişi aynı takımda: pas birincinin adamına iniyordu, ikincisi zaten savunuyor
  let n = 0, k = 0, first = 0; for (const { dev, key, ground } of BOTH) for (const m of WAYS) for (const v of TRY) {
    const { g, me, foe, at, y, left } = theft(dev, m, v, { pair: true }), [one, two] = g.S.people.all; if (at < 0 || g.peak < CHEST || y < LOW || left > (BLIND - 1) * DT || one.man !== me) continue; const mate = g.put(6, 0, 0); mate.x = foe.x + 1.2 * m[0]; mate.z = foe.z + 1.2 * m[1]; two.man = mate; if (!ready(g, me, foe)) continue;
    for (const q of [g.two!.shoot, ground ? g.two!.slide : g.two!.tackle]) q.pressed = q.down = true; n++; if (acts(g, me, key)) first++; if (lunges(mate)) k++;
  }
  check('iki kişi: pası bekleyenin tuşu hamle olmaz, yanındakininki hemen olur', n > 60 && k === n && !first, `${k}/${n}, bekleyen ${first}`);
}

// ------------------------------------------------------------------ 3. gelen top
head('3. YÜKSEKTEN GELEN TOPA VURUŞ');
{
  let n = 0, early = 0, wild = 0; const each = [0, 0, 0, 0], kinds: Record<string, number> = {}, L: string[] = []; for (const { dev, key, name } of BOTH) for (const v of scenes) WAYS.forEach((m, i) => {
    const at = due(dev, m, v); if (at < 999) for (const lead of [4, 10, 18]) { const { g, me, go } = flight(dev, m, v); let out = ''; while (g.n < at - lead) { go(); g.step(); } for (let t = 0; t < 110 && !out; t++) { go(); g.key(key, t < 6); g.step(); if (lunges(me)) out = 'hamle'; for (const e of g.ev) if (e.e === 'kick' && e.p === me) out = e.kind; } n++; if (out && out !== 'hamle') { each[i]++; kinds[out] = (kinds[out] ?? 0) + 1; } else L.push(`${name} sahne ${v} ${m} ${lead}: ${out || 'hiç'}`); }
    const x = sudden(dev, m, v); if (x > 0) for (const lead of [1, 3, 6]) { const { g, me } = theft(dev, m, v, { till: x - lead }); early++; for (let t = 0; t < 20; t++) { g.key(key, t < 14); g.step(); if (lunges(me)) { wild++; break; } } }
  });
  check('rakip yoksa hazır edilen vuruş çıkar', n > 400 && !L.length, `${n - L.length}/${n}, aynalarda ${each.join('/')}: ${Object.entries(kinds).map(([k, c]) => `${k} ${c}`).join(', ')}${L.length ? '; ' + L.slice(0, 4).join(' | ') : ''}`); check('kesilmeden hemen önce basılıp tutulan da hamle olmaz', early > 200 && !wild, `${wild}/${early}`);
}

// ------------------------------------------------------------------ 4. maçlar
head('4. GECİKMELİ GÖZLE MAÇLAR');
{
  /** Eller BLIND kare önceki resme göre basar ve sık sık havadan oynar, gelen pasa ise hiç basmaz. `cuts` = bize inen yüksek pasın kesildiği kareler. `till` = o karede dur: aynı maç hep aynı yere gelir */
  const match = (no: number, till = 60 * 240) => {
    const cuts: number[] = [], g = new Game(no % 2 ? 'pad' : 'kb', WAYS[0], 2500 + no, { full: [0.45, 0.76, 0.95][no % 3] }), { S } = g, b = S.ball, R = new Rng(no + 5), mine = BOTH.filter((k) => k.dev === g.dev), kick: Key = g.dev === 'kb' ? 'KeyS' : 0, shot: Key = g.dev === 'kb' ? 'KeyD' : 2, lift: Key = g.dev === 'kb' ? 'KeyA' : 3, past: { saw: string; x: number; z: number }[] = []; let key: Key | null = null, left = 0, rest = 30, foe = -99;
    while (g.n < till && S.phase !== 'full' && !S.so) {
      const me = S.ctrl, o = b.owner, n = g.n; past.push({ saw: S.phase !== 'play' ? '' : o ? (o === me ? 'bende' : o.team ? 'rakipte' : 'bizde') : b.target === me ? 'geliyor' : 'boşta', x: b.x, z: b.z }); const v = past[Math.max(0, n - BLIND)], gx = S.goalX(0) - me.x, l = hyp(v.x - me.x, v.z - me.z); if (n % 6 === 0) { if (v.saw === 'bende') g.arrow(gx, -me.z * 0.3 + Math.sin(n / 50) * 12); else if (l > 0.4) g.arrow(v.x - me.x, v.z - me.z); }
      if (key !== null && --left <= 0) { g.key(key, false); key = null; rest = R.int(6, 20); }
      if (S.set?.taker === me && S.set.ready && S.phase !== 'play') { if (key === null && n % 50 === 25) { key = S.set.kind === 'penalty' ? shot : kick; left = 14; } }
      else if (key === null && S.phase === 'play' && --rest < 0) { if (v.saw === 'rakipte' && l < 3 && R.chance(0.14)) { key = R.pick(mine).key; left = R.int(3, 16); } else if (v.saw === 'bende' && R.chance(0.05)) { key = Math.abs(gx) < 24 ? shot : R.pick([kick, lift, lift]); left = R.int(4, 18); } }
      const comes = !o && b.target === me && !!me.idx && me.state === 'move' && b.vy < 0 && b.y > LOW && g.peak > CHEST && arrives(S, me) < (BLIND - 1) * DT && n - foe >= BLIND;      // bize iniyor ve kimse kesildiğini göremeden bizde olur
      if (o?.team && !S.inHands(o)) foe = n; if (key !== null) g.key(key, true); g.step(); if (comes && b.owner?.team && S.phase === 'play' && S.ctrl === me) cuts.push(g.n);
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    if (key !== null) g.key(key, false); return { g, mine, cuts };
  };
  const N = 24, all = Array.from({ length: N }, (_, no) => match(no)); let n = 0, wild = 0; const tell: string[] = [];
  // aynı maç aynı kareye kadar yeniden oynanır, tuş bu kez kesilen pas için iner; false = tuşsuz da hamle yok
  all.forEach(({ cuts, mine }, no) => { for (const x of cuts) for (const after of [0, 5, 10]) { const go = (key: Key | null) => { const { g } = match(no, x + after), me = g.S.ctrl; if (me.state !== 'move' || !g.S.ball.owner?.team) return null; for (let i = 0; i < 24; i++) { if (key !== null) g.key(key, i < 16); g.step(); if (lunges(me) || g.S.me.hunts) return true; } return false; }; if (go(null) !== false) continue; for (const { key, name } of mine) { n++; if (go(key)) { wild++; tell.push(`maç ${no}, kare ${x}+${after}, ${name}`); } } } });
  console.log(`  ${N} maç, ${all.reduce((s, r) => s + r.g.n, 0)} kare, bize inen ${all.reduce((s, r) => s + r.cuts.length, 0)} yüksek pas kesildi`); check('maçta kesilen yüksek pas için basılan tuş hamle olmaz', n >= 20 && !wild, `${wild}/${n}${tell.length ? ': ' + tell.slice(0, 4).join(' | ') : ''}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
