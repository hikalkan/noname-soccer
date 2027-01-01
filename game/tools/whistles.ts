// node tools/whistles.ts [matches per row] - what the referee stops the game for, and what he lets go
// 1. a boot goes in, from the front, the side and the back: only a leg it takes along on its way to the ball is a foul, and then he really loses his feet
// 2. a slide: ball first from the side is fair, late or from behind is not, in the box it is a penalty
// 3. advantage: the whistle takes nothing away from the side that was fouled, and nobody gets off because of it
// 4. whole matches on seeds of their own: enough bodies in it, few stoppages, no whistle without anything to be seen, nobody floored from a distance or twice in a row
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import type { Contact } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 16), DT = 1 / 60, hyp = Math.hypot, started = Date.now();
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const pc = (x: number) => `%${Math.round(100 * x)}`, share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1);
/** 1 = right at his back .. -1 = right in front of him */
const back = (by: Pl, on: Pl) => { const dx = on.x - by.x, dz = on.z - by.z; return (dx * Math.sin(on.face) + dz * Math.cos(on.face)) / (hyp(dx, dz) || 1); };

// ------------------------------------------------------------------ a stage for two
/** where the challenger comes from as the runner sees it: metres in front of him and to his side, the way he runs, and how fast the runner is */
interface Plot { ahead: number; side: number; vx: number; vz: number; run: number; x?: number; /** the first team goes in, the second has the ball */ swap?: boolean }
interface Look extends Contact { /** at his back, by the test's own eyes */ back: number; foul: boolean; sev: number; down: boolean }
interface Take { looks: Look[]; fouls: number; cards: number; /** he staggered or fell */ down: boolean; kept: boolean; whistle: string }
/** `a` runs up the pitch with the ball, `b` goes in as soon as he is near enough */
function challenge(o: Plot, how: 'boot' | 'slide', seed: number): Take {
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), R = new Rng(seed * 13 + 5), a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], x = o.x ?? -10, r: Take = { looks: [], fouls: 0, cards: 0, down: false, kept: true, whistle: '' };
  s.phase = 'play'; s.set = null; s.dir = o.swap ? [-1, 1] : [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, think: 9, ph: R.next() });
  Object.assign(a, { x, z: 0, vx: o.run, vz: 0, face: Math.PI / 2 }); Object.assign(b, { x: x + o.ahead + R.range(-0.1, 0.1), z: o.side + R.range(-0.1, 0.1), vx: o.vx, vz: o.vz }); b.face = hyp(o.vx, o.vz) > 0.5 ? Math.atan2(o.vx, o.vz) : Math.atan2(a.x - b.x, a.z - b.z); s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
  const go = how === 'boot' ? s.tackle.bind(s, b, false) : s.slide.bind(s, b), K = s.clinch, guide = K.guide.bind(K), contact = s.rules.contact.bind(s.rules); s.tackle = s.slide = s.startKick = () => {}; s.skill = () => false; K.charge = () => false;
  K.guide = (dt) => { a.wx = Math.min(1, o.run / 5); a.wz = 0; a.run = o.run > 5; const l = hyp(o.vx, o.vz); b.wx = l ? o.vx / l : 0; b.wz = l ? o.vz / l : 0; b.run = l > 5; a.shuffle = b.shuffle = false; guide(dt); };
  s.rules.contact = (by, on, c) => { const look: Look = { ...c, back: back(by, on), foul: false, sev: 0, down: on.state === 'down' }, n = s.events.length; contact(by, on, c); const f = s.events.slice(n).find((e) => e.e === 'foul'); if (f?.e === 'foul') { look.foul = true; look.sev = f.sev; } r.looks.push(look); };
  let gone = false; for (let i = 0; i < 70; i++) { if (i && !gone) { go(); gone = b.state !== 'move'; } s.step(DT, newInput()); for (const e of s.events) { if (e.e === 'foul') r.fouls++; if (e.e === 'card') r.cards++; } s.events.length = 0; if (a.state === 'down') r.down = true; if (s.ball.owner === b) r.kept = false; if (s.phase !== 'play') { r.whistle ||= s.set?.why === 'foul' ? s.set.kind : 'başka'; if (i > 40) break; } }
  return r;
}
const film = (o: Plot, how: 'boot' | 'slide', n = 120) => [1, -1].flatMap((m) => Array.from({ length: n }, (_, i) => challenge({ ...o, side: o.side * m, vz: o.vz * m }, how, 8000 + i)));
const line = (name: string, a: Take[]) => { console.log(`  ${name.padEnd(28)} ${a.length} müdahale: faul ${pc(share(a, (r) => r.fouls > 0))}, sendeler ya da düşer ${pc(share(a, (r) => r.down))}, top rakibe ${pc(share(a, (r) => !r.kept))}, kart ${pc(share(a, (r) => r.cards > 0))}`); return a; };

