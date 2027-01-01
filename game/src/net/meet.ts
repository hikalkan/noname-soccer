// Official rooms use Supabase Realtime. Self-hosted games can use /api/rooms or exchange cards by hand.
// Each of the four ways runs until the connection is open or throws a Fault, and leaves nothing behind when its signal is aborted: no room, no peer connection, no timer.
import { desktop } from '../core/platform.ts';
import { whole } from './code.ts';
import { Dial, Fault, type Link, type Why } from './dial.ts';

/** what somebody on his way wants, and what he is told */
export interface Trip {
  readonly signal: AbortSignal; /** over the internet */ readonly wide: boolean; /** see Dial */ ready(link: Link): void;
  /** the room is open under this code */ room(code: string): void; /** and that long, ms */ left(ms: number): void; /** the other one is there, from here on it takes seconds. wide = it goes over the internet, which both have to want */ met(wide: boolean): void;
  /** without a server: our card, for the friend */ card(text: string): void; /** and his answer */ reply(): Promise<string>;
}
const official = () => !import.meta.env?.VITE_ROOMS_URL && (desktop || ['nonamesoccer.com', 'www.nonamesoccer.com'].includes(location.hostname));
interface Seat { code: string; key: string }
interface Answer extends Seat { error?: string; left: number; wide: boolean; ice: RTCIceServer[]; text: string | null; met: boolean }

/** between two questions whether there is mail, ms, and how many may get lost on the way before that counts */
const PAUSE = 1000, LOST = 5;
const KNOWN: readonly Why[] = ['gone', 'used', 'wide', 'many', 'odd'], is = (e: unknown, why: Why) => e instanceof Fault && e.why === why;

/** Without a signal it is a farewell, which gets through even when the page is being closed */
async function ask(body: object, signal?: AbortSignal): Promise<Answer> {
  let res: Response, data: Partial<Answer> | null; const lost = () => new Fault(signal?.aborted ? 'stop' : 'offline');
  const root = new URL(document.baseURI);
  const endpoint = import.meta.env?.VITE_ROOMS_URL || new URL('api/rooms', root);
  try { res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', keepalive: !signal, signal }); } catch { throw lost(); }
  if (!/\bjson\b/.test(res.headers.get('content-type') ?? '')) throw new Fault(res.status >= 500 ? 'offline' : 'service'); // a page that says 404: only files are served here
  try { data = await res.json(); } catch { throw lost(); }
  const error = data?.error; if (error) throw new Fault(KNOWN.find((w) => w === error) ?? 'offline'); if (!res.ok || !data) throw new Fault('service'); return data as Answer;
}
const bye = (seat: Seat) => { ask({ do: 'close', ...seat }).catch(() => { /* it closes by itself in a while */ }); };

/** Waits, but not while somebody is looking again: a browser hardly lets a page in the background do anything, and it is there that the code is sent to the friend */
const nap = (signal: AbortSignal) => new Promise<void>((go, stop) => {
  const end = () => { clearTimeout(t); document.removeEventListener('visibilitychange', end); signal.removeEventListener('abort', end); if (signal.aborted) stop(new Fault('stop')); else go(); }, t = setTimeout(end, PAUSE); document.addEventListener('visibilitychange', end); signal.addEventListener('abort', end);
});
/** asks until the other side has sent something */
async function mail(seat: Seat, signal: AbortSignal, tell?: (a: Answer) => void): Promise<string> {
  for (let lost = 0; ; await nap(signal)) try { const a = await ask({ do: 'poll', ...seat }, signal); lost = 0; if (a.text) return a.text; tell?.(a); } catch (e) { if (!is(e, 'offline') || ++lost > LOST) throw e; }
}

/** opens a room and waits in it */
export async function host(t: Trip): Promise<void> {
  if (official()) return (await import('./realtime.ts')).pair(t);
  const { signal } = t, { code, key, ice = [], left } = await ask({ do: 'open', wide: t.wide }, signal); if (!whole(code ?? '')) throw new Fault('service'); const seat = { code, key }, end = Date.now() + left - 2 * PAUSE; let dial: Dial | undefined, met = false; const here = () => { if (!met) t.met(t.wide); met = true; };
  try {
    t.room(code); t.left(left); const offer = await mail(seat, signal, (a) => (a.met ? here() : t.left(a.left))); here();
    dial = new Dial(true, t.wide, ice, t.ready); await ask({ do: 'send', ...seat, text: await dial.answer(offer) }, signal); await dial.reach(signal);
  } catch (e) { throw is(e, 'gone') ? new Fault(!met && Date.now() >= end ? 'late' : 'left') : e; } finally { dial?.close(); bye(seat); }
}
/** goes into the room of a friend. His side answers, so both cards are fresh however long he has waited */
export async function join(code: string, t: Trip): Promise<void> {
  if (official()) return (await import('./realtime.ts')).pair(t, code);
  const { signal } = t, { key, ice = [], wide } = await ask({ do: 'join', code, wide: t.wide }, signal), seat = { code, key }; let dial: Dial | undefined;
  try { t.met(wide); dial = new Dial(false, wide, ice, t.ready); await ask({ do: 'send', ...seat, text: await dial.offer() }, signal); await dial.accept(await mail(seat, signal)); await dial.reach(signal); }
  catch (e) { throw is(e, 'gone') ? new Fault('left') : e; } finally { dial?.close(); bye(seat); }
}

/** by hand: here is our card, and the friend sends his answer */
export async function give(t: Trip): Promise<void> {
  const dial = new Dial(true, t.wide, [], t.ready);
  try { const card = await dial.offer(); t.signal.throwIfAborted(); t.card(card); await dial.accept(await t.reply()); await dial.reach(t.signal); } finally { dial.close(); }
}
/** by hand, the other side: the card of the friend is there, ours goes back to him */
export async function take(offer: string, t: Trip): Promise<void> {
  const dial = new Dial(false, t.wide, [], t.ready);
  try { const card = await dial.answer(offer); t.signal.throwIfAborted(); t.card(card); await dial.wait(t.signal); } finally { dial.close(); }
}
