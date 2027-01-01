// node tools/pullarm.ts - the computer's keeper thinks better of a throw or a punt: where is the ball when his arm goes back, and when he takes it down again?
// 1. he picks the ball up off the grass with a striker four metres from him; as soon as his arm goes back, or some steps later, somebody stands right in the way
// 2. whole matches, every throw and punt he has made up his mind about by himself
// The exit code is 1 when a limit is broken.
import { F } from '../src/game/field.ts';
import { GUARD, type Throw } from '../src/game/guardthrow.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, CHEST = 1, HANDS = 0.9, hyp = Math.hypot, LEVELS = [0.45, 0.76, 0.95];
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const least = (L: number[]) => Math.min(9, ...L), most = (L: number[]) => Math.max(0, ...L), mean = (L: number[]) => L.reduce((a, b) => a + b, 0) / (L.length || 1);

/** what a keeper does from the moment he has the ball in his hands */
class Watch {
  /** metres above the grass when the arm goes back, and when it comes down again with the ball */ up: number[] = []; back: number[] = []; /** seconds that were left until the release when he took it down */ rest: { boot: boolean; left: number }[] = [];
  /** from the pick-up to the first arm */ wait = -1; /** how far the ball goes in a step, seen from him */ step = 0; /** how far it sinks while he only stands there and holds it */ sunk = 0; private high = 0; sent = false; /** it had left him and was in his hands again at once */ again = false;
  private t = 0; private gone = -1; private was = { kick: null as Throw | null, t: 0, x: 0, y: 0, z: 0, held: false };
  readonly S: Sim; readonly g: Pl; constructor(S: Sim, g: Pl) { this.S = S; this.g = g; }
  /** after every step of the match, `kicked` = the ball has left him in it */
  look(kicked: boolean) {
    const { S, g, was: w } = this, b = S.ball, held = S.inHands(g), k = g.state === 'kick' && !g.kick?.done ? (g.kick as Throw) : null, x = b.x - g.x, z = b.z - g.z; this.t += DT;
    if (held && w.held) this.step = Math.max(this.step, hyp(x - w.x, b.y - w.y, z - w.z));
    if (held && g.state === 'hold') { this.high = Math.max(this.high, b.y); this.sunk = Math.max(this.sunk, this.high - b.y); } else this.high = 0;
    if (held && k?.wary && k !== w.kick) { this.up.push(b.y); if (this.wait < 0) this.wait = this.t; }
    if (held && w.kick?.wary && g.state === 'hold') { this.back.push(b.y); this.rest.push({ boot: w.kick.kind === 'gkkick', left: w.kick.at - w.t }); }
    if (kicked) { this.sent = true; this.gone = this.t; } else if (this.sent && held && this.t - this.gone < 0.3) this.again = true;
    this.was = { kick: held ? k : null, t: g.t, x, y: b.y, z, held };
  }
}

