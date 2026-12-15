/**
 * Ações do assistente de escrita. Compartilhado entre o servidor (prompts) e o editor (rótulos).
 * Não importa nada de servidor: pode ser usado em componentes de cliente.
 */
export type AiActionSpec = {
  label: string;
  hint: string;
  prompt: string;
  group: "selection" | "insert";
  needsSelection?: boolean;
  needsInstruction?: boolean;
  effort: "low" | "medium" | "high";
};

export const AI_ACTIONS = {
  improve: {
    label: "Melhorar a escrita",
    hint: "Mais claro e fluido, mesmo sentido",
    prompt: "Reescreva o trecho selecionado com mais clareza, coesão e fluidez, mantendo exatamente o mesmo sentido, as informações e a estrutura (títulos, listas, tabelas).",
    group: "selection",
    needsSelection: true,
    effort: "medium",
  },
  fix: {
    label: "Corrigir ortografia e gramática",
    hint: "Só corrige, não muda o estilo",
    prompt: "Corrija ortografia, gramática, concordância, acentuação e pontuação do trecho selecionado. Não mude o estilo, o vocabulário técnico nem a estrutura além do necessário.",
    group: "selection",
    needsSelection: true,
    effort: "low",
  },
  simplify: {
    label: "Simplificar",
    hint: "Linguagem mais simples e direta",
    prompt: "Reescreva o trecho selecionado em linguagem simples e direta, com frases curtas, para que qualquer pessoa da equipe entenda. Mantenha os termos técnicos indispensáveis.",
    group: "selection",
    needsSelection: true,
    effort: "medium",
  },
  formal: {
    label: "Deixar mais formal",
    hint: "Tom técnico e corporativo",
    prompt: "Reescreva o trecho selecionado em tom formal, técnico e corporativo, adequado a documentação oficial.",
    group: "selection",
    needsSelection: true,
    effort: "medium",
  },
  shorten: {
    label: "Resumir",
    hint: "Versão mais curta",
    prompt: "Resuma o trecho selecionado em uma versão bem mais curta, mantendo apenas o essencial.",
    group: "selection",
    needsSelection: true,
    effort: "medium",
  },
  expand: {
    label: "Desenvolver",
    hint: "Mais detalhes e explicações",
    prompt: "Desenvolva o trecho selecionado com mais detalhes, explicações e exemplos coerentes com o restante do documento. Onde faltar informação concreta, use marcadores [A DEFINIR: ...].",
    group: "selection",
    needsSelection: true,
    effort: "high",
  },
  to_list: {
    label: "Transformar em lista",
    hint: "Tópicos objetivos",
    prompt: "Transforme o trecho selecionado em uma lista de tópicos objetiva (ul ou ol, conforme fizer sentido).",
    group: "selection",
    needsSelection: true,
    effort: "low",
  },
  to_table: {
    label: "Transformar em tabela",
    hint: "Organiza as informações em colunas",
    prompt: "Organize as informações do trecho selecionado em uma tabela HTML com cabeçalho, escolhendo colunas que facilitem a leitura.",
    group: "selection",
    needsSelection: true,
    effort: "medium",
  },
  translate_en: {
    label: "Traduzir para inglês",
    hint: "Mantém a formatação",
    prompt: "Traduza o trecho selecionado para o inglês, mantendo a formatação e os termos técnicos corretos.",
    group: "selection",
    needsSelection: true,
    effort: "low",
  },
  custom: {
    label: "Pedir outra coisa...",
    hint: "Descreva o que quer fazer com o trecho",
    prompt: "Aplique ao trecho selecionado o pedido da pessoa. Devolva apenas o trecho reescrito.",
    group: "selection",
    needsSelection: true,
    needsInstruction: true,
    effort: "medium",
  },
  write: {
    label: "Escrever com IA",
    hint: "Gera conteúdo novo no ponto do cursor",
    prompt: "Escreva o conteúdo pedido pela pessoa para ser inserido no documento, coerente com o que já existe nele (mesmo nível de detalhe, termos e estilo). Não repita seções que já existem.",
    group: "insert",
    needsInstruction: true,
    effort: "high",
  },
  draft: {
    label: "Gerar rascunho do documento",
    hint: "Monta o documento inteiro a partir de uma descrição",
    prompt: "Escreva um rascunho completo deste documento, com a estrutura de seções adequada à categoria (use h1 para o título e h2/h3 para seções), a partir da descrição da pessoa e do contexto do projeto. Se já houver conteúdo no documento, aproveite-o. Use [A DEFINIR: ...] onde faltarem dados.",
    group: "insert",
    needsInstruction: true,
    effort: "high",
  },
} satisfies Record<string, AiActionSpec>;

export type AiActionId = keyof typeof AI_ACTIONS;

/** Marcador que o servidor põe no fim do stream quando a IA falha no meio da resposta. */
export const AI_STREAM_ERROR_MARK = "\u0000ERRO_IA:";
