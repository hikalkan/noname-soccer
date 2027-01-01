// Attack and defence on keys of their own: what a man can do with the ball, without it and always, and one key for each of it. binds.ts keeps such a layout for whoever wants it instead of the one in which a key carries both meanings.
//
// A key may do one thing with the ball and another one without it, never two at the same time. So whoever takes a key gives his old one for it, but only to the one he gets in the way of.
import type { Act } from './input.ts';

/** `trick` and `switch` are the two halves of the button `change`, see Seat.meant */
export const PARTS = ['pass', 'through', 'shoot', 'lob', 'trick', 'dummy', 'tackle', 'slide', 'switch', 'sprint'] as const;
export type Part = (typeof PARTS)[number];
/** The key of every part. '' = none of its own: only the through ball of a pad may do without, there it is a long pass */
export type Split = Readonly<Record<Part, string>>;
export type When = 'ball' | 'guard' | 'always';
export const WHEN: Readonly<Record<Part, When>> = { pass: 'ball', through: 'ball', shoot: 'ball', lob: 'ball', trick: 'ball', dummy: 'ball', tackle: 'guard', slide: 'guard', switch: 'guard', sprint: 'always' };

/** the pad of the football games of old: A pass, B shot and press, X cross and slide, Y through ball, RB trick, LB another man, RT sprint */
export const CLASSIC: Split = { pass: '0', through: '3', shoot: '1', lob: '2', trick: '5', dummy: '11', tackle: '1', slide: '2', switch: '4', sprint: '7' };

export const equal = (a: Split, b: Split) => PARTS.every((p) => a[p] === b[p]);
/** can the two not be on one key? */
const clash = (a: Part, b: Part) => a !== b && (WHEN[a] === WHEN[b] || WHEN[a] === 'always' || WHEN[b] === 'always');
/** who would be in the way of this part on this key */
export const rivals = (S: Split, key: string, part: Part) => PARTS.filter((p) => S[p] === key && clash(p, part));
/** the first of these keys on which this part is in nobody's way */
const room = (S: Split, part: Part, keys: readonly string[]) => keys.find((k) => k && !rivals(S, k, part).length)!;

/** This part goes to this key. `free` = keys for somebody who has to leave and cannot have the old one, because there was none */
export function place(S: Split, part: Part, key: string, free: readonly string[]): Split {
  const N: Record<Part, string> = { ...S }, old = S[part], away = rivals(S, key, part);
  if (old && away.length && [part, ...away].some((p) => WHEN[p] === 'always')) { for (const p of PARTS) if (S[p] === key) N[p] = old; else if (S[p] === old) N[p] = key; }      // the sprint shares with nobody: the two keys change places with all that is on them
  N[part] = key; for (const p of away) if (N[p] === key) N[p] = old || room(N, p, free); return N;
}

/** A layout out of whatever was stored: what makes sense is kept, the rest gets its first key or a free one */
export function mend(stored: Readonly<Record<string, unknown>>, home: Split, free: readonly string[], may: (key: string) => boolean): Split {
  const N = Object.fromEntries(PARTS.map((p) => [p, ''])) as Record<Part, string>;
  for (const p of PARTS) { const v = Object.hasOwn(stored, p) ? stored[p] : '', key = typeof v === 'string' || typeof v === 'number' ? String(v) : ''; if (key && may(key) && !rivals(N, key, p).length) N[p] = key; }
  for (const p of PARTS) if (!N[p] && home[p]) N[p] = room(N, p, [home[p], ...free]); return N;
}

/** which spare keys work for this part: those nobody has chosen for anything. A key that has been given a meaning does that and nothing besides */
export const spareKeys = (S: Split, part: Part, spares: readonly (readonly [string, Part])[]) => spares.filter(([k, p]) => p === part && !PARTS.some((q) => S[q] === k)).map(([k]) => k);
/** what every key means to the controls */
export function meanings(S: Split, spares: readonly (readonly [string, Part])[]): Record<string, readonly Act[]> {
  const M: Record<string, Act[]> = {}; for (const p of PARTS) for (const k of [S[p], ...spareKeys(S, p, spares)]) if (k) (M[k] ??= []).push(p);
  for (const L of Object.values(M)) if (L.includes('trick') && L.includes('switch')) L.splice(0, 2, 'change');      // both halves on one key: that is the button as it always was, and nothing else can be on it
  return M;
}
