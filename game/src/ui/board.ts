// The tactics board: a small pitch with both teams in their own halves, home from the left. The men are made once and walk to their new places when somebody chooses another formation.
import { FORMATIONS, SPOTS, type Formation, type Post } from '../formations.ts';
import type { Team } from '../player/kit.ts';
import { light } from '../player/wardrobe.ts';
import { art, h, put } from './menu.ts';

/** 105 x 68 m and two metres of grass around it, one unit = one metre */
const LINES = `<svg viewBox="-2 -2 109 72" aria-hidden="true"><g fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".35">
  <path d="M0 0h105v68H0zM52.5 0v68M0 13.85h16.5v40.3H0M105 13.85H88.5v40.3H105M0 24.85h5.5v18.3H0M105 24.85h-5.5v18.3h5.5M16.5 26.7a9.15 9.15 0 0 1 0 14.6M88.5 26.7a9.15 9.15 0 0 0 0 14.6"/><circle cx="52.5" cy="34" r="9.15"/></g>
  <g fill="#fff" fill-opacity=".7"><circle cx="52.5" cy="34" r=".6"/><circle cx="11" cy="34" r=".5"/><circle cx="94" cy="34" r=".5"/></g></svg>`;
/** from the keeper to the foremost man of any formation: both teams have to fit into their own half */
const BACK = -0.97, DEPTH = Math.max(...FORMATIONS.flatMap((f) => SPOTS[f].map(([, x]) => x))) - BACK;
/** In percent of the board, for a team that plays to the right. The other one is the same, turned by half a circle */
export const place = (x: number, z: number, side: 0 | 1): [left: number, top: number] => { const l = 5 + ((x - BACK) / DEPTH) * 39, t = 50 + z * 43; return side ? [100 - l, 100 - t] : [l, t]; };

export class Board {
  readonly e: HTMLElement; private men = ([0, 1] as const).map((side) => SPOTS[FORMATIONS[0]].map(() => h('i', side ? 'lb-man away' : 'lb-man')));
  constructor() { this.e = h('div', 'lb-pitch', art('lb-lines', LINES), ...this.men.flat()); this.e.setAttribute('role', 'img'); }
  /** the teams as they are dressed today */
  show(teams: readonly [Team, Team], shapes: readonly [Formation, Formation], post: Readonly<Record<Post, string>>) {
    for (const side of [0, 1] as const) SPOTS[shapes[side]].forEach(([what, x, z], i) => {
      const e = this.men[side][i], { shirt, shirt2 } = i ? teams[side].kit : teams[side].gk, [left, top] = place(x, z, side);
      put(e, post[what]); Object.assign(e.style, { left: `${left.toFixed(2)}%`, top: `${top.toFixed(2)}%`, background: shirt, borderColor: shirt2, color: light(shirt) ? '#0a1122' : '#fff' });
    });
    this.e.setAttribute('aria-label', teams.map((t, i) => `${t.name} ${shapes[i]}`).join(', '));
  }
}
