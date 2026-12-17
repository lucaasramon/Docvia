"use client";

import { useActionState } from "react";
import { saveNewPassword } from "@/app/actions/password";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(saveNewPassword.bind(null, token), null);
  return (
    <form action={action} className="space-y-4">
      <Field label="Nova senha" htmlFor="password" hint="Mínimo de 8 caracteres.">
        <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required autoFocus />
      </Field>
      <Field label="Repita a nova senha" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" required />
      </Field>
      <FormError message={state?.error} />
      <Button type="submit" size="lg" className="w-full justify-center" disabled={pending}>
        {pending ? "Salvando..." : "Salvar nova senha"}
      </Button>
    </form>
  );
}
