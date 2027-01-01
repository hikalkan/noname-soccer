// node --experimental-transform-types tools/fanwave.ts [matches] - how a goal, a great save and a near miss run through the stands, and what they mean to either side. Out of the shader of the game itself, without a browser
// 1. the way of the news: from the goal outwards, lot by lot, never as a circle, never all at once
// 2. what it is worth: a late leveller, the lead, one more, a consolation; and how the same goal looks from the other side
// 3. a chance that is gone and a ball that comes back: hands on heads only while there is time for it
// 4. whole matches: every goal weighs what the score says, nobody stirs before it is in
// 5. a frozen picture stands still, nobody is torn from one pose into another, and what it all costs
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
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' };
  if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
const { BLOCKS, Crowd } = await import('../src/render/crowd.ts'), { ACT, ACTS, cards, MIND, NEWS, PERSON } = await import('../src/render/supporters.ts'), { TEAMS } = await import('../src/player/kit.ts');

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const DT = 1 / 60, GAMES = +(process.argv[2] ?? 6), pct = (v: number) => `yüzde ${(100 * v).toFixed(0)}`, f2 = (v: number) => v.toFixed(2);
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), mid = (a: number[], p = 0.5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)] ?? 0, spread = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

// ------------------------------------------------------------------ the stands
const scene = new THREE.Scene(), crowd = new Crowd(), M = crowd.mood, ball = new THREE.Vector3(); crowd.build(scene, TEAMS[0].kit, TEAMS[3].kit, 1);
const vertex = (src: string) => compile(assemble('uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec3 normal;\n' + src, THREE.ShaderChunk as any, {}), {}, 'vertex');
const person = vertex(PERSON.vertex), card = vertex(cards(BLOCKS).vertex), read = person.fn('mind'), names = Object.keys(ACT), seats = crowd.mesh.geometry as THREE.InstancedBufferGeometry;
interface Man { p: number[]; a: number[]; i: number; club: number; lot: string }
interface Seen { act: string; w: number; lean: number; live: number; beat: number }
const at = (k: string, i: number) => { const a = seats.attributes[k] as THREE.BufferAttribute, d = a.normalized ? 255 : 1; return Array.from({ length: a.itemSize }, (_, c) => a.array[i * a.itemSize + c] / d); };
const all: Man[] = Array.from({ length: seats.instanceCount }, (_, i) => { const a = at('iA', i); return { p: at('iP', i), a, i, club: +(a[2] > 0.5), lot: a[2].toFixed(6) }; });
const far = (m: Man, x: number, z = 0) => Math.hypot(m.p[0] - x, m.p[2] - z), some = (l: Man[], n: number) => { const k = Math.max(1, Math.floor(l.length / n)); return l.filter((_, i) => i % k === 0); };
const home = all.filter((m) => !m.club), guests = all.filter((m) => m.club);
/** hands what the game knows right now to a shader: all of it, whatever it is called */
const feed = (p: typeof person) => { for (const { n, q, t } of p.io) { const v = (crowd.u as any)[n]?.value; if (q !== 'uniform' || v == null) continue; const m = /^vec(\d)\[(\d+)\]$/.exec(t); p.set(n, m ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : typeof v === 'number' || ArrayBuffer.isView(v) ? v : v.toArray()); } };
const look = (l: Man[]): Seen[] => { feed(person); return l.map((m) => { person.set('iP', m.p); person.set('iA', m.a); const { calm, news, w } = read(), n = w[0] > 0.5 ? news : calm; return { act: names[n[2] < 0.5 ? n[0] : n[1]], w: w[0], lean: w[3], live: w[2], beat: n[3] }; }); };
const share = <T,>(l: T[], f: (x: T) => boolean) => l.filter(f).length / Math.max(1, l.length), on = (s: Seen) => s.w > 0.5, does = (...a: string[]) => (s: Seen) => on(s) && a.includes(s.act);

