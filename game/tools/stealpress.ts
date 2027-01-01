// node --experimental-transform-types tools/stealpress.ts - top rakipten bize geçer, savunma tuşu bir an sonra iner: o basış, kimsenin henüz görmediği topa vuruş olur mu?
// Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s). Her sahne dört aynada oynanır: iki hücum yönü, sahanın iki yanı
// 1 kendi hamlemizle kazanılan top: görülmeden basılan tuş vurmaz, bir sonraki basış aynı karede komuttur  2 rakip kalenin önünde seken top: şut tuşu yine şuttur  3 rakibe basılı tutulan D ve kendiliğinden çıkılan kafa  4 gecikmeli gözle oynanan maçlar  5 top bizdeyken rakip bir kare değip kaçırır: o an inen tuş pres olmaz
// 6 kendi kalemizin önünde hamlemiz topu arkadaşımıza açar: biz daha hamledeyken basılan tuş onun vuruşu olmaz; kalemize giden top, görülen top ve yalnız pas demek olan tuş yine duyulur
// Bir vuruş ancak tuş bir komuta dönüşmüşse (Control.wants) o basışındır. Komutsuz çıkan kafa oyunun kendi savunmasıdır: tuşu erken bırakan ikiz koşu kare kare aynıdır. Her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Key = string | number; type Way = readonly [1 | -1, 1 | -1]; interface Button { dev: Dev; key: Key; name: string; /** topla şut demektir, yoksa pas ya da orta */ shot: boolean }
const DT = 1 / 60, hyp = Math.hypot, WAYS: Way[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; let bad = 0;
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0,2 s) */
const BLIND = 12;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); }, head = (t: string) => console.log(`\n${t}`), some = (L: string[]) => (L.length ? ': ' + L.slice(0, 4).join(' | ') : '');

// ------------------------------------------------------------------ eller
let ears: Record<string, (e: object) => void> = {}, plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
/** topla da topsuz da işi olan tuşlar */
const BOTH: Button[] = [{ dev: 'kb', key: 'KeyD', name: 'klavye D', shot: true }, { dev: 'kb', key: 'KeyA', name: 'klavye A', shot: false }, { dev: 'pad', key: 2, name: 'kumanda X', shot: true }, { dev: 'pad', key: 1, name: 'kumanda B', shot: true }, { dev: 'pad', key: 0, name: 'kumanda A', shot: false }], SHOTS = BOTH.filter((b) => b.shot), PASSES = BOTH.filter((b) => !b.shot);
const ARROWS: readonly [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];

