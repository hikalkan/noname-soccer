// node --experimental-transform-types tools/commandfeel.ts [örnek] - bir tuşun yolu: basıştan oyuncuya, oyuncudan topa kaç kare geçiyor, hangi basış neden boşa gidiyor, hangisi istenmeyen bir şeye dönüşüyor?
// Gerçek klavye ve kumanda (Controls), gerçek maç (Sim, hep 1/60 s). Sayılar 60 Hz kare; 0 = tuşun okunduğu kare. "a/b/c" = ortanca / onda dokuzu / en kötüsü, tek sayı = hepsi aynı.
// giriş = basış → oyun komutu aldı; hareket = bırakış → beden vuruşa geçti; dönüş = kalçanın gerektirdiği en kısa süre; topa = topa yetişme; gecikme = bu ikisiyle açıklanamayan bekleme; çıkış = bacak salındı → top ayaktan ayrıldı
// 1 hücum komutları  2 ok ve depar  3 top gelmeden hazır edilen komut, son anda dönen ok  4 parmakların kalkış sırası, kısacık dokunuş  5 savunma  6 top sahibi değişirken  7 kayarak kazanılan top  8 gecikmeli gözle oynanan maçlar  9 topu tutan kaleci ve Q
// Kırmızı yalnız mantık hatasıdır: süreler için sınır yok, tasarlanmış iptaller hata sayılmaz. Maçlarda yutulan basış eski tanımıyla da sayılır: ondan yalnız yutulmadığı kanıtlanan (komutu arkadaş oynadı, ya da kaleciye Q ve tuşsuz ikiz maç aynı) düşer. Vuruşa dönen savunma basışı da öyle: yalnız tuşsuz ikiz maçta da aynı karede aynı vuruş çıkıyorsa düşer. Topu yeni kaptıranın hamlesi de: ham sayısı hep yazılır, ondan yalnız tuşsuz ikiz sahnesi son kareye kadar aynı olan düşer. Her örneğin adı onu yeniden oynatır (son satırlara bakın). Kırmızı varsa çıkış kodu 1
import { Controls, KEYS, PAD } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, KickKind, Pl } from '../src/game/types.ts';

type Dev = 'kb' | 'pad'; type Cmd = 'S' | 'W' | 'D' | 'A' | 'Q' | 'E'; type Way = readonly [number, number];
const DT = 1 / 60, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), started = performance.now();
/** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0.2 s): oyun da adam değiştirmede ve kaybedilen topta aynı süreyi tanır */
const SEEN = 12;
/** kalça bu kadar açıkken bacak salınabilir (radyan) ve beden en çok bu hızla döner (radyan/s): dönüşün meşru payı bunlardan çıkar */
const OPEN: Partial<Record<KickKind, number>> = { pass: 1.5, through: 1.4, lob: 1.2, cross: 1.2, clear: 1.2, chip: 1, shot: 1.1 }, SPIN = 10;
/** hamlenin menzili, m (Sim.tackle): daha uzaktan basılan sessizce boşa gider */
const REACH = 2.7;

// ------------------------------------------------------------------ eller
const ears: Record<string, (e: object) => void> = {}; let plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => { ears[type] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const BUTTON: Record<'att' | 'def', Partial<Record<Cmd, number>>> = { att: { S: 0, W: 0, D: 2, A: 3, Q: 4, E: 5 }, def: { D: 0, A: 2, Q: 4 } };
const ARROWS: readonly [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];
/** hücumda basılan tuş topsuzken bir hamle de demek mi (core/input.ts) */
const twofold = (cmd: Cmd, dev: string) => (dev === 'kb' ? KEYS['Key' + cmd] : PAD[BUTTON.att[cmd]!]).some((a) => a === 'tackle' || a === 'slide');
/** bir örnek yeniden oynatılırken yazılanlar */ let film: string[] | null = null;

/** Tek kişi, bir aygıt, bir maç. Yerler ve oklar hücum yönüne göredir: x ileri, z sağ; d = -1 iken her şey yarım tur döner */
class Game {
  S: Sim; C: Controls; dev: Dev; d: 1 | -1; n = 0; ev: Ev[] = []; hz = 60; full: boolean; private pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; private held = new Set<string>(); private last = '';
  constructor(dev: Dev, d: 1 | -1, seed: number, level = 0.76, full = false) {
    this.dev = dev; this.d = d; this.full = full; plugged = dev === 'pad' ? [this.pad] : []; const S = (this.S = new Sim({ half: full ? 45 : 6000, difficulty: level, seed, human: true }, [0.8, 0.8])), C = (this.C = new Controls()); C.ball = () => S.me.onBall; C.poll(DT); C.used(); if (full) { S.setPhase('kickoff'); return; }
    S.dir = [d, d > 0 ? -1 : 1]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; }
    for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) this.put(t * 11 + i, t ? 48.5 : -48.5, z).cool = 99;      // köşelerde duran dört kişi: kimse ofsayt kalmasın
  }
  /** `deg` = hücum yönünden sağa doğru baktığı açı, `live` = bilgisayar onu oynatır, yoksa yerinde durur */
  put(id: number, x: number, z: number, deg = 0, v = 0, live = false): Pl {
    const { S, d } = this, p = S.ps[id], c = Math.cos((deg * Math.PI) / 180) * d, s = Math.sin((deg * Math.PI) / 180) * d; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * d, vx: v * c, vz: v * s, face: Math.atan2(c, s), think: live ? 0 : 1e9 }); Object.assign(S.plan[id], { x: p.x, z: p.z, run: false }); return p;
  }
  give(p: Pl) { const { S } = this, b = S.ball; S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); b.vx = p.vx; b.vz = p.vz; b.lastTeam = p.team; S.gain(p); p.ownT = 1; S.sinceKick = 1; S.events.length = 0; }
  private fire(code: string, on: boolean) { if (on === this.held.has(code)) return; if (on) this.held.add(code); else this.held.delete(code); ears[on ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} }); }
  key(cmd: Cmd, on: boolean, def = false) { if (this.dev === 'kb') { this.fire('Key' + cmd, on); return; } const i = BUTTON[def ? 'def' : 'att'][cmd]!; Object.assign(this.pad.buttons[i], { pressed: on, value: +on }); if (on) this.held.add('Pad' + i); else this.held.delete('Pad' + i); }
  arrow([x, z]: Way) { const l = hyp(x, z) || 1, u = (x / l) * this.d, w = (z / l) * this.d; if (this.dev === 'pad') { this.pad.axes[0] = u; this.pad.axes[1] = w; } else for (const [k, a, b] of ARROWS) this.fire(k, u * a + w * b > 0.38); }
  /** p'den bir yere doğru */ to(p: Pl, q: { x: number; z: number }): Way { return [(q.x - p.x) * this.d, (q.z - p.z) * this.d]; }
  step() {
    const { S, C, n } = this, polls = this.hz === 30 ? 1 - (n % 2) : this.hz === 144 ? 2 + (n % 5 & 1) : 1; for (let i = 0; i < polls; i++) C.poll(1 / this.hz); if (!this.full) S.refs[0].x = -70; S.step(DT, C.I); C.used(); this.n++; this.ev = S.events.splice(0); if (film) this.tell(film);
  }
  run(n: number, each?: () => void) { for (let i = 0; i < n; i++) { each?.(); this.step(); } }
  /** ancak bir şey değişince bir satır */
  private tell(out: string[]) {
    const { S } = this, p = S.ctrl, b = S.ball, o = b.owner, who = (q: Pl) => (q === p ? 'ben' : `${q.team ? 'rakip' : 'biz'}${q.idx}`), acts = this.ev.flatMap((e) => (/^(juke|bounce|trap|playon)$/.test(e.e) || (e.e === 'touch' && e.p === o) /* topu sürüyor */ ? [] : 'p' in e && typeof e.p === 'object' ? [`${who(e.p)}:${e.e}${'kind' in e ? ' ' + e.kind : ''}`] : [e.e])), now = [[...this.held].join('+') || '-', `ben${p.idx} ${p.state}${p.kick ? ` ${p.kick.kind}${p.kick.done ? '' : p.t < 0 ? ' hazırlanıyor' : ' salınıyor'}` : ''}`, `top ${o ? who(o) : 'boş'}`, S.me.charging && `çubuk ${S.me.charging}`, S.me.buf && `bekleyen ${S.me.buf.kind}`, ...acts].filter(Boolean).join(' | ');
    if (now !== this.last) out.push(`      kare ${String(this.n - 1).padStart(4)}  ${now}  (top ${hyp(b.x - p.x, b.z - p.z).toFixed(1)} m${b.y > 0.5 ? `, ${b.y.toFixed(1)} m yüksekte` : ''})`); this.last = now;
  }
}

