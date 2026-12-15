"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { changeOwnPassword } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changeOwnPassword, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      ref.current?.reset();
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3 p-5">
      <Field label="Senha atual" htmlFor="current"><Input id="current" name="current" type="password" required autoComplete="current-password" /></Field>
      <Field label="Nova senha" htmlFor="next"><Input id="next" name="next" type="password" minLength={8} required autoComplete="new-password" /></Field>
      <Field label="Confirmar nova senha" htmlFor="confirm"><Input id="confirm" name="confirm" type="password" required autoComplete="new-password" /></Field>
      <FormError message={state && !state.ok ? state.error : undefined} />
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Alterar senha"}</Button>
    </form>
  );
}
