// node tools/walltime.ts - what he says of the wall is over when the ball is struck, or he leaves it out: "Baraj hazır." behind the strike is an old word, and it costs the shot its call. Where there is room he still says it. Nobody tells him when a person will press: he only sees the button that is down
// The free kicks are taken in the real match, by the computer and by a person, with the whistle alone and with the scene app.ts puts behind a hard foul, which holds the match up until he has said how dangerous it is
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, SHOT = ['shoots', 'from_range'], f2 = (x: number) => x.toFixed(2);
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

interface Said { t: number; e: number; kind: string; text: string }
/** at = they stand there, down = the button goes down, hit = the strike; seconds */
interface Kick { at: number; down: number; hit: number; said: Record<Lang, Said[]>; torn: number }
/** press = seconds after they have been put there at which a person presses, hold = how long; without it the computer takes it. scene = seconds the match is held up after the whistle */
function kick(n: number, o: { press?: number; hold?: number; scene?: number } = {}): Kick {
  const team = (n % 2) as Side, person = o.press !== undefined, S = new Sim({ half: 600, difficulty: 0.76, seed: 7100 + n, human: person, seats: person ? [0, 1] : undefined }, [0.8, 0.8]), d = S.dir[team], ears = LANG.map((l, k) => ({ l, spk: new Commentator(IDX[l], null, dice(n * 31 + k)), end: -9 })), I = [newInput(), newInput()], r: Kick = { at: Infinity, down: Infinity, hit: Infinity, said: { tr: [], en: [] }, torn: 0 };
  S.phase = 'play'; S.phaseT = 5; S.time = 100; S.events.length = 0; S.dead('freekick', team, (F.HX - 17 - (n % 11)) * d, ((n % 9) - 4) * 2, 'foul'); let held = o.scene ?? 0; for (let t = 0; t < 20 && t < r.hit + 2; t += DT) {
    if (held > 0) { held -= DT; S.phaseT = 0; } const q = I[team].shoot, down = person && t >= r.at + o.press! && t < r.at + o.press! + o.hold!; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; if (q.pressed) r.down = t;
    S.step(DT, person ? S.people.all.map((c) => I[c.team]) : I[0]); for (const e of S.events.splice(0)) { const news = eventCalls(e, S); if (e.e === 'phase' && e.p === 'setpiece') r.at = t; if (e.e === 'kick' && r.hit === Infinity) r.hit = t; for (const x of ears) for (const m of news) x.spk.say(m); }
    for (const x of ears) { const s = x.spk.step(DT); if (!s) continue; const c = IDX[x.l][s.kind][s.i]; if (t < x.end + BREATH - 0.02) r.torn++; x.end = t + c.d; r.said[x.l].push({ t, e: x.end, kind: s.kind, text: c.t }); }
  }
  return r;
}
/** what became of the word for the wall: late = how far it went beyond the strike at worst, over = how often, shots = how many strikes had their call */
function look(l: Lang, runs: Kick[]) { let said = 0, over = 0, late = -Infinity, shots = 0, twice = 0, blind = 0; const words: Record<string, number> = {}; for (const r of runs) { const w = r.said[l].filter((s) => s.kind === 'wall'); if (r.said[l].some((s) => SHOT.includes(s.kind) && s.t >= r.hit - DT)) shots++; if (w.length > 1) twice++; for (const s of w) { said++; words[s.text] = (words[s.text] ?? 0) + 1; late = Math.max(late, s.e - r.hit); if (s.e > r.hit) over++; if (s.t > r.down + DT || s.t < r.at) blind++; } } return { said, over, late, shots, twice, blind, line: `${said}/${runs.length} kez, vuruşu aşan ${over} (en çok ${f2(late)} s), şut sözü ${shots}; ${Object.entries(words).map(([k, n]) => `${k} ${n}`).join(', ')}` }; }
const many = (n: number, o: (i: number) => Parameters<typeof kick>[1]) => Array.from({ length: n }, (_, i) => kick(i, o(i))), whole = (r: Kick[]) => r.every((x) => x.hit < 20 && !x.torn);

const quick = many(66, () => ({})), scene = many(66, (i) => ({ scene: 2 + (i % 4) * 0.7 })), waits = [...quick, ...scene].map((r) => r.hit - r.at); console.log(`    bilgisayar yerleşmeden ${f2(Math.min(...waits))}..${f2(Math.max(...waits))} s sonra vuruyor`);
const eager = many(48, (i) => ({ press: [0.05, 0.3, 0.6][i % 3], hold: [0.15, 0.4][i % 2], scene: i % 4 > 1 ? 3 : 0 })), calm = many(36, (i) => ({ press: 2.4 + (i % 4) * 0.4, hold: 0.4, scene: i % 2 ? 3 : 0 }));
check('her frikik kullanıldı, cümle binmiyor', [quick, scene, eager, calm].every(whole));
for (const l of LANG) {
  const a = look(l, quick), b = look(l, scene), c = look(l, eager), d = look(l, calm); check(`${l}: bilgisayar, düdükten hemen sonra: baraj sözü vuruşa taşmıyor`, !a.over && !a.twice, a.line); check(`${l}: bilgisayar, sahneden sonra: yer var, söyleniyor ve vuruştan önce bitiyor`, b.said > scene.length / 2 && !b.over && !b.twice, b.line);
  check(`${l}: acele eden oyuncu: tuşa basıldıktan sonra başlamıyor, başladıysa vuruşu kısacık aşıyor`, !c.blind && !c.twice && c.late < 0.45, c.line); check(`${l}: bekleyen oyuncu: baraj sözü duruyor, vuruştan önce bitiyor`, d.said > calm.length / 2 && !d.over && !d.blind && !d.twice, d.line);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
