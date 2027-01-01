// node tools/lastattack.ts [matches] [whole matches] - SON TOP: the time is up and somebody is in front of the goal. What is still played, what is not, and for how long
// 1. moments out of real play: a match runs, and at a cross, a pass, a save, a post, a shot the time is up in that very step. From there it goes on three times from the same picture: with the rule as it was, as it is, and with no whistle at all.
//    The third one says whether a chance was really there. Moments that come by the clock and not by the play say how often a match ends like that
// 2. a person with the ball: whoever goes for goal gets his shot, whoever stands, turns back or loses it does not  3. free kick, penalty, corner and throw-in, all given by the referee of the match  4. two machines, and whole matches with both rules
// Limits are written here on purpose, not imported from the game. The exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { digest } from '../src/net/frames.ts';

type Side = 0 | 1; type End = 1 | -1; type Rule = 'eski' | 'yeni' | 'düdüksüz';
const MATCHES = +(process.argv[2] ?? 12), WHOLE = +(process.argv[3] ?? 40), DT = 1 / 60, IDLE = newInput(), T0 = Date.now(), hyp = Math.hypot, SIDES: readonly Side[] = [0, 1], ENDS: readonly End[] = [1, -1];
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name.padEnd(66)} ${note}`); }, head = (text: string) => console.log(`\n${text}  [${((Date.now() - T0) / 1000).toFixed(0)} s]`);
const pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(1)}`, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);

/** The rule as it was: any shot, any man with the ball within 24 m of the goal line, seven seconds and not a step more; a dead ball was always put back into play */
function before(s: any) {
  Object.defineProperty(s, 'late', { get: () => false }); s.clock = (dt: number) => {
    const L = s.len; if (s.time < L) return; if (s.addT < 0) { const n = s.period > 2 ? 1 : s.rules.added(); s.addT = Math.max(2.5, (n / 45) * s.cfg.half); s.over = 0; s.emit({ e: 'added', n }); } if (s.time < L + s.addT) return;
    s.over += dt; const b = s.ball, hope = b.shot || (s.pk && s.pk.t < 0.6) || (b.owner && Math.abs(b.x - s.goalX(b.owner.team)) < 24) || s.rules.adv; if (hope && s.over < 7) return; s.finish();
  };
}
/** the same match once more, from this picture on: everything it is made of, down to its dice */
function twin(s: Sim): Sim {
  const seen = new Map<object, object>(), copy = (v: any): any => {
    if (typeof v !== 'object' || v === null) return v; const had = seen.get(v); if (had) return had; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [a, b] of v) c.set(copy(a), copy(b)); return c; } if (v instanceof Set) { const c = new Set(); seen.set(v, c); for (const a of v) c.add(copy(a)); return c; }
    const c = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c); for (const k of Object.keys(v)) c[k] = copy(v[k]); return c;
  }; return copy(s);
}
const print = (s: Sim) => { let n = 0; const add = (x: number) => { n = (Math.imul(n, 31) + Math.round(x * 1e6)) | 0; }; for (const p of s.ps) { add(p.x); add(p.z); add(p.vx); add(p.vz); add(p.t); } const b = s.ball; add(b.x); add(b.y); add(b.z); add(b.vx); add(b.vz); return `${n} ${s.rng.s}`; };
const far = (s: Sim, t: number, x: number, z: number) => hyp(s.goalX(t) - x, z), deep = (s: Sim, t: number, x: number) => (s.goalX(t) - x) * s.dir[t];
/** a close match in its second half, side 0 attacks this end */
function match(seed: number, end: End, cfg: object = {}): Sim { const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false, draw: true, ...cfg }, [0.8, 0.8]); s.dir = end > 0 ? [1, -1] : [-1, 1]; s.period = 2; s.score = [1, 1]; s.lastMinute = true; s.placeKickoff((seed & 1) as Side); s.setPhase('kickoff'); return s; }
/** the added time is over with this step */
const up = (s: Sim) => Object.assign(s, { addT: 0, over: 0, time: s.len });
/** after a goal it goes on, and it stays a close match */
const goOn = (s: Sim, to = (1 - s.lastGoal) as Side) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(to); s.score = [1, 1]; };

