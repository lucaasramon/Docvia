import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sistema interno 100% autenticado: todas as páginas são dinâmicas,
  // por isso Cache Components fica desligado.
  serverExternalPackages: ["@libsql/client", "@prisma/adapter-libsql", "pdfmake", "html-to-pdfmake", "jsdom", "@turbodocx/html-to-docx", "mammoth", "unpdf", "jszip", "nodemailer"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
