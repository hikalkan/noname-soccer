// node --experimental-transform-types tools/goalsound.ts [goals] - can a goal be heard? The real engine on an audio context made of cardboard, a few seconds, without a browser
// 1. the net: a rocket, a slow ball and one into the corner are three different things, and each begins with the contact
// 2. the stands: they swell and make room for the ball in the net, for us and against us, and many goals are no louder than one
// 3. goals out of real matches on the clock of app.ts: every contact with the net is heard in its own step, no whistle over it, all the others are still there
// 4. the net once more, with balls out of the real match: a breath and no crack, the rustle runs to both sides, and it is heard to let go only of a ball that really comes back, once, in slow motion and behind a pause as well
// 5. the stands behind it: they go up when the net shakes, once and no louder than before, what the goal is worth makes it longer, and nothing of it runs on over a pause, a skip or the title screen
// 6. side and roof of the net, for which the match has no word: heard in the very step the ball runs into them, one blow however many sheets it meets, and nothing where nothing has been touched
// Levels are what the engine asks for. How it sounds takes ears, in the browser
import { readFileSync } from 'node:fs';
import { hypot, lerp, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { within as inNet, above } from './boxnet.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, WANT = +(process.argv[2] ?? 14), f2 = (x: number) => x.toFixed(2), sum = (l: number[]) => l.reduce((s, x) => s + x, 0), root = (l: number[]) => Math.sqrt(sum(l.map((x) => x * x))), mid = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
let die = 1; Math.random = () => { die = (Math.imul(die, 1103515245) + 12345) & 0x7fffffff; return die / 0x80000000; };

// ------------------------------------------------------------------ an audio context made of cardboard, as in lastroar.ts
let clock = 0, made: Node[] = [];
class Param {
  base: number; list: { t: number; v: number; k: number }[] = []; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
  at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
  setTargetAtTime(v: number, t: number, k: number) { if (t <= clock) { this.base = this.at(clock); this.list = [{ t: clock, v, k }, ...this.list.filter((e) => e.t > clock)]; } else this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); }
  setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t || e.t <= clock); }
}
class Node {
  made: string; to: Node[] = []; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1; /** seconds of the recording that are left out */ off = 0;
  constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } start(t = 0, off = 0) { this.from = t; this.off = off; } stop() {}
  /** how much of it gets to n */ reach(n: Node): number { if (this === n) return 1; let s = 0; for (const x of this.to) s += x.reach(n); return (this.made === 'Gain' ? this.gain.value : 1) * s; }
}
const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, ctx = { sampleRate: 48000, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
(globalThis as any).setTimeout = () => 0; Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { Sound, SHEETS } = await import('../src/audio/audio.ts'), { Netting, softenNet } = await import('../src/audio/netting.ts'), { worth } = await import('../src/audio/terrace.ts'), INDEX = JSON.parse(readFileSync(new URL('../public/assets/sound.json', import.meta.url), 'utf8')) as Record<string, { d: number; a?: number; b?: number }[]>;

/** the engine with all its recordings, and what it lets off */
const engine = () => {
  clock = 0; made = []; const s = new Sound() as any, log: { kind: string; t: number; g: number }[] = []; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); s.attach(Object.fromEntries(Object.entries(INDEX).map(([k, l]) => [k, l.map((e) => ({ b: { duration: e.d, kind: k }, a: e.a ?? 0, z: e.b ?? e.d, t: '' }))])));
  void s.start(); s.startSong('none'); s.onPlay = (kind: string, _i: number, t: number, _d: number, g: number) => log.push({ kind, t, g }); clock = 1;
  /** loudness of these recordings at the loudspeakers, now */ const out = (...kinds: string[]) => root(made.filter((n) => n.made === 'BufferSource' && !n.loop && n.from >= 0 && n.from <= clock && kinds.includes(n.buffer?.kind) && clock < n.from + n.buffer.duration).map((n) => n.reach(s.master))); return { s, log, out };
};

