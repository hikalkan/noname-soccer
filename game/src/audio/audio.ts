// what you hear in a match is recorded: ball, boots, whistle and stands come from one static pack (art/build_sound.py), the commentator from another one for each language (art/pack_commentary.py), of which only the chosen one is ever loaded. Sounds that are missing or cannot be decoded are synthesised here instead, so no match is ever silent. The menu keeps its synthesised music; during a match there is none
import { clamp01, hypot, lerp, smooth } from '../core/math.ts';
import { byFoot } from '../game/strike.ts';
import type { Sim } from '../game/sim.ts';
import type { Ev, KickKind, KickPlan, Save, SaveKind } from '../game/types.ts';
import { Bag } from './bag.ts';
import { loadClips, type Clips } from './clips.ts';
import { Commentator, type Line, type News, type Say } from './commentator.ts';
import type { Colour } from './lines.ts';
import { Netting, softenNet, type Touch } from './netting.ts';
import { loadLang, loadLevels, saveLang, saveLevels, toLevel, type Lang, type Levels, type Part } from './settings.ts';
import { Terrace, worth, type Cry, type Moment, type Scene } from './terrace.ts';
import { Voice } from './voice.ts';

/** loudness of everything, and of each part as it was mixed: pitch, stands, commentator, menu music, and the echo of the ground */
const VOL = 1, PITCH = 1.05, STANDS = 0.8, SPEECH = 1, TITLE = 0.42, ECHO = 0.42, /** a full strike as it comes straight back from the stands, before ECHO */ BOWL = 0.42;
/** kept in memory at half rate: a crowd has nothing above 12 kHz */
const STAND = new Set(['calm', 'hot', 'goal', 'win', 'miss', 'gasp', 'clap', 'boo', 'hush', 'ole', 'chant']);
/** what is left of a shout when the next one comes, up to what pitch a murmur from all over the ground is heard, Hz, and how much of the stands is gone while they hold their breath for the last shot */
const BACK = 0.25, DULL = 1400, HOLD = 0.55;

// ---- contacts on the pitch. What meets what decides the colour, how hard they meet decides how loud and how bright it is
/** One contact: the recording, its loudness and speed, the highest that gets through (Hz), how much of it comes back from the ground, and two short layers of our own on top of it, 0..1: `slap` = leather, `thump` = weight */
export interface Blow { take: string; g: number; rate: number; cut: number; echo: number; slap: number; thump: number; boot?: Boot; ring?: Ring }
/** Only the frame of a goal has this: how much of its ring stays behind the knock, 0..1, at which second of the recording that goes too, and the highest that still gets through then, Hz */
interface Ring { left: number; end: number; dull: number }
/** Only a boot that goes through a ball has this, 0..1: `dry` = how little is left of the recording but its first moment, `bowl` = how much the stands throw back at once */
interface Boot { dry: number; bowl: number }
/** a contact from its softest to its hardest: loudness, speed, cut, echo, slap, thump, and dry and bowl of a boot */
type Range = readonly [soft: number, hard: number]; type Contact = readonly [take: string, g: Range, rate: Range, cut: Range, echo: Range, slap: Range, thump: Range, boot?: readonly [dry: Range, bowl: Range]];
const NIL: Range = [0, 0];
export function blow([take, g, rate, cut, echo, slap, thump, boot]: Contact, k: number): Blow { const at = ([a, b]: Range) => lerp(a, b, clamp01(k)); return { take, g: at(g), rate: at(rate), cut: at(cut), echo: at(echo), slap: at(slap), thump: at(thump), ...(boot && { boot: { dry: at(boot[0]), bowl: at(boot[1]) } }) }; }

/** laid off softly it is dry and short, hit hard it has leather, body and an answer from the stands; a through ball gets there a little earlier. From 10 to 19 m/s, where most of them are, it gets about as much louder as it gets faster */
const PASS: Contact = ['pass', [0.29, 0.72], [1.03, 0.96], [5200, 10000], [0.015, 0.1], [0.1, 0.75], [0, 0.5], [[1, 0.1], [0, 0.5]]], THROUGH: Contact = ['pass', [0.31, 0.72], [1, 0.92], [5400, 11000], [0.02, 0.13], [0.15, 0.78], [0, 0.52], [[0.9, 0.1], [0.05, 0.65]]];
const HANDS: Contact = ['touch', [0.24, 0.42], [0.94, 0.88], [1800, 3000], [0.03, 0.06], NIL, NIL], AIRBORNE: Contact = ['shot', [0.66, 1.1], [1.1, 1.02], [6000, 16000], [0.12, 0.26], [0.4, 0.9], [0.2, 0.65], [NIL, [0.4, 1]]];
/** the ball leaves a man: at how many m/s that is as soft as it gets and as hard, and what it is. Half of all passes leave at 12 to 17 m/s, there it has to make a difference */
const KICK: Record<string, readonly [slow: number, fast: number, sound: Contact]> = {
  pass: [9, 25, PASS], through: [9, 24, THROUGH], gkthrow: [8, 26, HANDS], throwin: [8, 26, HANDS], volley: [20, 38, AIRBORNE], bicycle: [20, 38, AIRBORNE],
  header: [6, 22, ['header', [0.42, 0.88], [1.04, 0.94], [2600, 5600], [0.06, 0.14], [0, 0.1], [0.05, 0.25]]],
  chip: [8, 20, ['long', [0.32, 0.52], [1.14, 1.08], [2400, 4400], [0.06, 0.1], [0, 0.1], NIL]],
  lob: [14, 32, ['long', [0.42, 0.74], [1.04, 0.98], [3600, 7500], [0.06, 0.14], [0.1, 0.3], [0.05, 0.2]]],
  cross: [16, 38, ['long', [0.5, 0.9], [1.02, 0.96], [4200, 9000], [0.08, 0.18], [0.2, 0.5], [0.05, 0.35]]],
  clear: [18, 34, ['long', [0.66, 1], [0.98, 0.92], [4500, 10000], [0.1, 0.2], [0.3, 0.6], [0.2, 0.6]]],
  gkkick: [20, 36, ['long', [0.66, 0.98], [0.94, 0.9], [4200, 9000], [0.12, 0.2], [0.2, 0.4], [0.2, 0.6]]],
  shot: [18, 42, ['shot', [0.6, 1.1], [1.05, 0.95], [7500, 16000], [0.1, 0.26], [0.55, 1], [0.35, 0.75], [NIL, [0.45, 1]]]],
};
/** what the boot makes of it, shares of all that: the broad inside is round, the instep has the whole leg behind it, the outside flicks it thin and sharp, a heel only nudges it */
const BOOT = { inside: { g: 0.95, rate: 0.95, cut: 0.7, slap: 0.55, thump: 0.65 }, laces: { g: 1, rate: 1, cut: 1, slap: 1, thump: 1 }, outside: { g: 0.9, rate: 1.1, cut: 1, slap: 1.3, thump: 0.35 }, heel: { g: 0.72, rate: 1.15, cut: 0.55, slap: 0.2, thump: 0 } };
/** and the moment: a pass played as it arrives is a little firmer, the ball brings something along. One that a rival has just knocked off his foot he only half gets (`share` in contest.ts): a dull knock, and the stands do not answer it */
const FIRST = { g: 1.08, rate: 1, cut: 1.2, slap: 1.4, thump: 1 }, ROBBED = { g: 0.62, rate: 0.96, cut: 0.5, slap: 0.2, thump: 0.5 };
const shaped = (b: Blow, m: typeof FIRST): Blow => ({ ...b, g: b.g * m.g, rate: b.rate * m.rate, cut: b.cut * m.cut, slap: b.slap * m.slap, thump: b.thump * m.thump });
/** what of a kick can be heard */
type How = Pick<KickPlan, 'part' | 'heel' | 'first' | 'cx'>;
export function strike(kind: string, v: number, how?: How | null): Blow {
  const [slow, fast, sound] = KICK[kind] ?? KICK.shot, plain = blow(sound, smooth(slow, fast, v)); if (!how) return plain;
  const by = how.heel ? 'heel' : how.part, b = by ? shaped(plain, BOOT[by]) : plain; if (how.first) return b.take === 'pass' ? shaped(b, FIRST) : b;
  return how.cx !== undefined && byFoot(kind as KickKind) ? { ...shaped(b, ROBBED), ...(b.boot && { boot: { dry: 1, bowl: 0 } }) } : b;
}

/** Man against man, and what else has weight. Padded and dark, so that nobody takes it for a boot on a ball: a shoulder most of all, only where legs and boots are in it some of the edge is left.
 *  Three steps that nobody mixes up: a nudge is thin, short and has no weight at all, a shoulder is cloth and muscle, a crash is low and long and the ground answers it. Which of them it was is said in render/contact.ts.
 *  However hard it gets, a shot is what the match is about: tackle and shoulder end below an ordinary one, a crash below a full one. What makes them hard is their weight and their colour, not that they are louder than the ball */
export const MEET = {
  nudge: ['hit', [0.14, 0.32], [1.36, 1.24], [2600, 4400], [0.02, 0.04], [0, 0.2], NIL], shoulder: ['hit', [0.54, 0.92], [1.06, 0.9], [1900, 4200], [0.06, 0.12], NIL, [0.1, 0.7]], crash: ['hit', [0.96, 1.02], [0.86, 0.75], [2600, 4400], [0.14, 0.26], NIL, [0.7, 1]],
  body: ['hit', [0.44, 0.92], [1.02, 0.88], [1900, 4000], [0.08, 0.14], NIL, [0.1, 0.7]], legs: ['hit', [0.44, 0.9], [1.16, 1], [3000, 6500], [0.07, 0.13], [0.1, 0.35], [0.1, 0.5]], fall: ['fall', [0.32, 0.86], [1.08, 0.9], [1800, 4400], [0.06, 0.14], NIL, [0.25, 0.9]],
  board: ['bounce', [0.3, 0.66], [0.76, 0.66], [1500, 3000], [0.16, 0.26], NIL, [0.1, 0.4]],
} satisfies Record<string, Contact>;
/** recordings of men: their weight is no tone (`weight`), and the shirts are heard with those of them who only have shirts between them */
const MEN = new Set(['hit', 'fall']), CLOTH = new Set<string>(['shoulder', 'crash', 'body']);
/** the ball against a man who only stands in its way: shin or boot is short and hard, chest and back are dull */
const SHIN: Contact = ['pass', [0.36, 0.92], [0.9, 0.82], [2200, 4800], [0.06, 0.16], [0.15, 0.5], [0.1, 0.45]], CHEST: Contact = ['header', [0.36, 0.92], [0.86, 0.76], [1300, 2900], [0.06, 0.14], NIL, [0.25, 0.9]];
/** gloves: they close on it, beat it away, only show it past with the fingers, or a fist goes through it. The fingers are the first to be over and the brightest of them, but light: there is no weight behind them */
const CATCH: Contact = ['glove', [0.38, 0.84], [0.95, 0.88], [1800, 4200], [0.06, 0.16], NIL, [0, 0.35]], PARRY: Contact = ['glove', [0.5, 1.05], [1.05, 0.96], [3400, 8500], [0.08, 0.22], [0.2, 0.6], [0.05, 0.4]], FINGERS: Contact = ['glove', [0.34, 0.62], [1.3, 1.22], [5600, 10000], [0.06, 0.14], [0.1, 0.3], NIL], FIST: Contact = ['glove', [0.55, 1], [1.02, 0.94], [2600, 5200], [0.08, 0.18], [0.1, 0.2], [0.3, 0.7]];
const TOUCH: Contact = ['touch', [0.07, 0.46], [1.06, 0.94], [2000, 7000], [0.02, 0.05], NIL, NIL], BOUNCE: Contact = ['bounce', [0.1, 0.64], [1.06, 0.94], [900, 5400], [0.03, 0.09], NIL, [0, 0.2]], SLIDE: Contact = ['slide', [0.34, 0.68], [1.04, 0.95], [3800, 7500], [0.04, 0.08], NIL, NIL];
/** Posts stand in the ground: they are higher, drier and sooner over than the bar, which hangs between them, heavier and a little longer. Both are one knock of metal and no bell, see metal() */
const POST: Contact = ['post', [0.3, 0.72], [1, 1], [2200, 7000], [0.1, 0.22], [0.15, 0.85], [0.3, 1]], BAR: Contact = ['post', [0.3, 0.72], [0.89, 0.89], [2000, 6200], [0.1, 0.22], [0.1, 0.7], [0.4, 1]];
const RING = { post: { left: 0.38, end: 0.11, dull: 3000 }, bar: { left: 0.46, end: 0.13, dull: 2300 } } satisfies Record<string, Ring>;
/** The pack lifts all that comes behind the blow, up to eight times (hit() in art/build_sound.py): there the frame whistles at 3.1 to 3.9 kHz or sings at 1.2 kHz, and the ball comes down a second and a third time. KNOCK = seconds of a recording that stay as they are, the blow is always in there.
 *  TUNE = what is taken away behind it, and what little is given: Hz, width, dB. It goes by pitch and never by which recording it is, so the one that does not whistle keeps its metal */
