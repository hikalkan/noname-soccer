// The camera behind the goal videos: the picture of the game's own canvas and the last node of its own sound go into the encoders of the browser (WebCodecs), one clock for both.
// Nothing else is ever looked at: no tab, no screen, no microphone. Nothing in here exists before open() is called, nothing is left after close()
//   The sound is encoded as it comes. Its last seconds are kept as they were as well: once it is known where a film begins and ends, its sound goes through the encoder again with clean ends (tails.ts)
import { shape, spoken, weave, type Said, type Shape, type Take } from './tails.ts';
import type { Bytes, Colour, Format, Piece } from './webm.ts';

/** pictures per second, and how many pixels one may have at most: 1280 x 720 */
export const FPS = 30, AREA = 1280 * 720;
const VIDEO_RATE = 8e6, AUDIO_RATE = 128e3, CODECS = [['vp09.00.31.08', 'V_VP9'], ['vp8', 'V_VP8']] as const;
/** pictures that may wait for the encoder. Whoever comes later is left out, the match does not wait */
const QUEUE = 3;
/** sound comes in blocks of so many samples */
const BLOCK = 1920;
/** the sound clock runs in little jumps, the picture clock does not: they are kept together softly, and set anew if they are further apart than this, seconds */
const APART = 0.15;
/** a cut in the sound is faded, seconds: time constant, and how long that takes */
const FADE = 0.004, FADED = 0.02;
/** packets of sound in a second, and how many silent ones go before and after the sound of a film: the encoder forgets what it heard before, and everything comes out of it without waiting for more */
const PACKETS = 50, PAD = 5, /** and how many are woven in one frame */ PART = 100;
/** a sentence that has only so much left, seconds, is as good as over */
const OVER = 0.05;

/** what comes out of the encoders. After fail() nothing comes any more */
export interface Sink { video(p: Piece): void; audio(p: Piece): void; fail(e: unknown): void }
/** a sentence of the commentator on the clock of the sound system */
type Talk = { readonly at: number; readonly end: number; readonly cry: boolean };
/** Where the sound is picked up. If there is a commentator: how to get the same sound without him, and what he has begun to say last (audio.ts, Live) */
export interface Source { c: AudioContext; out: AudioNode; bare?: () => { out: AudioNode; close: () => void }; talk?: () => Talk | null }
/** what the saver needs of a camera; tools/capture.ts has one made of cardboard */
export interface Camera {
  readonly format: Format; readonly held: boolean;
  /** seconds on the clock of the film at this animation frame. null = it stands still */ clock(now: number): number | null;
  /** takes the picture that is on the canvas, right after it was drawn. false = left out */ shoot(cv: HTMLCanvasElement, t: number, key: boolean): boolean;
  /** the film stands still: picture and sound of this time are not in it */ hold(on: boolean): void; close(): void;
  // ---- a camera without these gives a film the sound as it was encoded on the way
  /** what the commentator has said, as far back as the sound is kept */ readonly said?: readonly Said[];
  /** the sound of the film from one moment to another, with clean ends. Asked again and again until it is there, null = not yet */ sound?(from: number, to: number): Piece[] | null;
  /** no film begins before this any more */ drop?(before: number): void;
}

/** can this browser do it at all? The page has to come from https or from this computer */
export const able = () => !!globalThis.isSecureContext && ['VideoEncoder', 'VideoFrame', 'AudioEncoder', 'AudioData', 'AudioWorkletNode'].every((k) => k in globalThis);
/** the picture keeps the shape of the window and is never made larger. Both sides are even, as the encoders want it */
export function fit(w: number, h: number): [number, number] { const k = Math.min(1, Math.sqrt(AREA / (w * h))), even = (x: number) => Math.max(2, Math.round((x * k) / 2) * 2); return [even(w), even(h)]; }

