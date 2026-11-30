'use client';

import type {
  AssignmentAiPolicy,
  ProvenanceAiEvent,
  ProvenanceSnapshot,
  SubmissionProvenance,
} from '@pears/shared';

export interface GranularShareToggles {
  aiCompliance: boolean;
  activeTime: boolean;
  typingRatio: boolean;
  revisionTimeline: boolean;
}

export interface LiveProvenanceMetrics {
  startedAtIso: string;
  activeSeconds: number;
  sessionCount: number;
  editEventsCount: number;
  typedChars: number;
  deletedChars: number;
  pastedChars: number;
  pasteEventsCount: number;
  largePasteCount: number;
  aiGenerativeCalls: number;
  aiAccessibilityCalls: number;
  aiEvents: ProvenanceAiEvent[];
  snapshots: ProvenanceSnapshot[];
}

export function createInitialProvenanceMetrics(): LiveProvenanceMetrics {
  return {
    startedAtIso: new Date().toISOString(),
    activeSeconds: 0,
    sessionCount: 1,
    editEventsCount: 0,
    typedChars: 0,
    deletedChars: 0,
    pastedChars: 0,
    pasteEventsCount: 0,
    largePasteCount: 0,
    aiGenerativeCalls: 0,
    aiAccessibilityCalls: 0,
    aiEvents: [],
    snapshots: [],
  };
}

export function formatDurationCompact(seconds: number, isJa: boolean): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return isJa ? `${rem}秒` : `${rem}s`;
  return isJa ? `${mins}分${rem > 0 ? `${rem}秒` : ''}` : `${mins}m ${rem}s`;
}

export function computeTypedRatioPct(typedChars = 0, pastedChars = 0): number {
  const total = typedChars + pastedChars;
  if (total <= 0) return 100;
  return Math.round((typedChars / total) * 100);
}

/**
 * Deterministic SHA-256 verification digest computed client-side via Web Crypto API.
 * Binds the final submitted content + timestamp + process summary into a tamper-evident receipt.
 */
export async function computeIntegrityHash(payload: {
  assignmentId: string;
  content: string;
  aiPolicy: AssignmentAiPolicy;
  activeSeconds: number;
  typedChars: number;
  pastedChars: number;
  aiGenerativeCalls: number;
  snapshotCount: number;
}): Promise<string> {
  const canonical = JSON.stringify(payload);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(canonical);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `sha256:${hex.slice(0, 24)}`;
    }
  } catch {
    // Fallback below
  }
  // Lightweight deterministic FNV-1a fallback if Web Crypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export async function buildSubmissionProvenance(params: {
  assignmentId: string;
  content: string;
  aiPolicy: AssignmentAiPolicy;
  shareReceipt: boolean;
  sharedFields: GranularShareToggles;
  metrics: LiveProvenanceMetrics;
}): Promise<SubmissionProvenance | undefined> {
  if (!params.shareReceipt) return undefined;

  const finalSnapshots = [...params.metrics.snapshots];
  const trimmed = params.content.trim();
  const lastSnap = finalSnapshots[finalSnapshots.length - 1];
  if (trimmed && (!lastSnap || lastSnap.preview !== trimmed.slice(0, 2800))) {
    finalSnapshots.push({
      atIso: new Date().toISOString(),
      elapsedSec: params.metrics.activeSeconds,
      charCount: trimmed.length,
      preview: trimmed.slice(0, 2800),
    });
  }
  const cappedSnapshots = finalSnapshots.slice(-24);

  const integrityHash = await computeIntegrityHash({
    assignmentId: params.assignmentId,
    content: trimmed,
    aiPolicy: params.aiPolicy,
    activeSeconds: params.metrics.activeSeconds,
    typedChars: params.metrics.typedChars,
    pastedChars: params.metrics.pastedChars,
    aiGenerativeCalls: params.metrics.aiGenerativeCalls,
    snapshotCount: cappedSnapshots.length,
  });

  return {
    sharedByStudent: true,
    sharedFields: params.sharedFields,
    aiPolicyAtSubmission: params.aiPolicy,
    studioEnforcedNoAi: params.aiPolicy === 'no_ai',
    ...(params.sharedFields.activeTime
      ? {
          activeSeconds: params.metrics.activeSeconds,
          sessionCount: params.metrics.sessionCount,
          editEventsCount: params.metrics.editEventsCount,
        }
      : {}),
    ...(params.sharedFields.typingRatio
      ? {
          typedChars: params.metrics.typedChars,
          deletedChars: params.metrics.deletedChars,
          pastedChars: params.metrics.pastedChars,
          pasteEventsCount: params.metrics.pasteEventsCount,
          largePasteCount: params.metrics.largePasteCount,
        }
      : {}),
    ...(params.sharedFields.aiCompliance
      ? {
          aiGenerativeCalls: params.metrics.aiGenerativeCalls,
          aiAccessibilityCalls: params.metrics.aiAccessibilityCalls,
          aiEvents: params.metrics.aiEvents.slice(-30),
        }
      : {}),
    ...(params.sharedFields.revisionTimeline ? { snapshots: cappedSnapshots } : {}),
    integrityHash,
    capturedAt: new Date().toISOString(),
  };
}
