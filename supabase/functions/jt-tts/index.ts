// jt-tts: natural voices for Job Town (dunnworks.io/shyla, /stanley, /ruben, /kayden).
// POST { text, voice: "female" | "male", slow?: boolean } -> { url } of an MP3 in the public jt-tts bucket.
// Each sentence is made once with Google Cloud Text-to-Speech and then served from storage, so it is only paid for once.
// verify_jwt = false (the iPads have no login). Guarded by an origin check, a length cap and a per-IP rate limit.
// Secret: GOOGLE_TTS_KEY (Google Cloud API key restricted to the Text-to-Speech API).
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://dunnworks.io", "https://www.dunnworks.io", "http://localhost:8123"];
const VOICES: Record<string, string[]> = {
  female: ["en-GB-Chirp3-HD-Aoede", "en-GB-Neural2-A"],
  male: ["en-GB-Chirp3-HD-Charon", "en-GB-Neural2-B"],
};
let cachedKey = "";
async function vaultKey() {
  if (cachedKey) return cachedKey;
  const { data } = await db.rpc("jt_tts_key");
  cachedKey = (data as string) || "";
  return cachedKey;
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const hits = new Map<string, { n: number; t: number }>();

function cors(origin: string | null) {
  return { "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
}
async function sha(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function b64ToBytes(b64: string) { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = { ...cors(origin), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: h });
  if (!origin || !ORIGINS.includes(origin)) return new Response(JSON.stringify({ error: "Not allowed" }), { status: 403, headers: h });

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return new Response(JSON.stringify({ error: "Bad request" }), { status: 400, headers: h }); }
  const text = String(b.text ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  const voice = b.voice === "male" ? "male" : "female";
  const slow = b.slow === true;
  if (!text) return new Response(JSON.stringify({ error: "No text" }), { status: 400, headers: h });

  const path = `${voice}${slow ? "-slow" : ""}/${await sha(text)}.mp3`;
  const { data: pub } = db.storage.from("jt-tts").getPublicUrl(path);
  const { data: exists } = await db.storage.from("jt-tts").list(path.split("/")[0], { search: path.split("/")[1], limit: 1 });
  if (exists && exists.length) return new Response(JSON.stringify({ url: pub.publicUrl, cached: true }), { headers: h });

  // only new sentences cost anything, so only those are rate limited: 120 a minute per IP
  const ip = (req.headers.get("x-forwarded-for") ?? "?").split(",")[0].trim();
  const now = Date.now(), r = hits.get(ip) ?? { n: 0, t: now };
  if (now - r.t > 60000) { r.n = 0; r.t = now; }
  r.n++; hits.set(ip, r);
  if (r.n > 120) return new Response(JSON.stringify({ error: "Slow down" }), { status: 429, headers: h });

  const key = Deno.env.get("GOOGLE_TTS_KEY") || await vaultKey();
  if (!key) return new Response(JSON.stringify({ error: "Voice service not set up" }), { status: 503, headers: h });
  let audio: string | null = null, lastErr = "";
  for (const name of VOICES[voice]) {
    const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json", Referer: "https://dunnworks.io/" },
      body: JSON.stringify({ input: { text }, voice: { languageCode: "en-GB", name }, audioConfig: { audioEncoding: "MP3", speakingRate: slow ? 0.9 : 1.0 } }),
    });
    if (res.ok) { audio = (await res.json()).audioContent; break; }
    lastErr = `${res.status} ${(await res.text()).slice(0, 200)}`;
  }
  if (!audio) { console.error("tts", lastErr); return new Response(JSON.stringify({ error: "Voice failed" }), { status: 502, headers: h }); }
  const { error } = await db.storage.from("jt-tts").upload(path, b64ToBytes(audio), { contentType: "audio/mpeg", cacheControl: "31536000", upsert: true });
  if (error) console.error("upload", error.message);
  return new Response(JSON.stringify({ url: pub.publicUrl }), { headers: h });
});