/** what a whistle would take away from somebody in this picture */
function pending(s: Sim): '' | 'şut' | 'vuruş' | 'avantaj' | 'penaltı' {
  const b = s.ball, h = b.shot; if (s.phase !== 'play') return ''; if (h && b.vx * s.dir[h.by.team] > 2 && h.t < 3) return 'şut'; if (s.rules.adv) return 'avantaj'; if (s.pk && s.pk.t >= 0 && s.pk.t < 0.5) return 'penaltı';
  const p = b.owner, k = p?.kick; return p && k && !k.done && p.state === 'kick' && (k.kind === 'shot' || k.kind === 'chip') && far(s, p.team, p.x, p.z) < 32 ? 'vuruş' : '';
}
interface Told { /** seconds of play after the time was up, and all of them, dead ball included */ t: number; all: number; /** the side whose last attack was shown */ side: Side | -1; swaps: number; /** shots, their times, and whether a person has struck them out of open play */ shots: [number, Side, boolean][]; /** when each side first had the ball at its foot or struck it */ had: [number, number]; goal: Side | -1; whistles: number[]; cut: ReturnType<typeof pending>; ended: boolean; /** steps it went on with the ball at a rival's foot */ foe: number; dead: string; /** the picture the whistle came in */ last: string; marks: string[] }
/** from here to the final whistle or the goal */
function play(s: Sim, most = 2400, hand?: (s: Sim) => Input, marks = false): Told {
  const r: Told = { t: 0, all: 0, side: -1, swaps: 0, shots: [], had: [99, 99], goal: -1, whistles: [], cut: '', ended: false, foe: 0, dead: '', last: '', marks: [] }; let lost = 0; for (let i = 0; i < most; i++) {
    const was = pending(s), live = s.phase === 'play', b = s.ball, look = marks ? `${b.owner ? 'ayakta' : s.stray ? 'sekmiş' : 'yolda'} ${b.lastTeam}, kaleye ${far(s, b.lastTeam, b.x, b.z).toFixed(0)} m, yükseklik ${b.y.toFixed(1)}` : ''; if (live) r.t += DT; r.all += DT; s.step(DT, hand ? hand(s) : IDLE); if (marks) r.marks.push(print(s));
    for (const e of s.events.splice(0)) { if (e.e === 'whistle') r.whistles.push(e.n); if (e.e === 'kick' && b.shot?.by === e.p) r.shots.push([r.t, e.p.team, !!s.who(e.p) && !r.dead]); if (e.e === 'kick') r.had[e.p.team] = Math.min(r.had[e.p.team], r.t); if (e.e === 'goal') r.goal = e.team; }
    const now = s.lastAttack, o = b.owner; if (now >= 0 && now !== r.side) { if (r.side >= 0) r.swaps++; r.side = now; } if (s.phase === 'dead' && !r.dead) r.dead = s.set!.kind; if (o && r.had[o.team] > 98) r.had[o.team] = r.t; lost = now >= 0 && s.phase === 'play' && o && o.team !== now && !s.rules.adv ? lost + 1 : 0; r.foe = Math.max(r.foe, lost);
    if (s.phase === 'half' || s.phase === 'full') { r.ended = true; if (live) r.cut = was; r.last = look; if (marks && !o) r.last += SIDES.map((t) => { const [T, p] = s.mates(t).filter((p) => !s.rules.flagged(p) && p.cool <= 0.1).map((p) => [s.etaBall(p), p] as const).sort((x, y) => x[0] - y[0])[0], [x, , z] = s.predAt(Math.round(T * 10)); return `, ${t}.${p.idx} ${T.toFixed(1)} s'de çizgiye ${deep(s, t, x).toFixed(0)} kaleye ${far(s, t, x, z).toFixed(0)} m`; }).join(''); break; } if (s.phase === 'goal') { r.ended = true; break; }
  } return r;
}