let T = 40;
/** what app.ts makes of the match for the stands */
const stir = (t: number, team: number, rush: number, last = 0) => 0.28 + last * 0.6 + rush * (t === team ? 0.5 : 0.1);
const frame = (x: number, z: number, team: number, rush: number, last = 0) => { crowd.u.uTime.value = T += DT; crowd.update(DT, stir(0, team, rush, last), stir(1, team, rush, last), 0, ball.set(x, 0.1, z)); };
const wait = (secs: number, x: number, z: number, team: number, rush: number, each?: (t: number, n: number) => void) => { for (let i = 1; i <= Math.round(secs * 60); i++) { frame(x, z, team, rush); each?.(i * DT, i); } };
interface Scene { score?: number[]; late?: boolean; x: number; z?: number }
const tell = (e: any, q: Scene) => M.hear(e as Ev, { ball: { x: q.x, z: q.z ?? 0, lastTeam: 0 }, score: q.score ?? [0, 0], so: null, lastShot: { by: { team: e.by?.team ?? 0 }, t: 0 }, now: 1 } as any);
/** a match that has been quiet for a while, then an attack of `team` */
const attack = (team: number, q: Scene) => { M.calm(); if (q.late) { tell({ e: 'lastminute' }, q); M.now.fill(0); /* without the song it starts */ } wait(8, 0, 0, team, 0); wait(2, q.x * 0.8, q.z ?? 0, team, 0.9); };
/** what these people do from the news on, twenty times a second */
const film = (l: Man[], e: any, q: Scene, secs: number, after = { x: q.x, z: q.z ?? 0, rush: 0.2 }) => { const team = e.team ?? e.by.team, out: Seen[][] = []; attack(team, q); tell(e, q); wait(secs, after.x, after.z, team, after.rush, (_, n) => { if (n % 3 === 0) out.push(look(l)); }); return out; };
const heard = (f: Seen[][]) => f[0].map((_, i) => (f.findIndex((s) => on(s[i])) + 1) / 20), then = (f: Seen[][], t: number) => f[Math.round(t * 20) - 1], /** how long it has hold of them, without the song that may follow */ long = (f: Seen[][]) => f[0].map((_, i) => { const a = f.findIndex((s) => on(s[i])), b = f.findIndex((s, k) => k > a && !on(s[i])); return a < 0 ? 0 : ((b < 0 ? f.length : b) - a) / 20; });

/** the rule before this one, measured with this very tool */
const WAS = { sector: 0.04, lots: 0.48, save: 1.15, joy: 11.2, grief: 8.85, flags: 0.18, loose: 0.88, hand: 0.71, lean: 0.98, ops: 29, us: 0.6 };

console.log('\n1. HABERİN YOLU');
for (const end of [1, -1]) {
  const L = some(home, 6000), d = L.map((m) => far(m, end * 50.5)), t = heard(film(L, { e: 'goal', team: 0 }, { x: end * 50.5, score: [1, 0] }, 4)), ring = [[0, 25], [35, 60], [90, 200]].map(([a, b]) => mid(t.filter((v, i) => v && d[i] >= a && d[i] < b)));
  check(`${end > 0 ? 'sağ' : 'sol'} kalede gol: kale arkası, köşeler, karşı uç sırayla`, ring[1] > ring[0] + 0.2 && ring[2] > ring[1] + 0.4 && mid(t, 0.99) < 3.2, `ortanca ${ring.map(f2).join(' / ')} s, sonuncular ${f2(mid(t, 0.99))} s`);
  // at the same distance: how much later is he than the others there, and how much of that has he in common with his neighbours
  const band = new Map<number, number[]>(); d.forEach((v, i) => { if (t[i]) band.set(Math.floor(v / 6), [...(band.get(Math.floor(v / 6)) ?? []), t[i]]); }); const base = new Map([...band].map(([k, l]) => [k, mean(l)])), late = t.map((v, i) => v - base.get(Math.floor(d[i] / 6))!), group = (key: (m: Man) => string) => { const g = new Map<string, number[]>(); L.forEach((m, i) => { if (t[i]) g.set(key(m), [...(g.get(key(m)) ?? []), late[i]]); }); return [...g.values()].filter((l) => l.length > 3).map(mean); };
  const sector = spread(group((m) => `${Math.floor(m.p[0] / 14)},${Math.floor(m.p[2] / 14)}`)), lots = spread(group((m) => m.lot)) / spread(late);
  check('  aynı uzaklıkta kimi kesim önce, kimi sonra kalkar; dalga çember değildir', sector > 0.08, `kesimler arası ${f2(sector)} s (önce ${f2(WAS.sector)})`); check('  arkadaşlar birlikte fark eder ama aynı karede değil', lots > 0.6 && lots < 0.95, `gecikmenin ${pct(lots)}'i öbeğin ortak payı (önce ${pct(WAS.lots)})`);
  const step = Array.from({ length: 80 }, (_, i) => share(t, (v) => Math.abs(v - i / 20) < 0.051)); check('  stadın hiçbir anında herkes birden kalkmaz', Math.max(...step) < 0.16, `0,1 saniyede en çok ${pct(Math.max(...step))}`);
}
{
  const L = some(home, 2500), d = L.map((m) => far(m, 50, 3)), by = { team: 0 }, gap = (e: any) => { const t = heard(film(L, e, { x: 50, z: 3 }, 3.5)), of = (a: number, b: number) => mid(t.filter((v, i) => v && d[i] >= a && d[i] < b)); return of(90, 200) - of(0, 25); };
  const great = gap({ e: 'save', by, caught: false, hot: true, kind: 'top' }), plain = gap({ e: 'save', by, caught: false, hot: false, kind: 'low' }); check('kritik kurtarış tribünü gözle görülür biçimde dolaşır, sıradanı çabuk geçer', great > 1.35 && great > plain + 0.2, `kale arkasından karşı uca ${f2(great)} s (önce ${f2(WAS.save)}), sıradan kurtarış ${f2(plain)} s`);
}

