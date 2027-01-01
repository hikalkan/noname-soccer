// Drawings for the pages of the match analysis that are about the ball between the shots: how long it was where, and the passes. Metres on the map of analysis-draw.ts, nothing here knows about words, keys or matches.
import { F } from '../game/field.ts';
import { COLS, LONG, ROWS, WIDE } from '../game/territory.ts';
import { NIGHT, svg } from './analysis-draw.ts';

export interface Spot { x: number; z: number }
/** From the place in his own direction to the one on the map: the home side attacks to the right there, the other one to the left, as on the shot map */
export const place = (team: number, x: number, z: number): Spot => (team ? { x: -x, z: -z } : { x, z });
/** what got there and what did not. They are told apart by dashes and signs as well, never by colour alone */
export const GOOD = '#ffffff', LOST = '#ffab99';

// ------------------------------------------------------------------ heat
/** a point every so many metres, from line to line, and how far the time in one square reaches */
const STEP = 2, W = (2 * F.HX) / STEP + 1, H = (2 * F.HZ) / STEP + 1, SOFT = 3.6;
/** The steps of the colour as shares of the hottest place. Far more of the time goes into a few places than into all others (a keeper with the ball in his arms), so they lie closer together at the lower end */
const LEVELS = [0.07, 0.17, 0.32, 0.52, 0.76]; export const SHADE = 0.17;

/** seconds in every square, spread softly over the points of the drawing */
export function spread(time: ArrayLike<number>, team: number): Float64Array {
  const V = new Float64Array(W * H), R = Math.ceil((3 * SOFT) / STEP);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = time[r * COLS + c]; if (!v) continue; const p = place(team, (c + 0.5) * LONG - F.HX, (r + 0.5) * WIDE - F.HZ), x = (p.x + F.HX) / STEP, z = (p.z + F.HZ) / STEP;
    for (let j = Math.max(0, Math.ceil(z - R)); j <= Math.min(H - 1, z + R); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(W - 1, x + R); i++) V[j * W + i] += v * Math.exp((-((i - x) ** 2 + (j - z) ** 2) * STEP * STEP) / (2 * SOFT * SOFT));
  } return V;
}
/** The outline of everything above `level`, closed curves as one path. Around the points there is nothing, so whatever reaches a line of the pitch ends on it */
export function outline(V: Float64Array, level: number): string {
  const wide = W + 2, at = (i: number, j: number) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : V[j * W + i]), id = (i: number, j: number) => 2 * ((j + 1) * wide + i + 1);      // of the way to the next point on the right, + 1 = to the one below
  // In every square between four points a curve goes in on one side and out on another. What is one's way out is the next one's way in, so all pieces only have to be put one after the other
  const next = new Map<number, number>(); for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], side = [id(i, j), id(i + 1, j) + 1, id(i, j + 1), id(i, j) + 1], leaves = (k: number) => q[k] > level && q[(k + 1) % 4] <= level, enters = (k: number) => q[k] <= level && q[(k + 1) % 4] > level;
    for (let k = 0; k < 4; k++) if (leaves(k)) { let m = (k + 3) % 4; while (!enters(m)) m = (m + 3) % 4; next.set(side[k], side[m]); }
  }
  const inside = (v: number, most: number) => Math.max(-most, Math.min(most, v)).toFixed(1), point = (e: number) => {
    const n = e >> 1, i = (n % wide) - 1, j = Math.floor(n / wide) - 1, down = e & 1, a = at(i, j), u = (level - a) / (at(i + 1 - down, j + down) - a); return `${inside((i + (down ? 0 : u)) * STEP - F.HX, F.HX)} ${inside((j + (down ? u : 0)) * STEP - F.HZ, F.HZ)}`;
  };
  let d = ''; for (const first of next.keys()) { let e = first, L = ''; while (next.has(e)) { L += (L ? 'L' : 'M') + point(e); const to = next.get(e)!; next.delete(e); e = to; } d += L + 'Z'; } return d;
}
/** where the ball was kept, darker for longer */
export function heat(time: ArrayLike<number>, team: number, color: string): SVGElement {
  const V = spread(time, team), top = V.reduce((a, b) => Math.max(a, b), 0); return svg('g', { class: 'heat', fill: color, 'fill-opacity': SHADE }, ...(top > 0 ? LEVELS.map((l) => svg('path', { d: outline(V, top * l) })) : []));
}
/** the same steps as a small scale */
export const scale = (color: string) => svg('svg', { viewBox: `0 0 ${LEVELS.length * 1.6} 1`, class: 'scale', 'aria-hidden': 'true' }, ...LEVELS.map((_, i) => svg('rect', { x: i * 1.6, y: 0, width: 1.6, height: 1, fill: color, 'fill-opacity': 1 - (1 - SHADE) ** (i + 1) })));

