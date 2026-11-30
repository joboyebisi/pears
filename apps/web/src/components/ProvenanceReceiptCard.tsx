'use client';

import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Clock,
  Keyboard,
  History,
  Play,
  Pause,
  Lock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { SubmissionProvenance } from '@pears/shared';
import { computeTypedRatioPct, formatDurationCompact } from '@/lib/provenance/tracker';

interface ProvenanceReceiptCardProps {
  provenance: SubmissionProvenance;
  isJa: boolean;
}

export function ProvenanceReceiptCard({ provenance, isJa }: ProvenanceReceiptCardProps) {
  const [replayOpen, setReplayOpen] = useState(false);
  const [snapIdx, setSnapIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const snapshots = provenance.snapshots || [];
  const sf = provenance.sharedFields;
  const typedPct = computeTypedRatioPct(provenance.typedChars, provenance.pastedChars);
  const genCalls = provenance.aiGenerativeCalls ?? 0;
  const a11yCalls = provenance.aiAccessibilityCalls ?? 0;

  useEffect(() => {
    if (!playing || snapshots.length <= 1) return;
    const timer = setInterval(() => {
      setSnapIdx((prev) => {
        if (prev >= snapshots.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, [playing, snapshots.length]);

  const badgeConfig =
    provenance.studioEnforcedNoAi && genCalls === 0
      ? {
          tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
          label: isJa
            ? 'AI不使用を確認済（独立作成スタジオ）'
            : 'Verified Independent · 0 Generative AI',
          icon: Lock,
        }
      : genCalls === 0
        ? {
            tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
            label: isJa
              ? `生成AI未使用${a11yCalls > 0 ? `（配慮ツール ${a11yCalls}回）` : ''}`
              : `0 Generative AI${a11yCalls > 0 ? ` · ${a11yCalls} Accessibility Aids` : ''}`,
            icon: ShieldCheck,
          }
        : {
            tone: 'border-blue-200 bg-blue-50 text-blue-900',
            label: isJa
              ? `AI利用を開示済（生成支援 ${genCalls}回）`
              : `AI-Assisted · Disclosed (${genCalls} calls)`,
            icon: CheckCircle2,
          };

  const BadgeIcon = badgeConfig.icon;
  const activeSnap = snapshots[Math.min(snapIdx, Math.max(0, snapshots.length - 1))];

  return (
    <div className="rounded-xl border pears-border pears-card p-3.5 text-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badgeConfig.tone}`}
        >
          <BadgeIcon className="h-3.5 w-3.5" />
          {badgeConfig.label}
        </span>

        {provenance.integrityHash && (
          <span
            title={isJa ? '提出内容と作成履歴の検証ハッシュ' : 'Tamper-evident content + process hash'}
            className="font-mono text-[10px] pears-text-muted"
          >
            {provenance.integrityHash}
          </span>
        )}
      </div>

      {/* Granular Metrics Shared by Student */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {sf.activeTime && typeof provenance.activeSeconds === 'number' && (
          <div className="rounded-lg border pears-border pears-surface px-3 py-2">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
              <Clock className="h-3 w-3" />
              {isJa ? '作業時間' : 'Active Authoring'}
            </p>
            <p className="mt-0.5 font-mono text-xs font-semibold pears-text">
              {formatDurationCompact(provenance.activeSeconds, isJa)}
              {provenance.sessionCount ? ` · ${provenance.sessionCount}${isJa ? 'セッション' : ' sess.'}` : ''}
            </p>
          </div>
        )}

        {sf.typingRatio && typeof provenance.typedChars === 'number' && (
          <div className="rounded-lg border pears-border pears-surface px-3 py-2">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
              <Keyboard className="h-3 w-3" />
              {isJa ? '直接入力比率' : 'Typed vs. Pasted'}
            </p>
            <div className="mt-0.5 flex items-center justify-between font-mono text-xs font-semibold pears-text">
              <span>{typedPct}% {isJa ? '手入力' : 'typed'}</span>
              {(provenance.largePasteCount ?? 0) > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-700">
                  <AlertTriangle className="h-3 w-3" />
                  {provenance.largePasteCount} {isJa ? '大量貼付' : 'large paste'}
                </span>
              )}
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-gray-900"
                style={{ width: `${Math.max(4, Math.min(100, typedPct))}%` }}
              />
            </div>
          </div>
        )}

        {sf.aiCompliance && (
          <div className="rounded-lg border pears-border pears-surface px-3 py-2">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
              <ShieldCheck className="h-3 w-3" />
              {isJa ? 'AI利用ログ' : 'AI Policy Log'}
            </p>
            <p className="mt-0.5 text-xs font-semibold pears-text">
              {isJa
                ? `生成 ${genCalls} / 配慮 ${a11yCalls}`
                : `${genCalls} gen · ${a11yCalls} a11y`}
            </p>
            {provenance.aiEvents && provenance.aiEvents.length > 0 && (
              <p className="truncate text-[10px] pears-text-muted">
                {provenance.aiEvents.map((e) => e.action).join(', ')}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Expandable Draftback-style Revision Timeline Replay */}
      {sf.revisionTimeline && snapshots.length > 0 && (
        <div className="border-t pears-border pt-2.5">
          <button
            type="button"
            onClick={() => setReplayOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium pears-text hover:opacity-80"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 pears-text-muted" />
              {isJa
                ? `作成プロセスのリプレイを見る（${snapshots.length}件のスナップショット）`
                : `Inspect Revision Timeline Replay (${snapshots.length} checkpoints)`}
            </span>
            {replayOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {replayOpen && activeSnap && (
            <div className="mt-2.5 space-y-2.5 rounded-xl border pears-border pears-surface p-3">
              <div className="flex flex-wrap items-center gap-2">
                {snapshots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!playing && snapIdx >= snapshots.length - 1) setSnapIdx(0);
                      setPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {playing ? (isJa ? '一時停止' : 'Pause') : isJa ? '再生' : 'Replay'}
                  </button>
                )}

                <input
                  type="range"
                  min={0}
                  max={Math.max(0, snapshots.length - 1)}
                  value={Math.min(snapIdx, Math.max(0, snapshots.length - 1))}
                  onChange={(e) => {
                    setPlaying(false);
                    setSnapIdx(Number(e.target.value));
                  }}
                  aria-label={isJa ? '作成履歴の時点を選択' : 'Select revision checkpoint'}
                  className="flex-1 accent-gray-900"
                />

                <span className="font-mono text-[11px] pears-text-muted">
                  #{Math.min(snapIdx + 1, snapshots.length)}/{snapshots.length} ·{' '}
                  {formatDurationCompact(activeSnap.elapsedSec, isJa)} · {activeSnap.charCount}{' '}
                  {isJa ? '文字' : 'chars'}
                </span>
              </div>

              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border pears-border pears-bg p-3 font-mono text-[11px] leading-relaxed pears-text-body">
                {activeSnap.preview}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
