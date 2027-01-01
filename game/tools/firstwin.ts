// node --experimental-transform-types tools/firstwin.ts - top rakibin ayağından açılıp bize geldi, hamle etmedik: bunu daha görmeden inen savunma tuşu şut, pas ya da orta olur mu? Topu görüp basanın ilk basışı komut mu?
// Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s). Kendi hamlemizle kazanılan top: tools/stealpress.ts
// 1 top, oynamadığımız arkadaşa gelir ve o an bize verilir: ok ve tuş önceki adam içindi. İkizi: top gelince aynı ok, aynı tuş, ama o adamı baştan beri oynuyoruz
// 2 rakip topu yitirip yanımızdan geçer, ok hâlâ onu gördüğümüz yerdedir. İkizi: ok ondan uzağa  3 oynanan maçlardan alınan anlar, eller hep 0,2 s önceki resme bakar
// Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';

type Dev = 'kb' | 'pad'; type Key = string | number;
const DT = 1 / 60, hyp = Math.hypot; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */
const BLIND = 12;
const check = (name: string, ok: boolean, info: string, odd: readonly string[] = []) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); for (const o of odd.slice(0, 5)) console.log(`         ${o}`); }, head = (t: string) => console.log(`\n${t}`);

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
/** topla da topsuz da işi olan tuşlar ve topla verdikleri komut */
interface Button { dev: Dev; key: Key; name: string; want: string }
const BOTH: readonly Button[] = [{ dev: 'kb', key: 'KeyD', name: 'klavye D', want: 'shoot' }, { dev: 'kb', key: 'KeyA', name: 'klavye A', want: 'lob' }, { dev: 'pad', key: 0, name: 'kumanda A', want: 'pass' }, { dev: 'pad', key: 1, name: 'kumanda B', want: 'shoot' }, { dev: 'pad', key: 2, name: 'kumanda X', want: 'shoot' }];
const ARROWS: readonly (readonly [kb: string, pad: number, x: number, z: number])[] = [['ArrowRight', 15, 1, 0], ['ArrowLeft', 14, -1, 0], ['ArrowDown', 13, 0, 1], ['ArrowUp', 12, 0, -1]];

/** bir kişi, aygıtı ve oynadığı maç */
class Hand {
  readonly S: Sim; readonly dev: Dev; private C: Controls; private ears: typeof ears = {}; private held = new Set<Key>(); private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(S: Sim, dev: Dev) { this.S = S; this.dev = dev; ears = this.ears; this.C = new Controls(); this.C.ball = () => S.me.onBall; this.poll(); this.C.used(); }
  /** top bizim oynadığımız adamda */ get own() { const { S } = this; return S.phase === 'play' && S.ball.owner === S.ctrl; }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  arrow(x: number, z: number) { const l = hyp(x, z); for (const [k, i, a, b] of ARROWS) this.key(this.dev === 'kb' ? k : i, l > 0 && (x * a + z * b) / l > 0.38); }
  private poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); }
  step(): Ev[] { this.poll(); this.S.step(DT, this.C.I); this.C.used(); return this.S.events.splice(0); }
  /** Tuş iner ve beş kare durur. Dönen: dönüştüğü komut ya da çıkan vuruş, '' = hiçbiri; `at` = kaçıncı karede */
  press(key: Key, look = () => {}): { did: string; at: number } { const { S } = this, me = S.ctrl; let did = '', at = 0; for (; at < 15 && !did && S.ctrl === me && S.phase === 'play'; at++) { look(); this.key(key, at < 5); const ev = this.step(); did = S.me.wants || (ev.some((e) => e.e === 'kick' && e.p === me) ? 'vuruş' : ''); } this.key(key, false); return { did, at }; }
  /** o basış, indiği karede o tuşun komutu oldu */
  obeys(b: Button, look?: () => void) { const { did, at } = this.press(b.key, look); return did === b.want && at === 1; }
}

