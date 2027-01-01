// What is printed on a key or a pad button: one source for the key editor, the title screen and the key strip of the match.
// The names come from the player's own keyboard where the browser tells them. They are data, not markup: esc() before they go into HTML.
import type { Binds, Dev, Key } from '../core/binds.ts';
import type { Act } from '../core/input.ts';
import { lang, type Lang } from '../core/lang.ts';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'SELECT', 'START', 'L3', 'R3', '↑', '↓', '←', '→'];
const NAMED: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', NumpadEnter: 'Enter', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', MetaLeft: 'Meta', MetaRight: 'Meta', CapsLock: 'Caps Lock', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Delete: 'Del', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .' };
const WORDS: Record<Lang, Record<string, string>> = { tr: { Space: 'Boşluk', ShiftLeft: 'Sol Shift', ShiftRight: 'Sağ Shift' }, en: { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift' } };
/** the signs a browser without a layout map cannot tell us: the Turkish Q keyboard, the American one */
const SIGNS: Record<Lang, Record<string, string>> = {
  tr: { Semicolon: 'Ş', Quote: 'İ', BracketLeft: 'Ğ', BracketRight: 'Ü', Comma: 'Ö', Period: 'Ç', Slash: '.', Backslash: ',', Minus: '*', Equal: '-', Backquote: '"', IntlBackslash: '<' },
  en: { Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<' },
};

const printed = new Map<string, string>();
/** ask the browser for the player's layout; true = some names may be different now */
export async function readLayout(): Promise<boolean> {
  try { const kb = (globalThis.navigator as { keyboard?: { getLayoutMap?(): Promise<Iterable<[string, string]>> } } | undefined)?.keyboard, map = await kb?.getLayoutMap?.(); if (!map) return false; for (const [code, sign] of map) learn(code, sign); return printed.size > 0; } catch { return false; }
}
/** what a key has just written */
export function learn(code: string, sign: string) { if (sign.trim() && [...sign].length === 1 && !printed.has(code)) printed.set(code, sign); }
/** the i of a Turkish keyboard keeps its dot */
const capital = (code: string, sign: string) => (sign === 'i' && (code === 'Quote' || [...printed.values()].includes('ı')) ? 'İ' : sign.toUpperCase());

export function keyName(dev: Dev, key: Key, l: Lang = lang()): string {
  if (dev === 'pad') return PAD[+key] ?? '?'; const sign = printed.get(key); if (/^Numpad\d$/.test(key)) return 'Num ' + key.slice(6);
  return WORDS[l][key] ?? NAMED[key] ?? (sign ? capital(key, sign) : /^(Key|Digit)./.test(key) ? key.replace(/^(Key|Digit)/, '') : SIGNS[l][key] ?? (key || '?'));
}
/** Whatever wants to say on the screen which key does something asks here: the key of this person as it is now, what is printed on it, and whether it has to be held for that. `trick` and `switch` are the two halves of the button `change`.
 *  It is another one after every Binds.watch(), onLang() and Hud.rekey(), and when he takes the other device into his hands (Seat.device) */
export function prompt(binds: Binds, dev: Dev, act: Act, seat = 0, l: Lang = lang()): { key: Key; name: string; hold: boolean } { const { key, hold } = binds.find(dev, act, seat); return { key, name: keyName(dev, key, l), hold }; }
/** several of them for one thing: both Shift keys are simply Shift */
export function keyNames(dev: Dev, keys: readonly Key[], l: Lang = lang()): string[] { const both = keys.includes('ShiftLeft') && keys.includes('ShiftRight'); return [...new Set(keys.map((k) => (both && k.startsWith('Shift') ? 'Shift' : keyName(dev, k, l))))]; }
