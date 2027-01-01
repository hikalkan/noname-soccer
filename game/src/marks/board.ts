import { button, make, write } from './dom.ts';
import type { Film } from './film.ts';
import { texts, type Lang, type Text } from './words.ts';

const RATES = [1, 0.5, 0.25, 0.1], OWN = ['#ffc531', '#45c8ff'], TRAIL = 90, FONT = "'Saira Variable',system-ui,sans-serif", BIG = "Anton,'Saira Variable',Impact,sans-serif";
/** events with a line of their own on the time axis */
const TICKS: Record<string, string> = { goal: '#ffc531', kick: '#ffffff', so: '#ffffff', save: '#6fd3ff', post: '#6fd3ff', block: '#6fd3ff', foul: '#ff7a6a', card: '#ff7a6a', offside: '#ff7a6a', steal: '#8fa3cf', tackle: '#8fa3cf', set: '#566892', whistle: '#566892' };
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x), signed = (x: number, n = 2) => (Math.abs(x) < 0.5 / 10 ** n ? '' : x < 0 ? '−' : '+') + Math.abs(x).toFixed(n);
const fit = (c: HTMLCanvasElement) => { const k = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(c.clientWidth * k)), h = Math.max(1, Math.round(c.clientHeight * k)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return { g: c.getContext('2d')!, w, h, k }; };
interface Person { name: HTMLElement; stick: HTMLElement; keys: HTMLElement[]; sprint: HTMLElement; bar: HTMLElement }

/** A marked moment on the tactics board: every frame as it was recorded, none in between is made up. Opens on the marked one and stands still */
export class Board {
  row: number; playing = false; /** Asked with every picture when somebody can play from here (way.ts): with which frame that would begin, -1 = none. The page on its own has no pitch to go to */ begins: ((row: number) => number) | null = null; /** for whoever leads the focus round */ readonly buttons: HTMLButtonElement[]; private f: Film; private T: Text; private rate = 0; private near = false; private eye = true; private picked = -1; private raf = 0; private last = 0; private carry = 0; private top = 3;
  private pitch = make('canvas', 'mkb-pitch'); private axis = make('canvas', 'mkb-axis'); private at = { s: 1, x: 0, z: 0, w: 1, h: 1, k: 1 };
  private sec = make('b', 'mkb-sec'); private now = make('span'); private score = make('b', 'mkb-score'); private facts: Record<string, HTMLElement> = {}; private people: Person[] = []; private log: HTMLElement[] = [];
  constructor(root: HTMLElement, film: Film, lang: Lang) {
    const f = (this.f = film), T = (this.T = texts(lang)), h = f.head; this.row = h.mark; for (let r = 0; r < h.rows; r++) this.top = Math.max(this.top, f.v(r, 'by'));
    const card = (title: string, ...kids: Node[]) => make('section', 'mkb-card', make('h4', '', title), ...kids), fact = (key: string, label: string) => make('div', 'mkb-fact', make('span', '', label), (this.facts[key] = make('b')));
    const when = new Date(h.at), scene = T.scene[h.scene] ?? h.scene, head = make('header', 'mkb-head', this.score, make('p', h.note ? 'mkb-note' : 'mkb-note no', h.note || T.none), make('small', '', `✓ ${h.rows} ${T.whole2} · ${scene} · ${when.toLocaleString(T.locale)} · ${h.build}`));
    for (let i = 0; i < 7; i++) this.log.push(make('li'));
    const side = make('aside', 'mkb-side', make('div', 'mkb-time', this.sec, this.now), card(T.ball, fact('owner', T.owner), fact('last', T.last), fact('to', T.to), fact('speed', T.speed), fact('height', T.height)), ...h.seats.map((_, i) => this.person(i)), card(T.player, fact('who', ''), fact('state', T.state), fact('move', T.move), fact('kick', T.kick)), card(T.log, make('ol', 'mkb-log', ...this.log)));
    const B = (text: string, act: () => void) => { const b = button(text, '', () => { act(); b.blur(); }); return b; }, one = T.frame;
    this.buttons = [B(T.play, () => this.toggle()), B(`−1 ${T.second}`, () => this.step(-h.fps)), B(`−1 ${one}`, () => this.step(-1)), B(T.home, () => this.go(h.mark)), B(`+1 ${one}`, () => this.step(1)), B(`+1 ${T.second}`, () => this.step(h.fps)), B('', () => this.pace()), B('', () => this.zoom()), B(T.camera, () => this.look())];
    root.append(make('div', 'mkb', head, make('div', 'mkb-main', this.pitch, side), this.axis, make('div', 'mkb-ctl', ...this.buttons, make('small', '', T.help))));
    this.pitch.onpointerdown = (e) => this.pick(e.offsetX * this.at.k, e.offsetY * this.at.k); this.axis.onpointerdown = (e) => { this.axis.setPointerCapture(e.pointerId); this.scrub(e.offsetX); }; this.axis.onpointermove = (e) => { if (e.buttons) this.scrub(e.offsetX); };
    addEventListener('resize', this.draw); this.draw(); void document.fonts?.ready.then(this.draw);
  }
  dispose() { this.playing = false; cancelAnimationFrame(this.raf); removeEventListener('resize', this.draw); }

