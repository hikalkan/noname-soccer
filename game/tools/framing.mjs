// node --experimental-transform-types tools/framing.mjs - açık oyunda kamera, topun görünen boyu, kenar ipucu ve paneller; aynı tohumla hep aynı sonuç, 5 sn. ÖNCE = Tur 13'ten önceki kamerayla aynı düzenekte ölçülen değerler
import { readFileSync } from 'node:fs';
import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import { damp, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput } from '../src/game/types.ts';
import { faint, grow, showBall, trim } from '../src/render/ball.ts';
import { apart, Dodge, onPage, pin } from '../src/ui/rim.ts';

const T0 = Date.now(), DT = 1 / 60, H = 810, GAMES = 8, VIEWS = [['yakın 16:9', 0, 16 / 9], ['orta 16:9', 1, 16 / 9], ['geniş 16:9', 2, 16 / 9], ['yakın 4:3', 0, 4 / 3]];
/** what is measured: name, ÖNCE in the four views, the limit it has to keep (v = now, o = before) */
const ROWS = {
  edge: ['top resmin kenarında, ‰', [5.4, 1.3, 0.1, 7.6], (v) => v <= 0.2],
  man: ['topa 8 m yakın adamımız resmin dışında, ‰', [26.4, 3.7, 0.1, 42.3], (v, o) => v <= Math.max(0.5, o * 0.3)],
  me: ['adamımız resmin dışında (kenar ipucu gösterir), ‰', [175.9, 97.9, 45.6, 214.4], (v, o) => v <= o * 0.85],
  to: ['pasın gittiği adamımız resmin dışında, ‰', [50.3, 30.8, 13.8, 55], (v, o) => v <= o * 0.9],
  small: ['top 10 pikselden küçük görünüyor, ‰', [1, 42.9, 975.7, 1.8], (v) => v === 0],
  under: ['top ya da adamımız solmamış bir panelin altında, ‰', [15.6, 9, 8, 13.5], (v) => v === 0],
  zoom: ['en sert yakınlaşma, 1/sn', [14.33, 14.38, 14.42, 14.48], (v) => v <= 0.8],
  jerk: ['kameranın ivmesi, binde birlik uç, m/sn²', [1241, 1228, 1227, 1241], (v) => v <= 350],
  swing: ['top dönmeden geri dönen kamera, dakikada', [14.3, 14.5, 14.9, 14.3], (v) => v <= 6],
  dist: ['ortalama uzaklık (tercih korunur), m', [16.2, 24, 34.6, 16.2], (v, o, i) => Math.abs(v / o - 1) < (i < 3 ? 0.05 : 0.14)],
  ahead: ['topu sürenin önünde görünen saha, m', [11.6, 16.6, 23.5, 9.8], (v, o) => v >= o * 0.95],
};
const WHERE = ['ara pas', 'yön değişimi', 'üst taç', 'alt taç', 'ceza alanı', 'uzun top', 'diğer'], SPOTS = { 0: [39, 18.7, 0, 14, 16.6, 36.2, 24.9], 3: [54.1, 26.1, 0.8, 41.6, 53.2, 35, 47.2] };

/** the panels of hud.css on a page 810 px high: key strip, our man, theirs, radar, score */
const panels = (W) => { const e = H * 0.0172, m = W * 0.032, up = H * 0.034, low = H * 0.964; return [[W / 2 - 260, H - 58, W / 2 + 260, H - 23], [m, low - 4.8 * e, m + 18.2 * e, low], [W - m - 15 * e, low - 4.4 * e, W - m, low], [W - m - 15 * e, up, W - m, up + 9.6 * e], [m, up, m + 33 * e, up + 3.3 * e]]; };
const eyeOf = (zoom, aspect, ball) => { const cam = new PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} }, { ball }); D.zoom = zoom; D.cut('play'); return { cam, D, W: H * aspect, box: panels(H * aspect), way: new Dodge(), past: [], s: 0, dir: 0, dirT: 0 }; };
const T = VIEWS.map(() => ({ n: 0, edge: 0, man: 0, me: 0, to: 0, small: 0, under: 0, zoom: 0, acc: [], swing: 0, dist: 0, ahead: 0, own: 0, w: WHERE.map(() => [0, 0]) })), extra = { pins: 0, wrong: 0, big: 0, drift: [], back: 0, jump: 0, lost: 0 };

