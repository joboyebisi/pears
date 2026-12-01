'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Download,
  Cpu,
  Cloud,
  Volume2,
  Play,
  Square,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  X,
  Calendar,
  ExternalLink,
  HelpCircle,
  Eye,
  ChevronDown,
  FileText,
  Printer,
  Layers,
} from 'lucide-react';
import type {
  DiagramPayload,
  Interactive3DScenePayload,
  QuickCheckPayload,
  SocraticTutorPayload,
  SourceCitation,
  SyllabusDeadlinesPayload,
  WorkspaceArtifact,
} from '@pears/shared';
import { EditorialDiagramViewer } from '@/components/EditorialDiagramViewer';
import { SocraticTutorViewer } from '@/components/SocraticTutorViewer';

const Interactive3DViewer = dynamic(
  () => import('@/components/Interactive3DViewer').then((m) => m.Interactive3DViewer),
  { ssr: false }
);
import {
  PEARS_TTS_VOICES,
  speakWithBrowserFallback,
  stopBrowserSpeech,
} from '@/lib/ai/tts-engine';
import {
  artifactToAnkiCsv,
  artifactToMarkdown,
  buildGoogleCalendarUrl,
  buildSyllabusIcs,
  copyForGoogleDocs,
  printCleanPdf,
  triggerDownload,
} from '@/lib/export/exporters';

interface ArtifactCanvasProps {
  artifacts: WorkspaceArtifact[];
  activeArtifactId: string | null;
  resourceContent?: string;
  onSelectArtifact: (id: string) => void;
  onClose: () => void;
  expandedFull: boolean;
  onToggleExpandFull: () => void;
  onUpdateArtifactPayload?: (id: string, nextPayload: unknown) => void;
  onRegenerateAudioVoice?: (voiceName: string) => void;
  onJumpToCitation?: (citation: SourceCitation) => void;
}

function CitationPill({
  citation,
  onJump,
}: {
  citation?: SourceCitation | null;
  onJump?: (c: SourceCitation) => void;
}) {
  if (!citation?.label) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJump?.(citation);
      }}
      title="Jump to exact source location"
      className="inline-flex items-center gap-1 rounded-md border pears-border pears-surface px-1.5 py-0.5 font-mono text-[10px] font-medium pears-text-body transition-colors hover:border-gray-900 hover:pears-text"
    >
      {citation.seconds !== undefined ? '▶' : '§'} {citation.label}
    </button>
  );
}

function MermaidView({ code, alt }: { code: string; alt: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [renderError, setRenderError] = useState<string>('');

  useEffect(() => {
    let active = true;
    async function render() {
      try {
        const mermaidMod = await import('mermaid');
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          theme: 'neutral',
          securityLevel: 'strict',
          fontFamily: 'Inter, system-ui, sans-serif',
        });
        const id = `pears_mmd_${Date.now().toString(36)}`;
        const { svg } = await mermaid.render(id, code);
        if (active) {
          setSvgHtml(svg);
          setRenderError('');
        }
      } catch (err) {
        if (active) {
          setRenderError(err instanceof Error ? err.message : 'Diagram syntax preview fallback');
        }
      }
    }
    void render();
    return () => {
      active = false;
    };
  }, [code]);

  if (renderError) {
    return (
      <div className="space-y-2 rounded-xl border pears-border pears-surface p-4 text-xs">
        <p className="font-medium pears-text">Diagram Source</p>
        <pre className="overflow-x-auto font-mono text-[11px] pears-text-body">{code}</pre>
        <p className="pears-text-muted">{alt}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        role="img"
        aria-label={alt}
        className="flex min-h-[240px] items-center justify-center overflow-x-auto rounded-xl border pears-border bg-white p-5"
        dangerouslySetInnerHTML={{ __html: svgHtml }}
      />
      <p className="text-xs pears-text-muted">
        <strong>Screen-reader summary:</strong> {alt}
      </p>
    </div>
  );
}