  // ------------------------------------------------------------------ through time
  toggle() { this.playing = !this.playing; if (this.playing) { if (this.row >= this.f.head.rows - 1) this.row = 0; this.last = performance.now(); this.carry = 0; this.raf = requestAnimationFrame(this.run); } else cancelAnimationFrame(this.raf); this.draw(); }
  private run = (t: number) => {
    if (!this.playing) return; const end = this.f.head.rows - 1; this.carry += clamp((t - this.last) / 1000, 0, 0.1) * this.f.head.fps * RATES[this.rate]; this.last = t; const n = Math.floor(this.carry + 1e-6); this.carry -= n;
    if (n) { this.row = Math.min(end, this.row + n); if (this.row === end) this.playing = false; this.draw(); } if (this.playing) this.raf = requestAnimationFrame(this.run);
  };
  /** stands still on this frame */
  go(row: number) { if (this.playing) this.toggle(); this.row = clamp(Math.round(row), 0, this.f.head.rows - 1); this.draw(); }
  step(n: number) { this.go(this.row + n); }
  private pace() { this.rate = (this.rate + 1) % RATES.length; this.draw(); }
  private zoom() { this.near = !this.near; this.draw(); }
  private look() { this.eye = !this.eye; this.draw(); }
  /** keys and pad buttons, true = it meant something */
  key(code: string, shift = false): boolean {
    const n = shift ? 10 : 1, on = this.buttons.find((b) => b === document.activeElement);
    switch (code) {
      case 'Space': this.toggle(); break; case 'Enter': case 'NumpadEnter': on ? on.click() : this.toggle(); break; case 'ArrowLeft': case 'Pad14': this.step(-n); break; case 'ArrowRight': case 'Pad15': this.step(n); break; case 'Pad4': this.step(-this.f.head.fps); break; case 'Pad5': this.step(this.f.head.fps); break;
      case 'Home': this.go(0); break; case 'End': this.go(this.f.head.rows); break; case 'KeyM': case 'Pad3': this.go(this.f.head.mark); break; case 'KeyR': case 'Pad2': this.pace(); break; case 'KeyF': case 'Pad12': this.zoom(); break; case 'KeyK': case 'Pad13': this.look(); break; default: return false;
    } return true;
  }
  private scrub(x: number) { const w = this.axis.clientWidth - 20; this.go(((x - 10) / Math.max(1, w)) * (this.f.head.rows - 1)); }
  private pick(x: number, y: number) { const { f, row, at } = this; let best = 2.6, id = -1; for (let i = 0; i < 22; i++) { const d = Math.hypot((x - at.w / 2) / at.s + at.x - f.v(row, `p${i}.x`), (y - at.h / 2) / at.s + at.z - f.v(row, `p${i}.z`)); if (f.v(row, `p${i}.out`) < 2 && d < best) { best = d; id = i; } } this.picked = id === this.picked ? -1 : id; this.draw(); }

