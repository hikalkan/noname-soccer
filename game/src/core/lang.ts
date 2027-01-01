// the language of the words on the screen, kept between visits as sd.lang. ?lang=tr|en in the address goes before what is stored, until somebody chooses one on the screen. The commentator has a language of his own (audio/settings.ts)
export const LANGS = ['tr', 'en'] as const;
export type Lang = (typeof LANGS)[number];
const isLang = (x: unknown): x is Lang => LANGS.includes(x as Lang);
/** how numbers and dates are written: 1.500 and 1,5 in Turkish, 1,500 and 1.5 in English, the day before the month in both */
export const LOCALE: Readonly<Record<Lang, string>> = { tr: 'tr-TR', en: 'en-GB' };

/** The language of a first visit: Turkish where the browser's own first language is Turkish, whatever the country, else English. The menu and the commentator ask for it each on its own, and it is not stored */
export const firstLang = (): Lang => (/^tr(-|$)/i.test(globalThis.navigator?.language ?? '') ? 'tr' : 'en');
export const pickLang = (search: string, stored: string | null): Lang => [new URLSearchParams(search).get('lang')?.toLowerCase(), stored].find(isLang) ?? firstLang();

const stored = () => { try { return localStorage.getItem('sd.lang'); } catch { return null; } };
let chosen: Lang | null = null, asked: string | null = null, found: Lang = 'en'; const ears = new Set<() => void>();
/** What is stored is read once per address: another tab that changes it does not leave this page half in one language and half in the other */
export const lang = (): Lang => { const at = globalThis.location?.search ?? ''; if (at !== asked) { asked = at; found = pickLang(at, stored()); } return chosen ?? found; };
/** From now on, without loading the page again. A browser that keeps nothing remembers it as long as the page is open */
export function setLang(l: Lang) { chosen = l; try { localStorage.setItem('sd.lang', l); } catch { /* no storage */ } for (const f of [...ears]) f(); }
/** `f` is called when the words have to be written again. Returns the way to stop it */
export const onLang = (f: () => void): (() => void) => { ears.add(f); return () => { ears.delete(f); }; };
