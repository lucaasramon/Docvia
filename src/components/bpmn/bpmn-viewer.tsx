"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  Hand,
  Image as ImageIcon,
  Layers,
  ListTree,
  Mail,
  Maximize,
  Minimize,
  Minus,
  Monitor,
  Plus,
  Scan,
  Search,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import type { BpmnDiagram, BpmnElement, BpmnElementType, BpmnProcess } from "@/lib/bpmn-model";
import { BPMN_ELEMENT_LABELS } from "@/lib/bpmn-model";
import { LANE_HEADER, isGateway, layoutProcess, pathOf, type NodeBox, type ProcessLayout } from "@/lib/bpmn-layout";
import { diagramToBpmnXml } from "@/lib/bpmn-xml";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Aparência

const LANE_COLORS = [
  { bg: "#f5f9ff", head: "#dbeafe", ink: "#1e40af" },
  { bg: "#f6fdf8", head: "#dcfce7", ink: "#166534" },
  { bg: "#fdf7ff", head: "#fae8ff", ink: "#86198f" },
  { bg: "#fffaf5", head: "#ffedd5", ink: "#9a3412" },
  { bg: "#f4fdff", head: "#cffafe", ink: "#155e75" },
  { bg: "#fffef3", head: "#fef9c3", ink: "#854d0e" },
  { bg: "#f8f7ff", head: "#ede9fe", ink: "#5b21b6" },
  { bg: "#fff7f7", head: "#fee2e2", ink: "#991b1b" },
];
const laneColor = (i: number) => LANE_COLORS[i % LANE_COLORS.length];

const TASK_STYLE: Partial<Record<BpmnElementType, { color: string; Icon: typeof User }>> = {
  tarefa_usuario: { color: "#2563eb", Icon: User },
  tarefa_sistema: { color: "#7c3aed", Icon: Cpu },
  tarefa_manual: { color: "#0d9488", Icon: Hand },
  subprocesso: { color: "#475569", Icon: Layers },
};

const BRAND = "#005ca9";
const EDGE = "#94a3b8";
const LOOP = "#8b5cf6";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type View = { x: number; y: number; k: number };
const MIN_K = 0.15;
const MAX_K = 2.5;

const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/** Vista inicial: zoom legível, começando pelo início do fluxo (à esquerda); centralizada se couber. */
function startView(layout: ProcessLayout, size: { w: number; h: number }): View {
  const k = Math.min(1, Math.max(0.75, (size.h - 48) / layout.height));
  const fitsW = layout.width * k <= size.w - 32;
  return { k, x: fitsW ? (size.w - layout.width * k) / 2 : 20, y: Math.max(20, (size.h - layout.height * k) / 2) };
}

// ---------------------------------------------------------------------------
// Formas

