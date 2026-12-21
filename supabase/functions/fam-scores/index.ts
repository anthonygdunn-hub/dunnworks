// Dunn Hub — Scores. Proxies football-data.org so the API key never reaches the browser,
// and caches every answer in fam_scores_cache so the free plan's 10 calls a minute is never hit.
// Only signed-in Dunn Hub members (fam_members) can call it.
// Secret needed: FOOTBALL_DATA_KEY. Upgrading to a paid live plan only needs a new key.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.football-data.org/v4";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const FREE = ["PL", "ELC", "CL", "EC", "WC", "BL1", "SA", "PD", "FL1", "DED", "PPL", "BSA"];
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const isDate = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const LIVE = new Set(["IN_PLAY", "PAUSED", "LIVE"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // who's asking: must be a signed-in family member
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  const email = u?.user?.email?.toLowerCase();
  if (!email) return json({ error: "Sign in to Dunn Hub first" }, 401);
  const { data: m } = await admin.from("fam_members").select("email").eq("email", email).maybeSingle();
  if (!m && email !== "info@dunnworks.io") return json({ error: "Not on the family list" }, 403);

  const key = Deno.env.get("FOOTBALL_DATA_KEY");
  if (!key) return json({ error: "no_key" });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty */ }
  const kind = String(body.kind || "");
  const today = new Date().toISOString().slice(0, 10);
  let path = "", ckey = "", ttl = 300;

  if (kind === "day") {
    const d = isDate(body.date) ? String(body.date) : today;
    const next = new Date(d + "T00:00:00Z"); next.setUTCDate(next.getUTCDate() + 1);
    path = `/matches?dateFrom=${d}&dateTo=${next.toISOString().slice(0, 10)}`;
    ckey = "day:" + d;
    ttl = d === today ? 120 : d < today ? 6 * 3600 : 3600;
  } else if (kind === "table") {
    const c = String(body.comp || "PL");
    if (!FREE.includes(c)) return json({ error: "That competition isn't on the free plan" }, 400);
    path = `/competitions/${c}/standings`; ckey = "table:" + c; ttl = 1800;
  } else if (kind === "team") {
    const id = Number(body.team);
    if (!Number.isInteger(id) || id <= 0) return json({ error: "Bad team" }, 400);
    const from = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
    const to = new Date(Date.now() + 75 * 864e5).toISOString().slice(0, 10);
    path = `/teams/${id}/matches?dateFrom=${from}&dateTo=${to}`; ckey = "team:" + id; ttl = 600;
  } else if (kind === "teams") {
    const c = String(body.comp || "PL");
    if (!FREE.includes(c)) return json({ error: "That competition isn't on the free plan" }, 400);
    path = `/competitions/${c}/teams`; ckey = "teams:" + c; ttl = 7 * 86400;
  } else {
    return json({ error: "Unknown request" }, 400);
  }

  const { data: hit } = await admin.from("fam_scores_cache").select("data, fetched_at").eq("key", ckey).maybeSingle();
  if (hit) {
    const age = (Date.now() - new Date(hit.fetched_at).getTime()) / 1000;
    const live = Array.isArray(hit.data?.matches) && hit.data.matches.some((x: { status: string }) => LIVE.has(x.status));
    if (age < (live ? 60 : ttl)) return json({ ...hit.data, _cached: hit.fetched_at });
  }

  const r = await fetch(API + path, { headers: { "X-Auth-Token": key } });
  if (!r.ok) {
    // rate-limited or down: serve whatever we last had rather than nothing
    if (hit) return json({ ...hit.data, _cached: hit.fetched_at, _stale: true });
    const t = await r.text();
    return json({ error: r.status === 429 ? "Too many requests, try again in a minute" : `football-data.org said ${r.status}`, detail: t.slice(0, 200) }, 502);
  }
  const data = await r.json();
  const now = new Date().toISOString();
  await admin.from("fam_scores_cache").upsert({ key: ckey, data, fetched_at: now });
  return json({ ...data, _cached: now });
});
