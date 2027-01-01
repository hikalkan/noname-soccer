// Real matches for tests that need something to have happened in one: a shot, a goal, a trick. Every change of the football moves such things into other matches, so none of them may be taken for granted.
// The first seed is the match the test has always played, and it is checked whatever it has in it. The others only follow while something is still missing: always the same ones in the same order, each of them checked like the first.

/** so many more at the most. What is missing after them is missing, and the test fails */
export const MORE = 24;
/** a thousand apart: what the tests make of the remainder of a seed, the level and the style of the rival, stays that of the first match */
export const seeds = (first: number): number[] => Array.from({ length: MORE + 1 }, (_, i) => first + i * 1000);
