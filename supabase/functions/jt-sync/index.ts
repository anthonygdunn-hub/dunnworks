// jt-sync: back end for Job Town (dunnworks.io/shyla and /stanley).
//   pair        { code, kid }                -> swaps a 6-digit code made in Dunn Hub for a device token
//   log         { token, events[], usage, stars } -> stores activity; adds a fam_stars star for each new sticker
//   room_create { token }                    -> 4-digit play-together code
//   room_join   { token, code }
//   room_poll   { token, code, after }       -> new messages from the other iPad
//   room_send   { token, code, kind, payload }
//   weekly      {}                           -> weekly email; x-cron header (fam_private.cron) or a Dunn Hub member's JWT
// Deploy with verify_jwt = false: the iPads have no user login, they authenticate with their device token.
// Secrets: RESEND_API_KEY, NOTIFY_FROM, JT_WEEKLY_TO (default anthonygdunn@gmail.com).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const NAMES: Record<string, string> = { shyla: "Shyla", stanley: "Stanley" };
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function sha(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function device(token: unknown) {
  if (typeof token !== "string" || token.length < 30) return null;
  const { data } = await db.from("jt_devices").select("token_hash,kid").eq("token_hash", await sha(token)).maybeSingle();
  if (data) await db.from("jt_devices").update({ last_seen: new Date().toISOString() }).eq("token_hash", data.token_hash);
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.text();
  if (raw.length > 3_000_000) return json({ error: "Too big" }, 413);
  let b: Record<string, any> = {};
  try { b = JSON.parse(raw || "{}"); } catch { return json({ error: "Bad request" }, 400); }

  if (b.action === "pair") {
    const code = String(b.code ?? "").replace(/\D/g, "");
    if (code.length !== 6) return json({ error: "Type the 6-digit code from Dunn Hub." });
    const { data: p } = await db.from("jt_pair").select("*").eq("code", code).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (!p) return json({ error: "That code has run out or is wrong. Make a new one in Dunn Hub." });
    if (b.kid && b.kid !== p.kid) return json({ error: `That code is for ${NAMES[p.kid]}'s iPad. Make one for ${NAMES[b.kid] ?? "this child"}.` });
    await db.from("jt_pair").delete().eq("code", code);
    const token = crypto.randomUUID() + crypto.randomUUID();
    await db.from("jt_devices").insert({ token_hash: await sha(token), kid: p.kid });
    return json({ token, kid: p.kid });
  }

  if (b.action === "weekly") return weekly(req, b);

  const dev = await device(b.token);
  if (!dev) return json({ error: "unlinked" });
  const kid = dev.kid;

  if (b.action === "log") {
    const evs = (Array.isArray(b.events) ? b.events : []).slice(0, 100).map((e: any) => ({
      kid, ts: isNaN(Date.parse(e.ts)) ? new Date().toISOString() : e.ts, kind: String(e.kind ?? "other").slice(0, 20),
      job: e.job ? String(e.job).slice(0, 40) : null, title: e.title ? String(e.title).slice(0, 120) : null, detail: e.detail ?? null,
    }));
    if (evs.length) await db.from("jt_log").insert(evs);
    if (b.stars) {
      const firsts = evs.filter((e: any) => e.kind === "sticker" && e.detail?.first);
      if (firsts.length) await db.from("fam_stars").insert(firsts.slice(0, 10).map((e: any) => ({ kid, delta: 1, reason: `Job Town: ${e.title}`, by: "Job Town" })));
    }
    if (b.usage?.day && /^\d{4}-\d{2}-\d{2}$/.test(b.usage.day)) await db.from("jt_usage").upsert({ kid, day: b.usage.day, mins: Math.min(1440, Math.max(0, Number(b.usage.mins) || 0)) });
    return json({ ok: true });
  }

  if (b.action === "room_create") {
    await db.from("jt_rooms").delete().lt("expires_at", new Date().toISOString());
    for (let i = 0; i < 20; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const { error } = await db.from("jt_rooms").insert({ code, a_kid: kid });
      if (!error) return json({ code });
    }
    return json({ error: "Try again" });
  }

  const code = String(b.code ?? "").replace(/\D/g, "");
  const { data: room } = await db.from("jt_rooms").select("*").eq("code", code).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!room) return json({ error: "That code isn't playing. Check the number on the other iPad." });

  if (b.action === "room_join") {
    await db.from("jt_rooms").update({ b_kid: kid }).eq("code", code);
    return json({ ok: true, partner: NAMES[room.a_kid] });
  }
  const me = NAMES[kid];
  const partnerKid = room.a_kid === kid && room.b_kid ? room.b_kid : room.b_kid === kid ? room.a_kid : room.b_kid ? room.a_kid : null;
  if (b.action === "room_poll") {
    const { data: msgs } = await db.from("jt_msgs").select("id,sender,kind,payload").eq("code", code).gt("id", Number(b.after) || 0).neq("sender", me).order("id").limit(20);
    return json({ ok: true, partner: partnerKid ? NAMES[partnerKid] : null, msgs: msgs ?? [] });
  }
  if (b.action === "room_send") {
    if (!["ring", "report"].includes(b.kind)) return json({ error: "Bad kind" });
    await db.from("jt_msgs").insert({ code, sender: me, kind: b.kind, payload: b.payload ?? {} });
    return json({ ok: true });
  }
  return json({ error: "Unknown action" }, 400);
});

