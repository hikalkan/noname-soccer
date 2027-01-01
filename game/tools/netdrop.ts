// node --experimental-transform-types tools/netdrop.ts - gol topunun filedeki sonu, önce ve sonra. ÖNCE = aynı oyun, yalnız ağ eski haliyle: arka file topu en çok 1,2 m/s ile bırakır, her gol içeride sönerdi. Aynı tohumla hep aynı sonuç
// Bu testin eski hali tekrar sürerken hiçbir topun sahaya dönmemesini isterdi. Oyunun sahibi tersini istedi: sert şut geri fırlar, plase içeride kalır. Yeni kuralın kendisi netreturn.ts'de ölçülür, burada neyin DEĞİŞMEDİĞİ de
// 1. altı hız kuşağında goller: bir saniyede ve durana dek kaçı çizginin önüne döner, ne kadar uzağa
// 2. ağa değene dek her topun yolu bit bit eskisi, ilk fark hep ağda; yavaş top içeride söner; hepsi sonunda durur
// 3. ışınlanma, geldiğinden hızlı çıkma ve çift ses yok; karar, istatistik ve zar önceki gibi, iki kale aynı
// 4. penaltı serileri: aynı vuruşa aynı karar, bir vuruşa bir karar, ağdan dönen top hiçbirini değiştirmez
// Kalenin ölçüsü burada bilerek yeniden yazılır; bir sınır aşılırsa çıkış kodu 1
import { registerHooks } from 'node:module';
import { clamp, hypot, lerp, Rng } from '../src/core/math.ts';
import { G, Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { held } from './boxnet.ts';

const T0 = Date.now(), DT = 1 / 60, IDLE = newInput(); let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, pc = (a: number, b: number) => `%${((100 * a) / b).toFixed(1)}`, most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);

