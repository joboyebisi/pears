'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  X,
  FileText,
  Code2,
  Sigma,
  Upload,
  Lock,
  ShieldCheck,
  Clock,
  Keyboard,
  History,
  CheckCircle2,
  Send,
  Languages,
  ListChecks,
  HelpCircle,
  BookmarkPlus,
} from 'lucide-react';
import type {
  AssignmentAiPolicy,
  AssignmentResponseMode,
  CourseAssignment,
  SubmissionProvenance,
} from '@pears/shared';
import { FontScaleQuickControl } from '@/components/FontScaleQuickControl';
import { SensoryBar } from '@/components/SensoryBar';
import { parsePdfFile } from '@/lib/ingest/pdf-client';
import { runAssignmentPolicyHelperAgent } from '@/lib/ai/course-agents';
import {
  buildSubmissionProvenance,
  computeTypedRatioPct,
  createInitialProvenanceMetrics,
  formatDurationCompact,
  type GranularShareToggles,
  type LiveProvenanceMetrics,
} from '@/lib/provenance/tracker';

interface AssignmentResponseStudioProps {
  courseId: string;
  courseTitle: string;
  teachingLanguage: 'en' | 'ja';
  assignment: CourseAssignment;
  isJa: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    assignmentId: string;
    format: AssignmentResponseMode;
    codeLanguage?: string;
    content: string;
    fileName?: string;
    provenance?: SubmissionProvenance;
  }) => Promise<void>;
}

const CODE_LANGUAGES = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C / C++' },
  { id: 'sql', label: 'SQL' },
  { id: 'matlab', label: 'MATLAB / R' },
];

const MATH_CHIPS = [
  { label: 'a/b', snippet: '\\frac{a}{b}' },
  { label: '∑', snippet: '\\sum_{i=1}^{n} x_i' },
  { label: '∫', snippet: '\\int_{a}^{b} f(x)\\,dx' },
  { label: '√', snippet: '\\sqrt{x}' },
  { label: 'xⁿ', snippet: 'x^{2}' },
  { label: 'α', snippet: '\\alpha' },
  { label: 'β', snippet: '\\beta' },
  { label: 'λ', snippet: '\\lambda' },
  { label: '⇒', snippet: '\\implies ' },
  { label: 'Matrix', snippet: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: '$$…$$', snippet: '\n$$\n\n$$\n' },
];

function renderMixedLatex(source: string): string {
  const escaped = source
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Render display $$...$$ first, then inline $...$
  const withDisplay = escaped.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    try {
      return `<div class="my-2 overflow-x-auto">${katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      })}</div>`;
    } catch {
      return `<code>${expr}</code>`;
    }
  });

  const withInline = withDisplay.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
      });
    } catch {
      return `<code>${expr}</code>`;
    }
  });

  return withInline.replace(/\n/g, '<br />');
}

