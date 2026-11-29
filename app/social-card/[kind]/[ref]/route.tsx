import { ImageResponse } from "next/og";
import { buildContent, type Ref } from "@/lib/social/content";

/**
 * /social-card/<review|tip|cta>/<id or number>: the 1080×1080 picture for a
 * daily social post (Instagram needs one). Built only from site data, so it
 * can't be used to draw arbitrary text.
 */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { kind: string; ref: string } }) {
  let ref: Ref | null = null;
  if (params.kind === "review" && /^[0-9a-f-]{36}$/i.test(params.ref)) ref = { kind: "review", id: params.ref };
  else if ((params.kind === "tip" || params.kind === "cta") && /^\d{1,7}$/.test(params.ref)) ref = { kind: params.kind, n: Number(params.ref) };
  const c = ref ? await buildContent(ref) : null;
  if (!c) return new Response("Not found", { status: 404 });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "#141b2b", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#f5b942" }}>KiraayaSense</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ display: "flex", fontSize: 30, color: "#c9d1e0" }}>{c.subline}</div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>{c.headline}</div>
          {c.body ? <div style={{ display: "flex", fontSize: 38, lineHeight: 1.35, color: "#e8ecf3" }}>{c.body}</div> : null}
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#c9d1e0" }}>Honest, proof-backed reviews · kiraayasense.com</div>
      </div>
    ),
    { width: 1080, height: 1080 }
  );
}
