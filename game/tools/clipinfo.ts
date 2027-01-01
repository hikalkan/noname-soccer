import { CLIPS } from '../src/player/clips.ts'; import { CH } from '../src/player/pose.ts';
for (const n in CLIPS) { if (n.endsWith('_M')) continue; const c = CLIPS[n]; let mx = 0, mn = 0, ly = 0, mz = 0; for (const k of c.k) { mx = Math.max(mx, k[CH.x]); mn = Math.min(mn, k[CH.x]); mz = Math.max(mz, Math.abs(k[CH.z] ?? 0)); ly = Math.max(ly, k[CH.lift]); } console.log(n.padEnd(12), 'dur', c.dur, c.loop ? 'loop' : '', 'hit', c.hit, 'x', mn.toFixed(2), mx.toFixed(2), 'z', mz.toFixed(2), 'lift', ly.toFixed(2)); }
console.log(Object.keys(CH).join(' '));
