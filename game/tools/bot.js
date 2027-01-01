// a scripted player for the browser: drives the same Input object as the keyboard (evaluate this text in the page)
(() => {
  let act = '', hold = 0, wait = 0.5, cz = 0.8, last = 0; const btn = (b, d, dt) => { if (d && !b.down) { b.pressed = true; b.t = 0; } if (!d && b.down) b.released = true; b.down = d; if (d) b.t += dt; };
  window.__acts = {}; window.__plan = window.__plan ?? {};
  __game.ctl.bot = (I) => {
    const s = __game.S, p = s.ctrl, b = s.ball, gx = s.goalX(0), d = s.dir[0], own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), dt = 1 / 60, P = window.__plan; I.sprint = true; wait -= dt;
    const foe = s.ps.filter((q) => q.team === 1 && !q.off).map((q) => ({ q, l: Math.hypot(q.x - p.x, q.z - p.z) })).sort((x, y) => x.l - y.l)[0], go = (a, h) => { act = a; hold = h; last = 0; __acts[a] = (__acts[a] ?? 0) + 1; };
    if (own || set) {
      let ax = gx - d * 5 - p.x, az = -p.z * (dg < 30 ? 1 : 0.2); const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; if (foe.l < 3.4 && (foe.q.x - p.x) * d > -0.5) az += (p.z > foe.q.z ? 1 : -1) * 0.7; I.mx = ax; I.mz = az;
      if (!act && wait < 0) { if (set) { go(s.set.kind === 'penalty' || (s.set.kind === 'freekick' && dg < 28) ? 'shoot' : s.set.kind === 'corner' ? 'lob' : 'pass', s.set.kind === 'corner' || s.set.kind === 'penalty' ? 0.5 : 0.06); wait = 0.8; } else if (dg < (P.range ?? 20)) { cz = Math.random() < 0.5 ? 0.9 : -0.9; go('shoot', P.shot ?? 0.44 + Math.random() * 0.14); } else if (foe.l < 2.2 && p.trickCd < 0 && Math.random() < (P.skill ?? 0.12)) go('change', 0.05); else if (foe.l < 2.4 && Math.random() < 0.04) go(Math.random() < 0.6 ? 'pass' : 'through', 0.05); else if (Math.abs(p.z) > 13 && dg < 27 && Math.random() < 0.05) go('lob', 0.35); else if (Math.random() < 0.006) go('pass', 0.05); }
      if (act === 'shoot') { I.mz = cz; I.mx = d * 0.3; }
    } else {
      I.mx = b.x + b.vx * 0.25 - p.x; I.mz = b.z + b.vz * 0.25 - p.z; const l = Math.hypot(I.mx, I.mz) || 1; if (l > 0.3) { I.mx /= l; I.mz /= l; }
      if (s.cue >= 0 && s.cue < 0.22 && !act) go('shoot', 0.3); else if (b.owner?.team === 1 && !act && wait < 0) { if (l < 6 && Math.random() < 0.05) go('tackle', 0.7); else if (l > 9 && Math.random() < 0.05) go('change', 0.05); }
    }
    for (const k of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change']) btn(I[k], act === k, dt); if (act) { hold -= dt; if (hold <= 0) { act = ''; wait = Math.max(wait, 0.3); } }
  };
})();
/** drops the striker with the ball `dist` metres from goal and starts open play */
window.__place = (dist, z = 0, y = 0) => { const s = __game.S, p = s.ps.find((q) => q.team === 0 && q.idx === 9), d = s.dir[0]; s.setPhase('play'); s.set = null; s.resetTo(p); p.x = s.goalX(0) - d * dist; p.z = z; p.face = d > 0 ? Math.PI / 2 : -Math.PI / 2; s.ctrl = p; const b = s.ball; b.x = p.x + d * 0.6; b.z = z; b.y = 0.125 + y; b.vx = b.vy = b.vz = 0; b.shot = null; b.owner = p; b.lastTeam = 0; for (const q of s.ps) if (q !== p && q.idx) { q.x = s.goalX(0) - d * (6 + ((q.idx * 5) % 28)); q.z = ((q.idx * 7) % 40) - 20 + (q.team ? 2 : -2); } __game.A.sync(true); __game.D.cut('play'); return 0; };
