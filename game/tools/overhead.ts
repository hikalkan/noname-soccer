// node tools/overhead.ts - an overhead kick is no volley: what does he call it, and does the word cost the goal, the post or the save its own? Real strikes at a real keeper, told with the recordings there are
// Each strike is told twice with the same dice: with the news as it was before ("Vole!", and no time for the slow motion) and as it is now. First as one player sees it, in slow motion, then as two see it over the net, without: the ball is there at once
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 4) => `${l.length}: ${l.slice(0, n).join(' | ')}`, sec = (x: number) => `${x.toFixed(2)} s`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts
const KINDS = ['bicycle', 'volley', 'header', 'shot'] as const; type Strike = (typeof KINDS)[number];
const NAME: Record<Strike, string> = { bicycle: 'röveşata', volley: 'vole', header: 'kafa', shot: 'hızlı bitiş' };
/** what is true of such a strike */
const TRUE: Record<Strike, string[]> = {
  bicycle: ['Havada vurdu!', 'Gelişine vurdu!', 'Ve vuruyor!', 'Vurdu!', 'Sert vurdu!', 'Şutunu çekti!', 'Şut!', 'Vuruş!', 'Patlattı!', 'Bir şut!', 'Vuruyor!', 'First time!', 'Smashes it!', 'Strikes it!', 'Hits it!', 'Lets fly!', 'Shoots!', 'He shoots!', 'Shot!', 'Straight out of the air!', 'Hammers it!', 'Goes for goal!', 'Pulls the trigger!'],
  volley: ['Vole!', 'Voleyle vurdu!', 'Vole vuruşu!', 'Gelişine bir vole!', 'Gelişine vurdu!', 'Havada vurdu!', 'Volley!', 'On the volley!', 'First time!', 'Hits it on the full!', 'Smashes it!', 'Straight out of the air!'],
  header: ['Kafa!', 'Kafayla vurdu!', 'Kafa vuruşu!', 'Kafayı vurdu!', 'Header!', 'Heads it!', 'Up he goes!', 'Rises highest!', 'Gets his head to it!', 'Meets it in the air!'],
  shot: ['Vurdu!', 'Şut!', 'Ve vuruyor!', 'Sert vurdu!', 'Şutunu çekti!', 'Vuruş!', 'Patlattı!', 'Bir şut!', 'Vuruyor!', 'Shoots!', 'He shoots!', 'Strikes it!', 'Lets fly!', 'Hits it!', 'Shot!', 'Hammers it!', 'Goes for goal!', 'Pulls the trigger!'],
};
const CALLS = ['shoots', 'from_range', 'volley_shot', 'header_shot', 'diving_header_shot'], GOAL = ['goal', 'goal_long'];

interface Said { t: number; e: number; kind: string; text: string }
class Ear {
  t = 0; said: Said[] = []; torn = 0; l: Lang; private spk: Commentator;
  constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); }
  hear(news: readonly News[]) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text }); }
  /** his word for the strike at `from`, not for another one off the keeper */
  call(from: number) { return this.said.find((s) => CALLS.includes(s.kind) && s.t >= from && s.t < from + 0.2); }
  /** everything he says, in seconds from the strike */
  words(from: number) { return this.said.map((s) => `[${(s.t - from).toFixed(1)}] ${s.text}`).join(' ') || 'sessiz'; }
}

