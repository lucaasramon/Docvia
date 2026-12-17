import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, decryptSession } from "@/lib/session";

// Verificação otimista: sem sessão válida, manda para o login.
// A autorização real (papéis/projeto) é feita nas páginas, actions e route handlers.
export async function proxy(request: NextRequest) {
  const session = await decryptSession(request.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = request.nextUrl.pathname === "/login";
  // Documentos compartilhados por link público: abrem sem login (o token é a autorização).
  if (request.nextUrl.pathname.startsWith("/s/")) return NextResponse.next();
  // Assinatura por link pessoal (clientes de fora não têm conta): o token é a autorização.
  if (request.nextUrl.pathname.startsWith("/assinar/")) return NextResponse.next();

  // Recuperação de senha e textos legais: abertos a qualquer pessoa, com ou sem sessão.
  const { pathname } = request.nextUrl;
  if (pathname === "/esqueci-senha" || pathname.startsWith("/redefinir-senha/") || pathname === "/termos" || pathname === "/privacidade" || pathname === "/contato") {
    return NextResponse.next();
  }

  // Página de apresentação do produto: visitantes sem sessão veem a landing page em "/" (a URL não muda).
  if (!session && request.nextUrl.pathname === "/") return NextResponse.rewrite(new URL("/inicio", request.url));
  if (request.nextUrl.pathname === "/inicio") return NextResponse.next();
  // Contratação: a pessoa ainda não tem conta.
  if (request.nextUrl.pathname === "/contratar") return NextResponse.next();

  if (!session && !isLogin) {
    const url = new URL("/login", request.url);
    // Mantém a busca (ex.: ?trecho=…) para voltar ao mesmo ponto depois do login.
    if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (session && isLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|jpeg|webp|ico)$).*)"],
};
