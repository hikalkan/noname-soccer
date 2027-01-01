// node tools/farewell.ts - the man of the match while his name is on the screen: is it his side in the picture from the first to the last moment of it, does he stand in the middle, in front and with his face to the lens, and is everything else about the farewell as it was? Who he is and what the caption says: tools/honour.ts
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { widen } from '../src/game/follow.ts';
import { SQUADS } from '../src/game/identity.ts';
import { Level, Salute, type Scene } from '../src/game/parade.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot, t0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones; only skin and canvas are left out, as in tools/parade.ts
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G; G.location = { search: '' };
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, NUMS } = await import('../src/game/actors.ts'), { FADE, until, when } = await import('../src/ui/honour.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const ok = (name: string, good: boolean, note: unknown = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(72)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(1) + ' cm', read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

type V = THREE.Vector3;
/** app.ts: the whistle, then the curtain, under which the scene begins; the result, which ends it */
const app = read('../src/app.ts'), RESULT = +(/!cine \? [\d.]+ : champ \? [\d.]+ : ([\d.]+), f: tell/.exec(app)?.[1] ?? 0), BEGINS = +(/if \(cine\) this\.later\.push\(\{ t: ([\d.]+)/.exec(app)?.[1] ?? NaN) + 0.39, LASTS = RESULT - BEGINS;
/** how it can end, seen from the side of the man of the match */
const ENDS = [['kazanan', 0, 0], ['kazanan', 1, 1], ['yenilen', 1, 0], ['yenilen', 0, 1], ['berabere', 0, -1], ['berabere', 1, -1]] as const, SEEDS = [3, 911, 20482], WINDOWS = [['16:9', 16 / 9], ['4:3', 4 / 3], ['dik telefon', 9 / 19.5], ['yatık telefon', 19.5 / 9]] as const;
const match = (seed: number, off: number[] = []) => { const S = new Sim({ half: 110, difficulty: 0.76, seed, human: true }, [0.8, 0.8]); for (const i of off) S.ps[i].off = true; S.setPhase('full'); return S; };
const scene = (S: Sim, won: number, star = -1): Scene => { const s = won < 0 ? new Level(S) : new Salute(S, won); s.front(star); return s; };
const lens = (s: Scene, aspect: number) => { const e = s.eye(); if (!e) return null; const c = new THREE.PerspectiveCamera(e.fov * widen(aspect), aspect, 0.1, 300); c.position.set(e.p.x, e.p.y, e.p.z); c.lookAt(e.l.x, e.l.y, e.l.z); c.updateMatrixWorld(); return c; };
/** where a point is in the picture, -1..1, null = behind the lens */
const see = (c: THREE.PerspectiveCamera, p: V) => { const v = p.clone().project(c); return v.z < 1 ? v : null; };

// ------------------------------------------------------------------
console.log('1. Yazı ve resim: 22 oyuncunun her biri, her sonuçta');
for (const [end, team, won] of ENDS) {
  let least = 9, off = 0, high = 0, foes = 0, hidden = 0, nearer = 0, frames = 0, few = 22; const where: string[] = [], shots = new Set<number>();
  for (const [name, aspect] of WINDOWS) for (const seed of SEEDS) for (let idx = 0; idx < 11; idx++) {
    const id = team * 11 + idx, s = scene(match(seed), won, id), from = when(team, won), to = until(from, s.cuts); least = Math.min(least, to - from);
    while (s.t < to + 0.25) { // and as long as it fades
      s.step(DT); if (s.t < from) continue; const c = lens(s, aspect); frames++; shots.add(s.shot); if (!c) { off = 9; continue; }
      const spot = (m: { x: number; z: number }) => { const p = new V3(m.x, 1.7, m.z), v = see(c, p); return v && { x: v.x, y: v.y, d: p.distanceTo(c.position) }; }, own = spot(s.men.find((m) => m.id === id)!); if (!own) { off = 9; continue; }
      if (Math.abs(own.x) > off) { off = Math.abs(own.x); where[0] = `${NUMS[idx]} ${name} t${s.t.toFixed(1)}`; } high = Math.max(high, Math.abs(own.y)); const were = foes;
      for (const m of s.men) {
        const v = m.id === id || m.id > 21 ? null : spot(m); if (!v || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue; if (+(m.id > 10) !== team) foes++;
        if (v.d < own.d - 0.3 && Math.abs(v.x - own.x) * v.d * Math.tan((c.fov * Math.PI) / 360) * aspect < 0.35) hidden++; if (v.d < own.d + 1 && Math.abs(v.x) < Math.abs(own.x)) nearer++;
      } if (aspect > 1) few = Math.min(few, foes - were);
    }
  }
  const side = team ? 'konuk' : 'ev sahibi'; ok(`${end}, ${side}: yazı boyunca oyuncu ortada, önünde kimse yok`, off < 0.3 && high < 0.5 && !hidden && !nearer, `ortadan en çok ${off.toFixed(2)} (1 = kenar; ${where[0]}), ${frames} kare, önü kapalı ${hidden}, ortaya daha yakın biri ${nearer}`);
  ok(`${end}, ${side}: ${won < 0 ? 'iki takım birlikte, resim değişmez' : 'sönene kadar rakip takımdan kimse resimde yok'}`, shots.size === 1 && (won < 0 ? few >= 4 : !foes), `${least.toFixed(1)} s okunur, sonra söner${won < 0 ? `; rakipten en az ${few} kişi` : ''}`); if (least < 1.85) ok('okumaya yeter', false, least);
}

// ------------------------------------------------------------------
console.log('\n2. Yer değiştirme');
{
  const wrong: string[] = [], say = (s: Scene) => s.men.map((m) => m.id).sort((a, b) => a - b).join(), place = (s: Scene, id: number) => { const m = s.men.find((q) => q.id === id)!; return [m.x, m.z, m.gx, m.gz].join(); };
  for (const won of [0, 1, -1]) for (let id = 0; id < 22; id++) {
    const cap = id > 10 ? 17 : 6, was = scene(match(911), won), S = match(911), dice = JSON.stringify(S.rng.s), s = scene(S, won, id), fail = (w: string) => wrong.push(`${won}/${id}: ${w}`); if (say(s) !== say(was)) fail('biri eksik ya da iki kez var'); if (place(s, id) !== place(was, cap) || place(s, cap) !== place(was, id)) fail('kaptanla yer değişmedi');
    for (const m of s.men) { if (m.id !== id && m.id !== cap && place(s, m.id) !== place(was, m.id)) fail(`${m.id} de kımıldadı`); if (m.mate >= 0 && s.men.find((q) => q.id === m.mate)?.mate !== m.id) fail('el sıkışan çift tutmuyor'); const w = m.who; if (w !== (m.id < 22 ? S.ps[m.id] : S.refs[m.id - 22]) || w.x !== m.x || w.z !== m.z) fail('beden başkasının'); }
    if (won < 0 && s.pair.join() !== (id > 10 ? [6, id] : [id, 17]).join()) fail(`ilk resimde ${s.pair}`); if (JSON.stringify(S.rng.s) !== dice) fail('maçın zarına dokunuldu');
  }
  ok('yalnız o ve kaptanı yer değişir, ötekiler olduğu yerde', !wrong.length, wrong.slice(0, 3).join(' | '));
  const sent = [0, 1, -1].flatMap((won) => [4, 20].map((id) => { const S = match(3, [id]), s = scene(S, won, id); for (let i = 0; i < 120; i++) s.step(DT); return !s.men.some((m) => m.id === id) && S.ps[id].off && S.ps[id].leave === 0 && s.cuts[0] === (won < 0 ? 3 : 2.8); })); ok('oyundan atılan sahneye dönmez, resimler onun için beklemez', sent.every(Boolean));
  const none = [scene(match(3), 0), scene(match(3), 1)].every((s) => s.cuts.join() === '2.8,4.8'), last = ENDS.map(([, team, won]) => LASTS - scene(match(3), won, team * 11 + 9).cuts.at(-1)!); ok('öne çıkan yoksa kurgu eskisi gibi, varsa da son resme zaman kalır', none && Math.min(...last) > 1.5, `sahne ${LASTS.toFixed(2)} s, son resim en az ${Math.min(...last).toFixed(1)} s`);
}

// ------------------------------------------------------------------
console.log('\n3. Gerçek bedenler');
{
  /** his limbs from joint to joint, and how thick they are, as in tools/parade.ts */
  const LIMB: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['head', 'top', 0.1], ...['L', 'R'].flatMap((s) => [['arm', 'fore', 0.045], ['fore', 'hand', 0.036], ['hand', 'tip', 0.03], ['thigh', 'shin', 0.07], ['shin', 'foot', 0.05]].map(([a, b, r]) => [a + s, b + s, r] as [string, string, number]))];
  const d1 = new V3(), d2 = new V3(), d3 = new V3(), cl = (x: number) => Math.max(0, Math.min(1, x)), gap = (p: V, q: V, a: V, b: V) => { d1.subVectors(q, p); d2.subVectors(b, a); d3.subVectors(p, a); const A = d1.dot(d1) || 1e-9, E = d2.dot(d2) || 1e-9, B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = n > 1e-9 ? cl((B * f - c * E) / n) : 0, t = (B * s + f) / E; if (t < 0 || t > 1) { t = cl(t); s = cl((B * t - c) / A); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
  interface Film { clash: number; at: string; near: number; jump: number; turn: number; lens: number; board: number; face: number; hang: number; held: number; same: string[] }
  const film = (won: number, star: number, seed: number, clubs: number[], off: number[] = []): Film => {
    R = new Rng(seed); const S = match(seed, off), s = scene(S, won, star), [home, away] = clubs.map((c) => ({ ...TEAM, squad: SQUADS[c] })), A = new Actors(S, home, away), cam = new THREE.PerspectiveCamera(), idle = newInput(), o: Film = { clash: 9, at: '', near: 9, jump: 0, turn: 0, lens: 9, board: 0, face: 0, hang: 0, held: 9, same: [] }; A.stage = s; A.sync(true);
    const from = when(+(star > 10), won), to = until(from, s.cuts), was = new Map<number, { x: number; z: number; f: number; clip: string }>(), pairs = s.men.filter((m) => m.mate > m.id).map((m) => ({ a: m.id, b: m.mate, d: [] as number[], out: [] as boolean[] })); let faced = 0, shown = 0;
    for (let i = 0; i < (won < 0 ? 10 : LASTS) * 60; i++) {
      A.prev(); S.step(DT, idle); S.events.length = 0; s.step(DT); A.update(DT, 1, cam, i * DT, 900); const c = lens(s, 16 / 9), J: Record<string, V>[] = [], began: string[] = [];
      for (const m of s.men) {
        const a = A.a[m.id], I = a.view.rig.idx, P: Record<string, V> = {}, w = was.get(m.id), clip = m.act?.clip ?? ''; for (const n in I) P[n] = A.joint(a, I[n], new V3()); P.top = A.joint(a, I.head, new V3(), 0, 0.17, 0.02); P.nose = A.joint(a, I.head, new V3(), 0, 0.08, 0.12); P.tipL = A.joint(a, I.handL, new V3(), 0.11, -0.11, 0); P.tipR = A.joint(a, I.handR, new V3(), -0.11, -0.11, 0); P.palmR = A.joint(a, I.handR, new V3(), -0.055, -0.055, 0); J[m.id] = P;
        if (w) { o.jump = Math.max(o.jump, hyp(m.x - w.x, m.z - w.z) - hyp(m.vx, m.vz) * DT); o.turn = Math.max(o.turn, Math.abs(Math.atan2(Math.sin(m.f - w.f), Math.cos(m.f - w.f))) / DT); if (clip && clip !== w.clip && !/shake/.test(clip)) { if (began.includes(clip)) o.same.push(`${clip} t${s.t.toFixed(1)}`); began.push(clip); } } was.set(m.id, { x: m.x, z: m.z, f: m.f, clip });
        if (c) { o.lens = Math.min(o.lens, P.head.distanceTo(c.position), P.handL.distanceTo(c.position), P.handR.distanceTo(c.position)); const v = see(c, P.top); if (v && v.x < -0.3 && v.x > -1 && v.y > 0.8 && v.y < 1.1) o.board++; if (m.id === star && s.t >= from && s.t < to) { shown++; faced += +(new V3().subVectors(P.nose, P.head).setY(0).normalize().dot(new V3().subVectors(c.position, P.head).setY(0).normalize()) > 0.3); } }
      }
      for (const a of s.men) for (const b of s.men) {
        if (b.id <= a.id) continue; const d = hyp(a.x - b.x, a.z - b.z), pair = a.mate === b.id; if (!pair) o.near = Math.min(o.near, d); if (d > 1.9 || i % 4) continue;
        const shake = pair && !!a.grasp && !!b.grasp; for (const [p, q, r] of LIMB) for (const [x, y, z] of LIMB) { if (shake && /^(fore|hand)R/.test(p) && /^(fore|hand)R/.test(x)) continue; const g = gap(J[a.id][p], J[a.id][q], J[b.id][x], J[b.id][y]) - (r + z) * 1.1; if (g < o.clash) { o.clash = g; o.at = `${a.id} ${p} - ${b.id} ${x} t${s.t.toFixed(2)}`; } }
      }
      for (const q of pairs) { q.d.push(J[q.a].palmR.distanceTo(J[q.b].palmR)); q.out.push([q.a, q.b].some((k) => J[k].palmR.y > 0.95 && hyp(J[k].palmR.x - J[k].chest.x, J[k].palmR.z - J[k].chest.z) > 0.42)); }
    }
    for (const { d, out } of pairs) { const first = d.findIndex((x) => x < 0.09), last = d.findLastIndex((x) => x < 0.09); let a = first, b = last; if (first < 0) { o.hang = 9; o.held = 0; continue; } while (a > 0 && out[a - 1]) a--; while (b < d.length - 1 && out[b + 1]) b++; o.hang = Math.max(o.hang, (first - a) / 60, (b - last) / 60); o.held = Math.min(o.held, d.filter((x) => x < 0.09).length / 60); }
    o.face = shown ? faced / shown : 0; return o;
  };
  // the clubs with the biggest and the smallest men, a keeper, a striker, a full-back, somebody missing
  const common = (n: string, L: Film[]) => {
    const C = L.reduce((a, b) => (b.clash < a.clash ? b : a)), least = (k: 'near' | 'lens' | 'face') => Math.min(...L.map((l) => l[k])), most = (k: 'jump' | 'turn' | 'board') => Math.max(...L.map((l) => l[k])), same = L.flatMap((l) => l.same);
    ok(`${n}: kimsenin kolu bacağı başkasının içinde değil, herkesin yeri var`, C.clash > -0.02 && least('near') > 0.72, `en dar ${cm(C.clash)} (${C.at}), en yakın ${least('near').toFixed(2)} m`); ok(`${n}: kimse sıçramaz, mercek kimseye girmez, skorbord baş örtmez`, most('jump') < 0.004 && most('turn') < 14 && least('lens') > 1.5 && !most('board'), `dönüş ${most('turn').toFixed(1)} rad/s, mercek ${least('lens').toFixed(2)} m`);
    ok(`${n}: yazı boyunca yüzü merceğe dönük`, least('face') > 0.85, `en az %${Math.round(least('face') * 100)}`); ok(`${n}: iki kişi aynı anda aynı harekete başlamaz`, !same.length, same.slice(0, 3).join(', '));
  };
  common('selam', [film(0, 9, 3, [2, 1]), film(0, 14, 911, [0, 3]), film(1, 20, 20482, [0, 2]), film(1, 0, 44, [4, 3], [3, 14]), film(1, 11, 3, [1, 4]), film(0, 11, 555, [3, 0])]);
  const L = [film(-1, 9, 3, [0, 3]), film(-1, 20, 911, [2, 4]), film(-1, 0, 20482, [3, 1]), film(-1, 13, 44, [1, 3]), film(-1, 6, 555, [4, 0]), film(-1, 18, 5, [0, 2], [3, 4, 14]), film(-1, 10, 6789, [3, 4], [6])]; common('beraberlik', L);
  ok('beraberlik: eller buluşur, tutar ve havada beklemez', Math.min(...L.map((l) => l.held)) > 0.9 && Math.max(...L.map((l) => l.hang)) < 0.5, `en kısa tutuş ${Math.min(...L.map((l) => l.held)).toFixed(2)} s, havada en uzun ${Math.max(...L.map((l) => l.hang)).toFixed(2)} s`);
}

// ------------------------------------------------------------------
console.log('\n4. Oyunun içinde');
{
  const line = (s: string) => app.split('\n').find((l) => l.includes(s)) ?? '', fade = +(/\.hn\{[^}]*transition:opacity ([\d.]+)s/.exec(read('../src/ui/honour.css'))?.[1] ?? 9);
  ok('toplam süre aynı, yazı sonuç panelinden önce kalkmıştır', RESULT === 8.6 && ENDS.every(([, team, won]) => { const t = when(team, won); return until(t, scene(match(3), won, team * 11).cuts) + FADE < LASTS; }), `sonuç düdükten ${RESULT} s sonra`); ok('yazı resim değişmeden sönmüştür', fade <= FADE - 0.04, `${fade} s sönme, ${FADE} s önce başlar`);
  ok('oyuncu, bedenler yerine konmadan önce öne geçer', /s\.front\(star\);.*this\.A\.sync\(true\).*this\.look\(s\)/.test(line('private act(s: Scene'))); ok('yazı sahnenin saatiyle gelir ve gider', /until\(t, s\.cuts\)/.test(line('private praise(won')) && /t - s\.t/.test(line('private cue(t'))); ok('tribün sesi resimle birlikte değişir', /this\.cue\(s\.cuts\[0\],.*this\.cue\(s\.cuts\[1\],/.test(line('const s = new Salute(S, won)')));
}
console.log(bad ? `\n${bad} HATA` : `\nHEPSİ GEÇTİ, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
