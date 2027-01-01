// node --experimental-transform-types tools/fingerpace.ts - sevinçte eller ekranda sıçrıyor mu: rejoice.ts'nin 86 golü, ama app.ts'nin saati, sırası ve kamerasıyla, saniyede 60 resim
// Hız yalnız art arda gelen iki resimden ölçülür, gövdeye göre. "Sıçrama" = elin bir resimde aldığı yolun öncekinden ve sonrakinden fazlası: çizilmiş bir yumruk hızlıdır ama sıçramaz, yerinden fırlayan el ise sıçrar
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import type { Clock } from '../src/game/actors.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { cast, COVER, GREAT, openers, Party, REACH, Show, weight, type Feeling, type Goal } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { newPose, Rig } from '../src/player/pose.ts';

type V = THREE.Vector3; const V3 = THREE.Vector3, DT = 1 / 60, G = globalThis as any, hyp = Math.hypot, T0 = Date.now(), MATCHES = 42, LONG = 5 /* saniye: rejoice.ts gibi, maçlar aynı kalsın */, MOODS: Feeling[] = ['lead', 'level', 'hurry', 'turned', 'more', 'solace', 'gift'];
let dice = new Rng(1); Math.random = () => dice.next();
const bones = (f: string) => JSON.parse(readFileSync(new URL('../public/assets/' + f, import.meta.url), 'utf8')).bones, BONES: any = { player: bones('player.json'), keeper: bones('keeper.json') };
G.__view = (look: any) => { const root = new THREE.Group(); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express() {} }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), idle = newInput();

const SIDES = ['L', 'R'], TIP = [[0.11, -0.11, 0], [-0.11, -0.11, 0]];
/** bir parmak ucu bir resimde: hızı ve arkadaşından çekilmenin buna kattığı, m/s; 1080 satırda aldığı yol, piksel; seyirci onu bu resimde ve öncekinde görüyor mu */
interface Row { v: number; tuck: number; px: number; shown: boolean; note: string }
/** her gol, oyuncu ve el ayrı bir şerit: resimleri art arda */
const reels: Row[][] = []; let goals = 0, pictures = 0;

/** golün sevinci, rejoice.ts'nin zarlarıyla */
function begin(S: Sim, e: Goal, k: number, big: boolean) {
  const near = (to: { x: number; z: number }) => S.mates(e.team).filter((p) => p.idx && !p.off).sort((a, b) => hyp(a.x - to.x, a.z - to.z) - hyp(b.x - to.x, b.z - to.z)), h = e.own ? near(S.ball)[0] : S.ps[e.by.id], mood = MOODS[k % 7];
  const clip = S.rng.pick(openers(mood, big, h.idx >= 9)), pal = k % 5 ? near(h).filter((p) => p !== h)[k % 4] : null; return { h, pal, party: new Party(S, h, e.team, Math.sign(S.ball.x), clip, S.rng.chance(0.6) ? 'wings' : '', { pal, mood, unlucky: null }) };
}
/** onu seyirci nasıl görüyorsa öyle: topun ağda durduğu andan tekrarın önündeki perdeye kadar */
function film(S: Sim, A: any, D: Director, cam: THREE.PerspectiveCamera, e: Goal, k: number, big: boolean) {
  const { h, pal, party } = begin(S, e, k, big), show = new Show(big, e.own), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }, men = S.mates(e.team), draw = Object.getPrototypeOf(A).mingle;
  const tips = (p: Pl) => SIDES.map((s, i) => A.joint(A.a[p.id], A.a[p.id].view.rig.idx['hand' + s], new V3(), ...TIP[i]).sub(A.a[p.id].view.root.position) as V), raw = new Map<Pl, V[]>(), last = new Map<Pl, { tip: V[]; raw: V[]; shown: boolean[] }>(), reel = new Map<Pl, Row[][]>(men.map((p) => [p, [[], []]]));
  A.party = party; A.mingle = (dt: number) => { for (const p of men) raw.set(p, tips(p)); draw.call(A, dt); }; D.goalX = Math.sign(S.ball.x) * F.HX; D.gz = S.ball.z; D.shake(0.45); D.cut('net'); let face: Pl | null = null;
  for (let i = 0, end = Infinity; i * DT < end; i++) {
    let sdt = pass(C, DT), cut = !i; C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const q = C.stop; A.prev(); party.step(DT); S.step(DT, idle); S.events.length = 0; sdt -= blow(C, q); } A.update(sdt, C.acc * 60, cam, i * DT, 1080);
    switch (show.step(DT)) {
      case 'hero': D.heroId = h.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); cut = true; break;
      case 'cast': face = cast(S, e, '').p; party.leave(face); break;
      case 'react': D.heroId = face!.id; D.heroSide = D.sideOf(A.a[face!.id].f, 0.5); D.cut('react'); cut = true; break;
      case 'tape': end = i * DT + COVER;
    }
    D.update(DT, S, i * DT, C.ts); if (D.mode === 'net') A.clearLens(cam, 1.6); else { A.clearLens(cam, D.mode === 'hero' ? 1.7 : 2.2, D.heroId); A.sight(cam, D.heroId); if (D.mode === 'react') A.alone(D.heroId, 3.6); } pictures++;
    for (const p of men) {
      const root = A.a[p.id].view.root, tip = tips(p), own = raw.get(p)!, was = last.get(p), at = (q: V) => q.clone().add(root.position).project(cam), shown = tip.map((q) => { const o = at(q); return !p.off && root.visible && o.z < 1 && Math.abs(o.x) < 1 && Math.abs(o.y) < 1; });
      if (was) tip.forEach((q, s) => { const a = at(q), b = at(was.tip[s]); reel.get(p)![s].push({ v: q.distanceTo(was.tip[s]) / DT, tuck: q.clone().sub(own[s]).sub(was.tip[s]).add(was.raw[s]).length() / DT, px: hyp((a.x - b.x) * 960, (a.y - b.y) * 540), shown: shown[s] && was.shown[s] && !cut, note: `gol ${String(k + 1).padStart(2)}, ${(i * DT).toFixed(2)} s, ${p === h ? 'golcü' : p === pal ? 'pasör' : `arkadaş ${p.id}`} ${SIDES[s]} '${p.clip}' ${p.t.toFixed(2)}, ${Math.round(((0.9 * 1080) / cam.position.distanceTo(root.position) / Math.tan((cam.fov * Math.PI) / 360)))} px boyunda` }); });
      last.set(p, { tip, raw: own, shown });
    }
  }
  A.party = null; delete A.mingle; for (const L of reel.values()) reels.push(...L);
}
for (let g = 0; g < MATCHES; g++) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM), I = newInput(), luck = dice; dice = new Rng(9); const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A); dice = luck;
  const game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff'); let on = false; for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, cam, t * DT, 900);
    const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') { // seyredilen bir kopyadır (duel.ts gibi), maçın kendisi rejoice.ts'deki gibi sürer
      const r = S.rng.s, k = goals++, big = weight(e, S, 0) >= GREAT, was: [boolean, number, number] = [S.lastMinute, S.score[0], S.score[1]]; if (k % 3 === 0) { S.lastMinute = true; S.score[0] = S.score[1] = 2; }
      dice = new Rng(r); const T = copy(S); A.moves(T); film(T, A, D, cam, { ...e, by: T.ps[e.by.id] }, k, big); A.moves(S); dice = new Rng(r); const { party } = begin(S, e, k, big); for (let t = 0; t < LONG; t += DT) { party.step(DT); S.step(DT, idle); S.events.length = 0; }
      dice = new Rng(r ^ 77); S.rng.s = r; [S.lastMinute, S.score[0], S.score[1]] = was; S.afterGoal((1 - e.team) as 0 | 1); on = false;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
}