  // ------------------------------------------------------------------ the picture
  private draw = () => { this.field(); this.time(); this.words(); };
  private field() {
    const { f, row: r } = this, P = f.head.pitch, { g, w, h, k } = fit(this.pitch), all = Math.min(w / (2 * P.HX + 9), h / (2 * P.HZ + 9)), s = this.near ? all * 2.4 : all, bx = f.v(r, 'bx'), by = f.v(r, 'by'), bz = f.v(r, 'bz');
    const room = (half: number, px: number) => Math.max(0, half + 4.5 - px / 2 / s), cx = this.near ? clamp(bx, -room(P.HX, w), room(P.HX, w)) : 0, cz = this.near ? clamp(bz, -room(P.HZ, h), room(P.HZ, h)) : 0; this.at = { s, x: cx, z: cz, w, h, k };
    const X = (x: number) => w / 2 + (x - cx) * s, Y = (z: number) => h / 2 + (z - cz) * s, line = (x0: number, z0: number, x1: number, z1: number) => { g.beginPath(); g.moveTo(X(x0), Y(z0)); g.lineTo(X(x1), Y(z1)); g.stroke(); }, box = (x0: number, z0: number, x1: number, z1: number) => g.strokeRect(X(x0), Y(z0), (x1 - x0) * s, (z1 - z0) * s), ring = (x: number, z: number, m: number, a = 0, b = Math.PI * 2) => { g.beginPath(); g.arc(X(x), Y(z), m, a, b); };
    const text = (t: string, x: number, y: number, px: number, color: string, font = `600 ${px}px ${FONT}`) => { g.font = font; g.lineWidth = Math.max(2, px * 0.24); g.lineJoin = 'round'; g.strokeStyle = '#0a1230d0'; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.setLineDash([]); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#123626'; g.fillRect(0, 0, w, h); g.fillStyle = '#153e2c'; for (let i = 0; i < 10; i += 2) g.fillRect(X(-P.HX + (i * P.HX) / 5), Y(-P.HZ), (P.HX / 5) * s, 2 * P.HZ * s);
    // ---- the lines
    g.strokeStyle = '#ffffff8c'; g.lineWidth = Math.max(k, 0.12 * s); box(-P.HX, -P.HZ, P.HX, P.HZ); line(0, -P.HZ, 0, P.HZ); ring(0, 0, P.CIRC * s); g.stroke(); const a = Math.acos(clamp((P.BOXX - P.SPOT) / P.CIRC, -1, 1));
    for (const e of [-1, 1]) { const inner = (d: number, z: number) => box(Math.min(e * P.HX, e * (P.HX - d)), -z, Math.max(e * P.HX, e * (P.HX - d)), z); inner(P.BOXX, P.BOXZ); inner(P.SIXX, P.SIXZ); inner(-P.GD, P.GW); ring(e * (P.HX - P.SPOT), 0, 0.2 * s); g.stroke(); const m = e > 0 ? Math.PI : 0; ring(e * (P.HX - P.SPOT), 0, P.CIRC * s, m - a, m + a); g.stroke(); }
    const dir = f.v(r, 'dir') || 1, tag = 12 * k; for (const t of [0, 1]) { const d = t ? -dir : dir, n = f.head.clubs[t].short; text(d > 0 ? `${n} →` : `← ${n}`, X((-d * P.HX) / 2), Y(-P.HZ) - tag, tag, '#ffffffc0'); }
    // ---- what the match camera had in its picture
    if (this.eye && f.v(r, 'fov') > 0) { g.beginPath(); for (const [x, z] of this.seen(r)) g.lineTo(X(x), Y(z)); g.closePath(); g.fillStyle = '#ffffff0d'; g.fill(); g.setLineDash([5 * k, 5 * k]); g.lineWidth = k; g.strokeStyle = '#ffffff66'; g.stroke(); g.setLineDash([]); }
    // ---- the way of the ball; a jump means that everybody has been put somewhere else
    g.lineWidth = Math.max(1.5 * k, 0.16 * s); g.strokeStyle = '#ffffff'; for (let i = Math.max(1, r - TRAIL); i <= r; i++) { const x0 = f.v(i - 1, 'bx'), z0 = f.v(i - 1, 'bz'), x1 = f.v(i, 'bx'), z1 = f.v(i, 'bz'); if (Math.hypot(x1 - x0, z1 - z0) > 3) continue; g.globalAlpha = 0.55 * (1 - (r - i) / TRAIL); line(x0, z0, x1, z1); } g.globalAlpha = 1;
    // ---- referee and assistants
    for (let i = 0; i < 3; i++) { ring(f.v(r, `r${i}.x`), f.v(r, `r${i}.z`), Math.max(4 * k, 0.45 * s)); g.fillStyle = '#e9ff3a'; g.fill(); g.lineWidth = k; g.strokeStyle = '#0d1016'; g.stroke(); }
    // ---- the men
    const R = Math.max(8 * k, 0.95 * s), owner = f.v(r, 'owner'), target = f.v(r, 'target'), mine = f.head.seats.map((_, i) => f.v(r, `s${i}.man`)), focus = this.focus();
    for (let i = 0; i < 22; i++) {
      const p = `p${i}.`, out = f.v(r, p + 'out'); if (out > 1) continue; const c = f.head.clubs[i < 11 ? 0 : 1], gk = !(i % 11), x = f.v(r, p + 'x'), z = f.v(r, p + 'z'), px = X(x), py = Y(z), F = f.v(r, p + 'face'), sx = Math.sin(F), sy = Math.cos(F), seat = mine.indexOf(i), to = f.v(r, p + 'to'); g.globalAlpha = out ? 0.45 : 1;
      if (f.word(r, p + 'kick') && !f.v(r, p + 'done') && to >= 0) { g.setLineDash([4 * k, 6 * k]); g.lineWidth = 1.5 * k; g.strokeStyle = '#ffffffb0'; line(x, z, f.v(r, `p${to}.x`), f.v(r, `p${to}.z`)); g.setLineDash([]); }
      g.lineWidth = 2 * k; g.strokeStyle = '#ffffff99'; line(x, z, x + f.v(r, p + 'vx') * 0.4, z + f.v(r, p + 'vz') * 0.4);      // where he will be in 0.4 s
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(px + sx * R * 1.55, py + sy * R * 1.55); g.lineTo(px + sy * R * 0.62 + sx * R * 0.8, py - sx * R * 0.62 + sy * R * 0.8); g.lineTo(px - sy * R * 0.62 + sx * R * 0.8, py + sx * R * 0.62 + sy * R * 0.8); g.closePath(); g.fill();      // the way he faces
      ring(x, z, R); g.fillStyle = gk ? c.gk : c.shirt; g.fill(); g.lineWidth = (seat >= 0 ? 3 : i === owner ? 2.6 : 1.2) * k; g.strokeStyle = seat >= 0 ? OWN[seat] : '#ffffff'; g.stroke();
      if (i === owner) { ring(x, z, R * 1.32); g.lineWidth = 1.6 * k; g.strokeStyle = '#ffffff'; g.stroke(); } if (i === target || i === focus) { ring(x, z, R * 1.6); g.setLineDash(i === target ? [3 * k, 4 * k] : []); g.lineWidth = 1.2 * k; g.strokeStyle = '#ffffffb0'; g.stroke(); g.setLineDash([]); }
      g.fillStyle = gk ? c.gkNumber : c.number; g.font = `${R * 1.15}px ${BIG}`; g.fillText(String(c.men[i % 11].num), px, py + R * 0.06);
      const st = f.word(r, p + 'state'), say = [seat >= 0 ? `P${seat + 1}` : '', seat >= 0 || i === owner || i === focus ? c.men[i % 11].name : ''].filter(Boolean).join(' '); if (say) text(say, px, py - R * 1.75 - tag * 0.4, tag, seat >= 0 ? OWN[seat] : '#ffffff'); if (st && st !== 'move' && st !== 'emote') text(this.T.kinds[f.word(r, p + 'kick')] ?? this.T.states[st] ?? st, px, py + R * 1.75 + tag * 0.4, tag * 0.92, '#dbe4ff');
    }
    // ---- the ball: its place on the grass, and as far above it as it was in the air
    g.globalAlpha = 1; const gx = X(bx), gy = Y(bz), up = gy - Math.max(0, by - 0.125) * s, q = Math.max(4 * k, 0.32 * s); if (gy - up > 1) { g.fillStyle = '#00000070'; g.beginPath(); g.ellipse(gx, gy, q, q * 0.6, 0, 0, 7); g.fill(); g.lineWidth = k; g.strokeStyle = '#ffffffb0'; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx, up); g.stroke(); }
    g.beginPath(); g.arc(gx, up, q, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.6 * k; g.strokeStyle = '#0a1230'; g.stroke(); if (by > 0.4) { g.textAlign = 'left'; text(`${by.toFixed(1)} m`, gx + q * 1.6, up, tag, '#ffffff'); g.textAlign = 'center'; }
  }
  /** the four corners of the picture on the grass, no further than 160 m away */
  private seen(r: number): [number, number][] {
    const v = (c: string) => this.f.v(r, c), dx = v('dx'), dy = v('dy'), dz = v('dz'), l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l, ux = -rz * dy, uy = rz * dx - rx * dz, uz = rx * dy, tv = Math.tan((v('fov') * Math.PI) / 360), th = tv * v('aspect');
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = dx + rx * th * a + ux * tv * b, y = dy + uy * tv * b, z = dz + rz * th * a + uz * tv * b, far = 160 / (Math.hypot(x, z) || 1), t = y < -1e-3 ? Math.min(far, v('cy') / -y) : far; return [v('cx') + x * t, v('cz') + z * t]; });
  }
  /** the time axis: how high the ball was, what happened, the marked moment and where we are */
  private time() {
    const { f, row } = this, H = f.head, { g, w, h, k } = fit(this.axis), pad = 10 * k, X = (r: number) => pad + (r / Math.max(1, H.rows - 1)) * (w - 2 * pad), base = h - 16 * k, bar = (r: number, y0: number, y1: number, c: string, t: number) => { g.fillStyle = c; g.fillRect(X(r) - (t * k) / 2, y0, t * k, y1 - y0); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.beginPath(); g.moveTo(X(0), base); for (let r = 0; r < H.rows; r++) g.lineTo(X(r), base - (f.v(r, 'by') / this.top) * (base - 14 * k)); g.lineTo(X(H.rows - 1), base); g.closePath(); g.fillStyle = '#ffffff26'; g.fill(); g.fillStyle = '#ffffff40'; g.fillRect(pad, base, w - 2 * pad, k);
    g.font = `600 ${10.5 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (let r = H.mark % H.fps; r < H.rows; r += H.fps) { const s = (r - H.mark) / H.fps; bar(r, base, base + (s % 5 ? 3 : 6) * k, '#ffffff80', 1); if (s && !(s % 5)) { g.fillStyle = '#ffffffb0'; g.fillText(signed(s, 0), X(r), h - 2 * k); } }
    for (const [r, e] of H.events) if (TICKS[e]) bar(r, base - (e === 'goal' ? base - 14 * k : 12 * k), base, TICKS[e], e === 'goal' ? 3 : 1.6);
    const from = this.begins?.(row) ?? -1; if (from >= 0) { g.fillStyle = '#ff7a6a59'; g.fillRect(X(Math.min(from, row)), 14 * k, X(Math.max(from, row)) - X(Math.min(from, row)), base - 14 * k); /* what is left out */ bar(from, 12 * k, base + 3 * k, '#7dffa6', 3); g.beginPath(); g.moveTo(X(from), base - 13 * k); g.lineTo(X(from) + 10 * k, base - 7 * k); g.lineTo(X(from), base - k); g.closePath(); g.fillStyle = '#7dffa6'; g.fill(); }
    bar(H.mark, 12 * k, base + 3 * k, '#ffc531', 2); g.fillStyle = '#ffc531'; g.fillText('F8', clamp(X(H.mark), 14 * k, w - 14 * k), 10 * k); bar(row, 12 * k, h - 12 * k, '#ffffff', 2.4); g.beginPath(); g.arc(X(row), 15 * k, 4.5 * k, 0, 7); g.fillStyle = '#ffffff'; g.fill();
  }

  // ------------------------------------------------------------------ the words
  /** what one person had in his hands */
  private person(i: number) {
    const T = this.T, name = make('h4', ''), dot = make('i'), keys = this.f.head.keys.map((k) => make('kbd', '', T.keys[k] ?? k)), sprint = make('kbd', '', T.sprint), bar = make('i'); name.style.color = OWN[i]; this.people.push({ name, stick: dot, keys, sprint, bar });
    return make('section', 'mkb-card', name, make('div', 'mkb-hand', make('div', 'mkb-stick', dot), make('div', 'mkb-keys', ...keys, sprint, make('div', 'mkb-bar', bar))));
  }
  /** the man whose numbers are shown: whoever has been clicked, else the one on the ball */
  private focus() { const f = this.f, r = this.row; return this.picked >= 0 ? this.picked : [f.v(r, 'owner'), f.v(r, 'target'), f.v(r, 'last')].find((i) => i >= 0) ?? -1; }
  private words() {
    const { f, row: r, T, facts: F } = this, H = f.head, v = (c: string) => f.v(r, c), kmh = (x: number, z: number, y = 0) => `${(Math.hypot(x, y, z) * 3.6).toFixed(0)} km/h`, phase = f.word(r, 'phase'), set = f.word(r, 'set'), pens = v('pens0') >= 0 ? ` · ${T.pens} ${v('pens0')}-${v('pens1')}` : '';
    write(this.score, `${H.clubs[0].name} ${v('score0')} - ${v('score1')} ${H.clubs[1].name}`); write(this.sec, `${signed(f.sec(r))} ${T.second}`); write(this.now, `${T.period[v('period') - 1] ?? ''} ${f.clock(r)}' · ${T.phases[phase] ?? phase}${set ? ` · ${T.kinds[set] ?? set}` : ''}${pens} · ${T.frame} ${r + 1}/${H.rows}`);
    write(F.owner, f.name(v('owner')) || T.free); write(F.last, f.name(v('last')) || '–'); write(F.to, f.name(v('target')) || (v('shot') >= 0 ? T.shot : '–')); write(F.speed, kmh(v('bvx'), v('bvz'), v('bvy'))); write(F.height, `${v('by').toFixed(2)} m`);
    this.people.forEach((q, i) => { const s = `s${i}.`, down = v(s + 'down'), hit = v(s + 'pressed'), up = v(s + 'released'); write(q.name, `P${i + 1} · ${f.name(v(s + 'man')) || '–'}`); q.stick.style.transform = `translate(${(v(s + 'mx') * 88).toFixed(0)}%,${(v(s + 'mz') * 88).toFixed(0)}%)`; q.keys.forEach((e, n) => { e.className = hit & (1 << n) ? 'hit' : down & (1 << n) ? 'on' : up & (1 << n) ? 'up' : ''; }); q.sprint.className = v(s + 'sprint') ? 'on' : ''; q.bar.style.transform = `scaleX(${clamp(v(s + 'charge'), 0, 1)})`; });
    const i = this.focus(), p = `p${i}.`, st = f.word(r, p + 'state'), kick = f.word(r, p + 'kick'); write(F.who, f.name(i) || '–'); write(F.state, i < 0 ? '–' : [T.states[st] ?? st, f.word(r, p + 'clip'), `${v(p + 't').toFixed(2)} ${T.second}`].filter(Boolean).join(' · ')); write(F.move, i < 0 ? '–' : `${kmh(v(p + 'vx'), v(p + 'vz'))} · (${v(p + 'x').toFixed(1)}, ${v(p + 'z').toFixed(1)})${v(p + 'run') ? ` · ${T.sprint}` : ''}`); write(F.kick, kick ? `${T.kinds[kick] ?? kick} · ${T.pct(Math.round(v(p + 'power') * 100))}${f.name(v(p + 'to')) ? ` → ${f.name(v(p + 'to'))}` : ''}` : '–');
    let n = H.events.length; while (n && H.events[n - 1][0] > r) n--; const from = Math.max(0, n - this.log.length); this.log.forEach((e, k) => { const t = from + k < n ? H.events[from + k] : null; write(e, t ? `${signed(f.sec(t[0]))}  ${f.tell(t, T)}` : ''); e.className = t && t[0] === r ? 'now' : ''; });
    const [play, , , , , , rate, near, eye] = this.buttons; write(play, this.playing ? T.stop : T.play); write(rate, `${T.rate} ×${RATES[this.rate]}`); write(near, this.near ? T.whole : T.near); eye.classList.toggle('on', this.eye);
  }
}
