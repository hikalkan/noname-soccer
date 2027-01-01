/** pure numbers of running, shared by the simulation (when does a foot meet the ball) and the animation (where do the feet go) */
export const BIG = 1.1;                 // everybody is a touch larger than life so the action reads from the gantry
const table = (xs: number[], ys: number[]) => (x: number) => {
  if (x <= xs[0]) return ys[0]; const n = xs.length - 1; if (x >= xs[n]) return ys[n]; let i = 0; while (x > xs[i + 1]) i++;
  return ys[i] + ((ys[i + 1] - ys[i]) * (x - xs[i])) / (xs[i + 1] - xs[i]);
};
/** metres covered by one full cycle (left step + right step) at v m/s */
export const stride = table([0, 1, 1.5, 2.5, 3.5, 5, 6.5, 8, 9.5], [0.80, 1.12, 1.40, 1.86, 2.30, 2.86, 3.38, 3.86, 4.2]);
/** share of the cycle a foot stays on the ground */
export const duty = table([0, 1.5, 2.3, 3.2, 5, 6.5, 8.5], [0.68, 0.62, 0.52, 0.385, 0.29, 0.24, 0.195]);
/** height of the hip joints on the run (legs 0.93 long): mean, and what the bounce adds over the standing leg - a walker is highest there, a runner lowest */
export const hipMean = table([0, 1.5, 2.5, 3.5, 6, 8.5], [0.912, 0.902, 0.888, 0.876, 0.868, 0.866]);
export const hipWave = table([0, 1.5, 2.3, 3.4, 6, 8.5], [0, 0.017, 0, -0.030, -0.028, -0.023]);
