// pb-notify: emails for The Pint Club (dunnworks.io/pubs).
//   { action: "registered", email } tells the owner someone is waiting. Only acts once, on a
//      pending profile made in the last day, and always answers ok so it can't probe emails.
//   { action: "approved", user_id } tells the mate they're in. Owner's JWT only.
// Deploy with verify_jwt = false (the first call may have no session).
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER = "info@dunnworks.io";
const APP = "https://dunnworks.io/pubs/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function send(to: string[], subject: string, heading: string, line: string, label: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false;
  const from = Deno.env.get("NOTIFY_FROM") ?? "onboarding@resend.dev";
  const html = `<div style="background:#0b2a22;padding:28px 16px;font-family:system-ui,sans-serif"><div style="max-width:460px;margin:0 auto;background:#123a2f;border:2px solid #d9a441;border-radius:14px;padding:24px;color:#f3ead2"><h2 style="margin:0 0 12px;color:#f0c365">${esc(heading)}</h2><p style="line-height:1.6;margin:0 0 20px">${esc(line)}</p><a href="${APP}" style="display:inline-block;background:#d9a441;color:#0b2a22;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:10px">${esc(label)}</a></div></div>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: `The Pint Club <${from}>`, to, subject, html, text: `${line}\n\n${APP}` }) });
  if (!r.ok) console.error("resend", r.status);
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  if (b.action === "registered") {
    const email = String(b.email ?? "").trim().toLowerCase();
    const since = new Date(Date.now() - 864e5).toISOString();
    const { data: p } = await db.from("pb_profiles").update({ notified_at: new Date().toISOString() })
      .eq("email", email).eq("status", "pending").is("notified_at", null).gte("created_at", since).select().maybeSingle();
    if (p) await send([OWNER, "anthonygdunn@gmail.com"], `The Pint Club: ${p.full_name || email} wants in`, "Someone's at the door", `${p.full_name || "Someone"} (${email}) has asked to join. Open the app and look under Me to let them in.`, "Open the app");
    return json({ ok: true });
  }
  if (b.action === "approved") {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if ((u?.user?.email ?? "").toLowerCase() !== OWNER) return json({ error: "Forbidden" }, 403);
    const { data: p } = await db.from("pb_profiles").select("*").eq("user_id", String(b.user_id ?? "")).maybeSingle();
    if (!p || p.status !== "approved") return json({ error: "Not approved" }, 400);
    const emailed = await send([p.email], "You're in: The Pint Club", "You're in", `Hi ${String(p.full_name || "").split(" ")[0] || "there"}, your login is approved. Sign in with the email and password you registered with.`, "Find a pub");
    return json({ ok: true, emailed });
  }
  return json({ error: "Unknown action" }, 400);
});

