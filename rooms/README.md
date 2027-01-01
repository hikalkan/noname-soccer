# Online friendlies

The official game uses the existing Supabase project and Cloudflare TURN app. Updating GitHub Pages does not require deploying a Worker, changing DNS or rotating any keys.

## How it works

1. The host opens an eight-character room for up to ten minutes. Both browsers join a dedicated Supabase Realtime Broadcast channel. The room code stays out of the channel name. The clients use it to encrypt the setup messages with Web Crypto. Only share an invitation with the intended player.
2. The first guest who accepts the host's connection mode takes the seat. Internet mode requires both players to opt in. Each browser then requests temporary ICE servers from the Supabase `turn` function. Same-network rooms still use Realtime to meet, with no STUN or TURN request.
3. The guest sends an offer and the host answers. Once WebRTC connects, both leave Realtime. Match inputs and rematches use the data channel. WebRTC prefers a direct route and can relay via Cloudflare. If TURN cannot be provisioned, the game can still attempt a direct connection.
4. Manual cards bypass Realtime and the TURN function entirely. Internet mode with manual cards uses public STUN.

## Configuration

The public client settings in [online.json](../game/src/net/online.json) contain the project URL and an `sb_publishable_` key. Cloudflare credentials and the Supabase service role belong exclusively in the function environment. Never put them in a Vite variable, the public configuration or the build.

For a separate deployment [authorized in writing](../LICENSE) using Supabase, replace the official hostnames in [meet.ts](../game/src/net/meet.ts) and the two public settings with your own. Serve over HTTPS. Enable Realtime public channels and verify that database policies protect your data. Apply [turn_guard.sql](supabase/sql/turn_guard.sql) in your own project and set the function secrets `CF_TURN_KEY_ID` and `CF_TURN_API_TOKEN`. Deploy the [turn function](supabase/functions/turn/index.ts) from this folder with `supabase functions deploy turn --no-verify-jwt`. It accepts anonymous game clients. Configure the rate limits for your traffic and monitor usage. The supplied guard limits requests to 20 per IP per hour and 1,000 per day in total. The next request clears IP and timestamp records older than one day.

For local development, Vite and the root preview include [the Node room service](../game/tools/rooms.mjs). Other hosts use `api/rooms` relative to the game page by default. Set `VITE_ROOMS_URL` at build time to override the HTTP endpoint. Local tests do not require a Supabase or Cloudflare account.

## Release checks

- Run `npm test` at the repository root after building. Offline checks cover admission, competing joins, cancellation, ICE filtering and the match simulation.
- On the official site, press F and open a room in Internet mode. In a second browser, enter the code and accept Internet mode. Check both participants receive TURN credentials, start a match, finish both halves and request a rematch.
- For a relay test, use a test browser that forces the WebRTC relay policy. Confirm that the selected candidate pair uses relay on both ends. Repeat under normal policy, then check that a same-network room makes no TURN request. Keep the game build unchanged during these tests.