// ---------------------------------------------------------------- one strike, from the ball in the air to the last word on it
/** he meets it `from` metres in front of the goal, nobody but the keeper is there. The ball comes as in tools/contest.ts */
function stage(kind: Strike, from: number, seed: number) {
  const S = new Sim({ half: 145, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), R = S.rng, X = S as any, b = S.ball, t = (seed % 2) as Side, d = S.dir[t], by = S.ps[t * 11 + 9]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.now = 20; S.time = 60; S.sinceKick = 9;
  for (const p of S.ps) { S.resetPl(p); p.off = !!p.idx && p !== by; p.think = 9; p.x = -S.dir[p.team] * (F.HX - 0.6); p.z = 0; } const x = d * (F.HX - from), z = R.range(-4, 4), power = R.range(kind === 'shot' ? 0.45 : 0.8, 0.95);
  if (kind === 'shot') { by.x = x; by.z = z; by.face = Math.atan2(S.goalX(t) - x, -z); S.putBall(x + Math.sin(by.face) * 0.5, z + Math.cos(by.face) * 0.5); S.gain(by); S.startKick(by, kind, power, d, (R.chance(0.5) ? 1 : -1) * R.range(0.7, 1), null); }
  else {
    const T = 20, y = kind === 'volley' ? 0.8 : 1.95; S.putBall(x - d * 3, z + d * 9); b.y = 1; b.last = S.ps[t * 11 + 8]; b.lastTeam = t; S.sinceKick = 0; /* it has just been played: else nobody knows where it goes */ X.launch(x, y, z, T * DT); const q = S.ghost(); for (let i = 0; i < T * 2; i++) S.fly(q, DT / 2, false);
    by.x = q.x; by.z = q.z; by.face = (Math.PI / 2) * (kind === 'bicycle' ? -d : d); S.startKick(by, kind, power, 0, 0, null); const k = by.kick as any; by.face = by.aim; X.meet(by, T * DT);
    const ax = Math.sin(by.aim), az = Math.cos(by.aim), on = kind === 'bicycle' ? -0.15 : kind === 'volley' ? 0.57 : 0.22, side = kind === 'volley' ? (by.clip.endsWith('_M') ? 0.55 : -0.55) : 0; Object.assign(k, { cx: q.x, cy: q.y, cz: q.z, plain: false, lead: 0, near: false, bx: q.x - ax * on - az * side, bz: q.z - az * on + ax * side }); by.x = k.bx; by.z = k.bz; by.jx = by.jz = 0;
  }
  S.events.length = 0; return { S, by };
}
/** the slow motion of app.ts: seconds the picture stands, seconds it is slow, how slow */
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.kind === 'bicycle' ? [0, 0.55, 0.35] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
/** the news of an overhead kick as it was before */
const before = (n: News): News => ({ ...n, lines: ['volley_shot'], facts: [...(n.facts ?? []), 'volley'], best: undefined, fit: n.fit! - 0.32 });
const ENDS: Partial<Record<Ev['e'], string>> = { goal: 'gol', post: 'direk', save: 'kurtarış', miss: 'aut' };
interface Run { kind: Strike; from: number; slow: boolean; seed: number; end: string; /** when it was struck, and when it was decided */ kick: number; at: number; goal: number; /** the goal came straight from it, not from a second ball */ his: boolean; ears: { l: Lang; old: Ear; now: Ear }[] }
const VOICES = 3;
function strike(kind: Strike, from: number, slow: boolean, seed: number): Run | null {
  const { S, by } = stage(kind, from, seed), I = newInput(), ears = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => ({ l, old: new Ear(l, seed * 31 + v * 131 + i), now: new Ear(l, seed * 31 + v * 131 + i) }))), r: Run = { kind, from, slow, seed, end: '', kick: -1, at: -1, goal: -1, his: false, ears };
  let shot: object | null = null, t = 0, stop = 0, left = 0, want = 1, pace = 1, acc = 0; const tick = () => { t += DT; for (const e of ears) { e.old.tick(); e.now.tick(); } };
  while (S.phase === 'play' && t < 5) {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { left -= DT; pace += ((left > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (left > 0 ? 24 : 7))); }
    for (acc += pace; acc >= 1 && S.phase === 'play'; acc--) {
      S.step(DT, I); for (const e of S.events.splice(0)) {
        const news = eventCalls(e, S), was = kind === 'bicycle' ? news.map((n) => (n.as === 'shot' ? before(n) : n)) : news, b = slow ? blow(e) : null; for (const x of ears) { x.old.hear(was); x.now.hear(news); } if (b) [stop, left, want] = b;
        if (e.e === 'kick' && e.p === by && r.kick < 0) { if (e.kind !== kind) return null; r.kick = t; shot = S.lastShot; } else if (r.kick >= 0 && !r.end && ENDS[e.e] && !(e.e === 'save' && !e.by)) { r.end = ENDS[e.e]!; r.at = t; } if (e.e === 'goal') { r.goal = t; r.his = S.lastShot === shot; }
      }
    }
    tick();
  }
  for (let i = 0; i < 7; i += DT) tick(); return r.end ? r : null;
}

// ---------------------------------------------------------------- the strikes: near ones are there before a long word is over
const LEAST = 60, MOST = 900, FAR = 17, CLOSE = 9, runs: Run[] = [];
for (const slow of [true, false]) for (const from of [FAR, CLOSE]) for (const kind of KINDS) { const mine: Run[] = []; for (let n = 0; n < MOST && (n < LEAST || !['gol', 'direk'].every((e) => mine.some((r) => r.end === e))); n++) { const r = strike(kind, from, slow, 5000 + n); if (r) mine.push(r); } runs.push(...mine); }
for (const slow of [true, false]) for (const from of [FAR, CLOSE]) {
  console.log(`\n${slow ? 'AĞIR ÇEKİM (tek kişilik maç)' : 'KISA UÇUŞ (ağ üzerinden, ağır çekim yok)'}, ${from} metre`); for (const kind of KINDS) for (const end of ['gol', 'direk']) {
    const r = runs.find((x) => x.slow === slow && x.from === from && x.kind === kind && x.end === end); if (!r) { console.log(`  ${NAME[kind]}, ${end}: çıkmadı`); continue; } console.log(`  ${NAME[kind]}, ${end} (top ${sec(r.at - r.kick)} yolda)`);
    for (const l of LANG) { const e = r.ears.find((x) => x.l === l)!, a = e.old.words(r.kick), b = e.now.words(r.kick); if (a === b) console.log(`    ${l} aynı   ${b}`); else console.log(`    ${l} önce   ${a}\n    ${l} sonra  ${b}`); }
  }
}
console.log('');

