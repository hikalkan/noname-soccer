# Noname Soccer

**Free 11-a-side arcade football for the browser.** Eight clubs start on equal terms. Every outfield player has the same abilities and the two keepers are evenly matched.

[Play](https://nonamesoccer.com/play/) · [Website](https://nonamesoccer.com/) · [English trailer](website/media/trailer-en.mp4) · [Türkçe fragman](website/media/trailer-tr.mp4) · [Türkçe oyun kılavuzu](game/README.md)

![Noname Soccer overhead kick](website/media/share.jpg)

Play a quick match against the computer, take Şimşek through four cup rounds, train, or play a friend. Two players can share a screen on the same side or face off. Online friendlies connect two browsers. Menus and commentary can each be set to English or Turkish.

## Run the game

Use Node.js 24 and npm. A desktop browser with WebGL 2 and hardware acceleration is recommended. All runtime assets are included.

```sh
npm ci --prefix game
npm run dev --prefix game
```

Open [localhost:5180](http://localhost:5180/). Press Enter to start. Use the arrow keys to move, E to sprint, S to pass, W for a through ball, D to shoot and A to cross. On defense, tap D for a challenge, hold it to press, slide with A and switch players with Q. Press F2 in the menu for controls, T for training or F for a friendly. A standard gamepad also works.

## Project layout

| Path | Purpose |
| --- | --- |
| [game/](game/) | TypeScript, Three.js, match simulation, game art, audio and developer tools |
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

## Hosting

GitHub Pages serves the contents of `_site/` at the site root. Use GitHub Actions as the Pages source. The workflow builds and tests pull requests. It publishes only from `main`. The official game uses Supabase Realtime for short codes and Cloudflare TURN for relaying traffic when necessary. The existing services run independently of Pages. See [release steps](RELEASING.md) for the launch sequence.

For a game-only deployment, copy `play/` to a static HTTP host. Configure a room service for short codes or exchange connection cards manually. Set `VITE_ROOMS_URL` at build time for a custom signaling URL. On a fork, replace the website domain, analytics property, project links and branded material with your own.

## Contributing

Include the relevant test results with a change. For gameplay or rendering issues, a saved moment, the controls used, the browser and a screenshot can help reproduce the problem. Never share private room codes or connection cards publicly.

## License

Original code is under the [MIT license](LICENSE), copyright © 2027 Halil İbrahim Kalkan. See [ASSETS.md](ASSETS.md) for the separate rights and credits for game media, fonts, sponsor marks and third-party software.