console.log('1. Ayak');
{
  const walks = line('önden, yürüyene', film({ ahead: 1.8, side: 0.1, vx: -2, vz: 0, run: 1 }, 'boot')), front = line('önden, koşana', film({ ahead: 2.5, side: 0.1, vx: -3, vz: 0, run: 5 }, 'boot')), beside = line('yandan, yan yana koşarken', film({ ahead: 0.5, side: 1, vx: 5, vz: 0, run: 4.5 }, 'boot')), shields = line('duran ve sırtını dönene', film({ ahead: 1.7, side: 0.1, vx: -2, vz: 0, run: 0 }, 'boot')), behind = line('arkadan, bacağın içinden', film({ ahead: -1, side: 0.1, vx: 8, vz: 0, run: 3 }, 'boot')), other = line('  öteki takımdan', film({ ahead: -1, side: 0.1, vx: 8, vz: 0, run: 3, swap: true }, 'boot'));
  const boots = [...walks, ...front, ...beside, ...shields, ...behind], L = boots.flatMap((r) => r.looks), fouls = (a: Take[]) => share(a, (r) => r.fouls > 0), won = boots.filter((r) => !r.kept && !r.fouls);
  check('önden topa basan ayak faul değildir', fouls(walks) + fouls(front) < 0.01, `yürüyen ${pc(fouls(walks))}, koşan ${pc(fouls(front))}`); check('arkadan bacağı alan ayak fauldür, her deneme değil', fouls(behind) > 0.2 && fouls(behind) < 0.95 && fouls(behind) > fouls(beside) + 0.1, `arkadan ${pc(fouls(behind))}, yandan ${pc(fouls(beside))}`); check('duran adama dokunmak çoğunlukla düdük getirmez', fouls(shields) < 0.3, pc(fouls(shields))); check('iki takım aynı kuralla girer', Math.abs(fouls(behind) - fouls(other)) < 0.15, `${pc(fouls(behind))} / ${pc(fouls(other))}`);
  check('ayak için düdük varsa adam gerçekten ayağından olmuştur', L.some((l) => l.foul) && L.every((l) => !l.foul || l.down), `${L.filter((l) => l.foul).length} faul, ${L.filter((l) => l.foul && !l.down).length} görünmeyen`); check('temiz top kapma da hissedilir', won.length > 100 && share(won, (r) => r.down) > 0.05 && share(won, (r) => r.down) < 0.6, `${won.length} temiz kapmanın ${pc(share(won, (r) => r.down))} kadarında sendeler`);
}

console.log('\n2. Kayma');
{
  const side = line('yandan, topun önüne', film({ ahead: 2.6, side: 2.4, vx: 0, vz: -5, run: 5.5 }, 'slide')), late = line('yandan, adama', film({ ahead: 0.3, side: 2.2, vx: 2, vz: -5, run: 6.5 }, 'slide')), behind = line('arkadan', film({ ahead: -2.2, side: 0.2, vx: 8, vz: 0, run: 5.5 }, 'slide')), box = line('arkadan, ceza alanında', film({ ahead: -2.2, side: 0.2, vx: 8, vz: 0, run: 5.5, x: F.HX - 13 }, 'slide'));
  const L = [...side, ...late, ...behind].flatMap((r) => r.looks), fair = L.filter((l) => l.ball && l.back < 0.45), miss = L.filter((l) => !l.ball), dirty = miss.filter((l) => l.back > 0.55);
  check('topu önce alan, arkadan gelmeyen kayma faul değildir', fair.length > 30 && share(fair, (l) => l.foul) < 0.02, `${fair.length} temas, faul ${pc(share(fair, (l) => l.foul))}`); check('topa değmeden biçen kayma fauldür', miss.length > 30 && share(miss, (l) => l.foul) > 0.95, `${miss.length} temas, faul ${pc(share(miss, (l) => l.foul))}`);
  check('arkadan sert kayma çoğunlukla karttır', dirty.length > 30 && share(dirty, (l) => l.sev > 0.95) > 0.5, `${dirty.length} temas, kartlık ${pc(share(dirty, (l) => l.sev > 0.95))}`); check('ceza alanında penaltıdır', share(box, (r) => r.fouls > 0) > 0.3 && box.every((r) => !r.fouls || r.whistle === 'penalty'), `${box.filter((r) => r.fouls).length} faul, ${box.filter((r) => r.whistle === 'penalty').length} penaltı`);
}

