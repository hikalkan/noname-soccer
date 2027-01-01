// node --experimental-transform-types tools/flightbeat.ts - şuttan temasa ekranın saati (src/game/flightbeat.ts), tarayıcısız: canlı oyunda şut yüzünden bir an bile yavaşlıyor ya da duruyor mu, vuruşta, yolda, kale önünde, direkte, eldivende; önce tek tek, sonra gerçek maçların bütün şutlarında, 30, 60 ve 144 karede; yeterince yumuşak temas görülene kadar maç oynanır (8-48). Aynı tohumla hep aynı sonuç
// ÖNCE = app.ts'nin bu modülden önceki sayıları, yalnız karşılaştırmak için. "Kayıp" = ekranda geçen sürenin maçta geçenden fazlası
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import type { Clock } from '../src/game/actors.ts';
import { F } from '../src/game/field.ts';
import { FlightBeat, type Meets } from '../src/game/flightbeat.ts';
import { GoalBeat, HOLD } from '../src/game/goalbeat.ts';
import { inNet } from '../src/game/mouth.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind } from '../src/game/types.ts';
import { Fx } from '../src/render/fx.ts';

const dice = new Rng(5); Math.random = () => dice.next(); const T0 = Date.now(), DT = 1 / 60, HZ = [30, 60, 144]; let bad = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r2 = (x: number) => +x.toFixed(2), ms = (x: number) => Math.round(x * 1000), top = (a: number[]) => Math.max(0, ...a), low = (a: number[]) => Math.min(9, ...a), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView {}' } : next(u, c)) });
const { blow, pass } = await import('../src/game/actors.ts');

// ------------------------------------------------------------------ the clock of Game.advance(), and who winds it
type Rule = 'önce' | 'şimdi';
const ON: Partial<Record<Ev['e'], Meets>> = { post: 'wood', save: 'glove', block: 'body', net: 'net' }, SHOTS = new Set<KickKind>(['shot', 'volley', 'bicycle', 'header', 'chip']);
class Watch implements Clock {
  acc = 0; ts = 1; tsWant = 1; stop = 0; slow = 0; due = 0; time = 0; /** s the match is behind the screen */ lag = 0; private beat = new FlightBeat(this);
  constructor(readonly rule: Rule, readonly hz: number) {}
  /** one picture, `step` = one step of the match and what the clock hears of it */
  picture(step: () => void) { const dt = 1 / this.hz; this.time += dt; let sdt = pass(this, dt); this.acc += Math.min(sdt, 0.1); for (let n = 0; this.acc >= DT && n < 7; n++) { this.acc -= DT; const was = this.stop; step(); sdt -= blow(this, was); } this.lag += dt - sdt; }
  private set(stop: number, slow = 0, want = 1) { this.stop = Math.max(this.stop, stop); if (slow) { this.slow = slow; this.tsWant = want; } }
  clean() { if (this.rule === 'önce') this.set(0.05); }
  strike(kind: KickKind, hot: boolean) { if (this.rule === 'şimdi') this.beat.strike(); else if (hot) this.set(0.11, 0.42, 0.32); else if (kind === 'chip') this.set(0, 0.5, 0.5); else if (kind === 'bicycle') this.set(0, 0.55, 0.35); }
  meets(on: Meets, v: number, hot: boolean) { if (this.rule === 'şimdi') this.beat.meets(on, v); else if (on === 'wood') this.set(0.07, 0.5, 0.4); else if (on === 'glove') this.set(hot ? 0.12 : 0.05); else if (on === 'body') this.set(hot ? 0.07 : 0.035); }
  /** a good shot was slowed down once more in front of goal */
  mouth() { if (this.rule === 'önce') { this.slow = Math.max(this.slow, 0.24); this.tsWant = 0.36; } }
  /** a hard one that comes out again; how a goal is paced is measured in tools/goalbeat.ts */ curve: GoalBeat | null = null;
  goal() { if (this.rule === 'önce') { this.stop = 0.13; this.slow = 1.1; this.tsWant = 0.3; return; } this.stop = HOLD; this.slow = 0; this.tsWant = 1; this.curve = new GoalBeat({ meets: 0.05, tight: 0.083, leaves: 0.13, back: 0.4, hard: 0.9, out: 8 }, 1.35); }
  /** what else app.ts does to the clock in the middle of play: somebody has been beaten, a hard tackle. `flying` = a shot is on its way meanwhile */
  beaten() { this.slow = 0.26; this.tsWant = 0.42; }
  tackled(flying: boolean) { if (this.rule === 'önce' || !flying) this.stop = Math.max(this.stop, 0.06); }
}
/** half a second of match, then `what` happens in one step. Seconds lost to it, pictures held, and seconds until the match runs at full pace again */
function once(rule: Rule, hz: number, what: (c: Watch) => void, sec = 2) {
  const c = new Watch(rule, hz); let n = 0, held = 0, back = 0, at = 0; while (!at || c.time < at + sec) { c.picture(() => { if (++n === 30) { what(c); at = c.time; } }); if (at && c.ts < 0.05) held++; if (at && c.ts < 0.95) back = c.time - at; } return { lost: c.lag, held, back };
}

