// Every word of the menu, in both languages. The words of the match itself are in match-words.ts, those of the key editor in bindings.ts.
// Capitals are written as capitals: a machine does not know that the big i of a Turkish word keeps its dot.
import type { Lang } from '../core/lang.ts';
import type { Post } from '../formations.ts';

/** the three ways to play that the top of the title screen offers: `duo` is a quick match for two people */
export type Tab = 'cup' | 'quick' | 'duo';
/** what a line of the match settings is called, and each of its choices */
interface Line { name: string; of: Readonly<Record<string, string>> }
export interface Words {
  tab: Record<Tab, string>; people: Record<'versus' | 'coop', string>; start: string; wait: string;
  /** the two sides of the pitch, and the clubs by their place in TEAMS */ home: string; rival: string; swap: string; city: readonly string[]; /** a word about that city. Never one about how the club plays: they all play alike */ about: readonly string[];
  /** who plays, and with what */ you: string; computer: string; ready: string; dev: { kb: string; pad: (n: number) => string; any: string; plug: string; strange: string };
  /** the cup: long and short names of its rounds */ road: string; round: readonly (readonly [string, string])[]; lives: string; left: (n: number) => string; tie: string;
  line: Record<'level' | 'half' | 'time' | 'sky' | 'draw' | 'layout', Line>; match: string; matchNote: string; tactics: string; tacticsNote: string; tacticsCup: string; done: string; random: (sky: string) => string;
  /** one sentence above the keys */ note: { cup: string; titles: (n: string) => string; points: (n: string) => string; best: (n: string) => string; quick: string; versus: string; coop: string; plug: (who: string) => string; strange: string };
  /** what the keys do at this place */ help: Record<'mode' | 'walk' | 'start' | 'people' | 'club' | 'ok' | 'pick' | 'back' | 'change' | 'line', string>;
  language: string; exit: string; post: Record<Post, string>;
}

