// node --experimental-transform-types tools/impactmix.ts [matches] - can you hear what has happened on the pitch? Colours, loudness and crowding of the contacts, without a browser
// 1. what a kick sounds like follows the boot, the kind and the pace, and nobody takes a shoulder for a pass
// 2. the real engine on an audio context made of cardboard: one contact is told once, small ones step back, the stands make room, levels and M still count
// 3. whole matches through it: what the sim really hands over. Hard tackles are rare in them, so all that a match can say of one is asked for as well, as the game reads it and against the shots of these matches
// 4. the stands: more of it when a goal is in the air, nothing else has changed. The rules of terrace.ts are checked in tools/terrace.ts
import { hypot, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { inNet } from '../src/game/mouth.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { meeting } from '../src/render/contact.ts';
import { Terrace } from '../src/audio/terrace.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 4), f2 = (x: number) => x.toFixed(2), mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), mid = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0, dB = (a: number, b: number) => 20 * Math.log10(a / b);
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ an audio context made of cardboard
let clock = 0;
/** a parameter as the engine uses it: set, or led towards something */
class Param {
  list: { t: number; v: number; k: number }[] = []; base: number; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
  at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
  setTargetAtTime(v: number, t: number, k: number) { if (t <= clock) { this.base = this.at(clock); this.list = [{ t, v, k }, ...this.list.filter((e) => e.t > clock)]; } else this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); }
  setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t); }
}
class Node { made: string; to: Node[] = []; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1; constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } start(t = 0) { this.from = t; } stop() {}
  /** how much of it gets to n */ reach(n: Node): number { if (this === n) return 1; let s = 0; for (const x of this.to) s += x.reach(n); return (this.made === 'Gain' ? this.gain.value : 1) * s; } }
let made: Node[] = []; const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, ctx = { sampleRate: 48000, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } }); const { blow, MEET, Room, Sound, strike } = await import('../src/audio/audio.ts');
interface Heard { kind: string; t: number; g: number }
const engine = (recorded = true) => {
  clock = 0; made = []; const s = new Sound() as any, log: Heard[] = []; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); if (recorded) s.attach(Object.fromEntries(['touch', 'pass', 'long', 'shot', 'storm', 'header', 'bounce', 'glove', 'post', 'net', 'slide', 'hit', 'fall', 'grunt', 'goal', 'clap', 'calm', 'hot'].map((k) => [k, Array.from({ length: 4 }, () => ({ b: { duration: 0.3, kind: k }, a: 0, z: 9, t: '' }))])));
  void s.start(); s.startSong('none'); s.onPlay = (kind: string, _i: number, t: number, _d: number, g: number) => log.push({ kind, t, g }); /** what `f` lets off, a second after everything else */ const alone = (f: () => void) => { clock += 1; log.length = 0; f(); return [...log]; }; return { s, log, alone, /** loudness of the first recording, without its small dice */ level: (f: () => void) => mean(Array.from({ length: 60 }, () => alone(f)[0]?.g ?? 0)) };
};

// ------------------------------------------------------------------ 1. colours
head('1. VURUŞUN RENGİ');
{
  const at = (part: 'inside' | 'laces' | 'outside') => strike('shot', 28, { part }), [i, l, o] = [at('inside'), at('laces'), at('outside')]; check('iç, üst, dış: iç yuvarlak, üst en dolgun, dış ince ve keskin', i.cut < l.cut * 0.8 && o.rate > l.rate * 1.05 && i.rate < l.rate && l.thump > i.thump && l.thump > o.thump && o.slap > l.slap && l.g > i.g && l.g > o.g, [i, l, o].map((b) => `${f2(b.g)} · ${Math.round(b.cut)} Hz · x${f2(b.rate)}`).join(' | '));
  const kinds = ['pass', 'header', 'chip', 'lob', 'cross', 'clear', 'gkkick', 'shot', 'volley', 'throwin']; check('her tür hızla büyüyor ve açılıyor, hiçbiri tavanı aşmıyor', kinds.every((k) => { const L = [4, 14, 24, 34, 44].map((v) => strike(k, v)); return L.every((b, n) => b.g > 0.1 && b.g <= 1.1 && (!n || (b.g >= L[n - 1].g && b.cut >= L[n - 1].cut))); }));
  const heel = strike('pass', 7, { heel: true }), pass = strike('pass', 13.8, { part: 'inside' }), shot = strike('shot', 35, { part: 'laces' }); check('topuk, pas ve sert şut üç ayrı basamak', heel.g < pass.g * 0.85 && dB(shot.g, pass.g) > 5, `${f2(heel.g)} < ${f2(pass.g)} < ${f2(shot.g)}, şut pastan ${dB(shot.g, pass.g).toFixed(1)} dB yukarıda`);
  const hard = blow(MEET.shoulder, 0.9), leg = blow(MEET.legs, 0.9); check('omuz şuttan ve pastan karanlık, kaymada bacak ikisinin arasında', hard.cut < shot.cut * 0.4 && hard.cut < pass.cut && !hard.slap && leg.cut > hard.cut * 1.5 && leg.cut < shot.cut, `${Math.round(hard.cut)} / ${Math.round(leg.cut)} / ${Math.round(shot.cut)} Hz`);
}

