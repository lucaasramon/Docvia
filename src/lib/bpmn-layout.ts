import type { BpmnElement, BpmnElementType, BpmnProcess } from "./bpmn-model";

/**
 * Posiciona um processo BPMN: uma raia por responsável (faixas horizontais),
 * o fluxo andando da esquerda para a direita e as setas em ângulo reto.
 * Usado pela tela e pela exportação .bpmn (as coordenadas vão no XML).
 */

export const LANE_HEADER = 48;
const LANE_PAD_Y = 20;
const COL_W = 216;
const ROW_H = 112;
const LEFT_PAD = 56;
const RIGHT_PAD = 80;

export type Point = { x: number; y: number };
export type NodeBox = { id: string; x: number; y: number; w: number; h: number; cx: number; cy: number; rank: number; lane: string };
export type LaneBox = { id: string; nome: string; y: number; h: number; index: number };
export type EdgePath = { id: string; de: string; para: string; rotulo?: string; points: Point[]; label?: Point; back: boolean };
export type ProcessLayout = { width: number; height: number; lanes: LaneBox[]; nodes: Map<string, NodeBox>; edges: EdgePath[] };

export function nodeSize(tipo: BpmnElementType) {
  if (tipo === "inicio" || tipo === "fim" || tipo === "evento_tempo" || tipo === "evento_mensagem") return { w: 42, h: 42 };
  if (tipo === "decisao" || tipo === "paralelo") return { w: 54, h: 54 };
  return { w: 164, h: 76 };
}

export const isGateway = (t: BpmnElementType) => t === "decisao" || t === "paralelo";

/** Coluna de cada elemento: o caminho mais longo desde o início, ignorando as voltas (laços). */
function computeRanks(p: BpmnProcess) {
  const out = new Map<string, string[]>();
  for (const e of p.elementos) out.set(e.id, []);
  for (const f of p.fluxos) out.get(f.de)?.push(f.para);

  // Busca em profundidade para achar as setas que voltam (destino ainda "na pilha").
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const n of out.get(id) ?? []) {
      const s = state.get(n);
      if (s === 1) back.add(`${id}>${n}`);
      else if (!s) visit(n);
    }
    state.set(id, 2);
  };
  const starts = p.elementos.filter((e) => e.tipo === "inicio");
  for (const e of [...starts, ...p.elementos]) if (!state.get(e.id)) visit(e.id);

  // Caminho mais longo no grafo sem as voltas (ordem topológica).
  const indeg = new Map(p.elementos.map((e) => [e.id, 0]));
  const forward = p.fluxos.filter((f) => !back.has(`${f.de}>${f.para}`));
  for (const f of forward) indeg.set(f.para, (indeg.get(f.para) ?? 0) + 1);
  const rank = new Map(p.elementos.map((e) => [e.id, 0]));
  const queue = p.elementos.filter((e) => !indeg.get(e.id)).map((e) => e.id);
  while (queue.length) {
    const id = queue.shift()!;
    for (const f of forward.filter((x) => x.de === id)) {
      rank.set(f.para, Math.max(rank.get(f.para)!, rank.get(id)! + 1));
      indeg.set(f.para, indeg.get(f.para)! - 1);
      if (indeg.get(f.para) === 0) queue.push(f.para);
    }
  }
  return { rank, back };
}