// ------------------------------------------------------------------ 1. moments
const KINDS = ['orta havada', 'pas yeni çıktı', 'geri pas', 'kaleciden seken', 'direkten dönen', 'şut havada', '7. saniyede şut', 'kaleci tuttu', 'herhangi bir an'] as const; type Kind = (typeof KINDS)[number];
interface Case { kind: Kind; name: string; /** side whose move it was, and the end it attacks */ team: Side; end: number; R: Record<Rule, Told>; same: boolean; /** the same at 4-1, and in the first half */ other: Told[] }
const CASES: Case[] = [], /** somebody has the ball in front of the goal */ FRONT: { s: Sim; t: Side; end: number }[] = []; let twins = 0, twinsBad = 0;
function take(s: Sim, kind: Kind, team: Side, name: string) {
  if (s.phase !== 'play') return; const go = (rule: Rule, act?: (c: Sim) => void) => { const c = twin(s); c.events = []; up(c); if (kind === '7. saniyede şut') (c as any).over = 6.95; act?.(c); if (rule === 'eski') before(c); if (rule === 'düdüksüz') (c as any).clock = () => {}; return play(c, rule === 'düdüksüz' ? 200 : 2400, undefined, rule !== 'düdüksüz'); };
  const R = { eski: go('eski'), yeni: go('yeni'), düdüksüz: go('düdüksüz') }, n = Math.min(R.eski.marks.length, R.yeni.marks.length) - 1, same = !!R.eski.dead || !!R.yeni.dead || R.eski.marks.slice(0, n).every((x, i) => x === R.yeni.marks[i]), other = kind === 'geri pas' || kind === 'kaleci tuttu' || (kind === 'herhangi bir an' && R.eski.t < 0.1) ? [] : [go('yeni', (c) => { c.score = [4, 1]; }), go('yeni', (c) => { c.period = 1; })];
  for (const r of [R.eski, R.yeni, ...other]) r.marks = []; CASES.push({ kind, name, team, end: s.dir[team], R, same, other });
}
/** would the side have got its shot, had nobody whistled? The others have neither had the ball nor cleared it before, nor was it out */
const chance = (c: Case) => { const r = c.R.düdüksüz, x = r.shots[0]; return !!x && x[1] === c.team && x[0] < 3.2 && r.had[1 - c.team] > x[0] && !r.dead; };
console.log(`1. Gerçek oyundan anlar (${MATCHES} × 5 dakika)`);
for (let m = 0; m < MATCHES; m++) {
  const s = match(7100 + m, m & 1 ? -1 : 1, { difficulty: [0.45, 0.76, 0.95][m % 3] }), wait: { at: number; kind: Kind; team: Side }[] = [], name = () => `tohum ${7100 + m}, adım ${s.tick}`; let next = 300 + m * 7, shown = 0;
  for (let i = 0; i < 18000; i++) {
    s.step(DT, IDLE); const E: Ev[] = s.events.splice(0), b = s.ball, o = b.owner; if (i % 6000 === 1500) { const c = twin(s), d = twin(s); let good = true; for (let k = 0; k < 400; k++) { c.step(DT, IDLE); d.step(DT, IDLE); good &&= print(c) === print(d); } twins++; if (!good) twinsBad++; }
    for (const e of E) {
      if (e.e === 'save') take(s, e.caught ? 'kaleci tuttu' : 'kaleciden seken', (1 - e.gk.team) as Side, name()); if (e.e === 'post' && s.lastShot) take(s, 'direkten dönen', s.lastShot.by.team, name()); if (e.e !== 'kick') continue; const t = e.p.team;
      if (b.shot?.by === e.p) { wait.push({ at: i + 6, kind: 'şut havada', team: t }); take(s, '7. saniyede şut', t, name()); } else if (e.kind === 'cross') wait.push({ at: i + 24, kind: 'orta havada', team: t });
      else if ((e.kind === 'pass' || e.kind === 'through') && b.target?.idx && s.set === null) { const to = b.target, D = far(s, t, b.x, b.z), gain = D - far(s, t, to.tx, to.tz); if (gain > 3 && deep(s, t, to.tx) < 24) take(s, 'pas yeni çıktı', t, name()); else if (gain < -5 && D > 18 && deep(s, t, b.x) < 32) take(s, 'geri pas', t, name()); }
    }
    for (const w of wait.splice(0)) if (w.at > i) wait.push(w); else if (!b.owner && b.lastTeam === w.team && (w.kind !== 'şut havada' || b.shot)) take(s, w.kind, w.team, name()); if (i >= next && s.phase === 'play') { next += 211; take(s, 'herhangi bir an', o?.team ?? b.lastTeam, name()); }
    if (s.phase === 'play' && o?.idx && o.state === 'move' && i > shown + 200 && deep(s, o.team, o.x) < 22 && deep(s, o.team, o.x) > 6 && Math.abs(o.z) < 15) { shown = i; FRONT.push({ s: twin(s), t: o.team, end: s.dir[o.team] }); } goOn(s);
  }
}
// second balls: he shoots from there with his own boot, and whatever comes off gloves or post is one. The dice are others each time
for (const [n, f] of FRONT.entries()) for (let k = 0; k < 3; k++) {
  const s = twin(f.s); s.rng.s = 1 + n * 97 + k * 7919; s.events = []; s.startKick(s.ball.owner!, 'shot', 0.55 + k * 0.15, 0, k - 1, null); for (let i = 0; i < 150 && s.phase === 'play'; i++) { s.step(DT, IDLE); const e = s.events.splice(0).find((e) => e.e === 'save' || e.e === 'post'); if (e?.e === 'post' || (e?.e === 'save' && !e.caught)) { take(s, e.e === 'post' ? 'direkten dönen' : 'kaleciden seken', f.t, `pozisyon ${n}.${k}`); break; } if (e) break; }
}
{
  const of = (k: Kind) => CASES.filter((c) => c.kind === k), gets = (c: Case, r: Rule) => c.R[r].shots.some((x) => x[1] === c.team) || c.R[r].goal === c.team, got = (a: Case[], r: Rule) => a.filter((c) => gets(c, r)).length, sec = (a: Case[], r: Rule) => `${at(a.map((c) => c.R[r].t), 0.5).toFixed(1)}/${at(a.map((c) => c.R[r].t), 0.95).toFixed(1)}/${top(a.map((c) => c.R[r].t)).toFixed(1)}`;
  for (const k of KINDS) { const a = of(k), real = a.filter(chance); console.log(`  ${k.padEnd(16)} ${String(a.length).padStart(4)} an | son atak ${pc(a.filter((c) => c.R.yeni.side >= 0).length, a.length).padStart(6)} | düdüğe kadar oyun s (orta/%95/en çok) ${sec(a, 'eski')} → ${sec(a, 'yeni')} | düdüksüz şutu gelecek ${real.length}: ona yetişen ${got(real, 'eski')} → ${got(real, 'yeni')} | yarıda kalan vuruş ${a.filter((c) => c.R.eski.cut).length} → ${a.filter((c) => c.R.yeni.cut).length} | gol ${a.filter((c) => c.R.eski.goal >= 0).length} → ${a.filter((c) => c.R.yeni.goal >= 0).length}`); }
  const N = CASES.map((c) => c.R.yeni), live = CASES.filter((c) => chance(c) && ['orta havada', 'pas yeni çıktı', 'kaleciden seken', 'direkten dönen'].includes(c.kind)), all = CASES.flatMap((c) => [c.R.yeni, ...c.other]);
  ok('kopya maç aynı maç', twins > 0 && !twinsBad, `${twins} kez 400 adım`); ok('eski düdüğe kadar adım adım aynı oyun, zar aynı', CASES.every((c) => c.same), `${CASES.length} an`);
  ok('eski kural gerçek şansı kesiyordu, yenisi oynatıyor', got(live, 'yeni') > 0.85 * live.length && got(live, 'eski') < 0.3 * live.length, `${live.length} şanstan ${got(live, 'eski')} → ${got(live, 'yeni')}`);
  for (const t of SIDES) for (const e of ENDS) { const a = live.filter((c) => c.team === t && c.end === e); ok(`  ${t ? 'ikinci' : 'ilk'} takım, ${e > 0 ? 'sağ' : 'sol'} kaleye`, a.length > 3 && got(a, 'yeni') > 0.75 * a.length, `${a.length} şanstan ${got(a, 'eski')} → ${got(a, 'yeni')}`); }
  for (const c of live.filter((c) => !gets(c, 'yeni'))) console.log(`      kaçan: ${c.kind}, ${c.name}: ${c.R.yeni.t.toFixed(2)} s'de düdük (${c.R.yeni.last}), düdüksüz şut ${c.R.düdüksüz.shots[0][0].toFixed(2)} s`);
  ok('vuruş, avantaj, penaltı hiçbir devrede, hiçbir skorda yarıda kalmıyor', all.every((r) => !r.cut), `${CASES.filter((c) => c.R.eski.cut).length} → ${all.filter((r) => r.cut).length}`);
  ok('her biri bitiyor, tek bitiş düdüğü', all.every((r) => r.ended && (r.goal >= 0 || r.whistles.filter((n) => n > 1).length === 1)), `${all.length} bitiş`); ok('beklenmeyen duran topta ayrı düdük yok', all.every((r) => !r.dead || r.dead === 'freekick' || r.dead === 'penalty' || r.whistles.length === 1 || r.goal >= 0), `${all.filter((r) => r.dead).length} duran top`);
  ok('son atak tek takımın', N.every((r) => !r.swaps)); ok('rakibin ayağında bir adımdan fazla sürmüyor', N.every((r) => r.foe <= 1), `en çok ${top(N.map((r) => r.foe))} adım`); ok('ilk yarıda ve açık farkta gösterilmiyor', CASES.every((c) => c.other.every((r) => r.side < 0)));
  ok('kaleci tuttu: düdük', of('kaleci tuttu').every((c) => c.R.yeni.t < 0.1), `en geç ${top(of('kaleci tuttu').map((c) => c.R.yeni.t)).toFixed(2)} s`); const back = of('geri pas').map((c) => c.R.yeni.t); ok('geri pas oyunu uzatmıyor', at(back, 0.9) < 0.6, `onda dokuzu ${at(back, 0.9).toFixed(2)} s içinde bitti`);
  const free = N.filter((r) => !r.dead).map((r) => r.t), any = of('herhangi bir an'), A = any.filter((c) => c.R.yeni.side >= 0), D = A.map((c) => c.R.yeni.t); ok('tavan: duran topsuz 14 saniye', top(free) < 14, `en uzun ${top(free).toFixed(1)} s`);
  console.log(`  Sıklık: yakın skorla biten devrelerin ${pc(A.length, any.length)} kadarında son atak; süresi orta ${at(D, 0.5).toFixed(1)} s, onda dokuzu ${at(D, 0.9).toFixed(1)} s altında; gol ${any.filter((c) => c.R.eski.goal >= 0).length} → ${any.filter((c) => c.R.yeni.goal >= 0).length} / ${any.length}`);
  for (const c of live.filter((c) => c.R.eski.shots.length === 0 && c.R.yeni.goal === c.team).slice(0, 3)) console.log(`  Örnek: ${c.name}, ${c.kind}: eskiden ${c.R.eski.t.toFixed(2)} s sonra düdük, şimdi ${c.R.yeni.shots[0]?.[0].toFixed(2) ?? '-'} s'de vuruş ve gol`);
}

