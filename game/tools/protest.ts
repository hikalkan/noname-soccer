// node --experimental-transform-types tools/protest.ts [matches] - the whistle for a foul: who has something to say, when, and is it a choir?
// 1. fouls of every kind all over the pitch, given by the real rules, with the real Actors and real bones: roles, severity, starts, phases, necks 2. what comes in between: advantage, a call for the ball, cards, a replay,
// a shove, a long scene, another match, other screens 3. whole matches of the computer: the same questions at the positions they lead to 4. the match is the same with and without the picture, and what it costs.
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, hyp = Math.hypot, GAMES = +(process.argv[2] ?? 5), started = Date.now(); let bad = 0, luck = new Rng(5); Math.random = () => luck.next();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, q3 = (a: number[], d = 2) => `${at(a, 0.5).toFixed(d)} / ${at(a, 0.9).toFixed(d)} / ${at(a, 1).toFixed(d)}`, bare = (n: string) => n.replace('_M', '');
const head = (t: string) => console.log('\n' + t), check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${info}`); };

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/showpass.ts
const json = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: json('player.json'), keeper: json('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { TALK } = await import('../src/game/protest.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ somebody who watches the hands
interface Start { t: number; id: number; clip: string; /** m from the culprit */ far: number }
/** One foul. `old` = how many the rule before this one would have set off in one picture; `same` = pictures with two men in the same moment (0.15 s) of the same movement; `loop`, `ice` = a movement that began again without
 *  a pause or stood still at its end; `shoved` = the culprit has got two hands in his chest (shoulder.ts) and is busy with that, `how` = all he was in; `call` = somebody asks for the ball; `left` = hands that still complain at the restart, `rush` = the most men who found something else to do in one of its first pictures */
interface Case { by: Pl; on: Pl; sev: number; card: number; kind: string; late: number; whistle: number; starts: Start[]; most: number; old: number; same: number; loop: number; ice: number; shoved: boolean; how: Set<string>; call: number; left: number; rush: number; talk: Map<number, number>; time: number }
const PROTEST = /^(g_protest|g_head|p_loose)/;
class Eye {
  cases: Case[] = []; /** complaints while play goes on */ early = 0; private now: Case | null = null; private was: { n: string; t: number }[] = []; private set: any = null; private after = 0; private asked = false;
  look(s: Sim, A: any) {
    const drawn = s.ps.map((p) => (p.state === 'move' && !p.off && !p.leap && !p.trap ? { n: A.ges[p.id].n as string, t: A.ges[p.id].t as number } : { n: '', t: 0 })), was = this.was; this.was = drawn;
    if (s.phase === 'play' && !s.so) { this.now = null; for (const d of drawn) if (PROTEST.test(d.n)) this.early++; return; }
    const W = s.foul; if (s.phase === 'dead' && s.set?.why === 'foul' && W) {
      if (this.set !== s.set) { this.set = s.set; this.asked = false; this.after = 0; this.now = { by: W.by, on: W.on, sev: W.sev, card: s.shown, kind: s.set.kind, late: s.now - s.phaseT - W.t, whistle: s.now - s.phaseT, starts: [], most: 0, old: 0, same: 0, loop: 0, ice: 0, shoved: false, how: new Set(), call: 0, left: 0, rush: 0, talk: new Map(), time: 0 }; this.cases.push(this.now); }
      const c = this.now!, t = s.now - c.whistle, up = drawn.map((d, i) => ({ ...d, foul: A.ges[i].foul })).filter((d) => d.n); c.time = t; if (c.by.state === 'emote') c.shoved = true; c.how.add(`${c.by.state}${c.by.clip ? ':' + c.by.clip : ''}${c.by.leap ? '+leap' : ''}${c.by.trap ? '+trap' : ''}`); c.most = Math.max(c.most, up.length);
      if (!this.asked && s.now - W.t > 0.3) { this.asked = true; c.old = s.ps.filter((p) => p.state === 'move' && (p === W.by || (p.team === W.on.team && p !== W.on && hyp(p.x - W.by.x, p.z - W.by.z) < 13))).length; }
      drawn.forEach((d, i) => { const w = was[i]; if (!d.n) return; if (d.n !== w?.n || d.t < w.t - 1e-6) { if (d.n === w?.n) c.loop++; c.starts.push({ t, id: i, clip: bare(d.n), far: hyp(s.ps[i].x - c.by.x, s.ps[i].z - c.by.z) }); } else c.talk.set(i, (c.talk.get(i) ?? 0) + 1); if (d.t > CLIPS[d.n].dur + 0.1) c.ice++; if (t > TALK.HUSH[1] + 0.05 && (bare(d.n) === 'g_call' || A.ges[i].ask)) c.call++; });
      if (up.some((d, i) => up.some((e, j) => j < i && (d.foul || e.foul) /* what two of them were in before the whistle is not its business */ && bare(d.n) === bare(e.n) && Math.abs(d.t - e.t) < 0.15))) c.same++;
    } else if (this.now && s.phase === 'setpiece' && this.after++ < 60) { const c = this.now; if (this.after === 1) c.left = drawn.filter((d, i) => (d.n && d.n === was[i]?.n) || A.ges[i].foul).length; c.rush = Math.max(c.rush, drawn.filter((d, i) => d.n && d.n !== was[i]?.n).length); }
  }
}
/** the most who begin within a tenth of a second */
const choir = (c: Case) => Math.max(0, ...c.starts.map((a) => c.starts.filter((b) => b.t >= a.t - 1e-6 && b.t < a.t + 0.1).length)), said = (c: Case, p: Pl) => c.starts.find((s) => s.id === p.id)?.clip ?? '', sum = (L: Case[], f: (c: Case) => number) => L.reduce((a, c) => a + f(c), 0);
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

// ------------------------------------------------------------------ one foul, made to measure
type Place = 'orta' | 'çizgi' | 'köşe' | 'ceza';
interface Plan { seed: number; place: Place; /** who is fouled */ side: 0 | 1; sev: number; /** he loses his feet */ falls?: boolean; /** one of his side has the ball in front of him */ flows?: boolean; /** with the rule before this one */ old?: boolean }
/** the rule before this one: 0.3 s after the foul all of them at once, over and over again, with their eyes on the ball */
class Before {
  time = 0; acts = []; private from = new Map<number, number>();
  read(S: Sim, p: Pl, t: number) { const W = S.foul; if (S.phase !== 'dead' || S.set?.why !== 'foul' || !W) return null; if (S.now - W.t <= 0.3 || !(p === W.by || (p.team === W.on.team && p !== W.on && hyp(p.x - W.by.x, p.z - W.by.z) < 13))) return ''; const n = p === W.by || p.id % 3 ? 'g_protest' : 'g_shout'; if (!this.from.has(p.id)) this.from.set(p.id, t); this.time = (t - this.from.get(p.id)!) % CLIPS[n].dur; return n; }
  hush() { return Infinity; }
  step() {}
}
interface Stage { s: any; A: any; e: Eye; by: Pl; on: Pl; time: number; acc: number }
/** A match that has been going for a while, moved to where the foul is to be. Then the referee sees a contact that is worth `sev`: free kick, penalty, card and advantage are his own decisions */
function stage(o: Plan): Stage {
  luck = new Rng(o.seed); const s: any = new Sim({ half: 600, difficulty: 0.76, seed: o.seed, human: false, style: STYLES[o.seed % 5] }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), b = s.ball; if (o.old) A.protest = new Before(); s.setPhase('kickoff');
  for (let n = 0; n < 60 * 40 && !(n > 60 * 7 && s.phase === 'play' && b.owner?.idx); n++) { s.step(DT, I); s.events.length = 0; usher(s); }
  const near = (t: number, not: Pl | null, q: { x: number; z: number }) => (s.mates(t) as Pl[]).filter((p) => p.idx && p !== not).sort((a, c) => hyp(a.x - q.x, a.z - q.z) - hyp(c.x - q.x, c.z - q.z)), on = near(o.side, null, b)[0], by = near(1 - o.side, null, on)[0], d = s.dir[o.side];
  const [X, Z] = { orta: [2, 3], çizgi: [-14 * d, F.HZ - 1.5], köşe: [(F.HX - 4) * d, F.HZ - 5], ceza: [(F.HX - 9) * d, 4] }[o.place], dx = X - on.x, dz = Z - on.z, put = (p: any) => { p.x = Math.max(-F.HX + 1, Math.min(F.HX - 1, p.x + dx)); p.z = Math.max(-F.HZ + 1, Math.min(F.HZ - 1, p.z + dz)); };
  for (const p of [...s.ps, s.refs[0]]) if (p.idx !== 0) put(p); for (const p of [by, on]) { s.resetTo(p); p.yellow = p.fouls = 0; } by.x = on.x - 0.8 * d; by.z = on.z + 0.3; by.face = on.face = d > 0 ? Math.PI / 2 : -Math.PI / 2; s.putBall(on.x + d, on.z);
  const pal = near(o.side, on, on)[0]; if (o.flows) { pal.x = on.x + 6 * d; pal.z = on.z - 5; s.resetTo(pal); s.putBall(pal.x, pal.z); s.gain(pal); } else { b.owner = by; b.last = by; b.lastTeam = by.team; }
  A.sync(true); const S: Stage = { s, A, e: new Eye(), by, on, time: 0, acc: 0 }; for (let i = 0; i < 20; i++) A.update(DT, 1, CAM, (S.time += DT), 900);
  s.knock(on, on.vx, on.vz, o.falls ? 0.6 : 0.3, false, by); const old = s.rng.s, noise = (s.rng.next() - 0.5) * 0.34; s.rng.s = old; s.rules.contact(by, on, { ball: false, speed: 7 + (o.sev - 0.24 - noise) / 0.05, behind: false, late: false, slide: false }); s.events.length = 0; return S;
}
/** pictures of `dt` seconds for `sec` of the match, like app.ts: steps first, then what lies between the last two of them. `held` = a scene holds the restart back */
function film(S: Stage, sec: number, o: { dt?: number; held?: boolean; see?: (S: Stage) => void; until?: (s: any) => boolean; rec?: boolean } = {}) {
  const { s, A, e } = S, I = newInput(), dt = o.dt ?? DT; for (let t = 0; t < sec - 1e-9 && !o.until?.(s); t += dt) {
    S.acc += dt; while (S.acc >= DT - 1e-9) { S.acc -= DT; A.prev(); if (o.held && s.phase === 'dead') s.phaseT = 0; const was = s.phase; s.step(DT, I); s.events.length = 0; if (was === 'dead' && s.phase === 'setpiece') A.sync(true); if (o.rec) A.record(); }
    A.update(dt, Math.max(0, S.acc) * 60, CAM, (S.time += dt), 900); e.look(s, A); o.see?.(S);
  }
}
const restart = (s: any) => s.phase === 'play', PLACES: Place[] = ['orta', 'çizgi', 'köşe', 'ceza'], SEV = [0.47, 0.78, 1.12];

// ------------------------------------------------------------------ 1. every kind of foul, everywhere
head('1. HER YERDE, HER ŞİDDETTE  (gerçek kural, gerçek oyuncular ve iskelet)');
{
  /** degrees: head against chest, how far from the referee it ends up when he can be seen, and how fast it goes; m/s of a hand against the hips, and `spun` = of everybody the simulation has turned round in a single step, for 0.4 s, whether he still complains or not; `top` = whose hand was the fastest, and in what */
  const bones = () => ({ neck: [] as number[], miss: [] as number[], pace: [] as number[], hand: [] as number[], spun: [] as number[], slack: [] as number[], top: { v: 0, what: '' } }), was = bones(), is = bones(), L: (Case & { place: Place; falls: boolean; lvl: number })[] = [];
  const see = ({ neck, miss, pace, hand, spun, slack, top } = is) => { let old: { y: number; h: THREE.Vector3[]; f: number; cut: number }[] = []; return ({ s, A, by, on }: Stage) => { if (s.phase !== 'dead') { old = []; return; } old = s.ps.map((p: Pl) => {
    const a = A.a[p.id], R = a.view.rig, J = R.idx, yaw = (k: string) => { const v = new V3(0, 0, 1).applyQuaternion(R.wq[J[k]]); return Math.atan2(v.x, v.z); }, y = yaw('head'), hip = A.joint(a, J.hips, new V3()), h = ['handL', 'handR'].map((k) => (A.joint(a, J[k], new V3()) as THREE.Vector3).sub(hip)), w = old[p.id], g = A.ges[p.id], c = A.protest.acts[p.id]; if (p.state !== 'move' || p.off) return undefined;
    const world = y + a.view.root.rotation.y /* the simulation may face him another way from one step to the next, his head stays */;
    const m = w ? Math.max(...h.map((q, i) => q.distanceTo(w.h[i]))) / DT : 0, cut = w && Math.abs(wrap(p.face - w.f)) > TALK.SPUN ? s.phaseT : w?.cut ?? -9; if (w && s.phaseT - cut < 0.4) spun.push(m);
    if (g.n && g.foul) { neck.push(Math.abs(wrap(y - yaw('chest'))) * 57.3); slack.push(Math.abs(A.slack[p.id]?.f ?? 0)); if (w) { const v = (Math.abs(wrap(world - w.y)) / DT) * 57.3; pace.push(v); hand.push(m); if (m > top.v) { top.v = m; top.what = `${p === by ? 'ihlali yapan' : p === on ? 'mağdur' : 'başkası'}, ${g.n} ${g.t.toFixed(2)}${p.leap ? ', atlarken' : ''}${cut > 0 ? `, tek adımda döndürüldükten ${(s.phaseT - cut).toFixed(2)} sn sonra` : ''}, düdükten ${s.phaseT.toFixed(2)} sn sonra, koşu ${hyp(p.vx, p.vz).toFixed(1)}`; } }
      if (c?.eyes && c.who !== 'on' && g.t > 0.35) { const r = s.refs[0], a0 = wrap(Math.atan2(r.x - p.x, r.z - p.z) - a.view.root.rotation.y); if (Math.abs(a0) < 0.9) miss.push(Math.abs(wrap(a0 - y)) * 57.3); } }
    return { y: world, h, f: p.face, cut }; }); }; };
  for (const place of PLACES) for (const side of [0, 1] as const) SEV.forEach((sev, lvl) => { for (const falls of [false, true]) { const plan = { seed: 60 + L.length, place, side, sev, falls }, S = stage(plan); film(stage({ ...plan, old: true }), 5, { see: see(was), until: restart }); film(S, 5, { see: see(), until: restart }); const c = S.e.cases[0]; if (c) L.push({ ...c, place, falls, lvl }); else check(`düdük: ${place} ${sev}`, false); } });
  const kinds = (p: Place) => [...new Set(L.filter((c) => c.place === p).map((c) => c.kind))].join(', '); check('düdük her yerde kuralın dediği gibi', L.length === 48 && PLACES.every((p) => kinds(p) === (p === 'ceza' ? 'penalty' : 'freekick')), PLACES.map((p) => `${p}: ${kinds(p)}`).join(', '));
  console.log(`       aynı karede başlayan (önceki kural): ${q3(L.map((c) => c.old), 0)}   aynı 0.1 sn içinde başlayan (şimdi): ${q3(L.map(choir), 0)}`);
  check('hiçbir yerde iki kişi birlikte başlamıyor', L.every((c) => choir(c) <= 1)); check('aynı hareketin aynı anında iki kişi yok, kare', sum(L, (c) => c.same) === 0); check('başa saran ya da sonunda donan hareket yok', sum(L, (c) => c.loop + c.ice) === 0); check('herkes düdükten sonra kendi zamanında, sn (orta/%90/en geç)', at(L.flatMap((c) => c.starts.map((s) => s.t)), 0) > 0.15, q3(L.flatMap((c) => c.starts.map((s) => s.t))));
  const word = (c: (typeof L)[0]) => (c.card || c.lvl === 2 ? 'g_head' : c.lvl || c.kind === 'penalty' ? 'g_protest' : 'g_open'), /** nobody has pushed him, nor did he have to jump over the man on the ground */ free = L.filter((c) => !c.shoved && !c.by.off && ![...c.how].some((h) => h.includes('+leap'))), odd = free.filter((c) => said(c, c.by) !== word(c));
  check('ihlali yapan: hafifte açılan kollar, sertte savunma, ağırda eller başta', free.length > 30 && !odd.length && new Set(free.map(word)).size === 3, odd.length ? odd.map((c) => `${c.place} ${c.sev.toFixed(2)} kart ${c.card}: ${said(c, c.by) || 'yok'} (${[...c.how].join(' ')})`).join(', ') : `${free.length} kez, itilen ya da atlayan ${L.length - free.length}`); check('  hafif faul penaltıysa sert sayılıyor', free.some((c) => !c.lvl && c.kind === 'penalty') && free.some((c) => !c.lvl && c.kind !== 'penalty'));
  const friends = (c: Case) => c.starts.filter((s) => s.id !== c.on.id && Math.floor(s.id / 11) === c.on.team && s.far < 13).length, mean = (l: number) => { const M = L.filter((c) => c.lvl === l); return sum(M, friends) / M.length; }; check('ne kadar ağırsa o kadar çok arkadaşı konuşuyor', mean(0) < mean(1) && mean(1) <= mean(2) && mean(0) <= 1.6, [0, 1, 2].map((l) => mean(l).toFixed(1)).join(' / '));
  const up = L.filter((c) => !c.falls && said(c, c.on)); check('mağdur ayaktaysa kendi tavrı var, yerdeyse eli kalkmıyor', up.length > 8 && up.every((c) => !['g_open', 'g_protest', 'g_head'].includes(said(c, c.on))) && L.every((c) => !c.falls || c.sev < 0.62 || !said(c, c.on) || c.starts.find((s) => s.id === c.on.id)!.t > 0.6), `${up.length} kez, ${[...new Set(up.map((c) => said(c, c.on)))].join(', ')}`);
  const away = L.flatMap((c) => c.starts.filter((s) => s.far > TALK.NEAR[2])), n = sum(L, (c) => c.starts.length); check('uzaktakiler itiraz etmiyor, seyrek ve sakin', away.every((s) => /g_(hips|wipe|clap)/.test(s.clip)) && away.length < L.length * 2, `${away.length} / ${n}`); check('aynı anda konuşan, en çok', Math.max(...L.map((c) => c.most)) <= 7, q3(L.map((c) => c.most), 0));
  check('duran top başlarken itiraz bitmiş, yeni bir koro da yok', sum(L, (c) => c.left) === 0 && Math.max(...L.map((c) => c.rush)) <= 2, `aynı karede en çok ${Math.max(...L.map((c) => c.rush))}`);
  const two = (f: (b: ReturnType<typeof bones>) => string) => `önce ${f(was)}, şimdi ${f(is)}`; check('baş göğsün önünde, doğal sınırda, derece', at(is.neck, 1) < 80, two((b) => q3(b.neck, 0))); check('görebildiği hakeme bakıyor, derece', is.miss.length > 50 && at(is.miss, 0.5) < 20, `${q3(is.miss, 0)}, ${is.miss.length} kare`);
  check('baş savrulmuyor: boyun sınırında, öncekinden hızlı değil, derece/sn', at(is.pace, 0.98) < 640 && at(is.pace, 1) <= at(was.pace, 1), two((b) => `${q3(b.pace, 0)} (%98 ${at(b.pace, 0.98).toFixed(0)})`)); check('el savrulmuyor, m/s', at(is.hand, 1) < 14, two((b) => q3(b.hand, 1))); check('gövde itiraz için döndürülmüyor', at(is.slack, 1) < 1e-6);
  check('  tek adımda döndürülenin eli de, jesti bitmiş olsa bile, m/s', is.spun.length > 0 && at(is.spun, 1) < 14, two((b) => `${q3(b.spun, 1)} (${b.spun.length} kare)`)); console.log(`       en hızlı el, önce: ${was.top.what}\n       en hızlı el, şimdi: ${is.top.what}`);
}

// ------------------------------------------------------------------ 2. what comes in between
head('2. ARAYA GİRENLER');
{
  // advantage
  const back: Case[] = []; let on = 0, over = 0, early = 0; for (let i = 0; i < 24; i++) { const S = stage({ seed: 300 + i, place: 'orta', side: (i % 2) as 0 | 1, sev: SEV[i % 2], flows: true }), { s } = S; if (!s.rules.adv) continue; on++; if (i % 4 > 1) film(S, 0.5 + (i % 5) * 0.3, { until: () => !s.rules.adv }); if (i % 4 > 1 && s.rules.adv && s.phase === 'play') { const foe = s.ps[S.by.team * 11 + 6]; s.resetTo(foe); foe.x = s.ball.x; foe.z = s.ball.z; s.ball.owner = null; s.gain(foe); } film(S, 5, { until: () => (s.phase === 'play' && !s.rules.adv) || s.phase === 'setpiece' || s.phase === 'goal' }); early += S.e.early; if (S.e.cases.length) back.push(...S.e.cases.filter((c) => c.late > 0.05)); else over++; }
  check('avantaj sürerken ve sonuç verince kimse itiraz etmiyor', on > 10 && over > 0 && early === 0, `${on} avantaj, ${over} sonuç verdi`); const first = back.map((c) => c.starts[0]?.t ?? 9); check('geri dönülünce süre fauldan değil düdükten sayılıyor', back.length > 3 && first.every((t) => t > 0.1) && back.every((c) => choir(c) <= 1), `${back.length} kez, faul ${q3(back.map((c) => c.late))} sn önce, ilk hareket en erken ${at(first, 0).toFixed(2)}`);
}
{
  // hands that were up for the ball when the whistle goes
  const S = stage({ seed: 71, place: 'orta', side: 0, sev: 0.78 }), { A, s } = S, who = s.ps.filter((p: Pl) => p.idx && p !== S.by && p !== S.on && p.state === 'move').slice(0, 6); who.forEach((p: Pl, i: number) => { Object.assign(A.ges[p.id], { n: i % 2 ? 'g_call' : 'g_open_M', t: 0.3 + i * 0.05, ask: i === 0 }); }); const down: number[] = [], up = new Set(who); film(S, 1.2, { see: () => { for (const p of up) { const g = A.ges[(p as Pl).id]; if (!g.n || g.foul) { up.delete(p); down.push(s.now - S.e.cases[0].whistle); } } } });
  check('kalkmış pas çağrısı düdükle iniyor, hepsi birden değil, sn', up.size === 0 && at(down, 1) <= TALK.HUSH[1] + 2 * DT && new Set(down.map((t) => t.toFixed(2))).size >= 4 && S.e.cases[0].call === 0, down.map((t) => t.toFixed(2)).join(', '));
}
{
  // cards: a red one walks off, a yellow one is put into a scene of its own by app.ts
  const S = stage({ seed: 81, place: 'orta', side: 0, sev: 1.6 }); let his = 0; film(S, 4, { held: true, see: () => { if (S.by.off && S.A.ges[S.by.id].n) his++; } }); check('kırmızı: çıkan oyuncu itiraz jestine geri dönmüyor', S.by.off && his === 0 && S.e.cases[0].card === 2 && S.e.cases[0].starts.length > 1, `${S.e.cases[0].starts.length} hareket`);
  const Y = stage({ seed: 82, place: 'orta', side: 1, sev: 1.12 }); film(Y, 1.5, { held: true }); const p = Y.by, c = Y.e.cases[0], own = said(c, p); Y.s.resetPl(p); p.state = 'emote'; p.clip = 'g_protest'; film(Y, 2, { held: true }); Y.s.resetPl(p); const n = c.starts.length, t0 = c.time; film(Y, 1.2, { held: true }); check('sarı: kart sahnesinden dönen, yarım kalan hareketi sürdürmüyor', c.card === 1 && own === 'g_head' && !c.starts.slice(n).some((s) => s.id === p.id && s.t < t0 + 0.14) && c.loop === 0, `önce ${own}`);
}
{
  // a shove in the middle of it
  const S = stage({ seed: 91, place: 'orta', side: 0, sev: 0.78 }), { s, A } = S; let p: Pl | null = null; film(S, 3, { held: true, until: () => { p = s.ps.find((q: Pl) => A.ges[q.id].foul && A.ges[q.id].n && A.ges[q.id].t > 0.4) ?? null; return !!p; } }); s.setState(p!, 'emote', 'push'); film(S, 0.6, { held: true }); s.resetPl(p!); let again = 0; film(S, 1.2, { held: true, see: () => { if (A.ges[p!.id].n) again++; } }); check('itilip kakılan, ortasından devam etmiyor', !!p && again === 0);
}
{
  // a replay in between: no step of the match, and pictures from the tape
  const run = (tape: boolean) => { const S = stage({ seed: 95, place: 'çizgi', side: 1, sev: 1.12 }); film(S, 0.8, { rec: true, held: true }); if (tape) for (let i = 0; i < 160; i++) S.A.play(0.6 - i * 0.003, CAM, 900); film(S, 2.5, { rec: true, held: true }); return S.e.cases[0].starts.map((x) => `${x.id} ${x.clip} ${x.t.toFixed(3)}`).join(); }, a = run(false); check('tekrar araya girince kaldığı yerden, aynı sırayla', a.length > 20 && a === run(true));
}
{
  // a scene of eight seconds
  const L = Array.from({ length: 6 }, (_, i) => { const S = stage({ seed: 110 + i, place: PLACES[i % 4], side: (i % 2) as 0 | 1, sev: SEV[i % 3] }); film(S, 8, { held: true }); return S.e.cases[0]; }), busy = L.map((c) => (c.talk.get(c.by.id) ?? 0) / (c.time * 60)), twice = L.filter((c) => c.starts.filter((s) => s.id === c.by.id).length > 1).length;
  check('uzun sahnede: tek ses, sarma ve donma yok', L.every((c) => choir(c) <= 1 && !c.same && !c.loop && !c.ice), `en çok ${Math.max(...L.map((c) => c.most))} kişi`); check('  ihlali yapan ara sıra yine kollarını açıyor, durmadan değil', twice >= 4 && at(busy, 1) < 0.7, `${twice}/6, zamanın ${q3(busy)}`);
}
{
  // leaves the match in the middle of it and begins another one with the same bodies
  const S = stage({ seed: 121, place: 'orta', side: 0, sev: 1.12 }); film(S, 0.9, { held: true }); const { A } = S, before = A.ges.filter((g: any) => g.foul && g.n).length; const s: any = new Sim({ half: 600, difficulty: 0.76, seed: 9, human: false }, [0.8, 0.8]); s.setPhase('kickoff'); A.sim = s; A.sync(true); S.s = s; film(S, DT); const after = A.ges.filter((g: any) => g.n && g.t > 0 /* one of his own may begin in this picture */).length; check('yeni maçta eski itirazdan iz yok', before > 0 && after === 0, `${before} → ${after}`);
}
{
  const run = (hz: number) => { const S = stage({ seed: 131, place: 'orta', side: 1, sev: 1.12 }); film(S, 1.3, { dt: 1 / hz }); return S.e.cases[0].starts; }, A = run(60), R = [30, 144].map((hz) => run(hz)); check('30, 60 ve 144 Hz ekranda aynı sıra, en çok bir iki kare fark', A.length > 2 && R.every((r) => r.length === A.length && r.every((s, i) => s.id === A[i].id && s.clip === A[i].clip && Math.abs(s.t - A[i].t) < 0.07)), [A, ...R].map((L) => L.map((s) => `${s.clip} ${s.t.toFixed(2)}`).join(', ')).filter((l, i, all) => all.indexOf(l) === i).join(' | '));
  // what has been settled, not what a picture happens to show of it: nothing may depend on the screen at all
  const settled = (i: number, hz: number) => { const S = stage({ seed: 160 + i, place: PLACES[i % 4], side: (i % 2) as 0 | 1, sev: SEV[2 - (i % 3)], falls: i % 4 > 1 }); film(S, 1.3, { dt: 1 / hz }); return JSON.stringify(S.A.protest.acts.map((a: any) => a && [a.who, a.n, a.clip, a.from, a.due])); }, odd = Array.from({ length: 6 }, (_, i) => i).filter((i) => { const own = settled(i, 60); return [30, 144].some((hz) => settled(i, hz) !== own); });
  check('  altı ayrı faulde kim, ne, hangi adımda: her ekranda birebir aynı', !odd.length, odd.length ? `farklı: ${odd.join(', ')}` : '');
}

// ------------------------------------------------------------------ 3. whole matches
/** the part of a picture that decides what everybody does, without his bones */
const draw = (s: Sim, A: any) => { const b = s.ball; for (const g of A.ges) if (g.n) g.t += DT; else g.wait -= DT; A.ball.set(b.x, b.y, b.z); for (const p of s.ps) if (!p.off) A.read(p, A.cue, 1); };
/** a referee who has had enough: every few seconds he sees a foul where a rival is next to the man on the ball, wherever the match has led them. What comes of it the rules decide */
const strict = () => { let next = 4; return (s: any) => { const o = s.ball.owner; if (s.phase !== 'play' || s.so || s.rules.adv || !o?.idx || s.now < next) return; const q = s.ps.find((p: Pl) => p.team !== o.team && p.idx && !p.off && p.state === 'move' && hyp(p.x - o.x, p.z - o.z) < 2.2); if (!q) return; next = s.now + 5; const hard = luck.next(); if (hard > 0.5) s.knock(o, o.vx, o.vz, 0.3 + 0.4 * hard, false, q); s.rules.contact(q, o, { ball: false, speed: 7 + 20 * hard, behind: false, late: true, slide: false }); }; };
function match(seed: number, look: ((s: Sim, A: any) => void) | null, each?: (s: Sim) => void) { luck = new Rng(seed); const s = new Sim({ half: 100, difficulty: [0.5, 0.76, 0.95][seed % 3], seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(), A: any = look ? new Actors(s, TEAM, TEAM) : null; s.setPhase('kickoff'); for (let n = 0; n < 60 * 500 && s.phase !== 'full' && !s.so; n++) { A?.prev(); s.step(DT, I); if (A) { draw(s, A); look!(s, A); } each?.(s); s.events.length = 0; usher(s); } return s; }
head(`3. ${GAMES} MAÇ, BİLGİSAYARLAR ARASINDA`);
{
  const L: Case[] = []; let early = 0; for (let i = 0; i < GAMES; i++) { const e = new Eye(); match(500 + i, (s, A) => e.look(s, A), strict()); L.push(...e.cases); early += e.early; }
  const T = L.flatMap((c) => c.starts.map((s) => s.t)), n = (f: (c: Case) => boolean) => L.filter(f).length; console.log(`       ${L.length} düdük: ${n((c) => c.kind === 'penalty')} penaltı, ${n((c) => c.card === 1)} sarı, ${n((c) => c.card === 2)} kırmızı, ${n((c) => c.late > 0.05)} avantajdan dönüş; şiddet ${q3(L.map((c) => c.sev))}`);
  console.log(`       aynı karede başlayan (önceki kural): ${q3(L.map((c) => c.old), 0)}   aynı 0.1 sn içinde başlayan (şimdi): ${q3(L.map(choir), 0)}`); check('yeterince faul, her türden', L.length >= GAMES * 10 && n((c) => c.kind === 'penalty') > 0 && n((c) => c.card === 1) > 0 && n((c) => c.late > 0.05) > 0); check('birlikte başlayan, aynı anda aynı harekette olan yok', L.every((c) => choir(c) <= 1 && !c.same)); check('sarma, donma, pas çağrısı, oyun sürerken itiraz yok', sum(L, (c) => c.loop + c.ice + c.call) === 0 && early === 0, `${sum(L, (c) => c.loop)} / ${sum(L, (c) => c.ice)} / ${sum(L, (c) => c.call)} / ${early}`); check('duran topa taşan itiraz ve toplu yeni jest yok', sum(L, (c) => c.left) === 0 && Math.max(...L.map((c) => c.rush)) <= 2, `aynı karede en çok ${Math.max(...L.map((c) => c.rush))}`); check('başlangıçlar dağılıyor, sn', at(T, 0.9) - at(T, 0.1) > 0.4, `${q3(T)}, düdük başına ${(T.length / L.length).toFixed(1)}`);
}

// ------------------------------------------------------------------ 4. the match is not touched
head('4. MAÇ AYNI, MALİYET');
{
  const print = (seed: number, seen: boolean) => { let h = 2166136261; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }; const s = match(seed, seen ? () => {} : null, (s) => { const b = s.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vz, s.rng.s]) add(v); for (const p of s.ps) { add(p.x); add(p.z); add(p.face); add(p.t); } }); return `${h.toString(16)} ${s.tick}`; }, P = [601, 602].map((n) => [print(n, false), print(n, true)]); check('resimle ve resimsiz adım adım aynı maç', P.every(([a, b]) => a === b), P.map((p) => p[0]).join(', '));
  const ms: number[] = []; for (let i = 0; i < 4; i++) { const S = stage({ seed: 140 + i, place: 'orta', side: 0, sev: 1.12 }), Q = S.A.protest, read = Q.read.bind(Q); let sumMs = 0; Q.read = (...a: any[]) => { const t = performance.now(), r = read(...a); sumMs += performance.now() - t; return r; }; film(S, 1.3, { see: () => { ms.push(sumMs); sumMs = 0; } }); } check('ucuz: 22 kişi, kare başına', at(ms, 0.5) < 0.1, `orta ${(at(ms, 0.5) * 1000).toFixed(0)} µs, %99 ${(at(ms, 0.99) * 1000).toFixed(0)} µs`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