function EquationView({
  payload,
}: {
  payload: {
    title: string;
    latex: string;
    plainEnglish: string;
    symbols: Array<{ symbol: string; meaning: string; exampleValue?: string }>;
    workedExample?: string;
  };
}) {
  let rendered = '';
  try {
    rendered = katex.renderToString(payload.latex || '', {
      displayMode: true,
      throwOnError: false,
    });
  } catch {
    rendered = payload.latex;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border pears-border pears-surface p-6 text-center">
        <p className="mb-3 text-xs font-medium pears-text-muted">{payload.title}</p>
        <div
          className="overflow-x-auto text-lg pears-text"
          dangerouslySetInnerHTML={{ __html: rendered }}
        />
      </div>

      <div className="rounded-xl border pears-border pears-card p-4">
        <p className="mb-1 text-xs font-semibold pears-text-muted">In Plain English</p>
        <p className="text-sm leading-relaxed pears-text-body">{payload.plainEnglish}</p>
      </div>

      {payload.symbols?.length > 0 && (
        <div className="overflow-hidden rounded-xl border pears-border pears-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b pears-border pears-surface text-[11px] font-semibold pears-text-muted">
              <tr>
                <th className="px-3.5 py-2.5">Symbol</th>
                <th className="px-3.5 py-2.5">What it means</th>
                <th className="px-3.5 py-2.5">Example</th>
              </tr>
            </thead>
            <tbody className="divide-y pears-border pears-text-body">
              {payload.symbols.map((s, idx) => (
                <tr key={idx}>
                  <td className="px-3.5 py-2 font-mono font-semibold pears-text">{s.symbol}</td>
                  <td className="px-3.5 py-2">{s.meaning}</td>
                  <td className="px-3.5 py-2 pears-text-muted">{s.exampleValue || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {payload.workedExample && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-950">
          <p className="mb-1 font-semibold">Worked Example</p>
          <p className="leading-relaxed">{payload.workedExample}</p>
        </div>
      )}
    </div>
  );
}

function QuickCheckView({
  payload,
  onJumpToCitation,
}: {
  payload: QuickCheckPayload;
  onJumpToCitation?: (c: SourceCitation) => void;
}) {
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [feelings, setFeelings] = useState<Record<string, 'got_it' | 'review'>>({});

  return (
    <div className="space-y-4">
      <p className="text-xs pears-text-muted">
        3 calm self-check prompts for <strong>{payload.topic}</strong> — no scores, no streaks, just
        gentle active recall.
      </p>

      <div className="space-y-3">
        {payload.prompts.map((item, idx) => {
          const feeling = feelings[item.id];
          return (
            <div key={item.id} className="rounded-xl border pears-border pears-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug pears-text">
                  {idx + 1}. {item.question}
                </p>
                <CitationPill citation={item.citation} onJump={onJumpToCitation} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedHints((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1 text-[11px] font-medium pears-text-body hover:border-gray-400"
                >
                  <HelpCircle className="h-3 w-3" />
                  {revealedHints[item.id] ? 'Hide hint' : 'Gentle hint'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRevealedAnswers((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-gray-800"
                >
                  <Eye className="h-3 w-3" />
                  {revealedAnswers[item.id] ? 'Hide answer' : 'Reveal answer'}
                </button>
              </div>

              {revealedHints[item.id] && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs text-blue-950">
                  <strong>Hint:</strong> {item.hint}
                </div>
              )}

              {revealedAnswers[item.id] && (
                <div className="space-y-2.5 rounded-lg border pears-border pears-surface p-3 text-xs pears-text-body">
                  <p className="leading-relaxed">
                    <strong className="pears-text">Answer:</strong> {item.answer}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFeelings((prev) => ({ ...prev, [item.id]: 'got_it' }))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        feeling === 'got_it'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'pears-border pears-card pears-text-muted'
                      }`}
                    >
                      Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeelings((prev) => ({ ...prev, [item.id]: 'review' }))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        feeling === 'review'
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'pears-border pears-card pears-text-muted'
                      }`}
                    >
                      Review later
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ArtifactCanvas({
  artifacts,
  activeArtifactId,
  resourceContent = '',
  onSelectArtifact,
  onClose,
  expandedFull,
  onToggleExpandFull,
  onUpdateArtifactPayload,
  onRegenerateAudioVoice,
  onJumpToCitation,
}: ArtifactCanvasProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [focusStepIndex, setFocusStepIndex] = useState<number | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [audioRate, setAudioRate] = useState<number>(1.0);
  const [speakingFallback, setSpeakingFallback] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const active = artifacts.find((a) => a.id === activeArtifactId) || artifacts[artifacts.length - 1];

  useEffect(() => {
    if (!timerRunning || timerSeconds <= 0) {
      if (timerSeconds === 0) setTimerRunning(false);
      return;
    }
    const id = setInterval(() => setTimerSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [timerRunning, timerSeconds]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = audioRate;
  }, [audioRate]);

  useEffect(() => {
    return () => stopBrowserSpeech();
  }, []);

  if (!active) return null;

  const flashNotice = (msg: string) => {
    setExportNotice(msg);
    setExportOpen(false);
    setTimeout(() => setExportNotice(''), 2000);
  };

  const slug = active.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase();

  const handleExportNotionMarkdown = async () => {
    await navigator.clipboard.writeText(artifactToMarkdown(active));
    flashNotice('Copied for Notion / Markdown');
  };

  const handleExportGoogleDocs = async () => {
    await copyForGoogleDocs(active);
    flashNotice('Copied for Google Docs');
  };

  const handleExportAnkiCsv = () => {
    triggerDownload(artifactToAnkiCsv(active), `${slug}_anki.csv`, 'text/csv;charset=utf-8');
    flashNotice('Anki .csv downloaded');
  };

  const handleDownloadMarkdown = () => {
    triggerDownload(artifactToMarkdown(active), `${slug}.md`, 'text/markdown;charset=utf-8');
    flashNotice('Markdown downloaded');
  };

  const handleDownloadNative = () => {
    if (active.type === 'syllabus') {
      const ics = buildSyllabusIcs(active.payload as SyllabusDeadlinesPayload);
      triggerDownload(ics, `${slug}_deadlines.ics`, 'text/calendar;charset=utf-8');
      flashNotice('.ics calendar downloaded');
      return;
    }
    if (active.type === 'visual_explainer') {
      const p = active.payload as { htmlDocument?: string };
      triggerDownload(p.htmlDocument || '', `${slug}.html`, 'text/html;charset=utf-8');
      flashNotice('HTML visual downloaded');
      return;
    }
    if (active.type === 'audio') {
      const p = active.payload as { audioDataUrl?: string };
      if (p.audioDataUrl) {
        const a = document.createElement('a');
        a.href = p.audioDataUrl;
        a.download = `${slug}.wav`;
        a.click();
        flashNotice('WAV audio downloaded');
      }
    }
  };

  const renderBody = () => {
    if (active.type === 'summary') {
      const p = active.payload as {
        headline: string;
        bullets: Array<{ point: string; detail?: string; citation?: SourceCitation }>;
        keyTerms?: Array<{ term: string; simpleMeaning: string }>;
        oneLineTakeaway: string;
      };
      return (
        <div className="space-y-5">
          <div className="rounded-xl border pears-border pears-surface p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
              One-Line Takeaway
            </p>
            <p className="mt-1 text-sm font-medium pears-text">{p.oneLineTakeaway}</p>
          </div>

          <ul className="space-y-3">
            {p.bullets?.map((b, i) => (
              <li key={i} className="rounded-xl border pears-border pears-card p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold pears-text">{b.point}</p>
                  <CitationPill citation={b.citation} onJump={onJumpToCitation} />
                </div>
                {b.detail && (
                  <p className="mt-1 text-xs leading-relaxed pears-text-body">{b.detail}</p>
                )}
              </li>
            ))}
          </ul>

          {p.keyTerms && p.keyTerms.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold pears-text-muted">Key Terms in Plain English</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {p.keyTerms.map((t, idx) => (
                  <div key={idx} className="rounded-lg border pears-border pears-surface p-3 text-xs">
                    <span className="font-semibold pears-text">{t.term}:</span>{' '}
                    <span className="pears-text-body">{t.simpleMeaning}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (active.type === 'table') {
      const p = active.payload as {
        caption: string;
        columns: string[];
        rows: string[][];
        rowCitations?: Array<SourceCitation | null>;
        takeaway?: string;
      };
      const hasCitations = Boolean(p.rowCitations?.some(Boolean));
      const indexedRows = p.rows.map((row, idx) => ({
        row,
        citation: p.rowCitations?.[idx] ?? null,
      }));
      const filteredRows = tableFilter.trim()
        ? indexedRows.filter(({ row }) =>
            row.some((cell) => cell.toLowerCase().includes(tableFilter.toLowerCase()))
          )
        : indexedRows;

      return (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p className="text-xs font-medium pears-text-muted">{p.caption}</p>
            <input
              type="text"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder="Filter rows..."
              className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border pears-border pears-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b pears-border pears-surface text-[11px] font-semibold pears-text-muted">
                <tr>
                  {p.columns.map((col, idx) => (
                    <th key={idx} className="px-4 py-2.5">
                      {col}
                    </th>
                  ))}
                  {hasCitations && <th className="px-3 py-2.5">Source</th>}
                </tr>
              </thead>
              <tbody className="divide-y pears-border pears-text-body">
                {filteredRows.map(({ row, citation }, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-4 py-3 ${cIdx === 0 ? 'font-medium pears-text' : ''}`}
                      >
                        {cell}
                      </td>
                    ))}
                    {hasCitations && (
                      <td className="px-3 py-3">
                        <CitationPill citation={citation} onJump={onJumpToCitation} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {p.takeaway && (
            <p className="rounded-lg border pears-border pears-surface p-3 text-xs pears-text-body">
              <strong>Takeaway:</strong> {p.takeaway}
            </p>
          )}
        </div>
      );
    }

    if (active.type === 'diagram_mermaid') {
      const p = active.payload as DiagramPayload;
      if (Array.isArray(p.nodes) && p.nodes.length > 0) {
        return <EditorialDiagramViewer payload={p} />;
      }
      return (
        <div className="space-y-3">
          <p className="text-xs font-medium pears-text-muted">{p.caption}</p>
          <MermaidView code={p.mermaidCode} alt={p.plainLanguageAlt} />
        </div>
      );
    }

    if (active.type === 'interactive_3d') {
      const p = active.payload as Interactive3DScenePayload;
      return <Interactive3DViewer payload={p} />;
    }

    if (active.type === 'visual_explainer') {
      const p = active.payload as { title: string; subtitle?: string; htmlDocument: string };
      return (
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold pears-text">{p.title}</p>
            {p.subtitle && <p className="text-xs pears-text-muted">{p.subtitle}</p>}
          </div>
          <iframe
            title={p.title}
            sandbox="allow-scripts"
            srcDoc={p.htmlDocument}
            className="h-[520px] w-full rounded-xl border pears-border bg-white"
          />
        </div>
      );
    }

    if (active.type === 'steps') {
      const p = active.payload as {
        goal: string;
        analogy?: string;
        steps: Array<{
          number: number;
          title: string;
          explanation: string;
          whyItMatters?: string;
          citation?: SourceCitation;
        }>;
      };
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium pears-text-muted">{p.goal}</p>
            <button
              type="button"
              onClick={() => setFocusStepIndex((prev) => (prev === null ? 0 : null))}
              className="rounded-md border pears-border pears-surface px-2.5 py-1 text-[11px] font-medium pears-text-body"
            >
              {focusStepIndex === null ? 'One step at a time' : 'Show all steps'}
            </button>
          </div>

          {p.analogy && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-blue-950">
              <strong>Everyday Analogy:</strong> {p.analogy}
            </div>
          )}

          <div className="space-y-3">
            {p.steps.map((step, idx) => {
              if (focusStepIndex !== null && focusStepIndex !== idx) return null;
              return (
                <div key={step.number} className="rounded-xl border pears-border pears-card p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-gray-900 text-xs font-semibold text-white">
                      {step.number}
                    </span>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold pears-text">{step.title}</h4>
                        <CitationPill citation={step.citation} onJump={onJumpToCitation} />
                      </div>
                      <p className="text-xs leading-relaxed pears-text-body">{step.explanation}</p>
                      {step.whyItMatters && (
                        <p className="pt-1 text-[11px] pears-text-muted">
                          <strong>Why this matters:</strong> {step.whyItMatters}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {focusStepIndex !== null && (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={focusStepIndex === 0}
                onClick={() => setFocusStepIndex((i) => Math.max(0, (i ?? 0) - 1))}
                className="rounded-lg border pears-border px-3 py-1.5 text-xs disabled:opacity-40"
              >
                ← Previous step
              </button>
              <span className="text-xs pears-text-muted">
                Step {focusStepIndex + 1} of {p.steps.length}
              </span>
              <button
                type="button"
                disabled={focusStepIndex >= p.steps.length - 1}
                onClick={() =>
                  setFocusStepIndex((i) => Math.min(p.steps.length - 1, (i ?? 0) + 1))
                }
                className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs text-white disabled:opacity-40"
              >
                Next step →
              </button>
            </div>
          )}
        </div>
      );
    }

    if (active.type === 'tasks') {
      const p = active.payload as {
        assignmentTitle: string;
        totalEstimatedMinutes: number;
        firstFiveMinStarter: string;
        tasks: Array<{
          id: string;
          title: string;
          action: string;
          estimatedMinutes: number;
          difficulty: 'easy' | 'medium' | 'focus';
          done: boolean;
        }>;
      };
      const doneCount = p.tasks.filter((t) => t.done).length;

      const toggleTask = (taskId: string) => {
        const next = {
          ...p,
          tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
        };
        onUpdateArtifactPayload?.(active.id, next);
      };

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950">
            <div className="flex items-center justify-between">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Flag className="h-3.5 w-3.5 text-emerald-600" />
                Start Here (Just 5 Minutes)
              </p>
              <button
                type="button"
                onClick={() => {
                  setTimerSeconds(5 * 60);
                  setTimerRunning(true);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800"
              >
                <Clock className="h-3 w-3" />
                {timerRunning && timerSeconds > 0
                  ? `${Math.floor(timerSeconds / 60)}:${(timerSeconds % 60).toString().padStart(2, '0')}`
                  : 'Calm 5m Timer'}
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed">{p.firstFiveMinStarter}</p>
          </div>

          <div className="flex items-center justify-between text-xs pears-text-muted">
            <span>
              Progress: <strong>{doneCount}</strong> / {p.tasks.length} micro-tasks done
            </span>
            <span>~{p.totalEstimatedMinutes} min total</span>
          </div>

          <div className="space-y-2.5">
            {p.tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => toggleTask(task.id)}
                className={`flex w-full items-start gap-3 rounded-xl border pears-border p-3.5 text-left transition-colors ${
                  task.done ? 'pears-surface opacity-65' : 'pears-card hover:border-gray-300'
                }`}
              >
                {task.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 pears-text-muted" />
                )}
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-medium ${
                        task.done ? 'line-through pears-text-muted' : 'pears-text'
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="rounded-md pears-surface px-2 py-0.5 text-[10px] font-medium pears-text-muted">
                      {task.estimatedMinutes}m
                    </span>
                  </div>
                  <p className="mt-1 text-xs pears-text-body">{task.action}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (active.type === 'syllabus') {
      const p = active.payload as SyllabusDeadlinesPayload;
      const toggleDeadline = (id: string) => {
        onUpdateArtifactPayload?.(active.id, {
          ...p,
          deadlines: p.deadlines.map((d) => (d.id === id ? { ...d, done: !d.done } : d)),
        });
      };

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border pears-border pears-surface p-4">
            <div>
              <span className="rounded-md bg-gray-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                {p.courseCode}
              </span>
              <p className="mt-1 text-sm font-semibold pears-text">{p.courseTitle}</p>
            </div>
            <button
              type="button"
              onClick={handleDownloadNative}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800"
            >
              <Calendar className="h-3.5 w-3.5" />
              Export All (.ics)
            </button>
          </div>

          <div className="space-y-3">
            {p.deadlines.map((d) => (
              <div
                key={d.id}
                className={`rounded-xl border pears-border p-4 transition-colors ${
                  d.done ? 'pears-surface opacity-65' : 'pears-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleDeadline(d.id)}
                    className="flex items-start gap-2.5 text-left"
                  >
                    {d.done ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 pears-text-muted" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold pears-text">
                          {d.dueDateIso}
                        </span>
                        <span className="rounded-md pears-surface px-2 py-0.5 text-[10px] capitalize pears-text-muted">
                          {d.type}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 text-sm font-semibold ${
                          d.done ? 'line-through pears-text-muted' : 'pears-text'
                        }`}
                      >
                        {d.title}
                      </p>
                    </div>
                  </button>

                  <a
                    href={buildGoogleCalendarUrl(p.courseCode, d)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-shrink-0 items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1 text-[11px] font-medium pears-text-body hover:border-gray-900"
                  >
                    + Google Cal <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {d.weeklyMicroSteps?.length > 0 && (
                  <ul className="mt-2.5 space-y-1 border-t pears-border pt-2.5 pl-6 text-xs pears-text-body">
                    {d.weeklyMicroSteps.map((step, idx) => (
                      <li key={idx}>• {step}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (active.type === 'quick_check') {
      return (
        <QuickCheckView
          payload={active.payload as QuickCheckPayload}
          onJumpToCitation={onJumpToCitation}
        />
      );
    }

    if (active.type === 'socratic_tutor') {
      return (
        <SocraticTutorViewer
          payload={active.payload as SocraticTutorPayload}
          resourceContent={resourceContent}
          readingLevel={active.readingLevel || 'everyday'}
          onUpdatePayload={(next) => onUpdateArtifactPayload?.(active.id, next)}
          onJumpToCitation={onJumpToCitation}
        />
      );
    }

    if (active.type === 'code') {
      const p = active.payload as {
        language: string;
        summary: string;
        code: string;
        annotations: Array<{ lines: string; explanation: string }>;
      };
      return (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed pears-text-body">{p.summary}</p>
          <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-900 text-gray-100">
            <div className="flex items-center justify-between border-b border-gray-800 px-4 py-2 text-[11px] text-gray-400">
              <span className="font-mono">{p.language}</span>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
              <code>{p.code}</code>
            </pre>
          </div>
          {p.annotations?.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold pears-text-muted">Line-by-Line Guide</p>
              {p.annotations.map((ann, idx) => (
                <div key={idx} className="rounded-lg border pears-border pears-surface p-3 text-xs">
                  <span className="mr-2 font-mono font-semibold pears-text">Lines {ann.lines}:</span>
                  <span className="pears-text-body">{ann.explanation}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (active.type === 'equation') {
      return (
        <EquationView
          payload={
            active.payload as {
              title: string;
              latex: string;
              plainEnglish: string;
              symbols: Array<{ symbol: string; meaning: string; exampleValue?: string }>;
              workedExample?: string;
            }
          }
        />
      );
    }

    if (active.type === 'audio') {
      const p = active.payload as {
        title: string;
        mode: 'single_speaker' | 'two_speaker_dialogue';
        voiceName: string;
        secondaryVoiceName?: string;
        scriptTurns: Array<{ speaker?: string; text: string }>;
        audioDataUrl?: string;
      };
      const fullSpoken = p.scriptTurns.map((t) => t.text).join(' ');

      return (
        <div className="space-y-4">
          <div className="space-y-3 rounded-xl border pears-border pears-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold pears-text">
                <Volume2 className="h-4 w-4" />
                {p.mode === 'two_speaker_dialogue'
                  ? `2-Speaker Dialogue (${p.voiceName} & ${p.secondaryVoiceName || 'Puck'})`
                  : `Audio Walkthrough (${p.voiceName})`}
              </div>

              <div className="flex items-center gap-1.5">
                {[0.75, 1, 1.25, 1.5].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setAudioRate(rate)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      audioRate === rate
                        ? 'bg-gray-900 text-white'
                        : 'border pears-border pears-card pears-text-muted'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>

            {p.audioDataUrl ? (
              <audio ref={audioRef} controls src={p.audioDataUrl} className="h-10 w-full" />
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (speakingFallback) {
                      stopBrowserSpeech();
                      setSpeakingFallback(false);
                    } else {
                      speakWithBrowserFallback(fullSpoken, audioRate);
                      setSpeakingFallback(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white"
                >
                  {speakingFallback ? (
                    <>
                      <Square className="h-3 w-3 fill-current" /> Stop Audio
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" /> Play Speech
                    </>
                  )}
                </button>
              </div>
            )}

            {onRegenerateAudioVoice && (
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] pears-text-muted">Voice:</span>
                <select
                  value={p.voiceName}
                  onChange={(e) => onRegenerateAudioVoice(e.target.value)}
                  className="rounded-md border pears-border pears-card px-2 py-1 text-[11px] pears-text"
                >
                  {PEARS_TTS_VOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold pears-text-muted">Read-Along Script</p>
            {p.scriptTurns.map((turn, idx) => (
              <div
                key={idx}
                className="rounded-xl border pears-border pears-card p-3.5 text-xs leading-relaxed pears-text-body"
              >
                {turn.speaker && (
                  <p className="mb-1 text-[11px] font-semibold pears-text">{turn.speaker}</p>
                )}
                <p>{turn.text.replace(/<[^>]+>/g, ' ')}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <aside className="flex h-full flex-col border-l pears-border pears-bg">
      {/* Canvas Header + Artifact Tab Strip + Universal Export Dropdown */}
      <div className="flex items-center justify-between gap-2 border-b pears-border pears-surface px-4 py-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {artifacts.map((art) => {
            const isCurrent = art.id === active.id;
            return (
              <button
                key={art.id}
                type="button"
                onClick={() => onSelectArtifact(art.id)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  isCurrent
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'border pears-border pears-card pears-text-muted hover:opacity-90'
                }`}
              >
                {art.type.replace('_', ' ')}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {exportNotice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
              <Check className="h-3 w-3" /> {exportNotice}
            </span>
          )}

          {active.agentName && (
            <span className="hidden items-center rounded-full border pears-border pears-surface px-2 py-0.5 font-mono text-[10px] font-medium pears-text-muted xl:inline-flex">
              {active.agentName}
            </span>
          )}

          <span className="hidden items-center gap-1 rounded-full border pears-border pears-card px-2 py-0.5 text-[10px] font-medium pears-text-muted lg:inline-flex">
            {active.inferenceSource === 'on_device' ? (
              <>
                <Cpu className="h-2.5 w-2.5 text-emerald-600" /> On-Device
              </>
            ) : (
              <>
                <Cloud className="h-2.5 w-2.5 text-blue-600" /> Gemini 3.8
              </>
            )}
          </span>

          {/* Universal Export Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1 text-xs font-medium pears-text-body hover:border-gray-400"
            >
              <Download className="h-3 w-3" />
              <span>Export</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 top-9 z-40 w-52 rounded-xl border pears-border pears-card p-1.5 text-xs shadow-lg">
                <button
                  type="button"
                  onClick={() => void handleExportNotionMarkdown()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left pears-text-body hover:pears-surface"
                >
                  <Copy className="h-3.5 w-3.5 pears-text-muted" />
                  Copy for Notion / MD
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportGoogleDocs()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left pears-text-body hover:pears-surface"
                >
                  <FileText className="h-3.5 w-3.5 pears-text-muted" />
                  Copy for Google Docs
                </button>
                <button
                  type="button"
                  onClick={handleExportAnkiCsv}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left pears-text-body hover:pears-surface"
                >
                  <Layers className="h-3.5 w-3.5 pears-text-muted" />
                  Export Anki Deck (.csv)
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left pears-text-body hover:pears-surface"
                >
                  <Download className="h-3.5 w-3.5 pears-text-muted" />
                  Download Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    printCleanPdf(active);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left pears-text-body hover:pears-surface"
                >
                  <Printer className="h-3.5 w-3.5 pears-text-muted" />
                  Clean Print / PDF
                </button>
                {(active.type === 'syllabus' ||
                  active.type === 'audio' ||
                  active.type === 'visual_explainer') && (
                  <button
                    type="button"
                    onClick={handleDownloadNative}
                    className="mt-1 flex w-full items-center gap-2 border-t pears-border px-2.5 py-2 pt-2 text-left font-medium pears-text hover:pears-surface"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {active.type === 'syllabus'
                      ? 'Download .ics Calendar'
                      : active.type === 'audio'
                        ? 'Download .wav Audio'
                        : 'Download .html Visual'}
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleExpandFull}
            title={expandedFull ? 'Split view' : 'Expand full canvas'}
            className="rounded-md p-1.5 pears-text-muted hover:opacity-80"
          >
            {expandedFull ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Collapse output panel"
            className="rounded-md p-1.5 pears-text-muted hover:opacity-80"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Scroll Area */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold tracking-tight pears-text">{active.title}</h2>
        </div>
        {renderBody()}
      </div>
    </aside>
  );
}
