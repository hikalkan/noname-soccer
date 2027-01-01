# Release checklist

1. Use Node.js 24. Install the pinned dependencies with `npm ci --prefix game` and `npm ci --prefix rooms`. Keep deployment credentials outside the checkout.
2. Review the [asset notices](ASSETS.md), domain, privacy information, sponsor rights and included speech and media before making a public fork or distribution. Remove any local `VITE_ROOMS_URL` override.
3. From the root, run `npm run build`, `npm test` and `npm test --prefix rooms`. Review `git status` and include regenerated `play/`. Keep raw match captures, original audio takes, delivery masters, local caches and signed links out of Git.
4. Run `npm run preview`. Try a match, both trailers and captions, each commentary sample, touch-size layouts, the gallery, gamepad controls and two browser windows. Check that only the site and playable game are in `_site/`.
5. For the official launch, set up [the room service](rooms/README.md) separately. Check an open, join, kickoff and rematch between two computers. Test the Internet option between different networks.
6. After release approval, merge into `main`. The Pages workflow builds from source and uploads `_site/`. Check the domain, HTTPS, localized pages, media seeking, game boot and a two-device friendly on production.
7. The promotional site serves its own MP4 files with WebVTT captions. Deliver the separate high-bitrate masters to stores and the social encodes to social platforms. Do not commit these extra encodes to the repository.