interface Flying { x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** Side and roof as they are measured here, by the ball and not by the engine: which of them it has run into in the step from a to b, from inside, with 3 m/s and more straight into it */
const touches = (a: Flying, b: Flying) => {
  const past = (q: Flying) => Math.abs(q.x) - F.HX, Z = Math.sign(b.z); if (!inNet(b) || past(b) <= 0.2 || (past(a) > 0 && !inNet(a))) return [];
  const all: { what: 'side' | 'roof'; into: number; deep: (q: Flying) => number }[] = [{ what: 'side', into: a.vz * Z, deep: (q) => q.z * Z - F.GW + F.BALL }, { what: 'roof', into: a.vy, deep: above }];
  return all.filter((f) => f.into >= 3 && f.deep(a) <= 1e-9 && f.deep(b) > 0);
};
/** metres from the ball to the nearer of the two, below 0 = it is in there */
const apart = (b: Flying) => Math.min(F.GW - F.BALL - Math.abs(b.z), -above(b));

// ------------------------------------------------------------------ 1. the net
head('1. AĞ');
for (const sampleRate of [44100, 48000]) {
  // Mark the old attack with a full-scale pulse and the fibres after it
  // with a much quieter signal. Check both the leading edge and the tail.
  const data = new Float32Array(sampleRate);
  data.fill(0.1); data.fill(1, 0, Math.round(sampleRate * 0.03));
  softenNet({ sampleRate, duration: 1, numberOfChannels: 1, getChannelData: () => data } as AudioBuffer);
  const peak = (a: number, b: number) => data.subarray(sampleRate * a, sampleRate * b).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  check(`kaydın darbesi atılır, iplerin sesi sürer ve söner, ${sampleRate} Hz`,
    peak(0, 0.005) < 0.005 && peak(0, 1) < 0.15 && peak(0.04, 0.12) > 0.05 && peak(0.2, 0.35) > 0.01 && !peak(0.6, 1));
}
{
  /** one layer that is not recorded: pitch, loudness, when it begins, how long it takes to its peak and to its end, s */
  interface Layer { f: number; g: number; at: number; rise: number; end: number; home: boolean }
  const { s, log } = engine(), heard = (f: () => void) => {
    clock += 3; log.length = 0; const n = made.length, now = clock; f(); const layers = made.slice(n).filter((x) => x.made === 'Oscillator' || (x.made === 'BufferSource' && x.loop)).map((x): Layer => { const tone = x.made === 'Oscillator', { list } = (tone ? x.to[0] : x.to[0].to[0]).gain, top = list.reduce((a, b) => (b.v > a.v ? b : a)); return { f: (tone ? x : x.to[0]).frequency.list[0].v, g: top.v, at: x.from - now, rise: top.t - x.from, end: list.at(-1)!.t - now, home: x.reach(s.sfx) > 0 && !x.reach(s.crowd) }; });
    return { layers, takes: log.map((x) => `${x.kind}@${f2(x.t - now)}`).join(), weight: sum(layers.filter((l) => l.f < 700).map((l) => l.g)), snap: sum(layers.filter((l) => l.rise < 0.003).map((l) => l.g)), back: layers.filter((l) => l.at > 0.08).length, /** the cords that draw tight, see weave() */ rustle: sum(layers.filter((l) => l.at > 0.005 && l.at < 0.06).map((l) => l.g)), body: layers.find((l) => l.f < 700)! };
  }, hit = (v: number, tight: number, out = false) => heard(() => s.net(0, v, tight, out)), graze = (face: 'side' | 'roof', into: number, pace: number) => heard(() => s.graze({ face, into, pace }, 0));
  const slow = hit(8, 0), firm = hit(20, 0), rocket = hit(36, 0), corner = hit(36, 1), outside = hit(20, 0.6, true), all = [slow, firm, rocket, corner];
  check('hız arttıkça ağ daha dolu duyulur, bas darbesi yok',
    slow.weight > 0.08 && slow.weight < firm.weight * 0.6 && firm.weight < rocket.weight * 0.75 && rocket.weight < 0.5,
    all.slice(0, 3).map((x) => f2(x.weight)).join(' < '));
  check('ipler yumuşak gerilir, sert şutta ikinci bir dalga duyulur',
    all.every(x => !x.snap && x.layers.every(l => l.rise >= 0.01 && l.f >= 400)) &&
    !slow.back && rocket.back === 1 && slow.body.rise > rocket.body.rise * 2);
  check('direk dibinde ağ daha tiz ve kısa', corner.body.f > rocket.body.f * 1.3 && corner.body.end < rocket.body.end * 0.8,
    `${Math.round(rocket.body.f)} > ${Math.round(corner.body.f)} Hz, ${f2(rocket.body.end)} > ${f2(corner.body.end)} s`);
  check('her temas bir kez, tam o anda, saha seviyesinden', all.every((x) => x.takes === 'net@0.00' && x.body.at === 0 && x.layers.every((l) => l.home)), all.map((x) => x.takes).join(' ')); check('dışarıdan yandaki ağa çarpan top gol gibi çalmıyor', !outside.layers.length && outside.takes === 'net@0.00');
  check('en serti de sınırlı', root(rocket.layers.map((l) => l.g)) < 1.8 && root(corner.layers.map((l) => l.g)) < 1.8, f2(root(rocket.layers.map((l) => l.g))));
  const rear = hit(24, 0), side = graze('side', 22, 24), roof = graze('roof', 22, 24), light = graze('roof', 4, 20), three = [rear, side, roof]; check('aynı top: karşı ağ en tok, yan ağ sürtünme gibi hışırtılı, tavan en kısa', rear.weight > side.weight * 1.15 && side.weight > roof.weight * 1.1 && side.rustle > rear.rustle * 1.15 && rear.body.end > side.body.end * 1.1 && side.body.end > roof.body.end * 1.25, `tok ${three.map((x) => f2(x.weight)).join(' > ')}, hışırtı ${three.map((x) => f2(x.rustle)).join(' / ')}, süre ${three.map((x) => f2(x.body.end)).join(' > ')} s`);
  check('yan ağ ve tavanda kamçı yok, ses saha seviyesinden ve tam o anda', !side.snap && !roof.snap && side.takes === 'net@0.00' && roof.takes === 'net@0.00' && [side, roof, light].every((x) => x.layers.length && x.layers.every((l) => l.home))); check('hafifçe sürtünen top yalnız hışırdıyor, tok bir şey yok', !light.weight && !light.takes && light.rustle > 0.1, f2(light.rustle));
  clock += 3; log.length = 0; for (let i = 0; i < 5; i++) { s.graze({ face: i & 1 ? 'roof' : 'side', into: 20, pace: 24 }, 0); clock += 0.06; } const pile = log.length; clock += 3; log.length = 0; s.graze({ face: 'roof', into: 8, pace: 20 }, 0); clock += 0.06; s.graze({ face: 'side', into: 22, pace: 24 }, 0); check('üst üste gelen temaslar tek vuruş, hafiften sonra gelen ağırı yutulmuyor', pile === 1 && log.length === 1, `${pile} / ${log.length}`);
  clock += 3; log.length = 0; s.graze({ face: 'side', into: 20, pace: 24 }, 0); clock += 0.1; s.net(0, 14, 0.5); check('yan ağdan sonra arka ağ duyuluyor ama ikinci bir pat değil', log.length === 2 && log[1].g < log[0].g * 0.7, log.map((x) => f2(x.g)).join(' > '));
  { // They all share one recording. What becomes of its hiss: the highest that gets through once it has opened, Hz, how soon it is turned down to a tenth, s, and whether the rustle of the cords rises again. Without the dice, which lie afterwards as they did before
    const roll = Math.random, luck = die, cloth = (f: () => void) => {
      clock += 3; const n = made.length, now = clock; f(); const L = made.slice(n), way = L.find((x) => x.buffer?.kind === 'net' && !x.off)!.to[0].to[0], own = way.made === 'Gain' ? way.gain : null, cut = (own ? way.to[0] : way).frequency; let over = 0.1; while (own && over < 2 && own.at(now + over) > 0.1) over += 0.01;
      const cords = L.filter((x) => x.made === 'BufferSource' && x.loop).map((x) => x.to[0].to[0].gain.list.slice(0, -1).map((e) => e.v)).filter((l) => l.length > 4); return { cut: cut.at(now + 0.09), over, waves: cords.some((l) => l.some((v, i) => i > l.indexOf(Math.max(...l)) && v > l[i - 1])) };
    };
    Math.random = () => 0.5; const back = cloth(() => s.net(0, 30, 0)), frame = cloth(() => s.net(0, 30, 1)), soft = cloth(() => s.net(0, 8, 0)), [side, roof] = (['side', 'roof'] as const).map((face) => cloth(() => s.graze({ face, into: 28, pace: 30 }, 0))), [mild, low] = (['side', 'roof'] as const).map((face) => cloth(() => s.graze({ face, into: 12, pace: 12 }, 0))); Math.random = roll; die = luck;
    check('sert topta kaydın tiz hışırtısı yan ağın: arka ve tavan daha koyu, tavan kuru ve çabuk; hafifte fark açılmıyor', side.cut > back.cut * 1.05 && roof.cut < side.cut * 0.85 && roof.over < side.over * 0.6 && low.cut > mild.cut * 0.9, `yan / arka / tavan ${[side, back, roof].map((x) => Math.round(x.cut)).join(' / ')} Hz, yan / tavan ${f2(side.over)} / ${f2(roof.over)} s, hafifte ${Math.round(mild.cut)} / ${Math.round(low.cut)} Hz`);
    check('ortadaki gevşek ağ dalgalanıyor; direk dibi, yan, tavan ve yavaş top dalgalanmıyor', back.waves && ![frame, soft, side, roof].some((x) => x.waves), [back, frame, side, roof, soft].map((x) => +x.waves).join(' '));
  }
}

// ------------------------------------------------------------------ 2. the stands
head('2. TRİBÜN');
for (const [name, kind, score] of [['attığımız gol', 'goal', (s: any) => s.roar(1.15)], ['yediğimiz gol', 'hush', (s: any) => s.silence()]] as const) {
  const { s, log, out } = engine(), t = clock; score(s); clock = t + 0.1; const first = out(kind); clock = t + 0.7; const full = out(kind); check(`${name}: hemen duyuluyor, dalga gibi büyüyor`, first > 0.3 && first < full * 0.65 && full > 0.6, `${f2(first)} > ${f2(full)}`);
  const goals = log.filter((x) => x.kind === 'goal').map((x) => x.t - t); check('  gol sevinci kimden geliyorsa oradan', kind === 'goal' ? goals.length === 2 && goals.every((x) => x < 0.1) : goals.length === 1 && goals[0] > 0.25, goals.map(f2).join(' / ') + ' s');
  /** what is left of the stands right after the contact, and a second later */ const room = (v: number, goal = true) => { const { s } = engine(); if (goal) score(s); clock += 0.4; s.net(0, v, 0); clock += 0.08; const low = s.give.gain.value; clock += 0.9; return [low, s.give.gain.value]; }, [hard, soft, plain] = [room(30), room(6), room(30, false)]; check('  fileye değen topa yer açılıyor, yavaş olana da, sonra hepsi geri', hard[0] < 0.6 && hard[0] > 0.4 && soft[0] < 0.75 && plain[0] > hard[0] + 0.1 && [hard, soft, plain].every((x) => x[1] > 0.97), `${f2(hard[0])} / ${f2(soft[0])}, golsüz ${f2(plain[0])}`);
}
{
  const { s, out } = engine(), L: number[] = []; for (let i = 0; i < 5; i++) { s.roar(1.15); clock += 0.8; L.push(out('goal', 'clap', 'hush')); clock += 0.7; } check('art arda beş gol tek golden fazla gürültü yapmıyor', Math.max(...L) < L[0] * 1.3, L.map(f2).join(' ')); s.silence(); clock += 0.8; check('hemen ardından yenen golün altında eski sevinç kalmıyor', out('goal') < 0.45 && out('hush') > 0.6, `${f2(out('goal'))} / ${f2(out('hush'))}`);
  const P = engine(); P.s.roar(0.75); P.s.shout({ kind: 'gasp', g: 0.5, fresh: true }); clock += 0.8; check('seri penaltıda kurtarışın sevincini soluk sesi bastırmıyor', P.out('goal') > 0.5, f2(P.out('goal')));
}

// ------------------------------------------------------------------ 3. real goals
head('3. GERÇEK GOLLER');
{
  const { s, log } = engine(), none = newInput(), waits: number[] = [], paces: number[] = [], over = new Set(['whistle', 'short', 'half', 'full']); let goals = 0, mute = 0, covered = 0, blown = 0, lost = 0, games = 0, brushed = 0, dumb = 0, rang = -9; const { bag, weave } = s; s.bag = (...a: unknown[]) => { rang = clock; bag.apply(s, a); }; s.weave = (...a: unknown[]) => { rang = clock; weave.apply(s, a); };
  while (goals < WANT && games < 24) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 91000 + games, human: false, draw: true, style: STYLES[1 + (games % 4)] }, [0.8, 0.8]), b = S.ball; games++; s.match(); S.setPhase('kickoff'); let t = 0, acc = 0, stop = 0, slow = 0, pace = 1, came = 0, since = -1;
    while (t < 900 && S.phase !== 'full') {
      clock += DT; t += DT; if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? 0.3 : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      if ((acc += pace) >= 1) {      // as events() in app.ts does it
        acc -= 1; const was = { ...b }; S.step(DT, none); const v = hypot(b.vx, b.vy, b.vz), hard = Math.max(came, v); came = b.owner ? 0 : v; for (const e of S.events.splice(0)) switch (e.e) {
          case 'kick': s.kick(0.5, e.hot, 0, e.kind, e.v, e.p.kick); break; case 'bounce': s.bounce(e.v, 0); break; case 'post': s.post(0, hard); break; case 'save': s.glove(e.hot, 0, e.kind, e.caught, hard); break;
          case 'goal': goals++; since = clock; stop = 0.13; slow = 1.1; if (e.team) s.silence(); else s.roar(1.15); break;
          case 'whistle': if (S.phase === 'goal') break; blown++; { const n = log.length; s.whistle(e.n, e.n === 1); if (!log.slice(n).some((x) => over.has(x.kind) && x.t === clock)) lost++; } break;
          case 'net': { const n = log.length; s.net(0, hard, smooth(0.4, 1, Math.max(b.y / F.GH, Math.abs(b.z) / F.GW)), !inNet(b)); if (since < 0) break; if (!log.slice(n).some((x) => x.kind === 'net' && x.t === clock)) mute++; if (log.some((x) => over.has(x.kind) && x.t >= since - 1e-6)) covered++; waits.push(clock - since); paces.push(hard); since = -1; break; }
        }
        s.ball(b, () => 0); if (!was.owner && !b.owner && touches(was, b).length) { brushed++; if (clock - rang > 0.3 + 1e-6) dumb++; }
      }
      made.length = 0; if (S.phase === 'goal' && S.phaseT > 1) { clock += 9; S.afterGoal((1 - S.lastGoal) as Side); since = -1; } if (S.phase === 'half' && S.phaseT > 1) S.nextHalf();
    }
  }
  check('gollerin çoğunda top fileye değiyor, hiçbir temas yutulmuyor', goals >= Math.min(WANT, 8) && waits.length > goals * 0.6 && !mute, `${games} maçta ${goals} gol, ${waits.length} temas, ${mute} sessiz, ${f2(Math.min(...paces))}-${f2(Math.max(...paces))} m/s`); check('file çizgiden sonra, tribünün bıraktığı yerde duyuluyor', mid(waits) > 0.2 && mid(waits) < 0.95, `${f2(Math.min(...waits))} - ${f2(Math.max(...waits))} s, ortanca ${f2(mid(waits))}`);
  check('golle file arasında düdük yok, öteki düdüklerin hepsi yerinde', !covered && blown > 0 && !lost, `${blown} düdük, ${lost} eksik`);
  check('maçta yan ağa ve tavana çarpan top da sessiz kalmıyor', !dumb, `${brushed} temas, ${dumb} sessiz`);
  // only a browser can run app.ts
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), line = (k: string) => app.split(/\r?\n/).find((l) => l.trimStart().startsWith(`case '${k}':`)) ?? ''; check('oyunda da öyle bağlı: golde düdük çalmıyor, faul, devre, maç sonu ve başlama düdüğü çalıyor', /if \(late\).*snd\.whistle\(.*, true\)/.test(line('whistle')) && line('whistle').includes("else if (S.phase !== 'goal')") && line('whistle').includes('snd.whistle(e.n, e.n === 1)') && (app.match(/snd\.whistle\(1\)/g)?.length ?? 0) >= 5); check('file sesi gerçek temas olayından geliyor', line('net').includes('snd.net(pan, came()')); check('yan ağ ve tavan her adımda, olaylardan sonra soruluyor: yerel, çevrimiçi ve gol anlatımında', (app.match(/this\.events\(\); this\.skims\(\);/g)?.length ?? 0) === 2 && (app.match(/this\.events\(\)/g)?.length ?? 0) === 2 && app.includes('private skims() { snd.ball(this.S.ball, () => this.ear()); }'));
  check('file, gol kamerasında göründüğü yerden duyuluyor', app.includes("D.mode === 'net' ? (this.project(b.x, b.y, b.z)[0] / innerWidth) * 2 - 1")); check('iki kişilik maçta iki tarafın golü aynı sevinç, tek kişide yenen gol inilti', app.includes('if (this.ours(e.team)) { snd.roar(1.15);') && app.includes('} else snd.silence();'));
}

