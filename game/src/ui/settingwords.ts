// everything the settings screen says, in Turkish and English
import type { Lang } from '../core/lang.ts';

const TR = {
  title: 'AYARLAR', tabs: 'Konular', tab: { sound: 'SES', picture: 'GÖRÜNTÜ', show: 'SUNUM', play: 'OYNANIŞ' },
  about: { sound: 'Maçta ve menüde duyduğun her şey.', picture: 'Sahayı nasıl gördüğün ve menünün dili.', show: 'Futbolun etrafındaki yayın.', play: 'Maçı elinde hisset.' },
  on: 'Açık', off: 'Kapalı', percent: (n: number) => `%${n}`, done: 'TAMAM',
  reset: 'VARSAYILANA DÖN', ask: 'Bütün bu ayarlar ilk haline dönsün mü?', scope: 'Ses, spiker, görüntü, sunum ve oynanış ayarları sıfırlanır. Menü dili, tuşlar, kupa, rekorlar, kulüpler ve maç ayarları değişmez.', yes: 'SIFIRLA', no: 'VAZGEÇ', fresh: 'Ayarlar ilk haline döndü.',
  lost: 'Tarayıcı kaydetmeye izin vermiyor. Seçimlerin sayfa kapanana kadar geçerli.',
  line: {
    sound: { name: 'Ses', note: 'Oyunun bütün sesleri.' }, crowd: { name: 'Tribün', note: 'Uğultu, tezahürat ve gol sevinci.' }, sfx: { name: 'Maç sesleri', note: 'Top, düdük, temas ve düğmeler.' },
    commentator: { name: 'Spiker', note: 'Menü dilinden bağımsız, hemen değişir.', of: { tr: 'Türkçe', en: 'İngilizce', off: 'Kapalı' } }, voice: { name: 'Spiker sesi', note: 'Anlatımın gürlüğü.' },
    music: { name: 'Menü müziği', note: 'Yalnız menüde çalar, maçta müzik yoktur.' }, menu: { name: 'Müzik sesi', note: 'Menü müziğinin gürlüğü.' },
    camera: { name: 'Kamera', note: 'Oyuna ne kadar yakından baktığın. Panorama iki taç çizgisini de gösterir.', of: ['Yakın', 'Orta', 'Geniş', 'Panorama'] },
    quality: { name: 'Görüntü kalitesi', note: 'Oyun takılıyorsa bir kademe düşür.', of: { low: 'Düşük', medium: 'Orta', high: 'Yüksek' }, later: 'Kaydedildi. Bu maç bölünmez, ana menüde uygulayabilirsin.' },
    apply: { name: 'Yeni kaliteye geç', note: 'Saha yeniden kurulur, sayfa bir kez yenilenir.', go: 'UYGULA' },
    language: { name: 'Menü dili', note: 'Spikerin dilini değiştirmez.', of: { tr: 'Türkçe', en: 'English' }, locked: 'Maç sürerken değişmez, ana menüde değiştirebilirsin.' },
    intro: { name: 'Sahaya çıkış', note: 'Takımlar ilk düdükten önce sahaya yürür.' }, replay: { name: 'Gol tekrarı', note: 'Gol, sevincin ardından ağır çekimde yeniden gösterilir.' }, cinema: { name: 'Sinematikler', note: 'Yakın çekimler, faul ve kart sahneleri, maç sonu selamı.' },
    video: { name: 'Gol videosu', note: 'Son golü kaydeder, duraklatınca indirebilirsin.', none: 'Bu tarayıcı gol videosu kaydedemiyor.', unsafe: 'Yalnız güvenli bağlantıda (https) kaydedilebilir.' },
    rumble: { name: 'Titreşim', note: 'Şutta, omuzda, direkte ve golde kumanda titrer.', none: 'Kumanda bağlanınca hissedersin.' },
    auto: { name: 'Oyuncu değişimi', note: 'Otomatik: topa yakın oyuncuya oyun geçirir.', on: 'Otomatik', off: 'Elle' }, pass: { name: 'Pas hedefi', note: 'Pasın kime gideceğini gösterir.' }, change: { name: 'Sıradaki oyuncu', note: 'Değiştirince kime geçeceğini gösterir.' },
    land: { name: 'Topun ineceği yer', note: 'Havadaki topun nereye düşeceğini gösterir.' }, hints: { name: 'Tuş ipuçları', note: 'O anda işe yarayan tuşlar ekranın altında.' },
  },
  help: { change: 'Değiştir', press: 'Seç', walk: 'Gezin', back: 'Geri' },
};
export type SettingWords = typeof TR; export type Line = keyof SettingWords['line'];
const EN: SettingWords = {
  title: 'SETTINGS', tabs: 'Topics', tab: { sound: 'SOUND', picture: 'PICTURE', show: 'BROADCAST', play: 'GAMEPLAY' },
  about: { sound: 'Everything you hear, in the match and in the menu.', picture: 'How you see the pitch, and the language of the menu.', show: 'The show around the football.', play: 'Feel the match in your hands.' },
  on: 'On', off: 'Off', percent: (n) => `${n}%`, done: 'DONE',
  reset: 'RESTORE DEFAULTS', ask: 'Put all of these settings back to their defaults?', scope: 'Resets sound, commentator, picture, broadcast and gameplay. Menu language, controls, cup, records, clubs and match settings stay as they are.', yes: 'RESET', no: 'CANCEL', fresh: 'Everything here is back to its default.',
  lost: 'The browser does not allow saving. Your choices last until the page is closed.',
  line: {
    sound: { name: 'Sound', note: 'Every sound in the game.' }, crowd: { name: 'Crowd', note: 'Murmur, chants and the roar after a goal.' }, sfx: { name: 'Match sounds', note: 'Ball, whistle, tackles and buttons.' },
    commentator: { name: 'Commentator', note: 'Independent of the menu language, changes at once.', of: { tr: 'Turkish', en: 'English', off: 'Off' } }, voice: { name: 'Commentator volume', note: 'How loud he talks.' },
    music: { name: 'Menu music', note: 'Plays in the menu only, never during a match.' }, menu: { name: 'Music volume', note: 'How loud the menu music is.' },
    camera: { name: 'Camera', note: 'How closely you follow the match. Panoramic shows both touchlines.', of: ['Close', 'Medium', 'Wide', 'Panoramic'] },
    quality: { name: 'Picture quality', note: 'If the game stutters, go down a step.', of: { low: 'Low', medium: 'Medium', high: 'High' }, later: 'Saved. This match is not interrupted, apply it from the main menu.' },
    apply: { name: 'Switch to the new quality', note: 'The stadium is built again, the page reloads once.', go: 'APPLY' },
    language: { name: 'Menu language', note: 'Does not change the commentator.', of: { tr: 'Türkçe', en: 'English' }, locked: 'Fixed during a match, change it in the main menu.' },
    intro: { name: 'Walk-out', note: 'The teams walk out before the first whistle.' }, replay: { name: 'Goal replay', note: 'Goals are shown again in slow motion after the celebration.' }, cinema: { name: 'Cinematics', note: 'Close-ups, foul and card scenes, the salute after the match.' },
    video: { name: 'Goal video', note: 'Records the last goal, pause to download it.', none: 'This browser cannot record goal videos.', unsafe: 'Needs a secure connection (https) to record.' },
    rumble: { name: 'Rumble', note: 'The gamepad shakes with shots, shoulders, the post and goals.', none: 'You will feel it once a gamepad is connected.' },
    auto: { name: 'Player switching', note: 'Automatic: the game moves you to a man near the ball.', on: 'Automatic', off: 'Manual' }, pass: { name: 'Pass target', note: 'Shows who your pass will go to.' }, change: { name: 'Next player', note: 'Shows who you will switch to.' },
    land: { name: 'Where the ball lands', note: 'Shows where a high ball will come down.' }, hints: { name: 'Key hints', note: 'The keys that matter right now, at the bottom of the screen.' },
  },
  help: { change: 'Change', press: 'Choose', walk: 'Move', back: 'Back' },
};
export const SETTING_WORDS: Readonly<Record<Lang, SettingWords>> = { tr: TR, en: EN };