/** Bir maç ve bir kişinin aygıtı. Yerler ve oklar sahneye göredir, `m` onları sahaya çevirir */
class Game {
  S: Sim; C: Controls; dev: Dev; m: Way; n = 0; ev: Ev[] = []; private full: boolean; private ears: typeof ears = {}; private held = new Set<Key>(); private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  constructor(dev: Dev, m: Way, seed: number, full = 0) {
    this.dev = dev; this.m = m; this.full = !!full; ears = this.ears; const S = (this.S = new Sim({ half: full ? 45 : 6000, difficulty: full || 0.76, seed, human: true }, [0.8, 0.8])), C = (this.C = new Controls()); C.ball = () => S.me.onBall; this.poll(); C.used(); if (full) { S.setPhase('kickoff'); return; }
    S.dir = [m[0], -m[0]]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; } for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) this.put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  }
  /** yerinde duran bir adam */
  put(id: number, x: number, z: number): Pl { const { S, m: [d, w] } = this, p = S.ps[id]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * w, face: (S.dir[p.team] * Math.PI) / 2, think: 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p; }
  /** top bir saniyedir onda, biz de bunu görmüşüz */
  give(p: Pl) { const { S } = this; S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); S.ball.lastTeam = p.team; S.gain(p); p.ownT = 1; S.sinceKick = 1; S.events.length = 0; for (let i = 0; i < 6; i++) this.step(); }
  /** top rakipten kopar, sahipsizdir: `to`dan (x, z) ötede, o hızla ona doğru */
  loose(to: Pl, x: number, z: number, pace: number, up = 0) { const { S, m: [d, w] } = this, l = hyp(x, z); S.putBall(to.x + x * d, to.z + z * w); Object.assign(S.ball, { y: up ? 0.6 : S.ball.y, vy: up, vx: (-x / l) * pace * d, vz: (-z / l) * pace * w, lastTeam: 1, target: null }); S.sinceKick = 0; }
  key(k: Key, on: boolean) { if (on === this.held.has(k)) return; if (on) this.held.add(k); else this.held.delete(k); if (typeof k === 'number') Object.assign(this.pad.buttons[k], { pressed: on, value: +on }); else this.ears[on ? 'keydown' : 'keyup']({ code: k, repeat: false, preventDefault() {} }); }
  arrow(x: number, z: number) { const l = hyp(x, z) || 1, u = (x / l) * this.m[0], v = (z / l) * this.m[1]; if (this.dev === 'pad') { this.pad.axes[0] = u; this.pad.axes[1] = v; } else for (const [k, a, b] of ARROWS) this.key(k, u * a + v * b > 0.38); }
  /** p'den topa */ chase(p: Pl) { const b = this.S.ball; this.arrow((b.x - p.x) * this.m[0], (b.z - p.z) * this.m[1]); }
  private poll() { plugged = this.dev === 'pad' ? [this.pad] : []; this.C.poll(DT); }
  step() { const { S, C } = this; this.poll(); if (!this.full) S.refs[0].x = -70; S.step(DT, C.I); C.used(); this.n++; this.ev = S.events.splice(0); }
  /** p'nin bu karede çıkan vuruşu, '' = yok */ kick(p: Pl): string { for (const e of this.ev) if (e.e === 'kick' && e.p === p) return e.kind; return ''; }
  /** tuş iner, ama maça değil ağa sorulur (Control.sends): topa vuruş olarak yola çıkar mı? Koşu burada biter */
  sends(key: Key): boolean { this.key(key, true); this.poll(); const I = this.S.me.sends(this.C.I, DT); return I.shoot.pressed || I.pass.pressed || I.lob.pressed || I.through.pressed; }
  /** Tuş iner, `hold` kare durur. Dönen: dönüştüğü komut ya da çıkan vuruş, '' = hiçbiri */
  press(p: Pl, key: Key, hold: number, on: () => boolean): string { let did = ''; for (let i = 0; i < hold + 10 && on() && !did; i++) { this.key(key, i < hold); this.step(); did = this.S.me.wants || this.kick(p); } this.key(key, false); return did; }
}
/** bütün sahanın bir karesi tek sayıda: ikiz koşular aynı kaldıkça aynı sayıları verir */
const mark = (S: Sim) => { let h = S.ctrl.id; const mix = (x: number) => { h = (Math.imul(h, 31) + Math.round(x * 1e6)) | 0; }, b = S.ball; for (const p of S.ps) { mix(p.x); mix(p.z); mix(p.face); mix(p.t); } for (const x of [b.x, b.y, b.z, b.owner ? b.owner.id : -1, S.me.charge, S.me.buf ? 1 : 0]) mix(x); return h; };
const has = (S: Sim, p: Pl) => S.ball.owner === p && S.ctrl === p && S.phase === 'play', inBox = (S: Sim, p: Pl) => p.x * S.dir[0] > F.HX - F.BOXX && Math.abs(p.z) < F.BOXZ;

