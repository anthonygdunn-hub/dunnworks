// fam-nudge: reminders one Dunn Hub person sets for another, delivered as phone alerts.
// Callers: a family member (email in fam_members, or info@dunnworks.io) or pg_cron (x-cron = fam_private 'cron').
//   'subscribe'   {person, sub}  this phone gets alerts for that person (a phone belongs to whoever set it last)
//   'unsubscribe' {endpoint}     stop alerts on this phone
//   'status'      {endpoint}     which person this phone gets alerts for, if any
//   'send_now'    {id}           send a reminder straight away
//   'done'        {id, by}       tick it off and tell the sender
//   'test'        {person}       a test alert to that person's phones
//   'tick'        (cron, every minute) send every reminder whose time has come; repeating ones roll on;
//                 also calendar events with a 'Remind' set (fam_events.remind_mins / remind_who), once each (fam_event_alerts)
//                 and to-do alerts (fam_nudges rows with todo_id)
// Uses the same VAPID keys as Money (fam_private money_vapid_*), so one phone subscription serves both.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const OWNER = "info@dunnworks.io";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type Nudge = { id: string; to_person: string; from_person: string | null; message: string; repeat: string; next_due: string; last_sent_at: string | null; done_at: string | null; todo_id?: string | null;
  due_at: string; rep_interval?: number | null; rep_days?: string[] | null; rep_until?: string | null; rep_count?: number | null; sent_count?: number | null };
// ---- repeat rules: every n days/weeks/months/years, optional weekdays (weekly), ending on a date or after n times
const WD = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
function* occurrences(start: Date, freq: string, n: number, days: string[] | null) {
  if (freq === "fortnightly") { freq = "weekly"; n = Math.max(n, 2); }
  if (freq === "weekly" && days && days.length) {
    const idx = days.map((d) => WD.indexOf(d)).filter((i) => i >= 0).sort();
    const mon = new Date(start); mon.setUTCDate(mon.getUTCDate() - ((mon.getUTCDay() + 6) % 7));
    for (let w = 0; w < 5000; w += n) for (const i of idx) { const d = new Date(mon); d.setUTCDate(mon.getUTCDate() + w * 7 + i); if (d >= start) yield d; }
    return;
  }
  for (let k = 0; k < 5000; k++) {
    const d = new Date(start);
    if (freq === "daily") d.setUTCDate(d.getUTCDate() + k * n);
    else if (freq === "weekly") d.setUTCDate(d.getUTCDate() + 7 * k * n);
    else if (freq === "yearly") d.setUTCFullYear(d.getUTCFullYear() + k * n);
    else d.setUTCMonth(d.getUTCMonth() + k * n);
    yield d;
  }
}
// the next time after `after` (and after now), or null when the repeat has finished
function nextAfter(n: Nudge, after: number) {
  const end = n.rep_until ? Date.parse(n.rep_until + "T23:59:59Z") : Infinity, lim = Math.max(after, Date.now());
  let i = 0;
  for (const d of occurrences(new Date(n.due_at), n.repeat, Math.max(1, Number(n.rep_interval) || 1), n.rep_days ?? null)) {
    i++;
    if (d.getTime() > end || (n.rep_count && i > n.rep_count)) return null;
    if (d.getTime() > lim) return d.toISOString();
  }
  return null;
}
type Ev = { id: string; title: string; all_day: boolean; starts_at: string | null; start_date: string | null; remind_mins: number | null; remind_who: string[] | null };
const TZ = "Europe/London";
// the UTC instant of a London wall-clock time on a date, BST-safe
function londonAt(date: string, h: number) {
  const [y, m, d] = date.split("-").map(Number);
  let t = Date.UTC(y, m - 1, d, h);
  const lh = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(t)));
  t -= ((lh - h + 24) % 24) * 3600e3;
  return t;
}
const hhmm = (t: number) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(t));
function lead(mins: number) {
  if (mins <= 0) return "Starting now";
  if (mins < 60) return `In ${mins} minutes`;
  if (mins < 1440) return `In ${mins / 60} hour${mins === 60 ? "" : "s"}`;
  return mins === 1440 ? "Tomorrow" : `In ${Math.round(mins / 1440)} days`;
}
async function eventAlerts() {
  const now = Date.now(), back = now - 15 * 60e3, ahead = now + 8 * 864e5;
  const cols = "id,title,all_day,starts_at,start_date,remind_mins,remind_who";
  const [timed, days] = await Promise.all([
    db.from("fam_events").select(cols).not("remind_mins", "is", null).gte("starts_at", new Date(back).toISOString()).lte("starts_at", new Date(ahead).toISOString()),
    db.from("fam_events").select(cols).not("remind_mins", "is", null).eq("all_day", true).gte("start_date", new Date(back - 864e5).toISOString().slice(0, 10)).lte("start_date", new Date(ahead).toISOString().slice(0, 10)),
  ]);
  let sent = 0;
  for (const e of [...(timed.data || []), ...(days.data || [])] as Ev[]) {
    const start = e.all_day ? londonAt(e.start_date!, 9) : Date.parse(e.starts_at!);
    const at = start - (e.remind_mins ?? 0) * 60e3;
    if (at > now || at < back || !(e.remind_who || []).length) continue;
    const { data: claimed } = await db.from("fam_event_alerts").upsert({ event_id: e.id, alert_at: new Date(at).toISOString() }, { onConflict: "event_id,alert_at", ignoreDuplicates: true }).select();
    if (!claimed || !claimed.length) continue;
    const when = e.all_day ? (e.remind_mins ? "Tomorrow" : "Today") : `${lead(e.remind_mins ?? 0)} · ${hhmm(start)}`;
    for (const p of e.remind_who!) sent += await pushTo(p, { title: "📅 " + e.title, body: when, tag: "ev-" + e.id, url: "./#cal" });
  }
  // tidy: forget alerts older than 30 days
  await db.from("fam_event_alerts").delete().lt("alert_at", new Date(now - 30 * 864e5).toISOString());
  return sent;
}

