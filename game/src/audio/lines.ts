// what the two commentators can say. The names are those of the old game's script, the sentences themselves are in public/assets/voice*.json (art/pack_commentary.py, and art/extend_commentary.py for what has come since)
/** lines anybody may use */
export const LINES = [
  'kickoff', 'second_half', 'half_time', 'near_half_time', 'final_minutes', 'added_time', 'full_time', 'extra_time', 'extra_time_half', 'shootout', 'quarter_final', 'semi_final', 'the_final', 'champions', 'you_win', 'you_lose', 'p1_wins', 'p2_wins', 'draw', 'level', 'goalless',
  'goal', 'goal_long', 'what_a_goal', 'goal_header', 'goal_free_kick', 'goal_finish', 'equaliser', 'go_ahead', 'late_goal', 'extends_lead', 'pull_back',
  'chance', 'one_on_one', 'counter', 'through', 'cross_in', 'corner_in', 'cutback', 'in_box', 'scramble', 'keeper_out', 'skill_beat', 'what_a_turn', 'passing', 'intercept', 'tackle', 'slide', 'tackle_big', 'great_tackle', 'clearance',
  'shoots', 'from_range', 'header_shot', 'volley_shot', 'diving_header_shot', 'save', 'save_big', 'tip_save', 'catch_save', 'claimed', 'punched', 'blocked', 'post', 'bar', 'near_miss', 'wide', 'wide_big', 'wide_far', 'over', 'over_big', 'over_far', 'miss_big',
  'penalty', 'penalty_up', 'pen_scored', 'pen_missed', 'pen_saved', 'free_kick', 'free_kick_danger', 'wall', 'corner', 'offside', 'foul_hard', 'yellow_card', 'red_card',
  /** a pass, a run and the ball back; the second save of one keeper in the same attack; another shot of theirs against the frame in this match */ 'give_go', 'double_save', 'wood_again',
] as const;
/** lines that call a side by the colour of its shirts: only spoken once somebody has said which colours are playing (Sound.colours) */
export const TEAM_LINES = ['team_attack', 'team_goal', 'team_lead', 'team_win', 'team_champions'] as const;
export const COLOURS = ['red', 'blue', 'white', 'black', 'green', 'yellow', 'orange', 'purple'] as const;
export type Colour = (typeof COLOURS)[number]; export type TeamLine = (typeof TEAM_LINES)[number]; export type Kind = (typeof LINES)[number] | TeamLine;
export const isTeamLine = (k: Kind): k is TeamLine => (TEAM_LINES as readonly string[]).includes(k);

