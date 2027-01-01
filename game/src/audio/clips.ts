// recorded sounds: one blob of small Ogg Opus files and an index per pack (art/build_sound.py), static files of the game itself. A take that cannot be decoded is simply left out
export interface Clip { b: AudioBuffer; /** endless beds: go round from a to z, s */ a: number; z: number; /** the words */ t: string }
export type Clips = Record<string, Clip[]>;
type Index = Record<string, { o: number; n: number; d: number; a?: number; b?: number; t?: string }[]>;

/** rate = sample rate to keep a kind in memory with: a crowd has nothing above 12 kHz */
export async function loadClips(name: string, rate: (kind: string) => number): Promise<Clips> {
  const get = async (f: string) => { const r = await fetch(`${import.meta.env.BASE_URL}assets/${name}.${f}`); if (!r.ok) throw new Error(`${name}.${f}: ${r.status}`); return r; };
  const [idx, blob] = await Promise.all([get('json').then((r) => r.json() as Promise<Index>), get('bin').then((r) => r.arrayBuffer())]), out: Clips = {}, ctx: Record<number, OfflineAudioContext> = {}; let bad = 0;
  await Promise.all(Object.entries(idx).map(async ([k, l]) => {
    const R = rate(k), c = (ctx[R] ??= new OfflineAudioContext(1, 1, R)), got = await Promise.all(l.map(async (e) => { try { const b = await c.decodeAudioData(blob.slice(e.o, e.o + e.n)); return b.duration > e.d * 0.8 ? { b, a: e.a ?? 0, z: e.b ?? b.duration, t: e.t ?? '' } : null; } catch { return null; } }));
    out[k] = got.filter((x) => !!x); bad += l.length - out[k].length;
  }));
  if (bad) console.warn(`${name}: ${bad} kayıt çözülemedi`); return out;
}
