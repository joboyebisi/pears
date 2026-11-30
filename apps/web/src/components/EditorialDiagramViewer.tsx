'use client';

import { useMemo, useRef, useState } from 'react';
import { Download, Code2, Eye } from 'lucide-react';
import type { DiagramPayload } from '@pears/shared';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface EditorialDiagramViewerProps {
  payload: DiagramPayload;
}

const GROUP_STYLES = {
  highlight: { fill: '#111827', stroke: '#111827', text: '#ffffff', sub: '#d1d5db', badge: 'Core' },
  input: { fill: '#eff6ff', stroke: '#2563eb', text: '#1e3a8a', sub: '#1d4ed8', badge: 'Input' },
  primary: { fill: '#ffffff', stroke: '#111827', text: '#111827', sub: '#4b5563', badge: 'Concept' },
  secondary: { fill: '#f9fafb', stroke: '#6b7280', text: '#111827', sub: '#4b5563', badge: 'Process' },
  output: { fill: '#ecfdf5', stroke: '#059669', text: '#064e3b', sub: '#047857', badge: 'Outcome' },
} as const;

interface PositionedNode {
  id: string;
  label: string;
  sublabel?: string;
  detail?: string;
  group: keyof typeof GROUP_STYLES;
  x: number;
  y: number;
  w: number;
  h: number;
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];
  // Support CJK without spaces as well as English word-wrapping
  const hasSpaces = /\s/.test(clean);
  if (!hasSpaces) {
    const chunks: string[] = [];
    for (let i = 0; i < clean.length && chunks.length < 2; i += maxChars) {
      chunks.push(clean.slice(i, i + maxChars));
    }
    return chunks;
  }
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === 1) break;
    }
  }
  if (current && lines.length < 2) lines.push(current);
  return lines;
}

/**
 * Editorial SVG Diagram Renderer (informed by cathrynlavery/diagram-design)
 * Zero Mermaid syntax crashes: computes a clean layered topological layout directly
 * from structured nodes & edges with curved connectors, semantic palette, and click-to-inspect details.
 */