globalThis.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
for (let g = 0; g < GAMES; g++) {
  const ball = new Vector3(), was = new Vector3(), v = new Vector3(), eye = VIEWS.map(([, z, a]) => eyeOf(z, a, ball)), half = eyeOf(0, 16 / 9, ball), kick = eyeOf(0, 16 / 9, ball), key = { k: '', t: 0, wait: 1, turn: 0, on: false };
  const rnd = new Rng(900 + g); Math.random = () => rnd.next();      // seeded after the cameras, because three.js draws their ids from it
  const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 640 + g, human: true, style: STYLES[foe] }, [0.8, 0.8]), I = newInput(), G = (globalThis.__game = { S, ctl: {} }); (0, eval)(BOT);
  S.setPhase('kickoff'); let phase = '', turnT = 9, vx = 0, acc = 0, stop = 0, slow = 0, ts = 1, want = 1, since = 9;
  for (let t = 0; S.phase !== 'full' && t < 60 * 500; t++) {
    // ---- one frame of the match, with the slow motion of app.ts
    let cut = false; if (stop > 0) { stop -= DT; ts = 0.03; } else if (slow > 0) { slow -= DT; ts = damp(ts, want, 24, DT); } else ts = damp(ts, 1, 7, DT);
    for (acc += DT * ts; acc >= DT; acc -= DT) {
      G.ctl.bot(I);
      if (g % 2) { // in every second match the scripted player of bot.js is restless: through balls, long balls, sudden turns
        key.wait -= DT; if (S.ball.owner === S.ctrl && S.phase === 'play' && !key.k && key.wait < 0) { const r = rnd.next(); key.wait = 0.9 + rnd.next() * 1.4; if (r < 0.3) key.turn = 0.9; else { key.k = r < 0.6 ? 'through' : r < 0.85 ? 'lob' : 'pass'; key.t = key.k === 'lob' ? 0.2 + rnd.next() * 0.4 : 0.1; } }
        if ((key.turn -= DT) > 0) { I.mx = -I.mx; I.mz = -I.mz; } if (key.k) { const on = key.t > 0; Object.assign(I[key.k], { pressed: on && !key.on, released: !on, down: on, t: on ? 0.05 : 0 }); key.on = on; key.t -= DT; if (!on) key.k = ''; }
      }
      was.copy(S.ball); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
      if (S.phase !== phase && (S.phase === 'kickoff' || (S.phase === 'setpiece' && S.set.kind !== 'throwin'))) cut = true; if (S.phase === 'play' && phase === 'setpiece' && kick.D.mode === 'behind') { kick.D.to('play', 0.7); extra.back++; since = 0; } phase = S.phase;
      for (const e of S.events) { // what app.ts does to the lens and to the clock
        const hit = (a, k = 0) => { for (const q of [...eye, half]) { q.D.shake(a); if (k) q.D.kick(k); } }, warp = (a, b = 0, c = 1) => { stop = Math.max(stop, a); if (b) { slow = b; want = c; } };
        if (e.e === 'kick') { if (['shot', 'volley', 'bicycle', 'clear'].includes(e.kind)) hit(0.12 + e.power * 0.3, e.power * 0.35); if (e.hot) { hit(0.55, 1); warp(0.11, 0.42, 0.32); } else if (e.kind === 'chip') warp(0, 0.5, 0.5); else if (e.kind === 'bicycle') warp(0, 0.55, 0.35); }
        else if (e.e === 'beat' && !e.p.team) { hit(0, 0.3); warp(0, 0.26, 0.42); } else if (e.e === 'post') { hit(0.6); warp(0.07, 0.5, 0.4); } else if (e.e === 'save') { hit(0.35); warp(0.05); } else if (e.e === 'tackle') { hit(e.hard ? 0.42 : 0.2); if (e.hard) warp(0.06); } else if (e.e === 'perfect') warp(0.05); else if (e.e === 'block') { hit(0.3); warp(0.035); }
      } S.events.length = 0;
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); if (S.phase === 'half') { if (S.next === 'shootout') { t = 1e9; break; } S.nextHalf(); }
    }
    const b = S.ball, c = S.ctrl, play = S.phase === 'play', close = hypot(c.x - b.x, c.z - b.z) < 8; ball.copy(b); if (ball.distanceTo(was) < 3) ball.lerpVectors(was, ball, acc / DT); if (Math.abs(b.vx) > 3) { if (b.vx * vx < 0) turnT = 0; vx = b.vx; } turnT += DT;
    const W = b.y > 2.2 ? 5 : b.z < -26 ? 2 : b.z > 26 ? 3 : Math.abs(b.x) > 34 && Math.abs(b.z) < 19.5 ? 4 : !b.owner && hypot(b.vx, b.vz) > 12 ? 0 : turnT < 0.8 ? 1 : 6;

    // ---- what the four cameras make of it
    eye.forEach((q, i) => {
      const { cam, D } = q, a = T[i]; if (cut) { D.cut('play'); q.past = []; q.s = 0; } D.update(DT, S, t * DT, ts); if (!play) { q.past = []; q.s = q.dir = 0; return; }
      const at = (x, y, z) => v.set(x, y, z).project(cam).clone(), n = at(ball.x, ball.y, ball.z), m = at(c.x, 0.4, c.z), r = Math.max(Math.abs(n.x), Math.abs(n.y)), off = Math.abs(m.x) > 0.98 || Math.abs(m.y) > 0.95 || m.z > 1; if (!Number.isFinite(r)) throw Error('kamera sayı değil');
      a.n++; a.w[W][0]++; if (r > 0.87) a.edge++; if (off) { a.me++; if (close) { a.man++; a.w[W][1]++; } if (b.target === c) a.to++; }
      const e5 = cam.projectionMatrix.elements[5], px = (F.BALL * H * e5) / ball.distanceTo(cam.position); if (px * grow(px) < 10) a.small++; extra.big = Math.max(extra.big, grow(px));
      // panels: ball and man as boxes on the page
      const B = onPage(n, q.W, H), [, hy] = onPage(at(c.x, 2.12, c.z), q.W, H), [fx, fy] = onPage(at(c.x, 0, c.z), q.W, H), w = Math.abs(fy - hy) * 0.2, spots = [[B[0] - 6, B[1] - 6, B[0] + 6, B[1] + 6], ...(off ? [] : [[fx - w, hy, fx + w, fy]])], on = q.way.step(DT, q.box, spots, H * 0.015);
      if (q.box.some((p, j) => !on[j] && spots.some((s) => s[0] < p[2] && s[2] > p[0] && s[1] < p[3] && s[3] > p[1]))) a.under++;
      // pointer: inside the picture, and turned to the side of the pitch he is really on
      if (off) { const [x, y] = onPage(at(c.x, 1, c.z), q.W, H), p = pin(x, y, q.W, H); if (p) { const h = D.heading(), dx = c.x - D.L.x, dz = c.z - D.L.z, R = dz * Math.sin(h) - dx * Math.cos(h), U = dx * Math.sin(h) + dz * Math.cos(h), cs = Math.cos(p.a), sn = Math.sin(p.a); extra.pins++; if (p.x < 0 || p.x > q.W || p.y < 0 || p.y > H || (Math.abs(cs) > 0.3 && cs * R < 0) || (Math.abs(sn) > 0.3 && sn * U > 0)) extra.wrong++; } }
      // calm: distance, zoom with the punch of a shot, acceleration, turns without a reason
      const dist = D.P.distanceTo(D.L), s = Math.log(e5 / dist); a.dist += dist; if (q.s) a.zoom = Math.max(a.zoom, Math.abs(s - q.s) / DT); q.s = s; if (b.owner) { a.own++; a.ahead += ((1 - S.dir[b.owner.team] * n.x) * -v.copy(ball).applyMatrix4(cam.matrixWorldInverse).z * cam.aspect) / e5; }
      q.past.unshift(D.P.clone()); const [p0, p1, p2] = q.past; q.past.length = Math.min(2, q.past.length); if (p2) { a.acc.push(hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y, p0.z - 2 * p1.z + p2.z) / DT / DT); const u = (p0.x - p1.x) / DT, d = Math.sign(u); if (Math.abs(u) > 1) { if (q.dir && d !== q.dir && t - q.dirT < 45 && turnT > 0.8) a.swing++; q.dir = d; q.dirT = t; } }
    });
    // ---- a computer with half the frames, and the way back from the camera behind a free kick
    if (cut) half.D.cut('play'); if (t % 2) { half.D.update(DT * 2, S, t * DT, ts); if (play) extra.drift.push(half.D.L.distanceTo(eye[0].D.L)); }
    if (cut) { kick.D.setDir = S.dir[S.set?.team ?? 0]; kick.D.cut(S.set?.kind === 'freekick' ? 'behind' : 'play'); } const p0 = kick.cam.position.clone(); kick.D.update(DT, S, t * DT, ts); since += DT; if (play && since < 0.02) extra.jump = Math.max(extra.jump, p0.distanceTo(kick.cam.position)); if (play && since > 0.7 && since < 1.5) { v.copy(ball).project(kick.cam); if (Math.max(Math.abs(v.x), Math.abs(v.y)) > 0.9) extra.lost++; }
  }
}