function ElementShape({
  e,
  n,
  state,
  onSelect,
  onHover,
}: {
  e: BpmnElement;
  n: NodeBox;
  state: "normal" | "selected" | "related" | "dim";
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const selected = state === "selected";
  const common = {
    onClick: (ev: React.MouseEvent) => {
      ev.stopPropagation();
      onSelect(e.id);
    },
    onPointerEnter: () => onHover(e.id),
    onPointerLeave: () => onHover(null),
    style: { cursor: "pointer", opacity: state === "dim" ? 0.25 : 1, transition: "opacity .2s" },
    "data-node": e.id,
    role: "button",
    "aria-label": `${BPMN_ELEMENT_LABELS[e.tipo]}: ${e.nome}`,
    tabIndex: 0,
    onKeyDown: (ev: React.KeyboardEvent) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        onSelect(e.id);
      }
    },
  };
  const ring = selected ? BRAND : state === "related" ? "#60a5fa" : undefined;

  // Tarefas e subprocessos
  const task = TASK_STYLE[e.tipo];
  if (task) {
    const { Icon, color } = task;
    const badges = [e.regras?.length ? ShieldCheck : null, e.prazo ? Clock : null, e.sistemas?.length ? Monitor : null].filter(Boolean) as (typeof Clock)[];
    return (
      <g {...common}>
        {ring && <rect x={n.x - 4} y={n.y - 4} width={n.w + 8} height={n.h + 8} rx={15} fill="none" stroke={ring} strokeWidth={2} opacity={0.6} />}
        <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={11} fill="#fff" stroke={selected ? BRAND : "#cbd5e1"} strokeWidth={selected ? 2 : 1.2} filter="url(#bpmn-shadow)" />
        <path d={`M${n.x + 11},${n.y} h-0 a11,11 0 0 0 -11,11 v${n.h - 22} a11,11 0 0 0 11,11`} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" />
        <circle cx={n.x + 17} cy={n.y + 16} r={9} fill={color} fillOpacity={0.12} />
        <Icon x={n.x + 11} y={n.y + 10} width={12} height={12} color={color} strokeWidth={2.2} />
        <foreignObject x={n.x + 30} y={n.y + 4} width={n.w - 36} height={n.h - 8} style={{ pointerEvents: "none" }}>
          <div
            style={{
              height: "100%",
              display: "flex",
              alignItems: "center",
              fontSize: 12,
              lineHeight: 1.25,
              fontWeight: 600,
              color: "#0f172a",
              overflow: "hidden",
              fontFamily: "Arial, Helvetica, sans-serif",
            }}
          >
            <span style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{e.nome}</span>
          </div>
        </foreignObject>
        {badges.map((B, i) => (
          <B key={i} x={n.x + n.w - 16 - i * 14} y={n.y + n.h - 15} width={11} height={11} color="#94a3b8" strokeWidth={2.2} />
        ))}
        {e.tipo === "subprocesso" && (
          <g>
            <rect x={n.cx - 7} y={n.y + n.h - 15} width={14} height={14} rx={2} fill="#fff" stroke="#475569" strokeWidth={1.2} />
            <path d={`M${n.cx - 4},${n.y + n.h - 8} h8 M${n.cx},${n.y + n.h - 12} v8`} stroke="#475569" strokeWidth={1.4} />
          </g>
        )}
      </g>
    );
  }

  // Desvios (losangos)
  if (isGateway(e.tipo)) {
    const d = `M${n.cx},${n.y} L${n.x + n.w},${n.cy} L${n.cx},${n.y + n.h} L${n.x},${n.cy} Z`;
    return (
      <g {...common}>
        {ring && <circle cx={n.cx} cy={n.cy} r={n.w / 2 + 9} fill="none" stroke={ring} strokeWidth={2} opacity={0.6} />}
        <path d={d} fill="#fffbeb" stroke={selected ? BRAND : "#f59e0b"} strokeWidth={2} strokeLinejoin="round" filter="url(#bpmn-shadow)" />
        {e.tipo === "decisao" ? (
          <path d={`M${n.cx - 8},${n.cy - 8} L${n.cx + 8},${n.cy + 8} M${n.cx + 8},${n.cy - 8} L${n.cx - 8},${n.cy + 8}`} stroke="#b45309" strokeWidth={3} strokeLinecap="round" />
        ) : (
          <path d={`M${n.cx},${n.cy - 11} V${n.cy + 11} M${n.cx - 11},${n.cy} H${n.cx + 11}`} stroke="#b45309" strokeWidth={3} strokeLinecap="round" />
        )}
        <foreignObject x={n.cx - 170} y={n.y - 40} width={150} height={44} style={{ pointerEvents: "none" }}>
          <div
            style={{
              height: "100%",
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "flex-end",
              textAlign: "right",
              fontSize: 11,
              lineHeight: 1.2,
              fontWeight: 600,
              color: "#78350f",
              fontFamily: "Arial, Helvetica, sans-serif",
            }}
          >
            <span style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{e.nome}</span>
          </div>
        </foreignObject>
      </g>
    );
  }

  // Eventos (círculos)
  const r = n.w / 2;
  const look =
    e.tipo === "inicio"
      ? { fill: "#f0fdf4", stroke: "#22c55e", width: 2.2, double: false, Icon: null }
      : e.tipo === "fim"
        ? { fill: "#fef2f2", stroke: "#ef4444", width: 4.5, double: false, Icon: null }
        : e.tipo === "evento_tempo"
          ? { fill: "#fffbeb", stroke: "#d97706", width: 1.8, double: true, Icon: Clock }
          : { fill: "#f0f9ff", stroke: "#0284c7", width: 1.8, double: true, Icon: Mail };
  return (
    <g {...common}>
      {ring && <circle cx={n.cx} cy={n.cy} r={r + 7} fill="none" stroke={ring} strokeWidth={2} opacity={0.6} />}
      <circle cx={n.cx} cy={n.cy} r={r} fill={look.fill} stroke={selected ? BRAND : look.stroke} strokeWidth={look.width} filter="url(#bpmn-shadow)" />
      {look.double && <circle cx={n.cx} cy={n.cy} r={r - 4} fill="none" stroke={look.stroke} strokeWidth={1.4} />}
      {look.Icon && <look.Icon x={n.cx - 8} y={n.cy - 8} width={16} height={16} color={look.stroke} strokeWidth={2.2} />}
      <foreignObject x={n.cx - 70} y={n.y + n.h + 4} width={140} height={40} style={{ pointerEvents: "none" }}>
        <div
          style={{
            textAlign: "center",
            fontSize: 11,
            lineHeight: 1.2,
            fontWeight: 600,
            color: "#334155",
            fontFamily: "Arial, Helvetica, sans-serif",
          }}
        >
          <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{e.nome}</span>
        </div>
      </foreignObject>
    </g>
  );
}

