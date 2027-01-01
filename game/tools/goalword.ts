// node tools/goalword.ts - what he says behind the call of a goal: what this goal had and no other, once, and only if it is true. A volley that is in before he can say so is told right behind the call, one he has called is not told again; "over the wall" needs a ball that went over the wall; a ball a defender has turned is nobody's fine finish; and a late goal is not "gol" four times in a row
// 1. the recordings  2. goals put up by hand, for both sides, with many voices  3. free kicks in the real match, against the test's own eyes  4. whole matches
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import { GEMS, LIVE, RECALLED, VOLLEYED } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, SLACK = 0.05, T0 = Date.now(), NONE = newInput(), SIDES = ['red', 'white'] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 4) => (l.length ? `${l.length}: ${l.slice(0, n).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of story.ts
/** a volley told when the ball is already in the net, and every word that says it was one */
const PAST = ['Voleyle vurdu!', 'Vole vuruşu!', 'On the volley!', 'Hits it on the full!'], VOLLEY = [...PAST, 'Vole!', 'Volley!'];
/** they claim that he put it exactly there, or how well he struck it */
const NEAT = ['goal_finish', 'what_a_goal', 'goal_header', 'goal_free_kick', 'volley_shot'];
const CALL = ['goal', 'goal_long'], SCORE = ['equaliser', 'go_ahead', 'extends_lead', 'pull_back'], BEHIND = [...SCORE, ...NEAT, 'late_goal', 'pen_scored', 'team_goal'], line = (k: string) => (k.startsWith('team_') ? k.slice(0, k.lastIndexOf('_')) : k);
/** how often the word itself is said, a cry is none */
const gols = (texts: string[]) => texts.filter((t) => /\bgo(l|al)/i.test(t)).length;

interface Said { t: number; e: number; kind: string; text: string }
/** a commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; private spk: Commentator; private l: Lang;
  constructor(l: Lang, seed: number, memory: string | null = null) { this.l = l; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = SIDES; }
  get memory() { return this.spk.memory; } get words() { return this.said.map((s) => `${s.t.toFixed(2)} ${s.text}`).join(' ') || 'sessiz'; }
  hear(news: readonly News[]) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; this.said.push({ t: this.t, e: this.t + d, kind: line(q.kind), text }); }
  /** the call of the goal that fell at t, and all he adds to it */
  goal(t: number) { const i = this.said.findIndex((s) => s.t > t && CALL.includes(s.kind)); if (i < 0) return []; let n = i + 1; while (n < this.said.length && BEHIND.includes(this.said[n].kind) && this.said[n].t - this.said[n - 1].e < 1) n++; return this.said.slice(i, n); }
  /** the call comes when it is due: he finishes the sentence he is in, and waits for nothing else */
  prompt(t: number) { const g = this.goal(t)[0], busy = this.said.findLast((s) => s.t <= t)?.e ?? 0; return !!g && g.t <= Math.max(t + RULES.goal.wait, busy + BREATH) + SLACK; }
}

// ---------------------------------------------------------------- 1. the recordings
for (const l of LANG) {
  const all = new Set(Object.values(IDX[l]).flat().map((c) => c.t)), own = (t: readonly string[]) => t.filter((x) => all.has(x)), volley = [...new Set(IDX[l].volley_shot.map((c) => c.t))];
  check(`${l}: öne çıkan sözler kayıtlı, iki dilde aynı sayıda`, own(RECALLED).length === RECALLED.length / 2 && own(LIVE).length === LIVE.length / 2 && own(GEMS).length === GEMS.length / 2, own([...RECALLED, ...GEMS]).join(' ')); check(`${l}: volenin her sözü tanınıyor`, volley.every((t) => VOLLEYED.includes(t)) && own(VOLLEYED).length === volley.length, volley.join(' '));
}

// ---------------------------------------------------------------- 2. put up by hand
/** from = metres, fly = seconds until it is in, off = what it hits on its way */
interface Strike { from: number; how?: KickKind; fly?: number; fine?: boolean; power?: number; free?: boolean; off?: 'man' | 'post' }
/** a match that stands still, and the one who tells it */
class Scene {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); ear: Ear;
  constructor(l: Lang, seed: number, score: [number, number] = [0, 0], late = false) { const S = this.S; this.ear = new Ear(l, seed); S.period = 2; S.time = late ? S.len + 2 : 60; S.lastMinute = late; S.score = [...score]; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { p.x = p.idx ? 0 : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx ? p.idx * 2 - 10 : 0; } S.events.length = 0; }
  tell(e: Ev) { this.ear.hear(eventCalls(e, this.S)); return this; }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) { this.S.now += DT; this.S.phaseT += DT; this.ear.tick(); } return this; }
  /** struck and in. Returns when that was, and when he struck it */
  goal(t: Side, o: Strike) {
    const S = this.S, d = S.dir[t], p = S.ps[t * 11 + 9], how = o.how ?? 'shot', x = d * (F.HX - o.from), from = this.ear.t; p.x = x; p.z = 1; S.period = 2; S.phase = 'play'; S.phaseT = 5;
    if (o.free) { S.phase = 'setpiece'; S.set = { kind: 'freekick', team: t, x, z: 1, taker: p, ready: true, why: 'foul', indirect: false, t: 0, wall: { x: x + 9 * d, z: 1, a: 0, n: 4 } }; eventCalls({ e: 'phase', p: 'setpiece' }, S); S.phase = 'play'; S.set = null; }
    S.shotFrom = o.from; S.shotHow = how; S.lastShot = { by: p, t: S.now }; Object.assign(S.ball, { x, y: 0.5, z: 1, vx: d * 28, vy: 2, vz: 0, owner: null, target: null, last: p, lastTeam: t, shot: { by: p, t: 0, on: true, fine: !!o.fine, dist: o.from, pen: false } }); this.tell({ e: 'kick', kind: how, p, power: o.power ?? 0.5, hot: false }); this.wait(o.fly ?? 0.4);
    if (o.off) { Object.assign(S.ball, { x: d * (F.HX - 0.4), y: 1, z: 3.8 }); this.tell(o.off === 'man' ? { e: 'block', p: S.ps[(1 - t) * 11 + 4], by: p, v: 20, hot: false } : { e: 'post', hot: false, bar: false }).wait(0.05); }
    Object.assign(S.ball, { x: d * (F.HX + 0.5), y: 0.5, z: o.off ? 3.6 : 0.5 }); S.score[t]++; S.phase = 'goal'; S.phaseT = 0; const at = this.ear.t; this.tell({ e: 'goal', team: t, by: p, own: false, hot: false, dist: o.from, how, pen: false }); return { at, from };
  }
  kickoff() { const S = this.S; S.phase = 'kickoff'; this.tell({ e: 'phase', p: 'kickoff' }); S.phase = 'play'; S.phaseT = 5; return this; }
}
const TIMES = 24;
for (const l of LANG) {
  /** the same goal over and over, by either side and other dice. test = what is wrong with it: g the call and all behind it, before = what he has said between the strike and the goal */
  const goal = (name: string, o: Strike | ((n: number) => Strike), test: (g: Said[], before: Said[]) => string | false, score: [number, number] = [0, 0], late = false) => {
    const wrong: string[] = [], heard = new Set<string>(); for (let n = 0; n < TIMES; n++) {
      const t = (n % 2) as Side, s = new Scene(l, n * 97 + 5, t ? [score[1], score[0]] : score, late), { at, from } = s.goal(t, typeof o === 'function' ? o(n) : o); s.wait(10); const g = s.ear.goal(at), kinds = g.slice(1).map((x) => x.kind), texts = g.slice(1).map((x) => x.text); heard.add(texts.join(' '));
      const sin = [!s.ear.prompt(at) && 'gol sözü geç', s.ear.torn && 'cümleler biniyor', g.length > 3 && 'zincir uzun', !SCORE.includes(kinds.at(-1)!) && 'skorun anlamı yok', gols(texts) > 1 && 'gol, gol, gol', new Set(g.map((x) => x.text)).size < g.length && 'aynı söz iki kez', test(g, s.ear.said.filter((x) => x.t > from && x.t <= at))].filter(Boolean); if (sin.length) wrong.push(`${sin.join(', ')}: ${s.ear.words}`);
    }
    check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong, 2) : [...heard].slice(0, 3).join(' | '));
  };
  const quick = (o: Partial<Strike> = {}) => (n: number): Strike => ({ from: 10, how: 'volley', fine: true, fly: 0.2 + (n % 5) * 0.05, ...o }), volleyed = (g: Said[]) => g.filter((x) => VOLLEYED.includes(x.text)), only = (...k: string[]) => (g: Said[]) => g.slice(1).map((x) => x.kind).join() !== k.join() && `beklenen ${k.join()}`;
  const recalled = (g: Said[], before: Said[]) => (before.length ? 'golden önce söze yer yoktu' : !PAST.includes(g[1]?.text) ? 'vole golün hemen arkasında değil' : volleyed(g).length > 1 && 'vole iki kez');
  goal('kusursuz vole 0,2-0,4 saniyede ağlarda: vole olduğu gol sözünün hemen arkasında', quick(), recalled); goal('sert vole de öyle', quick({ fine: false, power: 0.85 }), recalled); goal('direkten giren volede de öyle', quick({ off: 'post' }), recalled);
  goal('volesini vurulurken söyledi: golden sonra bir daha söylemiyor', { from: 20, how: 'volley', fine: true, fly: 0.7 }, (g, before) => (!volleyed(before).length ? 'vole önceden duyulmadı' : volleyed(g).length ? 'vole ikinci kez' : g[1]?.kind !== 'what_a_goal' && 'golün güzelliği yok'));
  goal('yakından yumuşak vole: sade bir bitiriş', quick({ fine: false }), only('goal_finish', 'go_ahead'));
  { // three of them in one match: there are two words for it, and none comes back while another sentence is fresh
    const wrong: string[] = []; for (let n = 0; n < TIMES; n++) { const s = new Scene(l, n * 89 + 3), row = [0, 1, 2].map((k) => { const { at } = s.goal(0, quick()(n + k)); s.wait(12).kickoff().wait(40); return s.ear.goal(at).slice(1); }), texts = row.flat().map((x) => x.text); if (!row.slice(0, 2).every((g) => PAST.includes(g[0]?.text)) || row[2][0]?.kind !== 'goal_finish' || new Set(texts).size < texts.length || s.ear.torn) wrong.push(texts.join(' ')); }
    check(`${l}: bir maçta üç hızlı vole: iki ayrı söz, üçüncüde başka bir doğru cümle`, !wrong.length, some(wrong, 2));
  }
  goal('röveşata: vole denmiyor, eldeki en uygun övgü', { from: 9, how: 'bicycle', fly: 0.35 }, (g, before) => ([...before, ...g].some((x) => VOLLEY.includes(x.text)) ? 'vole değil' : !GEMS.includes(g[1]?.text) && 'övgüsü sıradan')); goal('direkten giren röveşata yine övgüsünü alıyor', { from: 9, how: 'bicycle', off: 'post' }, only('what_a_goal', 'go_ahead'));

  for (const [name, o] of [['yakından şut', { from: 10 }], ['uzaktan şut', { from: 27, power: 0.9 }], ['vole', { from: 10, how: 'volley', fine: true }], ['kafa', { from: 8, how: 'header' }], ['serbest vuruş', { from: 22, free: true }]] as [string, Strike][]) goal(`savunmacıdan sekip giren ${name}: ne bitiriş ne baraj ne vole övülüyor`, { ...o, off: 'man' }, (g) => g.slice(1).some((x) => NEAT.includes(x.kind)) && 'vuran oraya göndermedi');
  goal('direkten içeri: "köşeye bıraktı", "kusursuz bitiriş" yok', { from: 10, off: 'post' }, (g) => g.slice(1).some((x) => x.kind === 'goal_finish') && 'direkten sekti');

  // ---- one goal can still change it all, and time is up: the call, one sentence for the goal, one for the score
  for (const [name, score, means] of [['beraberlik', [0, 1], 'equaliser'], ['galibiyet', [1, 1], 'go_ahead']] as [string, [number, number], string][]) {
    goal(`90+, ${name} golü: zamanı ve skoru, birer cümle`, { from: 16 }, only('late_goal', means), score, true); goal(`90+, uzaktan ${name} golü: üçüncü bir övgü yok`, { from: 27, power: 0.9 }, only('late_goal', means), score, true); goal(`90+, serbest vuruştan ${name} golü: nasıl geldiği`, { from: 22, free: true }, only('goal_free_kick', means), score, true); goal(`90+, röveşatayla ${name} golü: nasıl geldiği`, { from: 9, how: 'bicycle' }, only('what_a_goal', means), score, true);
    goal(`90+, hızlı voleyle ${name} golü: volesi`, quick(), recalled, score, true); goal(`90+, söylenmiş voleyle ${name} golü: zamanı`, { from: 20, how: 'volley', fine: true, fly: 0.7 }, only('late_goal', means), score, true);
  }
}

// ---------------------------------------------------------------- 3. free kicks in the real match, the computer takes them. The ball is watched on its way past the wall, and as soon as it is behind it the goal is given: what does he know of it?
{
  const KICKS = 500, wrong: string[] = [], spun: string[] = [], seen = { over: 0, past: 0, close: 0, touched: 0, bent: 0, straight: 0 };
  for (let i = 0; i < KICKS; i++) {
    const t = (i % 2) as Side, S = new Sim({ half: 600, difficulty: 0.76, seed: 7700 + i, human: false }, [0.8, 0.8]), spot = { x: (F.HX - 17 - (i % 12)) * S.dir[t], z: ((i % 9) - 4) * 2 }; S.phase = 'play'; S.phaseT = 5; S.time = 100; S.events.length = 0; S.dead('freekick', t, spot.x, spot.z, 'foul');
    let wall: { x: number; z: number; a: number; men?: Pl[] } | undefined, was: { x: number; y: number; z: number } | null = null, way = 0, pace = 0, off = 0;
    for (let k = 0; k < 14 * 60; k++) {
      wall = S.set?.wall ?? wall; S.step(DT, NONE); const ev = S.events.splice(0), b = S.ball; for (const e of ev) eventCalls(e, S);
      if (!was) { const kick = ev.find((e) => e.e === 'kick'); if (!kick) continue; if (!b.shot || !wall?.men) break; was = { x: b.x, y: b.y, z: b.z }; way = Math.atan2(b.vx, b.vz); pace = Math.hypot(b.vx, b.vz); off = k; continue; }
      if (ev.some((e) => ['block', 'touch', 'save', 'trap', 'post', 'phase'].includes(e.e))) { seen.touched++; break; }
      /** along the way to the wall, and across it */
      const ux = -Math.sin(wall!.a), uz = -Math.cos(wall!.a), on = (p: { x: number; z: number }) => (p.x - spot.x) * ux + (p.z - spot.z) * uz, to = (p: { x: number; z: number }) => (p.z - spot.z) * ux - (p.x - spot.x) * uz, at = on(wall!); if (on(b) < at) { was = { x: b.x, y: b.y, z: b.z }; continue; }
      const u = (at - on(was)) / (on(b) - on(was)), y = was.y + (b.y - was.y) * u, z = to(was) + (to(b) - to(was)) * u, men = wall!.men!.map(to), beside = Math.max(Math.min(...men) - z, z - Math.max(...men)), over = beside < 0 && y > 2.05, past = beside > 0.5 || y < 1.85, turn = Math.atan2(b.vx, b.vz) - way, /** what has pulled it sideways until here, m/s2: a slow ball turns further for the same spin */ pull = (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * (pace + Math.hypot(b.vx, b.vz))) / 2 / ((k - off) * DT);
      S.score[t]++; S.phase = 'goal'; const [g] = eventCalls({ e: 'goal', team: t, by: S.lastShot!.by, own: false, hot: false, dist: S.shotFrom, how: 'shot', pen: false }, S), how = g.then?.find((n) => n.lines.includes('goal_free_kick')), says = !!how?.facts?.includes('wall'), bent = !!how?.facts?.includes('bent'), name = `tohum ${7700 + i}: ${y.toFixed(2)} m yüksek, ${beside.toFixed(2)} m yanında, falso ${pull.toFixed(1)} m/s2`;
      if (over) seen.over++; else if (past) seen.past++; else seen.close++; if (!how || (over && !says) || (past && says)) wrong.push(name); if (bent) seen.bent++; else seen.straight++; if (bent ? pull < 2.4 : pull > 2.6) spun.push(name); break;
    }
  }
  check('gerçek serbest vuruşlar: "barajın üstünden" yalnız top adamların üstünden geçtiyse, o zaman da hep', seen.over > 10 && seen.past > 10 && !wrong.length, wrong.length ? some(wrong) : `üstünden ${seen.over}, yanından ya da altından ${seen.past}, sınırda ${seen.close}, baraja ya da başkasına çarpan ${seen.touched}`); check('"Curled in" yalnız falsolu vuruşta', seen.bent > 10 && seen.straight > 10 && !spun.length, spun.length ? some(spun) : `falsolu ${seen.bent}, düz ${seen.straight}`);
}

// ---------------------------------------------------------------- 4. whole matches, with the slow motion of app.ts
{
  const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'kick' && e.kind === 'bicycle' ? [0, 0.55, 0.35] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
  const GAMES = 40, VOICES = 2, memory: Record<string, string> = {}, book = Object.fromEntries(LANG.map((l) => [l, { goals: 0, volleys: 0, past: 0, torn: 0, wrong: [] as string[] }]));
  for (let m = 0; m < GAMES; m++) {
    const seed = 830000 + m, S = new Sim({ half: 145, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), E = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => ({ l, id: l + v, ear: new Ear(l, seed * 3 + v * 131 + i, memory[l + v] ?? null), goals: [] as { at: number; how: KickKind; own: boolean }[] }))); let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0;
    const tick = () => { t += DT; for (const q of E) q.ear.tick(); }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
    S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
      if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      for (acc += pace; acc >= 1; acc--) { S.step(DT, NONE); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), b = blow(e); for (const q of E) { if (e.e === 'goal') q.goals.push({ at: q.ear.t, how: e.how, own: e.own }); q.ear.hear(news); } if (b) [stop, slow, want] = b; } }
      tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    wait(6); for (const q of E) {
      const B = book[q.l]; memory[q.id] = q.ear.memory; B.torn += q.ear.torn; for (const { at, how, own } of q.goals) {
        const g = q.ear.goal(at), past = g.filter((x) => PAST.includes(x.text)).length, told = q.ear.said.filter((x) => x.t > at - 2 && x.t <= (g.at(-1)?.t ?? at) && VOLLEY.includes(x.text)).length; B.goals++; if (how === 'volley') B.volleys++; B.past += past;
        const sin = [!q.ear.prompt(at) && 'geç', g.length > 3 && 'uzun', new Set(g.map((x) => x.text)).size < g.length && 'aynı söz iki kez', past && (how !== 'volley' || own) && 'vole değildi', told > 1 && 'vole iki kez'].filter(Boolean); if (sin.length) B.wrong.push(`${sin.join(', ')}: ${g.map((x) => x.text).join(' ')} (tohum ${seed}, ${at.toFixed(1)} s)`);
      }
    }
  }
  for (const l of LANG) { const B = book[l]; check(`${l}: ${GAMES} maç: her gol vaktinde, en çok üç cümle, tekrarsız, vole yalnız voleye`, B.goals > 40 && !B.wrong.length && !B.torn, B.wrong.length ? some(B.wrong) : `${B.goals} gol, ${B.volleys} voleyle, ${B.past} kez golden sonra anlatıldı`); }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