export function EditorialDiagramViewer({ payload }: EditorialDiagramViewerProps) {
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(payload.nodes?.[0]?.id || null);
  const [showMermaidCode, setShowMermaidCode] = useState(false);

  const layout = useMemo(() => {
    const nodes = payload.nodes || [];
    const edges = payload.edges || [];
    if (nodes.length === 0) {
      return { width: 760, height: 220, positioned: [] as PositionedNode[], edges };
    }

    // Compute topological depth (BFS from root nodes with in-degree 0)
    const inDeg = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const n of nodes) {
      inDeg.set(n.id, 0);
      adj.set(n.id, []);
    }
    for (const e of edges) {
      if (adj.has(e.from) && inDeg.has(e.to)) {
        adj.get(e.from)!.push(e.to);
        inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
      }
    }

    const level = new Map<string, number>();
    const queue: string[] = [];
    for (const n of nodes) {
      if ((inDeg.get(n.id) || 0) === 0) {
        level.set(n.id, 0);
        queue.push(n.id);
      }
    }
    if (queue.length === 0) {
      level.set(nodes[0].id, 0);
      queue.push(nodes[0].id);
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currLvl = level.get(curr) || 0;
      for (const next of adj.get(curr) || []) {
        if (!level.has(next)) {
          level.set(next, Math.min(4, currLvl + 1));
          queue.push(next);
        }
      }
    }
    nodes.forEach((n, idx) => {
      if (!level.has(n.id)) level.set(n.id, Math.floor(idx / 2));
    });

    // Group by layer (rows in clean top-down editorial layout)
    const byLayer = new Map<number, typeof nodes>();
    for (const n of nodes) {
      const l = level.get(n.id) || 0;
      const arr = byLayer.get(l) || [];
      arr.push(n);
      byLayer.set(l, arr);
    }

    const sortedLayers = Array.from(byLayer.entries()).sort((a, b) => a[0] - b[0]);
    const cardW = 216;
    const cardH = 82;
    const gapX = 36;
    const gapY = 58;
    const padX = 34;
    const padY = 30;

    const maxPerRow = Math.max(...sortedLayers.map(([, arr]) => arr.length), 1);
    const width = Math.max(700, padX * 2 + maxPerRow * cardW + (maxPerRow - 1) * gapX);
    const height = Math.max(260, padY * 2 + sortedLayers.length * cardH + (sortedLayers.length - 1) * gapY);

    const positioned: PositionedNode[] = [];
    sortedLayers.forEach(([, rowNodes], rIdx) => {
      const totalRowW = rowNodes.length * cardW + (rowNodes.length - 1) * gapX;
      const startX = (width - totalRowW) / 2;
      const y = padY + rIdx * (cardH + gapY);
      rowNodes.forEach((n, cIdx) => {
        positioned.push({
          id: n.id,
          label: n.label,
          sublabel: n.sublabel,
          detail: n.detail,
          group: (n.group in GROUP_STYLES ? n.group : 'primary') as keyof typeof GROUP_STYLES,
          x: startX + cIdx * (cardW + gapX),
          y,
          w: cardW,
          h: cardH,
        });
      });
    });

    return { width, height, positioned, edges };
  }, [payload]);

  const byId = useMemo(
    () => new Map(layout.positioned.map((n) => [n.id, n])),
    [layout.positioned]
  );

  const selectedNode = byId.get(selectedId || '') || layout.positioned[0] || null;

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(payload.caption || 'pears-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold pears-text">{payload.caption}</p>
          <p className="text-xs pears-text-muted">
            {isJa
              ? '各ブロックをクリックすると詳細が表示されます'
              : 'Click any block to inspect its plain-language explanation'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {payload.mermaidCode && (
            <button
              type="button"
              onClick={() => setShowMermaidCode((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1.5 text-xs font-medium pears-text-body hover:border-gray-900"
            >
              {showMermaidCode ? <Eye className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
              {showMermaidCode ? (isJa ? '図解を表示' : 'Visual SVG') : 'Mermaid'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900"
          >
            <Download className="h-3.5 w-3.5" />
            SVG
          </button>
        </div>
      </div>

      {showMermaidCode ? (
        <pre className="overflow-x-auto rounded-xl border pears-border pears-surface p-4 font-mono text-xs leading-relaxed pears-text-body">
          {payload.mermaidCode}
        </pre>
      ) : layout.positioned.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border pears-border bg-white p-3">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label={payload.plainLanguageAlt}
            className="mx-auto block h-auto w-full min-w-[540px]"
          >
            <defs>
              <marker
                id="pears-arrow"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#4b5563" />
              </marker>
            </defs>

            {/* Curved Editorial Connectors */}
            {layout.edges.map((edge, idx) => {
              const from = byId.get(edge.from);
              const to = byId.get(edge.to);
              if (!from || !to) return null;

              const sameRow = Math.abs(from.y - to.y) < 10;
              let d = '';
              let midX = 0;
              let midY = 0;

              if (sameRow) {
                const startX = from.x < to.x ? from.x + from.w : from.x;
                const endX = from.x < to.x ? to.x : to.x + to.w;
                const y = from.y + from.h / 2;
                d = `M ${startX} ${y} L ${endX} ${y}`;
                midX = (startX + endX) / 2;
                midY = y - 10;
              } else {
                const down = to.y > from.y;
                const x1 = from.x + from.w / 2;
                const y1 = down ? from.y + from.h : from.y;
                const x2 = to.x + to.w / 2;
                const y2 = down ? to.y : to.y + to.h;
                const cy = (y1 + y2) / 2;
                d = `M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`;
                midX = (x1 + x2) / 2;
                midY = cy;
              }

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke="#6b7280"
                    strokeWidth="1.75"
                    markerEnd="url(#pears-arrow)"
                  />
                  {edge.label && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-Math.min(72, edge.label.length * 4 + 12)}
                        y={-10}
                        width={Math.min(144, edge.label.length * 8 + 24)}
                        height={20}
                        rx={10}
                        fill="#ffffff"
                        stroke="#e5e7eb"
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="10.5"
                        fontWeight="600"
                        fill="#4b5563"
                        fontFamily="Inter, system-ui, sans-serif"
                      >
                        {edge.label.slice(0, 22)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Editorial Semantic Cards */}
            {layout.positioned.map((node) => {
              const style = GROUP_STYLES[node.group];
              const isSelected = selectedNode?.id === node.id;
              const titleLines = wrapText(node.label, 22);
              const subLines = node.sublabel ? wrapText(node.sublabel, 28) : [];

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedId(node.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    width={node.w}
                    height={node.h}
                    rx={14}
                    fill={style.fill}
                    stroke={isSelected ? '#111827' : style.stroke}
                    strokeWidth={isSelected ? 2.6 : 1.4}
                  />
                  {titleLines.map((line, li) => (
                    <text
                      key={li}
                      x={node.w / 2}
                      y={subLines.length > 0 ? 28 + li * 16 : 38 + li * 16}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fill={style.text}
                      fontFamily="Inter, system-ui, sans-serif"
                    >
                      {line}
                    </text>
                  ))}
                  {subLines.slice(0, 1).map((line, li) => (
                    <text
                      key={li}
                      x={node.w / 2}
                      y={titleLines.length > 1 ? 64 : 56}
                      textAnchor="middle"
                      fontSize="11"
                      fill={style.sub}
                      fontFamily="Inter, system-ui, sans-serif"
                    >
                      {line}
                    </text>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <pre className="overflow-x-auto rounded-xl border pears-border pears-surface p-4 font-mono text-xs pears-text-body">
          {payload.mermaidCode}
        </pre>
      )}

      {/* Selected Node Plain-Language Inspector */}
      {selectedNode && (
        <div className="rounded-xl border pears-border pears-surface p-4 space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-gray-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
              {GROUP_STYLES[selectedNode.group].badge}
            </span>
            <p className="text-sm font-semibold pears-text">{selectedNode.label}</p>
          </div>
          <p className="text-xs leading-relaxed pears-text-body">
            {selectedNode.detail || selectedNode.sublabel || payload.plainLanguageAlt}
          </p>
        </div>
      )}

      <p className="text-xs pears-text-muted">
        <strong>{isJa ? '音声読み上げ用サマリー：' : 'Screen-reader summary: '}</strong>
        {payload.plainLanguageAlt}
      </p>
    </div>
  );
}