/* ------------------------------------------------------------------ weekly email */
async function weekly(req: Request, b: Record<string, any>) {
  const cron = req.headers.get("x-cron");
  let ok = false;
  if (cron) { const { data } = await db.from("fam_private").select("v").eq("k", "cron").maybeSingle(); ok = !!data && data.v === cron; }
  else {
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
    const user = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });
    const { data } = await user.rpc("fam_is_member"); ok = data === true;
  }
  if (!ok) return json({ error: "Not allowed" }, 403);

  const since = new Date(Date.now() - 7 * 86400000);
  const { data: logs } = await db.from("jt_log").select("*").gte("ts", since.toISOString()).order("ts");
  const { data: use } = await db.from("jt_usage").select("*").gte("day", since.toISOString().slice(0, 10));
  const sections = Object.keys(NAMES).map((k) => {
    const L = (logs ?? []).filter((l: any) => l.kid === k);
    const mins = (use ?? []).filter((u: any) => u.kid === k).reduce((n: number, u: any) => n + u.mins, 0);
    const stickers = L.filter((l: any) => l.kind === "sticker");
    const reports = L.filter((l: any) => l.kind === "report");
    const shifts = L.filter((l: any) => l.kind === "shift");
    const jobs: Record<string, number> = {}; L.filter((l: any) => l.kind === "job").forEach((l: any) => { jobs[l.title] = (jobs[l.title] ?? 0) + 1; });
    const top = Object.entries(jobs).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!L.length && !mins) return `<h3 style="margin:22px 0 6px">${NAMES[k]}</h3><p style="color:#6b6390">No Job Town this week.</p>`;
    return `<h3 style="margin:22px 0 6px">${NAMES[k]}</h3>
      <p>⏱️ <b>${mins}</b> minutes · ⭐ <b>${stickers.filter((s: any) => s.detail?.first).length}</b> new stickers · 📋 <b>${reports.length}</b> reports${shifts.length ? ` · ⏰ <b>${shifts.length}</b> shifts` : ""}</p>
      ${top.length ? `<p><b>Favourite jobs:</b> ${top.map(([n, c]) => `${esc(n)} (${c})`).join(", ")}</p>` : ""}
      ${reports.length ? `<p style="margin-bottom:4px"><b>Reports they wrote:</b></p><ul style="margin-top:0;padding-left:18px">${reports.slice(-12).map((r: any) => `<li><b>${esc(r.title)}</b> for ${esc(r.detail?.patient)}${(r.detail?.rows ?? []).length ? ` — ${esc((r.detail.rows as any[]).slice(0, 3).map((x) => `${x[0]}: ${x[1]}`).join("; "))}` : ""}</li>`).join("")}</ul>` : ""}
      ${stickers.length ? `<p><b>Stickers:</b> ${esc([...new Set(stickers.map((s: any) => s.title))].slice(0, 10).join(", "))}</p>` : ""}`;
  }).join("");
  const html = `<div style="background:#f4f1fb;padding:24px 12px;font-family:Arial,sans-serif;color:#2b2250">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;overflow:hidden">
    <div style="height:6px;background:linear-gradient(90deg,#ff4f9a,#2e86ff)"></div><div style="padding:22px;font-size:15px;line-height:1.55">
    <h2 style="margin:0">🏙️ Job Town this week</h2><p style="color:#6b6390;margin-top:4px">What Shyla and Stanley got up to in the last 7 days.</p>${sections}
    <p style="margin-top:22px"><a href="https://dunnworks.io/family/jobtown.html" style="background:#2b2250;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold">Open Job Town in Dunn Hub</a></p></div></div></div>`;
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return json({ error: "RESEND_API_KEY not set" }, 500);
  const to = (Deno.env.get("JT_WEEKLY_TO") ?? "anthonygdunn@gmail.com").split(",").map((s) => s.trim()).filter(Boolean);
  const from = Deno.env.get("NOTIFY_FROM") ?? "onboarding@resend.dev";
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `Job Town <${from}>`, to, subject: "🏙️ Job Town this week", html }) });
  if (!r.ok) { console.error("resend", r.status, await r.text()); return json({ error: "Email failed" }, 502); }
  await db.from("jt_log").delete().lt("ts", new Date(Date.now() - 180 * 86400000).toISOString());
  return json({ ok: true, to });
}
