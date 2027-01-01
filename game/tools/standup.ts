// node --experimental-transform-types tools/standup.ts [matches] - do the people behind a goal live with it? Out of the shader of the game itself, without a browser
// 1. the picture from afar: friends dress alike and share a rhythm, so that the stand is no grey wall and still nobody is a copy of anybody
// 2. put up by hand, at both ends: an attack, a near miss, a post, a great save and a simple catch, a goal
// 3. whole matches with both halves: who hears what, when and where, and that nobody up there knows more than he can see
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { assemble, compile } from './glsl.ts';

registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
const { BLOCKS, Crowd } = await import('../src/render/crowd.ts'), { ACT, ACT_DATA, cards, figure, LOOK_DATA, NEWS, PERSON } = await import('../src/render/supporters.ts'), { TEAMS } = await import('../src/player/kit.ts');

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const DT = 1 / 60, GAMES = +(process.argv[2] ?? 6), pct = (v: number) => `yüzde ${(100 * v).toFixed(0)}`, f2 = (v: number) => v.toFixed(2), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), mid = (a: number[], p = 0.5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];

// ------------------------------------------------------------------ the stand, and what goes on in it
const crowd = new Crowd(), M = crowd.mood; crowd.build(new THREE.Scene(), TEAMS[0].kit, TEAMS[3].kit, 1);
const vertex = (src: string) => compile(assemble('uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec3 normal;\n' + src, THREE.ShaderChunk as any, {}), {}, 'vertex');
const seats = crowd.mesh.geometry as THREE.InstancedBufferGeometry, mind = vertex(PERSON.vertex), card = vertex(cards(BLOCKS).vertex);
interface Man { p: number[]; a: number[]; club: number; lot: string; /** wears a shirt: 0 none, 1 the club's, 2 its second colour */ shirt: number; low: boolean }
const at = (k: string, i: number) => { const a = seats.attributes[k] as THREE.BufferAttribute; return Array.from({ length: a.itemSize }, (_, c) => a.array[i * a.itemSize + c]); };
const all: Man[] = Array.from({ length: seats.instanceCount }, (_, i) => { const p = at('iP', i), a = at('iA', i); return { p, a, club: +(a[2] > 0.5), lot: a[2].toFixed(6), shirt: Math.round(at('iC', i)[3] / 85), low: p[1] < 10.6 }; });
/** the lower tier behind the goal at that end, and everybody at the other end */
const behind = (end: number, club = 0) => all.filter((m) => m.low && m.club === club && m.p[0] * end > 59 && Math.abs(m.p[2]) < 27), some = (l: Man[], n = 400) => { const k = Math.max(1, Math.floor(l.length / n)); return l.filter((_, i) => i % k === 0); };
interface Seen { act: string; w: number; up: number; live: number; lean: number; beat: number }
const names = Object.keys(ACT), read = mind.fn('mind'), vec4s = (a: Float32Array) => Array.from({ length: a.length / 4 }, (_, i) => [...a.slice(i * 4, i * 4 + 4)]);
/** hands what the stands know right now to a shader */
const feed = (p: typeof mind) => { const u = crowd.u; for (const k of ['uTime', 'uHome', 'uAway', 'uHold', 'uWave', 'uBrink'] as const) p.set(k, u[k].value); p.set('uBall', u.uBall.value.toArray()); p.set('uNow', vec4s(M.now)); p.set('uWas', vec4s(M.was)); };
const look = (l: Man[]): Seen[] => {
  feed(mind); return l.map((m) => { mind.set('iP', m.p); mind.set('iA', m.a); const { calm, news, w } = read(), n = w[0] > 0.5 ? news : calm; return { act: names[n[2] < 0.5 ? n[0] : n[1]], w: w[0], up: w[1], live: w[2], lean: w[3], beat: n[3] }; });
};
const share = <T,>(l: T[], f: (x: T) => boolean) => l.filter(f).length / Math.max(1, l.length), does = (...a: string[]) => (s: Seen) => s.w > 0.5 && a.includes(s.act), leans = (s: Seen) => s.lean > 0.3;
let T = 40; const ball = new THREE.Vector3();
/** what app.ts makes of the match for the stands: `rush` = how dangerous it is, for `team` */
const stir = (t: number, team: number, rush: number, heat = 0, last = 0) => 0.28 + last * 0.6 + rush * (t === team ? 0.5 : 0.1) + heat * 0.08;
const frame = (x: number, z: number, team: number, rush: number, hold = 0, heat = 0, last = 0) => { crowd.u.uTime.value = T += DT; crowd.update(DT, stir(0, team, rush, heat, last), stir(1, team, rush, heat, last), hold, ball.set(x, 0.1, z)); };
const danger = (x: number) => smooth(0.35, 0.95, Math.abs(x) / F.HX);
const wait = (secs: number, x: number, z = 0, team = 0, rush = danger(x), each?: (t: number) => void) => { for (let i = 1; i <= Math.round(secs * 60); i++) { frame(x, z, team, rush); each?.(i * DT); } };
const tell = (e: any, x: number, z = 0) => M.hear(e as Ev, { ball: { x, z, lastTeam: 0 }, score: [0, 0], so: null, lastShot: { by: { team: e.by?.team ?? 0 }, t: 0 }, now: 1 } as any);
const fresh = () => { M.calm(); wait(6, 0); };

