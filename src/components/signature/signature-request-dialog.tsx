"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, Building2, ListOrdered, PenLine, Plus, Search, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { createSignatureRequest } from "@/app/actions/signatures";
import { cn } from "@/lib/utils";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, FormError, Input, Textarea } from "../ui/form";

type SystemUser = { id: string; name: string; email: string; department: string | null };
type Person = { key: string; userId?: string; name: string; email: string; external: boolean };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Montagem do pedido de assinatura:
 * - (opcional) hierarquia: níveis de aprovação, um depois do outro;
 * - por último, quem assina (normalmente o cliente).
 * Cada etapa só recebe o pedido quando todos da etapa anterior concluírem.
 */
export function SignatureRequestDialog({ documentId, versionLabel, users, currentUserId }: { documentId: string; versionLabel: string; users: SystemUser[]; currentUserId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hierarchy, setHierarchy] = useState(false);
  const [levels, setLevels] = useState<Person[][]>([[]]);
  const [signers, setSigners] = useState<Person[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();

  const chosen = useMemo(() => new Set([...levels.flat(), ...signers].map((p) => p.email.toLowerCase())), [levels, signers]);
  const activeLevels = hierarchy ? levels.filter((l) => l.length) : [];
  const total = activeLevels.flat().length + signers.length;

  function reset() {
    setHierarchy(false);
    setLevels([[]]);
    setSigners([]);
    setMessage("");
    setError(undefined);
  }

  function submit() {
    setError(undefined);
    const stages = [
      ...activeLevels.map((people) => ({ role: "APROVADOR" as const, people })),
      ...(signers.length ? [{ role: "SIGNATARIO" as const, people: signers }] : []),
    ].map((s) => ({ role: s.role, people: s.people.map((p) => (p.userId ? { userId: p.userId } : { name: p.name, email: p.email })) }));
    start(async () => {
      const r = await createSignatureRequest({ documentId, message, stages });
      if (!r.ok) return setError(r.error);
      toast.success(stages.length > 1 ? "Enviado! A primeira etapa já recebeu o pedido." : "Enviado para assinatura.");
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PenLine className="h-4 w-4" /> Enviar para assinatura
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Enviar para assinatura"
        description={`Cada pessoa recebe um link pessoal por e-mail para ler a ${versionLabel} e assinar. Não precisa ter conta no Docvia.`}
        className="max-w-2xl"
      >
        <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
          {/* Hierarquia de aprovação */}
          <section className={cn("rounded-xl p-4 ring-1", hierarchy ? "bg-violet-50/40 ring-violet-200" : "ring-slate-200")}>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={hierarchy} onChange={(e) => setHierarchy(e.target.checked)} className="mt-1 h-4 w-4 accent-violet-600" />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <ListOrdered className="h-4 w-4 text-violet-600" /> Adicionar hierarquia de aprovação
                </span>
                <span className="block text-xs text-slate-500">Escolha quem aprova antes. Só depois da aprovação de todos de um nível o pedido segue para o próximo, e por último para quem assina.</span>
              </span>
            </label>

            {hierarchy && (
              <div className="mt-4 space-y-3">
                {levels.map((people, i) => (
                  <div key={i}>
                    <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-violet-700 uppercase">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-[11px] text-white">{i + 1}</span>
                          Nível {i + 1} de aprovação
                        </p>
                        {levels.length > 1 && (
                          <button type="button" onClick={() => setLevels(levels.filter((_, j) => j !== i))} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600" title="Remover nível">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <PeopleList people={people} onRemove={(key) => setLevels(levels.map((l, j) => (j === i ? l.filter((p) => p.key !== key) : l)))} />
                      <PersonPicker
                        users={users}
                        exclude={chosen}
                        defaultTab="system"
                        currentUserId={currentUserId}
                        onAdd={(p) => setLevels(levels.map((l, j) => (j === i ? [...l, p] : l)))}
                      />
                      {people.length > 1 && <p className="mt-2 text-[11px] text-slate-500">Todas as {people.length} pessoas deste nível precisam aprovar.</p>}
                    </div>
                    <ArrowDown className="mx-auto my-1 h-4 w-4 text-slate-300" />
                  </div>
                ))}
                <button type="button" onClick={() => setLevels([...levels, []])} className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-violet-300 py-2 text-xs font-medium text-violet-700 hover:bg-violet-50">
                  <Plus className="h-3.5 w-3.5" /> Adicionar outro nível de aprovação
                </button>
              </div>
            )}
          </section>

          {/* Quem assina */}
          <section className="rounded-xl p-4 ring-1 ring-sky-200">
            <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <PenLine className="h-4 w-4 text-sky-600" /> Quem assina
              {hierarchy && activeLevels.length > 0 && <span className="text-xs font-normal text-slate-500">(recebe depois do nível {activeLevels.length})</span>}
            </p>
            <p className="mb-3 text-xs text-slate-500">Normalmente o cliente. Todas estas pessoas recebem ao mesmo tempo.</p>
            <PeopleList people={signers} onRemove={(key) => setSigners(signers.filter((p) => p.key !== key))} />
            <PersonPicker users={users} exclude={chosen} defaultTab="external" currentUserId={currentUserId} onAdd={(p) => setSigners([...signers, p])} />
          </section>

          <Field label="Mensagem (opcional)" htmlFor="sig-message" hint="Vai no e-mail e no topo da página de assinatura.">
            <Textarea id="sig-message" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ex.: Segue o contrato revisado conforme a reunião de ontem." />
          </Field>

          {total > 0 && (
            <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <p className="mb-2 text-xs font-semibold text-slate-600">Ordem de envio</p>
              <ol className="flex flex-wrap items-center gap-1.5 text-xs">
                {[...activeLevels.map((l) => ({ role: "Aprovação", people: l })), ...(signers.length ? [{ role: "Assinatura", people: signers }] : [])].map((s, i, all) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className={cn("rounded-full px-2 py-1 font-medium ring-1", s.role === "Aprovação" ? "bg-violet-50 text-violet-800 ring-violet-200" : "bg-sky-50 text-sky-800 ring-sky-200")}>
                      {i + 1}. {s.role}: {s.people.map((p) => p.name.split(" ")[0]).join(", ")}
                    </span>
                    {i < all.length - 1 && <span className="text-slate-400">→</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <FormError message={error} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <span className="text-xs text-slate-500">{total} pessoa(s)</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={submit} disabled={busy || total === 0}>{busy ? "Enviando..." : "Enviar"}</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function PeopleList({ people, onRemove }: { people: Person[]; onRemove: (key: string) => void }) {
  if (!people.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-1.5">
      {people.map((p) => (
        <li key={p.key} className="flex items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pr-1 pl-0.5 text-xs text-slate-800" title={p.email}>
          <Avatar name={p.name} className="h-5 w-5 text-[9px]" />
          <span className="max-w-40 truncate">{p.name}</span>
          {p.external && <Building2 className="h-3 w-3 text-slate-400" aria-label="Pessoa de fora" />}
          <button type="button" onClick={() => onRemove(p.key)} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700" aria-label={`Remover ${p.name}`}>
            <X className="h-3 w-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Escolhe alguém do sistema (busca por nome/e-mail) ou uma pessoa de fora (nome + e-mail). */
function PersonPicker({
  users,
  exclude,
  defaultTab,
  currentUserId,
  onAdd,
}: {
  users: SystemUser[];
  exclude: Set<string>;
  defaultTab: "system" | "external";
  currentUserId: string;
  onAdd: (p: Person) => void;
}) {
  const [tab, setTab] = useState(defaultTab);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string>();

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    return users
      .filter((u) => !exclude.has(u.email.toLowerCase()))
      .filter((u) => !term || `${u.name} ${u.email} ${u.department ?? ""}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.id === currentUserId) - Number(a.id === currentUserId))
      .slice(0, 6);
  }, [users, exclude, q, currentUserId]);

  function addExternal() {
    setErr(undefined);
    if (name.trim().length < 3) return setErr("Informe o nome completo.");
    if (!EMAIL_RE.test(email.trim())) return setErr("E-mail inválido.");
    if (exclude.has(email.trim().toLowerCase())) return setErr("Esta pessoa já está no pedido.");
    // Se o e-mail é de alguém do sistema, usa o cadastro (aparece com aviso também no sino).
    const known = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    onAdd(known ? { key: known.id, userId: known.id, name: known.name, email: known.email, external: false } : { key: email.trim().toLowerCase(), name: name.trim(), email: email.trim().toLowerCase(), external: true });
    setName("");
    setEmail("");
  }

  return (
    <div className="rounded-lg bg-slate-50 p-2 ring-1 ring-slate-200">
      <div className="mb-2 flex gap-1 text-xs">
        {(
          [
            { key: "system", label: "Alguém da organização", icon: ShieldCheck },
            { key: "external", label: "Pessoa de fora (cliente)", icon: Building2 },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn("flex items-center gap-1 rounded-md px-2 py-1 font-medium", tab === t.key ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800")}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>
      {tab === "system" ? (
        <div>
          <label className="relative block">
            <Search className="pointer-events-none absolute top-2 left-2 h-4 w-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou área..." className="h-8 w-full rounded-md bg-white pr-2 pl-7 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none" />
          </label>
          <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-y-auto">
            {matches.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd({ key: u.id, userId: u.id, name: u.name, email: u.email, external: false });
                    setQ("");
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white"
                >
                  <Avatar name={u.name} className="h-6 w-6 text-[10px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-slate-800">{u.name}{u.id === currentUserId && " (você)"}</span>
                    <span className="block truncate text-[11px] text-slate-500">{u.email}{u.department && ` · ${u.department}`}</span>
                  </span>
                  <UserPlus className="h-4 w-4 text-slate-400" />
                </button>
              </li>
            ))}
            {!matches.length && <li className="px-2 py-1.5 text-xs text-slate-500">Ninguém encontrado. Para alguém de fora, use “Pessoa de fora”.</li>}
          </ul>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo" aria-label="Nome completo" className="h-8 text-sm" />
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addExternal();
                }
              }}
              type="email"
              placeholder="email@empresa.com.br"
              aria-label="E-mail"
              className="h-8 text-sm"
            />
          </div>
          {err && <p className="text-xs text-rose-600">{err}</p>}
          <Button size="sm" variant="secondary" onClick={addExternal}>
            <UserPlus className="h-3.5 w-3.5" /> Adicionar
          </Button>
        </div>
      )}
    </div>
  );
}