// ------------------------------------------------------------------
console.log('\n1. VURUŞ');
/** no time lost at all, s: what is left is the rounding of the sums */ const NONE = 1e-6;
const STRIKES: [string, (c: Watch) => void][] = [['sıradan şut', (c) => c.strike('shot', false)], ['tam isabet', (c) => { c.clean(); c.strike('shot', false); }], ['fırtına', (c) => c.strike('shot', true)], ['kafa', (c) => c.strike('header', false)], ['aşırtma', (c) => c.strike('chip', false)], ['röveşata', (c) => c.strike('bicycle', false)]];
for (const [name, what] of STRIKES) { const was = once('önce', 60, what), now = HZ.map((hz) => once('şimdi', hz, what)); check(`${name}: saat hiç durmaz, hiç yavaşlamaz`, now.every((r) => r.lost < NONE && !r.held && !r.back), `kayıp ${ms(was.lost)} → ${now.map((r) => ms(r.lost)).join(' / ')} ms, tam hıza dönüş ${ms(was.back)} → ${now.map((r) => ms(r.back)).join(' / ')} ms`); }
{ // the match is slow already, or held, when the boot comes. Seconds that are lost from the next picture on; `how` hears every step up to the strike, the 30th
  const after = (rule: Rule, hz: number, how: (c: Watch, n: number) => void) => { const c = new Watch(rule, hz); let n = 0, from = -1; for (let i = 0; i < 4 * hz; i++) { c.picture(() => { if (++n >= 24 && n <= 30) how(c, n); if (n === 30) c.strike('volley', false); }); if (from < 0 && n >= 30) from = c.lag; } return c.lag - from; };
  for (const [name, how] of [['çalımın ağır çekimi', (c, n) => { if (n === 24) c.beaten(); }], ['yüksek topu beklerken gelen yavaşlama', (c) => { c.slow = 0.05; c.tsWant = 0.62; }], ['aynı anda gelen sert müdahalenin duruşu', (c, n) => { if (n === 30) c.tackled(false); }]] as [string, (c: Watch, n: number) => void][]) { const was = after('önce', 60, how), now = HZ.map((hz) => after('şimdi', hz, how)); check(`${name} vuruşla biter, şutun yoluna sarkmaz`, was > 0.02 && now.every((x) => x < NONE), `${ms(was)} → ${now.map(ms).join(' / ')} ms`); }
}

