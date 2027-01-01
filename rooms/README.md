# Signaling for online friendlies

The Worker connects two players by room code. It accepts JSON POST requests at `/api/rooms` and answers CORS preflights for allowed origins. A Durable Object holds the connection messages for one code. The match itself runs over WebRTC between the browsers.

- The host receives an eight-character room code and a private key. Only one guest may join.
- A room waits for up to ten minutes. Once joined, the players have up to 90 seconds to exchange their connection cards. Closing or expiring a room removes the stored messages.
- Room codes, keys and cards stay out of request URLs. Do not log request bodies. Keep rate limits, expiry checks and input size limits in place.
- Internet mode requires both players' agreement. Public STUN servers help establish a route. Some networks require a TURN relay. The Worker does not provision one, so those connections can fail.

## Local development

```sh
npm ci
npm test
npm run dev -- --var ORIGINS:http://127.0.0.1:5190
```

Run from `rooms/`. Tests start a local Worker and exercise simultaneous joins, room closure, exchanging the two cards and error handling. The local server listens at `http://127.0.0.1:8787/api/rooms`. To test the Worker with the site, set `VITE_ROOMS_URL` to this address **before** building the game and running the root preview. Unset the variable and rebuild before committing `play/`.

The normal development and preview servers use the in-memory Node implementation in [game/tools/rooms.mjs](../game/tools/rooms.mjs). They work without a Cloudflare account. To run that implementation on another host behind a reverse proxy, see the environment variables in that file.

## Production setup

The project uses the custom domain `rooms.nonamesoccer.com` and allows requests from `https://nonamesoccer.com` and `https://www.nonamesoccer.com`. Review the domain, origin list, rate limit namespaces and migration in [wrangler.jsonc](wrangler.jsonc) for your account. Deploy from a Cloudflare account that controls the relevant zone and can create the Worker and SQLite-backed Durable Object. An existing custom domain or DNS record on that hostname may need attention before deployment.

After authorization, run `npm run deploy` in this directory. Test the custom domain from an allowed origin with two devices before announcing online support. A successful Pages build says nothing about the availability of the separate signaling service. Never commit credentials.
