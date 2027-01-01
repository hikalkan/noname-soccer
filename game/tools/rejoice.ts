// node --experimental-transform-types tools/rejoice.ts - sevinçte kim kime neresiyle değiyor, kolunu çekince ne oluyor, ve sevincin zarı kimin: celebrate.ts'nin golleri, tek tek
// Kollar her karede iki kez ölçülür: oyuncuların kendi pozunda ve arkadaşına değen el içeri alındıktan sonra (actors.ts, mingle). Sayılar "önce -> sonra" diye yazılır.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { cast, GREAT, openers, Party, weight, type Feeling, type Goal } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { CHANNELS } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

type V = THREE.Vector3; type Body = Record<string, V>; const V3 = THREE.Vector3, DT = 1 / 60, G = globalThis as any, hyp = Math.hypot, cl = (x: number) => Math.max(0, Math.min(1, x)), T0 = Date.now();
const MATCHES = 42, TWINS = 4 /* maç: ilk golü iki kez, başka zarla */, LONG = 5 /* saniye */, FROM = 0.8 /* s: celebrate.ts gibi */, MOODS: Feeling[] = ['lead', 'level', 'hurry', 'turned', 'more', 'solace', 'gift'];
let dice = new Rng(1), thrown = 0; Math.random = () => { thrown++; return dice.next(); };

// oyuncular çizilmez, ama iskeletleri gerçek
const bones = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: bones('player.json'), keeper: bones('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G; void CHANNELS;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), idle = newInput();

// gövde ve kollar kapsül, celebrate.ts ile aynı ölçüler
const LIMBS: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['neck', 'top', 0.085]], OWN = LIMBS.filter(([a]) => a !== 'armL');
for (const s of ['L', 'R']) for (const [a, b, r] of [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]] as [string, string, number][]) LIMBS.push([a + s, b + s, r]);
const JOINTS = [...new Set(LIMBS.flatMap(([a, b]) => [a, b]))].filter((n) => !/^(top|tip)/.test(n));
function joints(A: any, p: Pl) {
  const a = A.a[p.id], I = a.view.rig.idx, J: Body = {}; for (const n of JOINTS) J[n] = A.joint(a, I[n], new V3());
  J.top = A.joint(a, I.head, new V3(), 0, 0.17, 0.02); J.tipL = A.joint(a, I.handL, new V3(), 0.11, -0.11); J.tipR = A.joint(a, I.handR, new V3(), -0.11, -0.11); return J;
}
const u = new V3(), v = new V3(), w = new V3();
function gap(p: V, q: V, a: V, b: V) {
  u.subVectors(q, p); v.subVectors(b, a); w.subVectors(p, a); const A = u.dot(u) || 1e-9, E = v.dot(v) || 1e-9, B = u.dot(v), c = u.dot(w), f = v.dot(w), n = A * E - B * B;
  let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return w.addScaledVector(u, s).addScaledVector(v, -t).length();
}
/** iki adamın arası, metre, ve neresi neresine */
function clash(a: Body, b: Body): [number, string] { let m = 9, who = ''; for (const [p, q, r] of LIMBS) for (const [x, y, z] of LIMBS) { const d = gap(a[p], a[q], b[x], b[y]) - r - z; if (d < m) { m = d; who = `${p}-${x}`; } } return [m, who]; }
/** elin kendi gövdesine ve yüzüne uzaklığı, metre */
const self = (J: Body, s: string) => Math.min(...OWN.map(([a, b, r]) => gap(J['hand' + s], J['tip' + s], J[a], J[b]) - r - 0.03));
const bend = (J: Body, s: string) => (u.subVectors(J['fore' + s], J['arm' + s]).angleTo(v.subVectors(J['hand' + s], J['fore' + s])) * 180) / Math.PI;

interface Touch { deep: number; from: number; to: number; note: string }
/** önce ve sonra */
type Pair = [number, number];
/** kare başına kolların süresi, ms */ const cost: number[] = [];
const sunk: Pair = [0, 0], worst: Pair = [9, 9], fast: Pair = [0, 0], pace: Pair = [0, 0], own: Pair = [9, 9], elbow: Pair = [0, 0], all: string[] = [], bumps: string[] = [], foes: string[] = [], plans: string[] = [], casts: string[] = []; let frames = 0, goals = 0, taken = 0, arms = 0, rolls = 0, stolen = 0, same = 0, march = 0;
const plan = (party: any) => [...party.glad, ...party.sad].map((g) => `${g.p.id} ${g.wait} ${g.a} ${g.r} ${g.clip}`).join();
const state = (S: Sim) => S.ps.map((p) => `${p.x} ${p.z} ${p.face} ${p.clip} ${p.t}`).join() + S.rng.s;