console.log('\n2. TEMAS');
const SURFACES: Meets[] = ['wood', 'glove', 'body', 'net'], V = [6, 14, 21.9, 23, 27, 32, 45];
{
  const T = SURFACES.map((on) => V.map((v) => HZ.map((hz) => once('şimdi', hz, (c) => c.meets(on, v, true))))).flat(2), w = SURFACES.slice(0, 3).map((on) => once('önce', 60, (c) => c.meets(on, 34, true)).lost);
  check('yumuşak ya da sert, canlı oyunda hiçbir temas saati tutmaz', T.every((r) => r.lost < NONE && !r.held && !r.back), `${V[0]}-${V.at(-1)} m/sn; ${['direk', 'eldiven', 'vücut'].map((s, i) => `${s} ${ms(w[i])} → 0 ms`).join(', ')}`);
  const c = new Watch('şimdi', 60), beat = new FlightBeat(c), felt = SURFACES.map((on) => V.map((v) => beat.meets(on, v))); check('sertliği yine duyulur: kamera sert teması bilir, yumuşağı bilmez', felt.every((a) => a.slice(0, 3).every((x) => x === 0) && a[3] > 0 && a[3] < a[4] && a[4] < a[5] && a[5] === 1 && a[6] === 1), felt[0].map(r2).join(' '));
  { const c = new Watch('şimdi', 60); let n = 0; for (let i = 0; i < 120; i++) c.picture(() => { n++; if (n >= 30 && n < 60 && n % 3 === 0) { if (n % 2) c.meets(SURFACES[(n / 3) % 3], 30, true); else c.strike('shot', n % 4 === 0); } }); check('karambol: art arda on vuruş ve temas, tek kare kaybolmaz', c.lag < NONE && n === 120, `${ms(c.lag)} ms`); }
}
{ // the net belongs to a goal that is being told already
  const tell = (net: boolean) => { const c = new Watch('şimdi', 60); let n = 0, kept = true; for (let i = 0; i < 180; i++) { c.picture(() => { n++; if (n === 30) c.goal(); if (net && n === 34) { c.meets('net', 28, false); kept = c.stop <= 0 && c.slow <= 0 && !!c.curve && !c.curve.over; } }); } return { lag: c.lag, kept }; }, a = tell(false), b = tell(true); check('gol anlatımının temposu olduğu gibi kalır, ağ onu bir kez daha tutmaz', a.lag > 0.7 && b.kept && Math.abs(b.lag - a.lag) < NONE, `ağ ${ms(b.lag - a.lag)} ms ekler, golün kendisi ${ms(a.lag)} ms`);
}

