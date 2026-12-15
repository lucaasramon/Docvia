import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaLibSql({ url: process.env.DATABASE_URL! }) });

async function main() {
  const passwordHash = await bcrypt.hash("docvia@2026", 10);
  // Organização de demonstração (plano Profissional: libera aprovação, assinatura, links públicos e IA).
  const org =
    (await db.organization.findFirst({ where: { name: "Empresa Demonstração" } })) ??
    (await db.organization.create({ data: { name: "Empresa Demonstração", plan: "PROFISSIONAL" } }));
  const users = [
    { name: "Administrador do Sistema", email: "admin@docvia.com", role: "ADMIN", department: "TI" },
    { name: "Ana Souza", email: "ana.souza@docvia.com", role: "MEMBER", department: "Arquitetura de Software" },
    { name: "Bruno Lima", email: "bruno.lima@docvia.com", role: "MEMBER", department: "Desenvolvimento" },
    { name: "Carla Mendes", email: "carla.mendes@docvia.com", role: "MEMBER", department: "Qualidade" },
  ];
  const created: Record<string, string> = {};
  for (const u of users) {
    const user = await db.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, passwordHash, organizationId: org.id } });
    created[u.email] = user.id;
  }

  if ((await db.project.count({ where: { organizationId: org.id } })) > 0) {
    console.log("Projetos já existem; seed de exemplo ignorado.");
    return;
  }

  const ana = created["ana.souza@docvia.com"];
  const bruno = created["bruno.lima@docvia.com"];
  const carla = created["carla.mendes@docvia.com"];

  const project = await db.project.create({
    data: {
      organizationId: org.id,
      code: "PRJ-0001",
      name: "Portal do Cliente",
      description: "Documentação funcional e técnica do portal de autoatendimento para clientes.",
      createdById: ana,
      members: {
        create: [
          { userId: ana, role: "OWNER" },
          { userId: bruno, role: "EDITOR" },
          { userId: carla, role: "VIEWER" },
        ],
      },
    },
  });

  const v1 = `<h1>Especificação de Requisitos</h1><h2>1. Objetivo</h2><p>Permitir que clientes realizem o cadastro online.</p><h2>2. Requisitos funcionais</h2><ul><li><p>RF01 - Cadastro do cliente</p></li><li><p>RF02 - Escolha do plano</p></li></ul>`;
  const v2 = `<h1>Especificação de Requisitos</h1><h2>1. Objetivo</h2><p>Permitir que clientes e seus representantes realizem o cadastro online, com pagamento integrado.</p><h2>2. Requisitos funcionais</h2><ul><li><p>RF01 - Cadastro do cliente</p></li><li><p>RF02 - Escolha do plano</p></li><li><p>RF03 - Pagamento via PIX e cartão</p></li></ul><h2>3. Requisitos não funcionais</h2><ul><li><p>Tempo de resposta inferior a 2 segundos.</p></li></ul>`;
  const text = (h: string) => h.replace(/<\/(p|h\d|li)>/g, "\n").replace(/<[^>]+>/g, "").trim();

  const doc = await db.document.create({
    data: {
      projectId: project.id,
      code: "DOC-001",
      title: "Especificação de requisitos",
      category: "REQUISITOS",
      status: "EM_REVISAO",
      tags: "cadastro,requisitos",
      createdById: ana,
      versions: {
        create: [
          { major: 1, minor: 0, changeSummary: "Criação do documento", contentHtml: v1, contentText: text(v1), createdById: ana, createdAt: new Date(Date.now() - 6 * 864e5) },
          { major: 1, minor: 1, changeSummary: "Inclusão do RF03 (pagamento) e requisitos não funcionais", contentHtml: v2, contentText: text(v2), createdById: bruno, createdAt: new Date(Date.now() - 2 * 864e5) },
        ],
      },
    },
  });

  const ata = `<h1>Ata de Reunião</h1><p><strong>Data:</strong> 05/12/2026</p><h2>Participantes</h2><ul><li><p>Ana Souza</p></li><li><p>Bruno Lima</p></li></ul><h2>Encaminhamentos</h2><p>Validar fluxo de pagamento com o financeiro.</p>`;
  await db.document.create({
    data: {
      projectId: project.id,
      code: "DOC-002",
      title: "Ata - Kickoff do projeto",
      category: "ATA",
      status: "APROVADO",
      createdById: ana,
      versions: { create: { major: 1, minor: 0, changeSummary: "Criação do documento", contentHtml: ata, contentText: text(ata), createdById: ana } },
    },
  });

  await db.auditLog.createMany({
    data: [
      { userId: ana, projectId: project.id, action: "PROJECT_CREATED", entityType: "PROJECT", entityId: project.id },
      { userId: bruno, projectId: project.id, action: "VERSION_CREATED", entityType: "DOCUMENT", entityId: doc.id, details: JSON.stringify({ title: doc.title, version: "v1.1" }) },
    ],
  });
  console.log("Seed concluído. Senha padrão de todos os usuários: docvia@2026");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