export function AssignmentResponseStudio({
  courseId,
  courseTitle,
  teachingLanguage,
  assignment,
  isJa,
  onClose,
  onSubmit,
}: AssignmentResponseStudioProps) {
  const allowedModes: AssignmentResponseMode[] =
    assignment.allowedModes && assignment.allowedModes.length > 0
      ? assignment.allowedModes
      : ['writing', 'coding', 'maths'];

  const aiPolicy: AssignmentAiPolicy = assignment.aiPolicy || 'accessibility_only';
  const draftStorageKey = `pears_asg_studio_v1_${courseId}_${assignment.id}`;

  const [mode, setMode] = useState<AssignmentResponseMode>(allowedModes[0] || 'writing');
  const [codeLanguage, setCodeLanguage] = useState('python');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [metrics, setMetrics] = useState<LiveProvenanceMetrics>(() =>
    createInitialProvenanceMetrics()
  );

  // Student-controlled granular provenance opt-in toggles
  const [shareReceipt, setShareReceipt] = useState(assignment.provenanceRecommended !== false);
  const [sharedFields, setSharedFields] = useState<GranularShareToggles>({
    aiCompliance: true,
    activeTime: true,
    typingRatio: true,
    revisionTimeline: true,
  });

  // Policy-compliant helper panel (completely disabled when aiPolicy === 'no_ai')
  const [helperBusy, setHelperBusy] = useState(false);
  const [helperOutput, setHelperOutput] = useState('');
  const [helperError, setHelperError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [checkpointToast, setCheckpointToast] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const lastActivityRef = useRef<number>(Date.now());
  const lastSnapshotTimeRef = useRef<number>(Date.now());
  const lastSnapshotLenRef = useRef<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Restore saved local draft & increment session count so multi-day authentic work is captured
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          mode?: AssignmentResponseMode;
          codeLanguage?: string;
          content?: string;
          fileName?: string;
          metrics?: LiveProvenanceMetrics;
        };
        if (parsed.mode && allowedModes.includes(parsed.mode)) setMode(parsed.mode);
        if (parsed.codeLanguage) setCodeLanguage(parsed.codeLanguage);
        if (typeof parsed.content === 'string') {
          setContent(parsed.content);
          lastSnapshotLenRef.current = parsed.content.length;
        }
        if (parsed.fileName) setFileName(parsed.fileName);
        if (parsed.metrics) {
          setMetrics({
            ...parsed.metrics,
            sessionCount: (parsed.metrics.sessionCount || 1) + 1,
          });
        }
      }
    } catch {
      // Ignore draft restore errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftStorageKey]);

  // Persist draft + provenance locally every change (calm autosave)
  useEffect(() => {
    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({ mode, codeLanguage, content, fileName, metrics })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [draftStorageKey, mode, codeLanguage, content, fileName, metrics]);

  // Active authoring clock: ticks ONLY if the student interacted within the past 45 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current <= 45000) {
        setMetrics((prev) => ({
          ...prev,
          activeSeconds: prev.activeSeconds + 1,
        }));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const recordSnapshot = (currentText: string, force = false) => {
    const trimmed = currentText.trim();
    if (!trimmed) return;
    const now = Date.now();
    const elapsedSinceLast = now - lastSnapshotTimeRef.current;
    const charDelta = Math.abs(trimmed.length - lastSnapshotLenRef.current);

    if (!force && elapsedSinceLast < 45000 && charDelta < 90) return;

    lastSnapshotTimeRef.current = now;
    lastSnapshotLenRef.current = trimmed.length;
    setMetrics((prev) => ({
      ...prev,
      snapshots: [
        ...prev.snapshots.slice(-23),
        {
          atIso: new Date(now).toISOString(),
          elapsedSec: prev.activeSeconds,
          charCount: trimmed.length,
          preview: trimmed.slice(0, 2800),
        },
      ],
    }));

    if (force) {
      setCheckpointToast(true);
      setTimeout(() => setCheckpointToast(false), 1800);
    }
  };

  const handleTextChange = (nextText: string) => {
    lastActivityRef.current = Date.now();
    const diff = nextText.length - content.length;
    setContent(nextText);
    setMetrics((prev) => ({
      ...prev,
      editEventsCount: prev.editEventsCount + 1,
      typedChars: diff > 0 ? prev.typedChars + diff : prev.typedChars,
      deletedChars: diff < 0 ? prev.deletedChars + Math.abs(diff) : prev.deletedChars,
    }));
    recordSnapshot(nextText, false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text') || '';
    if (!pasted) return;
    lastActivityRef.current = Date.now();
    const len = pasted.length;
    setMetrics((prev) => ({
      ...prev,
      // Subtract pasted length from typedChars since onChange will add diff
      typedChars: Math.max(0, prev.typedChars - len),
      pastedChars: prev.pastedChars + len,
      pasteEventsCount: prev.pasteEventsCount + 1,
      largePasteCount: len >= 120 ? prev.largePasteCount + 1 : prev.largePasteCount,
    }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    lastActivityRef.current = Date.now();
    if (mode === 'coding' && e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${content.slice(0, start)}  ${content.slice(end)}`;
      handleTextChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const insertMathSnippet = (snippet: string) => {
    const el = textareaRef.current;
    lastActivityRef.current = Date.now();
    if (!el) {
      handleTextChange(`${content}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${snippet}${content.slice(end)}`;
    handleTextChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + snippet.length;
    });
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parsePdfFile(file);
      setFileName(file.name);
      setMode('pdf_notes');
      setContent(parsed.extractedText);
      recordSnapshot(parsed.extractedText, true);
    } finally {
      e.target.value = '';
    }
  };

  const handleRunPolicyHelper = async (
    helperMode: 'simplify_prompt' | 'translate_prompt' | 'socratic_hint'
  ) => {
    setHelperBusy(true);
    setHelperError('');
    try {
      const res = await runAssignmentPolicyHelperAgent({
        role: 'student',
        aiPolicy,
        mode: helperMode,
        assignmentTitle: assignment.title,
        instructions: assignment.instructions,
        studentDraft: helperMode === 'socratic_hint' ? content : undefined,
        targetLanguage: isJa ? 'ja' : teachingLanguage,
      });
      setHelperOutput(res.text);
      const label =
        helperMode === 'simplify_prompt'
          ? 'Prompt simplified (accessibility)'
          : helperMode === 'translate_prompt'
            ? 'Prompt translated (accessibility)'
            : 'Socratic feedback check (disclosed)';

      setMetrics((prev) => ({
        ...prev,
        aiAccessibilityCalls:
          res.category === 'accessibility'
            ? prev.aiAccessibilityCalls + 1
            : prev.aiAccessibilityCalls,
        aiGenerativeCalls:
          res.category === 'generative' ? prev.aiGenerativeCalls + 1 : prev.aiGenerativeCalls,
        aiEvents: [
          ...prev.aiEvents.slice(-29),
          { atIso: new Date().toISOString(), action: label, category: res.category },
        ],
      }));
    } catch (err) {
      setHelperError(err instanceof Error ? err.message : 'Not permitted by assignment AI policy.');
    } finally {
      setHelperBusy(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const provenance = await buildSubmissionProvenance({
        assignmentId: assignment.id,
        content,
        aiPolicy,
        shareReceipt,
        sharedFields,
        metrics,
      });
      await onSubmit({
        assignmentId: assignment.id,
        format: mode,
        codeLanguage: mode === 'coding' ? codeLanguage : undefined,
        content,
        fileName: fileName || undefined,
        provenance,
      });
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const mathPreviewHtml = useMemo(
    () => (mode === 'maths' ? renderMixedLatex(content) : ''),
    [mode, content]
  );

  const wordCount = useMemo(
    () => content.trim().split(/\s+/).filter(Boolean).length,
    [content]
  );
  const lineCount = useMemo(() => Math.max(1, content.split('\n').length), [content]);
  const typedPct = computeTypedRatioPct(metrics.typedChars, metrics.pastedChars);

  const policyBadge =
    aiPolicy === 'no_ai'
      ? {
          tone: 'border-emerald-300 bg-emerald-50 text-emerald-900',
          title: isJa
            ? 'レベル1：独立作成（生成AIロック中・感覚配慮は有効）'
            : 'Level 1 · Independent Work (No Generative AI · Sensory Aids Active)',
          desc: isJa
            ? 'この課題では生成AI機能は無効化されています。文字サイズ・配色・リーディングルーラー等の学習配慮は自由に使えます。'
            : 'Generative AI is locked off inside this studio. Font scaling, Warm Paper, Reading Ruler, and UD fonts stay fully available.',
        }
      : aiPolicy === 'accessibility_only'
        ? {
            tone: 'border-amber-300 bg-amber-50 text-amber-950',
            title: isJa
              ? 'レベル2：課題文の配慮支援のみ可（解答生成なし）'
              : 'Level 2 · Accessibility & Scaffolding Only (No Answer Generation)',
            desc: isJa
              ? '課題文のやさしい日本語化・翻訳のみ許可されています。解答本文の生成はロックされます。'
              : 'Only non-generative prompt simplification & translation are enabled and logged. Answer drafting stays locked.',
          }
        : {
            tone: 'border-blue-300 bg-blue-50 text-blue-950',
            title: isJa
              ? 'レベル3：AI支援可（利用履歴を自動開示）'
              : 'Level 3 · AI-Assisted with Transparent Disclosure',
            desc: isJa
              ? 'ヒント確認などのAI支援が利用可能で、使用ログが作成履歴レシートに透明性をもって記録されます。'
              : 'Socratic hints & prompt aids are enabled and transparently logged in your provenance receipt.',
          };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={assignment.title}
      className="fixed inset-0 z-50 flex flex-col pears-bg pears-text overflow-hidden"
    >
      {/* Calm Monochrome Top Studio Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b pears-border pears-bg px-4 py-2.5 sm:px-6">
        <div className="min-w-0">
          <p className="text-[11px] font-medium pears-text-muted truncate">{courseTitle}</p>
          <h2 className="truncate text-base font-semibold pears-text">{assignment.title}</h2>
        </div>

        <div className="flex items-center gap-2">
          <FontScaleQuickControl />
          <SensoryBar />
          <button
            type="button"
            onClick={onClose}
            aria-label={isJa ? 'スタジオを閉じる' : 'Close assignment studio'}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1 text-xs font-medium pears-text-body hover:border-gray-900"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">{isJa ? '下書き保存して閉じる' : 'Save & Close'}</span>
          </button>
        </div>
      </header>

      {/* Main Split Studio */}
      <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* LEFT RAIL: Prompt, AI Policy Guard, 5-Min Checklist & Allowed Helper */}
        <aside className="w-full space-y-4 border-b pears-border pears-surface p-4 sm:p-5 lg:w-[34%] lg:overflow-y-auto lg:border-b-0 lg:border-r">
          {/* Lecturer AI Policy Banner */}
          <div className={`rounded-xl border p-3.5 text-xs space-y-1 ${policyBadge.tone}`}>
            <p className="inline-flex items-center gap-1.5 font-semibold">
              {aiPolicy === 'no_ai' ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {policyBadge.title}
            </p>
            <p className="text-[11px] leading-relaxed opacity-90">{policyBadge.desc}</p>
            {assignment.aiPolicyNote && (
              <p className="border-t border-current/15 pt-1.5 text-[11px] font-medium">
                {isJa ? '教員メモ：' : 'Lecturer note: '}
                {assignment.aiPolicyNote}
              </p>
            )}
          </div>

          {/* Prompt Instructions */}
          <div className="rounded-xl border pears-border pears-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider pears-text-muted">
                {isJa ? '課題の指示' : 'Assignment Brief'}
              </h3>
              {assignment.dueDateIso && (
                <span className="font-mono text-[11px] pears-text-muted">
                  Due {assignment.dueDateIso}
                </span>
              )}
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed pears-text-body">
              {assignment.instructions}
            </p>
          </div>

          {/* Interactive 5-Minute Starter Checklist (Always Available — Zero Generative AI!) */}
          {(assignment.firstFiveMinStarter || assignment.starterSteps.length > 0) && (
            <div className="rounded-xl border pears-border pears-card p-4 space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold pears-text">
                <ListChecks className="h-4 w-4 text-emerald-700" />
                {isJa ? '最初の5分チェックリスト' : '5-Minute Starter Checklist'}
              </p>
              {assignment.firstFiveMinStarter && (
                <p className="text-xs leading-relaxed pears-text-body">
                  {assignment.firstFiveMinStarter}
                </p>
              )}
              <div className="space-y-1.5">
                {assignment.starterSteps.map((step, idx) => (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1 text-xs hover:pears-surface"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedSteps[idx])}
                      onChange={(e) =>
                        setCheckedSteps((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 accent-gray-900"
                    />
                    <span
                      className={
                        checkedSteps[idx] ? 'line-through pears-text-muted' : 'pears-text-body'
                      }
                    >
                      {step}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Policy-Gated Helper Controls (Hidden completely when aiPolicy === 'no_ai') */}
          {aiPolicy !== 'no_ai' && (
            <div className="rounded-xl border pears-border pears-card p-4 space-y-2.5">
              <p className="text-xs font-semibold pears-text">
                {aiPolicy === 'accessibility_only'
                  ? isJa
                    ? '許可された課題文サポート（解答生成なし）'
                    : 'Permitted Prompt Accessibility Aids'
                  : isJa
                    ? '許可されたAIサポート（利用履歴に記録）'
                    : 'Permitted AI Support (Logged in Receipt)'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={helperBusy}
                  onClick={() => void handleRunPolicyHelper('simplify_prompt')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  {isJa ? '課題文をやさしく要約' : 'Simplify Prompt Only'}
                </button>
                <button
                  type="button"
                  disabled={helperBusy}
                  onClick={() => void handleRunPolicyHelper('translate_prompt')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                >
                  <Languages className="h-3.5 w-3.5" />
                  {isJa ? '課題文を翻訳' : 'Translate Prompt'}
                </button>
                {aiPolicy === 'ai_assisted_disclosed' && (
                  <button
                    type="button"
                    disabled={helperBusy || !content.trim()}
                    onClick={() => void handleRunPolicyHelper('socratic_hint')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:border-blue-400 disabled:opacity-45"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    {isJa ? '考え方のヒントを確認' : 'Socratic Draft Hint'}
                  </button>
                )}
              </div>
              {helperError && <p className="text-xs text-rose-600">{helperError}</p>}
              {helperOutput && (
                <div className="rounded-lg border pears-border pears-surface p-3 text-xs leading-relaxed whitespace-pre-wrap pears-text-body">
                  {helperOutput}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* RIGHT CANVAS: Multi-Mode Authoring Studio + Granular Provenance Controls */}
        <section className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Mode Switcher + Live Process Indicators */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1 rounded-xl border pears-border pears-surface p-1">
              {allowedModes.includes('writing') && (
                <button
                  type="button"
                  onClick={() => setMode('writing')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                    mode === 'writing' ? 'bg-gray-900 text-white' : 'pears-text-body'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  {isJa ? '文章・レポート' : 'Writing'}
                </button>
              )}
              {allowedModes.includes('coding') && (
                <button
                  type="button"
                  onClick={() => setMode('coding')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                    mode === 'coding' ? 'bg-gray-900 text-white' : 'pears-text-body'
                  }`}
                >
                  <Code2 className="h-4 w-4" />
                  {isJa ? 'コーディング' : 'Coding'}
                </button>
              )}
              {allowedModes.includes('maths') && (
                <button
                  type="button"
                  onClick={() => setMode('maths')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                    mode === 'maths' ? 'bg-gray-900 text-white' : 'pears-text-body'
                  }`}
                >
                  <Sigma className="h-4 w-4" />
                  {isJa ? '数学 / 数式 (LaTeX)' : 'Maths / LaTeX'}
                </button>
              )}
              {allowedModes.includes('pdf_notes') && (
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium pears-text-body hover:pears-card">
                  <Upload className="h-4 w-4" />
                  {fileName || (isJa ? 'PDF添付' : 'PDF')}
                  <input type="file" accept=".pdf" onChange={handlePdfUpload} className="hidden" />
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs pears-text-muted">
              <span className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1 font-mono">
                <Clock className="h-3.5 w-3.5" />
                {formatDurationCompact(metrics.activeSeconds, isJa)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1 font-mono">
                <Keyboard className="h-3.5 w-3.5" />
                {typedPct}% {isJa ? '手入力' : 'typed'}
              </span>
              <button
                type="button"
                onClick={() => recordSnapshot(content, true)}
                disabled={!content.trim()}
                className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-40"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                {checkpointToast
                  ? isJa
                    ? '記録済'
                    : 'Saved'
                  : `${isJa ? '履歴記録' : 'Checkpoint'} (${metrics.snapshots.length})`}
              </button>
            </div>
          </div>

          {/* Mode-Specific Toolbar (Coding language or Maths symbol chips) */}
          {mode === 'coding' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border pears-border pears-surface px-3.5 py-2">
              <label className="flex items-center gap-2 text-xs font-medium pears-text-body">
                <span>{isJa ? 'プログラミング言語：' : 'Language:'}</span>
                <select
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value)}
                  className="rounded-lg border pears-border pears-bg px-2.5 py-1 text-xs font-medium pears-text"
                >
                  {CODE_LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="font-mono text-[11px] pears-text-muted">
                {lineCount} {isJa ? '行 · Tabキーで2スペース字下げ' : 'lines · Tab inserts 2 spaces'}
              </span>
            </div>
          )}

          {mode === 'maths' && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border pears-border pears-surface p-2.5">
              <span className="mr-1 text-xs font-medium pears-text-muted">
                {isJa ? '数式記号を挿入：' : 'Insert LaTeX:'}
              </span>
              {MATH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => insertMathSnippet(chip.snippet)}
                  className="min-h-[34px] rounded-lg border pears-border pears-card px-3 py-1 font-mono text-xs font-medium pears-text hover:border-gray-900"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          {/* Authoring Surface */}
          {mode === 'maths' ? (
            <div className="grid min-h-[320px] flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => handleTextChange(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                placeholder={
                  isJa
                    ? '解法ステップと数式を入力（例：固有方程式は $$\\det(A - \\lambda I) = 0$$ より…）'
                    : 'Write your derivation steps with inline $x^2$ or display $$\\int_0^1 x^2 dx = \\frac{1}{3}$$…'
                }
                className="min-h-[300px] w-full rounded-2xl border pears-border pears-card p-4 font-mono text-sm leading-relaxed pears-text focus:border-gray-900 focus:outline-none"
              />
              <div className="min-h-[300px] overflow-auto rounded-2xl border pears-border pears-surface p-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                  {isJa ? '数式ライブプレビュー (KaTeX)' : 'Live Maths Preview (KaTeX)'}
                </p>
                {content.trim() ? (
                  <div
                    className="text-base leading-relaxed pears-text"
                    dangerouslySetInnerHTML={{ __html: mathPreviewHtml }}
                  />
                ) : (
                  <p className="text-sm pears-text-muted">
                    {isJa
                      ? '左側に数式や導出ステップを入力すると、ここにリアルタイムで清書表示されます。'
                      : 'Your formatted equations and derivation steps render live here as you type.'}
                  </p>
                )}
              </div>
            </div>
          ) : mode === 'coding' ? (
            <div className="flex min-h-[320px] flex-1 overflow-hidden rounded-2xl border pears-border pears-card">
              <div
                aria-hidden="true"
                className="select-none border-r pears-border pears-surface px-3 py-4 text-right font-mono text-xs leading-6 pears-text-muted"
              >
                {Array.from({ length: Math.max(12, lineCount) }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => handleTextChange(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                placeholder={`// ${isJa ? 'ここにコードを入力してください…' : 'Write your code solution here…'}`}
                className="min-h-[320px] flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-6 pears-text focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col space-y-1.5">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => handleTextChange(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                placeholder={
                  isJa
                    ? '静かな集中モードで回答を書き始めましょう。下書きは自動保存されます…'
                    : 'Start writing in your calm studio. Your draft and progress auto-save locally…'
                }
                className="min-h-[320px] w-full flex-1 rounded-2xl border pears-border pears-card p-5 text-base leading-relaxed pears-text focus:border-gray-900 focus:outline-none"
              />
              <p className="text-right font-mono text-xs pears-text-muted">
                {wordCount} {isJa ? '語' : 'words'} · {content.length} {isJa ? '文字' : 'chars'}
              </p>
            </div>
          )}

          {/* Granular Opt-In Provenance Data Sharing Panel */}
          <div className="rounded-2xl border pears-border pears-surface p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={shareReceipt}
                  onChange={(e) => setShareReceipt(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-gray-900"
                />
                <div>
                  <span className="text-sm font-semibold pears-text">
                    {isJa
                      ? '本人作成を証明する「作成プロセス履歴（Provenance）」を添付する'
                      : 'Attach Opt-In Authorship Provenance Receipt (Proves Your Authentic Work)'}
                  </span>
                  <p className="text-xs pears-text-muted">
                    {isJa
                      ? '誤検知の多いAIチェッカーではなく、あなたが段階的に作成した証跡を必要な項目だけ選んで教員に共有できます。'
                      : 'Instead of error-prone AI detectors, choose exactly which process signals to share with your lecturer.'}
                  </p>
                </div>
              </label>
            </div>

            {shareReceipt && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    key: 'aiCompliance' as const,
                    icon: ShieldCheck,
                    label: isJa ? 'AI利用ルール遵守ログ' : 'AI Policy Log',
                    preview: isJa
                      ? `生成AI ${metrics.aiGenerativeCalls}回`
                      : `${metrics.aiGenerativeCalls} gen AI calls`,
                  },
                  {
                    key: 'activeTime' as const,
                    icon: Clock,
                    label: isJa ? '作業時間・セッション数' : 'Active Time & Sessions',
                    preview: `${formatDurationCompact(metrics.activeSeconds, isJa)} · ${metrics.sessionCount}x`,
                  },
                  {
                    key: 'typingRatio' as const,
                    icon: Keyboard,
                    label: isJa ? '直接入力 vs 貼付比率' : 'Typed vs. Paste Summary',
                    preview: `${typedPct}% ${isJa ? '手入力' : 'typed'}`,
                  },
                  {
                    key: 'revisionTimeline' as const,
                    icon: History,
                    label: isJa ? '段階的リビジョン履歴' : 'Revision Timeline Replay',
                    preview: `${Math.max(1, metrics.snapshots.length)} ${isJa ? '時点' : 'checkpoints'}`,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <label
                      key={item.key}
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs transition-colors ${
                        sharedFields[item.key]
                          ? 'border-gray-900 pears-card'
                          : 'pears-border opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={sharedFields[item.key]}
                        onChange={(e) =>
                          setSharedFields((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 accent-gray-900"
                      />
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1 font-semibold pears-text">
                          <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </p>
                        <p className="font-mono text-[11px] pears-text-muted">{item.preview}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pears-border pt-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                {shareReceipt
                  ? isJa
                    ? '選択した項目のみ検証ハッシュ付きで送信されます'
                    : 'Only your selected provenance signals are attached with a SHA-256 receipt'
                  : isJa
                    ? '作成プロセス履歴は添付せず回答本文のみ提出します'
                    : 'Submitting response only (no provenance attached)'}
              </span>

              <button
                type="button"
                disabled={submitting || !content.trim()}
                onClick={() => void handleFinalSubmit()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? isJa
                    ? '提出中…'
                    : 'Submitting…'
                  : shareReceipt
                    ? isJa
                      ? '作成証明付きで提出'
                      : 'Submit with Provenance Receipt'
                    : isJa
                      ? '課題を提出'
                      : 'Submit Assignment'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
