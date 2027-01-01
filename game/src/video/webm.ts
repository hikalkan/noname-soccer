// Puts pictures and sound that the browser has already encoded into a WebM file. Everything is known when it is written, so the file says at its beginning how long it is and where every
// key picture lies: players show the first frame at once and can jump. Pure, tools/capture.ts reads the result back
export type Bytes = Uint8Array<ArrayBuffer>;
/** one encoded picture or one packet of sound. `key` = can be understood without the ones before */
export interface Piece { /** seconds */ t: number; key: boolean; data: Bytes }
/** how to turn the pictures back into colours, in the numbers of ISO 23001-8 */
export interface Colour { matrix: number; transfer: number; primaries: number; full: boolean }
export interface Format { codec: 'V_VP9' | 'V_VP8'; width: number; height: number; colour: Colour | null; /** what an Opus decoder has to know first, from the encoder */ opus: Bytes | null; /** samples per second that went into the encoder */ rate: number }
/** `video` begins with a key picture at 0 */
export interface Movie { format: Format; title: string; secs: number; video: readonly Piece[]; audio: readonly Piece[] }

const CLUSTER = 0x1f43b675, CUES = 0x1c53bb6b, INFO = 0x1549a966, TRACKS = 0x1654ae6b;
/** a block counts its milliseconds from its cluster in 16 bits with a sign */
const FAR = 30000;

const uint = (v: number, n = 0): Bytes => { if (!n) for (n = 1; v >= 2 ** (8 * n); ) n++; const b = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { b[i] = v % 256; v = Math.floor(v / 256); } return b; };
const real = (v: number): Bytes => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return b; };
const text = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));
/** the length in front of a body: its leading zeros say how many bytes it has itself */
const length = (n: number): Bytes => { let w = 1; while (n >= 2 ** (7 * w) - 1) w++; const b = uint(n, w); b[0] |= 0x80 >> (w - 1); return b; };
const size = (L: readonly Bytes[]) => L.reduce((n, b) => n + b.length, 0);
/** an element: name, length, body. The big pieces are never copied, they are only put in line */
const el = (id: number, ...body: (Bytes | Bytes[])[]): Bytes[] => { const b = body.flat() as Bytes[]; return [uint(id), length(size(b)), ...b]; };

/** the head of an Opus stream, if the encoder has not told */
function opusHead(rate: number): Bytes { const b = new Uint8Array(19), v = new DataView(b.buffer); b.set(text('OpusHead')); b[8] = 1; b[9] = 2; v.setUint16(10, 312, true); v.setUint32(12, rate, true); return b; }

function tracks({ codec, width, height, colour: c, opus, rate }: Format): Bytes[] {
  const head = opus ?? opusHead(rate), wait = head[10] | (head[11] << 8), track = (n: number, codec: string, ...more: Bytes[][]) => el(0xae, el(0xd7, uint(n)), el(0x73c5, uint(n)), el(0x83, uint(n)), el(0x9c, uint(0)), el(0x22b59c, text('und')), el(0x86, text(codec)), ...more);
  const hue = c ? el(0x55b0, el(0x55b1, uint(c.matrix)), el(0x55b9, uint(c.full ? 2 : 1)), el(0x55ba, uint(c.transfer)), el(0x55bb, uint(c.primaries))) : [];
  return el(TRACKS, track(1, codec, el(0xe0, el(0xb0, uint(width)), el(0xba, uint(height)), hue)), track(2, 'A_OPUS', el(0x63a2, head), el(0x56aa, uint(Math.round((wait / 48000) * 1e9))), el(0x56bb, uint(80e6)), el(0xe1, el(0xb5, real(48000)), el(0x9f, uint(2)))));
}

/** the file, as parts for a Blob */
export function webm(m: Movie): Bytes[] {
  // everything in the order it is needed. Each key picture opens a new cluster: that is where a player can jump to
  const row = [...m.video.map((p) => ({ ms: Math.round(p.t * 1000), track: 1, p })), ...m.audio.map((p) => ({ ms: Math.round(p.t * 1000), track: 2, p }))].sort((a, b) => a.ms - b.ms || a.track - b.track), clusters: { ms: number; cue: boolean; body: Bytes[] }[] = [];
  for (const { ms, track, p } of row) {
    const cue = track === 1 && p.key; let c = clusters.at(-1); if (!c || cue || ms - c.ms > FAR) clusters.push((c = { ms, cue, body: el(0xe7, uint(ms)) }));
    const d = ms - c.ms; c.body.push(...el(0xa3, new Uint8Array([0x80 | track, d >> 8, d & 255, p.key ? 0x80 : 0]), p.data));
  }
  const parts = clusters.map((c) => el(CLUSTER, c.body)), info = el(INFO, el(0x2ad7b1, uint(1e6)), el(0x4489, real(m.secs * 1000)), el(0x7ba9, text(m.title)), el(0x4d80, text('Noname Soccer')), el(0x5741, text('Noname Soccer'))), track = tracks(m.format);
  // places are counted from the first byte of the segment and written with a fixed width, so the tables in front do not grow while they are filled in
  const seek = (at: number[]) => el(0x114d9b74, ...[INFO, TRACKS, CUES].map((id, i) => el(0x4dbb, el(0x53ab, uint(id)), el(0x53ac, uint(at[i], 4))))), cues = (at: number[]) => el(CUES, ...clusters.flatMap((c, i) => (c.cue ? [el(0xbb, el(0xb3, uint(c.ms)), el(0xb7, el(0xf7, uint(1)), el(0xf1, uint(at[i], 4))))] : [])));
  const none = clusters.map(() => 0), a = size(seek([0, 0, 0])), b = a + size(info), c = b + size(track); let o = c + size(cues(none)); const at = parts.map((p) => { const was = o; o += size(p); return was; });
  return [...el(0x1a45dfa3, el(0x4286, uint(1)), el(0x42f7, uint(1)), el(0x42f2, uint(4)), el(0x42f3, uint(8)), el(0x4282, text('webm')), el(0x4287, uint(4)), el(0x4285, uint(2))), ...el(0x18538067, seek([a, b, c]), info, track, cues(at), parts.flat())];
}