function film(S: Sim, A: any, e: Goal, big: boolean, count: boolean) {
  const k = count ? goals++ : 0, mood = MOODS[k % MOODS.length], near = (to: { x: number; z: number }) => S.mates(e.team).filter((p) => p.idx && !p.off).sort((a, b) => hyp(a.x - to.x, a.z - to.z) - hyp(b.x - to.x, b.z - to.z)), h = e.own ? near(S.ball)[0] : e.by;
  const clip = S.rng.pick(openers(mood, big, h.idx >= 9)), pal = k % 5 ? near(h).filter((p) => p !== h)[k % 4] : null, run = S.rng.chance(0.6) ? 'wings' : '', r = S.rng.s, make = () => new Party(S, h, e.team, Math.sign(S.ball.x), clip, run, { pal, mood, unlucky: null });
  let n = thrown; const party = make(), name = (p: Pl) => (p === h ? 'golcü' : p === pal ? 'pasör' : `arkadaş ${p.id}`), met = new Map<string, Touch>(), last = new Map<Pl, [Body, Body, V]>(), /** `last`'ın karesi: 6 m'den uzaklaşıp dönen birinin eski yeri bir karelik yol değildir */ seen = new Map<Pl, number>();
  if (count) { if (plan(make()) !== plan(party)) same++; plans.push(plan(party)); const at: number[] = (party as any).glad.map((g: any) => Math.ceil(g.wait / DT)); march = Math.max(march, ...at.map((a) => at.filter((b) => b === a).length)); }
  A.party = party; let raw: Body[] = [], men: Pl[] = []; const own_ = Object.getPrototypeOf(A).mingle; A.mingle = (dt: number) => { men = S.ps.filter((p) => !p.off && p.team === e.team && (p === h || hyp(p.x - h.x, p.z - h.z) < 6)); raw = men.map((p) => joints(A, p)); const at = performance.now(); own_.call(A, dt); cost.push(performance.now() - at); };
  rolls += thrown - n; if (S.rng.s !== r) stolen++;
  for (let t = 0; t < LONG; t += DT) {
    A.prev(); n = thrown; const s = S.rng.s, v0 = hyp(h.vx, h.vz); party.step(DT); rolls += thrown - n; if (S.rng.s !== s) stolen++; S.step(DT, idle); S.events.length = 0; A.update(DT, 1, CAM, t, 900); if (!count) continue;
    const lost = v0 - hyp(h.vx, h.vz), hits = S.ps.filter((p) => p !== h && !p.off && hyp(p.x - h.x, p.z - h.z) < 0.99), hit = hits.find((p) => p.team === h.team) ?? hits[0], mate = hit?.team === h.team;
    if (t > 0.1 && h.state === 'emote' && lost > 0.4 && hit) (mate ? bumps : foes).push(`${k + 1}: ${clip}, ${mood}, gol+${t.toFixed(2)}, ${mate ?name(hit) : `rakip ${hit.id}`} '${hit.clip}' ${hit.t.toFixed(2)}, golcü '${h.clip}' ${v0.toFixed(1)} -> ${hyp(h.vx, h.vz).toFixed(1)} m/s, öteki ${hyp(hit.vx, hit.vz).toFixed(1)} m/s ister ${hyp(hit.wx, hit.wz).toFixed(2)}, ara ${hyp(hit.x - h.x, hit.z - h.z).toFixed(2)}, sahne ${(party as any).scene}`);
    if (t < FROM) continue; const J = men.map((p) => joints(A, p));
    men.forEach((p, i) => {
      const was = last.get(p), at = A.a[p.id].view.root.position; if (p.state !== 'emote') return; const now = Math.round(t / DT), next = seen.get(p) === now - 1; seen.set(p, now); last.set(p, [raw[i], J[i], at.clone()]); arms += 2; for (const s of ['L', 'R']) {
        const in_ = raw[i]['hand' + s].distanceTo(J[i]['hand' + s]) > 1e-4; if (in_) taken++;
        [raw[i], J[i]].forEach((B, m) => { if (was) { const d = u.subVectors(B['tip' + s], was[m]['tip' + s]).sub(v.subVectors(at, was[2])).length() / DT; fast[m] = Math.max(fast[m], d); if (next) pace[m] = Math.max(pace[m], d); } if (in_) { own[m] = Math.min(own[m], self(B, s)); elbow[m] = Math.max(elbow[m], bend(B, s)); } });
      }
    });
    if (Math.round(t / DT) % 2) continue; const deep: Pair = [9, 9];
    men.forEach((p, i) => men.forEach((q, j) => {
      if (i >= j || hyp(p.x - q.x, p.z - q.z) >= 2 || (pal && (p === pal || q === pal) && (p === h || q === h) && party.wits(pal.id)?.up)) return; const [d, limbs] = clash(J[i], J[j]); deep[0] = Math.min(deep[0], clash(raw[i], raw[j])[0]); deep[1] = Math.min(deep[1], d); if (d > -0.03) return;
      const key = `${name(p)} / ${name(q)}`, o = met.get(key), say = (m: Pl) => `${m.clip || 'yürür'} ${m.t.toFixed(2)} [${A.tucks[m.id]?.map((x: any) => x.in.toFixed(2)) ?? ''}]`, note = `${limbs}, ${say(p)} / ${say(q)}, ara ${hyp(p.x - q.x, p.z - q.z).toFixed(2)} m, hız ${hyp(p.vx, p.vz).toFixed(1)} / ${hyp(q.vx, q.vz).toFixed(1)}, sahne ${(party as any).scene}, gol+${t.toFixed(2)}`;
      if (!o) met.set(key, { deep: d, from: t, to: t, note }); else { o.to = t; if (d < o.deep) { o.deep = d; o.note = note; } }
    })); frames++; deep.forEach((d, m) => { if (d < -0.03) sunk[m]++; worst[m] = Math.min(worst[m], d); });
  }
  for (const [key, o] of met) all.push(`${(o.deep * 100).toFixed(0).padStart(4)} cm  ${String(k + 1).padStart(3)}: ${clip}, ${mood}${S.lastMinute ? ', son dk' : ''}, ${key}, ${o.from.toFixed(2)}-${o.to.toFixed(2)}: ${o.note}`);
  A.party = null; delete A.mingle; const end = state(S); if (count) { n = thrown; const s = S.rng.s; casts.push(cast(S, e, '').key.split(' ')[1]); rolls += thrown - n; if (S.rng.s !== s) stolen++; } return end;
}
/** bir maç, golleriyle. salt: yalnız sevinç boyunca Math.random'ın başka attığı zar, o zaman ilk golün sonunda biter */
function match(g: number, salt = 0) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput();
  const game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff'); let on = false;  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, CAM, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') {
      const r = S.rng.s, big = weight(e, S, 0) >= GREAT; if (salt) { dice = new Rng(salt); return film(S, A, e, big, false); }
      const was: [boolean, number, number] = [S.lastMinute, S.score[0], S.score[1]]; if (goals % 3 === 0) { S.lastMinute = true; S.score[0] = S.score[1] = 2; }
      dice = new Rng(r); film(S, A, e, big, true); dice = new Rng(r ^ 77); S.rng.s = r; [S.lastMinute, S.score[0], S.score[1]] = was; S.afterGoal((1 - e.team) as 0 | 1); on = false;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
  return '';
}
match(0, 1); /* ısınma: ilk çizimde bir kez kurulanlar da zar atar */ let twins = 0; for (let g = 0; g < TWINS; g++) { const end = match(g, 11); if (end && end === match(g, 9876)) twins++; }
rolls = stolen = 0; for (let g = 0; g < MATCHES; g++) match(g);

