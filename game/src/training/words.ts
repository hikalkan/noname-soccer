// Every word of the training, in both languages. Capitals are written as capitals: a machine does not know that the big i of a Turkish word keeps its dot.
// How a goal is reached (`how`) names no key. {pass}, {shoot} and so on stand for whatever key the player has for it right now, {stick} for the arrows or the stick, {side} for its two ways to the side: training.ts puts the caps there.
// A trick and another man may have a key each: with the ball it is {trick}, without it {switch}.
import type { Act } from '../core/input.ts';
import type { Lang } from '../core/lang.ts';
import type { DrillKey, GoalOf } from './progress.ts';
import type { End } from './session.ts';

/** what may stand in brackets */
export type Token = Exclude<Act, 'u' | 'd' | 'l' | 'r' | 'change'> | 'stick' | 'side';
export interface TrainingWords {
  title: string; sub: string; door: string; /** beside the exercise that is on */ on: string; back: string; help: Record<'walk' | 'pick' | 'back', string>;
  reset: string; ask: string; scope: string; yes: string; no: string; /** goals of an exercise */ count: (done: number, all: number) => string;
  again: string; other: string; choose: string; menu: string; paused: string;
  drill: Record<DrillKey, { name: string; about: string }>; goal: { [D in DrillKey]: Record<GoalOf<D>, { name: string; how: string }> };
  /** the door to the marked moments, and what is said while one of them is played (retake.ts). att, def = the keys with and without the ball, in brackets like `how` */
  saved: string; retake: Record<'title' | 'you' | 'foe' | 'way' | 'right' | 'left' | 'ready' | 'start' | 'go' | 'again' | 'back' | 'paused' | 'att' | 'def' | 'note', string>;
  /** every goal of an exercise has been reached */ full: string; reached: string; end: Record<End, string>; /** the ball has been won without him */ team: string;
}

