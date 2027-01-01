// node tools/lockedge.ts   The overhead kick of lockcheck.ts, press by press: does it come for every timing up to 3 steps early or late, with either side? Never without the button? And in EDGE, where the same press may also become a volley: does either side see both, each of them only with ball and man where football has them?
import { lerp } from '../src/core/math.ts';
import { cos, sin } from '../src/core/simmath.ts';
import { F } from '../src/game/field.ts';
import { hypot } from '../src/game/metric.ts';
import type { Side } from '../src/game/people.ts';
import type { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';
import { act, compare, EDGE, LOOSE, SCENES, swapped, type Cue, type Episode, type Scene } from './lockcheck.ts';

/** What `read` in ai.ts goes by, m: where a high ball falls through HIGH. Nearer to goal than UP a person with the button down goes up for it. From there to WAITS nobody sends him up, he only waits under it, at one of the points a tenth of a second apart
 *  in which its path is read: at one of them it is still over his head, at the next one it is down at his chest. So UP is where the overhead kick stops being certain, and not where it ends */
const LINE = { HIGH: 2.2, UP: 15, WAITS: 17 };
/** m, how high the ball is in the step before he meets it: no chest takes it above HEAD and no boot gets it over his head from below. One that he strikes off his chest is still in the air, higher than LOW */
const BODY = { HEAD: 1.65, LOW: 0.3 };
/** m: the scene in SCENES has to keep that far away from LINE.UP, or it is one more edge */
const ROOM = 1;
/** seeds for the scene as it is, as in lockplays.ts */
const N = 60;
const SIDES = [0, 1] as const, BICYCLE = 'kick bicycle', VOLLEY = 'kick volley';
/** what nobody may do who has not pressed the button for it */
const STRIKES = [BICYCLE, VOLLEY, 'kick shot'];
let bad = 0; const say = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}  (${info})`); };

/** every way to press the three keys early or late, each by its own number of steps. No dice: all of them */
const BY = [-3, -2, -1, 0, 1, 2, 3], GRID = BY.flatMap((a) => BY.flatMap((b) => BY.map((c) => [a, b, c] as const)));
type Shift = (typeof GRID)[number];
/** the same as in lockplays.ts: down and up move together, so nobody holds a key for longer or shorter */
const moved = (s: Scene, by: Shift): Scene => ({ ...s, keys: [s.keys[0].map(([key, down, up], i): Cue => [key, Math.max(1, down + by[i]), Math.max(2, up + by[i])]), s.keys[1]] });
const without = (s: Scene, key: string): Scene => ({ ...s, keys: [s.keys[0].filter(([k]) => k !== key), s.keys[1]] });

/** metres from goal to where the ball comes down to HIGH, by the same path and the same sum as in `read`. null = it does not */
function falls(S: Sim, t: Side): number | null {
  const P = S.pred; for (let i = 1; i < 26; i++) {
    const y0 = P[i * 3 - 2], y1 = P[i * 3 + 1]; if (y1 > LINE.HIGH || y0 <= LINE.HIGH) continue;
    const k = (y0 - LINE.HIGH) / (y0 - y1), x = lerp(P[i * 3 - 3], P[i * 3], k), z = lerp(P[i * 3 - 1], P[i * 3 + 2], k); return Math.abs(x) <= F.HX && Math.abs(z) <= F.HZ ? hypot(S.goalX(t) - x, z) : null;
  }
  return null;
}
/** Ball and forward as anybody could measure them after step `n`: how high the ball is, how fast it flies and falls, how far he is from goal, how fast he goes that way, and `goal` = 1 he faces it .. -1 it is right behind him. None of it asks the match what it means to do */
interface Look { n: number; y: number; pace: number; fall: number; out: number; back: number; goal: number }
/** with the sines of simmath.ts: those of the engine are counted while a match runs */
function look(S: Sim, t: Side, n: number): Look {
  const p = S.ps[t * 11 + 9], b = S.ball, x = S.goalX(t) - p.x, z = -p.z, out = hypot(x, z) || 1; return { n, y: b.y, pace: hypot(b.vx, b.vz), fall: -b.vy, out, back: (p.vx * x + p.vz * z) / out, goal: (sin(p.face) * x + cos(p.face) * z) / out };
}
/** `answer` = the first thing anybody does with the ball after the lob, `strike` = the first kick after it. If it is not the forward (9) himself, it says who, and is not what is asked for. `near`, `far` = the least and the most that `falls` has said until then.
 *  `met`, `hit` = the step before that answer and before that strike: in the step itself the ball has already gone another way. `up` = the step in which the shot button is let go */
interface Flight { r: Episode; t: Side; by: Shift; seed: number; answer: string; strike: string; near: number; far: number; met: Look | null; hit: Look | null; up: number }
function watch(scene: Scene, t: Side, seed: number, by: Shift = [0, 0, 0]): Flight {
  const s = moved(scene, by), up = s.keys[0].find(([key]) => key === 'KeyD')?.[2] ?? 0; let sent = false, answer = '', strike = '', near = Infinity, far = -Infinity, was: Look | null = null, met: Look | null = null, hit: Look | null = null; const by9 = ({ idx, team }: Pl, name: string) => (idx === 9 && team === t ? name : `${name} (${team === t ? 'arkadaşı' : 'rakip'} ${idx})`);
  const r = act(s, t, seed, { after: (S, n) => {
    if (sent && !answer && S.readAt === S.now) { const m = falls(S, t); if (m !== null) { near = Math.min(near, m); far = Math.max(far, m); } }      // read at the beginning of this step, so before anything that has happened in it
    for (const e of S.events) {
      if (!sent) { sent = e.e === 'kick' && e.kind === 'lob'; continue; }
      const did = e.e === 'kick' ? by9(e.p, `kick ${e.kind}`) : e.e === 'trap' || e.e === 'block' ? by9(e.p, e.e) : e.e === 'save' ? 'save' : ''; if (did && !answer) { answer = did; met = was; } if (e.e === 'kick' && !strike) { strike = did; hit = was; }
    }
    if (sent && !answer && S.ball.owner) { answer = 'yerden alma'; met = was; }
    was = look(S, t, n);
  } });
  return { r, t, by, seed, answer, strike, near, far, met, hit, up };
}
/** An overhead kick: he meets it over his head, with the goal behind him. A volley: he takes it down in front of him first, turns, and strikes it towards the goal before it lands. Both with the one press, and that was over long before */
const once = ({ hit, up }: Flight) => !!hit && hit.n >= up;
const over = (f: Flight) => f.answer === BICYCLE && once(f) && f.hit!.y > BODY.HEAD && f.hit!.goal < 0;
const taken = (f: Flight) => f.answer === 'trap' && f.strike === VOLLEY && once(f) && !!f.met && f.met.y < BODY.HEAD && f.hit!.y > BODY.LOW && f.hit!.goal > 0;
/** the whole grid with either side. The dice change with it, so nothing hangs on one seed */
const all = (scene: Scene, grid: readonly Shift[] = GRID) => grid.flatMap((by, seed) => SIDES.map((t) => watch(scene, t, seed, by)));

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`), clean = ({ r }: Flight) => !r.nan && !r.asked;
const tell = (f: Flight) => `P${f.t + 1} tohum ${f.seed}, tuşlar ${f.by.map(sign).join('/')}: ${f.answer || 'karşılık yok'}${f.strike && f.strike !== f.answer ? `, ${f.strike}` : ''}, ${f.far.toFixed(2)} m${f.met ? `, top ${f.met.y.toFixed(2)} m yüksekte` : ''}${f.hit ? `, vuruşta ${f.hit.y.toFixed(2)} m, kaleye ${f.hit.goal.toFixed(2)}, adım ${f.hit.n}` : ''}${f.r.nan ? ' NaN' : ''}${f.r.asked ? ` ${f.r.asked} soru` : ''}`;
const info = (l: readonly Flight[], miss: readonly Flight[], more = '') => `${l.length - miss.length}/${l.length}${more && `, ${more}`}${miss.length ? '; ' + miss.slice(0, 4).map(tell).join('; ') : ''}`;
const range = (l: readonly Flight[]) => (l.length ? `${Math.min(...l.map((f) => f.near)).toFixed(2)}-${Math.max(...l.map((f) => f.far)).toFixed(2)} m` : 'hiç');
const tally = (l: readonly Flight[]) => { const n = new Map<string, number>(); for (const { answer } of l) n.set(answer || 'karşılık yok', (n.get(answer || 'karşılık yok') ?? 0) + 1); return [...n].map(([k, v]) => `${k} ${v}`).join(', '); };
/** what was measured as he met the ball, from the least to the most. Nothing is asked of it, it is there to be read */
function measured(name: string, l: readonly Flight[]) {
  const of = (f: (m: Look, q: Flight) => number, digits = 1) => { const v = l.flatMap((q) => (q.met ? [f(q.met, q)] : [])); return v.length ? `${Math.min(...v).toFixed(digits)}..${Math.max(...v).toFixed(digits)}` : 'yok'; };
  console.log(`    ${name}, ${l.length}: top ${of((m) => m.y, 2)} m yüksekte, ${of((m) => m.pace)} m/s, ${of((m) => (Math.atan2(m.fall, m.pace) * 180) / Math.PI, 0)} derece iner; oyuncu kaleye ${of((m) => m.out, 2)} m, oraya doğru ${of((m) => m.back)} m/s, yüzü kaleye ${of((m) => m.goal, 2)} (1 dönük, -1 sırtı); tuş bırakılalı ${of((m, q) => m.n - q.up, 0)} adım`);
}
/** an engine whose Math is a ten thousand millionth off, now this way and now that way: the one of lockplays.ts */
function rough<T>(f: () => T): T { let n = 0; return swapped(LOOSE, (real) => (...a) => real(...a) * (1 + ((n = (n * 5 + 3) % 64) - 32) * 3e-12), f); }
/** the same flight once more, and on that engine: not a bit of it may change */
function steady(scene: Scene, f: Flight): boolean {
  const s = moved(scene, f.by), twice = act(s, f.t, f.seed), r = rough(() => act(s, f.t, f.seed)), v = compare(f.r, r); return compare(f.r, twice).same && v.same && !v.own.length && !r.asked && LOOSE.every((k) => !(k in r.math) || v.math.includes(k));
}

