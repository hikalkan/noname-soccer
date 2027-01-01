# Saved moments (F8)

[Game guide](../README.md) · [Play from a recording](../README.md#replay-a-saved-moment)

Press **F8** during a match or choose **Mark this moment** from the pause menu. On a gamepad, move one step left from **Resume**. The game pauses and captures the previous 20 seconds.

| Action | Keyboard or mouse | Gamepad |
| --- | --- | --- |
| Save with a note | Type your note and press Enter | Choose **Save** and press A |
| Save without a note | Esc | **Save without note** |
| Return without saving | **Discard** | B |
| Watch, download or delete recordings | **Saved moments** | **Saved moments** |

When you open the note editor with F8, gamepad input is ignored until you finish editing. During a goal replay the mark refers to the frame on screen. Opening the editor from the pause menu returns you to that menu.

Your browser keeps the latest 24 recordings locally. Use **Download** to share one or keep it longer. If the browser cannot save a recording, the game explains what happened and offers a download. Nothing is uploaded automatically. Review your note before sharing a file.

## Open a downloaded file

Run the commands from `game/`. Substitute the name of your downloaded file for `moment.json`.

```sh
node tools/marks.ts moment.json --en
node tools/marks.ts moment.json --en --an -1.5
```

The first command validates the file, describes the marked moment in English and writes a standalone `moment.html` board beside the recording. You can open it offline. The second command reports on the frame 1.5 seconds before the mark. Omit `--en` for Turkish.

On the board, press Space to play or pause. Use ← and → to step a frame at a time, or hold Shift to step ten frames. M returns to the mark, R changes speed, F switches to a closer view and K shows the match camera's field of view. Click a player to inspect their data. Drag the timeline below the pitch to follow ball height and events.

## Recording format

Each simulation step at 60 Hz stores 611 values, including positions, velocities, directions and states for the ball, all 22 players and the officials. The recording also captures possession, intended receivers, kicks, score, clock, both players' gameplay inputs and the match camera. The file contains lineups, events, seed, difficulty and game version. Only gameplay input is sampled. The file includes a note if you save one, but it does not record the keystrokes used to type it.

The board displays recorded values without recalculating the simulation. You can still watch the same play after changes to game physics. Taking over on the pitch starts a new attempt from a saved situation.

The reader checks format, size, checksum and frame order. If validation fails, it rejects the file and explains why. The checksum detects corruption but cannot authenticate the sender.

When changing the meaning of an existing column, increment `VERSION` in [format.ts](../src/marks/format.ts). For an additive change, keep the version and make sure `NEED` still includes only the previously required columns. See [film.ts](../src/marks/film.ts) for the column definitions.

## Tests

Run the recording, file, note editor and tactical board checks without a browser.

```sh
node tools/marks.ts
```

With Chrome installed and the development server running, run the browser test. The screenshot directory argument is optional. Set `BASE` if the server uses a different URL.

```sh
node tools/marks.mjs
node tools/marks.mjs screenshots
```