// ------------------------------------------------------------------ bir komutun yolu
interface Take {
  id: string; /** sahne kurulamadı: sayılmaz */ void?: boolean; /** kareler, -1 = hiç; `start` = vuruş basıştan kaç kare sonra başladı */ see: number; go: number; start: number; legit: number; reach: number; wait: number; swing: number; out: number;
  /** ne oldu, kime gitti, şutta ok hangi köşeyi söyledi ve top hangisine yola çıktı (hücum yönünde sağ = +) */ kind: string; to: string; az: number; side: number; /** neden boşa gitti */ lost: string; /** istenmeyen eylemler */ odd: string[]; /** top ayağındayken yutuldu */ mute: boolean; /** bırakılan komut topu kaç kare bekledi, -1 = hiç */ kept: number; /** aileye özgü sayı */ x: number;
}
const blank = (): Take => ({ id: '', see: -1, go: -1, start: -1, legit: 0, reach: 0, wait: 0, swing: -1, out: -1, kind: '', to: '', az: 0, side: 0, lost: '', odd: [], mute: false, kept: -1, x: -1 }), nothing = (why = ''): Take => ({ ...blank(), void: true, lost: why }), name = (p: Pl | null | undefined) => (p ? String(p.idx) : 'kimse');
const KINDS: Record<Cmd, RegExp> = { S: /^(pass|header|gkthrow)$/, W: /^(through|header|gkthrow)$/, D: /^(shot|clear|volley|header|bicycle|gkkick)$/, A: /^(cross|lob|chip|header|gkthrow|gkkick)$/, Q: /^trick$/, E: /^$/ };
/** hamle topa yetişir mi: sahibinin gittiği yere göre, oyunun baktığı gibi */
const range = (S: Sim, p: Pl) => { const b = S.ball, o = b.owner, at = (v: number, w: number) => 0.16 * (o ? 0.3 * v + 0.7 * w : 0); return hyp(b.x + at(b.vx, o?.vx ?? 0) - p.x, b.z + at(b.vz, o?.vz ?? 0) - p.z); };
/** basılan bir tuş neden hiçbir şey yapmaz: basıldığı andaki duruma göre, '' = bilinen bir nedeni yok */
function silent(S: Sim, p: Pl, cmd: Cmd, def: boolean): string {
  const o = S.ball.owner; if (S.phase !== 'play') return 'oyun durdu'; if (!def) return cmd !== 'Q' ? '' : o !== p ? 'top ayağında değil' : p.state !== 'move' ? `beden meşgul (${p.state})` : p.trickCd > 0 ? 'çalım dinleniyor' : S.ball.y > 0.4 ? 'top havada' : ''; if (cmd === 'Q') return S.me.next ? 'açıklanamadı' : 'verilecek adam yok'; if (p.state !== 'move') return `beden meşgul (${p.state})`;
  if (!o) return 'top sahipsiz'; if (!o.team) return 'top bizde'; if (S.inHands(o)) return 'kaleci elinde'; if (p.cool > 0.1) return 'önceki hamlenin soğuması'; return cmd === 'D' && range(S, p) > REACH ? 'menzil dışı' : 'açıklanamadı';
}
/** Kaleci çalım yapmaz, oyunun kuralı bu (tricks.ts, perform): ondaki Q ne "yutuldu" ne de başka bir nedenle boşa gitmiş sayılır, hiçbir şeyi değiştirmediği ayrıca kanıtlanır. Saha oyuncusuna hiç uygulanmaz */
const barred = (S: Sim, p: Pl, cmd: Cmd, def: boolean) => !def && cmd === 'Q' && !p.idx && S.ball.owner === p && S.phase === 'play';
/** bütün sahanın bir karesi tek sayıda: ikiz oyunlar aynı kaldıkça aynı sayıları verir */
const mark = (S: Sim) => { let h = S.ctrl.id; const mix = (x: number) => { h = (Math.imul(h, 31) + Math.round(x * 1e6)) | 0; }, b = S.ball; for (const p of S.ps) { mix(p.x); mix(p.z); mix(p.face); mix(p.t); } for (const x of [b.x, b.y, b.z, b.owner ? b.owner.id : -1, S.me.charge, S.me.buf ? 1 : 0]) mix(x); return h; };
/** Adamın, topun ve bütün oyunun bir karesi; `komut` = oyunun tuşlardan top için anladığı. Basışın en küçük payı bile bir başlığı tuşsuz ikizinkinden ayırır */
type Row = Record<'komut' | 'hareket' | 'niyet' | 'top' | 'vurus', string>;
const row = ({ S, C: { I }, ev }: Game, id: number): Row => {
  const p = S.ps[id], b = S.ball; return {
    komut: S.me.wants, hareket: [mark(S), S.rng.s, S.ctrl.id, p.state, p.clip, p.vx, p.vz, p.wx, p.wz, I.mx, I.mz, I.sprint].join(' '), niyet: `${S.me.hunts} ${JSON.stringify(p.kick, (k, v) => (k === 'target' ? v?.id : v))}`,
    top: [b.vx, b.vy, b.vz, b.target?.id].join(' '), vurus: ev.flatMap((e) => (e.e === 'kick' && e.p === p ? [`${e.kind} ${e.v?.toFixed(1)} m/s`] : [])).join(),
  };
};
/** Vuruşta basışın payı, ikisi de basıştan vuruşun karesine kadar: ikizinden ilk ayrıldığı ya da bir komutun beklediği kare ve başlığı. `why` boşsa pay yok, vuruş kendiliğinden çıktı */
function owed(run: Row[], twin: Row[]): { t: number; why: string } {
  for (let t = 0; t < run.length; t++) { const why = (Object.keys(run[t]) as (keyof Row)[]).find((k) => run[t][k] !== twin[t]?.[k]) ?? (run[t].komut && 'komut'); if (why) return { t, why }; }
  return { t: -1, why: run.at(-1)?.vurus ? '' : 'vuruş yok' };
}
interface Order { def?: boolean; /** ok, basıştan beri geçen kareye göre */ way?: (t: number) => Way; limit?: number; /** ilk tepkiden sonra bu kadar kare daha oynanır */ after?: number; /** her karenin sonunda bakar */ watch?: () => void }
/** Tuşa basar, `hold` kare tutar (0 = iki kare arasında dokunuş) ve olanı yazar */
function command(g: Game, me: Pl, cmd: Cmd, hold: number, o: Order = {}): Take {
  const { S } = g, T = blank(), def = !!o.def, plays = !def && cmd !== 'Q'; let why = silent(S, me, cmd, def), swing = -1, turn = 0, rest = 0, own = 0, had = false, came = -1, was = me.state, stop = o.limit ?? hold + 100; film?.splice(0, film.length - 2);      // basıştan öncesinden iki satır yeter
  for (let t = 0; t < stop; t++) {
    if (o.way) g.arrow(o.way(t)); if (!t) g.key(cmd, true, def); if (t === hold) g.key(cmd, false, def);
    const k = me.kick, waits = k && !k.done && me.t < 0; if (waits) {
      const open = OPEN[k.kind] ?? 1.5, off = k.heel ? 0 : Math.abs(wrap(me.aim - me.face)); if (!T.legit && !turn && !rest) T.legit = Math.ceil((Math.max(0, off - open) / SPIN) * 60); if (off > open) turn++; else if (hyp(S.ball.x - me.x, S.ball.z - me.z) > 0.9 || S.ball.y > 0.6) T.reach++; else rest++;
    }
    const man = S.ctrl; g.step(); o.watch?.(); if (!t && def && g.ev.some((e) => e.e === 'beat')) why = 'o karede çalım yedi'; const c = S.me, b = S.ball, mine = b.owner === me; if (t >= hold && c.buf) T.kept = t - hold; if (t >= hold && mine && me.state === 'move') own++;
    if (me.kick && T.go < 0) { T.start = t; T.go = Math.max(0, t - hold); T.az = me.kick.az * g.d; T.to = name(me.kick.target); } if (me.kick && me.t >= 0 && swing < 0) swing = t;
    const begun = me.state !== was ? me.state : ''; was = me.state; if (begun === 'charge' || begun === 'slide' || begun === 'trick') { T.kind ||= begun; if (begun !== (def ? (cmd === 'D' ? 'charge' : 'slide') : cmd === 'Q' ? 'trick' : '')) T.odd.push(begun); }
    if (def && cmd === 'Q' && S.ctrl !== man) T.kind ||= 'man'; if (def && cmd === 'D' && c.hunts) T.kind ||= 'hunt'; if (!def && T.out < 0 && !me.kick && (b.owner?.team ? t >= hold : had && !mine && !c.buf && !c.charging) && !g.ev.some((e) => e.e === 'kick' && e.p === me)) { own = 0; break; } if (mine && !had) { had = true; came = t; }      // top gitti: gerisi bu komutun işi değil
    if (T.see < 0 && (def ? T.kind : cmd === 'E' ? me.run : cmd === 'Q' ? T.kind : c.charging || c.buf || me.kick)) { T.see = t; if (o.after !== undefined) stop = Math.max(hold + 1, t + o.after); }
    for (const e of g.ev) if (e.e === 'kick' && e.p === me) { T.out = t; T.swing = t - swing; T.kind = e.kind; T.side = (b.z + (b.vz * (S.goalX(0) - b.x)) / (b.vx || 1)) * g.d; if (!def && !KINDS[cmd].test(e.kind)) T.odd.push(e.kind); }
    if (T.out >= 0 && t >= hold) break; if (cmd === 'Q' && !def && T.kind && t >= hold) break; if (plays && T.go >= 0 && !me.kick && T.out < 0) { T.mute = mine; break; } if (S.phase !== 'play') break;
  }
  g.key(cmd, false, def); T.wait = Math.max(0, turn - T.legit) + rest; T.legit = Math.min(T.legit, turn);
  if (def) { if (!T.kind) T.lost = why; return T; } if (cmd === 'Q' ? T.kind : T.out >= 0) return T; if (own > 15 && !why) T.mute = true;
  const b = S.ball; T.kind = ''; T.lost = S.phase !== 'play' ? 'oyun durdu' : why ? why : T.mute ? 'top ayağındayken yutuldu' : b.owner?.team ? 'top kaptırıldı' : T.kept >= 0 && (!had || came > hold + T.kept + 1) ? 'top gelmeden süresi doldu' : had ? 'top ayaktan açıldı' : 'duyulmadı'; return T;
}
/** bırakılan komut en az bu kadar kare bekler (Control.buf, 1.1 s): daha erken ve rakip almadan silinirse yutulmuştur */
const KEEPS = 60;
/** Tuşa basar ve komutu adam değişse de izler: topu kim aldıysa ve onu biz oynuyorsak komut onundur. `to` = vuran, `x` = top ona geldikten (sonra bırakıldıysa bırakıştan) kaç kare sonra vurdu */
function passOn(g: Game, cmd: Cmd, hold: number, way: Way): Take {
  const { S } = g, T = blank(); let at = -1, idle = 0; film?.splice(0, film.length - 2);
  for (let t = 0; t < hold + 130; t++) {
    g.arrow(way); if (!t) g.key(cmd, true); if (t === hold) g.key(cmd, false); const who = S.ctrl; g.step(); const o = S.ball.owner, c = S.ctrl, held = !!S.me.wants; if (held && T.see < 0) T.see = t; if (held && t >= hold) T.kept = t - hold; if (o === c && at < 0) at = t;
    for (const e of g.ev) if (e.e === 'kick' && (e.p === who || e.p === c)) { T.out = t; T.kind = e.kind; T.to = name(e.p); T.x = t - Math.max(at, hold); if (!KINDS[cmd].test(e.kind)) T.odd.push(e.kind); return T; }
    if (o?.team || S.phase !== 'play') { T.lost = o?.team ? 'top kaptırıldı' : 'oyun durdu'; return T; }
    if (o === c && c.state === 'move' && t >= hold && !held && !c.kick && ++idle > 15) { T.mute = T.kept < KEEPS || at <= hold + T.kept + 1; T.lost = T.mute ? 'top ayağındayken yutuldu' : 'top gelmeden süresi doldu'; return T; }
  }
  T.lost = 'top gelmedi'; return T;
}