// ------------------------------------------------------------------ boş saha
/** Orta saha, iki takımdan sahneye konanlar; yerler hücum yönümüze göre. Adamı yalnız top ve tuş değiştirir */
function empty(dev: Dev, d: 1 | -1, seed: number) {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8]), h = new Hand(S, dev), b = S.ball, go = () => { S.refs[0].x = -70; h.step(); }, heads = (p: Pl, x: number, z: number, run = false) => { Object.assign(S.plan[p.id], { x: x * d, z, run }); };
  const put = (id: number, x: number, z: number) => { const p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z, face: (S.dir[p.team] * Math.PI) / 2, think: 1e9 }); heads(p, x, z); return p; };
  S.dir = [d, d > 0 ? -1 : 1]; S.me.auto = false; S.set = null; S.setPhase('play'); S.now = 10; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  /** top bir saniyedir onda */ const give = (p: Pl) => { S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); b.lastTeam = p.team; S.gain(p); p.ownT = 1; S.sinceKick = 1; S.events.length = 0; };
  /** Top onun ayağından açılır, `to`ya yuvarlanır. Dönen: açılalı kaç kare olduğu, o adam bizimken; -1 = ona gelmedi */ const loose = (from: Pl, to: Pl, pace: number) => { const l = hyp(to.x - from.x, to.z - from.z), x = (to.x - from.x) / l, z = (to.z - from.z) / l; S.putBall(from.x + x * 0.5, from.z + z * 0.5); Object.assign(b, { vx: x * pace, vz: z * pace }); S.sinceKick = 0.2; from.cool = 99; for (let n = 1; n < BLIND; n++) { go(); if (h.own) return S.ctrl === to ? n : -1; } return -1; };
  return { S, h, put, heads, go, give, loose };
}
type Stage = ReturnType<typeof empty>;
/** Her tuş, iki hücum yönü, otuz tohum. `scene` topu bize getirir ve kaç karedir açık olduğunu söyler, -1 = olmadı; `twin` = tuşun hemen komut olduğu eşi. Basış topu yitirmelerinden en geç on bir kare sonradır */
function every(what: string, twins: string, seed: number, scene: (g: Stage, d: 1 | -1, v: number, twin: boolean) => number, fits: (g: Stage, d: 1 | -1) => boolean = () => true) {
  for (const k of BOTH) {
    const wild: string[] = [], mute: string[] = [], late: string[] = []; let n = 0, seen = 0, pairs = 0; for (const d of [1, -1] as const) for (let v = 0; v < 30; v++) for (const after of [0, 2, 4, 6, 8]) for (const twin of [false, true]) {
      const g = empty(k.dev, d, seed + v), { h, S } = g, gone = scene(g, d, v, twin), id = `sahne ${v} ${d}+${after}`; if (gone < 0 || gone + after >= BLIND) continue; for (let i = 0; i < after; i++) g.go(); if (!h.own || S.ctrl.state !== 'move' || !fits(g, d)) continue;
      if (twin) { pairs++; if (!h.obeys(k)) mute.push(id); continue; } n++; const { did } = h.press(k.key); if (did) { wild.push(`${id} ${did}`); continue; } if (h.own && S.ctrl.state === 'move') { seen++; if (!h.obeys(k)) late.push(id); }
    }
    check(`${k.name}: ${what}, görmeden basılan komut olmaz`, n > 60 && !wild.length, `${wild.length}/${n}`, wild); check(`${k.name}: bir sonraki basış aynı karede komuttur`, seen > 60 && !late.length, `${seen - late.length}/${seen}`, late); check(`${k.name}: ${twins}, aynı basış hemen komuttur`, pairs > 60 && !mute.length, `${pairs - mute.length}/${pairs}`, mute);
  }
}

