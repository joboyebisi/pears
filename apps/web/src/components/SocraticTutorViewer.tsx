'use client';

import { useState } from 'react';
import {
  HelpCircle,
  Eye,
  Send,
  RefreshCw,
  CheckCircle2,
  Compass,
  Loader2,
  SkipForward,
} from 'lucide-react';
import type {
  ReadingLevel,
  SocraticMasteryLevel,
  SocraticTutorPayload,
  SourceCitation,
} from '@pears/shared';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { runSocraticTutorStepAgent } from '@/lib/ai/agents/socratic-tutor-agent';

interface SocraticTutorViewerProps {
  payload: SocraticTutorPayload;
  resourceContent: string;
  readingLevel: ReadingLevel;
  onUpdatePayload?: (nextPayload: SocraticTutorPayload) => void;
  onJumpToCitation?: (c: SourceCitation) => void;
}

const MASTERY_META: Record<
  SocraticMasteryLevel,
  { en: string; ja: string; cls: string; barPct: number }
> = {
  new: {
    en: 'New',
    ja: 'これから',
    cls: 'border pears-border pears-surface pears-text-muted',
    barPct: 12,
  },
  exploring: {
    en: 'Exploring',
    ja: '理解中',
    cls: 'border border-blue-200 bg-blue-50 text-blue-800',
    barPct: 42,
  },
  getting_it: {
    en: 'Getting It',
    ja: 'あと少し',
    cls: 'border border-amber-200 bg-amber-50 text-amber-900',
    barPct: 74,
  },
  solid: {
    en: 'Solid',
    ja: '定着済',
    cls: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
    barPct: 100,
  },
};

/**
 * Interactive Subskill Map + Calm 1-Question Socratic Loop
 * Adapted from janestreet/agent_skills/socratic-tutor for neurodivergent & ESL STEM students:
 * - Zero punitive numeric scores (calm growth states: New -> Exploring -> Getting It -> Solid)
 * - Strictly 1 short question at a time
 * - Always-visible Gentle Hint + Worked Step escape hatch (zero RSD / shutdown)
 */
