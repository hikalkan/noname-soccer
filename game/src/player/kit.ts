import * as THREE from 'three';
import { SQUADS, type Squad } from '../game/identity.ts';
import type { Colour } from '../audio/lines.ts';
import type { Lang } from '../core/lang.ts';
import { refereeShirt } from './refshirt.ts';
import '@fontsource/anton/latin-400.css';
import '@fontsource/anton/latin-ext-400.css';

export interface Kit { shirt: string; shirt2: string; accent: string; shorts: string; socks: string; sockBand: string; number: string; pattern: 'bolt' | 'wave' | 'fade' | 'chevron' | 'halves' | 'claw' | 'mill' | 'hive' | 'dome' | /** no club has this one (refshirt.ts) */ 'referee'; /** what the commentators call a side in this shirt. They have no word for turquoise and pink */ word?: Colour }
export interface Team {
  name: string; short: string; city: string; kit: Kit; /** second kit, in the club's other colours: for a rival or a ground the first one gets lost on (wardrobe.ts) */ alt: Kit; gk: Kit; players: string[]; /** what each of them looks like, in the same order. A club is a name, colours and faces: nobody plays any better or any other way for it (game/ability.ts) */ squad: Squad; skin: number[]; /** what its people sing, under the name at the kick-off. It promises nothing about how anybody plays */ motto: Readonly<Record<Lang, string>>; boots: string[];
  /** what its people paint on a sheet when it plays at home */ cheer: string; /** which cast of hair, beards and boots its players come from: they look the same on either side. It also turns the dice of their faces, with the length of the name (identity.ts, faceDice): no two clubs may get the same ones, tools/clubs.ts looks */ cast?: number; /** by place in the squad: another number for a man those dice made somebody's twin (tools/facetype.ts) */ faces?: Readonly<Record<number, number>>; /** the first kit of a club that plays in another one today */ own?: Kit;
}

const BOOTS = ['#f4f6f8', '#10131a', '#f0e22c', '#ff4a1c', '#25d6c4', '#f04c9a', '#d8ff2e'];
const gk = (shirt: string, shirt2: string, number = '#ffffff'): Kit => ({ shirt, shirt2, accent: '#0b0f14', shorts: shirt2, socks: shirt, sockBand: shirt2, number, pattern: 'claw' });

