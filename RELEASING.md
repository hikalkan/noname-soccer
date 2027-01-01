# Official release checklist

These steps are for authorized releases of Noname Soccer. For local testing and pull requests, see [CONTRIBUTING.md](CONTRIBUTING.md).

1. Use Node.js 24. Install the pinned dependencies with `npm ci --prefix game`. Keep deployment credentials outside the checkout.
   For every game change, increment the patch version once with `npm version patch --no-git-tag-version` inside `game/` unless the maintainer specifies a different version. Website or documentation changes alone do not require a game version bump. Commit the package manifest and lockfile along with the rebuilt export. Settings and the website footer both read the version from `game/package.json`.
2. Review the [asset notices](ASSETS.md), domain, privacy information, sponsor rights and included speech and media before each release. Remove any local `VITE_ROOMS_URL` override.
3. From the root, run `npm run build` and `npm test`. Review `git status` and include regenerated `play/`. Keep raw match captures, original audio takes, delivery masters, local caches and signed links out of Git.
4. Run `npm run preview`. Try a match, both trailers and captions, each commentary sample, touch-size layouts, the gallery, gamepad controls and two browser windows. Check that only the site and playable game are in `_site/`.
5. Verify the existing [Supabase and Cloudflare connection](rooms/README.md). Pages publishes the client only. Check an open, join, kickoff and rematch between two computers. Test the Internet option between different networks.
6. After release approval, merge into `main`. The Pages workflow builds from source and uploads `_site/`. Check the domain, HTTPS, localized pages, media seeking, game boot and a two-device friendly on production.
7. When publishing a GitHub release, tag the verified commit as `v<version>` using the exact version from `game/package.json`. Include the playable link and describe player-facing changes in English.
8. For a Windows release, follow the [desktop checklist](desktop/README.md). Build the ZIP and MSIX from this same commit. Keep binaries in `artifacts/`. Check the existing Store product identity, listing and hardware support before creating a submission.
9. The promotional site serves its own MP4 files with WebVTT captions. Deliver the separate high-bitrate masters to stores and the social encodes to social platforms. Do not commit these extra encodes to the repository.
10. For Steam, follow the [Windows depot guide](desktop/steam/README.md). Verify the build ID on the default branch, launch the installed game from the Steam library and check the release dashboard. Public launch is a separate decision.
