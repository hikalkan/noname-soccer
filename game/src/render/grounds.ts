/** the two grounds there are: 0 = the big round bowl (art/build_stadium.py), 1 = the compact one with four steep stands and houses in its corners (art/build_compact.py) */
export type Ground = 0 | 1;
/** Clubs that play at home in the compact ground, all others do in the bowl. By name, the one thing of a club that never changes (kit.ts). How the lawn is mown has nothing to do with it (SQUARES in pitch.ts): there is a club for each of the four combinations */
const COMPACT: ReadonlySet<string> = new Set(['TORMENTA', 'FALKEN', 'MOLEN', 'MILLBEE']);
export const groundOf = (club: string): Ground => (COMPACT.has(club) ? 1 : 0);
