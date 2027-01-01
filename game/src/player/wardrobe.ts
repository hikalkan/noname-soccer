// Who wears what today. As long as two clubs can be told apart both play in their first kit; if not, the visitors change, then the home side, then both. The keepers and the referees keep out of both shirts. Only numbers and colours: textures belong to whoever wears them (view.ts)
import type { Kit, Team } from './kit.ts';

const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
/** how far apart two colours are on the screen, 0..441 */
export const apart = (a: string, b: string) => { const q = rgb(b); return Math.hypot(...rgb(a).map((v, i) => v - q[i])); };
/** Dark ink is easier to read on this than white */
export const light = (s: string) => { const [r, g, b] = rgb(s); return r * 0.299 + g * 0.587 + b * 0.114 > 165; };
/** Nearer than this, two shirts are one team from where the match is filmed: turquoise and green (94), navy and black (82), navy and green (98) */
export const CLASH = 130;
/** the pitch when it snows, and how near to it a shirt gets lost: only white does */
export const SNOW = '#e9eef3', LOST = 90;

/** what the club is painted in, whatever it wears today: crest, stands, flags, banners */
export const colours = (t: Team): Kit => t.own ?? t.kit;

/** clubs that have changed, once each: the players of the next match find the same shirt again */
const changed = new Map<string, Team>();
const wear = (t: Team, kit: Kit, gk: Kit): Team => {
  if (kit === t.kit && gk === t.gk) return t; const k = `${t.name} ${kit.shirt} ${gk.shirt}`; let c = changed.get(k); if (!c) changed.set(k, (c = { ...t, kit, gk, own: t.kit })); return c;
};

/** `racks` = keepers' kits there are to borrow */
export function dress(home: Team, away: Team, snow: boolean, racks: readonly Kit[] = []): [Team, Team] {
  // 1 and more = good enough. If nothing is, the best of it
  const fit = (h: Kit, a: Kit) => Math.min(apart(h.shirt, a.shirt) / CLASH, ...(snow ? [h, a].map((k) => apart(k.shirt, SNOW) / LOST) : [])), ways: [Kit, Kit][] = [[home.kit, away.kit], [home.kit, away.alt], [home.alt, away.kit], [home.alt, away.alt]];
  const [h, a] = ways.find(([x, y]) => fit(x, y) >= 1) ?? ways.reduce((p, q) => (fit(...q) > fit(...p) ? q : p));
  // A keeper may look like one of the others, also when both clubs play in their first kits: an orange one among orange shirts. He borrows a kit, if he can not the one the other keeper wears. Who needs nothing stays the very same `Team` (wear)
  const clear = (k: Kit, ...by: Kit[]) => by.every((x) => apart(k.shirt, x.shirt) >= CLASH), glove = (own: Kit, foe: Kit) => (clear(own, h, a) ? own : racks.find((k) => clear(k, h, a, foe)) ?? racks.find((k) => clear(k, h, a)) ?? own), hg = glove(home.gk, away.gk);
  return [wear(home, h, hg), wear(away, a, glove(away.gk, hg))];
}

/** `trim` = collar, cuffs, pocket welts: far from the shirt. `vee` = the cloth around the zip, dark on each of them, on the black one a shade lighter than the shirt. How it is all cut: refshirt.ts */
const ref = (shirt: string, trim: string, vee = trim): Kit => ({ shirt, shirt2: vee, accent: trim, shorts: '#0d1016', socks: '#0d1016', sockBand: shirt, number: trim, pattern: 'referee' });
/** what the referees have in their bags, in the order in which they like it */
export const REFS: readonly Kit[] = [ref('#e9ff3a', '#0d1016'), ref('#16191f', '#e9eef3', '#2b313b'), ref('#5cc8ff', '#0d1016')];
/** The first of them that neither team is wearing. A team of a headless tool may have no shirt at all, that is in nobody's way */
export const neutral = (home: Kit, away: Kit): Kit => REFS.find((k) => [home, away].every((t) => !t.shirt || apart(k.shirt, t.shirt) >= CLASH)) ?? REFS[0];
