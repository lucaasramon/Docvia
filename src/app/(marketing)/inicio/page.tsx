import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ClipboardCheck,
  FileClock,
  FileSignature,
  History,
  Link2,
  Lock,
  MessageSquareText,
  Network,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Pricing } from "./pricing";
import { Story } from "./story";

const CONTACT = "/contato";

export const metadata: Metadata = {
  title: { absolute: "Docvia · Documentação de projetos com versão, revisão e assinatura" },
  description:
    "Centralize a documentação dos seus projetos. Cada alteração vira uma versão, cada decisão fica registrada e cada documento passa por revisão, aprovação e assinatura, tudo em um só lugar.",
  openGraph: {
    title: "Docvia · Documentação de projetos que você pode provar",
    description: "Versionamento automático, revisão e aprovação, assinatura por e-mail e trilha de auditoria completa.",
    type: "website",
    locale: "pt_BR",
  },
};

export default function LandingPage() {
  return (
    <div className="bg-white text-slate-900">
      <Header />
      <main>
        <Story contact={CONTACT} />
        <Pillars />
        <Problem />
        <Features />
        <HowItWorks />
        <AiSection />
        <Trust />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Peças reutilizáveis                                                 */
/* ------------------------------------------------------------------ */

function Eyebrow({ children, light }: { children: React.ReactNode; light?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase ${
        light ? "bg-white/10 text-brand-100 ring-1 ring-white/20" : "bg-brand-50 text-brand-700 ring-1 ring-brand-100"
      }`}
    >
      {children}
    </span>
  );
}

function CtaButtons({ light }: { light?: boolean }) {
  return (
    <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
      <a
        href={CONTACT}
        className={`group inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3.5 text-sm font-semibold shadow-lg transition ${
          light ? "bg-white text-brand-800 hover:bg-brand-50" : "bg-brand-600 text-white shadow-brand-600/25 hover:bg-brand-700"
        }`}
      >
        Solicitar demonstração
        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </a>
      <Link
        href="/login"
        className={`inline-flex items-center justify-center rounded-lg px-6 py-3.5 text-sm font-semibold ring-1 transition ${
          light ? "text-white ring-white/30 hover:bg-white/10" : "text-slate-700 ring-slate-300 hover:bg-slate-50"
        }`}
      >
        Já tenho conta
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cabeçalho                                                           */
/* ------------------------------------------------------------------ */

function Header() {
  const links = [
    { href: "#demonstracao", label: "Demonstração" },
    { href: "#recursos", label: "Recursos" },
    { href: "#como-funciona", label: "Como funciona" },
    { href: "#seguranca", label: "Segurança" },
    { href: "#planos", label: "Planos" },
    { href: "#perguntas", label: "Perguntas" },
  ];
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="Docvia, página inicial">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="transition hover:text-brand-600">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className="hidden rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:block">
            Entrar
          </Link>
          <a href={CONTACT} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700">
            Solicitar demonstração
          </a>
        </div>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */

function Pillars() {
  const items = [
    { icon: History, title: "Cada alteração vira versão", text: "Consulte, compare e restaure qualquer versão anterior." },
    { icon: ScrollText, title: "Quem fez o quê, e quando", text: "Trilha de auditoria por projeto e por sistema." },
    { icon: ClipboardCheck, title: "Só o aprovado vale", text: "Revisão e aprovação pelo responsável do projeto." },
    { icon: FileSignature, title: "Assinatura por e-mail", text: "Seu cliente assina sem precisar criar conta." },
  ];
  return (
    <section className="border-y border-slate-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => (
          <div key={i.title} className="bg-white p-6">
            <i.icon className="h-5 w-5 text-brand-600" />
            <p className="mt-3 font-semibold text-slate-900">{i.title}</p>
            <p className="mt-1 text-sm leading-6 text-slate-500">{i.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Problema → solução                                                  */
/* ------------------------------------------------------------------ */

function Problem() {
  const before = [
    "Arquivos espalhados entre e-mail, pastas e chats",
    "Ninguém sabe qual é a versão certa",
    "Aprovações por mensagem, sem registro",
    "Decisões que ninguém lembra por que foram tomadas",
  ];
  const after = [
    "Um lugar único, organizado por projeto",
    "Versão atual sempre clara; as anteriores, a um clique",
    "Fluxo de status e aprovação com responsável definido",
    "Cada trecho mostra quem escreveu, quando e por quê",
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <Eyebrow>O problema</Eyebrow>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Documentação espalhada custa caro quando alguém pergunta &ldquo;de onde saiu isso?&rdquo;
        </h2>
        <p className="mt-4 text-lg text-slate-600">A Docvia troca a confusão por um processo simples e rastreável, que a equipe realmente usa.</p>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8">
          <p className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Sem a Docvia</p>
          <ul className="mt-5 space-y-4">
            {before.map((t) => (
              <li key={t} className="flex gap-3 text-slate-600">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-500">×</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-brand-200 bg-linear-to-br from-brand-50 to-white p-8 shadow-sm">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">Com a Docvia</p>
          <ul className="mt-5 space-y-4">
            {after.map((t) => (
              <li key={t} className="flex gap-3 font-medium text-slate-800">
                <Check className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-brand-600 p-1 text-white" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Recursos                                                            */
/* ------------------------------------------------------------------ */

function Features() {
  const big = [
    {
      icon: History,
      title: "Versionamento que não deixa buraco",
      text: "Alteração menor (1.0 → 1.1) ou maior (1.1 → 2.0), sempre com um resumo do que mudou. Compare duas versões e restaure qualquer uma sem perder nada, porque restaurar cria uma nova versão.",
    },
    {
      icon: MessageSquareText,
      title: "Revisão direto no trecho certo",
      text: "Selecione um parágrafo e comente. Responda, mencione colegas com @ e marque como resolvido. Cada trecho conta a sua história: quem escreveu, em qual versão e por qual motivo.",
    },
  ];
  const small = [
    { icon: ClipboardCheck, title: "Fluxo de aprovação", text: "Rascunho, Em revisão, Aprovado. Só o responsável aprova, e documento alterado volta para revisão." },
    { icon: FileSignature, title: "Assinatura por e-mail", text: "Cada pessoa recebe um link pessoal, lê a versão e assina. Um certificado registra tudo." },
    { icon: Link2, title: "Links de compartilhamento", text: "Link interno ou público somente leitura, com validade, versão fixa e desativação a qualquer momento." },
    { icon: Lock, title: "Edição sem conflito", text: "Só uma pessoa edita por vez, e o sistema avisa antes de sobrescrever o trabalho de alguém." },
    { icon: Workflow, title: "Fluxos BPMN a partir do texto", text: "Transforme a descrição de um processo em diagrama, com o trecho de origem de cada elemento." },
    { icon: Users, title: "Projetos e permissões", text: "Responsável, editor e leitor. Projeto arquivado vira somente leitura, até para o administrador." },
    { icon: FileClock, title: "Exporte em PDF e Word", text: "Qualquer versão, no formato que o cliente ou a auditoria pedir, com imagens incluídas." },
    { icon: Network, title: "Busca em todas as versões", text: "Encontre por título, código, tag, arquivo ou pelo conteúdo, inclusive de versões antigas." },
  ];
  return (
    <section id="recursos" className="scroll-mt-16 bg-slate-50 py-24">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-2xl text-center">
          <Eyebrow>Recursos</Eyebrow>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Tudo o que a sua documentação precisa para ser levada a sério</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {big.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-md shadow-brand-600/25">
                <f.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 text-xl font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-2 leading-7 text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {small.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-brand-200 hover:shadow-md">
              <f.icon className="h-5 w-5 text-brand-600" />
              <h3 className="mt-4 font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Como funciona                                                       */
/* ------------------------------------------------------------------ */

function HowItWorks() {
  const steps = [
    {
      n: "1",
      title: "Crie o projeto e convide a equipe",
      text: "Cada projeto ganha um código, seus membros e seus documentos. Use modelos prontos de requisitos, arquitetura, ata, POP, testes e manual.",
    },
    {
      n: "2",
      title: "Escreva, revise e aprove",
      text: "Edite no navegador ou envie arquivos (PDF, Word, Excel). Cada publicação gera uma versão; o responsável revisa e aprova.",
    },
    {
      n: "3",
      title: "Compartilhe e colete assinaturas",
      text: "Envie por link ou peça assinaturas por e-mail. Tudo fica na trilha de auditoria, pronto para quando alguém precisar comprovar.",
    },
  ];
  return (
    <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <Eyebrow>Como funciona</Eyebrow>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Do primeiro rascunho ao documento assinado em três passos</h2>
      </div>
      <ol className="mt-14 grid gap-8 md:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white shadow-lg shadow-brand-600/25">
              {s.n}
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">{s.title}</h3>
            <p className="mt-2 leading-7 text-slate-600">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* IA                                                                  */
/* ------------------------------------------------------------------ */

function AiSection() {
  const items = [
    { title: "Rascunhos e reescrita", text: "Melhore, resuma, traduza ou escreva a partir de uma descrição, direto no editor." },
    { title: "Da reunião para os documentos", text: "Cole a transcrição: a IA lista decisões e pendências e propõe as mudanças em cada documento." },
    { title: "Pergunte aos seus documentos", text: "Respostas em linguagem natural que citam o código do documento, com link para conferir." },
    { title: "Revisão assistida", text: "Aponta trechos confusos, lacunas e contradições, como comentários que você aceita ou descarta." },
  ];
  const bullets = [
    "Responde apenas com base no conteúdo dos documentos",
    "Os pedidos não são armazenados pelo provedor para consulta posterior",
    "Limite de uso por pessoa para controlar custos",
  ];
  return (
    <section className="relative overflow-hidden bg-brand-900 py-24 text-white">
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-32 h-[420px] w-[420px] rounded-full bg-brand-500/30 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <Eyebrow light>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Inteligência artificial opcional
          </Eyebrow>
          <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">IA que ajuda, mas quem decide é a sua equipe</h2>
          <p className="mt-4 text-lg leading-8 text-brand-100">
            A IA nunca altera um documento sozinha. Toda sugestão aparece numa prévia, e a pessoa escolhe aplicar ou descartar. Sem a chave de IA ativada, os
            recursos simplesmente não aparecem e o restante funciona normalmente.
          </p>
          <ul className="mt-6 space-y-2 text-brand-100">
            {bullets.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <div key={i.title} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 backdrop-blur">
              <h3 className="font-semibold">{i.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-brand-100">{i.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Segurança e confiança                                               */
/* ------------------------------------------------------------------ */

function Trust() {
  const items = [
    { icon: ShieldCheck, title: "Regras aplicadas no servidor", text: "Permissões e projeto arquivado são verificados no servidor, não apenas escondidos na tela." },
    { icon: ScrollText, title: "Auditoria completa", text: "Cada ação relevante registra quem fez, o quê e quando, por projeto e no sistema todo." },
    { icon: Lock, title: "Acesso por perfil", text: "Administrador, responsável, editor e leitor, com permissões distintas em cada projeto." },
    { icon: History, title: "Nada se perde", text: "Versões nunca são sobrescritas, e arquivos idênticos são detectados pela impressão digital (SHA-256)." },
    { icon: FileSignature, title: "Assinatura rastreável", text: "Links pessoais de assinatura e certificado com o registro das assinaturas coletadas." },
    { icon: BadgeCheck, title: "Proteção no login", text: "Limite de tentativas por e-mail contra acessos indevidos." },
  ];
  return (
    <section id="seguranca" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <Eyebrow>Segurança e confiança</Eyebrow>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Feita para quando a documentação precisa resistir a uma auditoria</h2>
        <p className="mt-4 text-lg text-slate-600">Controle, rastreabilidade e transparência em cada passo, sem depender da memória de ninguém.</p>
      </div>
      <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <div key={i.title} className="flex gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <i.icon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-semibold text-slate-900">{i.title}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{i.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                 */
/* ------------------------------------------------------------------ */

const FAQ = [
  { q: "Preciso instalar alguma coisa?", a: "Não. A Docvia funciona direto no navegador, tanto para editar documentos quanto para revisar, aprovar e assinar." },
  { q: "Quem recebe um pedido de assinatura precisa ter conta?", a: "Não. Cada pessoa recebe um link pessoal por e-mail para ler a versão e assinar, sem cadastro." },
  { q: "Consigo voltar a uma versão antiga?", a: "Sim. Você pode visualizar, comparar e restaurar qualquer versão. Restaurar cria uma nova versão, então nada é sobrescrito." },
  { q: "Posso enviar arquivos que já tenho (PDF, Word, Excel)?", a: "Sim. Além de documentos editáveis, você envia arquivos de até 50 MB, com versionamento e histórico iguais aos demais." },
  { q: "A inteligência artificial é obrigatória?", a: "Não. Ela é opcional. Quando ativada, nunca altera documentos sozinha, e toda sugestão passa pela decisão de uma pessoa." },
  { q: "Como funciona a contratação?", a: "Escolha o plano que cabe na sua equipe e solicite uma demonstração. Conversamos sobre o seu cenário, mostramos o sistema e fechamos a contratação com você. Quem recebe links ou assina documentos não precisa de conta e não conta como usuário." },
];

function Faq() {
  return (
    <section id="perguntas" className="scroll-mt-16 py-24">
      <div className="mx-auto max-w-3xl px-5">
        <div className="text-center">
          <Eyebrow>Perguntas frequentes</Eyebrow>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Dúvidas comuns antes de começar</h2>
        </div>
        <div className="mt-10 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-6 open:bg-brand-50/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="text-2xl leading-none font-light text-brand-600 transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 leading-7 text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CTA final e rodapé                                                  */
/* ------------------------------------------------------------------ */

function FinalCta() {
  return (
    <section className="px-5 py-24">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-linear-to-br from-brand-700 to-brand-900 px-6 py-16 text-center text-white shadow-2xl shadow-brand-900/20 sm:px-12">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[600px] -translate-x-1/2 rounded-full bg-brand-500/40 blur-3xl" />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Pare de procurar a versão certa. Comece a provar o que foi decidido.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-brand-100">Agende uma demonstração e veja a Docvia funcionando com o cenário da sua equipe.</p>
          <div className="mt-8 flex justify-center">
            <CtaButtons light />
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate-500 sm:flex-row">
        <Logo />
        <p>© {new Date().getFullYear()} Docvia. Todos os direitos reservados.</p>
        <div className="flex gap-5">
          <a href={CONTACT} className="hover:text-brand-600">
            Contato
          </a>
          <Link href="/login" className="hover:text-brand-600">
            Entrar
          </Link>
          <Link href="/termos" className="hover:text-brand-600">
            Termos
          </Link>
          <Link href="/privacidade" className="hover:text-brand-600">
            Privacidade
          </Link>
        </div>
      </div>
    </footer>
  );
}