console.log('\n2. GOLÜN DEĞERİ');
{
  const near = some(home.filter((m) => far(m, 50.5) < 45), 500), left = some(home.filter((m) => far(m, -50.5) < 45), 500), corner = some(guests, 300), CASES: Record<string, Scene> = { teselli: { x: 50.5, score: [1, 3] }, 'farkı açan': { x: 50.5, score: [4, 1] }, eşitlik: { x: 50.5, score: [1, 1] }, 'öne geçiren': { x: 50.5, score: [1, 0] }, 'son dakika eşitlik': { x: 50.5, score: [1, 1], late: true }, 'son dakika öne geçiren': { x: 50.5, score: [2, 1], late: true } };
  const rows = Object.entries(CASES).map(([name, q]) => {
    const us = film(near, { e: 'goal', team: 0 }, q, 15), them = film(left, { e: 'goal', team: 1 }, { ...q, x: -50.5, score: [...q.score!].reverse() }, 13), a = then(them, 2), b = then(them, 5);
    const r = { name, joy: mid(long(us)), wild: share(then(us, 4), does('jump')), clap: share(then(us, 4), does('clap')), sad: mid(long(them)), head: share(a, does('head')), wave: share(a, does('throw')), still: share(b, does('head', 'pray')), lift: share(b, does('clap')), end: share(us.at(-1)!, does('jump')) };
    console.log(`    ${name.padEnd(24)} atan: ${f2(r.joy)} s, 4. sn zıplayan ${pct(r.wild)}, alkışlayan ${pct(r.clap)} | yiyen: ${f2(r.sad)} s, eller başta ${pct(r.head)}, kol savuran ${pct(r.wave)}, 5. sn donmuş ${pct(r.still)}, alkışla toparlayan ${pct(r.lift)}`); return r;
  }), [solace, more, level, lead, lateLevel, lateLead] = rows;
  check('sevinç golün değeri kadar sürer', solace.joy < more.joy && more.joy < level.joy && level.joy < lead.joy && lead.joy < lateLead.joy + 0.01 && lateLevel.joy > level.joy + 1, `${rows.map((r) => f2(r.joy)).join(' < ')} s (önce hepsi ${f2(WAS.joy)}, yiyende ${f2(WAS.grief)})`); check('rahat skorda alkış, son dakikada zıplama', more.clap > lead.clap + 0.05 && lateLead.wild > more.wild + 0.08, `alkış ${pct(more.clap)} / ${pct(lead.clap)}, zıplama ${pct(lateLead.wild)} / ${pct(more.wild)}`);
  check('yiyen taraf: önemsiz golde kızar ve toparlanır, son dakikada donup kalır', solace.wave > lateLead.wave + 0.08 && lateLead.head > solace.head + 0.08 && lateLead.still > lead.still + 0.05 && solace.lift > lateLead.lift + 0.05, `kol savuran ${pct(solace.wave)} / ${pct(lateLead.wave)}, eller başta ${pct(solace.head)} / ${pct(lateLead.head)}`);
  check('hiçbiri sonsuza dek zıplamaz', rows.every((r) => r.end < 0.03), `15 sn sonra en çok ${pct(Math.max(...rows.map((r) => r.end)))}`);
  // the replay begins 4 to 6 seconds after the goal: until then the stand must still be in it, whatever the goal was worth
  { const q = CASES.teselli, a = then(film(near, { e: 'goal', team: 0 }, q, 6.2), 6.1), b = then(film(left, { e: 'goal', team: 1 }, { x: -50.5, score: [3, 1] }, 6.2), 6.1); check('tekrar başlayana dek en küçük gol bile tribünde yaşar', share(a, on) > 0.55 && share(b, on) > 0.55, `6,1 s sonra ${pct(share(a, on))} / ${pct(share(b, on))}`); }
  { // the same goal, seen by both sides at their own places
    const q = CASES['son dakika eşitlik'], up = does('jump', 'fists', 'scarf'), g = film(corner, { e: 'goal', team: 1 }, q, 4), h = film(some(home.filter((m) => m.p[0] > 20 && far(m, 50.5) > 35 && far(m, 50.5) < 55), 300) /* no nearer to it than the corner */, { e: 'goal', team: 1 }, q, 4); check('konuk köşesi coşarken yanındaki ev sahibi geç kalır ve susar', mid(heard(h)) > mid(heard(g)) + 0.2 && share(then(g, 3), up) > 0.75 && !share(then(h, 3), up), `${f2(mid(heard(g)))} / ${f2(mid(heard(h)))} s, 3. sn kollar havada ${pct(share(then(g, 3), up))} / ${pct(share(then(h, 3), up))}`);
  }
  { // the flags are where the loudest are, and they fly when the news has got there
    attack(0, { x: 50.5 }); const was = M.lift[0]; tell({ e: 'goal', team: 0 }, { x: 50.5, score: [1, 0] }); let first = 0; wait(5, 50.5, 0, 0, 0.2, (t) => { if (M.lift[0] > was + 0.15) first ||= t; }); check('karşı uçtaki bayraklar golü tribünden önce bilmez', first > 1.5 && first < 3 && M.lift[0] > 0.9, `${f2(first)} s sonra kalkar (önce ${f2(WAS.flags)})`);
  }
}

