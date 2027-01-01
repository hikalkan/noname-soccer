// what the player has chosen to hear, kept between visits: sd.voice = the commentator's language, sd.vol = how loud each part is. ?voice=tr|en|off in the address goes before what is stored, until somebody changes it
import { firstLang } from '../core/lang.ts';

export const LANGS = ['tr', 'en', 'off'] as const; export type Lang = (typeof LANGS)[number];
/** pitch and buttons, stands, commentator, music of the menu */
export const PARTS = ['sfx', 'crowd', 'voice', 'menu'] as const; export type Part = (typeof PARTS)[number]; export type Levels = Record<Part, number>;
const isLang = (x: unknown): x is Lang => LANGS.includes(x as Lang);

export const pickLang = (search: string, stored: string | null): Lang => [new URLSearchParams(search).get('voice')?.toLowerCase(), stored].find(isLang) ?? firstLang();
/** 0 = silent, 1 = as it was mixed; whatever is no number leaves a part as it is */
export const toLevel = (x: unknown, old = 1) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : old);
export const readLevels = (stored: string | null): Levels => { let o: Partial<Record<Part, unknown>> = {}; try { o = Object(JSON.parse(stored || '{}')); } catch { /* somebody else's data */ } return Object.fromEntries(PARTS.map((p) => [p, toLevel(o[p])])) as Levels; };

/** a browser may forbid all storage: then it lasts as long as the page */
const store = (k: string, v?: string) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
export const loadLang = () => pickLang(location.search, store('sd.voice')), saveLang = (l: Lang) => void store('sd.voice', l);
export const loadLevels = () => readLevels(store('sd.vol')), saveLevels = (l: Levels) => void store('sd.vol', JSON.stringify(l));
