// node tools/lockplays.ts   Do the scenes of lockcheck.ts show what they are there for, also with other dice, other places, other timing and other last digits? Are they the same on another engine? And nothing of it when nobody presses the button?
import { Rng } from '../src/core/math.ts';
import type { Sim } from '../src/game/sim.ts';
import { act, compare, LOOSE, SCENES, swapped, type Cue, type Episode, type Scene, type Tap } from './lockcheck.ts';

/** seeds for every change, each with either side on the attack */
const N = 60;
const TRIES = Array.from({ length: N }, (_, n) => ([0, 1] as const).map((t) => ({ n, t }))).flat();
let bad = 0; const say = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}  (${info})`); };

/** the match as somebody might change it one day, for try number n: the scene, and hands on it before or after a step */
interface Change { name: string; scene?(s: Scene, R: Rng): Scene; tap?(R: Rng): Tap }
const first = (f: (S: Sim) => void): Tap => ({ before: (S, n) => { if (n === 1) f(S); } });
const CHANGES: readonly Change[] = [
  { name: 'başka zar, kulüp, diziliş ve zemin' },
  { name: 'herkes 25 cm başka yerde', tap: (R) => first((S) => { for (const p of S.ps) { p.x += R.range(-0.25, 0.25); p.z += R.range(-0.25, 0.25); } }) },
  { name: 'bacaklar yüzde 6 yavaş ya da hızlı', tap: (R) => first((S) => { for (const p of S.ps) p.speed *= R.range(0.94, 1.06); }) },
  { name: 'tuşlar 3 adım erken ya da geç', scene: (s, R) => { const by = () => R.int(-3, 3), move = (cues: readonly Cue[]) => cues.map(([key, down, up]): Cue => { const n = by(); return [key, Math.max(1, down + n), Math.max(2, up + n)]; }); return { ...s, keys: [move(s.keys[0]), move(s.keys[1])] }; } },
  { name: 'topu başka tutan hava', tap: (R) => { const k = 1 + R.range(-0.12, 0.12) / 60; return { after: ({ ball: b }) => { if (!b.owner) { b.vx *= k; b.vz *= k; } } }; } },
  // no engine can do this to a match any more, but whoever changes a number in simmath.ts does
  { name: 'her adımda yer, hız ve yön on basamak sonra başka', tap: (R) => { const k = () => 1 + R.range(-1e-10, 1e-10); return { after: ({ ps, ball }) => { for (const b of [...ps, ball]) { b.x *= k(); b.z *= k(); b.vx *= k(); b.vz *= k(); } for (const p of ps) p.face *= k(); ball.vy *= k(); } }; } },
];

/** an engine whose Math is a ten thousand millionth off, now this way and now that way */
function rough<T>(f: () => T): T { let n = 0; return swapped(LOOSE, (real) => (...a) => real(...a) * (1 + ((n = (n * 5 + 3) % 64) - 32) * 3e-12), f); }

for (const scene of SCENES) {
  console.log(`\n${scene.name}: ${scene.shows.join(', ')}`);
  const plain: Episode[] = [], signs = new Set<string>(); for (const [i, c] of CHANGES.entries()) {
    const miss: string[] = []; let other = 0; for (const { n, t } of TRIES) {
      const R = new Rng(1000 * i + n * 2 + t), r = act(c.scene?.(scene, R) ?? scene, t, n, c.tap?.(R)), none = scene.shows.filter((k) => !r.seen[k]); if (none.length || r.nan || r.asked) miss.push(`P${t + 1} tohum ${n}: ${none.join(' ')}${r.nan ? ' NaN' : ''}${r.asked ? ` ${r.asked} soru` : ''} [${Object.keys(r.seen).join(' ')}]`);
      if (!signs.has(r.sign)) other++; if (!i) { signs.add(r.sign); plain.push(r); }
    }
    say(c.name, !miss.length && other > N, `${TRIES.length - miss.length}/${TRIES.length}, ${other} başka akış${miss.length ? '; ' + miss.slice(0, 4).join('; ') : ''}`);      // a change that changes nothing would prove nothing
  }
  const off = TRIES.flatMap(({ n, t }, i) => { const r = rough(() => act(scene, t, n)), v = compare(plain[i], r), deaf = LOOSE.filter((k) => k in r.math && !v.math.includes(k)); return v.same && !v.own.length && !r.asked && !deaf.length ? [] : [`P${t + 1} tohum ${n}: adım ${v.tick}, simmath ${v.own.join(' ') || 'aynı'}, ${r.asked} soru${deaf.length ? `, Math değişmedi: ${deaf.join(' ')}` : ''}`]; });
  say('Math on basamak sonra başka olan bir motorda bit bit aynı', !off.length, `${TRIES.length - off.length}/${TRIES.length}${off.length ? '; ' + off.slice(0, 4).join('; ') : ''}`);
  const still = ([0, 1] as const).map((t) => act({ ...scene, keys: [[], []] }, t, t)), last = scene.shows.filter((k) => still.some((r) => r.seen[k])); say('kimse tuşa basmazsa olmaz', !last.length, last.join(' ') || 'hiçbiri');
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