console.log('\n3. KAÇAN GOL VE DÖNEN TOP');
{
  const near = some(home.filter((m) => far(m, 50, 3) < 32), 500), back = some(home.filter((m) => far(m, 50, 3) > 105), 500), by = { team: 0 }, miss = { e: 'miss', by, close: true, pen: false }, save = { e: 'save', by, caught: false, hot: true, kind: 'top' }, head = does('head', 'pray', 'throw');
  const a = film(near, miss, { x: 50, z: 3, score: [1, 1] }, 6), b = film(near, miss, { x: 50, z: 3, score: [1, 1], late: true }, 6), c = film(near, miss, { x: 50, z: 3, score: [4, 0], late: true }, 6); check('son dakikada kaçan gol daha uzun yaşanır, farklı skorda yaşanmaz', mid(long(b)) > mid(long(a)) + 0.35 && Math.abs(mid(long(c)) - mid(long(a))) < 0.2, `${f2(mid(long(b)))} s; olağan ${f2(mid(long(a)))} s, 4-0'da ${f2(mid(long(c)))} s`);
  const e = film(back, miss, { x: 50, z: 3 }, 6); check('uzaktakiler daha geç ve daha kısa tepki verir', mid(heard(e)) > mid(heard(a)) + 0.8 && mid(long(e)) < mid(long(a)) - 0.4, `${f2(mid(heard(a)))} s'de ${f2(mid(long(a)))} s; karşı uçta ${f2(mid(heard(e)))} s'de ${f2(mid(long(e)))} s`);
  // the same save: once the ball is cleared, once it lies in front of the goal and the attack goes on
  const gone = film(near, save, { x: 50, z: 3 }, 3, { x: 22, z: 20, rush: 0.2 }), loose = film(near, save, { x: 50, z: 3 }, 3, { x: 43, z: 4, rush: 0.95 }), [g, l] = [gone, loose].map((f) => ({ gasp: Math.max(...f.slice(0, 20).map((s) => share(s, head))), later: share(then(f, 1.7), head), lean: share(then(f, 1.7), (s) => s.lean > 0.3) }));
  check('top oyundaysa yalnız irkilir, yeniden topa eğilir', l.gasp > 0.3 && l.later < g.later * 0.5 && l.lean > 0.4 && g.lean < 0.05, `1,7. saniyede eller başta ${pct(l.later)} (önce ${pct(WAS.loose)}), uzaklaşınca ${pct(g.later)}; öne eğilen ${pct(l.lean)} / ${pct(g.lean)}`);
}