// ------------------------------------------------------------------ 1. yeni kazanılan top
head('1. TOPU KENDİ HAMLEMİZLE KAZANDIK, SAVUNMA TUŞU BİR AN SONRA YENİDEN İNİYOR');
/** Rakip topla durur, bir adım önündeyiz ve hamle ederiz, `slide` = kayarak. `at` = topun bizde olduğu ilk kare, -1 = alamadık */
function steal(dev: Dev, m: Way, v: number, X: number, slide = false) {
  const g = new Game(dev, m, 300 + v), { S } = g, R = new Rng(v * 7 + 1), x = X + R.range(-3, 3), z = R.range(-9, 9), foe = g.put(20, x, z), me = g.put(9, x - R.range(1.2, 1.9), z + R.range(-0.7, 0.7)), hit: Key = dev === 'kb' ? (slide ? 'KeyA' : 'KeyD') : slide ? 2 : 0;
  S.me.man = me; g.give(foe); for (let i = 0; i < 40 && S.ball.owner === foe; i++) { g.chase(me); g.key(hit, i < 4); g.step(); } g.key(hit, false); return { g, me, at: has(S, me) ? g.n : -1 };
}
for (const [where, X, tries] of [['rakip kalenin önünde', F.HX - 9, 100], ['orta sahada', 0, 100]] as const) {      // topu ayağında bırakan hamle zara kalır, sahnelerin beşte biri kadar: yüz tohumdan azında sayı şansa bakar
  const scenes = Array.from({ length: tries }, (_, v) => v).filter((v) => steal('kb', WAYS[0], v, X).at > 0); check(`${where}: topu hamlemiz söker`, scenes.length > 10, `${scenes.length}/${tries} sahne`);
  for (const { dev, key, name } of BOTH) {
    let n = 0, next = 0, heard = 0; const wild: string[] = []; for (const v of scenes) for (const m of WAYS) for (let after = 0; after < BLIND - 1; after += 2) for (const hold of [3, 16]) {
      const { g, me, at } = steal(dev, m, v, X), { S } = g, on = () => has(S, me); if (at < 0) continue; g.arrow(1, 0); for (let i = 0; i < after; i++) g.step(); if (!on()) continue;
      n++; const did = g.press(me, key, hold, on); if (did) { wild.push(`sahne ${v} ${m}+${after} ${did}`); continue; }
      while (on() && g.n < at + 60 && (me.state !== 'move' || g.n < at + BLIND)) g.step(); if (!on() || me.state !== 'move') continue; next++; g.key(key, true); g.step(); if (S.me.wants || me.kick) heard++;
    }
    check(`${where}, ${name}: görülmeden basılan vuruş olmaz`, n > 200 && !wild.length, `${wild.length}/${n}${some(wild)}`); if (!wild.length) check(`${where}, ${name}: bir sonraki basış aynı karede komuttur`, next > 100 && heard === next, `${heard}/${next}`);
  }
}

// ------------------------------------------------------------------ 2. rakip kalenin önünde seken top
head('2. RAKİP KALENİN ÖNÜNDE SEKEN TOP');
{
  /** top bize gelir, tuş `after` kare sonra iner. Dönen: ilk vuruş, '' = yok */
  const play = (g: Game, me: Pl, key: Key, after: number) => { let out = ''; for (let i = 0; i < 70 && !out; i++) { g.key(key, i >= after && i < after + 8); if (g.S.ball.owner === me) g.arrow(1, 0); else g.chase(me); g.step(); out = g.kick(me); } g.key(key, false); return out; };
  const every = (name: string, keys: Button[], want: RegExp, scene: (g: Game, me: Pl, foe: Pl, R: Rng) => void, X = F.HX - 13) => { let n = 0; const wrong: string[] = []; for (const { dev, key, name: k } of keys) for (const m of WAYS) for (let v = 0; v < 12; v++) for (const after of [0, 4]) { const g = new Game(dev, m, 700 + v), R = new Rng(v + 3), z = R.range(-5, 5), me = g.put(9, X, z), foe = g.put(20, X + 4, z + 2.5); g.S.me.man = me; scene(g, me, foe, R); foe.cool = 99; const out = play(g, me, key, after); n++; if (!want.test(out)) wrong.push(`${k} sahne ${v} ${m}+${after} ${out || 'hiç'}`); } check(name, !wrong.length, `${n - wrong.length}/${n}${some(wrong)}`); };
  const open = (g: Game, me: Pl, foe: Pl, R: Rng) => { g.give(foe); g.loose(me, R.range(3, 4.5), R.range(-1.5, 1.5), R.range(6, 9)); };
  /** top bize yuvarlanırken rakip onu dört kare tutar, sonra bizimki söker: 0,2 s önceki resimde top daha sahipsizdi */
  const brief = (g: Game, me: Pl, foe: Pl, R: Rng) => { g.loose(me, 1.6, 0.3, 4); g.step(); foe.x = g.S.ball.x + 0.5 * g.m[0]; foe.z = g.S.ball.z + R.range(-0.2, 0.2); g.S.gain(foe); for (let i = 0; i < 4; i++) g.step(); g.S.gain(me, true); };
  every('top rakibin ayağından açıldı: şut tuşu şuttur', SHOTS, /^(shot|volley|header|bicycle)$/, open); every('top rakibin ayağından açıldı: rakibe basılan pas ve orta tuşu vurmaz', PASSES, /^$/, open);
  every('rakip topa yalnız bir an değdi, kimse onda görmedi: şut tuşu şuttur', SHOTS, /^(shot|volley|header|bicycle)$/, brief); every('rakip topa yalnız bir an değdi, kimse onda görmedi: önceden verilen pas da çıkar', PASSES, /^(pass|cross|lob|chip)$/, brief);
  every('kendi kalemizin önünde, hamlemiz olmadan açılan top: şut tuşu uzaklaştırır', SHOTS, /^(clear|header)$/, open, 13 - F.HX);
}

