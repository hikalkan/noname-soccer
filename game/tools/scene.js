// scenes for tools/motion.mjs and tools/film.mjs (evaluate this text in the page)
/** only the striker, his marker (optional) and the keepers stay on the pitch; `path` = [[seconds, mx, mz, sprint], …] is played as input */
window.__solo = (path, o = {}) => {
  const g = __game, s = g.S, d = s.dir[0], p = s.ps[9]; s.setPhase('play'); s.set = null; s.count = -1; for (const q of s.ps) if (q.idx && q !== p && !(o.keep ?? []).includes(q.id)) q.off = true; s.resetTo(p); Object.assign(p, { x: o.x ?? -10 * d, z: o.z ?? 0, face: d > 0 ? Math.PI / 2 : -Math.PI / 2 }); s.ctrl = p;
  const b = s.ball; Object.assign(b, { x: p.x + d * 0.6, y: 0.125, z: p.z, vx: 0, vy: 0, vz: 0, shot: null, owner: o.ball === false ? null : p, lastTeam: 0, target: null }); if (o.ball === false) { b.x = p.x + d * 30; b.z = p.z - 14; } s.rules.off = null; s.rules.second = null; g.A.sync(true);
  let t = 0; const btn = (b, on) => { if (on && !b.down) { b.pressed = true; b.t = 0; } if (!on && b.down) b.released = true; b.down = on; b.t = on ? b.t + 1 / 60 : b.t; }; g.ctl.bot = (I) => { let u = t, k = path[path.length - 1]; for (const q of path) { if (u < q[0]) { k = q; break; } u -= q[0]; } t += 1 / 60; I.mx = k[1] * d; I.mz = k[2]; I.sprint = !!k[3]; for (const n of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change']) btn(I[n], k[4] === n); };
};
/** a shot from (dist, z) that will cross the line at (zz, y): the keeper has to do something about it */
window.__shot = (dist, z, zz, y, v = 24, team = 0) => {
  const g = __game, s = g.S, d = s.dir[team], b = s.ball, gx = s.goalX(team), p = s.ps[team * 11 + 9]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true; s.resetTo(p); p.cool = 1; p.x = gx - d * (dist + 0.5); p.z = z; p.face = Math.atan2(d, 0); const T = dist / v; Object.assign(b, { x: gx - d * dist, y: 0.2, z, owner: null, last: p, lastTeam: team, target: null, hot: 0, curl: 0, vx: (d * dist) / T, vz: (zz - z) / T, vy: (y - 0.2) / T + 0.5 * 11.5 * T, shot: { by: p, t: 0, on: true, fine: false, dist, pen: false } }); s.sinceKick = 0; const k = s.gk(1 - team); s.resetTo(k); k.x = gx - d * 1.4; k.z = z * 0.12; k.face = Math.atan2(-d, 0); k.react = 0.14; g.A.sync(true); g.ctl.bot = (I) => { I.mx = I.mz = 0; };
};
/** a ball in the air for the striker: he presses `key` shortly before it arrives. back = he stands with his back to the goal */
window.__air = (dist, y, o = {}) => {
  __solo([[0.62, 0, 0, 0], [0.1, 0.4, 0.5, 0, o.key ?? 'shoot'], [9, o.mx ?? 0, 0, 0]], { ball: false, x: __game.S.goalX(0) - __game.S.dir[0] * dist, z: o.pz ?? 0 }); const s = __game.S, d = s.dir[0], p = s.ps[9], b = s.ball, T = o.T ?? 1.05, tx = p.x + d * (o.ahead ?? 0.35), tz = p.z + (o.off ?? 0), x0 = tx - d * 4, z0 = tz - 17;
  s.ps[11].off = true; if (o.back) p.face = Math.atan2(-d, 0); Object.assign(b, { x: x0, y: 0.3, z: z0, vx: (tx - x0) / T, vz: (tz - z0) / T, vy: (y - 0.3) / T + 0.5 * 11.5 * T, owner: null, last: s.ps[8], lastTeam: 0, target: p, curl: 0, lift: 0 }); s.launch(tx, y, tz, T); s.sinceKick = 0; s.me.follow?.(p); __game.A.sync(true);
};
/** a team-mate's ground pass from (dx, dz) to the striker who stands (or runs at mx) */
window.__recv = (dx, dz, v = 14, o = {}) => {
  __solo([[9, o.mx ?? 0, o.mz ?? 0, 0]], { ball: false, x: -5 * __game.S.dir[0] }); const s = __game.S, d = s.dir[0], p = s.ps[9], b = s.ball, x0 = p.x + d * dx, z0 = p.z + dz, l = Math.hypot(dx, dz), T = l / v, tx = p.x + (o.mx ?? 0) * 6 * T * d, tz = p.z + (o.off ?? 0), L = Math.hypot(tx - x0, tz - z0); p.face = Math.atan2(x0 - p.x, z0 - p.z);
  Object.assign(b, { x: x0, y: 0.125, z: z0, vx: ((tx - x0) / L) * v, vz: ((tz - z0) / L) * v, vy: 0, owner: null, last: s.ps[8], lastTeam: 0, target: p, curl: 0 }); s.sinceKick = 0; s.me.follow?.(p); __game.A.sync(true);
};
/** a rival runs with the ball, the controlled defender comes from `a` radians (0 = head on, 3.1 = from behind) and presses `key` when he is `at` metres away */
window.__duel = (key, a = 0.4, at = 2.2, o = {}) => {
  const g = __game, s = g.S; __solo([[99, 0, 0, 0]], { keep: [20], ball: false }); s.think = 0; const p = s.ps[9], q = s.ps[20], d = s.dir[1]; s.ctrl = p; q.x = 6 * -d; q.z = 0; q.face = Math.atan2(d, 0); q.vx = d * 7; const D = o.D ?? 5; p.x = q.x + d * (Math.cos(a) * D + (o.lead ?? 3)); p.z = q.z + Math.sin(a) * D; p.face = Math.atan2(q.x - p.x, q.z - p.z); Object.assign(s.ball, { x: q.x + d * 0.6, z: q.z, y: 0.125, owner: q, last: q, lastTeam: 1 }); g.A.sync(true); let hit = 0;
  const btn = (b, on) => { if (on && !b.down) { b.pressed = true; b.t = 0; } if (!on && b.down) b.released = true; b.down = on; b.t = on ? b.t + 1 / 60 : b.t; }; g.ctl.bot = (I) => { const tx = q.x + q.vx * 0.25 - p.x, tz = q.z + q.vz * 0.25 - p.z, l = Math.hypot(tx, tz) || 1; I.mx = tx / l; I.mz = tz / l; I.sprint = true; if (Math.hypot(q.x - p.x, q.z - p.z) < at && !hit) hit = 1; for (const n of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change']) btn(I[n], n === key && hit > 0 && hit++ < 8); if (hit > 20) { I.mx = I.mz = 0; } };
  s.ps[20].wx = d; s.ps[20].wz = 0; s.ps[20].run = true; s.ps[20].think = 9;
};
/** a cross towards keeper 1: lands `dx` metres in front of the goal at height y, `foe` = an attacker waits there too */
window.__cross = (dx, z, y, T = 1.1, foe = true) => {
  const g = __game, s = g.S, d = s.dir[0], b = s.ball, gx = s.goalX(0), p = s.ps[9]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true; s.resetTo(p); p.x = gx - d * (dx + 1.2); p.z = foe ? z + 0.6 : 30; p.face = Math.atan2(0, -1); const x0 = gx - d * 14, z0 = 24, tx = gx - d * dx; Object.assign(b, { x: x0, y: 0.3, z: z0, vx: (tx - x0) / T, vz: (z - z0) / T, vy: (y - 0.3) / T + 0.5 * 11.5 * T, owner: null, last: p, lastTeam: 0, target: null, shot: null, hot: 0, curl: 0 }); s.sinceKick = 0; const k = s.gk(1); s.resetTo(k); k.x = gx - d * 1.6; k.z = 0.6; k.face = Math.atan2(-d, 0); g.A.sync(true); g.ctl.bot = (I) => { I.mx = I.mz = 0; };
};
/** the striker runs at keeper 1 all alone; `shoot` seconds later he shoots (0 = never) */
window.__lone = (dist, z = 0, shoot = 0) => { const d = __game.S.dir[0], gx = __game.S.goalX(0); __solo(shoot ? [[shoot, 1, -z * 0.05, 1], [0.12, 1, 0.3, 0, 'shoot'], [9, 0.6, 0, 0]] : [[9, 1, -z * 0.05, 1]], { x: gx - d * dist, z }); const k = __game.S.gk(1); __game.S.resetTo(k); k.x = gx - d * 2.5; k.z = z * 0.15; k.face = Math.atan2(-d, 0); __game.A.sync(true); };
/** keeper 1 has the ball in his hands and gets rid of it: 'gkthrow' (to = shirt index) or 'gkkick' */
window.__hands = (kind, to = 2) => { const g = __game, s = g.S, k = s.gk(1); s.setPhase('play'); s.set = null; s.resetTo(k); k.x = s.goalX(0) - s.dir[0] * 9; k.z = 1; k.face = Math.atan2(s.dir[1], 0); s.ball.owner = k; s.ball.shot = null; s.setState(k, 'hold', 'gk_hold'); k.think = 9; s.ball.lastTeam = 1; g.A.sync(true); s.startKick(k, kind, 0.7, s.dir[1], 0.1, kind === 'gkthrow' ? s.ps[11 + to] : null); };
/** the controlled man and a rival run side by side after the same ball (rival owns it), `key` pressed after a second */
window.__side = (key = '', gap = 0.75, own = 1, lead = -0.55) => {
  const g = __game, s = g.S; __solo([[99, 0, 0, 0]], { keep: [20], ball: false }); s.think = 0; const p = s.ps[9], q = s.ps[20], d = s.dir[1]; s.ctrl = p; Object.assign(q, { x: 14 * -d, z: 2, face: Math.atan2(d, 0), vx: d * 6.5, vz: 0, wx: d, wz: 0, run: true, think: 9 }); Object.assign(p, { x: q.x + d * lead, z: q.z + gap, cool: key ? 0 : 9, face: q.face, vx: d * 6.5, vz: 0 });
  const o = own ? q : p; Object.assign(s.ball, { x: o.x + d * 0.7, z: o.z, y: 0.125, owner: o, last: o, lastTeam: o.team }); g.A.sync(true); let t = 0;
  const btn = (b, on) => { if (on && !b.down) { b.pressed = true; b.t = 0; } if (!on && b.down) b.released = true; b.down = on; b.t = on ? b.t + 1 / 60 : b.t; }; g.ctl.bot = (I) => { t += 1 / 60; q.wx = d; q.wz = 0; q.run = true; q.think = 9; I.mx = d; I.mz = Math.max(-1, Math.min(1, (q.z + 0.55 - p.z) * 1.2)); I.sprint = true; for (const n of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change']) btn(I[n], n === key && t > 1 && t < 1.1); };
};
/** a high ball for two: the controlled striker and a rival centre half, both a few metres from where it comes down */
window.__high = (o = {}) => {
  const g = __game, s = g.S; __solo([[99, 0, 0, 0]], { keep: [14], ball: false }); const p = s.ps[9], q = s.ps[14], d = s.dir[0], b = s.ball, X = o.x ?? 4 * d, T = o.T ?? 1.5; s.resetTo(q); Object.assign(p, { x: X - d * 2.6, z: 1.6, face: Math.atan2(d, 0) }); Object.assign(q, { x: X + d * 2.4, z: -0.6, face: Math.atan2(-d, 0) });
  Object.assign(b, { x: X - d * 4, y: 0.3, z: 26, vx: (d * 4) / T, vz: -26 / T, vy: (2.2 - 0.3) / T + 0.5 * 11.5 * T, owner: null, last: s.ps[o.from ?? 1], lastTeam: o.from > 10 ? 1 : 0, target: null, curl: 0, lift: 0 }); s.sinceKick = 0; g.A.sync(true); g.ctl.bot = (I) => { I.mx = I.mz = 0; I.sprint = false; };
};
/** the striker shoots `dist` metres out with a defender `gap` metres in front of him and `side` metres off the line */
window.__blocked = (dist, gap = 3, side = 0.9, o = {}) => {
  const g = __game, s = g.S, d = s.dir[0], gx = s.goalX(0); __solo([[0.3, 1, 0, 0], [o.hold ?? 0.45, 1, 0.1, 0, 'shoot'], [9, 0, 0, 0]], { keep: [14], x: gx - d * dist, z: 0 }); const q = s.ps[14]; s.resetTo(q); Object.assign(q, { x: gx - d * (dist - gap - 4.6), z: side, face: Math.atan2(-d, 0) }); s.press[1] = null; const B = s.bodies.bind(s), c = s.rng.chance; s.bodies = (p, at) => { q.cool = 0; s.rng.chance = () => true; B(p, at); s.rng.chance = c; }; const bot = g.ctl.bot; g.ctl.bot = (I) => { bot(I); if (q.state === 'move') { q.cool = 0.15; q.vx = q.vz = 0; q.wx = q.wz = 0; q.x = gx - d * (dist - gap - 4.6); q.z = side; } }; g.A.sync(true);
};
/** a ground pass from the wing meets the striker `dist` metres out, the shot button already pressed: first time */
window.__first = (dist, o = {}) => {
  const g = __game, s = g.S, d = s.dir[0], gx = s.goalX(0); __solo([[0.2, 0.3, 0, 0], [0.32, 0.4, 0.4, 0, 'shoot'], [9, 0, 0, 0]], { ball: false, x: gx - d * dist, z: 0 }); const p = s.ps[9], b = s.ball; p.face = Math.atan2(d, 0.6); const x0 = p.x + d * 4, z0 = -15, tx = p.x + d * 1.6, tz = 0.4, l = Math.hypot(tx - x0, tz - z0), v = o.v ?? 15; Object.assign(b, { x: x0, y: 0.125, z: z0, vx: ((tx - x0) / l) * v, vz: ((tz - z0) / l) * v, vy: 0, owner: null, last: s.ps[8], lastTeam: 0, target: p, curl: 0, lift: 0 }); s.sinceKick = 0; s.me.follow?.(p); g.A.sync(true);
};
