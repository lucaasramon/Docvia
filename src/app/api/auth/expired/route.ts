import { NextResponse } from "next/server";
import { destroySession, getSessionUser } from "@/lib/auth";

/**
 * Sessão com cookie válido de um usuário desativado ou excluído: apaga o cookie e volta ao login.
 * Sem isto, o proxy (que só confere o cookie) e as páginas ficam se redirecionando sem parar.
 * Com uma sessão boa não faz nada, para um link externo não conseguir deslogar ninguém.
 */
export async function GET(request: Request) {
  if (await getSessionUser()) return NextResponse.redirect(new URL("/", request.url));
  await destroySession();
  return NextResponse.redirect(new URL("/login", request.url));
}
