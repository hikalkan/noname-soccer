import * as THREE from 'three';

type Meta = Record<string, { o: number; n: number; c: number; t: string; norm: boolean }>;
export interface BoneDef { n: string; p: string | null; j: [number, number, number] }
export interface Pack { meta: Meta; bones: BoneDef[]; buf: ArrayBuffer }

const base = import.meta.env.BASE_URL + 'assets/';
const TYPES = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, uint32: Uint32Array } as const;

/** can entry `k` be drawn? A known type, all of it inside the blob and beginning where its type may, one for every corner of its part; an index consists of triangles and points at no corner that is not there */
function sound({ meta, buf }: Pack, k: string): boolean {
  const e = meta[k], T = TYPES[e?.t as keyof typeof TYPES], size = T?.BYTES_PER_ELEMENT, corners = meta[k.slice(0, k.lastIndexOf('.')) + '.position']?.n;
  if (!size || ![e.o, e.n, e.c].every((v) => Number.isInteger(v)) || e.o < 0 || e.n < 1 || e.c < 1 || e.c > 4) return false;
  if (e.o % size || e.o + e.n * e.c * size > buf.byteLength) return false;
  if (!k.endsWith('.index')) return e.n === corners;
  return (T === Uint32Array || T === Uint16Array) && e.c === 1 && e.n % 3 === 0 && new (T as typeof Uint32Array)(buf, e.o, e.n).every((i) => i < corners);
}

/** Rejects whatever could not be drawn later on: a file that is not there, half a blob, an index that belongs to another one. So whoever can do without a pack finds out here and nowhere else.
 *  `needs` = the entries there have to be, each with its "type, how many to a corner, normalized" */
export async function loadPack(name: string, needs: Readonly<Record<string, string>> = {}): Promise<Pack> {
  const get = async (f: string) => { const r = await fetch(`${base}${name}.${f}`); if (r.ok === false) throw new Error(`${name}.${f}: ${r.status}`); return r; };      // the tools hand over plain files, without any status
  const [m, buf] = await Promise.all([get('json').then((r) => r.json()), get('bin').then((r) => r.arrayBuffer())]);
  const { bones, ...meta } = m, pack: Pack = { meta, bones: bones ?? [], buf };
  const wrong = Object.keys(needs).find((k) => { const e = pack.meta[k]; return !e || `${e.t} ${e.c} ${e.norm}` !== needs[k]; }) ?? Object.keys(meta).find((k) => !sound(pack, k));
  if (wrong !== undefined) throw new Error(`${name}: ${wrong}`);
  return pack;
}

/** all attributes that share `prefix.` become one BufferGeometry */
export function packGeometry(p: Pack, prefix: string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k in p.meta) {
    if (!k.startsWith(prefix + '.')) continue;
    const { o, n, c, t, norm } = p.meta[k];
    const arr = new (TYPES[t as keyof typeof TYPES] as any)(p.buf, o, n * c);
    const name = k.slice(prefix.length + 1);
    const at = new THREE.BufferAttribute(arr, c, norm);
    if (name === 'index') g.setIndex(at);
    else g.setAttribute(name, at);
  }
  return g;
}

/** A picture to draw with, null when there is none to be had: whoever asks has something else to show then. It comes from our own address like everything here, so the canvas it is drawn on may go to the GPU */
export const loadImage = (name: string) => new Promise<HTMLImageElement | null>((done) => {
  if (typeof Image === 'undefined') { done(null); return; }
  const img = new Image(); img.onload = () => done(img); img.onerror = () => { console.warn(`${name} okunamadı`); done(null); }; img.src = base + name;
});

const texLoader = new THREE.TextureLoader();
export async function loadTexture(name: string, srgb = false, repeat = false, aniso = 8) {
  const t = await texLoader.loadAsync(base + name);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