// ------------------------------------------------------------------ 4. the net lets go
head('4. GERİLEN VE BIRAKAN AĞ');
const field = () => new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]);
{
  /** what one contact is made of, looked at from its first moment: how high the filter lets it through then, a tenth of a second and a second later; how long the longest layer lasts; where the rustle of the recording ends up, left and right */
  const { s } = engine(), look = (v: number, out = false, seen = { x: 0, vx: 0, v: 0 }) => {
    clock += 3; Object.assign(s.seen, seen); const n = made.length, now = clock; s.net(0, v, 0.2, out); const L = made.slice(n), take = L.find((x) => x.buffer?.kind === 'net' && !x.off)!, cut = take.to[0].to[0].frequency, loops = L.filter((x) => x.made === 'BufferSource' && x.loop), tails = L.filter((x) => x.buffer?.kind === 'net' && x.off > 0);
    return { cut: [0, 0.1, 1].map((t) => cut.at(now + t)), g: take.to[0].gain.value, tones: L.filter((x) => x.made === 'Oscillator').length, body: loops.length ? Math.max(...loops[0].to[0].to[0].gain.list.map((e) => e.v)) : 0, lasts: Math.max(0, ...loops.map((x) => x.to[0].to[0].gain.list.at(-1)!.t - now)), sides: tails.map((x) => x.to[0].to[0].to[0].pan.at(now + 1)), nodes: L.length };
  };
  const soft = look(8), hard = look(34);
  // Compare the same take with the same random pitch, gain and cutoff.
  // Previous matches can use a different number of random draws.
  const take = die, outside = look(24, true);
  die = take;
  const inside = look(24); check('ilk an koyu, hemen açılıyor, sonra kapanıyor: kamçı yok', [soft, hard].every(({ cut: [a, b, c] }) => a < b * 0.65 && c < b * 0.8) && !hard.tones && !soft.tones, [soft, hard].map((x) => x.cut.map(Math.round).join(' > ') + ' Hz').join(' | '));
  check('vuruşun ardından hışırtı iki yana yayılıyor, sertte daha uzun', hard.lasts > 0.7 && soft.lasts > 0.3 && soft.lasts < hard.lasts * 0.75 && [soft, hard].every((x) => x.sides.length === 2 && Math.min(...x.sides) < -0.5 && Math.max(...x.sides) > 0.5), `${f2(soft.lasts)} / ${f2(hard.lasts)} s`);
  check('dış ağ daha kısık ve boğuk, içinde yakalanan ağırlık yok', outside.g < inside.g * 0.8 && outside.cut[1] < inside.cut[1] * 0.75 && !outside.body && !outside.sides.length, `${f2(outside.g)} / ${f2(inside.g)}, ${Math.round(outside.cut[1])} / ${Math.round(inside.cut[1])} Hz`);
  const straight = look(34, false, { x: 0, vx: 33.5, v: 34 }), along = look(34, false, { x: 0, vx: 14, v: 34 }); check('ağa sürtünerek giren top daha az tok', along.body < straight.body * 0.9 && along.body > straight.body * 0.6, `${f2(along.body)} / ${f2(straight.body)}`); check('bir temas tableti yormuyor', hard.nodes < 40, `${hard.nodes} düğüm`);
  /** nothing of the contact gets to the loudspeakers */ const none = (f: () => void, back: () => void) => { f(); clock += 1; const n = made.length; s.net(0, 34); const most = Math.max(...made.slice(n).filter((x) => x.made === 'BufferSource').map((x) => x.reach(s.master) * s.master.gain.value)); back(); clock += 1; return most < 1e-6; }; check('saha seviyesi sıfırken ve M ile ağ da sessiz', none(() => s.setLevel('sfx', 0), () => s.setLevel('sfx', 1)) && none(() => s.setMuted(true), () => s.setMuted(false)));
}
{
  /** A ball on an empty pitch that goes in at v m/s, or past the post into the side of the net. slow = pictures for one step of the match, hold = seconds the game is paused right behind the contact */
  const hurl = (v: number, { slow = 1, hold = 0, z = 0.4, vz = 0 } = {}) => {
    const { s, log } = engine(), S = field(), b = S.ball, by = S.mates(0)[9], d = S.dir[0], none = newInput(), slack = s.slack, freed: { t: number; step: number; out: number }[] = []; let met = -1, times = 0, party = 0, step = 0;
    for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 24 : -24; } S.setPhase('play'); S.set = null; S.now = S.sinceKick = 1; S.events.length = 0; Object.assign(b, { x: d * (F.HX - v * 0.05), y: 1.1, z: z - vz * 0.05, vx: d * v, vy: 0, vz, owner: null, last: by, lastTeam: 0, shot: { by, t: 0, on: true, fine: false, dist: 14, pen: false } }); S.lastShot = { by, t: S.now };
    s.slack = (w: unknown) => { freed.push({ t: clock, step, out: -b.vx * Math.sign(b.x) }); slack.call(s, w); }; const picture = (dt: number) => { clock += DT; s.update(dt, { S, party, hush: false, alone: 0 }, 1); };
    for (; step < 90; step++) {
      S.step(DT, none); let stop = 0; for (const e of S.events.splice(0)) { s.hear(e, S); if (e.e === 'goal') { s.roar(1.15); party = 1; } else if (e.e === 'bounce') s.bounce(e.v, 0); else if (e.e === 'net') { times++; s.net(0, v, 0.4, !inNet(b)); if (met < 0) { met = clock; stop = hold; } } } s.ball(b, () => 0);
      for (let t = 0; t < stop; t += DT) picture(0); for (let n = 0; n < slow; n++) picture(DT);
    }
    return { met, times, freed, after: freed.length ? freed[0].t - met : -1, cheers: log.filter((x) => x.kind === 'goal').length };
  };
  const hard = hurl(32), soft = hurl(8), slow = hurl(32, { slow: 5 }), paused = hurl(32, { hold: 3 }), side = hurl(26, { z: 4.3, vz: -13 });
  check('sert topu bırakan ağ bir kez duyuluyor, top gerçekten geri dönünce', hard.freed.length === 1 && hard.after > 0 && hard.after < 0.3 && hard.freed[0].out > 1, `temastan ${f2(hard.after)} s sonra`); check('yumuşak top cepte kalıyor, bırakma sesi yok', soft.met > 0 && !soft.freed.length); check('ağır çekimde de topun döndüğü adımda duyuluyor, saatle değil', slow.freed.length === 1 && slow.freed[0].step === hard.freed[0]?.step, `temastan ${f2(slow.after)} s sonra`); check('duraklatınca bırakma sesi de bekliyor', paused.freed.length === 1 && paused.after > 3 && paused.freed[0].step === hard.freed[0]?.step, `${f2(paused.after)} s`);
  check('yan ağa dışarıdan çarpan topta ne bırakma ne sevinç', side.times > 0 && !side.freed.length && !side.cheers, `${side.times} temas`); check('her golde bir patlama, ağ onu tam bir kez büyütüyor', [hard, soft, slow, paused].every((x) => x.cheers === 4), [hard, soft, slow, paused].map((x) => x.cheers).join(' '));
  const { s } = engine(), S = field(); let freed = 0; s.slack = () => freed++; Object.assign(S.ball, { x: F.HX + 1, vx: -5, owner: null }); const still = (secs: number) => { for (let t = 0; t < secs; t += DT) { clock += DT; s.update(DT, { S, party: 0, hush: false, alone: 0 }, 1); } }; still(0.2); s.net(0, 30); still(1); check('maç sonu tekrarında duran topa bakıp ses uydurmuyor', !freed);
}

