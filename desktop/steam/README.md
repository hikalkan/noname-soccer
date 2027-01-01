# Noname Soccer on Steam

The Windows x64 build uses the same game version and Electron shell as the Microsoft Store edition. Steam installs the unpacked game and launches `NonameSoccer.exe` from the install directory. No Steamworks SDK, separate login or running web server is required to build the game.

## Build from the repository root

Use Windows x64 and Node.js 24. Follow the [desktop prerequisites](../README.md) and keep `VITE_ROOMS_URL` unset.

```powershell
npm ci --prefix game
npm ci --prefix desktop
node --test desktop/steam/depot.test.mjs
npm run desktop:test
npm run desktop:steam
```

The packager runs the executable in a clean profile and checks the lobby and WebGL 2. The output folder is `artifacts/steam/<version>/`. Only `NonameSoccer-win32-x64/` goes into the Windows depot. The VDFs, temporary app sources, upload logs and any store media remain alongside it.

## SteamPipe

For authorized maintainers of App 5825080, Windows depot 5825081. Keep the Steam client tools, login details and Steam Guard data outside the checkout. Use a local SteamCMD installation and set `STEAMCMD` to the path of the executable and `STEAM_USER` to the authorized account name in your shell. Authenticate interactively.

```powershell
$version = (Get-Content -Raw game/package.json | ConvertFrom-Json).version
$dir = (Resolve-Path "artifacts/steam/$version").Path
& $env:STEAMCMD +login $env:STEAM_USER +run_app_build "$dir/preview_5825080.vdf" +quit
```

Check the preview for the right folder, file count, size and depot. Once approved, upload the same files.

```powershell
& $env:STEAMCMD +login $env:STEAM_USER +run_app_build "$dir/app_build_5825080.vdf" +quit
```

1. Record the new build ID and the previous default build ID for rollback. Neither script assigns a branch.
2. In Steamworks, open SteamPipe → Builds. For a prerelease update, select `default` on the new build, preview the depot changes and confirm the intended build ID. An update to `default` on a released game reaches existing players immediately.
3. Start or reconnect the desktop Steam client after SteamCMD finishes. Install or update the game from the library using the default version. Check the version under F3, start a match and play through Steam for at least five minutes. Quit normally and verify the game build checklist in Steamworks.
4. Check the page, availability, languages and launch options. Assigning the default build does not launch the game to the public. Use the separate release action only when the launch is approved.

## Optional store media

After packaging, `npm run desktop:steam:media` uses Chrome, FFmpeg on PATH, the project logo, captions and the local release masters. Supply the following under `artifacts/`.

- `Art/` with 1920×1080 PNG captures named `Gameplay-EN`, `Gameplay-TR`, `Overhead`, `Save`, `Tackle`, `Snow`, `Goal`, `Celebration`, `Bicycle` and `Cup`.
- `Store/Noname-Soccer-EN-1080p60.mp4` and `Store/Noname-Soccer-TR-1080p60.mp4`. The poster frame is selected for the one-minute trailers. Review the frame when replacing either master.

Review `artifacts/steam/<version>/Store/` before uploading. Use the capsule, library, icon, screenshot and trailer groups in their corresponding editor sections. The Extras folder contains the Turkish gameplay alternative, page background, poster frames and captions. Keep the masters, generated files and Steam records out of Git.
