# Noname Soccer

**Free 11-a-side arcade football for browsers and Windows.** Eight clubs start on equal terms. Every outfield player has the same abilities and the two keepers are evenly matched.

[Play](https://nonamesoccer.com/play/) · [Website](https://nonamesoccer.com/) · [English trailer](website/media/trailer-en.mp4) · [Turkish trailer](website/media/trailer-tr.mp4) · [Game guide](game/README.md)

![Noname Soccer overhead kick](website/media/share.jpg)

Play a quick match against the computer, take Şimşek through four cup rounds, train, or play a friend. Two players can share a screen on the same side or face off. Play online friendlies between Windows and browser players. Menus and commentary can each be set to English or Turkish.

## Run the game

Use Node.js 24 and npm. A desktop browser with WebGL 2 and hardware acceleration is recommended. All runtime assets are included.

```sh
npm ci --prefix game
npm run dev --prefix game
```

Open [localhost:5180](http://localhost:5180/). Press Enter to start. Use the arrow keys to move, E to sprint, S to pass, W for a through ball, D to shoot and A to cross. On defense, tap D for a challenge, hold it to press, slide with A and switch players with Q. Press F2 in the menu for controls, T for training or F for a friendly. A standard gamepad also works.

### Windows desktop

With the game dependencies installed, run `npm ci --prefix desktop` and `npm run desktop:dev` from the project root. The desktop app includes the full game for offline play. F11 or Alt+Enter toggles full screen. See [Windows packaging and tests](desktop/README.md) for the portable ZIP and Microsoft Store build.

## Project layout

| Path | Purpose |
| --- | --- |
| [game/](game/) | TypeScript, Three.js, match simulation, game art, audio and developer tools |
| [desktop/](desktop/) | Electron shell, Windows packaging and offline tests |
| [play/](play/) | Generated static game, committed for direct hosting |
| [website/](website/) | Site generator, seven locales, media and trailer captions |
| [rooms/](rooms/) | Online setup, TURN credential function and rate limits |
| [tools/](tools/) | Build, release checks and local preview |
| `_site/` | Ignored Pages output containing the website and `/play/` |

## Build and test

After installing game dependencies, run these commands from the repository root.

```sh
npm run build
npm test
npm run preview
```

The build replaces `play/` with the current game and assembles `_site/`. Make game changes in `game/`, then commit the updated `play/` alongside them. For website changes alone, `npm run site` reuses the existing export. Preview the site at [127.0.0.1:5190](http://127.0.0.1:5190/) with the local room service. Serve the files over HTTP. A direct file open cannot load all modules or game assets.

The release checks cover local links, language pages, included assets, game languages, room protocol, saved moments and synchronized play. Use two browser windows to test a friendly locally. The [online guide](rooms/README.md) covers production pairing and relay tests.

## Official hosting

GitHub Pages serves the contents of `_site/` at the site root. The workflow builds and tests pull requests. Only the official repository publishes from `main`. The official game uses Supabase Realtime for short codes and Cloudflare TURN for relaying traffic when necessary. See the [release checklist](RELEASING.md) for authorized deployments.

## Contributing

[Open or join a GitHub issue](https://github.com/hikalkan/noname-soccer/issues) and wait for a maintainer to approve the proposed change before starting development. Keep matches quick and fair, test your changes and include the results in your pull request. See the [contribution guide](CONTRIBUTING.md) for examples, testing instructions and contribution terms.

## License

Copyright © 2027 Halil İbrahim Kalkan. The original code and documentation are available under the [Noname Soccer Source Available License 1.0](LICENSE).

You can study the code, play and experiment locally, fork the repository and contribute changes. Publishing or hosting a separate version, distributing the code outside the contribution process or using it commercially requires prior written permission, even if you change the name or replace the graphics. You can share your gameplay footage and link to the [official game](https://nonamesoccer.com/play/).

See [ASSETS.md](ASSETS.md) for separate rights and credits for game media, fonts, sponsor marks and third-party software.
