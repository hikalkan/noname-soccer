// The ball back to the man who has played it and runs on, by the rule as it was before the boot looked for a better way to him and the arrow on the grass in front of him was his (WALL in src/game/passing.ts).
// For the tests that play the game of then and the game of now side by side: tools/returnball.ts and tools/onetwo.ts. It only turns the numbers of the copy it is given, in the worker that plays 'önce'. Nothing in the game knows about it.
type Wall = (typeof import('../src/game/passing.ts'))['WALL'];
/** is the change in this copy at all? Without it there is nothing to undo, and both columns would be the same game */
export const changed = (WALL: Wall) => 'SURE' in WALL && 'ALONE' in WALL;
/** this copy plays as it did before: no better way is looked for, the grass in front of him costs the same whoever is there, KEY is all of a key's share, however far away somebody is he counts, and a tap holds no ring */
export const undo = (WALL: Wall) => { if (changed(WALL)) Object.assign(WALL, { SURE: -Infinity, ALONE: WALL.LATER, EDGE: 0, FARTHER: Infinity, TAP: -1 }); };