export function layoutProcess(p: BpmnProcess): ProcessLayout {
  const { rank, back } = computeRanks(p);
  const byId = new Map(p.elementos.map((e) => [e.id, e]));
  const preds = new Map<string, string[]>();
  for (const f of p.fluxos) if (!back.has(`${f.de}>${f.para}`)) preds.set(f.para, [...(preds.get(f.para) ?? []), f.de]);

  // Linha (dentro da raia) de cada elemento: coluna por coluna, perto da média das linhas de quem vem antes.
  const slot = new Map<string, number>();
  const maxRank = Math.max(0, ...rank.values());
  const rowsPerLane = new Map<string, number>(p.raias.map((r) => [r.id, 1]));
  for (let r = 0; r <= maxRank; r++) {
    for (const lane of p.raias) {
      const cell = p.elementos.filter((e) => rank.get(e.id) === r && e.raia === lane.id);
      if (!cell.length) continue;
      const wish = (e: BpmnElement) => {
        const same = (preds.get(e.id) ?? []).filter((id) => byId.get(id)?.raia === lane.id && slot.has(id));
        return same.length ? same.reduce((n, id) => n + slot.get(id)!, 0) / same.length : 0;
      };
      const sorted = cell.map((e) => ({ e, w: wish(e) })).sort((a, b) => a.w - b.w);
      const taken = new Set<number>();
      for (const { e, w } of sorted) {
        let s = Math.max(0, Math.round(w));
        while (taken.has(s)) s++;
        taken.add(s);
        slot.set(e.id, s);
        rowsPerLane.set(lane.id, Math.max(rowsPerLane.get(lane.id)!, s + 1));
      }
    }
  }

  const lanes: LaneBox[] = [];
  let y = 0;
  p.raias.forEach((r, index) => {
    const h = LANE_PAD_Y * 2 + rowsPerLane.get(r.id)! * ROW_H;
    lanes.push({ id: r.id, nome: r.nome, y, h, index });
    y += h;
  });
  const laneOf = new Map(lanes.map((l) => [l.id, l]));

  const nodes = new Map<string, NodeBox>();
  for (const e of p.elementos) {
    const { w, h } = nodeSize(e.tipo);
    const lane = laneOf.get(e.raia)!;
    const cx = LANE_HEADER + LEFT_PAD + rank.get(e.id)! * COL_W + 82;
    const cy = lane.y + LANE_PAD_Y + slot.get(e.id)! * ROW_H + ROW_H / 2;
    nodes.set(e.id, { id: e.id, x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, rank: rank.get(e.id)!, lane: e.raia });
  }

  const edges: EdgePath[] = p.fluxos.map((f) => {
    const s = nodes.get(f.de)!;
    const t = nodes.get(f.para)!;
    const sType = byId.get(f.de)!.tipo;
    const tType = byId.get(f.para)!.tipo;
    const isBack = back.has(`${f.de}>${f.para}`) || t.rank <= s.rank;
    let points: Point[];
    if (isBack) {
      // Volta: desce até o corredor entre as linhas, anda para trás e sobe no destino.
      const corridor = Math.max(s.cy, t.cy) + ROW_H / 2 - 4;
      points = [
        { x: s.cx, y: s.y + s.h },
        { x: s.cx, y: corridor },
        { x: t.cx, y: corridor },
        { x: t.cx, y: t.y + t.h },
      ];
    } else if (Math.abs(s.cy - t.cy) < 1) {
      points = [
        { x: s.x + s.w, y: s.cy },
        { x: t.x, y: t.cy },
      ];
    } else if (isGateway(sType)) {
      // Saída de decisão: sai pela ponta de cima/baixo do losango e entra pela esquerda do destino.
      const down = t.cy > s.cy;
      points = [
        { x: s.cx, y: down ? s.y + s.h : s.y },
        { x: s.cx, y: t.cy },
        { x: t.x, y: t.cy },
      ];
    } else if (isGateway(tType)) {
      // Junção: anda na horizontal e entra pela ponta de cima/baixo do losango.
      const down = t.cy > s.cy;
      points = [
        { x: s.x + s.w, y: s.cy },
        { x: t.cx, y: s.cy },
        { x: t.cx, y: down ? t.y : t.y + t.h },
      ];
    } else {
      const mid = t.x - 28;
      points = [
        { x: s.x + s.w, y: s.cy },
        { x: mid, y: s.cy },
        { x: mid, y: t.cy },
        { x: t.x, y: t.cy },
      ];
    }
    // Rótulo no último trecho horizontal da seta (cada destino tem o seu, então os rótulos não se sobrepõem).
    let label: Point | undefined;
    if (f.rotulo) {
      const n = points.length;
      const last = points[n - 1];
      const prev = points[n - 2];
      if (Math.abs(prev.y - last.y) < 1 && Math.abs(prev.x - last.x) > 30) label = { x: Math.min(prev.x, last.x) + 8, y: last.y - 8 };
      else label = { x: points[0].x + 8, y: points[0].y + (points[1].y > points[0].y ? 16 : -10) };
    }
    return { id: f.id, de: f.de, para: f.para, rotulo: f.rotulo, points, label, back: isBack };
  });

  const width = LANE_HEADER + LEFT_PAD + (maxRank + 1) * COL_W + RIGHT_PAD;
  return { width, height: Math.max(y, 1), lanes, nodes, edges };
}

export const pathOf = (points: Point[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
