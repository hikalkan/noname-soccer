import type { Kit } from './kit.ts';
import { light } from './wardrobe.ts';

/**
 * The shirt of the referees. Nobody takes him for a player in it: plain cloth, a short dark V with a zip, two breast pockets, a small badge, and no number on his back (numberTexture in kit.ts).
 * A shirt is painted twice, as one sees it from in front and from behind, and the two pictures meet where the cloth turns away: on top of the shoulder, through the armpit and down the flank. What lies there has to be the same in both of them,
 * or it ends in a hard edge. Under an arm that goes up this edge is drawn out into a tongue: the claws of a keeper's shirt did that here. So V, pockets and badge keep to the middle of his breast, and all the rest is symmetrical and the same on
 * his back. Only the line under the yoke lies a little higher in front, as the seam in cloth.ts does; it ends at the armhole, far above the armpit. tools/refkit.ts follows the edge on the real mesh.
 * Everything is a filled shape and nothing a stroke, so the tools without a real canvas see all of it.
 */
type P = readonly [number, number];
/** a filled shape on one side of the shirt: x, y, x, y... in metres of the resting body, x to his left */
export type Poly = (pts: number[], fill: string) => void;

/** The breast pocket on his left, m: from the middle of his body outwards and up. The hand that draws the card reaches right into it ('ref_card' in clips.ts). On his right there is a second one */
export const POCKET = { IN: 0.056, OUT: 0.144, LOW: 1.232, TOP: 1.342 };
/** the badge on that pocket: its middle and its radius, m */
export const SIGN = { X: 0.1, Y: 1.281, R: 0.018 };
/** the V: its point, its upper end hidden under the ribbed collar, and half its width per metre of height */
const VEE = { TIP: 1.408, TOP: 1.55, WIDE: 0.39 };
/** the yoke from collar to armhole follows the seam that tailor() in cloth.ts sews over the shoulders. RISE and SPAN: where the armhole ends on top of the shoulder */
const YOKE = { FRONT: [[0.05, 1.46], [0.1, 1.4447], [0.158, 1.4268]], BACK: [[0.05, 1.447], [0.1, 1.4345], [0.159, 1.4198]], SPAN: 0.1433, RISE: 1.56 } as const;
const INK = '#0d1016', WHITE = '#f4f6f8', GOLD = '#ffc53d', STEEL = '#aab2bb';

