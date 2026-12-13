// fam-money: phone alerts for Dunn Hub Money. Every request is either a signed-in Money user
// (acting on their own data only) or the daily pg_cron job (x-cron = fam_private 'cron').
//   'subscribe' / 'unsubscribe' / 'prefs' (user): this phone's push subscription and which alerts it gets.
//   'test'  (user): a test alert to your own phones.
//   'check' (user): after saving a spend, alert if a budget has just passed 80% or 100% this month.
//   'daily' (cron, fam-money-daily): posts due repeats for everyone, then reminds each person per repeat:
//           remind_on 'day' = on the day it's added, 'before' = the day before, 'none' = no alert; then runs the budget check for everyone with a budget.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const gbp = (n: number) => "£" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const londonDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
type Sub = { id: number; owner: string; endpoint: string; p256dh: string; auth: string; budgets: boolean; bills: boolean };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const keys = Object.fromEntries(((await admin.from("fam_private").select("k,v")).data || []).map((r: { k: string; v: string }) => [r.k, r.v]));
  webpush.setVapidDetails("mailto:info@dunnworks.io", keys.money_vapid_public, keys.money_vapid_private);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad request" }, 400); }

  const send = async (owner: string, msg: { title: string; body: string; tag?: string }, kind: "budgets" | "bills" | "any") => {
    let q = admin.from("fam_money_push").select("*").eq("owner", owner);
    if (kind !== "any") q = q.eq(kind, true);
    const { data: subs } = await q;
    let n = 0;
    await Promise.all(((subs || []) as Sub[]).map(async (s) => {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...msg, url: "./#money" }), { TTL: 12 * 3600 }); n++; }
      catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await admin.from("fam_money_push").delete().eq("id", s.id); }
    }));
    return n;
  };

  // budgets passed this month for one person
  const checkBudgets = async (owner: string) => {
    const { data: buds } = await admin.from("fam_money_budgets").select("id,category_id,amount").eq("owner", owner);
    if (!buds?.length) return 0;
    const today = londonDate(), period = today.slice(0, 7), from = period + "-01";
    const { data: tx } = await admin.from("fam_money_tx").select("amount,category_id").eq("owner", owner).eq("kind", "expense").gte("on_date", from).lte("on_date", today);
    const { data: cats } = await admin.from("fam_money_categories").select("id,name,icon").eq("owner", owner);
    const { data: sent } = await admin.from("fam_money_alerts").select("budget_id,level").eq("owner", owner).eq("period", period);
    const done = new Set((sent || []).map((s: { budget_id: string; level: number }) => s.budget_id + ":" + s.level));
    let n = 0;
    for (const bd of buds as { id: string; category_id: string | null; amount: number }[]) {
      const spent = (tx || []).filter((t: { category_id: string | null }) => !bd.category_id || t.category_id === bd.category_id).reduce((a: number, t: { amount: number }) => a + Number(t.amount), 0);
      const pct = spent / Number(bd.amount) * 100;
      const level = pct >= 100 ? 100 : pct >= 80 ? 80 : 0;
      if (!level || done.has(bd.id + ":" + level)) continue;
      const rows = [80, 100].filter((l) => l <= level && !done.has(bd.id + ":" + l)).map((l) => ({ owner, budget_id: bd.id, period, level: l }));
      await admin.from("fam_money_alerts").upsert(rows, { onConflict: "budget_id,period,level", ignoreDuplicates: true });
      const c = (cats || []).find((x: { id: string }) => x.id === bd.category_id) as { name: string; icon: string } | undefined;
      const what = c ? c.icon + " " + c.name : "💷 Total spending";
      const left = Number(bd.amount) - spent;
      n += await send(owner, level === 100
        ? { title: what + ": over budget", body: `${gbp(spent)} spent of ${gbp(bd.amount)} this month${left < 0 ? ", " + gbp(-left) + " over" : ""}.`, tag: "bud-" + bd.id }
        : { title: what + ": 80% used", body: `${gbp(spent)} of ${gbp(bd.amount)} spent, ${gbp(left)} left this month.`, tag: "bud-" + bd.id }, "budgets");
    }
    return n;
  };

  if (b.kind === "daily") {
    if (!keys.cron || req.headers.get("x-cron") !== keys.cron) return json({ error: "not allowed" }, 403);
    const { data: posted, error } = await admin.rpc("fam_money__run", { p_owner: null });
    if (error) return json({ error: error.message }, 500);
    const today = londonDate(), tomorrow = londonDate(new Date(Date.now() + 864e5));
    const per = new Map<string, { paid: string[]; due: string[] }>();
    const bucket = (o: string) => { if (!per.has(o)) per.set(o, { paid: [], due: [] }); return per.get(o)!; };
    for (const p of (posted || []) as { owner: string; note: string; amount: number; kind: string; on_date: string; remind_on: string }[]) {
      if (p.on_date === today && p.remind_on === "day") bucket(p.owner).paid.push(`${p.note} ${p.kind === "income" ? "+" : ""}${gbp(p.amount)}`);
    }
    const { data: due } = await admin.from("fam_money_recurring").select("owner,note,amount,kind").eq("active", true).eq("remind_on", "before").eq("next_on", tomorrow);
    for (const d of (due || []) as { owner: string; note: string; amount: number; kind: string }[]) bucket(d.owner).due.push(`${d.note} ${d.kind === "income" ? "+" : ""}${gbp(d.amount)}`);
    let sent = 0;
    for (const [owner, x] of per) {
      if (x.paid.length) sent += await send(owner, { title: "💷 Today", body: x.paid.slice(0, 5).join(" · ") + (x.paid.length > 5 ? ` · +${x.paid.length - 5} more` : ""), tag: "paid-" + today }, "bills");
      if (x.due.length) sent += await send(owner, { title: "📅 Due tomorrow", body: x.due.slice(0, 5).join(" · ") + (x.due.length > 5 ? ` · +${x.due.length - 5} more` : ""), tag: "due-" + tomorrow }, "bills");
    }
    const { data: owners } = await admin.from("fam_money_budgets").select("owner");
    for (const o of new Set((owners || []).map((r: { owner: string }) => r.owner))) sent += await checkBudgets(o);
    return json({ ok: true, posted: (posted || []).length, sent });
  }

  // everything else: a signed-in Money user, own data only
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Sign in to Money first" }, 401);
  const email = (user.email || "").toLowerCase();
  const { data: allowed } = await admin.from("fam_money_users").select("email").eq("email", email).maybeSingle();
  const { data: member } = await admin.from("fam_members").select("email").eq("email", email).maybeSingle();
  if (!allowed && !member && email !== "info@dunnworks.io") return json({ error: "not allowed" }, 403);

  if (b.kind === "subscribe") {
    const s = b.sub as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth) return json({ error: "bad subscription" }, 400);
    // a phone belongs to whoever subscribed it last
    await admin.from("fam_money_push").delete().eq("endpoint", s.endpoint);
    const { error } = await admin.from("fam_money_push").insert({ owner: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, budgets: b.budgets !== false, bills: b.bills !== false });
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (b.kind === "unsubscribe") { await admin.from("fam_money_push").delete().eq("endpoint", String(b.endpoint || "")).eq("owner", user.id); return json({ ok: true }); }
  if (b.kind === "prefs") {
    await admin.from("fam_money_push").update({ budgets: !!b.budgets, bills: !!b.bills }).eq("endpoint", String(b.endpoint || "")).eq("owner", user.id);
    return json({ ok: true });
  }
  if (b.kind === "test") return json({ ok: true, sent: await send(user.id, { title: "💷 Money alerts are on", body: "This is what a budget or bill alert will look like.", tag: "test" }, "any") });
  if (b.kind === "check") return json({ ok: true, sent: await checkBudgets(user.id) });
  if (b.kind === "vapid") return json({ key: keys.money_vapid_public });
  return json({ error: "unknown kind" }, 400);
});