console.log('\n1. UZAKTAN GÖRÜNÜŞ');
{
  /** how much more the lots differ from each other than if everybody had come alone: 1 = as by chance */
  const patchy = (l: Man[], f: (m: Man) => boolean) => { const p = share(l, f), lots = new Map<string, Man[]>(); for (const m of l) lots.set(m.lot, [...(lots.get(m.lot) ?? []), m]); return mean([...lots.values()].filter((q) => q.length > 5).map((q) => (q.length * (share(q, f) - p) ** 2) / (p * (1 - p)))); };
  const ends = [-1, 1].map((e) => behind(e)), rest = all.filter((m) => m.low && !m.club && Math.abs(m.p[0]) < 40), club = (m: Man) => m.shirt > 0, second = (m: Man) => m.shirt === 2, lots = new Map<string, number>(); for (const m of all) lots.set(m.lot, (lots.get(m.lot) ?? 0) + 1);
  check('birlikte gelenler küçük öbeklerdir', mid([...lots.values()]) > 8 && mid([...lots.values()], 0.99) < 40, `${lots.size} öbek, ortanca ${mid([...lots.values()])} kişi`);
  check('forma rengi serpilmiş değil, öbek öbek', ends.every((l) => patchy(l, club) > 1.8 && patchy(l, second) > 4) && patchy(rest, club) > 1.8, `öbekler arası fark rastgelenin ${[...ends, rest].map((l) => patchy(l, club).toFixed(1)).join(' / ')} katı (sol kale, sağ kale, yanlar)`);
  check('kale arkasında takım rengi yanlardan çok', ends.every((l) => share(l, club) > share(rest, club) + 0.05), [...ends, rest].map((l) => pct(share(l, club))).join(' / '));
  fresh(); const l = behind(-1), s = look(l), up = new Map(l.map((m, i) => [m, s[i].up > 0.5])); wait(3, 0); const r = look(rest), stood = new Map(rest.map((m, i) => [m, r[i].up > 0.5])); check('sakin oyunda bile kimi öbek ayakta, kimi oturuyor', patchy(rest, (m) => stood.get(m)!) > 1.8 && up.size > 100, `rastgelenin ${patchy(rest, (m) => stood.get(m)!).toFixed(1)} katı, ${pct(share(r, (x) => x.up > 0.5))} ayakta`);
}

