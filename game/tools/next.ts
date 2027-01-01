// node tools/next.ts [matches] - how steady the promise of the change button is: the man it gives against the plain rule "always the best one of this very step", in the same steps of the same matches.
// Somebody at the buttons needs a fifth of a second. So what counts is whether the man he has seen is still the one when his finger is down, how often two take turns, and that nobody pays for it: who is clearly better has to be there at once.
// Better = he is in the way of the attack sooner. That is worked out here once more (`Attack`), from the legs of the men and the way of the ball: neither intercept.ts nor the answer of the button is asked who the best one is
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 6) || 6); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), pc = (a: number, b: number) => `%${((a / (b || 1)) * 100).toFixed(1)}`;
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** in steps: until the mark is on the grass (SURE in render/pointers.ts), from the eye to the finger, and what counts as to and fro */
const MARK = 11, REACT = 12, FRO = 30;
/** m/s, what a second is worth in metres: SPRINT in control.ts */
const SPRINT = 7;
/** How much better somebody else may be than the promised man, in those metres: never more than MOST, that is a second. In front of the own goal, once the ball is past him or as long as nobody can have seen his mark (NEW steps) only HOT,
 *  and never more than HALF of what the better one needs himself: with the ball at his feet that is nothing worth a word (control.ts, KEEP) */
const MOST = 7, HOT = 3, GOAL = 25, NEW = 10, HALF = 0.5;
/** whoever he has just let go of with the button has to be better by COST metres for so many seconds: AGAIN in control.ts */
const COST = 4, AGAIN = 0.8;

