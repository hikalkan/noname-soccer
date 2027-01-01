// node tools/skillmove.ts - one against one with the real keys: every press goes through the Seat and the key map of the game, nothing calls a trick by itself
// 1. which trick it is depends on where the two of them are and how they move   2. it pays off against a man on his way in, not against one who waits, and the ball goes through nobody
// 3. shot button and trick button = a sham: no strike, whatever the moment, the ball stays his as long as the move lasts, and after that only a fair challenge takes it   4. a key still held after the ball is gone brings no foul, and in defence Q changes the man
// 5. pressing Q all the time is no better than choosing the moment   6. two people, both directions, the same twice
// With --experimental-transform-types also 7: boots and legs on the real skeletons
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Seat } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { bite } from '../src/game/feint.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, type Ev, type Pl, type PState, type Trick } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, pc = (n: number, of: number) => `%${Math.round((100 * n) / Math.max(1, of))}`;
/** measured here on purpose, not imported from the game. Metres: from the middle of a man to a ball that is in him, 12 m/s in one step seen from the man, and seen from the pitch */
const LIMIT = { body: 0.24, foot: 0.2, world: 0.42, more: 0.03, y: 0.16, heel: 0.38 };
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
/** nothing of the kind may have happened: whatever has is an error of its own */
const none = (name: string, found: string[], info: string) => { if (!found.length) check(name, true, info); for (const x of found) check(name, false, x); };
const list = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');