export function refereeShirt(poly: Poly, k: Kit, back: boolean) {
  const bright = light(k.shirt);
  /** the cloth's own colour, a little deeper on a bright shirt and a little lighter on a dark one */
  const tone = (a: number) => (bright ? `rgba(13,16,22,${a.toFixed(3)})` : `rgba(255,255,255,${(a * 0.8).toFixed(3)})`);
  const box = (x0: number, y0: number, x1: number, y1: number, fill: string) => poly([x0, y0, x1, y0, x1, y1, x0, y1], fill);
  const line = ([x0, y0]: P, [x1, y1]: P, wide: number, fill: string) => {
    const half = wide / 2 / Math.hypot(x1 - x0, y1 - y0), a = (y0 - y1) * half, b = (x1 - x0) * half;
    poly([x0 + a, y0 + b, x1 + a, y1 + b, x1 - a, y1 - b, x0 - a, y0 - b], fill);
  };
  /** a row of stitches along a path, each of them 3.4 mm long */
  const sewn = (path: readonly P[], fill: string) => {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1], [c, d] = path[i], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 0.0056)), at = (t: number): P => [a + ((c - a) * t) / n, b + ((d - b) * t) / n];
      for (let j = 0; j < n; j++) line(at(j + 0.2), at(j + 0.8), 0.0013, fill);
    }
  };

  // ---- both sides alike: wide chevrons in the cloth, clearest at the hem and gone on the breast
  for (let y = 0.68; y < 1.32; y += 0.026) poly([-0.45, y + 0.18, 0, y, 0.45, y + 0.18, 0.45, y + 0.188, 0, y + 0.008, -0.45, y + 0.188], tone((0.08 * (1.32 - y)) / 0.64));
  // the yoke, and under it a fine line that runs out towards the armhole
  const half: readonly P[] = back ? YOKE.BACK : YOKE.FRONT, seam: P[] = [...[...half].reverse().map(([x, y]): P => [-x, y]), ...half];
  poly([...seam.flat(), YOKE.SPAN, YOKE.RISE, -YOKE.SPAN, YOKE.RISE], tone(0.09));
  poly([...seam.flatMap(([x, y]) => [x, y - 0.0008]), ...[...seam].reverse().flatMap(([x, y]) => [x, y - 0.0056 + 0.022 * Math.abs(x)])], k.accent);
  if (back) return;

  // ---- the V: edge, cloth, two ribs along the edge and a row of stitches around it
  const { TIP, TOP, WIDE } = VEE, out = (up: number) => (TOP - TIP - up) * WIDE;
  const vee = (up: number, fill: string) => poly([-out(up), TOP, 0, TIP + up, out(up), TOP], fill), rib = (from: number, to: number, fill: string) => poly([-out(from), TOP, 0, TIP + from, out(from), TOP, out(to), TOP, 0, TIP + to, -out(to), TOP], fill);
  sewn([[-out(-0.009), TOP], [0, TIP - 0.009], [out(-0.009), TOP]], tone(0.42));
  vee(0, k.accent); vee(0.008, k.shirt2); rib(0.016, 0.02, 'rgba(255,255,255,0.12)'); rib(0.027, 0.031, 'rgba(255,255,255,0.08)');
  // its zip: tape, teeth that reach past each other, the stop below and the puller
  const foot = TIP + 0.02; box(-0.0035, foot, 0.0035, TOP, 'rgba(255,255,255,0.07)');
  for (let i = 1; foot + i * 0.0034 < 1.5; i++) { const y = foot + i * 0.0034, x = i % 2 ? 0.0005 : -0.0005; box(x - 0.0018, y, x + 0.0018, y + 0.0018, STEEL); }
  box(-0.003, foot, 0.003, foot + 0.0026, STEEL); box(-0.0032, 1.476, 0.0032, 1.484, WHITE);
  poly([-0.0018, 1.477, -0.0028, 1.464, 0, 1.461, 0.0028, 1.464, 0.0018, 1.477], bright ? k.shirt : k.accent);

  // ---- the pockets: a second layer of cloth with its seam and stitches, and along the opening a welt in the colour of collar and cuffs
  const { IN, OUT, LOW } = POCKET, LIP = 0.009, CUT = 0.014;
  for (const s of [1, -1]) {
    const rim = (d: number): P[] => [[IN + d, POCKET.TOP], [IN + d, LOW + CUT], [IN + CUT, LOW + d], [OUT - CUT, LOW + d], [OUT - d, LOW + CUT], [OUT - d, POCKET.TOP]].map(([x, y]): P => [s * x, y]), edge = rim(0);
    poly(edge.flatMap(([x, y]) => [x, y]), tone(0.05)); for (let i = 1; i < edge.length; i++) line(edge[i - 1], edge[i], 0.0016, tone(0.34)); sewn(rim(0.0045), tone(0.42));
    box(s * IN, POCKET.TOP - LIP - 0.003, s * OUT, POCKET.TOP - LIP, tone(0.16)); box(s * (IN - 0.001), POCKET.TOP - LIP, s * (OUT + 0.001), POCKET.TOP, k.accent);
    sewn([[s * (IN + 0.003), POCKET.TOP - LIP / 2], [s * (OUT - 0.003), POCKET.TOP - LIP / 2]], k.shirt);
  }

  // ---- the badge: a dark half, a white half, and the spot in the middle that belongs to neither. Embroidered: threads across the halves, a corded ring, an overlocked rim
  const { X, Y, R } = SIGN, on = (r: number, a: number): P => [X + r * Math.cos(a), Y + r * Math.sin(a)];
  const disc = (r: number, fill: string, from = 0, to = Math.PI * 2) => poly(Array.from({ length: 41 }, (_, i) => on(r, from + ((to - from) * i) / 40)).flat(), fill);
  const cord = (n: number, r0: number, r1: number, fill: string) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; line(on(r0, a), on(r1, a), 0.0009, fill); } };
  disc(R, INK); cord(32, R - 0.0022, R - 0.0002, 'rgba(255,255,255,0.3)'); disc(R - 0.0026, GOLD); cord(28, R - 0.0046, R - 0.0028, 'rgba(90,50,0,0.4)'); disc(R - 0.0048, INK);
  const field = 0.0115; disc(field, WHITE, Math.PI / 2, Math.PI * 1.5);
  for (let i = -4; i <= 4; i++) { const y = i * 0.0024, x = Math.sqrt(field * field - y * y) - 0.0005; line([X - x, Y + y], [X - 0.0008, Y + y], 0.0009, 'rgba(13,16,22,0.22)'); line([X + 0.0008, Y + y], [X + x, Y + y], 0.0009, 'rgba(255,255,255,0.2)'); }
  disc(0.0046, INK); disc(0.0034, GOLD);
}