// ------------------------------------------------------------------ 1. o an bize verilen arkadaş
head('1. TOP, OYNAMADIĞIMIZ ARKADAŞA GELDİ VE O AN BİZE VERİLDİ');
/** rakip topla durur; biz kalemizle onun arasındayız, ok ona doğru. Top öteki yanındaki arkadaşa açılır: aynı ok onu rakipten uzağa götürür */
every('arkadaşın kazandığını', 'o adamı baştan beri oynuyorsak', 400, ({ S, h, put, go, give, loose }, d, v, twin) => {
  const R = new Rng(v * 11 + 3), z = R.range(-9, 9), foe = put(20, 0, z), me = put(7, -R.range(8, 14), z + R.range(-2, 2)), pal = put(9, R.range(1.9, 2.4), z + R.range(-0.4, 0.4)); S.me.man = twin ? pal : me; give(foe); for (let i = 0; i < 4; i++) { if (!twin) h.arrow(d, 0); go(); } if (S.ball.owner !== foe) return -1;
  const gone = loose(foe, pal, R.range(7, 9.4)); h.arrow(d, 0); return gone;      // eşinde ok ancak top gelince: yoksa adam toptan kaçar
});

// ------------------------------------------------------------------ 2. yanımızdan geçen rakip
head('2. RAKİP TOPU YİTİRDİ VE YANIMIZDAN GEÇTİ');
/** rakip üstümüze koşar, ok ona doğru. Top bize açılır, o arkamıza geçer: ok artık ondan uzağa gösterir, ama yalnız ekran geride kaldığı için */
every('ok rakibi gördüğümüz yerdeyken', 'rakip geçmeden, ok ondan uzağa', 600, ({ S, h, put, heads, go, give, loose }, d, v, twin) => {
  const R = new Rng(v * 13 + 5), side = v % 2 ? 1 : -1, z = R.range(-9, 9), me = put(9, 0, z), foe = put(20, R.range(0.55, 0.85), z + side * R.range(0.95, 1.1)); S.me.man = me; give(foe); go(); if (S.ball.owner !== foe) return -1;
  if (!twin) { heads(foe, -12, foe.z, true); foe.vx = -7 * d; } h.arrow(twin ? -d : d, 0); return loose(foe, me, R.range(6, 8));
}, ({ S }, d) => { const x = (S.ps[20].x - S.ctrl.x) * d; return S.me.mx * d > 0 ? x < 0 : x > 0; });

