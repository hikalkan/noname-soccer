// node --experimental-transform-types tools/padintent.ts - topla da topsuz da işi olan tuşlar (kolda A, B, X; klavyede D, A) iki aygıtta da oyuncunun niyetini aynı mı anlar?
// Gerçek klavye ve kol (Controls), gerçek maç (Sim, hep 1/60 s). Her yarış ikizdir: aynı tohum, aynı rakip, aynı parmaklar, yalnız kişinin elindeki aygıt başka
// 1 sahipsiz topa 50-50  2 çabasız gelen top: ilk basış komuttur, rakibe basılan ya da yinelenen hamle değildir  3 omuzdan sonraki ilk komut
// Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Key = string | number; interface Spot { x: number; z: number }
const DT = 1 / 60, hyp = Math.hypot; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */
const BLIND = 12;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); }, head = (t: string) => console.log(`\n${t}`);
const pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`, some = (L: string[]) => (L.length ? ': ' + L.slice(0, 4).join(' | ') : '');

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const ARROWS: readonly [string, number, number, number][] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];
const TACKLE: Record<Dev, Key> = { kb: 'KeyD', pad: 0 }, SHOOT: Record<Dev, Key> = { kb: 'KeyD', pad: 2 }, RUN: Record<Dev, Key> = { kb: 'KeyE', pad: 5 };
/** topla da topsuz da işi olan tuşlar ve topla verdikleri komut */
const BOTH: { dev: Dev; key: Key; name: string; want: string }[] = [{ dev: 'kb', key: 'KeyD', name: 'klavye D', want: 'shoot' }, { dev: 'kb', key: 'KeyA', name: 'klavye A', want: 'lob' }, { dev: 'pad', key: 0, name: 'kol A', want: 'pass' }, { dev: 'pad', key: 1, name: 'kol B', want: 'shoot' }, { dev: 'pad', key: 2, name: 'kol X', want: 'shoot' }];

/** bir kişi ve aygıtı */
class Hand {
  readonly dev: Dev; private C: Controls; private ears: typeof ears = {}; private held = new Set<Key>(); private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(dev: Dev, onBall: () => boolean) { this.dev = dev; ears = this.ears; this.C = new Controls(); this.C.ball = onBall; this.poll(); this.used(); }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  /** ok da yön tuşu da istenen yöne en yakın sekizde biri gösterir */
  arrow(x: number, z: number) { const l = hyp(x, z); for (const [k, i, a, b] of ARROWS) this.key(this.dev === 'kb' ? k : i, l > 0 && (x * a + z * b) / l > 0.38); }
  poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); return this.C.I; }
  used() { this.C.used(); }
}
const away = (p: Spot, q: Spot) => hyp(p.x - q.x, p.z - q.z);
/** herkes basar, maç bir adım atar */
const step = (S: Sim, hands: readonly Hand[]): Ev[] => { S.step(DT, hands.map((h) => h.poll())); for (const h of hands) h.used(); return S.events.splice(0); };

// ------------------------------------------------------------------ 1. 50-50
head('1. SAHİPSİZ TOPA 50-50');
{
  interface Race { /** topa değecek yer, birinci kişinin hücum yönünde */ x: number; /** kim basar */ who: readonly [boolean, boolean]; keys: Record<Dev, Key>; /** kaç kare */ hold: number }
  /** İki takım birbirinin yarım tur dönmüşü. İkisi topa koşar, basan 2,4 metre kala basar. Dönen: ilk değen (0 ya da 1. kişi), kaçıncı karede, bir saniye sonra top kimde, topa ilk değen onu bu sürede vurdu mu */
  const race = (seed: number, swap: boolean, devs: readonly [Dev, Dev], { x: X, who, keys, hold }: Race) => {
    const S = new Sim({ half: 600, difficulty: 0.76, seed, human: true, seats: [0, 1] }, [0.8, 0.8]), R = new Rng(seed * 13 + 5), b = S.ball; S.set = null; S.setPhase('play'); S.sinceKick = 0; S.now = 5;
    for (let i = 0; i < 11; i++) { const [x0, z0] = S.anchor(S.ps[i], 0, 0, false), x = i ? Math.min(x0, -14) + R.range(-2, 2) : x0, z = i ? z0 + R.range(-2, 2) : z0; for (const k of [1, -1]) { const p = S.ps[k > 0 ? i : 11 + i]; S.resetTo(p); Object.assign(p, { x: x * k, z: z * k, face: (k * Math.PI) / 2 }); } }
    const r = R.range(7, 13), a = R.range(-1.2, 1.2), late = [0, 1].map(() => ({ far: R.range(0, 0.8), wait: R.int(0, 8) })), tap = [999, 999], hands = devs.map((d, i) => new Hand(d, () => S.people.all[i].onBall)); if (swap) late.reverse(); S.putBall(X, 0); S.events.length = 0; let first: Pl | null = null, at = -1, struck = false;
    S.people.all.forEach((c, i) => { const l = (r + late[i].far) * (i ? 1 : -1), u = Math.cos(a) * l, w = Math.sin(a) * l; c.man = S.ps[i ? 20 : 9]; Object.assign(c.man, { x: X + u, z: w, face: Math.atan2(-u, -w) }); });
    for (let t = 0; t < (first ? at + 60 : 200) && S.phase === 'play'; t++) {
      hands.forEach((h, i) => { const p = S.people.all[i].man, on = t >= late[i].wait; if (away(p, b) < 2.4) tap[i] = Math.min(tap[i], t); h.arrow(on ? b.x + b.vx * 0.2 - p.x : 0, on ? b.z + b.vz * 0.2 - p.z : 0); h.key(RUN[h.dev], on); h.key(keys[h.dev], who[i] && t >= tap[i] && t < tap[i] + hold); });
      let won: Pl | null = null; for (const e of step(S, hands)) if (e.e === 'kick') { won ??= e.p; if (!first || e.p === first) struck = true; } won ??= b.owner; if (won && !first) { first = won; at = t; }
    }
    return { first: first?.team ?? -1, at, then: b.owner?.team ?? b.lastTeam, struck };
  };
  const scenes = Array.from({ length: 300 }, (_, i) => [300 + (i >> 1), i % 2 > 0] as const), all = (dev: Dev, r: Race) => scenes.map(([seed, swap]) => race(seed, swap, [dev, 'pad'], r)), mine = <T extends { first: number }>(L: T[]) => L.filter((r) => !r.first), TAP: Race = { x: 0, who: [true, true], keys: TACKLE, hold: 5 };
  for (const [name, r] of [['orta saha, rakip yalnız koşar', { ...TAP, who: [true, false] }], ['orta saha, rakip de hamleyle', TAP], ['kendi kalemizin önünde', { ...TAP, x: -38 }]] as [string, Race][]) {
    const kb = all('kb', r), pad = all('pad', r), odd = kb.flatMap((q, i) => (q.first !== pad[i].first || q.at !== pad[i].at ? [`tohum ${scenes[i].join(' ')}: ${q.at}/${pad[i].at}`] : []));
    check(`${name}: hamle tuşuyla topa ilk değen iki aygıtta da aynı adam, aynı karede`, !odd.length, `${scenes.length} sahne, klavyeyle ${pc(mine(kb).length, kb.length)}, kolla ${pc(mine(pad).length, pad.length)}, ayrılan ${odd.length}${some(odd)}`);
  }
  for (const [name, keys] of [['hamle tuşu', TACKLE], ['şut tuşu', SHOOT]] as const) {
    const L = scenes.flatMap(([seed, swap]) => (['kb', 'pad'] as const).map((dev, i) => { const r = race(seed, swap, [dev, dev === 'kb' ? 'pad' : 'kb'], { ...TAP, keys }); return [r.first === i, r.then === i]; })), n = L.length; for (const [j, what] of ['ilk değen', '1 s sonra top'].entries()) { const k = L.filter((d) => d[j]).length; check(`klavye kola karşı, ikisi de ${name}, ${what}: üstünlük yok`, Math.abs(k - n / 2) < 3.3 * Math.sqrt(n / 4), `klavye ${k}/${n}, ${pc(k, n)}`); }
  }
  for (const dev of ['kb', 'pad'] as const) { const [tap, held] = [5, 17].map((hold) => mine(all(dev, { ...TAP, hold }))), n = (L: typeof tap) => L.filter((r) => r.struck).length; check(`${dev === 'kb' ? 'klavye' : 'kol'}: dokunuş topu kazandırır, tutulan tuş onu oynatır`, n(tap) < 0.2 * tap.length && n(held) > 0.6 * held.length, `kazanılan toptan hemen vuruş: dokununca ${n(tap)}/${tap.length}, tutunca ${n(held)}/${held.length}`); }
}

// ------------------------------------------------------------------ boş saha
/** Orta saha, yalnız iki kişi: bizimki (0, 0)'da, rakip `far` metre önünde topla durur. Bir saniyedir böyle, biz de bunu görmüşüz */
function meet(dev: Dev, d: 1 | -1, seed: number, far: number, side: number, vx = 0) {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8]), h = new Hand(dev, () => S.me.onBall), put = (id: number, x: number, z: number, face: number) => { const p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z, vx: vx * d, face: (face * d * Math.PI) / 2, think: 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p; };
  S.dir = [d, d > 0 ? -1 : 1]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = true; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) put(t * 11 + i, t ? 48.5 : -48.5, z, 1).cool = 99;
  const me = put(9, 0, 0, 1), foe = put(20, far, side, vx ? 1 : -1), go = () => { S.refs[0].x = -70; return step(S, [h]); }, give = (p: Pl) => { S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); S.ball.lastTeam = p.team; S.gain(p); p.ownT = 1; }; S.me.man = me; S.events.length = 0; return { S, h, me, foe, go, give };
}

// ------------------------------------------------------------------ 2. çabasız gelen top
head('2. RAKİBİN AYAĞINDAN AÇILAN TOP BİZE YUVARLANDI, KİMSE HAMLE ETMEDİ');
{
  /** `ok` = topa bastığımız andaki ok, hücum yönünde; `early` = top açılmadan bu kadar kare önce hamle tuşuna dokunduk, ama adam öncekinden dinleniyordu ve girmedi; 0 = hiç dokunmadık. Dönen: basışın aynı karede dönüştüğü komut, '' = hiç, null = sahne olmadı */
  const roll = (dev: Dev, key: Key, d: 1 | -1, v: number, after: number, ok: number, early: number): string | null => {
    const R = new Rng(v * 7 + 1), { S, h, me, foe, go, give } = meet(dev, d, 500 + v, R.range(1.9, 2.2), R.range(-0.4, 0.4)), b = S.ball; give(foe); for (let i = 24; i > 0; i--) { if (i === early) me.cool = 0.25; h.key(TACKLE[dev], i <= early && i > early - 3); go(); } if (b.owner !== foe || me.state !== 'move') return null;
    const l = away(foe, me), x = (foe.x - me.x) / l, z = (foe.z - me.z) / l, pace = R.range(8, 9.4); S.putBall(foe.x - x * 0.5, foe.z - z * 0.5); Object.assign(b, { vx: -x * pace, vz: -z * pace }); S.sinceKick = 0.2; foe.cool = 99; h.arrow(ok * d, 0); let gone = 0; while (b.owner !== me && gone++ < BLIND) go(); for (let i = 0; i < after; i++) { go(); gone++; } if (b.owner !== me || me.state !== 'move' || gone >= BLIND - 1) return null; h.key(key, true); go(); return S.me.wants;
  };
  const every = (key: (typeof BOTH)[number], ok: number, early: number) => { const L: string[] = []; for (const d of [1, -1] as const) for (let v = 0; v < 40; v++) for (const after of [0, 1, 3]) { const r = roll(key.dev, key.key, d, v, after, ok, early); if (r !== null) L.push(r); } return L; };
  for (const k of BOTH) {
    const free = every(k, -1, 0), at = every(k, 1, 0), again = every(k, -1, 18); check(`${k.name}: oku rakipten uzağa olanın ilk basışı aynı karede komuttur`, free.length > 40 && free.every((x) => x === k.want), `${free.filter((x) => x === k.want).length}/${free.length} ${k.want}`);
    check(`${k.name}: oku rakibe dönük olanınki ve hamlesini yineleyeninki vuruş olmaz`, at.length > 40 && again.length > 40 && ![...at, ...again].some(Boolean), `rakibe dönük ${at.filter(Boolean).length}/${at.length}, yinelenen ${again.filter(Boolean).length}/${again.length}`);
  }
}

// ------------------------------------------------------------------ 3. omuzdan sonra
head('3. SAHİPSİZ TOPTA OMUZ, SONRA TOP BİZDE');
{
  /** Yan yana koşarken omuz atılır, tuş kalkmadan rakip topu alır; sonra top bizimdir ve bunu görmüşüzdür. Dönen: kısa dokunuşun çıkardığı vuruş */
  const later = (dev: Dev, key: Key, d: 1 | -1, v: number): string | null => {
    const { S, h, me, foe, go, give } = meet(dev, d, 900 + v, 4, 6), b = S.ball; give(foe); go(); S.putBall(5 * d, 0.4); b.vx = 7 * d; b.vz = 0.1; S.sinceKick = 0.2; h.arrow(d, 0); for (let i = 0; i < 20; i++) go();
    Object.assign(foe, { x: me.x + 0.1 * d, z: me.z + 1.02 + (v % 5) * 0.03, vx: me.vx, vz: 0.1, face: me.face }); h.key(TACKLE[dev], true); go(); if (me.state !== 'charge') return null; go(); give(foe); go(); h.key(TACKLE[dev], false); for (let i = 0; i < 40; i++) go(); S.resetTo(me); foe.x = -30 * d; give(me); for (let i = 0; i < BLIND + 6; i++) go(); if (b.owner !== me || me.state !== 'move') return null;
    let out = ''; for (let i = 0; i < 60 && !out; i++) { h.key(key, i < 5); for (const e of go()) if (e.e === 'kick' && e.p === me) out = e.kind; } return out;
  };
  for (const { dev, key, name } of BOTH) { const L: string[] = []; for (const d of [1, -1] as const) for (let v = 0; v < 20; v++) { const r = later(dev, key, d, v); if (r !== null) L.push(r); } check(`${name}: topla ilk dokunuş yutulmaz`, L.length > 10 && L.every(Boolean), `${L.filter(Boolean).length}/${L.length}`); }
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