function Lanes({ layout }: { layout: ProcessLayout }) {
  return (
    <g>
      {layout.lanes.map((l) => {
        const c = laneColor(l.index);
        const maxChars = Math.max(6, Math.floor(l.h / 7.2));
        const name = l.nome.length > maxChars ? `${l.nome.slice(0, maxChars - 1)}…` : l.nome;
        return (
          <g key={l.id}>
            <rect x={0} y={l.y} width={layout.width} height={l.h} fill={c.bg} />
            <rect x={0} y={l.y} width={LANE_HEADER} height={l.h} fill={c.head} />
            <text
              x={LANE_HEADER / 2}
              y={l.y + l.h / 2}
              transform={`rotate(-90 ${LANE_HEADER / 2} ${l.y + l.h / 2})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={12.5}
              fontWeight={700}
              fill={c.ink}
              style={{ fontFamily: "Arial, Helvetica, sans-serif", letterSpacing: 0.2 }}
            >
              <title>{l.nome}</title>
              {name}
            </text>
            <line x1={0} y1={l.y + l.h} x2={layout.width} y2={l.y + l.h} stroke="#e2e8f0" strokeWidth={1} />
          </g>
        );
      })}
      <rect x={0.5} y={0.5} width={layout.width - 1} height={layout.height - 1} fill="none" stroke="#cbd5e1" strokeWidth={1} rx={2} />
      <line x1={LANE_HEADER} y1={0} x2={LANE_HEADER} y2={layout.height} stroke="#cbd5e1" />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Visualizador

export function BpmnViewer({
  diagram,
  documentId,
  documentCode,
  canCite,
}: {
  diagram: BpmnDiagram;
  documentId: string;
  documentCode: string;
  canCite: boolean;
}) {
  const [pIndex, setPIndex] = useState(0);
  const process: BpmnProcess = diagram.processos[Math.min(pIndex, diagram.processos.length - 1)];
  const layout = useMemo(() => layoutProcess(process), [process]);
  const byId = useMemo(() => new Map(process.elementos.map((e) => [e.id, e])), [process]);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SVGGElement>(null);
  const [size, setSize] = useState({ w: 900, h: 560 });
  const [animate, setAnimate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [matchCursor, setMatchCursor] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [legend, setLegend] = useState(false);
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);

  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  // Tamanho da área de desenho
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Altura da área: a do desenho num zoom legível, sem passar da tela.
  const winH = useSyncExternalStore(subscribeResize, () => window.innerHeight, () => 900);
  const boxH = useMemo(() => {
    const maxH = Math.max(380, winH - 210);
    const k = Math.min(1, Math.max(0.75, (maxH - 56) / layout.height));
    return Math.round(Math.min(maxH, Math.max(380, layout.height * k + 56)));
  }, [layout, winH]);

  // Enquanto a pessoa não mexe no desenho, a vista é a inicial (calculada); depois, a dela.
  const [userView, setUserView] = useState<{ processId: string; view: View } | null>(null);
  const initial = useMemo(() => startView(layout, size), [layout, size]);
  const view = userView && userView.processId === process.id ? userView.view : initial;
  const changeView = useCallback(
    (f: (v: View) => View, smooth: boolean) => {
      setAnimate(smooth);
      setUserView((u) => ({ processId: process.id, view: f(u && u.processId === process.id ? u.view : initial) }));
    },
    [process.id, initial],
  );

  const fit = useCallback(
    (smooth = true) => {
      const pad = 40;
      const k = Math.max(MIN_K, Math.min(1.1, (size.w - pad * 2) / layout.width, (size.h - pad * 2) / layout.height));
      changeView(() => ({ k, x: (size.w - layout.width * k) / 2, y: Math.max(pad, (size.h - layout.height * k) / 2) }), smooth);
    },
    [layout, size, changeView],
  );

  const centerOn = useCallback(
    (id: string, minZoom = 0.85) => {
      const n = layout.nodes.get(id);
      if (!n) return;
      changeView((v) => {
        const k = Math.max(v.k, minZoom);
        return { k, x: size.w / 2 - n.cx * k, y: size.h / 2 - n.cy * k };
      }, true);
    },
    [layout, size, changeView],
  );

  const select = useCallback(
    (id: string | null, center = false) => {
      setSelectedId(id);
      if (id) changeView((v) => v, false); // o painel abre sem a vista pular
      if (id && center) requestAnimationFrame(() => centerOn(id));
    },
    [centerOn, changeView],
  );

  // Zoom com a roda do mouse (no ponto do cursor) — precisa de listener não-passivo.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      changeView((v) => {
        if (!ev.ctrlKey && Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return { ...v, x: v.x - ev.deltaX };
        const k = Math.max(MIN_K, Math.min(MAX_K, v.k * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015))));
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
      }, false);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [changeView]);

  const zoomBy = (factor: number) =>
    changeView((v) => {
      const k = Math.max(MIN_K, Math.min(MAX_K, v.k * factor));
      const mx = size.w / 2;
      const my = size.h / 2;
      return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k };
    }, true);

  // Arrastar para mover
  const onPointerDown = (ev: React.PointerEvent) => {
    if ((ev.target as Element).closest("[data-node]")) return;
    drag.current = { px: ev.clientX, py: ev.clientY, x: view.x, y: view.y, moved: false };
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
  };
  const onPointerMove = (ev: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = ev.clientX - d.px;
    const dy = ev.clientY - d.py;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    changeView((v) => ({ ...v, x: d.x + dx, y: d.y + dy }), false);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) setSelectedId(null);
  };

  // Tela cheia
  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen().catch(() => {});
  };

  // Busca
  const matches = useMemo(() => {
    const q = norm(query.trim());
    if (q.length < 2) return null;
    return process.elementos.filter((e) => norm(`${e.nome} ${e.descricao} ${(e.regras ?? []).join(" ")} ${(e.sistemas ?? []).join(" ")}`).includes(q)).map((e) => e.id);
  }, [query, process]);
  const goToMatch = (dir: 1 | -1) => {
    if (!matches?.length) return;
    const i = (((matchCursor + (dir === 1 ? 0 : -2)) % matches.length) + matches.length) % matches.length;
    setMatchCursor(i + 1);
    select(matches[i], true);
  };

  // Teclado
  const onKeyDown = (ev: React.KeyboardEvent) => {
    if ((ev.target as HTMLElement).tagName === "INPUT") return;
    if (ev.key === "Escape") setSelectedId(null);
    else if (ev.key === "+" || ev.key === "=") zoomBy(1.2);
    else if (ev.key === "-") zoomBy(1 / 1.2);
    else if (ev.key === "0") fit();
    else if (selected && (ev.key === "ArrowRight" || ev.key === "ArrowLeft")) {
      const list = ev.key === "ArrowRight" ? process.fluxos.filter((f) => f.de === selected.id).map((f) => f.para) : process.fluxos.filter((f) => f.para === selected.id).map((f) => f.de);
      if (list[0]) {
        ev.preventDefault();
        select(list[0], true);
      }
    }
  };

  // Destaques
  const focusId = hoverId ?? selectedId;
  const related = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const f of process.fluxos) {
      if (f.de === focusId) set.add(f.para);
      if (f.para === focusId) set.add(f.de);
    }
    return set;
  }, [focusId, process]);

  const stateOf = (id: string): "normal" | "selected" | "related" | "dim" => {
    if (id === selectedId) return "selected";
    if (matches && !matches.includes(id)) return "dim";
    if (related && related.has(id) && id !== focusId) return "related";
    return "normal";
  };

  // Exportações
  const download = (name: string, content: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportBpmn = () => download(`${documentCode}-processo.bpmn`, diagramToBpmnXml(diagram), "application/xml");
  const exportSvg = () => {
    const g = sceneRef.current;
    if (!g) return;
    const clone = g.cloneNode(true) as SVGGElement;
    clone.removeAttribute("style");
    const defs = g.ownerSVGElement?.querySelector("defs")?.outerHTML ?? "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xhtml="http://www.w3.org/1999/xhtml" width="${layout.width + 20}" height="${layout.height + 20}" viewBox="-10 -10 ${layout.width + 20} ${layout.height + 20}" style="background:#fff">${defs}${clone.outerHTML}</svg>`;
    download(`${documentCode}-${process.id}.svg`, svg, "image/svg+xml");
  };

  const incoming = selected ? process.fluxos.filter((f) => f.para === selected.id) : [];
  const outgoing = selected ? process.fluxos.filter((f) => f.de === selected.id) : [];
  const subprocessTarget = selected?.tipo === "subprocesso" ? diagram.processos.findIndex((p) => p !== process && norm(p.nome) === norm(selected.nome)) : -1;

  // Minimapa
  const MINI_W = 180;
  const miniK = Math.min(MINI_W / layout.width, 110 / layout.height);
  const miniH = layout.height * miniK;
  const viewport = { x: -view.x / view.k, y: -view.y / view.k, w: size.w / view.k, h: size.h / view.k };

  return (
    <div
      ref={rootRef}
      className={cn("flex flex-col overflow-hidden bg-white", fullscreen ? "h-screen" : "rounded-xl ring-1 ring-slate-200")}
      onKeyDown={onKeyDown}
    >
      {/* Barra de ferramentas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
        {diagram.processos.length > 1 ? (
          <div className="flex max-w-full gap-1 overflow-x-auto" role="tablist" aria-label="Processos">
            {diagram.processos.map((p, i) => (
              <button
                key={p.id}
                role="tab"
                aria-selected={i === pIndex}
                onClick={() => {
                  setPIndex(i);
                  setSelectedId(null);
                  setQuery("");
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                  i === pIndex ? "bg-brand-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                )}
              >
                {i + 1}. {p.nome}
              </button>
            ))}
          </div>
        ) : (
          <p className="px-1 text-sm font-semibold text-slate-800">{process.nome}</p>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setMatchCursor(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") goToMatch(e.shiftKey ? -1 : 1);
                if (e.key === "Escape") setQuery("");
              }}
              placeholder="Buscar passo…"
              aria-label="Buscar passo no desenho"
              className="h-8 w-44 rounded-md border-0 bg-slate-100 pr-14 pl-8 text-xs ring-1 ring-transparent focus:bg-white focus:ring-brand-400 focus:outline-none"
            />
            {matches && <span className="absolute top-1/2 right-2 -translate-y-1/2 text-[11px] text-slate-500">{matches.length ? `${Math.min(matchCursor || 1, matches.length)}/${matches.length}` : "0"}</span>}
          </div>

          <div className="flex items-center rounded-md ring-1 ring-slate-200">
            <IconButton label="Diminuir zoom (−)" onClick={() => zoomBy(1 / 1.25)}>
              <Minus className="h-4 w-4" />
            </IconButton>
            <button onClick={() => fit()} className="w-12 text-center text-xs text-slate-600 tabular-nums hover:text-slate-900" title="Ajustar à tela (0)">
              {Math.round(view.k * 100)}%
            </button>
            <IconButton label="Aumentar zoom (+)" onClick={() => zoomBy(1.25)}>
              <Plus className="h-4 w-4" />
            </IconButton>
          </div>
          <IconButton label="Ajustar à tela (0)" onClick={() => fit()} bordered>
            <Scan className="h-4 w-4" />
          </IconButton>
          <IconButton label="Legenda" onClick={() => setLegend((v) => !v)} bordered active={legend}>
            <ListTree className="h-4 w-4" />
          </IconButton>
          <details className="relative">
            <summary className="flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Download className="h-4 w-4" /> Exportar
            </summary>
            <div className="absolute right-0 z-20 mt-1 w-64 rounded-lg bg-white p-1 shadow-lg ring-1 ring-slate-200">
              <MenuItem icon={<FileCode2 className="h-4 w-4 text-brand-600" />} title="Arquivo BPMN 2.0 (.bpmn)" hint="Abre no Bizagi, Camunda, bpmn.io…" onClick={exportBpmn} />
              <MenuItem icon={<ImageIcon className="h-4 w-4 text-violet-600" />} title="Imagem deste processo (.svg)" hint="Para apresentações e documentos" onClick={exportSvg} />
            </div>
          </details>
          <IconButton label={fullscreen ? "Sair da tela cheia" : "Tela cheia"} onClick={toggleFullscreen} bordered>
            {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </IconButton>
        </div>
      </div>

      <div className={cn("relative flex min-h-0", fullscreen && "flex-1")} style={fullscreen ? undefined : { height: boxH }}>
        {/* Desenho */}
        <div
          ref={canvasRef}
          tabIndex={0}
          aria-label="Desenho do processo. Arraste para mover, use a roda do mouse para zoom."
          className="bpmn-canvas relative min-w-0 flex-1 touch-none overflow-hidden outline-none cursor-grab select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
        >
          <svg width="100%" height="100%" className="block">
            <defs>
              <filter id="bpmn-shadow" x="-10%" y="-10%" width="120%" height="130%">
                <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" floodColor="#0f172a" floodOpacity="0.12" />
              </filter>
              {[
                ["bpmn-arrow", EDGE],
                ["bpmn-arrow-on", BRAND],
                ["bpmn-arrow-loop", LOOP],
              ].map(([id, color]) => (
                <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill={color} />
                </marker>
              ))}
            </defs>
            <g
              ref={sceneRef}
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
                transformOrigin: "0 0",
                transition: animate ? "transform .45s cubic-bezier(.2,.8,.2,1)" : "none",
              }}
            >
              <Lanes layout={layout} />
              {/* Setas */}
              {layout.edges.map((edge) => {
                const on = !!focusId && (edge.de === focusId || edge.para === focusId);
                const dim = (matches && !(matches.includes(edge.de) || matches.includes(edge.para))) || (focusId && !on);
                const color = on ? BRAND : edge.back ? LOOP : EDGE;
                return (
                  <g key={edge.id} style={{ opacity: dim ? 0.3 : 1, transition: "opacity .2s" }}>
                    <path
                      d={pathOf(edge.points)}
                      fill="none"
                      stroke={color}
                      strokeWidth={on ? 2.4 : 1.6}
                      strokeLinejoin="round"
                      strokeDasharray={edge.back && !on ? "6 4" : undefined}
                      className={on ? "bpmn-edge-active" : undefined}
                      markerEnd={`url(#${on ? "bpmn-arrow-on" : edge.back ? "bpmn-arrow-loop" : "bpmn-arrow"})`}
                    />
                    {edge.rotulo && edge.label && (
                      <g>
                        <rect
                          x={edge.label.x - 3}
                          y={edge.label.y - 11}
                          width={Math.min(edge.rotulo.length, 28) * 6 + 10}
                          height={16}
                          rx={8}
                          fill="#fff"
                          stroke={on ? BRAND : "#e2e8f0"}
                        />
                        <text x={edge.label.x + 2} y={edge.label.y + 1} fontSize={10.5} fontWeight={600} fill={on ? BRAND : "#475569"} style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
                          <title>{edge.rotulo}</title>
                          {edge.rotulo.length > 28 ? `${edge.rotulo.slice(0, 27)}…` : edge.rotulo}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
              {/* Elementos */}
              {process.elementos.map((e) => (
                <ElementShape key={e.id} e={e} n={layout.nodes.get(e.id)!} state={stateOf(e.id)} onSelect={(id) => select(id)} onHover={setHoverId} />
              ))}
            </g>
          </svg>

          {/* Legenda */}
          {legend && <Legend onClose={() => setLegend(false)} />}

          {/* Minimapa */}
          {(layout.width * view.k > size.w || layout.height * view.k > size.h) && (
            <div className="absolute bottom-3 left-3 rounded-lg bg-white/95 p-1.5 shadow-md ring-1 ring-slate-200" style={{ width: MINI_W + 12 }}>
              <svg
                width={MINI_W}
                height={miniH}
                className="block cursor-pointer"
                onPointerDown={(ev) => ev.stopPropagation()}
                onClick={(ev) => {
                  const rect = ev.currentTarget.getBoundingClientRect();
                  const wx = (ev.clientX - rect.left) / miniK;
                  const wy = (ev.clientY - rect.top) / miniK;
                  changeView((v) => ({ ...v, x: size.w / 2 - wx * v.k, y: size.h / 2 - wy * v.k }), true);
                }}
              >
                {layout.lanes.map((l) => (
                  <rect key={l.id} x={0} y={l.y * miniK} width={layout.width * miniK} height={l.h * miniK} fill={laneColor(l.index).head} opacity={0.6} />
                ))}
                {[...layout.nodes.values()].map((n) => (
                  <rect key={n.id} x={n.x * miniK} y={n.y * miniK} width={Math.max(2, n.w * miniK)} height={Math.max(2, n.h * miniK)} rx={1} fill={n.id === selectedId ? BRAND : "#64748b"} />
                ))}
                <rect
                  x={viewport.x * miniK}
                  y={viewport.y * miniK}
                  width={viewport.w * miniK}
                  height={viewport.h * miniK}
                  fill={BRAND}
                  fillOpacity={0.08}
                  stroke={BRAND}
                  strokeWidth={1.5}
                  rx={2}
                />
              </svg>
            </div>
          )}

          <p className="pointer-events-none absolute right-3 bottom-3 hidden rounded-full bg-white/90 px-3 py-1 text-[11px] text-slate-500 shadow-sm ring-1 ring-slate-200 lg:block">
            Arraste para mover · roda do mouse para zoom · clique num passo para ver detalhes · ← → percorrem o fluxo
          </p>
        </div>

        {/* Painel de detalhes */}
        {selected && (
          <aside className="pop-in w-[340px] shrink-0 overflow-y-auto border-l border-slate-200 bg-white" aria-label="Detalhes do passo">
            <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur">
              <TypeIcon tipo={selected.tipo} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{BPMN_ELEMENT_LABELS[selected.tipo]}</p>
                <h3 className="text-sm leading-snug font-semibold text-slate-900">{selected.nome}</h3>
                {(() => {
                  const lane = layout.lanes.find((l) => l.id === selected.raia);
                  if (!lane) return null;
                  const c = laneColor(lane.index);
                  return (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: c.head, color: c.ink }}>
                      <User className="h-3 w-3" /> {lane.nome}
                    </span>
                  );
                })()}
              </div>
              <button onClick={() => setSelectedId(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Fechar detalhes (Esc)">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-4 py-4 text-sm">
              {selected.descricao && <p className="leading-relaxed text-slate-700">{selected.descricao}</p>}

              <DetailList title="Entradas" items={selected.entradas} />
              <DetailList title="Saídas" items={selected.saidas} />
              <DetailList title="Sistemas" items={selected.sistemas} icon={<Monitor className="h-3.5 w-3.5" />} />
              <DetailList title="Regras e requisitos" items={selected.regras} icon={<ShieldCheck className="h-3.5 w-3.5" />} />
              {selected.prazo && (
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> Prazo
                  </p>
                  <p className="text-slate-700">{selected.prazo}</p>
                </div>
              )}

              {subprocessTarget >= 0 && (
                <button
                  onClick={() => {
                    setPIndex(subprocessTarget);
                    setSelectedId(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4" /> Abrir o processo “{diagram.processos[subprocessTarget].nome}”
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {selected.trecho && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-500">No documento</p>
                  <blockquote className="rounded-r-md border-l-4 border-brand-200 bg-brand-50/60 px-3 py-2 text-[13px] text-slate-700 italic">“{selected.trecho}”</blockquote>
                  {canCite && (
                    <Link
                      href={`/documents/${documentId}?cita=${encodeURIComponent(selected.trecho)}`}
                      target="_blank"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
                    >
                      Ver no documento <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              )}

              <FlowLinks title="Vem de" icon={<ArrowLeft className="h-3.5 w-3.5" />} items={incoming.map((f) => ({ id: f.de, label: f.rotulo }))} byId={byId} onGo={(id) => select(id, true)} empty="Ponto de partida do processo." />
              <FlowLinks title="Segue para" icon={<ArrowRight className="h-3.5 w-3.5" />} items={outgoing.map((f) => ({ id: f.para, label: f.rotulo }))} byId={byId} onGo={(id) => select(id, true)} empty="Fim deste caminho." />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Peças pequenas

function IconButton({ label, onClick, children, bordered, active }: { label: string; onClick: () => void; children: React.ReactNode; bordered?: boolean; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        bordered && "ring-1 ring-slate-200",
        active && "bg-brand-50 text-brand-700 ring-brand-200",
      )}
    >
      {children}
    </button>
  );
}

function MenuItem({ icon, title, hint, onClick }: { icon: React.ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        onClick();
        e.currentTarget.closest("details")?.removeAttribute("open");
      }}
      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-slate-50"
    >
      <span className="mt-0.5">{icon}</span>
      <span>
        <span className="block text-xs font-medium text-slate-800">{title}</span>
        <span className="block text-[11px] text-slate-500">{hint}</span>
      </span>
    </button>
  );
}

function TypeIcon({ tipo }: { tipo: BpmnElementType }) {
  const task = TASK_STYLE[tipo];
  if (task) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${task.color}1a`, color: task.color }}>
        <task.Icon className="h-4.5 w-4.5" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center">
      <MiniShape tipo={tipo} size={30} />
    </span>
  );
}

function MiniShape({ tipo, size = 22 }: { tipo: BpmnElementType; size?: number }) {
  const s = size;
  const c = s / 2;
  if (isGateway(tipo)) {
    return (
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
        <path d={`M${c},1 L${s - 1},${c} L${c},${s - 1} L1,${c} Z`} fill="#fffbeb" stroke="#f59e0b" strokeWidth={1.6} />
        {tipo === "decisao" ? (
          <path d={`M${c - s * 0.15},${c - s * 0.15} L${c + s * 0.15},${c + s * 0.15} M${c + s * 0.15},${c - s * 0.15} L${c - s * 0.15},${c + s * 0.15}`} stroke="#b45309" strokeWidth={1.8} />
        ) : (
          <path d={`M${c},${c - s * 0.22} V${c + s * 0.22} M${c - s * 0.22},${c} H${c + s * 0.22}`} stroke="#b45309" strokeWidth={1.8} />
        )}
      </svg>
    );
  }
  const task = TASK_STYLE[tipo];
  if (task) {
    return (
      <svg width={s + 8} height={s} viewBox={`0 0 ${s + 8} ${s}`}>
        <rect x={1} y={3} width={s + 6} height={s - 6} rx={4} fill="#fff" stroke="#94a3b8" />
        <path d={`M5,3 a4,4 0 0 0 -4,4 v${s - 14} a4,4 0 0 0 4,4`} fill="none" stroke={task.color} strokeWidth={2.5} />
      </svg>
    );
  }
  const look =
    tipo === "inicio"
      ? { fill: "#f0fdf4", stroke: "#22c55e", w: 1.8, d: false }
      : tipo === "fim"
        ? { fill: "#fef2f2", stroke: "#ef4444", w: 3.2, d: false }
        : tipo === "evento_tempo"
          ? { fill: "#fffbeb", stroke: "#d97706", w: 1.4, d: true }
          : { fill: "#f0f9ff", stroke: "#0284c7", w: 1.4, d: true };
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
      <circle cx={c} cy={c} r={c - 2} fill={look.fill} stroke={look.stroke} strokeWidth={look.w} />
      {look.d && <circle cx={c} cy={c} r={c - 5} fill="none" stroke={look.stroke} strokeWidth={1} />}
    </svg>
  );
}

function Legend({ onClose }: { onClose: () => void }) {
  const items: BpmnElementType[] = ["inicio", "fim", "tarefa_usuario", "tarefa_sistema", "tarefa_manual", "subprocesso", "decisao", "paralelo", "evento_tempo", "evento_mensagem"];
  return (
    <div className="pop-in absolute top-3 left-3 z-10 w-60 rounded-xl bg-white/95 p-3 shadow-lg ring-1 ring-slate-200 backdrop-blur" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-800">Legenda</p>
        <button onClick={onClose} className="rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Fechar legenda">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ul className="space-y-1.5">
        {items.map((t) => (
          <li key={t} className="flex items-center gap-2 text-xs text-slate-700">
            <span className="flex w-8 justify-center">
              <MiniShape tipo={t} size={18} />
            </span>
            {BPMN_ELEMENT_LABELS[t]}
          </li>
        ))}
        <li className="flex items-center gap-2 text-xs text-slate-700">
          <svg width={32} height={10}>
            <path d="M2,5 H30" stroke={LOOP} strokeWidth={1.6} strokeDasharray="5 3" />
          </svg>
          Volta (refazer um passo)
        </li>
        <li className="flex items-center gap-2 text-xs text-slate-700">
          <span className="flex w-8 justify-center gap-0.5 text-slate-400">
            <ShieldCheck className="h-3 w-3" />
            <Clock className="h-3 w-3" />
            <Monitor className="h-3 w-3" />
          </span>
          Tem regras, prazo ou sistemas
        </li>
      </ul>
    </div>
  );
}

function DetailList({ title, items, icon }: { title: string; items?: string[]; icon?: React.ReactNode }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        {icon} {title}
      </p>
      <ul className="space-y-1">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-snug text-slate-700">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FlowLinks({
  title,
  icon,
  items,
  byId,
  onGo,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  items: { id: string; label?: string }[];
  byId: Map<string, BpmnElement>;
  onGo: (id: string) => void;
  empty: string;
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        {icon} {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {items.map((it) => {
            const el = byId.get(it.id);
            if (!el) return null;
            return (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => onGo(it.id)}
                  className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left ring-1 ring-slate-200 hover:bg-brand-50 hover:ring-brand-200"
                >
                  <MiniShape tipo={el.tipo} size={16} />
                  <span className="min-w-0 flex-1">
                    {it.label && <span className="mr-1 rounded bg-amber-100 px-1 py-px text-[10px] font-semibold text-amber-800">{it.label}</span>}
                    <span className="text-xs text-slate-700 group-hover:text-brand-700">{el.nome}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-brand-600" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
