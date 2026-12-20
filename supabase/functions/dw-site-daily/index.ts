// dw-site-daily: a 7pm (UK time) summary email for any site in dw_sites, modelled on woolmer's wb-daily.
// pg_cron calls it at 18:00 and 19:00 UTC with an x-cron header (wb_private.cron) and a body like
//   {"site":"n19th","to":"hello@n19th.golf"}
// It only sends when it is 19:xx in London, so it lands at 7pm in both GMT and BST.
// Add "force":true to send straight away (for testing).
// Reads the shared t.js counter tables (dw_site_views_all, dw_site_events) with the service role.
// Sends through Resend from stats@dunnworks.io (dunnworks.io is verified in the anthonygdunn Resend team).
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const n = (x: unknown) => Number(x || 0).toLocaleString("en-GB");
const nice = (p: string) => p === "/" ? "Home page" : p.replace(/^\/|\/$/g, "").replace(/\.html$/, "").replace(/-/g, " ");
const change = (now: number, before: number) => !before ? (now ? "new" : "no change") : `${now >= before ? "&#9650;" : "&#9660;"} ${Math.abs(Math.round((now - before) / before * 100))}%`;
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);

const h2 = (t: string) => `<h2 style="margin:24px 0 8px;font-size:16px;font-weight:600;color:#0E3B2C">${t}</h2>`;
const table = (rows: (string | number)[][], head?: string[]) => rows.length
  ? `<table style="width:100%;border-collapse:collapse;font-size:14px">${head ? `<tr>${head.map((h, i) => `<th style="padding:4px 0;text-align:${i ? "right" : "left"};font-size:11px;color:#7C8F86;font-weight:500;text-transform:uppercase;letter-spacing:.05em">${h}</th>`).join("")}</tr>` : ""}${rows.map((r) => `<tr>${r.map((c, i) => `<td style="padding:6px 0;border-bottom:1px solid #EDF1EE;${i ? "text-align:right;font-weight:600" : ""}">${c}</td>`).join("")}</tr>`).join("")}</table>`
  : `<p style="margin:0;color:#7C8F86;font-size:14px">Nothing yet.</p>`;
const tiles = (items: [string, string, string?][]) => `<table style="width:100%;border-collapse:separate;border-spacing:6px 6px;margin:0 -6px"><tr>${items.map(([l, v, s]) => `<td style="background:#F4F7F5;border-radius:12px;padding:12px;vertical-align:top;width:${Math.floor(100 / items.length)}%"><div style="font-size:11px;color:#7C8F86;text-transform:uppercase;letter-spacing:.05em">${l}</div><div style="font-size:24px;font-weight:600;color:#0E3B2C;margin-top:4px">${v}</div>${s ? `<div style="font-size:12px;color:#4A6257;margin-top:2px">${s}</div>` : ""}</td>`).join("")}</tr></table>`;

function sum(rows: any[], f: (r: any) => boolean = () => true) { return rows.filter(f).reduce((a, r) => a + (r.n || 0), 0); }
function group(rows: any[], key: string, limit = 8) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r[key], (m.get(r[key]) || 0) + (r.n || 0));
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

