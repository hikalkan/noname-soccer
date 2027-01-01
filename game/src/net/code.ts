// What one player hands to the other as text. The short code of a room, which is read out or typed, and the card of a browser: where it can be reached and by which fingerprint it is known.
// A card is not the SDP of the browser. It has the few values that differ from one connection to the next, and unpack() writes a new SDP around them after it has looked at every single one. So nothing a stranger has written ever gets to the browser as it is.

/** the same as in tools/rooms.mjs, which makes the codes */
export const ALPHABET = '23456789ACDEFHJKLMNPRTVWXY', SIZE = 8;
/** these are in no code, but look like something that may be */
const TWIN: Readonly<Record<string, string>> = { B: '8', G: '6', S: '5', Z: '2', U: 'V' };

export const whole = (code: string) => code.length === SIZE && [...code].every((c) => ALPHABET.includes(c));
/** What somebody has typed or pasted, as far as it can be part of a code. The whole invitation will do as well */
export const tidy = (text: string) => [...(/[?#&]join=([^&#\s]*)/i.exec(text)?.[1] ?? text).toUpperCase()].map((c) => TWIN[c] ?? c).filter((c) => ALPHABET.includes(c)).slice(0, SIZE).join('');
/** easier to read out */
export const spaced = (code: string) => `${code.slice(0, SIZE / 2)} ${code.slice(SIZE / 2)}`;

/** the room an address invites to, ?join= or #join=, '' = none */
export function invited(href: string): string {
  const u = new URL(href), codes = [u.searchParams, new URLSearchParams(u.hash.slice(1))].map((q) => (q.get('join') ?? '').toUpperCase().replace(/[\s-]/g, '')); return codes.find(whole) ?? '';
}
/** The address that invites to this room. Behind the # it stays in the browser and gets into no log of a server */
export const inviting = (href: string, code: string) => { const u = new URL(href); u.search = ''; u.hash = `join=${code}`; return u.href; };
/** the same address without the invitation, which counts only once */
export const uninvited = (href: string) => { const u = new URL(href), hash = new URLSearchParams(u.hash.slice(1)); if (u.searchParams.has('join')) u.searchParams.delete('join'); if (hash.has('join')) { hash.delete('join'); u.hash = hash.toString(); } return u.href; };

// ------------------------------------------------------------------ cards
export type Kind = 'offer' | 'answer';
export interface Card { sdp: string; /** both have agreed to go over the internet */ wide: boolean; /** what the browser calls the connection */ mid: string; /** the places where it can be reached, as addIceCandidate() wants them */ spots: string[] }

const MARK = 'SD1', /** characters of a card, places on it */ LONGEST = 4000, MOST = 24;
/** a place on a card: h = in the own network, s = as seen from outside, r = on a relay */
const TYPE: Readonly<Record<string, string>> = { h: 'host', s: 'srflx', r: 'relay' };
const V4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/, V6 = /^(?=.*:)[\da-f:]{2,39}$/i, /** the name a browser puts in the place of the address at home */ HIDDEN = /^[\da-f-]{36}\.local$/i;

/** one place as the browser writes it, null if it is not one. No other names: whoever looks them up would tell somebody */
function spot(text: string, n: number): string | null {
  const [, type, rank, at, port] = /^([hsr]) (\d{1,10}) (\S{2,45}) (\d{1,5})$/.exec(text) ?? []; if (!type || !(V4.test(at) || V6.test(at) || (type === 'h' && HIDDEN.test(at))) || +rank < 1 || +rank > 0x7fffffff || +port < 1 || +port > 65535) return null;
  return `candidate:${n + 1} 1 udp ${rank} ${at} ${port} typ ${TYPE[type]}${type === 'h' ? '' : ` raddr ${at.includes(':') ? '::' : '0.0.0.0'} rport 0`}`;
}

/** the card of this browser, '' = there is no way to reach it */
export function pack(kind: Kind, sdp: string, wide: boolean): string {
  const of = (name: string) => new RegExp(`^a=${name}:(\\S+)`, 'm').exec(sdp)?.[1] ?? '', print = /^a=fingerprint:sha-256 (\S+)/im.exec(sdp)?.[1].replaceAll(':', '').toLowerCase() ?? '';
  const all = [...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ (host|srflx|relay)\b/gim)].map(([, rank, at, port, type]) => `${type[0].toLowerCase()} ${rank} ${at} ${port}`).filter(spot);
  const spots = [...all.filter((s) => s[0] !== 'h'), ...all.filter((s) => s[0] === 'h')].slice(0, MOST); // a computer may have many addresses at home. The few that count outside must not be the ones left over
  const text = MARK + btoa(JSON.stringify([kind, wide ? 'net' : 'lan', of('ice-ufrag'), of('ice-pwd'), print, of('mid'), ...spots])).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); return unpack(kind, text) ? text : '';
}

/** null = not a card of this kind, or something on it is out of the ordinary */
export function unpack(kind: Kind, text: string): Card | null {
  if (text.length > LONGEST * 2) return null; const bare = text.replace(/\s/g, ''); /* some messengers break long lines */ if (bare.length > LONGEST || !/^SD1[\w-]+$/.test(bare)) return null;
  let L: unknown; try { L = JSON.parse(atob(bare.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/'))); } catch { return null; }
  if (!Array.isArray(L) || L.length < 7 || L.length > 6 + MOST || !L.every((x) => typeof x === 'string')) return null; const [type, net, ufrag, pwd, print, mid, ...places] = L as string[];
  if (type !== kind || !/^(net|lan)$/.test(net) || !/^[A-Za-z\d+/]{4,64}$/.test(ufrag) || !/^[A-Za-z\d+/]{22,128}$/.test(pwd) || !/^[\da-f]{64}$/.test(print) || !/^[A-Za-z\d]{1,16}$/.test(mid)) return null;
  const spots = places.map(spot); if (!spots.every((s) => s !== null)) return null;
  const lines = [
    'v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', `a=group:BUNDLE ${mid}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...spots.map((s) => `a=${s}`), `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, 'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${print.toUpperCase().match(/../g)!.join(':')}`, `a=setup:${kind === 'offer' ? 'actpass' : 'active'}`, `a=mid:${mid}`, 'a=sctp-port:5000', 'a=max-message-size:65536',
  ]; return { sdp: lines.join('\r\n') + '\r\n', wide: net === 'net', mid, spots };
}