// ------------------------------------------------------------------
console.log('1. YERDEN ALIR, KOLU KALKAR, YOL KAPANIR');
/** `boot` = nobody is near enough for a throw. Somebody gets into the way `after` steps after the arm has gone back */
function scene(n: number, boot: boolean, after: number) {
  const team = (n % 2) as Side, foe = (1 - team) as Side, S = new Sim({ half: 6000, difficulty: LEVELS[n % 3], seed: 900 + n, human: true, seats: [foe] }), I = newInput(), d = S.dir[team], g = S.gk(team), b = S.ball, w = n % 4 < 2 ? 1 : -1; S.set = null; S.setPhase('play'); S.wet = n % 2;
  for (const p of S.ps) { S.resetTo(p); p.x = (p.team === team ? (boot ? 8 : -30) : 12) * d; p.z = (p.idx - 5) * 5; p.think = 9; }
  Object.assign(g, { x: (3 + (n % 5) - F.HX) * d, z: ((n % 7) - 3) * 1.2, face: (Math.PI / 2) * d }); const a = g.face + ((n % 3) - 1) * 0.8, f = S.mates(foe)[9], m = S.mates(foe)[8]; Object.assign(f, { x: g.x + (4 + (n % 3) * 0.3) * d, z: g.z + 2.5 * w }); S.people.all[0].man = f;
  S.putBall(g.x + Math.sin(a) * 0.5, g.z + Math.cos(a) * 0.5); b.lastTeam = foe; S.sinceKick = 1; S.gain(g);
  const o = new Watch(S, g); let wound = -1, shut = false; for (let t = 0; t < 480 && !(o.sent && !b.owner && S.sinceKick > 0.35) && S.phase === 'play'; t++) {
    if (g.state === 'kick' && S.inHands(g)) wound++; else wound = -1;
    if (!shut && wound === after) { const q = g.kick!.target, x = q ? q.x - g.x : d, z = q ? q.z - g.z : g.kick!.az * 0.7, r = hyp(x, z), far = q ? 1.1 : 1.3; S.resetPl(m); Object.assign(m, { x: g.x + (x / r) * far, z: g.z + (z / r) * far, vx: 0, vz: 0 }); shut = true; }
    S.step(DT, I); o.look(S.events.splice(0).some((e) => e.e === 'kick' && e.p === g)); if (o.sent && S.sinceKick > 0.35) break;
  }
  return { o, after, boot, shut };
}
{
  const all = [false, true].flatMap((boot) => (boot ? [0, 2, 4, 14] : [0, 3, 6, 9, 15]).flatMap((after) => Array.from({ length: 48 }, (_, n) => scene(n, boot, after)))), up = all.flatMap((q) => q.o.up), back = all.flatMap((q) => q.o.back), rest = all.flatMap((q) => q.o.rest);
  for (const boot of [false, true]) for (const after of boot ? [0, 2, 4, 14] : [0, 3, 6, 9, 15]) { const L = all.filter((q) => q.boot === boot && q.after === after); console.log(`  ${boot ? 'uzak adamlar' : 'yakın adamlar'}, ${String(after).padStart(2)} adım sonra: vazgeçen ${L.filter((q) => q.o.back.length).length}/${L.length}, kol kalkarken top en az ${least(L.flatMap((q) => q.o.up)).toFixed(2)} m, inerken ${L.some((q) => q.o.back.length) ? `en az ${least(L.flatMap((q) => q.o.back)).toFixed(2)} m` : '-'}, ilk kol ${mean(L.filter((q) => q.o.wait >= 0).map((q) => q.o.wait)).toFixed(2)} s`); }
  check('sahne gerçekten kuruldu', all.every((q) => q.shut) && back.length > 100, `${all.filter((q) => q.shut).length}/${all.length} yol kapandı, ${back.length} kez vazgeçti`);
  check('kolu ancak top göğsündeyken geri gider', least(up) >= CHEST, `en alçak ${least(up).toFixed(2)} m, ${up.filter((y) => y < CHEST).length}/${up.length} erken`);
  check('vazgeçtiğinde top ellerindedir', least(back) >= HANDS, `en alçak ${least(back).toFixed(2)} m, ${back.filter((y) => y < HANDS).length}/${back.length} yerde`);
  check('son andan sonra vazgeçmez', rest.every((r) => r.left >= (r.boot ? GUARD.BOOT : GUARD.ARM)), `elden en az ${least(rest.filter((r) => !r.boot).map((r) => r.left)).toFixed(2)} s, degajda ${least(rest.filter((r) => r.boot).map((r) => r.left)).toFixed(2)} s kala`);
  check('top sıçramaz', most(all.map((q) => q.o.step)) < 0.2, `bir adımda en çok ${most(all.map((q) => q.o.step)).toFixed(2)} m`);
  check('elinden çıkan top geri gelmez', !all.some((q) => q.o.again), `${all.filter((q) => q.o.sent).length} atış`);
  check('sonunda oyuna sokar', all.every((q) => q.o.sent), `${all.filter((q) => q.o.sent).length}/${all.length}`);
}

// ------------------------------------------------------------------
console.log('\n2. MAÇLAR');
{
  const up: number[] = [], back: number[] = [], wait: number[] = [], sunk: number[] = []; let step = 0, again = 0;
  for (let n = 0; n < 24; n++) {
    const S = new Sim({ half: 60, difficulty: LEVELS[n % 3], seed: 2300 + n, human: false, style: STYLES[n % 5] }, [0.8, 0.8]), I = newInput(), on: (Watch | null)[] = [null, null]; S.wet = n % 2; S.setPhase('kickoff');
    const close = (i: number) => { const o = on[i]; if (!o) return; up.push(...o.up); back.push(...o.back); sunk.push(o.sunk); if (o.wait >= 0) wait.push(o.wait); step = Math.max(step, o.step); if (o.again) again++; on[i] = null; };
    for (let i = 0; i < 60 * 400 && S.phase !== 'full' && !S.so; i++) {
      S.step(DT, I); const E = S.events.splice(0); for (const t of [0, 1] as const) { const g = S.gk(t); if (S.inHands(g) && !on[t]) on[t] = new Watch(S, g); on[t]?.look(E.some((e) => e.e === 'kick' && e.p === g)); if (on[t] && !S.inHands(g) && (S.sinceKick > 0.35 || S.phase !== 'play')) close(t); }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    } close(0); close(1);
  }
  check('kolu ancak top göğsündeyken geri gider', up.length > 20 && least(up) >= CHEST, `${up.length} atış, en alçak ${least(up).toFixed(2)} m, ${up.filter((y) => y < CHEST).length} erken, eline aldıktan ortalama ${mean(wait).toFixed(2)} s sonra`);
  check('vazgeçtiğinde top ellerindedir', least(back) >= HANDS, `${back.length} kez vazgeçti${back.length ? `, en alçak ${least(back).toFixed(2)} m` : ''}`);
  check('elindeki top dururken yere inmez', most(sunk) < 0.1, `en çok ${most(sunk).toFixed(2)} m, ${sunk.filter((y) => y >= 0.1).length}/${sunk.length} tutuşta`);
  check('elinden çıkan top geri gelmez', !again, `${again}, bir adımda en çok ${step.toFixed(2)} m`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
