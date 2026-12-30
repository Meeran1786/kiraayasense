import { InviteTools } from "@/components/owner/InviteTools";
import { EmbedTools } from "@/components/owner/EmbedTools";
import { inviteMessage, inviteUrl, qrSvg, qrUrl } from "@/lib/invite";
import { getT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/site";

const card = { borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" };

/** QR poster, WhatsApp review link and website badge: on the owner dashboard, and right after a claim is sent. */
export async function GrowthKit({ propertyId, name }: { propertyId: string; name: string }) {
  const t = getT();
  const url = inviteUrl(propertyId);
  return (
    <>
      <section className="rounded-xl border p-5" style={card}>
        <h2 className="text-sm font-semibold text-[var(--ks-text)]">
          {t("biz.kit.qr")} · {t("biz.kit.wa")}
        </h2>
        <p className="mb-4 mt-1 text-xs text-[var(--ks-text-muted)]">{t("biz.kit.qrBody")}</p>
        <InviteTools propertyId={propertyId} url={url} message={inviteMessage(name, url)} qrSvg={await qrSvg(qrUrl(propertyId))} />
      </section>
      <section className="rounded-xl border p-5" style={card}>
        <h2 className="text-sm font-semibold text-[var(--ks-text)]">{t("biz.kit.badge")}</h2>
        <p className="mb-4 mt-1 text-xs text-[var(--ks-text-muted)]">{t("biz.kit.badgeBody")}</p>
        <EmbedTools siteUrl={SITE_URL} propertyId={propertyId} name={name} />
      </section>
    </>
  );
}