// ------------------------------------------------------------------ 2. the engine
head('2. SES MOTORU');
{
  const { s, alone, level } = engine(), run = level(() => s.touch(0, 6 / 26)), trap = level(() => s.touch(0, 0.55)), shoulder = level(() => s.thud(0.43, 0, 'shoulder')), slide = level(() => s.thud(0.9, 0, 'legs')), wood = level(() => s.post(0, 28)), shot = level(() => s.kick(0.9, false, 0, 'shot', 35)); check('omuz ve sert kayma koşudaki top dokunuşunun çok üstünde', dB(shoulder, run) > 10 && slide > shoulder && trap > run, `dokunuş ${f2(run)}, kontrol ${f2(trap)}, omuz ${f2(shoulder)} (+${dB(shoulder, run).toFixed(1)} dB), sert kayma ${f2(slide)}`); check('direk şutun önüne geçmiyor', wood < shot * 0.75, `${f2(wood)} / ${f2(shot)}`);
  const names = (f: () => void) => alone(f).map((x) => x.kind).join('+'); check('eldiven, ayak, gövde ve yumruk ayrı', names(() => s.glove(false, 0, 'mid', false, 27)) === 'glove' && names(() => s.glove(false, 0, 'leg', false, 27)) === 'pass+hit' && names(() => s.glove(false, 0, 'block', false, 27)) === 'header+hit' && level(() => s.glove(false, 0, 'tip', false, 27)) < level(() => s.glove(false, 0, 'punch', false, 27))); check('tam isabet ikinci bir vuruş değil', names(() => { s.ping(0); s.kick(0.9, false, 0, 'shot', 35); }) === 'shot'); check('faul müdahaleyi bir kez daha çalmıyor', names(() => { s.thud(0.9, 0, 'legs'); s.thud(1, 0); }) === 'hit'); check('hafif temasın ardından ağırı yine duyuluyor', names(() => { s.thud(0.1, 0, 'legs'); s.thud(1, 0, 'shoulder'); }) === 'hit+hit');
  const pile = alone(() => { s.kick(1, true, 0, 'shot', 42); s.thud(1, 0, 'shoulder'); s.glove(false, 0, 'mid', false, 34); s.post(0, 34); s.net(0, 30); s.bounce(11, 0); }).filter((x) => x.kind !== 'storm'); check('hepsi aynı anda gelse de hiçbiri yutulmuyor, toplam sınırlı', pile.length === 6 && hypot(...pile.map((x) => x.g)) < 1.6,`${pile.length} ses, toplam ${f2(hypot(...pile.map((x) => x.g)))}`);
  const after = mean(Array.from({ length: 60 }, () => alone(() => { s.thud(1, 0, 'shoulder'); clock += 0.12; s.touch(0, 6 / 26); })[1].g)); check('sert darbenin hemen ardından küçük dokunuş geri çekiliyor, sonra eski yerinde', after < run * 0.7 && level(() => s.touch(0, 6 / 26)) > run * 0.9, `${f2(run)} > ${f2(after)}`);
  const R = new Room(); let top = 0; for (let i = 0; i < 4000; i++) { const t = i * 0.013; R.admit('k' + (i % 7), 0.2 + ((i * 37) % 90) / 100, t); top = Math.max(top, R.loud(t)); } check('ardı ardına yığılmıyor', top <= 1.45, f2(top));
  clock += 1; s.net(0, 28); clock += 0.06; const gap = s.give.gain.value; clock += 0.8; const back = s.give.gain.value; check('ağda tribün kısa bir an yer açıyor, sonra tam geri geliyor', gap < 0.8 && gap > 0.65 && back > 0.98, `${f2(gap)} > ${f2(back)}`);
  const now = () => { const n = made.length; clock += 1; s.kick(0.9, false, 0, 'shot', 35); s.thud(1, 0, 'shoulder'); s.post(0); s.net(0); return made.slice(n).filter((x) => x.made === 'BufferSource' || x.made === 'Oscillator').reduce((m, x) => Math.max(m, Math.abs(x.reach(s.master) * s.master.gain.value)), 0); }, full = now(); s.setLevel('sfx', 0.5); clock += 1; const half = now(); s.setLevel('sfx', 0); clock += 1; const none = now(); s.setLevel('sfx', 1); clock += 1; s.setMuted(true); clock += 1; const mute = now(); check('saha seviyesi ve M yeni katmanlar için de geçerli', full > 0 && half > 0 && half < full * 0.75 && none < 1e-6 && mute < 1e-6, `${f2(full)} / ${f2(half)} / ${none.toFixed(6)} / ${mute.toFixed(6)}`);
}
{ const { s } = engine(false); let ok = 0; const all = [() => s.kick(0.12, false, 0, 'pass'), () => s.kick(0.9, true, 0), () => s.touch(0), () => s.bounce(6, 0), () => s.slide(0), () => s.thud(0.9, 0, 'shoulder'), () => s.block(28, true, 0), () => s.block(28, false, 0), () => s.post(0), () => s.net(0), () => s.glove(true, 0), () => s.ping()]; for (const f of all) { clock += 1; const n = made.length; f(); if (made.slice(n).some((x) => (x.made === 'Oscillator' || x.made === 'BufferSource') && x.from >= clock)) ok++; } check('kayıtlar yokken hepsinin yedeği var', ok === all.length, `${ok}/${all.length}`); }

