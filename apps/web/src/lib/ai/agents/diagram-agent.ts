'use client';

import {
  DiagramMermaidPayloadSchema,
  type DiagramPayload,
} from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  buildLanguageDirective,
  extractKeySentences,
  getSystemPrompt,
  makeId,
  parseJsonSafe,
  type HarnessContext,
  type HarnessRunResult,
} from './shared';

/**
 * Compile a clean, 100%-syntax-valid Mermaid flowchart from structured diagram nodes & edges.
 * Eliminates fragile raw Mermaid LLM syntax errors forever.
 */
function compileSafeMermaid(
  nodes: Array<{ id: string; label: string; sublabel?: string }>,
  edges: Array<{ from: string; to: string; label?: string }>
): string {
  const safeId = (raw: string, idx: number) =>
    `N${idx}_${raw.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'node'}`;
  const idMap = new Map<string, string>();
  nodes.forEach((n, idx) => idMap.set(n.id, safeId(n.id, idx)));

  const sanitizeLabel = (s: string) =>
    s.replace(/["`<>[\]{}|\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 46);

  const lines = ['flowchart TD'];
  for (const n of nodes) {
    const mid = idMap.get(n.id)!;
    const text = n.sublabel
      ? `${sanitizeLabel(n.label)} — ${sanitizeLabel(n.sublabel).slice(0, 28)}`
      : sanitizeLabel(n.label);
    lines.push(`  ${mid}["${text}"]`);
  }
  for (const e of edges) {
    const f = idMap.get(e.from);
    const t = idMap.get(e.to);
    if (!f || !t || f === t) continue;
    if (e.label) {
      lines.push(`  ${f} -->|"${sanitizeLabel(e.label).slice(0, 24)}"| ${t}`);
    } else {
      lines.push(`  ${f} --> ${t}`);
    }
  }
  return lines.join('\n');
}

function buildFallbackDiagram(ctx: HarnessContext): DiagramPayload {
  const isJa = ctx.outputLanguage === 'ja';
  const sentences = extractKeySentences(ctx.resourceContent, 4);
  const rootLabel = ctx.resourceTitle.slice(0, 40) || (isJa ? '学習トピック' : 'Study Topic');

  const nodes = [
    {
      id: 'n1',
      label: rootLabel,
      sublabel: isJa ? '中心コンセプト' : 'Core Concept',
      detail: sentences[0] || rootLabel,
      group: 'highlight' as const,
      column: 0,
      row: 0,
    },
    {
      id: 'n2',
      label: isJa ? '基本原理・要素' : 'Key Principles',
      sublabel: (sentences[0] || (isJa ? '重要な仕組み' : 'Core mechanism')).slice(0, 44),
      detail: sentences[0] || (isJa ? '資料の核となる原理を確認します。' : 'Core mechanism explained in the material.'),
      group: 'primary' as const,
      column: 1,
      row: 0,
    },
    {
      id: 'n3',
      label: isJa ? 'プロセス・関係性' : 'How Parts Connect',
      sublabel: (sentences[1] || (isJa ? '要素間のつながり' : 'Stepwise relationship')).slice(0, 44),
      detail: sentences[1] || (isJa ? '各要素がどのように連携するかを整理します。' : 'How each component feeds into the next.'),
      group: 'secondary' as const,
      column: 1,
      row: 1,
    },
    {
      id: 'n4',
      label: isJa ? '具体例・応用' : 'Applied Example',
      sublabel: (sentences[2] || (isJa ? '実践での活用' : 'Real-world outcome')).slice(0, 44),
      detail: sentences[2] || (isJa ? '試験や実験での具体的な応用例。' : 'Concrete application from the notes.'),
      group: 'output' as const,
      column: 2,
      row: 0,
    },
  ];

  const edges = [
    { from: 'n1', to: 'n2', label: isJa ? '構成' : 'built on' },
    { from: 'n1', to: 'n3', label: isJa ? '流れ' : 'drives' },
    { from: 'n2', to: 'n4', label: isJa ? '応用' : 'leads to' },
    { from: 'n3', to: 'n4', label: isJa ? '結果' : 'produces' },
  ];

  return {
    caption: rootLabel,
    diagramType: 'flow',
    nodes,
    edges,
    mermaidCode: compileSafeMermaid(nodes, edges),
    plainLanguageAlt: isJa
      ? `${rootLabel}の中心概念、基本原理、関係性、具体例を4つのブロックで整理した図解です。`
      : `Editorial concept map connecting ${rootLabel} through core principles, relationships, and applied outcomes.`,
  };
}

/**
 * DiagramDesignAgent (Informed by cathrynlavery/diagram-design)
 * Produces publication-grade, structured editorial SVG diagrams (zero Mermaid slop)
 * PLUS a deterministically compiled, 100%-valid Mermaid representation.
 */
export async function runDiagramDesignAgent(
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 22000);

  const prompt = `You are Pears DiagramDesignAgent (editorial diagram-design principles: crisp visual hierarchy, calm whitespace, zero clutter, clear cause-and-effect labels).
Design a clear structured concept diagram for "${ctx.resourceTitle}" (${ctx.readingLevel} level).
RULES:
- Choose the best "diagramType": "flow", "architecture", "cycle", "hierarchy", or "comparison".
- Create 4 to 8 nodes. Each node MUST have a short scannable "label" (<= 5 words), concise "sublabel" (<= 9 words), helpful click-to-inspect "detail" (1 short sentence), and semantic "group" ("input" | "primary" | "secondary" | "highlight" | "output").
- Connect nodes logically via "edges" with concise verb labels (<= 3 words).
- Provide a 1–2 sentence screen-reader "plainLanguageAlt". ${extraInstruction}
Return ONLY raw valid JSON:
{"caption":"...","diagramType":"flow","nodes":[{"id":"n1","label":"...","sublabel":"...","detail":"...","group":"input"},{"id":"n2","label":"...","sublabel":"...","detail":"...","group":"primary"}],"edges":[{"from":"n1","to":"n2","label":"feeds into"}],"plainLanguageAlt":"..."}

Source:
${excerpt}${buildLanguageDirective(ctx)}`;

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    });

    const parsed = DiagramMermaidPayloadSchema.parse(parseJsonSafe(res.text));
    const safeNodes = parsed.nodes.length >= 2 ? parsed.nodes : buildFallbackDiagram(ctx).nodes;
    const validIds = new Set(safeNodes.map((n) => n.id));
    const safeEdges = parsed.edges.filter(
      (e) => validIds.has(e.from) && validIds.has(e.to) && e.from !== e.to
    );

    const finalPayload: DiagramPayload = {
      ...parsed,
      nodes: safeNodes,
      edges:
        safeEdges.length > 0
          ? safeEdges
          : safeNodes.slice(0, -1).map((n, i) => ({
              from: n.id,
              to: safeNodes[i + 1].id,
              label: '',
            })),
      mermaidCode: compileSafeMermaid(safeNodes, safeEdges),
    };

    return {
      chatReply: isJa
        ? '右側にインタラクティブ図解を作成しました。各ブロックをクリックすると詳しい解説が開きます。'
        : 'Interactive editorial diagram ready on the right. Click any node to inspect details.',
      inferenceSource: res.inferenceSource,
      agentName: 'DiagramDesignAgent',
      artifact: {
        id: makeId('art'),
        type: 'diagram_mermaid',
        title: isJa ? `${ctx.resourceTitle} — 図解` : `${ctx.resourceTitle} — Diagram`,
        payload: finalPayload,
        inferenceSource: res.inferenceSource,
        agentName: 'DiagramDesignAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const fallback = buildFallbackDiagram(ctx);
    return {
      chatReply: isJa
        ? '右側に整理された図解を作成しました。'
        : 'Interactive concept diagram ready on the right.',
      inferenceSource: 'on_device',
      agentName: 'DiagramDesignAgent',
      artifact: {
        id: makeId('art'),
        type: 'diagram_mermaid',
        title: isJa ? `${ctx.resourceTitle} — 図解` : `${ctx.resourceTitle} — Diagram`,
        payload: fallback,
        inferenceSource: 'on_device',
        agentName: 'DiagramDesignAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}
