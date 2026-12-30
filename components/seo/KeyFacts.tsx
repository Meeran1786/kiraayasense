import type { ReactNode } from "react";

export interface KeyFact {
  label: string;
  value: ReactNode;
}

/** The "Quick verdict" table: facts as label and value, so people and answer engines can lift them as they are. */
export function KeyFacts({ title, facts }: { title: string; facts: KeyFact[] }) {
  if (!facts.length) return null;
  return (
    <section className="mt-4 max-w-3xl overflow-hidden rounded-xl border" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
      <h2 className="px-4 pb-1 pt-3 text-sm font-semibold text-[var(--ks-text)]">{title}</h2>
      <table className="w-full text-start text-sm">
        <tbody>
          {facts.map((f) => (
            <tr key={f.label} className="border-t align-top" style={{ borderColor: "var(--ks-border)" }}>
              <th scope="row" className="w-2/5 px-4 py-2 text-start font-normal text-[var(--ks-text-muted)] sm:w-1/3">{f.label}</th>
              <td className="py-2 pe-4 font-medium text-[var(--ks-text)]">{f.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
