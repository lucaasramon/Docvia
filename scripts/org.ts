// Gestão de organizações (clientes) pela linha de comando.
//   npm run org -- create "Nome da empresa" PLANO admin@empresa.com "Nome do admin" senhaInicial
//   npm run org -- plan <organizationId> PLANO
//   npm run org -- list
// PLANO: ESSENCIAL | PROFISSIONAL | EMPRESARIAL
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { PLAN_KEYS, PLANS, isPlanKey } from "../src/lib/plans";

const db = new PrismaClient({ adapter: new PrismaLibSql({ url: process.env.DATABASE_URL! }) });

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);

  if (cmd === "create") {
    const [name, plan, email, adminName, password] = args;
    if (!name || !plan || !email || !adminName || !password) fail('Uso: org create "Empresa" PLANO admin@empresa.com "Nome do admin" senha');
    if (!isPlanKey(plan)) fail(`Plano inválido. Use: ${PLAN_KEYS.join(", ")}`);
    if (password.length < 8) fail("A senha inicial precisa ter ao menos 8 caracteres.");
    const normalized = email.trim().toLowerCase();
    if (await db.user.findUnique({ where: { email: normalized } })) fail("Já existe um usuário com este e-mail.");
    const org = await db.organization.create({ data: { name, plan } });
    await db.user.create({
      data: { organizationId: org.id, name: adminName, email: normalized, role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) },
    });
    console.log(`Organização criada (${org.id}) no plano ${PLANS[plan].label}. Administrador: ${normalized}`);
  } else if (cmd === "plan") {
    const [id, plan] = args;
    if (!id || !plan) fail("Uso: org plan <organizationId> PLANO");
    if (!isPlanKey(plan)) fail(`Plano inválido. Use: ${PLAN_KEYS.join(", ")}`);
    await db.organization.update({ where: { id }, data: { plan } });
    console.log(`Plano atualizado para ${PLANS[plan].label}.`);
  } else if (cmd === "list") {
    const orgs = await db.organization.findMany({ include: { _count: { select: { users: true, projects: true } } }, orderBy: { createdAt: "asc" } });
    for (const o of orgs) console.log(`${o.id}  ${o.name}  [${o.plan}]  usuários: ${o._count.users}  projetos: ${o._count.projects}`);
  } else {
    fail("Comandos: create | plan | list");
  }
}

main().finally(() => db.$disconnect());
