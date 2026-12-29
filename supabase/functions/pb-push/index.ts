// pb-push: phone notifications for The Pub Club (dunnworks.io/pubs).
//   { action: "key" }  gives the public key phones need to sign up. Makes the key pair the first time.
//   { action: "send" } sends whatever the database has queued. It takes nothing from the caller, so anyone
//                      calling it can only make queued messages go out a moment sooner.
// Deploy with verify_jwt = false: the database trigger calls it.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), len * 8));

async function keys() {
  const get = async () => (await db.from("pb_vapid").select("pub,priv").maybeSingle()).data;
  let k = await get();
  if (!k) {
    const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    await db.from("pb_vapid").insert({ pub: b64(await crypto.subtle.exportKey("raw", p.publicKey)), priv: await crypto.subtle.exportKey("jwk", p.privateKey) });
    k = await get(); // if two calls raced, both now use whichever was saved
  }
  if (!k) throw new Error("no key");
  return k;
}
// RFC 8291: only the phone that signed up can read the message
async function seal(text: string, p256dh: string, auth: string) {
  const ua = un64(p256dh), me = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(un64(auth), shared, join(enc.encode("WebPush: info\0"), ua, pub), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]), join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, body);
}
async function vapid(endpoint: string, k: { pub: string; priv: JsonWebKey }) {
  const h = b64(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))), p = b64(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: "mailto:info@dunnworks.io" })));
  const key = await crypto.subtle.importKey("jwk", k.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return `vapid t=${h}.${p}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${h}.${p}`)))}, k=${k.pub}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let a = ""; try { a = (await req.json()).action; } catch { /* handled below */ }
  try {
    const k = await keys();
    if (a === "key") return json({ key: k.pub });
    if (a !== "send") return json({ error: "Unknown action" }, 400);
    const { data, error } = await db.rpc("pb_push_claim"); if (error) throw error;
    let sent = 0, gone = 0, failed = 0;
    await Promise.all((data as Record<string, string>[]).map(async (m) => {
      try {
        const r = await fetch(m.endpoint, { method: "POST", headers: { Authorization: await vapid(m.endpoint, k), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "7200", Urgency: "high" }, body: await seal(JSON.stringify({ title: m.title, body: m.body, url: m.url, tag: m.tag }), m.p256dh, m.auth) });
        await r.body?.cancel();
        if (r.status === 404 || r.status === 410) { gone++; await db.from("pb_push_subs").delete().eq("endpoint", m.endpoint); } else if (r.ok) sent++; else { failed++; console.error("push", new URL(m.endpoint).host, r.status); }
      } catch (e) { failed++; console.error("push", String(e)); }
    }));
    return json({ sent, gone, failed });
  } catch (e) { console.error(String(e)); return json({ error: "Something went wrong" }, 500); }
});
