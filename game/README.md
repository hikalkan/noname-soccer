# Noname Soccer · Arcade Football

[Play now](https://nonamesoccer.com/play/) · [Project overview](../README.md) · [Saved moments](docs/saved-moments.md) · [Contributing](../CONTRIBUTING.md) · [Licenses and credits](../ASSETS.md)

Play 3D arcade football in your browser. Take on the computer, share a screen with a friend on the same or opposing teams, or play a friend online. All eight clubs have equally skilled outfield players and evenly matched keepers. Pick the kit you like. The clubs, players, kits and stadium are fictional, the music is original, and the pitchside ads feature Volosoft products.

[Quick start](#quick-start) · [Controls](#controls) · [Remapping](#remap-controls-f2) · [Training](#training-t) · [How to play](#how-to-play) · [Local multiplayer](#local-multiplayer) · [Match options](#match-options) · [Online play](#online-play-f) · [Settings](#settings-f3) · [Match analysis](#match-analysis-and-xg) · [Saved moments](#save-and-share-a-moment-f8) · [Goal videos](#record-your-last-goal-f7) · [Rules](#rules) · [URL parameters](#url-parameters) · [Development](#development) · [Tests](#test-commands)

## Quick start

[Play in your browser](https://nonamesoccer.com/play/) or run the game locally with Node.js 24. Run the following commands from the `game/` directory.

```sh
npm ci
npm run dev
```

1. To run your own copy, open [localhost:5180](http://localhost:5180/).
2. With **Kick off** selected, use ← and → to choose **Cup**, **Quick match** or **Two players**. Local multiplayer requires at least one gamepad.
3. Press Enter to start, or press A or Start on a gamepad.
4. Move with the arrow keys, pass with S, shoot with D and hold E to sprint.
5. On defense, tap D to challenge, hold D to press and use Q to switch players.
6. After a quick match or local two-player match, **Rematch** is selected. Press Enter or A to play again with the same teams. In the cup, the same button starts the next round or lets you retry a lost round if you have a chance left.

For a first match, try **Easy** under **Match settings**. Press Esc to pause. To practice without a clock or score, press T on the main menu for [training](#training-t).

The game requires WebGL 2. If it fails to start, enable hardware acceleration in your browser and reload. The development server uses port 5180. If that port is busy, stop the other program using it before you start the server.

## Controls

The keyboard uses Modern and gamepads use Classic by default. You can [remap the actions with F2](#remap-controls-f2). The arrow keys, left stick and D-pad are fixed.

| Attack | Keyboard | Gamepad |
| --- | --- | --- |
| Move and aim | Arrow keys | Left stick or D-pad |
| Sprint | Hold E, Shift or Space | Hold LT or RT |
| Pass | S | X |
| Through ball | W | Y |
| Shoot | D | B |
| Cross, lofted pass or chip | A | A |
| Trick | Q | RB |
| Fake shot | Press Q while holding D | Press RB while holding B |
| Let a pass run through | R as the pass travels | R3 (click the right stick) as the pass travels |
| Shield the ball | Release the arrow keys | Release the stick |

| Defense | Keyboard | Gamepad |
| --- | --- | --- |
| Move | Arrow keys | Left stick or D-pad |
| Sprint | Hold E, Shift or Space | Hold LT or RT |
| Shoulder challenge or standing tackle | Tap D | Tap B |
| Press | Hold D | Hold B |
| Slide tackle | A | A |
| Switch players | Q | LB |

These match and menu shortcuts are fixed.

| Keyboard | Gamepad | Action |
| --- | --- | --- |
| Esc or P | Start | Pause |
| F11 or Alt+Enter | | Toggle full screen in the [Windows app](../desktop/README.md) |
| Enter or click | A | Skip a goal replay, play of the match, highlights or ceremony |
| L | Select | Cycle through Close, Medium, Wide and Panoramic during a match |
| M / N | | Toggle sound / menu music |
| F2 | Select | Open Controls from the main menu |
| F3 | | Open Settings from the main menu or during a match |
| F7 | | Toggle goal recording during a match or in Settings |
| F8 | Pause and select **Mark this moment** | Bookmark a moment |
| Tab or Y | Y | Open match analysis at half-time or full-time |

### Remap controls (F2)

On the main menu, press F2 or Select, or click **Controls**. On the **Keyboard** or **Gamepad** tab, select an action and press its new key or button. Esc or Start cancels. Assigning a button that is already in use swaps the two actions. Your browser saves the changes. Use Reset to restore the defaults.

The **Layout** tab has separate settings for the keyboard and each player's gamepad. Switch tabs with LB and RB, or with ← and → while a tab is selected.

| Setting | What it does |
| --- | --- |
| Whose keys | Pick Keyboard, Gamepad P1 or Gamepad P2. A solo gamepad is P1. With two gamepads, the first is P1 and the second is P2. If P1 uses the keyboard, the only gamepad is P2. |
| Layout | Classic is the default gamepad layout. Choose Modern for the alternative bindings below. Changing a binding creates a Custom layout. P2 uses P1's layout until you give P2 a separate one. |
| Attack and defence | Set them separately to give a button different jobs with and without the ball. The bindings tab then shows two columns. You can put tricks and player switching on different buttons. |
| Long pass | Choose whether holding the gamepad pass button plays a through ball or a driven pass. Assign a dedicated through-ball button before choosing driven passes. |
| Dead zone and full speed | Set how far you need to push the stick to start moving and reach full speed. |
| Try the keys | The diagram highlights the button you press and its action. Press Start or Esc to finish. |

#### Modern gamepad layout

| A | B | X | Y | LB | RB | LT or RT | R3 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pass, hold for a through ball, challenge or press on defense | Shoot or slide tackle | Shoot or slide tackle | Cross | Trick or switch player | Sprint | Sprint | Let the pass run through |

The arrow keys, Esc, P, L, M, N, Enter, Tab, Ctrl, Alt and F1–F12 are reserved, as are Start, Select and the D-pad. You can bind F. This guide uses the defaults throughout. If you change a binding, use your chosen button for that action.

### Main menu

You can also use the mouse. The gear opens Settings. The TR / EN button at the top right changes the menu language.

| Keyboard | Gamepad | Action |
| --- | --- | --- |
| ↑ ↓ | Stick or D-pad | Move between rows |
| ← → | Stick or D-pad | Change the match type, club or setting |
| Enter / Esc | A / B | Select / go back |
| O | Y | Cycle through solo, head-to-head and same-team play |
| T | **Training** | Open training and saved moments |
| F | **Online** | Play a friend online |
| 1–7 | LB or RB | Choose an opponent |
| | LT or RT | Choose your club |
| C | X | Change the device layout for two players |
| F2 / F3 | Select / gear | Controls / Settings |

## Training (T)

Practice solo without a clock or score. Training uses your selected clubs, weather and difficulty. Your cup progress, personal best and match settings stay intact.

| Exercise | Targets |
| --- | --- |
| **Free play** — your full team against the keeper | Complete 5 passes, 2 one-twos and 2 through balls. Score 3 goals. |
| **Free kick** | Put 2 curling shots and 2 driven shots on target. Score 2 direct free kicks. |
| **Corner** | Take 2 near-post, 2 far-post and 2 short corners. Score once from a corner. |
| **Penalty** | Release 3 shots in the green. Score twice in each corner. |
| **Defending** | Press twice, make 2 standing tackles and 2 slide tackles, and win the ball 3 times. |
| **One on one** | Perform 2 body feints, 2 step-overs and 1 fake shot. Beat the defender and score twice. |

The top left shows your targets and explains the next one using your own controls. Progress is saved in your browser. **Reset progress** on the exercise list clears it. Each attempt starts automatically. The starting spot changes after a successful attempt or three misses.

| Keyboard | Gamepad | Action |
| --- | --- | --- |
| Enter | Select | Retry from the same spot |
| Tab | Pause and choose **Other spot** | Try a different spot, except on penalties |
| Esc or P | Start | Pause |

To leave, pause and return to the main menu. Choose **Exercises** to switch drills. F7 and F8 are disabled during drills. Use **Saved moments** to [play a recorded situation again](#replay-a-saved-moment).

## How to play

### Passing and movement

- **Aim and power.** Point along the passing lane. Tap S for a nearby teammate or hold it for a longer pass that leads a runner. Release when the white ring marks your target. Red means offside. Turning while holding S changes the target. Letting go of the direction just before releasing S keeps your selection. You can pass on the run, but a long backward pass takes time to turn for. Tap to backheel to someone just behind you.
- **One-twos and through balls.** If there's space ahead and enough cover behind, the passer makes a forward run. Aim at the runner or the space ahead and tap S again immediately. W plays into the gap behind the defense. Watch for a striker who checks toward you and then darts behind a defender. That's your cue to press W. Press before the ball arrives to play it first time. If a defender's touch makes your player miss and the ball still reaches them right away, the same press counts.
- **Let a pass run through.** Press R or R3 just before a ground pass is struck or while it travels. The receiver steps aside, the ball keeps its speed and you take control of the teammate behind. For example, pass to a striker with S, then press R as the ball travels to let it reach the next player. Waiting until the ball reaches your feet is too late. This needs a teammate in line behind you. It has no effect on aerial balls or if you also request a pass or shot. A defender can intercept the ball.
- **Support runs.** Hold the ball in midfield and look for one teammate coming short and another moving into space ahead. If the way forward is blocked, aim back at a supporting player and use S to build again. When you are pressed and no short pass is on, a teammate who has room may step out of a defender's shadow to give you an angle. Out wide near the opponent's goal line, look for one arriving late for a short ball back while the others wait for the cross.
- **Wing play.** When a defender blocks your path, watch for a teammate overlapping from behind. Use W to lead the runner. One forward heads for the far post and another attacks the near post as you approach goal. Use ↑ or ↓ with A to pick a post. Tap for a low cross. Near the byline, look back for a cutback with S to the edge of the box. The computer also overlaps, especially on higher difficulties.
- **Switching sides.** If you're trapped on one wing, use S to play back to a free teammate, then work the ball across. With more time, aim across the pitch and hold A to switch in one pass. On Medium and Hard, watch for the computer using its spare player to do the same. If you keep attacking down one wing, the defense starts closing that passing lane. Switch sides to open it up again.
- **Lofted passes.** A crosses from the wing near goal, chips a keeper who has come off the line and plays a long aerial pass elsewhere.
- **Throw-ins.** Your player collects the ball and walks to the line automatically. Aim and press S. Hold it for a more distant teammate. Wait too long and the other side gets the throw.

### First touch and dribbling

- **First touch.** Hold a direction as the ball arrives to take it into space. Hold E to push it further ahead. Release the direction to keep it close. A hard pass, sharp turn or nearby opponent makes control harder.
- **Sprinting.** With E held, touches are longer and less frequent. In open space your player knocks the ball ahead and chases it. To turn or stop, you need to catch up first, giving a defender a chance to step in. Release E a little before reaching an opponent, turning or shooting so you can bring the ball back under control.
- **Shielding.** Release the direction to stop the ball under your sole. Your player puts their body between the ball and a nearby opponent, discouraging tackles. The shield builds as they plant their feet, so brake before the defender reaches you. If you let go at full speed with a rival already alongside, the ball stays exposed until you have slowed down. A shield covers only the side your player's body is on. Use this briefly while waiting for support. After about two seconds standing still under pressure, your player stops tracking the defender and exposes the ball. Tapping a direction on the spot doesn't reset this; you have to move away. When running shoulder to shoulder, steer into the opponent just before contact to absorb much of the impact.
- **Tricks.** Press Q or RB. Steer sideways or diagonally relative to your run for a step-over and cut, or backward for a drag-back. In open space you get a roulette. Run straight at a defender for a body feint toward the open side. Against a charging opponent, you may knock the ball past one side and run around the other. A square stance with legs apart can trigger a nutmeg automatically. A rainbow flick needs speed, a stationary defender and both sides blocked.
- **Timing.** Try a trick when a defender charges or reaches for the ball. A defender backing off and watching the ball is harder to fool. Repeated attempts teach the opposing team to anticipate tricks, especially after failures. Changing the trick doesn't reset this. On Medium and Hard, defenders may tackle just as the move ends. Give tricks a rest to make them effective again.
- **Fake shots.** Hold D and press Q, or hold B and press RB. The player cancels the shot and takes the ball in the direction you're holding. This can beat a defender diving to block but rarely fools one who stays put. Even after releasing D, you can cancel with Q until the boot touches the ball.

### Finishing

- **Shooting.** Tap D for a curling placement or hold for power. Release in the green for a perfectly timed strike. Filling the bar all the way lifts the ball. With your back to goal, your player needs a moment to turn.
- **Balance.** Face the goal and settle your stride for a clean hit. Drifting sideways, running away from goal or taking a shoulder challenge costs power, accuracy and recovery time. The shot may go high. A pass wide across your body or behind you loses speed. A first-time touch on a hard pass also costs accuracy. If there's time, control the ball and turn first.
- **One on one.** With no defender left, the keeper comes out to narrow the angle and reads your run. Switch to the opposite corner just before shooting to wrong-foot the keeper. If the keeper comes too far out, chip with A or square the ball with S to a free teammate.
- **Headers, volleys and overhead kicks.** Shoot while the ball is high for a header or as it drops for a volley. In front of goal, press when the shrinking ring turns green. A late header is weak and inaccurate. You can aim until the ball reaches your forehead. Tap to head down, hold to head high or press S to nod it to a teammate. Headed clearances and lay-offs with A, S or W are timed just like shots: press once, shortly before your player jumps, for a better chance in a duel. Pressing the same button repeatedly doesn't improve the timing. Close to goal with your back turned, your player may attempt an overhead kick.
- **Diving headers.** Tap A on the keyboard or gamepad for a low cross and keep your central runner moving toward goal. Press D or gamepad B at least half a second before the ball arrives. If it passes a stride ahead, the runner dives for it. A ball to feet, a stationary runner or late input usually produces a volley attempt instead. Players won't dive into a crowd. A diving player stays down for about 1.5 seconds, so chase the rebound with someone else.

### Storm

**Build the meter.** Each opponent you take out of the play by passing or carrying the ball forward counts once per attack. Tricks, tackles, interceptions, blocks, passes that lead straight to shots and saves also count. First-time passes, one-twos and passes within three seconds of a good move count double. Try winning the ball, immediately playing W behind the defense and shooting early. Recycling possession at the back adds nothing. Conceding a goal gives your team a boost. The meter fills faster in the last two minutes and in extra time.

**Take a Storm shot.** When **Storm ready!** appears, hold D or gamepad B until the shot bar passes halfway. You don't have to release in the green. Powerful volleys and overhead kicks also qualify. Headers, chips, short placed shots and canceled shots leave the meter full. Shoot from a central position for better accuracy. Storm is disabled in shootouts and training.

**Other effects.** Once per full meter, a through ball that beats at least two opponents and lands ahead of a runner can travel a little faster. A balanced cross from the wing can bend more if you hold A on the keyboard or gamepad to half power. A clean shoulder challenge on the run or a running interception can trigger visual and sound effects without increasing your strength. These effects are automatic and unavailable under pressure, facing the wrong way, in the air or at set pieces. Only a Storm shot empties the meter.

### Defending and goalkeeping

- **Challenge or press.** Tap D or gamepad B alongside an opponent to use your shoulder or poke at a nearby ball. Shouldering from behind won't work. Hold the button to catch up, get alongside and lean in. You can also steer into the opponent when level. A second shoulder challenge in quick succession has less effect. A missed challenge leaves you off balance. Run clear to recover faster. A late tackle can draw a foul and a card.
- **Against a stationary player.** A lunge from behind risks a foul. Hold D or gamepad B to move around the player and reach in when the ball is exposed.
- **Switching.** A small marker shows who you'll control next. Press Q or LB to switch, and press again quickly for another player. Automatic switching usually keeps you on the player you're deliberately moving to cut off a pass or track a runner. It can still switch if another player can stop an imminent threat or yours is out of the play.
- **Cover.** As you press, a teammate stays a few meters behind on the goal side. Slow the attacker down first. On Medium and Hard the opponent may play into the gap if two defenders chase the same player. Keep one in the passing lane. On the wing, hold D to stay alongside. If beaten, check the marker and press Q to take over the covering defender.
- **Loose balls and rebounds.** In midfield, tap D or gamepad B to shoulder for space in a footrace. Near either goal, D or gamepad B can queue a shot or clearance. Follow your shot and press just before reaching a rebound off the keeper or a defender. Pressing too early wastes the input. A teammate who reaches a loose ball on the ground brings it under control for you and leaves the shot to you. To clear off your own line, press A or D on the keyboard, or A or B on the gamepad.
- **Keeper distribution.** Aim and press S to throw. The keeper punts if there's no safe throw. Press D to punt in the chosen direction. The keeper has eight seconds to release the ball.

### Set pieces and the final whistle

- **Corners.** Aim at the near or far post as you see it on screen and press A to find a runner. Aim away from goal to target the penalty spot. With no direction, tap A for the near post or fill the bar for the far post. Tap S with no direction for a short corner, then cross or pass back. Runs start with the kick. The ring marks the target. Another teammate waits near the arc for a clearance.
- **Keeper up!** If a team trails by one goal in added time with at most ten seconds left in the second half or second extra-time period, its keeper automatically joins a corner. Aim away from goal and press A on the keyboard or gamepad to target the keeper. You take control as the ball travels. Press D or gamepad B when the ring turns green to head it. The keeper can't use hands there. Once the opposition wins or clears the ball, the keeper runs back, leaving the goal exposed. If the opposing keeper comes up, win possession and try a shot from just beyond halfway. This applies at every difficulty and in two-player matches.
- **Free kicks.** Near goal, the camera moves behind the ball. Pick a corner with ← and →. The wall covers the near post. Tap D to curl over it, release early in the green for a faster, lower strike or release at the end of the green for a hard, straight shot toward the open corner. S passes short and A crosses. On indirect free kicks, D lays the ball off for a teammate to shoot.
- **Penalties.** Aim with ← and →, hold D and release in the green to start the run-up. You can change direction until the last step. Show your corner too early and the keeper may read it. Switching at the last instant can cost accuracy. As the keeper, press ← or → at the strike. Dive too early and the taker can react. Dive too late and you won't reach it. Leave the direction neutral to stay central.
- **Last chance.** When added time expires in the second half or second extra-time period with the teams level or one goal apart, an attack near goal or behind the defense can continue. **Last chance** and the attacking team appear below the score. Keep moving toward goal. One player can carry the ball for up to seven seconds and the whole move can last up to ten. The whistle goes if you stall, turn back, lose possession or put the ball out. You get one more shot at a rebound. No throw-ins, corners or goal kicks are taken after time expires. A penalty or one free kick within 40 meters of goal can still be taken.
- **Late goals.** A goal scored after added time expires or with less than half a second left counts. You see the celebration and replay, then the whistle goes without another kickoff. If the match ends level, the selected tie rule applies.
- **Skipping scenes.** Press Enter, gamepad A or click after a goal to jump to kickoff. Most buttons skip close-ups and card scenes. Movement and sprint inputs don't. Turn off replays under **Broadcast** in F3. Online matches have fixed timings.
- **Points.** Solo matches award points for goals, tricks, perfect strikes, passing streaks, tackles, saves and wins. Difficulty multiplies the score. At full-time you'll see your grade (S, A, B, C or D) and personal best.

### Read the opposition

Clubs differ in names, crests, colors, supporters, home mowing patterns and player appearance. No club or player has a unique advantage, weakness or playing style.

The computer cycles through five approaches, each lasting nine minutes on the match clock. Both teams follow the same cycle. The score and remaining time affect decisions too. These differences are subtler on Easy.

On Medium and Hard, watch the opponent receiving the ball in cup, solo quick matches and same-team play. When a suitable opening appears, the player may briefly turn toward a shot or through ball. Close the angle, apply pressure or track the runner to make the player reconsider.

| What you see | What to try |
| --- | --- |
| The opponent isolates a player and tries a trick | Hold D to stay alongside. Release and tap it when the ball gets away. |
| A quick turnover and a runner behind your unsettled defense | Avoid risky central passes. Get between the attacker and goal first. |
| The opposition presses together after losing the ball or trapping you by the line, then looks for an early shot or one-two | Play the first pass quickly, then use W into the space behind the press. |
| An unmarked player shoots from distance | Close down the receiver at the edge of the box. |
| The opponent trails late and pushes forward | Win the ball and play W into the space behind. |
| The opponent leads late and sits deep to counter | Use the wings and protect possession in the middle. |

On the Classic gamepad layout, tap X to pass, hold X for a driven pass and press Y for a through ball. On defense, hold B to press or tap it to challenge.

## Local multiplayer

**Head to head** puts two evenly matched teams against each other. Difficulty has no effect. **Same team** lets you take on the computer together. A gold ring marks P1 and a blue diamond marks P2.

- **One gamepad.** P1 uses the keyboard and P2 uses the gamepad.
- **Two gamepads.** Both players use gamepads in Auto mode. Press C or gamepad X to change the layout.
- **Connecting.** Press a button on each gamepad so the browser can detect it. The screen tells you which player needs a device. The browser must recognize the standard gamepad mapping.
- **Disconnects.** Play pauses. Reconnect the same gamepad or press a button on an unused one, then choose **Resume**. With two gamepads, the disconnected player can switch to the keyboard. If the other player already uses the keyboard, reconnect a gamepad.
- **Passing in co-op.** Aim at your friend and tap S or gamepad X. Even at very close range, the pass goes to your friend if they're onside and nobody closer is in the same lane. Hold for a more distant target. Your friend controls the receiver and you keep running. While your friend has the ball, aim and press Q to switch to another teammate in that direction. To let a pass run through, the receiver presses R or R3. Take turns on set pieces and in shootouts.

Each gamepad can have its own bindings. In two-player mode, pressing Select opens [Controls](#remap-controls-f2) for the gamepad that pressed it. In solo play you can use both the keyboard and a gamepad, and continue on the keyboard if the gamepad disconnects.

## Match options

**Cup.** Take ŞİMŞEK through four increasingly difficult rounds against SIMBA CITY, TORMENTA in the rain, RONIN in the snow and finally FALKEN. You have three continues. Ties go to extra time and then penalties. Your browser saves cup progress.

**Quick match.** Choose both clubs. Your selections are ready the next time you open the game. All eight fictional clubs compete on equal terms.

| Club | City | First kit | Second kit |
| --- | --- | --- | --- |
| ŞİMŞEK | Istanbul | Red | White |
| TORMENTA | Rio | Turquoise | Coral |
| RONIN | Tokyo | Navy | Pink |
| FALKEN | Berlin | White | Black |
| SIMBA CITY | Nairobi | Green and black | Orange and black |
| MOLEN | Amsterdam | Orange | Dark blue |
| MILLBEE | Manchester | Yellow | Black |
| ARNO | Florence | Purple | Cream |

ŞİMŞEK, FALKEN, MOLEN and ARNO play on checkered home pitches. The others have stripes.

| Setting | Options | Default |
| --- | --- | --- |
| Difficulty | Easy, Medium, Hard | Medium |
| Half length | Short 1:00, Normal 1:50, Long 3:00 | Normal |
| Time of day | Day, Evening, Night | Night |
| Weather | Random, Clear, Rain, Snow | Random |
| If level | End as a draw, extra time then penalties, straight to penalties | Penalties |

- The pitch behind the menu updates as you change the time or weather. Snow brings red lines and an orange ball.
- Under **Formations**, choose 4-4-2, 4-3-3 or 3-5-2 for either side. In the cup you can change only your own formation.
- Kits are selected automatically. A team switches to its second kit if colors clash with the other team or the snow. Keepers and officials wear colors distinct from both teams.

## Online play (F)

The Windows app and the browser game can play together when their match rules are compatible. Desktop invitations open the web game. To join from the Windows app, enter the room code in **Online**.

Play head to head on two devices.

1. **Host.** Press F or select **Online** on the main menu. Choose **Same network** if you share a local network or **Internet** if you're in different places. Select **Open a room**, then **Copy invite** or **Copy code**. Send it privately to your friend.
2. **Guest.** Open the invitation link to fill in the code, then press Enter or A. If you received only a code, press F, type it and select **Join**. If the host chose Internet, select the same option or accept the prompt.
3. Both players select **I am ready** to start.

The single-use room code lasts up to ten minutes. The host's quick match settings determine the clubs, formations, half length, time of day, weather and tie rule.

**Controls.** The host is P1 and the guest is P2. For manual connections, the player who creates the first code is P1. These are match labels. Both players use their own keyboard bindings and their local **P1** gamepad layout. The P2 gamepad layout is only for a second player on the same computer.

| Connection | What you need |
| --- | --- |
| Same network | Both players can use the [official site](https://nonamesoccer.com/play/). For local development, run `npx vite --host` in `game/` and open the network address printed in the terminal on both devices, for example `http://192.168.1.20:5180`. An invitation using `localhost` only works on the host computer. |
| Internet | Both players open the official site and agree to Internet mode. |
| No room service | Choose **Connect by hand**. Both players can run the same version locally. |

**Manual connection.** If you are on different networks, both select **Internet** first. One player chooses **Create a code** and sends the long code. The other pastes it, selects **Connect** and sends back the reply. The first player pastes the reply and selects **Connect**. Codes contain connection addresses and work for a single connection. Keep the screen open and enter the reply within ten minutes.

**Connection details.** On the official site, short codes use Supabase Realtime to introduce the browsers. The room closes once they connect. Your opponent may see your IP address. Same-network games use neither STUN nor TURN. Internet games can use Cloudflare TURN if a direct connection fails. Manual connections do not use TURN. See the [online guide](../rooms/README.md) for hosting details.

- Esc, P, Start or F3 pauses for both players for up to 60 seconds. The player who paused can select **Resume**. Hiding the tab pauses the game. Losing window focus alone does not.
- Celebrations, replays and half-time run for the same duration on both devices and cannot be skipped. Close-ups, slow motion and F8 are disabled online.
- If the connection drops, play waits up to 20 seconds for it to recover, then ends the match. Cup progress, personal bests and match settings stay intact.
- Both players need matching versions. If the match won't start because the versions differ, both should reload. [Vite computes the version](tools/wire.ts) from the source files that determine match behavior.

## Settings (F3)

Opening Settings during a match pauses play. Switch tabs with Page Up and Page Down or LB and RB.

- **Sound.** Toggle all audio with M or menu music with N. Adjust crowd, match effects, commentary and music levels separately. Choose Turkish, English or Off for the commentator independently of the menu language, even during a match. Music plays only in the menu.
- **Picture.** Choose Close, Medium, Wide (default) or Panoramic. Panoramic keeps both touchlines visible without panning up and down during open play. Change picture quality from the main menu. Applying it reloads the page. You can only change the menu language outside a match.
- **Broadcast.** Toggle the walk-out, goal replays, cinematics and goal recording. Turning off cinematics hides close-ups, alternate angles for special goals, the play of the match, the final salute and the player-of-the-match card. Disabling replays also removes the play of the match and highlights.
- **Gameplay.** Adjust vibration, player switching, pass targets, the next-player marker, ball landing indicators and control hints.

With **Manual** player switching, only Q or LB switches defenders. You still take control of whoever wins the ball or receives a pass.

On first launch, the menus and commentary default to Turkish if Turkish is your browser's primary language. Otherwise both default to English. Saved preferences and the `lang` and `voice` URL parameters override these defaults.

**Restore defaults** resets the settings on this screen and returns commentary to the browser default. It keeps the menu language, control bindings, cup progress, personal best and match selections.

## Match analysis and xG

At half-time or full-time, press Tab or gamepad Y. Analysis is unavailable while play continues. Use 1, 2, 3 or Q and E to change pages, or LB and RB on the gamepad. Close with Tab, Esc or gamepad B.

| Page | What it shows | Controls |
| --- | --- | --- |
| **1 – Shots** | Shot map, shot list and pressure chart | Use the arrow keys to browse shots. |
| **2 – Territory and passes** | Where teams held possession, strongest passing links, lost passes and left, center and right shares | ← → switches teams. ↑ ↓ selects the whole team or one player. F or gamepad X cycles through all, completed and lost passes. |
| **3 – Standouts** | Up to five players and the actions that made them stand out | |

Select a player on page two or click them on the map to see all their passes. Thick lines indicate passes leading to shots. Page three recognizes goals, assists, valuable saves and interventions that prevent clear chances. It tells you when nobody qualifies. Club and score carry no weight and there are no player ratings.

**Player of the match.** At full-time, the first player on page three wins this distinction. It can go to either team. When that player's team appears in the final salute, their number, name and one or two best actions appear for a few seconds. There's no card if nobody qualifies. If you skip the salute or go straight to the cup ceremony, you can still check page three.

**Play of the match and highlights.** Before the salute, a short replay shows the best moment from either team for about three seconds. It might be a goal, save, goal-line clearance, shot off the woodwork or narrow miss from an overhead kick. A keeper can steal the show in a goalless match. If no moment qualifies, the game skips this replay. Winning the cup takes you straight to the ceremony.

With at least two strong moments, **Highlights** on the result screen plays two to four clips once each, then returns to the result. The best moment stays in. Similar strikes by the same player get lower priority and late goals in close games get higher priority. Training and online matches omit both features.

**Expected goals (xG)** estimates the chance of scoring at the instant of the shot. An xG of 0.30 means roughly three in ten comparable shots go in. Distance, angle, defensive pressure, the keeper and the type of shot all matter. High xG without goals indicates missed chances. The estimates use matches from this game and exclude shootouts.

**Pass accuracy** at half-time and full-time is the share of attempted passes that reached a teammate. Deliberate passes with the foot, head or hands count, including crosses, throw-ins and balls played into space with S or W. Clearances and keeper punts are excluded. A teammate must play the ball first. A first-time pass, shot or header counts without controlling it. An opponent touching it first, a whistle or the passer getting there first makes it incomplete.

## Save and share a moment (F8)

F8 freezes play and captures the last 20 seconds. Add an optional note of up to 280 characters. Enter saves with the note. Esc saves without it. On a gamepad, pause and choose **Mark this moment**. Open **Saved moments** to watch on a tactical board, download or delete a recording.

| Board shortcut | Gamepad | Action |
| --- | --- | --- |
| Space | A | Play or pause |
| ← → | D-pad ← → | Step one frame, or ten frames with Shift on the keyboard |
| | LB or RB | Jump one second |
| M | Y | Return to the mark |
| R / F / K | X / ↑ / ↓ | Speed / close view / camera |

### Replay a saved moment

Press T on the main menu. Choose **Saved moments**, then **Watch**. Use the strip below the board to take over on the pitch. Recordings opened during a match are view-only.

| Keyboard | Gamepad | Action |
| --- | --- | --- |
| P | Select | **Play from here** starts from the current frame. |
| S | LT | **Before the shot** moves to about half a second before the shot. |
| N | RT | **Nearest frame** finds the nearest playable frame. |
| T | L3 | **Side** chooses the team you control. |

On the pitch, press Enter or A to begin. During the attempt, Enter or Select restarts it. A goal, ball out of play, foul, offside or keeper catch ends the attempt and resets the players. Press F8 to return to the recording, or pause and choose **Back to recording** on a gamepad. You can also return to the main menu.

- **Playable frames.** The ball must be in open play. During a stoppage, shot, keeper possession or challenge, the game chooses the nearest suitable frame. The strip explains why and how far it moved. You replay even two-player recordings solo. Damaged recordings cannot be played.
- **What gets restored.** The players' positions, directions and speeds, the ball, clubs, weather, formations, difficulty, score and match time come from the recording. Players make fresh decisions, so the outcome may differ. Your original match, recording and note remain untouched.

### Keep and share recordings

Your browser keeps the latest 24 moments locally. Nothing is uploaded. Download any you want to keep and share the `.json` file. The game has no file import screen. To inspect a file someone sent you, run this from `game/`.

```sh
node tools/marks.ts moment.json --en
```

The command summarizes the moment and writes a standalone `.html` board beside the file. You can send the board to someone without the project. Use `--an -1.5` to inspect the frame 1.5 seconds before the mark and `--en` for English. Incompatible recording versions are rejected. See [Saved moments](docs/saved-moments.md) for details.

## Record your last goal (F7)

Recording is off by default. Enable it with F7 or in Settings before scoring. The game remembers your choice. After a goal, choose **Download last goal** on the pause, half-time or full-time screen.

- The `.webm` video includes game audio and records at up to 1280×720 and 30 frames per second. The microphone is never recorded.
- Only the latest goal is kept. A new goal or match replaces it, so download a favorite right away.
- Nothing is uploaded. Shootouts are excluded.
- The browser needs WebCodecs and AudioWorklet on `localhost` or HTTPS. The game tells you if recording is unavailable. The browser tests use Chrome.

## Rules

The game implements the parts of the IFAB Laws of the Game that apply on the pitch. See [rules.ts](src/game/rules.ts), where numbers in brackets refer to individual laws.

- Offside, except directly from throw-ins, corners and goal kicks. Look for the assistant referee's flag and the line on the freeze-frame.
- Advantage, yellow cards, second yellows, red cards, denial of an obvious goal-scoring opportunity and playing a player short. The game keeps at least seven players per team and never sends off a keeper.
- Direct and indirect free kicks, back-passes, handball and an eight-second limit for keepers, with a corner for exceeding it.
- No second touch by the player taking a restart before another player touches the ball. No direct goals from throw-ins or indirect free kicks.
- Distances of 9.15 m for a wall, 2 m for throw-ins and 4 m for dropped balls. Attackers must stay 1 m from the wall.
- Dropped balls after the ball hits the referee, added time for stoppages, extra time and penalty shootouts.

The game omits substitutions and bookings for dissent.

## URL parameters

URL parameters override saved preferences for the current visit. The game doesn't save them. Changing a setting in the menu takes precedence over the URL.

| Parameter | Values |
| --- | --- |
| `mode` | `cup` for the cup, `single` for a solo quick match, `versus` for head to head, `coop` for the same team |
| `home`, `rakip` | Home club and opponent. `0` ŞİMŞEK, `1` TORMENTA, `2` RONIN, `3` FALKEN, `4` SIMBA CITY, `5` MOLEN, `6` MILLBEE, `7` ARNO |
| `zorluk` | `0` easy, `1` medium, `2` hard |
| `sure` | Seconds per half |
| `time` | `day`, `evening`, `night` |
| `yagmur` | `0` clear, `1` rain, `2` snow |
| `draw` | `draw` to allow a draw, `extra` for extra time then penalties, `pens` for penalties |
| `lang` | `tr` or `en` for the menu |
| `voice` | `tr`, `en` or `off` for commentary |
| `q` | `low`, `medium`, `high` for picture quality |
| `intro`, `replay`, `cinema`, `video` | `1` on, `0` off |
| `switch` | `auto` or `manual` player switching |
| `showPass`, `showChange`, `showLand`, `showHints` | `1` on, `0` off |
| `seed` | A number for reproducing the same starting conditions |
| `auto` | No value needed. The computer plays the match. |

Try these examples with the development server running.

| Local URL | Result |
| --- | --- |
| [`/?mode=single&home=0&rakip=3&time=evening&yagmur=1&draw=extra`](http://localhost:5180/?mode=single&home=0&rakip=3&time=evening&yagmur=1&draw=extra) | ŞİMŞEK vs FALKEN on a rainy evening, with extra time if level |
| [`/?mode=versus&home=1&rakip=2`](http://localhost:5180/?mode=versus&home=1&rakip=2) | TORMENTA vs RONIN, two players head to head |
| [`/?mode=coop&zorluk=0`](http://localhost:5180/?mode=coop&zorluk=0) | Two players on the same team, Easy |
| [`/?lang=en&voice=tr`](http://localhost:5180/?lang=en&voice=tr) | English menus and Turkish commentary |
| [`/?intro=0&replay=0&cinema=0`](http://localhost:5180/?intro=0&replay=0&cinema=0) | Skip the walk-out, replays and cinematics |
| [`/?switch=manual&showHints=1`](http://localhost:5180/?switch=manual&showHints=1) | Manual switching with control hints |
| [`/?auto&sure=60&time=day`](http://localhost:5180/?auto&sure=60&time=day) | Short daytime match played by the computer |

## Development

Run these commands from `game/`. For a full website release including the committed `play/` export, use the [root build commands](../README.md#build-and-test).

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run typecheck` | Check TypeScript types. |
| `npm run build` | Build `dist/` for a static host, at the root or in a subdirectory. |
| `npm run preview` | Preview the built game locally. |

- `src/game` contains the simulation, rules, AI and camera. The simulation runs at 60 steps per second and is deterministic for the same seed and inputs.
- `src/render` handles stadiums, grass, spectators and effects. `src/player` handles models and animation. `src/audio` covers the pitch, crowd, commentary and music.
- `src/ui` contains menus, the HUD, controls, settings and analysis. `src/training` holds the drills, `src/marks` the F8 recordings, `src/video` the goal recorder and `src/core` the input system and shared utilities.
- `src/net` handles online matches. The development and preview servers include an in-memory room service. A static `dist/` export needs a separate service for short codes. The official site uses [Supabase and Cloudflare](../rooms/README.md). For [authorized hosting](../LICENSE), run `node tools/rooms.mjs` and forward the game's `api/rooms` requests to it. [The server source](tools/rooms.mjs) lists settings for STUN, TURN and reverse proxies.
- See [match.ts](src/match.ts) for match settings, [cup.ts](src/cup.ts) for cup progress, [formations.ts](src/formations.ts) for formations and [presentation.ts](src/presentation.ts) for presentation. Browser preference keys start with `sd.`.

### Audio and visual assets

- Match effects (`sound.*`) were created for the game with ElevenLabs.
- The Turkish (`voice.*`) and English (`voice-en.*`) commentary packs contain 1,024 and 1,042 clips respectively. The first 1,880 clips come from the developer's earlier football game. This release adds 186 clips. See [voice credits](public/assets/voice-credits.txt).
- The logo is in `brand/logo.png`. The six pitchside and upper-stand ads (`sponsors/*.svg`) are Volosoft trademarks. The permission to display them in this game does not extend to other uses. See [sponsor credits](public/assets/sponsors/CREDITS.md).
- These are static files under `public/assets`. Playing requires no external audio service or API key. If match effects fail to load, synthesized sounds take over. If commentary fails, play continues without it.
- `art/build_sound.py` packs match effects and `art/pack_commentary.py` packs commentary from existing recordings. Both require FFmpeg with libopus, and the first also requires NumPy. Source recordings are excluded from the repository.
- `bash art/build_player.sh` builds the players, keepers and hair. `bash art/build_world.sh` builds both stadiums and the pitch. Both write to `public/assets`. You need Blender 5.3 and ImageMagick.
- TORMENTA, FALKEN, MOLEN and MILLBEE use the compact stadium with four steep stands. The other four clubs use the larger oval stadium. See [grounds.ts](src/render/grounds.ts). The game and `art/build_compact.py` both read [compact-data.json](src/render/compact-data.json). Rerun the Blender script after changing its dimensions. Both stadiums load at startup. Changing the home club switches which one is visible.

## Test commands

The TypeScript tools run on Node.js 24.24.0. Most `.mjs` tools need Chrome installed and `npm run dev` running. Set `BASE` to use a different server. Each tool lists its options at the top of its source file. Run entries from the table with `node tools/<filename>` unless a flag is specified below.

Start with a quick check from `game/`.

```sh
npm run typecheck
node tools/match.ts
node tools/bindings.ts
node tools/localplay.ts
```

`node tools/firstkick.mjs` tests a first visit, reload and launch without parallel shader compilation in Chrome, all the way to kickoff with a single Enter press. It reports timings without imposing a speed threshold.

| Topic | Without a browser | In Chrome |
|---|---|---|
| Menus, controls, settings and language | `lobby.ts`, `match.ts`, `clubs.ts` (all eight clubs), `bindings.ts`, `padprofiles.ts`, `preferences.ts`, `languages.ts` | `lobby.mjs`, `options.mjs`, `binds.mjs`, `preferences.mjs`, `languages.mjs` |
| End-to-end matches | | `keys.mjs`, `flow.mjs`, `cup.mjs`, `play.mjs <directory>`, `hitch.mjs` |
| Training | `drills.ts` (all six drills), `retake.ts` (playing from an F8 recording), `givego.ts` (one-twos) | |
| Local multiplayer | `localplay.ts`, `handoff.ts`, `seat.ts`, `mirror.ts`, `partner.ts` (passing to a partner), `idleduel.ts` (challenging a stationary player), `brakeshield.ts` (braking and shielding under pressure) | `localpad.mjs` |
| Online play | `realtimetest.mjs` (Supabase pairing, consent and relay fallback), `roomtest.mjs` (rooms, invitations and manual connections), `wireversion.mjs` (version check), `netpad.ts` (P2 controls), `netmatch.ts`, `lockstep.ts`, `lockcheck.ts`, `lockedge.ts` (overhead kick timing), `lockplays.ts`, `simmath.ts` | |
| Assists and player selection | `guides.ts`, `selection.ts`, `next.ts`, `pick.ts`, `staywith.ts` | `guides.mjs` |
| Passing, control and runs | `pass.ts`, `passspeed.ts`, `touch.ts`, `trap.ts`, `chestreach.ts` (how far a chest gets for a ball that drops past), `runs.ts`, `room.ts`, `wing.ts`, `offer.ts`, `choices.ts`, `decisions.ts` (short decision scenarios, or full matches with `--matches`), `weave.ts`, `aimpass.ts`, `dummy.ts`, `switchplay.ts`, `wingnext.ts` (the next decision after the computer is shut in on a wing), `outlet.ts` and `layback.ts` (short support for a pressed player, in midfield and on the wing near goal), `breakout.ts` (escaping a double press and the receiver's next move), `pairpress.ts` (response to two teammates pressing together, without affecting other players) | |
| Shooting and aerial play | `finishing.ts`, `aim.ts`, `kickangles.ts`, `shotmap.ts`, `diagonal.ts`, `flankshot.ts`, `air.ts`, `reflex.ts`, `brush.ts`, `dupe.ts`, `headplay.ts`, `crossduel.ts` (a header against an overhead kick), `headtiming.ts` (when a person's press for a high ball counts as well timed), `headswitch.ts` (whose timing it is after a player switch or a canceled press) | |
| Tricks and challenges | `skillmove.ts`, `duelprobe.ts`, `duels.ts`, `clash.ts`, `pressduel.ts`, `contest.ts`, `reaction.ts`, `fairplay.ts`, `shoulderplay.ts`, `blockcarry.ts` (dribbling past a defender blocking a shot) | |
| Corners and free kicks | `corner.ts`, `lastcorner.ts` (keeper up for a late corner), `freekick.ts` | |
| Keepers and penalties | `penalties.ts`, `penread.ts`, `penstance.ts`, `distribution.ts`, `rebounds.ts`, `afterparry.ts`, `besidekeeper.ts` (getting round a keeper on the ground from close range), `secondball.ts`, `ownline.ts` (defender tracking back to the goal line), `miss.ts`, `freearm.ts` (the keeper's other arm in a dive that misses), `closing.ts`, `cover.ts`, `reach.ts`, `keepertouch.ts` (keeper touches and wrong-footing on 12–25 m shots against a previous build) | |
| Goals and pitch boundaries | `inside.ts`, `perimeter.ts` | |
| Balance, tactics and rules | `beginner.ts 24`, `levels.ts`, `rally.ts`, `midfield.ts`, `balance.ts`, `human.ts`, `tempo.ts`, `pace.ts`, `shape.ts`, `cards.ts`, `whistles.ts`, `lastattack.ts` (last chance), `kickoff.ts` | |
| Audio and commentary | `commentator.ts`, `phrases.ts`, `timing.ts`, `latecall.ts`, `variety.ts`, `evenpace.ts`, `finalword.ts`, `verdict.ts`, `advantage.ts`, `breakaway.ts`, `solo-call.ts`, `wallvoice.ts`, `walltime.ts`, `savewood.ts`, `terrace.ts` | `sound.mjs` |
| Match statistics | `passcount.ts`, `credited.ts`, `bookings.ts` | |
| Analysis, F8 and goal video | `analysis.ts`, `territory.ts` (pages 2 and 3), `marks.ts`, `capture.ts`, `tails.ts` | `insight.mjs`, `marks.mjs`, `video.mjs`, `tails.mjs` |
| Ceremonies and movement | `bow.ts`, `contacts.ts 6`, `steady.ts`, `reel.ts` (play of the match and highlights) | `parade.mjs`, `snaps.mjs`, `gait.mjs`, `contact.mjs`, `motion.mjs`, `bench.mjs` |
| Graphics | `expressions.ts`, `turf.ts`, `supporters.ts`, `tifo.ts` (crowd card displays and scarves), `daylight.ts`, `netlook.ts` (net appearance and shadows on the grass), `woodwork.ts` (posts, ropes and ties) | `line.mjs`, `pops.mjs`, `film.mjs`, `acts.mjs`, `goal.mjs`, `sets.mjs`, `shots.mjs`, `faces.mjs`, `looks.mjs` |

### Tests that need TypeScript transformation

The following tools cover cameras, stands, replays, celebrations, animation, keeper movement, goal-line incidents, sprints, shoulder contact, loose balls, club parity, off-ball positioning, highlights, input timing during turnovers, long low crosses and slide tackles. Use the extra Node flag shown below. Without it, `miss.ts` skips its goal ceremony checks and `skillmove.ts` skips its skeleton checks.

```sh
node --experimental-transform-types tools/framing.mjs
node --experimental-transform-types tools/highlights.mjs
node --experimental-transform-types tools/parade.ts
node --experimental-transform-types tools/tracking.ts
node --experimental-transform-types tools/goalline.ts
node --experimental-transform-types tools/netreturn.ts
node --experimental-transform-types tools/netcam.ts
node --experimental-transform-types tools/goalframe.ts
node --experimental-transform-types tools/keeperframe.ts
node --experimental-transform-types tools/flightview.ts
node --experimental-transform-types tools/secondlook.ts
node --experimental-transform-types tools/samelook.ts
node --experimental-transform-types tools/far.ts
node --experimental-transform-types tools/lens.ts
node --experimental-transform-types tools/cheer.ts
node --experimental-transform-types tools/retrieve.ts
node --experimental-transform-types tools/throwpose.ts
node --experimental-transform-types tools/brace.ts
node --experimental-transform-types tools/plant.ts
node --experimental-transform-types tools/cutball.ts
node --experimental-transform-types tools/glide.ts
node --experimental-transform-types tools/stride.ts
node --experimental-transform-types tools/trapclock.ts
node --experimental-transform-types tools/thanks.ts
node --experimental-transform-types tools/skillmove.ts
node --experimental-transform-types tools/sprintprobe.ts
node --experimental-transform-types tools/jostle.ts
node --experimental-transform-types tools/rescue.ts
node --experimental-transform-types tools/headsave.ts
node --experimental-transform-types tools/headform.ts
node --experimental-transform-types tools/facelight.ts
node --experimental-transform-types tools/kitform.ts
node --experimental-transform-types tools/refkit.ts
node --experimental-transform-types tools/handfit.ts
node --experimental-transform-types tools/grandstand.ts
node --experimental-transform-types tools/grounds.ts
node --experimental-transform-types tools/refinshot.ts
node --experimental-transform-types tools/savecut.ts
node --experimental-transform-types tools/reel.ts
node --experimental-transform-types tools/reelchoice.ts
node --experimental-transform-types tools/fairclubs.ts
node --experimental-transform-types tools/sharedspace.ts
node --experimental-transform-types tools/stealpress.ts
node --experimental-transform-types tools/turnoverintent.ts
node --experimental-transform-types tools/longcross.ts
node --experimental-transform-types tools/tackleboot.ts
node --experimental-transform-types tools/slideprobe.ts
node --experimental-transform-types tools/storytouch.ts
node --experimental-transform-types tools/storywood.ts
node --experimental-transform-types tools/storywhy.ts
```

### Choosing a regression test

- **Players.** `headform.ts` checks the packed head meshes, including triangle counts, eyes, ears, facial hair and hairlines. Run it after changing `art/body.py`, `art/build_player.py` or `src/player/visage.ts`. `kitform.ts` checks hands, gloves, boots and garment edges. It compares the laces, wristbands and palms in `src/player/cloth.ts` with the sculpt. `handfit.ts` checks thumb skin weights and whether hands holding the head make contact with every hairstyle. Run it after changing hands, heads or hair.
- **Lighting.** `facelight.ts` compares the scorer's face, eye and hair lighting at pitch level at night against the previous lighting, point by point. It also verifies that daylight, the match camera and tight portraits stay unchanged. Run it after changing `fill` in `visage.ts` or the hair lighting.
- **Officials.** `refkit.ts` checks the underarm color, the simple silhouette at a distance, the card coming out of the chest pocket and the absence of a back number. Pass a previous checkout directory to compare all club kits against that version.
- **Stadiums.** `grounds.ts` checks club assignments, switching between stadiums and the compact stadium with cameras, crowd and lighting. It requires the built asset pack.
- **Slide tackles.** `tackleboot.ts` enforces the limits. `slideprobe.ts` reports the worst examples for inspection.
- **Keeper visibility in replays.** `flightview.ts` checks whether the diving keeper's legs obscure the head or outstretched glove. It compares the same goal against camera selection that ignores the dive. Run it after changing `src/game/highlight.ts`, `src/game/story.ts` or keeper dive clips. `secondlook.ts` checks just the second angle. If it hides the dive, the camera should move to a clear angle distinct from the first. Otherwise it should stay put.
- **Camera performance.** `samelook.ts` checks that discarding candidate angles before rendering leaves the chosen shots unchanged. After a performance-only change, pass a previous checkout directory to compare every angle bit for bit and see the work and time for both versions.
- **Replay events.** `storytouch.ts` uses hand-built scenarios to check that replays credit real touches and avoid inventing others. `storywood.ts` uses the game's physics to fire hundreds of shots near a post and distinguish goals that clip the woodwork from clean finishes. Run it after changes to `src/game/mouth.ts` or `Sim.moveBall`. `storywhy.ts` prints the match and replay interpretations side by side for goals involving rebounds or deflections.
- **Formations.** `board.ts` writes the positions to a file. `board.py` draws them.
