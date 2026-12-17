import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Esqueci minha senha" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Esqueci minha senha" description="Informe o e-mail da sua conta para receber o link de redefinição.">
      <ForgotForm />
    </AuthShell>
  );
}