// ---------------------------------------------------------------- what has to hold
/** seconds from the end of the ball's way to the first word on it */
const lag = (e: Ear, r: Run) => (e.said.find((s) => s.t > r.at && !CALLS.includes(s.kind))?.t ?? Infinity) - r.at, max = (l: number[]) => l.reduce((a, x) => Math.max(a, x), -Infinity);
for (const l of LANG) {
  const told = runs.flatMap((r) => r.ears.filter((e) => e.l === l).map((e) => ({ r, ...e, had: e.old.call(r.kick)?.text, has: e.now.call(r.kick)?.text }))), over = told.filter((x) => x.r.kind === 'bicycle'), c = (name: string, wrong: string[], got: unknown = '') => check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong) : got), where = (r: Run) => `${NAME[r.kind]} ${r.from} m, ${r.end}, tohum ${r.seed}`;
  for (const kind of KINDS) { const mine = told.filter((x) => x.r.kind === kind), heard = mine.flatMap((x) => x.has ?? []); c(`${NAME[kind]}: yalnız bu vuruş için doğru sözler`, mine.flatMap((x) => (x.has && !TRUE[kind].includes(x.has) ? [`${x.has} (${where(x.r)})`] : [])), `${heard.length}/${mine.length} vuruşta: ${[...new Set(heard)].join(' ')}`); check(`${l}: ${NAME[kind]} duyuldu, gol de direk de görüldü`, heard.length > 0 && ['gol', 'direk'].every((e) => mine.some((x) => x.r.end === e))); }
  const lied = over.filter((x) => x.had && !TRUE.bicycle.includes(x.had)); check(`${l}: önceki hâl gerçekten yanlış tür söylüyordu`, lied.length > 0, `${lied.length} kez: ${[...new Set(lied.map((x) => x.had))].join(' ')}`);
  c('röveşata: eskiden söz olan yerde şimdi susmuyor', over.flatMap((x) => (x.had && !x.has ? [where(x.r)] : [])), `sözü olan ${over.filter((x) => x.had).length} -> ${over.filter((x) => x.has).length}, toplam ${over.length}`);
  c('sonuçtan önce yalnız vuruş sözü', told.flatMap((x) => x.now.said.filter((s) => s.t > x.r.kick && s.t <= x.r.at && !CALLS.includes(s.kind)).map((s) => `${s.text} (${where(x.r)})`))); c('güzel gol sözü yalnız golden sonra, röveşata golünde hep', told.flatMap((x) => { const g = x.now.said.find((s) => s.kind === 'what_a_goal'); return (g && (x.r.goal < 0 || g.t < x.r.goal)) || (!g && x.r.kind === 'bicycle' && x.r.his) ? [`${x.now.words(x.r.kick)} (${where(x.r)})`] : []; }));
  c('gol sözü vaktinde', told.flatMap((x) => { if (x.r.goal < 0) return []; const s = x.now.said.find((q) => GOAL.includes(q.kind)), busy = x.now.said.findLast((q) => q.t <= x.r.goal)?.e ?? 0; return s && s.t < Math.max(x.r.goal + RULES.goal.wait, busy + BREATH) + 0.05 ? [] : [where(x.r)]; }), `röveşatada en geç ${sec(max(over.flatMap((x) => (x.r.goal < 0 ? [] : [x.now.said.find((q) => GOAL.includes(q.kind))!.t - x.r.goal]))))}`);
  c('hiçbir sonuç sözsüz kalmıyor, cümle binmiyor', told.flatMap((x) => (x.now.torn || (x.r.end !== 'aut' && lag(x.now, x.r) === Infinity) ? [`${x.now.words(x.r.kick)} (${where(x.r)})`] : [])));
  const later = (x: (typeof over)[number]) => lag(x.now, x.r) - lag(x.old, x.r); c('röveşatanın sözü ağır çekimde hiçbir sonucu, kısa uçuşta golü geciktirmiyor', over.flatMap((x) => ((x.r.slow || x.r.end === 'gol') && x.r.end !== 'aut' && later(x) > 0.05 ? [`${sec(later(x))} (${where(x.r)})`] : [])));
  for (const slow of [true, false]) for (const end of ['gol', 'direk', 'kurtarış']) { const mine = over.filter((x) => x.r.slow === slow && x.r.end === end); if (!mine.length) continue; const late = max(mine.map(later)); console.log(`    ${l}: röveşata, ${slow ? 'ağır çekim' : 'kısa uçuş'}, ${end}: ilk söz en geç ${sec(max(mine.map((x) => lag(x.old, x.r))))} -> ${sec(max(mine.map((x) => lag(x.now, x.r))))}, en çok gecikme ${sec(late)}`); }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${runs.length} vuruş, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
