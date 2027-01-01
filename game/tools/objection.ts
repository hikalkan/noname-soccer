// node --experimental-transform-types tools/objection.ts - who has something to say about a foul: the same sixteen moments of a match, each of them with a light, a hard and a bad foul
// tools/protest.ts gives every severity a moment of its own, so how many friends are near is up to the line-up. Here only the foul differs. And everything that is settled is compared step by step on screens of 30, 60 and 144 Hz.
// For friends who stay silent it says what has kept them from it. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, G = globalThis as any, V3 = THREE.Vector3, hyp = Math.hypot; let bad = 0, luck = new Rng(5); Math.random = () => luck.next();
const bare = (n: string) => n.replace('_M', ''), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${info}`); };

// ------------------------------------------------------------------ the real Actors with real bones; only skin and canvas are left out, as in tools/protest.ts
const json = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: json('player.json'), keeper: json('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { TALK } = await import('../src/game/protest.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

interface Moment { seed: number; place: 'orta' | 'çizgi' | 'köşe' | 'ceza'; side: 0 | 1; falls: boolean }
/** the same foul as `stage` of tools/protest.ts */
function stage({ seed, place, side, falls }: Moment, sev: number) {
  luck = new Rng(seed); const s: any = new Sim({ half: 600, difficulty: 0.76, seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), b = s.ball; s.setPhase('kickoff');
  for (let n = 0; n < 60 * 40 && !(n > 60 * 7 && s.phase === 'play' && b.owner?.idx); n++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  const near = (t: number, not: Pl | null, q: { x: number; z: number }) => (s.mates(t) as Pl[]).filter((p) => p.idx && p !== not).sort((a, c) => hyp(a.x - q.x, a.z - q.z) - hyp(c.x - q.x, c.z - q.z)), on = near(side, null, b)[0], by = near(1 - side, null, on)[0], d = s.dir[side];
  const [X, Z] = { orta: [2, 3], çizgi: [-14 * d, F.HZ - 1.5], köşe: [(F.HX - 4) * d, F.HZ - 5], ceza: [(F.HX - 9) * d, 4] }[place], dx = X - on.x, dz = Z - on.z;
  for (const p of [...s.ps, s.refs[0]]) if (p.idx !== 0) { p.x = Math.max(-F.HX + 1, Math.min(F.HX - 1, p.x + dx)); p.z = Math.max(-F.HZ + 1, Math.min(F.HZ - 1, p.z + dz)); } for (const p of [by, on]) { s.resetTo(p); p.yellow = p.fouls = 0; } by.x = on.x - 0.8 * d; by.z = on.z + 0.3; by.face = on.face = d > 0 ? Math.PI / 2 : -Math.PI / 2; s.putBall(on.x + d, on.z); b.owner = by; b.last = by; b.lastTeam = by.team;
  A.sync(true); let time = 0; for (let i = 0; i < 20; i++) A.update(DT, 1, CAM, (time += DT), 900); s.knock(on, on.vx, on.vz, falls ? 0.6 : 0.3, false, by); const old = s.rng.s, noise = (s.rng.next() - 0.5) * 0.34; s.rng.s = old; s.rules.contact(by, on, { ball: false, speed: 7 + (sev - 0.24 - noise) / 0.05, behind: false, late: false, slide: false }); s.events.length = 0; return { s, A, by, on, time };
}

interface Man { id: number; who: string; /** s after the whistle */ due: number; /** m from the culprit at the whistle */ whistle: number; clip: string; t: number; /** and when he begins */ far: number; held: Set<string> }
interface Foul { level: number; card: number; men: Man[]; /** what is settled about everybody, by step of the match */ settled: Map<number, string>; /** what is to be seen every sixth of a second, which all screens show */ seen: string[] }
/** One foul up to the restart, on a screen of `hz` */
function foul(m: Moment, sev: number, hz = 60): Foul {
  const { s, A, by, time } = stage(m, sev), I = newInput(), Q = A.protest, men: Man[] = [], o: Foul = { level: 0, card: 0, men, settled: new Map(), seen: [] }, dist = (p: Pl) => hyp(p.x - by.x, p.z - by.z); let acc = 0, clock = time;
  const note = () => {
    if (s.phase !== 'dead') return; Q.step(s); if (!men.length) { o.level = Q.level; o.card = s.shown; for (const p of s.ps as Pl[]) { const a = Q.acts[p.id]; if (a) men.push({ id: p.id, who: a.who, due: a.due - Q.at, whistle: dist(p), clip: '', t: 0, far: 0, held: new Set() }); } }
    for (const w of men) { const a = Q.acts[w.id], p: Pl = s.ps[w.id]; if (a.clip && !w.clip) { w.clip = bare(a.clip); w.t = a.from - Q.at; w.far = dist(p); } else if (!w.clip && s.now >= Q.at + w.due) w.held.add(p.state !== 'move' ? p.state : p.leap ? 'atlıyor' : s.phaseT >= TALK.LATE ? 'geç' : 'sıra, yer ya da uygun hareket yok'); }
    o.settled.set(s.tick, JSON.stringify(Q.acts.map((a: any) => a && [a.clip, a.n, a.from])));
  };
  note(); for (let n = 1; s.phase !== 'play' && s.phase !== 'setpiece' && n < hz * 5; n++) {
    acc += 1 / hz; while (acc >= DT - 1e-9) { acc -= DT; A.prev(); s.step(DT, I); s.events.length = 0; note(); } A.update(1 / hz, Math.max(0, acc) * 60, CAM, (clock += 1 / hz), 900);
    if (s.phase === 'dead') { o.settled.set(s.tick, o.settled.get(s.tick)!.split('|')[0] + '|' + Q.acts.map((a: any) => +!!a?.eyes).join('')); if (n % (hz / 6) === 0) o.seen.push(A.ges.map((g: any) => (g.foul && g.n ? `${g.n} ${g.t.toFixed(2)}` : '-')).join()); }
  }
  return o;
}

const SEV = [0.47, 0.78, 1.12], NAMES = ['hafif', 'sert', 'ağır'], AT: Moment[] = (['orta', 'çizgi', 'köşe', 'ceza'] as const).flatMap((place, i) => [0, 1, 2, 3].map((k) => ({ seed: 60 + i * 12 + k * 3, place, side: (k % 2) as 0 | 1, falls: k > 1 })));
const L = AT.map((m) => SEV.map((sev) => foul(m, sev))), every = L.flat(), men = every.flatMap((f) => f.men.map((m) => ({ ...m, level: f.level }))), said = men.filter((m) => m.clip), speaks = (m: Man) => m.who === 'friend' || m.who === 'pal';

console.log('\nAYNI AN, ÜÇ AYRI ŞİDDET');
{
  const per = (f: (f: Foul) => number) => SEV.map((_, k) => mean(L.map((three) => f(three[k])))), show = (a: number[]) => a.map((x) => x.toFixed(2)).join(' / '), count = (who: string) => (f: Foul) => f.men.filter((m) => m.who === who && m.clip).length, friends = per(count('friend'));
  check('aynı yerde daha ağır faulde daha çok arkadaş', friends[0] < friends[1] && friends[1] < friends[2], `${show(friends)}, seçilen ${show(per((f) => f.men.filter((m) => m.who === 'friend').length))}`);
  SEV.forEach((_, k) => console.log(`       ${NAMES[k]}, susan arkadaşlar: ${L.flatMap((three) => three[k].men.filter((m) => m.who === 'friend' && !m.clip).map((m) => `niyet ${m.due.toFixed(2)} (${[...m.held].join(', ') || 'zamanı gelmedi'})`)).join('; ') || 'yok'}`));
  check('mağdur ayaktaysa ağırda da susup kalmıyor', mean(L.filter((_, i) => !AT[i].falls).map((three) => count('on')(three[2]))) >= 0.5, show(SEV.map((_, k) => mean(L.filter((_, i) => !AT[i].falls).map((three) => count('on')(three[k]))))));
  const away = said.filter((m) => speaks(m) && m.far > TALK.NEAR[m.level]); check('arkadaş, söze başladığı anda da yakında', !away.length, away.map((m) => `${m.clip} ${m.whistle.toFixed(1)} → ${m.far.toFixed(1)} m`).join(', '));
  const far = said.filter((m) => m.who === 'far'); check('ötekiler ancak durup dinlenirken, elleri belinde ya da alnında', far.every((m) => m.clip === 'g_hips' || m.clip === 'g_wipe'), `${far.length} / ${said.length}, faul başına ${(far.length / every.length).toFixed(2)}`);
  const gaps = every.flatMap((f) => { const T = f.men.filter((m) => m.clip).map((m) => m.t).sort((a, b) => a - b); return T.slice(1).map((t, i) => t - T[i]); }), least = [TALK.APART].flat()[0], beat = gaps.filter((g) => g < least + 1.5 * DT).length / gaps.length;
  check('sıraya dizilmiyorlar: ardışık iki başlangıç arası, sn', Math.min(...gaps) > 0.1 && beat < 0.25, `en az ${Math.min(...gaps).toFixed(2)}, orta ${[...gaps].sort((a, b) => a - b)[gaps.length >> 1].toFixed(2)}, en sık aralıkta %${(beat * 100).toFixed(0)}`);
  check('birkaç kişi, takım değil', Math.max(...every.map((f) => f.men.filter((m) => m.clip).length)) <= 6, `faul başına ${show(per((f) => f.men.filter((m) => m.clip).length))}`);
}

console.log('\nHER EKRANDA AYNI');
{
  const odd = { say: 0, eyes: 0, seen: 0, steps: 0 }, screens: Moment[] = [...AT, { seed: 131, place: 'orta', side: 1, falls: false }];
  screens.forEach((m, i) => { const sev = SEV[2 - (i % 3)], own = foul(m, m.seed === 131 ? 1.12 : sev); for (const hz of [30, 144]) { const f = foul(m, m.seed === 131 ? 1.12 : sev, hz); for (const [tick, a] of f.settled) { const b = own.settled.get(tick), [p, e] = a.split('|'), [q, d] = b?.split('|') ?? []; odd.steps++; if (p !== q) odd.say++; if (e !== undefined && d !== undefined /* both have drawn a picture of it */ && e !== d) odd.eyes++; }
    f.seen.forEach((a, k) => { const A = a.split(','), B = own.seen[k]?.split(',') ?? []; if (A.some((x, j) => { const [n, t] = x.split(' '), [w, u] = (B[j] ?? '').split(' '); return n !== w || Math.abs(+(t ?? 0) - +(u ?? 0)) > 0.02; })) odd.seen++; }); } });
  check('kim, ne, hangi adımda: 30 ve 144 Hz ile 60 Hz', !odd.say, `${odd.say} / ${odd.steps} adım, ${screens.length} faul`); check('  kimin gözü muhatabında', !odd.eyes, `${odd.eyes} adım`); check('  aynı anda görünen hareket ve anı', !odd.seen, `${odd.seen} an`);
  const f = foul(screens[screens.length - 1], 1.12); console.log(`       tools/protest.ts ekran sahnesi (131): ${f.men.map((m) => `${m.who} ${m.whistle.toFixed(0)} m ${m.clip ? `${m.clip} ${m.t.toFixed(2)}` : `yok (niyet ${m.due.toFixed(2)}${m.held.size ? ', ' + [...m.held].join(', ') : ''})`}`).join('; ')}`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exitCode = bad ? 1 : 0;