const TR: TrainingWords = {
  title: 'ANTRENMAN', sub: 'Süre yok, skor yok. Bir egzersiz seç, aynı pozisyonu istediğin kadar dene.', door: 'ANTRENMAN', on: 'Şu an', back: 'GERİ', help: { walk: 'Gezin', pick: 'Başla', back: 'Geri' },
  reset: 'İlerlemeyi sıfırla', ask: 'Antrenman ilerlemen silinsin mi?', scope: 'Yalnız buradaki hedefler sıfırlanır. Kupa, rekor ve ayarlar kalır.', yes: 'SIFIRLA', no: 'VAZGEÇ', count: (done, all) => `${done}/${all} hedef`,
  again: 'Aynı konum', other: 'Başka konum', choose: 'EGZERSİZLER', menu: 'Menü', paused: 'ANTRENMAN DURDU',
  drill: {
    free: { name: 'SERBEST OYUN', about: 'Bütün takımın kaleciye karşı: pas, ver-kaç, ara pası, şut.' }, freekick: { name: 'FRİKİK', about: 'Barajın üstünden falso ya da açık köşeye sert vuruş.' }, corner: { name: 'KORNER', about: 'Ön direk, arka direk ya da kısa korner.' },
    penalty: { name: 'PENALTI', about: 'Köşeni seç, barı yeşilde bırak.' }, defend: { name: 'SAVUNMA', about: 'Pres yap, araya gir, topu geri kazan.' }, duel: { name: 'BİRE BİR', about: 'Bir rakip, bir kaleci: çalımla geç ve bitir.' },
  },
  goal: {
    free: {
      pass: { name: 'Pas', how: '{stick} ile bir arkadaşını göster, {pass} ile pasını ver.' }, wall: { name: 'Ver-kaç', how: '{pass} ile pas ver. Pası veren öne koşar: {stick} ile onu göster ve bekletmeden yine {pass}.' },
      through: { name: 'Ara pası', how: '{stick} ile öndeki arkadaşını göster, {through} ile topu önündeki boşluğa bırak.' }, goal: { name: 'Gol', how: 'Kaleye yaklaş, {stick} ile köşeyi göster. {shoot} basılı tut, bar yeşildeyken bırak.' },
    },
    freekick: {
      bend: { name: 'Falsolu isabet', how: '{side} ile köşeyi seç. {shoot} basılı tut, barın yarısında bırak: top barajın üstünden kıvrılır.' }, drive: { name: 'Sert isabet', how: '{side} ile barajın kapatmadığı köşeyi seç. {shoot} basılı tut, yeşilin sonunda bırak.' },
      goal: { name: 'Doğrudan gol', how: 'Barajın üstünden falso ya da açık köşeye sert: {side} köşeyi, {shoot} gücü seçer.' },
    },
    corner: {
      near: { name: 'Ön direk', how: '{lob} kısa bas. Top inerken {shoot} ile adamını topa çıkar.' }, far: { name: 'Arka direk', how: '{lob} basılı tut, bar dolunca bırak. Top inerken {shoot} ile adamını topa çıkar.' },
      short: { name: 'Kısa korner', how: 'Yön vermeden {pass}: top yanına gelen arkadaşına gider.' }, goal: { name: 'Kornerden gol', how: 'Ortayı {lob} ile yap. Top adamına inerken {shoot} ile kaleye vur.' },
    },
    penalty: {
      green: { name: 'Yeşilde vuruş', how: '{shoot} basılı tut, bar yeşildeyken bırak.' }, left: { name: 'Sol köşeye gol', how: '{side} ile nişanı sol köşeye götür, sonra {shoot}.' }, right: { name: 'Sağ köşeye gol', how: '{side} ile nişanı sağ köşeye götür, sonra {shoot}.' },
    },
    defend: {
      press: { name: 'Pres', how: '{tackle} basılı tut: adamın top taşıyana koşar ve dibinden ayrılmaz.' }, tackle: { name: 'Müdahale', how: 'Top taşıyanın yanına gir, top yakınındayken {tackle} kısa bas.' },
      slide: { name: 'Kayarak müdahale', how: 'Topa doğru koş, iki adım kala {slide} ile kay. Topa değil adama gidersen faul olur.' }, win: { name: 'Topu kazan', how: 'Topu kap ve ayağında tut. {switch} topa daha yakın arkadaşına geçirir.' },
    },
    duel: {
      feint: { name: 'Vücut çalımı', how: 'Rakip sana gelirken ya da hamle yaparken {stick} ile ona doğru, {trick}. Geri çekilen adam kanmaz.' }, step: { name: 'Yana çalım', how: 'Rakibin önündeyken {stick} yana, {trick}.' },
      sham: { name: 'Sahte şut', how: 'Rakip önünü kapatınca {shoot}, hemen ardından {trick}. Şutu kesmeye atlarsa geçersin.' }, goal: { name: 'Çalım ve gol', how: 'Önce rakibini çalımla geç, sonra {shoot} ile bitir.' },
    },
  },
  saved: 'KAYITLAR', retake: {
    title: 'KAYITTAN OYNA', you: 'Sen', foe: 'Rakip', way: 'Hücum yönü', right: 'sağa →', left: '← sola', ready: 'HAZIR', start: 'Başla', go: 'OYNA!', again: 'Baştan', back: 'Kayda dön', paused: 'DENEME DURDU',
    att: '{pass} pas, {through} ara pası, {shoot} şut, {lob} orta, {trick} çalım', def: '{tackle} bas, {slide} kay, {switch} oyuncu değiştir', note: 'Yaklaşık canlandırma. Maç ve kayıt değişmez.',
  },
  full: 'Bütün hedefler tamam. Dilediğin kadar devam et ya da başka egzersiz seç.', reached: 'Hedef tamam',
  end: { goal: 'GOL!', conceded: 'GOL YEDİN', saved: 'KALECİDE', out: 'DIŞARIDA', foul: 'FAUL', offside: 'OFSAYT', lost: 'TOP RAKİPTE', won: 'TOP SENDE', time: 'YENİDEN' }, team: 'TOPU TAKIMIN KAZANDI',
};
const EN: TrainingWords = {
  title: 'TRAINING', sub: 'No clock, no score. Pick an exercise and try the same position as often as you like.', door: 'TRAINING', on: 'Now', back: 'BACK', help: { walk: 'Move', pick: 'Start', back: 'Back' },
  reset: 'Reset progress', ask: 'Delete your training progress?', scope: 'Only the goals on this screen start over. Cup, record and settings stay.', yes: 'RESET', no: 'CANCEL', count: (done, all) => `${done}/${all} goals`,
  again: 'Same spot', other: 'Other spot', choose: 'EXERCISES', menu: 'Menu', paused: 'TRAINING PAUSED',
  drill: {
    free: { name: 'FREE PLAY', about: 'Your whole team against the keeper: passes, one-twos, through balls, shots.' }, freekick: { name: 'FREE KICK', about: 'Bend it over the wall or drive it into the open corner.' }, corner: { name: 'CORNER', about: 'Near post, far post or a short corner.' },
    penalty: { name: 'PENALTY', about: 'Choose your corner, let go in the green.' }, defend: { name: 'DEFENDING', about: 'Press, get a foot in, win the ball back.' }, duel: { name: 'ONE ON ONE', about: 'One defender, one keeper: beat your man and finish.' },
  },
  goal: {
    free: {
      pass: { name: 'Pass', how: 'Point at a team-mate with {stick}, play it with {pass}.' }, wall: { name: 'One-two', how: 'Pass with {pass}. Whoever has passed runs on: point at them with {stick} and play {pass} again right away.' },
      through: { name: 'Through ball', how: 'Point at a team-mate up front with {stick}, {through} plays it into the space ahead.' }, goal: { name: 'Goal', how: 'Get close, choose a corner with {stick}. Hold {shoot} and let go in the green.' },
    },
    freekick: {
      bend: { name: 'Bent on target', how: 'Choose a corner with {side}. Hold {shoot}, let go at half the bar: it bends over the wall.' }, drive: { name: 'Driven on target', how: 'Choose the corner the wall leaves open with {side}. Hold {shoot}, let go at the end of the green.' },
      goal: { name: 'Direct goal', how: 'Bend it over the wall or drive it into the open corner: {side} is the corner, {shoot} the power.' },
    },
    corner: {
      near: { name: 'Near post', how: 'Tap {lob}. As the ball drops, {shoot} sends your man up for it.' }, far: { name: 'Far post', how: 'Hold {lob} until the bar is full. As the ball drops, {shoot} sends your man up for it.' },
      short: { name: 'Short corner', how: '{pass} without a direction: it goes to the team-mate who has come short.' }, goal: { name: 'Goal from a corner', how: 'Cross with {lob}. As the ball drops to your man, strike with {shoot}.' },
    },
    penalty: {
      green: { name: 'Strike in the green', how: 'Hold {shoot}, let go in the green.' }, left: { name: 'Goal, left corner', how: 'Move your aim to the left corner with {side}, then {shoot}.' }, right: { name: 'Goal, right corner', how: 'Move your aim to the right corner with {side}, then {shoot}.' },
    },
    defend: {
      press: { name: 'Press', how: 'Hold {tackle}: your man runs at the ball carrier and stays on them.' }, tackle: { name: 'Tackle', how: 'Get beside the carrier and tap {tackle} while the ball is close.' },
      slide: { name: 'Slide tackle', how: 'Run at the ball and slide with {slide} two steps away. Take the man instead and it is a foul.' }, win: { name: 'Win the ball', how: 'Take the ball and keep it. {switch} gives you a team-mate who is closer.' },
    },
    duel: {
      feint: { name: 'Body feint', how: 'As the defender comes at you or lunges, {stick} towards them and {trick}. Whoever backs off does not fall for it.' }, step: { name: 'Step-over', how: 'With the defender in front of you, {stick} to the side and {trick}.' },
      sham: { name: 'Fake shot', how: 'When the defender blocks your way, {shoot} and right after it {trick}. If they dive in, you are past.' }, goal: { name: 'Beat and score', how: 'Beat your defender with a trick first, then finish with {shoot}.' },
    },
  },
  saved: 'SAVED MOMENTS', retake: {
    title: 'PLAY FROM HERE', you: 'You', foe: 'Opponent', way: 'Attacking', right: 'right →', left: '← left', ready: 'READY', start: 'Start', go: 'PLAY!', again: 'From the start', back: 'Back to recording', paused: 'ATTEMPT PAUSED',
    att: '{pass} pass, {through} through ball, {shoot} shoot, {lob} cross, {trick} trick', def: '{tackle} press, {slide} slide, {switch} switch player', note: 'An approximation. Match and recording stay as they are.',
  },
  full: 'Every goal is done. Carry on as long as you like or pick another exercise.', reached: 'Goal complete',
  end: { goal: 'GOAL!', conceded: 'GOAL AGAINST', saved: 'KEEPER HAS IT', out: 'OUT OF PLAY', foul: 'FOUL', offside: 'OFFSIDE', lost: 'BALL LOST', won: 'YOUR BALL', time: 'AGAIN' }, team: 'YOUR TEAM WON IT',
};
export const TRAINING_WORDS: Readonly<Record<Lang, TrainingWords>> = { tr: TR, en: EN };
