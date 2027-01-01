/** the road to the cup: four rounds, three continues, saved between visits */
export interface CupState { r: number; lives: number; pts: number }
export interface Round { v: number; d: number; sky: 0 | 1 | 2 }
/** v = index into TEAMS, d = added to the chosen difficulty, sky = 0 clear, 1 rain, 2 snow. What the rounds are called is in ui/words.ts */
export const CUP: Round[] = [
  { v: 4, d: -0.14, sky: 0 },
  { v: 1, d: -0.05, sky: 1 },
  { v: 2, d: 0.03, sky: 2 },
  { v: 3, d: 0.1, sky: 0 },
];
export const newCup = (): CupState => ({ r: 0, lives: 3, pts: 0 });
export function readCup(s: string | null): CupState {
  try { const c = JSON.parse(s ?? '') as CupState; if (c.r >= 0 && c.r < CUP.length && c.lives > 0 && c.lives <= 3 && c.pts >= 0) return { r: c.r | 0, lives: c.lives | 0, pts: c.pts | 0 }; } catch { /* first visit */ }
  return newCup();
}

/** arcade score of one match */
export const PTS = { goal: 1000, far: 300, hot: 300, bicycle: 800, volley: 400, chip: 500, header: 200, beat: 150, perfect: 100, pass: 25, save: 120, steal: 40, win: 1500, clean: 1000 };
export const grade = (p: number) => (p >= 9000 ? 'S' : p >= 6500 ? 'A' : p >= 4200 ? 'B' : p >= 2200 ? 'C' : 'D');
