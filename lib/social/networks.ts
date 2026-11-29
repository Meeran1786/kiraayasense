import "server-only";
import { createHmac, randomBytes } from "crypto";

/**
 * Posting to KiraayaSense's own social accounts with each network's official
 * API. A network is used only when its keys are in .env (deploy/README.md,
 * "Social auto-posting"); the rest are skipped. Nothing here ever throws:
 * each result says what happened, for the log.
 */
export interface SocialPost {
  /** Main text. Kept under 280 characters with the link for X. */
  text: string;
  /** Page on kiraayasense.com the post is about. */
  url: string;
  /** Square PNG for Instagram (Instagram posts need a picture). */
  imageUrl: string;
}

export type PostResult = { network: string; ok: boolean; detail: string };

const GRAPH = "https://graph.facebook.com/v21.0";
const env = (k: string) => (process.env[k] ?? "").trim();
const timeout = () => AbortSignal.timeout(30_000);

async function call(url: string, init: RequestInit): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const res = await fetch(url, { ...init, signal: timeout() });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, body };
}

const errorOf = (body: Record<string, unknown>) =>
  JSON.stringify((body.error as Record<string, unknown>)?.message ?? body.detail ?? body.description ?? body).slice(0, 300);

/** Facebook Page: FB_PAGE_ID + FB_PAGE_TOKEN (a long-lived Page access token). */
async function facebook(p: SocialPost): Promise<PostResult | null> {
  const id = env("FB_PAGE_ID"), token = env("FB_PAGE_TOKEN");
  if (!id || !token) return null;
  const r = await call(`${GRAPH}/${id}/feed`, {
    method: "POST",
    body: new URLSearchParams({ message: p.text, link: p.url, access_token: token }),
  });
  return { network: "facebook", ok: r.ok, detail: r.ok ? String(r.body.id) : errorOf(r.body) };
}

/** Instagram business account linked to the Page: IG_USER_ID + the same FB_PAGE_TOKEN. */
async function instagram(p: SocialPost): Promise<PostResult | null> {
  const id = env("IG_USER_ID"), token = env("FB_PAGE_TOKEN");
  if (!id || !token) return null;
  // Links aren't clickable in Instagram captions, so the caption says where to look.
  const caption = `${p.text.replace(/https?:\/\/\S+/g, "").trim()}\n\nLink in bio · kiraayasense.com`;
  const media = await call(`${GRAPH}/${id}/media`, {
    method: "POST",
    body: new URLSearchParams({ image_url: p.imageUrl, caption, access_token: token }),
  });
  if (!media.ok) return { network: "instagram", ok: false, detail: errorOf(media.body) };
  const pub = await call(`${GRAPH}/${id}/media_publish`, {
    method: "POST",
    body: new URLSearchParams({ creation_id: String(media.body.id), access_token: token }),
  });
  return { network: "instagram", ok: pub.ok, detail: pub.ok ? String(pub.body.id) : errorOf(pub.body) };
}

/** OAuth 1.0a header for X's API (user context, HMAC-SHA1). */
function oauthHeader(method: string, url: string, keys: { ck: string; cs: string; at: string; as: string }) {
  const pct = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  const params: Record<string, string> = {
    oauth_consumer_key: keys.ck,
    oauth_nonce: randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: keys.at,
    oauth_version: "1.0",
  };
  const base = Object.keys(params).sort().map((k) => `${pct(k)}=${pct(params[k])}`).join("&");
  const sigBase = [method.toUpperCase(), pct(url), pct(base)].join("&");
  params.oauth_signature = createHmac("sha1", `${pct(keys.cs)}&${pct(keys.as)}`).update(sigBase).digest("base64");
  return "OAuth " + Object.keys(params).sort().map((k) => `${pct(k)}="${pct(params[k])}"`).join(", ");
}

/** X (Twitter): X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET (app with Read and write). */
async function x(p: SocialPost): Promise<PostResult | null> {
  const keys = { ck: env("X_API_KEY"), cs: env("X_API_SECRET"), at: env("X_ACCESS_TOKEN"), as: env("X_ACCESS_SECRET") };
  if (!keys.ck || !keys.cs || !keys.at || !keys.as) return null;
  const url = "https://api.twitter.com/2/tweets";
  // X counts any link as 23 characters.
  const room = 280 - 24;
  const body = p.text.length > room ? p.text.slice(0, room - 1).trimEnd() + "…" : p.text;
  const r = await call(url, {
    method: "POST",
    headers: { Authorization: oauthHeader("POST", url, keys), "Content-Type": "application/json" },
    body: JSON.stringify({ text: `${body}\n${p.url}` }),
  });
  return { network: "x", ok: r.ok, detail: r.ok ? String((r.body.data as Record<string, unknown>)?.id) : errorOf(r.body) };
}

/** Telegram channel: TELEGRAM_BOT_TOKEN + TELEGRAM_CHANNEL (e.g. @kiraayasense), bot added as channel admin. */
async function telegram(p: SocialPost): Promise<PostResult | null> {
  const token = env("TELEGRAM_BOT_TOKEN"), chat = env("TELEGRAM_CHANNEL");
  if (!token || !chat) return null;
  const r = await call(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: `${p.text}\n\n${p.url}` }),
  });
  return { network: "telegram", ok: r.ok, detail: r.ok ? "sent" : errorOf(r.body) };
}

export const NETWORKS = [facebook, instagram, x, telegram];

export async function postEverywhere(p: SocialPost): Promise<PostResult[]> {
  const results = await Promise.all(
    NETWORKS.map((n) =>
      n(p).catch((e): PostResult => ({ network: n.name, ok: false, detail: e instanceof Error ? e.message : String(e) }))
    )
  );
  return results.filter((r): r is PostResult => r !== null);
}

/** Which networks have keys, for the admin page and the dry run. */
export function configuredNetworks(): string[] {
  const has = (...ks: string[]) => ks.every((k) => env(k));
  return [
    has("FB_PAGE_ID", "FB_PAGE_TOKEN") && "facebook",
    has("IG_USER_ID", "FB_PAGE_TOKEN") && "instagram",
    has("X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET") && "x",
    has("TELEGRAM_BOT_TOKEN", "TELEGRAM_CHANNEL") && "telegram",
  ].filter((n): n is string => !!n);
}