// ------------------------------------------------------------------ 2. a person with the ball
head('2. Tuşların başındaki');
type Way = 'kaleye gidip vuruyor' | 'duruyor' | 'geri dönüyor' | 'yana dolaşıyor'; const WAYS: readonly Way[] = ['kaleye gidip vuruyor', 'duruyor', 'geri dönüyor', 'yana dolaşıyor'];
const press = (q: Input['shoot'], on: boolean) => { q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** his buttons: with the ball he does what he has in mind, without it he runs after it */
function hand(way: Way, t: Side) {
  const I = newInput(); return (s: Sim) => {
    const b = s.ball, p = s.people.all[0].man, d = s.dir[t], has = b.owner === p, go = way === 'kaleye gidip vuruyor'; press(I.shoot, go && (I.shoot.down ? I.shoot.t < 0.3 : has && p.state === 'move' && far(s, t, p.x, p.z) < 20));
    [I.mx, I.mz] = !has ? [Math.sign(b.x - p.x), Math.sign(b.z - p.z)] : way === 'duruyor' ? [0, 0] : way === 'geri dönüyor' ? [-d, 0] : way === 'yana dolaşıyor' ? [0, Math.sin(s.now * 2) > 0 ? 1 : -1] : [d, -p.z / 25]; I.sprint = go; return I;
  };
}
{
  // up to there he runs at the goal and does not shoot; every picture is played with each of the four. In some matches he hardly ever gets there: then the next one goes on, until his side has SCENES at this end. Only their number is asked for, never what becomes of them
  const SCENES = 8, TRIES = 12, P = SIDES.flatMap((t) => ENDS.flatMap((end) => {
    const pics: { s: Sim; t: Side; end: End; seed: number }[] = [];
    for (let n = 0; n < TRIES && pics.length < SCENES; n++) {
      const seed = 300 + t + 2 * n /* his side has the kick-off in all of them */, s = match(seed, (end > 0) === (t === 0) ? 1 : -1, { human: true, seats: [t] }), run = newInput(); let last = 0; run.sprint = true;
      for (let i = 0; i < 24000 && pics.length < SCENES; i++) {
        const p = s.people.all[0].man, b = s.ball, d = s.dir[t], has = b.owner === p, set = s.set?.taker === p && s.set.ready && s.phase !== 'play'; press(run.pass, set && s.tick % 40 < 12); [run.mx, run.mz] = has || set ? [d, -p.z / 25] : [Math.sign(b.x - p.x), Math.sign(b.z - p.z)]; s.step(DT, run); s.events.length = 0; goOn(s, t);
        if (s.phase === 'play' && b.owner === p && p.idx && p.state === 'move' && p.ownT > 0.3 && i > last + 240 && deep(s, t, p.x) < 22 && deep(s, t, p.x) > 7 && Math.abs(p.z) < 16) { last = i; pics.push({ s: twin(s), t, end, seed }); }
      }
    } return pics;
  })), from = (t: Side, end: End) => P.filter((x) => x.t === t && x.end === end), go = (way: Way, old: boolean) => P.map(({ s, t }) => { const c = twin(s); up(c); if (old) before(c); return { t, r: play(c, 2400, hand(way, t)) }; });
  ok('iki takım, iki kale', SIDES.every((t) => ENDS.every((e) => from(t, e).length > 3)), `${P.length} sahne`);
  for (const t of SIDES) for (const e of ENDS) console.log(`      ${t ? 'ikinci' : 'ilk'} takım, ${e > 0 ? 'sağ' : 'sol'} kaleye: ${from(t, e).length} sahne, tohum ${[...new Set(from(t, e).map((x) => x.seed))].join(' ') || '-'}`);
  for (const way of WAYS) {
    const A = go(way, false), O = go(way, true).map((x) => x.r.t), T = A.map((x) => x.r.t), shot = A.filter((x) => x.r.shots.some((k) => k[2])).length, mates = A.filter((x) => x.r.shots.some((k) => k[1] === x.t && !k[2])).length, note = `kendi şutu ${shot}/${A.length}, arkadaşınınki ${mates}, gol ${A.filter((x) => x.r.goal === x.t).length}, düdük orta ${at(T, 0.5).toFixed(1)} en geç ${top(T).toFixed(1)} s (eskiden ${at(O, 0.5).toFixed(1)} ve ${top(O).toFixed(1)} s)`;
    if (way === 'kaleye gidip vuruyor') ok(`${way}: vuruşun sonucu görülüyor`, shot > 0.6 * A.length && A.every((x) => !x.r.cut && x.r.ended), note);
    else if (way === 'yana dolaşıyor') ok(`${way}: yedi saniyelik oyalama bitti`, at(T, 0.5) < 3.2 && top(T) < 7 && at(T, 0.5) < at(O, 0.5) && !shot, note);      // from the wing to the middle he does come nearer, so one of them may take longer
    else ok(`${way}: üç buçuk saniyede bitiyor, onun yerine kimse vurmuyor`, A.every((x) => x.r.t < 3.5 && x.r.ended) && !shot, note);      // he comes at a run: up to a second passes until he stands
  }
  // the change button goes down again and again meanwhile, and two machines are given the same
  let same = 0; for (const { s, t } of P) { const a = twin(s), b = twin(s), H = [hand('kaleye gidip vuruyor', t), hand('kaleye gidip vuruyor', t)], both = [a, b].map((c, k) => { up(c); return () => { const I = H[k](c); press(I.change, c.tick % 23 < 3); c.step(DT, I); }; }); let good = true; for (let i = 0; i < 600 && good; i++) { for (const f of both) f(); good = digest(a) === digest(b) && a.lastAttack === b.lastAttack; } if (good && a.phase !== 'play') same++; }
  ok('oyuncu değiştirerek de aynı, iki makinede her adımda', same === P.length, `${same}/${P.length} son, 600 adım`);
}

// ------------------------------------------------------------------ 3. dead balls
head('3. Duran toplar');
type Give = (s: Sim, foe: Pl, d: number) => void; type Out = { t: Side; r: Told; s: Sim; shown: number };
/** the pictures from above, some of each side at each end: the time is up, and the referee gives what happens there */
const SOME = SIDES.flatMap((t) => ENDS.flatMap((e) => FRONT.filter((f) => f.t === t && f.end === e).slice(0, 6))), each = (give: Give, act?: (s: Sim) => void): Out[] => SOME.flatMap(({ s: from, t }) => { const s = twin(from); s.events = []; up(s); act?.(s); s.step(DT, IDLE); if (s.phase !== 'play') return []; s.events.length = 0; give(s, s.nearest(1 - t, s.ball.x, s.ball.z, 1), s.dir[t]); const shown = s.lastAttack; return [{ t, r: play(s, 4000), s, shown }]; });
{
  const pen: Give = (s, foe, d) => s.rules.handball(foe, s.goalX(1 - foe.team) - d * 9, 3), foul: Give = (s, foe, d) => s.rules.handball(foe, s.goalX(1 - foe.team) - d * 22, 5), struck = (y: Out) => y.r.shots.some((k) => k[1] === y.t), done = (y: Out) => y.r.ended && !y.r.cut && (y.r.goal >= 0 || y.r.whistles.filter((n) => n > 1).length === 1), goals = (a: Out[]) => a.filter((y) => y.r.goal === y.t).length;
  for (const [name, act] of [['yakın maçta', undefined], ['ilk yarıda', (s: Sim) => { s.period = 1; }], ['açık farkta', (s: Sim) => { s.score = [4, 0]; }]] as const) { const A = each(pen, act); ok(`penaltı ${name} atılıyor, sonucu görülüyor`, A.length > 15 && A.every((y) => struck(y) && done(y)), `${A.length} kez, gol ${goals(A)}, oyun en çok ${top(A.map((y) => y.r.t)).toFixed(1)} s`); ok(`  gösterge ${act ? 'kapalı' : 'atanda'}`, A.every((y) => y.shown === (act ? -1 : y.t))); }
  const K = each(foul); ok('kale önünde faul: vuruş kullanılıyor, oynanıyor', K.length > 15 && K.every(done) && K.filter(struck).length > 0.6 * K.length, `${K.length} kez, şut ${K.filter(struck).length}, gol ${goals(K)}, oyun en çok ${top(K.map((y) => y.r.t)).toFixed(1)} s`);
  for (const [name, kind, own] of [['korner', 'corner', true], ['taç', 'throwin', true], ['aut', 'goalkick', false], ['savunanın serbest vuruşu', 'freekick', false]] as const) {
    const A = each((s, foe) => { const t = own ? ((1 - foe.team) as Side) : foe.team, x = s.goalX(1 - foe.team); s.dead(kind, t, x * (kind === 'freekick' ? 0.8 : 0.99), kind === 'throwin' ? F.HZ : kind === 'corner' ? F.HZ - 0.35 : 3, kind === 'freekick' ? 'foul' : ''); }); ok(`${name} beklenmiyor, tek düdük`, A.length > 15 && A.every((y) => y.r.ended && y.r.all < 0.8 && y.r.whistles.length === 1 && y.shown < 0), `${A.length} kez, ${top(A.map((y) => y.r.all)).toFixed(2)} s`);
  }
  // a goal in it, and what comes after: the kick-off is only for the whistle, and the next half begins afresh
  let n = 0, soon = 0, fresh = 0; for (const y of each(pen)) { const s = y.s as any; if (s.phase !== 'goal') continue; n++; while (s.phaseT < 0.7) s.step(DT, IDLE); goOn(s); const r = play(s, 1200); if (r.t < 0.1 && r.whistles.length === 1 && r.side < 0) soon++; s.next = 'extra'; s.nextHalf(); if (s.lastAttack < 0 && s.last.open && s.addT < 0 && s.time === 0) fresh++; } ok('son golün ardından doğrudan bitiş düdüğü, yeni devre tertemiz', n > 5 && soon === n && fresh === n, `${n} gol`);
}

// ------------------------------------------------------------------ 4. two machines, whole matches
head(`4. İki makine ve tam maçlar (${WHOLE})`);
{
  let same = 0, n = 0; for (const { s } of SOME) { const a = twin(s), b = twin(s); up(a); up(b); n++; let good = true; for (let i = 0; i < 900 && good; i++) { a.step(DT, IDLE); b.step(DT, IDLE); good = digest(a) === digest(b) && a.lastAttack === b.lastAttack; } if (good) same++; } ok('aynı girdiyle iki makine her adımda aynı', n > 15 && same === n, `${n} son, 900 adım`);
  const run = (seed: number, old: boolean, extra: boolean) => {
    const s = new Sim({ half: 100, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: false, extra, draw: !extra }, [0.8, 0.8]) as any, r = { goals: 0, ends: [] as { t: number; close: boolean; side: number; goal: boolean }[], cut: 0, double: 0, marks: 0 }; if (old) before(s); s.setPhase('kickoff'); let t = 0, side = -1, goal = false, whistles = 0;
    for (let i = 0; i < 90000 && s.phase !== 'full' && !s.so; i++) {
      const was = pending(s), live = s.phase === 'play', close = s.last.close; if (live && s.addT >= 0 && s.time >= s.len + s.addT) t += DT; s.step(DT, IDLE); if (s.lastAttack >= 0) side = s.lastAttack; for (const e of s.events.splice(0)) { if (e.e === 'goal') { r.goals++; if (t) goal = true; } if (e.e === 'whistle' && e.n > 1) whistles++; } r.marks = (Math.imul(r.marks, 31) + Math.round(s.ball.x * 1e6)) | 0;
      if (s.phase === 'half' || s.phase === 'full') { if (live && was) r.cut++; if (whistles !== 1) r.double++; r.ends.push({ t, close, side, goal }); t = whistles = 0; side = -1; goal = false; } if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(1 - s.lastGoal); if (s.phase === 'half') s.nextHalf();
    } return r;
  }, all = (old: boolean) => Array.from({ length: WHOLE }, (_, n) => run(5200 + n, old, n % 4 === 3)), A = all(true), B = all(false), E = B.flatMap((r) => r.ends), C = E.filter((x) => x.close), L = C.filter((x) => x.side >= 0), g = (a: typeof A) => a.reduce((n, r) => n + r.goals, 0);
  console.log(`  ${B.length} maç, ${E.length} devre sonu, yakın skorla son devre ${C.length}: son atak ${L.length} (maç başına ${(L.length / B.length).toFixed(2)}), süresi ${L.map((x) => x.t.toFixed(1)).join(' ') || '-'} s, içinde gol ${L.filter((x) => x.goal).length}`);
  ok('yarıda kalan vuruş yok, her devreye tek bitiş düdüğü', B.every((r) => !r.cut && !r.double), `${A.reduce((n, r) => n + r.cut, 0)} → ${B.reduce((n, r) => n + r.cut, 0)}`); ok('hiçbir devre sonu 14 saniyelik oyunu aşmıyor', E.every((x) => x.t < 14), `en uzun ${top(E.map((x) => x.t)).toFixed(1)} s (eskiden ${top(A.flatMap((r) => r.ends.map((x) => x.t))).toFixed(1)})`);
  ok('gol sayısı aynı düzeyde', Math.abs(g(A) - g(B)) < 2.5 * Math.sqrt(g(A) + g(B) + 1), `${g(A)} → ${g(B)}`); ok('aynı tohum, aynı maç', [0, 3].every((n) => run(5200 + n, false, n % 4 === 3).marks === B[n].marks), '2 maç, her adımda top');
}
console.log(`${bad ?`\n${bad} HATA` : '\nhepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