// ------------------------------------------------------------------ sahneler: adı = aile/eksenler, aynı ad hep aynı sahne
interface Family { axes: readonly (readonly string[])[]; play: (a: string[], seed: number) => Take }
const DEVS = ['kb', 'pad'], SIDES = ['sag', 'sol'], side = (s: string) => (s === 'sag' ? 1 : -1), DEG: Record<string, number> = { kale: 0, kenar: 90, ters: 180 }, FACE: Record<string, Way> = { kale: [1, 0], kenar: [0, 1], ters: [-1, 0] }, REST: Way = [0, 0];
const HOLD: Record<Cmd, number> = { S: 6, W: 6, D: 16, A: 14, Q: 4, E: 30 }, holds = (c: Cmd, dev: string) => (c === 'W' && dev === 'pad' ? 17 /* kumandada ara pası = uzun A */ : HOLD[c]);
/** şut 19 m'den, orta kanattan, kalanı orta sahadan, her örnekte biraz başka yerden; arkadaşlar dört yanda durur */
function field(dev: string, way: string, cmd: Cmd, seed: number) {
  const g = new Game(dev as Dev, side(way), seed), R = new Rng(seed), [u0, w0] = cmd === 'D' ? [31, 4] : cmd === 'A' ? [34, 20] : [-4, 2], x = u0 + R.range(-1, 1), z = w0 + R.range(-1, 1), mates: Way[] = cmd === 'A' ? [[44, -3], [40, 4], [24, 14]] : cmd === 'D' ? [[38, -9], [24, 14], [20, -6]] : [[x + 13, z + 1], [x + 1, z + 13], [x + 1, z - 13], [x - 12, z]]; mates.forEach(([u, w], i) => g.put([9, 7, 10, 6][i], u, w, 180)); return { g, x, z };
}
const known = new Map<string, number>();
/** sahnenin tuşsuz provası: adı başına bir kez oynanır, filme girmez */
const rehearse = (scene: string, f: () => number) => { let x = known.get(scene); if (x === undefined) { const keep = film; film = null; known.set(scene, (x = f())); film = keep; } return x; };
/** bir şeyin olduğu kare, -1 = olmadı */
const when = (g: Game, limit: number, hit: () => boolean, each?: () => void) => { for (let i = 0; i < limit; i++) { each?.(); g.step(); if (hit()) return g.n; } return -1; };
/** pas verildi, `me` onu alacak; rakip varsa üç metre ötede */
function incoming(dev: string, way: string, cmd: Cmd, foe: string, seed: number) { const { g, x, z } = field(dev, way, cmd, seed), me = g.put(8, x, z, 180), pal = g.put(5, x - 12, z + 4); if (foe === 'rakip') g.put(14, x + 3, z - 1.5, 180, 0, true); g.give(pal); g.S.startKick(pal, 'pass', 0.3, 0, 0, me); return { g, me }; }
/** ne zaman geliyor: aynı pas, aynı ok, tuşsuz */
const arrival = (first: Way, ...a: Parameters<typeof incoming>) => { const { g, me } = incoming(...a); return when(g, 120, () => g.S.ball.owner === me, () => g.arrow(first)); };
/** rakip topla bizim kaleye koşar, biz `m` metre önünde, yanında ya da arkasındayız */
function defend(dev: string, way: 1 | -1, m: number, at: string, seed: number) {
  const g = new Game(dev as Dev, way, seed), foe = g.put(20, 6, 2, 180, 5, true), me = at === 'onden' ? g.put(8, 6 - m, 2, 0) : at === 'yandan' ? g.put(8, 6, 2 + m, 180, 5) : g.put(8, 6 + m, 2, 180, 5.5); g.put(6, -12, 8); g.S.me.man = me; g.give(foe); return { g, me, foe, chase: () => g.arrow(g.to(me, g.S.ball)) };
}
/** rakip topla gelir, biz A ile kayıp sökeriz; `pals` = yakında duran arkadaşlar. `x` = topun söküldüğü kare, `till` verilirse oraya kadar oynanır */
function slid(dev: string, way: string, no: number, pals: readonly Way[], till?: number) {
  const s = defend(dev, side(way), 1.6 + 0.15 * no, no % 2 ? 'yandan' : 'onden', no * 31), each = () => { s.chase(); if (s.g.n === 4) s.g.key('A', true, true); if (s.g.n === 10) s.g.key('A', false, true); }; pals.forEach(([u, w], i) => s.g.put([9, 7][i], u, w, 180, 0, true));
  return { ...s, x: when(s.g, till ?? 50, till === undefined ? () => s.g.ev.some((e) => e.e === 'steal' && e.p === s.me) : () => false, each) };
}
/** Top el değiştirir. pas = rakibin pası üstümüze gelir, hamle = kendi hamlemiz topu söker, kaptirdim = ayağımızdaki topu rakip alır, yakin ve uzak = bize yuvarlanan topu rakip hemen önümüzde ya da birkaç metre ötede keser. `x` = topun eski sahibinden çıktığı kare */
function turnover(what: string, dev: string, seed: number, till?: number) {
  const way = seed % 2 ? 1 : -1; let g: Game, me: Pl, hit: () => boolean, each = () => {};
  if (what === 'hamle') { const d = defend(dev, way, 1.5, seed % 3 ? 'onden' : 'yandan', seed); ({ g, me } = d); hit = () => g.S.ball.owner !== d.foe; each = () => { d.chase(); if (g.n === 3) g.key('D', true, true); if (g.n === 7) g.key('D', false, true); }; }
  else if (what === 'pas') { g = new Game(dev as Dev, way, seed); me = g.put(8, 0, 0.3); const foe = g.put(20, 8, 0, 180), pal = g.put(21, -9, 0.2); g.S.me.man = me; g.give(foe); g.S.startKick(foe, 'pass', 0.3, 0, 0, pal); hit = () => g.S.ball.owner !== foe; }
  else if (what === 'yakin' || what === 'uzak') { g = new Game(dev as Dev, way, seed); const { S, d } = g; me = g.put(8, 0, 0.3, 180); const foe = g.put(20, what === 'yakin' ? -5.2 : -8, 0.1 * (seed % 5), 180); S.putBall(-14 * d, 0); Object.assign(S.ball, { vx: (11.5 + (seed % 3) * 0.5) * d, lastTeam: 0, target: me }); S.sinceKick = 0; S.me.man = me; hit = () => S.ball.owner === foe; }
  else { g = new Game(dev as Dev, way, seed); me = g.put(8, 0, 0); const foe = g.put(20, 1.3, 0.2, 180, 0, true); g.give(me); hit = () => g.S.ball.owner === foe; each = () => { if (g.n === 6 + (seed % 5)) g.give(foe); }; }
  const x = when(g, till ?? 60, till === undefined ? hit : () => false, each); return { g, me, x };
}

/** Topu kaptıranın basışı ve hiç basmayan ikizi, ikisi de basıştan sonra 100 kare. `did` ve `twin` = başlayan hamleler: kaçıncı karede, maç saatiyle ne zaman, ne, o anda iki adamın ve topun yeri. `apart` = bütün sahanın (row) ilk ayrıldığı kare, -1 = son kareye kadar aynı.
 *  `forgets` = oyun topun az önce onda olduğunu unutur (Control.late): o zaman basış gerçekten hamledir, ve ikiz bunu görmek zorundadır */
function robbery(id: string, forgets = false): { T: Take; did: string[]; twin: string[]; apart: number } {
  const [, what, c, after, dev, no] = id.split('/'), x = rehearse(`${what} ${dev} ${no}`, () => turnover(what, dev, +no * 7).x), film0 = film;
  const go = (on: boolean) => {
    film = on ? film0 : null; const { g, me } = turnover(what, dev, +no * 7, x + +after), { S } = g, rows: string[] = [], acts: string[] = [], foe = S.ball.owner; let was = me.state; if (forgets) Object.assign(S.me, { mineAt: -9 });
    const watch = () => { rows.push(JSON.stringify(row(g, me.id))); if (me.state !== was && /^(charge|slide|trick|kick)$/.test(me.state)) acts.push([rows.length - 1, S.tick, me.state, me.clip, ...[me, foe ?? me, S.ball].flatMap((q) => [q.x, q.z])].join(' ')); was = me.state; };
    let T = blank(); if (on) T = command(g, me, c as Cmd, 4, { def: true, limit: 100, watch }); else for (let i = 0; i < 100; i++) { g.step(); watch(); } film = film0; return { T, rows, acts };
  };
  const twin = go(false), run = go(true); return { T: run.T, did: run.acts, twin: twin.acts.slice(0, run.acts.length), apart: run.rows.findIndex((r, i) => r !== twin.rows[i]) };
}
/** basışın hiçbir payı yok: aynı hamle tuşsuz da aynı karede, aynı yerde başlıyor ve saha hiç ayrılmıyor */
const unasked = (r: ReturnType<typeof robbery>) => !!r.did.length && r.apart < 0 && r.did.join() === r.twin.join();

