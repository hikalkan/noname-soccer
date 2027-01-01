// node tools/dupe.ts [matches per row] - one contact is told once, and whoever wins a ball in the air plays it
// 1. a boot goes in, from every side, by both teams, up both ways: one contact, one word for it, as hard as it was. Two real ones stay two
// 2. a keeper's hands close on the ball in the very step in which somebody strikes at it: both can have it, at both ends, and nobody is beaten by a man who gets nothing
// 3. whole matches: every boot, shoulder, push and jump is told once, felt once in the hands and never swallowed; the winner of every ball in the air plays it
// Everything is read off the events and the steps of the real simulation. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { felt } from '../src/core/rumble.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { plan } from '../src/game/keeper.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type KickKind, type KickPlan, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 16), DT = 1 / 60, hyp = Math.hypot, started = Date.now();
let bad = 0; const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${info}`); }, head = (t: string) => console.log(`\n${t}`);
const pct = (n: number, of = 1) => `%${Math.round((100 * n) / (of || 1))}`;
type Bump = Extract<Ev, { e: 'tackle' | 'clash' }>; const bump = (e: Ev): e is Bump => e.e === 'tackle' || e.e === 'clash', same = (e: Bump, a: Pl, b: Pl) => (e.p === a && e.on === b) || (e.p === b && e.on === a);
const WORLDS = [[true, true], [true, false], [false, true], [false, false]] as const;
/** nobody on the pitch but those: the first team attacks or not, the goal on the right or not */
function empty(first: boolean, right: boolean, seed: number, on: number[]) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); s.phase = 'play'; s.set = null; s.dir = first === right ? [1, -1] : [-1, 1]; s.now = 20; s.sinceKick = 9;
  for (const p of s.ps) { s.resetPl(p); p.off = !on.includes(p.id); Object.assign(p, { power: 1, skill: 0.8, speed: 1, think: 9, x: right ? -30 : 30, z: p.idx * 2 - 11 }); } return { s, u: right ? 1 : -1 };
}

// ------------------------------------------------------------------ watching
/** a boot that has gone in: whether it got to the ball and met him there, whether it won it or took his leg, and what was told of it. Without the ball and without the leg he has only run into him, and there is nothing to tell */
interface Boot { p: Pl; on: Pl; near: boolean; won: boolean; leg: boolean; told: number[]; foul: boolean }
/** what somebody is doing at that moment, for the list of what went wrong */
const stands = (p: Pl) => `${p.id} ${p.state} ${p.clip} ${p.t.toFixed(3)}${p.kick && p.state === 'kick' ? `/${p.kick.at.toFixed(3)}${p.kick.done ? ' bitti' : ''}` : ''}`;
/** stands beside the real thing and writes down what happens and what is told; it changes nothing */
class Watch {
  boots: Boot[] = []; /** a shoulder that has landed, since when and until when he is in it; a push that made him give way, or two bodies that crash */ shoulders: { p: Pl; on: Pl; tick: number; from: number; till: number }[] = []; pushes: { a: Pl; b: Pl; tick: number; air: boolean; how: string }[] = []; /** whatever is told of two bodies, and what it came from */ words: { e: Bump; tick: number; of: 'ayak' | 'omuz' | 'itiş' | '' }[] = [];
  /** who has won a ball in the air, over whom, and whether he then plays it */ duels: { p: Pl; on: Pl; k: KickPlan; tick: number; plays: boolean; whistle: boolean }[] = []; /** a keeper whose hands were there in the same step as somebody's strike: who has had it first */ hands: { gk: Pl; men: Pl[]; first: 'gk' | 'man' | 'own' | ''; clash: boolean }[] = [];
  private s: Sim; private settling = false; private of: 'ayak' | 'omuz' | 'itiş' | '' = '';
  constructor(s: Sim) {
    this.s = s; const X = s as any, K = s.clinch as any, wrap = (o: any, name: string, around: (go: () => unknown, ...a: any[]) => unknown) => { const f = o[name].bind(o); o[name] = (...a: any[]) => around(() => f(...a), ...a); };
    wrap(s, 'emit', (go, e: Ev) => {
      go(); if (bump(e)) { this.words.push({ e, tick: s.tick, of: this.of }); if (this.settling && e.e === 'clash') this.duels.push({ p: e.p, on: e.on, k: e.p.kick!, tick: s.tick, plays: false, whistle: false }); }
      if (e.e === 'kick' || e.e === 'touch') for (const d of this.duels) if (d.p === e.p && d.p.kick === d.k && s.tick - d.tick < 12) d.plays = true; if (e.e === 'foul' || e.e === 'offside') for (const d of this.duels) if (s.tick - d.tick < 12) d.whistle = true;
      const h = this.hands.at(-1); if (h && !h.first && this.fresh && (e.e === 'save' || e.e === 'kick' || e.e === 'touch')) h.first = e.e === 'save' ? 'gk' : h.men.includes(e.p) ? (e.p.team === h.gk.team ? 'own' : 'man') : ''; if (h && this.fresh && e.e === 'clash') h.clash = true;
    });
    wrap(X, 'chargeContact', (go, p: Pl) => {
      const b = s.ball, o = b.owner, ago = o && o.id < p.id ? DT : 0, leg = s.who(p) ? 0.7 : 0.6, gets = Math.min(hyp(b.x - p.x, b.z - p.z), hyp(b.x - p.x - Math.sin(p.face) * 0.62, b.z - p.z - Math.cos(p.face) * 0.62)) <= leg, near = gets && !!o && hyp(o.x - o.vx * ago - p.x, o.z - o.vz * ago - p.z) < 1.15, stands = o?.state, n = s.events.length; this.of = 'ayak'; go(); this.of = ''; if (!p.slideHit || !o || o.team === p.team || stands === 'trick') return;
      const now = s.events.slice(n), won = now.some((e) => e.e === 'steal'); this.boots.push({ p, on: o, near, won, leg: !won && o.state === 'down' && stands !== 'down', told: now.filter(bump).filter((e) => same(e, p, o)).map((e) => e.s), foul: now.some((e) => e.e === 'foul') });
    });
    wrap(K, 'barge', (go, p: Pl, o: Pl) => { this.shoulders.push({ p, on: o, tick: s.tick, from: s.tick - Math.round(p.t / DT) + 1, till: s.tick + Math.max(0, Math.floor((0.3 - p.t) / DT)) }); this.of = 'omuz'; go(); this.of = ''; }); wrap(K, 'give', (go, a: Pl, b: Pl) => { this.pushes.push({ a, b, tick: s.tick, air: false, how: `itiş, ${stands(a)}, ${stands(b)}` }); this.of = 'itiş'; go(); this.of = ''; });
    wrap(K, 'bump', (go, a: Pl, b: Pl) => { const was = K.crash, air = a.state === 'kick' && b.state === 'kick' && !s.ball.owner; go(); if (K.crash !== was) this.pushes.push({ a, b, tick: s.tick, air, how: `çarpışma, ${stands(a)}, ${stands(b)}` }); });
    wrap(K, 'guide', (go) => { go(); this.settling = true; this.fresh = false; this.arrive(); }); for (const [o, name] of [[K, 'settle'], [X, 'move']]) wrap(o, name, (go) => { this.settling = false; go(); });
  }
  private fresh = false;
  /** before anybody moves: do hands and strikes meet in this step? */
  private arrive() {
    const s = this.s, b = s.ball; if (s.phase !== 'play' || b.owner) return; for (const gk of [s.gk(0), s.gk(1)]) {
      const v = gk.save; if (gk.off || gk.state !== 'dive' || !v || v.done || v.out === 'miss' || gk.t + DT < v.hit || hyp(b.x - v.x, b.y - v.y, b.z - v.z) > 0.8) continue;
      const men = s.ps.filter((p) => { const k = p.kick; return !p.off && p.state === 'kick' && k && !k.done && p.t + DT >= k.at && k.cx !== undefined && hyp(b.x - k.cx, b.z - k.cz!) + hyp(p.x - (k.bx ?? p.x), p.z - (k.bz ?? p.z)) < 0.5; }); if (men.length) { this.hands.push({ gk, men, first: '', clash: false }); this.fresh = true; }
    }
  }
}

// ------------------------------------------------------------------ 1. a boot
head('1. Ayak  (iki takım, iki yön, her yandan)');
{
  /** `a` runs with the ball, `b` goes in as soon as he can, again and again when he is let */
  const film = (ahead: number, side: number, vx: number, run: number, n: number, again = false, more?: { ahead: number; side: number }) => WORLDS.flatMap(([first, right]) => Array.from({ length: n }, (_, i) => {
    const A = first ? 7 : 18, B = first ? 18 : 7, C = first ? 15 : 4, { s, u } = empty(first, right, 8000 + i, more ? [A, B, C] : [A, B]), R = new Rng(i * 13 + 5), a = s.ps[A], b = s.ps[B], c = s.ps[C], put = (p: Pl, x: number, z: number) => { Object.assign(p, { x: a.x + u * (x + R.range(-0.1, 0.1)), z: z + R.range(-0.1, 0.1), vx: u * vx, vz: 0, ph: R.next() }); p.face = Math.abs(vx) > 0.5 ? Math.atan2(p.vx, 0) : Math.atan2(a.x - p.x, a.z - p.z); };
    Object.assign(a, { x: -10 * u, z: 0, vx: u * run, vz: 0, face: (Math.PI / 2) * u, ph: R.next() }); put(b, ahead, side * (i % 2 ? 1 : -1)); if (more) put(c, more.ahead, more.side * (i % 2 ? 1 : -1)); s.putBall(a.x + 0.6 * u, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
    const go = [b, ...(more ? [c] : [])].map((p) => s.tackle.bind(s, p, false)), guide = s.clinch.guide.bind(s.clinch), W = new Watch(s); s.tackle = s.slide = s.startKick = () => {}; s.skill = () => false; s.clinch.charge = () => false;
    s.clinch.guide = (dt) => { a.wx = u * Math.min(1, run / 5); a.wz = 0; a.run = run > 5; a.shuffle = false; for (const p of [b, c]) { p.wx = again ? Math.sign(a.x - p.x) * 0.3 : u * Math.sign(vx); p.wz = again ? Math.sign(a.z - p.z) * 0.3 : 0; p.run = false; p.shuffle = false; } guide(dt); };
    let tries = 0; for (let t = 0; t < (again ? 240 : 60) && s.phase === 'play'; t++) { if (t && (again || !tries)) go.forEach((f, k) => { const p = k ? c : b, was = p.state; f(); if (was === 'move' && p.state === 'charge') tries++; }); s.step(DT, newInput()); if (again && s.ball.owner !== a && a.state === 'move' && s.phase === 'play') { s.putBall(a.x + 0.6 * u, a.z); s.gain(a, true); } s.events.length = 0; } return { W, s, a, b };
  }));
  const takes = [film(1.8, 0.1, -2, 1, 60), film(2.5, 0.1, -3, 5, 60), film(0.5, 1, 5, 4.5, 60), film(1.7, 0.1, -2, 0, 60), film(-1, 0.1, 8, 3, 120), film(-0.9, 0.5, 7, 3, 60)].flat(), B = takes.flatMap((t) => t.W.boots), near = B.filter((b) => b.near), legs = B.filter((b) => b.leg), brush = near.filter((b) => !b.won && !b.leg), won = near.filter((b) => b.won);
  console.log(`       ${takes.length} müdahale, ${B.length} ayak: topu alan ${won.length}, sıyıran ${brush.length}, bacağı alan ${legs.length} (faul ${legs.filter((b) => b.foul).length})`);
  check('değen her ayak tam bir kez söylenir', near.every((b) => b.told.length === 1) && legs.every((b) => b.told.length === 1) && B.every((b) => b.told.length <= 1), `iki kez ${B.filter((b) => b.told.length > 1).length}, sessiz ${[...near, ...legs].filter((b) => !b.told.length).length}`);
  check('kuvveti olana uyar: sıyırma < top < bacak', won.length > 40 && brush.length > 40 && legs.length > 40 && brush.every((b) => b.told[0] < 0.25) && won.every((b) => b.told[0] > 0.3 && b.told[0] < 0.36) && legs.every((b) => b.told[0] === 0.4), `${brush[0]?.told} / ${won[0]?.told} / ${legs[0]?.told}`);
  const fouled = takes.filter((t) => t.W.boots.some((b) => b.foul)); check('faulden sonra oyun doğru sürer: adam yerde ya da sendeler, top onların', fouled.length > 40 && fouled.every(({ s, a, b }) => s.foul?.by === b && s.foul.on === a && (s.phase === 'play' ? !!s.rules.adv || s.ball.owner !== b : s.set?.team === a.team)), `${fouled.length} faul`);
  { // two real ones: the same man once more, and two men in the same moment
    const again = film(1.2, 0.1, 0, 1, 12, true), n = again.reduce((x, t) => x + t.W.boots.filter((b) => b.near).length, 0), told = again.reduce((x, t) => x + t.W.boots.filter((b) => b.near).reduce((y, b) => y + b.told.length, 0), 0), two = film(0.6, 1, 3, 3, 60, false, { ahead: 0.6, side: -1 }), both = two.filter((t) => new Set(t.W.boots.filter((b) => b.near).map((b) => b.p)).size > 1);
    check('aynı adamın yeni müdahalesi yine duyulur', n > again.length * 2 && told === n, `${again.length} sahnede ${n} ayak, ${told} bildirim`); check('iki ayrı adamın müdahalesi iki müdahaledir', both.length > 10 && both.every((t) => t.W.boots.filter((b) => b.near).every((b) => b.told.length === 1)), `${both.length} an`);  }
}

// ------------------------------------------------------------------ 2. hands and heads
head('2. Eldiven ile vuruş aynı adımda  (iki kale, iki kaleci)');
{
  interface Row { n: number; gk: number; man: number; own: number; none: number; empty: number; twice: number; clash: number; share: number[]; after: number }
  /** `half` = the hands are there at the end of the step in which he strikes, not at its beginning */
  const row = (kinds: { kind: KickKind; own?: boolean }[], want: 'punch' | 'claim', half: boolean, o: { off?: number } = {}): Row => {
    const r: Row = { n: 0, gk: 0, man: 0, own: 0, none: 0, empty: 0, twice: 0, clash: 0, share: [], after: 0 }, T = 20; for (const [first, right] of WORLDS) { let saved = 0, all = 0; for (let i = 0; i < 60; i++) {
      const def = first ? 11 : 0, att = 11 - def, ids = kinds.map((k, j) => (k.own ? def + 4 : att + 9 - j)), { s, u } = empty(first, right, 400 + i, [def, ...ids]), b = s.ball, X = s as any, hx = u * (F.HX - 5.5), hz = i % 2 ? 1.5 : -1.5; s.putBall(hx - u * 3, hz + (i % 2 ? 9 : -9)); b.y = 1; b.last = null; b.lastTeam = first ? 0 : 1; X.launch(hx, 2.3, hz, T * DT);
      const q = s.ghost(), on = () => { s.fly(q, DT / 2, false); s.fly(q, DT / 2, false); }; for (let k = 0; k < T; k++) on(); const { x, y, z } = q; if (half) on();
      kinds.forEach(({ kind, own }, j) => { const p = s.ps[ids[j]], d = s.dir[p.team]; Object.assign(p, { x, z, face: (Math.PI / 2) * d * (kind === 'bicycle' ? -1 : 1) }); s.startKick(p, kind, 0.8, own ? d : 0, 0, null); const k: KickPlan & { lead?: number; near?: boolean } = p.kick!; if (own) p.aim = Math.atan2(d, 0); p.face = p.aim; k.fine = 0; k.cx = x; k.cy = y; k.cz = z; X.meet(p, T * DT); k.plain = !!own; k.lead = 0; k.near = false; const on = (kind === 'bicycle' ? -0.15 : 0.22) + (j && !own ? 0.05 : 0); k.bx = p.x = x - Math.sin(p.aim) * on; k.bz = p.z = z - Math.cos(p.aim) * on; p.jx = p.jz = 0; });
      const g = s.ps[def]; Object.assign(g, { x: x + u * 0.8, z: z - Math.sign(z) * 0.1, face: (-Math.PI / 2) * u }); plan(s, g, (half ? T + 1 : T) * DT + (half ? -1e-4 : 1e-4), q.x + (o.off ?? 0), q.y, q.z, want === 'claim' ? 'catch' : 'parry', false, want); const W = new Watch(s); let kicks = 0; s.events.length = 0;
      for (let t = 0; t < T + 2; t++) { s.step(DT, newInput()); kicks += s.events.filter((e) => e.e === 'kick').length; if (s.events.some((e) => e.e === 'kick') && s.events.some((e) => e.e === 'save')) r.after++; s.events.length = 0; }
      const h = W.hands[0]; r.n++; if (!h) { r.none++; continue; } if (kicks > 1) r.twice++; if (h.first === 'gk') { r.gk++; saved++; if (h.clash) r.clash++; } else if (h.first === 'man') r.man++; else if (h.first === 'own') r.own++; else if (s.phase === 'play') r.empty++; all++; r.empty += W.duels.filter((d) => !d.plays && !d.whistle).length;
    } r.share.push(saved / (all || 1)); } return r;
  };
  const say = (r: Row) => `${r.n} an: kaleci ${pct(r.gk, r.n)}, forvet ${pct(r.man, r.n)}, savunmacı ${pct(r.own, r.n)}, kimse ${r.empty}; kaleci payı ${r.share.map((x) => pct(x)).join(' ')}`, even = (r: Row) => Math.max(...r.share) - Math.min(...r.share) < 0.25, fair = (r: Row) => !r.none && !r.empty && !r.twice && !r.clash && even(r);
  const ROWS: [string, { kind: KickKind; own?: boolean }[], 'punch' | 'claim'][] = [['kafa', [{ kind: 'header' }], 'punch'], ['kafa, tutmaya çıkan', [{ kind: 'header' }], 'claim'], ['röveşata', [{ kind: 'bicycle' }], 'punch'], ['kafa ve savunmacı', [{ kind: 'header' }, { kind: 'header', own: true }], 'punch'], ['röveşata ve savunmacı', [{ kind: 'bicycle' }, { kind: 'header', own: true }], 'claim']], at: Row[] = [], late: Row[] = [];
  for (const [name, men, want] of ROWS) { const a = row(men, want, false), b = row(men, want, true); at.push(a); late.push(b); check(`${name}: aynı an`, fair(a) && a.gk > a.n * 0.35 && a.man > a.n * 0.05, say(a)); check(`${name}: eldiven adımın sonunda`, fair(b) && b.gk > b.n * 0.2 && b.man > b.n * 0.1, say(b)); }
  const sum = (a: Row[], f: (r: Row) => number) => a.reduce((x, r) => x + f(r), 0); check('önce varanın şansı artar', sum(late, (r) => r.man) > sum(at, (r) => r.man), `forvet ${sum(at, (r) => r.man)} → ${sum(late, (r) => r.man)}`); check('kendi adamı kalecisinin elinden almaz', !sum([...at, ...late], (r) => r.own), `${sum([...at, ...late], (r) => r.own)}`);
  const alone = row([{ kind: 'header', own: true }], 'claim', false), wide = row([{ kind: 'header' }], 'punch', false, { off: 0.7 }); check('yalnız kendi adamı varsa top kalecinin', alone.gk === alone.n, say(alone)); check('topa varamayan eldiven vuruşu engellemez', wide.man === wide.n, say(wide));
}

// ------------------------------------------------------------------ 3. matches
head(`3. Maçlar  (${MATCHES}'er, maç başına)`);
/** somebody at the keyboard who goes in with everything he has */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--; n++;
    if (n % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && Math.abs(p.z) > 14 && p.x * d > 22) press('lob', R.int(8, 24)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'lob', 'through']), R.int(4, 16)); else if (!o && !own && b.y > 1.5 && hyp(b.x - p.x, b.z - p.z) < 9 && R.chance(0.1)) press(R.pick(['shoot', 'pass']), 12); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3.2 && R.chance(0.012)) press(R.pick(['tackle', 'slide']), 6); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
{
  const T = { boots: 0, twice: 0, mute: 0, same: 0, beats: 0, shoulders: 0, echo: 0, lone: 0, pushes: 0, lost: 0, air: 0, pair: 0, held: 0, late: 0, duels: 0, whistle: 0, void: 0, hands: 0, gk: [0, 0], all: [0, 0], robbed: 0 }, list: string[] = [], trace: string[] = [];
  for (const [name, level, seats] of [['2 KİŞİ', 0.76, [0, 1]], ['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['CPU', 0.76, null], ['2 KİŞİ yine', 0.76, [0, 1]]] as [string, number, readonly Side[] | null][]) {
    const t = { ...T, gk: [0, 0], all: [0, 0] }; for (const k of Object.keys(t) as (keyof typeof t)[]) if (typeof t[k] === 'number') (t as any)[k] = 0; let mark = 0; for (let i = 0; i < MATCHES; i++) {
      const s = new Sim({ half: 110, difficulty: level, seed: 61000 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), W = new Watch(s), H = [hand(1700 + i), hand(2300 + i)], none = newInput(); s.setPhase('kickoff');
      for (let n = 0; n < 40000 && s.phase !== 'full' && !s.so; n++) {
        s.step(DT, seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none); const words = s.events.filter(bump); for (const [j, e] of words.entries()) if (words.some((q, k) => k < j && same(q, e.p, e.on))) { t.same++; list.push(`${name} maç ${i} adım ${s.tick}: ${e.p.id} ile ${e.on.id} aynı adımda iki kez`); }
        const beats = words.flatMap((e) => felt(e, s).map(([seat]) => `${seat} ${[e.p.id, e.on.id].sort((a, b) => a - b)}`)); if (new Set(beats).size < beats.length) t.beats++; for (const e of s.events) mark = (Math.imul(mark, 31) + s.tick + e.e.length * 7) | 0; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      }
      mark = (Math.imul(mark, 31) + s.rng.s) | 0; const said = (a: Pl, b: Pl, from: number, to: number) => W.words.filter((w) => same(w.e, a, b) && w.tick >= from && w.tick <= to);
      for (const b of W.boots) if (b.near) { t.boots++; if (b.told.length > 1) t.twice++; if (!b.told.length) t.mute++; } else if (b.told.length > 1) t.twice++;
      for (const c of W.shoulders) { t.shoulders++; const own = said(c.p, c.on, c.tick, c.tick).filter((w) => w.of === 'omuz' && w.e.p === c.p).length, more = said(c.p, c.on, c.from, c.till).filter((w) => w.of === 'itiş' || !w.of); if (own !== 1) t.lone++; if (more.length) { t.echo++; list.push(`${name} maç ${i} adım ${c.tick}: ${c.p.id} ${c.on.id} omzu yankılandı: ${more.map((w) => `${w.tick - c.tick} ${w.e.e}`)}`); } }
      for (const p of W.pushes) { t.pushes++; const w = said(p.a, p.b, p.tick - 19, p.tick + 23); if (!w.length) { t.lost++; list.push(`${name} maç ${i} adım ${p.tick}: ${p.how}: duyulmadı, sonraki söz ${W.words.filter((x) => same(x.e, p.a, p.b) && x.tick > p.tick).map((x) => `+${x.tick - p.tick} ${x.e.e}`)[0] ?? 'yok'}, maçın sonu +${s.tick - p.tick}`); } else if (!w.some((x) => x.tick <= p.tick)) { t.held++; t.late = Math.max(t.late, w[0].tick - p.tick); } if (p.air) { t.air++; if (w.filter((x) => x.e.e === 'clash' && x.tick >= p.tick && x.tick < p.tick + 8).length > 1) { t.pair++; list.push(`${name} maç ${i} adım ${p.tick}: ${p.a.id} ile ${p.b.id} havada bir kez çarpıştı, iki kez duyuldu`); } } }
      for (const d of W.duels) { t.duels++; if (d.whistle) t.whistle++; else if (!d.plays) { t.void++; list.push(`${name} maç ${i} adım ${d.tick}: ${d.p.id} ${d.on.id} üstünde kazandı, topu oynayamadı`); } }
      for (const h of W.hands) { t.hands++; const k = h.gk.team; t.all[k]++; if (h.first === 'gk') { t.gk[k]++; if (h.clash) t.robbed++; } }
    }
    const per = (x: number) => (x / MATCHES).toFixed(2); trace.push(`${mark}`); console.log(`  ${name.padEnd(12)} ayak ${per(t.boots)}, omuz ${per(t.shoulders)}, itiş ve çarpışma ${per(t.pushes)}, hava düellosu ${per(t.duels)} (düdük ${per(t.whistle)}), eldivenle aynı adımda ${t.hands} (kaleci ${t.gk[0]}/${t.all[0]} ve ${t.gk[1]}/${t.all[1]})`);
    if (name !== '2 KİŞİ yine') for (const k of Object.keys(t) as (keyof typeof t)[]) if (k === 'late') T.late = Math.max(T.late, t.late); else if (typeof t[k] === 'number') (T as any)[k] += t[k]; else for (const j of [0, 1]) (T[k] as number[])[j] += (t[k] as number[])[j];
  }
  for (const l of list.slice(0, 12)) console.log(`       ${l}`);
  check('ayak bir kez değer, bir kez söylenir', T.boots > MATCHES * 20 && !T.twice && !T.mute, `${T.boots} ayak, iki kez ${T.twice}, sessiz ${T.mute}`); check('aynı iki adam için aynı adımda iki bildirim yok', !T.same, `${T.same}`); check('kolda tek vuruş', !T.beats, `${T.beats}`);
  check('omuz bir kez duyulur, ardından gelen itiş onun parçasıdır', T.shoulders > MATCHES * 3 && !T.lone && !T.echo,`${T.shoulders} omuz, sessiz ${T.lone}, yankı ${T.echo}`); check('gerçek itiş ve çarpışma sessiz kalmaz', T.pushes > MATCHES && !T.lost, `${T.pushes} temas, duyulmayan ${T.lost}, sonra duyulan ${T.held} (en geç ${T.late} adım)`); check('havadaki tek çarpışma tek kez duyulur', T.air > MATCHES * 0.5 && !T.pair, `${T.air} çarpışma, iki kez ${T.pair}`);
  check('havadaki topu kazanan onu oynar', T.duels > MATCHES * 5 && !T.void, `${T.duels} düello, düdük ${T.whistle}, boşa ${T.void}`); check('topu eldiven aldıysa kimse kimseyi ekarte etmemiştir', !T.robbed, `${T.robbed}/${T.gk[0] + T.gk[1]}`); check('aynı maç iki kez aynı', trace[0] === trace[5], trace[0] === trace[5] ? 'aynı' : trace.join(' '));
}
console.log(bad ? `\n${bad} HATA, ${((Date.now() - started) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