console.log('\n3. GERÇEK MAÇLAR');
interface Shot { name: string; /** s, from the picture after the strike to the first contact */ lost: number; /** the slowest the match ran in front of goal, 9 = it never got there */ mouth: number; /** by how much it has slowed down between two pictures on the way, the strike itself aside */ brake: number }
interface Touch { on: Meets; v: number; lost: number; held: number; /** right after another one: the keeper has turned it against the post */ again: boolean }
/** matches of the season, at least and at most: a soft touch in the open, with nothing else that holds the clock, comes about once in four of them. It goes on until there are so many of those, whatever they have lost, and then everybody plays as many */
const MATCHES = { LEAST: 8, MOST: 48, SOFT: 6 }, gentle = (q: Touch) => q.v < 22 || q.again;
function season(rule: Rule, hz: number, most: number, least = most) {
  const shots: Shot[] = [], touches: Touch[] = [], cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 300), at = new THREE.Vector3(), way = new THREE.Vector3(), I = newInput(); let story = 0; cam.position.set(20, 9, 30); cam.updateMatrixWorld(); const tell = (x: number) => { story = (Math.imul(story, 31) + Math.round(x * 1e4)) | 0; };
  let matches = 0; for (let g = 0; g < most && !(g >= least && touches.filter(gentle).length >= MATCHES.SOFT); g++) {
    matches++;
    const S = new Sim({ half: 80, difficulty: 0.8, seed: 5200 + g * 13, human: false, style: STYLES[1 + (g % 4)] }, [0.84, 0.84]), b = S.ball, c = new Watch(rule, hz), fx = new Fx(new THREE.Scene(), 'low'); S.setPhase('kickoff');
    let goal = -1, clean = false, fly: { name: string; lag: number; t: number; mouth: number; brake: number; ts: number } | null = null, slowed: object | null = null, last: { q: Touch; lag: number; t: number } | null = null, pure = true, done = false, met = -9;
    const land = () => { if (fly) shots.push({ name: fly.name, lost: fly.lag < 0 ? 0 : c.lag - fly.lag, mouth: fly.mouth, brake: fly.brake }); fly = null; }, close = () => { if (last && pure) { last.q.lost = c.lag - last.lag; touches.push(last.q); } last = null; };
    const step = () => {
      if (done) return; S.step(DT, I); tell(b.x); tell(b.z);
      for (const e of S.events) {
        if (e.e === 'perfect') { c.clean(); clean = true; } if (e.e === 'beat') { pure = false; c.beaten(); } if (e.e === 'tackle' && e.hard) { pure = false; c.tackled(!!b.shot); }
        if (e.e === 'kick') { land(); if (SHOTS.has(e.kind)) { pure = false; c.strike(e.kind, e.hot); if (b.shot) fly = { name: e.hot ? 'fırtına' : e.kind === 'chip' ? 'aşırtma' : e.kind === 'bicycle' ? 'röveşata' : clean ? 'tam isabet' : 'sıradan', lag: -1, t: c.time, mouth: 9, brake: 0, ts: 0 }; } clean = false; }
        const on = ON[e.e]; if (on && !(e.e === 'save' && !e.by) && !(e.e === 'net' && !inNet(b))) { land(); if (last) pure = false; close(); const v = e.e === 'block' ? e.v : Math.max(fx.pace, Math.hypot(b.vx, b.vy, b.vz)); pure = c.slow <= 0 && c.stop <= 0 && c.ts > 0.999; last = { q: { on, v, lost: 0, held: 0, again: c.time - met < 0.25 }, lag: c.lag, t: c.time }; met = c.time; c.meets(on, v, 'hot' in e && e.hot); }
        if (e.e === 'goal') { land(); pure = false; c.goal(); goal = 70; }
      } S.events.length = 0; if (!b.shot) land();
      if (goal > 0 && !--goal) { S.afterGoal((1 - S.lastGoal) as 0 | 1); fx.resetTrail(); goal = -1; c.stop = c.slow = c.acc = 0; c.ts = 1; c.curve = null; } if ((S.phase as string) === 'half') { if (S.next === 'shootout') done = true; else { S.nextHalf(); fx.resetTrail(); } } if ((S.phase as string) === 'full' || S.so) done = true;
    };
    while (!done && c.time < 900) {
      c.picture(step); const sh = b.shot, near = sh ? Math.abs(S.goalX(sh.by.team) - b.x) < 6.5 : false; if (sh && sh !== slowed && near && (sh.fine || b.hot > 0.5) && S.phase === 'play' && Math.hypot(b.vx, b.vz) > 13) { slowed = sh; c.mouth(); }
      const f = fly as { lag: number; t: number; mouth: number; brake: number; ts: number } | null, l = last as { q: Touch; t: number } | null; if (f) { if (f.lag < 0) f.lag = c.lag; if (near) f.mouth = Math.min(f.mouth, c.ts); if (rule === 'şimdi' || c.time - f.t > 0.2 /* then it was braked in front of goal and not by the strike */) f.brake = Math.max(f.brake, f.ts - c.ts); f.ts = c.ts; } if (l) { if (c.ts < 0.05) l.q.held++; if (c.time - l.t > 0.45) close(); }
      fx.feedTrail(at.set(b.x, b.y, b.z), F.BALL, b.owner ? null : way.set(b.vx, b.vy, b.vz), 'plain', 1 / hz, cam);
    }
  }
  return { rule, hz, shots, touches, story, matches };
}
{
  const first = season('şimdi', 60, MATCHES.MOST, MATCHES.LEAST), N = first.matches, was = season('önce', 60, N), now = HZ.map((hz) => (hz === 60 ? first : season('şimdi', hz, N))), of = (r: typeof was, name: string) => r.shots.filter((s) => s.name === name).map((s) => s.lost), kinds = ['sıradan', 'tam isabet', 'fırtına', 'aşırtma', 'röveşata'].filter((k) => of(was, k).length), near = (r: typeof was) => r.shots.filter((s) => s.mouth < 9).map((s) => s.mouth);
  check('ekranın saati maça dokunmaz: her kare hızında, eskisiyle de aynı maç', now.every((r) => r.story === was.story && r.shots.length === was.shots.length), `${N} maç, ${was.shots.length} şut`); check('yeterince örnek', was.shots.length > 40 && of(was, 'fırtına').length > 4 && of(was, 'tam isabet').length > 8 && near(now[1]).length > 10, kinds.map((k) => `${of(was, k).length} ${k}`).join(', '));
  check('kale önünde maç tam hızda', now.every((r) => low(near(r)) > 1 - NONE), `en yavaş anı yüzde ${ms(low(near(was))) / 10} → ${now.map((r) => ms(low(near(r))) / 10).join(' / ')}`);
  { const cut = (r: typeof was) => r.shots.filter((s) => s.brake > NONE).length; check('vuruştan sonra hiçbir şut yolda yavaşlamaz', cut(was) > 10 && now.every((r) => !cut(r)), `${cut(was)} → ${now.map(cut).join(' / ')} şut`); }
  for (const k of kinds) { const a = of(was, k), b = now.map((r) => of(r, k)); check(`${k}: ayaktan ilk temasa kesintisiz`, b.every((x) => x.length === a.length && top(x) < NONE), `kayıp ortanca ${ms(mid(a))} → ${b.map((x) => ms(mid(x))).join(' / ')} ms, en çok ${ms(top(a))} → ${b.map((x) => ms(top(x))).join(' / ')} ms`); }
  const hard = now.map((r) => r.touches.filter((q) => q.v > 22.5 && !q.again)), soft = now.map((r) => r.touches.filter(gentle)), free = (a: Touch[]) => a.every((q) => !q.held && q.lost < 1e-3 /* the last of a slow motion that was over before it */); check('maçta da dönen topa koşan hiçbir şey kaybetmez, temas ne kadar sert olursa olsun', hard.every((a) => a.length > 5 && free(a)) && soft.every((a) => a.length > 3 && free(a)), `60 karede ${hard[1].length} sert (${[...new Set(hard[1].map((q) => q.on))].join(', ')}), ${soft[1].length} yumuşak ya da hemen ardından gelen; kayıp en çok ${now.map((r) => ms(top(r.touches.map((q) => q.lost)))).join(' / ')} ms, eskiden ${ms(top(was.touches.map((q) => q.lost)))} ms`);
}

