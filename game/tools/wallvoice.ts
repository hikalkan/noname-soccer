// node tools/wallvoice.ts - a dangerous free kick that ends in the keeper's hands gets its word, also when the talk about the wall left no time to call the shot. Any other easy catch still only ends a story he has begun
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

const DT = 1 / 60, FILE = { tr: 'voice', en: 'voice-en' }, LANG = ['tr', 'en'] as const, IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<(typeof LANG)[number], Index>;
const dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => `${l.length}${l.length ? ': ' + l.slice(0, 4).join(' | ') : ''}`, EASY = ['Rahat bir kurtarış.', 'A comfortable save.'];
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
for (const l of LANG) console.log(`    ${l}: ${[...new Set(IDX[l].catch_save.map((c) => `${c.t} ${c.d}`))].join(' / ')}`);

/** free kicks in the real match, the computer takes them: metres to the goal, to the side */
function play(name: string, kicks: number, from: (i: number) => [number, number]) {
  const mute: string[] = [], wrong: string[] = [], heard: Record<string, number> = {}; let shots = 0, caught = 0, high = 0, asked = 0, told = 0, busy = 0, torn = 0;
  for (let i = 0; i < kicks; i++) {
    const team = (i % 2) as Side, S = new Sim({ half: 600, difficulty: 0.76, seed: 4100 + i, human: false }, [0.8, 0.8]), d = S.dir[team], [m, z] = from(i), none = newInput(); S.phase = 'play'; S.phaseT = 5; S.time = 100; S.events.length = 0; S.dead('freekick', team, (F.HX - m) * d, z, 'foul');    const ears = LANG.flatMap((l) => [0, 1, 2].map((v) => ({ l, spk: new Commentator(IDX[l], null, dice(i * 31 + v)), end: -9, at: Infinity, open: false }))); let t = 0, shot = false, over = Infinity;
    for (; t < 14 && t < over; t += DT) {
      S.step(DT, none); for (const e of S.events.splice(0) as Ev[]) {
        const news: News[] = eventCalls(e, S); if (e.e === 'kick') { if (shot) over = Math.min(over, t + 1.5); else if (S.ball.shot) { shot = true; shots++; } else over = 0; }
        if (e.e === 'save' && shot && over === Infinity) { over = t + 1.5; const n = news.find((x) => x.lines.includes('catch_save')); if (n) { caught++; if (e.kind === 'high') { high++; if (n.facts?.includes('easy')) wrong.push(`${4100 + i}: rahat değil`); } if (n.sequel) wrong.push(`${4100 + i}: ${e.kind}`); for (const q of ears) { q.at = t; q.open = q.end + BREATH < t + 0.8; } } }
        for (const q of ears) for (const n of news) q.spk.say(n);
      }
      for (const q of ears) { const x = q.spk.step(DT); if (!x) continue; const c = IDX[q.l][x.kind][x.i]; if (t < q.end + BREATH - 0.02) torn++; q.end = t + c.d; if (x.kind === 'catch_save' && t >= q.at) { told++; q.at = -1; heard[c.t] = (heard[c.t] ?? 0) + 1; } }
    }
    for (const q of ears) if (q.at === Infinity) continue; else { asked++; if (q.at >= 0) { if (q.open) mute.push(`${4100 + i} ${q.l}`); else busy++; } }
  }
  console.log(`    ${name}: ${kicks} vuruş, ${shots} şut, ${caught} sade tutuş (${high} yüksek), söz ${told}/${asked}, başka sözde ${busy}, ${Object.entries(heard).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  check(`${name}: haber doğru, abartısız`, !wrong.length, some(wrong)); check(`${name}: sözler üst üste binmiyor`, !torn, torn); check(`${name}: zıplayıp tuttuğuna rahat demiyor`, high === 0 || caught > high || !EASY.some((t) => heard[t]), high); return { caught, mute };
}
const near = play('tehlikeli serbest vuruş', 600, (i) => [17 + (i % 12), ((i % 9) - 4) * 2]);
check('tutulan her şuta, ağzı boşsa söz var', near.caught > 10 && !near.mute.length, some(near.mute));

// put up by hand: the one that was seen, and what has to stay as it was
{
  const news = (m: number, z: number, o: { indirect?: boolean; set?: boolean; kind?: 'high' | 'basket'; hot?: boolean; mid?: boolean } = {}) => ([0, 1] as const).map((team) => {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 9, human: false }, [0.8, 0.8]), d = S.dir[team], by = S.ps[team * 11 + 9], gk = S.gk(1 - team), x = (F.HX - m) * d; S.phase = 'setpiece'; S.time = 100; S.period = 1; S.events.length = 0;
    if (o.set !== false) { S.set = { kind: 'freekick', team, x, z, taker: by, ready: true, why: 'foul', indirect: !!o.indirect, t: 0, wall: { x: x + 9 * d, z, a: 0, n: 4 } }; eventCalls({ e: 'phase', p: 'setpiece' }, S); } S.phase = 'play'; S.set = null;
    Object.assign(S.ball, { x, z, owner: null, lastTeam: team, shot: { by, t: 0, on: true, fine: true, dist: m, pen: false } }); S.shotFrom = m; S.lastShot = { by, t: S.now }; eventCalls({ e: 'kick', kind: 'shot', p: by, power: 0.6, hot: false }, S);
    Object.assign(S.ball, { x: gk.x, z: gk.z, owner: gk, lastTeam: gk.team, shot: null }); return eventCalls({ e: 'save', gk, caught: true, hot: !!o.hot, by, kind: o.kind ?? 'high' }, S)[0];
  });
  const seen = news(21, 3); check('görülen an: 21 m, barajın üstünden, zıplayıp tuttu', seen.every((n) => n.lines[0] === 'catch_save' && !n.sequel && !n.facts?.includes('easy'))); check('kucağına gelen top rahat', news(21, 3, { kind: 'basket' }).every((n) => !n.sequel && n.facts?.includes('easy')));
  for (const [name, l] of Object.entries({ 'uzak serbest vuruş': news(38, 3), 'çizgiye yakın serbest vuruş': news(24, 20), 'endirekt vuruş': news(21, 3, { indirect: true }), 'oyun içinden uzak şut': news(26, 3, { set: false }) })) check(`${name}: atak başlamadıysa hâlâ susuyor`, l.every((n) => n.lines[0] === 'catch_save' && !!n.sequel && n.facts?.includes('easy')));
}
console.log(bad ? `${bad} HATA` : 'hepsi doğru'); if (bad) process.exitCode = 1;