let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, m1 = (x) => +x.toFixed(1), per = (a, k) => m1((1000 * a[k]) / a.n), at = (a, k) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)];
const now = T.map((a) => ({ edge: per(a, 'edge'), man: per(a, 'man'), me: per(a, 'me'), to: per(a, 'to'), small: per(a, 'small'), under: per(a, 'under'), zoom: +a.zoom.toFixed(2), jerk: Math.round(at(a.acc, 0.999)), swing: m1((3600 * a.swing) / a.n), dist: m1(a.dist / a.n), ahead: m1(a.ahead / a.own) }));
console.log(`\n1. KAMERA  ${GAMES} maç, ${T[0].n} kare, önce → şimdi\n` + ' '.repeat(58) + VIEWS.map(([n]) => n.padStart(16)).join(''));
for (const [k, [name, old, fine]] of Object.entries(ROWS)) { const ok = now.every((r, i) => fine(r[k], old[i], i)); if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗'} ${name}`.padEnd(58) + now.map((r, i) => `${old[i]} → ${r[k]}`.padStart(16)).join('')); }
console.log('\n2. DURUMLAR  topa yakın adamımız resmin dışında, ‰, önce → şimdi\n' + ' '.repeat(14) + WHERE.map((w) => w.padStart(15)).join('')); for (const [i, old] of Object.entries(SPOTS)) console.log('  ' + VIEWS[i][0].padEnd(12) + T[i].w.map(([n, x], j) => `${old[j]} → ${m1((1000 * x) / n)}`.padStart(15)).join(''));
console.log('\n3. AKIŞ'); check('30 ve 60 kare/sn aynı yolu izler', at(extra.drift, 0.99) < 0.6 && at(extra.drift, 1) < 1.5, `yüzde 99'u ${at(extra.drift, 0.99).toFixed(2)} m içinde, en çok ${at(extra.drift, 1).toFixed(2)} m`);
check('serbest vuruş kamerasından dönüş sıçramaz, top resimde kalır', extra.back > 3 && extra.jump < 0.15 && extra.lost === 0, `${extra.back} dönüş, ilk karede en çok ${(extra.jump * 100).toFixed(0)} cm`);
console.log('\n4. TOP'); { const s = [...Array(60)].map((_, i) => 40 - i * 0.6), seen = s.map((p) => p * grow(p)); check('uzaklaştıkça hep küçülür, 10 pikselin altına inmez', seen.every((x, i) => (!i || x < seen[i - 1]) && (s[i] < 4.8 || x >= 10)), `8 px → ${(8 * grow(8)).toFixed(1)}, 12 px → ${(12 * grow(12)).toFixed(1)}`); check('yakında büyütülmez', grow(20) < 1.02 && grow(Infinity) === 1 && extra.big <= 2.1, `en uzakta ${extra.big.toFixed(2)} kat`); }
{ // the live wide view draws the grown ball a tenth smaller: everything above is measured before that
  const PX = [0.5, 2, 4.7, 4.8, 5, 8, 9, 10, 12, 16, 20, 40, 200, Infinity], AT = [F.BALL, 0.6, 7.5].map((y, i) => new Vector3(4 - i * 9, y, i * 11 - 6)), near = (a, b) => Math.abs(a - b) < 1e-12;
  const draw = (at, px, ...part) => { const m = new Mesh(), to = at.clone(); m.userData.faint = { value: 0 }; const r = showBall(m, to, px, ...part); return { r, m, ok: to.equals(at) && m.scale.x === r && m.scale.y === r && m.scale.z === r && m.position.x === at.x && m.position.z === at.z && near(m.position.y - r, at.y - F.BALL) && m.userData.faint.value === faint(px) * 0.75 }; };
  const all = (f) => AT.every((at) => PX.every((px) => f(at, px, F.BALL * grow(px)))), capped = PX.filter((px) => grow(px) === 2.1).length;
  check('live wide view: exactly 0.90 of the grown ball at every size, the cap too', trim(true, 2) === 0.9 && capped > 1 && capped < PX.length && all((at, px, old) => { const d = draw(at, px, trim(true, 2)); return d.ok && near(d.r / old, 0.9); }), `${PX.length} sizes, ${capped} at the cap, ${AT.length} heights`);
  check('close, medium, panoramic, every other lens and replays: full size', [0, 1, 3].every((z) => trim(true, z) === 1) && [0, 1, 2, 3].every((z) => trim(false, z) === 1) && all((at, px, old) => [draw(at, px), draw(at, px, trim(true, 1)), draw(at, px, trim(false, 2))].every((d) => d.ok && d.r === old)));
}
console.log('\n5. KENAR İPUCU VE PANELLER'); check('ipucu resmin içinde durur ve adamı gösterir, kameranın arkasındakini de', extra.pins > 1000 && extra.wrong === 0, `${extra.pins} kare`); { const a = pin(-50, 300, 1440, H), q = apart(pin(-80, 310, 1440, H), [a], H); check('iki ipucu üst üste binmez', Math.abs(q.y - a.y) >= H * 0.04, `${Math.round(Math.abs(q.y - a.y))} px ara`); }
{ const d = new Dodge(), strip = [[460, 752, 980, 787]]; let flips = 0, last = false, first = -1; for (let i = 0; i < 240; i++) { const y = i < 120 ? (i % 6 < 3 ? 738 : 744) : 600, on = d.step(DT, strip, [[700, y - 60, 720, y]], H * 0.015)[0]; if (on !== last) flips++; last = on; if (on && first < 0) first = i; } check('tuş şeridi adam gelince solar, sınırda titremez, gidince döner', flips === 2 && !last && first < 6, `${flips} geçiş`); }
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
