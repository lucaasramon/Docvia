import { Archive, Lock } from "lucide-react";
import { getProjectContext } from "@/lib/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/favorite-button";
import { ProjectTabs } from "./project-tabs";

export default async function ProjectLayout({ children, params }: LayoutProps<"/projects/[projectId]">) {
  const { projectId } = await params;
  const { project, access } = await getProjectContext(projectId);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Projetos", href: "/projects" }, { label: project.code }]}
        title={project.name}
        description={project.description}
        badge={
          <>
            <FavoriteButton projectId={project.id} isFavorite={project.favorites.length > 0} />
            {project.status === "ARQUIVADO" && (
              <Badge className="bg-amber-50 text-amber-800 ring-amber-200">
                <Archive className="h-3 w-3" /> Arquivado
              </Badge>
            )}
            {project.restricted && (
              <Badge>
                <Lock className="h-3 w-3" /> Restrito
              </Badge>
            )}
            {!access.role && <Badge>Somente leitura</Badge>}
          </>
        }
      />
      <ProjectTabs projectId={project.id} canManage={access.canManage} />
      {children}
    </>
  );
}
