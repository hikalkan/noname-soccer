import { clamp } from '../core/math.ts';

// Geometry of the HUD without the page it is drawn on, so that tools/framing.mjs can check it. All in pixels, y downwards.

/** from the picture as three.js projects it (-1 .. 1) to the page; third: can it be seen. What is behind the lens comes out mirrored: turn it back and leave it outside */
export function onPage(v: { x: number; y: number; z: number }, W: number, H: number): [number, number, boolean] {
  let { x, y } = v; if (v.z > 1) { const k = -Math.max(1, 1.2 / Math.max(Math.abs(x), Math.abs(y), 1e-3)); x *= k; y *= k; } return [(x * 0.5 + 0.5) * W, (-y * 0.5 + 0.5) * H, v.z < 1 && Math.abs(x) < 1.05 && Math.abs(y) < 1.05];
}

export interface Pin { x: number; y: number; /** the way it points */ a: number }
/** a pointer to somebody outside the picture: where on the rim it sits, clear of score, radar and names. null while (x, y) is at least `inset` inside */
export function pin(x: number, y: number, W: number, H: number, inset = 0): Pin | null {
  if (x > inset && x < W - inset && y > inset && y < H - inset) return null; const m = H * 0.045, cx = clamp(x, m, W - m), cy = clamp(y, H * 0.2, H * 0.8); return { x: cx, y: cy, a: Math.atan2(y - cy, x - cx) };
}
/** two pointers on top of each other cannot be read: the later one steps aside, towards the middle of the rim */
export function apart(p: Pin, taken: Pin[], H: number) { const gap = H * 0.05, s = p.y > H / 2 ? -1 : 1; for (const q of taken) if (Math.abs(q.x - p.x) < gap && Math.abs(q.y - p.y) < gap) p.y = q.y + s * gap; return p; }

/** left, top, right, bottom */
export type Box = [number, number, number, number];
/** Which panels have something important under them. They give way at once and return when it has been clear for half a second: no blinking */
export class Dodge {
  on: boolean[] = []; private t: number[] = [];
  step(dt: number, panels: (Box | null)[], spots: Box[], pad: number) {
    panels.forEach((b, i) => { const hit = !!b && spots.some((s) => s[0] < b[2] + pad && s[2] > b[0] - pad && s[1] < b[3] + pad && s[3] > b[1] - pad); this.t[i] = hit ? 0.5 : Math.max(0, (this.t[i] ?? 0) - dt); this.on[i] = this.t[i] > 0; }); return this.on;
  }
}
