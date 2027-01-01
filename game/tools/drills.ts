// node tools/drills.ts [tekrar] - antrenman: altı egzersiz gerçek Sim ve gerçek klavyeyle. Kim sahada, hedefler ne zaman sayılır ve ne zaman sayılmaz, deneme döngüsü, maçtan hiçbir şey kalmaması, ilerleme. Aynı sayı hep aynı sonucu verir
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Input, Pl } from '../src/game/types.ts';
import { SETS, SPOTS } from '../src/training/drills.ts';
import { DRILLS, goals, GOALS, need, Progress, type DrillKey, type Goal } from '../src/training/progress.ts';
import { LOOP, Session, type End, type News } from '../src/training/session.ts';

const N = +(process.argv[2] ?? 12), DT = 1 / 60, T0 = Date.now(); const dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ keyboard, lens, match and training
type Hear = (e: unknown) => void;
const on: Record<string, Hear> = {}; Object.assign(globalThis, { addEventListener: (t: string, f: Hear) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
/** a store of the browser that somebody can look into */
const memory = (M: Record<string, string> = {}) => ({ M, store: (k: string, v?: string) => { if (v !== undefined) M[k] = v; return M[k] ?? null; } });
/** the lens behind a dead ball turns the arrows from the picture into the pitch, as in tools/freekick.ts */
function turn(S: Sim, I: Input) {
  const s = S.set; if (!s || S.phase !== 'setpiece' || s.kind === 'corner' || (!I.mx && !I.mz)) return; const gx = S.goalX(s.team), l = Math.hypot(gx - s.x, s.z);
  const ux = (gx - s.x) / l, uz = -s.z / l, h = Math.atan2(ux * (7.6 + l * 0.55) + uz * 1.5, uz * (7.6 + l * 0.55) - ux * 1.5), f = -I.mz, r = I.mx; I.mx = Math.sin(h) * f - Math.cos(h) * r; I.mz = Math.cos(h) * f + Math.sin(h) * r;
}
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
/** the arrows that lead that way on the pitch, one or two of them */
const way = (x: number, z: number) => { const l = Math.hypot(x, z) || 1; return [x / l < -0.38 ? 'ArrowLeft' : x / l > 0.38 ? 'ArrowRight' : '', z / l < -0.38 ? 'ArrowUp' : z / l > 0.38 ? 'ArrowDown' : ''].filter(Boolean); };

class Play {
  S: Sim; C = new Controls(); s: Session; p: Progress; mem = memory(); news: News[] = []; /** everything the match has told whoever listens */ heard: Ev[] = []; t = 0; private keys: Record<string, Hear>; private held = new Set<string>();
  constructor(d: DrillKey, seed = 1, at = 0, level = 0.62) { this.keys = { ...on }; this.S = new Sim({ half: 90, difficulty: level, seed, human: true }); this.p = new Progress(this.mem.store); this.s = new Session(this.S, this.p); this.s.hear = (n) => this.news.push(n); this.s.begin(d); this.s.at = at; this.step(); }
  /** one step with exactly these keys down */
  step(keys: string[] = []) {
    const tell = (t: string, code: string) => this.keys[t]({ code, repeat: false, preventDefault() {} }), S = this.S; for (const k of this.held) if (!keys.includes(k)) { tell('keyup', k); this.held.delete(k); } for (const k of keys) if (!this.held.has(k)) { tell('keydown', k); this.held.add(k); }
    const I = this.C.poll(DT); turn(S, I); S.events.length = 0; this.s.step(DT, I); this.C.used(); this.heard.push(...S.events); this.t += DT;
  }
  run(sec: number, keys: string[] | (() => string[]) = [], till: () => unknown = () => false) { for (let i = 0; i < Math.round(sec * 60); i++) { this.step(typeof keys === 'function' ? keys() : keys); if (till()) return true; } return false; }
  got(g: Goal) { return this.news.filter((n) => n.e === 'goal' && n.goal === g).length; }
  get ended(): End | null { return this.s.end; }
  /** this attempt to its end */
  end(keys: string[] | (() => string[]) = []) { return this.run(40, keys, () => this.s.end); }
  /** the taker is ready and the keys count */
  ready() { this.run(5, [], () => this.S.phase === 'setpiece'); this.run(0.6); }
  /** what an attempt has counted for, each goal once */
  get list() { return [...new Set(this.news.flatMap((n) => (n.e === 'goal' ? [n.goal] : [])))]; }
}
const men = (S: Sim, t: number) => S.ps.filter((p) => p.team === t && !p.off), far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), at = (p: Pl, q: { x: number; z: number }) => way(q.x - p.x, q.z - p.z);
const tries = <T>(f: (s: number) => T, n = N) => Array.from({ length: n }, (_, s) => f(s)), count = (L: Play[], g: Goal) => L.filter((p) => p.got(g)).length, ends = (L: Play[]) => { const M: Record<string, number> = {}; for (const p of L) { const e = p.ended ?? '-'; M[e] = (M[e] ?? 0) + 1; } return Object.entries(M).map(([e, n]) => `${e} ${n}`).join(', '); };

// ------------------------------------------------------------------ who, where
head('KURULUM');
{
  const WHO: Record<DrillKey, [number, number]> = { free: [11, 1], freekick: [11, 11], corner: [11, 11], penalty: [11, 11], defend: [11, 11], duel: [2, 2] };
  for (const d of DRILLS) {
    let wrong: string[] = []; const say = (ok: boolean, what: string) => { if (!ok) wrong.push(what); }, sides = new Set<number>();
    for (let i = 0; i < SPOTS[d].length; i++) for (const flip of [false, true]) {
      const P = new Play(d, 3 + i, i), S = P.S; if (flip) { S.dir = [-1, 1]; P.s.again(); P.step(); } if (SETS[d]) P.ready(); const own = d === 'defend' ? 1 : 0, { far: m, side } = SPOTS[d][i], e = S.dir[own], x = e * (F.HX - m), z = side * e, b = S.ball; sides.add(Math.sign(side));
      say(men(S, 0).length === WHO[d][0] && men(S, 1).length === WHO[d][1], `kişi ${men(S, 0).length}-${men(S, 1).length}`); say(S.ps.every((p) => !p.off || !p.leave), 'yürüyen'); say(!S.ps[0].off && !S.ps[11].off, 'kaleci'); say(far(b, { x, z }) < 1.5, `top ${b.x.toFixed(1)} ${b.z.toFixed(1)}`);
      say(S.ps.every((p) => p.off || (Math.abs(p.x) < F.HX + 3 && Math.abs(p.z) < F.HZ + 3)), 'saha dışı'); if (SETS[d]) say(S.set?.kind === SETS[d] && S.set.team === 0 && S.ctrl === S.set.taker, 'duran top'); else say(S.phase === 'play' && b.owner?.team === own && (d === 'defend' ? S.ctrl.team === 0 && S.ctrl.idx > 0 && far(S.ctrl, b) < 8 : b.owner === S.ctrl), 'top kimde');
      const foes = men(S, 1 - own).filter((p) => p.idx); if (!SETS[d] && foes.length) say(Math.min(...foes.map((p) => far(p, b))) > 4, 'rakip dibinde');
    }
    wrong = [...new Set(wrong)]; check(`${d}: ${SPOTS[d].length} konum, iki yön, herkes yerinde`, !wrong.length && (d === 'penalty' || (sides.has(-1) && sides.has(1))), wrong.join('; '));
  }
  const L = [0, 1, 2, 3].map((n) => { const P = new Play('duel', 4); for (let i = 0; i < n; i++) { P.s.again(); P.step(); } return P.S.ps.filter((p) => !p.off && p.idx).map((p) => p.id).join('-'); }); check('duel: karşısındaki adam değişir', new Set(L).size > 1, L.join(' '));
  const P = new Play('duel', 2); P.s.begin('free'); P.step(); const a = men(P.S, 0).length; P.s.begin('corner'); P.step(); check('egzersiz değişince saha dışındakiler geri gelir', a === 11 && men(P.S, 1).length === 11, `${a}, ${men(P.S, 1).length}`);
}

// ------------------------------------------------------------------ what counts and what does not
head('HEDEFLER: serbest oyun');
/** to the nearest of ours who is a few metres on */
const mate = (S: Sim, least = 6, most = 22) => men(S, 0).filter((p) => p.idx && p !== S.ctrl && far(p, S.ctrl) > least && far(p, S.ctrl) < most).sort((a, b) => (b.x - a.x) * S.dir[0])[0] ?? men(S, 0).find((p) => p.idx && p !== S.ctrl)!;
const free = (s: number, k: string, hold: number) => { const P = new Play('free', 20 + s, s % 5), S = P.S; P.run(0.4); const to = mate(S), a = at(S.ctrl, to); P.run(hold, [...a, k]); P.run(2.4, [], () => P.s.end); return P; };
{ const L = tries((s) => free(s, 'KeyS', 0.12)); check('S ile verilen pas sayılır', count(L, 'pass') >= N * 0.8, `${count(L, 'pass')}/${N}`); check('tek pas ne duvar ne ara pastır', !count(L, 'wall') && !count(L, 'through')); }
{ const L = tries((s) => free(s, 'KeyW', 0.3)); check('W ile boşluğa pas ara pas sayılır', count(L, 'through') >= N * 0.4, `${count(L, 'through')}/${N}`); }
{ // there and back at once: the first man runs on and gets it again
  const L = tries((s) => {
    const P = new Play('free', 60 + s, s % 5), S = P.S, a = S.ctrl; P.run(0.3, at(a, { x: a.x + S.dir[0] * 9, z: a.z })); const to = mate(S, 5, 16); P.run(0.08, [...at(a, to), 'KeyS']); P.run(1.6, () => at(S.ctrl, a), () => S.ball.owner === to || (S.ctrl === to && far(to, S.ball) < 3)); P.run(0.08, () => [...at(to, a), 'KeyS']); P.run(1.8, () => at(S.ctrl, { x: S.ctrl.x + S.dir[0] * 9, z: S.ctrl.z }), () => P.got('wall')); return P;
  }), slow = tries((s) => { const P = new Play('free', 60 + s, s % 5), S = P.S, a = S.ctrl, to = mate(S, 5, 16); P.run(0.08, [...at(a, to), 'KeyS']); P.run(3.2, []); if (S.ctrl !== a) { P.run(0.1, [...at(S.ctrl, a), 'KeyS']); P.run(1.5); } return P; });
  check('ver-kaç sayılır', count(L, 'wall') >= N * 0.3, `${count(L, 'wall')}/${N}`); check('beklenip geri verilen top duvar pası değildir', !count(slow, 'wall'), `${count(slow, 'pass')} pas`);
}
/** he runs at goal and shoots from there */
const attack = (P: Play, from = 15, hold = 0.5) => { const S = P.S; P.run(9, () => way(S.goalX(0) - S.ctrl.x, -S.ctrl.z * 0.8), () => P.s.end || Math.hypot(S.goalX(0) - S.ctrl.x, S.ctrl.z) < from); const side = S.gk(1).z > 0 ? 'ArrowUp' : 'ArrowDown'; if (!P.s.end) P.run(hold, [side, 'KeyD']); P.run(3, [], () => P.s.end); return P; };
{ const L = tries((s) => attack(new Play('free', 90 + s, s % 5), 14 + (s % 3) * 3)); check('şutla gelen gol sayılır, kaleci de tutar', count(L, 'goal') > 0 && count(L, 'goal') < N && L.every((p) => p.got('goal') === (p.ended === 'goal' ? 1 : 0)), ends(L)); }

head('HEDEFLER: frikik');
const freekick = (s: number, hold: number, side = true) => { const P = new Play('freekick', 200 + s, s % 6), a = side ? [SPOTS.freekick[s % 6].side > 0 ? 'ArrowLeft' : 'ArrowRight'] : []; P.ready(); P.run(0.1, a); P.run(hold, [...a, 'KeyD']); P.end(); return P; };
{
  const n = N * 3, soft = tries((s) => freekick(s, 0.42), n), hard = tries((s) => freekick(s, 0.58), n), over = tries((s) => freekick(s, 0.7), n), pass = tries((s) => { const P = new Play('freekick', 200 + s, s % 6); P.ready(); P.run(0.1, ['KeyS']); P.end(); return P; });
  check('yarım bar falso, dolu bar sert vuruş sayılır, isabet ederse', count(soft, 'bend') >= n * 0.3 && !count(soft, 'drive') && count(hard, 'drive') >= n * 0.2 && !count(hard, 'bend'), `falso ${count(soft, 'bend')}/${n}, sert ${count(hard, 'drive')}/${n}`);
  check('taşan bar daha az sayılır', count(over, 'drive') < count(hard, 'drive'), `${count(over, 'drive')}/${n}`); check('kısa pasla başlayan frikik vuruş hedefi saymaz', !count(pass, 'bend') && !count(pass, 'drive') && !count(pass, 'goal'), ends(pass)); const all = [...soft, ...hard]; check('direkt frikik golü sayılır', count(all, 'goal') > 0 && all.every((p) => !p.got('goal') || p.ended === 'goal'), `${count(all, 'goal')}/${all.length}, ${ends(all)}`);
}

head('HEDEFLER: korner');
const cornerKick = (s: number, k: string, hold: number, then?: string) => { const P = new Play('corner', 300 + s, s % 2), S = P.S; P.ready(); P.run(hold, [k]); if (then) { P.run(0.5, [], () => S.phase === 'play'); P.run(3, () => (S.cue >= 0 && S.cue < 0.75 ? [then] : []) /* the ball is about to reach him */, () => P.s.end); } P.end(); return P; };
{
  const n = N * 3, tap = tries((s) => cornerKick(s, 'KeyA', 0.1, 'KeyD'), n), full = tries((s) => cornerKick(s, 'KeyA', 0.62, 'KeyD'), n), short = tries((s) => cornerKick(s, 'KeyS', 0.1), n);
  check('kısa A ön direk, uzun A arka direk, topa bizimki D ile yetişirse', count(tap, 'near') >= n * 0.25 && !count(tap, 'far') && count(full, 'far') >= n * 0.25 && !count(full, 'near'), `ön ${count(tap, 'near')}/${n}, arka ${count(full, 'far')}/${n}`); check('S yakındaki adama kısa korner', count(short, 'short') >= n * 0.8 && !count(short, 'near') && !count(short, 'far'), `${count(short, 'short')}/${n}`); check('orta kısa korner sayılmaz', !count(tap, 'short') && !count(full, 'short'));
  const L = tries((s) => cornerKick(s, 'KeyA', s % 2 ? 0.1 : 0.35, 'KeyD'), n * 2); check('kornerden kafa ya da vuruşla gol sayılır', count(L, 'goal') > 0 && L.every((p) => !p.got('goal') || p.ended === 'goal'), `${count(L, 'goal')}/${L.length}, ${ends(L)}`);
}

head('HEDEFLER: penaltı');
const spot = (s: number, hold: number, arrow = '', lead = 0.5) => { const P = new Play('penalty', 400 + s), a = arrow ? [arrow] : []; P.ready(); P.run(lead, a); P.run(hold, [...a, 'KeyD']); P.end(); return P; };
{
  const n = N * 2, green = tries((s) => spot(s, 0.52), n), weak = tries((s) => spot(s, 0.2), n), over = tries((s) => spot(s, 0.8), n), left = tries((s) => spot(s, 0.52, 'ArrowLeft', 0.8), n), right = tries((s) => spot(s, 0.52, 'ArrowRight', 0.8), n);
  check('yeşilde bırakılan vuruş her defasında sayılır', count(green, 'green') === n, `${count(green, 'green')}/${n}`); check('erken ve geç bırakılan yeşil sayılmaz', !count(weak, 'green') && !count(over, 'green')); check('sol ok sol köşe, sağ ok sağ köşe golü', count(left, 'left') > n * 0.2 && !count(left, 'right') && count(right, 'right') > n * 0.2 && !count(right, 'left'), `sol ${count(left, 'left')}/${n}, sağ ${count(right, 'right')}/${n}`);
  check('ortaya giden gol köşe sayılmaz', !count(green, 'left') && !count(green, 'right'), ends(green)); check('kurtarış ve dışarı da biter', [...left, ...right, ...over].every((p) => p.ended), ends([...left, ...right, ...over]));
}

head('HEDEFLER: savunma');
const defend = (s: number, keys: (P: Play) => string[], sec = 26) => { const P = new Play('defend', 500 + s, s % 3); P.run(sec, () => keys(P), () => P.s.end); return P; };
{
  const n = N * 2, idle = tries((s) => defend(s, () => []), n), hunt = tries((s) => defend(s, () => ['KeyD']), n); let last = 0;
  const poke = tries((s) => { last = -9; return defend(s, (P) => { const S = P.S, o = S.ball.owner, c = S.ctrl; if (!o || !o.team) return at(c, S.ball); const go = at(c, { x: o.x - S.dir[0] * 1, z: o.z }); if (far(c, S.ball) < 1.9 && P.t - last > 0.7) { last = P.t; return [...go, 'KeyD']; } return go; }); }, n);
  const slide = tries((s) => { last = -9; return defend(s, (P) => { const S = P.S, o = S.ball.owner, c = S.ctrl; if (!o || !o.team) return at(c, S.ball); const go = at(c, { x: o.x + o.vx * 0.2, z: o.z + o.vz * 0.2 }); if (far(c, S.ball) < 2.4 && P.t - last > 1.2) { last = P.t; return [...go, 'KeyA']; } return go; }); }, n);
  check('hiçbir tuşa basmayan hiçbir savunma hedefi kazanmaz', idle.every((p) => !p.list.length), ends(idle)); check('D basılı tutulunca pres sayılır, müdahale sayılmaz', count(hunt, 'press') >= n * 0.5 && !count(hunt, 'tackle') && hunt.every((p) => p.got('press') < 2), `${count(hunt, 'press')}/${n}, ${ends(hunt)}`); check('D dokunuşu müdahale sayılır, pres sayılmaz', count(poke, 'tackle') >= n * 0.25 && !count(poke, 'slide') && !count(poke, 'press'), `${count(poke, 'tackle')}/${n}, ${ends(poke)}`); check('A kayarak müdahale sayılır', count(slide, 'slide') >= n * 0.2 && !count(slide, 'tackle'), `${count(slide, 'slide')}/${n}, ${ends(slide)}`);
  const all = [...hunt, ...poke, ...slide]; check('top kazanılınca deneme biter ve sayılır', count(all, 'win') > 0 && all.every((p) => !p.got('win') || p.ended === 'won'), `${count(all, 'win')}/${all.length}`);
}

head('HEDEFLER: bire bir');
/** he goes at the man in his way, and the button comes at this distance */
const duel = (s: number, keys: (P: Play, foe: Pl, on: string[], side: string[]) => string[], near = 2.6, shoot = true) => {
  const P = new Play('duel', 600 + s, s % 3), S = P.S; let foe = men(S, 1).find((p) => p.idx)!, t = 0; P.run(8, () => { const c = S.ctrl, d = far(c, foe), go = at(c, { x: S.goalX(0), z: 0 }), on = at(c, foe), side = S.ctrl.z * S.dir[0] > 0 ? ['ArrowUp'] : ['ArrowDown']; if (d < near && !t) t = P.t; if (t && P.t - t < 0.6) return keys(P, foe, on, side); return t ? go : on; }, () => P.s.end || (t && P.t - t > 1.6));
  if (shoot && !P.s.end) attack(P, 13); return P;
};
{
  const n = N * 3, idle = tries((s) => { const P = new Play('duel', 600 + s, s % 3); P.end(); return P; }), at0 = (P: Play, f: () => string[], g: () => string[]) => { const S = P.S; return S.ctrl.trickCd > 0 || S.ctrl.state !== 'move' ? g() : f(); };
  /** at the moment everybody can see: the other one comes at him, or has begun his lunge */
  const feint = tries((s) => { const P = new Play('duel', 600 + s, s % 3), S = P.S, foe = men(S, 1).find((p) => p.idx)!; let down = 0; P.run(10, () => {
    const c = S.ctrl, d = far(c, foe), comes = (foe.vx * (c.x - foe.x) + foe.vz * (c.z - foe.z)) / d; if (!down && S.ball.owner === c && c.state === 'move' && c.trickCd <= 0 && (foe.state === 'charge' ? d < 2.7 : d < 3.4 && comes > 1.5)) down = 7; if (down > 0) { down--; return [...at(c, foe), 'KeyQ']; } return c.state === 'trick' ? at(c, { x: S.goalX(0), z: 0 }) : at(c, foe);
  }, () => P.s.end || (P.got('feint') && S.ctrl.state !== 'trick')); if (!P.s.end) attack(P, 13); return P; }, n);
  const late = tries((s) => duel(s, (P, _f, on) => at0(P, () => [...on, 'KeyQ'], () => on)), n), step = tries((s) => duel(s, (P, _f, on, side) => at0(P, () => [...side, 'KeyQ'], () => side)), n); let from = 0; const sham = tries((s) => { from = 0; return duel(s, (P, _f, on) => { from ||= P.t; const k = P.t - from; return k < 0.12 ? [...on, 'KeyD'] : k < 0.2 ? [...on, 'KeyD', 'KeyQ'] : on; }, 3.2); }, n), none = tries((s) => attack(new Play('duel', 600 + s, s % 3), 18), n);
  check('hiçbir tuşa basmayan hiçbir çalım hedefi kazanmaz', idle.every((p) => !p.list.length), ends(idle)); check('üstüne gelen rakibe doğru ok + Q aldatma sayılır', count(feint, 'feint') >= n * 0.5 && !count(feint, 'sham') && !count(feint, 'step'), `${count(feint, 'feint')}/${n}, ${ends(feint)}`); check('yanlış anda, geri çekilen rakibe karşı sayılmaz', count(late, 'feint') < n * 0.1, `${count(late, 'feint')}/${n}, ${ends(late)}`); check('yana ok + Q adım çalımı sayılır', count(step, 'step') >= n * 0.15 && !count(step, 'sham'), `${count(step, 'step')}/${n}, ${ends(step)}`); check('D ardından Q sahte şut sayılır', count(sham, 'sham') >= n * 0.1, `${count(sham, 'sham')}/${n}, ${ends(sham)}`);
  const all = [...feint, ...step, ...sham]; check('gol yalnız çalımdan sonra sayılır', count(all, 'goal') > 0 && !count(none, 'goal') && all.every((p) => !p.got('goal') || (p.ended === 'goal' && p.list.length > 1)), `çalımla ${count(all, 'goal')}, çalımsız ${none.filter((p) => p.ended === 'goal').length} golden ${count(none, 'goal')}`);
}

// ------------------------------------------------------------------ the loop
head('DÖNGÜ');
{
  const P = spot(3, 0.52, 'ArrowLeft', 0.8), n0 = P.news.filter((n) => n.e === 'place').length; let t = 0; while (P.news.filter((n) => n.e === 'place').length === n0 && t < 5) { P.step(); t += DT; } let k = 0; while (P.S.phase !== 'setpiece' && k < 5) { P.step(); k += DT; } check('duran top kendiliğinden, hızla ve sunumsuz tekrarlanır', t <= LOOP.REST + 0.05 && k < 0.2 && !P.S.set!.taker.kick, `${(t + k).toFixed(2)} sn`);
}
for (const d of DRILLS) {
  const P = new Play(d, 9), n = SPOTS[d].length, here = () => P.s.at; P.run(1.5); const b = P.S.ball, was = here(); P.s.again(); P.step(); const placed = P.s.placed, x = b.x, z = b.z; P.run(0.7, ['ArrowRight', 'KeyE']); P.s.again(); P.step(); const same = here() === was && far(b, { x, z }) < 1.5; P.s.other(); P.step(); const other = here() === (was + 1) % n && (n < 2 || far(b, { x, z }) > 3), one = P.S.phase === (SETS[d] ? 'dead' : 'play') || P.S.phase === 'setpiece';
  check(`${d}: aynı konum ve öbür konum tek adımda gelir`, placed && same && other && one, `${placed} ${same} ${other}`);
}
{ // luck decides nothing here: what counts is where the next attempt begins
  const P = new Play('duel', 5), L: number[] = []; P.s.hear = (n) => { if (n.e === 'place') L.push(P.s.at); }; for (let i = 0; i < 4; i++) { P.end(); P.run(1.2, [], () => P.s.placed); } check('boş geçen deneme aynı yerde, üçüncüden sonra öbür yerde tekrarlanır', L.join('') === '0011', L.join(' ')); check('süresi dolan deneme biter', LOOP.TRIES === 3 && L.length === 4);
  const Q = spot(3, 0.52, 'ArrowLeft', 0.8), good = Q.news.some((n) => n.e === 'end' && n.good); Q.run(1.2, [], () => Q.s.placed); check('iyi deneme sayılır ve sonraki konuma geçer', good && Q.s.at === (SPOTS.penalty.length > 1 ? 1 : 0));
}
{ const P = new Play('free', 7); P.run(60); check('serbest oyun süreyle bitmez', !P.ended && P.S.phase === 'play', P.ended ?? 'sürüyor'); const Q = new Play('penalty', 7); Q.run(40); check('duran topta bekleyenin yerine kimse vurmaz', Q.S.phase === 'setpiece' && !Q.S.set?.taker.kick && !Q.ended); Q.run(0.52, ['KeyD']); Q.end(); check('uzun bekleyişten sonra vuruş yine geçerli', !!Q.ended && Q.got('green') === 1, Q.ended ?? '-'); }

// ------------------------------------------------------------------ nothing of a match
head('MAÇTAN KALAN YOK');
/** keys as they come, but not without sense: a way for a while, a button now and then */
function mash(P: Play, sec: number, R: Rng) { let a: string[] = [], k = '', ta = 0, tk = 0; P.run(sec, () => { if ((ta -= DT) <= 0) { ta = R.range(0.1, 0.9); a = R.chance(0.15) ? [] : [ARROWS[Math.floor(R.next() * 4)], ARROWS[Math.floor(R.next() * 4)]].slice(0, R.chance(0.5) ? 1 : 2); } if ((tk -= DT) <= 0) { tk = R.range(0.05, 0.8); k = R.chance(0.4) ? '' : ['KeyS', 'KeyW', 'KeyD', 'KeyA', 'KeyQ', 'KeyR', 'KeyE'][Math.floor(R.next() * 7)]; } return k ? [...a, k] : a; }); }
{
  const GONE = new Set<string>(['goal', 'set', 'foul', 'card', 'offside', 'infringe', 'count', 'added', 'lastminute', 'advantage', 'ready', 'wind']); let nan = 0, wrong = 0, loud = 0, off = 0, sec = 0; const seen: string[] = [];
  for (const d of DRILLS) {
    const R = new Rng(70 + DRILLS.indexOf(d)), kinds = new Set<string>(); for (let s = 0; s < Math.ceil(N / 3); s++) {
      const P = new Play(d, 800 + s, s % SPOTS[d].length, [0.45, 0.62, 0.95][s % 3]), S = P.S, L = d === 'free' ? 120 : 60; P.run(0.2); for (let i = 0; i < L; i += 5) { mash(P, 5, R); sec += 5; const all = S.ps.filter((p) => !p.off); if (![S.ball.x, S.ball.y, S.ball.z, ...all.flatMap((p) => [p.x, p.z, p.face])].every(Number.isFinite)) nan++; if (S.time || S.score[0] || S.score[1] || S.meter[0] || S.meter[1] || S.lastMinute || S.period !== 1 || S.count >= 0 || !['play', 'dead', 'setpiece', 'goal'].includes(S.phase)) wrong++; if (S.ps.some((p) => p.off && p.leave)) off++; }
      loud += P.heard.filter((e) => GONE.has(e.e)).length; for (const n of P.news) if (n.e === 'end') kinds.add(n.end);
    }
    seen.push(`${d}: ${[...kinds].join(' ')}`);
  }
  check('rastgele tuşlarla uzun oyun çökmez, sayılar sonlu kalır', !nan, `${(sec / 60).toFixed(0)} dakika`); check('süre, skor, Fırtına, devre ve geri sayım hiç işlemez', !wrong); check('gol sunumu, düdük sonrası bilgi, kart ve son dakika duyulmaz', !loud); check('oyundan alınan kimse sahada yürümez', !off); console.log('  sonlar: ' + seen.join(' | '));
}
{ const P = new Play('free', 11), M = P.mem.M; mash(P, 60, new Rng(4)); check('yalnız sd.training yazılır', Object.keys(M).every((k) => k === 'sd.training'), Object.keys(M).join(' ')); }
{ const foul = tries((s) => { const P = new Play('defend', 500 + s, s % 3), S = P.S; P.run(20, () => { const o = S.ball.owner, c = S.ctrl; return o ? [...at(c, o), 'KeyE', ...(far(c, o) < 2 && Math.floor(P.t * 2) % 2 ? ['KeyA'] : [])] : at(c, S.ball); }, () => P.s.end); return P; }, N * 3), F0 = foul.filter((p) => p.ended === 'foul'); check('faul denemeyi bitirir, kart ve kırmızı bırakmaz', F0.length > 0 && F0.every((p) => { p.run(1.4); return men(p.S, 0).length === 11 && p.S.ps.every((q) => !q.yellow); }), `${F0.length} faul`); }
{ const A = [0, 1].map(() => { const P = new Play('defend', 77); mash(P, 25, new Rng(9)); return JSON.stringify([P.news, P.S.ps.map((p) => [p.x, p.z]), P.S.ball.x]); }); check('aynı tohum ve aynı tuşlar aynı antrenman', A[0] === A[1]); }

// ------------------------------------------------------------------ progress
head('İLERLEME');
{
  const m = memory(), p = new Progress(m.store); check('başta boş, ilk hedef anlatılır', p.empty && DRILLS.every((d) => p.next(d) === goals(d)[0] && !p.done(d))); const seq = Array.from({ length: need('corner', 'near') + 2 }, () => p.add('corner', 'near')); check('sayar, dolunca durur', seq.join(' ') === '1 2 0 0' && p.of('corner', 'near') === 2 && p.next('corner') === 'far', seq.join(' '));
  const q = new Progress(m.store); check('sayfa yenilenince kalır', q.of('corner', 'near') === 2 && !q.empty); q.add('duel', 'step'); q.reset('corner'); check('tek egzersiz sıfırlanır, öbürü kalır', !q.of('corner', 'near') && q.of('duel', 'step') === 1); q.reset(); check('hepsi sıfırlanır, kalıcı olarak', q.empty && new Progress(m.store).empty);
  for (const g of goals('penalty')) for (let i = 0; i < 9; i++) q.add('penalty', g); check('egzersiz tamamlanır', q.full('penalty') && q.next('penalty') === null && !q.full('free'));
  const odd = ['', 'x', 'null', '[]', '7', '{"corner":5}', '{"corner":{"near":"2","far":-3,"short":1e9,"goal":0.5}}'].map((v) => new Progress(memory({ 'sd.training': v }).store)); check('bozuk kayıt oyunu bozmaz, sayılar sınırda kalır', odd.every((o) => DRILLS.every((d) => goals(d).every((g) => o.of(d, g) >= 0 && o.of(d, g) <= need(d, g)))) && odd[6].of('corner', 'short') === GOALS.corner.short && !odd[6].of('corner', 'near'));
  const none = new Progress(() => { throw new Error('kapalı'); }); check('depo kapalıyken de sayar', none.add('free', 'pass') === 1 && none.of('free', 'pass') === 1);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