export const WORDS: Record<Lang, Words> = {
  tr: {
    tab: { cup: 'KUPA', quick: 'HIZLI MAÇ', duo: 'İKİ KİŞİ' }, people: { versus: 'KARŞILIKLI', coop: 'AYNI TAKIM' }, start: 'MAÇA BAŞLA', wait: 'KUMANDA BEKLENİYOR',
    home: 'Ev sahibi', rival: 'Rakip', swap: 'Takımların yerini değiştir', city: ['İSTANBUL', 'RIO', 'TOKYO', 'BERLIN', 'NAIROBI', 'AMSTERDAM', 'MANCHESTER', 'FLORANSA'],
    about: ['İki kıtanın şehri', 'Dağlarla deniz arası', 'Kiraz çiçekleri', 'Köprüler ve parklar', 'Güneşli yeşil şehir', 'Kanallar şehri', 'Arıların şehri', 'Kubbenin şehri'],
    you: 'SEN', computer: 'Bilgisayar', ready: 'Hazır', dev: { kb: 'Klavye', pad: (n) => `Kumanda ${n}`, any: 'Klavye ya da kumanda', plug: 'Kumanda bağla, bir tuşuna bas', strange: 'Bu kumanda tanınmıyor' },
    road: 'Kupa yolu', round: [['1. TUR', '1. TUR'], ['ÇEYREK FİNAL', 'ÇEYREK'], ['YARI FİNAL', 'YARI FİNAL'], ['FİNAL', 'FİNAL']], lives: 'KALAN HAK', left: (n) => `3 haktan ${n} tane kaldı`, tie: 'Eşitlikte uzatma, sonra penaltılar',
    line: {
      level: { name: 'Zorluk', of: { 0: 'Kolay', 1: 'Orta', 2: 'Zor' } }, half: { name: 'Devre', of: { 60: 'Kısa', 110: 'Normal', 180: 'Uzun' } }, time: { name: 'Gün', of: { day: 'Gündüz', evening: 'Akşam', night: 'Gece' } },
      sky: { name: 'Hava', of: { random: 'Rastgele', clear: 'Açık', rain: 'Yağmur', snow: 'Kar' } }, draw: { name: 'Eşitlik', of: { draw: 'Berabere biter', extra: 'Uzatma, penaltılar', pens: 'Penaltılar' } }, layout: { name: 'Cihaz', of: { auto: 'Otomatik', 'kb+pad': 'Klavye, kumanda', 'pad+pad': 'İki kumanda' } },
    },
    match: 'MAÇ AYARLARI', matchNote: 'Değişiklikler sahada hemen görünür.', tactics: 'DİZİLİŞ', tacticsNote: 'Her iki takımın dizilişini seç.', tacticsCup: 'Kendi dizilişini seç. Rakip kendi düzeninde oynar.', done: 'TAMAM', random: (sky) => `Rastgele: ${sky}`,
    note: {
      cup: 'Dört tur, üç hak. Kazan ve kupayı kaldır.', titles: (n) => `Kazanılan kupa ${n}`, points: (n) => `Bu kupada ${n} puan`, best: (n) => `Rekor ${n}`, quick: 'Kulübünü ve rakibini seç, maça çık.',
      versus: 'İki taraf da eşit güçte, iki takımı da siz yönetirsiniz.', coop: 'İkiniz aynı takımdasınız, rakip bilgisayar.', plug: (who) => `${who} için kumandayı kabloyla ya da Bluetooth ile bağla, sonra bir tuşuna bas.`, strange: 'Takılı kumandanın tuş düzeni tanınmıyor. Başka bir kumanda dene.',
    },
    help: { mode: 'Oyun türü', walk: 'Gezin', start: 'Başla', people: 'Oyuncu sayısı', club: 'Kulüp', ok: 'Tamam', pick: 'Seç', back: 'Geri', change: 'Değiştir', line: 'Satır' },
    exit: 'OYUNDAN ÇIK', language: 'Dil: Türkçe. İngilizceye geç', post: { GK: 'KL', LB: 'SLB', CB: 'STP', RB: 'SĞB', LWB: 'SLK', RWB: 'SĞK', DM: 'DOS', CM: 'MO', LM: 'SLO', RM: 'SĞO', LW: 'SLA', RW: 'SĞA', ST: 'SF' },
  },
  en: {
    tab: { cup: 'CUP', quick: 'QUICK MATCH', duo: 'TWO PLAYERS' }, people: { versus: 'HEAD TO HEAD', coop: 'SAME TEAM' }, start: 'KICK OFF', wait: 'WAITING FOR A GAMEPAD',
    home: 'Home', rival: 'Away', swap: 'Swap sides', city: ['ISTANBUL', 'RIO', 'TOKYO', 'BERLIN', 'NAIROBI', 'AMSTERDAM', 'MANCHESTER', 'FLORENCE'],
    about: ['Two continents', 'Between hills and sea', 'Cherry blossoms', 'Bridges and parks', 'City in the sun', 'City of canals', 'City of the bee', 'City of the dome'],
    you: 'YOU', computer: 'Computer', ready: 'Ready', dev: { kb: 'Keyboard', pad: (n) => `Gamepad ${n}`, any: 'Keyboard or gamepad', plug: 'Connect a gamepad, press a button', strange: 'Unknown gamepad' },
    road: 'Road to the cup', round: [['ROUND ONE', 'ROUND ONE'], ['QUARTER-FINAL', 'QUARTER'], ['SEMI-FINAL', 'SEMI-FINAL'], ['FINAL', 'FINAL']], lives: 'CHANCES LEFT', left: (n) => `${n} of 3 chances left`, tie: 'If level: extra time, then penalties',
    line: {
      level: { name: 'Difficulty', of: { 0: 'Easy', 1: 'Medium', 2: 'Hard' } }, half: { name: 'Half', of: { 60: 'Short', 110: 'Normal', 180: 'Long' } }, time: { name: 'Time', of: { day: 'Day', evening: 'Evening', night: 'Night' } },
      sky: { name: 'Weather', of: { random: 'Random', clear: 'Clear', rain: 'Rain', snow: 'Snow' } }, draw: { name: 'If level', of: { draw: 'Ends as a draw', extra: 'Extra time, penalties', pens: 'Penalties' } }, layout: { name: 'Devices', of: { auto: 'Automatic', 'kb+pad': 'Keyboard, gamepad', 'pad+pad': 'Two gamepads' } },
    },
    match: 'MATCH SETTINGS', matchNote: 'You see every change on the pitch right away.', tactics: 'FORMATIONS', tacticsNote: 'Choose how both teams line up.', tacticsCup: 'Choose your own formation. Your rival sticks to theirs.', done: 'DONE', random: (sky) => `Random: ${sky}`,
    note: {
      cup: 'Four rounds, three chances. Win and lift the cup.', titles: (n) => `Cups won ${n}`, points: (n) => `${n} points in this cup`, best: (n) => `Record ${n}`, quick: 'Pick your club and your rival, then kick off.',
      versus: 'Both sides are equally strong, and both are yours to play.', coop: 'You two share a team against the computer.', plug: (who) => `Connect a gamepad for ${who} by cable or Bluetooth, then press a button on it.`, strange: 'The layout of this gamepad is unknown. Try another one.',
    },
    help: { mode: 'Mode', walk: 'Move', start: 'Kick off', people: 'Players', club: 'Club', ok: 'OK', pick: 'Select', back: 'Back', change: 'Change', line: 'Row' },
    exit: 'QUIT GAME', language: 'Language: English. Switch to Turkish', post: { GK: 'GK', LB: 'LB', CB: 'CB', RB: 'RB', LWB: 'LWB', RWB: 'RWB', DM: 'DM', CM: 'CM', LM: 'LM', RM: 'RM', LW: 'LW', RW: 'RW', ST: 'ST' },
  },
};

/** what the loading screen says: world.ts and app.ts report it in Turkish */
const LOADING = {
  'Hazırlanıyor': 'Getting ready', 'Formalar ütüleniyor': 'Ironing the shirts', 'Çim biçiliyor': 'Mowing the pitch', 'Tribünler kuruluyor': 'Building the stands', 'Taraftarlar geliyor': 'The fans are arriving', 'Projektörler yanıyor': 'Switching on the floodlights', 'Tribünler ısınıyor': 'Warming up the crowd', 'Hazır': 'Ready',
  'Bu oyun WebGL 2 gerektiriyor. Tarayıcında donanım hızlandırmayı aç ve sayfayı yenile.': 'This game needs WebGL 2. Turn on hardware acceleration in your browser and reload the page.',
};
/** a report that has its English above; the compiler knows no other */
export type Loading = keyof typeof LOADING | `Yüklenemedi: ${string}`;
export const loading = (text: string, l: Lang) => (l === 'en' ? (LOADING as Readonly<Record<string, string>>)[text] ?? text.replace(/^Yüklenemedi:/, 'Could not load:') : text);