const KNOCK = 0.032, TUNE = [[1200, 6, -13], [3400, 1.3, -12], [990, 4, 9]] as const;
/** The netting is tighter near the frame than in the middle. The recording of the net is only its rustle, and bright it sounds like paper, or like a whip: the weight of the ball in it is put underneath, see bag() */
const NET: Contact = ['net', [0.30, 0.59], [1, 1], [2200, 5200], [0.12, 0.22], NIL, NIL];
/** The ball in the net is followed until the net has thrown it out again. OUT = m/s back towards the pitch: below that it only lies in its pocket and nothing more is heard, SECS = so long somebody waits for it, ROOM = seconds in which the stands still make room for the contact itself.
 *  A ball meets back, side and roof one after the other, and yet it is one blow. For ONE seconds the hardest of them is that blow, unless the next one is WORSE by so much, 0..1. What else comes is only the cloth behind it, AFTER = loudness of the back then, and for SOON seconds side and roof have nothing to add at all.
 *  Side and roof: from LEANS to HARD m/s, and up to FIRM, 0..1, a ball only rubs along them. KNOWN = seconds for which the pace of the last step holds. SWING = seconds in which loose cloth swings out and back once */
const WEB = { OUT: 1.6, SECS: 2.5, ROOM: 0.35, ONE: 0.9, WORSE: 0.15, AFTER: 0.42, SOON: 0.3, LEANS: 3, HARD: 30, FIRM: 0.2, KNOWN: 0.5, SWING: 0.23 };
/** What a sheet makes of the same ball, shares of what the back does: how high it sounds, how long, how much weight it catches, how much it rustles, how hard its cords crack taut, and how slowly the weight gets there.
 *  And what tells hard ones apart, the more so the harder, a soft one hardly changes: HISS = how much is left of the bright hiss in the recording, SWAY = how far the cloth swings behind it, 0..1 */
interface Sheet { PITCH: number; LONG: number; BODY: number; RUB: number; EDGE: number; SWELL: number; HISS: number; SWAY: number }
/** The back hangs loose and catches all of the ball. The sides are stretched: it rubs along them more than it is caught. The roof gives least and is over first. `after` = the back once more, when the blow has been heard already.
 *  They all share one recording, and its hiss covers the rest as soon as the stands are loud. So it belongs to the sides, where the ball does rub along: the back is darker and waves, the roof is dry */
export const SHEETS = {
  back: { PITCH: 1, LONG: 1, BODY: 1, RUB: 1, EDGE: 1, SWELL: 1, HISS: 0.75, SWAY: 0.6 }, side: { PITCH: 1.12, LONG: 0.8, BODY: 0.72, RUB: 1.35, EDGE: 0, SWELL: 1.8, HISS: 1, SWAY: 0 },
  roof: { PITCH: 1.35, LONG: 0.55, BODY: 0.5, RUB: 1.1, EDGE: 0, SWELL: 1.4, HISS: 0.75, SWAY: 0 }, after: { PITCH: 0.92, LONG: 0.7, BODY: 0.55, RUB: 1.1, EDGE: 0, SWELL: 1.8, HISS: 1, SWAY: 0 },
} satisfies Record<string, Sheet>;
/** where the ball was in the last picture, when it met the net, 0..1 how hard and how near the frame, and whether its way out has been heard */
interface Web { x: number; t: number; left: number; k: number; tight: number; pan: number; told: boolean }
/** A goal as the stands give it. The first rows sit 18 to 30 m behind the net, those along the side 50 to 60 and the far end 120 to 130 m away: the near ones are heard at once, all of them only a third of a second later. So it begins with the share FROM, after LATE seconds the rest comes in with the time constant RISE, up to HELD:
 *  the ball is still on its way from the line to the net then, in slow motion, and finds room there. Only when it shakes the net the whole ground goes up, see erupt(). For FRESH seconds a net belongs to that goal, and AWAY seconds behind it the corner of the others is heard from the far end.
 *  GREAT = from this worth on (terrace.ts) it rolls round the ground once more, ANY = what a goal is worth if nobody has said */
const WAVE = { FROM: 0.5, HELD: 0.88, LATE: 0.16, RISE: 0.12, FRESH: 2.5, AWAY: 0.34, GREAT: 0.6, ANY: 0.4 };

/** The pitch has only so much room, whatever comes together there: what has been told already is not told again, small things step back behind a big one, and what would go beyond FULL gets no more than LEAST of itself, but nothing new is swallowed.
 *  Seconds: this close together two of a kind are one contact, unless the second is WORSE by so much, and so quickly the ear gets over a blow */
const AGAIN = 0.07, WORSE = 1.5, FADE = 0.16, FULL = 1.35, LEAST = 0.3;
/** His word for a shot is asked for in the very moment of the strike, and "Şut!" is over in 0.6 s: begun at once only its first sound gets out from under the boot. So these begin when no more than CLEAR of the blow is left in the ear, LATE seconds later at most: less than the breath he takes behind every sentence (BREATH in commentator.ts), so the next one never comes too early for it. Whatever tells how a shot has ended waits for nothing */
const STRUCK = new Set(['shoots', 'from_range', 'header_shot', 'volley_shot', 'diving_header_shot']), CLEAR = 0.4, LATE = 0.12;
/** so much of the stands steps back for the whistle, as for a hard blow */
const PIERCE = 0.25;
export class Room {
  private own: Record<string, { t: number; g: number }> = {}; private t = -9; private g = 0;
  /** what is still in the ear at that second */
  loud(t: number) { return this.g * Math.exp(-Math.max(0, t - this.t) / FADE); }
  /** seconds from then on until no more than g of it is left */
  over(g: number, t: number) { return Math.max(0, FADE * Math.log(this.loud(t) / g)); }
  /** the share a contact of this kind and loudness gets, 0 = it is a part of what can be heard already */
  admit(kind: string, g: number, t: number): number {
    const o = this.own[kind], told = o && t - o.t < AGAIN ? o.g : 0; if (g <= told * WORSE) return 0;
    const left = this.loud(t), small = lerp(1, 0.45, smooth(1, 3, left / g)), more = Math.sqrt(1 - (told / g) ** 2) /* only what is missing */, k = Math.min(small * more, Math.max(LEAST, Math.sqrt(Math.max(0, FULL ** 2 - left ** 2)) / g));
    this.own[kind] = { t, g }; this.g = Math.hypot(left, g * k); this.t = t; return k;
  }
}

