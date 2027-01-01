// everything the goal videos say, in Turkish and English. A pair is a headline and what stands behind it
import type { Lang } from '../core/lang.ts';

const TR = {
  rec: 'GOL KAYDI', button: 'SON GOLÜ İNDİR', file: (match: string, score: string, min: number) => `noname-soccer_gol_${match}_${score}_${min}dk.webm`,
  on: ['GOL VİDEOSU AÇIK', 'Golden sonra duraklat, istersen indir'], late: ['GOL VİDEOSU AÇIK', 'Bu golün öncesi kayıtta yok, sonraki gol kaydedilecek'], off: ['GOL VİDEOSU KAPALI', ''],
  ready: ['GOL VİDEOSU HAZIR', 'Duraklatınca ya da maç sonunda indirebilirsin'], short: (n: number) => ['GOL VİDEOSU HAZIR', `Kayıt geç açıldı, golün öncesinden ${n} sn var`],
  missed: ['BU GOLÜN VİDEOSU YOK', 'Kayıt gol anında hazır değildi'], none: ['GOL VİDEOSU AÇILAMADI', 'Bu tarayıcı desteklemiyor'], broke: ['GOL KAYDI DURDU', 'Tarayıcı videoyu kodlayamadı. F7 yeniden dener'],
  saved: ['İNDİRME BAŞLATILDI', 'Tarayıcı sorarsa izin ver'], unsaved: ['VİDEO HAZIRLANAMADI', 'Yeniden dene'],
  // ---- one line in the pause panel
  line: { off: 'Gol videosu kapalı · F7 açar', wait: 'Gol videosu açık, sonraki gol kaydedilecek · F7 kapatır', making: 'Son golün videosu maça dönünce tamamlanacak', missed: 'Son golün videosu yok, sonraki gol kaydedilecek · F7 kapatır', ready: (match: string, min: number, secs: number, mb: string) => `Son gol: ${match}, ${min}. dakika · ${secs} sn, ${mb} MB` },
};
export type Text = typeof TR;
const EN: Text = {
  rec: 'GOAL REC', button: 'DOWNLOAD LAST GOAL', file: (match, score, min) => `noname-soccer_goal_${match}_${score}_${min}min.webm`,
  on: ['GOAL VIDEO ON', 'Pause after a goal to download it'], late: ['GOAL VIDEO ON', 'The build-up of this goal was not recorded, the next goal will be'], off: ['GOAL VIDEO OFF', ''],
  ready: ['GOAL VIDEO READY', 'Download it from the pause or full-time screen'], short: (n) => ['GOAL VIDEO READY', `Recording started late, ${n} s before the goal`],
  missed: ['NO VIDEO OF THIS GOAL', 'The recorder was not ready when it was scored'], none: ['GOAL VIDEO UNAVAILABLE', 'This browser does not support it'], broke: ['GOAL RECORDING STOPPED', 'The browser could not encode the video. F7 tries again'],
  saved: ['DOWNLOAD STARTED', 'Allow it if the browser asks'], unsaved: ['VIDEO NOT READY', 'Try again'],
  line: { off: 'Goal video off · F7 turns it on', wait: 'Goal video on, the next goal will be recorded · F7 turns it off', making: 'The video of the last goal will be finished when the match goes on', missed: 'No video of the last goal, the next one will be recorded · F7 turns it off', ready: (match, min, secs, mb) => `Last goal: ${match}, minute ${min} · ${secs} s, ${mb} MB` },
};
export const texts = (l: Lang): Text => (l === 'en' ? EN : TR);
