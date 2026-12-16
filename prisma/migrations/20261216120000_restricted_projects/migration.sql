-- Projeto restrito: só membros e administradores da organização enxergam.
ALTER TABLE "Project" ADD COLUMN "restricted" BOOLEAN NOT NULL DEFAULT false;
