"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Check, FileSignature, History, MessageSquareText, PenLine, Pause, Play, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: PenLine, title: "Escreva", text: "Edite direto no navegador, como em um editor de texto." },
  { icon: Upload, title: "Publique a versão", text: "Diga o que mudou. A versão anterior fica guardada." },
  { icon: MessageSquareText, title: "Revise", text: "A equipe comenta exatamente no trecho que precisa de atenção." },
  { icon: BadgeCheck, title: "Aprove", text: "O responsável aprova, e todos sabem qual versão vale." },
  { icon: FileSignature, title: "Assine", text: "Quem precisa assina pelo link recebido por e-mail, sem criar conta." },
];

const STEP_MS = 4500;
const TICK_MS = 50;
const SENTENCE = "A entrega da primeira fase acontece até o final do segundo trimestre.";
const HIGHLIGHT = "final do segundo trimestre";

export function Demo() {
  // step = cena atual; progress = 0..100 dentro da cena. Toda a animação sai desses dois valores.
  const [{ step, progress }, setFrame] = useState({ step: 0, progress: 0 });
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Só anima quando a demonstração está na tela.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Quem pede menos movimento no sistema operacional vê as cenas prontas, trocando só no clique.
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = requestAnimationFrame(() => {
      setPlaying(false);
      setFrame({ step: 0, progress: 100 });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const id = setInterval(() => {
      setFrame((f) => {
        const next = f.progress + (TICK_MS / STEP_MS) * 100;
        return next >= 100 ? { step: (f.step + 1) % STEPS.length, progress: 0 } : { step: f.step, progress: next };
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, visible]);

  const select = (i: number) => setFrame({ step: i, progress: playing ? 0 : 100 });

  return (
    <section id="demonstracao" className="scroll-mt-16 bg-white py-24">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold tracking-wide text-brand-700 uppercase ring-1 ring-brand-100">
            Veja funcionando
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Do primeiro texto à assinatura, em um só lugar</h2>
        </div>

        <div ref={ref} className="mt-12 grid gap-6 lg:grid-cols-[320px_1fr]">
          <ol className="space-y-2">
            {STEPS.map((s, i) => {
              const active = i === step;
              return (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() => select(i)}
                    aria-current={active ? "step" : undefined}
                    className={cn("w-full overflow-hidden rounded-xl p-4 text-left ring-1 transition", active ? "bg-brand-50 ring-brand-200" : "ring-transparent hover:bg-slate-50")}
                  >
                    <span className="flex items-center gap-3">
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500")}>
                        <s.icon className="h-4 w-4" />
                      </span>
                      <span className={cn("font-semibold", active ? "text-slate-900" : "text-slate-600")}>{s.title}</span>
                    </span>
                    {active && (
                      <>
                        <span className="mt-2 block pl-11 text-sm leading-6 text-slate-600">{s.text}</span>
                        <span aria-hidden className="mt-3 ml-11 block h-1 overflow-hidden rounded-full bg-brand-100">
                          <span className="block h-full bg-brand-600" style={{ width: `${progress}%` }} />
                        </span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-xl shadow-brand-900/10">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
              <span className="h-3 w-3 rounded-full bg-slate-300" />
              <span className="h-3 w-3 rounded-full bg-slate-300" />
              <span className="h-3 w-3 rounded-full bg-slate-300" />
              <span className="ml-3 truncate text-xs text-slate-400">Especificação do projeto · DOC-003</span>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "Pausar" : "Reproduzir"}
              </button>
            </div>
            {/* Ilustração: o texto de cada passo já está na lista ao lado. */}
            <div aria-hidden>
              <Scene step={step} progress={progress} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const pop = (show: boolean) => cn("transition-all duration-500", show ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-3 scale-95 opacity-0");

function Scene({ step, progress }: { step: number; progress: number }) {
  const typed = step === 0 ? SENTENCE.slice(0, Math.round((SENTENCE.length * Math.min(progress, 75)) / 75)) : SENTENCE;
  const published = step > 1 || (step === 1 && progress > 55);
  const approved = step > 3 || (step === 3 && progress > 45);
  const highlighted = step === 2 && progress > 15;
  const [before, after] = SENTENCE.split(HIGHLIGHT);

  return (
    <div className="relative min-h-[420px] p-4 sm:p-6">
      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-medium ring-1 transition-colors duration-500",
              approved ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : published ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-slate-100 text-slate-600 ring-slate-200",
            )}
          >
            {approved ? "Aprovado" : published ? "Em revisão" : "Rascunho"}
          </span>
          <span className="rounded bg-brand-50 px-2 py-0.5 font-mono font-semibold text-brand-700">v{published ? "1.1" : "1.0"}</span>
        </div>
        <h3 className="mt-3 text-lg font-bold text-slate-900 sm:text-xl">Especificação do projeto</h3>
        <div className="mt-3 h-2.5 w-11/12 rounded bg-slate-100" />
        <div className="mt-2 h-2.5 w-4/5 rounded bg-slate-100" />
        <p className="mt-4 min-h-14 text-sm leading-7 text-slate-700 sm:text-[15px]">
          {highlighted ? (
            <>
              {before}
              <mark className="rounded bg-amber-100 px-1 ring-1 ring-amber-300">{HIGHLIGHT}</mark>
              {after}
            </>
          ) : (
            typed
          )}
          {step === 0 && progress < 85 && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-brand-600" />}
        </p>
        <div className="mt-4 h-2.5 w-3/4 rounded bg-slate-100" />
        <div className="mt-2 h-2.5 w-2/3 rounded bg-slate-100" />
      </div>

      {/* Publicar versão */}
      {step === 1 && (
        <div className="absolute inset-x-4 bottom-4 sm:right-8 sm:bottom-8 sm:left-auto sm:w-80">
          <div className={cn("rounded-xl bg-white p-4 shadow-2xl ring-1 ring-slate-200", pop(progress > 8))}>
            {progress <= 55 ? (
              <>
                <p className="text-sm font-semibold text-slate-900">O que mudou nesta versão?</p>
                <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">Prazo da primeira fase definido</p>
                <p className={cn("mt-3 rounded-md px-3 py-2 text-center text-sm font-semibold text-white transition", progress > 45 ? "scale-95 bg-brand-800" : "bg-brand-600")}>
                  Publicar versão
                </p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="h-4 w-4 text-brand-600" /> Histórico
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  <b className="font-mono text-brand-700">1.1</b> Prazo da primeira fase definido
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  <b className="font-mono">1.0</b> Primeira versão
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Comentários */}
      {step === 2 && (
        <div className="absolute inset-x-4 bottom-4 space-y-2 sm:right-8 sm:bottom-6 sm:left-auto sm:w-80">
          {[
            { at: 28, initials: "BL", name: "Bruno Lima", text: "Esse prazo já foi confirmado com a infraestrutura?" },
            { at: 62, initials: "AS", name: "Ana Souza", text: "Sim, confirmado hoje cedo." },
          ].map((c) => (
            <div key={c.initials} className={cn("flex gap-3 rounded-xl bg-white p-3 shadow-xl ring-1 ring-slate-200", pop(progress > c.at))}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{c.initials}</span>
              <span className="text-sm">
                <b className="block text-slate-900">{c.name}</b>
                <span className="text-slate-600">{c.text}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Aprovação */}
      {step === 3 && (
        <div className="absolute inset-x-0 bottom-6 flex justify-center">
          <div className={cn("flex items-center gap-3 rounded-full bg-white py-2.5 pr-5 pl-2.5 shadow-2xl ring-1 ring-slate-200", pop(progress > 15))}>
            <span className={cn("flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors duration-500", approved ? "bg-emerald-600" : "bg-slate-300")}>
              <Check className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-slate-900">{approved ? "Aprovado pelo responsável" : "Aguardando aprovação..."}</span>
          </div>
        </div>
      )}

      {/* Assinatura */}
      {step === 4 && (
        <div className="absolute inset-x-4 bottom-4 sm:right-8 sm:bottom-6 sm:left-auto sm:w-80">
          <div className={cn("rounded-xl bg-white p-4 shadow-2xl ring-1 ring-slate-200", pop(progress > 8))}>
            <p className="text-sm font-semibold text-slate-900">Assinatura de Carla Mendes</p>
            <div className="mt-2 rounded-md bg-slate-50 ring-1 ring-slate-200">
              <svg viewBox="0 0 280 70" className="w-full">
                <path
                  d="M20 48 C35 10 55 10 48 40 S70 60 85 34 S100 20 105 42 S130 52 142 32 C150 20 158 46 170 40 S195 22 205 40 S235 48 260 26"
                  fill="none"
                  stroke="#003a6c"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={100}
                  strokeDashoffset={100 - Math.max(0, Math.min(100, (progress - 20) * 2))}
                />
              </svg>
            </div>
            <p className={cn("mt-3 flex items-center gap-2 text-sm font-medium text-emerald-700", pop(progress > 75))}>
              <BadgeCheck className="h-4 w-4" /> Documento assinado e registrado
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