/** every club, crest, kit and player here is invented for this game */
export const TEAMS: Team[] = [
  { name: 'ŞİMŞEK', short: 'ŞMK', city: 'İSTANBUL', motto: { tr: 'Gök gürler, biz söyleriz', en: 'Thunder rolls, we sing along' }, cheer: 'ŞİMŞEK ÇAKTI!', cast: 0, squad: SQUADS[0], boots: BOOTS, gk: gk('#6eeb46', '#0c3310', '#0c3310'), skin: [1, 2, 1, 3, 2, 1, 2, 3, 1, 2, 2],
    kit: { shirt: '#c5081c', shirt2: '#f6f3ee', accent: '#ffb81c', shorts: '#f3f1ec', socks: '#c5081c', sockBand: '#f6f3ee', number: '#ffffff', pattern: 'bolt', word: 'red' },
    alt: { shirt: '#f6f3ee', shirt2: '#c5081c', accent: '#ffb81c', shorts: '#c5081c', socks: '#f6f3ee', sockBand: '#c5081c', number: '#c5081c', pattern: 'bolt', word: 'white' },
    players: ['KAYA', 'ÇINAR', 'DEMİR', 'POYRAZ', 'TUNA', 'YAMAN', 'ATEŞ', 'BORA', 'ALAZ', 'DORUK', 'RÜZGAR'] },
  { name: 'TORMENTA', short: 'TOR', city: 'RIO', motto: { tr: 'Dalga dalga tribünler', en: 'Wave after wave of colour' }, cheer: 'TORMENTA COŞTU!', cast: 1, squad: SQUADS[1], boots: BOOTS, gk: gk('#8a3df0', '#2a0f55'), skin: [4, 5, 3, 4, 2, 5, 3, 4, 5, 2, 4],
    kit: { shirt: '#08a3a0', shirt2: '#ff6b3d', accent: '#ffe08a', shorts: '#2b1a5e', socks: '#08a3a0', sockBand: '#ff6b3d', number: '#fff6dc', pattern: 'wave' },
    alt: { shirt: '#ff6b3d', shirt2: '#08a3a0', accent: '#ffe08a', shorts: '#2b1a5e', socks: '#ff6b3d', sockBand: '#08a3a0', number: '#2b1a5e', pattern: 'wave', word: 'orange' },
    players: ['ONDA', 'FAÍSCA', 'MARÉ', 'TROVÃO', 'BRISA', 'JUNCO', 'CORISCO', 'PIXEL', 'VENTO', 'FUMAÇA', 'RAIO'] },
  { name: 'RONIN', short: 'RON', city: 'TOKYO', motto: { tr: 'Şehir uyur, tribün uyumaz', en: 'The city sleeps, the stands never do' }, cheer: 'RONIN DURMAZ!', cast: 1, squad: SQUADS[2], boots: BOOTS, gk: gk('#ff8b1f', '#5c2600'), skin: [1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1],
    kit: { shirt: '#1b1f6e', shirt2: '#ff3f8e', accent: '#7df4ff', shorts: '#14153f', socks: '#1b1f6e', sockBand: '#ff3f8e', number: '#ffffff', pattern: 'fade', word: 'blue' },
    alt: { shirt: '#ff3f8e', shirt2: '#1b1f6e', accent: '#7df4ff', shorts: '#14153f', socks: '#ff3f8e', sockBand: '#1b1f6e', number: '#ffffff', pattern: 'fade' },
    players: ['TETSU', 'KUMO', 'ARASHI', 'HAYATE', 'IWA', 'SORA', 'KAGE', 'RAIKO', 'TAKA', 'SHUN', 'ENJI'] },
  { name: 'FALKEN', short: 'FLK', city: 'BERLIN', motto: { tr: 'Tek atkı, tek şarkı', en: 'One scarf, one song' }, cheer: 'FALKEN UÇUYOR!', cast: 1, squad: SQUADS[3], boots: BOOTS, gk: gk('#a24bff', '#2a0f55'), skin: [0, 1, 0, 1, 4, 0, 1, 0, 1, 0, 2],
    kit: { shirt: '#f4f5f7', shirt2: '#14171d', accent: '#d61f2c', shorts: '#14171d', socks: '#f4f5f7', sockBand: '#14171d', number: '#14171d', pattern: 'chevron', word: 'white' },
    alt: { shirt: '#14171d', shirt2: '#f4f5f7', accent: '#d61f2c', shorts: '#14171d', socks: '#14171d', sockBand: '#f4f5f7', number: '#f4f5f7', pattern: 'chevron', word: 'black' },
    players: ['STAHL', 'BLITZ', 'HAMMER', 'NEBEL', 'FROST', 'KRALLE', 'TURM', 'PFEIL', 'STURM', 'WOLKE', 'FUNKE'] },
  { name: 'SIMBA CITY', short: 'SMB', city: 'NAIROBI', motto: { tr: 'Bu şehir kükrüyor', en: 'Hear the city roar' }, cheer: 'SIMBA KÜKREDİ!', cast: 1, squad: SQUADS[4], boots: BOOTS, gk: gk('#25b7ff', '#05304f'), skin: [5, 5, 4, 5, 5, 4, 5, 5, 4, 5, 5],
    kit: { shirt: '#0f7a4c', shirt2: '#0a1511', accent: '#ff9e1b', shorts: '#0a1511', socks: '#ff9e1b', sockBand: '#0a1511', number: '#ff9e1b', pattern: 'halves', word: 'green' },
    alt: { shirt: '#ff9e1b', shirt2: '#0a1511', accent: '#0f7a4c', shorts: '#0a1511', socks: '#0a1511', sockBand: '#ff9e1b', number: '#ffffff', pattern: 'halves', word: 'orange' },
    players: ['JIWE', 'MWAMBA', 'RADI', 'DHORUBA', 'NGURUMO', 'MOTO', 'UPEPO', 'KASI', 'CHUI', 'NYOTA', 'TAI'] },
  { name: 'MOLEN', short: 'MOL', city: 'AMSTERDAM', motto: { tr: 'Kanaldan stada turuncu', en: 'Orange from the canals to the stands' }, cheer: 'DEĞİRMEN DÖNÜYOR!', cast: 5, faces: { 5: 3 } /* ZEIL, or he looks like KADE */, squad: SQUADS[5], boots: BOOTS, gk: gk('#3050ff', '#0a1550'), skin: [0, 1, 4, 0, 2, 5, 1, 0, 3, 1, 4],
    kit: { shirt: '#ff8a00', shirt2: '#123c8c', accent: '#7cc4ff', shorts: '#123c8c', socks: '#ff8a00', sockBand: '#123c8c', number: '#ffffff', pattern: 'mill', word: 'orange' },
    alt: { shirt: '#123c8c', shirt2: '#ff8a00', accent: '#7cc4ff', shorts: '#0d2b66', socks: '#123c8c', sockBand: '#ff8a00', number: '#ffffff', pattern: 'mill', word: 'blue' },
    players: ['SLUIS', 'ANKER', 'MAST', 'POLDER', 'KADE', 'ZEIL', 'WIEK', 'KOMPAS', 'TULP', 'BOEI', 'VLIEGER'] },
  { name: 'MILLBEE', short: 'BEE', city: 'MANCHESTER', motto: { tr: 'Kovan bugün dolu', en: 'The hive is full today' }, cheer: 'KOVAN VIZILDIYOR!', cast: 6, squad: SQUADS[6], boots: BOOTS, gk: gk('#ff5fa8', '#4a0f2e'), skin: [1, 0, 2, 1, 4, 0, 5, 1, 2, 3, 0],
    kit: { shirt: '#ffd400', shirt2: '#1d1f24', accent: '#ffe98f', shorts: '#1d1f24', socks: '#ffd400', sockBand: '#1d1f24', number: '#1d1f24', pattern: 'hive', word: 'yellow' },
    alt: { shirt: '#1d1f24', shirt2: '#ffd400', accent: '#ffe98f', shorts: '#1d1f24', socks: '#1d1f24', sockBand: '#ffd400', number: '#ffd400', pattern: 'hive', word: 'black' },
    players: ['COBBLE', 'BOBBIN', 'GIRDER', 'SLATE', 'THISTLE', 'DRIZZLE', 'PISTON', 'LOOM', 'HUMBLE', 'AMBER', 'COMET'] },
  { name: 'ARNO', short: 'ARN', city: 'FLORANSA', motto: { tr: 'Nehir mora boyandı', en: 'The river runs purple' }, cheer: 'ARNO TAŞTI!', cast: 2, squad: SQUADS[7], boots: BOOTS, gk: gk('#17c37b', '#0a3d2a'), skin: [2, 1, 2, 1, 3, 2, 1, 4, 2, 1, 2],
    kit: { shirt: '#6e30ba', shirt2: '#f4ecd8', accent: '#f0875a', shorts: '#f4ecd8', socks: '#6e30ba', sockBand: '#f4ecd8', number: '#ffffff', pattern: 'dome', word: 'purple' },
    alt: { shirt: '#f4ecd8', shirt2: '#6e30ba', accent: '#f0875a', shorts: '#6e30ba', socks: '#f4ecd8', sockBand: '#6e30ba', number: '#6e30ba', pattern: 'dome', word: 'white' },
    players: ['PONTE', 'LAURO', 'MARMO', 'TORRE', 'SALVIA', 'GRILLO', 'BRONZO', 'LUME', 'RONDINE', 'PINETO', 'FAVILLA'] },
];

