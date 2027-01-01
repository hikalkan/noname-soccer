// everything the screen for playing a friend says, in Turkish and English
import type { Lang } from '../core/lang.ts';

const TR = {
  title: { home: 'ARKADAŞINLA OYNA', wait: 'ARKADAŞIN BEKLENİYOR', link: 'BAĞLANIYOR', fail: 'BAĞLANTI KURULAMADI', hand: 'ELLE BAĞLAN', give: 'KODUNU GÖNDER', reply: 'YANITI GÖNDER' },
  lead: {
    home: 'Her biriniz kendi cihazında. Biriniz oda kurar, öteki kodla katılır.', wait: 'Bu kodu ya da davet bağlantısını arkadaşına gönder.', hand: 'Oda sunucusu gerekmez. Biriniz kod oluşturup gönderir, öteki yanıt kodunu geri yollar.',
    give: 'Üstteki kodu arkadaşına gönder, onun yanıt kodunu alta yapıştır. O sırada bu ekranı kapatma.', reply: 'Bu kodu arkadaşına geri gönder. O girince bağlanırsınız, bu ekranı kapatma.',
  },
  opening: 'Hazırlanıyor.', linking: 'Arkadaşınla doğrudan bağlantı kuruluyor.',
  net: 'Bağlantı', near: 'AYNI AĞ', far: 'İNTERNET', nearNote: 'İkiniz de aynı ev ağındasınız. Dışarıya hiçbir istek gitmez.', farNote: 'Farklı yerlerdesiniz. Cihazının adresi dışarıdaki bir STUN sunucusuna sorulur. Arkadaşın da bunu seçmeli.', address: 'Bağlanınca arkadaşın IP adresini görebilir. Kodu yalnız tanıdığına ver.',
  room: 'ODA KUR', make: 'KOD OLUŞTUR', code: 'Arkadaşının oda kodu', join: 'KATIL', erase: 'Sil', short: (n: number) => `Oda kodu ${n} karakterdir.`,
  invite: 'DAVETİ KOPYALA', copy: 'KODU KOPYALA', copied: 'Kopyalandı.', select: 'Tarayıcı kopyalamaya izin vermedi. Kodu elle seçip kopyala.', left: (time: string) => `Oda ${time} sonra kapanır.`,
  inner: 'Oyunu yalnız bu bilgisayarda geçerli bir adresle açtın, arkadaşının cihazı buraya ulaşamaz. Oyunu ağ adresiyle aç, örneğin http://192.168.1.20:5180.',
  mine: 'Senin kodun', his: { hand: 'Arkadaşının gönderdiği kod', give: 'Arkadaşının yanıt kodu' }, paste: 'YAPIŞTIR', send: 'BAĞLAN', noPaste: 'Tarayıcı panoyu okuyamadı. Kutuya kendin yapıştır.', wrong: 'Bu kod burada işe yaramıyor. Arkadaşının gönderdiğini baştan sona kopyala.', agree: 'Arkadaşın İnternet seçeneğiyle oluşturmuş. Kabul ediyorsan sen de İnternet seçeneğini işaretle.',
  door: 'ELLE BAĞLAN', back: 'GERİ', cancel: 'İPTAL', again: 'TEKRAR DENE', accept: 'KABUL ET, KATIL',
  why: {
    service: 'Bu adreste oda sunucusu yok. Kodları kendiniz göndererek yine de bağlanabilirsiniz.', offline: 'Oda sunucusuna ulaşılamadı. Bağlantını kontrol edip tekrar dene.', gone: 'Bu kodla açık bir oda yok. Kodu kontrol et ya da arkadaşından yenisini iste.', used: 'Bu kod kullanılmış. Arkadaşından yeni bir kod iste.',
    wide: 'Arkadaşın İnternet seçeneğiyle oda kurmuş. Kabul edersen cihazının adresi dışarıdaki bir STUN sunucusuna sorulur.', late: 'Süre doldu, kimse bağlanmadı. Yeni bir kodla tekrar dene.', left: 'Arkadaşın vazgeçti ya da yanıt vermedi.', many: 'Kısa sürede çok fazla deneme oldu. Bir dakika bekle.',
    near: 'İki cihaz birbirini bulamadı. Aynı ağda olduğunuzdan emin olun. Farklı yerlerdeyseniz ikiniz de İnternet seçeneğini işaretleyin.', far: 'İki cihaz birbirine ulaşamadı. Birinizin ağı doğrudan bağlantıya izin vermiyor olabilir. Mobil veri ya da iş yeri ağı yerine ev internetini dene.',
    none: 'Tarayıcın doğrudan bağlantı kuramıyor. Güncel bir tarayıcı dene, VPN ya da gizlilik eklentisi açıksa kapat.', odd: 'Karşı taraftan beklenmeyen bir veri geldi, bağlantı kurulmadı.',
  },
  help: { walk: 'Gezin', press: 'Seç', back: 'Geri', erase: 'Sil' },
  /** the two are connected: the card before the match, what holds it up, how it ends (duel.ts) */
  duel: {
    door: 'ÇEVRİMİÇİ', about: 'Arkadaşınla çevrimiçi oyna',
    title: { meet: 'MAÇ HAZIRLANIYOR', card: 'KARŞILAŞMA', pause: 'DURAKLATTIN', his: 'ARKADAŞIN DURAKLATTI', sure: 'MAÇTAN AYRILIYORSUN', wait: 'ARKADAŞIN BEKLENİYOR', lost: 'BAĞLANTI KOPTU', end: 'MAÇ KAPANDI', off: 'MAÇ BAŞLAMADI' },
    lead: {
      meet: 'Bağlantı ölçülüyor, iki cihazın aynı maçı oynadığı deneniyor.', host: 'Koşullar senin menünden geldi. İkiniz de hazır olunca maç başlar.', guest: 'Koşulları odayı kuran arkadaşın seçti. İkiniz de hazır olunca maç başlar.',
      pause: 'Maç ikiniz için de duruyor.', his: 'Devam edince maç kaldığı yerden sürer.', sure: 'Maç ikiniz için de biter, skor sayılmaz.', wait: 'Tuşları gelmiyor. Gelir gelmez maç kaldığı yerden sürer.', lost: 'Arkadaşından ses yok. Hat dönerse maç kaldığı yerden sürer.',
    },
    resumes: (sec: number) => `${sec} saniye sonra kendiliğinden devam eder.`, waits: (sec: number) => `En çok ${sec} saniye daha beklenir.`, next: (sec: number) => `${sec} saniye sonra devam`,
    you: 'SEN', friend: 'ARKADAŞIN', set: 'Hazır', unset: 'Henüz hazır değil', lag: 'Tuş gecikmesi', side: (tag: string, club: string) => `Sen ${tag}, takımın ${club}`,
    ready: 'HAZIRIM', leave: 'AYRIL', resume: 'DEVAM ET', settings: 'AYARLAR', yes: 'EVET, AYRIL', no: 'VAZGEÇ', menu: 'ANA MENÜ', room: 'YENİ ODA',
    asked: 'Rövanş için arkadaşın bekleniyor.', asks: 'Arkadaşın rövanş istiyor.', soon: 'Rövanş hazırlanıyor.', gone: 'Arkadaşın ayrıldı. Yeni maç için yeniden oda kurun.',
    why: {
      left: 'Arkadaşın ayrıldı.', quit: 'Maçtan ayrıldın.', lost: 'Arkadaşınla bağlantı kesildi.', late: 'Arkadaşının oyunu yanıt vermedi.', version: 'Oyunlarınız aynı sürüm değil. İkiniz de sayfayı yenileyip tekrar deneyin.', check: 'İki cihaz aynı maçı hesaplayamadı. İkiniz de sayfayı yenileyin, yine olmazsa aynı tarayıcıyı kullanın.',
      desync: 'İki cihazdaki maç birbirinden ayrıldı. Skor geçerli değil, yeni bir maç başlatın.', odd: 'Karşı taraftan beklenmeyen bir veri geldi, bu yüzden maç kapatıldı.', idle: 'Uzun süre devam edilmediği için maç kapatıldı.',
    },
  },
};
export type RoomWords = typeof TR;
const EN: RoomWords = {
  title: { home: 'PLAY A FRIEND', wait: 'WAITING FOR YOUR FRIEND', link: 'CONNECTING', fail: 'NO CONNECTION', hand: 'CONNECT BY HAND', give: 'SEND YOUR CODE', reply: 'SEND THE REPLY' },
  lead: {
    home: 'Each of you on your own device. One opens a room, the other joins with the code.', wait: 'Send this code or the invite link to your friend.', hand: 'No room server needed. One of you creates a code and sends it, the other sends a reply code back.',
    give: 'Send the upper code to your friend and paste the reply code below. Keep this screen open meanwhile.', reply: 'Send this code back to your friend. You are connected once it has been entered there, keep this screen open.',
  },
  opening: 'Getting ready.', linking: 'Connecting you and your friend directly.',
  net: 'Connection', near: 'SAME NETWORK', far: 'INTERNET', nearNote: 'Both of you are on the same home network. Nothing is sent outside.', farNote: 'You are in different places. An outside STUN server is asked for the address of your device. Your friend has to choose this too.', address: 'Once connected, your friend may see your IP address. Give the code only to people you know.',
  room: 'OPEN A ROOM', make: 'CREATE A CODE', code: 'Room code of your friend', join: 'JOIN', erase: 'Delete', short: (n) => `A room code has ${n} characters.`,
  invite: 'COPY INVITE', copy: 'COPY CODE', copied: 'Copied.', select: 'The browser did not allow copying. Select the code and copy it yourself.', left: (time) => `The room closes in ${time}.`,
  inner: 'You opened the game under an address that only works on this computer, so no other device can get here. Open it under its network address, for example http://192.168.1.20:5180.',
  mine: 'Your code', his: { hand: 'The code your friend sent', give: 'The reply code of your friend' }, paste: 'PASTE', send: 'CONNECT', noPaste: 'The browser could not read the clipboard. Paste into the box yourself.', wrong: 'This code does not work here. Copy everything your friend sent, from start to end.', agree: 'Your friend chose the Internet option. If that is fine with you, choose Internet as well.',
  door: 'CONNECT BY HAND', back: 'BACK', cancel: 'CANCEL', again: 'TRY AGAIN', accept: 'ACCEPT AND JOIN',
  why: {
    service: 'There is no room server at this address. You can still connect by sending each other the codes yourselves.', offline: 'The room server could not be reached. Check your connection and try again.', gone: 'There is no open room with this code. Check it, or ask your friend for a new one.', used: 'This code has been used. Ask your friend for a new one.',
    wide: 'Your friend opened the room with the Internet option. If you accept, an outside STUN server is asked for the address of your device.', late: 'Time is up and nobody connected. Try again with a new code.', left: 'Your friend left or did not answer.', many: 'Too many attempts in a short time. Wait a minute.',
    near: 'The two devices could not find each other. Make sure you are on the same network. If you are in different places, both of you have to choose Internet.', far: 'The two devices could not reach each other. One of your networks may not allow direct connections. Try home internet instead of mobile data or an office network.',
    none: 'Your browser cannot connect directly. Try an up-to-date one, and turn off a VPN or privacy extension if you use one.', odd: 'Something unexpected came from the other side, so no connection was made.',
  },
  help: { walk: 'Move', press: 'Select', back: 'Back', erase: 'Delete' },
  duel: {
    door: 'ONLINE', about: 'Play a friend online',
    title: { meet: 'SETTING UP THE MATCH', card: 'THE FIXTURE', pause: 'YOU PAUSED', his: 'YOUR FRIEND PAUSED', sure: 'LEAVE THE MATCH?', wait: 'WAITING FOR YOUR FRIEND', lost: 'CONNECTION LOST', end: 'MATCH CLOSED', off: 'NO MATCH' },
    lead: {
      meet: 'Measuring the connection and checking that both devices play the same match.', host: 'These settings come from your menu. The match starts once both of you are ready.', guest: 'Your friend opened the room and chose these settings. The match starts once both of you are ready.',
      pause: 'The match has stopped for both of you.', his: 'The match carries on from here when your friend resumes.', sure: 'It ends for both of you and the score does not count.', wait: 'Nothing is coming from the other side. The match carries on from here as soon as it does.', lost: 'Your friend cannot be heard. If the line comes back, the match carries on from here.',
    },
    resumes: (sec) => `Resumes by itself in ${sec} seconds.`, waits: (sec) => `Waiting ${sec} more seconds at most.`, next: (sec) => `Back in ${sec} seconds`,
    you: 'YOU', friend: 'YOUR FRIEND', set: 'Ready', unset: 'Not ready yet', lag: 'Button delay', side: (tag, club) => `You are ${tag}, playing for ${club}`,
    ready: 'I AM READY', leave: 'LEAVE', resume: 'RESUME', settings: 'SETTINGS', yes: 'YES, LEAVE', no: 'STAY', menu: 'MAIN MENU', room: 'NEW ROOM',
    asked: 'Waiting for your friend to accept a rematch.', asks: 'Your friend wants a rematch.', soon: 'Setting up the rematch.', gone: 'Your friend left. Open a new room to play again.',
    why: {
      left: 'Your friend left.', quit: 'You left the match.', lost: 'The connection to your friend broke off.', late: 'The game of your friend did not answer.', version: 'You do not have the same version of the game. Both of you should reload the page and try again.', check: 'The two devices did not work out the same match. Both of you should reload the page. If that does not help, use the same browser.',
      desync: 'The match was no longer the same for both of you. The score does not count, please start a new one.', odd: 'Something unexpected came from the other side, so the match was closed.', idle: 'The match was closed because nobody resumed for a long time.',
    },
  },
};
export const ROOM_WORDS: Readonly<Record<Lang, RoomWords>> = { tr: TR, en: EN };
