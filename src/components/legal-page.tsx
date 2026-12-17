import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalLinks } from "@/components/legal-links";
import { LEGAL, isLegalDraft } from "@/lib/legal";

export type LegalSection = { title: string; paragraphs?: string[]; items?: string[] };

export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  const [year, month, day] = LEGAL.version.split("-");
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="Página inicial">
            <Logo />
          </Link>
          <LegalLinks />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10 text-slate-700">
        {isLegalDraft && (
          <p className="mb-8 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <strong>Rascunho.</strong> Os campos entre colchetes ainda precisam ser preenchidos, e o texto precisa da revisão de um advogado.
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">
          Versão de {day}/{month}/{year}
        </p>
        <p className="mt-6 leading-relaxed">{intro}</p>
        {sections.map((s, i) => (
          <section key={s.title} className="mt-8">
            <h2 className="text-lg font-semibold text-slate-900">
              {i + 1}. {s.title}
            </h2>
            {s.paragraphs?.map((p) => (
              <p key={p} className="mt-3 leading-relaxed">
                {p}
              </p>
            ))}
            {s.items && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed">
                {s.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