// ------------------------------------------------------------------ 3. basılı tutulan D ve kendiliğinden kafa
head('3. RAKİBE BASILI TUTULAN D, SONRA YÜKSEKTEN DÜŞEN TOPA KENDİLİĞİNDEN KAFA');
{
  /** Tuş top rakipteyken iner; dört kare sonra top onun ayağından havaya sekip bize doğru gelir. `early` = tuş o karede bırakılır, yoksa 48 kare tutulur */
  const spring = (dev: Dev, key: Key, m: Way, v: number, early: boolean) => {
    const g = new Game(dev, m, 800 + v), { S } = g, R = new Rng(v * 5 + 2), me = g.put(3, -17, R.range(-15, 15)), foe = g.put(20, -17 + R.range(4.5, 6), me.z * m[1] + R.range(-2, 2)), far = R.range(3, 5), up = R.range(7.5, 9.5), pace = R.range(1.5, 3), marks: number[] = []; let asked = false, out = ''; S.me.man = me; g.give(foe);
    for (let i = 0; i < 130 && !out && S.phase === 'play' && (i < 5 || !S.ball.owner); i++) { if (i === 4) g.loose(me, far, 0.6, pace, up); g.key(key, i < (early ? 4 : 48)); g.chase(me); g.step(); if (S.me.wants) asked = true; marks.push(mark(S)); out = g.kick(me); } return { marks, asked, out };
  };
  let n = 0, asked = 0, apart = 0; for (const { dev, key } of BOTH.filter((b) => b.key === 'KeyD' || b.key === 0)) for (const m of WAYS) for (let v = 0; v < 40; v++) { const a = spring(dev, key, m, v, false); if (a.out !== 'header') continue; n++; if (a.asked) asked++; const b = spring(dev, key, m, v, true); if (b.out !== a.out || a.marks.some((x, i) => x !== b.marks[i])) apart++; }
  check('kafa çıkar, basılı tuş hiç komuta dönmez', n > 40 && !asked, `${n} kafa, ${asked} kez tuş komut oldu`); check('tuşu top rakipten çıkarken bırakan ikizle kare kare aynı', n > 40 && !apart, `${n - apart}/${n}`);
}