let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, cm = ([a, b]: Pair) => `${(a * 100).toFixed(1)} -> ${(b * 100).toFixed(1)} cm`, part = sunk.map((n) => ((100 * n) / frames).toFixed(2)), kinds = [...new Set(casts)];
console.log(`\n${goals} gol, ${MATCHES} maç\n${all.join('\n')}\n${[...bumps, ...foes].join('\n')}\n`); const pushed = [bumps, foes].map((L) => new Set(L.map((b) => b.split(':')[0])).size);
ok('golcü arkadaşına çarpmaz, rakibe de nadiren', pushed[0] / goals < 0.02 && pushed[1] / goals < 0.05, `${pushed.join(' / ')} golde`);
ok('kimsenin kolu arkadaşının içinden geçmez', sunk[1] / frames < 0.015 && worst[1] > -0.1, `${part[0]} -> ${part[1]}% kare, en derin ${cm(worst)}`);
ok('eli çekilenin eli kendi içine girmez, dirseği kırılmaz', own[1] > Math.min(0, own[0]) && elbow[1] < 145, `${cm(own)}, ${elbow.map((x) => x.toFixed(0)).join(' -> ')}°, kolların ${((100 * taken) / arms).toFixed(1)}%'i`);
ok('el çekilirken fırlamaz: parmak ucu, gövdesine göre', fast[1] < Math.max(21, fast[0] * 1.02), `${fast.map((x) => x.toFixed(1)).join(' -> ')} m/s`);
ok('aynısı, yalnız art arda gelen karelerde', pace[1] < Math.max(21, pace[0] * 1.02), `${pace.map((x) => x.toFixed(1)).join(' -> ')} m/s`);
ok('sevinç Math.random atmaz, maçın zarına dokunmaz', !rolls && !stolen, `${rolls} / ${stolen} kez`);
ok('aynı gol her makinede aynı kutlanır', !same && twins === TWINS, `${same} plan başka, ${twins} / ${TWINS} golün sonu bit bit aynı`);
ok('her gol başka, takım hep birden harekete geçmez', new Set(plans).size === goals && march <= 4, `${new Set(plans).size} / ${goals} plan, aynı adımda en çok ${march} kişi; ${kinds.map((c) => `${c} ${casts.filter((x) => x === c).length}`).join(', ')}`);
cost.sort((a, b) => a - b); const ms = (k: number) => cost[Math.floor(k * (cost.length - 1))].toFixed(2); console.log(`       kolların süresi: ortanca ${ms(0.5)}, yüzde 99'u ${ms(0.99)} ms / kare`);
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi tamam'},${new Date().toLocaleTimeString('tr')}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
