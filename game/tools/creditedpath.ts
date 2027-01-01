// node tools/creditedpath.ts [shots] [matches] - whose shot was it that went in? Follows the ball from the boot to the net and holds that against the match, its map and what it announces
// credited.ts looks at one shot and at how it has ended; here it matters what has happened in between: a ball that was blocked and then played on by his own side is no longer that shot
// 1. laboratory: the shots of credited.ts and as many again, and they go on after a rebound. Every condition has a name, so a broken one says which it is
// 2. whole matches
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Ledger, type Shot } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';

type Goal = Extract<Ev, { e: 'goal' }>;
const SHOTS = +(process.argv[2] ?? 12000), MATCHES = +(process.argv[3] ?? 120), /** as many as credited.ts has, the first ones here are the same */ SAME = 3000, DT = 1 / 60, IDLE = newInput(); let bad = 0;
const check = (name: string, wrong: string[], info: string, enough = true) => { const ok = !wrong.length && enough; if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}  (${info}${wrong.length ? `; ${wrong.length} yanlış: ${wrong.slice(0, 5).join(' | ')}` : ''})`); };

/** The last shot as it can be seen from outside, without asking who the match thinks it belongs to */
class Path {
  shot: Shot | null = null; /** off somebody of the other side */ turned = false; /** his own side has had the ball again since */ again = false; /** how it was struck */ dist = 0; how = ''; private count = 0;
  /** after the book has read the step */
  step(S: Sim, book: Ledger) {
    const b = S.ball, shot = this.shot; if (book.shots.length > this.count) { this.count = book.shots.length; this.shot = book.shots.at(-1)!; this.turned = this.again = false; this.dist = S.shotFrom; this.how = S.shotHow; return; }
    if (!shot) return; if (S.events.some((e) => (e.e === 'block' || e.e === 'touch') && e.p.team !== shot.team)) this.turned = true;
    if (!b.shot && b.last?.team === shot.team) this.again = true; if (S.phase !== 'play' && S.phase !== 'goal') this.shot = null;
  }
  /** what is wrong with this goal, by name */
  wrong(S: Sim, book: Ledger, e: Goal): string[] {
    const g = book.goals.at(-1)!, his = !e.own && !this.again && this.shot?.team === e.team ? this.shot : null, no: string[] = [], must = (name: string, ok: boolean) => { if (!ok) no.push(name); };
    must('golün şutu', g.shot === his); must('golün sahibi', g.by === e.by.idx && g.own === e.own && e.own === (e.by.team !== e.team)); must('öteki şut gol yazılmış', book.shots.filter((s) => s.end === 'goal').length === book.goals.filter((q) => q.shot).length);
    if (his) { must('vuran', his.by === e.by.idx); must('haritada son', his.end === 'goal'); must('haritada isabet', his.on); must('sekme izi', his.turned || !this.turned); must('durduran', his.foe === -1); must('mesafe ve vuruş', e.pen || (e.dist === this.dist && e.how === this.how)); }
    else if (!e.own) must('eski şutun mesafesi ya da vuruşu', e.dist === 0 && e.how === 'shot'); must('isabet sayısı', [0, 1].every((t) => S.stats.on[t] === book.shots.filter((s) => s.team === t && s.on).length)); return no;
  }
}

// ------------------------------------------------------------------
console.log('\n1. LABORATUVAR');
{
  const off: string[] = [], next: string[] = [], other: string[] = [], out: string[] = [], drawer: string[] = [], again: string[] = [], ways = new Set<string>(), sum = { off: 0, next: 0, second: 0, other: 0, out: 0, same: 0 };
  for (let n = 0; n < SHOTS; n++) {
    // set up like `shoot` in credited.ts
    const att = (n & 1) as 0 | 1, end = n & 2 ? 1 : -1, R = new Rng(n + 1), S = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + n, human: false }, [0.8, 0.8]), me = S.mates(att)[9], gk = S.gk(1 - att), guard = S.ps[(1 - att) * 11 + 3], book = new Ledger(), path = new Path();
    const far = R.range(9, 19), z = R.range(-6, 6), near = R.range(2, 5), at = (p: typeof me, d: number, side: number, face: number) => Object.assign(p, { x: end * (F.HX - d), z: side, face: (face * Math.PI) / 2 });
    S.dir = att ? [-end, end] : [end, -end]; for (const p of S.ps) p.off = p !== me && p !== guard && p !== gk; at(me, far + 0.5, z, end); at(guard, far - near, z * (1 - near / far) + R.range(-0.4, 0.4), -end); at(gk, 1.5, z * 0.12, -end);
    S.setPhase('play'); S.set = null; S.now = 3; S.putBall(end * (F.HX - far), z); S.gain(me); S.startKick(me, 'shot', R.range(0.45, 0.95), end, R.range(-1, 1), null); S.events.length = 0;
    /** credited.ts stops looking here */ let over = false, saves = 0, touched = false, /** `again` in credited.ts */ replayed = false; const log: string[] = [];
    for (let i = 0; i < 300 && S.phase === 'play'; i++) {
      over ||= !!(book.shots[0] && S.ball.owner) || S.stats.shots[att] > 1; const had = book.shots.length; S.step(DT, IDLE); book.step(S); path.step(S, book); const first = book.shots[0];
      for (const e of S.events.splice(0)) {
        if (e.e === 'save' && e.by) saves++; if (first && (e.e === 'block' || e.e === 'touch') && e.p === guard) touched = true; if (e.e === 'kick') { const shot = book.shots.length > had; if (had && !shot && e.p.team === att) replayed = true; log.push(`${S.now.toFixed(2)} ${e.kind}, ${e.p.team === att ? 'hücumcu' : 'rakip'} ${e.p.idx}${shot ? '' : ' (şut değil)'}`); } if (e.e === 'block') log.push(`${S.now.toFixed(2)} engel`);
        if (e.e === 'set' && path.turned && !path.again && S.ball.last === guard && (e.kind === 'corner' || e.kind === 'goalkick')) { sum.out++; if (e.kind !== 'corner' || e.team !== att || !first || first.end === 'off' || first.end === 'lost') out.push(`şut ${n}: ${e.kind}, haritada ${first?.end}`); }
        if (e.e !== 'goal') continue; const no = path.wrong(S, book, e), say = () => `şut ${n}: ${no.join(', ')}`, bent = !e.own && !path.again && path.turned;
        if (bent) { sum.off++; ways.add(`${att} ${end}`); if (no.length) off.push(say()); } else if (!e.own && book.shots.length > 1 && !path.again) { sum.second++; if (no.length) next.push(say()); } else if (!e.own && path.again) { sum.next++; if (no.length) next.push(say()); } else { sum.other++; if (no.length) other.push(say()); }
        if (n >= SAME || over || e.own) continue; const story = `şut ${n}: ${log.join('; ')}; ${S.now.toFixed(2)} gol, hücumcu ${e.by.idx}; ilk şut haritada ${first.end}, isabet ${S.stats.on[att]}`;
        if (replayed) again.push(story); else if (!saves && touched) { sum.same++; if (!bent) drawer.push(story); }
      }
    }
  }
  check('savunmadan sekip giren şut: gol, isabet, sekme izi, sahibi', off, `${sum.off} gol`, sum.off > 80 && ways.size === 4); check('sekmeden sonra yeniden oynanıp giren top eski şuta yazılmaz, yeni şut ayrı kayıttır', next, `${sum.second} yeni şuttan, ${sum.next} şut olmadan`, sum.second > 0 && sum.next > 0);
  check('öteki goller', other, `${sum.other} gol`); check('savunmacıdan dışarı giden şut kornerdir, haritada aut değildir', out, `${sum.out} top`, sum.out > 100);
  check(`credited.ts ilk ${SAME} şutta "savunmadan gol" saydığı her golde haklıdır: o şutun golüdür`, drawer, `${sum.same} gol`, sum.same > 0); console.log(`    şuttan sonra yeniden oynanıp giren, orada ayrı denetlenen ${again.length} gol${again.length ? `:\n      ${again.join('\n      ')}` : ''}`);
}

// ------------------------------------------------------------------
console.log('\n2. TAM MAÇLAR');
{
  const wrong: string[] = [], sum = { goals: 0, own: 0, off: 0, bare: 0 };
  for (let m = 0; m < MATCHES; m++) {
    const S = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][m % 4], seed: 51200 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), book = new Ledger(), path = new Path(); S.setPhase('kickoff');
    for (let i = 0; i < 60 * 900 && S.phase !== 'full' && !S.so; i++) {
      S.step(DT, IDLE); book.step(S); path.step(S, book);
      for (const e of S.events.splice(0)) if (e.e === 'goal') { const no = path.wrong(S, book, e); sum.goals++; if (e.own) sum.own++; else if (!book.goals.at(-1)!.shot) sum.bare++; else if (path.turned) sum.off++; if (no.length) wrong.push(`maç ${m}, ${S.time.toFixed(0)}. sn: ${no.join(', ')} [${e.how} ${e.dist.toFixed(0)} m]`); }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  }
  check('her golün sahibi, şutu, mesafesi ve isabeti', wrong, `${MATCHES} maç, ${sum.goals} gol: ${sum.off} savunmadan sekerek, ${sum.bare} şut olmadan, ${sum.own} kendi kalesine`, sum.goals > 0);
}
console.log(bad ? `\n${bad} HATA` : `\nHEPSİ GEÇTİ, ${(performance.now() / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