// ------------------------------------------------------------------ 3. and 4. whole matches
head(`3. ${GAMES} MAÇ`);
{
  const { s, log } = engine(), G: Record<string, number[]> = {}, near: number[] = [], /** the shots of these matches, without the dice */ aim: number[] = []; let twice = 0, most = 0, mins = 0, stir = 0, calm = 0, dark = 0; const add = (k: string, from: number) => { if (log[from]) (G[k] ??= []).push(log[from].g); };
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 52000 + g, human: false, draw: true }, [0.8, 0.8]), T = new Terrace(), none = newInput(); S.setPhase('kickoff'); T.match(); let pace = 0;
    /** as events() in app.ts does it */
    const tell = (e: Ev) => {
      const b = S.ball, v = hypot(b.vx, b.vy, b.vz), came = Math.max(pace, v), n = log.length; switch (e.e) {
        case 'kick': s.kick(0.5, e.hot, 0, e.kind, v, e.p.kick); if (e.kind === 'shot' || e.kind === 'volley') aim.push(strike(e.kind, v, e.p.kick).g); add(e.kind === 'pass' || e.kind === 'through' ? 'pas' : e.kind === 'shot' || e.kind === 'volley' ? 'şut' : 'diğer vuruş', n); break; case 'touch': if (e.p.state === 'dive' || (e.v > 9 && b.y > 0.55)) s.block(e.v, false, 0); else { s.touch(0, Math.min(1, e.v / 26)); if (b.owner === e.p) add('koşuda dokunuş', n); } break; case 'trap': s.touch(0, Math.min(1, Math.max(0.3, came * 0.045))); break;
        case 'tackle': s.thud(e.hard ? 0.7 + e.s * 0.3 : 0.15 + e.s, 0, e.p.state === 'slide' || e.p.clip.startsWith('poke') ? 'legs' : 'shoulder'); add(e.hard ? 'sert kayma' : 'omuz', n); break; case 'clash': s.thud(0.25 + e.s * 0.75, 0); break; case 'foul': if (e.sev > 0.5) s.thud(1, 0); break; case 'block': s.block(e.v, b.y < 0.6, 0, e.hot); add('blok', n); break;
        case 'save': s.glove(e.hot, 0, e.kind, e.caught, came); add('kaleci', n); break; case 'post': s.post(0, came, b.y > F.GH - 0.45 && Math.abs(b.z) < F.GW - 0.25); add('direk', n); break; case 'net': s.net(0, came, smooth(0.4, 1, Math.max(b.y / F.GH, Math.abs(b.z) / F.GW)), !inNet(b)); add('ağ', n); break; case 'bounce': s.bounce(e.v, 0); break; case 'slide': s.slide(0, hypot(e.p.vx, e.p.vz)); break; case 'land': s.thud(Math.min(1, e.v / 20), 0, 'fall'); break; case 'board': s.thud(Math.min(1, came / 26), 0, 'board'); break;
      }
    };
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); clock += DT; for (const e of S.events.splice(0)) { T.hear(e, S); tell(e); } const b = S.ball; pace = b.owner ? 0 : hypot(b.vx, b.vy, b.vz); T.step(DT, { S, party: S.phase === 'goal' ? (S.lastGoal ? -1 : 1) : 0, hush: false, alone: 0 }); made.length = 0; most = Math.max(most, s.room.loud(clock));
      if (S.phase === 'play') { mins += DT / 60; const lift = T.beds.hot - 0.95 * smooth(0.14, 0.95, T.mood) * (1 - 0.4 * Math.max(0, -(T as any).lean)); if ((T as any).edge > 0.5 && T.mood < 0.85) { stir++; near.push(lift); } else if (T.mood < 0.35) { calm++; dark += lift; } }
      if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal((1 - S.lastGoal) as 0 | 1); if (S.phase === 'half' && S.phaseT > 1) S.nextHalf();
    }
  }
  const last: Record<string, Heard> = {}; for (const h of log) { const o = last[h.kind]; if (o && h.t - o.t < 0.0699 && h.g < o.g * 0.8) twice++; last[h.kind] = h; }      // a louder one may follow a light one, an echo of it may not
  const M = Object.fromEntries(Object.entries(G).map(([k, l]) => [k, mid(l)])); console.log('     ortancalar: ' + Object.entries(M).sort((a, b) => a[1] - b[1]).map(([k, g]) => `${k} ${f2(g)} (${G[k].length})`).join(', ')); check('gerçek olaylarda sıra doğru: dokunuş < pas < omuz < sert kayma, şut hepsinden önde', M['koşuda dokunuş'] < M.pas * 0.6 && M.pas < M.omuz * 0.85 && M.omuz < M['sert kayma'] && M.şut > M['sert kayma'] * 0.95, `omuz dokunuştan ${dB(M.omuz, M['koşuda dokunuş']).toFixed(1)} dB yukarıda`);
  { // from the softest to the hardest `s` that sim.ts and shoulder.ts have for it
    const man = (o: object) => ({ id: 5, x: 0, z: 0, vx: 0, vz: 7, state: 'move', clip: '', blow: null, rub: { jx: 0, jz: 0 }, ...o }) as any, up = man({ id: 16, x: 1 }), down = man({ id: 16, x: 1, state: 'down', clip: 'fallside' }), slides = man({ state: 'slide', clip: 'slide' }), barges = man({ state: 'charge', clip: 'barge' });
    const all = (p: any, on: any, hard: boolean, from: number, to: number) => Array.from({ length: 21 }, (_, i) => { const { meet, k } = meeting({ e: 'tackle', p, on, hard, s: from + ((to - from) * i) / 20 }); return blow(MEET[meet], k).g; }), [slide, crash, firm, even] = [all(slides, down, true, 0.3, 1.2), all(barges, down, true, 0.32, 0.85), all(barges, up, false, 0.32, 0.85), all(barges, up, false, 0.24, 0.36)], shot = mid(aim), full = strike('shot', 42, { part: 'laces' }).g, row = (l: number[]) => `${f2(Math.min(...l))}-${f2(Math.max(...l))}`;
    check('en sert kayma ve omuz bile sıradan şutun, deviren çarpışma dolu şutun altında', Math.max(...slide, ...firm) < shot && Math.max(...crash) < full, `kayma ${row(slide)}, omuz ${row(firm)}, çarpışma ${row(crash)} / şut ortanca ${f2(shot)} (${aim.length}), dolu ${f2(full)}`); check('her sert kayma denk omuzdan açıkça yukarıda, çarpışma hepsinden', dB(Math.min(...slide), Math.max(...even)) > 1.5 && Math.min(...crash) > Math.max(...slide, ...firm), `denk omuz ${row(even)}, en hafif sert kayma +${dB(Math.min(...slide), Math.max(...even)).toFixed(1)} dB`);
    /** loudness of them before their peaks were taken back, softest and hardest */ const WAS = { shoulder: [0.5, 1.15], body: [0.42, 1], legs: [0.4, 1.02], crash: [0.96, 1.22] } as const, off = (k: number) => Object.entries(WAS).map(([m, [a, b]]) => dB(blow(MEET[m as keyof typeof WAS], k).g, a + (b - a) * k)), soft = [0.15, 0.3].flatMap(off), hard = off(1), show = (l: number[]) => l.map((x) => x.toFixed(1)).join(' '); check('yalnız tepeler indi: hafif itiş, takılma ve omuz yerinde', soft.every((x) => Math.abs(x) < 0.6) && hard.every((x) => x < -0.5 && x > -2), `hafifi ${show(soft)} dB, en serti ${show(hard)} dB`);
  }
  check('hiçbir temas kendi yankısı gibi ikinci kez başlamıyor, yığılma yok',!twice && most <= 1.45, `${twice} yankı, ${log.length} ses, dakikada ${Math.round(log.length / mins)}, en çok ${f2(most)}`);
  head('4. TRİBÜN'); check('gol havadayken coşku bir tık fazla, sakin oyunda aynı', stir > 60 && mean(near) > 0.03 && mean(near) < 0.15 && dark / calm < 0.002, `ortalama +${mean(near).toFixed(3)} (${Math.round(stir / 60)} s), sakinken +${(dark / calm).toFixed(4)} (${Math.round(calm / 60)} s)`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