console.log(`\n4. ${GAMES} MAÇ`);
{
  const L = some(all, 240), worth: { d: number; late: boolean; n: number; m: number }[] = [], none = newInput(); let early = 0, chances = 0, alive = 0, looks = 0;
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 61000 + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]); M.calm(); S.setPhase('kickoff'); let late = false, asked = 0;
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none);
      for (const e of S.events.splice(0)) {
        // whoever has a goal in him already before it is told has looked into the future
        if (e.e === 'goal') { looks++; const f = [0, 1].map((s) => NEWS[Math.floor(M.now[s * 4 + 3]) - 1]); if ((f.includes('joy') || f.includes('grief')) && T - Math.max(M.now[2], M.now[6]) < 5) early++; }
        if (e.e === 'lastminute') late = true; M.hear(e, S);
        if (e.e === 'goal') { const o = e.team * 4, q = 4 - o; worth.push({ d: S.score[e.team] - S.score[1 - e.team], late, n: M.now[o + 3] % 1, m: M.now[q + 3] % 1 }); if (look(L).some((s) => s.w > 0.5 && ['jump', 'fists'].includes(s.act) && s.live > 1.3)) early++; }
        if (e.e === 'save' && !e.caught && e.by) { chances++; asked = 60; }
      }
      const ot = S.ball.owner?.team ?? S.ball.lastTeam, dn = S.danger * (S.phase === 'play' ? 1 : 0.4); frame(S.ball.x, S.ball.z, ot, S.ball.x * S.dir[ot] > 0 ? dn : dn * 0.25, S.lastMinute || S.period > 2 ? 0.22 : 0); if (asked && !--asked && M.brink > 0.6 && S.phase === 'play') alive++;
      if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as 0 | 1); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
  }
  const of = (f: (w: (typeof worth)[0]) => boolean, k: 'n' | 'm') => mean(worth.filter(f).map((w) => w[k])), lead = (w: (typeof worth)[0]) => w.d === 1 && !w.late, easy = (w: (typeof worth)[0]) => Math.abs(w.d) > 1 && !w.late;
  check('gerçek maçta golün değeri skordan gelir', worth.length > 8 && of(lead, 'n') > of(easy, 'n') + 0.1 && of(lead, 'm') > of(easy, 'm') + 0.05 && worth.every((w) => !w.late || Math.abs(w.d) > 1 || w.n > 0.79), `${worth.length} gol: ${worth.map((w) => `${w.d > 0 ? '+' : ''}${w.d}${w.late ? '!' : ''} ${f2(w.n)}/${f2(w.m)}`).join(', ')}`);
  check('gol haberinden önce kimse golü yaşamaz', !early && looks === worth.length); console.log(`    ${chances} çelinen şutun ${alive} tanesinde top bir saniye sonra hâlâ tehlikeliydi`);
}