/** runs beside the sound: collects blocks, left before right, one input after the other, and says which sample they begin with */
const TAP = `registerProcessor('goal-tap', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.size = ${BLOCK * 2} * (o?.numberOfInputs ?? 1); this.n = 0; this.on = true; this.b = new Float32Array(this.size); this.port.onmessage = () => { this.on = false; }; }
  process(inputs) {
    const len = inputs[0][0]?.length ?? 128; if (!this.n) this.at = currentFrame;
    for (let k = 0; k < inputs.length; k++) { const q = inputs[k], o = ${BLOCK * 2} * k + this.n; if (q[0]) { this.b.set(q[0], o); this.b.set(q[1] ?? q[0], ${BLOCK} + o); } }
    if ((this.n += len) >= ${BLOCK}) { this.port.postMessage([this.at, this.b], [this.b.buffer]); this.b = new Float32Array(this.size); this.n = 0; }
    return this.on;
  }
});`;
const tapped = new WeakMap<AudioContext, Promise<void>>();
/** once for each sound system: the name can only be given away once */
function ready(c: AudioContext) {
  let p = tapped.get(c); if (p) return p; const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
  p = c.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)); tapped.set(c, p); p.catch(() => tapped.delete(c)); return p;
}

const MATRIX: Record<string, number> = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 }, TRANSFER: Record<string, number> = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 }, PRIMARIES: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
/** 2 = not said */
const hue = (c: VideoColorSpaceInit): Colour => ({ matrix: MATRIX[c.matrix ?? ''] ?? 2, transfer: TRANSFER[c.transfer ?? ''] ?? 2, primaries: PRIMARIES[c.primaries ?? ''] ?? 2, full: !!c.fullRange });
const copy = (d: AllowSharedBufferSource): Bytes => new Uint8Array(ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d));

/** null = this browser cannot. `safe` = the graphics card has let us down before, encode without it */
export async function open(cv: HTMLCanvasElement, from: Source, sink: Sink, safe = false): Promise<Camera | null> {
  if (!able()) return null; const { c } = from, [width, height] = fit(cv.width, cv.height), sound: AudioEncoderConfig = { codec: 'opus', sampleRate: c.sampleRate, numberOfChannels: 2, bitrate: AUDIO_RATE };
  if (!(await AudioEncoder.isConfigSupported(sound)).supported) return null;
  for (const [codec, id] of CODECS) {
    const picture: VideoEncoderConfig = { codec, width, height, bitrate: VIDEO_RATE, framerate: FPS, latencyMode: 'realtime', hardwareAcceleration: safe ? 'prefer-software' : 'no-preference' };
    if (!(await VideoEncoder.isConfigSupported(picture).catch(() => null))?.supported) continue;
    await ready(c); return new Capture(from, sink, picture, sound, { codec: id, width, height, colour: null, opus: null, rate: c.sampleRate });
  }
  return null;
}

/** The sound of a film, n packets of it. First its parts are woven, one in each frame, so that no frame has to wait for it; then it goes through the encoder in one piece, between what is encoded all the time */
interface Job { from: number; to: number; n: number; fit: Shape; parts: Float32Array<ArrayBuffer>[]; out: Piece[]; /** its place among all packets that come out: it has `first` up to `end` to itself, the film begins at k */ first: number; k: number; end: number; /** samples that have gone in for its sake */ size: number }

class Capture implements Camera {
  readonly format: Format; held = false; private c: AudioContext; private sink: Sink; private video: VideoEncoder; private coder: AudioEncoder; private g: CanvasRenderingContext2D; private tap: AudioWorkletNode; /** the sound, and the same without the commentator */ private ways: { out: AudioNode; gain: GainNode; close?: () => void }[];
  /** the sound clock minus the picture clock, seconds */ private lag = NaN; /** all in samples: where the film begins, how much has been left out since, how long it is, how much has gone into the encoder, where the last block has ended */ private zero = -1; private gone = 0; private long = 0; private fed = 0; private end = 0; /** what is left out, in the order of time */ private cuts: { from: number; to: number }[] = [];
  /** the last seconds as they came in */ private tape: Take[] = []; said: Said[] = []; private talk?: () => Talk | null; /** the sentence that was heard last, and its place in the film */ private now: { talk: Talk; said: Said } | null = null;
  private jobs: Job[] = []; /** the one that was asked for last */ private job: Job | null = null; /** samples in front of the next packet that belong to no moment of the film */ private extra = 0;