console.log('\n2. ELLE KURULAN ANLAR');
for (const end of [1, -1]) {
  // the home side attacks to the right before the break and to the left after it; the people stay where they are
  const name = end > 0 ? 'sağ kale' : 'sol kale', near = some(behind(end)), other = some(behind(-end)), run = (team: number) => { fresh(); const first: number[] = near.map(() => 0); let far = 0, early = 0; for (let i = 0; i < 150; i++) { const x = end * (15 + (i / 150) * 24); frame(x, 6, team, danger(x)); if (i % 6) continue; const s = look(near); s.forEach((q, k) => { if (leans(q)) first[k] ||= i * DT; }); if (Math.abs(x) < 22) early = Math.max(early, share(s, leans)); far = Math.max(far, share(look(other), leans)); } wait(0.8, end * 39, 6, team); return { first: first.filter(Boolean), far, early, now: look(near) }; };
  const us = run(0), them = run(1), out = us.first; check(`${name}: tehlike yaklaşınca yakın kesim öne eğilir, karşı uç eğilmez`, [us, them].every((r) => share(r.now, leans) > 0.4 && share(r.now, leans) < 0.97 && !r.far && !r.early), `ev sahibi atağında ${pct(share(us.now, leans))}, konuk atağında ${pct(share(them.now, leans))}, karşı uç ${pct(us.far)}`);
  check('  birlikte değil, sırayla', mid(out, 0.9) - mid(out, 0.1) > 0.3 && them.first.length > 0, `ilk onda birle son onda bir arası ${f2(mid(out, 0.9) - mid(out, 0.1))} s`);
  { // the same man in the same moment, painted and real, with and without the danger: how far his head goes out towards the pitch, and down
    run(0); const s = look(near), i = s.reduce((b, q, k) => (q.lean > s[b].lean ? k : b), 0), body = figure(), heads = Array.from({ length: body.attributes.part.count }, (_, v) => v).filter((v) => body.attributes.part.getX(v) === 1), xyz = (k: string, v: number) => [body.attributes[k].getX(v), body.attributes[k].getY(v), body.attributes[k].getZ(v)], unit = new THREE.Matrix4().toArray();
    const head = (p: typeof mind, brink: number) => { feed(p); p.set('uBrink', brink); for (const k of ['projectionMatrix', 'viewMatrix']) p.set(k, unit); p.set('cameraPosition', [end * 30, 6.5, 20]); p.set('uAct', vec4s(ACT_DATA)); p.set('uLook', vec4s(LOOK_DATA)); p.set('iP', near[i].p); p.set('iA', near[i].a); if (p === card) { p.set('position', [0, 0.72, 0]); p.run(); return p.get('gl_Position'); } p.set('iF', (-end * Math.PI) / 2); p.set('part', 1); const l = heads.map((v) => { p.set('position', xyz('position', v)); p.set('normal', xyz('normal', v)); p.run(); return p.get('gl_Position'); }); return [0, 1, 2].map((c) => mean(l.map((q) => q[c]))); };
    const [flat, real] = [card, mind].map((p) => { const a = head(p, 0), b = head(p, crowd.u.uBrink.value); return [(a[0] - b[0]) * end, a[1] - b[1]]; }); check('  boyanmışı da gerçeği de sahaya doğru eğilir', [flat, real].every(([out, down]) => out > 0.15 && out < 0.5 && down > 0 && down < 0.2), `baş ${f2(flat[0])} / ${f2(real[0])} m öne, ${f2(flat[1])} / ${f2(real[1])} m aşağı`);
  }
  fresh(); wait(3, end * 46, 0, 1, danger(46) * 0.25); check('  top kalecinin elindeyken kimse eğilmez', share(look(near), leans) < 0.03, pct(share(look(near), leans)));

  /** a chance of the home side that comes to nothing: everybody's hands, twenty times a second */
  const chance = (e: any) => { fresh(); wait(2, end * 40); const was = look(near); tell(e, end * 50, 5); const film: Seen[][] = []; wait(4, end * 49, 5, 0, 0.2, (t) => { if (Math.round(t * 60) % 3 === 0) film.push(look(near)); }); return { was, film }; }, at = (f: Seen[][], t: number) => f[Math.round(t * 20) - 1], by = { team: 0 };
  const cases = { aut: { e: 'miss', by, close: true, pen: false }, direk: { e: 'post', hot: false, by }, kurtarış: { e: 'save', by, caught: false, hot: true, kind: 'top' } };
  for (const [what, e] of Object.entries(cases)) {
    const { was, film } = chance(e), a = at(film, 0.9), b = at(film, 2.4), head = share(a, does('head')), cheer = share(b, does('clap', 'fists')); check(`  ${what}: önce eller başa, sonra alkış ve yumruk`, !was.some((s) => s.w > 0) && head > 0.35 && head < 0.75 && share(a, does('clap', 'throw', 'pray')) > 0.15 && cheer > 0.3 && share(b, does('head')) < head * 0.6, `0,9 s: ${pct(head)} eller başta; 2,4 s: ${pct(share(b, does('head')))} başta, ${pct(cheer)} alkış/yumruk`);
  }
  {
    const { film } = chance(cases.direk), turn = near.map((m, i) => ({ d: Math.hypot(m.p[0] - end * 50, m.p[2] - 5), lot: m.lot, t: film.findIndex((s, k) => k > 10 && s[i].w > 0.5 && ['clap', 'fists'].includes(s[i].act)) / 20 })).filter((q) => q.t > 0.5), close = turn.filter((q) => q.d < 18).map((q) => q.t), wide = turn.filter((q) => q.d > 26).map((q) => q.t);
    check('  toparlanma yakından uzağa ve öbek öbek gider', mid(wide) > mid(close) + 0.08 && mid(turn.map((q) => q.t), 0.9) - mid(turn.map((q) => q.t), 0.1) > 0.4, `yakında ${f2(mid(close))} s, uzakta ${f2(mid(wide))} s`);
    const easy = at(chance({ e: 'save', by, caught: true, hot: false, kind: 'basket' }).film, 0.9); check('  kolay tutulan topta tribün dövünmez', share(easy, does('head')) < 0.35, `${pct(share(easy, does('head')))} eller başta`);
  }
  { // a goal of the home side
    fresh(); wait(2, end * 40); tell({ e: 'goal', team: 0 }, end * 50.5); const home = some(all.filter((m) => !m.club), 900), dist = home.map((m) => Math.hypot(m.p[0] - end * 50.5, m.p[2])), when = home.map(() => 0); let burst: Seen[] = [], later: Seen[] = [], most = 0; const joy = does('jump', 'fists', 'scarf');
    wait(6, end * 51, 0, 0, 0.4, (t) => { const i = Math.round(t * 60); if (i % 3) return; look(home).forEach((s, k) => { if (s.w > 0.5) when[k] ||= t; }); if (i === 60) burst = look(near); if (i === 330) later = look(near); });
    const ring = [[0, 25], [35, 60], [90, 200]].map(([a, b]) => mid(when.filter((t, i) => t && dist[i] >= a && dist[i] < b))); check('  gol: sevinç kale arkasından bütün stada kademe kademe yayılır', ring[1] > ring[0] + 0.2 && ring[2] > ring[1] + 0.4, `ortanca ${ring.map(f2).join(' / ')} s (kale arkası, köşeler, karşı uç)`);
    const hop = (l: Seen[]) => mean(l.filter((s) => s.act === 'jump' && s.w > 0.5).map((s) => s.live)); check('  en yüksek ilk anda zıplar, sonra öbekler sırayla', share(burst, joy) > 0.8 && share(burst, does('jump')) > share(later, does('jump')) + 0.15 && hop(burst) > hop(later) + 0.5, `zıplayan ${pct(share(burst, does('jump')))} > ${pct(share(later, does('jump')))}, yükseklik ${f2(hop(burst))} > ${f2(hop(later))} kat`);
    /** 1 = all of them in the air in the same moment, 0 = every which way */
    const beat = new Map<string, number[]>(), full = behind(end); look(full).forEach((s, i) => { if (s.act === 'jump') beat.set(full[i].lot, [...(beat.get(full[i].lot) ?? []), s.beat * Math.PI * 2]); }); const one = (a: number[]) => Math.hypot(mean(a.map(Math.cos)), mean(a.map(Math.sin))); most = one([...beat.values()].flat()); const own = mean([...beat.values()].filter((a) => a.length > 5).map(one)); check('  her öbeğin kendi ritmi var, tribünün ortak ritmi yok', own > 0.75 && own < 0.98 && most < 0.3, `öbek içinde uyum ${f2(own)}, bütün kale arkasında ${f2(most)}`);
  }
  { // the same goal, seen by both: the visitors' corner is on the right, so it is measured there
    const corner = all.filter((m) => m.club && m.low), next = all.filter((m) => !m.club && m.low && m.p[0] > 45 && m.p[2] < 0), first = (l: Man[], team: number) => { fresh(); wait(2, end * 40, 0, team); tell({ e: 'goal', team }, end * 50.5); const when = l.map(() => 0); let acts: Seen[] = []; wait(3.4, end * 51, 0, team, 0.4, (t) => { look(l).forEach((s, k) => { if (s.w > 0.5) when[k] ||= t; }); acts = look(l); }); return { t: mid(when.filter(Boolean)), acts }; }, c = some(corner, 160), h = some(next, 160);
    const gladC = first(c, 1), sadC = first(c, 0), gladH = first(h, 0), sadH = first(h, 1), up = (l: Seen[]) => share(l, does('jump', 'fists', 'scarf')); check('  iki taraf aynı golü ayrı anda ve ters yaşar', sadC.t > gladC.t + 0.2 && sadH.t > gladH.t + 0.2 && up(gladC.acts) > 0.75 && up(gladH.acts) > 0.6 && !up(sadC.acts) && !up(sadH.acts), `konuk köşesi: attığında ${f2(gladC.t)} s, yediğinde ${f2(sadC.t)} s; yanındaki ev sahibi ${f2(gladH.t)} / ${f2(sadH.t)} s`);
  }
}

