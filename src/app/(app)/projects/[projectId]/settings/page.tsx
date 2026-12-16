import { redirect } from "next/navigation";
import { getProjectContext } from "@/lib/queries";
import { formatDateTime } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { ProjectSettingsForm, ArchiveProjectButton } from "./settings-form";

export default async function ProjectSettingsPage({ params }: PageProps<"/projects/[projectId]/settings">) {
  const { projectId } = await params;
  const { project, access } = await getProjectContext(projectId);
  if (!access.canManage) redirect(`/projects/${projectId}`);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Informações do projeto" />
        <ProjectSettingsForm projectId={project.id} name={project.name} description={project.description ?? ""} restricted={project.restricted} />
      </Card>
      <div className="space-y-6">
        <Card className="p-5 text-sm">
          <dl className="space-y-2">
            <div><dt className="text-xs text-slate-500">Código</dt><dd className="font-mono">{project.code}</dd></div>
            <div><dt className="text-xs text-slate-500">Criado por</dt><dd>{project.createdBy.name}</dd></div>
            <div><dt className="text-xs text-slate-500">Criado em</dt><dd>{formatDateTime(project.createdAt)}</dd></div>
          </dl>
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">{project.status === "ATIVO" ? "Arquivar projeto" : "Reativar projeto"}</h3>
          <p className="mt-1 mb-4 text-sm text-slate-500">
            {project.status === "ATIVO"
              ? "Projetos arquivados ficam somente leitura. Nada é apagado e é possível reativar depois."
              : "O projeto voltará a aceitar novos documentos e versões."}
          </p>
          <ArchiveProjectButton projectId={project.id} archived={project.status !== "ATIVO"} />
        </Card>
      </div>
    </div>
  );
}
