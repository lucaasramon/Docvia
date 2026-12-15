import { z } from "zod";

/**
 * Modelo do desenho BPMN gerado pela IA (compartilhado entre o servidor e a tela).
 * A IA devolve o conteúdo (processos, raias, elementos e fluxos); a posição de cada
 * elemento é calculada depois, em bpmn-layout.ts.
 */

export const BPMN_ELEMENT_TYPES = [
  "inicio",
  "fim",
  "tarefa_usuario",
  "tarefa_sistema",
  "tarefa_manual",
  "subprocesso",
  "decisao",
  "paralelo",
  "evento_tempo",
  "evento_mensagem",
] as const;
export type BpmnElementType = (typeof BPMN_ELEMENT_TYPES)[number];

export const BPMN_ELEMENT_LABELS: Record<BpmnElementType, string> = {
  inicio: "Evento de início",
  fim: "Evento de fim",
  tarefa_usuario: "Tarefa de pessoa",
  tarefa_sistema: "Tarefa de sistema",
  tarefa_manual: "Tarefa manual",
  subprocesso: "Subprocesso",
  decisao: "Decisão (exclusiva)",
  paralelo: "Caminhos em paralelo",
  evento_tempo: "Evento de tempo / prazo",
  evento_mensagem: "Evento de mensagem",
};

const text = () => z.string();
const list = z.array(z.string()).max(40);

export const bpmnElementSchema = z.object({
  id: text().describe("Identificador curto e único dentro do processo, ex.: t1, d1, e_inicio"),
  tipo: z.enum(BPMN_ELEMENT_TYPES),
  nome: text().describe("Rótulo curto. Tarefas: verbo no infinitivo + objeto (ex.: 'Validar matrícula'). Decisões: pergunta (ex.: 'Documentação completa?')."),
  raia: text().describe("id da raia (ator/área/sistema) responsável"),
  descricao: text().describe("O que acontece neste passo, segundo o documento"),
  entradas: list.optional().describe("Documentos, dados ou informações que o passo recebe"),
  saidas: list.optional().describe("O que o passo produz"),
  sistemas: list.optional().describe("Sistemas, telas ou integrações usados"),
  regras: list.optional().describe("Regras de negócio, validações ou requisitos ligados ao passo (cite o código do requisito se houver, ex.: RF-012)"),
  prazo: text().optional().describe("Prazo, SLA ou momento, se o documento disser"),
  trecho: text().optional().describe("Frase copiada LITERALMENTE do documento que fundamenta este passo"),
});

export const bpmnFlowSchema = z.object({
  de: text(),
  para: text(),
  rotulo: text().optional().describe("Condição do caminho, obrigatória na saída de decisões (ex.: 'Sim', 'Não', 'Valor acima de R$ 10 mil')"),
});

export const bpmnProcessSchema = z.object({
  id: text(),
  nome: text(),
  objetivo: text().describe("Para que serve o processo, em uma ou duas frases"),
  raias: z.array(z.object({ id: text(), nome: text() })).min(1).max(30),
  elementos: z.array(bpmnElementSchema).min(1).max(200),
  fluxos: z.array(bpmnFlowSchema).max(400),
});

export const bpmnDiagramSchema = z.object({
  titulo: text(),
  resumo: text().describe("Visão geral do(s) processo(s) em linguagem simples"),
  processos: z.array(bpmnProcessSchema).min(1).max(12),
  lacunas: z.array(text()).max(40).optional().describe("Pontos que o documento não deixa claros e que a equipe deveria definir"),
});

export type BpmnElement = z.infer<typeof bpmnElementSchema>;
export type BpmnFlow = z.infer<typeof bpmnFlowSchema> & { id: string };
export type BpmnProcess = Omit<z.infer<typeof bpmnProcessSchema>, "fluxos"> & { fluxos: BpmnFlow[] };
export type BpmnDiagram = Omit<z.infer<typeof bpmnDiagramSchema>, "processos"> & { processos: BpmnProcess[] };

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "x";

