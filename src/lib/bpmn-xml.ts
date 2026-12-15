import type { BpmnDiagram, BpmnElementType } from "./bpmn-model";
import { LANE_HEADER, layoutProcess } from "./bpmn-layout";

/**
 * Exporta o desenho em BPMN 2.0 (XML com as coordenadas do desenho),
 * para abrir no Bizagi, Camunda Modeler, bpmn.io, Enterprise Architect etc.
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TAG: Record<BpmnElementType, string> = {
  inicio: "startEvent",
  fim: "endEvent",
  tarefa_usuario: "userTask",
  tarefa_sistema: "serviceTask",
  tarefa_manual: "manualTask",
  subprocesso: "subProcess",
  decisao: "exclusiveGateway",
  paralelo: "parallelGateway",
  evento_tempo: "intermediateCatchEvent",
  evento_mensagem: "intermediateCatchEvent",
};

const POOL_GAP = 60;

export function diagramToBpmnXml(diagram: BpmnDiagram) {
  const defs: string[] = [];
  const participants: string[] = [];
  const shapes: string[] = [];
  let offsetY = 0;

  diagram.processos.forEach((p, pi) => {
    const pre = `P${pi + 1}_`;
    const id = (x: string) => `${pre}${x}`;
    const layout = layoutProcess(p);
    const procId = `Process_${pi + 1}`;
    const partId = `Participant_${pi + 1}`;
    participants.push(`    <bpmn:participant id="${partId}" name="${esc(p.nome)}" processRef="${procId}" />`);

    const body: string[] = [];
    if (p.objetivo) body.push(`    <bpmn:documentation>${esc(p.objetivo)}</bpmn:documentation>`);
    body.push(`    <bpmn:laneSet id="${id("LaneSet")}">`);
    for (const lane of p.raias) {
      body.push(`      <bpmn:lane id="${id(`Lane_${lane.id}`)}" name="${esc(lane.nome)}">`);
      for (const e of p.elementos.filter((x) => x.raia === lane.id)) body.push(`        <bpmn:flowNodeRef>${id(e.id)}</bpmn:flowNodeRef>`);
      body.push(`      </bpmn:lane>`);
    }
    body.push(`    </bpmn:laneSet>`);

    for (const e of p.elementos) {
      const tag = TAG[e.tipo];
      const docParts = [e.descricao, e.regras?.length ? `Regras: ${e.regras.join("; ")}` : "", e.prazo ? `Prazo: ${e.prazo}` : ""].filter(Boolean);
      const inner = [
        docParts.length ? `      <bpmn:documentation>${esc(docParts.join("\n"))}</bpmn:documentation>` : "",
        ...p.fluxos.filter((f) => f.para === e.id).map((f) => `      <bpmn:incoming>${id(f.id)}</bpmn:incoming>`),
        ...p.fluxos.filter((f) => f.de === e.id).map((f) => `      <bpmn:outgoing>${id(f.id)}</bpmn:outgoing>`),
        e.tipo === "evento_tempo" ? `      <bpmn:timerEventDefinition id="${id(`${e.id}_def`)}" />` : "",
        e.tipo === "evento_mensagem" ? `      <bpmn:messageEventDefinition id="${id(`${e.id}_def`)}" />` : "",
      ].filter(Boolean);
      body.push(`    <bpmn:${tag} id="${id(e.id)}" name="${esc(e.nome)}">\n${inner.join("\n")}\n    </bpmn:${tag}>`);
    }
    for (const f of p.fluxos) {
      body.push(`    <bpmn:sequenceFlow id="${id(f.id)}" sourceRef="${id(f.de)}" targetRef="${id(f.para)}"${f.rotulo ? ` name="${esc(f.rotulo)}"` : ""} />`);
    }
    defs.push(`  <bpmn:process id="${procId}" name="${esc(p.nome)}" isExecutable="false">\n${body.join("\n")}\n  </bpmn:process>`);

    // Coordenadas: a piscina ocupa o desenho todo; as raias começam depois do cabeçalho.
    const oy = offsetY;
    shapes.push(`      <bpmndi:BPMNShape id="${partId}_di" bpmnElement="${partId}" isHorizontal="true"><dc:Bounds x="0" y="${oy}" width="${layout.width}" height="${layout.height}" /></bpmndi:BPMNShape>`);
    for (const lane of layout.lanes) {
      shapes.push(`      <bpmndi:BPMNShape id="${id(`Lane_${lane.id}`)}_di" bpmnElement="${id(`Lane_${lane.id}`)}" isHorizontal="true"><dc:Bounds x="${LANE_HEADER}" y="${oy + lane.y}" width="${layout.width - LANE_HEADER}" height="${lane.h}" /></bpmndi:BPMNShape>`);
    }
    for (const e of p.elementos) {
      const n = layout.nodes.get(e.id)!;
      const extra = e.tipo === "subprocesso" ? ` isExpanded="false"` : e.tipo === "decisao" ? ` isMarkerVisible="true"` : "";
      shapes.push(`      <bpmndi:BPMNShape id="${id(e.id)}_di" bpmnElement="${id(e.id)}"${extra}><dc:Bounds x="${n.x}" y="${oy + n.y}" width="${n.w}" height="${n.h}" /></bpmndi:BPMNShape>`);
    }
    for (const edge of layout.edges) {
      const wps = edge.points.map((pt) => `<di:waypoint x="${pt.x}" y="${oy + pt.y}" />`).join("");
      shapes.push(`      <bpmndi:BPMNEdge id="${id(edge.id)}_di" bpmnElement="${id(edge.id)}">${wps}</bpmndi:BPMNEdge>`);
    }
    offsetY += layout.height + POOL_GAP;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_1" targetNamespace="http://fiep.org.br/docs/bpmn" exporter="FIEP Docs" exporterVersion="1.0">
  <bpmn:collaboration id="Collaboration_1">
${participants.join("\n")}
  </bpmn:collaboration>
${defs.join("\n")}
  <bpmndi:BPMNDiagram id="Diagram_1" name="${esc(diagram.titulo)}">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Collaboration_1">
${shapes.join("\n")}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}
