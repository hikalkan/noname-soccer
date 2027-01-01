import { clamp } from '../core/math.ts';
import type { Pl, Post, Role } from './types.ts';

/** how the ten men in front of the keeper line up */
export type Formation = '4-4-2' | '4-3-3' | '3-5-2';

const ROLE: Record<Post, Role> = { gk: 'GK', cb: 'DF', fb: 'DF', wb: 'MF', wm: 'MF', cm: 'MF', dm: 'MF', wf: 'FW', st: 'FW' };
/**
 * Post, x along the attack and z across, both -1..1. The number in the row is the man's `idx`: his shirt, his name and his face go by it, so it stays the same from one formation to the next.
 * Whatever a man has to do because of his place asks for `post` or `role`, never for the number. 9 is a striker everywhere: he takes the kick-off.
 */
const SPOTS: Record<Formation, readonly (readonly [Post, number, number])[]> = {
  '4-4-2': [
    ['gk', -0.97, 0], ['fb', -0.66, -0.62], ['cb', -0.72, -0.21], ['cb', -0.72, 0.21], ['fb', -0.66, 0.62],
    ['wm', -0.18, -0.70], ['cm', -0.30, -0.20], ['cm', -0.26, 0.24], ['wm', -0.18, 0.70], ['st', 0.24, -0.22], ['st', 0.30, 0.26],
  ],
  // one man in front of the back four, two beside him, wingers as high and as wide as they get
  '4-3-3': [
    ['gk', -0.97, 0], ['fb', -0.66, -0.62], ['cb', -0.72, -0.21], ['cb', -0.72, 0.21], ['fb', -0.66, 0.62],
    ['cm', -0.20, -0.36], ['dm', -0.36, 0], ['cm', -0.20, 0.36], ['wf', 0.14, -0.74], ['st', 0.30, 0], ['wf', 0.14, 0.74],
  ],
  // three at the back, five as soon as the wing-backs drop in beside them
  '3-5-2': [
    ['gk', -0.97, 0], ['cb', -0.70, -0.38], ['cb', -0.74, 0], ['cb', -0.70, 0.38], ['wb', -0.34, -0.78],
    ['cm', -0.22, -0.32], ['dm', -0.36, 0], ['cm', -0.22, 0.32], ['wb', -0.34, 0.78], ['st', 0.24, -0.22], ['st', 0.30, 0.26],
  ],
};
export const lineup = (f: Formation) => SPOTS[f].map(([post, fx, fz]) => ({ post, role: ROLE[post], fx, fz }));

/** he belongs to the last line when the other side has the ball */
export const atBack = (p: Pl) => p.role === 'DF' || p.post === 'wb';
/** He looks after a rival in his zone. The man in front of the back line does not, he keeps his place, and neither does midfield with five men behind it: six at most, whatever the formation */
export const marks = (p: Pl, f: Formation) => atBack(p) || (p.post === 'cm' && f !== '3-5-2');
/** he lives on the touchline and plays up it: he takes the corners */
export const winger = (p: Pl) => p.post === 'wm' || p.post === 'wb' || p.post === 'wf';

/** Where he stands for a ball at (u, w), everything -1..1, x along his attack: the lines move up and down with it and shift across */
export function home(p: Pl, u: number, w: number, att: boolean): [number, number] {
  let x = p.fx; switch (p.post) {
    case 'cb': case 'fb': x = clamp(-0.66 + (u + 0.55) * 0.58 + (att ? 0.10 : 0) + (p.post === 'fb' && att ? 0.16 : 0), -0.90, 0.24); break;
    case 'wb': x = att ? clamp(p.fx * 0.55 + u * 0.78 + 0.24, -0.72, 0.80) : clamp(-0.61 + (u + 0.55) * 0.58, -0.88, 0.26); break;
    case 'wf': x = att ? clamp(p.fx * 0.6 + u * 0.66 + 0.30, -0.20, 0.87) : clamp(p.fx * 0.6 + u * 0.48 - 0.05, -0.45, 0.60); break;
    case 'st': x = clamp(p.fx * 0.6 + u * 0.66 + (att ? 0.30 : 0.10), -0.20, 0.87); break;
    case 'gk': break;
    default: x = att ? clamp(p.fx * 0.55 + u * 0.78 + 0.20, -0.72, 0.80) : clamp(p.fx * 0.55 + u * (p.post === 'wm' ? 0.34 : 0.55) - 0.06, -0.62, 0.5);
  }
  return [x, clamp(p.fz * (att ? 1 : 0.80) + w * (att ? 0.14 : 0.28), -0.93, 0.93)];
}