console.log('\n3. Avantaj');
{
  type Scene = (s: Sim, on: Pl, mate: Pl, foe: Pl) => void;
  /** a careless trip in midfield; what the referee makes of it when the scene looks like this */
  const verdict = (scene: Scene, c: Partial<Contact> = {}, then?: Scene) => {
    const out = { fouls: 0, on: 0, whistle: 0, back: 0 }; for (let i = 0; i < 80; i++) {
      const s = new Sim({ half: 600, difficulty: 0.76, seed: 9000 + i, human: false }, [0.8, 0.8]), [on, mate, by, foe] = [7, 9, 18, 14].map((k) => s.ps[k]); s.phase = 'play'; s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.x = (p.team ? 1 : -1) * 38; p.z = -20 + (p.id % 11) * 4; p.think = 9; }
      Object.assign(on, { x: 4, z: 0, face: Math.PI / 2 }); Object.assign(by, { x: 3, z: 0.4 }); Object.assign(mate, { x: 14, z: 8 }); Object.assign(foe, { x: 30, z: -14 }); s.putBall(4.6, 0); s.sinceKick = 1; scene(s, on, mate, foe); read(s); s.events.length = 0;
      s.rules.contact(by, on, { ball: false, speed: 6, behind: false, late: true, slide: false, ...c }); if (!s.events.some((e) => e.e === 'foul')) continue; out.fouls++; if (s.phase !== 'play') { out.whistle++; continue; } if (s.rules.adv) out.on++;
      if (then) { then(s, on, mate, foe); s.rules.step(DT); if (s.set?.kind === 'freekick' && s.set.team === on.team && Math.abs(s.set.x - on.x) < 1) out.back++; }
    } return out;
  };
  const own = (s: Sim, p: Pl) => { s.ball.owner = p; s.ball.last = p; s.ball.lastTeam = p.team; }, lies = (s: Sim, on: Pl) => s.knock(on, 3, 0, 0.5, true, null), pass: Scene = (s, on, mate) => { lies(s, on); const b = s.ball, dx = mate.x - b.x, dz = mate.z - b.z, l = hyp(dx, dz); Object.assign(b, { vx: (dx / l) * 13, vz: (dz / l) * 13, last: on, lastTeam: on.team, target: mate }); }, given: Scene = (s, on, mate) => { lies(s, on); own(s, mate); };
  const on = { koşan: verdict((s, p) => { own(s, p); p.vx = 6; }), arkadaş: verdict(given), pas: verdict(pass), şut: verdict((s, p) => { lies(s, p); Object.assign(s.ball, { x: 12, vx: 24, vz: 1, vy: 3, last: p, lastTeam: 0, shot: { by: p } }); }) };
  const off = { duran: verdict((s, p) => own(s, p)), yerdeki: verdict((s, p) => { lies(s, p); s.ball.vx = 1; }), 'kesilecek pas': verdict((s, p, mate, foe) => { pass(s, p, mate, foe); foe.x = 9.5; foe.z = 4.4; }), 'kırmızı kartlık': verdict(given, { slide: true, behind: true, speed: 17 }) }, lost = verdict(given, {}, (s, _on, _mate, foe) => own(s, foe));
  const say = (v: Record<string, typeof lost>, f: 'on' | 'whistle') => Object.entries(v).map(([k, x]) => `${k} ${x[f]}/${x.fouls}`).join(', '), all = (v: Record<string, typeof lost>, f: 'on' | 'whistle') => Object.values(v).every((x) => x.fouls > 20 && x[f] === x.fouls);
  check('top hâlâ faule uğrayan takımın işine yarıyorsa oyun sürer', all(on, 'on'), say(on, 'on')); check('yaramıyorsa ya da hareket çok sertse düdük çalar', all(off, 'whistle'), say(off, 'whistle')); check('avantaj yanarsa faulün olduğu yere dönülür', lost.on > 20 && lost.back === lost.on, `${lost.back}/${lost.on}`);
}