/** seconds until anybody may groan again, and until the same man may; a blow that is worse by so much does not wait */
const BREATH = { ANY: 1.8, SAME: 5, WORSE: 0.3 };
/** Whose breath is heard. The same groan behind every shoulder makes a machine of them: one voice at a time, and not the same one again right away, unless this time it is really worse */
export class Breath {
  private last = { t: -1e9, k: 0 }; private own = new Map<number, { t: number; k: number }>();
  /** a blow of k = 0..1 for man `who` (-1 = nobody knows) at that second: is he heard? */
  ask(who: number, k: number, t: number): boolean {
    const o = this.own.get(who), soon = (a: { t: number; k: number } | undefined, s: number) => !!a && t - a.t < s && k < a.k + BREATH.WORSE; if (soon(this.last, BREATH.ANY) || soon(o, BREATH.SAME)) return false;
    this.last = { t, k }; if (who >= 0) this.own.set(who, this.last); return true;
  }
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuf(rate: number, sec: number, pink = true) {
  const b = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(rate * sec), sampleRate: rate });
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let a = 0, e = 0, f = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (pink) { a = 0.997 * a + w * 0.029591; e = 0.985 * e + w * 0.032534; f = 0.95 * f + w * 0.048056; d[i] = (a + e + f + w * 0.05) * 1.5; } else d[i] = w; } const n = Math.floor(rate * 0.25); for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } }
  return b;
}
/** when a hard strike comes back from the stands on the left and on the right, s, and how much of it. Over within a quarter of a second */
const ANSWER = [[[0.074, 1], [0.103, 0.7], [0.146, 0.45], [0.194, 0.25]], [[0.083, 0.95], [0.117, 0.65], [0.137, 0.5], [0.207, 0.22]]] as const;
/** rows of seats and people: each time it is a dull little cloud of 300 to 2200 Hz, no second kick. All of it together has the energy 1, so the way into it says how loud it is */
function answerBuf(rate: number) {
  const b = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(rate * 0.25), sampleRate: rate }), [soft, deep] = [2200, 300].map((f) => 1 - Math.exp(-2 * Math.PI * f / rate));
  ANSWER.forEach((back, ch) => {
    const d = b.getChannelData(ch); for (const [at, g] of back) for (let i = 0, n = Math.floor(rate * 0.03), from = Math.floor(rate * at), lp = 0, low = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) * Math.exp(-i / rate / 0.006) - lp) * soft; low += (lp - low) * deep; d[from + i] += g * (lp - low); }
    const all = Math.sqrt(d.reduce((s, x) => s + x * x, 0)); for (let i = 0; i < d.length; i++) d[i] /= all;
  });
  return b;
}
/** hundreds of gliding voices pushed through vowel formants: a stadium in a buffer */
async function crowdBuf(rate: number, sec: number, voices: number, mode: 'murmur' | 'roar' | 'ooh' | 'boo' | 'chant', notes?: [number, number, number][]) {
  const c = new OfflineAudioContext(2, Math.floor(rate * sec), rate), out = c.createGain(); out.connect(c.destination);
  const F = { murmur: [520, 1150, 2500], roar: [760, 1250, 2700], ooh: [380, 820, 2300], boo: [330, 760, 2200], chant: [600, 1000, 2550] }[mode], bus = c.createGain();
  F.forEach((f, i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = mode === 'murmur' ? 1.6 : 3.2; const g = c.createGain(); g.gain.value = [1, 0.62, 0.26][i]; bus.connect(b).connect(g).connect(out); });
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const lg = c.createGain(); lg.gain.value = 0.16; bus.connect(lp).connect(lg).connect(out);
  const w = c.createPeriodicWave(new Float32Array(18), new Float32Array(18).map((_, i) => (i ? 1 / Math.pow(i, 1.15) : 0)));
  for (let v = 0; v < voices; v++) {
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.setPeriodicWave(w); p.pan.value = Math.random() * 2 - 1; o.connect(g).connect(p).connect(bus); g.gain.value = 0; const lv = (0.5 + Math.random() * 0.5) / Math.sqrt(voices) * 0.9;
    const male = Math.random() < 0.8, base = male ? 105 + Math.random() * 90 : 200 + Math.random() * 110;
    if (mode === 'chant' && notes) { const oct = male ? 0 : 12, det = (Math.random() - 0.5) * 0.7, late = Math.random() * 0.07; for (const [t, d, n] of notes) { const f = mtof(n + oct + det), a = t + late + Math.random() * 0.03; o.frequency.setValueAtTime(f * 0.95, a); o.frequency.linearRampToValueAtTime(f, a + 0.06); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(lv, a + 0.05); g.gain.setValueAtTime(lv, a + d * 0.75); g.gain.linearRampToValueAtTime(0, a + d); } }
    else if (mode === 'murmur') { let t = 0; o.frequency.setValueAtTime(base, 0); while (t < sec) { const d = 0.25 + Math.random() * 0.9; o.frequency.linearRampToValueAtTime(base * (0.8 + Math.random() * 0.6), t + d); g.gain.linearRampToValueAtTime(Math.random() < 0.5 ? lv : 0, t + d * 0.5); t += d; } }
    else { const up = mode === 'roar' ? 1.9 : mode === 'ooh' ? 1.35 : 0.92, t0 = Math.random() * (mode === 'roar' ? 0.35 : 0.2), pk = t0 + 0.25 + Math.random() * 0.4, end = sec * (0.55 + Math.random() * 0.42); o.frequency.setValueAtTime(base * 1.2, t0); o.frequency.linearRampToValueAtTime(base * up * (0.95 + Math.random() * 0.25), pk); o.frequency.linearRampToValueAtTime(base * (mode === 'ooh' ? 0.85 : mode === 'boo' ? 0.8 : 1.3), end); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(lv, pk); g.gain.linearRampToValueAtTime(lv * 0.5, lerp(pk, end, 0.6)); g.gain.linearRampToValueAtTime(0, end); }
    o.start(); o.stop(sec);
  }
  const n = c.createBufferSource(); n.buffer = noiseBuf(rate, sec); const nb = c.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = mode === 'roar' ? 1500 : 900; nb.Q.value = 0.5; const ng = c.createGain(); const nl = { murmur: 0.10, roar: 0.34, ooh: 0.10, boo: 0.07, chant: 0.03 }[mode]; if (mode === 'murmur' || mode === 'chant') ng.gain.value = nl; else { ng.gain.setValueAtTime(0, 0); ng.gain.linearRampToValueAtTime(nl, 0.45); ng.gain.linearRampToValueAtTime(0, sec); } n.connect(nb).connect(ng).connect(out); n.start();
  return c.startRendering();
}

/** What a recorder gets. `out` = what you hear, `bare()` = makes the same mix without the commentator, until it is closed. `talk()` = the sentence he has begun last, on the clock of c: gone or another one before its `end` = he was cut off */
export interface Live { c: AudioContext; out: AudioNode; bare: () => { out: AudioNode; close: () => void }; talk: () => { readonly at: number; readonly end: number; readonly cry: boolean } | null }

