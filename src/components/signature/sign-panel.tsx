"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Eraser, PenLine, Type, X } from "lucide-react";
import { toast } from "sonner";
import { declineSignature, signDocument } from "@/app/actions/signatures";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Field, FormError, Input, Textarea } from "../ui/form";

/** Painel para assinar/aprovar: nome digitado (obrigatório) e, se quiser, a assinatura desenhada. */
export function SignPanel({ token, defaultName, role }: { token: string; defaultName: string; role: "APROVADOR" | "SIGNATARIO" }) {
  const router = useRouter();
  const approving = role === "APROVADOR";
  const [name, setName] = useState(defaultName);
  const [mode, setMode] = useState<"typed" | "drawn">("typed");
  const [accept, setAccept] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasDrawing, setHasDrawing] = useState(false);

  // Desenho da assinatura (mouse, caneta ou dedo).
  useEffect(() => {
    if (mode !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#192a6b";
    let drawing = false;
    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const down = (e: PointerEvent) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };
    const move = (e: PointerEvent) => {
      if (!drawing) return;
      const [x, y] = pos(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      setHasDrawing(true);
    };
    const up = () => (drawing = false);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointerleave", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointerleave", up);
    };
  }, [mode]);

  function clearDrawing() {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  }

  function submit() {
    setError(undefined);
    const image = mode === "drawn" && hasDrawing ? canvasRef.current?.toDataURL("image/png") : undefined;
    if (mode === "drawn" && !hasDrawing) return setError("Desenhe sua assinatura ou escolha “Digitar”.");
    start(async () => {
      const r = await signDocument({ token, name, accept: accept as true, image });
      if (!r.ok) return setError(r.error);
      toast.success(r.message);
      router.refresh();
    });
  }

  function decline() {
    setError(undefined);
    start(async () => {
      const r = await declineSignature({ token, reason });
      if (!r.ok) return setError(r.error);
      toast.success(r.message);
      router.refresh();
    });
  }

  if (declining) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Conte por que você não vai {approving ? "aprovar" : "assinar"}. Quem enviou recebe o motivo e o pedido é encerrado.</p>
        <Field label="Motivo" htmlFor="decline-reason">
          <Textarea id="decline-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="Ex.: O valor da cláusula 4 está diferente do combinado." />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeclining(false)} disabled={busy}>Voltar</Button>
          <Button variant="danger" onClick={decline} disabled={busy || reason.trim().length < 3}>{busy ? "Enviando..." : "Recusar"}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Field label="Seu nome completo" htmlFor="sign-name">
        <Input id="sign-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </Field>

      {!approving && (
        <div>
          <div className="mb-2 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
            {(
              [
                { key: "typed", label: "Digitar", icon: Type },
                { key: "drawn", label: "Desenhar", icon: PenLine },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setMode(t.key)}
                className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 font-medium", mode === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </button>
            ))}
          </div>
          {mode === "typed" ? (
            <div className="flex h-28 items-center justify-center rounded-lg bg-white ring-1 ring-slate-200">
              <span className="truncate px-4 text-3xl text-[#192a6b] italic" style={{ fontFamily: "'Brush Script MT', 'Segoe Script', cursive" }}>
                {name || "Sua assinatura"}
              </span>
            </div>
          ) : (
            <div className="relative">
              <canvas ref={canvasRef} className="h-36 w-full touch-none rounded-lg bg-white ring-1 ring-slate-300" aria-label="Área para desenhar a assinatura" />
              {!hasDrawing && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">Desenhe sua assinatura aqui</span>}
              <button type="button" onClick={clearDrawing} className="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
                <Eraser className="h-3.5 w-3.5" /> Limpar
              </button>
            </div>
          )}
        </div>
      )}

      <label className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200">
        <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
        <span>
          Li o documento e {approving ? "aprovo o conteúdo" : "concordo com o conteúdo"}. Entendo que esta {approving ? "aprovação" : "assinatura eletrônica"} fica registrada com meu nome, data, hora e endereço de rede.
        </span>
      </label>

      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setDeclining(true)} className="flex items-center gap-1 text-sm text-slate-500 hover:text-rose-600">
          <X className="h-4 w-4" /> Recusar
        </button>
        <Button onClick={submit} disabled={busy || !accept || name.trim().length < 3}>
          <Check className="h-4 w-4" /> {busy ? "Registrando..." : approving ? "Aprovar documento" : "Assinar documento"}
        </Button>
      </div>
    </div>
  );
}