console.log(`\n4. Maçlar (${MATCHES}'er, maç başına)`);
/** somebody at the keyboard as in clash.ts */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--; n++;
    if (n % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
interface Tally { fouls: number; stops: number; /** staggered or floored by a rival; floored */ downs: number; floors: number; cards: number; pens: number; how: Record<string, number>; /** whistles for something nobody has seen; for a boot that had the ball in front of the man, and for a jump that was not on his back */ unseen: number; front: number; /** knocked over by somebody out of reach; floored by a rival again right after he got up */ far: number; again: number }
function matches(difficulty: number, seats: readonly Side[] | null): Tally {
  const T: Tally = { fouls: 0, stops: 0, downs: 0, floors: 0, cards: 0, pens: 0, how: {}, unseen: 0, front: 0, far: 0, again: 0 };
  for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty, seed: 52000 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(1700 + i), hand(2300 + i)], none = newInput(), contact = s.rules.contact.bind(s.rules), knock = s.knock.bind(s), fell = new Map<Pl, number>();
    s.knock = (p, vx, vz, k, low, by, clean) => { knock(p, vx, vz, k, low, by, clean); if (!by || by.team === p.team) return; T.downs++; if (hyp(p.x - by.x, p.z - by.z) > 1.75) T.far++; if (k >= 0.42) { T.floors++; if (s.now - (fell.get(p) ?? -9) < 2.2) T.again++; fell.set(p, s.now); } };
    s.rules.contact = (by, on, c) => {
      const n = s.events.length, how = by.state === 'slide' ? 'kayma' : by.state === 'kick' ? 'hava' : by.clip.startsWith('barge') ? 'omuz' : 'ayak', b = back(by, on), first = hyp(s.ball.x - by.x, s.ball.z - by.z) < hyp(on.x - by.x, on.z - by.z) - 0.1, down = on.state === 'down'; contact(by, on, c); if (!s.events.slice(n).some((e) => e.e === 'foul')) return;
      T.fouls++; T.how[how] = (T.how[how] ?? 0) + 1; if (s.phase !== 'play') T.stops++; if (s.set?.kind === 'penalty') T.pens++; if ((how === 'ayak' || how === 'kayma') && !down && on.idx) T.unseen++; if ((how === 'hava' && b < 0.45) || (how === 'ayak' && b < 0 && first)) T.front++;
    };
    s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) { s.step(DT, seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none); for (const e of s.events) if (e.e === 'card') T.cards++; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  } return T;
}
{
  const rows: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]], all = rows.map(([name, level, seats]) => { const T = matches(level, seats), k = (x: number) => (x / MATCHES).toFixed(2); console.log(`  ${name.padEnd(7)} faul ${k(T.fouls)} (${Object.entries(T.how).map(([a, n]) => `${a} ${k(n)}`).join(', ')}), oyunu durduran ${k(T.stops)}, kart ${k(T.cards)}, penaltı ${k(T.pens)}; rakibin sendelettiği ya da düşürdüğü ${k(T.downs)}, çime düşen ${k(T.floors)}`); return T; });
  const sum = (f: (t: Tally) => number) => all.reduce((x, t) => x + f(t), 0), N = MATCHES * rows.length, per = (f: (t: Tally) => number) => all.map((t) => f(t) / MATCHES), say = (a: number[]) => a.map((x) => x.toFixed(1)).join(' / '), fouls = per((t) => t.fouls), downs = per((t) => t.downs);
  check('faul seyrektir ama vardır', Math.max(...fouls) < 5 && sum((t) => t.fouls) / N < 3.4 && sum((t) => t.fouls) / N > 1.2, `${say(fouls)}, ortalama ${(sum((t) => t.fouls) / N).toFixed(2)}`); check('faullerin bir kısmı oyunu durdurmaz', sum((t) => t.stops) < 0.95 * sum((t) => t.fouls), `${sum((t) => t.stops)}/${sum((t) => t.fouls)}`);
  check('mücadele bedenseldir: sendeleyen ve düşen faulden çok', Math.min(...downs.slice(0, 4)) > 5 /* computers among themselves hardly go in body to body */ && downs[4] > 1.5 && Math.max(...downs) < 24 && sum((t) => t.downs) > 3 * sum((t) => t.fouls), say(downs)); check('kart da çıkar', sum((t) => t.cards) > 0, `maç başına ${(sum((t) => t.cards) / N).toFixed(2)}`);
  check('görünür bir şey olmadan düdük çalmaz', sum((t) => t.unseen) === 0, `${sum((t) => t.unseen)}`); check('önden topa giren ayak ve göğüs göğüse sıçrayan ceza almaz', sum((t) => t.front) === 0, `${sum((t) => t.front)}`); check('temassız kimse düşmez', sum((t) => t.far) === 0, `${sum((t) => t.far)}`); check('yerden kalkan hemen yine çime serilmez', sum((t) => t.again) / N < 0.15, `maç başına ${(sum((t) => t.again) / N).toFixed(2)}`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