/** bir resmin önündekinden ve ardındakinden fazlası, bir resimlik yol, cm */
const leap = (L: Row[], i: number, of: (r: Row) => number) => (i && i < L.length - 1 ? Math.max(0, of(L[i]) - Math.max(of(L[i - 1]), of(L[i + 1]))) * DT * 100 : 0);
type Seen = Row & { /** cm */ jump: number; /** çekmenin tek başına sıçrattığı, cm */ pull: number };
const all: Seen[] = reels.flatMap((L) => L.map((r, i) => ({ ...r, jump: leap(L, i, (q) => q.v), pull: leap(L, i, (q) => q.tuck) }))), seen = all.filter((r) => r.shown), top = (of: (r: Seen) => number) => [...seen].sort((a, b) => of(b) - of(a)).slice(0, 5), many = (cm: number, of: (r: Seen) => number) => seen.filter((r) => of(r) > cm).length;
/** bir hareket çizildiği gibi, bir oyuncunun boyunda: en hızlı parmak ucu, m/s */
const drawn = (name: string) => { const rig = new Rig(BONES.player), P = newPose(), c = CLIPS[name], tip = (t: number) => { rig.apply(sampleClip(c, t, P)); return SIDES.map((x, s) => { const h = rig.idx['hand' + x]; return new V3(...TIP[s]).applyQuaternion(rig.wq[h]).add(rig.wp[h]); }); }; let v = 0; for (let t = DT; t < c.dur; t += DT / 4) { const a = tip(t - DT); tip(t).forEach((q, s) => { v = Math.max(v, (1.1 * q.distanceTo(a[s])) / DT); }); } return v; };
console.log(`\n${goals} gol, ${pictures} resim, seyircinin gördüğü ${seen.length} el; çizimin kendisinde yumruk ${drawn('fistpump').toFixed(1)}, takla ${drawn('backflip').toFixed(1)} m/s`);
for (const [name, of] of [['hız', (r) => r.v], ['bir resimlik sıçrama', (r) => r.jump], ['çekmenin sıçrattığı', (r) => r.pull]] as [string, (r: Seen) => number][]) { console.log(`\nen büyük ${name}`); for (const r of top(of)) console.log(`  ${r.v.toFixed(1).padStart(5)} m/s ${r.px.toFixed(0).padStart(4)} px, sıçrama ${r.jump.toFixed(1).padStart(4)} cm, çekmeden ${r.pull.toFixed(1).padStart(4)} cm  ${r.note}`); }
console.log(`\nbir resimde 4 / 8 / 12 cm'den çok sıçrayan: ${[4, 8, 12].map((cm) => many(cm, (r) => r.jump)).join(' / ')} el, çekmenin sıçrattığı ${[4, 8, 12].map((cm) => many(cm, (r) => r.pull)).join(' / ')}\n`);
let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, [fast, jump, pull] = [(r: Seen) => r.v, (r: Seen) => r.jump, (r: Seen) => r.pull].map((of) => of(top(of)[0]));
ok('ekrandaki en hızlı el çizilmiş hareketten hızlı değil', fast < drawn('backflip'), `${fast.toFixed(1)} m/s`); ok('hiçbir el yerinden kopmaz: bir resimlik sıçrama 25 cm altında', jump < 25, `${jump.toFixed(1)} cm`); ok('arkadaşından çekilen el yavaş başlar: 10 cm, bir avuç altında', pull < 10, `${pull.toFixed(1)} cm`);
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
