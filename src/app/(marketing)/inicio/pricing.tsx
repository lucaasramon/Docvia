"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { PLANS, type PlanKey } from "@/lib/plans";

const CONTACT = "mailto:contato@docvia.com?subject=Quero%20conhecer%20a%20Docvia";

type Plan = {
  name: string;
  tagline: string;
  key: PlanKey;
  monthly?: number;
  yearly?: number; // total cobrado por ano (equivale a 10 meses)
  highlight?: boolean;
  cta: string;
  features: { text: string; included: boolean }[];
};

const CARDS: Plan[] = [
  {
    key: "ESSENCIAL",
    name: "Essencial",
    tagline: "Para times pequenos começando a organizar a documentação.",
    monthly: PLANS.ESSENCIAL.price?.monthly,
    yearly: PLANS.ESSENCIAL.price?.yearly,
    cta: "Assinar agora",
    features: [
      { text: "Até 5 usuários", included: true },
      { text: "Até 10 projetos", included: true },
      { text: "5 GB de armazenamento", included: true },
      { text: "Versionamento, comentários e busca", included: true },
      { text: "Exportação em PDF e Word", included: true },
      { text: "Suporte por e-mail", included: true },
      { text: "Fluxo de aprovação e links públicos", included: false },
      { text: "Assinatura por e-mail", included: false },
      { text: "Recursos de IA", included: false },
    ],
  },
  {
    key: "PROFISSIONAL",
    name: "Profissional",
    tagline: "Para equipes que precisam de aprovação, assinatura e IA.",
    monthly: PLANS.PROFISSIONAL.price?.monthly,
    yearly: PLANS.PROFISSIONAL.price?.yearly,
    highlight: true,
    cta: "Assinar agora",
    features: [
      { text: "Até 20 usuários", included: true },
      { text: "Projetos ilimitados", included: true },
      { text: "50 GB de armazenamento", included: true },
      { text: "Tudo do Essencial", included: true },
      { text: "Fluxo de revisão e aprovação", included: true },
      { text: "Links públicos de compartilhamento", included: true },
      { text: "Assinatura por e-mail (50 pedidos/mês)", included: true },
      { text: "IA: rascunhos, perguntas, reuniões e BPMN", included: true },
      { text: "Suporte prioritário", included: true },
    ],
  },
  {
    key: "EMPRESARIAL",
    name: "Empresarial",
    tagline: "Para operações maiores, com exigências de auditoria e suporte.",
    cta: "Falar com a equipe",
    features: [
      { text: "Usuários ilimitados", included: true },
      { text: "Projetos ilimitados", included: true },
      { text: "Armazenamento sob medida", included: true },
      { text: "Tudo do Profissional", included: true },
      { text: "Assinaturas ilimitadas", included: true },
      { text: "Limite de IA ampliado", included: true },
      { text: "Implantação acompanhada", included: true },
      { text: "Suporte dedicado", included: true },
    ],
  },
];

const brl = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 0 });

export function Pricing() {
  const [yearly, setYearly] = useState(false);

  return (
    <section id="planos" className="scroll-mt-16 bg-slate-50 py-24">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold tracking-wide text-brand-700 uppercase ring-1 ring-brand-100">
            Planos
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Um plano para o tamanho da sua equipe</h2>
          <p className="mt-4 text-lg text-slate-600">
            O preço é por equipe, não por pessoa. Quem recebe um link ou assina um documento <strong className="font-semibold text-slate-800">não precisa de conta e não conta como usuário</strong>.
          </p>

          <div role="group" aria-label="Período de cobrança" className="mt-8 inline-flex items-center rounded-full bg-white p-1 text-sm font-medium shadow-sm ring-1 ring-slate-200">
            <button
              type="button"
              onClick={() => setYearly(false)}
              aria-pressed={!yearly}
              className={`rounded-full px-5 py-2 transition ${!yearly ? "bg-brand-600 text-white shadow" : "text-slate-600 hover:text-slate-900"}`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setYearly(true)}
              aria-pressed={yearly}
              className={`flex items-center gap-2 rounded-full px-5 py-2 transition ${yearly ? "bg-brand-600 text-white shadow" : "text-slate-600 hover:text-slate-900"}`}
            >
              Anual
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${yearly ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-700"}`}>2 meses grátis</span>
            </button>
          </div>
        </div>

        <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3">
          {CARDS.map((p) => (
            <div
              key={p.name}
              className={`relative flex flex-col rounded-2xl bg-white p-8 ${
                p.highlight ? "border-2 border-brand-600 shadow-xl shadow-brand-600/10 lg:-my-4 lg:py-12" : "border border-slate-200 shadow-sm"
              }`}
            >
              {p.highlight && (
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-4 py-1 text-xs font-semibold text-white shadow">Recomendado</span>
              )}
              <h3 className="text-lg font-semibold text-slate-900">{p.name}</h3>
              <p className="mt-1 min-h-12 text-sm leading-6 text-slate-500">{p.tagline}</p>

              <div className="mt-6 min-h-[84px]">
                {p.monthly ? (
                  <>
                    <p className="flex items-baseline gap-1">
                      <span className="text-sm font-medium text-slate-500">R$</span>
                      <span className="text-5xl font-bold tracking-tight text-slate-900">{brl(yearly ? Math.round(p.yearly! / 12) : p.monthly)}</span>
                      <span className="text-sm text-slate-500">/mês</span>
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{yearly ? `Cobrado R$ ${brl(p.yearly!)} por ano` : "Cobrado mensalmente"}</p>
                  </>
                ) : (
                  <>
                    <p className="text-4xl font-bold tracking-tight text-slate-900">Sob consulta</p>
                    <p className="mt-1 text-sm text-slate-500">Proposta montada para o seu cenário</p>
                  </>
                )}
              </div>

              <a
                href={p.monthly ? `/contratar?plano=${p.key}&ciclo=${yearly ? "ANUAL" : "MENSAL"}` : CONTACT}
                className={`mt-6 block rounded-lg px-5 py-3 text-center text-sm font-semibold transition ${
                  p.highlight
                    ? "bg-brand-600 text-white shadow-lg shadow-brand-600/25 hover:bg-brand-700"
                    : "text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                }`}
              >
                {p.cta}
              </a>

              <ul className="mt-8 space-y-3 border-t border-slate-100 pt-6 text-sm">
                {p.features.map((f) => (
                  <li key={f.text} className={`flex items-start gap-3 ${f.included ? "text-slate-700" : "text-slate-400"}`}>
                    {f.included ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Minus className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                    )}
                    {f.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-slate-500">Valores em reais, por equipe. Não sabe qual plano escolher? Fale com a gente e ajudamos a decidir.</p>
      </div>
    </section>
  );
}
