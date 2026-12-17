"use client";

import { useActionState } from "react";
import Link from "next/link";
import { sendContactMessage } from "@/app/actions/contact";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Textarea } from "@/components/ui/form";

export function ContactForm() {
  const [state, action, pending] = useActionState(sendContactMessage, null);
  if (state?.sent) {
    return (
      <div role="status">
        <p className="font-semibold text-slate-900">Mensagem enviada.</p>
        <p className="mt-1 text-sm text-slate-600">Obrigado! Vamos responder no e-mail que você informou.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline">
          Voltar ao site
        </Link>
      </div>
    );
  }
  const v = state?.values;
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" htmlFor="name">
          <Input id="name" name="name" required minLength={3} maxLength={120} autoComplete="name" defaultValue={v?.name} />
        </Field>
        <Field label="E-mail" htmlFor="email">
          <Input id="email" name="email" type="email" required autoComplete="email" defaultValue={v?.email} />
        </Field>
      </div>
      <Field label="Empresa (opcional)" htmlFor="company">
        <Input id="company" name="company" maxLength={120} autoComplete="organization" defaultValue={v?.company} />
      </Field>
      <Field label="Mensagem" htmlFor="message">
        <Textarea id="message" name="message" rows={5} required minLength={10} maxLength={3000} defaultValue={v?.message} />
      </Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <FormError message={state?.error} />
      <Button type="submit" size="lg" className="w-full justify-center" disabled={pending}>
        {pending ? "Enviando..." : "Enviar mensagem"}
      </Button>
    </form>
  );
}
