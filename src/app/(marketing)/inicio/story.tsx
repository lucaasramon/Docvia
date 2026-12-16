"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Fraunces } from "next/font/google";
import { ArrowDown, ArrowRight, Link2, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

const serif = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "600"] });

const CHAPTERS = [
  { nav: "Início", kicker: "Documentação, com memória", title: "Todo documento", accent: "tem uma história.", text: "Acompanhe um deles, da página em branco à assinatura. Na Docvia, cada passo fica registrado." },
  { nav: "Escrever", kicker: "Rascunho", title: "Começa em", accent: "uma página em branco.", text: "Sua equipe escreve direto no navegador, a partir dos seus modelos. O rascunho fica guardado no navegador até a publicação." },
  { nav: "Versionar", kicker: "Versões", title: "Muda muitas vezes.", accent: "Nada se perde.", text: "Cada publicação vira uma versão, com autor, data e o motivo da mudança. Compare ou volte quando precisar." },
  { nav: "Revisar", kicker: "Revisão", title: "Passa pelo olhar", accent: "de quem entende.", text: "Comentários no trecho exato, respostas em linha e nada de anexos perdidos na caixa de entrada." },
  { nav: "Aprovar", kicker: "Aprovação", title: "Alguém diz", accent: "“está valendo”.", text: "O responsável aprova, e a equipe inteira sabe qual versão é a oficial." },
  { nav: "Compartilhar", kicker: "Um link só", title: "O link é o mesmo.", accent: "A versão, sempre a atual.", text: "Envie uma vez. Quando o documento muda, o mesmo link passa a mostrar a versão nova, e as equipes não ficam com cópias diferentes." },
  { nav: "Assinar", kicker: "Assinatura", title: "E vira", accent: "compromisso.", text: "Assinatura por link enviado por e-mail, sem o assinante precisar de conta, com registro para auditoria." },
];
const LAST = CHAPTERS.length - 1;