console.log('\n5. DURAN RESİM VE BEDEL');
{
  const L = some(all, 700), q: Scene = { x: 50, z: 3, score: [2, 1], late: true }, by = { team: 0 };
  /** where his hands are without the beat, metres from the chest, and how far he leans out */
  const poses = () => { feed(person); return L.map((m) => { person.set('iP', m.p); person.set('iA', m.a); const { calm, news, w } = read(), hand = (c: number) => { const of = (v: number[]) => { const [a, b] = [v[0], v[1]].map((n) => ACTS[names[n] as keyof typeof ACTS][c]); return a + (b - a) * v[2]; }; return of(calm) + (of(news) - of(calm)) * w[0]; }; return [0, 1, 2, 4, 5, 6].map(hand).concat(w[3]); }); };
  /** the furthest a hand gets in one picture, among all but the wildest two in a hundred people */
  const torn = (news: [number, any][], secs: number) => { attack(0, q); let prev = poses(); const most = L.map(() => 0); let lean = 0; wait(secs, q.x * 0.8, 3, 0, 0.9, (_, n) => { const now = poses(); now.forEach((p, i) => { most[i] = Math.max(most[i], Math.hypot(...[0, 1, 2].map((c) => p[c] - prev[i][c])), Math.hypot(...[3, 4, 5].map((c) => p[c] - prev[i][c]))); lean =Math.max(lean, Math.abs(p[6] - prev[i][6])); }); prev = now; for (const [at, e] of news) if (n === Math.round(at * 60)) { if (e === 'song') M.sing(0, 0.9); else tell(e, q); } }); return { hand: mid(most, 0.98), lean }; };
  const goal = { e: 'goal', team: 0 }, rebound = torn([[0.1, { e: 'save', by, caught: false, hot: true, kind: 'top' }], [1.6, goal]], 5), song = torn([[0.1, 'song'], [4.5, goal]], 8), hand = Math.max(rebound.hand, song.hand), lean = Math.max(rebound.lean, song.lean);
  check('kurtarıştan ya da tezahürattan gole geçerken kimse pozundan koparılmaz', hand < 0.15 && lean < 0.15, `bir karede el en çok ${f2(hand)} m (önce ${f2(WAS.hand)}), eğilme ${f2(lean)} (önce ${f2(WAS.lean)})`);
  tell({ e: 'goal', team: 0 }, q); wait(1.5, 50.5, 0, 0, 0.2); const a = JSON.stringify(look(L)), m = [...M.now, ...M.lift, M.brink].join(); for (let i = 0; i < 30; i++) crowd.update(0, 0.9, 0.2, 0, ball); check('fotoğrafta zaman durunca tribün de durur', JSON.stringify(look(L)) === a && [...M.now, ...M.lift, M.brink].join() === m);
  /** the colours of some painted men right now */
  const paint = () => { feed(card); return L.slice(0, 200).map((n) => { for (const k of ['iP', 'iA', 'iC', 'iL', 'iS']) card.set(k, at(k, n.i)); card.set('position', [0, 0.5, 0]); card.run(); return ['cSkin', 'cHair', 'cShirt', 'cLegs'].map((k) => card.get(k)); }); }; const loud = paint(); M.calm(); wait(4, 0, 0, 0, 0); check('coşku kimseyi parlatmaz', JSON.stringify(paint()) === JSON.stringify(loud));
  const ops = (MIND.match(/\b(sin|cos|atan|sqrt|distance|rnd|drift|smoothstep)\(/g) ?? []).length, calls = 300; attack(0, q); tell({ e: 'goal', team: 0 }, q); wait(1.5, 50.5, 0, 0, 0.2); look(L); const c = performance.now(); for (let i = 0; i < calls; i++) look(L); const us = ((performance.now() - c) * 1000) / calls / L.length, paints = performance.now(); for (let i = 0; i < 40; i++) paint(); const whole = ((performance.now() - paints) * 1000) / 40 / 200; let meshes = 0; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) meshes++; });
  check('gölgelendirici hemen hemen aynı işi yapar', ops <= WAS.ops * 1.12, `${ops} pahalı işlem (önce ${WAS.ops}); burada, işlemcide kişi başına ${f2(us)} µs (önce ${f2(WAS.us)}), boyanmış birinin bütün köşe hesabı ${f2(whole)} µs`); check('ek çizim çağrısı ve kişi başına ek veri yok', meshes === BLOCKS + 3 && Object.keys(seats.attributes).length === 6, `${meshes} ağ, ${Object.keys(seats.attributes).length} alan`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