/** nobody presses for a shot: whatever he does with the ball then, it is no strike. And without any key there is not even the lob */
function silent(scene: Scene) {
  const l = all(without(scene, 'KeyD'), GRID.filter(([, , c]) => !c)), miss = l.filter((f) => STRIKES.includes(f.answer) || !f.r.seen['kick lob'] || !clean(f)); say('şut tuşuna basılmazsa gelen topa vurmaz', !miss.length, info(l, miss, tally(l)));
  const still = SIDES.map((t) => act({ ...scene, keys: [[], []] }, t, t)), did = scene.shows.filter((k) => still.some((r) => r.seen[k])); say('kimse tuşa basmazsa olmaz', !did.length, did.join(' ') || 'hiçbiri');
}

const fair = SCENES.find((s) => s.shows.includes(BICYCLE))!;
console.log(`\n${fair.name}`); {
  const keys = JSON.stringify(EDGE.keys); say('kenardaki sahneyle aynı tuşlar, aynı süreler', JSON.stringify(fair.keys) === keys && fair.ticks === EDGE.ticks, fair.keys[0].map(([k, down, up]) => `${k} ${down}-${up}`).join(', '));
  const l = all(fair), miss = l.filter((f) => f.answer !== BICYCLE || !clean(f)); say('üç tuşun her biri -3..+3 adım, bütün bileşimler: havadan pasın karşılığı röveşata', !miss.length, info(l, miss));
  const edgy = l.filter((f) => !Number.isFinite(f.far) || f.far > LINE.UP - ROOM); say(`top hep ${LINE.UP - ROOM} m'den yakında iner, sınır ${LINE.UP} m`, !edgy.length, info(l, edgy, range(l)));
  silent(fair);
}

