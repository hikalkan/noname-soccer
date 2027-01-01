// node tools/returnpass.ts - a ball given straight back first time: does it miss, or does it go where the man who has played it is running to?
// 1. the scene of tools/kickangles.ts ('gelişine geldiği yere 15 m'): whom it is for, and which way it leaves against the arrow, against him and against the place where the two meet
// 2. the same from many directions and distances, both ways of play and mirrored: he stands still / he runs on / he runs on, but the ball is sent down the arrow all the same
// Everything goes through arrows and buttons. The same numbers every time; the exit code is 1 when a limit is broken.
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, TAP = 5, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), off = (a: number, b: number) => Math.abs(wrap(a - b)) * DEG; let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, q3 = (a: number[], d = 1) => [0.5, 0.9, 1].map((u) => at(a, u).toFixed(d)).join(' / ');

/** stands = he stays where he has played it from, runs = the game as it is, arrow = as `runs`, but the ball leaves down the arrow with the same pace */
type How = 'stands' | 'runs' | 'arrow';
interface Scene { how: How; /** the way they play, and which side is up */ d: 1 | -1; w: 1 | -1; /** the passer, degrees off the way to their goal, and metres away */ deg: number; far: number; /** somebody else stands so many metres behind him on the same line, 0 = nobody */ behind: number }
/** degrees between the ball and the arrow, him, and the place where they meet; `hips` = between the ball and the hips of the man who strikes it; `back` = metres he has to come back for it, against his own run */
interface Back { c: Scene; to: Pl | null; mine: boolean; arrow: number; man: number; meets: number; hips: number; pace: number; run: number; got: boolean; time: number; back: number }

/** No rival is near. The passer plays it to p, who points at him and taps S while the ball is on its way. Null = it was not struck first time */
function play(c: Scene): Back | null {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true }, [0.8, 0.8]), I = newInput(), { d } = c; s.dir = [d, -d as 1 | -1]; s.phase = 'play'; s.set = null;
  for (const q of s.ps) { const i = q.idx; q.x = q.team ? d * (i ? 44 : 49) : d * (i ? -40 : -49); q.z = i ? (i - 5.5) * 5 : 0; q.cool = 0; }
  const p = s.ps[7], from = s.ps[6], other = s.ps[8], a = Math.atan2(Math.cos(c.deg / DEG) * d, Math.sin(c.deg / DEG) * c.w), sx = Math.sin(a), sz = Math.cos(a), hold = (q: Pl, L: number, x = 0, z = 0) => Object.assign(q, { x: x + sx * L, z: z + sz * L, vx: 0, vz: 0 });
  s.sinceKick = 0; hold(p, -6); p.face = a; s.ctrl = p; s.putBall(-5.5 * sx, -5.5 * sz); s.gain(p); hold(p, 0); hold(from, c.far); from.face = a + Math.PI;
  s.now = 0.8; s.ball.owner = null; s.putBall(from.x - sx * 0.5, from.z - sz * 0.5); s.gain(from); s.ctrl = from; s.startKick(from, 'pass', 0.3, 0, 0, p);
  let hit: Back | null = null, ux = 0, uz = 0, far = 0, struck = 0; const emit = s.emit.bind(s); s.emit = (e) => {
    emit(e); const b = s.ball, t = b.target; if (e.e !== 'kick' || e.p !== p || hit || !p.kick?.first) return; const v = hyp(b.vx, b.vz), run = hyp(from.vx, from.vz);
    if (c.how === 'arrow' && t) { const D = hyp(t.x - b.x, t.z - b.z); b.vx = sx * v; b.vz = sz * v; t.tx = b.x + sx * D; t.tz = b.z + sz * D; s.led = null; }
    const l = Math.atan2(b.vx, b.vz); hit = { c, to: t, mine: t === from, arrow: off(l, a), man: t ? off(l, Math.atan2(t.x - b.x, t.z - b.z)) : NaN, meets: t ? off(l, Math.atan2(t.tx - b.x, t.tz - b.z)) : NaN, hips: off(l, p.face), pace: v, run, got: false, time: 0, back: 0 };
    ux = run > 1 ? from.vx / run : 0; uz = run > 1 ? from.vz / run : 0; far = from.x * ux + from.z * uz; struck = s.now;
  };
  for (let i = -12; i < 300; i++) {
    const k = I.pass, on = i >= 0 && i < TAP; I.mx = i < 0 || hit ? 0 : sx; I.mz = i < 0 || hit ? 0 : sz; k.pressed = on && !k.down; k.released = !on && k.down; k.t = on && k.down ? k.t + DT : 0; k.down = on;
    if (i >= 0 && !hit) { if (c.how === 'stands') hold(from, c.far); if (c.behind && !p.kick) hold(other, c.far + c.behind, p.x, p.z); } s.step(DT, I); s.events.length = 0;
    const h = hit as Back | null; if (!h) { if (s.ball.owner === p) break; continue; } const along = from.x * ux + from.z * uz; far = Math.max(far, along); h.back = Math.max(h.back, far - along);
    if (s.ball.owner || s.phase !== 'play') { h.got = s.ball.owner === h.to; h.time = s.now - struck; break; }
  }
  return hit;
}
const NAME: Record<How, string> = { stands: 'veren duruyor', runs: 'veren koşuyor', arrow: 'koşuyor, top okun ucuna' }, HOWS: How[] = ['stands', 'runs', 'arrow'];