async function names() {
  const { data } = await db.from("fam_people").select("id,name");
  return new Map(((data || []) as { id: string; name: string }[]).map((p) => [p.id, p.name]));
}
async function pushTo(person: string, msg: { title: string; body: string; tag?: string; url?: string }) {
  const { data: subs } = await db.from("fam_push").select("*").eq("person", person);
  let n = 0;
  await Promise.all(((subs || []) as { endpoint: string; p256dh: string; auth: string }[]).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ url: "./#nudges", ...msg }), { TTL: 24 * 3600, urgency: "high" });
      n++;
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string };
      if (err.statusCode === 404 || err.statusCode === 410) await db.from("fam_push").delete().eq("endpoint", s.endpoint);
      // keep the push service's reply so problems can be diagnosed
      await db.from("fam_settings").upsert({ key: "push_last_error", value: { at: new Date().toISOString(), person, code: err.statusCode ?? null, body: String(err.body ?? err.message ?? "").slice(0, 300), host: new URL(s.endpoint).host }, updated_at: new Date().toISOString() });
    }
  }));
  return n;
}
async function deliver(n: Nudge, nm: Map<string, string>) {
  const from = n.from_person && n.from_person !== n.to_person ? nm.get(n.from_person) ?? n.from_person : null;
  const sent = await pushTo(n.to_person, n.todo_id
    ? { title: from ? `☑️ To-do from ${from}` : "☑️ To-do", body: n.message, tag: "nudge-" + n.id, url: "./#todos" }
    : { title: from ? `🔔 From ${from}` : "🔔 Reminder", body: n.message, tag: "nudge-" + n.id });
  const upd: Record<string, unknown> = { last_sent_at: new Date().toISOString(), sent_count: (Number(n.sent_count) || 0) + 1 };
  if (n.repeat !== "none") {
    const nx = nextAfter(n, Date.parse(n.next_due));
    if (nx) { upd.next_due = nx; upd.done_at = null; upd.done_by = null; } else upd.repeat = "none"; // that was the last one
  }
  await db.from("fam_nudges").update(upd).eq("id", n.id);
  return sent;
}