console.log(`\n${EDGE.name}`); {
  const tries = Array.from({ length: N }, (_, seed) => SIDES.map((t) => watch(EDGE, t, seed))).flat(), miss = tries.filter((f) => !over(f) || !clean(f)); say('tuşlar tam zamanında: röveşata', !miss.length, info(tries, miss, range(tries)));
  const off = tries.filter((f) => !steady(EDGE, f)); say('iki kez ve Math on basamak sonra başka olan bir motorda bit bit aynı', !off.length, info(tries, off));
  // Which of the two it becomes on the far side of the line is nobody's to foretell here: that would be the sum of the match once more, and right whatever the match does. What is asked is that nothing else becomes of it, that ball and man are where such a strike needs them,
  // and that on the near side there is no volley at all. The timing alone is not to blame for one: the same presses with the same dice are all overhead kicks in the scene above, 12 m from goal
  const l = all(EDGE), up = l.filter(over), down = l.filter(taken), wrong = l.filter((f) => !clean(f) || !(over(f) || taken(f))), inside = l.filter((f) => f.far < LINE.UP), lost = inside.filter((f) => !over(f)), astray = down.filter((f) => f.far < LINE.UP || f.far >= LINE.WAITS), of = (q: readonly Flight[], t: Side) => q.filter((f) => f.t === t);
  say('tek basış, iki karşılık: başının üstünde ve sırtı kaleye dönükken röveşata, göğsüne inerse alıp döner ve yere düşmeden vole', !wrong.length, info(l, wrong, `${up.length} röveşata, ${down.length} vole`));
  say(`top ${LINE.UP} m'den yakında iniyorsa: hep röveşata`, SIDES.every((t) => of(inside, t).length) && !lost.length, info(inside, lost, range(inside)));
  say(`vole yalnız ${LINE.UP}-${LINE.WAITS} m arasında`, down.length > 0 && !astray.length, info(down, astray, `${range(down)}; orada röveşata da ${up.filter((f) => f.far >= LINE.UP).length}`));
  say('iki taraf da ikisini görür', SIDES.every((t) => of(up, t).length && of(down, t).length), SIDES.map((t) => `P${t + 1} havadan pas tuşuna göre röveşata/vole: ${BY.map((b) => `${sign(b)} ${[up, down].map((q) => of(q, t).filter((f) => f.by[1] === b).length).join('/')}`).join(', ')}`).join('; '));
  const loose = down.filter((f) => !steady(EDGE, f)); say('volelerin her biri de iki kez ve o motorda bit bit aynı', down.length > 0 && !loose.length, info(down, loose));
  measured('röveşata, sınırdan önce', up.filter((f) => f.far < LINE.UP)); measured('röveşata, sınırdan sonra', up.filter((f) => f.far >= LINE.UP)); measured('vole, topu alırken', down);
  silent(EDGE);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
