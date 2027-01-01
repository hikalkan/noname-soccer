# Noname Soccer for Windows

The Electron app uses the same Vite build and version as the browser game. It includes the pitch, stadium, players, music, commentary and menus. The cup, training, quick matches and local multiplayer work offline. A private friendly can connect desktop and browser players with compatible game rules. Share the code to join from the app, or open the invitation in a browser.

## Run from source

Use a Windows x64 PC with Node.js 24, npm and WebGL 2 support. Run these commands from the repository root. Installation and the first packaging run need network access.

```sh
npm ci --prefix game
npm ci --prefix desktop
npm run desktop:dev
```

The game opens full screen on first use. Press **F11** or **Alt+Enter** to switch modes. The window remembers its size and mode. Use **Quit Game** in the main menu or Alt+F4 to exit. F2 opens controls and F3 opens settings. See the [game guide](../game/README.md) for play, recording and network setup.

Local settings, cup progress and saved moments belong to the current Windows user. They are separate from the browser and from the previous game engine. The unpacked build uses `%APPDATA%\Noname Soccer`. The Store can redirect this location into package storage. Use F7 to enable goal recording and the pause or results screen to save a WebM video. Mark a moment with F8 and export it from the saved list as JSON. A Windows save dialog lets you choose the destination.

## Build and verify

```sh
npm run build
npm test
npm run desktop:test
npm run desktop:msix
```

For a standalone ZIP only, run `npm run desktop:windows` instead of the last command. Install the Windows SDK with the x64 MakeAppx tool to build the MSIX. Windows PowerShell and tar.exe are also used. No certificate, signing key or Store account is needed to build. Run these commands sequentially, since each build refreshes the same staging folder.

- `desktop:test` runs the real Electron runtime with a disposable profile. It exercises offline start, language persistence, the window shortcuts, a virtual standard controller, keyboard input, WebGL, audio samples, goal capture and saved moments. It redirects test downloads into the temporary profile.
- The packaging step runs the final executable in a fresh profile and checks for a secure game window, a loaded lobby and WebGL 2. A failed startup stops packaging.
- Output goes to `artifacts/desktop/<version>/`. Share the portable `NonameSoccer-<version>-windows-x64.zip` only after approval. Extract all files together and run `NonameSoccer.exe`. There is no built-in updater.
- `NonameSoccer_<version>.0_x64.msix` is the unsigned Microsoft Store upload. Its last version field is zero. Check the files against `SHA256SUMS.txt` after transferring them. Never commit binaries, credentials, private test data or Store downloads.

For Steam, run `npm run desktop:steam`. The [Steam release guide](steam/README.md) describes the separate depot, optional store media, upload and verification steps.

## Packaging model

`game/package.json` is the version source. The builder compiles the game directly, stages the production assets in an ASAR archive and includes the required licenses. The sandboxed renderer uses `nsoccer://game/` and has no Node integration or privileged bridge. There is no local HTTP server. Online rooms use the same public configuration as the official website. Do not put any privileged keys in the application. Keep the approved service endpoints and the shell content policy in sync.

## Release checklist

1. Follow [the release guide](../RELEASING.md). Check both languages, a real controller, first launch offline, suspend and resume, video export, window modes and an online rematch. Test the ZIP after extracting it to a different directory.
2. Compare `windows/AppxManifest.xml` with the existing **Noname Soccer** product in Partner Center. Retain the exact identity, publisher, executable and application ID. Preserve the Store product ID `9PKRVX0L5R3S`. For this release the payload is x64. Review supported architectures and minimum Windows version in the package analysis.
3. Use the existing product's update flow. Review the [English](windows/store/en-US.md) and [Turkish](windows/store/tr-TR.md) listing text, store media, privacy and [reviewer instructions](windows/store/certification.md). Recheck other existing localizations for retired features.
4. In a test flight, verify a Microsoft-signed clean install and an update from the published version. Test launch from Start, saved preferences, updates and uninstall. Follow the Store certification process before making the update public. Local unpacking and development registration cannot verify Microsoft signing or delivery.