// ------------------------------------------------------------------ 3. maçlardan anlar
head('3. MAÇLARDA RAKİBİN AYAĞINDAN BİZE GEÇEN TOPLAR');
{
  /** Topu ve kendi adamını gören göz: her karede bakar, BLIND kare öncekini görür. Ok o resmin topuna, top bizde görünüyorsa kaleye */
  class Eye {
    n = 0; aim: [number, number] = [0, 0]; private past: { saw: string; x: number; z: number }[] = [];
    look(S: Sim) {
      const { ball: b, ctrl: me } = S, o = b.owner; this.past.push({ saw: S.phase !== 'play' ? '' : !o ? 'boşta' : o === me ? 'bende' : o.team ? 'rakipte' : 'arkadaşta', x: b.x, z: b.z }); if (this.past.length > BLIND + 1) this.past.shift(); const v = this.past[0], far = hyp(v.x - me.x, v.z - me.z);
      if (this.n++ % 6 === 0) { if (v.saw === 'bende') this.aim = [S.goalX(0) - me.x, -me.z * 0.3]; else if (far > 0.4) this.aim = [v.x - me.x, v.z - me.z]; } return { saw: v.saw, far };
    }
  }
  /** verilen = adam bize top rakipten çıktıktan sonra verildi; seken = kendi adamımıza geldi; sökülen = arada hiç boşta kalmadı */
  type Kind = 'verilen' | 'seken' | 'sökülen'; interface Moment { id: string; kind: Kind; S: Sim; eye: Eye }
  const KINDS: readonly Kind[] = ['verilen', 'seken', 'sökülen'], N = 60, EACH = 4, all: Moment[] = [];
  for (let no = 0; no < N; no++) {
    const S = new Sim({ half: 45, difficulty: [0.45, 0.76, 0.95][no % 3], seed: 900 + no, human: true, draw: true }, [0.8, 0.8]), dev: Dev = no % 2 ? 'pad' : 'kb', h = new Hand(S, dev), b = S.ball, eye = new Eye(), R = new Rng(no + 77), hit: Key = dev === 'kb' ? 'KeyD' : 0, pass: Key = dev === 'kb' ? 'KeyS' : 0, shot: Key = dev === 'kb' ? 'KeyD' : 2, got: Record<Kind, number> = { verilen: 0, seken: 0, sökülen: 0 }; let key: Key | null = null, left = 0, rest = 30, lost = -99, man: Pl = S.ctrl, since = 0; S.setPhase('kickoff');
    for (let t = 0; t < 60 * 260 && S.phase !== 'full'; t++) {
      const me = S.ctrl, { saw, far } = eye.look(S), press = (k: Key, n: number) => { key = k; left = n; }; h.arrow(...eye.aim); if (key !== null && --left <= 0) { h.key(key, false); key = null; rest = R.int(8, 26); }
      if (S.phase !== 'play') { if (key === null && S.set?.ready && S.set.taker === me && t % 50 === 25) press(S.set.kind === 'penalty' ? shot : pass, 14); } else if (key === null && --rest < 0) { if (saw === 'rakipte' && far < 3 && R.chance(0.1)) press(hit, R.int(2, 6)); else if (saw === 'bende' && R.chance(0.05)) press(Math.abs(S.goalX(0) - me.x) < 24 ? shot : pass, R.int(4, 18)); }
      if (key !== null) h.key(key, true); const o = b.owner; if (o?.team && !S.inHands(o) && o.ownT > BLIND * DT) lost = t; h.step(); if (S.ctrl !== man) { man = S.ctrl; since = t; }
      if (h.own && o !== S.ctrl && man.idx && key === null && !S.me.wants && t - lost < BLIND - 2) { const kind = since >= lost ? 'verilen' : t > lost ? 'seken' : 'sökülen'; if (got[kind]++ < EACH) all.push({ id: `maç ${no}, kare ${t}, ${kind}`, kind, ...copy({ S, eye }) }); }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  }
  /** Anı bir aygıtla yeniden yaşar; `after` kare sonrasına ya da top ekranda bizim olana dek. null = top o zamana kalmadı */
  const live = (m: Moment, dev: Dev, after: number) => {
    const { S, eye } = copy({ S: m.S, eye: m.eye }), h = new Hand(S, dev), now = { h, saw: '', look: () => { ({ saw: now.saw } = eye.look(S)); h.arrow(...eye.aim); } }; for (let i = 0; after < 0 ? (now.saw !== 'bende' || S.ctrl.state !== 'move') && i < 60 : i < after; i++) { now.look(); h.step(); if (!h.own) return null; } return S.ctrl.state === 'move' || after >= 0 ? now : null;
  };
  console.log(`  ${N} maç: ${KINDS.map((k) => `${k} ${all.filter((m) => m.kind === k).length}`).join(', ')} top`); const wild: string[] = [], late: string[] = []; let n = 0, seen = 0;
  for (const m of all) for (const k of BOTH) {
    for (const after of [0, 2, 4, 6, 8]) { const g = live(m, k.dev, after); if (!g) continue; let first = ''; const { did } = g.h.press(k.key, () => { g.look(); first ||= g.saw; }); if (first !== 'rakipte') continue; n++; if (did) wild.push(`${m.id}+${after}, ${k.name} ${did}`); }
    const g = live(m, k.dev, -1); if (g) { seen++; if (!g.h.obeys(k, g.look)) late.push(`${m.id}, ${k.name}`); }
  }
  check('rakipte görülen topa basılan komut olmaz', all.length > 50 && all.filter((m) => m.kind === 'verilen').length > 20 && !wild.length, `${wild.length}/${n}`, wild); check('topu kendisinde görüp basanınki aynı karede komuttur', seen > 200 && !late.length, `${seen - late.length}/${seen}`, late);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
