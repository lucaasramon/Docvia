import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { findValidReset } from "@/lib/password-reset";
import { ResetForm } from "./reset-form";

// O endereço contém o token: não repassar a outros sites nem indexar.
export const metadata: Metadata = { title: "Nova senha", referrer: "no-referrer", robots: { index: false } };

export default async function ResetPasswordPage({ params }: PageProps<"/redefinir-senha/[token]">) {
  const { token } = await params;
  const reset = await findValidReset(token);
  if (!reset) {
    return (
      <AuthShell title="Link inválido" description="Este link venceu ou já foi usado.">
        <Link href="/esqueci-senha" className="text-sm font-semibold text-brand-600 hover:underline">
          Pedir um novo link
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Criar nova senha" description={`Conta: ${reset.user.email}`}>
      <ResetForm token={token} />
    </AuthShell>
  );
}
