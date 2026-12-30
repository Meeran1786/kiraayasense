import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL } from "@/lib/site";

export interface Faq {
  q: string;
  a: string;
}

/** Questions and answers built from the page's data, in English like the summary. `markup` adds FAQPage data. */
export function QuickAnswers({ faq, path, markup }: { faq: Faq[]; path: string; markup: boolean }) {
  if (!faq.length) return null;
  return (
    <section className="rounded-xl border p-5" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }} lang="en" dir="ltr">
      <h2 className="text-sm font-semibold text-[var(--ks-text)]">Quick answers</h2>
      <dl className="mt-3 flex flex-col gap-4">
        {faq.map((f) => (
          <div key={f.q}>
            <dt className="text-sm font-medium text-[var(--ks-text)]">{f.q}</dt>
            <dd className="mt-1 text-sm text-[var(--ks-text-muted)]">{f.a}</dd>
          </div>
        ))}
      </dl>
      {markup && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            url: `${SITE_URL}${path}`,
            mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
          }}
        />
      )}
    </section>
  );
}
