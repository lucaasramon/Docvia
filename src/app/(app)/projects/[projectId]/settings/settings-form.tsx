"use client";

import { useActionState, useEffect, useTransition } from "react";
import { toast } from "sonner";
import { toggleArchiveProject, updateProject } from "@/app/actions/projects";
import { Button } from "@/components/ui/button";
import { RestrictedField } from "@/components/restricted-field";
import { Field, FormError, Input, Textarea } from "@/components/ui/form";

export function ProjectSettingsForm({ projectId, name, description, restricted }: { projectId: string; name: string; description: string; restricted: boolean }) {
  const [state, action, pending] = useActionState(updateProject.bind(null, projectId), null);
  useEffect(() => {
    if (state?.ok) toast.success(state.message);
  }, [state]);
  return (
    <form action={action} className="space-y-4 p-5">
      <Field label="Nome" htmlFor="name">
        <Input id="name" name="name" defaultValue={name} required minLength={3} />
      </Field>
      <Field label="Descrição" htmlFor="description">
        <Textarea id="description" name="description" defaultValue={description} rows={4} />
      </Field>
      <RestrictedField key={String(restricted)} defaultChecked={restricted} />
      <FormError message={state && !state.ok ? state.error : undefined} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar alterações"}</Button>
      </div>
    </form>
  );
}

export function ArchiveProjectButton({ projectId, archived }: { projectId: string; archived: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={archived ? "secondary" : "danger"}
      disabled={pending}
      onClick={() => {
        if (!archived && !confirm("Arquivar este projeto?")) return;
        startTransition(async () => {
          const r = await toggleArchiveProject(projectId);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      {archived ? "Reativar projeto" : "Arquivar projeto"}
    </Button>
  );
}
