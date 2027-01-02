// Independent dimensions for the goal tests. Do not read the game's collision
// limits here. A ball beyond the resting back needs to have carried it there.
interface Point { x: number; y: number; z: number; netStroke?: number }
export const BACK = 2.3 - 0.125, POCKET = 1.335;
const depth = (b: Point) => Math.abs(b.x) - 50;
export function roof(b: Point) {
  const t = Math.min(1, Math.max(0, depth(b) / 2.3));
  return 2.62 - 0.01 * t - 0.045 * Math.max(0, 1 - (b.z / 4) ** 2) * t * (2 - t);
}
export const beyond = (b: Point) => Math.max(Math.abs(b.z) - 4, b.y - 2.62, depth(b) - (b.netStroke ? BACK + Math.min(POCKET, b.netStroke) : 2.3));
export const within = (b: Point) => depth(b) > 0 && beyond(b) <= 1e-9;
export const pushed = (b: Point) => depth(b) - BACK;
export const aside = (b: Point) => Math.abs(b.z) - 4 + 0.125;
export const above = (b: Point) => b.y - roof(b) + 0.125;
export const held = (b: Point, room = 1e-6) =>
  within(b) && depth(b) > 0.2 - room && Math.max(pushed(b), aside(b), above(b)) > -room;
