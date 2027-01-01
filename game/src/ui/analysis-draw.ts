// The drawings of the match analysis: the pitch with its real lines in metres, a sign for every way a shot can end, the pressure of both sides over the minutes, and team colours that can be read on night blue.
// Nothing here knows about keys, words or the state of the screen (analysis.ts).
import { F } from '../game/field.ts';
import { wave, type End, type Moment, type Spell } from '../game/ledger.ts';
import type { Kit } from '../player/kit.ts';

const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag: string, at: Record<string, string | number> = {}, ...kids: Node[]): SVGElement => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); e.append(...kids); return e; };

// ------------------------------------------------------------------ colours
/** the pitch at night, everything is drawn on it */ export const NIGHT = '#0c1730';
/** kept for what is selected */ export const GOLD = '#ffc531';
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = (c: readonly number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const light = (c: string) => { const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** as WCAG counts it, 1..21 */
export const contrast = (a: string, b: string) => { const x = light(a) + 0.05, y = light(b) + 0.05; return Math.max(x, y) / Math.min(x, y); };
const far = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
/** a colour closer to white, no further than it has to be */
const lift = (c: string, ok: (x: string) => boolean) => { let x = c; for (let k = 0.06; !ok(x) && k < 1; k += 0.06) x = hex(rgb(c).map((v) => v + (255 - v) * k)); return x; };
/** One colour for each club: its shirt if that can be seen at night and told from the other one and from what is selected, else the next colour of its kit, else a lighter shirt */
export function tints(home: Kit, away: Kit): [string, string] {
  const seen = (c: string) => contrast(c, NIGHT) >= 3.4, pick = (k: Kit, not: string[]) => { const apart = (c: string) => not.every((n) => far(c, n) > 95); return [k.shirt, k.accent, k.shirt2].filter((c) => contrast(c, NIGHT) > 2.2).map((c) => lift(c, seen)).find(apart) ?? lift(k.shirt, (c) => seen(c) && apart(c)); };
  const h = pick(home, [GOLD]); return [h, pick(away, [GOLD, h])];
}

// ------------------------------------------------------------------ the pitch
/** what the map shows, metres: the pitch, the goals behind it, a line above it for who attacks where */
export const VIEW = { x: -F.HX - 3.2, y: -F.HZ - 5.4, w: 2 * F.HX + 6.4, h: 2 * F.HZ + 6.8 };
/** the lines of the game's own pitch as one path */
const LINES = (() => {
  const { HX, HZ, GW, GD, BOXX, BOXZ, SIXX, SIXZ, SPOT, CIRC: C } = F, D = Math.sqrt(C * C - (BOXX - SPOT) ** 2);
  const half = (s: 1 | -1) => {
    const box = (d: number, z: number) => `M${s * HX} ${-z}H${s * (HX - d)}V${z}H${s * HX}`, corner = (t: 1 | -1) => `M${s * HX} ${t * (HZ - 1)}A1 1 0 0 ${s === t ? 0 : 1} ${s * (HX - 1)} ${t * HZ}`;
    return box(BOXX, BOXZ) + box(SIXX, SIXZ) + box(-GD, GW) + `M${s * (HX - BOXX)} ${-D}A${C} ${C} 0 0 ${s > 0 ? 0 : 1} ${s * (HX - BOXX)} ${D}` + corner(1) + corner(-1);
  };
  return `M${-HX} ${-HZ}H${HX}V${HZ}H${-HX}ZM0 ${-HZ}V${HZ}M${-C} 0A${C} ${C} 0 1 1 ${C} 0A${C} ${C} 0 1 1 ${-C} 0` + half(1) + half(-1);
})();
/** Both ends, the home side always attacks to the right. `L` = what lies on the grass, last one on top */
export function pitch(names: [string, string], colors: [string, string], ...L: Node[]): SVGElement {
  const { HX, HZ, SPOT } = F, bands = Array.from({ length: 5 }, (_, i) => `M${-HX + i * 20} ${-HZ}h10v${2 * HZ}h-10z`).join(''), y = -HZ - 2.1;
  const attack = (t: 0 | 1) => { const s = t ? -1 : 1, x = s * HX, text = svg('text', { x: x - s * 5.6, y: y + 0.95, 'text-anchor': t ? 'start' : 'end' }); text.textContent = names[t]; return svg('g', { class: 'way', fill: colors[t] }, text, svg('path', { d: `M${x} ${y}l${-s * 2.2} -1.5v1h${-s * 2}v1h${s * 2}v1z` })); };
  return svg('svg', { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`, class: 'pitch' }, svg('rect', { x: -HX, y: -HZ, width: 2 * HX, height: 2 * HZ, fill: NIGHT }), svg('path', { d: bands, class: 'mown' }), svg('path', { d: LINES, class: 'lines' }), ...[0, HX - SPOT, SPOT - HX].map((cx) => svg('circle', { cx, cy: 0, r: 0.32, class: 'dot' })), attack(0), attack(1), ...L);
}
/** How many times larger the letters are on a map that is only `wide` pixels wide: in a window of 640 x 360 a metre has three pixels, and nobody could read the names. Whoever keeps names apart has to know it as well */
export const lettering = (wide: number) => Math.max(1, Math.min(1.35, 450 / wide));
/** from a place on the page to one on the map, metres. `r` = where the drawing is */
export function onPitch(r: { left: number; top: number; width: number; height: number }, x: number, y: number) { const k = Math.min(r.width / VIEW.w, r.height / VIEW.h) || 1; return { x: (x - r.left - r.width / 2) / k + VIEW.x + VIEW.w / 2, z: (y - r.top - r.height / 2) / k + VIEW.y + VIEW.h / 2 }; }

// ------------------------------------------------------------------ signs
/** Told apart by shape first, so that they work without colours as well */
export type Sign = 'goal' | 'save' | 'post' | 'block' | 'off' | 'own'; export const SIGNS: readonly Sign[] = ['goal', 'save', 'post', 'block', 'off'];
/** what came to nothing or did not count looks like what went past */
export const sign = (e: End): Sign => (e === 'lost' || e === 'void' ? 'off' : e);
const PENTAGON = 'M' + Array.from({ length: 5 }, (_, i) => `${Math.sin(i * 1.2566).toFixed(3)} ${(-Math.cos(i * 1.2566)).toFixed(3)}`).join('L') + 'Z';
/** around 0, 0 with radius r. A goal is a ball in a ring, a save a full disc, everything else is open: post = diamond, block = square, past it = ring */
export function mark(s: Sign, r: number, color: string): SVGElement {
  const open = { fill: NIGHT, 'fill-opacity': 0.55, stroke: color, 'stroke-width': r * 0.34 }, g = svg('g', { class: 'mark' }), q = r * 0.8;
  if (s === 'goal' || s === 'own') g.append(svg('circle', { r: r * 1.36, fill: NIGHT }), svg('circle', { r, fill: s === 'own' ? NIGHT : '#ffffff', stroke: color, 'stroke-width': r * 0.42, ...(s === 'own' ? { 'stroke-dasharray': `${r * 0.6} ${r * 0.35}` } : {}) }), svg('path', { d: PENTAGON, transform: `scale(${r * 0.42})`, fill: s === 'own' ? '#ffffff' : NIGHT }));
  else if (s === 'save') g.append(svg('circle', { r, fill: color, stroke: NIGHT, 'stroke-width': r * 0.2 }));
  else if (s === 'post') g.append(svg('path', { d: `M0 ${-r * 1.15}L${r * 1.15} 0L0 ${r * 1.15}L${-r * 1.15} 0Z`, ...open }));
  else if (s === 'block') g.append(svg('rect', { x: -q, y: -q, width: 2 * q, height: 2 * q, ...open }));
  else g.append(svg('circle', { r: r * 0.86, ...open })); return g;
}
/** the same sign next to words */
export const icon = (s: Sign, color: string) => svg('svg', { viewBox: '-1.5 -1.5 3 3', class: 'icon', 'aria-hidden': 'true' }, mark(s, 1, color));
/** how large a shot is on the map: the area grows with its worth */
export const size = (xg: number) => 0.95 + 1.5 * Math.sqrt(xg);

// ------------------------------------------------------------------ pressure
/** the least height of the scale: a match in which nobody gets anywhere looks like one */
const QUIET = 0.3;
export interface Course { plot: SVGElement; /** where a moment is, 0..1 from the left */ at: (m: Moment) => number; /** the periods that were played, from where to where */ parts: { period: number; from: number; to: number }[] }
/** The match from left to right, only what has been played: the home side above the line, the other one below it, the white line is the difference. Both on the same scale */
export function course(spells: readonly Spell[], colors: [string, string]): Course {
  const total = spells.reduce((s, w) => s + w.m, 0) || 1, parts: Course['parts'] = []; let x = 0; for (const w of spells) { parts.push({ period: w.period, from: x / total, to: (x + w.m) / total }); x += w.m; }
  const L = spells.map(wave), top = Math.max(QUIET, ...L.flat().flatMap(([, a, b]) => [a, b])), y = (v: number) => ((-46 * v) / top).toFixed(2), plot = svg('svg', { viewBox: `0 -50 ${total.toFixed(3)} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  L.forEach((W, i) => {
    const x0 = parts[i].from * total, X = (m: number) => (x0 + m).toFixed(3), area = (f: (p: (typeof W)[number]) => number) => `M${X(0)} 0L${W.map((p) => `${X(p[0])} ${y(f(p))}`).join('L')}L${X(W.at(-1)![0])} 0Z`;
    const gap = `M${W.map((p) => `${X(p[0])} ${y(p[1] - p[2])}`).join('L')}`; plot.append(svg('path', { d: area((p) => p[1]), fill: colors[0], class: 'area' }), svg('path', { d: area((p) => -p[2]), fill: colors[1], class: 'area' }), svg('path', { d: gap, class: 'gap under' }) /* a dark edge: some clubs play in white */, svg('path', { d: gap, class: 'gap' }));
  });
  plot.append(svg('path', { d: `M0 0H${total.toFixed(3)}`, class: 'zero' })); return { plot, parts, at: ({ period, m }) => { const p = parts.find((q) => q.period === period); return p ? Math.min(p.to, p.from + m / total) : 0; } };
}
