"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { addMember, removeMember, updateMemberRole } from "@/app/actions/projects";
import type { ActionResult } from "@/app/actions/types";
import { PROJECT_ROLES, type ProjectRole } from "@/lib/constants";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormError, Select } from "@/components/ui/form";

type Member = { id: string; role: string; user: { id: string; name: string; email: string; department: string | null } };

function notify(r: ActionResult) {
  if (r.ok) toast.success(r.message ?? "Feito.");
  else toast.error(r.error);
}

export function MembersManager({
  projectId,
  currentUserId,
  canManage,
  members,
  candidates,
}: {
  projectId: string;
  currentUserId: string;
  canManage: boolean;
  members: Member[];
  candidates: { id: string; name: string; email: string }[];
}) {
  const [state, action, pending] = useActionState(addMember.bind(null, projectId), null);
  const [busy, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <div>
      {canManage && (
        <form ref={formRef} action={action} className="flex flex-wrap items-start gap-2 border-b border-slate-100 px-5 py-4">
          <Select name="userId" className="max-w-sm flex-1" defaultValue="" required>
            <option value="" disabled>
              Selecione um colaborador...
            </option>
            {candidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} — {u.email}
              </option>
            ))}
          </Select>
          <Select name="role" defaultValue="EDITOR" className="w-40">
            {Object.entries(PROJECT_ROLES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Button type="submit" disabled={pending}>
            <UserPlus className="h-4 w-4" /> Adicionar
          </Button>
          {state && !state.ok && <div className="w-full"><FormError message={state.error} /></div>}
        </form>
      )}
      <ul className="divide-y divide-slate-100">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-5 py-3">
            <Avatar name={m.user.name} className="h-9 w-9 text-xs" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">
                {m.user.name} {m.user.id === currentUserId && <span className="text-xs font-normal text-slate-400">(você)</span>}
              </p>
              <p className="truncate text-xs text-slate-500">
                {m.user.email}
                {m.user.department && ` · ${m.user.department}`}
              </p>
            </div>
            {canManage ? (
              <>
                <Select
                  defaultValue={m.role}
                  disabled={busy}
                  className="w-36"
                  onChange={(e) => startTransition(async () => notify(await updateMemberRole(m.id, e.target.value)))}
                >
                  {Object.entries(PROJECT_ROLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Remover do projeto"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(`Remover ${m.user.name} do projeto?`)) startTransition(async () => notify(await removeMember(m.id)));
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <Badge>{PROJECT_ROLES[m.role as ProjectRole]}</Badge>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