// Posição da folha em cada capítulo: x em fração da largura, rotações em graus.
const POSES = [
  { x: 0.22, rx: 8, ry: -26, rz: 6, s: 1 },
  { x: -0.22, rx: 0, ry: 14, rz: -3, s: 1.04 },
  { x: 0.2, rx: 14, ry: -30, rz: 2, s: 0.92 },
  { x: -0.2, rx: 2, ry: 12, rz: 1, s: 1 },
  { x: 0.22, rx: 0, ry: -10, rz: -4, s: 1.06 },
  { x: -0.22, rx: 4, ry: 16, rz: 3, s: 0.94 },
  { x: 0.22, rx: 0, ry: 0, rz: 0, s: 1 },
];

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const range = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function Story({ contact }: { contact: string }) {
  const ref = useRef<HTMLElement>(null);
  // t vai de 0 a LAST conforme a rolagem; toda a cena é calculada a partir dele.
  const [t, setT] = useState(0);
  const [size, setSize] = useState({ w: 1440, h: 800 });
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let current = 0;
    let frame = 0;
    const tick = () => {
      const el = ref.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const stageH = window.innerHeight - 64;
        const target = clamp((64 - rect.top) / (rect.height - stageH)) * LAST;
        current = calm ? Math.round(target) : current + (target - current) * 0.12;
        if (Math.abs(target - current) < 0.002) current = calm ? Math.round(target) : target;
        setT(current);
        const w = document.documentElement.clientWidth;
        setSize((s) => (s.w === w && s.h === stageH ? s : { w, h: stageH }));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // "Fazer o tour": rola a página sozinho até o fim da história; qualquer gesto interrompe.
  useEffect(() => {
    if (!touring) return;
    const el = ref.current;
    if (!el) return;
    const end = el.offsetTop + el.offsetHeight - window.innerHeight;
    let y = window.scrollY >= end - 10 ? el.offsetTop : window.scrollY;
    let before = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      y += ((now - before) / 1000) * window.innerHeight * 0.3;
      before = now;
      window.scrollTo({ top: Math.min(y, end), behavior: "instant" });
      if (y >= end) setTouring(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const stop = () => setTouring(false);
    const events = ["wheel", "touchstart", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [touring]);

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    setTouring(false);
    window.scrollTo({ top: el.offsetTop - 64 + (i / LAST) * (el.offsetHeight - (window.innerHeight - 64)) });
  };

  const active = Math.round(t);
  const wide = size.w >= 900;
  const i = Math.min(LAST - 1, Math.floor(t));
  const k = range(t - i, 0.15, 0.85);
  const ease = k * k * (3 - 2 * k);
  const a = POSES[i];
  const b = POSES[i + 1];
  // No celular, a folha encolhe nas cenas com botões para não encostar no texto.
  const withButtons = Math.max(1 - range(t, 0, 0.6), range(t, LAST - 0.6, LAST));
  const pose = {
    x: wide ? mix(a.x, b.x, ease) * Math.min(size.w, 1300) : 0,
    y: wide ? 0 : -size.h * (0.2 + 0.04 * withButtons),
    rx: mix(a.rx, b.rx, ease),
    ry: mix(a.ry, b.ry, ease) * (wide ? 1 : 0.5),
    rz: mix(a.rz, b.rz, ease),
    s: mix(a.s, b.s, ease) * (wide ? Math.min(1, size.h / 640) : Math.min(size.w / 480, (size.h * 0.48) / 500) * (1 - 0.2 * withButtons)),
  };

  return (
    <section id="demonstracao" ref={ref} className="relative bg-[#06101f] text-white" style={{ height: `${CHAPTERS.length * 100}vh` }}>
      <div className="sticky top-16 h-[calc(100svh-4rem)] overflow-hidden">
        {/* Luz de fundo, que acompanha a folha e esverdeia na aprovação */}
        <div
          aria-hidden
          className="absolute top-1/2 left-1/2 h-[720px] w-[720px] rounded-full blur-3xl"
          style={{
            transform: `translate(calc(-50% + ${pose.x}px), -50%)`,
            background: `radial-gradient(closest-side, rgb(${mix(31, 16, range(t, 3.4, 4))} ${mix(111, 150, range(t, 3.4, 4))} ${mix(191, 120, range(t, 3.4, 4))} / 0.45), transparent)`,
          }}
        />
        <div
          aria-hidden
          className={cn(serif.className, "absolute -right-4 bottom-[-4vw] text-[34vw] leading-none text-white/[0.035] italic select-none")}
        >
          {String(active).padStart(2, "0")}
        </div>

        {/* A folha */}
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ perspective: 1400 }}>
          <Sheet t={t} pose={pose} />
        </div>

        {/* Texto dos capítulos */}
        {CHAPTERS.map((c, n) => {
          const shown = 1 - range(Math.abs(t - n), 0.12, 0.4);
          const left = n % 2 === 0;
          const Title = n === 0 ? "h1" : "h2";
          return (
            <div
              key={c.nav}
              inert={n !== active}
              className={cn(
                "absolute inset-x-6 bottom-20 text-center min-[900px]:top-1/2 min-[900px]:bottom-auto min-[900px]:w-[min(38vw,480px)] min-[900px]:text-left",
                left ? "min-[900px]:left-[max(2rem,calc(50%-36rem))] min-[900px]:right-auto" : "min-[900px]:right-[max(2rem,calc(50%-36rem))] min-[900px]:left-auto",
              )}
              style={{ opacity: shown, transform: `translateY(calc(${wide ? "-50%" : "0px"} + ${(n - t) * 60}px))`, visibility: shown === 0 ? "hidden" : "visible" }}
            >
              <p className="font-mono text-[11px] tracking-[0.25em] text-sky-300 uppercase">
                {String(n).padStart(2, "0")} · {c.kicker}
              </p>
              <Title className={cn(serif.className, "mt-3 text-3xl leading-[1.05] sm:text-5xl min-[900px]:text-6xl")}>
                {c.title} <em className="block text-sky-200">{c.accent}</em>
              </Title>
              <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-300 min-[900px]:mx-0 min-[900px]:text-base min-[900px]:leading-7">{c.text}</p>
              {(n === 0 || n === LAST) && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 min-[900px]:justify-start">
                  <a href="#planos" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-sky-100">
                    Ver planos <ArrowRight className="h-4 w-4" />
                  </a>
                  <a href={contact} className="rounded-full px-6 py-3 text-sm font-semibold ring-1 ring-white/30 transition hover:bg-white/10">
                    Solicitar demonstração
                  </a>
                  <Link href="/login" className="px-2 text-sm text-slate-400 underline-offset-4 hover:text-white hover:underline">
                    Entrar
                  </Link>
                </div>
              )}
            </div>
          );
        })}

        {/* Navegação por capítulos */}
        <nav aria-label="Capítulos" className="absolute bottom-4 left-4 flex items-center gap-1 sm:left-6">
          {CHAPTERS.map((c, n) => (
            <button key={c.nav} type="button" onClick={() => goTo(n)} aria-current={n === active ? "step" : undefined} className="group py-3 text-left">
              <span className="relative block h-0.5 w-6 overflow-hidden rounded-full bg-white/20 sm:w-14">
                <span className="absolute inset-y-0 left-0 bg-sky-300" style={{ width: `${range(t, n - 1, n) * 100}%` }} />
              </span>
              <span className={cn("mt-2 hidden text-[11px] sm:block", n === active ? "text-white" : "text-slate-500 group-hover:text-slate-300")}>{c.nav}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setTouring((v) => !v)}
          className="absolute right-4 bottom-4 flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20 sm:right-6"
        >
          {touring ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {touring ? "Pausar" : "Fazer o tour"}
        </button>
        <ArrowDown aria-hidden className="absolute top-4 left-1/2 h-4 w-4 -translate-x-1/2 animate-bounce text-white/50" style={{ opacity: 1 - range(t, 0, 0.2) }} />
      </div>
    </section>
  );
}

type Pose = { x: number; y: number; rx: number; ry: number; rz: number; s: number };

const LINES = [92, 100, 84, 96, 70, 0, 88, 100, 76, 94, 58];

function Sheet({ t, pose }: { t: number; pose: Pose }) {
  const written = 0.18 + range(t, 0.3, 1) * 0.82;
  const fan = range(t, 1.4, 2) * (1 - range(t, 2.4, 2.9));
  const stamp = range(t, 3.55, 3.9);
  const sign = range(t, 5.4, 5.95);
  const shared = range(t, 4.45, 4.85) * (1 - range(t, 5.25, 5.55));
  const status = t > 3.7 ? "Aprovado" : t > 1.5 ? "Em revisão" : "Rascunho";

  return (
    <div
      className="relative h-[500px] w-[380px] shrink-0"
      style={{
        transformStyle: "preserve-3d",
        transform: `translate(${pose.x}px, ${pose.y}px) scale(${pose.s}) rotateX(${pose.rx}deg) rotateY(${pose.ry}deg) rotateZ(${pose.rz}deg)`,
      }}
    >
      {/* Versões anteriores, abrindo atrás da folha atual */}
      {[2, 1].map((n) => (
        <div
          key={n}
          className="absolute inset-0 rounded-md bg-slate-300 shadow-2xl"
          style={{ transform: `translate3d(${n * 62 * fan}px, ${-n * 34 * fan}px, ${-n * 70}px) rotateZ(${n * 3 * fan}deg)`, opacity: 0.25 + fan * 0.65 }}
        >
          <span className="absolute top-2 right-3 font-mono text-xs font-bold text-slate-700" style={{ opacity: fan }}>
            v1.{2 - n}
          </span>
        </div>
      ))}

      <div className="absolute inset-0 rounded-md bg-[#fbfaf6] p-9 text-slate-900 shadow-[0_40px_90px_rgb(0_0_0/0.55)]">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-widest text-slate-400 uppercase">
          <span>DOC-003 · v1.{t > 1.7 ? 2 : 0}</span>
          <span className={cn("rounded-full px-2 py-0.5 ring-1", status === "Aprovado" ? "text-emerald-700 ring-emerald-300" : status === "Em revisão" ? "text-amber-700 ring-amber-300" : "ring-slate-300")}>
            {status}
          </span>
        </div>
        <p className={cn(serif.className, "mt-5 text-2xl leading-tight")}>Especificação do projeto</p>
        <div className="mt-5 space-y-3">
          {LINES.map((width, n) => {
            const fill = clamp(written * LINES.length - n);
            const marked = n === 2 && t > 2.6;
            return (
              <div key={n} className="h-2">
                <div
                  className={cn("h-full rounded-full transition-colors duration-500", marked ? "bg-amber-300" : "bg-slate-200")}
                  style={{ width: `${width * fill}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Assinatura */}
        <div className="absolute inset-x-9 bottom-8">
          <svg viewBox="0 0 280 60" className="h-12 w-44">
            <path
              d="M6 42 C24 2 46 4 38 36 S62 54 76 28 S92 14 96 36 S122 46 134 26 C142 12 150 40 162 34 S188 16 198 34 S232 42 266 14"
              fill="none"
              stroke="#003a6c"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={100}
              strokeDashoffset={100 - sign * 100}
              opacity={sign > 0 ? 1 : 0}
            />
          </svg>
          <div className="flex justify-between border-t border-slate-300 pt-1.5 text-[10px] text-slate-500">
            <span>Carla Mendes · responsável</span>
            <span style={{ opacity: range(t, 5.9, 6) }}>assinado e registrado</span>
          </div>
        </div>

        {/* Carimbo de aprovação */}
        <div
          className="absolute right-8 bottom-28 rounded-lg border-4 border-emerald-600 px-4 py-1.5 text-2xl font-black tracking-widest text-emerald-600 uppercase"
          style={{ opacity: stamp, transform: `translateZ(30px) rotate(-12deg) scale(${1 + (1 - stamp) * 1.8})` }}
        >
          Aprovado
        </div>
      </div>

      {/* Um único link: todas as equipes abrem a mesma versão */}
      <div
        className="absolute -top-5 left-1/2 flex items-center gap-2 rounded-full bg-sky-300 px-4 py-2 font-mono text-xs font-bold whitespace-nowrap text-slate-900 shadow-2xl"
        style={{ opacity: shared, transform: `translate3d(-50%, ${(1 - shared) * -30}px, 100px)` }}
      >
        <Link2 className="h-4 w-4" /> /s/especificacao-do-projeto
      </div>
      {[
        { team: "Financeiro", top: 130, side: -60 },
        { team: "Jurídico", top: 225, side: 230 },
        { team: "Operações", top: 320, side: -30 },
      ].map((c, n) => {
        const show = range(t, 4.55 + n * 0.1, 4.85 + n * 0.1) * (1 - range(t, 5.25, 5.55));
        return (
          <div
            key={c.team}
            className="absolute flex w-48 items-center gap-2.5 rounded-xl bg-white p-3 text-slate-900 shadow-2xl"
            style={{ top: c.top, left: c.side, opacity: show, transform: `translate3d(0, ${(1 - show) * 30}px, 90px)` }}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{c.team[0]}</span>
            <span className="text-xs">
              <b className="block">{c.team}</b>
              <span className="text-emerald-700">vendo a v1.2</span>
            </span>
          </div>
        );
      })}

      {/* Comentários flutuando à frente */}
      {[
        { name: "Bruno", text: "Esse prazo está confirmado?", from: 2.55, top: 110, side: -45 },
        { name: "Ana", text: "Sim, confirmei hoje cedo.", from: 2.75, top: 200, side: 190 },
      ].map((c) => {
        const show = range(t, c.from, c.from + 0.3) * (1 - range(t, 3.3, 3.6));
        return (
          <div
            key={c.name}
            className="absolute w-56 rounded-xl bg-white p-3 text-slate-900 shadow-2xl"
            style={{ top: c.top, left: c.side, opacity: show, transform: `translate3d(0, ${(1 - show) * 30}px, 90px)` }}
          >
            <b className="block text-xs">{c.name}</b>
            <span className="text-xs text-slate-600">{c.text}</span>
          </div>
        );
      })}
    </div>
  );
}
