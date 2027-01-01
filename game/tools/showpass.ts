// node tools/showpass.ts [matches] - a team-mate raises his hand for the ball: can a person trust it?
// 1. whole matches of a person who goes by the hands and by nothing else: what becomes of the passes, and what the pitch looks like while a hand is up. Measured with the ball and with plain geometry, not with the rule
//    that raises the hand. "önce" = the dice that raised it before, still in the game for sides without a person, here put back to work for the person's side too
// 2. how it looks as a whole: one at a time, on the run, not always the same movement, nobody whose hands or feet are busy 3. two people 4. the real skeletons: up where it can be seen, and down without a jerk
// 5. the match is the same with and without the picture, and what it costs. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, hyp = Math.hypot, GAMES = +(process.argv[2] ?? 20), started = Date.now(); let bad = 0, luck = new Rng(5); Math.random = () => luck.next();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, pc = (a: number, b: number) => (100 * a) / (b || 1), p0 = (a: number, b: number) => `%${pc(a, b).toFixed(0)}`, q3 = (a: number[], d = 2) => (a.length ? `${at(a, 0.5).toFixed(d)} / ${at(a, 0.9).toFixed(d)} / ${at(a, 1).toFixed(d)}` : 'hiç yok');
const head = (t: string) => console.log('\n' + t), check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${info}`); };

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/thanks.ts
const json = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: json('player.json'), keeper: json('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ people
/** what is meant for him, how long the button is held for it, and whether a hand has asked for it */
interface Wish { q: Pl; want: number; asked: boolean }
/** Somebody with a pad. On the ball he runs at the goal and waits for a hand; a quarter of a second after he has seen one he plays the pass, for as long as that distance takes. When nobody asks for a while he picks anybody in front of him */
class Person {
  I = newInput(); wish: Wish | null = null; private R: Rng; private keys: boolean; private hand: Pl | null = null; private seen = 0; private alone = 0; private wait = 0; private key: BtnName | '' = ''; private left = 0;
  constructor(seed: number, keys: boolean) { this.R = new Rng(seed); this.keys = keys; }
  step(s: Sim, c: Control, hands: Pl[]) {
    const { I, R } = this, p = c.man, b = s.ball, d = s.dir[c.team], gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, dg = hyp(gx - p.x, p.z), ours = b.owner?.team === c.team, foe = s.space(p.x, p.z, 1 - c.team); let x: number, z: number; this.wait--;
    if (own || set) { x = gx - d * 5 - p.x; z = -p.z * (dg < 30 ? 1 : 0.2); const l = hyp(x, z) || 1; x /= l; z /= l; if (foe < 3.5) z += Math.sin(s.now * 1.3 + p.id) > 0 ? 0.8 : -0.8; }
    else if (ours) { x = d; z = Math.sin(s.now * 0.8 + p.id) * 0.7; } else { x = b.x + b.vx * 0.25 - p.x; z = b.z + b.vz * 0.25 - p.z; }
    if (!own) { this.hand = this.wish = null; this.alone = 0; } else if (!this.wish) {
      if (!this.hand || !hands.includes(this.hand)) { this.hand = hands.length ? R.pick(hands) : null; this.seen = 0; } else this.seen++; this.alone = this.hand ? 0 : this.alone + 1;
      const far = (q: Pl) => hyp(q.x - p.x, q.z - p.z), to = this.hand && this.seen > 14 ? this.hand : !this.hand && this.alone > 100 ? R.pick(s.mates(c.team).filter((q) => q !== p && q.idx && far(q) > 8.5 && far(q) < 28 && Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < 1.9)) : null;
      if (to && p.state === 'move' && s.phase === 'play' && this.wait < 0) { this.wish = { q: to, want: 0.2 + 0.8 * Math.min(1, Math.max(0, Math.log(far(to) / 10) / Math.log(3.1))), asked: to === this.hand }; this.key = ''; }
    }
    const w = this.wish; if (w) { x = w.q.x - p.x; z = w.q.z - p.z; if (this.keys) { const a = (Math.round(Math.atan2(x, z) / (Math.PI / 4)) * Math.PI) / 4; x = Math.round(Math.sin(a) * 1.3); z = Math.round(Math.cos(a) * 1.3); } if (c.charge >= Math.max(0.1, w.want - 0.02)) { this.key = ''; this.wish = null; this.wait = 40; this.alone = 0; } else this.key = 'pass'; }
    else if (this.key && --this.left < 0) this.key = ''; else if (!this.key && this.wait < 0) { const go = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 25; }; if (set && s.phase !== 'play') go(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 14)); else if (own && !p.idx) go('pass', 8); else if (own && dg < 17) go('shoot', 24); else if (!ours && b.owner && foe < 4 && R.chance(0.06)) go('tackle', 20); else if (!ours && R.chance(0.004)) go('change', 3); }
    const m = Math.max(1, hyp(x, z)); I.mx = x / m; I.mz = z / m; I.sprint = !own || foe > 5; for (const k of BTNS) { const q = I[k], on = this.key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  }
}

/** The part of a picture that decides what everybody does, without his bones. `old` = the dice raise the hands */
class Eye {
  A: any; s: Sim; old: boolean; private bones: boolean; time = 0;
  constructor(s: Sim, old = false, bones = false) { this.s = s; this.old = old; this.bones = bones; this.A = new Actors(s, TEAM, TEAM); if (old) this.A.offer = { read: () => null, asks: () => false, clear() {} }; }
  draw() {
    const { A, s } = this, b = s.ball; this.time += DT; if (this.old) s.manned = () => false;
    if (this.bones) A.update(DT, 1, CAM, this.time, 900); else { for (const g of A.ges) if (g.n) g.t += DT; else g.wait -= DT; A.ball.set(b.x, b.y, b.z); for (const p of s.ps) if (!p.off) A.read(p, A.cue, 1); }
    if (this.old) delete (s as any).manned;
  }
  /** whose hand is up for the man on the ball, and can be seen by now */
  hands(t: number): Pl[] { const { A, s, old } = this; if (s.phase !== 'play' || s.ball.owner?.team !== t) return []; return s.mates(t).filter((p) => { const g = A.ges[p.id]; return p !== s.ball.owner && p.idx > 0 && g.n && g.t > 0.15 && (old ? /^g_(call|open)/.test(g.n) : g.ask); }); }
}
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
/** a match, and somebody who looks at every step of it */
function match(seed: number, seats: Side[], make: ((s: Sim) => Eye) | null, look: (s: Sim, e: Eye | null, P: Person[]) => void, o = { half: 70, steps: 1e9 }) {
  luck = new Rng(seed); const s = new Sim({ half: o.half, difficulty: [0.5, 0.76, 0.95][seed % 3], seed, human: true, style: STYLES[seed % 5], seats }, [0.8, 0.8]), e = make?.(s) ?? null, P = seats.map((_, i) => new Person(seed * 7 + i, (seed + i) % 2 > 0)); s.setPhase('kickoff');
  for (let n = 0; n < Math.min(o.steps, 60 * 500) && s.phase !== 'full' && !s.so; n++) { e?.A.prev(); s.step(DT, s.people.all.map((c, i) => P[i].step(s, c, e ? e.hands(c.team) : []))); e?.draw(); look(s, e, P); s.events.length = 0; usher(s); } return s;
}

// ------------------------------------------------------------------ 1. can he trust it
/** passes; meant = the button has chosen the man the arrow was for, his = he has got it, ours = he or somebody else on his side. The others are lost: foe = a rival has it, dead = out, a foul or the whistle, and what is left over has come back to whoever played it or to nobody */
interface Sent { n: number; meant: number; his: number; ours: number; foe: number; dead: number }
interface Seen { up: number; shut: number; off: number; tight: number; two: number; asked: Sent; none: Sent; late: number[]; long: number[]; /** taken back by himself after a moment, nobody had played the ball */ brief: number; /** m towards the goal, passes to a hand that got there */ gain: number[]; signs: string[]; run: number; own: number; wrong: string[] }
const fresh = (): Seen => ({ up: 0, shut: 0, off: 0, tight: 0, two: 0, asked: { n: 0, meant: 0, his: 0, ours: 0, foe: 0, dead: 0 }, none: { n: 0, meant: 0, his: 0, ours: 0, foe: 0, dead: 0 }, late: [], long: [], brief: 0, gain: [], signs: [], run: 0, own: 0, wrong: [] });
/** a rival stands in the straight way from the ball to him */
const shut = (s: Sim, q: Pl) => { const b = s.ball, dx = q.x - b.x, dz = q.z - b.z, L = dx * dx + dz * dz; return s.ps.some((f) => { if (f.team === q.team || f.off || f.state === 'down') return false; const u = ((f.x - b.x) * dx + (f.z - b.z) * dz) / L; return u > 0.1 && u < 0.92 && hyp(f.x - b.x - dx * u, f.z - b.z - dz * u) < 0.8; }); };
const offside = (s: Sim, q: Pl) => { const d = s.dir[q.team], X = s.ps.filter((f) => f.team !== q.team && !f.off).map((f) => f.x * d).sort((a, b) => b - a); return q.x * d > Math.max(X[1], s.ball.x * d, 0) + 0.12; };
function watch(old: boolean, seeds: number[], seats: Side[] = [0]): Seen {
  const o = fresh(); for (const seed of seeds) {
    let ball: { by: Pl; to: Pl | null; w: Wish; t: number; x: number } | null = null, wish: (Wish | null)[] = []; const up = new Map<Pl, { t: number; bad: number }>();
    match(seed, seats, (s) => new Eye(s, old), (s, e, P) => {
      const b = s.ball, H = [0, 1].flatMap((t) => (seats.includes(t as Side) ? e!.hands(t) : [])); if (b.owner?.idx && seats.includes(b.owner.team) && s.phase === 'play') o.own += DT;
      for (const [q, u] of up) if (!H.includes(q)) { up.delete(q); o.long.push(s.now - u.t); if (s.now - u.t < 0.35 && s.phase === 'play' && b.owner?.team === q.team && b.owner !== q && b.owner.state !== 'kick') o.brief++; if (u.bad >= 0) o.late.push(s.now - u.bad); }
      if (H.length > 1) o.two++; for (const q of H) {
        let u = up.get(q); if (!u) { up.set(q, (u = { t: s.now, bad: -1 })); o.signs.push(e!.A.ges[q.id].n); if (hyp(q.vx, q.vz) > 3) o.run++; } o.up++; const c = shut(s, q), f = offside(s, q); if (c) o.shut++; if (f) o.off++; if (s.space(q.x, q.z, 1 - q.team) < 1.5) o.tight++; if (!c && !f) u.bad = -1; else if (u.bad < 0) u.bad = s.now;
        if (q.state !== 'move' || q.trap || q.leap > 0 || !q.idx || s.set?.taker === b.owner || (!old && s.who(b.owner) === null && !s.manned(q.team))) o.wrong.push(`${q.state} ${s.phase}`);
      }
      // what has become of the last pass
      if (ball) { const k = ball.w.asked ? o.asked : o.none, end = b.owner && (b.owner !== ball.by || s.now - ball.t > 0.4); if (s.phase !== 'play' || end || s.now - ball.t > 5) { k.n++; if (ball.to === ball.w.q) k.meant++; if (s.phase !== 'play') k.dead++; else if (b.owner && b.owner.team !== ball.by.team) k.foe++; if (s.phase === 'play' && b.owner && b.owner !== ball.by && b.owner.team === ball.by.team) { k.ours++; if (b.owner === ball.w.q) k.his++; if (ball.w.asked) o.gain.push((b.x - ball.x) * s.dir[ball.by.team]); } ball = null; } }
      P.forEach((p, i) => { if (p.wish) wish[i] = p.wish; }); for (const v of s.events) if (v.e === 'kick' && (v.kind === 'pass' || v.kind === 'through')) { const i = s.people.all.findIndex((c, k) => c.team === v.p.team && wish[k] && wish[k]!.q !== v.p); if (i >= 0) { ball = { by: v.p, to: v.p.kick?.target ?? b.target, w: wish[i]!, t: s.now, x: b.x }; wish[i] = null; } }
      if (!b.owner?.idx && !ball) wish = [];
    });
  } return o;
}
const seeds = Array.from({ length: GAMES }, (_, i) => 700 + i), before = watch(true, seeds), now = watch(false, seeds);
head(`1. ELE GÜVENİLİR Mİ  (kişi yalnız kalkan ele oynar, tuş ve basış oyundaki gibi; aynı ${GAMES} maç, önce / sonra)`);
{
  const line = (name: string, f: (o: Seen) => string) => console.log(`  ${name.padEnd(48)} ${f(before).padStart(16)} ${f(now).padStart(16)}`), k = (o: Seen) => o.asked;
  line('ele oynanan pas', (o) => `${k(o).n}`); line('  top takımda kaldı', (o) => p0(k(o).ours, k(o).n)); line('  kayıp: rakipte / oyun durdu / başka', (o) => `${k(o).foe} / ${k(o).dead} / ${k(o).n - k(o).ours - k(o).foe - k(o).dead}`); line('  tuş onu seçti', (o) => p0(k(o).meant, k(o).n)); line('  topu o aldı', (o) => p0(k(o).his, k(o).n)); line('el yokken önündeki rastgele birine', (o) => `${o.none.n}`); line('  takımda / tuş onu seçti / topu o aldı', (o) => (['ours', 'meant', 'his'] as const).map((w) => p0(o.none[w], o.none.n)).join(' / '));
  line('el havadayken düz yolda rakip', (o) => p0(o.shut, o.up)); line('el havadayken ofsaytta', (o) => p0(o.off, o.up)); line('el havadayken dibinde rakip (1.5 m)', (o) => p0(o.tight, o.up)); line('el havadayken ikinci bir el daha', (o) => p0(o.two, o.up)); line('yol kapandıktan sonra inene kadar, sn (orta/%90/en çok)', (o) => q3(o.late)); line('ele giden pasla kazanılan, m (orta/%90/en çok)', (o) => q3(o.gain, 0)); line('  10 m ve daha ileri', (o) => p0(o.gain.filter((g) => g > 10).length, o.gain.length)); line('topla geçen dakikada kalkan el', (o) => ((60 * o.signs.length) / o.own).toFixed(1));
  check('ele oynanan pas takımda kalıyor', k(now).n > 30 && pc(k(now).ours, k(now).n) >= 85, p0(k(now).ours, k(now).n)); check('ve öncekinden belirgin güvenilir', pc(k(now).ours, k(now).n) >= pc(k(before).ours, k(before).n) + 10, `%${pc(k(before).ours, k(before).n).toFixed(1)} → %${pc(k(now).ours, k(now).n).toFixed(1)}`); check('el kaldıran adam topu alıyor', pc(k(now).his, k(now).n) >= 78, p0(k(now).his, k(now).n)); check('el havadayken yol açık, ofsayt yok', pc(now.shut, now.up) < 4 && pc(now.off, now.up) < 0.5, `${pc(now.shut, now.up).toFixed(1)}, ${pc(now.off, now.up).toFixed(1)}`); check('araya giren olunca el hemen iniyor, sn', !now.late.length || at(now.late, 0.9) < 0.35, q3(now.late));
}

// ------------------------------------------------------------------ 2. how it looks
head('2. GÖRÜNÜŞ');
{
  const n = now.signs.length, kind = new Map<string, number>(); for (const s of now.signs) kind.set(s, (kind.get(s) ?? 0) + 1); const again = now.signs.filter((s, i) => i && s === now.signs[i - 1]).length, rate = (60 * n) / now.own;
  check('aynı anda tek el', now.two === 0); check('kaleci, duran top, takla, zıplama ve ilk dokunuşta el yok', !now.wrong.length, now.wrong.slice(0, 3).join(', ')); check('ne susuyorlar ne bağırıp duruyorlar, topla geçen dakikada', rate > 8 && rate < 26, rate.toFixed(1)); check('koşarken de', pc(now.run, n) > 25, p0(now.run, n)); check('üç hareket, iki el, hiçbiri yarıdan çok değil', kind.size === 6 && Math.max(...kind.values()) < n * 0.5, [...kind].map(([s, c]) => `${s} ${c}`).join(', ')); check('üst üste aynı hareket seyrek', pc(again, n) < 34, p0(again, n)); check('pas gelmeden kalkar kalkmaz inen el seyrek', pc(now.brief, n) < 20, `${p0(now.brief, n)}, süre ${q3(now.long)} sn`);
}
{
  /** metres towards the goal and across from the man on the ball, m/s */
  type Man = readonly [x: number, z: number, vx?: number, vz?: number];
  /** One moment that stands still, only runners run on. Whose hand goes up within two seconds (-1 = nobody's) and with what; `then` = where the rivals are once it is up, and seconds until it comes down */
  const scene = (at: readonly [number, number], men: Man[], foes: Man[], o: { dir?: number; face?: number; then?: Man[]; /** the one a second person plays */ pal?: number } = {}) => {
    luck = new Rng(3); const s = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, seats: o.pal === undefined ? [0] : [0, 0] }, [0.8, 0.8]), d = o.dir ?? 1, I = [newInput(), newInput()]; s.dir = [d, -d]; s.set = null; s.setPhase('play'); s.sinceKick = 1; for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = (q.team ? 49 : -49) * d; q.z = 0; q.think = 1e9; }
    const put = (q: Pl, [x, z, vx = 0, vz = 0]: Man, t: number) => Object.assign(q, { off: false, state: 'move', x: (at[0] + x + vx * t) * d, z: at[1] + z + vz * t, vx: vx * d, vz, face: vx || vz ? Math.atan2(vx * d, vz) : Math.atan2(-x * d, -z) }), p = s.ps[7], M = men.map((_, i) => s.ps[[9, 10, 6, 8][i]]), E = foes.map((_, i) => s.ps[11 + [6, 7, 3, 8][i]]);
    const stand = (t: number, F: Man[]) => { put(p, [0, 0], 0); p.vx = p.vz = 0; p.face = Math.atan2(Math.cos(o.face ?? 0) * d, Math.sin(o.face ?? 0)); M.forEach((q, i) => put(q, men[i], t)); E.forEach((q, i) => put(q, F[i], t)); for (const i of [1, 4]) Object.assign(s.ps[11 + i], { off: false, state: 'move', x: 46 * d, z: i === 1 ? -31 : 31, vx: 0, vz: 0 }); };
    stand(0, foes); s.ball.owner = null; s.putBall(p.x, p.z); s.gain(p); const own = () => { s.people.all[0].man = p; if (o.pal !== undefined) s.people.all[1].man = M[o.pal]; }; own(); const e = new Eye(s); let up = -1, t0 = 0, n = '';
    for (let i = 0; i < 120; i++) { const t = i * DT; stand(t, up >= 0 ? (o.then ?? foes) : foes); s.step(DT, I); own(); stand(t, up >= 0 ? (o.then ?? foes) : foes); s.events.length = 0; e.draw(); const H = e.hands(0); if (up < 0 && H.length) { up = M.indexOf(H[0]); t0 = t; n = e.A.ges[H[0].id].n; if (!o.then) break; } else if (up >= 0 && !H.length) return { up, n, down: t - t0 }; } return { up, n, down: 9 };
  };
  const both = (...a: Parameters<typeof scene>) => [1, -1].map((dir) => scene(a[0], a[1], a[2], { ...a[3], dir })), say = (R: ReturnType<typeof both>) => R.map((r) => (r.up < 0 ? 'kimse' : `${r.up}. adam ${r.n}`)).join(', '), who = (name: string, want: number, R: ReturnType<typeof both>) => check(name, R.every((r) => r.up === want), say(R));
  who('ileri koşanın yolu açık: o ister, yandaki duran değil', 0, both([0, 0], [[11, -6, 5], [0, 14]], [[4, 9]])); who('aynı koşu ofsayta taşmış: susar', -1, both([20, 0], [[28, -6, 5]], [[4, 9]])); who('çevresi boş ama aradaki rakip topu keser: susar', -1, both([0, 0], [[18, 0]], [[9, 0.4]])); who('çizgiden geri çıkarma: penaltı noktasındaki', 0, both([45, -14], [[-8, 13], [-22, 4]], [[-1, 6], [-2, 17]], { face: 1.2 }));
  who('iki boş adam: öndeki', 0, both([0, 0], [[14, -7], [9, 10]], [[24, 0]])); who('aynı an, ötekini ikinci kişi oynuyor: o', 1, both([0, 0], [[14, -7], [9, 10]], [[24, 0]], { pal: 1 })); who('arkadaki, topu taşıyan rahatken susar', -1, both([0, 0], [[-7, 9]], [[14, 0]], { face: 1.6 })); who('aynı adam, topu taşıyan sıkışınca ister', 0, both([0, 0], [[-7, 9]], [[1.9, -0.6]], { face: 1.6 })); const R = both([0, 0], [[15, -5]], [[14, 9]], { then: [[8, -2.6]] }); check('el havadayken rakip araya girer: iner, sn', R.every((r) => r.up === 0 && r.down < 0.15), R.map((r) => r.down.toFixed(2)).join(', '));
}

// ------------------------------------------------------------------ 3. two people
head('3. İKİ KİŞİ');
{
  let n = 0, his = 0, could = 0, took = 0, cpu = 0; const { open } = await import('../src/game/offerhand.ts'); for (const seed of seeds.slice(0, 5)) { let was: Pl | null = null; match(seed + 50, [0, 0], (s) => new Eye(s), (s, e) => { const m: Pl | null = e!.A.offer.man, o = s.ball.owner; if (m && m !== was && o) { const c = s.who(o), pal = c?.mate?.man; n++; if (m.team) cpu++; if (pal) { if (m === pal) { his++; } if (m === pal || open(s, o, pal, 0)) { could++; if (m === pal) took++; } } } was = m; }); }
  check('aynı takımda: boştaysa öteki kişinin adamı ister', could > 4 && pc(took, could) > 65, `${took}/${could}, ${n} elin ${his} tanesi`); check('bilgisayarın takımına karışmıyor', cpu === 0);
  const T = [0, 0]; for (const seed of seeds.slice(0, 3)) { let was: Pl | null = null; match(seed + 90, [0, 1], (s) => new Eye(s), (s, e) => { const m: Pl | null = e!.A.offer.man; if (m && m !== was) T[m.team]++; was = m; }); } check('karşılıklı: iki takımda da', T[0] > 5 && T[1] > 5, T.join(' / '));
}

// ------------------------------------------------------------------ 4. bones
head('4. İSKELET');
{
  interface Arm { p: Pl; n: string; top: number; t: number; since: number; down: number; x: THREE.Vector3[] | null }
  /** Matches from FIRST on, one after the other and none left out: the LEAST first ones always, then as many more as it takes to see more than ENOUGH hands of either kind, no more than MOST. Only their number decides when it is over, not how high they are */
  const FIRST = 311, LEAST = 3, MOST = 60, ENOUGH = 20, still = new Set<Arm>(), ran = new Set<Arm>(); let games = 0;
  const high: number[] = [], runs: number[] = [], down: number[] = [], rise: number[] = [], fall: number[] = [], plain: number[] = [], eyes: number[] = []; let kicks = 0; const was = new Map<number, THREE.Vector3[]>(), arms = new Map<Pl, Arm>();
  for (; games < LEAST || (games < MOST && Math.min(still.size, ran.size) <= ENOUGH); games++) { was.clear(); arms.clear(); match(FIRST + games, [0], (s) => { const e = new Eye(s, false, true); e.A.sync(true); return e; }, (s, e) => {
    const A = e!.A, m: Pl | null = A.offer.man; if (s.phase !== 'play') { arms.clear(); was.clear(); return; }
    for (const p of s.mates(0)) {
      if (!p.idx) continue; const a = A.a[p.id], I = a.view.rig.idx, J = (k: string) => A.joint(a, I[k], new V3()) as THREE.Vector3, hip = J('hips'), h = [J('handL'), J('handR')], rel = h.map((v) => v.clone().sub(hip)), old = was.get(p.id), v = old ? Math.max(...rel.map((r, i) => r.distanceTo(old[i]))) / DT : 0, g = A.ges[p.id], y = Math.max(h[0].y, h[1].y); was.set(p.id, rel); let u = arms.get(p);
      if (g.ask && p.state === 'move') { if (!u || u.since >= 0) arms.set(p, (u = { p, n: g.n, top: 0, t: 0, since: -1, down: -1, x: null })); u.t += DT; u.top = Math.max(u.top, y - J('head').y); rise.push(v); if (u.t > 0.25 && u.t < 0.3 && s.ball.owner) { const E = new V3(0, 0, 1).applyQuaternion(a.view.rig.wq[I.head]), q = s.ball.owner; eyes.push(Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - a.view.root.rotation.y - Math.atan2(E.x, E.z))) * 57.3); } if (g.n.startsWith('g_call') && u.t > 0.45 && u.t < 0.9) { const fast = hyp(p.vx, p.vz) > 4; (fast ? runs : high).push(y - J('head').y); (fast ? ran : still).add(u); } }
      else if (u) { if (u.since < 0) u.since = 0; u.since += DT; fall.push(v); if (p.state === 'kick') kicks++; if (u.down < 0 && y < J('chest').y + 0.05) { u.down = u.since; down.push(u.since); } if (u.since > 0.6) arms.delete(p); }
      else if (p.state === 'move' && !g.n && hyp(p.vx, p.vz) > 3) plain.push(v);
    } void m;
  }, { half: 60, steps: 60 * 75 }); }
  const seen = (L: number[], A: Set<Arm>) => `${q3(L)}; ${A.size} el, ${L.length} kare, ${games} maç`; check('kol başın üstünde, dururken ve yürürken, m', still.size > ENOUGH && at(high, 0.2) > 0.1, seen(high, still)); check('koşarken de', ran.size > ENOUGH && at(runs, 0.2) > 0.1, seen(runs, ran)); check('gözü topu taşıyanda, derece', at(eyes, 0.5) < 25, q3(eyes, 0)); check('el indiğinde kol göğüs altında, sn', at(down, 0.9) < 0.45, `${q3(down)}, ${down.length} el`); check('inerken savrulmuyor: kalkıştan hızlı değil, m/s', at(fall, 0.99) < Math.max(at(rise, 1), 12) && at(fall, 1) < 21, `iniş %99 ${at(fall, 0.99).toFixed(1)}, en çok ${at(fall, 1).toFixed(1)}; kalkış ${at(rise, 0.99).toFixed(1)} / ${at(rise, 1).toFixed(1)}; düz koşu ${at(plain, 0.99).toFixed(1)} / ${at(plain, 1).toFixed(1)}; vuruşa geçen ${kicks} kare`);
}

// ------------------------------------------------------------------ 5. the match is not touched
head('5. MAÇ AYNI, MALİYET');
{
  const print = (seed: number, seats: Side[], make: ((s: Sim) => Eye) | null) => { let h = 2166136261; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }; const s = match(seed, seats, make && ((s) => { const e = make(s); e.hands = () => []; /* he plays without looking at them */ return e; }), (s) => { const b = s.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vz, s.score[0], s.score[1], s.rng.s]) add(v); for (const p of s.ps) { add(p.x); add(p.z); add(p.face); add(p.t); } }); return `${h.toString(16)} ${s.tick}`; };
  const J: [number, Side[]][] = [[401, [0]], [402, [0]], [403, [0, 0]], [404, [0, 1]]], L = J.map(([n, seats]) => [print(n, seats, null), print(n, seats, (s) => new Eye(s)), print(n, seats, (s) => new Eye(s, true))]); check('tek, birlikte, karşılıklı: resimsiz, yeni ve eski elle adım adım aynı maç', L.every((l) => l[0] === l[1] && l[0] === l[2]), L.map((l) => l[0]).join(', '));
  const ms: number[] = []; for (const seed of [421, 422]) match(seed, [0], (s) => { const e = new Eye(s), O = e.A.offer, step = O.step.bind(O); O.step = (...a: any[]) => { const t = performance.now(); step(...a); ms.push(performance.now() - t); }; return e; }, () => {}); const mean = (1000 * ms.reduce((a, b) => a + b, 0)) / ms.length; check('ucuz, adım başına', mean < 60 && at(ms, 0.99) < 1.5, `ortalama ${mean.toFixed(0)} µs, %99 ${(1000 * at(ms, 0.99)).toFixed(0)} µs, 16.7 ms içinde ${p0(mean, 16700)}`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