const clip = (s: string | undefined, max: number) => (s && s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const clipList = (l: string[] | undefined) => l?.slice(0, 12).map((s) => clip(s, 300)!);

/** Corta textos longos demais (a IA nem sempre respeita os tamanhos pedidos). */
function clipDiagram(d: z.infer<typeof bpmnDiagramSchema>): z.infer<typeof bpmnDiagramSchema> {
  return {
    titulo: clip(d.titulo, 160)!,
    resumo: clip(d.resumo, 1500)!,
    lacunas: d.lacunas?.slice(0, 20).map((s) => clip(s, 400)!),
    processos: d.processos.slice(0, 8).map((p) => ({
      ...p,
      nome: clip(p.nome, 140)!,
      objetivo: clip(p.objetivo, 600)!,
      raias: p.raias.map((r) => ({ id: r.id, nome: clip(r.nome, 100)! })),
      elementos: p.elementos.slice(0, 120).map((e) => ({
        ...e,
        nome: clip(e.nome, 140)!,
        descricao: clip(e.descricao, 900)!,
        entradas: clipList(e.entradas),
        saidas: clipList(e.saidas),
        sistemas: clipList(e.sistemas),
        regras: clipList(e.regras),
        prazo: clip(e.prazo, 160),
        trecho: clip(e.trecho, 400),
      })),
      fluxos: p.fluxos.slice(0, 300).map((f) => ({ ...f, rotulo: clip(f.rotulo, 120) })),
    })),
  };
}

/**
 * Limpa o que a IA devolveu: ids repetidos, fluxos para elementos que não existem,
 * raias que não existem, processo sem início ou fim. O resultado é sempre desenhável.
 */
export function normalizeDiagram(input: z.infer<typeof bpmnDiagramSchema>): BpmnDiagram {
  const raw = clipDiagram(input);
  const usedProcessIds = new Set<string>();
  const processos = raw.processos.map((p, pi) => {
    let pid = slug(p.id || p.nome) || `p${pi + 1}`;
    while (usedProcessIds.has(pid)) pid += "_";
    usedProcessIds.add(pid);

    // Raias: ids únicos; a ordem é a de aparição.
    const raias: { id: string; nome: string }[] = [];
    const laneIds = new Map<string, string>();
    for (const r of p.raias) {
      const key = r.id.trim() || r.nome.trim();
      if (laneIds.has(key)) continue;
      let id = slug(key);
      while (raias.some((x) => x.id === id)) id += "_";
      laneIds.set(key, id);
      laneIds.set(r.nome.trim(), id);
      raias.push({ id, nome: r.nome.trim() || "Responsável" });
    }

    // Elementos: ids únicos; raia desconhecida → cria a raia (a IA às vezes usa o nome).
    const elementIds = new Map<string, string>();
    const elementos: BpmnElement[] = [];
    for (const e of p.elementos) {
      const original = e.id.trim() || e.nome;
      if (elementIds.has(original)) continue;
      let id = slug(original);
      while (elementos.some((x) => x.id === id)) id += "_";
      elementIds.set(original, id);
      let raia = laneIds.get(e.raia.trim());
      if (!raia) {
        raia = slug(e.raia.trim() || "geral");
        while (raias.some((x) => x.id === raia)) raia += "_";
        laneIds.set(e.raia.trim(), raia);
        raias.push({ id: raia, nome: e.raia.trim() || "Geral" });
      }
      elementos.push({ ...e, id, raia, nome: e.nome.trim() || BPMN_ELEMENT_LABELS[e.tipo] });
    }

    // Fluxos: só entre elementos existentes, sem laço no mesmo elemento e sem repetição.
    const seen = new Set<string>();
    const fluxos: BpmnFlow[] = [];
    for (const f of p.fluxos) {
      const de = elementIds.get(f.de.trim());
      const para = elementIds.get(f.para.trim());
      if (!de || !para || de === para || seen.has(`${de}>${para}`)) continue;
      seen.add(`${de}>${para}`);
      fluxos.push({ id: `f${fluxos.length + 1}`, de, para, rotulo: f.rotulo?.trim() || undefined });
    }

    // Garante um início e um fim, ligados a quem não tem entrada/saída.
    const hasIn = new Set(fluxos.map((f) => f.para));
    const hasOut = new Set(fluxos.map((f) => f.de));
    if (!elementos.some((e) => e.tipo === "inicio") && elementos.length) {
      const first = elementos.find((e) => !hasIn.has(e.id)) ?? elementos[0];
      elementos.unshift({ id: "inicio_auto", tipo: "inicio", nome: "Início", raia: first.raia, descricao: "Início do processo." });
      fluxos.unshift({ id: `f${fluxos.length + 1}`, de: "inicio_auto", para: first.id });
    }
    if (!elementos.some((e) => e.tipo === "fim")) {
      const ends = elementos.filter((e) => !hasOut.has(e.id) && e.tipo !== "inicio" && e.id !== "inicio_auto");
      const last = ends.at(-1) ?? elementos.at(-1)!;
      elementos.push({ id: "fim_auto", tipo: "fim", nome: "Fim", raia: last.raia, descricao: "Fim do processo." });
      for (const e of ends.length ? ends : [last]) fluxos.push({ id: `f${fluxos.length + 1}`, de: e.id, para: "fim_auto" });
    }

    // Raias sem nenhum elemento atrapalham a leitura: saem do desenho.
    const usedLanes = new Set(elementos.map((e) => e.raia));
    return { ...p, id: pid, raias: raias.filter((r) => usedLanes.has(r.id)), elementos, fluxos };
  });
  return { ...raw, processos };
}
