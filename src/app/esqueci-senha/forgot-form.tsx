"use client";

import { useActionState } from "react";
import { requestPasswordReset } from "@/app/actions/password";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  if (state?.sent) {
    return (
      <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200">
        Se houver uma conta com esse e-mail, o link chegará em alguns minutos. Confira também a caixa de spam.
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <FormError message={state?.error} />
      <Button type="submit" size="lg" className="w-full justify-center" disabled={pending}>
        {pending ? "Enviando..." : "Enviar link"}
      </Button>
    </form>
  );
}
