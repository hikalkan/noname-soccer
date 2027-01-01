// One attempt to connect two browsers directly: the peer connection, its one channel, and the cards that go back and forth until it is open (code.ts). How a card gets to the other side is not its business, see meet.ts
import { pack, unpack, type Card, type Kind } from './code.ts';

/** An open connection to the other player. `host` = he has opened the room, exactly one of the two has. Everything sent over `channel` arrives, and in its order */
export type Link = { host: boolean; peer: RTCPeerConnection; channel: RTCDataChannel; close(): void };

/** Why nothing has come of it. service = there is no room service here, offline = it does not answer, gone = no such room, used = somebody was there before, wide = the friend plays over the internet and this side has not agreed to it, late = nobody has come, left = the friend has gone, many = asked too often, blocked = the two do not get through to each other, none = this browser cannot be reached at all, odd = that was not a card, stop = called off here */
export type Why = 'service' | 'offline' | 'gone' | 'used' | 'wide' | 'late' | 'left' | 'many' | 'blocked' | 'none' | 'odd' | 'stop';
export class Fault extends Error { readonly why: Why; constructor(why: Why) { super(why); this.why = why; } }

/** how long a browser may look for its own addresses, and how long both may try to get through, ms */
const LOOK = 4000, REACH = 25_000;
/** a card that goes back by hand: how long that may take, and how often this side knocks meanwhile, ms */
const BY_HAND = 10 * 60_000, KNOCK = 8000;
/** Tell a browser how it looks from outside, and nothing else. Only for somebody who has chosen the internet, and only if our own server names no others */
const PUBLIC: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

const looked = (peer: RTCPeerConnection) => new Promise<void>((go) => {
  if (peer.iceGatheringState === 'complete') { go(); return; } const end = () => { clearTimeout(t); peer.onicegatheringstatechange = null; go(); }, t = setTimeout(end, LOOK); peer.onicegatheringstatechange = () => { if (peer.iceGatheringState === 'complete') end(); };
});

export class Dial {
  private peer: RTCPeerConnection; private channel: RTCDataChannel; private wide: boolean; private friend: Card | null = null; private open = false; /** ends reach(), without a reason it has worked */ private over: ((why?: Why) => void) | null = null;

  /** `ready` is called once, in the very moment the channel opens: the first message comes right after that, so whoever wants it has to listen before `ready` returns. From then on the connection belongs to him */
  constructor(host: boolean, wide: boolean, ice: RTCIceServer[], ready: (link: Link) => void) {
    this.wide = wide; let peer: RTCPeerConnection; try { peer = new RTCPeerConnection({ iceServers: !wide ? [] : ice.length ? ice : PUBLIC }); } catch { throw new Fault('none'); }
    const channel = peer.createDataChannel('noname-soccer', { negotiated: true, id: 0, ordered: true }); channel.binaryType = 'arraybuffer'; this.peer = peer; this.channel = channel;
    channel.onopen = () => { this.open = true; channel.onopen = peer.onconnectionstatechange = null; this.over?.(); ready({ host, peer, channel, close: () => { channel.close(); peer.close(); } }); };
    peer.onconnectionstatechange = () => { if (peer.connectionState === 'failed') this.over?.('blocked'); };
  }
  /** nothing has come of it. A connection that has been handed over stays */
  close() { if (this.open) return; this.channel.onopen = this.peer.onconnectionstatechange = null; this.peer.close(); }

  // ------------------------------------------------------------------ cards: offer() here, answer() there, accept() here
  async offer(): Promise<string> { await this.peer.setLocalDescription(await this.peer.createOffer()); return this.card('offer'); }
  async answer(offer: string): Promise<string> { await this.hear('offer', offer); await this.peer.setLocalDescription(await this.peer.createAnswer()); return this.card('answer'); }
  accept(answer: string): Promise<void> { return this.hear('answer', answer); }
  private async hear(type: Kind, text: string) { const card = (this.friend = unpack(type, text)); if (!card) throw new Fault('odd'); try { await this.peer.setRemoteDescription({ type, sdp: card.sdp }); } catch { throw new Fault('odd'); } }
  private async card(type: Kind) { await looked(this.peer); const text = pack(type, this.peer.localDescription?.sdp ?? '', this.wide); if (!text) throw new Fault('none'); return text; }

  // ------------------------------------------------------------------ until it is open
  reach(signal: AbortSignal, ms = REACH, late: Why = 'blocked'): Promise<void> {
    return new Promise((go, stop) => {
      const end = (why?: Why) => { clearTimeout(t); signal.removeEventListener('abort', quit); this.over = null; if (why) stop(new Fault(why)); else go(); }, quit = () => end('stop'), t = setTimeout(() => end(late), ms);
      this.over = end; signal.addEventListener('abort', quit); if (this.open) end(); else if (signal.aborted) quit();
    });
  }
  /** The friend still has to carry our card back, and a browser stops trying long before he is there. So it is told his addresses again and again: that starts it anew, and keeps the way through our own router open for him */
  async wait(signal: AbortSignal): Promise<void> {
    this.peer.onconnectionstatechange = null; const { mid = '', spots = [] } = this.friend ?? {}, knock = setInterval(() => { for (const candidate of spots) this.peer.addIceCandidate({ candidate, sdpMid: mid }).catch(() => {}); }, KNOCK);
    try { await this.reach(signal, BY_HAND, 'late'); } finally { clearInterval(knock); }
  }
}