console.log('\n4. OYUNDAKİ BAĞLANTI');
{ // only a browser can run app.ts
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), line = (k: string) => { const a = app.split('\n'), i = a.findIndex((l) => l.trimStart().startsWith(`case '${k}':`)), n = a.slice(i + 1).findIndex((l) => l.trimStart().startsWith("case '")); return a.slice(i, i + 1 + n).join('\n'); };
  check('vuruş ve temas saati yalnız modülden ister', ['kick', 'block', 'post', 'net', 'save'].every((k) => /this\.(beat|jolt)\b/.test(line(k))) && /if \(shot \|\| e\.kind === 'header' \|\| e\.kind === 'chip'\) this\.beat\.strike\(\);/.test(line('kick')));
  check('şutun hiçbir anı saate ya da ekrana el koymaz: geriye giden bacak, vuruş, temas', ['wind', 'kick', 'perfect', 'block', 'post', 'net', 'save'].every((k) => line(k).length > 20 && !/this\.(stop|slow|ts|tsWant|wait) =|this\.hold\(|D\.cut\(/.test(line(k)))); check('yoldaki şut başka bir müdahale için de durmaz', /if \(!b\.shot\) this\.stop = Math\.max\(this\.stop, 0\.06\)/.test(line('tackle'))); check('kale önü yavaşlaması ve alanı kalmadı', !/\btense\b(?!\()/.test(app.replaceAll('hud.tense', '')) && !/this\.slow = Math\.max/.test(app));
  check('fırtınanın sözü ve sesi, çalım ve gol anlatımı yerinde', line('wind').includes('snd.cutin(1); this.pop(T.wind') && line('beat').includes('this.slow = 0.26; this.tsWant = 0.42') && app.includes('Object.assign(this, tell(S, show.leaves, calm()));') /* the pace of a goal: tools/goalbeat.ts */); check('canlı ağ maçında saat hiç tutulmaz', app.includes('if (bare && !this.real) { this.stop = this.slow = 0; this.ts = 1; }'));
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