export function SocraticTutorViewer({
  payload,
  resourceContent,
  readingLevel,
  onUpdatePayload,
  onJumpToCitation,
}: SocraticTutorViewerProps) {
  const { locale, effectiveAiLanguage } = useAccessibility();
  const isJa = locale === 'ja';

  const [answerDraft, setAnswerDraft] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [showWorkedStep, setShowWorkedStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [latestFeedback, setLatestFeedback] = useState<string>(
    payload.history?.[payload.history.length - 1]?.coachFeedback || ''
  );

  const activeSub =
    payload.subskills.find((s) => s.id === payload.activeSubskillId) || payload.subskills[0];
  const solidCount = payload.subskills.filter((s) => s.mastery === 'solid').length;

  const submitStep = async (studentText: string, switchToSubskillId?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await runSocraticTutorStepAgent({
        payload,
        studentAnswer: studentText,
        targetSubskillId: switchToSubskillId,
        resourceContent,
        language: effectiveAiLanguage,
        readingLevel,
      });
      setLatestFeedback(res.coachFeedback);
      setAnswerDraft('');
      setShowHint(false);
      setShowWorkedStep(false);
      onUpdatePayload?.(res.nextPayload);
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerDraft.trim()) return;
    void submitStep(answerDraft.trim());
  };

  return (
    <div className="space-y-5">
      {/* Calm Header & Subskill Map Progress */}
      <div className="space-y-3 rounded-2xl border pears-border pears-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider pears-text-muted">
              <Compass className="h-3.5 w-3.5" />
              {isJa ? 'サブスキルマップ（タップして切替可能）' : 'Subskill Map (Click Any Subskill to Focus)'}
            </p>
            <p className="mt-0.5 text-xs pears-text-muted">
              {isJa
                ? '1問ずつ自分のペースで考えます。ヒントや途中解説はいつでも開けます。'
                : 'One calm question at a time — hints and worked steps are always available.'}
            </p>
          </div>
          <span className="rounded-full border pears-border pears-card px-3 py-1 font-mono text-xs font-semibold pears-text">
            {solidCount} / {payload.subskills.length} {isJa ? '定着' : 'Solid'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {payload.subskills.map((sub, idx) => {
            const meta = MASTERY_META[sub.mastery] || MASTERY_META.new;
            const isActive = sub.id === activeSub?.id;
            return (
              <button
                key={sub.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  if (sub.id !== payload.activeSubskillId) {
                    void submitStep(
                      isJa ? `「${sub.title}」に切り替えたいです` : `Switch focus to "${sub.title}"`,
                      sub.id
                    );
                  }
                }}
                className={`rounded-xl border p-3 text-left transition-all ${
                  isActive
                    ? 'border-gray-900 pears-card shadow-xs'
                    : 'pears-border pears-bg hover:border-gray-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold pears-text">
                    {idx + 1}. {sub.title}
                  </span>
                  <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
                    {isJa ? meta.ja : meta.en}
                  </span>
                </div>
                {sub.summary && (
                  <p className="mt-1 line-clamp-1 text-[11px] pears-text-muted">{sub.summary}</p>
                )}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-200/80">
                  <div
                    className={`h-full rounded-full transition-all ${
                      sub.mastery === 'solid' ? 'bg-emerald-600' : 'bg-gray-900'
                    }`}
                    style={{ width: `${meta.barPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Warm Coach Feedback from Previous Turn */}
      {latestFeedback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-700" />
          <div className="space-y-0.5">
            <p className="font-semibold text-emerald-900">
              {isJa ? 'チューターからのコメント' : 'Tutor Feedback'}
            </p>
            <p className="leading-relaxed">{latestFeedback}</p>
          </div>
        </div>
      )}

      {/* Active 1-Question Socratic Card */}
      <div className="rounded-2xl border-2 pears-border pears-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-gray-900 px-2 py-0.5 text-[10px] font-semibold text-white">
              {activeSub?.title}
            </span>
            {payload.currentQuestion.isSpacedReview && (
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-800">
                <RefreshCw className="h-3 w-3" />
                {isJa ? 'やさしい復習チェック' : 'Gentle Spaced Review'}
              </span>
            )}
          </div>

          {payload.currentQuestion.citation?.label && (
            <button
              type="button"
              onClick={() => onJumpToCitation?.(payload.currentQuestion.citation!)}
              className="rounded-md border pears-border pears-surface px-2 py-0.5 font-mono text-[10px] font-medium pears-text-body hover:border-gray-900"
            >
              {payload.currentQuestion.citation.seconds !== undefined ? '▶' : '§'}{' '}
              {payload.currentQuestion.citation.label}
            </button>
          )}
        </div>

        <p className="text-base font-semibold leading-relaxed pears-text">
          {payload.currentQuestion.prompt}
        </p>

        {/* Zero-Shame Support Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1 text-xs font-medium pears-text-body hover:border-gray-900"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {showHint
              ? isJa
                ? 'ヒントを隠す'
                : 'Hide Hint'
              : isJa
                ? 'やさしいヒント'
                : 'Gentle Hint'}
          </button>

          {payload.currentQuestion.workedStep && (
            <button
              type="button"
              onClick={() => setShowWorkedStep((v) => !v)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1 text-xs font-medium pears-text-body hover:border-gray-900"
            >
              <Eye className="h-3.5 w-3.5" />
              {showWorkedStep
                ? isJa
                  ? '途中解説を隠す'
                  : 'Hide Worked Step'
                : isJa
                  ? '考え方の例を見る'
                  : 'Show Worked Step'}
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void submitStep(isJa ? '(今はスキップして次へ)' : '(Skip for now)')}
            className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium pears-text-muted hover:pears-text disabled:opacity-40"
          >
            <SkipForward className="h-3.5 w-3.5" />
            {isJa ? '次へスキップ' : 'Skip for now'}
          </button>
        </div>

        {showHint && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950">
            <strong>{isJa ? 'ヒント：' : 'Gentle Hint: '}</strong>
            {payload.currentQuestion.gentleHint}
          </div>
        )}

        {showWorkedStep && payload.currentQuestion.workedStep && (
          <div className="rounded-xl border pears-border pears-surface p-3 text-xs leading-relaxed pears-text-body">
            <strong className="pears-text">{isJa ? '考え方のステップ：' : 'Worked Step: '}</strong>
            {payload.currentQuestion.workedStep}
          </div>
        )}

        {/* Calm 1-Line / Short Answer Input */}
        <form onSubmit={handleFormSubmit} className="space-y-2.5 pt-1">
          <textarea
            rows={2}
            value={answerDraft}
            onChange={(e) => setAnswerDraft(e.target.value)}
            disabled={busy}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && answerDraft.trim()) {
                e.preventDefault();
                void submitStep(answerDraft.trim());
              }
            }}
            placeholder={
              isJa
                ? '短い一言や途中の考え方でOK。英語でも日本語でも入力できます…'
                : 'Type a short guess or rough intuition — partial ideas are totally welcome…'
            }
            className="w-full rounded-xl border pears-border pears-bg p-3 text-sm leading-relaxed pears-text focus:border-gray-900 focus:outline-none disabled:opacity-50"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !answerDraft.trim()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-45"
            >
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {isJa ? '確認中…' : 'Checking…'}
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  {isJa ? '考えを確認する' : 'Check My Thinking'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Practice History (Collapsed-feel compact list) */}
      {payload.history.length > 0 && (
        <div className="space-y-2 border-t pears-border pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
            {isJa
              ? `これまでの練習ログ（${payload.history.length}問）`
              : `Session Practice Log (${payload.history.length} turns)`}
          </p>
          <div className="space-y-2">
            {[...payload.history].reverse().slice(0, 5).map((turn, idx) => (
              <div key={idx} className="rounded-xl border pears-border pears-surface p-3 text-xs space-y-1">
                <p className="font-medium pears-text">{turn.question}</p>
                <p className="pears-text-muted">
                  <strong>{isJa ? 'あなたの回答：' : 'You: '}</strong>
                  {turn.studentAnswer}
                </p>
                <p className="text-emerald-800">{turn.coachFeedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