/** Somebody at the buttons, as in selection.ts: the change button is not his */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, c: Control): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - Math.sign(gx) * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1, dg = Math.hypot(gx - p.x, p.z); I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30));
      else if (own) { if (dg < 23) press('shoot', R.int(14, 40)); else if (R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 30)); }
      else if (b.owner && b.owner.team !== c.team && l < 4 && R.chance(0.06)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40));
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) if (k !== 'change') hold(I, k, this.key === k); return I;
  }
}
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** a tap of one step */
const tap = (I: Input, on: boolean) => { const q = I.change; q.pressed = q.down = on; q.released = false; q.t = 0; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

/** The attack on the goal of one side as anybody sees it coming: a loose ball rolls to the first of the others, whoever has it runs on for 0.6 s and then at the goal, with 4.5 m/s at least. It is looked at every fifth of a second, 3.2 s ahead */
class Attack {
  private s: Sim; private gx: number; private spots: { x: number; z: number; high: boolean }[] = [];
  constructor(s: Sim, team: Side) {
    this.s = s; this.gx = -s.dir[team] * F.HX; const o = s.ball.owner, foe = o ?? s.inter[1 - team], at = o ? 0 : s.interT[1 - team], pace = Math.max(4.5, foe ? Math.hypot(foe.vx, foe.vz) : 0), [bx, , bz] = s.predAt(Math.round(at * 10));
    for (let i = 0; i <= 16; i++) {
      const t = i * 0.2; if (t < at) { const [x, y, z] = s.predAt(i * 2); this.spots.push({ x, z, high: y > 1.95 }); continue; }
      const straight = o ? Math.min(t, 0.6) : 0, from = o ? [o.x + o.vx * straight, o.z + o.vz * straight] : [bx, bz], [x, z] = this.goalward(...this.goalward(from[0], from[1], (t - at - straight) * pace), 0.8 /* he is stopped from in front */); this.spots.push({ x: Math.max(-F.HX, Math.min(F.HX, x)), z: Math.max(-F.HZ, Math.min(F.HZ, z)), high: false });
    }
  }
  /** so many metres nearer to the goal */
  private goalward(x: number, z: number, d: number): [number, number] { const l = Math.hypot(this.gx - x, z) || 1, k = Math.min(1, d / l); return [x + (this.gx - x) * k, z - z * k]; }
  /** When is he in its way? In metres of a sprint, the smaller the better. Of two who are there in time the one with the shorter way counts a little more, and whoever does not get there while it is looked at comes after all who do, by as much as he is late */
  use(p: Pl): number {
    let late = 0; for (const [i, w] of this.spots.entries()) {
      const need = this.s.eta(p, w.x, w.z, 0.75), more = need - i * 0.2; if (more <= 0 && !w.high) return ((i && (i - 1 + late / (late - more)) * 0.2) + need * 0.15) * SPRINT; late = Math.max(more, 0.01);
    }
    return (3.2 * 1.15 + late) * SPRINT;
  }
}
/** everybody on his feet whom nobody plays */
const men = (s: Sim, c: Control) => s.mates(c.team).filter((p) => p !== c.man && p !== c.mate?.man && p.idx > 0 && p.state === 'move');
/** the plain rule: the best one of them. `cost` = what somebody has to be better by */
const plain = (M: readonly Pl[], use: (p: Pl) => number, cost: (p: Pl) => number = () => 0) => { let q: Pl | null = null, best = Infinity; for (const p of M) { const u = use(p) + cost(p); if (u < best) { best = u; q = p; } } return { q, best }; };

/** One way to choose, watched step by step for one person */
class Trail {
  n = 0; hops = 0; fro = 0; ripe = 0; eyed = 0; same = 0; private now: Pl | null = null; private was: Pl | null = null; private age = 0; private seen: (Pl | null)[] = [];
  /** `q` = whom the button would give after this step, null = nobody; `man` = whom he plays: if the game has given him the very man he has seen, all is well */
  add(q: Pl | null, man: Pl) {
    if (q !== this.now) { if (q && this.now) { this.hops++; if (q === this.was && this.age < FRO) this.fro++; } this.was = this.now; this.now = q; this.age = 0; } else this.age++;
    const eye = this.seen.length < REACT ? null : this.seen.shift()!; this.seen.push(q && this.age >= MARK ? q : null); if (!q) return; this.n++; if (this.age >= MARK) this.ripe++; if (eye) { this.eyed++; if (eye === q || eye === man) this.same++; }
  }
}
const total = (L: Trail[], k: 'n' | 'hops' | 'fro' | 'ripe' | 'eyed' | 'same') => L.reduce((a, t) => a + t[k], 0);

/** What anybody can see of one person at the buttons: for how many steps his mark has been where it is, and whom he has let go of with the button */
class Watch {
  age = 0; private mark: Pl | null = null; private man: Pl; private before: Pl | null = null; private given = -9; private left: Pl | null = null; private at = -9;
  constructor(c: Control) { this.man = c.man; }
  /** after every step; `word` = whom the button had promised before it */
  add(s: Sim, c: Control, I: Input, word: Pl | null) {
    if (c.next === this.mark) this.age++; else { this.mark = c.next; this.age = 0; } if (I.shoot.pressed || I.pass.pressed || I.through.pressed || I.lob.pressed) this.at = -9;      // he wants the ball, whoever has it
    const old = this.man, moved = c.man !== old, b = s.ball, ours = b.owner?.team === c.team || b.target?.team === c.team; this.man = c.man;    if (!I.change.pressed) { if (moved && !ours) { this.before = old; this.given = s.now; } return; }      // the game has given him another man by itself, not the ball
    if (moved && (c.man === word || !ours /* nobody was promised yet, or the other person was quicker: he gets the next one */)) { this.left = old; this.at = s.now; }
    else if (!moved && !ours && s.now - this.given < 0.2) { this.left = this.before; this.at = s.now; }      // the game was a moment quicker than his finger
  }
  cost(s: Sim, p: Pl) { return p === this.left && s.now - this.at < AGAIN ? COST : 0; }
}

// ------------------------------------------------------------------
head('1. AYNI MAÇLARDA: HEP O ANIN EN İYİSİ (ESKİ) VE TUŞUN SÖZÜ (YENİ)');
for (const [name, seats] of Object.entries(SEATS)) {
  const old: Trail[] = [], neu: Trail[] = []; let most = 0, hot = 0, fresh = 0, half = 0, feet = 0, close = 0, moved = 0, presses = 0, came = 0, orphan = 0, tricks = 0, broken = 0;
  for (let g = 0; g < N; g++) {
    const seed = 2000 + g, s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, extra: seed % 4 === 1, style: STYLES[seed % 5], seats }, [0.8, 0.82]), C = s.people.all, R = new Rng(seed * 3 + 1), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1)), soon = seats.map((_, i) => 60 + i * 13), A = C.map(() => new Trail()), B = C.map(() => new Trail()), W = C.map((c) => new Watch(c)); s.setPhase('kickoff'); old.push(...A); neu.push(...B);
    for (let n = 0; n < 60 * 700 && s.phase !== 'full'; n++) {
      const word = C.map((c) => c.next), I = C.map((c, i) => { const J = hands[i].step(s, c), on = n >= soon[i]; if (on) soon[i] = n + R.int(14, 90); tap(J, on); return J; }); s.step(DT, I); const E = s.events.splice(0), b = s.ball, o = b.owner;
      C.forEach((c, i) => {
        W[i].add(s, c, I[i], word[i]);
        if (I[i].change.pressed && word[i] && s.phase === 'play') { // the ball may come to somebody on his feet in the very step of the press: then that man is played, and the press has not become anything else
          presses++; if (o?.team === c.team && o !== word[i] && o.state === 'move') { came++; if (!s.who(o)) orphan++; if (E.some((e) => e.e === 'trick' && e.p === o)) tricks++; }
          if (c.man !== word[i] && o?.team !== c.team && b.target?.team !== c.team && !C.some((d, j) => d !== c && word[j] === word[i] && I[j].change.pressed)) broken++;
        }
        const q = b.owner || b.lastTeam !== c.team ? c.next : null; if (!q) { A[i].add(null, c.man); B[i].add(null, c.man); return; }
        const way = new Attack(s, c.team), M = men(s, c), uses = new Map(M.map((p) => [p, way.use(p)])), use = (p: Pl) => uses.get(p) ?? Infinity, r = plain(M, use).q; A[i].add(r, c.man); B[i].add(q, c.man); if (q !== r) moved++;
        const u = plain(M, use, (p) => W[i].cost(s, p)).best, gap = use(q) - u; most = Math.max(most, gap); if (gap > 0) half = Math.max(half, gap / u); if (u < 1.6) { feet++; close = Math.max(close, gap); }
        if (Math.hypot(b.x + s.dir[c.team] * F.HX, b.z) < GOAL || (o && (q.x - b.x) * s.dir[c.team] > 1)) hot = Math.max(hot, gap); if (W[i].age <= NEW) fresh = Math.max(fresh, gap);
      }); usher(s);
    }
  }
  const line = (k: string, L: Trail[]) => console.log(`    ${k}  saniyede ${((total(L, 'hops') / total(L, 'n')) * 60).toFixed(2)} değişim, ${((total(L, 'fro') / total(L, 'n')) * 60).toFixed(2)} yarım saniyede gidip gelme; oturmuş işaret sürenin ${pc(total(L, 'ripe'), total(L, 'n'))} kadarında; gördükten 0,2 s sonra hâlâ o ${pc(total(L, 'same'), total(L, 'eyed'))}`);
  console.log(`  ${name}: ${N} maç, ${total(neu, 'n')} adım`); line('eski', old); line('yeni', neu);
  const per = (L: Trail[], k: 'fro' | 'hops' | 'ripe') => total(L, k) / total(L, 'n'), sure = (L: Trail[]) => total(L, 'same') / total(L, 'eyed');
  check(`${name}: gidip gelme en az üçte bir azalır, değişim azalır`, per(neu, 'fro') < per(old, 'fro') * 0.67 && per(neu, 'hops') < per(old, 'hops')); check(`${name}: görülen adam daha sık tutar, işaret daha uzun okunur`, sure(neu) > sure(old) && per(neu, 'ripe') > per(old, 'ripe'));
  check(`${name}: açık ara iyi olan aynı adımda gelir`, most <= MOST && hot <= HOT && fresh <= HOT && half <= HALF && close <= 0.8 && feet > 0, `en çok ${most.toFixed(2)}, kale önünde ya da top onu geçince ${hot.toFixed(2)}, işaret görünmeden ${fresh.toFixed(2)}, topun dibinde ${close.toFixed(2)} (${feet} adım), en iyinin yolunun en çok ${pc(half, 1)} kadarı; eski kuraldan ${pc(moved, total(neu, 'n'))} ayrılır`);
  check(`${name}: basıldığı adımda topu ayakta kazanan oynanır, basış çalıma dönmez`, orphan === 0 && tricks === 0 && came <= presses * 0.01, `${presses} basışta ${came} kez`); check(`${name}: basınca gelen hep işaretli adamdır`, broken === 0, `${presses} basışta ${broken} boş söz`);
}

