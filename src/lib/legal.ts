/**
 * Dados usados nos Termos de Uso e na Política de Privacidade.
 * PREENCHA os campos entre colchetes antes de publicar. Enquanto houver algum, as páginas
 * mostram um aviso de rascunho. Ao mudar o texto, atualize a versão (ela é gravada no aceite).
 */
export const LEGAL = {
  version: "2026-12-17",
  company: "[RAZÃO SOCIAL]",
  cnpj: "[CNPJ]",
  address: "[ENDEREÇO COMPLETO]",
  dpo: "[NOME DO ENCARREGADO DE DADOS]",
  hosting: "[PROVEDOR DE HOSPEDAGEM E PAÍS]",
  forum: "[CIDADE/UF]",
  /** Dias em que os dados ficam guardados depois do cancelamento. */
  retentionDays: "[NÚMERO]",
};

export const isLegalDraft = Object.values(LEGAL).some((v) => v.startsWith("["));