Deno.serve(async (req) => {
  const { data: sec } = await db.from("wb_private").select("v").eq("k", "cron").maybeSingle();
  if (!sec?.v || req.headers.get("x-cron") !== sec.v) return new Response("no", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }).format(new Date()));
  if (!body.force && hour !== 19) return new Response("not 7pm in London");
  const slug = String(body.site || ""), to = String(body.to || "");
  if (!slug || !to) return new Response("site and to needed", { status: 400 });

  const { data: site } = await db.from("dw_sites").select("slug,name,url,host").eq("slug", slug).maybeSingle();
  if (!site) return new Response("unknown site", { status: 404 });

  const now = new Date();
  const today = ymd(now), yest = ymd(new Date(now.getTime() - 864e5));
  const wk = ymd(new Date(now.getTime() - 6 * 864e5)), pwk = ymd(new Date(now.getTime() - 13 * 864e5));
  const [vr, er] = await Promise.all([
    db.from("dw_site_views_all").select("day,path,ref,n").eq("site", slug).gte("day", pwk).lte("day", today),
    db.from("dw_site_events").select("day,kind,label,path,n").eq("site", slug).gte("day", pwk).lte("day", today),
  ]);
  if (vr.error || er.error) return new Response("stats failed: " + (vr.error || er.error)!.message, { status: 500 });
  const views = vr.data || [], events = er.data || [];
  const host = site.host.replace(/^www\./, "");
  const outside = (r: any) => r.ref && !r.ref.replace(/^www\./, "").endsWith(host);
  const isToday = (r: any) => r.day === today, isWeek = (r: any) => r.day >= wk, isPrev = (r: any) => r.day < wk;

  const vToday = sum(views, isToday), vYest = sum(views, (r) => r.day === yest);
  const vWeek = sum(views, isWeek), vPrev = sum(views, isPrev);
  const aToday = sum(events, isToday), aWeek = sum(events, isWeek);
  const signUps = (rows: any[]) => sum(rows, (r) => r.kind === "form" || r.kind === "booking");
  const pages = group(views.filter(isToday), "path");
  const refs = group(views.filter((r) => isWeek(r) && outside(r)), "ref", 6);
  const actions = group(events.filter(isWeek).map((r) => ({ ...r, k: r.kind + (r.label ? ": " + r.label : "") })), "k", 8);
  const appToday = sum(views, (r) => isToday(r) && r.path.startsWith("/app")), appWeek = sum(views, (r) => isWeek(r) && r.path.startsWith("/app"));

  const dateStr = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
  const SITE = site.url.replace(/\/$/, "");
  const html =
    `<div style="background:#F4F7F5;padding:28px 14px;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:16px;border:1px solid #DCE4DF;overflow:hidden">` +
    `<div style="background:#0E3B2C;padding:16px 24px;color:#fff;font-size:20px;font-weight:700">${esc(site.name)} <span style="font-size:13px;color:#A9C4B5;font-weight:400">daily summary</span></div>` +
    `<div style="padding:24px;color:#0E3B2C;font-size:15px;line-height:1.55">` +
    `<h1 style="margin:0 0 4px;font-size:22px;font-weight:500;color:#B9781A">${esc(dateStr)}</h1>` +
    `<p style="margin:0 0 14px;color:#4A6257;font-size:14px">Today so far (to 7pm), with the last 7 days for comparison.</p>` +
    h2("Visitors") +
    tiles([["Today", n(vToday)], ["Yesterday", n(vYest)], ["Last 7 days", n(vWeek), change(vWeek, vPrev) + " on the week before"]]) +
    h2("What people did") +
    tiles([["Clicks and sign-ups today", n(aToday), `${n(aWeek)} this week`], ["App pages today", n(appToday), `${n(appWeek)} this week`], ["Forms sent this week", n(signUps(events.filter(isWeek)))]]) +
    h2("Top pages today") + table(pages.map(([p, c]) => [`<a href="${SITE}${esc(p)}" style="color:#0E3B2C;text-decoration:none">${esc(nice(p))}</a>`, n(c)])) +
    h2("Where visitors came from (7 days)") + table(refs.map(([r, c]) => [esc(r), n(c)])) +
    h2("Clicks this week") + table(actions.map(([k, c]) => [esc(k), n(c)])) +
    `<p style="margin:22px 0 0"><a href="https://dunnworks.io/console/#/hq/dashboards/${esc(slug)}" style="display:inline-block;background:#0E3B2C;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Open the dashboard</a> &nbsp; <a href="${SITE}/" style="color:#1F7A55;font-weight:600">${esc(host)}</a></p>` +
    `<p style="margin:16px 0 0;font-size:12px;color:#7C8F86">Counted without cookies, so these are page views and clicks, not unique people.</p>` +
    `</div></div></div>`;

  const key = Deno.env.get("CGC_RESEND_KEY") ?? Deno.env.get("RESEND_API_KEY");
  if (!key) return new Response("no key", { status: 500 });
  const subject = `${site.name} today: ${n(vToday)} views, ${n(aToday)} clicks`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `${site.name} stats <stats@dunnworks.io>`, to: [to], subject, html }),
  });
  if (!r.ok) { const t = await r.text(); console.error("Resend refused", r.status, t); return new Response("send failed: " + t, { status: 502 }); }
  return new Response(JSON.stringify({ sent: true, subject }));
});