// ------------------------------------------------------------------ 5. behind the net
head('5. AĞDAN SONRA TRİBÜN');
/** a goal of that worth on the engine, 0.4 s after it was given: the ball is about to get to the net. run() = seconds of pictures, dt = 0 for a pause, and returns the loudest moment of the joy; takes() = how often the recorded joy has begun */
const goal = (lost = false, prize = 0.9) => {
  const E = engine(), at: { S: any; party: number } = { S: field(), party: 0 }, run = (secs: number, dt = DT) => { let top = 0; for (let t = 0; t < secs - 1e-6; t += DT) { clock += DT; E.s.update(dt, { ...at, hush: false, alone: 0 }, 1); top = Math.max(top, E.out('goal', 'clap')); } return top; }, takes = () => E.log.filter((x) => x.kind === 'goal').length;
  at.S.phase = 'goal'; at.S.ball.owner = null; run(0.5); E.s.prize = prize; if (lost) E.s.silence(); else E.s.roar(1.15); at.party = lost ? -1 : 1; run(0.4); return { ...E, at, run, takes };
};
{
  /** two takes and the applause as they have always been mixed */ const OLD = Math.hypot(1.2 * 1.15, 0.5) * 0.78 * 0.8 * Math.SQRT2, tops = [0.4, 1].map((prize) => sum(Array.from({ length: 12 }, () => { const G = goal(false, prize); G.s.net(0, 28); return G.run(4); })) / 12); check('patlama yeni seslerle büyüyor, eski tavanın üstüne çıkmıyor', tops.every((x) => x > OLD * 0.8 && x < OLD * 1.06), `${tops.map(f2).join(' / ')}, eskisi ${f2(OLD)}`);
  const count = (prize: number) => { const G = goal(false, prize); G.s.net(0, 28); G.run(3); return G.takes(); }, plain = count(0.4), great = count(0.9); check('konuşulacak gol bir kez daha dolaşıyor, sıradan gol dolaşmıyor', plain === 4 && great === 6, `${plain} / ${great}`);
}
{
  const ball = field(), told = (minute: number, period: number, score: [number, number], o = {}) => worth({ e: 'goal', team: 0, by: ball.ps[9], own: false, hot: false, dist: 12, how: 'shot', pen: false, ...o }, { minute, period, score }), any = told(20, 1, [1, 0]), late = told(89, 2, [1, 1]), fifth = told(80, 2, [5, 0]), far = told(20, 1, [1, 0], { hot: true, dist: 28 }); check('golün değeri: son dakika beraberliği ve uzaktan fırtına büyük, beşinci gol küçük', late > any + 0.2 && far > any + 0.2 && fifth < any - 0.2 && [any, late, fifth, far].every((x) => x >= 0 && x <= 1), [any, late, far, fifth].map(f2).join(' / '));
  { const G = goal(); G.s.net(0, 28); G.run(0.5); const n = G.takes(); G.run(4, 0); const held = G.takes(); G.run(2); check('duraklatınca yeni sevinç başlamıyor, devam edince geliyor', n === 4 && held === 4 && G.takes() === 6, `${n} > ${held} > ${G.takes()}`); }
  { const G = goal(); G.s.net(0, 28); G.run(0.8); const loud = G.out('goal'); G.at.S.phase = 'kickoff'; G.at.party = 0; G.run(1.5); const left = G.out('goal'); G.run(2); check('kutlama atlanınca sevinç santranın üstünde sürmüyor', left < loud * 0.35 && left > 0 && G.takes() === 4, `${f2(loud)} > ${f2(left)}`); G.at.S = null; G.run(1.8); check('  başlık ekranında hiç kalmıyor', G.out('goal') < 0.03, f2(G.out('goal'))); }
  { const G = goal(); G.run(1); const loud = G.out('goal'); G.at.party = 0; G.run(3); const left = G.out('goal'); check('kutlama kendi biterse yavaşça iniyor', left > loud * 0.5 && left < loud * 0.8, `${f2(loud)} > ${f2(left)}`); }
  { const E = engine(), S = field() as any; S.phase = 'dead'; E.s.roar(0.75); for (let i = 0; i < 60; i++) { clock += DT; E.s.update(DT, { S, party: 0, hush: false, alone: 0 }, 1); } const a = E.out('goal'); for (let i = 0; i < 120; i++) { clock += DT; E.s.update(DT, { S, party: 0, hush: false, alone: 0 }, 1); } check('seri penaltının sevinci kutlama beklemiyor, kesilmiyor', a > 0.5 && E.out('goal') > a * 0.97, `${f2(a)} > ${f2(E.out('goal'))}`); }
  { const G = goal(true); G.run(0.5); const was = G.out('goal'), hush = G.out('hush'); G.s.net(0, 28); G.run(1.2); check('yenen golde ağdan sonra yalnız konuk köşesi büyüyor', G.takes() === 1 && G.out('goal') > was * 1.3 && Math.abs(G.out('hush') / hush - 1) < 0.05, `köşe ${f2(was)} > ${f2(G.out('goal'))}, inilti ${f2(hush)} > ${f2(G.out('hush'))}`); }
  { const G = goal(); G.s.setLevel('crowd', 0); G.run(2); G.s.net(0, 28); G.run(1); check('tribün seviyesi sıfırken patlama da sessiz', G.out('goal', 'clap') < 1e-3); }
}

