"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createProject } from "@/app/actions/projects";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { RestrictedField } from "./restricted-field";
import { Field, FormError, Input, Textarea } from "./ui/form";

export function NewProjectDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createProject, null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Novo projeto
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Novo projeto" description="Você será o responsável pelo projeto e poderá convidar outros colaboradores.">
        <form action={action} className="space-y-4">
          <Field label="Nome do projeto" htmlFor="name">
            <Input id="name" name="name" required minLength={3} placeholder="Ex.: Portal do Cliente" autoFocus />
          </Field>
          <Field label="Descrição" htmlFor="description">
            <Textarea id="description" name="description" placeholder="Objetivo, área responsável, links úteis..." />
          </Field>
          <RestrictedField />
          <FormError message={state && !state.ok ? state.error : undefined} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Criando..." : "Criar projeto"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
