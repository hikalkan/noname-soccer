// TURN relay credentials for online 1v1. The game asks
// for them after both players choose Internet; Cloudflare's TURN key stays here, the reply holds only short-lived
// credentials. Secrets: CF_TURN_KEY_ID, CF_TURN_API_TOKEN (Cloudflare dashboard > Realtime > TURN).
// Each request first passes turn_allow (supabase/sql/turn_guard.sql: per-IP hourly and daily
// limits); a refusal is a 429 and the game plays on STUN only.
// Deploy: supabase functions deploy turn --no-verify-jwt (the publishable key is not a JWT).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, accept, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Longer than a match plus a few rematches on one connection; a leaked credential dies with it.
const TTL_S = 2 * 3600;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

async function allowed(ip: string): Promise<boolean | string> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return "guard is not configured";
  const r = await fetch(`${url}/rest/v1/rpc/turn_allow`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_ip: ip }),
  });
  if (!r.ok) return `guard ${r.status}`;
  return (await r.json()) === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const keyId = Deno.env.get("CF_TURN_KEY_ID");
  const token = Deno.env.get("CF_TURN_API_TOKEN");
  if (!keyId || !token) return json({ error: "TURN is not configured" }, 503);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const ok = await allowed(ip);
  if (typeof ok === "string") return json({ error: ok }, 503);
  if (!ok) return json({ error: "too many requests" }, 429);
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl: TTL_S }),
  });
  if (!r.ok) return json({ error: `cloudflare ${r.status}` }, 502);
  const body = await r.json();
  return json({ iceServers: body.iceServers ?? [] });
});