const W = 1024, H = 820;             // one side of the shirt; covers x ±0.45, y 0.84..1.56 (m)
const px = (x: number) => ((x + 0.45) / 0.9) * W;
const py = (y: number) => (1 - (y - 0.84) / 0.72) * H;
/** what stands on the small shield over the heart: two sails, a cell of the honeycomb, a cupola on its drum. Whoever is not in here has the flash */
const BADGE: Partial<Record<Kit['pattern'], number[][][]>> = {
  mill: [[[-22, -22], [-16, -28], [22, 10], [16, 16]], [[22, -22], [16, -28], [-22, 10], [-16, 16]]], hive: [[[0, -28], [21, -16], [21, 8], [0, 20], [-21, 8], [-21, -16]]], dome: [[[-20, 4], [-16, -10], [-4, -20], [-4, -28], [4, -28], [4, -20], [16, -10], [20, 4]], [[-20, 9], [20, 9], [16, 16], [-16, 16]]],
};

export function shirtTexture(k: Kit): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = W * 2; cv.height = H;
  const g = cv.getContext('2d')!;
  for (const back of [0, 1]) {
    g.save();
    g.beginPath(); g.rect(back * W, 0, W, H); g.clip();
    g.translate(back * W, 0);
    g.fillStyle = k.shirt; g.fillRect(0, 0, W, H);
    const poly = (pts: number[], fill: string) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(px(pts[i]), py(pts[i + 1])); g.closePath(); g.fill(); };
    if (k.pattern === 'bolt') {
      if (!back) {
        const z = [-0.20, 1.50, 0.02, 1.27, -0.035, 1.235, 0.22, 0.90, 0.22, 1.02, 0.075, 1.225, 0.125, 1.255, -0.10, 1.50];
        poly(z.map((v, i) => v + (i % 2 ? -0.012 : 0.012)), 'rgba(60,0,8,.55)');
        poly(z, k.shirt2);
        g.strokeStyle = k.accent; g.lineWidth = 5; g.stroke();
      }
      for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + (i % 2) * 0.05})`; g.fillRect((i * W) / 26, 0, W / 52, H); }
    } else if (k.pattern === 'wave') {
      for (let b = 0; b < 3; b++) {
        g.fillStyle = b === 1 ? k.accent : k.shirt2; g.beginPath();
        const y0 = 1.245 - b * 0.055, th = b === 1 ? 0.018 : 0.036;
        for (let x = -0.45; x <= 0.46; x += 0.01) g.lineTo(px(x), py(y0 + 0.03 * Math.sin(x * 15 + b * 0.35)));
        for (let x = 0.46; x >= -0.45; x -= 0.01) g.lineTo(px(x), py(y0 - th + 0.03 * Math.sin(x * 15 + b * 0.35)));
        g.fill();
      }
    } else if (k.pattern === 'fade') {
      const gr = g.createLinearGradient(0, py(1.22), 0, py(0.86));
      gr.addColorStop(0, k.shirt); gr.addColorStop(1, k.shirt2);
      g.fillStyle = gr; g.fillRect(0, py(1.22), W, H);
      g.globalAlpha = 0.28; g.fillStyle = k.accent;
      for (let i = 0; i < 260; i++) { const y = 1.22 - Math.pow((i * 0.618) % 1, 0.7) * 0.36, x = ((i * 0.7548) % 1) * 0.9 - 0.45, s = 0.004 + 0.012 * (1.22 - y) * 3; g.save(); g.translate(px(x), py(y)); g.rotate(0.785); g.fillRect(-s * 600, -s * 600, s * 1200, s * 1200); g.restore(); }
      g.globalAlpha = 1;
    } else if (k.pattern === 'chevron') {
      for (let i = 0; i < 3; i++) { const y = 1.33 - i * 0.062, t = 0.034 - i * 0.008; poly([-0.45, y + 0.12, 0, y - 0.05, 0.45, y + 0.12, 0.45, y + 0.12 - t, 0, y - 0.05 - t, -0.45, y + 0.12 - t], i === 1 ? k.accent : k.shirt2); }
    } else if (k.pattern === 'halves') {
      const s = back ? 1 : -1;
      poly([0, 1.6, s * 0.5, 1.6, s * 0.5, 0.8, 0, 0.8], k.shirt2);
      poly([-0.012, 1.6, 0.012, 1.6, 0.012, 0.8, -0.012, 0.8], k.accent);
      g.globalAlpha = 0.16;
      for (let i = 0; i < 12; i++) { const y = 0.86 + i * 0.06; poly([-0.45, y, 0, y + 0.03, 0.45, y, 0.45, y + 0.008, 0, y + 0.038, -0.45, y + 0.008], '#ffffff'); }
      g.globalAlpha = 1;
    } else if (k.pattern === 'mill') {      // the sails of a windmill, over the canal round the hem. The back keeps its ground for the number
      if (!back) {
        g.save(); g.translate(px(0), py(1.155)); g.rotate(Math.PI / 4);
        for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillStyle = '#ffffff'; g.fillRect(6, 52, 58, 168); g.fillStyle = k.shirt2; g.fillRect(-7, 0, 14, 226); g.fillRect(60, 52, 6, 168); for (let j = 0; j < 5; j++) g.fillRect(0, 52 + j * 40.5, 64, 6); }
        g.fillStyle = k.accent; g.fillRect(-19, -19, 38, 38); g.restore();
      }
      for (let b = 0; b < 2; b++) {
        const y0 = 0.955 - b * 0.045, th = b ? 0.03 : 0.012; g.fillStyle = b ? k.shirt2 : k.accent; g.beginPath();
        for (let x = -0.45; x <= 0.46; x += 0.01) g.lineTo(px(x), py(y0 + 0.009 * Math.sin(x * 42))); for (let x = 0.46; x >= -0.45; x -= 0.01) g.lineTo(px(x), py(y0 - th + 0.009 * Math.sin(x * 42))); g.fill();
      }
    } else if (k.pattern === 'hive') {      // honeycomb that thins out below the shoulders, and the hoops of a bee under the number
      g.strokeStyle = k.shirt2; g.lineWidth = 5;
      for (let r = 0; r < 7; r++) for (let c = -6; c <= 6; c++) { const x = (c + (r % 2) / 2) * 0.078, y = 1.54 - r * 0.0675; g.globalAlpha = (0.42 - r * 0.05) * (back ? 0.6 : 1); g.beginPath(); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) * Math.PI) / 3; g.lineTo(px(x + 0.045 * Math.cos(a)), py(y + 0.045 * Math.sin(a))); } g.closePath(); g.stroke(); }
      g.globalAlpha = 1; for (const [y, t] of [[1.07, 0.02], [1.025, 0.034], [0.965, 0.055]]) poly([-0.45, y, 0.45, y, 0.45, y - t, -0.45, y - t], k.shirt2);
    } else if (k.pattern === 'dome') {      // the ribs of a cupola run down from the collar to its drum, with a row of windows under it
      g.strokeStyle = k.shirt2; g.lineWidth = 7; g.globalAlpha = back ? 0.3 : 0.75;
      for (let i = -4; i <= 4; i++) { g.beginPath(); for (let n = 0; n <= 16; n++) { const a = (n / 16) * (Math.PI / 2); g.lineTo(px(i * 0.085 * Math.sin(a)), py(1.05 + 0.47 * Math.cos(a))); } g.stroke(); }
      g.globalAlpha = 1; poly([-0.45, 1.055, 0.45, 1.055, 0.45, 1.03, -0.45, 1.03], k.shirt2); poly([-0.45, 0.965, 0.45, 0.965, 0.45, 0.953, -0.45, 0.953], k.shirt2);
      for (let i = -6; i <= 6; i++) { const x = i * 0.068; poly([x - 0.013, 0.98, x - 0.013, 1.005, x, 1.017, x + 0.013, 1.005, x + 0.013, 0.98], k.accent); }
    } else if (k.pattern === 'referee') {
      refereeShirt(poly, k, !!back);
    } else {
      for (let i = 0; i < 4; i++) { const x = -0.21 + i * 0.12; poly([x, 1.44, x + 0.045, 1.42, x + 0.13, 0.96, x + 0.10, 0.90, x + 0.07, 1.16], k.shirt2); }
    }
    // subtle woven rib
    g.globalAlpha = 0.035; g.fillStyle = '#000';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5);
    g.globalAlpha = 1;
    if (!back && k.pattern !== 'referee') {   // crest + maker mark, both invented
      g.save(); g.translate(px(0.092), py(1.335));
      g.fillStyle = k.accent; g.strokeStyle = '#fff'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(-32, -34); g.lineTo(32, -34); g.lineTo(32, 10); g.lineTo(0, 42); g.lineTo(-32, 10); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = k.shirt === '#f4f5f7' ? '#14171d' : k.shirt; for (const p of BADGE[k.pattern] ?? [[[6, -26], [-16, 8], [-2, 8], [-8, 30], [16, -6], [2, -6]]]) { g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); }
      g.restore();
      g.save(); g.translate(px(-0.092), py(1.342)); g.strokeStyle = k.number; g.lineWidth = 7; g.beginPath(); g.moveTo(-24, 10); g.lineTo(-6, -10); g.lineTo(4, 6); g.lineTo(26, -14); g.stroke(); g.restore();
      g.fillStyle = k.number; g.font = "54px 'Anton'"; g.textAlign = 'center'; g.textBaseline = 'middle';
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}

/** R = glyph fill, G = outline. left half: back name+number, right half: chest/short number */
export function numberTexture(num: number, name: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const draw = (s: string, x: number, y: number, px: number, lw: number, max: number) => {
    g.font = `${px}px 'Anton'`;
    g.save(); g.translate(x, y);
    const w = g.measureText(s).width; if (w > max) g.scale(max / w, 1);
    g.lineWidth = lw; g.strokeStyle = '#0f0'; g.strokeText(s, 0, 0);
    g.fillStyle = '#ff0'; g.fillText(s, 0, 0);
    g.restore();
  };
  draw(name, 256, 62, 84, 8, 440);
  if (num) {      // a referee has none, 0: neither on his back nor on his shorts
    draw(String(num), 256, 312, 350, 20, 440);
    draw(String(num), 768, 270, 400, 22, 440);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}