// ------------------------------------------------------------------
head('2. ELLE KURULMUŞ ANLAR');
{
  /** a rival with the ball, `deep` metres from the middle towards our goal, who runs at it with `pace`, our man and everybody else behind him, out of it; `d` = how far from the ball these two stand, side by side in front of it */
  const scene = (deep: number, d: [number, number], pace = 0) => {
    const s = new Sim({ half: 60, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), c = s.me, dir = s.dir[0], x = -dir * deep, [p, q] = [s.ps[5], s.ps[6]]; s.phase = 'play'; s.set = null; for (const m of s.ps) if (m.team === 0) { m.x = x + dir * 30; m.z = 25 - m.idx * 0.5; } c.man = s.ps[9]; s.gain(s.ps[19]); Object.assign(s.ps[19], { x, z: 0, vx: -dir * pace, vz: 0 }); Object.assign(s.ball, { x, z: 0, vx: -dir * pace, vz: 0 });
    const at = (m: Pl, l: number, side: number) => { m.x = x - dir * l * 0.8; m.z = side * l * 0.6; }, wait = (n: number) => { for (let i = 0; i < n; i++) { s.now += DT; c.promise(); } return c.next; }, use = (m: Pl) => new Attack(s, 0).use(m); at(p, d[0], 1); at(q, d[1], -1); return { s, c, p, q, dir, at, wait, use };
  };
  { const { p, q, at, wait, c, use } = scene(0, [9, 9.4]); let hops = 0, turns = 0, ahead = false; wait(20); const first = c.next; for (let i = 0; i < 120; i++) { at(p, 9 + Math.sin(i * 0.7) * 0.4, 1); at(q, 9 - Math.sin(i * 0.7) * 0.4, -1); const was = c.next, now = use(q) < use(p); if (now !== ahead) turns++; ahead = now; if (wait(1) !== was) hops++; } check('iki denk adam titreşir, işaret yerinden oynamaz', first === p && hops === 0 && turns > 20, `en iyi ${turns} kez el değiştirir, işaret 2 saniyede ${hops} kez`); }

  /** The mark has been on p for `age` steps, who stands so many metres in `front` of the ball and to the `side` of it. Then somebody else turns up, every time anew and a little nearer to the ball: he has to get the mark in that very step as soon as he is better by `most`, and not before */
  const edge = (what: string, most: number, { deep = 0, age = 20, front = 9, side = 21 }) => {
    let wrong = 0, stays = 0, goes = Infinity; for (let l = 26; l > 3; l -= 0.1) {
      const { p, q, at, wait, dir, use } = scene(deep, [9, 9]); p.x = -dir * (deep + front); p.z = side; at(q, -30, -1); const first = wait(age + 1); at(q, l, -1); const lead = use(p) - use(q), clear = lead >= Math.min(most, use(q) * HALF), then = wait(1);
      if (first !== p || then !== (clear ? q : p)) wrong++; if (then === q) goes = Math.min(goes, lead); else stays = Math.max(stays, lead);
    }
    check(`${what} ${most} metrelik fark yeter, daha azı yetmez`, wrong === 0 && stays > most - 0.5 && goes < most + 0.5, `${stays.toFixed(2)} kalır, ${goes.toFixed(2)} geçer, ${wrong} yanlış`);
  };
  edge('açık ara öne geçen aynı adımda gelir: orta sahada', MOST, {}); edge('işaret daha görünmeden', HOT, { age: 3 }); edge('kendi kalesinin önünde', HOT, { deep: F.HX - GOAL + 1 }); edge('o bölgenin hemen dışında', MOST, { deep: F.HX - GOAL - 1 });
  edge('top sözü verileni geçince', HOT, { front: -1.5, side: 17 }); edge('top daha onun hizasındayken', MOST, { front: -0.5, side: 17 });

  { const { p, q, at, wait, dir, s } = scene(0, [6, 7], 7), first = wait(20); p.x = dir * 1.5; p.z = 5.2; at(q, 6.2, -1); const far = (m: Pl) => Math.hypot(s.ball.x - m.x, s.ball.z - m.z), then = wait(1); check('top sözü verilenin arkasına geçince, o daha yakın olsa da, önde kalan', first === p && far(p) < far(q) && then === q); }
  { const { p, q, wait } = scene(0, [6, 7]), first = wait(20); p.state = 'slide'; const then = wait(1); check('ayakta olmayan hemen bırakılır', first === p && then === q); }
  { const { p, wait, c } = scene(0, [9, 9.4]); wait(20); const a = [c.next, c.next, c.next]; check('sormak hiçbir şeyi değiştirmez', a.every((m) => m === p) && wait(1) === p); }
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