export class Sound {
  c!: AudioContext; master!: GainNode; sfx!: GainNode; crowd!: GainNode; voice!: GainNode; music!: GainNode; private rev!: ConvolverNode; private white!: AudioBuffer; private pink!: AudioBuffer; private B: Record<string, AudioBuffer> = {};
  private bed!: { g: GainNode; f: BiquadFilterNode }; private murmur: GainNode | null = null; ready = false; muted = false; musicOn = true; private nextBeat = 0; private step = 0; private song: 'title' | 'none' = 'none'; private chantT = 14; private lastTouch = 0; private lastCharge = 0; private heart = 0;
  /** 0..1: how far the lens is from what happens on the pitch */ far = 0; private room = new Room(); private breath = new Breath(); /** the stands on their way out: here they make room for a blow, for a moment */ private give!: GainNode; /** until then the noise of the ground lies lower under a goal */ private hail = 0; /** and until then a ball in the net is that goal */ private scored = 0; /** the way of the last goal */ private party: GainNode | null = null;
  /** what that goal is worth, 0..1; what they do when the net shakes, once; and what comes a little later, in seconds of play, so a pause holds it back */ private prize = WAVE.ANY; private joy: (() => void) | null = null; private tail: { left: number; f: () => void } | null = null; /** it is being celebrated, and how much of it is let through */ private feast = false; private kept = 1;
  /** the ball in the net, and how it flew in the last picture; v = 0: somebody has it */ private web: Web | null = null; private seen = { x: NaN, vx: 0, v: 0 };
  /** the ball step by step, for side and roof, and when it was last shown; the last real blow the net has got, 0..1 how hard */ private mesh = new Netting(); private shown = -9; private told = { t: -9, k: 0 };
  private ir!: AudioBuffer; /** the first answer of the stands, and the way into it */ private answer!: AudioBuffer; private bowl!: ConvolverNode; /** where on the boot he had the last soft ball, 0..1 */ private spot = 0; private prep: Promise<void> | null = null;
  /** recorded takes and the order they come in */ R: Clips = {}; private bags: Record<string, Bag> = {}; private beds: { calm: GainNode; hot: GainNode; tone: BiquadFilterNode } | null = null;
  /** what the stands make of the match, the shouts that are still in the air, and the way of the dull ones */ private terrace = new Terrace(); private air: { g: GainNode; end: number }[] = []; private haze!: BiquadFilterNode; private get mood() { return this.terrace.mood; }
  /** the commentator, his recordings and what he is saying */ caller: Commentator | null = null; private tape: Voice | null = null; private coming: AbortController | null = null; private talk: { s: AudioBufferSourceNode; g: GainNode; at: number; end: number; /** one long shout */ cry: boolean; /** how far the stands step back for him */ duck: number } | null = null; /** where he remembers his last sentences */ memory: (v?: string) => string | null = () => null;
  private tongue: Lang = loadLang(); private vol: Levels = loadLevels(); private shirts: readonly [Colour, Colour] | null = null; private echo!: GainNode;
  /** the last node before the loudspeakers, and every recorded take as it starts: tests listen in here */ out!: AudioNode; onPlay: ((kind: string, i: number, at: number, dur: number, gain: number, rate: number) => void) | null = null;
  /** The match as it is heard, for whoever records it (video/saver.ts): M and the levels count there as well. null = nothing to record yet, the menu music has to have died away first */
  get live(): Live | null { return this.ready && this.c.state === 'running' && this.song === 'none' && this.music.gain.value < 5e-4 ? { c: this.c, out: this.out, bare: () => this.bare(), talk: () => (this.vol.voice ? this.talk : null) } : null; }
  /** the way of the second mix, while somebody records */ private spare: { sum: GainNode; lift: GainNode } | null = null;
  /** The same mix without the commentator, beside the one you hear and never in it. The stands do not step back for him there: `lift` gives back what update() takes from them */
  private bare() {
    const c = this.c, sum = c.createGain(), lift = c.createGain(), mine = (this.spare = { sum, lift }); sum.gain.value = this.muted ? 0 : VOL; this.sfx.connect(sum); this.echo.connect(sum); this.give.connect(lift).connect(sum);
    return { out: this.press(sum) as AudioNode, close: () => { this.sfx.disconnect(sum); this.echo.disconnect(sum); this.give.disconnect(lift); if (this.spare === mine) this.spare = null; } };
  }
  /** what a whole mix goes through at the end */
  private press(mix: AudioNode) {
    const c = this.c, comp = c.createDynamicsCompressor(), top = c.createWaveShaper(); comp.threshold.value = -12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    top.curve = new Float32Array(2049).map((_, i) => { const x = (i - 1024) / 1024 * 2, a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); }); /* straight up to 0.7, then round: nothing ever clips */ const half = c.createGain(); half.gain.value = 0.5; mix.connect(comp).connect(half).connect(top); return top;
  }
  private basics(rate: number) {
    this.white = noiseBuf(rate, 2, false); this.pink = noiseBuf(rate, 6); this.ir = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(rate * 2.2), sampleRate: rate });
    for (let ch = 0; ch < 2; ch++) { const d = this.ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / rate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.8) * (t < 0.03 ? 0.2 : 1) * 0.6; } }
    this.answer = answerBuf(rate);
  }
  /** offline rendering and decoding need no user gesture, so the heavy work happens behind the loading screen. A slow line does not hold up the game: recordings that come late take over when they are there. The commentator is not waited for at all, he comes in behind the sounds */
  prepare() {
    return (this.prep ??= (async () => {
      this.basics(48000); const sound = loadClips('sound', (k) => (STAND.has(k) ? 24000 : 48000)).then((r) => this.attach(r)).catch((e) => console.warn('sound: kayıt yok, yedek ses çalacak', e)); void sound.then(() => { if (!this.coming) this.hire(); });
      await Promise.race([sound, new Promise((r) => setTimeout(r, 9000))]); if (!['calm', 'hot', 'goal', 'win', 'miss', 'gasp', 'clap', 'boo', 'hush', 'ole'].every((k) => this.R[k]?.length)) await this.synthStands();
    })());
  }
  private attach(r: Clips) { for (const take of r.net ?? []) softenNet(take.b); for (const k in r) if (r[k].length) { this.R[k] = r[k]; this.bags[k] = new Bag(r[k].length); } if (this.ready) this.loops(); }
  private async synthStands() { const R = 32000, [mu, ro, oo, bo, ol] = await Promise.all([crowdBuf(R, 9, 70, 'murmur'), crowdBuf(R, 7, 150, 'roar'), crowdBuf(R, 2.6, 110, 'ooh'), crowdBuf(R, 3, 90, 'boo'), crowdBuf(R, 1.5, 110, 'chant', [[0, 0.24, 54], [0.25, 0.95, 62]])]); Object.assign(this.B, { mu, ro, oo, bo, ol }); }
  async openTitle() {
    await this.start();
    const c = this.c;
    // A fresh origin can be suspended until a real gesture. Resume inside
    // that gesture, before the lobby handles it, using the same audio graph.
    const resume = () => {
      if (!document.hidden && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => {});
    };
    const gestures = ['keydown', 'pointerdown', 'pointerup', 'touchend', 'click'];
    const listen = () => {
      for (const event of gestures) {
        if (c.state === 'running' || c.state === 'closed') window.removeEventListener(event, resume, true);
        else window.addEventListener(event, resume, { capture: true, passive: true });
      }
    };
    c.addEventListener('statechange', listen);
    listen();
  }

  async start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext({ latencyHint: 'interactive' }));
    void c.resume().catch(() => {});
    document.addEventListener('visibilitychange', () => void (document.hidden ? c.suspend() : c.resume()));
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : VOL; this.out = this.press(this.master); this.out.connect(c.destination);
    const bus = (g: number, to: AudioNode = this.master) => { const n = c.createGain(); n.gain.value = g; n.connect(to); return n; }; this.sfx = bus(PITCH * this.vol.sfx); this.give = bus(1); this.crowd = bus(STANDS * this.vol.crowd, this.give); this.voice = bus(SPEECH * this.vol.voice); this.music = bus(0);
    // stadium reverb
    this.rev = c.createConvolver(); if (this.ir.sampleRate !== c.sampleRate) this.basics(c.sampleRate); this.rev.buffer = this.ir; this.echo = bus(ECHO * this.vol.sfx); this.rev.connect(this.echo); this.bowl = c.createConvolver(); this.bowl.normalize = false; this.bowl.buffer = this.answer; this.bowl.connect(this.echo);
    // spare bed of filtered noise, only heard without the recordings
    const s = c.createBufferSource(); s.buffer = this.pink; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.45; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.crowd); s.start(); this.bed = { g, f };
    this.haze = this.lowpass(DULL); this.startSong('title'); this.ready = true; this.loops();
    await this.prepare(); if (this.beds || !this.B.mu) return; const m = c.createBufferSource(); m.buffer = this.B.mu; m.loop = true; m.loopStart = 0.3; m.loopEnd = 8.6; this.murmur = c.createGain(); this.murmur.gain.value = 0.35; m.connect(this.murmur).connect(this.crowd); m.start();
  }
  /** the endless beds, calm and hot: two copies half a round apart, left and right, and one take becomes a stadium around you. One goes a little slower, so the two never meet the same way again */
  private loops() {
    if (this.beds || !this.R.calm || !this.R.hot) return; const c = this.c, tone = this.lowpass(1000), mk = (k: string, to: AudioNode) => { const q = this.R[k][0], g = c.createGain(), T = q.z - q.a, o = Math.random() * T; g.gain.value = 0; g.connect(to); for (const i of [0, 1]) { const s = c.createBufferSource(), p = c.createStereoPanner(); s.buffer = q.b; s.loop = true; s.loopStart = q.a; s.loopEnd = q.z; s.playbackRate.value = i ? 0.97 : 1; p.pan.value = i ? 0.8 : -0.8; s.connect(p).connect(g); s.start(0, q.a + ((o + i * T / 2) % T)); } return g; }; this.beds = { calm: mk('calm', this.crowd), hot: mk('hot', tone), tone };
  }
  /** a way into the stands that lets nothing through above f, and rings nowhere */
  private lowpass(f: number) { const n = this.c.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = 0; n.connect(this.crowd); return n; }
  /** a recorded take, never the same twice in a row, each time a little different in pitch and force. false = there is none, so synthesise it */
  private take(kind: string, g: number, dest: AudioNode, rate = 1, at = 0, vary = 0.05) {
    const l = this.R[kind]; if (!l?.length) return false; const i = this.bags[kind].next(), r = rate * (1 + (Math.random() * 2 - 1) * vary), v = g * (0.88 + Math.random() * 0.24); this.buf(l[i].b, dest, v, r, at); this.onPlay?.(kind, i, this.c.currentTime + at, l[i].b.duration / r, v, r); return true;
  }
  /** the stands: two different takes, one from each side */
  private stand(kind: string, g: number, at = 0, dest: AudioNode = this.crowd, rate = 1) {
    if (!this.R[kind]?.length) return false; const w = Math.random() < 0.5 ? 1 : -1; for (const i of [0, 1]) { const p = this.c.createStereoPanner(); p.pan.value = (i ? 0.62 : -0.62) * w; p.connect(dest); this.take(kind, g * 0.78, p, rate, at + i * (0.02 + Math.random() * 0.05), 0.03); } return true;
  }
  /** what they shout about a chance. The one before steps back for it: one after the other they are heard as what they are, and do not only get louder */
  private shout({ kind, g, rate = 1, fresh, brief, dull }: Cry) {
    if (fresh) this.recede(BACK, 0.2); const n = this.aloft(dull ? this.haze : this.crowd); this.chantT = Math.max(this.chantT, 6);
    if (!this.stand(kind, g, 0, n, rate)) this.buf(kind === 'clap' ? this.B.ro : this.B.oo, n, g * 1.2, rate); if (brief) n.gain.setTargetAtTime(BACK, this.c.currentTime + brief, 0.4);
  }
  /** the way of a shout that may have to step back */
  private aloft(to: AudioNode = this.crowd) { const g = this.c.createGain(); g.connect(to); this.air.push({ g, end: this.c.currentTime + 5 }); return g; }
  /** The way of a goal, see WAVE. No shout about a chance takes it down, only something as big: two goals never lie over each other */
  private wave(top = 1) { const n = (this.party = this.c.createGain()), t = this.c.currentTime; n.connect(this.crowd); n.gain.setValueAtTime(WAVE.FROM, t); n.gain.setTargetAtTime(top, t + WAVE.LATE, WAVE.RISE); this.scored = t + WAVE.FRESH; this.feast = false; this.kept = 1; return n; }
  /** The net shakes, and now all of them have seen it: the far tiers come in behind the near ones, right where the net leaves room. A goal they will talk about comes back from the far end a moment later, darker and slower, and so it lasts longer. It is new voices that make it big, together they are no louder than a goal has ever been */
  private erupt(way: GainNode, prize: number, size: number) {
    const g = lerp(0.42, 0.68, prize) * size, at = 0.12 + Math.random() * 0.06; if (!this.stand('goal', g, at, way)) this.buf(this.B.ro, way, 1.2 * g, 0.96, at); this.feet(way, at); if (prize < WAVE.GREAT) return;
    this.tail = { left: 1.2 + Math.random() * 0.4, f: () => { const far = this.c.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = DULL; far.Q.value = 0; far.connect(way); this.stand('goal', 0.42 * size, 0, far, 0.93); } };
  }
  /** thousands of them get up: a rumble that swells, no beat of a drum */
  private feet(way: AudioNode, at: number) { this.burst('lowpass', 210, 90, 0.7, 1.5, 0.16, 0.9, way, at); }
  /** The celebration is over, or somebody has skipped it: at the kick-off nobody shouts on as if it had only just gone in, and on the title screen there is no ground at all. A roar without a celebration (a kick from the mark) ends by itself */
  private ebb({ S, party }: Moment) {
    if (!this.party) return; if (party) this.feast = true; if (!this.feast || (party && S)) return; const on = S?.phase === 'goal', left = !S ? 0 : on ? 0.55 : 0.2; if (left >= this.kept) return;
    this.kept = left; if (!on) this.joy = this.tail = null; const { gain } = this.party, t = this.c.currentTime; gain.cancelScheduledValues(t); gain.setTargetAtTime(left, t, on ? 1.5 : 0.45);
  }
  private recede(to: number, k: number) { if (!this.air.length) return; const t = this.c.currentTime; this.air = this.air.filter((x) => x.end > t); for (const { g: { gain } } of this.air) { gain.cancelScheduledValues(t); gain.setTargetAtTime(to, t, k); } }
  /** something bigger than any chance: nothing of the old shouts lies over it */
  private clear() { this.recede(0, 0.12); this.air = []; this.joy = this.tail = null; if (!this.party) return; const { gain } = this.party, t = this.c.currentTime; this.party = null; gain.cancelScheduledValues(t); gain.setTargetAtTime(0, t, 0.12); }
  private buf(b: AudioBuffer | undefined, dest: AudioNode, g = 1, rate = 1, at = 0, off = 0, dur?: number) { if (!b) return; const s = this.c.createBufferSource(), n = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; n.gain.value = g; s.connect(n).connect(dest); s.start(this.c.currentTime + at, off, dur); return n; }
  private env(g: number, a: number, d: number, at = 0) { const n = this.c.createGain(), t = this.c.currentTime + at; n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return n; }
  private tone(type: OscillatorType, f0: number, f1: number, g: number, a: number, d: number, dest: AudioNode, at = 0) { const o = this.c.createOscillator(), e = this.env(g, a, d, at), t = this.c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + a + d); o.connect(e).connect(dest); o.start(t); o.stop(t + a + d + 0.05); }
  private burst(type: BiquadFilterType, f0: number, f1: number, q: number, g: number, a: number, d: number, dest: AudioNode, at = 0) { const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), e = this.env(g, a, d, at), t = this.c.currentTime + at; s.buffer = this.white; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); s.connect(f).connect(e).connect(dest); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }
  private wet(g: number, pan = 0, bowl = 0) {
    const n = this.c.createGain(), p = this.c.createStereoPanner(), way: AudioNode[] = [n, p]; p.pan.value = pan; n.connect(p); p.connect(this.sfx);
    const send = (to: AudioNode, k: number) => { const w = this.c.createGain(); w.gain.value = k; p.connect(w).connect(to); way.push(w); }; send(this.rev, g); if (bowl > 0.04) send(this.bowl, bowl);
    setTimeout(() => { try { for (const x of way) x.disconnect(); } catch { /* gone */ } }, 4000); return n;
  }

  // ---- the pitch
  /** A contact as it is heard from where the lens is: the further away, the duller, and the more of the ground is in it. Afterwards the caller has `d` to put more into it and `n`, the loudness of all of it.
   *  made = false: there is no recording, so he makes it up himself, `way` = where the recording would have gone. null = nothing to be heard of it, see Room */
  private contact(b: Blow, pan: number, vary = 0.05) {
    const k = this.room.admit(b.take, b.g, this.c.currentTime); if (!k) return null; const { dry, bowl } = b.boot ?? { dry: 0, bowl: 0 }, room = 1 + 0.5 * this.far, n = this.wet(b.echo * room, pan, bowl * BOWL * room), d = this.c.createBiquadFilter(); n.gain.value = lerp(1, 0.86, this.far); d.type = 'lowpass'; d.Q.value = 0; d.frequency.value = b.cut * lerp(1, 0.65, this.far) * (0.9 + Math.random() * 0.2); d.connect(n);
    if (b.boot || b.ring) { d.channelCount = 2; d.channelCountMode = 'explicit'; } /* else the panner turns the recording down by 3 dB as soon as the noise on top of it has ended */
    if (dry) this.spot =(this.spot + 0.38 + Math.random() * 0.24) % 1; const way: AudioNode = dry ? this.brief(dry, d) : b.ring ? this.metal(b.ring, b.rate, d) : d, made = this.take(b.take, b.g * k, way, b.rate * (1 + (this.spot - 0.5) * 0.12 * dry), 0, vary);
    if (made) { if (b.boot) this.smack(b.slap * k, b.thump * k, d); else if (MEN.has(b.take)) this.weight(b.slap * k, b.thump * k, d); else this.accent(b.slap * k, b.thump * k, d); } return { d, n, k, made, way };
  }
  /** The frame of a goal: the knock goes through untouched, the ring behind it sinks at once, is tuned (TUNE) and darker, and has ended before the next ball in the recording comes down. What is over that soon does not sing on in the echo of the ground either */
  private metal({ left, end, dull }: Ring, rate: number, d: BiquadFilterNode) {
    const c = this.c, t = c.currentTime, on = t + KNOCK / rate, e = c.createGain(); e.gain.setValueAtTime(1, t); e.gain.setTargetAtTime(left, on, 0.03); e.gain.setTargetAtTime(0, t + end / rate, 0.025); e.connect(d); d.frequency.setTargetAtTime(Math.min(d.frequency.value, dull), on, 0.03);
    let way: AudioNode = e; for (const [f, q, db] of TUNE) { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f * rate; b.Q.value = q; b.gain.setValueAtTime(0, t); b.gain.setTargetAtTime(db, on, 0.01); b.connect(way); way = b; } return way;
  }
  /** A soft ball off the boot is light and over at once: most of the boom under the recording is taken away, and its end. `spot` decides how much, and how much of its force gets there, and is never twice in a row the same: a chain of short passes is no machine */
  private brief(dry: number, d: AudioNode) {
    const f = this.c.createBiquadFilter(), e = this.c.createGain(), t = this.c.currentTime; f.type = 'lowshelf'; f.frequency.value = lerp(200, 320, this.spot); f.gain.value = -dry * lerp(5, 12, this.spot);
    e.gain.setValueAtTime(lerp(1, lerp(1, 0.76, this.spot), dry), t); e.gain.setTargetAtTime(0, t + lerp(0.042, 0.024, this.spot), lerp(0.06, 0.018, dry)); f.connect(e).connect(d); return f;
  }
  /** what a recording lacks at the very moment of a hard one: leather for 20 ms, weight for 80 */
  private accent(slap: number, thump: number, d: AudioNode) {
    if (slap > 0.08) this.burst('bandpass', 3400, 1800, 0.9, 0.22 * slap, 0.001, 0.02, d); if (thump > 0.08) { this.tone('sine', 138, 54, 0.4 * thump, 0.003, 0.08, d); this.burst('lowpass', 700, 180, 0.7, 0.24 * thump, 0.002, 0.07, d); }
  }
  /** The weight of a man. A tone that falls the same way every time makes one drum of all of them, however different the recordings are: this is noise, each time a little deeper or higher, shorter or longer. What a small loudspeaker can play of it lies at 250 to 600 Hz */
  private weight(slap: number, thump: number, d: AudioNode) {
    if (slap > 0.08) this.burst('bandpass', 3400, 1800, 0.9, 0.22 * slap, 0.001, 0.02, d); if (thump <= 0.08) return; const deep = 0.78 + Math.random() * 0.5, long = 0.8 + Math.random() * 0.5;
    this.burst('lowpass', 300 * deep, 95 * deep, 0.7, 2.1 * thump, 0.005, (0.12 + 0.13 * thump) * long, d); this.burst('bandpass', 560 * deep, 270 * deep, 0.8, 0.8 * thump, 0.003, (0.07 + 0.04 * thump) * long, d);
  }
  /** The same for a boot that goes through the ball: the edge of the leather, the smack behind it, and the ball that gives way. Its weight lies at 250 to 500 Hz, not in the bass: a small loudspeaker plays that too, and the stands do not cover it.
   *  The weight swells a few ms behind the edge: on top of the first peak of the recording it would only crackle */
  private smack(slap: number, thump: number, d: AudioNode) {
    if (slap > 0.08) { this.burst('bandpass', 3600, 2400, 0.9, 0.37 * slap, 0.002, 0.028, d); this.burst('bandpass', 1700, 1000, 0.8, 0.34 * slap, 0.002, 0.05, d); }
    if (thump > 0.08) { this.tone('sine', 138, 60, 0.15 * thump, 0.007, 0.075, d); this.tone('sine', 300, 180, 0.17 * thump, 0.005, 0.05, d); this.burst('bandpass', 480, 260, 0.9, 0.75 * thump, 0.004, 0.075, d); }
  }
  /** the stands leave a gap for something hard: `k` of their loudness, for a tenth of a second and back */
  private gap(k: number, hold = 0.06) { const g = this.give.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - k, t, 0.012); g.setTargetAtTime(1, t + hold, 0.12); }

  /** v = how fast the ball leaves, m/s, or if nobody knows, what goes with the force pw; how = with what of the boot, if it was one */
  kick(pw: number, hot: boolean, pan: number, kind = 'shot', v = lerp(8, 40, pw), how?: How | null) {
    if (!this.ready) return; const b = strike(kind, v, how), h = this.contact(b, pan); if (!h) return; const { d } = h; this.lastTouch = this.c.currentTime; if (b.g > 0.85) this.gap(0.16);
    if (h.made) { if (hot) this.take('storm', 0.85, d); return; } const g = 0.35 + pw * 0.55; if (b.take === 'touch') return;
    this.tone('sine', 190 + pw * 60, 46, g, 0.002, 0.10 + pw * 0.07, d); this.burst('bandpass', 1900, 500, 0.9, g * 0.5, 0.001, 0.035, d); this.burst('lowpass', 900, 200, 0.7, g * 0.5, 0.001, 0.07, d);
    if (pw > 0.75) this.tone('triangle', 120, 34, 0.7, 0.002, 0.28, d);
    if (hot) { this.tone('sawtooth', 220, 28, 0.55, 0.002, 0.7, d); this.burst('bandpass', 400, 5200, 1.3, 0.6, 0.02, 0.6, d); this.tone('sine', 70, 26, 1.0, 0.002, 0.9, d); }
  }
  /** k = 0..1, how fast it comes to the foot. On the run he hardly brushes it */
  touch(pan: number, k = 1) { if (!this.ready || this.c.currentTime - this.lastTouch < 0.115) return; this.lastTouch = this.c.currentTime; const h = this.contact(blow(TOUCH, k), pan, 0.08); if (!h || h.made) return; const { d } = h; this.tone('sine', 150, 70, 0.10 * k, 0.002, 0.05, d); this.burst('bandpass', 1400, 700, 1, 0.05 * k, 0.001, 0.025, d); }
  /** the referee counts the last seconds: a dry knock on wood */
  tick(n: number) { if (!this.ready) return; const f = 430 + (5 - n) * 26; this.tone('sine', f, f * 0.86, 0.16, 0.001, 0.06, this.sfx); this.burst('bandpass', f * 4.2, f * 3.6, 5, 0.22, 0.001, 0.03, this.sfx); }
  /** it comes down at v m/s. In the net it is the only thing that still happens there, light as it is, and it is heard through the roar */
  bounce(v: number, pan: number) { if (!this.ready) return; const { web } = this, k = web ? smooth(0.5, 7, v) : clamp01(v / 11), h = this.contact(blow(BOUNCE, k), pan, 0.07); if (!h) return; if (web && v > 2) this.aside(web.t, 0.2); if (h.made) return; const { d } = h; this.tone('sine', 150, 65, 0.12 + k * 0.3, 0.002, 0.08, d); this.burst('lowpass', 1500, 300, 0.7, 0.05 + k * 0.12, 0.001, 0.05, d); }
  /** he goes down on the grass at v m/s */
  slide(pan: number, v = 10) { if (!this.ready) return; const h = this.contact(blow(SLIDE, (v - 7) / 6), pan); if (!h || h.made) return; const { d } = h; this.burst('bandpass', 2600, 900, 0.7, 0.34, 0.05, 0.42, d); this.burst('lowpass', 300, 120, 0.7, 0.3, 0.01, 0.3, d); }
  /** The boot that takes the load of a blow slips and bites again: a torn end of a slide, over in a tenth of a second. Wet grass hisses, dry grass rasps. k = 0..1, how far it slips */
  scuff(k: number, pan: number, wet = false) {
    if (!this.ready) return; const g = lerp(0.12, 0.42, clamp01(k)), share = this.room.admit('scuff', g, this.c.currentTime); if (!share) return; const f = this.c.createBiquadFilter(), e = this.env(1, 0.01, lerp(0.14, 0.34, clamp01(k)));
    f.type = 'bandpass'; f.Q.value = 0.5; f.frequency.value = (wet ? 3300 : 1900) * (0.85 + Math.random() * 0.3) * lerp(1, 0.7, this.far); f.connect(e).connect(this.wet(0.03, pan)); if (this.take('slide', g * share, f, lerp(1.4, 1.05, clamp01(k)), 0, 0.12)) return;
    this.burst('bandpass', wet ? 3600 : 2100, wet ? 1700 : 900, 0.7, g * share, 0.008, lerp(0.12, 0.3, clamp01(k)), f);
  }
  /** The air goes out of somebody: a short rough vowel. `who` = his number, everybody has a voice of his own. It comes a moment after the blow, never at the same one, and only now and then (Breath). True = it is heard */
  grunt(k: number, pan: number, who = -1): boolean {
    if (!this.ready || !this.breath.ask(who, k, this.c.currentTime)) return false; const late = 0.045 + Math.random() * 0.075, voice = who < 0 ? 1 : 1 + (((who * 7) % 11) - 5) * 0.018, d = this.wet(0.18, pan); if (this.take('grunt', 0.32 + k * 0.46, d, voice, late, 0.04)) return true; const c = this.c, t = c.currentTime + late, o = c.createOscillator(), n = c.createOscillator(), e = c.createGain(), f0 = (128 + Math.random() * 46) * voice, T = 0.16 + k * 0.16; o.type = n.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 1.25, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + T); n.frequency.setValueAtTime(f0 * 1.27 + 5, t); n.frequency.exponentialRampToValueAtTime(f0 * 0.70, t + T);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.32 + k * 0.4, t + 0.018); e.gain.exponentialRampToValueAtTime(0.0008, t + T); for (const [f, q, g] of [[640, 6, 1], [1120, 8, 0.55], [2500, 9, 0.18]]) { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.setValueAtTime(f * 1.08, t); b.frequency.exponentialRampToValueAtTime(f * 0.82, t + T); b.Q.value = q; a.gain.value = g; o.connect(b); n.connect(b); b.connect(a); a.connect(e); } e.connect(d); o.start(t); n.start(t); o.stop(t + T + 0.05); n.stop(t + T + 0.05); return true;
  }
  /** somebody runs into somebody, or into something: k = 0..1, how hard. Shirts that rub on each other are heard past the filter that makes the blow dark, further away hardly any more */
  thud(k: number, pan: number, what: keyof typeof MEET = 'body') { if (!this.ready) return; const h = this.contact(blow(MEET[what], k), pan, what === 'board' ? 0.05 : 0.09); if (!h) return; const { d } = h; if (what === 'crash' || (k > 0.65 && what !== 'nudge')) this.gap(0.2 * Math.max(k, 0.65), 0.08); if (CLOTH.has(what)) { const r = 0.85 + Math.random() * 0.35; this.burst('bandpass', 2900 * r, 1500 * r, 0.8, lerp(0.08, 0.2, clamp01(k)) * h.k * lerp(1, 0.5, this.far), 0.005, lerp(0.09, 0.2, clamp01(k)), h.n); } if (h.made) return; this.tone('sine', 120, 38, 0.35 + k * 0.4, 0.002, 0.16, d); this.burst('lowpass', 700, 160, 0.8, 0.3 + k * 0.3, 0.001, 0.12, d); this.burst('bandpass', 3200, 1500, 1, 0.12 * k, 0.001, 0.04, d); }
  /** the ball runs into a man at v m/s: a leg, or anything above it */
  block(v: number, leg: boolean, pan: number, hot = false) {
    if (!this.ready) return; const k = smooth(5, 34, v), h = this.contact(blow(leg ? SHIN : CHEST, k), pan); if (!h) return; if (k > 0.6) this.gap(0.18 * k); if (h.made) { this.take('hit', (hot ? 0.8 : lerp(0.15, leg ? 0.35 : 0.55, k)) * h.k, h.d, 0.86); return; }
    this.tone('sine', leg ? 190 : 125, leg ? 80 : 45, 0.2 + k * 0.45, 0.002, leg ? 0.07 : 0.14, h.d); this.burst('lowpass', leg ? 2200 : 800, 240, 0.8, 0.2 + k * 0.35, 0.001, 0.08, h.d);
  }
  /** The frame at v m/s. The knock is what counts, the ring behind it only tells that it was metal */
  post(pan: number, v = 27, bar = false) { if (!this.ready) return; const k = smooth(6, 34, v), h = this.contact({ ...blow(bar ? BAR : POST, k), ring: bar ? RING.bar : RING.post }, pan, 0.03); if (!h) return; const { d, way } = h; this.gap(0.2 * k, 0.1); if (h.made) return; for (const [f, g, t] of [[412, .4, 1.1], [981, .3, .8], [1543, .22, .6], [2410, .14, .4], [3370, .08, .25]]) this.tone('sine', f, f * 0.995, g, 0.001, t, way); this.tone('sine', 140, 60, 0.7, 0.001, 0.12, d); this.burst('highpass', 3000, 3000, 0.7, 0.3, 0.001, 0.03, d); }
  /** The netting stops it at v m/s, the pace before the contact. tight = 0 in the middle of it, 1 at the frame; out = from the wrong side: only a dull rustle, nothing is caught there. In a goal the stands make more room for it, also for one that only just gets there, and go up right behind it.
   *  The first moment is dark and opens up within a few hundredths of a second: with all of its edge at once it is the crack of a whip.
   *  `v` comes from the picture and lags behind: where the ball has been shown step by step it is no faster than it really was. That counts when side or roof have had it first */
  net(pan: number, v = 24, tight = 0.4, out = false) {
    if (!this.ready) return; const t = this.c.currentTime, { seen, mesh } = this; if (mesh.pace && t - this.shown < WEB.KNOWN) v = Math.min(v, mesh.pace);
    const k = smooth(4, 36, v), first = out || this.leads(k, t), goal = !out && t < this.scored, /** hard and in the middle: there the cloth hangs free */ loose = first && !out ? k * (1 - clamp01(tight)) : 0, { HISS, SWAY } = SHEETS.back, b = blow(NET, k), h = this.contact({ ...b, g: b.g * (out ? 0.62 : first ? 1 : WEB.AFTER), cut: b.cut * (out ? 0.55 : lerp(1, 0.84, clamp01(tight)) * (first ? lerp(1, HISS, loose) : 0.7)), echo: b.echo * (goal ? 1.3 : out ? 0.6 : 1), rate: lerp(0.9, 1.08, tight) * (out ? 0.92 : 1) }, pan, 0.04); if (!h) return;
    const { d } = h, open = d.frequency.value; d.frequency.setValueAtTime(open * lerp(0.36, 0.46, k), t); d.frequency.setTargetAtTime(open, t + 0.01, 0.03);
    if (loose) { d.frequency.setTargetAtTime(open * (1 - 0.45 * SWAY * loose), t + 0.48 * WEB.SWING, 0.03); d.frequency.setTargetAtTime(open, t + 0.82 * WEB.SWING, 0.03); } /* away from us and back, together with its cords in weave() */ d.frequency.setTargetAtTime(open * 0.6, t + 0.3, 0.3);
    if (!out) {
      const straight = seen.v > 3 && Math.abs(seen.v - v) < 0.25 * v /* it is this ball, not one that is shown again */ ? Math.abs(seen.vx) / seen.v : 1; d.channelCount = 2; d.channelCountMode = 'explicit'; /* as for a boot, see contact() */ this.bag(k, clamp01(tight), straight, h.k, d, first ? SHEETS.back : SHEETS.after);
      if (!first) this.aside(this.told.t, 0.2 * k); else { this.told = { t, k }; if (goal) this.gap(lerp(0.32, 0.5, k), 0.2); else this.gap(0.3 * k, 0.16); } this.web = { x: seen.x, t, left: WEB.SECS, k: smooth(10, 32, v * straight), tight: clamp01(tight), pan, told: false }; if (goal) { const { joy } = this; this.joy = null; joy?.(); }
    }
    if (h.made) return; this.burst('bandpass', 2300, 900, 0.6, 0.45, 0.02, 0.36, d); this.burst('bandpass', 3200, 1500, 1, 0.16, 0.05, 0.4, d, 0.04);
  }
  /** is a contact of k = 0..1 with the net a blow of its own, or only what comes behind the last one? See WEB */
  private leads(k: number, t: number) { return t - this.told.t > WEB.ONE || k > this.told.k + WEB.WORSE; }
  /** The ball after every step of the match, when all that has happened in it is told: has it run into side or roof of the net? The match has no word for that (netting.ts). `from` says on which side it is heard, and is only asked if there is something to hear */
  ball(b: Scene['ball'], from: () => number) { const touch = this.mesh.look(b); if (!this.ready) return; this.shown = this.c.currentTime; if (touch) this.graze(touch, from()); }
  /** Side or roof. What goes straight into them counts, the rest of its pace only a little. A firm one is caught there, softer than at the back and without its edge, a light one is no more than cloth that is rubbed. In a goal the net has shaken now, whichever sheet it was, and the ground goes up */
  private graze({ face, into, pace }: Touch, pan: number) {
    const t = this.c.currentTime, S = SHEETS[face], k = smooth(WEB.LEANS, WEB.HARD, lerp(into, pace, 0.2)), first = this.leads(k, t); if (!first && t - this.told.t < WEB.SOON) return;
    const hit = first && k > WEB.FIRM, goal = t < this.scored, g = hit ? lerp(0.42, 0.8, k) : lerp(0.16, 0.34, k), share = this.room.admit('cloth', g, t); if (!share) return;
    const n = this.wet(0.16, pan), d = this.c.createBiquadFilter(), hiss = hit ? lerp(1, S.HISS, k) : 1, open = lerp(2000, 4200, k) * hiss * lerp(1, 0.65, this.far) * (0.9 + Math.random() * 0.2); n.gain.value = lerp(1, 0.86, this.far); d.type = 'lowpass'; d.Q.value = 0; d.channelCount = 2; d.channelCountMode = 'explicit'; d.connect(n);
    d.frequency.setValueAtTime(open * 0.4, t); d.frequency.setTargetAtTime(open, t + 0.01, 0.035); d.frequency.setTargetAtTime(open * 0.55, t + 0.3 * S.LONG, 0.2);
    if (hit) { // the recording swells into it and is gone when the sheet is still again
      const e = this.c.createGain(); e.gain.setValueAtTime(0.4, t); e.gain.setTargetAtTime(1, t + 0.004, 0.02); e.gain.setTargetAtTime(0, t + 0.34 * S.LONG * hiss, 0.15 * S.LONG * hiss); e.connect(d); this.take('net', 0.72 * g * share, e, 0.92 * Math.sqrt(S.PITCH));
      this.bag(k, 0, into / pace, share, d, S); this.told = { t, k }; if (goal) this.gap(lerp(0.3, 0.46, k), 0.18); else this.gap(0.26 * k, 0.12);
    } else { for (const i of [-1, 1]) this.weave(lerp(0.12, 0.24, k) * S.RUB * share, S.PITCH, 0.5 * S.LONG, i, d, i > 0 ? 0.01 : 0.032, 0.9); if (first) this.gap(0.15, 0.1); }
    if (goal) { const { joy } = this; this.joy = null; joy?.(); }
  }
  /** A swelling brush of nylon, the tug on the next rows, then a lighter
   * ripple. No kick drum or abrupt attack on the frame. */
  private bag(k: number, tight: number, straight: number, share: number, d: AudioNode, S: Sheet = SHEETS.back) {
    const f = lerp(1, 1.5, tight) * S.PITCH * (0.95 + Math.random() * 0.1), long = lerp(1, 0.62, tight) * S.LONG, push = lerp(0.7, 1, straight) * S.BODY * share;
    this.burst('bandpass', 435 * f, 345 * f, 0.85, lerp(0.105, 0.38, k) * push, lerp(0.065, 0.024, k) * S.SWELL, lerp(0.30, 0.39, k) * long, d);
    if (k > 0.2 && S.EDGE) this.burst('bandpass', 1800 * f, 1050 * f, 0.85, 0.16 * k * lerp(0.7, 1, tight) * S.EDGE * share, 0.029, 0.21 * long, d);
    if (k > 0.35) this.burst('bandpass', 1050 * f, 720 * f, 0.85, 0.23 * k * lerp(1, 0.5, tight) * push, 0.047, 0.29 * long, d, lerp(0.15, 0.09, tight));
    const first = Math.random() < 0.5 ? 1 : -1; for (const i of [0, 1]) this.weave(lerp(0.16, 0.39, k) * lerp(1.3, 1, straight) * lerp(1, 1.2, tight) * S.RUB * share, f, lerp(0.34, 0.8, k) * long, i ? -first : first, d, 0.012 + i * 0.026, 0.94, S.SWAY * k * (1 - tight));
  }
  /** Cords that draw tight one after the other, from where the ball is out to one side. No even hiss: every knot lets a little more or less of it through, and the recording runs through the same knots, only its rustle, without the blow it begins with. sway = 0..1: loose cloth swings, so its rustle goes and comes again instead of only dying away */
  private weave(g: number, f: number, long: number, side: number, dest: AudioNode, at: number, rate = 0.94, sway = 0) {
    const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), q = c.createBiquadFilter(), e = c.createGain(), p = c.createStereoPanner(), l = this.R.net; s.buffer = this.white; s.loop = true; q.type = 'bandpass'; q.Q.value = 0.8; q.frequency.setValueAtTime(1300 * f, t); q.frequency.exponentialRampToValueAtTime(640 * f, t + long);
    e.gain.setValueAtTime(0, t); for (let u = 0.012; u < long; u += 0.018 + Math.random() * 0.034) e.gain.setTargetAtTime(g * Math.min(1, u / 0.05) * Math.exp(-u / (0.38 * long)) * (0.4 + Math.random()) * (1 - sway * (0.5 - 0.5 * Math.cos((2 * Math.PI * u) / WEB.SWING))), t + u, 0.007); e.gain.setTargetAtTime(0, t + long, 0.03);
    p.pan.setValueAtTime(0.12 * side, t); p.pan.linearRampToValueAtTime(0.7 * side, t + 0.5 * long); s.connect(q).connect(e).connect(p).connect(dest); s.start(t, Math.random()); s.stop(t + long + 0.2); if (l?.length) this.buf(l[side > 0 ? 0 : l.length - 1].b, e, 2, rate * (0.97 + Math.random() * 0.06), at, 0.1);
  }
  /** The net has been stretched and throws the ball out again: the cloth runs home behind it. The way back of the contact, softer: it swells, it rises, there is no blow in it */
  private slack({ t, k, tight, pan }: Web) {
    const g = lerp(0.16, 0.5, k), share = this.room.admit('slack', g, this.c.currentTime); if (!share) return; const f = lerp(1, 1.35, tight) * (0.97 + Math.random() * 0.06), long = lerp(1, 0.7, tight), n = this.wet(0.14, pan), d = this.c.createBiquadFilter(); n.gain.value = lerp(1, 0.86, this.far);
    d.type = 'lowpass'; d.Q.value = 0; d.frequency.value = lerp(1900, 3600, k) * lerp(1, 0.65, this.far); d.channelCount = 2; d.channelCountMode = 'explicit'; d.connect(n); this.burst('bandpass', 670 * f, 1100 * f, 0.8, 0.65 * g * share, 0.07, 0.34 * long, d); for (const i of [-1, 1]) this.weave(0.55 * g * share, 0.8 * f, 0.55 * long, i, d, i > 0 ? 0.03 : 0.05, 0.8); this.aside(t, 0.24 * k);
  }
  /** something small in the net, and the stands leave it a little room, unless they still do so for the contact itself (since `t`) */
  private aside(t: number, k: number) { if (this.c.currentTime - t > WEB.ROOM) this.gap(k, 0.08); }
  /** The ball as everybody sees it, once per picture while the match runs. The match has no word for a net that lets go: it is heard when the ball really comes back, however slow the time runs. One that lies still is not the ball of this contact, it stands there while another one is shown */
  private follow(b: Scene['ball'] | undefined, dt: number) {
    const { web, seen } = this, free = !!b && !b.owner; if (web && ((web.left -= dt) < 0 || !free)) this.web = null; else if (web && b!.x !== web.x) { web.x = b!.x; if (!web.told && -b!.vx * Math.sign(b!.x) > WEB.OUT) { web.told = true; this.slack(web); } }
    seen.x = b?.x ?? NaN; seen.vx = free ? b!.vx : 0; seen.v = free ? hypot(b!.vx, b!.vy, b!.vz) : 0;
  }
  /** A keeper gets to a ball that comes at v m/s. Not always with his gloves, and not always with both: `out` says how he has met it, and what is drawn with one glove (actors.ts) is heard with one. Without it only the movement can tell */
  glove(hot: boolean, pan: number, kind: SaveKind = 'mid', caught = false, v = 26, out?: Save['out']) {
    if (!this.ready) return; if (kind === 'leg' || kind === 'block') { this.block(v, kind === 'leg', pan, hot); return; }
    const by = caught ? CATCH : kind === 'punch' ? FIST : out === 'tip' || kind === 'tip' ? FINGERS : PARRY, k = hot ? 1 : smooth(5, 34, v), h = this.contact(blow(by, k), pan); if (!h) return; const { d } = h; if (k > 0.6) this.gap(0.18 * k); if (h.made) { if (hot && by !== FINGERS) this.take('hit', 0.65, d, 0.88); return; } this.burst('bandpass', 1600, 420, 0.8, 0.9, 0.001, 0.07, d); this.tone('sine', 210, 70, 0.6, 0.002, 0.11, d); if (hot) this.tone('sine', 80, 30, 0.9, 0.002, 0.4, d); }
  /** 1 = one long blast, 2 = half time, 3 = full time; sharp = n short ones, a foul or "play". The stands leave a gap for it, only a goal has them all to itself */
  whistle(n: number, sharp = false) {
    if (!this.ready) return; const d = this.wet(0.35); if (this.c.currentTime >= this.hail) this.gap(PIERCE, sharp ? 0.25 : 0.4); if (sharp ? this.take('short', 0.62, d, 1, 0, 0.012) : this.take(n === 1 ? 'whistle' : n === 2 ? 'half' : 'full', 0.62, d, 1, 0, 0.008)) { if (sharp && n > 1) this.take('short', 0.66, d, 1, 0.34, 0.012); return; }
    const c = this.c; let at = 0; for (let i = 0; i < n; i++) { const dur = n === 1 ? 0.42 : i === n - 1 ? 1.15 : 0.32, t = c.currentTime + at; for (const f of [2090, 2310, 4400]) { const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.03); l.type = 'triangle'; l.frequency.value = 34; lg.gain.value = 0.09; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(f > 4000 ? 0.03 : 0.17, t + 0.015); g.gain.setValueAtTime(f > 4000 ? 0.03 : 0.17, t + dur - 0.04); g.gain.linearRampToValueAtTime(0, t + dur); l.connect(lg).connect(g.gain); o.connect(g).connect(d); o.start(t); o.stop(t + dur); l.start(t); l.stop(t + dur); } this.burst('bandpass', 2300, 2300, 3, 0.10, 0.01, dur, d, at); at += dur + 0.1; }
  }
  /** a quick move: boots brush the grass */
  whoosh(pan: number) { if (!this.ready) return; const d = this.wet(0.06, pan); if (this.take('slide', 0.26, d, 1.5, 0, 0.12)) return; this.burst('bandpass', 500, 3200, 1.1, 0.5, 0.06, 0.16, d); this.burst('bandpass', 2800, 700, 1.1, 0.35, 0.02, 0.16, d, 0.14); }
  /** clean strike: a crisp edge on the kick of the same moment, not a second kick */
  ping(pan = 0) { if (this.ready) this.burst('bandpass', 3000, 1700, 1.4, 0.4, 0.001, 0.045, this.wet(0.25, pan)); }
  /** the FIRTINA meter is full: the stands feel it, and so does the chest */
  power(mine: boolean) { if (!this.ready) return; this.tone('sine', mine ? 96 : 70, 34, 0.6, 0.004, 0.6, this.sfx); if (mine) this.stand('clap', 0.75) || this.roar(0.4); else this.stand('boo', 0.5) || this.boo(0.6); this.terrace.lift(0.6); }
  ui(up = true) { if (!this.ready) return; this.tone('square', up ? 520 : 392, up ? 1040 : 262, 0.10, 0.002, 0.10, this.sfx); this.tone('triangle', up ? 780 : 300, up ? 1560 : 196, 0.16, 0.002, 0.16, this.sfx, 0.05); }
  /** the shot is in its sweet spot: one soft knock as it gets there */
  charge(k: number) { if (!this.ready || k < 0) return; const t = this.c.currentTime, on = t - this.lastCharge > 0.15; this.lastCharge = t; if (on) { this.tone('sine', 190, 120, 0.2, 0.002, 0.07, this.sfx); this.burst('bandpass', 1500, 1100, 3, 0.07, 0.001, 0.03, this.sfx); } }
  swell(slow: boolean) { if (!this.ready || this.R.storm) return; this.burst('bandpass', slow ? 3000 : 200, slow ? 180 : 3600, 1, 0.35, slow ? 0.02 : 0.3, 0.5, this.sfx); }
  /** everything holds its breath: the stands gasp, a blow deep in the chest */
  cutin(k = 1) { if (!this.ready) return; this.tone('sine', 88, 30, 0.8 * k, 0.004, 0.75, this.sfx, 0.05); this.tone('triangle', 176, 60, 0.2 * k, 0.003, 0.3, this.sfx, 0.05); if (this.stand('gasp', 0.5 * k, 0, this.aloft())) return; this.burst('bandpass', 260, 5600, 0.9, 0.5 * k, 0.24, 0.10, this.sfx); }

  // ---- terraces
  /** one event of the match, right after the step it happened in: chances that come to nothing the stands answer by themselves (terrace.ts), everything else they are told */
  hear(e: Ev, S: Scene) { if (!this.ready) return; if (e.e === 'goal') this.prize = worth(e, S); this.terrace.hear(e, S); }
  /** 1 and more = the whole ground explodes; less = a cheer */
  roar(big = 1) {
    if (!this.ready) return; const all = big >= 0.7; if (all) { this.clear(); this.terrace.lift(1, 2.5); this.hail = this.c.currentTime + 1.4; } else this.terrace.lift(0.35 + 0.5 * big); this.chantT = Math.max(this.chantT, all ? 16 : 8);
    const way = all ? this.wave(WAVE.HELD) : this.aloft(); if (all) { const { prize } = this, size = Math.min(big, 1); this.prize = WAVE.ANY; this.joy = () => this.erupt(way, prize, size); if (big >= 1) this.feet(way, WAVE.LATE); } if (all ? this.stand('goal', 1.2 * Math.min(big, 1.15), 0, way) : this.stand('clap', 0.45 + big * 0.8, this.terrace.grief, way)) { if (big >= 1) this.stand('clap', 0.5, 0.5, way); return; }
    this.buf(this.B.ro, way, 1.9 * big); this.buf(this.B.ro, way, 1.3 * big, 0.92, 0.35); const g = this.bed.g.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.linearRampToValueAtTime(0.9 * big, t + 0.25); g.linearRampToValueAtTime(0.4, t + 6);
  }
  /** the final whistle, and it is ours */
  win() { if (!this.ready) return; this.clear(); this.terrace.lift(1, 2.5); if (this.stand('win', 1.2)) this.stand('goal', 0.7, 0.1); else this.roar(1); }
  /** The ball is in at the wrong end: our stands groan, far away a corner goes mad. When the net shakes it is that corner alone that gets louder and clearer, the more so the more the goal is worth to them */
  silence() {
    if (!this.ready) return; this.clear(); this.chantT = Math.max(this.chantT, 18); const way = this.wave(), { prize } = this; this.prize = WAVE.ANY; if (!this.stand('hush', 1, 0, way)) { this.boo(1); this.roar(0.28); return; } const f = this.c.createBiquadFilter(), p = this.c.createStereoPanner(), far = this.c.createGain(); f.type = 'lowpass'; f.frequency.value = 1900; p.pan.value = 0.75; far.gain.value = 0.85; f.connect(far).connect(p).connect(way); this.take('goal', 0.44, f, 1, WAVE.AWAY, 0.03); this.terrace.sink(0.45);
    this.joy = () => { const t = this.c.currentTime + 0.14; f.frequency.setTargetAtTime(2700, t, 0.25); far.gain.setTargetAtTime(lerp(1.05, 1.5, prize), t, 0.2); };
  }
  /** from 0.9 a big groan, below that a gasp. A small one only if there is room for it */
  ooh(k = 1) { if (!this.ready || (k < 0.6 && !this.terrace.room())) return; this.terrace.lift(0.4 + 0.45 * Math.min(k, 1)); this.chantT = Math.max(this.chantT, 6); if (k >= 0.9 ? this.stand('miss', 0.8 * Math.min(k, 1.2), 0, this.aloft()) : this.stand('gasp', 0.35 + k * 0.6, 0, this.aloft())) return; this.buf(this.B.oo, this.crowd, 1.25 * k, 0.95 + Math.random() * 0.1); }
  boo(k = 1) { if (!this.ready) return; this.chantT = Math.max(this.chantT, 6); if (this.stand('boo', 0.3 + 0.65 * Math.min(k, 1.2))) return; this.buf(this.B.bo, this.crowd, 0.95 * k); }
  ole(k = 1) { if (!this.ready) return; this.terrace.lift(0.6); if (this.stand('ole', 0.4 + 0.5 * k)) return; this.buf(this.B.ol, this.crowd, 1.5 * k, 0.97 + Math.random() * 0.06); }
  /** once per frame; dt = 0 while the game is paused, duck < 0.2 = a face fills the screen */
  update(dt: number, now: Moment & { S: Pick<Sim, 'lastAttack'> | null }, duck: number) {
    if (!this.ready || (!now.S && this.c.state === 'suspended')) return; const t = this.c.currentTime, set = (p: AudioParam, v: number, k: number) => p.setTargetAtTime(v, t, k), playing = now.S?.phase === 'play', last = now.S?.lastAttack ?? -1; for (const cry of this.terrace.step(dt, { ...now, last })) this.shout(cry); if (dt > 0) { this.follow(now.S?.ball, dt); this.ebb(now); const { tail } = this; if (tail && (tail.left -= dt) < 0) { this.tail = null; tail.f(); } }
    const { breath } = this.terrace, talk = !!this.talk && t < this.talk.end, back = talk ? lerp(1, this.talk!.duck, this.vol.voice) : 1, soon = talk || breath > 0.02 ? 0.07 : 0.3; set(this.crowd.gain, STANDS * this.vol.crowd * back * (1 - HOLD * breath) * (duck < 0.2 ? 0.62 : 1) * (dt > 0 ? 1 : 0.45), soon); if (this.spare) set(this.spare.lift.gain, 1 / back, soon);
    if (this.beds) { const { calm, hot, tone } = this.terrace.beds; set(this.beds.calm.gain, calm, 0.3); set(this.beds.hot.gain, t < this.hail ? hot * 0.6 : hot, 0.25); set(this.beds.tone.frequency, tone, 0.25); set(this.bed.g.gain, 0, 0.3); if (this.murmur) set(this.murmur.gain, 0, 0.3); }
    else { set(this.bed.g.gain, 0.10 + this.mood * 0.42, 0.25); set(this.bed.f.frequency, 520 + this.mood * 820, 0.3); if (this.murmur) set(this.murmur.gain, 0.28 + this.mood * 0.55, 0.3); }
    set(this.music.gain, this.musicOn ? (this.song === 'title' ? TITLE * this.vol.menu : 0) * duck : 0, 0.12); if (this.song !== 'none') this.sequencer();
    // now and then a block starts to sing or to clap, never into something else, and nobody sings through the last attack
    this.chantT -= dt; if (this.chantT < 0 && playing && last < 0 && !talk && this.mood < 0.75) { this.chantT = 30 + Math.random() * 28; const p = this.c.createStereoPanner(); p.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.4); p.connect(this.crowd); this.take('chant', 0.95, p, 1, 0, 0.02); }
    const line = this.caller?.step(dt); if (line) this.speak(line); this.reel();
  }

  // ---- the commentator
  /** who speaks: 'tr', 'en' or nobody, 'off' */
  get lang() { return this.tongue; }
  /** changes him at any time, also in the middle of a match, and remembers it. The one before stops at once and his recordings go; the new one starts to talk as soon as his first ones are there */
  setLang(l: Lang) { saveLang(l); if (l === this.tongue) return; this.tongue = l; this.hire(); }
  /** the shirts of our side and theirs, if the commentators have a word for both ("Kırmızılar golü buldu!"), or null: then he calls no side by its colour */
  colours(home: Colour | null, away: Colour | null) { this.shirts = home && away ? [home, away] : null; if (this.caller) this.caller.sides = this.shirts; }
  /** the recordings of the chosen language; whatever was there or on its way before is let go */
  private hire() {
    this.coming?.abort(); this.hush(); this.caller = this.tape = null; const l = this.tongue; if (l === 'off') return; const { signal } = (this.coming = new AbortController());
    Voice.load(l, signal).then((v) => { if (signal.aborted) return; this.tape = v; this.caller = new Commentator(v.index, this.memory(), Math.random, v); this.caller.sides = this.shirts; }, (e) => { if (!signal.aborted) console.warn(`${l}: spiker kaydı yok, maç spikersiz sürüyor`, e); });
  }
  /** news of the match, each on its own. One sentence at a time; the rules are in commentator.ts */
  say(...news: (News | Say)[]) { if (!this.ready || this.muted || !this.caller) return; for (const n of news) this.caller.say(n); this.reel(); }
  /** what he is about to say gets decoded while he still waits for his moment */
  private reel() { if (this.caller?.waiting) for (const l of this.caller.next) this.tape!.fetch(l); }
  /** a new match */
  match() { this.hush(); this.caller?.match(); this.terrace.match(); this.web = this.joy = this.tail = null; this.prize = WAVE.ANY; this.mesh = new Netting(); this.told = { t: -9, k: 0 }; }
  hush() { this.caller?.hush(); this.cut(); }
  private speak(l: Line) { const b = this.tape?.take(l); if (!b) return; this.cut(); const s = this.c.createBufferSource(), g = this.c.createGain(), now = this.c.currentTime, t = now + (STRUCK.has(l.kind) ? Math.min(LATE, this.room.over(CLEAR, now)) : 0), loud = this.mood > 0.8; s.buffer = b; g.gain.value = loud ? 1.3 : 1; s.connect(g).connect(this.voice); s.start(t); this.talk = { s, g, at: t, end: t + b.duration, cry: l.kind === 'goal_long', duck: loud ? 0.66 : 0.55 }; this.memory(this.caller!.memory); this.onPlay?.('v_' + l.kind, l.i, t, b.duration, 1, 1); }
  private cut() { const k = this.talk; if (!k) return; this.talk = null; const t = this.c.currentTime; if (t >= k.end) return; k.g.gain.setTargetAtTime(0, t, 0.025); k.s.stop(t + 0.15); this.onPlay?.('cut', 0, t, 0, 0, 1); }

  // ---- original music for the menu only: a galloping arcade-rock loop in E minor. During a match you hear the match and the stands
  startSong(s: 'title' | 'none') { if (this.song === s) return; this.song = s; this.step = 0; if (this.c) this.nextBeat = this.c.currentTime + 0.08; }
  /** distant rocket */
  boom(at = 0) { if (!this.ready || this.take('boom', 0.6, this.sfx, 1, at, 0.12)) return; this.tone('sine', 120, 38, 0.5, 0.004, 0.5, this.sfx, at); this.burst('lowpass', 900, 160, 0.6, 0.35, 0.004, 0.9, this.sfx, at); this.burst('highpass', 5200, 3000, 0.6, 0.06, 0.1, 0.8, this.sfx, at + 0.12); }
  private sequencer() {
    const c = this.c, bpm = 148, st = 60 / bpm / 4; if (this.nextBeat < c.currentTime - 0.3) this.nextBeat = c.currentTime + 0.03;
    while (this.nextBeat < c.currentTime + 0.14) { this.note(this.step, this.nextBeat - c.currentTime, st); this.nextBeat += st; this.step++; }
  }
  private note(n: number, at: number, st: number) {
    const bar = Math.floor(n / 16), s = n % 16, m = this.music, roots = [40, 40, 43, 45, 40, 40, 48, 47], r = roots[bar % roots.length], full = bar >= 2;
    // drums
    if (full && (s === 0 || s === 8 || s === 10 || (bar % 4 === 3 && s === 14))) { this.tone('sine', 150, 42, 0.9, 0.002, 0.16, m, at); this.burst('lowpass', 1200, 200, 0.7, 0.2, 0.001, 0.02, m, at); }
    if (full && (s === 4 || s === 12)) { this.burst('bandpass', 1900, 1200, 0.6, 0.62, 0.001, 0.15, m, at); this.tone('triangle', 230, 130, 0.5, 0.001, 0.09, m, at); }
    if (s % 2 === 0) this.burst('highpass', 8200, 8200, 0.7, s % 4 === 2 ? 0.17 : 0.09, 0.001, s % 4 === 2 ? 0.07 : 0.03, m, at);
    if (n % 128 === 0 && full) this.burst('highpass', 5200, 4000, 0.5, 0.4, 0.002, 1.1, m, at);
    // gallop bass
    if (s % 4 !== 1) this.synth(mtof(r - 12), 'sawtooth', 0.42, st * 0.85, 620, m, at);
    // power chords
    if (full && (s === 0 || s === 3 || s === 6 || s === 10 || s === 13)) for (const k of [0, 7, 12]) this.synth(mtof(r + k + 12), 'sawtooth', 0.12, st * (s === 6 ? 3.4 : 2.2), 2100, m, at, 7);
    // lead
    const L: Record<number, [number, number][]> = { 0: [[0, 76], [3, 79], [6, 81], [10, 83]], 1: [[0, 86], [4, 83], [6, 81], [8, 79], [12, 81]], 2: [[0, 83], [3, 79], [6, 86], [10, 88]], 3: [[0, 88], [4, 86], [8, 83], [10, 81], [12, 83]], 4: [[0, 76], [3, 79], [6, 81], [10, 83]], 5: [[0, 86], [4, 88], [6, 91], [12, 88]], 6: [[0, 84], [4, 88], [8, 91], [12, 88]], 7: [[0, 87], [4, 83], [8, 87], [12, 90]] };
    if (full) for (const [q, note] of L[bar % 8] ?? []) if (q === s) { this.synth(mtof(note), 'square', 0.11, st * 3.2, 4200, m, at, 5); this.synth(mtof(note - 12), 'sawtooth', 0.08, st * 3.2, 3000, m, at, 9); }
  }
  private synth(f: number, type: OscillatorType, g: number, d: number, cut: number, dest: AudioNode, at: number, det = 0) { const c = this.c, t = c.currentTime + at, e = this.env(g, 0.006, d, at), fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut * 1.8, t); fl.frequency.exponentialRampToValueAtTime(cut * 0.6, t + d); fl.Q.value = 1.4; for (const x of det ? [-det, det] : [0]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = x; o.connect(fl); o.start(t); o.stop(t + d + 0.05); } fl.connect(e).connect(dest); }
  heartbeat(dt: number, on: boolean, k = 1, every = 0.82) { if (!this.ready || !on) { this.heart = 0; return; } this.heart -= dt; if (this.heart <= 0) { this.heart = every; this.tone('sine', 62, 36, 0.55 * k, 0.005, 0.16, this.sfx); this.tone('sine', 56, 34, 0.4 * k, 0.005, 0.16, this.sfx, every * 0.25); } }
  /** how loud the player wants a part: 0 = silent, 1 = as it was mixed. Works at any time and is remembered; M still silences everything */
  level(p: Part) { return this.vol[p]; }
  setLevel(p: Part, v: number) {
    this.vol[p] = toLevel(v, this.vol[p]); saveLevels(this.vol); if (!this.c) return; const set = (g: GainNode, x: number) => g.gain.setTargetAtTime(x, this.c.currentTime, 0.03);
    if (p === 'sfx') { set(this.sfx, PITCH * this.vol.sfx); set(this.echo, ECHO * this.vol.sfx); } else if (p === 'voice') set(this.voice, SPEECH * this.vol.voice);      // stands and music follow in update()
  }
  setMuted(m: boolean) { this.muted = m; if (m) this.hush(); if (this.c) for (const g of [this.master, this.spare?.sum]) g?.gain.setTargetAtTime(m ? 0 : VOL, this.c.currentTime, 0.05); }
}
