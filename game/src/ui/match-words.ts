// Every word of a match, in both languages: the scoreboard and the key strip (hud.ts), the calls over the pitch, the ribbons of the referee, the boards of the stadium and all panels (app.ts). The words of the title screen are in words.ts, the replay desk, the analysis and the goal videos bring their own.
// TR is the measure: EN has to have the same entries, the compiler sees to it. Capitals are written as capitals, a machine does not know that the big i of a Turkish word keeps its dot. Clubs, players, the name of the game and what supporters write on their banners are the same in every language.
import { lang, type Lang } from '../core/lang.ts';
import type { Kind } from '../game/reel.ts';
import type { KickKind, PenWhy, SetKind, Trick, Why } from '../game/types.ts';

const TR = {
  // ---- scoreboard, gauges, the edge of the picture
  period: ['1. YARI', '2. YARI', 'UZATMA 1', 'UZATMA 2', 'PENALTILAR'], plus: (min: number) => `+${min} DK`, /** under the clock, while the last attack of a close match is played */ lastBall: 'SON TOP', count: 'SÜRE', storm: 'FIRTINA', replay: 'TEKRAR', skip: 'Geçmek için bir tuşa bas', back: 'Maça dön',
  // ---- the key strip. In front of every word stands the cap of its key
  strip: {
    stick: 'Çubuk', hold: (key: string) => `${key} uzun`,
    att: { pass: 'Pas', through: 'Ara pası', shoot: 'Şut', lob: 'Orta', change: 'Çalım', sprint: 'Depar' }, def: { tackle: 'Bas, omuz at', slide: 'Kay', change: 'Oyuncu değiştir', sprint: 'Depar' }, /** above the strip, when there is somebody to leave a pass to */ dummy: 'Pas gelirken arkaya bırak',
    /** the taker of a penalty */ aim: 'Nişan, son adıma kadar', power: 'Basılı tut, yeşilde bırak', looked: 'Erken bakarsan kaleci okur', /** the man in goal */ dive: 'Vuruş anında köşeye atla', moved: 'Erken yatarsan rakip görür',
  },
  // ---- the table of a break and of the end
  stats: { shots: 'Şut', on: 'İsabetli şut', ball: 'Topla oynama', passes: 'Pas isabeti', saves: 'Kurtarış', fouls: 'Faul', offs: 'Ofsayt', corners: 'Korner' }, pens: 'Penaltılar', pct: (n: number) => `%${n}`, /** behind the name of a scorer */ mark: { own: '(K.K.)', pen: '(P)' }, /** the small cards beside the fouls, read out and under the mouse */ booked: { yellow: (n: number) => `${n} sarı kart`, red: (n: number) => `${n} kırmızı kart` },
  // ---- what can be changed in the middle of a match
  camera: 'KAMERA', cams: ['Yakın', 'Orta', 'Geniş', 'Panorama'], level: 'ZORLUK', levels: ['KOLAY', 'ORTA', 'ZOR'], rumble: 'TİTREŞİM', on: 'AÇIK', off: 'KAPALI',
  // ---- the pause, and somebody's gamepad that has gone
  paused: 'DURAKLATILDI', resume: 'DEVAM', restart: 'YENİDEN BAŞLA', menu: 'ANA MENÜ', retry: 'TEKRAR DENE',
  pad: {
    gone: 'KUMANDA KOPTU', whose: (who: string) => `${who} KUMANDASI KOPTU`, keyboard: (who: string) => `${who} KLAVYEYLE DEVAM`, strange: 'Tuş düzeni tanınmayan kumanda', plug: 'Kumandayı bağla, bir tuşuna bas',
    help: 'Kumandayı yeniden bağla ya da boştaki bir kumandanın bir tuşuna bas. Maç bekliyor.', other: 'Takılı kumandanın tuş düzeni tanınmıyor, başka birini dene.', alone: 'Kumandanın bağlantısı koptu. Yeniden bağla ya da klavyeyle devam et.', both: 'Bir kumandanın bağlantısı koptu, oyuncusu klavyeyle devam edebilir.', /** it is there again, and the match still waits */ back: 'Kumanda bağlandı. Hazır olunca devam et.',
  },
  // ---- calls over the pitch
  chip: 'AŞIRTMA!', overhead: 'RÖVEŞATA!', wind: 'FIRTINA!', trick: { spin: 'RULET!', step: 'ÇALIM!', flick: 'GÖKKUŞAĞI!', drag: 'GERİ ÇEKTİ!', feint: 'VÜCUT ÇALIMI!', push: 'YANINDAN GEÇTİ!', nutmeg: 'BACAK ARASI!', sham: 'SAHTE ŞUT!' } satisfies Record<Trick, string>, clean: 'TEMİZ VURUŞ!', timed: 'TAM ZAMANINDA!', perfect: 'TAM İSABET!',
  ready: 'FIRTINA HAZIR!', danger: 'DİKKAT!', theirs: 'Rakibin fırtınası hazır', passes: (n: number) => `${n} PAS!`, block: 'SİPER!', post: 'DİREK!', oneOnOne: 'KARŞI KARŞIYA!', leap: 'ÜSTÜNDEN!', foul: 'FAUL!', playOn: 'DEVAM!',
  saved: 'KURTARDI!', great: 'İNANILMAZ!', caught: 'KALECİDE', kept: 'ÇIKARDI!', close: 'AZ FARKLA!', missed: 'KAÇTI!', over: 'Üstten', wide: 'Yandan',
  // ---- the referee
  advantage: 'AVANTAJ', red: 'KIRMIZI KART', yellow: 'SARI KART', second: 'ikinci sarı', offside: 'OFSAYT', added: 'UZATMA', atLeast: (min: number) => `En az ${min} dakika`, noGoal: 'GOL SAYILMADI', notDirect: 'Doğrudan gol olmaz',
  set: { kickoff: '', throwin: 'TAÇ', corner: 'KORNER', goalkick: 'KALE VURUŞU', freekick: 'SERBEST VURUŞ', penalty: 'PENALTI!', drop: 'HAKEM ATIŞI' } satisfies Record<SetKind, string>, indirect: (kind: string) => `ENDİREKT ${kind}`,
  why: { '': '', foul: 'Faul', offside: 'Ofsayt', backpass: 'Kaleciye geri pas', second: 'Topa ikinci dokunuş', handball: 'Elle oynama', danger: 'Tehlikeli hareket', delay: 'Süre aşıldı', eight: 'Kaleci 8 saniyeyi aştı', ref: 'Top hakeme çarptı' } satisfies Record<Why, string>,
  takes: (who: string) => `${who} kullanıyor`, keeps: (who: string) => `${who} kalede`, /** the last corner of all, and he has gone up for it (lastcorner.ts) */ keeperUp: 'KALECİ DE GELDİ!',
  // ---- penalties. Of a pair the first is said to the taker, the second to the man in goal
  penalty: 'PENALTI', decider: 'KADER VURUŞU', sudden: 'ANİ ÖLÜM', suddenRule: 'Fark çıkan ilk turda biter', in: 'GOL!', offPost: 'Direkten döndü', tooHard: 'Üstten, fazla bastın', spotOn: 'Tam isabet',
  pen: { '': ['', ''], wrong: ['Ters köşe', 'Ters köşe'], short: ['Kaleci yetişemedi', 'Yetişemedin'], late: ['', 'Geç kaldın'], early: ['', 'Erken yattın, gördü'], stood: ['Kaleci yerinde bekledi', 'Yerinde bekledin'], timed: ['', 'Tam zamanında'], read: ['Bakışını okudu', ''], habit: ['Aynı köşeyi bekliyordu', ''] } satisfies Record<PenWhy, [string, string]>,
  // ---- goals: the word across the screen, and what is written behind the minute
  goal: 'GOOOL!', screamer: 'GOOOOL!', own: 'KENDİ KALESİNE', how: { bicycle: 'RÖVEŞATA', header: 'KAFA', volley: 'VOLE', chip: 'AŞIRTMA' } satisfies Partial<Record<KickKind, string>>, metres: (n: number) => `${n} METRE`, /** and it was the keeper who had gone up */ keeperGoal: 'KALECİDEN GOL!',
  // ---- the big screens and the boards along the pitch
  big: { goal: 'GOOOL!', draw: 'BERABERE', win: 'ZAFER!' }, go: (club: string) => `HAYDİ ${club}`, defend: (club: string) => `SAVUN ${club}`, won: (club: string) => `${club} KAZANDI`, lastMinute: 'SON DAKİKA', lastMinuteCall: 'SON DAKİKA!', nowOrNever: 'Şimdi ya da hiç',
  // ---- breaks: title, button, and the word on the curtain in front of what follows
  start: 'BAŞLIYORUZ', half: {
    second: ['DEVRE ARASI', '2. YARIYA BAŞLA', '2. YARI'], extra: ['BERABERE', 'UZATMALARA GEÇ', 'UZATMALAR'], extra2: ['UZATMA ARASI', 'SON 15 DAKİKA', 'UZATMA 2. YARI'], shootout: ['BERABERE', 'PENALTILARA GEÇ', 'PENALTILAR'],
  },
  // ---- the end
  full: 'MAÇ BİTTİ', result: { draw: 'BERABERE', who: (who: string) => `${who} KAZANDI!`, bothWin: 'KAZANDINIZ!', bothLose: 'KAYBETTİNİZ', cup: 'KUPA SENİN!', through: 'TUR ATLADIN!', win: 'KAZANDIN!', out: 'KUPA BİTTİ', lose: 'KAYBETTİN' },
  champion: 'ŞAMPİYON!', trophy: 'Noname Soccer Kupası', rematch: 'RÖVANŞ', newRival: 'YENİ RAKİP', newCup: 'YENİ KUPA', retryLeft: (left: number) => `TEKRAR DENE (${left} hak)`,
  points: (n: string) => `${n} PUAN`, newRecord: 'YENİ REKOR', record: 'Rekor', cupTotal: (n: string) => `Kupa toplamı ${n}`, /** what they were given for */ merit: { goal: 'Gol', beat: 'Çalım', perfect: 'Tam isabet', chain: 'Pas serisi', steal: 'Top kapma', save: 'Kurtarış', shootout: 'Seri penaltı', win: 'Galibiyet', clean: 'Gol yemeden' },
  /** its best moment, the button for a few of them, and what each of them was (reel.ts). A goal by something else than an ordinary shot has its word above */ reel: { play: 'MAÇIN HAREKETİ', all: 'ÖZET', kind: { goal: 'GOL', save: 'KURTARIŞ', line: 'ÇİZGİDEN ÇIKARDI', post: 'DİREK', miss: 'AZ FARKLA' } satisfies Record<Kind, string> },
};
export type MatchWords = typeof TR;
/** something that earns points */
export type Merit = keyof MatchWords['merit'];

