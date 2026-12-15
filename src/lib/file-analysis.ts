/** Resultado da análise de arquivo no editor (usado pela rota e pelo painel). */
export type FileAnalysisChange = {
  key: string;
  quote: string;
  mode: "replace" | "insert_after";
  newText: string;
  reason: string;
  kind: "atualizacao" | "informacao_nova" | "correcao" | "contradicao";
};

export type FileAnalysis = {
  fileName: string;
  resumoArquivo: string;
  conclusao: string;
  alteracoes: FileAnalysisChange[];
  /** Sugestões que citavam um trecho que não existe no texto (descartadas). */
  descartadas: number;
  /** O arquivo era grande e só o começo foi analisado. */
  cortado: boolean;
};