// ------------------------------------------------------------------ 4. maçlar
head('4. GECİKMELİ GÖZLE MAÇLAR');
{
  interface Press { no: number; at: number; key: Key; real: string; me: Pl; asked: boolean; out: string }
  /** Eller BLIND kare önceki resme göre basar: rakipte görülen topa savunma tuşu, kendisindekine şut ya da pas. `won` = rakibin ayağındaki topun bize geçtiği, hiçbir tuşun basılı olmadığı kareler: onun kalesi önünde hepsi, başka yerde maç başına ilki. `till` = o karede dur: aynı maç hep aynı yere gelir */
  const match = (no: number, till = 60 * 260) => {
    const g = new Game(no % 2 ? 'pad' : 'kb', WAYS[0], 900 + no, [0.45, 0.76, 0.95][no % 3]), { S } = g, b = S.ball, R = new Rng(no + 77), mine = BOTH.filter((k) => k.dev === g.dev), pass: Key = g.dev === 'kb' ? 'KeyS' : 0, shot: Key = g.dev === 'kb' ? 'KeyD' : 2, past: { saw: string; x: number; z: number }[] = [], list: Press[] = [], won: number[] = []; let key: Key | null = null, left = 0, rest = 30, P: Press | null = null;
    while (g.n < till && S.phase !== 'full' && !S.so) {
      const me = S.ctrl, o = b.owner, n = g.n, real = S.phase !== 'play' ? '' : o ? (o === me ? 'bende' : o.team ? 'rakipte' : 'arkadaşta') : 'boşta'; past.push({ saw: real, x: b.x, z: b.z }); const v = past[Math.max(0, n - BLIND)], gx = S.goalX(0) - me.x, l = hyp(v.x - me.x, v.z - me.z); if (n % 6 === 0) { if (v.saw === 'bende') g.arrow(gx, -me.z * 0.3 + Math.sin(n / 50) * 12); else if (l > 0.4) g.arrow(v.x - me.x, v.z - me.z); }
      if (key !== null && --left <= 0) { g.key(key, false); key = null; rest = R.int(8, 26); }
      if (S.set?.taker === me && S.set.ready && S.phase !== 'play') { if (key === null && n % 50 === 25) { key = S.set.kind === 'penalty' ? shot : pass; left = 14; P = null; } }
      else if (key === null && S.phase === 'play' && --rest < 0) {
        if (v.saw === 'rakipte' && (l < 3 ? R.chance(0.14) : l < 8 && R.chance(0.03))) { key = R.pick(mine).key; left = l < 3 ? R.int(2, 6) : R.int(25, 50); P = { no, at: n, key, real, me, asked: false, out: '' }; list.push(P); }
        else if (v.saw === 'bende' && R.chance(0.05)) { key = Math.abs(gx) < 24 ? shot : pass; left = R.int(4, 18); P = null; }
      }
      if (key !== null) g.key(key, true); g.step(); const p = P as Press | null; if (p && !p.out) { if (S.me.wants) p.asked = true; p.out = g.kick(p.me); } if (o?.team && !S.inHands(o) && o.ownT > BLIND * DT && has(S, S.ctrl) && key === null && (!won.length || inBox(S, S.ctrl))) won.push(g.n);
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    if (key !== null) g.key(key, false); return { g, mine, list, won };
  };
  const N = 48, all = Array.from({ length: N }, (_, no) => match(no)), list = all.flatMap((r) => r.list), late = list.filter((p) => p.real === 'bende'), wild = late.filter((p) => p.asked), tell = (p: Press) => `maç ${p.no}, kare ${p.at}, ${p.key} → ${p.out || 'komut'}`;
  console.log(`  ${N} maç, ${all.reduce((n, r) => n + r.g.n, 0)} kare, rakipte görülen topa ${list.length} savunma basışı; sonunda komutsuz, kendiliğinden vuran ${list.filter((p) => p.out && !p.asked).length}`);
  check('topu çoktan kazanmışken inen savunma tuşu vuruş olmaz', late.length > 10 && !wild.length, `${wild.length}/${late.length}${some(wild.map(tell))}`);
  // aynı maç aynı kareye kadar yeniden oynanır, tuş bu kez topu kazandığımızı görmeden iner
  let n = 0; const shots: string[] = []; all.forEach(({ won, mine }, no) => { for (const x of won) for (const after of [0, 5, 10]) for (const { key, name } of mine) { const { g } = match(no, x + after), me = g.S.ctrl, on = () => has(g.S, me); if (!on()) continue; n++; const did = g.press(me, key, 6, on); if (did) shots.push(`maç ${no}, kare ${x}+${after}, ${name} ${did}`); } });
  check('yeni kazanılan topta görülmeden basılan tuş vuruş olmaz', n >= 100 && !shots.length, `${shots.length}/${n}, ${all.reduce((k, r) => k + r.won.length, 0)} top${some(shots)}`);
}

// ------------------------------------------------------------------ 5. rakibin bir an değip kaçırdığı top
head('5. RAKİP TOPA BİR KARE DEĞİP KAÇIRDI, TUŞ TOP ORTADAYKEN İNİYOR');
{
  /** Rakip topa bir kare değer, top ayağımızın dibinde ortada kalır, sekiz kare sonra ikinci rakip alır. `ours` = ondan önce top uzun süredir bizdeydi; yoksa rakipteydi ve bizde yalnız iki kare kaldı, 0,2 s önceki resimde daha onundu.
   *  Tuş `after` kare sonra iner, 18 kare durur (`hunt` = pres oldu); 28. karede, her şey görülmüşken yeniden iner (`again`). Kimse topa kendiliğinden değmez (cool). null = sahne bozuldu */
  const slip = (dev: Dev, key: Key, m: Way, v: number, after: number, ours: boolean) => {
    const g = new Game(dev, m, 1200 + v), { S } = g, R = new Rng(v * 3 + 4), z = R.range(-9, 9), me = g.put(9, 0, z), foe = g.put(20, R.range(1.1, 1.4), z + R.range(-0.4, 0.4)), next = g.put(21, R.range(1.2, 1.6), z + (v % 2 ? 1 : -1) * R.range(1, 1.4)); S.me.man = me; for (const p of [me, foe, next]) p.cool = 9;
    g.give(ours ? me : foe); if (!ours) { S.gain(me, true); g.step(); g.step(); } if (!has(S, me)) return null; S.gain(foe, true); g.step(); g.loose(me, 0.5, 0.1, 0.2); let hunt = false, again = false;
    for (let i = 0; i < 40; i++) { if (i === 8) { S.gain(next, true); next.think = 1e9; } g.key(key, (i >= after && i < after + 18) || i >= 28); g.chase(me); g.step(); if (S.ctrl !== me || me.state !== 'move' || S.ball.owner !== (i < 8 ? null : next)) return null; if (S.me.hunts) { if (i < 28) hunt = true; else again = true; } } return { hunt, again };
  };
  for (const { dev, key, name } of BOTH.filter((b) => b.key === 'KeyD' || b.key === 0)) for (const ours of [true, false]) {
    let n = 0, mute = 0; const wrong: string[] = []; for (const m of WAYS) for (let v = 0; v < 12; v++) for (const after of [0, 3, 6]) { const r = slip(dev, key, m, v, after, ours); if (!r) continue; n++; if (r.hunt === ours) wrong.push(`sahne ${v} ${m}+${after}`); if (!r.again) mute++; }
    check(`${name}: ${ours ? 'top bizde görünürken basılan pres olmaz' : 'top rakipte görünürken basılan yine prestir'}`, n > 100 && !wrong.length, `${wrong.length}/${n}${some(wrong)}`); check(`${name}: görüp yeniden basınca pres gelir`, n > 100 && !mute, `${n - mute}/${n}`);
  }
}

// ------------------------------------------------------------------ 6. kendi kalemizin önünde arkadaşımıza açılan top
head('6. KENDİ KALEMİZİN ÖNÜNDE HAMLEMİZ TOPU ARKADAŞIMIZA AÇTI, TUŞ BİZ DAHA HAMLEDEYKEN YENİDEN İNİYOR');
{
  /** `steal` gibi, ama top ayağımızda kalmaz, yolunun iki metre ilerisinde duran arkadaşımıza gider; `home` = kendi kalemize. null = hamle topu açmadı */
  const spill = (dev: Dev, m: Way, v: number, slide: boolean, home = false) => {
    const { g, me } = steal(dev, m, v, 13 - F.HX, slide), { S } = g, b = S.ball, l = hyp(b.vx, b.vz); if (b.owner || b.last !== me || S.ctrl !== me || S.phase !== 'play' || l < 1) return null;
    const mate = g.put(7, (b.x + (b.vx / l) * 2) * m[0], (b.z + (b.vz / l) * 2) * m[1]); if (home) { const x = -S.goalX(0) - b.x, L = hyp(x, b.z); b.vx = (x / L) * 16; b.vz = (-b.z / L) * 16; } g.arrow(1, 0); return { g, S, me, mate };
  };
  /** aynı sahne, `after` kare sonra: top daha ortada, biz daha hamledeyiz; yoksa null */
  const still = (dev: Dev, m: Way, v: number, slide: boolean, after: number, home = false) => { const r = spill(dev, m, v, slide, home); if (!r) return null; for (let i = 0; i < after; i++) r.g.step(); return !r.S.ball.owner && r.S.ctrl === r.me && r.me.state === (slide ? 'slide' : 'charge') ? r : null; };
  /** bizden herhangi birinin vuruşu */ const ours = (g: Game): string => { for (const e of g.ev) if (e.e === 'kick' && !e.p.team) return `${e.p.id} ${e.kind}`; return ''; };
  const ONLY: Button[] = [{ dev: 'kb', key: 'KeyS', name: 'klavye S', shot: false }, { dev: 'kb', key: 'KeyW', name: 'klavye W', shot: false }], GROUND = BOTH.filter((b) => b.key !== 'KeyA') /* yerdeki sahipsiz topa orta yoktur */, LATER = [1, 5, 9];
  for (const [how, slide] of [['uzanarak', false], ['kayarak', true]] as const) {
    const scenes = Array.from({ length: 100 }, (_, v) => v).filter((v) => { const r = spill('kb', WAYS[0], v, slide); if (!r) return false; for (let i = 0; i < 60 && !r.S.ball.owner; i++) r.g.step(); return has(r.S, r.mate); }).slice(0, 12); check(`${how}: açılan topu arkadaşımız alır`, scenes.length > 10, `${scenes.length} sahne`);
    const each = (keys: Button[], f: (b: Button, m: Way, v: number, after: number) => boolean | null, waits = LATER) => { let n = 0, k = 0; for (const b of keys) for (const m of WAYS) for (const v of scenes) for (const after of waits) { const r = f(b, m, v, after); if (r === null) continue; n++; if (r) k++; } return [n, k] as const; };
    for (const b of BOTH) {
      const wild: string[] = [], [n] = each([b], ({ dev, key }, m, v, after) => { for (const hold of [4, 16]) { const r = still(dev, m, v, slide, after); if (!r) return null; let did = ''; for (let i = 0; i < 70 && !did && r.S.phase === 'play'; i++) { r.g.key(key, i < hold); r.g.step(); did = ours(r.g); } if (did) wild.push(`sahne ${v} ${m}+${after} ${did}`); } return true; });
      check(`${how}, ${b.name}: görülmeden yinelenen hamle arkadaşımızın vuruşu olmaz`, n > 60 && !wild.length, `${wild.length}/${2 * n}${some(wild)}`);
    }
    const [sent, out] = each(BOTH, ({ dev, key }, m, v, after) => still(dev, m, v, slide, after)?.g.sends(key) ?? null); check(`${how}: ağa da vuruş olarak çıkmaz`, sent > 300 && !out, `${out}/${sent}`);
    const [late, heard] = each(GROUND, ({ dev, key }, m, v, after) => { const r = spill(dev, m, v, slide); if (!r) return null; for (let i = 0; i < after; i++) r.g.step(); r.g.key(key, true); r.g.step(); return !!r.S.me.wants; }, [BLIND]); check(`${how}: görüp basınca aynı karede komuttur`, late > 80 && heard === late, `${heard}/${late}`);
    const [plain, passed] = each(ONLY, ({ dev, key }, m, v, after) => { const r = still(dev, m, v, slide, after); if (!r) return null; r.g.key(key, true); r.g.step(); return !!r.S.me.wants; }); check(`${how}: yalnız pas demek olan tuş hemen duyulur`, plain > 100 && passed === plain, `${passed}/${plain}`);
    const [danger, boots] = each(GROUND, ({ dev, key }, m, v, after) => { const r = still(dev, m, v, slide, after, true), twin = still(dev, m, v, slide, after, true); if (!r || !twin) return null; r.g.key(key, true); r.g.step(); return !!r.S.me.wants && twin.g.sends(key); }); check(`${how}: kalemize giden topa basılan yine topadır, ağda da`, danger > 150 && boots === danger, `${boots}/${danger}`);
  }
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