async function caller(req: Request) {
  const cron = req.headers.get("x-cron");
  if (cron) {
    const { data } = await db.from("fam_private").select("v").eq("k", "cron").maybeSingle();
    return data?.v && data.v === cron ? "cron" : null;
  }
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(t);
  const email = u?.user?.email?.toLowerCase();
  if (!email) return null;
  if (email === OWNER) return email;
  const { data: m } = await db.from("fam_members").select("email").eq("email", email).maybeSingle();
  return m ? email : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const who = await caller(req);
  if (!who) return json({ error: "Family members only" }, 403);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* empty */ }
  const { data: keys } = await db.from("fam_private").select("k,v").in("k", ["money_vapid_public", "money_vapid_private"]);
  const k = Object.fromEntries(((keys || []) as { k: string; v: string }[]).map((r) => [r.k, r.v]));
  if (!k.money_vapid_public || !k.money_vapid_private) return json({ error: "Phone alerts aren't set up" }, 500);
  webpush.setVapidDetails("mailto:info@dunnworks.io", k.money_vapid_public, k.money_vapid_private);

  try {
    if (b.kind === "tick") {
      if (who !== "cron") return json({ error: "not allowed" }, 403);
      const { data } = await db.from("fam_nudges").select("*").lte("next_due", new Date().toISOString()).limit(200);
      const due = ((data || []) as Nudge[]).filter((n) =>
        (!n.last_sent_at || n.last_sent_at < n.next_due) && (n.repeat !== "none" || !n.done_at));
      const nm = await names();
      let sent = 0;
      for (const n of due) sent += await deliver(n, nm);
      let evSent = 0;
      try { evSent = await eventAlerts(); } catch (e) { console.error("event alerts", (e as Error).message); }
      return json({ ok: true, due: due.length, sent, events: evSent });
    }
    if (who === "cron") return json({ error: "not allowed" }, 403);

    if (b.kind === "subscribe") {
      const s = b.sub as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const person = String(b.person || "");
      if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth || !person) return json({ error: "bad subscription" }, 400);
      const { error } = await db.from("fam_push").upsert({ endpoint: s.endpoint, person, p256dh: s.keys.p256dh, auth: s.keys.auth, created_at: new Date().toISOString() });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }
    if (b.kind === "unsubscribe") { await db.from("fam_push").delete().eq("endpoint", String(b.endpoint || "")); return json({ ok: true }); }
    if (b.kind === "status") {
      const { data } = await db.from("fam_push").select("person").eq("endpoint", String(b.endpoint || "")).maybeSingle();
      return json({ person: data?.person ?? null, key: k.money_vapid_public });
    }
    if (b.kind === "key") return json({ key: k.money_vapid_public });
    if (b.kind === "test") {
      // wait a little so the phone can be locked: iPhones don't pop up alerts for the app that's open on screen
      const wait = Math.min(Number(b.delay ?? 0), 12);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait * 1000));
      const n = await pushTo(String(b.person || ""), { title: "🔔 Dunn Hub", body: "Alerts are working on this phone.", tag: "test" });
      const { count } = await db.from("fam_push").select("endpoint", { count: "exact", head: true }).eq("person", String(b.person || ""));
      return json({ ok: true, sent: n, phones: count ?? 0 });
    }
    if (b.kind === "send_now" || b.kind === "done") {
      const { data: n } = await db.from("fam_nudges").select("*").eq("id", String(b.id || "")).maybeSingle();
      if (!n) return json({ error: "Reminder not found" }, 404);
      const nm = await names();
      if (b.kind === "send_now") return json({ ok: true, sent: await deliver(n as Nudge, nm) });
      const by = String(b.by || "").slice(0, 40) || null;
      await db.from("fam_nudges").update({ done_at: new Date().toISOString(), done_by: by }).eq("id", n.id);
      let told = 0;
      if (n.from_person && n.from_person !== n.to_person) {
        told = await pushTo(n.from_person, { title: `✅ ${nm.get(n.to_person) ?? "Done"}${nm.get(n.to_person) ? " has done it" : ""}`, body: n.message, tag: "nudge-done-" + n.id });
      }
      return json({ ok: true, told });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