// ------------------------------------------------------------------ 1. the scene of kickangles.ts
console.log('1. KICKANGLES SAHNESİ  (veren 13 m, onun 2 m arkasında aynı çizgide duran biri, ok ikisinin üstünde)\n                           hedef    okla°  adamla°  buluşmayla°  kalça°   m/s   koşusu m/s   aldı');
{
  const [still, runs] = HOWS.map((how) => { const h = play({ how, d: 1, w: 1, deg: 0, far: 13, behind: 2 }); if (h) console.log(`  ${NAME[how].padEnd(24)} ${(h.mine ? 'veren' : `#${h.to?.idx}`).padEnd(6)} ${[h.arrow, h.man, h.meets, h.hips, h.pace, h.run].map((n) => n.toFixed(1).padStart(8)).join(' ')}     ${h.got ? `evet, ${h.time.toFixed(2)} sn` : 'HAYIR'}, geri dönüş ${h.back.toFixed(1)} m`); return h; });
  check('hedef topu veren, arkasındaki değil', !!runs?.mine && !!still?.mine, `#${runs?.to?.idx}, #${still?.to?.idx}`); check('duran adama top oka çıkar', !!still && still.arrow < 10, `${still?.arrow.toFixed(1)} derece`); check('koşan adama top buluşma yerine çıkar, o da alır', !!runs && runs.meets < 3 && runs.got, `${runs?.meets.toFixed(1)} derece`);
}

// ------------------------------------------------------------------ 2. every way
console.log('\n2. HER YÖNDEN  (veren hücuma göre 0-180°, 8-18 m, iki oyun yönü, iki ayna; orta / %90 / en çok)');
{
  const DEGS = [0, 30, 60, 90, 120, 150, 180], FARS = [8, 10.5, 13, 15.5, 18], WAYS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, n = DEGS.length * FARS.length * WAYS.length;
  const [stands, runs, arrow] = HOWS.map((how) => {
    const all = DEGS.flatMap((deg) => FARS.flatMap((far) => WAYS.map(([d, w]) => play({ how, d, w, deg, far, behind: 0 })))), L = all.filter((h): h is Back => !!h?.mine), late = all.filter((h) => !h).length;
    console.log(`  ${NAME[how]}: ${L.length}/${n} gelişine ona (${late} önce durdurdu, ${n - L.length - late} başkasına), aldı ${L.filter((h) => h.got).length}/${L.length}\n      okla ${q3(L.map((h) => h.arrow))}   adamla ${q3(L.map((h) => h.man))}   buluşmayla ${q3(L.map((h) => h.meets))}   kalça ${q3(L.map((h) => h.hips))}   topa ${q3(L.map((h) => h.time), 2)} sn   geri dönüş ${q3(L.map((h) => h.back))} m`); return L;
  });
  console.log('\n  koşan             okla°                buluşmayla°          geri dönüş m         okun ucuna atılsa m');
  const row = (name: string, fits: (c: Scene) => boolean) => { const L = runs.filter((h) => fits(h.c)); console.log(`  ${name.padEnd(12)} ${String(L.length).padStart(4)} ${[L.map((h) => h.arrow), L.map((h) => h.meets), L.map((h) => h.back), arrow.filter((h) => fits(h.c)).map((h) => h.back)].map((a) => q3(a).padEnd(20)).join(' ')}`); };
  for (const deg of DEGS) row(`${deg}°`, (c) => c.deg === deg); for (const far of FARS) row(`${far} m`, (c) => c.far === far); for (const d of [1, -1] as const) row(d > 0 ? 'sağa hücum' : 'sola hücum', (c) => c.d === d);
  const mean = (L: Back[]) => L.reduce((m, h) => m + h.back, 0) / (L.length || 1), got = runs.filter((h) => h.got).length; console.log('');
  check('gelişine geri verme yeterince sık', Math.min(stands.length, runs.length) >= n * 0.5, `${stands.length}, ${runs.length}/${n}`); check('duran adama top okun yönünde', at(stands.map((h) => h.arrow), 1) < 10, `${q3(stands.map((h) => h.arrow))} derece`);
  check('koşana top buluşma yerine', at(runs.map((h) => h.meets), 0.95) < 5, `${q3(runs.map((h) => h.meets))} derece`); check('koşan onu alır', got >= runs.length * 0.95, `${got}/${runs.length}`); check('okun ucuna atılan top onu daha çok geri döndürür', mean(arrow) > mean(runs), `ortalama ${mean(arrow).toFixed(2)} m, şimdi ${mean(runs).toFixed(2)} m`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
