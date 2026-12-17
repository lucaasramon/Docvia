"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" placeholder="nome@docvia.com" defaultValue={state?.email} required autoFocus={!state} />
      </Field>
      <Field label="Senha" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus={!!state} />
      </Field>
      <p className="-mt-2 text-right text-sm">
        <Link href="/esqueci-senha" className="text-brand-600 hover:underline">
          Esqueci minha senha
        </Link>
      </p>
      <FormError message={state?.error} />
      <Button type="submit" size="lg" className="w-full justify-center" disabled={pending}>
        {pending ? "Entrando..." : "Entrar"}
      </Button>
    </form>
  );
}