// ------------------------------------------------------------------ 6. side and roof
head('6. YAN AĞ VE TAVAN');
{
  /** x = metres in front of the line, the rest as the ball flies, towards the goal */
  type Way = Flying; interface Rang { step: number; t: number; /** blow = weight is caught, after = the back behind such a blow, rub = only cloth */ what: 'blow' | 'after' | 'rub'; k: number }
  const none = newInput(), start = (w: Way) => {
    const S = field(), b = S.ball, by = S.mates(0)[9], d = S.dir[0]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 24 : -24; } S.setPhase('play'); S.set = null; S.now = S.sinceKick = 1; S.events.length = 0;
    Object.assign(b, { ...w, x: d * (F.HX - w.x), vx: d * w.vx, owner: null, last: by, lastTeam: 0, shot: { by, t: 0, on: true, fine: false, dist: 14, pen: false } }); S.lastShot = { by, t: S.now }; return { S, b };
  };
  /** one ball through the engine as app.ts goes about it: first what has happened, then the ball itself. slow = pictures for one step of the match. The pace the pictures know lags behind the ball, as it does in the game */
  const enter = (w: Way, slow = 3) => {
    const { s, log } = engine(), { S, b } = start(w), { bag, weave, slack } = s, rang: Rang[] = [], met: { step: number; t: number; what: 'side' | 'roof' | 'back'; into: number }[] = [], near: number[] = []; let step = 0, came = 0, goal = false, deaf = false;
    s.bag = (...a: any[]) => { rang.push({ step, t: clock, what: a[5] === SHEETS.after ? 'after' : 'blow', k: a[0] }); deaf = true; bag.apply(s, a); deaf = false; }; s.slack = (a: unknown) => { deaf = true; slack.call(s, a); deaf = false; }; s.weave = (...a: unknown[]) => { if (!deaf && rang.at(-1)?.step !== step) rang.push({ step, t: clock, what: 'rub', k: 0 }); weave.apply(s, a); };
    for (; step < 90; step++) {
      const was = { ...b }; S.step(DT, none); const pace = hypot(was.vx, was.vy, was.vz), v = hypot(b.vx, b.vy, b.vz), hard = Math.max(came, v); near.push(apart(b));
      for (const e of S.events.splice(0)) { s.hear(e, S); if (e.e === 'goal') { goal = true; s.roar(1.15); } else if (e.e === 'post') s.post(0, hard); else if (e.e === 'bounce') s.bounce(e.v, 0); else if (e.e === 'net') { if (inNet(b)) met.push({ step, t: clock, what: 'back', into: pace }); s.net(0, hard, smooth(0.4, 1, Math.max(b.y / F.GH, Math.abs(b.z) / F.GW)), !inNet(b)); } }
      came = Math.max(v, came * 0.79); for (const m of touches(was, b)) met.push({ step, t: clock, what: m.what, into: m.into }); s.ball(b, () => 0);
      for (let n = 0; n < slow; n++) { clock += DT; s.update(DT, { S, party: goal ? 1 : 0, hush: false, alone: 0 }, 1); }
    }
    const first = (what: string) => met.find((m) => m.what === what); return { goal, met, rang, near, side: first('side'), roof: first('roof'), back: first('back'), loud: rang.filter((r) => r.what === 'blow' && r.k > 0.3), nets: log.filter((x) => x.kind === 'net'), cheers: log.filter((x) => x.kind === 'goal') };
  };
  const tell = (r: ReturnType<typeof enter>) => `temas ${r.met.map((m) => `${m.what}@${m.step} ${m.into.toFixed(0)}`).join(', ') || 'yok'} | ses ${r.rang.map((q) => `${q.what}@${q.step} ${f2(q.k)}`).join(', ') || 'yok'}`;
  // the goal of minute 24: from a sharp angle, across the mouth and into the far side of the net. The back gets it much later or not at all, and until then nothing was to be heard
  const SHARP: Way = { x: 0.66, y: 1.8, z: 1.95, vx: 5, vy: 4, vz: -24 }, sharp = enter(SHARP), other = enter({ ...SHARP, z: -1.95, vz: 24 });
  for (const [name, r] of [['sağdan', sharp], ['soldan', other]] as const) check(`24. dakikanın golü ${name}: karşı yan ağ değdiği adımda duyuluyor, tek vuruş`, r.goal && !!r.side && r.side.into > 15 && !(r.back && r.back.step <= r.side.step) && r.loud.length === 1 && r.loud[0].step === r.side.step, tell(r));
  check('  tribün de o anda patlıyor, bir kez', sharp.cheers.length === 4 && !!sharp.side && sharp.cheers[2].t > sharp.side.t && sharp.cheers[2].t < sharp.side.t + 0.3, sharp.side && `temastan ${f2((sharp.cheers[2]?.t ?? NaN) - sharp.side.t)} s sonra`);
  const quick = enter(SHARP, 1), crawl = enter(SHARP, 6); check('  hangi hızda anlatılırsa anlatılsın aynı adımda', [quick, crawl].every((r) => r.loud.length === 1 && r.loud[0].step === sharp.loud[0]?.step), [quick, sharp, crawl].map((r) => r.loud[0]?.step).join(' / '));
  const both = enter({ x: 0.66, y: 1.3, z: 1.95, vx: 5, vy: 7, vz: -24 }); check('önce tavanı sıyıran, sonra yan ağa vuran top: hışırtı, ardından tek vuruş', both.goal && !!both.roof && !!both.side && both.roof.step < both.side.step && both.rang[0]?.what === 'rub' && both.rang[0].step === both.roof.step && both.loud.length === 1 && both.loud[0].step === both.side.step, tell(both));
  const up = enter({ x: 0.5, y: 1.4, z: 0, vx: 12, vy: 14, vz: 0 }); check('tavana giden top tavanda duyuluyor', up.goal && !!up.roof && up.rang[0]?.what === 'blow' && up.rang[0].step === up.roof.step && !up.side, tell(up));
  const slant = enter({ x: 0.5, y: 1.1, z: 2.6, vx: 22, vy: 0, vz: 14 }), straight = enter({ x: 1.6, y: 1.1, z: 0.4, vx: 32, vy: 0, vz: 0 }); check('yandan giren sert top ve ortadan gelen füze: birer vuruş', slant.goal && straight.goal && slant.loud.length === 1 && straight.loud.length === 1 && straight.loud[0].step === straight.back?.step, `${tell(slant)} || ${tell(straight)}`);
  const lazy = enter({ x: 0.3, y: F.BALL, z: 3.3, vx: 5, vy: 0, vz: 2 }); check('cılız plase yan ağa yaslanınca tok bir şey yok', lazy.goal && !lazy.side && !lazy.loud.length, tell(lazy));
  const goals = [sharp, other, quick, crawl, both, up, slant, straight, lazy]; check('hiçbirinde ses temassız değil', goals.every((r) => r.rang.every((q) => r.near[q.step] < 0.06 || r.met.some((m) => m.what === 'back' && m.step === q.step))));
  check('hiçbirinde iki yüksek vuruş üst üste binmiyor', goals.every((r) => r.rang.filter((q) => q.what === 'blow').every((q, i, l) => !i || q.t - l[i - 1].t > 0.9 - 1e-6 || q.k > l[i - 1].k + 0.15 - 1e-6)));
  check('arka ağ topun o andaki gerçek hızıyla çalıyor, resmin geriden gelen hızıyla değil', goals.every((r) => r.met.filter((m) => m.what === 'back').every((m) => r.rang.some((q) => q.step === m.step && q.k <= smooth(4, 36, m.into) + 1e-6))));
  const wide = enter({ x: 1, y: 1, z: 4.9, vx: 25, vy: 0, vz: 0 }), over = enter({ x: 1, y: 3.1, z: 0, vx: 25, vy: 0, vz: 0 }), wood = enter({ x: 1, y: 1, z: 4.02, vx: 25, vy: 0, vz: 0 }), outer = enter({ x: 1.2, y: 1.1, z: 4.95, vx: 26, vy: 0, vz: -13 }); check('auta giden, üstten geçen, direkten dönen ve dış ağa vuran topta içeriden hiçbir ses yok', [wide, over, wood, outer].every((r) => !r.goal && !r.rang.length && !r.cheers.length) && outer.nets.length > 0, `dış ağ ${outer.nets.length} ses`);
  { // and many more without the engine: does it see every touch, and only those?
    const R = (a: number, b: number) => lerp(a, b, Math.random()); let seen = 0, missed = 0, ghost = 0, early = 0, goals = 0, odd = '';
    for (let n = 0; n < 700; n++) {
      const w: Way = { x: R(0.2, 1.4), y: R(F.BALL, 2.9), z: R(-4.6, 4.6), vx: R(4, 38), vy: R(-4, 12), vz: R(-26, 26) }, { S, b } = start(w), mesh = new Netting(); mesh.look(b);
      for (let i = 0; i < 60; i++) {
        const was = { ...b }; S.step(DT, none); S.events.length = 0; const real = touches(was, b), t = mesh.look(b); if (real.length) { seen++; if (!t || t.into < Math.max(...real.map((m) => m.into)) - 1e-9) { missed++; odd ||= JSON.stringify(w); } }
        else if (t && apart(b) >= 0.06) { ghost++; odd ||= JSON.stringify(w); } if (t && S.phase !== 'goal') early++; if (S.phase !== 'play' && S.phase !== 'goal') break;
      }
      if (S.phase === 'goal') goals++;
    }
    check('rastgele 700 şut: her yan ağ ve tavan teması görülüyor, boşuna hiç, gol olmayanda hiç', goals > 150 && seen > 100 && !missed && !ghost && !early, `${goals} gol, ${seen} temas, ${missed} kaçan, ${ghost} boşa, ${early} golsüz ${odd}`);
  }
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
