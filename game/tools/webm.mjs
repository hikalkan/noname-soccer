// Reads a WebM file as strictly as a player that trusts nothing: every length has to fit, every place in the index has to be where it says. For tools/capture.ts and tools/video.mjs
const MASTER = { 0x1a45dfa3: 'ebml', 0x18538067: 'segment', 0x114d9b74: 'seekhead', 0x4dbb: 'seek', 0x1549a966: 'info', 0x1654ae6b: 'tracks', 0xae: 'track', 0xe0: 'video', 0x55b0: 'colour', 0xe1: 'audio', 0x1c53bb6b: 'cues', 0xbb: 'cue', 0xb7: 'place', 0x1f43b675: 'cluster' };
const PLAIN = { 0x4286: 'version', 0x42f7: 'readVersion', 0x42f2: 'idLength', 0x42f3: 'sizeLength', 0x4282: 'doc', 0x4287: 'docVersion', 0x4285: 'docRead', 0x53ab: 'seekId', 0x53ac: 'seekAt', 0x2ad7b1: 'scale', 0x4489: 'duration', 0x7ba9: 'title', 0x4d80: 'muxer', 0x5741: 'writer', 0xd7: 'number', 0x73c5: 'uid', 0x83: 'type', 0x9c: 'lacing', 0x22b59c: 'language', 0x86: 'codec', 0x63a2: 'private', 0x56aa: 'delay', 0x56bb: 'preroll', 0xb0: 'width', 0xba: 'height', 0x55b1: 'matrix', 0x55b9: 'range', 0x55ba: 'transfer', 0x55bb: 'primaries', 0xb5: 'rate', 0x9f: 'channels', 0xb3: 'ms', 0xf7: 'cueTrack', 0xf1: 'at', 0xe7: 'ms', 0xa3: 'block' };
const uint = (b) => b.reduce((n, x) => n * 256 + x, 0), real = (b) => new DataView(b.buffer, b.byteOffset, b.length)[b.length === 4 ? 'getFloat32' : 'getFloat64'](0), text = (b) => new TextDecoder().decode(b);

/** { fault: '' = sound, doc, title, secs, tracks, blocks, clusters: [{ at, ms, blocks }], cues: [{ ms, at }], seek: [{ ok }] } */
export function read(d) {
  const out = { fault: '', doc: '', title: '', secs: 0, tracks: [], blocks: [], clusters: [], cues: [], seek: [] }; let base = 0; const places = new Map();
  const id = (o) => { const w = Math.clz32(d[o]) - 23; if (w > 4) throw new Error(`${o}: ad okunmuyor`); return [uint(d.subarray(o, o + w)), o + w]; }, length = (o) => { const w = Math.clz32(d[o]) - 23; if (w > 8) throw new Error(`${o}: boy okunmuyor`); const n = [d[o] & (0xff >> w), ...d.subarray(o + 1, o + w)]; if (n.every((x, i) => x === (i ? 255 : 0xff >> w))) throw new Error(`${o}: boyu belirsiz`); return [uint(n), o + w]; };
  /** everything between a and z into `to`; whatever has children gets an object of its own */
  const walk = (a, z, to) => {
    for (let o = a; o < z; ) {
      const at = o, [name, p] = id(o), [n, q] = length(p), end = q + n, b = d.subarray(q, end); if (end > z) throw new Error(`${at}: ${(z - end)} bayt taşıyor`); o = end; const m = MASTER[name], k = PLAIN[name]; if (!m && !k) throw new Error(`${at}: bilinmeyen öğe ${name.toString(16)}`);
      if (m) { if (m === 'segment') base = q; if (to.kind === 'segment') places.set(at - base, name); const kid = { kind: m, at: at - base, blocks: [] }; walk(q, end, kid); (to[m + 's'] ??= []).push(kid); continue; }
      if (k === 'block') { const c = to.ms, rel = (b[1] << 24 >> 16) | b[2], q = { track: b[0] & 0x7f, ms: c + rel, key: !!(b[3] & 0x80), data: b.subarray(4) }; to.blocks.push(q); out.blocks.push(q); } else to[k] = /^(doc|title|muxer|writer|language|codec)$/.test(k) ? text(b) : k === 'duration' || k === 'rate' ? real(b) : k === 'private' ? b : uint(b);
    }
  };
  try {
    const root = {}; walk(0, d.length, root); const [e] = root.ebmls, [s] = root.segments, [i] = s.infos; out.doc = e.doc; out.title = i.title; out.secs = (i.duration * i.scale) / 1e9;
    out.tracks = s.trackss[0].tracks.map((t) => ({ codec: t.codec, private: t.private, delay: t.delay, width: t.videos?.[0].width, height: t.videos?.[0].height, matrix: t.videos?.[0].colours?.[0].matrix, rate: t.audios?.[0].rate, channels: t.audios?.[0].channels }));
    out.clusters = s.clusters; out.cues = s.cuess[0].cues.map((c) => ({ ms: c.ms, at: c.places[0].at })); out.seek = s.seekheads[0].seeks.map((q) => ({ id: q.seekId, ok: places.get(q.seekAt) === q.seekId }));
  } catch (e) { out.fault = e.message; } return out;
}