const FAMILIES: Record<string, Family> = {
  // komut ve hücum yönündeki ok aynı karede iner; yüzü kaleye, kenara ya da kendi kalesine
  hucum: { axes: [['S', 'W', 'D', 'A', 'Q'], DEVS, SIDES, ['bos', 'rakip'], ['kale', 'kenar', 'ters'], ['durur', 'kosar']], play: ([c, dev, way, foe, face, pace], seed) => {
    const cmd = c as Cmd, { g, x, z } = field(dev, way, cmd, seed), v = pace === 'kosar' ? 5.5 : 0, me = g.put(8, x, z, DEG[face], v); if (foe === 'rakip') { if (cmd === 'Q') g.put(14, x + 2.4, z + 0.2, 180, 2, true); else g.put(14, x - 0.4, z - 1.5, DEG[face], v, true); }
    g.give(me); g.arrow(v ? FACE[face] : REST); g.run(5 + (seed % 9)) /* adımının ve topun her anında */; return g.S.ball.owner !== me ? nothing('basmadan kaptırdı') : command(g, me, cmd, holds(cmd, dev), { way: () => (cmd === 'A' ? [1, -1] : [1, 0]) });
  } },
  // ok döner ya da depar tuşu iner: tuşsuz ikizinden ayrıldığı ilk kare (giriş) ve istenen yola girdiği kare (hareket)
  ok: { axes: [['depar', '45', '90', '135', '180'], ['toplu', 'topsuz'], DEVS, SIDES, ['durur', 'kosar']], play: ([what, ball, dev, way, pace], seed) => {
    const a = (+what || 0) * (Math.PI / 180), aim: Way = [Math.cos(a), Math.sin(a)], film0 = film, go = (on: boolean) => { film = on ? film0 : null; const g = new Game(dev as Dev, side(way), seed), me = g.put(8, -10, 0, 0, pace === 'kosar' ? 5.5 : 0); g.S.me.man = me; if (ball === 'toplu') g.give(me); else g.S.putBall(-30 * g.d, 20 * g.d); const v: Way[] = []; g.arrow(pace === 'kosar' ? [1, 0] : REST); g.run(5 + (seed % 9)); g.run(70, () => { if (on) { g.arrow(aim); g.key('E', what === 'depar'); } else if (what === 'depar') g.arrow(aim); v.push([me.vx * g.d, me.vz * g.d]); }); return v.slice(1); };
    const twin = go(false), v = go(true), T = blank(), al = (w: Way) => w[0] * aim[0] + w[1] * aim[1]; T.see = v.findIndex((w, i) => hyp(w[0] - twin[i][0], w[1] - twin[i][1]) > 0.3); T.go = v.findIndex((w) => al(w) > (what === 'depar' ? 6.5 : 3) && al(w) > 0.87 * hyp(...w)); if (T.see < 0) T.lost = 'fark yok'; return T;
  } },
  // top gelmeden `kala` kare önce basılır, eksi = geldikten sonra. doner: ok gelişten dört kare önce ters yana geçer
  hazir: { axes: [['S', 'D'], ['3', '7', '13', '19', '-3'], DEVS, SIDES, ['ileri', 'oksuz', 'doner'], ['bos', 'rakip']], play: ([c, lead, dev, way, arrow, foe], seed) => {
    const cmd = c as Cmd, first: Way = arrow === 'oksuz' ? REST : arrow === 'ileri' ? [1, 0] : cmd === 'D' ? [1, 1] : [0, 1], turned: Way = arrow === 'doner' ? [first[0], -first[1]] : first, at = rehearse(`hazir ${seed}`, () => arrival(first, dev, way, cmd, foe, seed)); if (at < 0) return nothing('pas gelmedi');
    const { g, me } = incoming(dev, way, cmd, foe, seed), from = at - 1 - +lead, aim = () => (g.n >= at - 5 ? turned : first); g.run(from, () => g.arrow(aim())); const T = command(g, me, cmd, cmd === 'D' ? 12 : 5, { way: aim, limit: 130 }); if (T.out >= 0) { T.x = from + T.out + 1 - at; T.go = Math.max(0, from + T.start + 1 - Math.max(at, from + 1 + (cmd === 'D' ? 12 : 5))); } return T;
  } },
  // düğmesiz: ok, top gelmeden `kala` kare önce bir yandan ötekine döner; x = topla birlikte yeni yola girdiği kare
  ilkdokunus: { axes: [['16', '4', '1', '-2', '-6', '-12', '-24'], DEVS, SIDES, ['bos', 'rakip'], ['1', '2']], play: ([lead, dev, way, foe], seed) => {
    const at = rehearse(`ilk ${seed}`, () => arrival([0, 1], dev, way, 'S', foe, seed)); if (at < 0) return nothing('pas gelmedi'); const { g, me } = incoming(dev, way, 'S', foe, seed), b = g.S.ball, T = blank(), turns = at - 1 - +lead; let had = -1;
    for (let i = 0; i < at + 90 && T.x < 0; i++) { g.arrow(i < turns ? [0, 1] : [0, -1]); g.step(); if (had < 0 && b.owner === me) had = i; if (had < 0 || i < turns) continue; const v = -me.vz * g.d; if (film && (i - had) % 12 === 0) film.push(`      kare ${String(i).padStart(4)}  yeni yola hızı ${v.toFixed(1)}, topunki ${(-b.vz * g.d).toFixed(1)} m/s  (top ${hyp(b.x - me.x, b.z - me.z).toFixed(1)} m)`); if (b.owner?.team) { T.lost = 'top kaptırıldı'; break; } if (b.owner === me && v > 2.5 && v > 0.82 * hyp(me.vx, me.vz) && hyp(b.x - me.x, b.z - me.z) < 1.6) T.x = i - Math.max(had, turns); } if (T.x < 0) T.lost ||= 'yeni yola girmedi'; return T;
  } },
  // ok, düğmeden `once` kare önce kalkar (-6 = sonra: karşılaştırma) ya da düğmeyle aynı karede öbür yana geçer (doner)
  birakma: { axes: [['S', 'W', 'D', 'A'], ['-6', '0', '1', '2', '4', 'doner'], DEVS, SIDES, ['alt', 'ust']], play: ([c, gap, dev, way, up], seed) => {
    const cmd = c as Cmd, { g, x, z } = field(dev, way, cmd === 'A' ? 'S' : cmd, seed), me = g.put(8, x, z), k = up === 'alt' ? 1 : -1, aim: Way = cmd === 'D' ? [1, k] : [0, k], next: Way = gap === 'doner' ? [aim[0], -k] : REST, hold = cmd === 'W' ? 17 : cmd === 'S' ? 10 : 17; g.give(me); g.run(4); return command(g, me, cmd, hold, { way: (t) => (t < hold - (+gap || 0) ? aim : next) });
  } },
  // en kısa dokunuşlar, değişik ekran hızlarında. 0 = iki resim arasında inip kalkar
  dokunus: { axes: [['S', 'W', 'D', 'A', 'Q'], ['0', '1', '2', '3'], ['30', '60', '144'], DEVS], play: ([c, n, hz, dev], seed) => {
    const cmd = c as Cmd; if (dev === 'pad' && (cmd === 'W' || +n < (hz === '30' ? 2 : 1))) return nothing('kumanda resimden kısa basışı bildiremez'); const { g, x, z } = field(dev, seed % 2 ? 'sag' : 'sol', cmd, seed), me = g.put(8, x, z); g.hz = +hz; g.give(me); g.run(6 + (seed % 2)); return command(g, me, cmd, +n, { way: () => [1, 0] });
  } },
  // rakip topla gelir. D kısa ve uzun, A, Q. x = sessiz kalan basıştan kaç kare sonra menzile girilirdi
  savunma: { axes: [['D', 'Duzun', 'A', 'Q'], ['1.2', '2', '2.6', '3.2', '4.5'], ['onden', 'yandan', 'arkadan'], DEVS, SIDES], play: ([c, m, at, dev, way], seed) => {
    const go = () => { const s = defend(dev, side(way), +m, at, seed); s.g.run(4, s.chase); return s; }, { g, me, foe } = go(); if (g.S.ball.owner !== foe) return nothing('basmadan kaptırdı'); const T = command(g, me, c[0] as Cmd, c === 'Duzun' ? 45 : 4, { def: true, way: () => g.to(me, g.S.ball), limit: c === 'Duzun' ? 50 : 14, after: 45 }); T.to = g.S.ball.owner ? (g.S.ball.owner.team ? 'rakip' : 'biz') : 'boş';
    if (T.lost === 'menzil dışı') { const t = rehearse(`menzil ${seed}`, () => { const s = go(); return when(s.g, 15, () => range(s.g.S, s.me) <= REACH, s.chase); }); T.x = t < 0 ? -1 : t - 4; } return T;
  } },
  // Rakibin havadan topuna adam tuşsuz da kafa vurur. D: etkisiz = rakip uzakta dururken dokunuş, kova = onu kovalatan uzun basış, komut = top havadayken. lost ve x = basışın vuruştaki payı ve karesi (owed)
  kafa: { axes: [['etkisiz', 'kova', 'komut'], DEVS, SIDES, ['1', '2', '3', '4']], play: ([what, dev, way, no], seed) => {
    const LOB = 40, at = what === 'komut' ? LOB + 30 : 5, hold = what === 'kova' ? 24 : 4, film0 = film;
    const go = (on: boolean) => {
      film = on ? film0 : null; const g = new Game(dev as Dev, side(way), seed), foe = g.put(20, -6, 0, 180), me = g.put(8, -24 - +no, 1), rows: Row[] = []; g.S.me.man = me; g.give(foe); foe.think = 1e9;
      while (g.n < LOB + 130 && !rows.at(-1)?.vurus) { const t = g.n; if (t === LOB) g.S.startKick(foe, 'lob', 0.3, -g.d, 0, null); if (on && t === at) g.key('D', true, true); if (on && t === at + hold) g.key('D', false, true); g.step(); if (t >= at) rows.push(row(g, me.id)); } film = film0; return rows;
    };
    const twin = go(false), run = go(true); if (!twin.at(-1)?.vurus || !run.at(-1)?.vurus) return nothing('kafa vurmadı'); const { t, why } = owed(run, twin); return { ...blank(), kind: run.at(-1)!.vurus, lost: why, x: t };
  } },
  // top el değiştirdikten `sonra` kare sonra, hâlâ eski role göre basılır. Değişikliği gösteren ilk resimden SEEN kare geçmeden kimse onu görmüş olamaz
  rol: { axes: [['hamle', 'pas', 'kaptirdim'], ['D', 'A'], ['0', '3', '6', '9', '18', '30'], DEVS, ['1', '2', '3', '4', '5', '6', '7', '8']], play: ([what, c, after, dev, no]) => {
    const x = rehearse(`${what} ${dev} ${no}`, () => turnover(what, dev, +no * 7).x); if (x < 0 || x + +after < 9) return nothing('top el değiştirmedi'); const { g, me } = turnover(what, dev, +no * 7, x + +after); return command(g, me, c as Cmd, 4, { def: true, limit: 100 });
  } },
  // A ile kayıp topu söken adam: `sonra` kare sonra yine A, ya da kazandığı top için S, D. x = topun yeniden onun ayağında olduğu kare
  kayma: { axes: [['yok', 'A', 'S', 'D'], ['3', '10', '20', '35'], DEVS, SIDES, ['1', '2', '3', '4', '5', '6']], play: ([c, after, dev, way, no]) => {
    const go = (till?: number) => slid(dev, way, +no, [], till), x = rehearse(`kayma ${dev} ${way} ${no}`, () => go().x); if (x < 0 || x + +after < 12) return nothing('kayma topu almadı'); const { g, me } = go(x + +after), aim = (): Way => (g.S.ball.owner === me ? [1, 0] : g.to(me, g.S.ball));
    if (c !== 'yok') return command(g, me, c as Cmd, c === 'D' ? 12 : 5, { def: c === 'A', way: aim, limit: 130 }); const T = blank(); T.go = when(g, 90, () => me.state === 'move', () => g.arrow(aim())) - x; T.x = when(g, 120, () => !!g.S.ball.owner, () => g.arrow(aim())); if (T.x > 0 && !g.S.ball.owner!.team) T.x -= x; else { T.x = -1; T.lost = 'top bizde kalmadı'; } return T;
  } },
  // aynı kayma, topun fırladığı yerde arkadaşlar var: daha yerdeyken basılan S ya da D'yi topu alan arkadaş oynar, oyun o adama geçer
  kaymapas: { axes: [['S', 'D'], ['3', '10', '20', '35'], DEVS, SIDES, ['1', '2', '3', '4', '5', '6']], play: ([c, after, dev, way, no]) => {
    const pals: Way[] = [[11, 2], [3, -5]], x = rehearse(`kaymapas ${dev} ${way} ${no}`, () => slid(dev, way, +no, pals).x); if (x < 0 || x + +after < 12) return nothing('kayma topu almadı'); const { g, me } = slid(dev, way, +no, pals, x + +after); return g.S.ctrl !== me || me.state !== 'slide' ? nothing('artık kaymıyor') : passOn(g, c as Cmd, c === 'D' ? 12 : 5, [1, 0]);
  } },
  // top bize gelirken rakip keser; `sonra` kare sonra, hâlâ gelen pasa göre şut, pas ya da orta basılır
  kesik: { axes: [['S', 'D', 'A'], ['0', '3', '6', '9'], DEVS, ['yakin', 'uzak'], ['1', '2', '3', '4', '5', '6', '7', '8']], play: ([c, after, dev, far, no]) => {
    const x = rehearse(`${far} ${dev} ${no}`, () => turnover(far, dev, +no * 7).x); if (x < 0) return nothing('rakip kesmedi'); const { g, me } = turnover(far, dev, +no * 7, x + +after); return command(g, me, c as Cmd, 4, { limit: 40 });
  } },
  // Kaleci topla, elinde ya da ceza alanı dışında ayağında. Q, başka bir komuttan önce, onun çubuğu dolarken, bırakıldığı karede ya da bacak salınırken iner. Aynı sahne bir de Q'suz oynanır: çalım yok, öyleyse ikisi her karede aynı olmalı. x = ayrıldıkları ilk kare
  kaleci: { axes: [['elde', 'ayakta'], ['yok', 'S', 'W', 'D', 'A'], ['once', 'dolarken', 'birakirken', 'salinirken'], DEVS, SIDES, ['bos', 'rakip']], play: ([where, c, when, dev, way, foe], seed) => {
    if (c === 'yok' && when !== 'once') return nothing('tek başına Q'); const hold = c === 'yok' ? 0 : holds(c as Cmd, dev), at = { once: -6, dolarken: 3, birakirken: hold, salinirken: hold + 3 }[when]!, film0 = film;
    const go = (q: boolean) => {
      film = q ? film0 : null; const g = new Game(dev as Dev, side(way), seed), { S } = g, u = where === 'elde' ? -45 : -33, me = g.put(0, u, 1), marks: number[] = [], out = { kick: '', trick: false, gone: -1 }; g.put(5, u + 12, 9); g.put(6, u + 11, -10); g.put(8, u + 22, 3); if (foe === 'rakip') g.put(20, u + 4.5, 2, 180, 2, true); g.give(me); if (where === 'elde') S.setState(me, 'hold', 'gk_hold');
      for (let t = -12; t < hold + 70; t++) { g.arrow([1, 0]); if (c !== 'yok' && !t) g.key(c as Cmd, true); if (c !== 'yok' && t === hold) g.key(c as Cmd, false); if (q && t === at) g.key('Q', true); if (q && t === at + 3) g.key('Q', false); g.step(); marks.push(mark(S)); for (const e of g.ev) if (e.e === 'kick' && e.p === me) out.kick ||= e.kind; else if (e.e === 'trick' && e.p === me) out.trick = true; if (S.ball.owner !== me && !out.kick && out.gone < 0) out.gone = t; }
      film = film0; return { ...out, marks };
    };
    const twin = go(false), run = go(true), T = blank(), i = run.marks.findIndex((m, k) => m !== twin.marks[k]); if (i >= 0) T.x = i - 12 - at; T.kind = run.kick || (run.gone >= 0 ? 'top gitti' : 'top onda'); T.to = twin.kick; if (run.trick) T.odd.push('trick'); if (run.gone >= 0 && twin.gone !== run.gone) T.odd.push('top kaybı'); T.mute = !!twin.kick && !run.kick; T.lost = T.mute ? `Q yuttu, Q'suz ${twin.kick}` : c !== 'yok' && !twin.kick ? "Q'suz da oynanmadı" : ''; return T;
  } },
};
const seedOf = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 1e6;
const play = (id: string): Take => { const [family, ...a] = id.split('/'), F = FAMILIES[family]; if (!F || a.length !== F.axes.length) throw new Error(`böyle bir örnek yok: ${id}`); return { ...F.play(a, seedOf(id)), id }; };
const all = (family: string) => FAMILIES[family].axes.reduce<string[]>((L, axis) => L.flatMap((x) => axis.map((v) => `${x}/${v}`)), [family]).map(play);