type Pad = Gamepad; const pad = (): Pad => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }) as unknown as Pad;
/** a match with people at the keyboard or a pad; `turn` = everybody attacks the other way, and his keys are the other ones too */
class Play {
  s: Sim; seats: Seat[]; held: Set<string>[]; edge: Set<string>[]; pads: (Pad | undefined)[]; ev: Ev[] = []; all: Ev[] = []; turn: number; private X = { x: 0, y: 0, z: 0 }; steps: string[] = []; through: string[] = [];
  constructor(seed: number, o: { seats?: readonly (0 | 1)[]; pads?: boolean[]; difficulty?: number; turn?: boolean } = {}) {
    const seats = o.seats ?? [0]; this.turn = o.turn ? -1 : 1; this.s = new Sim({ half: 6000, difficulty: o.difficulty ?? 0.76, seed, human: true, seats }, [0.8, 0.8]); this.seats = seats.map((_, i) => { const q = new Seat(); q.kb = !o.pads?.[i]; if (!q.kb) q.device = 'pad'; return q; }); this.held = seats.map(() => new Set()); this.edge = seats.map(() => new Set()); this.pads = seats.map((_, i) => (o.pads?.[i] ? pad() : undefined));
    const s = this.s; s.dir = o.turn ? [-1, 1] : [1, -1]; s.set = null; s.setPhase('play'); s.now = 10; for (const p of s.ps) { s.resetTo(p); p.off = !!p.idx; p.x = s.dir[p.team] * -49; p.z = 0; }
  }
  /** (x, z) and (vx, vz) as if the first side attacked to the right */
  put(p: Pl, x: number, z: number, vx = 0, vz = 0, face?: number) { const k = this.turn; this.s.resetTo(p); Object.assign(p, { off: false, x: x * k, z: z * k, vx: vx * k, vz: vz * k }); p.face = face === undefined ? Math.atan2(p.vx || this.s.dir[p.team], p.vz) : k > 0 ? face : face + Math.PI; p.juke = -2; p.trickCd = 0; return p; }
  give(p: Pl, gap = 0.55, seat = 0) { const s = this.s, k = this.turn, f = p.face; s.ball.owner = null; s.putBall(p.x + Math.sin(f) * gap, p.z + Math.cos(f) * gap); s.ball.vx = p.vx; s.ball.vz = p.vz; s.people.all[seat].man = p; s.gain(p); s.sinceKick = 1; p.ownT = 1; void k; }
  press(code: string, n = 0) { this.held[n].add(code); this.edge[n].add(code); } let(code: string, n = 0) { this.held[n].delete(code); }
  button(i: number, on: boolean, n = 0) { const b = this.pads[n]!.buttons[i] as { pressed: boolean; value: number }; b.pressed = on; b.value = +on; }
  /** the arrows, seen by somebody who attacks to the right: 'r', 'ur', '' ... */
  arrows(w: string, n = 0) { const flip: Record<string, string> = { u: 'd', d: 'u', l: 'r', r: 'l' }, names: Record<string, string> = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' }; for (const k of 'udlr') this.let(names[k], n); for (const c of w) this.press(names[this.turn > 0 ? c : flip[c]], n); if (this.pads[n]) { [12, 13, 14, 15].forEach((i, j) => this.button(i, w.includes('udlr'[j]), n)); } }
  step() {
    const s = this.s, b = s.ball, o = b.owner, X = this.X; X.x = b.x; X.y = b.y; X.z = b.z; const ox = o?.x ?? 0, oz = o?.z ?? 0, pace = o ? hyp(b.vx - o.vx, b.vz - o.vz) * DT : 0, flick = o?.state === 'trick' && o.trick === 'flick';
    this.seats.forEach((q, i) => { q.read(DT, this.held[i], this.edge[i], this.pads[i], null); this.edge[i].clear(); }); s.step(DT, this.seats.map((q) => q.I)); for (const q of this.seats) for (const k of BTNS) q.I[k].pressed = q.I[k].released = false;
    this.ev = s.events.splice(0); this.all.push(...this.ev); if (o && b.owner === o && !s.inHands(o)) {
      const D = hyp(b.x - X.x, b.z - X.z), R = hyp(b.x - X.x - o.x + ox, b.z - X.z - o.z + oz), Y = Math.abs(b.y - X.y); if (D > LIMIT.world || (R > LIMIT.foot && R > pace + LIMIT.more) || Y > (flick ? LIMIT.heel : LIMIT.y)) this.steps.push(`${o.state}/${o.trick}@${o.t.toFixed(2)} ${D.toFixed(2)}/${R.toFixed(2)}/${Y.toFixed(2)}`);
      if (o.state === 'trick' && b.y < 1.2) for (const q of s.ps) if (q.team !== o.team && !q.off && !(o.trick === 'nutmeg' && q === o.ploy?.on) && hyp(b.x - q.x, b.z - q.z) < LIMIT.body) this.through.push(`${o.trick}@${o.t.toFixed(2)} ${hyp(b.x - q.x, b.z - q.z).toFixed(2)} ${q.state}`);
    }
  }
  run(sec: number, f?: () => boolean | void) { for (let i = Math.round(sec * 60); i > 0; i--) { this.step(); if (f?.()) return; } }
  get tricks() { return this.all.flatMap((e) => (e.e === 'trick' ? [e.kind] : [])); } count(k: Ev['e']) { return this.all.filter((e) => e.e === k).length; }
}
/** he runs at a man: (al, la) = where that one stands, (vx, vz) = how he moves; all of it from the first side's own view */
function duel(seed: number, al: number, la: number, vx: number, vz: number, o: { v?: number; turn?: boolean; heat?: number; gap?: number; state?: 'charge'; difficulty?: number; keys?: string } = {}) {
  const g = new Play(seed, o), s = g.s, p = g.put(s.ps[9], -5, 0, o.v ?? 7.5, 0), q = g.put(s.ps[11 + 3], -5 + al, -la, vx, vz, -Math.PI / 2); g.give(p, o.gap ?? 0.6); s.heat[0] = o.heat ?? 0; g.arrows(o.keys ?? 'r'); g.press('KeyE'); if (o.state) { s.setState(q, 'charge', 'poke'); q.prey = p; } return { g, s, p, q };
}
const forward = (g: Play, x: number) => x * g.turn;

/** metres from the middle of a man to a ball he can still get at, with a stretched leg or a keeper's arms. And what somebody is at who goes in for it */
const REACH = 1.2, GOES: readonly PState[] = ['charge', 'slide', 'dive'];
/** one time the ball has left the man with the sham: how many steps after the Q and after the end of the move, whether the move was still on, who has won it, what speaks against a fair challenge (nothing = it was one), and after how many steps he had it back, 0 = never */
interface Loss { at: number; ago: number; within: boolean; by: Pl | null; doubts: string[]; back: number }
/** Its `step` replaces that of the match from the Q on and looks at every step by itself, so a ball he gets back counts as well. A challenge is fair when the game names the man who has won it, he has touched the ball and had it
 *  within his reach, and he only went in when the move and its shield were both over */
function watch(g: Play, p: Pl) {
  const s = g.s, losses: Loss[] = [], fresh = new Set<Pl>() /* they have gone in since then */; let t = 0, end = 0; return { losses, step() {
    const had = s.ball.owner === p, over = p.state !== 'trick' && g.tricks.includes('sham'), shield = p.juke, foes = s.ps.filter((q) => q.team !== p.team && !q.off).map((q) => ({ q, went: GOES.includes(q.state), d: hyp(q.x - s.ball.x, q.z - s.ball.z) })).sort((a, b) => a.d - b.d); if (over) end ||= t; g.step(); t++;
    for (const { q, went } of foes) if (!GOES.includes(q.state)) fresh.delete(q); else if (!went && over && shield <= 0) fresh.add(q);
    const b = s.ball, last = losses.at(-1); if (b.owner === p && last && !last.back) last.back = t - last.at; if (!had || b.owner === p) return;
    const by = g.ev.flatMap((e) => (e.e === 'steal' ? [e.p] : e.e === 'save' ? [e.gk] : [])).find((q) => q.team !== p.team) ?? null, far = foes.find((f) => f.q === by)?.d ?? 0, doubts: string[] = [];
    if (!by) doubts.push(`müdahale yok, ${b.last && b.last !== p ? `top rakibe çarptı (${b.last.state}/${b.last.clip})` : 'topa kimse değmedi'}, en yakın rakip ${foes[0].d.toFixed(2)} m`); else { if (b.last !== by) doubts.push('alan adam topa değmedi'); if (far > REACH) doubts.push(`${far.toFixed(2)} m uzaktan`); if (!fresh.has(by)) doubts.push('hamlesi hareket ya da kalkan bitmeden başladı'); }
    if (shield > 0) doubts.push(`kalkanın bitmesine ${shield.toFixed(2)} sn vardı`); if (s.phase !== 'play') doubts.push('oyun durdu'); losses.push({ at: t, ago: over ? t - end : 0, within: !over, by, doubts, back: 0 });
  } };
}

// ------------------------------------------------------------------
head('1. DURUMA GÖRE ÇALIM  (deparda öne basılı, Q)');
{
  const kinds: Record<string, number> = {}, still: Record<string, number> = {}, back: Record<string, number> = {}, R = new Rng(3); let n = 0, nut = 0; const seen = (r: ReturnType<typeof duel>, into: Record<string, number>) => { r.g.press('KeyQ'); r.g.step(); const k = r.g.tricks[0] ?? 'yok'; into[k] = (into[k] ?? 0) + 1; kinds[k] = (kinds[k] ?? 0) + 1; n++; if (k === 'nutmeg') nut++; };
  for (let i = 0; i < 700; i++) { const a = R.next() * Math.PI * 2, v = R.range(0, 6.5); seen(duel(100 + i, R.range(1.2, 4.2), R.range(-0.9, 0.9), Math.cos(a) * v, Math.sin(a) * v), {}); }
  const wide = { ...kinds }; for (let i = 0; i < 200; i++) { seen(duel(900 + i, R.range(1.6, 3.8), R.range(-0.4, 0.4), 0, 0), still); seen(duel(1200 + i, R.range(1.4, 2.6), R.range(-0.4, 0.4), 5.5, 0), back); }
  console.log(`  rastgele: ${list(wide)}\n  duran adam: ${list(still)}\n  geri giden adam: ${list(back)}`);
  const coming: Record<string, number> = {}; for (let i = 0; i < 200; i++) seen(duel(1900 + i, R.range(1.6, 4), R.range(-0.7, 0.7), -R.range(2, 5), R.range(-1, 1)), coming); console.log(`  üstüne gelen adam: ${list(coming)}`);
  check('açık alanda gökkuşağı yok', !kinds.flick, kinds.flick ?? 0); check('gelen adama hep aynı numara değil: vücut çalımı ve yanından atma', (coming.feint ?? 0) > 50 && (coming.push ?? 0) > 50, list(coming)); check('bacak arası ender', nut < 0.06 * n, pc(nut, n));
  // the rainbow wants both sides shut and a man who stands still
  let shut = 0, open = 0; for (let i = 0; i < 40; i++) for (const both of [true, false]) { const r = duel(1500 + i, 2.3 + (i % 5) * 0.2, 0, 0, 0); r.g.put(r.s.ps[11 + 4], r.q.x - 0.1, r.q.z + 1.3); if (both) r.g.put(r.s.ps[11 + 2], r.q.x - 0.1, r.q.z - 1.3); r.g.press('KeyQ'); r.g.step(); if (r.g.tricks[0] === 'flick') { if (both) shut++; else open++; } }
  check('gökkuşağı yalnız iki yan da kapalıyken', shut > 30 && !open, `üç adamın önünde ${shut}/40, bir yan açıkken ${open}/40`);
  let legs = 0; for (let i = 0; i < 40; i++) { const r = duel(1700 + i, 1.9 + (i % 4) * 0.1, 0.02 * (i % 5), -2, 0, { v: 6 }); r.g.press('KeyQ'); r.g.step(); if (r.g.tricks[0] === 'nutmeg') legs++; } let side = 0; for (let i = 0; i < 40; i++) { const r = duel(1700 + i, 1.9 + (i % 4) * 0.1, 0.45, -2, 0, { v: 6 }); r.g.press('KeyQ'); r.g.step(); if (r.g.tricks[0] === 'nutmeg') side++; }
  check('bacak arası tam karşısına ağır ağır gelen adama olur, yana kaymışsa olmaz', legs >= 20 && !side, `${legs}/40, ${side}/40`);
  const by: Record<string, string> = {}; for (const [name, keys] of [['geri', 'l'], ['yan', 'u'], ['çapraz', 'ur']] as const) { const r = duel(42, 2, 0, -3, 0, { v: 5, keys }); r.g.press('KeyQ'); r.g.step(); by[name] = r.g.tricks[0]; } check('geri = taban çekişi, yana = üstünden geçip dönüş', by.geri === 'drag' && by.yan === 'step' && by.çapraz === 'step', JSON.stringify(by));
  const lone = new Play(5), me = lone.put(lone.s.ps[9], 0, 0, 7, 0); lone.give(me); lone.arrows('r'); lone.press('KeyQ'); lone.step(); check('önünde kimse yoksa rulet', lone.tricks[0] === 'spin', lone.tricks[0]);
}

// ------------------------------------------------------------------
head('2. SONUÇ  (rakip oyunun kendi bilgisayarı; 1.2 sn sonra top kimde, adam geride mi)');
{
  interface Sum { n: number; past: number; lost: number; loose: number } const rows: Record<string, Sum> = {}, steps: string[] = [], through: string[] = [], tally: Record<string, Sum> = {}; let ends = 0, longest = 0, far = 0;
  const go = (name: string, make: (i: number, R: Rng) => ReturnType<typeof duel>, n = 160) => {
    const S = (rows[name] = { n: 0, past: 0, lost: 0, loose: 0 }), R = new Rng(11); for (let i = 0; i < n; i++) {
      const { g, s, p, q } = make(i, R); g.press('KeyQ'); g.step(); g.let('KeyQ'); const k = g.tricks[0]; if (!k) continue; let end = p.state !== 'trick'; g.run(1.2, () => { if (!end && p.state !== 'trick') { end = true; if (s.ball.owner === p) { const d = hyp(s.ball.x - p.x, s.ball.z - p.z); ends++; if (d > 1.25) far++; longest = Math.max(longest, d); } } });
      const o = s.ball.owner, past = o === p && forward(g, p.x - q.x) > 0.2; for (const T of [S, (tally[k] ??= { n: 0, past: 0, lost: 0, loose: 0 })]) { T.n++; if (past) T.past++; else if (o && o.team === 1) T.lost++; else if (!o) T.loose++; } steps.push(...g.steps.map((x) => `${name}#${i} ${x}`)); through.push(...g.through.map((x) => `${name}#${i} ${x}`));
    }
  };
  go('üstüne gelen', (i, R) => duel(2000 + i, R.range(2.4, 3.8), R.range(-0.7, 0.7), -R.range(2.5, 5), R.range(-1, 1))); go('hamle yapan', (i, R) => duel(2300 + i, R.range(1.5, 2.6), R.range(-0.5, 0.5), -R.range(3, 5.4), 0, { state: 'charge' })); go('duran', (i, R) => duel(2600 + i, R.range(1.8, 3.4), R.range(-0.6, 0.6), 0, 0)); go('geri çekilen', (i, R) => duel(2900 + i, R.range(1.3, 2.2), R.range(-0.5, 0.5), R.range(3.5, 5.5), 0)); go('üstüne gelen, çalımı ezberlemiş', (i, R) => duel(2000 + i, R.range(2.4, 3.8), R.range(-0.7, 0.7), -R.range(2.5, 5), R.range(-1, 1), { heat: 1.5 }));
  for (const T of [rows, tally]) { console.log(''); for (const [k, r] of Object.entries(T)) console.log(`  ${k.padEnd(34)} ${String(r.n).padStart(4)}  geçti ${pc(r.past, r.n).padStart(5)}  kaptırdı ${pc(r.lost, r.n).padStart(5)}  boşta ${pc(r.loose, r.n).padStart(5)}`); }
  const w = (k: string) => rows[k].past / Math.max(1, rows[k].n), lost = (k: string) => rows[k].lost / Math.max(1, rows[k].n); check('üstüne gelen ya da hamle yapan adam geçilir', w('üstüne gelen') > 0.6 && w('hamle yapan') > 0.6, `${w('üstüne gelen').toFixed(2)}, ${w('hamle yapan').toFixed(2)}`);
  check('bekleyen, geri çekilen adam kolay geçilmez', w('geri çekilen') < w('üstüne gelen') - 0.25, `${w('geri çekilen').toFixed(2)}`); check('aynı numara ezberlenince daha az tutar', w('üstüne gelen, çalımı ezberlemiş') < w('üstüne gelen') - 0.1, w('üstüne gelen, çalımı ezberlemiş').toFixed(2)); check('yanlış anda çalım top kaybettirir', lost('geri çekilen') + lost('üstüne gelen, çalımı ezberlemiş') > 0.1, `${lost('geri çekilen').toFixed(2)}, ${lost('üstüne gelen, çalımı ezberlemiş').toFixed(2)}`);
  check('top hiçbir rakibin içinden geçmez', !through.length, through.slice(0, 5).join(' | ') || 'bacak arası dışında gövdeye 24 cm\'den yakın olmadı'); check('top sıçramaz', !steps.length, steps.slice(0, 5).join(' | ')); check('çalım ayağının önünde biter, pek azında topun peşinden koşar', ends > 200 && far < 0.02 * ends && longest < 2.6, `${ends} bitiş, ${far} kez 1.25 m üstü, en uzak ${longest.toFixed(2)} m`);
  // somebody beside him who has nothing to do with it
  let hurt = 0; for (let i = 0; i < 60; i++) { const r = duel(3300 + i, 2.8, 0, -3, 0), z = r.g.put(r.s.ps[11 + 4], -5 - 0.3, i % 2 ? 1.7 : -1.7, 6.5, 0); z.think = 9; r.g.press('KeyQ'); r.g.step(); if (z.daze > 0 || z.state === 'down' || z.cool > 0) hurt++; } check('yalnız yakında koşan adam bedavadan sersemlemez', !hurt, `${hurt}/60`);
}

// ------------------------------------------------------------------
head('3. SAHTE ŞUT  (gerçek D ve Q tuşları)');
{
  interface Case { name: string; d: number; q: number; up: number } const cases: Case[] = [{ name: 'D basılı, Q', d: 0, q: 14, up: 60 }, { name: 'D uzun basılı, Q', d: 0, q: 40, up: 90 }, { name: 'aynı adımda D ve Q', d: 5, q: 5, up: 40 }, { name: 'D bırakılırken Q', d: 0, q: 18, up: 18 }, ...[1, 2, 4, 6, 8, 10].map((n) => ({ name: `D bırakıldıktan ${n} adım sonra Q`, d: 0, q: 16 + n, up: 16 })), { name: 'D basılı, Q, D hemen bırakılır', d: 0, q: 14, up: 15 }];
  let wrong: string[] = [], late = 0, kicks = 0, sold = 0, runs = 0, lost = 0, leaps: string[] = [], after = 0, afters = 0, slow = 9;
  const within: string[] = [], odd: string[] = [], fair: Loss[] = [], sec = (steps: number) => `${(steps * DT).toFixed(2)} sn`;
  let robbed = 0; for (const pads of [false, true]) for (const x of [32, 22, 6]) for (const c of cases) for (let i = 0; i < 6; i++) {
    const g = new Play(4000 + i, { pads: [pads] }), s = g.s, p = g.put(s.ps[9], x, i % 2 ? 6 : -5, 6, 0); if (i % 3) g.put(s.ps[11 + 3], x + 3.2, i % 2 ? 5.6 : -4.6, 0, 0); g.give(p); const D = (on: boolean) => (pads ? g.button(2, on) : on ? g.press('KeyD') : g.let('KeyD')), Q = (on: boolean) => (pads ? g.button(4, on) : on ? g.press('KeyQ') : g.let('KeyQ')); g.arrows(i % 2 ? 'r' : ''); let gone = false, v = 9;
    const kicked = () => g.all.filter((e) => e.e === 'kick' && e.p === p).length, W = watch(g, p); let stolen = false; for (let t = 0; t < Math.max(c.up, c.q) + 48; t++) { if (t === c.d) D(true); if (t === c.up) D(false); if (t === c.q) { Q(true); if (kicked()) gone = true; else if (s.ball.owner !== p) stolen = true; } if (t === c.q + 3) Q(false); if (t < c.q || stolen) g.step(); else W.step(); if (t > c.q && t < c.q + 30) v = Math.min(v, hyp(p.vx, p.vz)); }
    if (stolen) { robbed++; continue; } runs++; if (gone) { late++; continue; } const k = kicked(); if (k) { kicks += k; wrong.push(`${c.name} x${x}#${i}`); } if (!g.tricks.includes('sham')) wrong.push(`${c.name} x${x}#${i} yok: ${g.tricks}`); if (s.ball.owner !== p) lost++; if (g.count('beat')) sold++; slow = Math.min(slow, v); leaps.push(...g.steps, ...g.through); if (s.charging || s.people.all[0].buf) wrong.push(`${c.name} şut kuyrukta`);
    for (const l of W.losses) { const say = `${pads ? 'kol' : 'klavye'}, ${c.name}, x${x}#${i}, Q'dan ${sec(l.at)} sonra: ${[...l.doubts, l.back ? `${sec(l.back)} sonra top yine onda` : 'geri alamadı'].join(', ')}`; if (l.within) within.push(say); else if (l.doubts.length) odd.push(say); else fair.push(l); }
    if (s.ball.owner === p && s.phase === 'play' && x === 22 && i % 3 === 0) { afters++; g.all.length = 0; g.arrows(''); g.run(0.2); D(true); g.run(0.35); D(false); g.run(1.0); if (g.all.some((e) => e.e === 'kick' && e.p === p)) after++; }
  }
  check('Q şutu her anda iptal eder, tek vuruş çıkmaz', !wrong.length && !kicks, `${runs} deneme, ${robbed} kez top Q'dan önce kapılmıştı, en ağır anında ${slow.toFixed(1)} m/s${wrong.length ? '; ' + [...new Set(wrong)].slice(0, 6).join(' | ') : ''}`); check('ayak topa varmadan her Q yetişir', late === 0, late);
  const keepers = fair.filter((l) => !l.by!.idx).length; console.log(`  izleme bittiğinde top ${lost}/${runs} denemede onda değil. Hareketten sonra ${fair.length} kurallı müdahale: ${fair.length - keepers} savunmacı, ${keepers} kaleci, ${fair.filter((l) => l.back).length} kez topu geri aldı${fair.length ? `; en erkeni hareket bittikten ${sec(Math.min(...fair.map((l) => l.ago)))} sonra` : ''}`);
  none('hareket sürerken top hiçbir adımda ondan ayrılmaz', within, `${runs} deneme`); none('hareketten sonra topu yalnız kalkan bittikten sonra başlayan bir müdahale alır', odd, `${fair.length} müdahale`); check('önündeki adam bazen yer, her zaman değil', sold > 0.1 * runs && sold < 0.6 * runs, pc(sold, runs)); check('ardından gerçek şut çıkar', after > 0.9 * afters, `${after}/${afters}`); check('top sıçramaz, kimsenin içinden geçmez', !leaps.length, leaps.slice(0, 4).join(' | '));
  // while the ball is still on its way to him: the early shot is off
  let early = 0; for (let i = 0; i < 20; i++) { const g = new Play(4400 + i), s = g.s, p = g.put(s.ps[9], 28, 0, 3, 0); s.people.all[0].man = p; s.putBall(18, 0); Object.assign(s.ball, { vx: 15, lastTeam: 0, target: p }); s.sinceKick = 0; g.press('KeyD'); g.run(0.15); g.let('KeyD'); g.run(0.05); g.press('KeyQ'); g.run(1.6); if (g.count('kick')) early++; } check('top yoldayken basılan şut da Q ile iptal olur', !early, `${early}/20`);
  // the arrows of that moment decide where he takes it
  let to = 0; for (let i = 0; i < 20; i++) for (const w of ['u', 'd', 'l']) { const g = new Play(4500 + i), s = g.s, p = g.put(s.ps[9], 34, 0, 5, 0); g.give(p); g.arrows('r'); g.press('KeyD'); g.run(0.2); g.press('KeyQ'); g.step(); g.arrows(w); const x = p.x, z = p.z; g.run(0.7); if (w === 'u' ? p.z < z - 1 : w === 'd' ? p.z > z + 1 : p.x < x + 1.6) to++; } check('sahte şuttan oklara çıkar', to >= 57, `${to}/60`);
}

// ------------------------------------------------------------------
head('4. TOP GİTTİKTEN SONRA  (basılı kalan ya da geç basılan tuş)');
{
  let dive = 0, foul = 0, again = 0, n = 0, moved = 0; const went = (g: Play, p: Pl, sec: number) => { let x = false; g.run(sec, () => { if (p.state === 'charge' || p.state === 'slide') x = true; }); return x; };
  for (const code of ['KeyD', 'KeyA']) for (const when of [-20, -4, 0, 3, 8]) for (let i = 0; i < 10; i++) {
    const g = new Play(5000 + i), s = g.s, p = g.put(s.ps[9], 20, 3, 6, 0), q = g.put(s.ps[11 + 3], 21, 3, -2, 0); g.put(s.ps[5], 0, 0); g.give(p); g.arrows('r'); let hit = false; for (let t = -24; t < 60; t++) { if (t === when) g.press(code); if (t === 0) { s.gain(q, true); p.cool = 0; } if (t < 0) { q.vx = q.vz = 0; q.x = p.x + 1.2 * g.turn; q.daze = 1; q.cool = 1; } g.step(); if (t >= 0 && p.team === 0 && (p.state === 'charge' || p.state === 'slide')) hit = true; } n++; if (hit) dive++; foul += g.count('foul');
    g.let(code); g.step(); g.put(p, 10, 0, 4, 0); g.put(q, 11.3, 0, 0, 0); s.ball.owner = null; s.putBall(10.9, 0); s.gain(q, true); s.people.all[0].man = p; g.run(0.3, () => { p.x = q.x - 1.4; p.z = q.z; }); p.state = 'move'; p.cool = 0; g.press(code); if (went(g, p, 0.2)) again++;
  }
  check('basılı ya da geç D/A ile hamle ve faul yok', !dive && !foul, `${dive}/${n} hamle, ${foul} faul`); check('bırakıp yeniden basınca müdahale çalışır', again > 0.9 * n, `${again}/${n}`);
  for (let i = 0; i < 20; i++) { const g = new Play(5400 + i), s = g.s, a = g.put(s.ps[5], 0, 0, 2, 0); g.put(s.ps[6], 6, 4, 0, 0); g.put(s.ps[7], 9, -5, 0, 0); const q = g.put(s.ps[11 + 9], 8, 0, 0, 0); s.putBall(7.5, 0); s.gain(q, true); s.people.all[0].man = a; s.people.all[0].auto = false; g.run(0.5); const to = s.people.all[0].next; if (!to) { moved++; continue; } g.press('KeyQ'); g.step(); if (s.ctrl === to && !g.all.some((e) => e.e === 'trick' && e.p.team === 0)) moved++; } check('savunmada Q, düğmenin söz verdiği oyuncuya geçer', moved === 20, `${moved}/20`);
}

// ------------------------------------------------------------------
head('5. ANINI SEÇMEK  (arka arkaya hücum, iki savunmacı, 8 m ötesi)');
{
  const WAYS = { 'çalımsız': () => false, 'hep Q': () => true, 'anında Q': (s: Sim, p: Pl) => { const h = Math.atan2(s.dir[0], 0); return s.ps.some((q) => q.team === 1 && !q.off && q.idx && hyp(q.x - p.x, q.z - p.z) < 3.4 && Math.abs(q.z - p.z) < 1.3 && (q.x - p.x) * s.dir[0] > 0.9 && bite(s, p, q, h) >= 0.6); } } as Record<string, (s: Sim, p: Pl) => boolean>, res: Record<string, number> = {};
  for (const [name, now] of Object.entries(WAYS)) {
    let ok = 0, n = 0, q0 = 0; for (let m = 0; m < 40; m++) { const g = new Play(6000 + m), s = g.s; for (let a = 0; a < 5; a++) { const R = new Rng(m * 7 + a), p = g.put(s.ps[9], -5, 0, 6, 0), f = g.put(s.ps[11 + 3], 2.5 + R.range(0, 3), R.range(-1.5, 1.5)), c = g.put(s.ps[11 + 4], 7 + R.range(0, 2), R.range(-3, 3)); s.setPhase('play'); g.give(p); g.arrows('r'); g.press('KeyE'); let won = false; g.run(3.2, () => { g.let('KeyQ'); if (s.ball.owner && s.ball.owner !== p) return true; if (p.x > 9 && s.ball.owner === p) return (won = true); if (s.ball.owner === p && p.state === 'move' && p.trickCd <= 0 && now(s, p)) { g.press('KeyQ'); q0++; } }); n++; if (won) ok++; void f; void c; } } res[name] = ok / n; console.log(`  ${name.padEnd(10)} ${pc(ok, n)} geçti, atak başına ${(q0 / n).toFixed(1)} Q`);
  }
  check('anını seçen, sürekli basandan iyi', res['anında Q'] > res['hep Q'] + 0.05, `${res['anında Q'].toFixed(2)} / ${res['hep Q'].toFixed(2)}`); check('iyi çalım işe yarar', res['anında Q'] > res['çalımsız'] + 0.05, res['çalımsız'].toFixed(2));
}

// ------------------------------------------------------------------
head('6. İKİ KİŞİ, İKİ YÖN, AYNI SONUÇ');
{
  let same = 0, n = 0; const kinds: string[] = []; for (let i = 0; i < 60; i++) { const R = new Rng(i), a = R.range(1.6, 3.8), l = R.range(-0.7, 0.7), v = -R.range(0, 5), r = [false, true].map((turn) => { const r = duel(7000 + i, a, l, v, 0, { turn }); r.g.press('KeyQ'); r.g.step(); r.g.run(0.4); return `${r.g.tricks[0]} ${forward(r.g, r.p.x).toFixed(2)} ${forward(r.g, r.p.z).toFixed(2)}`; }); n++; if (r[0] === r[1]) same++; else kinds.push(r.join(' / ')); } check('sağa ve sola hücum aynı', same === n, `${same}/${n} ${kinds.slice(0, 3).join(' | ')}`);
  for (const seats of [[0, 1], [0, 0]] as const) { // the second person has a pad
    let trick = 0, sham = 0, kick = 0, held = 0; for (let i = 0; i < 20; i++) for (const shot of [false, true]) { const g = new Play(7200 + i, { seats, pads: [false, true] }), s = g.s, t = seats[1], me = g.put(s.ps[t * 11 + 9], t ? -28 : 28, 0, t ? -6 : 6, 0); g.put(s.ps[t ? 9 : 5], t ? 20 : 10, 9); g.put(s.ps[(1 - t) * 11 + 3], t ? -31 : 31, 0.3, t ? 2 : -2, 0); s.people.all[0].man = s.ps[t ? 9 : 5]; g.give(me, 0.55, 1); g.arrows(t ? 'l' : 'r', 1); if (shot) { g.button(2, true, 1); g.run(0.2); if (s.ball.owner !== me) continue; held++; } g.button(4, true, 1); g.step(); g.button(4, false, 1); g.run(0.1); g.button(2, false, 1); g.run(0.8); const k = g.tricks[0]; if (shot) { if (k === 'sham') sham++; kick += g.all.filter((e) => e.e === 'kick' && e.p === me).length; } else if (k && k !== 'sham') trick++; }
    check(`${seats[1] ? 'karşılıklı' : 'aynı takımda'}: ikinci kişi oyun koluyla çalım ve sahte şut atar`, trick === 20 && held > 15 && sham === held && !kick, `${trick}/20, ${sham}/${held}, ${kick} istenmeyen vuruş`);
  }
  // a whole match with everything pressed at random, twice
  const match = () => { const g = new Play(77, { seats: [0, 1], pads: [false, true] }), s = g.s, R = new Rng(4), keys = ['KeyD', 'KeyS', 'KeyW', 'KeyA', 'KeyQ', 'KeyE']; for (const p of s.ps) p.off = false; s.dir = [1, -1]; s.placeKickoff(0); s.setPhase('kickoff'); for (let i = 0; i < 60 * 60; i++) { if (i % 9 === 0) { g.arrows(R.pick(['r', 'ur', 'dr', 'u', 'd', 'l', ''])); g.arrows(R.pick(['l', 'ul', 'dl', 'u', 'd', 'r', '']), 1); } if (R.chance(0.08)) { const k = R.pick(keys); if (g.held[0].has(k)) g.let(k); else g.press(k); g.button(R.pick([0, 1, 2, 3, 4, 5]), R.chance(0.5), 1); } g.step(); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); } return { sum: [s.ball.x, s.ball.y, s.ball.z, s.rng.s, ...s.ps.flatMap((p) => [p.x, p.z])].join(), g }; }, a = match(), b = match(), seen: Record<string, number> = {}; for (const k of a.g.tricks) seen[k] = (seen[k] ?? 0) + 1;
  check('aynı tohum ve tuşlar aynı maçı verir', a.sum === b.sum, list(seen)); check('maçta da top sıçramaz, kimsenin içinden geçmez', !a.g.steps.length && !a.g.through.length, [...a.g.steps, ...a.g.through].slice(0, 4).join(' | '));
}