/** sentences that claim more than the rest of their line, by what has to be true for them. Everything else fits whenever its line does */
export const CLAIMS = {
  // ---- goals
  /** the scorer meant it: no own goal */ scorer: ['He scores!', 'They’ve done it!'], /** struck, not headed */ struck: ['What a strike!', 'O nasıl bir vuruş!'], /** no hand and no post on its way in */ clean: ['Kalecinin yapacağı bir şey yok!', 'The keeper had no chance!'], /** one to remember */ gem: ['Yılın golü adayı!', 'Goal of the season, surely!'],
  /** the last minute has been called */ last: ['Son dakika golü!', 'Tam da son dakikada!', 'Bitime ramak kala!', 'Ne son ama!', 'Right at the death!'], /** but there is still some of the ninety left */ left: ['Bitime dakikalar kala gol!'],
  /** the lead is down to one */ one: ['Farkı bire indirdiler!', 'Maç yeniden başladı!', 'Umut yeniden doğdu!', 'Geri dönüş mü başlıyor?', 'Game on!', 'Back in it!', "We've got a game!", 'Is the comeback on?'], /** three or more ahead */ three: ["Now it's a comfortable lead!"], /** exactly two ahead */ two: ['Rahat bir nefes aldılar!', 'Breathing space!'],
  /** over the heads of the wall, not round it or under their boots */ wall: ['Barajın üstünden ağlara!', 'Over the wall and in!'], /** with the inside of the boot, not driven */ bent: ['Curled in from the free kick!'], /** close to a post */ corner: ['Köşeye bıraktı!', 'Köşeye yerleştirdi!'], /** the keeper went the other way */ wrong: ['Kaleciyi ters köşeye yatırdı!', 'Sends the keeper the wrong way!'],
  /** nobody has called the goal yet: behind the call they would only say once more that it is in */ first: ['Gol!', 'Ağlara gönderdi!', 'Topu ağlara gönderdi!', 'Kafayı vurdu, gol!', 'Scored!', 'Into the net!'], /** he put everything into it */ driven: ['Buries it!', 'A thumping header!', 'Powered in with the head!'], /** or just as much as it took */ placed: ['Slots it home!', 'Tucks it away!', 'He nods it in!'],
  // ---- the score
  /** the match is not over yet */ on: ['Eşitlik sürüyor.'], /** the points of a league: this game has none, so nobody ever says it */ points: ['Puanlar paylaşıldı!'],
  /** somebody has won. Before a draw he only names the whistle, or he would say the same thing twice: "Ve maç bitti! Maç berabere bitti!" */ decided: ['Maç sona erdi!', 'Ve maç bitti!', 'Ve maç sona eriyor!', "And that's the end of the match!", "It's all over!", 'And that is that!'],
  // ---- attacks
  /** from their own half, and few are back: a counter, not just a fast attack */ broke: ['Kontra geliyor!', 'Kontra atak!', 'Bu kontra tehlikeli!', 'Kontra şansı!', 'On the counter!', 'Counter-attack!', "They're away!"], /** they have had the ball for a while */ kept: ['Sabırla oynuyorlar.', 'Topu iyi saklıyorlar.', 'Topu ayaklarında tutuyorlar.', 'Patient build-up.', 'Keeping the ball well.', 'Nice and patient.'],
  /** not one defender is back */ alone: ['Savunmada kimse kalmadı!'], /** two defenders at most are back */ thin: ['Savunma açık yakalandı!'], /** he has company */ many: ['Numbers going forward!'], /** between two defenders */ split: ['Savunmayı ikiye böldü!', 'Defansı delen pas!', 'Splits the defence!', 'Threaded through!', 'Slips it between them!'], /** in the air */ high: ['Topu ceza sahasına havalandırdı!', 'Lofted into the area!'],
  /** the sole of the boot */ drag: ['Topu geri çekti!', 'Drags it back!'], /** from the goal line */ byline: ['Çizgiden geri çevirdi!', 'Squared from the byline!'], /** to the penalty mark */ mark: ['Penaltı noktasına çevirdi!'],
  /** he has the ball now. That it is over belongs here as well: while it runs loose the next one may still shoot */ won: ['Harika bir top kapma!', 'Mükemmel kaptı!', 'Ne top kaptı ama!', 'Topu kaptı.', 'Topu geri kazandı.', 'Brilliantly won!', 'Well won.', 'Wins it back.', 'Snuffed out!', 'Gave him nothing!'], /** right in front of his own goal */ deep: ['Son anda müdahale!', 'Last-ditch tackle!', 'He had to get that right!'], /** both of it */ rescue: ['Son anda kesti!', 'İmdada yetişti!'],
  // ---- shots and what became of them
  /** with everything he has */ hard: ['Sert vurdu!', 'Patlattı!', 'Lets fly!', 'Hammers it!'], /** a volley and nothing else: an overhead kick is out of the air as well */ volley: ['Vole!', 'Voleyle vurdu!', 'Vole vuruşu!', 'Gelişine bir vole!', 'Volley!', 'On the volley!', 'Hits it on the full!'], /** no more than a hand's breadth or two */ inches: ['Direği yalayarak auta çıktı!', 'Üst direği sıyırdı!', 'Wide, by inches!', 'Inches away!', 'A whisker away!', 'Skims the top of the bar!', 'Just the wrong side of the post!'],
  /** within a metre */ near: ['Kıl payı!', 'Kıl payı auta gitti!', 'Kıl payı dışarıda!', 'Kıl payı auta! İnanılmaz!', 'Ah, kıl payı dışarıda!', 'Kıl payı! Gol olabilirdi!', 'Üstten az farkla auta!', 'Üstten az farkla! Ne fırsattı!', 'Ramak kalmıştı!', 'Just wide!', 'Just over!', 'Just too high!', 'Just wide! Unbelievable!', "Oh, it's just wide!", 'Agonisingly wide!', 'Oh, so close! Wide!', 'Just over! So close!', "Oh, it's just over!"],
  /** a long way off */ far: ['Çok dışarıda.', 'Kalenin çok üstünden.', 'Çok yüksek.', 'Well wide.', 'Nowhere near.', 'Well over.', 'Way over.'], /** and high up */ stands: ['Tribünlere gitti.', 'Into the stands.'],
  /** he flew for it */ dive: ['İnanılmaz bir uçuş!', 'Uçtu ve çeldi!', 'An incredible dive!', 'He flies and tips it away!'], /** with a hand, and it is loose again */ hand: ['Eliyle çıkardı!', 'He gets a hand to it!'], /** he did not hold it */ out: ['Kaleci son anda çıkardı!', 'Kept out at the last moment!'], /** no time to think */ reflex: ['Ne refleks ama!', 'Müthiş refleks!', 'Superb reflexes!', 'What a reaction save!'],
  /** behind for a corner */ behind: ['Kornere çeldi!', 'Tipped round for a corner!'], /** without having to dive or to jump */ easy: ['Rahat bir kurtarış.', 'Kaleci rahat aldı.', 'Kaleci rahat kontrol etti.', 'A comfortable save.', 'Comfortable for the keeper.', 'Easy for the goalkeeper.'], /** out of the air */ air: ['Kaleci havada kontrol etti.'],
  /** neither frame nor glove: it never was on target */ off: ['Auta gönderdi!', 'Off target!'], /** past the post, not over the bar */ wide: ["It's wide!"],
  // ---- fouls and free kicks
  /** he never got the ball */ late: ['Geç kaldı, faul!', 'Sert ve geç bir müdahale!', "He's caught him late!"], /** a foul, no offside and the like */ foul: ['Faul, serbest vuruş.', 'Hakem faul verdi.', 'Hakem düdüğünü çaldı, faul.', 'Foul, free kick.', 'The referee gives a foul.', "That's a foul."], /** from here they shoot */ range: ['Şut mesafesinde serbest vuruş!', "That's within shooting range!"], /** just outside the area */ edge: ['Kaleye çok yakın bir serbest vuruş!'],
} satisfies Record<string, string[]>;
export type Fact = keyof typeof CLAIMS;
/** the last minutes, while one goal can still change it all, and never when it has been decided */
export const PRESSING: readonly string[] = ['Zaman daralıyor!', 'Şimdi her saniye değerli!', 'Time is running out!', 'Every second counts now!'];
/** a save that keeps his side in a match that is nearly over */
export const HEROIC: readonly string[] = ['Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'Kaleci devleşti!', 'Kaleci geçit vermedi!', 'The keeper to the rescue!', 'Saved! Superb goalkeeping!', "The keeper won't be beaten!", 'Nothing gets past him!'];
/** he saves again, right behind another one: this tells what is going on, it is not one more cheer for a save */
export const AGAIN: readonly string[] = ['Kaleci geçit vermiyor!', 'Kaleci geçit vermedi!', 'Kaleci devleşti!', 'Devleşti!', 'Buradan yol yok!', 'Ne refleks ama!', 'Müthiş refleks!', "The keeper won't be beaten!", 'The keeper keeps it out!', 'Nothing gets past him!', 'No way past him!', 'Denied!', 'Superb reflexes!', 'What a reaction save!'];
/** the second save of the same attack: this says that it was the second one */
export const TWICE: readonly string[] = ['Kurtardı, yine kurtardı!', 'İkincisine de dur dedi!', 'Bunu da mı çıkardı!', 'Saved, and saved again!', 'And he stops that one too!', 'Not once, but twice!'];
/** another shot of theirs against the frame, however long ago the last one was. The shortest of them takes 1.6 s, the others more than two: they are for a ball nobody can put in meanwhile (News.ease), for any other there are the short words of the post and the bar */
export const WOODEN: readonly string[] = ['Bir kez daha direkten!', 'Direklerle başları dertte!', 'The woodwork, again!', 'Denied by the woodwork again!'];
/** he has given it, run and got it back */
export const ONE_TWO: readonly string[] = ['Nefis verkaç!', 'Verdi, geri aldı!', 'Ne güzel duvar pası!', 'Tekrar onda!', 'Delightful one-two!', 'Give and go!', 'Gives it, gets it back!', 'Lovely exchange!'];
/** then the danger is over: not while the ball is still loose in front of him */
export const RESCUED: readonly string[] = ['Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'The keeper to the rescue!'];
/** a chance that is more than another one: the ball has just come back off the keeper or the frame, or the match is nearly over and hangs on it */
export const URGENT: readonly string[] = ['Gol geliyor mu?', 'Burada gol kokuyor!', 'Büyük fırsat!', 'Tehlike!', 'Fırsat bu fırsat!', 'Can he score?', 'Look at this!', 'Big chance!', 'Dangerous!', 'Alarm bells at the back!'];
/** a ball without a shot that he only gets away with his hands, and those that name the corner before the whistle does */
export const PALMED: readonly string[] = ['Eliyle çıkardı!', 'Kaleci son anda çıkardı!', 'He gets a hand to it!', 'Kept out at the last moment!'], CORNERED: readonly string[] = CLAIMS.behind;
/** nobody has recorded a word for the overhead kick: these are true of it and have the heat it needs. The plain ones ("Şut!") are for a ball that is there too soon */
export const OVERHEAD: readonly string[] = ['Havada vurdu!', 'Gelişine vurdu!', 'Ve vuruyor!', 'Vuruyor!', 'Vurdu!', 'First time!', 'Smashes it!', 'Strikes it!', 'Hits it!'];
/** and when it is in: something this rare is no "Harika bir gol!" like any other */
export const GEMS: readonly string[] = ['Yılın golü adayı!', 'Tablo gibi gol!', 'Bu ne gol böyle!', 'Böylesi her gün atılmaz!', 'Goal of the season, surely!', 'A picture-perfect goal!', 'What a strike!', 'Oh, that is special!'];
/** A volley that is in before he can say so is told behind the call. RECALLED = these still sound right when the ball lies in the net. LIVE = these belong to the strike itself, or could be about any other. VOLLEYED = all of them: once he has said one the volley has been told */
export const RECALLED: readonly string[] = ['Voleyle vurdu!', 'Vole vuruşu!', 'On the volley!', 'Hits it on the full!'], LIVE: readonly string[] = ['Vole!', 'Gelişine bir vole!', 'Gelişine vurdu!', 'Havada vurdu!', 'Volley!', 'Straight out of the air!', 'First time!', 'Smashes it!'], VOLLEYED: readonly string[] = [...RECALLED, ...LIVE];
/** the calls he cries out, for a goal to remember, and with the longest of all for one that can decide the match: so there is something left for it */
export const CRIES: readonly string[] = ['GOOOL!', 'Ve GOOOL!', 'GOOOAL!', "And it's a GOOOAL!"], ROARS: readonly string[] = [...CRIES, 'GOOOOOOOOOOOOOL!', 'GOOOOOOOOOOOOOAL!'];
const NEEDS = new Map<string, Fact>(Object.entries(CLAIMS).flatMap(([f, l]) => l.map((t): [string, Fact] => [t, f as Fact])));
/** is this sentence true, when these things are? */
export const holds = (text: string, facts: readonly Fact[]) => { const f = NEEDS.get(text); return !f || facts.includes(f); };
/** what the sentences after the final whistle are made of, by root. They come in one breath, where the same root twice sounds like a slip: "Galibiyet Kırmızıların! Galibiyet senin!" */
const ROOTS = [/galibiyet|victory/i, /kazan|\bwin/i, /\bmaç/i, /\btime\b/i];
/** does this sentence come back to a root of what was said before it? */
export const echoes = (text: string, before: string) => ROOTS.some((r) => r.test(text) && r.test(before));
/** the ways to tell that the ball is in: by the word, by the net, by the man who scored. Only where that is the news: "Harika bir gol!" and "Beraberlik golü!" take the goal for granted and say something about it */
const CALLS = [/GO+A?L!|[Gg]ooo+l!|Ve gol,|geçti, gol|Gol, gol|gol geldi|gol attı|golü buldu|Kafayla gol|vuruştan gol|anlarda gol|kala gol|Bir gol daha|^Goal! |there’s the goal|Goal, goal|A goal (for|in) the/, /[Aa]ğlar|fileler|içeride!|the net!|The net bulges|\bin!|in it goes|Curled in|Powered in/, /He scores|s score!/];
/** does this sentence tell the goal once more in the way it has been told before? "GOL! Kafayla gol!" does, "Ve fileler havalandı! Kafayla gol!" does not */
export const retells = (text: string, before: string) => CALLS.some((r) => r.test(text) && r.test(before));
/** the word "gol", and a call that is one long cry: nobody hears a word in that */
const GOAL = /\bgo(l|al)/i, SHOUT = /^(Ve |And it's a )?(GO+A?L|Gooo+l)!/;
/** does this sentence say "gol" where he has said it already? "GOOOL! Son dakika golü! Beraberlik golü!" does, "GOOOL! Son dakika golü! Skor eşitlendi!" does not */
export const rewords = (text: string, before: string) => GOAL.test(text) && GOAL.test(before.replace(SHOUT, ''));
/** the ways to tell a save: that it was one, how quick he was, that he flew, his fingers, that he got it out, that nothing goes past him, how he grew, that the other man gets nothing. "Not once, but twice!" is about none of these */
const SAVES = [/kurta|\bsaves?\b|saved|\bstops?\b|rescue/i, /refleks|reflex|reaction/i, /uçuş|uçtu|dive|flies/i, /çeldi|dokundu|yönünü|tip|a touch was|enough on it/i, /çıkardı|kept out|keeps it out|hand to it/i, /geçit|yol yok|beaten|past him/i, /devleşti/i, /denied|robbed/i];
/** does this sentence tell a save in a way it has been told before? "Müthiş kurtarış! Harika kurtarış!" does, "Müthiş kurtarış! Kaleci devleşti!" does not. Nor does one that says it was the second one: that comes back to the first on purpose ("Great save! And he stops that one too!"). The very same words always do, also those that are a way of their own ("Kaleciye bak!") */
export const resembles = (text: string, before: string) => before.includes(text) || (!TWICE.includes(text) && SAVES.some((r) => r.test(text) && r.test(before)));
/** the facts that are there:({ near: off < 1 }) => ['near'] */
export const facts = (o: Partial<Record<Fact, unknown>>) => (Object.keys(o) as Fact[]).filter((k) => o[k]);
