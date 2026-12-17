import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalLinks } from "@/components/legal-links";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contato" };

export default function ContactPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-10">
      <div className="w-full max-w-lg">
        <Link href="/" aria-label="Página inicial" className="inline-block">
          <Logo />
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">Fale com a gente</h1>
        <p className="mt-1 mb-6 text-sm text-slate-600">Conte o que você precisa. A resposta chega no seu e-mail.</p>
        <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <ContactForm />
        </div>
        <LegalLinks className="mt-6" />
      </div>
    </main>
  );
}