  constructor({ c, out, bare, talk }: Source, sink: Sink, picture: VideoEncoderConfig, sound: AudioEncoderConfig, format: Format) {
    this.c = c; this.talk = talk; this.sink = sink; this.format = format; const cv = document.createElement('canvas'), error = (e: unknown) => this.fail(e); cv.width = format.width; cv.height = format.height; this.g = cv.getContext('2d', { alpha: false })!;
    const piece = (q: EncodedVideoChunk | EncodedAudioChunk): Piece => { const data = new Uint8Array(q.byteLength); q.copyTo(data); return { t: q.timestamp / 1e6, key: q.type === 'key', data }; };
    this.video = new VideoEncoder({ error, output: (q, m) => { const s = m?.decoderConfig?.colorSpace; if (s) format.colour = hue(s); sink.video(piece(q)); } }); this.video.configure(picture);
    this.coder = new AudioEncoder({ error, output: (q, m) => { const d = m?.decoderConfig?.description; if (d) format.opus = copy(d); this.coded(piece(q)); } }); this.coder.configure(sound);
    this.ways = [{ out }, ...(bare ? [bare()] : [])].map((q) => ({ ...q, gain: c.createGain() })); this.tap = new AudioWorkletNode(c, 'goal-tap', { numberOfInputs: this.ways.length, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); this.tap.port.onmessage = (e: MessageEvent<[number, Float32Array<ArrayBuffer>]>) => this.heard(...e.data); this.ways.forEach((q, i) => q.out.connect(q.gain).connect(this.tap, 0, i));
  }
  private fail(e: unknown) { this.close(); this.sink.fail(e); }

  clock(now: number) {
    const c = this.c, rate = c.sampleRate, raw = c.currentTime - now / 1000; this.lag = Math.abs(raw - this.lag) < APART ? this.lag + (raw - this.lag) * 0.05 : raw; this.listen();
    return this.zero < 0 || this.held ? null : now / 1000 + this.lag - (this.zero + this.gone) / rate;
  }
  shoot(cv: HTMLCanvasElement, t: number, key: boolean) {
    const v = this.video, g = this.g; if (v.state !== 'configured' || v.encodeQueueSize >= QUEUE) return false;
    try {
      // made smaller on the graphics card. If the window has got another shape meanwhile, the whole picture still is in it
      const { width: W, height: H } = g.canvas, k = Math.min(W / cv.width, H / cv.height), w = cv.width * k, h = cv.height * k; if (W - w > 1 || H - h > 1) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } g.drawImage(cv, (W - w) / 2, (H - h) / 2, w, h);
      const f = new VideoFrame(g.canvas, { timestamp: Math.round(t * 1e6), alpha: 'discard' }); try { v.encode(f, { keyFrame: key }); } finally { f.close(); } return true;
    } catch (e) { this.fail(e); return false; }
  }
  /** What is left out has to be the same time for picture and sound, to the sample. Blocks that are here already have been used, or left out, for good */
  hold(on: boolean) {
    if (on === this.held) return; this.held = on; const { c, cuts } = this, t = c.currentTime, f = Math.round(t * c.sampleRate); for (const { gain } of this.ways) gain.gain.setTargetAtTime(on ? 0 : 1, t, FADE);
    if (on) cuts.push({ from: Math.max(f + Math.round(FADED * c.sampleRate), this.end), to: Infinity }); else { const q = cuts.at(-1)!; q.to = Math.max(q.from, f, this.end); this.gone += q.to - q.from; }
  }
  private heard(at: number, pcm: Float32Array<ArrayBuffer>) {
    if (this.zero < 0) { this.zero = at; this.gone = 0; this.cuts = this.held ? [{ from: at, to: Infinity }] : []; } this.end = at + BLOCK; this.listen(); const L = this.cuts; while (L.length && L[0].to <= at) L.shift();
    for (let i = 0; i < BLOCK; ) { const f = at + i, q = L.find((q) => q.to > f); if (q && q.from <= f) { i = q.to - at; continue; } const n = Math.min(BLOCK, q ? q.from - at : BLOCK) - i; this.keep(pcm, i, n); i += n; }
  }
  /** on the tape and into the encoder. What it is like without the commentator only matters around a sentence of his */
  private keep(pcm: Float32Array<ArrayBuffer>, i: number, n: number) {
    const rate = this.c.sampleRate, at = this.long, two = pcm.length > BLOCK * 2 && !spoken(this.said, at / rate, (at + n) / rate) ? pcm.slice(0, BLOCK * 2) : pcm; this.tape.push({ at, n, i, pcm: two }); this.long += n;
    let data = pcm.subarray(0, BLOCK * 2); if (n < BLOCK) { data = new Float32Array(n * 2); data.set(pcm.subarray(i, i + n)); data.set(pcm.subarray(BLOCK + i, BLOCK + i + n), n); } this.feed(data, n);
  }
  private feed(data: Float32Array<ArrayBuffer>, n: number) {
    const s = this.coder, sampleRate = this.c.sampleRate; if (!n || s.state !== 'configured') return;
    try { const d = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((this.fed / sampleRate) * 1e6), data }); this.fed += n; try { s.encode(d); } finally { d.close(); } } catch (e) { this.fail(e); }
  }
  /** a packet comes out: of a film that was asked for, or of what is encoded all the time */
  private coded(p: Piece) {
    const k = Math.round(p.t * PACKETS), L = this.jobs; while (L.length && k >= L[0].end) this.extra += L.shift()!.size; const j = L[0];
    if (!j || k < j.first) { p.t -= this.extra / this.c.sampleRate; this.sink.audio(p); } else if (k >= j.k && k < j.k + j.n) { p.t = (k - j.k) / PACKETS; j.out.push(p); }
  }

  // ---- what the commentator says, and films without half a sentence
  /** where a moment of the sound clock lies in the film, seconds. While the film stands still that is where it has stopped */
  private place(t: number) { const rate = this.c.sampleRate, f = t * rate; return ((this.held ? Math.min(f, this.cuts.at(-1)!.from) : f) - this.zero - this.gone) / rate; }
  /** One that begins while the film stands still is never whole in it. When the film goes on, the end of his sentence comes closer again */
  private listen() {
    if (!this.talk || this.zero < 0) return; const t = this.c.currentTime, talk = this.talk(), at = this.place(t), was = this.now; if (was && was.talk !== talk) { if (t < was.talk.end - OVER) Object.assign(was.said, { to: at, torn: true }); this.now = null; }
    if (!talk || t >= talk.end) return; if (!this.now) { this.now = { talk, said: { from: this.place(talk.at), to: 0, torn: this.held, cry: talk.cry } }; this.said.push(this.now.said); } this.now.said.to = at + talk.end - t;
  }
  drop(before: number) {
    const f = before * this.c.sampleRate, k = this.tape.findIndex((q) => q.at + q.n > f); this.tape.splice(0, k < 0 ? this.tape.length : k); this.said = this.said.filter((q) => q === this.now?.said || q.to > before);
  }
  sound(from: number, to: number) {
    const rate = this.c.sampleRate, packet = Math.round(rate / PACKETS), at = Math.round(from * rate); let j = this.job; if (j?.from !== from || j.to !== to) {
      // the last blocks are still on their way. While the film stands still there will be no more than it has got
      if (this.long < to * rate && !(this.held && this.end >= this.cuts.at(-1)!.from)) return null; const n = Math.max(0, Math.floor((Math.min(to * rate, this.long) - at) / packet));
      j = this.job = { from, to, n, fit: shape(this.said, from, (at + n * packet) / rate), parts: [], out: [], first: 0, k: 0, end: 0, size: 0 };
    }
    if (j.size) return j.out.length < j.n ? null : j.out; const done = j.parts.length * PART; if (done < j.n) j.parts.push(weave(this.tape, BLOCK, rate, at + done * packet, Math.min(PART, j.n - done) * packet, j.fit)); if (done + PART < j.n) return null;
    j.first = Math.ceil(this.fed / packet); j.k = j.first + PAD; j.end = j.k + j.n + PAD; j.size = j.end * packet - this.fed; this.jobs.push(j); const hush = (z: number) => { const m = z * packet - this.fed; this.feed(new Float32Array(m * 2), m); };
    hush(j.k); for (const p of j.parts) this.feed(p, p.length / 2); hush(j.end); j.parts = []; return null;
  }

  close() {
    if (!this.tap.port.onmessage) return; this.tap.port.onmessage = null; this.tap.port.postMessage(0); for (const { out, gain, close } of this.ways) { out.disconnect(gain); gain.disconnect(); close?.(); } this.tap.disconnect(); this.tape = []; this.said = []; this.jobs = []; this.job = this.now = null;
    for (const e of [this.video, this.coder]) if (e.state !== 'closed') e.close(); this.g.canvas.width = this.g.canvas.height = 0;
  }
}