// ------------------------------------------------------------------ control: replace the box spring with a dead wall at the back
const OLD = '?before', NOW = 'heard = pocket(from, b, from.left ?? 1 / 120);', WAS = 'const deep = BACK; if (u > deep) { const v = hypot(b.vx, b.vy, b.vz), left = v > 12 ? 12 / v : 1; heard = v > 3; b.x = s * (F.HX + deep); b.vx *= -0.10 * left; b.vz *= 0.35 * left; b.vy *= 0.5 * left; }';
registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(OLD) && r.url.includes('/src/game/') ? { ...r, url: r.url + OLD } : r; },
  load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/mouth.ts' + OLD)) return r; const parts = String(r.source).split(NOW); if (parts.length !== 2) throw Error('mouth.ts: ağ kuralı bulunamadı'); return { ...r, source: parts.join(WAS) }; },
});
const Before = ((await import('../src/game/sim.ts' + OLD)) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ one shot into an empty goal
/** the goal line, the radius of the ball, steps per second of the match and total steps watched */
const LINE = 50, BALL = 0.125, SECOND = 60, STEPS = 540;
interface Free { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
interface Throw { end: number; y: number; z: number; v: number; /** to the side and up, radians */ side: number; up: number }
interface Flight {
  /** the ball after every half step, and in which of them the net was heard */ way: Free[]; nets: number[]; /** straight into the back of the net, m/s, the first time */ into: number; /** steps from the goal until some of the ball is over the line again, -1 = never */ back: number; /** furthest in front of the line, m */ front: number;
  /** what a half step has moved it beyond its own pace; what it has gained beyond its weight: in the open from one half step to the next, in the netting against the pace it has come with */ jump: number; gain: number; goal: boolean; /** score, statistics and dice */ told: string;
}
const copy = (b: Free): Free => ({ netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz), past = (b: Free) => Math.abs(b.x) - LINE;
function hurl(Game: typeof Sim, t: Throw, seed: number): Flight {
  const S = new Game({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(0)[9], b = S.ball, f: Flight = { way: [], nets: [], into: 0, back: -1, front: 0, jump: 0, gain: 0, goal: false, told: '' }, fly = S.fly; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 20 : -20; }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; b.last = by; b.lastTeam = 0; S.dir = [t.end, -t.end]; S.events.length = 0;
  const T = 0.03, flat = Math.cos(t.up) * t.v, vx = Math.cos(t.side) * flat, vz = Math.sin(t.side) * flat, vy = Math.sin(t.up) * t.v; Object.assign(b, { x: t.end * (LINE - vx * T), y: Math.max(BALL, t.y - vy * T), z: t.z - vz * T, vx: t.end * vx, vy, vz }); let came = t.v, top = t.y;
  S.fly = (q, h, real) => {
    if (!real) return fly.call(S, q, h, false); const was = copy(q), n = S.events.length; if (!held(was)) { came = pace(was); top = was.y; } fly.call(S, q, h, true); f.way.push(copy(q)); if (S.events.slice(n).some((e) => e.e === 'net')) { if (!f.nets.length) f.into = t.end * was.vx; f.nets.push(f.way.length - 1); }
    f.jump = Math.max(f.jump, hypot(q.x - was.x, q.y - was.y, q.z - was.z) - Math.max(pace(was), pace(q)) * h); f.gain = Math.max(f.gain, pace(q) - G * h - (held(was) || held(q) ? Math.sqrt(Math.max(0, came * came + 2 * G * (top - q.y))) : pace(was)));
  };
  let given = 0, calm = 0; for (let i = 0; i < STEPS && calm < 20 && (S.phase === 'play' || S.phase === 'goal'); i++) {
    S.step(DT, IDLE); if (S.events.some((e) => e.e === 'goal')) { f.goal = true; given = i; } S.events.length = 0; calm = f.goal && b.y < BALL + 0.002 && pace(b) < 0.04 ? calm + 1 : 0; const u = t.end * b.x - LINE; if (!f.goal || !f.nets.length) continue;
    if (f.back < 0 && u < BALL) f.back = i - given; f.front = Math.max(f.front, -u);
  }
  f.told = JSON.stringify([S.score, S.stats, S.rng.s]); return f;
}

// ------------------------------------------------------------------ the same balls, before and now
interface Ball { v: number; end: number; was: Flight; now: Flight }
const R = new Rng(7), EACH = 600, BANDS = [[5, 12], [12, 18], [18, 24], [24, 30], [30, 36], [36, 45]], all: Ball[] = []; let differ = 0, mirror = 0;
for (const [lo, hi] of BANDS) for (let n = 0; n < EACH; n++) {
  const t: Throw = { end: n & 1 ? 1 : -1, y: R.range(BALL, 2.35), z: R.range(-3.6, 3.6), v: R.range(lo, hi), side: R.range(-0.6, 0.6), up: R.range(-0.12, 0.25) }, seed = 100 + n, was = hurl(Before, t, seed), now = hurl(Sim, t, seed); if (was.told !== now.told || was.goal !== now.goal) differ++;
  if (n % 4 === 0) { const m = hurl(Sim, { ...t, end: -t.end }, seed); if (m.way.length !== now.way.length || m.way.some((p, i) => p.x !== -now.way[i].x || p.y !== now.way[i].y || p.z !== now.way[i].z)) mirror++; }
  if (now.goal && now.nets.length) all.push({ v: t.v, end: t.end, was, now });
}
type Side = 'was' | 'now'; const soon = (f: Flight) => f.back >= 0 && f.back <= SECOND, ever = (f: Flight) => f.back >= 0, count = (L: Ball[], w: Side, f: (f: Flight) => boolean) => L.filter((b) => f(b[w])).length, between = (lo: number, hi: number) => all.filter((b) => b.v >= lo && b.v < hi), slow = between(0, 9), hard = all.filter((b) => b.now.into >= 25);

console.log('1. Fileden sahaya dönen gol topu, önce → şimdi\n     m/s   gol   bir saniyede        durana dek          en uzağa');
for (const [lo, hi] of BANDS) { const L = between(lo, hi), two = (f: (f: Flight) => boolean) => `${pc(count(L, 'was', f), L.length)} → ${pc(count(L, 'now', f), L.length)}`; console.log(`  ${`${lo}-${hi}`.padStart(6)}  ${String(L.length).padStart(4)}   ${two(soon).padEnd(18)}  ${two(ever).padEnd(18)}  ${most(L.map((b) => b.was.front)).toFixed(1)} → ${most(L.map((b) => b.now.front)).toFixed(1)} m`); }
ok('eski file bu ölçüde yakalanır: sert top bir saniyede dönmez', hard.length > 300 && count(hard, 'was', soon) < hard.length * 0.01, `arkaya 25 m/s üstüyle çarpan ${hard.length} topun ${count(hard, 'was', soon)} tanesi`); ok('şimdi arkaya sert çarpanların çoğu bir saniyede sahada', count(hard, 'now', soon) > hard.length * 0.75 /* up to 35 degrees from the side: some of them meet a post on their way out */, `${count(hard, 'now', soon)} / ${hard.length}`);
ok('9 m/s altında şut hiç dönmez', slow.length > 150 && !count(slow, 'now', ever), `${count(slow, 'now', ever)} / ${slow.length}`);

console.log('\n2. Ağa kadar ve ağdan sonra');
{
  const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const, split = (b: Ball) => b.now.way.findIndex((p, i) => !b.was.way[i] || KEYS.some((k) => p[k] !== b.was.way[i][k])), S = all.map((b) => ({ b, k: split(b) })), rest = all.map((b) => b.now.way.at(-1)!);
  ok('ağa değene dek bit bit aynı, ilk fark hep ağda', S.every(({ b, k }) => k >= 0 && held(b.now.way[k], 0.12)), `${S.filter(({ b, k }) => k < 0 || !held(b.now.way[k], 0.12)).length} / ${all.length} başka yerde`); { const D = S.filter(({ b, k }) => k >= b.now.nets[0] && b.was.nets.length), late = D.filter(({ b }) => b.now.nets[0] > b.was.nets[0]).length; ok('ağın sesi topun değdiği anda, eskisinden geç değil', D.length > all.length / 2 && !late, `doğrudan arkaya giden ${D.length} topun ${late} tanesi geç`); }
  ok('hepsi yerde durur', rest.every((q) => q.y < BALL + 0.01 && pace(q) < 0.2), `en hızlısı ${most(rest.map(pace)).toFixed(2)} m/s`); ok('çizginin ardında duran ağın içinde', rest.every((q) => past(q) <= 0 || (Math.abs(q.z) < 4 && past(q) <= 2.3 + 1e-9)));
}

console.log('\n3. Kurallar');
{
  const twice = (w: Side) => count(all, w, (f) => f.nets.some((k, i) => i > 0 && k - f.nets[i - 1] < 12)), top = (w: Side, k: 'jump' | 'gain') => most(all.map((b) => b[w][k]));
  ok('ışınlanma ve geldiğinden hızlı çıkma yok', top('now', 'jump') < 0.02 && top('now', 'gain') < 0.02, `en çok ${(100 * top('now', 'jump')).toFixed(1)} cm (önce ${(100 * top('was', 'jump')).toFixed(1)}), hız artışı ${top('now', 'gain').toFixed(3)} m/s`); ok('bir vuruşa bir ağ sesi', twice('now') === 0, `çift ${twice('was')} → ${twice('now')}`);
  ok('gol kararı, skor, istatistik ve zar değişmez', differ === 0, `${differ} fark / ${BANDS.length * EACH}`); ok('iki kalede aynı', mirror === 0, `${mirror} fark / ${(BANDS.length * EACH) / 4}`);
}

console.log('\n4. Penaltılar');
{
  /** a kick from the mark: the match in the step in which the ball is on its way, and what was given for it */
  interface Kick { start: string; given: string; /** the ball has come back out of the goal */ out: boolean }
  const series = (Game: typeof Sim, seed: number) => {
    const S = new Game({ half: 80, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), b = S.ball, K: Kick[] = []; S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); let stage = '', extra = 0; S.events.length = 0;
    for (let i = 0; i < 60 * 300 && S.phase !== 'full'; i++) {
      S.step(DT, IDLE); const so = S.so!, k = K.at(-1); if (so.stage === 'flight' && stage !== 'flight') K.push({ start: JSON.stringify([so.kicks, S.rng.s, copy(b), S.ps.map((p) => [p.x, p.z, p.state])]), given: '', out: false }); stage = so.stage; if (k?.given.startsWith('gol') && stage === 'after' && past(b) < -BALL) k.out = true;
      for (const e of S.events) { if (e.e === 'so') { const now = K.at(-1); if (!now || now.given) extra++; else now.given = `${e.ok ? 'gol' : 'yok'} ${e.team} ${e.how} ${so.won}`; } else if (e.e === 'goal') extra++; } S.events.length = 0;
    }
    return { K, extra: extra + Math.abs(S.so!.kicks.flat().length - K.length), score: `${S.score}` };
  };
  let pairs = 0, wrong = 0, extra = 0, goals = 0, out = 0; const first: string[] = [];
  for (let seed = 0; seed < 24; seed++) {
    const was = series(Before, 5100 + seed * 13), now = series(Sim, 5100 + seed * 13); extra += now.extra + (now.score === '3,3' ? 0 : 1); goals += now.K.filter((k) => k.given.startsWith('gol')).length; out += now.K.filter((k) => k.out).length;
    for (let i = 0; i < Math.min(was.K.length, now.K.length) && was.K[i].start === now.K[i].start; i++) { pairs++; if (was.K[i].given !== now.K[i].given) { wrong++; first.push(`seri ${seed}, vuruş ${i + 1}: ${was.K[i].given} → ${now.K[i].given}`); } }      // from the same kick on. Once the men have stood elsewhere it is another match
  }
  ok('aynı vuruşa aynı karar', pairs > 60 && !wrong, `${wrong} fark / ${pairs} vuruş ${first.slice(0, 3).join('; ')}`); ok('bir vuruşa bir karar, maçın skoru değişmez', !extra, `${goals} penaltı golü, ${out} tanesi ağdan sahaya döndü`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
