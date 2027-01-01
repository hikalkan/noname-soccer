// node tools/savesay.ts - a keeper who saves again: off his own gloves, in a siege, or from the corner he has just given away. "Müthiş kurtarış!" and five seconds later "Harika kurtarış!" is one exclamation twice: the second save has to go on with the story, in either language, in time, and only with what is true of it
// 1. the recordings, by ear  2. moments put up by hand, with the clips he takes  3. corners in the real match  4. whole matches
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind, type SaveKind } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; type Score = [number, number]; type SaveEv = Extract<Ev, { e: 'save' }>;
const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, HALF = 145, SLACK = 0.05, T0 = Date.now(), NONE = newInput(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
const some = (l: string[], n = 4) => (l.length ? `${l.length}: ${l.slice(0, n).join(' | ')}` : ''), pc = (a: number, b: number) => `${a}/${b} (%${((a / Math.max(1, b)) * 100).toFixed(1)})`, byLang = <T>(make: () => T) => Object.fromEntries(LANG.map((l) => [l, make()])) as Record<Lang, T>;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts and story.ts
const SAVED = ['save', 'save_big', 'tip_save', 'pen_saved', 'double_save'];
/** what a sentence tells of a save: that it was one and how good, how quick he was, that he flew, his fingers, that he got it out, that nothing goes past him, how he grew, that the other man gets nothing, that one has to look at him, that he stood right, that he got there, that he has won the duel, that it was the second one: whatever word that takes, "Müthiş kurtarış! ... Bunu da mı çıkardı!" goes on with the story and is no exclamation twice */
type Way = 'kurtarış' | 'refleks' | 'uçuş' | 'parmak' | 'çıkarış' | 'duvar' | 'dev' | 'ret' | 'bak' | 'hazır' | 'yetişti' | 'düello' | 'ikinci';
const WAYS: Record<Lang, Partial<Record<Way, string[]>>> = {
  tr: {
    kurtarış: ['Müthiş kurtarış!', 'Harika kurtarış!', 'Ne kurtarış ama!', 'Ne kurtarış!', 'Kaleci kurtardı!', 'Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'Kurtardı!', 'Bu nasıl bir kurtarış!'], refleks: ['Ne refleks ama!', 'Müthiş refleks!'], uçuş: ['İnanılmaz bir uçuş!'],
    parmak: ['Parmak uçlarıyla çeldi!', 'Kornere çeldi!', 'Uçtu ve çeldi!', 'Parmaklarıyla dokundu!', 'Son anda çeldi!', 'Topun yönünü değiştirdi!'], çıkarış: ['Kaleci son anda çıkardı!', 'Eliyle çıkardı!', 'Kaleci penaltıyı çıkardı!'], duvar: ['Kaleci geçit vermiyor!', 'Kaleci geçit vermedi!', 'Buradan yol yok!'], dev: ['Kaleci devleşti!', 'Devleşti!', 'Kaleci penaltıda devleşti!'],
    bak: ['Kaleciye bak!'], hazır: ['Kaleci hazırdı!'], yetişti: ['Nasıl da yetişti o topa!'], düello: ['Bu düelloyu kaleci aldı!'], ikinci: ['İkincisine de dur dedi!', 'Kurtardı, yine kurtardı!', 'Bunu da mı çıkardı!'],
  },
  en: {
    kurtarış: ['What a save!', 'Great save!', 'Brilliant save!', 'What a stop!', 'Saved! Superb goalkeeping!', 'The keeper to the rescue!', 'Saved!', 'The keeper saves it!', 'Brilliant save from the spot!', 'How did he save that?'], refleks: ['Superb reflexes!', 'What a reaction save!'], uçuş: ['An incredible dive!'],
    parmak: ['Fingertip save!', 'Tipped round for a corner!', 'He flies and tips it away!', 'Just tipped away!', 'Fingertips!', 'A touch was all he needed!', 'Just enough on it!'], çıkarış: ['Kept out at the last moment!', 'He gets a hand to it!', 'The keeper keeps it out!', 'Kept out by the keeper!'], duvar: ["The keeper won't be beaten!", 'No way past him!', 'Nothing gets past him!'], ret: ['Denied!', 'Robbed by the keeper!'],
    bak: ['How about that keeper!'], hazır: ["The keeper's equal to it!"], düello: ['The keeper wins the duel!'], ikinci: ['Not once, but twice!', 'Saved, and saved again!', 'And he stops that one too!'],
  },
};
const way = (l: Lang, text: string) => (Object.keys(WAYS[l]) as Way[]).find((w) => WAYS[l][w]!.includes(text));
/** sentences that are only true of some saves */
const LAST_DITCH = ['Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'The keeper to the rescue!'], QUICK = /refleks|reflex|reaction/i, FLEW = /uçuş|uçtu|dive|flies/i, CORNER = /korner|corner/i, LOOSE = ['Eliyle çıkardı!', 'He gets a hand to it!', 'Kaleci son anda çıkardı!', 'Kept out at the last moment!'], DIVES: SaveKind[] = ['low', 'mid', 'top', 'tip'];
/** seconds of play, the clock stands still until a corner is taken, in which the next save of the same keeper still belongs to the last one */
const LINK = 8;

/** a save as it happened. again = the same keeper has only just made another one */
interface Kept { t: number; time: number; gk: number; kind: SaveKind; from: number; shot: boolean; out: boolean; corner: boolean; again: boolean }
/** the ball leaves the pitch beside or above the goal */
const behind = (S: Sim) => { const at = S.ball.owner ? null : S.reach(Math.sign(S.ball.x) * (F.HX + F.BALL)); return !!at && at.t < 1 && (Math.abs(at.z) > F.GW + 0.3 || at.y > F.GH + 0.3); };
const kept = (e: SaveEv, S: Sim, t: number, before?: Kept): Kept => ({ t, time: S.time, gk: e.gk.team, kind: e.kind, from: S.shotFrom, shot: !!e.by, out: !e.caught, corner: !e.caught && behind(S), again: !!before && before.gk === e.gk.team && S.time - before.time < LINK });
/** what is not true about this sentence for this save */
const lie = (text: string, k: Kept) => (LAST_DITCH.includes(text) && k.out && !k.corner ? 'top hâlâ boşta' : QUICK.test(text) && !(k.shot && k.from < 14) ? 'refleks değil' : FLEW.test(text) && !DIVES.includes(k.kind) ? 'uçmadı' : CORNER.test(text) && !k.corner ? 'korner değil' : LOOSE.includes(text) && !k.out ? 'tuttu' : '');

interface Said { t: number; e: number; id: string; kind: string; text: string }
/** one commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator;
  constructor(l: Lang, seed: number, memory?: string) { this.l = l; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = ['red', 'white']; }
  hear(news: readonly News[]) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; this.said.push({ t: this.t, e: this.t + d, id: q.kind + q.i, kind: q.kind, text }); }
  /** his words for these saves, each with the save it belongs to: the last one before he opens his mouth */
  told(saves: readonly Kept[]) { return this.said.flatMap((s) => { const k = SAVED.includes(s.kind) ? saves.findLast((x) => x.t < s.t) : undefined; return k ? [{ s, k }] : []; }); }
  get words() { return this.said.map((s) => `${s.t.toFixed(1)} ${s.id} "${s.text}"`).join(' '); }
}
/** two saves of one story told the same way, and what is not true: [how often the second one was told, what is wrong] */
const review = (ear: Ear, saves: readonly Kept[]) => { const told = ear.told(saves), twice: string[] = [], lies: string[] = []; let pairs = 0; for (const [i, { s, k }] of told.entries()) { const p = told[i - 1], what = lie(s.text, k); if (what) lies.push(`${s.id} "${s.text}" (${what})`); if (!p || !k.again || k === p.k) continue; pairs++; if (way(ear.l, s.text) === way(ear.l, p.s.text)) twice.push(`${p.s.id} "${p.s.text}" ... ${s.id} "${s.text}"`); } return { pairs, twice, lies }; };

// ---------------------------------------------------------------- 1. the recordings
for (const l of LANG) { const texts = [...new Set(SAVED.flatMap((k) => IDX[l][k].map((c) => c.t)))], known = Object.values(WAYS[l]).flat(), lost = [...texts.filter((t) => !way(l, t)), ...known.filter((t) => !texts.includes(t))]; check(`${l}: her kurtarış kaydının ne anlattığı biliniyor`, !lost.length, lost.length ? some(lost) : `${texts.length} söz, ${Object.keys(WAYS[l]).length} anlatım`); }

// ---------------------------------------------------------------- 2. put up by hand
/** a match that stands still; the ball is where the scene wants it, and the clock runs as long as it is in play */
class Scene {
  readonly S = new Sim({ half: HALF, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); readonly ear: Ear; readonly saves: Kept[] = []; private team: Side; private men = 0;
  constructor(l: Lang, seed: number, team: Side, minute: number, score: Score) {
    const S = this.S; this.ear = new Ear(l, seed); this.team = team; S.period = 2; S.time = ((minute - 45) / 45) * HALF; S.score = [...score]; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { p.x = p.idx ? 0 : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx ? p.idx * 3 - 18 : 0; } S.events.length = 0; S.sinceKick = 0;
  }
  tell(...ev: Ev[]) { for (const e of [...this.S.events.splice(0), ...ev]) this.ear.hear(eventCalls(e, this.S)); return this; }
  wait(s: number) { const S = this.S; for (let i = 0; i < s - 1e-9; i += DT) { S.now += DT; S.phaseT += DT; if (S.phase === 'play') S.time += DT; this.ear.tick(); } return this; }
  /** another man each time */
  shoot(from: number, how: KickKind = 'shot') { const S = this.S, t = this.team, d = S.dir[t], p = S.ps[t * 11 + 8 + (this.men++ % 3)]; p.x = d * (F.HX - from); p.z = 1; S.shotFrom = from; S.shotHow = how; S.lastShot = { by: p, t: S.now }; Object.assign(S.ball, { x: p.x, y: 1, z: 1, vx: d * 25, vy: 1, vz: 0, owner: null, last: p, lastTeam: t, target: null, shot: { by: p, t: 0, on: true, fine: false, dist: from, pen: false } }); return this.tell({ e: 'kick', kind: how, p, power: 0.6, hot: false }).wait(0.3); }
  /** what the keeper does with it: into play again, behind beside the goal, or he holds it */
  save(to: 'oyuna' | 'kornere' | 'tuttu', kind: SaveKind = 'mid') {
    const S = this.S, gk = S.gk(1 - this.team), d = S.dir[this.team], by = S.lastShot!.by; Object.assign(S.ball, { x: d * (F.HX - 1), y: 1, last: gk, lastTeam: gk.team, target: null, shot: null, owner: null }, to === 'oyuna' ? { z: 2, vx: -d * 7, vy: 2, vz: 4 } : to === 'kornere' ? { z: 4.6, vx: d * 4, vy: 1, vz: 8 } : { z: 1, vx: 0, vy: 0, vz: 0, owner: gk });
    const e: SaveEv = { e: 'save', gk, caught: to === 'tuttu', hot: false, by, kind }; this.saves.push(kept(e, S, this.ear.t, this.saves.at(-1))); return this.tell(e);
  }
  /** given, placed and swung in, `s` seconds after the save */
  corner(s: number) {
    const S = this.S, d = S.dir[this.team], p = S.ps[this.team * 11 + 7], q = S.ps[this.team * 11 + 9]; this.wait(0.36); S.dead('corner', this.team, d * (F.HX - 0.35), F.HZ - 0.35); this.tell().wait(s - 1.86); S.setPhase('setpiece'); this.tell().wait(1.5 - 0.9); S.phase = 'play'; q.x = d * (F.HX - 8); q.z = 0;
    Object.assign(S.ball, { x: d * (F.HX - 0.35), y: 0.3, z: F.HZ - 0.4, vx: -d * 5, vy: 8, vz: -24, owner: null, last: p, lastTeam: this.team, target: q, shot: null }); return this.tell({ e: 'kick', kind: 'cross', p, power: 0.6, hot: false }).wait(0.6);
  }
  goal() { const S = this.S, t = this.team, by = S.lastShot!.by; Object.assign(S.ball, { x: S.dir[t] * (F.HX + 0.5), y: 0.5, z: 0.5, shot: null }); S.score[t]++; S.phase = 'goal'; S.phaseT = 0; return this.tell({ e: 'goal', team: t, by, own: false, hot: false, dist: S.shotFrom, how: S.shotHow, pen: false }); }
  /** the others have it, far away from this goal */
  away() { const S = this.S, p = S.ps[(1 - this.team) * 11 + 6]; p.x = 0; Object.assign(S.ball, { x: 0, y: F.BALL, z: 1, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: p.team, target: null, shot: null }); return this; }
}
const TIMES = 40, MOMENTS: [name: string, saves: number, act: (s: Scene, n: number) => Scene][] = [
  ['kornere çeldi, beş saniye sonra kafayı çıkardı', 2, (s) => s.shoot(17).save('kornere').corner(4).shoot(8, 'header').save('oyuna').wait(0.8).away().wait(4)],
  ['kornere çeldi, kafayı da kornere çeldi', 2, (s) => s.shoot(20).save('kornere', 'tip').corner(4).shoot(8, 'header').save('kornere', 'tip').wait(4)],
  ['kornere çeldi, on iki saniye sonra kafayı tuttu', 2, (s) => s.shoot(17).save('kornere', 'low').corner(11).shoot(9, 'header').save('tuttu', 'high').wait(4)],
  ['çift kurtarış', 2, (s, n) => s.shoot(15).save('oyuna').wait(0.7 + (n % 5) * 0.3).shoot(8).save('oyuna', 'low').wait(0.8).away().wait(4)],
  ['çift kurtarış, uzaktan', 2, (s, n) => s.shoot(24).save('oyuna').wait(1.4 + (n % 5) * 0.2).shoot(20).save('kornere', 'top').wait(4)],
  ['kuşatma: dört kurtarış', 4, (s) => s.shoot(18).save('oyuna').wait(2.4).shoot(9).save('oyuna', 'leg').wait(2.4).shoot(16).save('kornere', 'low').corner(4).shoot(7, 'header').save('tuttu').wait(4)],
];
for (const l of LANG) for (const [when, minute, score] of [['60. dakika', 60, [1, 0]], ['84. dakika, 1-0', 84, [1, 0]]] as [string, number, Score][]) for (const [name, count, act] of MOMENTS) {
  const wrong: string[] = [], clips = new Set<string>(); let line = '', pairs = 0;
  for (let n = 0; n < TIMES; n++) { const s = act(new Scene(l, n * 97 + 5, (n % 2) as Side, minute, score), n), { ear, saves } = s, r = review(ear, saves), told = ear.told(saves), last = told.at(-1); pairs += r.pairs; for (const x of told) if (x.k.again) clips.add(`${x.s.id} "${x.s.text}"`); line ||= ear.words; const sins = [saves.length !== count && 'sahne bozuk', last?.k !== saves.at(-1) && !ear.said.some((x) => x.t < saves.at(-1)!.t && x.e > saves.at(-1)!.t) /* he was still telling the one before it */ && 'son kurtarış sessiz', ear.torn && 'cümleler biniyor', new Set(told.map((x) => way(l, x.s.text))).size < told.length && 'aynı anlatım iki kez', ...r.lies].filter(Boolean); if (sins.length) wrong.push(`${sins.join(', ')}: ${ear.words}`); }
  check(`${l}: ${when}, ${name}: sonraki kurtarış öyküyü sürdürüyor`, !wrong.length && pairs > 0, wrong.length ? some(wrong, 2) : `${pairs} kez, ${[...clips].slice(0, 6).join(', ')}`); console.log(`      ${line}`);
}
for (const l of LANG) {
  const often = (act: (s: Scene, n: number) => boolean) => Array.from({ length: TIMES }, (_, n) => { const s = new Scene(l, n * 89 + 3, (n % 2) as Side, 60, [1, 0]); return act(s, n) && !s.ear.torn ? '' : s.ear.words || 'sessiz'; }).filter(Boolean), c = (name: string, wrong: string[], got: unknown = '') => check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong, 2) : got), late: number[] = [];
  c('ikinci kurtarıştan dönen top ağlarda: gol yine vaktinde', often((s, n) => { s.shoot(15).save('oyuna').wait(1 + (n % 4) * 0.4).shoot(8).save('oyuna', 'low').wait(0.3 + (n % 7) * 0.2).shoot(6); const at = s.ear.t, busy = s.ear.said.at(-1)?.e ?? 0; s.goal().wait(4); const g = s.ear.said.find((x) => x.t > at && x.kind === 'goal'); if (g) late.push(g.t - at); return !!g && g.t < Math.max(at + RULES.goal.wait, busy + BREATH) + SLACK && !s.ear.said.some((x) => x.t > at && x.t < g.t); }), `en geç ${Math.max(...late).toFixed(2)} s`);
  const alone = new Set<string>(); c('uzun aradan sonraki kurtarış yeni bir öykü', often((s) => { s.shoot(16).save('kornere').wait(3).away().wait(30).shoot(16).save('kornere').wait(4); const t = s.ear.told(s.saves); for (const x of t) alone.add(x.s.text); return t.length === 2 && !review(s.ear, s.saves).lies.length; }));
  check(`${l}: tek kurtarışta övgü duruyor`, [...alone].filter((t) => way(l, t) === 'kurtarış').length > 2, [...alone].join(' | '));
}

// ---------------------------------------------------------------- 3. corners in the real match: the first save is put up by hand, from there on it is the match that gives the corner, takes it and lets them head it
/** every commentator's book */
const book = () => ({ pairs: 0, twice: [] as string[], lies: [] as string[], mute: [] as string[], torn: 0, words: new Map<string, number>() });
const enter = (B: ReturnType<typeof book>, ear: Ear, saves: readonly Kept[], name: string) => { const r = review(ear, saves); B.pairs += r.pairs; B.twice.push(...r.twice.map((x) => `${name}: ${x}`)); B.lies.push(...r.lies.map((x) => `${name}: ${x}`)); B.torn += ear.torn; for (const { s, k } of ear.told(saves)) if (k.again) B.words.set(s.text, (B.words.get(s.text) ?? 0) + 1); };
const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => `${t} ${n}`).join(', ');
{
  const KICKS = 500, VOICES = 3, books = byLang(book); let second = 0; for (let i = 0; i < KICKS; i++) {
    const seed = 15100 + i, team = (i % 2) as Side, S = new Sim({ half: HALF, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), ears = LANG.flatMap((l, k) => Array.from({ length: VOICES }, (_, v) => new Ear(l, seed * 3 + v * 131 + k))), saves: Kept[] = [], gk = S.gk(1 - team), d = S.dir[team], side = i % 4 < 2 ? 1 : -1, by = S.ps[team * 11 + 9]; let t = 0, over = 16;
    const tell = (e: Ev) => { if (e.e === 'save' && (e.by || e.kind === 'smother')) saves.push(kept(e, S, t, saves.at(-1))); const news = eventCalls(e, S); for (const q of ears) q.hear(news); }; S.period = 2; S.time = HALF / 3; S.score = [1, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.events.length = 0; S.sinceKick = 0; S.shotFrom = 16; S.lastShot = { by, t: S.now - 0.5 };
    Object.assign(S.ball, { x: d * (F.HX - 1), y: 1, z: side * 4.6, vx: d * 4, vy: 1, vz: side * 8, owner: null, last: gk, lastTeam: gk.team, target: null, shot: null }); tell({ e: 'save', gk, caught: false, hot: false, by, kind: 'mid' });
    for (; t < over; t += DT) { S.step(DT, NONE); for (const e of S.events.splice(0)) { tell(e); if (e.e === 'save' && saves.length > 1) over = Math.min(over, t + 4); if (e.e === 'goal') over = Math.min(over, t + 1); } for (const q of ears) q.tick(); }
    if (saves[1]?.again) second++; for (const q of ears) enter(books[q.l], q, saves, String(seed));
  }
  for (const l of LANG) { const B = books[l]; check(`${l}: gerçek maçta kornerden sonraki kurtarış: başka anlatım, doğru söz, cümle binmiyor`, second > 25 && B.pairs > second && !B.twice.length && !B.lies.length && !B.torn, B.twice.length + B.lies.length ? `${some(B.twice)} / ${some(B.lies)}` : `${KICKS} kornerde ${second} ikinci kurtarış, ${B.pairs} söz: ${top(B.words)}`); }
}

// ---------------------------------------------------------------- 4. whole matches, with the slow motion of app.ts. Every save has its word; late in a match all other words may have been used, then he takes a fresh one of the same sort rather than an old one
{
  const GAMES = 80, VOICES = 4, blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null), books = byLang(book); let linked = 0, all = 0;
  for (let m = 0; m < GAMES; m++) {
    const seed = 152000 + m, S = new Sim({ half: HALF, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), ears = LANG.flatMap((l, k) => Array.from({ length: VOICES }, (_, v) => new Ear(l, seed * 3 + v * 131 + k))), saves: Kept[] = []; let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0, fresh = true;
    const tick = () => { t += DT; for (const q of ears) q.tick(); }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
    S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
      if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      for (acc += pace; acc >= 1; acc--) { S.step(DT, NONE); for (const e of S.events.splice(0)) { if (e.e === 'phase' && e.p === 'kickoff') fresh = true; if (e.e === 'save' && (e.kind === 'smother' || (e.by && (!e.caught || e.hot || DIVES.includes(e.kind) || S.shotFrom < 12))) /* the others are easy balls */) { const k = kept(e, S, t, fresh ? undefined : saves.at(-1)); fresh = false; saves.push(k); all++; if (k.again) linked++; } const news = eventCalls(e, S), b = blow(e); for (const q of ears) q.hear(news); if (b) [stop, slow, want] = b; } }
      tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    wait(4); for (const q of ears) { const B = books[q.l]; enter(B, q, saves, String(seed)); for (const [i, k] of saves.entries()) { if (!q.said.some((s) => s.e > k.t && s.t < k.t + 3 && (SAVED.includes(s.kind) || /^(goal|post|bar|wood_again|full_time)/.test(s.kind))) && !(saves[i + 1]?.t < k.t + 2)) B.mute.push(`${seed}, ${k.t.toFixed(1)} s`); } }
  }
  for (const l of LANG) {
    const B = books[l]; check(`${l}: ${GAMES} maç, ${VOICES} spiker: her kurtarışın sözü var, doğru, cümle binmiyor`, !B.mute.length && !B.lies.length && !B.torn, B.mute.length + B.lies.length ? `${some(B.mute)} / ${some(B.lies)}` : `${all} kurtarış`);
    check(`${l}: arka arkaya gelen kurtarış aynı sözle anlatılmıyor`, linked > 8 && B.twice.length < B.pairs * 0.05, `${linked} devam kurtarışı, aynı anlatım ${pc(B.twice.length, B.pairs)} ${some(B.twice, 3)}; ${top(B.words)}`);
  }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