const EN: MatchWords = {
  period: ['1ST HALF', '2ND HALF', 'EXTRA TIME 1', 'EXTRA TIME 2', 'PENALTIES'], plus: (min) => `+${min} MIN`, lastBall: 'LAST CHANCE', count: 'TIME', storm: 'STORM', replay: 'REPLAY', skip: 'Press any key to skip', back: 'Back to the match',
  strip: {
    stick: 'Stick', hold: (key) => `Hold ${key}`,
    att: { pass: 'Pass', through: 'Through ball', shoot: 'Shoot', lob: 'Cross', change: 'Trick', sprint: 'Sprint' }, def: { tackle: 'Press, shoulder', slide: 'Slide', change: 'Switch player', sprint: 'Sprint' }, dummy: 'Dummy as a pass arrives',
    aim: 'Aim until the last step', power: 'Hold, release in the green', looked: 'Look early and the keeper reads you', dive: 'Dive as the ball is struck', moved: 'Move early and the taker sees it',
  },
  stats: { shots: 'Shots', on: 'Shots on target', ball: 'Possession', passes: 'Pass accuracy', saves: 'Saves', fouls: 'Fouls', offs: 'Offsides', corners: 'Corners' }, pens: 'Penalties', pct: (n) => `${n}%`, mark: { own: '(OG)', pen: '(pen)' }, booked: { yellow: (n) => `${n} yellow ${n === 1 ? 'card' : 'cards'}`, red: (n) => `${n} red ${n === 1 ? 'card' : 'cards'}` },
  camera: 'CAMERA', cams: ['Close', 'Medium', 'Wide', 'Panoramic'], level: 'DIFFICULTY', levels: ['EASY', 'MEDIUM', 'HARD'], rumble: 'VIBRATION', on: 'ON', off: 'OFF',
  paused: 'PAUSED', resume: 'RESUME', restart: 'RESTART MATCH', menu: 'MAIN MENU', retry: 'TRY AGAIN',
  pad: {
    gone: 'GAMEPAD DISCONNECTED', whose: (who) => `${who} GAMEPAD DISCONNECTED`, keyboard: (who) => `${who} TAKES THE KEYBOARD`, strange: 'Gamepad with an unknown layout', plug: 'Connect a gamepad, press a button',
    help: 'Reconnect the gamepad, or press a button on one that is free. The match will wait.', other: 'The layout of this gamepad is unknown, try another one.', alone: 'Your gamepad has lost its connection. Reconnect it or carry on with the keyboard.', both: 'A gamepad has lost its connection. Its player can carry on with the keyboard.', back: 'Gamepad connected. Resume when you are ready.',
  },
  chip: 'CHIP!', overhead: 'OVERHEAD KICK!', wind: 'STORM!', trick: { spin: 'ROULETTE!', step: 'STEP-OVER!', flick: 'RAINBOW FLICK!', drag: 'DRAG-BACK!', feint: 'BODY FEINT!', push: 'PUSH AND RUN!', nutmeg: 'NUTMEG!', sham: 'FAKE SHOT!' }, clean: 'CLEAN STRIKE!', timed: 'PERFECT TIMING!', perfect: 'PERFECT STRIKE!',
  ready: 'STORM READY!', danger: 'LOOK OUT!', theirs: 'Their storm is ready', passes: (n) => `${n} PASSES!`, block: 'BLOCKED!', post: 'WOODWORK!', oneOnOne: 'ONE ON ONE!', leap: 'HURDLED IT!', foul: 'FOUL!', playOn: 'PLAY ON!',
  saved: 'SAVED!', great: 'UNBELIEVABLE!', caught: 'SAFE HANDS', kept: 'KEPT OUT!', close: 'SO CLOSE!', missed: 'MISSED!', over: 'Over the bar', wide: 'Wide',
  advantage: 'ADVANTAGE', red: 'RED CARD', yellow: 'YELLOW CARD', second: 'second yellow', offside: 'OFFSIDE', added: 'ADDED TIME', atLeast: (min) => `At least ${min} ${min === 1 ? 'minute' : 'minutes'}`, noGoal: 'NO GOAL', notDirect: 'Another player had to touch it first',
  set: { kickoff: '', throwin: 'THROW-IN', corner: 'CORNER', goalkick: 'GOAL KICK', freekick: 'FREE KICK', penalty: 'PENALTY!', drop: 'DROP BALL' }, indirect: (kind) => `INDIRECT ${kind}`,
  why: { '': '', foul: 'Foul', offside: 'Offside', backpass: 'Back-pass to the keeper', second: 'Double touch', handball: 'Handball', danger: 'Dangerous play', delay: 'Took too long', eight: 'Keeper held it over 8 seconds', ref: 'Ball hit the referee' },
  takes: (who) => `${who} to take it`, keeps: (who) => `${who} in goal`, keeperUp: 'KEEPER UP!',
  penalty: 'PENALTY', decider: 'DO OR DIE', sudden: 'SUDDEN DEATH', suddenRule: 'Lead after a round and you win', in: 'GOAL!', offPost: 'Off the woodwork', tooHard: 'Over, too much power', spotOn: 'Perfect strike',
  pen: { '': ['', ''], wrong: ['Keeper went the wrong way', 'Wrong way'], short: ['Out of the keeper’s reach', 'Out of your reach'], late: ['', 'Too late'], early: ['', 'You went early, the taker saw it'], stood: ['Keeper stayed put', 'You stayed put'], timed: ['', 'Perfect timing'], read: ['Keeper read your eyes', ''], habit: ['Keeper expected that corner', ''] },
  goal: 'GOOOAL!', screamer: 'GOOOOAL!', own: 'OWN GOAL', how: { bicycle: 'OVERHEAD KICK', header: 'HEADER', volley: 'VOLLEY', chip: 'CHIP' }, metres: (n) => `${n} METRES`, keeperGoal: 'KEEPER SCORES!',
  big: { goal: 'GOOOAL!', draw: 'DRAW', win: 'VICTORY!' }, go: (club) => `COME ON ${club}`, defend: (club) => `DEFEND ${club}`, won: (club) => `${club} WIN`, lastMinute: 'LAST MINUTE', lastMinuteCall: 'LAST MINUTE!', nowOrNever: 'Now or never',
  start: 'HERE WE GO', half: {
    second: ['HALF-TIME', 'START 2ND HALF', '2ND HALF'], extra: ['ALL SQUARE', 'PLAY EXTRA TIME', 'EXTRA TIME'], extra2: ['EXTRA-TIME BREAK', 'LAST 15 MINUTES', 'LAST 15 MINUTES'], shootout: ['ALL SQUARE', 'GO TO PENALTIES', 'PENALTIES'],
  },
  full: 'FULL TIME', result: { draw: 'DRAW', who: (who) => `${who} WINS!`, bothWin: 'YOU WIN!', bothLose: 'YOU LOSE', cup: 'THE CUP IS YOURS!', through: 'YOU’RE THROUGH!', win: 'YOU WIN!', out: 'OUT OF THE CUP', lose: 'YOU LOSE' },
  /** without the mark that Turkish has: with it the word is wider than a 4:3 window */ champion: 'CHAMPIONS', trophy: 'Noname Soccer Cup', rematch: 'REMATCH', newRival: 'NEW RIVAL', newCup: 'NEW CUP', retryLeft: (left) => `TRY AGAIN (${left} ${left === 1 ? 'chance' : 'chances'} left)`,
  points: (n) => `${n} POINTS`, newRecord: 'NEW RECORD', record: 'Record', cupTotal: (n) => `Cup total ${n}`, merit: { goal: 'Goals', beat: 'Tricks', perfect: 'Perfect strikes', chain: 'Passing moves', steal: 'Balls won', save: 'Saves', shootout: 'Shoot-out', win: 'Win', clean: 'Clean sheet' },
  reel: { play: 'PLAY OF THE MATCH', all: 'HIGHLIGHTS', kind: { goal: 'GOAL', save: 'SAVE', line: 'OFF THE LINE', post: 'WOODWORK', miss: 'SO CLOSE' } },
};
const MATCH: Readonly<Record<Lang, MatchWords>> = { tr: TR, en: EN };
/** The words in the language of the screen. Asked when something is about to be written, so what comes next is always in the language that is chosen by then. Whoever writes in every frame keeps them until onLang() calls (hud.ts) */
export const words = (l: Lang = lang()): MatchWords => MATCH[l];