// ------------------------------------------------------------------ passes
const f = (v: number) => v.toFixed(2);
/** A pass that got there. `bend` = metres it swings out to its own left: so the way from one man to another and the way back lie side by side. `gap` = how much is left free at both ends */
export function arrow(from: Spot, to: Spot, width: number, bend = 0, gap: readonly [number, number] = [0, 0]): SVGElement {
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, c = { x: (from.x + to.x) / 2 + (dz / l) * bend, z: (from.z + to.z) / 2 - (dx / l) * bend };
  const toward = (p: Spot, by: number) => { const k = Math.min(by, l * 0.35) / (Math.hypot(c.x - p.x, c.z - p.z) || 1); return { x: p.x + (c.x - p.x) * k, z: p.z + (c.z - p.z) * k }; }, long = Math.min(0.9 + width * 1.5, l * 0.6), half = 0.5 + width * 0.75, a = toward(from, gap[0]), b = toward(to, gap[1]), n = toward(to, gap[1] + long * 0.8);
  const L = Math.hypot(b.x - c.x, b.z - c.z) || 1, ux = (b.x - c.x) / L, uz = (b.z - c.z) / L, bx = b.x - ux * long, bz = b.z - uz * long, d = `M${f(a.x)} ${f(a.z)}Q${f(c.x)} ${f(c.z)} ${f(n.x)} ${f(n.z)}`;
  const head = { d: `M${f(b.x)} ${f(b.z)}L${f(bx - uz * half)} ${f(bz + ux * half)}L${f(bx + uz * half)} ${f(bz - ux * half)}Z` }; return svg('g', { class: 'pass' }, svg('path', { d, fill: 'none', stroke: NIGHT, 'stroke-width': f(width + 0.5) }), svg('path', { ...head, fill: NIGHT, stroke: NIGHT, 'stroke-width': 0.5 }), svg('path', { d, fill: 'none', stroke: GOOD, 'stroke-width': f(width) }), svg('path', { ...head, fill: GOOD }));
}
/** where it was lost: a cross = a rival has got it, a ring = nobody */
export function miss({ x, z }: Spot, cut: boolean, r = 0.85): SVGElement {
  const d = cut ? `M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}` : `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0`, line = (stroke: string, w: number) => svg('path', { d, fill: 'none', stroke, 'stroke-width': f(w) }); return svg('g', { class: 'miss', transform: `translate(${f(x)} ${f(z)})` }, line(NIGHT, r * 0.5 + 0.5), line(LOST, r * 0.5));
}
/** and the way it took until then */
export const stray = (from: Spot, to: Spot): SVGElement => { const d = `M${f(from.x)} ${f(from.z)}L${f(to.x)} ${f(to.z)}`; return svg('g', { class: 'stray' }, svg('path', { d, stroke: NIGHT, 'stroke-width': 0.7 }), svg('path', { d, stroke: LOST, 'stroke-width': 0.3, 'stroke-dasharray': '1 .8' })); };
/** words on the map */
export const word = (cls: string, x: number, z: number, text: string, anchor = 'middle') => { const e = svg('text', { class: cls, x: f(x), y: f(z), 'text-anchor': anchor }); e.textContent = text; return e; };
/** a small sign next to words */
export const sample = (what: SVGElement) => svg('svg', { viewBox: '-1.7 -1.7 3.4 3.4', class: 'icon', 'aria-hidden': 'true' }, what);
/** pushes apart what lies too close together to be read: a name is wider than it is high. `firm` = these stay where they are, and the others keep clear of them */
export function loosen(L: readonly Spot[], wide = 11, high = 5.4, firm: readonly Spot[] = []) {
  const all = [...firm, ...L]; for (let round = 0; round < 40; round++) {
    for (let i = 0; i < all.length; i++) for (let j = Math.max(i + 1, firm.length); j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x || 0.01, dz = b.z - a.z || 0.01, ox = wide - Math.abs(dx), oz = high - Math.abs(dz); if (ox <= 0 || oz <= 0) continue; const x = ox / wide < oz / high ? (Math.sign(dx) * ox) / 4 : 0, z = x ? 0 : (Math.sign(dz) * oz) / 4; b.x += x; b.z += z; if (i >= firm.length) { a.x -= x; a.z -= z; }
    }
    for (const p of L) { p.x = Math.max(4 - F.HX, Math.min(F.HX - 4, p.x)); p.z = Math.max(3 - F.HZ, Math.min(F.HZ - 4.4, p.z)); }
  }
}
