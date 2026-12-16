/** Opção "Projeto restrito" dos formulários de criar e editar projeto. */
export function RestrictedField({ defaultChecked }: { defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-md p-3 ring-1 ring-slate-200">
      <input type="checkbox" name="restricted" defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
      <span className="text-sm">
        <span className="block font-medium text-slate-900">Projeto restrito</span>
        <span className="block text-slate-500">
          Só os membros do projeto e os administradores da empresa o veem. Links públicos e pedidos de assinatura já
          enviados continuam funcionando.
        </span>
      </span>
    </label>
  );
}
