"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import { createUser, setUserRole, toggleUserActive } from "@/app/actions/users";
import type { ActionResult } from "@/app/actions/types";
import { USER_ROLES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select } from "@/components/ui/form";

function notify(r: ActionResult) {
  if (r.ok) toast.success(r.message ?? "Feito.");
  else toast.error(r.error);
}

export function NewUserForm() {
  const [state, action, pending] = useActionState(createUser, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      ref.current?.reset();
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3 p-5">
      <Field label="Nome completo" htmlFor="name"><Input id="name" name="name" required /></Field>
      <Field label="E-mail corporativo" htmlFor="email"><Input id="email" name="email" type="email" required /></Field>
      <Field label="Área / setor" htmlFor="department"><Input id="department" name="department" /></Field>
      <Field label="Perfil" htmlFor="role">
        <Select id="role" name="role" defaultValue="MEMBER">
          {Object.entries(USER_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="Senha inicial" htmlFor="password"><Input id="password" name="password" type="password" minLength={8} required /></Field>
      <FormError message={state && !state.ok ? state.error : undefined} />
      <Button type="submit" disabled={pending} className="w-full justify-center">{pending ? "Criando..." : "Criar usuário"}</Button>
    </form>
  );
}

export function UserRowActions({ userId, role, active, isSelf }: { userId: string; role: string; active: boolean; isSelf: boolean }) {
  const [pending, startTransition] = useTransition();
  if (isSelf) return <p className="text-right text-xs text-slate-400">{USER_ROLES[role as keyof typeof USER_ROLES]} (você)</p>;
  return (
    <div className="flex items-center justify-end gap-2">
      <Select
        defaultValue={role}
        disabled={pending}
        className="h-8 w-36 text-xs"
        onChange={(e) => startTransition(async () => notify(await setUserRole(userId, e.target.value)))}
      >
        {Object.entries(USER_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <Button size="sm" variant={active ? "secondary" : "primary"} disabled={pending} onClick={() => startTransition(async () => notify(await toggleUserActive(userId)))}>
        {active ? "Desativar" : "Reativar"}
      </Button>
    </div>
  );
}