{ // a cross against the post, a minute after the others have had a shot: it is the side of the cross that sighs
  const sighs = (now: number) => { fresh(); M.hear({ e: 'post', hot: false }, { ball: { x: 50, z: 4, lastTeam: 0 }, score: [0, 0], so: null, lastShot: { by: { team: 1 }, t: 0 }, now } as any); return NEWS[Math.floor(M.now[3]) - 1] === 'ache' ? 0 : 1; }; check('direkte üzülen, topu direğe gönderen taraftır', sighs(1) === 1 && sighs(60) === 0);
}

console.log(`\n3. ${GAMES} MAÇ`);
{
  const lead: number[] = [], ready: number[] = [], brink: number[] = [], goals = [0, 0], wrong: string[] = [], asked = new Set<string>(), us: number[] = []; let shots = 0, unasked = 0, waves = 0, sizes = 0, told = 0;
  /** notes every question to the match */
  const eye = (S: Sim) => { const spy = (o: any, name: string): any => new Proxy(o, { get: (q, k) => { const v = q[k], n = name + String(k); asked.add(n); return v && typeof v === 'object' && ['ball', 'lastShot', 'lastShot.by'].includes(n) ? spy(v, n + '.') : v; } }); return spy(S, ''); };
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 52000 + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]), none = newInput(); let heat = 0, open = 0; M.calm(); S.setPhase('kickoff');
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); const before = [...M.now];
      for (const e of S.events.splice(0)) {
        const was = [...M.now]; M.hear(e, eye(S)); const kind = (side: number) => (M.now[side * 4 + 2] !== was[side * 4 + 2] || M.now[side * 4 + 3] !== was[side * 4 + 3] ? NEWS[Math.floor(M.now[side * 4 + 3]) - 1] : '');
        if (e.e === 'kick' && ['shot', 'volley', 'bicycle', 'header', 'chip'].includes(e.kind)) { heat = 1; if (S.phase === 'play' && S.lastShot?.t === S.now) { shots++; ready.push(M.brink); lead.push(open ? S.now - open : 0); } if (kind(0) || kind(1)) wrong.push('şuta sonuç tepkisi'); }
        if (e.e === 'save' || e.e === 'post') heat = 1;
        if (e.e === 'goal') { told++; goals[S.period > 1 ? 1 : 0]++; heat = 1; const k = [kind(e.team), kind(1 - e.team)]; if (k[0] !== 'joy' || k[1] !== 'grief') wrong.push(`gol: ${k}`); if (Math.sign(M.now[e.team * 4]) !== S.dir[e.team] || Math.abs(M.now[e.team * 4]) < 49) wrong.push('gol yanlış uçta'); }
        else if (kind(0) === 'joy' || kind(1) === 'joy') { if (e.e !== 'phase' && e.e !== 'so' && e.e !== 'sowin') wrong.push(`${e.e}: golsüz sevinç`); }
      }
      const news = [...M.now], ot = S.ball.owner?.team ?? S.ball.lastTeam, dn = S.danger * (S.phase === 'play' ? 1 : 0.4), rush = S.ball.x * S.dir[ot] > 0 ? dn : dn * 0.25, hush = S.set?.kind === 'penalty' || (S.phase === 'play' && !!S.pk && S.pk.t >= 0 && S.pk.t < 0.9) ? 1 : 0; heat = Math.max(0, heat - DT * 0.35);
      const c = performance.now(); frame(S.ball.x, S.ball.z, ot, rush, hush, heat, S.lastMinute || S.period > 2 ? 0.22 : 0); us.push(performance.now() - c); for (const s of [0, 1]) if (M.now[s * 4 + 2] !== news[s * 4 + 2] && NEWS[Math.floor(M.now[s * 4 + 3]) - 1] !== 'song') unasked++; if (crowd.u.uWave.value !== -1) waves++; if (before.length !== 8 || M.now.some((v) => !Number.isFinite(v)) || !(M.brink >= 0 && M.brink <= 1)) sizes++;
      if (S.phase === 'play') { brink.push(M.brink); if (M.brink > 0.3) open ||= S.now; else open = 0; } else open = 0;
      if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as 0 | 1); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
  }
  check('her golde atan taraf sevinir, yiyen yıkılır, iki yarıda da doğru uçta', !wrong.length && goals[0] > 0 && goals[1] > 0, wrong.length ? [...new Set(wrong)].join(', ') : `ilk yarı ${goals[0]}, sonra ${goals[1]} gol`);
  check('hiçbir haber olaydan önce ya da kendiliğinden gelmez', !unasked && told === goals[0] + goals[1], `${shots} şutta sonuç beklendi`);
  const may = ['ball', 'ball.x', 'ball.z', 'ball.lastTeam', 'score', 'so', 'now', 'lastShot', 'lastShot.by', 'lastShot.t', 'lastShot.by.team'], more = [...asked].filter((k) => !may.includes(k)); check('şutun nereye gittiğini sormaz', !more.length && asked.has('ball.x'), more.join(', ') || [...asked].join(', '));
  check('şut geldiğinde gerilim çoğu kez başlamıştır, oyunun kalanında seyrektir', share(ready, (v) => v > 0.3) > 0.5 && share(brink, (v) => v > 0.3) < 0.35, `şutların ${pct(share(ready, (v) => v > 0.3))}'inde, ortanca ${f2(mid(lead.filter(Boolean)))} s önce; oyun süresinin ${pct(share(brink, (v) => v > 0.3))}'inde`);
  check('ana tribünde kendiliğinden dalga yok, değerler sağlam', !waves && !sizes); check('kare başına hesap', mean(us) < 0.02, `${(mean(us) * 1000).toFixed(1)} µs`);
}

console.log('\n4. BEDEL');
{
  const bytes = Object.entries(seats.attributes).filter(([k]) => k !== 'position').reduce((s, [, a]) => s + (a as THREE.BufferAttribute).itemSize * (a as THREE.BufferAttribute).array.BYTES_PER_ELEMENT, 0); check('kişi başına veri ve üçgen eskisi kadar', bytes === 40 && seats.index!.count === 6, `${bytes} bayt, ${seats.index!.count / 3} üçgen, ${seats.instanceCount} kişi`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
