// node tools/seatball.ts [seed ...] - two people on one side: one of them presses the change button in the very step in which the ball comes to the man he plays. Whom does he play then?
// A step has two halves (sim.ts): first the buttons, then the ball. Both are looked at here, one after the other. The press has to give him the marked man, and the ball has to give him back the one it has come to: whoever stands there with the ball is never nobody's.
// Where no ball comes to his man, the marked one stays with him. The matches, the press and the rules are those of seat.ts, here every rule has a line of its own. The moments are those in which seat.ts presses, and some more in which the ball comes
import { check, few, finish, head, judge, play, retry, RULES, some, tell, type Rule, type Tapped } from './seat.ts';

const asked = process.argv.slice(2).map(Number).filter((n) => n > 0), SEEDS = asked.length ? asked : [914], seats: Tapped[] = [], more: Tapped[] = [];
for (const seed of SEEDS) { const { W } = play(seed, 0); for (const m of few(W.clashes)) seats.push(retry(seed, 0, m)); for (const m of few(W.met)) more.push(retry(seed, 0, m)); }

head(`TOP, DEĞİŞTİR TUŞUYLA AYNI ADIMDA GELİRSE  (tohum ${SEEDS.join(' ')})`); const J = judge([...seats, ...more]);
check('iki durum da görüldü: top bıraktığı adama geldi, gelmedi', J.back.length > 0 && J.kept > 0, J.count); for (const k of Object.keys(RULES) as Rule[]) check(RULES[k], !J.wrong[k].length, some(J.wrong[k]).slice(2));
for (const [title, L] of [['seat.ts dosyasının bastığı anlar', seats], ['topun geldiği öteki anlar', more]] as const) { tell(`${title}:`); for (const a of L) tell(a.say); }
finish();