// ------------------------------------------------------------------
if (process.execArgv.includes('--experimental-transform-types')) {
  head('7. BEDEN  (gerçek iskeletler, deri ve tuval dışında)');
  const THREE = await import('three'), { AT, CHANNELS, unpack } = await import('../src/player/face.ts'), { Rig } = await import('../src/player/pose.ts'), G = globalThis as any, V3 = THREE.Vector3;
  const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
  G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
  const dice = new Rng(12); Math.random = () => dice.next();      // the picture gives everybody his own way of running: another one for each film, but the same ones every time
  G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
  registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
  const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), J = ['footL', 'footR', 'head', 'handL', 'handR', 'hips'];
  /** frame by frame: where his joints are, and how far the nearer boot is from the ball */
  const film = (g: Play, p: Pl, sec: number, act: (t: number) => void) => { const s = g.s, A: any = new Actors(s, TEAM, TEAM), out: { t: number; kind: Trick | ''; at: Record<string, number[]>; boot: number; q: number; ball: number; struck: boolean }[] = []; for (let i = 0; i < sec * 60; i++) { A.prev(); act(i); g.step(); A.update(DT, 1, CAM, i * DT, 900); const read = (m: Pl) => Object.fromEntries(J.map((n) => { const a = A.a[m.id], v = A.joint(a, a.view.rig.idx[n], new V3()); return [n, [v.x, v.y, v.z]]; })), at = read(p) as Record<string, number[]>, on = p.ploy?.on ?? s.ps.find((q) => q.clip.startsWith('stumble_wide')), w = on ? read(on) : null, d = (f: number[]) => hyp(f[0] - A.ball.x, f[1] - A.ball.y, f[2] - A.ball.z); out.push({ t: p.state === 'trick' ? p.t : -1, kind: p.state === 'trick' ? p.trick : '', at, boot: Math.min(d(at.footL), d(at.footR)), q: w ? hyp(w.footL[0] - w.footR[0], w.footL[2] - w.footR[2]) : 0, ball: hyp(A.ball.x - p.x, A.ball.z - p.z), struck: g.ev.some((e) => e.e === 'kick' && e.p === p) }); } return out; };
  const worst: Record<string, number> = {}, where: Record<string, string> = {}, boot: Record<string, number[]> = {}; let apart = 0, legs = 0, low = 0; const met = (k: string, L: ReturnType<typeof film>, from: number, to: number) => { const a = L.filter((x) => x.t >= from && x.t < to).map((x) => x.boot); if (a.length) (boot[k] ??= []).push(Math.min(...a)); }, look = (name: string, L: ReturnType<typeof film>) => { for (let i = 4; i < L.length; i++) for (const n of J) { const a = L[i - 1].at[n], b = L[i].at[n], v = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (v > (worst[name] ?? 0)) { worst[name] = v; const end = L.findLastIndex((x) => x.t >= 0); where[name] = L[i].t >= 0 ? `${n} ${L[i].t.toFixed(2)}. sn` : `${n} ${end >= 0 && i > end ? `bitişten ${i - end} kare sonra` : `${i}. kare`}`; } } for (const x of L) if (x.at.hips[1] < 0.55) low++; };
  for (let i = 0; i < 72; i++) {
    { const g = new Play(8300 + i), p = g.put(g.s.ps[9], 30, 0, 5.5, 0); g.give(p); g.arrows('r'); if (i % 2) g.press('KeyE'); const L = film(g, p, 1.2, (t) => { if (i % 2) { if (t === 30 && i % 4 === 1) g.arrows('ur'); return; } if (t === 4) g.press('KeyD'); if (t === 16) g.let('KeyD'); }), hit = L.find((x) => x.struck); look(i % 2 ? 'koşu' : 'gerçek şut', L); if (hit) (boot['gerçek şut'] ??= []).push(hit.boot); }
    { const r = duel(8000 + i, 3.4 + (i % 6) * 0.2, (i % 2 ? 1 : -1) * 0.4, -3.5, 0), L = film(r.g, r.p, 1.2, (t) => { if (t === 6) r.g.press('KeyQ'); }), k = r.g.tricks[0] ?? '-'; look(k, L); if (k === 'push' || k === 'nutmeg') met(k, L, 0.05, 0.14); }
    { const g = new Play(8400 + i), p = g.put(g.s.ps[9], 10, 0, 7, 0); g.give(p); g.arrows('r'); const L = film(g, p, 1.2, (t) => { if (t === 4) g.arrows(i % 2 ? 'u' : 'l'); if (t === 5) g.press('KeyQ'); }); look(g.tricks[0] ?? '-', L); }
    { const r = duel(8100 + i, 2 + (i % 4) * 0.1, 0, -2, 0, { v: 6 }), L = film(r.g, r.p, 1.2, (t) => { if (t === 0) r.g.press('KeyQ'); }); if (r.g.tricks[0] === 'nutmeg') { look('nutmeg', L); legs++; apart += Math.max(...L.filter((x) => x.t > 0.08 && x.t < 0.3).map((x) => x.q), 0); met('nutmeg', L, 0, 0.14); } }
    { const g = new Play(8200 + i), p = g.put(g.s.ps[9], 30, 0, 5.5, 0); g.give(p); g.arrows('r'); const L = film(g, p, 1.2, (t) => { if (t === 4) g.press('KeyD'); if (t === 16) g.let('KeyD'); if (t === 14 + (i % 8)) g.press('KeyQ'); }); look('sham', L); met('sham', L, 0.17, 0.26); }
  }
  const mean = (a: number[] = []) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); console.log(`  en hızlı eklem, bir karede m: ${Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(2)} (${where[k]})`).join(', ')}\n  ayak bileği ile top arası m: ${Object.entries(boot).map(([k, v]) => `${k} ${mean(v).toFixed(2)} (en çok ${Math.max(...v).toFixed(2)})`).join(', ')}`);
  check('topa dokunan ayak gerçekten topta', ['push', 'nutmeg', 'sham'].every((k) => boot[k]?.length && mean(boot[k]) < 0.32), Object.entries(boot).map(([k, v]) => `${k} ${v.length}`).join(', ')); check('bacak arasında rakibin bacakları açık', legs > 5 && apart / legs > 0.7, `${legs} kez, ortalama ${(apart / Math.max(1, legs)).toFixed(2)} m`); const known = Math.max(worst['gerçek şut'], worst.koşu); check('eklemler gerçek şuttan ve koşudan hızlı değil', Object.values(worst).every((v) => v < known * 1.15), `${known.toFixed(2)} m`); check('kimse yere çökmez', !low, low);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