// ------------------------------------------------------------------ gecikmeli gözle maç
/** bir basış: ne görülerek basıldı, o anda gerçekte ne vardı, ne çıktı */
interface Press {
  at: number; cmd: Cmd; def: boolean; hold: number; me: Pl; saw: string; real: string; why: string; out: string; end: number; own: number;
  /** komutu yerine getiren: o canlıyken başka adama geçilirse komut onundur, ve `relay` = onun yaptığı */ by: Pl; relay: string; /** komut ne bekliyor ne oynandı, ama basandan sonra oynanan adam topla duruyor: kare. `lost` = arada topu rakip aldı, `cut` = rakibin araya giren ilk eylemi, `caught` = kendi kalecimiz tuttu ve bekleyen komut kural gereği silindi (People.caught) */ idle: number; lost: boolean; cut: string; caught: boolean; /** bırakılan komut kaç kare bekledi, -1 = hiç */ kept: number; /** komutla çıktığı kafa, vurana dek; ve top o kafaya habersiz çarptıysa kanıtı */ nod: Pl['kick']; struck: string; /** kaleciye Q: aşağıda ayrıca sınanır */ barred: boolean;
}
const role = (S: Sim) => { const o = S.ball.owner; return o ? (o === S.ctrl ? 'bende' : o.team ? 'rakipte' : 'arkadaşta') : S.ball.target === S.ctrl ? 'bana geliyor' : 'boşta'; };
const wanted = (p: Press) => (p.def ? { D: /^(charge|hunt)$/, A: /^slide$/, Q: /^man$/ }[p.cmd as 'D' | 'A' | 'Q'] : KINDS[p.cmd]).test(p.out);
/** Komutla çıkılan kafa bu karede bitti. Vuruş çıkmadan top gerçekten ona değdiyse ve başka birinden SEEN kareden kısa süre önce sektiyse: kaç kare önce, kimden. O topu kimse görüp yönlendiremez (headwhiff.ts). Değmeyen ya da görülecek kadar önce seken top kanıt değildir, '' kalır */
const blindside = (me: Pl, ev: Ev[], sent: Map<Pl, number>, now: number) => { const [by, at] = [...sent].filter(([q]) => q !== me).sort((a, b) => b[1] - a[1])[0] ?? [null, 0]; return by && now - at < SEEN && ev.some((e) => e.e === 'touch' && e.p === me) ? `top ${now - at} kare önce ${by.team ? 'rakip' : 'biz'}${by.idx}'den sekip kafasına çarptı` : ''; };
/** Eller SEEN kare önceki resme göre basar: top rakipteyse D, A, Q, kendisindeyse S, W, D, A, Q, ona geliyorsa S ya da D. Bir tuş bitmeden ötekine basmaz, böylece her sonucun sahibi bellidir. `skip` = bu karedeki tuş hiç inmez, eller yine basmış gibi sürer: o basışın ikizi. `end` = maçın en çok oynanacağı kare, `watch` her kareyi görür */
function match(no: number, skip = -1, end = 60 * 260, watch?: (g: Game) => void): { list: Press[]; steps: number; marks: number[] } {
  const marks: number[] = [], g = new Game(no % 2 ? 'pad' : 'kb', 1, 900 + no, [0.45, 0.76, 0.95][no % 3], true), { S } = g, R = new Rng(no + 77), past: { saw: string; x: number; z: number }[] = [], list: Press[] = [], /** kim topu en son hangi karede yolladı */ sent = new Map<Pl, number>(); let P: Press | null = null, rest = 30, state = '';
  const press = (cmd: Cmd, hold: number, def: boolean, saw: string) => { P = { at: g.n, cmd, def, hold, me: S.ctrl, saw, real: role(S), why: silent(S, S.ctrl, cmd, def), out: '', end: 0, own: 0, by: S.ctrl, relay: '', idle: 0, lost: false, cut: '', caught: false, kept: -1, nod: null, struck: '', barred: barred(S, S.ctrl, cmd, def) }; state = S.ctrl.state; if (g.n !== skip) g.key(cmd, true, def); };
  while (S.phase !== 'full' && !S.so && g.n < end) {
    const me = S.ctrl, b = S.ball; past.push({ saw: S.phase === 'play' ? role(S) : 'durdu', x: b.x, z: b.z }); const v = past[Math.max(0, past.length - 1 - SEEN)], gx = S.goalX(0) - me.x, l = hyp(v.x - me.x, v.z - me.z); if (g.n % 6 === 0) { g.arrow(v.saw === 'bende' ? [gx, -me.z * (Math.abs(gx) < 25 ? 1 : 0.2) + Math.sin(g.n / 50) * 12] : l > 0.4 ? [v.x - me.x, v.z - me.z] : REST); if (!P) g.key('E', Math.sin(g.n / 70) > 0); }
    if (S.set?.taker === me && S.set.ready && S.phase !== 'play') { const t = g.n % 50; if (!P) g.key(S.set.kind === 'penalty' ? 'D' : 'S', t > 25 && t < 42); }
    else if (!P && S.phase === 'play' && --rest < 0 && !S.me.buf && me.state !== 'kick') {
      g.key('S', false); g.key('D', false); const s = v.saw; if (s === 'bende' && R.chance(0.05)) { const c = hyp(gx, me.z) < 24 ? 'D' : Math.abs(gx) < 26 && Math.abs(me.z) > 14 ? 'A' : R.pick<Cmd>(['S', 'S', 'W', 'Q', 'A']); press(c, c === 'D' ? R.int(8, 24) : c === 'W' ? 17 : R.int(2, 12), false, s); }
      else if (s === 'bana geliyor' && R.chance(0.08)) press(R.pick<Cmd>(['S', 'S', 'D']), R.int(3, 10), false, s); else if (s === 'rakipte') { if (l < 3 && R.chance(0.14)) press(R.pick<Cmd>(['D', 'D', 'D', 'A']), R.int(2, 6), true, s); else if (l >= 3 && l < 8 && R.chance(0.02)) press('D', R.int(25, 50), true, s); else if (l > 12 && R.chance(0.03)) press('Q', 3, true, s); }
    }
    const alive = !!S.me.wants, leg = (P as Press | null)?.me.kick; g.step(); marks.push(mark(S)); watch?.(g); for (const e of g.ev) if (e.e === 'save') sent.set(e.gk, g.n); else if (e.e === 'touch' || e.e === 'kick' || e.e === 'block') sent.set(e.p, g.n); const p = P as Press | null; if (p) {
      if (alive && p.me.kick !== leg && p.me.kick?.kind === 'header') p.nod = p.me.kick; if (p.nod?.done) { p.struck = blindside(p.me, g.ev, sent, g.n); p.nod = null; }
      const t = g.n - 1 - p.at, m = p.me, now = m.state, c = S.ctrl, o = S.ball.owner; if (o?.team) p.lost = true; if (o && !o.team && alive && !S.me.wants && S.inHands(o)) p.caught = true; if (S.me.buf && t >= p.hold) p.kept = t - p.hold; for (const e of g.ev) if (/^(steal|tackle|clash|block|kick)$/.test(e.e) && 'p' in e && typeof e.p === 'object' && e.p.team) p.cut ||= e.e;
      if (!p.def && p.cmd !== 'Q') { if ((alive || !t) && c.kick && !c.kick.done) p.by = c; if (p.by !== m) for (const e of g.ev) if (e.e === 'kick' && e.p === p.by) p.relay ||= e.kind; if (c !== m && o === c && c.state === 'move' && t >= p.hold && !S.me.wants && !p.lost && !p.relay) p.idle++; } if (S.ball.owner === m && m.state === 'move' && t >= p.hold) p.own++; if (!p.out) { for (const e of g.ev) if (e.e === 'kick' && e.p === m) p.out = e.kind; else if (e.e === 'trick' && e.p === m) p.out = 'trick'; if (!p.out && now !== state && (now === 'charge' || now === 'slide')) p.out = now; if (!p.out && p.def && p.cmd === 'D' && S.me.hunts) p.out = 'hunt'; if (!p.out && p.def && p.cmd === 'Q' && S.ctrl !== m) p.out = 'man'; if (p.out) p.end = t; } state = now;
      if (t + 1 >= p.hold) g.key(p.cmd, false, p.def); const buf = !!S.me.buf || m.state === 'kick'; if (S.phase !== 'play' && !p.out) { p.why = 'oyun durdu'; p.out = 'yok'; } if (t >= p.hold && (p.out || (t > p.hold + 30 && !buf))) { list.push(p); P = null; rest = R.int(8, 26); }
    }
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  return { list, steps: g.n, marks };
}

// ------------------------------------------------------------------ rapor
const sorted = (a: number[]) => [...a].sort((x, y) => x - y), dist = (a: number[]) => { const s = sorted(a.filter((x) => x >= 0)), at = (u: number) => s[Math.floor((s.length - 1) * u)]; return !s.length ? '-' : s[0] === s.at(-1) ? `${s[0]}` : `${at(0.5)}/${at(0.9)}/${s.at(-1)}`; }, pc = (n: number, of: number) => `%${((100 * n) / Math.max(1, of)).toFixed(of > 200 ? 1 : 0)}`, arg = (T: Take, i: number) => T.id.split('/')[i];
const tally = (L: string[]) => { const m = new Map<string, number>(); for (const x of L) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'yok'; }, real = (L: Take[]) => L.filter((T) => !T.void), clock = () => `${((performance.now() - started) / 1000).toFixed(1)} s`, head = (t: string) => console.log(`\n${t}  [${clock()}]`), worst = (L: Take[], f: (T: Take) => number) => L.reduce<Take | null>((a, T) => (!a || f(T) > f(a) ? T : a), null);
const split = (L: Take[], ...axes: number[]) => { const m = new Map<string, Take[]>(); for (const T of L) { const k = axes.map((i) => arg(T, i)).join(' '); m.set(k, [...(m.get(k) ?? []), T]); } return m; };
/** kırmızılar: kural, kaç denemede, hangi örnekler */ const rules: { text: string; n: number; bad: string[] }[] = [];
const rule = (text: string, L: readonly Take[], bad: (T: Take) => boolean) => rules.push({ text, n: L.length, bad: L.filter(bad).map((T) => T.id) });

/** `film` açıkken oynatılan örnek */
function replay(id: string) { film = []; const T = play(id), lines = film; film = null; console.log(`   ${id}: ${T.kind || T.lost || '-'}${T.odd.length ? `, istenmeyen: ${T.odd.join(', ')}` : ''}`); for (const l of lines) console.log(l); }
/** maçtan bir basış: aynı maç baştan oynanır, basıştan yarım saniye öncesinden sonucunun bir saniye sonrasına kadarı yazılır */
function scene(p: Press & { game: number }) { film = []; match(p.game); const lines = film; film = null; console.log(`   maç ${p.game}, kare ${p.at}, ${p.cmd}:`); for (const l of lines) { const at = +/kare +(\d+)/.exec(l)![1]; if (at >= p.at - 30 && at <= p.at + p.hold + 60) console.log(l); } }
if (process.argv[2]) { replay(process.argv[2]); process.exit(0); }

const delay = (T: Take) => Math.max(0, T.go) + T.wait, paths = (L: Take[]) => { const ok = L.filter((T) => !T.lost); return `${String(L.length).padStart(3)} basış, boşa ${pc(L.length - ok.length, L.length)}, giriş ${dist(L.map((T) => T.see))}, hareket ${dist(ok.map((T) => T.go))}, dönüş ${dist(ok.map((T) => T.legit))}, topa ${dist(ok.map((T) => T.reach))}, gecikme ${dist(ok.map(delay))}, çıkış ${dist(ok.map((T) => T.swing))}`; };
head('1. HÜCUM KOMUTLARI  (ok ve tuş aynı karede iner)'); const attack = real(all('hucum')), kicks = attack.filter((T) => arg(T, 1) !== 'Q');
for (const [k, L] of split(attack, 1)) console.log(`  ${k} ${paths(L)}`); for (const axis of [5, 4, 6, 3]) console.log(`  vuruşlar, ${[...split(kicks, axis)].map(([k, L]) => `${k}: boşa ${pc(L.filter((T) => T.lost).length, L.length)}, dönüş ${dist(L.map((T) => T.legit))}, gecikme ${dist(L.filter((T) => !T.lost).map(delay))}`).join(' | ')}`);
console.log(`  boşa gidenler: ${tally(attack.filter((T) => T.lost).map((T) => `${arg(T, 1)} ${T.lost}`))}`); for (const [what, f] of [['gecikme', delay], ['bırakıştan çıkışa', (T: Take) => T.go + T.legit + T.reach + T.wait + T.swing]] as const) { const T = worst(kicks.filter((K) => !K.lost), f)!; console.log(`  en uzun ${what} ${f(T)} kare: ${T.id}`); }

head('2. OK VE DEPAR  (tuşsuz ikizinden ayrılana kadar / istenen yola girene kadar)');
for (const [k, L] of split(all('ok'), 1)) console.log(`  ${k.padEnd(6)} ${[...split(L, 2, 5)].map(([w, M]) => `${w} ${dist(M.map((T) => T.see))} / ${dist(M.map((T) => T.go))}`).join('   ')}`);

head('3. TOP GELMEDEN HAZIR EDİLEN KOMUT  (vuruş = top geldikten kaç kare sonra çıkar: en erken..ortanca..en geç)'); const early = real(all('hazir'));
for (const [k, L] of split(early, 1, 2)) { const x = sorted(L.filter((T) => !T.lost).map((T) => T.x)); console.log(`  ${k.padEnd(5)} vuruş ${x[0]}..${x[x.length >> 1]}..${x.at(-1)}, dönüş ${dist(L.map((T) => T.legit))}, gecikme ${dist(L.filter((T) => !T.lost).map(delay))}; ${tally(L.map((T) => T.kind || T.lost))}`); }
for (const [k, L] of split(early.filter((T) => arg(T, 5) === 'doner' && !T.lost), 1)) console.log(`  gelişten 5 kare önce dönen ok, ${k} yeni oku dinler: ${[...split(L, 2)].map(([n, M]) => `${n} kare: ${pc(M.filter((T) => (k === 'S' ? T.to === '10' : T.az < 0)).length, M.length)}`).join(', ')}`);
const opened = real(all('ilkdokunus')); console.log(`  düğmesiz, ok gelişten n kare önce döner (eksi = sonra), topla yeni yola: ${[...split(opened, 1)].map(([k, L]) => `${k}: ${dist(L.map((T) => T.x))}${L.some((T) => T.lost) ? ` (${tally(L.filter((T) => T.lost).map((T) => T.lost))})` : ''}`).join(', ')}; en uzunu:`); replay(worst(opened, (T) => T.x)!.id);

head('4. PARMAKLAR'); const lifts = all('birakma'), sure = new Map(lifts.filter((T) => arg(T, 2) === '-6').map((T) => [[1, 3, 4, 5].map((i) => arg(T, i)).join(), T])), aimOf = (T: Take) => (arg(T, 1) === 'D' ? String(Math.sign(Math.round(T.az * 2))) : T.to), strays = (T: Take) => aimOf(T) !== aimOf(sure.get([1, 3, 4, 5].map((i) => arg(T, i)).join())!);
const shares = (L: Take[], f: (T: Take) => boolean) => [...split(L, 2).values()].map((M) => Math.round((100 * M.filter(f).length) / M.length)).join('/');
console.log('  ok düğmeden 6 kare sonra / aynı karede / 1 / 2 / 4 kare önce kalkar / aynı karede öbür yana döner'); console.log(`    hedefi değişen %: ${[...split(lifts, 1)].map(([k, L]) => `${k} ${shares(L, strays)}`).join(', ')}`); console.log(`    top istenen köşeye %: D ${shares(lifts.filter((T) => arg(T, 1) === 'D'), (T) => T.side * (arg(T, 5) === 'alt' ? 1 : -1) > 0)}`);
const taps = real(all('dokunus')); console.log(`  dokunuş: ${[...split(taps, 2)].map(([k, L]) => `${k} kare ${L.length} basış, duyulmayan ${L.filter((T) => T.lost).length}, giriş ${dist(L.map((T) => T.see))}`).join(' | ')}`);

head('5. SAVUNMA  (D ve uzun D yanındaki sayı = rakibe metre)'); const defence = real(all('savunma'));
for (const [k, L] of [...split(defence.filter((T) => arg(T, 1)[0] === 'D'), 1, 2), ...split(defence.filter((T) => arg(T, 1)[0] !== 'D'), 1)]) { const near = L.filter((T) => T.x >= 0); console.log(`  ${k}: ${L.length} basış, boşa ${pc(L.filter((T) => T.lost).length, L.length)}, giriş ${dist(L.map((T) => T.see))}; ${tally(L.map((T) => T.kind || T.lost))}${near.length ? `; en çok 15 kare sonra menzilde ${near.length} (${dist(near.map((T) => T.x))})` : ''}${k[0] === 'Q' ? '' : `; sonunda top bizde ${pc(L.filter((T) => T.to === 'biz').length, L.length)}`}`); }
{ const L = defence.filter((T) => T.lost === 'açıklanamadı'); if (L.length) console.log(`  açıklanamayan: ${L.map((T) => T.id).join('  ')}`); }
const nods = real(all('kafa')); console.log(`  tuşsuz da vurulan kafada D'nin payı: ${[...split(nods, 1)].map(([k, L]) => `${k} ${L.length} vuruş, ${tally(L.map((T) => T.lost || 'payı yok'))}`).join(' | ')}`);

head(`6. TOP SAHİBİ DEĞİŞİRKEN  (${SEEN} kareden önce kimse değişikliği göremez)`); const roles = real(all('rol')), blind = (T: Take, i: number) => +arg(T, i) + 1 < SEEN;
for (const [k, L] of split(roles, 1, 2)) console.log(`  ${k.padEnd(12)} ${[...split(L, 3)].map(([g, M]) => `+${g}: ${tally(M.map((T) => (T.out >= 0 ? T.kind : T.kind || 'sessiz')))}`).join(' | ')}`);
const snatched = roles.filter((T) => arg(T, 1) === 'kaptirdim'), raw = snatched.filter((T) => blind(T, 3) && T.kind), alone = new Map(raw.map((T) => [T.id, robbery(T.id)])), /** basıştan gerçekten doğan hamleler: görülerek basılan ve oyunun topu unuttuğu */ meant = [...snatched.filter((T) => !blind(T, 3)).map((T) => ({ id: T.id, ...robbery(T.id) })), ...snatched.filter((T) => blind(T, 3)).map((T) => ({ id: T.id, ...robbery(T.id, true) }))].filter((r) => r.T.kind);
console.log(`  kaptirdim, görülmeden basılıp sonra hamle çıkan (ham) ${raw.length}/${snatched.filter((T) => blind(T, 3)).length}: ${tally([...alone.values()].map((r) => (unasked(r) ? 'tuşsuz ikizi de aynı karede aynı hamleye çıkıyor ve hep aynı' : `TUŞUN PAYI VAR, ${r.apart}. karede ayrılıyor`)))}${raw.length ? `; basıştan hamleye ${dist([...alone.values()].map((r) => parseInt(r.did[0])))} kare` : ''}`); for (const [id, r] of [...alone].slice(0, 2)) console.log(`    ${id}: tuşla [${r.did.join(' | ')}] tuşsuz [${r.twin.join(' | ')}]  (kare, maç adımı, eylem, çizim, ben x z, rakip x z, top x z)`);
const cutOff = real(all('kesik')); for (const [k, L] of split(cutOff, 1, 3)) console.log(`  gelen pas kesildi, ${k.padEnd(6)} ${[...split(L, 2)].map(([g, M]) => `+${g}: ${tally(M.map((T) => T.odd[0] ?? 'sessiz'))}`).join(' | ')}`);

head('7. KAYARAK KAZANILAN TOP'); const slides = real(all('kayma'));
{ const L = slides.filter((T) => arg(T, 1) === 'yok' && arg(T, 2) === '3'); console.log(`  sökülen ${L.length} top: ayağa kalkış ${dist(L.map((T) => T.go))}, top yeniden bizde ${dist(L.map((T) => T.x))}, geri kazanılamayan ${L.filter((T) => T.lost).length}`); }
for (const [k, L] of split(slides.filter((T) => arg(T, 1) !== 'yok'), 1)) console.log(`  ${k} ${[...split(L, 2)].map(([g, M]) => `+${g}: ${tally(M.map((T) => T.kind || T.lost))}${M.some((T) => T.out >= 0) ? `, vuruşa ${dist(M.map((T) => T.out))}` : ''}`).join(' | ')}`);
{ const L = slides.filter((T) => 'SD'.includes(arg(T, 1)) && T.kept >= 0); console.log(`  kayan adamın kendi S ve D'si: top ona dönmeden ${dist(L.map((T) => T.kept))} kare bekleyip düşer`); }
// sökülen topu daha kimse görmemişken inen iki anlamlı tuş hamle sayılır ve bilerek vuruş olmaz (yukarıdaki "yinelenen hamle" kurallarının öbür yüzü)
const handed = real(all('kaymapas')), lunge = (T: Take) => T.see < 0 && blind(T, 2) && twofold(arg(T, 1) as Cmd, arg(T, 3)), played = handed.filter((T) => (T.out >= 0 || T.mute) && !lunge(T)); for (const [k, L] of split(handed, 1)) console.log(`  topu arkadaş alınca, ${k} ${[...split(L, 2)].map(([g, M]) => `+${g}: ${tally(M.map((T) => (T.out >= 0 ? `${T.kind} (${T.to})` : lunge(T) ? 'hamle sayıldı' : T.lost)))}`).join(' | ')}; topa gelişten vuruşa ${dist(L.map((T) => T.x))}`);

head('8. GECİKMELİ GÖZLE MAÇLAR'); const N = 9, games = Array.from({ length: N }, (_, i) => match(i)), presses = games.flatMap((g, i) => g.list.map((p) => ({ ...p, game: i }))).filter((p) => p.why !== 'oyun durdu'), done = (p: Press) => !!p.out && p.out !== 'yok';
const groups = new Map<string, typeof presses>(); for (const p of presses) { const k = `${p.saw}: ${p.cmd}${p.def && p.cmd === 'D' && p.hold > 20 ? ' uzun' : ''}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
console.log(`  ${N} maç, ${games.reduce((n, g) => n + g.steps, 0)} kare, ${presses.length} basış`);
for (const [k, L] of [...groups].sort()) { const ok = L.filter((p) => done(p) && wanted(p)), odd = L.filter((p) => done(p) && !wanted(p)), none = L.filter((p) => !done(p)), why = (p: Press) => p.why || (p.own > 15 ? 'top ayağındayken yutuldu' : p.real !== p.saw ? `gerçekte ${p.real}` : 'top gitti'); console.log(`  ${k}, ${L.length} basış, istenen ${pc(ok.length, L.length)} (${dist(ok.map((p) => p.end))} kare)${odd.length ? `, başka ${tally(odd.map((p) => p.out))}` : ''}${none.length ? `, boşa ${pc(none.length, L.length)}: ${tally(none.map(why))}` : ''}`); }
const turned = presses.filter((p) => p.def && done(p) && !wanted(p)), lunged = presses.filter((p) => !p.def && /^(charge|slide)$/.test(p.out)), swallowed = presses.filter((p) => !p.def && !done(p) && p.own > 15 && !p.why), tell = (p: (typeof presses)[number]) => `maç ${p.game}, kare ${p.at}, ${p.cmd} → ${p.out || 'hiç'} (top görünen: ${p.saw}, gerçek: ${p.real})`;
/** tuşsuz ikizinden ayrıldığı ilk kare, -1 = iki maç son kareye kadar aynı */
const parts = (p: (typeof presses)[number]) => { const a = games[p.game].marks, b = match(p.game, p.at).marks, i = a.findIndex((m, k) => m !== b[k]); return i < 0 && a.length !== b.length ? Math.min(a.length, b.length) : i; };
/** basıştan sonucuna kadar aynı maç, bir basışla bir de onsuz: basışın payı (owed) */
const due = (p: (typeof presses)[number]) => { const go = (skip: number) => { const L: Row[] = []; match(p.game, skip, p.at + p.end + 1, (g) => { if (g.n > p.at) L.push(row(g, p.me.id)); }); return L; }, run = go(-1); return { ...owed(run, go(p.at)), kick: run.at(-1)!.vurus }; };
/** eski tanımın vuruşa döndü dediği basışlar; ondan yalnız payı olmadığı kanıtlanan düşer. İkizin gördüğü, topa gerçekten giren bir D ile sınanır */
const struck = new Map(turned.filter((p) => !/^(charge|slide|trick|hunt|man)$/.test(p.out)).map((p) => [p, due(p)])), guilty = turned.filter((p) => struck.get(p)?.why !== ''), tackled = presses.filter((p) => p.def && p.cmd === 'D' && p.out === 'charge').slice(0, 1), missed = tackled.filter((p) => due(p).t < 0);
const attacks = presses.filter((p) => !p.def), barredQ = attacks.filter((p) => p.barred), moved = barredQ.filter((p) => parts(p) >= 0), feint = attacks.filter((p) => p.out === 'trick').slice(0, 1), unseen = feint.filter((p) => parts(p) < 0);
/** eski tanımın yutuldu dediği, ama yutulmadığı kanıtlanan basış: '' = kanıt yok, kırmızı kalır */
const excused = (p: (typeof presses)[number]) => (p.relay ? `topu ${name(p.by)} aldı, komutu o oynadı (${p.relay})` : p.barred && !moved.includes(p) ? "topu tutan kaleci, ona çalım yok; Q'suz ikiz maç son kareye kadar aynı" : '');
const stuck = attacks.filter((p) => !done(p) && !excused(p) && ((p.own > 15 && !p.why) || p.idle > 15)), wasted = attacks.filter((p) => !done(p) && !stuck.includes(p) && !swallowed.includes(p));
const reason = (p: (typeof presses)[number]) => excused(p) || p.why || (p.lost ? 'top rakibe geçti' : p.caught ? 'kaleci tuttu, bekleyen komut kuralla silindi' : p.cut ? `rakip araya girdi (${p.cut})` : p.kept >= KEEPS ? 'top gelmeden süresi doldu' : p.struck), unknown = wasted.filter((p) => !reason(p));
console.log(`  eski tanımla vuruşa dönen savunma basışı ${struck.size}/${presses.length - attacks.length}${[...struck].map(([p, { t, why, kick }]) => `\n    ${tell(p)}, kare ${p.at + p.end}, ${kick}: ${why ? `TUŞUN PAYI VAR, ${t} kare sonra (${why})` : 'kendiliğinden, tuşsuz ikiz maç vuruş karesinin sonuna kadar aynı'}`).join('')}`);
console.log(`  eski tanımla yutulan ${swallowed.length}/${attacks.length}${swallowed.map((p) => `\n    ${tell(p)}: ${excused(p) || 'KANIT YOK'}`).join('')}`);
console.log(`  boşa giden öteki hücum komutları ${wasted.length}${wasted.map((p) => `\n    ${tell(p)}: ${reason(p) || 'NEDENİ BİLİNMİYOR'}`).join('')}`);

head("9. KALECİ VE Q  (her sahne Q'suz ikiziyle kare kare karşılaştırılır)"); const keepers = real(all('kaleci'));
for (const [k, L] of split(keepers, 1, 2)) console.log(`  ${k.padEnd(10)} ${String(L.length).padStart(2)} basış, ikizinden ayrılan ${L.filter((T) => T.x >= 0).length}; ${tally(L.map((T) => T.lost || T.kind))}`);

head('MANTIK KURALLARI');
rule('hücum komutu top ayaktayken yutulmaz', [...attack, ...early], (T) => T.mute); rule('hücum komutu başka bir eyleme dönüşmez', [...attack, ...early, ...taps], (T) => !!T.odd.length); rule('en kısa dokunuş da duyulur', taps, (T) => !!T.lost);
rule('ok düğmeyle birlikte ya da az önce kalkınca, ya da o karede dönünce hedef değişmez', lifts.filter((T) => arg(T, 2) !== '-6'), strays);
const late = (what: string) => roles.filter((T) => arg(T, 1) === what && blind(T, 3)); rule('kendi hamlesi topu sökmüşken yinelenen hamle vuruşa dönmez', late('hamle'), (T) => T.out >= 0); rule('rakibin yeni çıkan pasına karşı basılan hamle vuruşa dönmez', late('pas'), (T) => T.out >= 0); rule('topu yeni kaptıranın şut basışı hamleye dönmez', late('kaptirdim'), (T) => !!T.kind && !unasked(alone.get(T.id)!)); rule('tuşsuz ikiz, kaptırılan topta tuştan doğan hamlenin farkını görür', meant.map((r) => ({ ...r.T, id: r.id })), (T) => meant.some((r) => r.id === T.id && unasked(r)));
rule('topu yeni sökmüşken yinelenen A vuruşa dönmez', slides.filter((T) => arg(T, 1) === 'A' && blind(T, 2)), (T) => T.out >= 0); rule('kayarken hazır edilen S ve D top gelince yutulmaz', slides.filter((T) => 'SD'.includes(arg(T, 1)) && (T.out >= 0 || T.mute)), (T) => T.mute);
rule("kayan adamın S ve D'sini topu alan arkadaş oynar, yutulmaz ve başka eyleme dönmez", played, (T) => T.mute || !!T.odd.length); rule('gelen pası rakip yeni kesmişken basılan şut, pas ve orta hamleye dönmez', cutOff.filter((T) => blind(T, 2)), (T) => T.odd.some((k) => k === 'charge' || k === 'slide'));
rule('kaleciye Q çalım başlatmaz, topu ondan ayırmaz', keepers, (T) => !!T.odd.length); rule('kaleciye Q başka komutu yutmaz, hiçbir şeyi değiştirmez', keepers, (T) => T.x >= 0);
rule('kendiliğinden vurulan kafa etkisiz basışa yazılmaz', nods.filter((T) => arg(T, 1) === 'etkisiz'), (T) => !!T.lost); rule('basışın payı olan kafa kendiliğinden sayılmaz', nods.filter((T) => arg(T, 1) !== 'etkisiz'), (T) => !T.lost);
const twice = [...attack, ...roles].filter((_, i) => i % 97 === 0); rule('aynı örnek iki kez aynı', twice, (T) => JSON.stringify(play(T.id)) !== JSON.stringify(T));
let red = 0; const verdict = (text: string, n: number, bad: number, more = '') => { if (bad) red++; console.log(`  ${bad ? 'KIRMIZI' : n ? 'ok     ' : '-      '} ${`${bad}/${n}`.padEnd(8)} ${text}${n ? '' : ': bu durum hiç doğmadı, sınanmadı'}${more}`); }; for (const { text, n, bad } of rules) verdict(text, n, bad.length);
for (const [text, n, bad] of [['maçlarda savunma tuşu vuruşa dönmez', presses.filter((p) => p.def).length, guilty], ["ikiz maç, topa giren D'de farkı görür", tackled.length, missed], ['maçlarda hücum tuşu hamleye dönmez', attacks.length, lunged], ['maçlarda komut top ayaktayken yutulmaz, adam değişse de', attacks.length, stuck], ['maçlarda boşa giden her hücum komutunun nedeni bilinir', wasted.length, unknown], ['maçlarda kaleciye Q hiçbir şeyi değiştirmez', barredQ.length, moved], ["ikiz maç, saha oyuncusunun çalım olan Q'sunda farkı görür", feint.length, unseen]] as const) verdict(text, n, bad.length, bad.slice(0, 3).map((p) => `\n            ${tell(p)}`).join(''));

const ugly = [...new Set([...guilty, ...lunged, ...stuck, ...unknown, ...moved])]; if (ugly.length) { head('KÖTÜ BASIŞLAR, MAÇLARDAN'); for (const p of ugly.slice(0, 6)) scene(p); }const broken = rules.filter((r) => r.bad.length); if (broken.length) { head('KÖTÜ ÖRNEKLER  (yeniden oynatmak için: node --experimental-transform-types tools/commandfeel.ts <ad>)'); for (const r of broken) { console.log(`  ${r.text}${r.bad.length > 1 ? `; ayrıca ${r.bad.slice(1, 3).join('  ')}` : ''}`); replay(r.bad[0]); } }
for (const T of defence.filter((T) => T.lost === 'açıklanamadı')) replay(T.id);
console.log(`\n${red ? `${red} KIRMIZI KURAL` : 'KURALLAR TAMAM'}, ${clock()}`); process.exitCode = red ? 1 : 0;
