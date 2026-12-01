'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ListChecks,
  Table2,
  GitBranch,
  LayoutGrid,
  Footprints,
  CheckSquare,
  Calendar,
  HelpCircle,
  Code2,
  Sigma,
  Volume2,
  Send,
  Cpu,
  Cloud,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Maximize2,
  Minimize2,
  BookMarked,
  Loader2,
  MessageSquare,
  FileText,
  PlayCircle,
  PenLine,
  Lock,
  Box,
} from 'lucide-react';
import type {
  OutputFormat,
  ReadingLevel,
  SourceCitation,
  WorkspaceArtifact,
  WorkspaceMessage,
} from '@pears/shared';
import { PearsLogo } from '@/components/PearsLogo';
import { SensoryBar } from '@/components/SensoryBar';
import { LanguageToggle } from '@/components/LanguageToggle';
import { AuthModal } from '@/components/AuthModal';
import { ArtifactCanvas } from '@/components/ArtifactCanvas';
import { SourceViewer, type SourceJumpTarget } from '@/components/SourceViewer';

const WorkspaceDocEditor = dynamic(
  () => import('@/components/WorkspaceDocEditor').then((m) => m.WorkspaceDocEditor),
  { ssr: false }
);
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { useAuth } from '@/lib/firebase/auth-context';
import {
  getLocalNote,
  getWorkspaceSession,
  promoteGuestSessionToSaved,
  saveLocalNote,
  saveWorkspaceSession,
  type StoredWorkspaceSession,
} from '@/lib/storage/local-vault';
import { estimateTokenCount, type LocalNote } from '@pears/shared';
import {
  runConversationalTurn,
  runFormatTool,
  type HarnessContext,
} from '@/lib/ai/agent-harness';

const CHIP_GROUPS: Array<{
  id: 'understand' | 'visualize' | 'stem_action';
  labelEn: string;
  labelJa: string;
  items: Array<{
    id: OutputFormat;
    icon: typeof ListChecks;
    hintEn: string;
    hintJa: string;
  }>;
}> = [
  {
    id: 'understand',
    labelEn: '1. Understand & Listen',
    labelJa: '1. 理解する・聴く',
    items: [
      { id: 'bullets', icon: ListChecks, hintEn: '3–5 key points', hintJa: '要点まとめ' },
      { id: 'steps', icon: Footprints, hintEn: 'One step at a time', hintJa: '順番に解説' },
      { id: 'table', icon: Table2, hintEn: 'Side-by-side matrix', hintJa: '比較・整理表' },
      { id: 'audio', icon: Volume2, hintEn: 'Calm voice walkthrough', hintJa: '音声ガイド' },
    ],
  },
  {
    id: 'visualize',
    labelEn: '2. Visualize & Explore in 3D',
    labelJa: '2. 図解・3Dで視覚的に理解',
    items: [
      { id: 'diagram', icon: GitBranch, hintEn: 'Interactive SVG map', hintJa: 'クリック図解' },
      { id: 'interactive_3d', icon: Box, hintEn: 'Rotatable 3D model', hintJa: '回転できる3D' },
      { id: 'visual_explainer', icon: LayoutGrid, hintEn: 'Visual cards & bars', hintJa: '視覚カード' },
    ],
  },
  {
    id: 'stem_action',
    labelEn: '3. STEM Tools & Action Plan',
    labelJa: '3. STEM演習・行動計画',
    items: [
      { id: 'equation', icon: Sigma, hintEn: 'Formula + symbols', hintJa: '数式と記号' },
      { id: 'code', icon: Code2, hintEn: 'Annotated lines', hintJa: '注釈コード' },
      { id: 'tasks', icon: CheckSquare, hintEn: '5-min starter plan', hintJa: '5分ステップ' },
      { id: 'socratic_tutor', icon: MessageSquare, hintEn: 'Subskill map + 1 Q', hintJa: '対話1問ずつ' },
      { id: 'quick_check', icon: HelpCircle, hintEn: 'No-stress recall', hintJa: '確認クイズ' },
      { id: 'syllabus', icon: Calendar, hintEn: 'Dates + .ics export', hintJa: '締切カレンダー' },
    ],
  },
];

type PanelLayoutMode = 'split' | 'input_wide' | 'input_full' | 'output_full';

export default function WorkspacePage() {
  const params = useParams<{ resourceId: string }>();
  const searchParams = useSearchParams();
  const resourceId = decodeURIComponent(params?.resourceId || '');
  const { prefs, locale, effectiveAiLanguage, copy } = useAccessibility();
  const { user } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<SourceJumpTarget | null>(null);
  const autoRanRef = useRef(false);

  const [session, setSession] = useState<StoredWorkspaceSession | null>(null);
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('everyday');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');

  // Two independently collapsible & expandable panels (+ non-disruptive Open-Source Docs studio)
  const [leftTab, setLeftTab] = useState<'chat' | 'source'>('chat');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [rightMode, setRightMode] = useState<'artifacts' | 'doc'>('artifacts');
  const [independentDocLocked, setIndependentDocLocked] = useState(false);
  const [layoutMode, setLayoutMode] = useState<PanelLayoutMode>('split');
  const [savedNotice, setSavedNotice] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function hydrate() {
      let existing = await getWorkspaceSession(resourceId);
      if (!existing) {
        const note = await getLocalNote(resourceId);
        if (note) {
          existing = {
            id: note.id,
            noteId: note.id,
            title: note.title,
            sourceType: note.sourceType,
            sourceUrl: note.sourceUrl,
            content: note.transcriptText,
            messages: [],
            artifacts: [],
            updatedAt: new Date().toISOString(),
          };
          await saveWorkspaceSession(existing);
        }
      }

      if (existing) {
        setSession(existing);
        const wantDoc = searchParams.get('panel') === 'doc';
        const wantLockNoAi = searchParams.get('lockNoAi') === '1';
        if (wantDoc) {
          setRightMode('doc');
          setRightOpen(true);
          if (wantLockNoAi) setIndependentDocLocked(true);
          if (!existing.content.trim()) {
            setLayoutMode('output_full');
          } else {
            setLayoutMode('split');
          }
        } else if (existing.artifacts.length > 0) {
          setRightMode('artifacts');
          setRightOpen(true);
          setLayoutMode('split');
        }
      }
    }
    if (resourceId) void hydrate();
  }, [resourceId, searchParams]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: prefs.reducedMotion ? 'auto' : 'smooth' });
  }, [session?.messages, streamingText, prefs.reducedMotion]);

  // Auto-trigger requested format when deep-linking from Syllabus upload or Android handoff
  useEffect(() => {
    const autoFmt = searchParams.get('autoFormat') as OutputFormat | null;
    if (
      autoFmt &&
      ['syllabus', 'diagram', 'interactive_3d', 'socratic_tutor', 'bullets', 'steps', 'table'].includes(autoFmt) &&
      session &&
      session.artifacts.length === 0 &&
      !autoRanRef.current
    ) {
      autoRanRef.current = true;
      void handleTriggerFormat(autoFmt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, searchParams]);

  const handleJumpToCitation = (citation: SourceCitation) => {
    setLeftOpen(true);
    setLeftTab('source');
    if (layoutMode === 'output_full') setLayoutMode('split');
    setJumpTarget({
      seconds: citation.seconds,
      page: citation.page,
      nonce: Date.now(),
    });
  };

  const persistSession = async (next: StoredWorkspaceSession) => {
    setSession(next);
    await saveWorkspaceSession(next);
  };

  const userTurnCount = session?.messages.filter((m) => m.role === 'user').length ?? 0;

  const buildContext = (): HarnessContext => ({
    resourceTitle: session?.title || (effectiveAiLanguage === 'ja' ? '学習教材' : 'Study Material'),
    resourceContent: session?.content || '',
    readingLevel,
    verbosity: prefs.verbosity,
    ttsVoice: prefs.ttsVoice,
    userTurnCount,
    outputLanguage: effectiveAiLanguage,
    furiganaAssist: prefs.furiganaAssist,
  });

  const handleTriggerFormat = async (format: OutputFormat, extraInstruction = '') => {
    if (!session || busy || independentDocLocked) return;
    setBusy(true);
    setStreamingText('');
    setLeftTab('chat');

    const userMsg: WorkspaceMessage = {
      id: `m_${Date.now().toString(36)}`,
      role: 'user',
      text: extraInstruction || `${copy.workspace.chips[format]}`,
      inferenceSource: 'none',
      createdAt: new Date().toISOString(),
    };

    const withUser: StoredWorkspaceSession = {
      ...session,
      messages: [...session.messages, userMsg],
      updatedAt: new Date().toISOString(),
    };
    await persistSession(withUser);

    const res = await runFormatTool(format, buildContext(), extraInstruction);

    const aiMsg: WorkspaceMessage = {
      id: `m_${Date.now().toString(36)}_ai`,
      role: 'assistant',
      text: res.chatReply,
      artifactId: res.artifact?.id,
      agentName: res.agentName,
      inferenceSource: res.inferenceSource,
      createdAt: new Date().toISOString(),
    };

    const nextArtifacts = res.artifact
      ? [...withUser.artifacts, res.artifact]
      : withUser.artifacts;

    const updated: StoredWorkspaceSession = {
      ...withUser,
      messages: [...withUser.messages, aiMsg],
      artifacts: nextArtifacts,
      activeArtifactId: res.artifact?.id || withUser.activeArtifactId,
      updatedAt: new Date().toISOString(),
    };

    await persistSession(updated);
    if (res.artifact) {
      setRightMode('artifacts');
      setRightOpen(true);
      setLayoutMode('split');
    }
    setBusy(false);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !session || busy || independentDocLocked) return;

    setInput('');
    setBusy(true);
    setStreamingText('');

    const userMsg: WorkspaceMessage = {
      id: `m_${Date.now().toString(36)}`,
      role: 'user',
      text,
      inferenceSource: 'none',
      createdAt: new Date().toISOString(),
    };

    const withUser: StoredWorkspaceSession = {
      ...session,
      messages: [...session.messages, userMsg],
      updatedAt: new Date().toISOString(),
    };
    await persistSession(withUser);

    const historySummary = withUser.messages
      .slice(-6)
      .map((m) => `${m.role}: ${m.text}`)
      .join('\n');

    const res = await runConversationalTurn(text, buildContext(), historySummary, (partial) => {
      setStreamingText(partial);
    });

    setStreamingText('');

    const aiMsg: WorkspaceMessage = {
      id: `m_${Date.now().toString(36)}_ai`,
      role: 'assistant',
      text: res.chatReply,
      artifactId: res.artifact?.id,
      agentName: res.agentName,
      inferenceSource: res.inferenceSource,
      createdAt: new Date().toISOString(),
    };

    const nextArtifacts = res.artifact
      ? [...withUser.artifacts, res.artifact]
      : withUser.artifacts;

    const updated: StoredWorkspaceSession = {
      ...withUser,
      messages: [...withUser.messages, aiMsg],
      artifacts: nextArtifacts,
      activeArtifactId: res.artifact?.id || withUser.activeArtifactId,
      updatedAt: new Date().toISOString(),
    };

    await persistSession(updated);
    if (res.artifact) {
      setRightMode('artifacts');
      setRightOpen(true);
      setLayoutMode('split');
    }
    setBusy(false);
  };

  const handleUpdateArtifactPayload = async (artifactId: string, nextPayload: unknown) => {
    if (!session) return;
    const next: StoredWorkspaceSession = {
      ...session,
      artifacts: session.artifacts.map((a) =>
        a.id === artifactId ? { ...a, payload: nextPayload } : a
      ),
      updatedAt: new Date().toISOString(),
    };
    await persistSession(next);
  };

  const performSaveToAccount = async (activeSession: StoredWorkspaceSession) => {
    const existing = await getLocalNote(activeSession.noteId || activeSession.id);
    const summaryArtifact = [...activeSession.artifacts]
      .reverse()
      .find((a) => a.type === 'summary') as WorkspaceArtifact | undefined;
    const bullets =
      (summaryArtifact?.payload as { bullets?: Array<{ point: string }> } | undefined)?.bullets?.map(
        (b) => b.point
      ) || existing?.summaryBullets || [];

    const nowIso = new Date().toISOString();
    const noteToSave: LocalNote = existing
      ? { ...existing, summaryBullets: bullets, updatedAt: nowIso }
      : {
          id: activeSession.id,
          title: activeSession.title,
          sourceType: activeSession.sourceType,
          courseTag: activeSession.sourceType === 'youtube' ? 'Video' : 'Study',
          capturedOn: 'web',
          sourceUrl: activeSession.sourceUrl || '',
          durationSeconds: 0,
          transcriptText: activeSession.content,
          segments: [],
          summaryHeadline: activeSession.title,
          summaryBullets: bullets,
          keyTerms: [],
          lostTrackMarkers: [],
          hasLocalAudio: false,
          syncStatus: 'local_only',
          tokenCountEstimate: estimateTokenCount(activeSession.content),
          lastInferenceSource: 'cloud',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    await promoteGuestSessionToSaved(activeSession, noteToSave);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSaveSnapshotToVault = async () => {
    if (!session) return;
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await performSaveToAccount(session);
  };

  if (!session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center pears-bg px-6 text-center pears-text">
        <PearsLogo size={32} className="mb-4 pears-text" />
        <p className="text-base font-semibold pears-text">{copy.workspace.notFound}</p>
        <p className="mt-1.5 text-xs pears-text-muted">{copy.workspace.notFoundSub}</p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {copy.workspace.backHome}
        </Link>
      </div>
    );
  }

  const hasArtifacts = session.artifacts.length > 0;
  const showingRight =
    rightOpen && (rightMode === 'doc' || hasArtifacts) && layoutMode !== 'input_full';
  const showingLeft = leftOpen && layoutMode !== 'output_full';

  // Width calculation: Output is much bigger (62%) by default; Input can expand to 62% or 100% for PDF/YouTube!
  const leftWidthClass = !showingRight
    ? 'mx-auto w-full max-w-3xl'
    : layoutMode === 'input_wide'
      ? 'w-full md:w-[60%] md:flex-none'
      : 'w-full md:w-[38%] md:flex-none';

  const sourceTabLabel =
    session.sourceType === 'youtube'
      ? copy.workspace.watchVideo
      : session.sourceType === 'pdf'
        ? copy.workspace.readPdf
        : session.sourceType === 'live_recording'
          ? copy.workspace.audioNotes
          : copy.workspace.source;

  return (
    <div className="flex h-screen flex-col overflow-hidden pears-bg pears-text">
      {/* Single Minimal Top Bar */}
      <header className="flex h-16 flex-shrink-0 items-center justify-between gap-4 border-b pears-border pears-bg px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2" title={copy.workspace.backHome}>
            <PearsLogo size={22} className="pears-text" />
          </Link>
          <span className="text-gray-300">/</span>
          <h1 className="truncate text-sm font-semibold pears-text">{session.title}</h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Panel Toggle Controls */}
          {!showingLeft && (
            <button
              type="button"
              onClick={() => {
                setLeftOpen(true);
                setLayoutMode('split');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text-body hover:opacity-80"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.workspace.inputBtn}</span>
            </button>
          )}

          {hasArtifacts && (!showingRight || rightMode === 'doc') && (
            <button
              type="button"
              onClick={() => {
                setRightMode('artifacts');
                setRightOpen(true);
                setLayoutMode('split');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>{copy.workspace.outputBtn(session.artifacts.length)}</span>
            </button>
          )}

          {/* Non-Disruptive Open-Source Writing & Provenance Doc Toggle */}
          <button
            type="button"
            onClick={() => {
              if (showingRight && rightMode === 'doc') {
                if (hasArtifacts) {
                  setRightMode('artifacts');
                } else {
                  setRightOpen(false);
                  setLeftOpen(true);
                  setLayoutMode('split');
                }
              } else {
                setRightMode('doc');
                setRightOpen(true);
                setLayoutMode(session.content.trim() ? 'split' : 'output_full');
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showingRight && rightMode === 'doc'
                ? 'border-gray-900 bg-gray-900 text-white'
                : 'pears-border pears-card pears-text-body hover:border-gray-900'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{locale === 'ja' ? 'ドキュメント作成' : 'Write Doc'}</span>
          </button>

          <select
            value={readingLevel}
            onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
            aria-label="Reading level"
            className="hidden rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text sm:block"
          >
            <option value="everyday">{copy.workspace.readingLevels.everyday}</option>
            <option value="high_school">{copy.workspace.readingLevels.high_school}</option>
            <option value="university">{copy.workspace.readingLevels.university}</option>
          </select>

          <LanguageToggle />

          <button
            type="button"
            onClick={() => void handleSaveSnapshotToVault()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              !user
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'pears-border pears-card pears-text-body hover:opacity-80'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            {savedNotice ? copy.workspace.saved : user ? copy.workspace.save : copy.workspace.signInToSave}
          </button>

          <SensoryBar />
        </div>
      </header>

      {/* Two Collapsible & Independently Expandable Side Panels */}
      <div className="flex flex-1 overflow-hidden">
        {/* PANEL 1: Left Input, Chat & Source Viewer (YouTube / PDF / Notes) */}
        {showingLeft && (
          <section
            className={`flex flex-col overflow-hidden transition-all duration-200 ${leftWidthClass} ${
              showingRight ? 'border-r pears-border' : ''
            }`}
          >
            {/* Left Panel Sub-Header: Switch Chat vs Source (YouTube/PDF) + Expand/Collapse */}
            <div className="flex items-center justify-between gap-2 border-b pears-border pears-surface px-3.5 py-2">
              <div className="inline-flex rounded-lg border pears-border pears-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setLeftTab('chat')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    leftTab === 'chat'
                      ? 'bg-gray-900 text-white'
                      : 'pears-text-muted hover:opacity-100'
                  }`}
                >
                  <MessageSquare className="h-3 w-3" />
                  {copy.workspace.chatTab}
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('source')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    leftTab === 'source'
                      ? 'bg-gray-900 text-white'
                      : 'pears-text-muted hover:opacity-100'
                  }`}
                >
                  {session.sourceType === 'youtube' ? (
                    <PlayCircle className="h-3 w-3" />
                  ) : (
                    <FileText className="h-3 w-3" />
                  )}
                  {sourceTabLabel}
                </button>
              </div>

              <div className="flex items-center gap-1">
                {showingRight && (
                  <button
                    type="button"
                    title={
                      layoutMode === 'input_wide'
                        ? 'Restore balanced split'
                        : 'Expand input panel (great for watching YouTube or reading PDF)'
                    }
                    onClick={() =>
                      setLayoutMode((m) => (m === 'input_wide' ? 'split' : 'input_wide'))
                    }
                    className="rounded-md p-1.5 pears-text-muted hover:opacity-80"
                  >
                    {layoutMode === 'input_wide' ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}

                {showingRight && (
                  <button
                    type="button"
                    title="Collapse input panel"
                    onClick={() => setLeftOpen(false)}
                    className="rounded-md p-1.5 pears-text-muted hover:opacity-80"
                  >
                    <PanelLeftClose className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Left Panel Body */}
            {leftTab === 'source' ? (
              <div className="flex-1 overflow-y-auto p-4">
                <SourceViewer
                  session={session}
                  expanded={!showingRight || layoutMode === 'input_wide'}
                  jumpTarget={jumpTarget}
                />
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-5">
                  {/* Compact YouTube / PDF Quick-Open Pill when on Chat Tab */}
                  {(session.sourceType === 'youtube' || session.sourceType === 'pdf') && (
                    <button
                      type="button"
                      onClick={() => setLeftTab('source')}
                      className="flex w-full items-center justify-between rounded-xl border pears-border pears-surface px-3.5 py-2.5 text-left text-xs transition-colors hover:border-gray-300"
                    >
                      <span className="inline-flex items-center gap-2 font-medium pears-text">
                        {session.sourceType === 'youtube' ? (
                          <PlayCircle className="h-4 w-4 text-red-600" />
                        ) : (
                          <FileText className="h-4 w-4 text-blue-600" />
                        )}
                        {session.sourceType === 'youtube'
                          ? copy.workspace.openYoutube
                          : copy.workspace.openPdf}
                      </span>
                      <span className="text-[11px] pears-text-muted">{copy.workspace.viewArrow}</span>
                    </button>
                  )}

                  {/* Independent Writing Lock Notice when student locks No-AI Proof in Write Doc */}
                  {independentDocLocked && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                      <Lock className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-700" />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-emerald-900">
                          {locale === 'ja'
                            ? '独立作成モード中（生成AIロック中）'
                            : 'Independent Writing Mode Active · Generative AI Paused'}
                        </p>
                        <p className="text-[11px] leading-relaxed text-emerald-900/90">
                          {locale === 'ja'
                            ? '資料の閲覧・文字サイズ調整・配色配慮はそのまま使えます。AI機能を使う場合は右側のロックを解除してください。'
                            : 'You can still read your PDF/notes and use font scaling or sensory themes. Unlock No-AI mode in the document bar to re-enable AI.'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Agent Turn 1: Concise 1-Line Prompt + Clickable Template Format Chips */}
                  <div className="flex gap-3">
                    <div className="mt-0.5 flex-shrink-0">
                      <PearsLogo size={24} className="pears-text" />
                    </div>
                    <div className="flex-1 space-y-3">
                      <p className="text-sm font-medium pears-text">
                        {copy.workspace.readyPromptPrefix}
                        <span className="underline decoration-gray-300 underline-offset-4">
                          {session.title}
                        </span>
                        {copy.workspace.readyPromptSuffix}
                      </p>

                      {/* Clean, Ordered, High-Visibility Categorized Format Grid */}
                      <div className="space-y-3.5">
                        {CHIP_GROUPS.map((group) => (
                          <div key={group.id} className="space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                              {locale === 'ja' ? group.labelJa : group.labelEn}
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {group.items.map((chip) => {
                                const Icon = chip.icon;
                                return (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    disabled={busy || independentDocLocked}
                                    onClick={() => void handleTriggerFormat(chip.id)}
                                    className="group flex min-h-[52px] items-center gap-3 rounded-xl border-2 pears-border pears-card px-3.5 py-2.5 text-left shadow-2xs transition-all hover:border-gray-900 hover:shadow-xs focus-visible:border-gray-900 disabled:opacity-45"
                                  >
                                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border pears-border pears-surface pears-text transition-colors group-hover:border-gray-900 group-hover:bg-gray-900 group-hover:text-white">
                                      <Icon className="h-4 w-4" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm font-semibold leading-tight pears-text">
                                        {copy.workspace.chips[chip.id]}
                                      </span>
                                      <span className="block truncate text-[11px] pears-text-muted">
                                        {locale === 'ja' ? chip.hintJa : chip.hintEn}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Conversation Turns (Strict Non-Verbose) */}
                  {session.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                    >
                      {msg.role === 'assistant' && (
                        <div className="mt-0.5 flex-shrink-0">
                          <PearsLogo size={22} className="pears-text" />
                        </div>
                      )}
                      <div
                        className={`max-w-[88%] space-y-1.5 ${
                          msg.role === 'user' ? 'text-right' : ''
                        }`}
                      >
                        <div
                          className={`inline-block rounded-2xl px-3.5 py-2.5 text-left text-xs leading-relaxed whitespace-pre-wrap sm:text-sm ${
                            msg.role === 'user'
                              ? 'rounded-tr-sm bg-gray-900 text-white'
                              : 'rounded-tl-sm border pears-border pears-surface pears-text-body'
                          }`}
                        >
                          {msg.text}
                        </div>

                        {msg.role === 'assistant' && (
                          <div className="flex flex-wrap items-center gap-2 pl-0.5">
                            {msg.artifactId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSession((s) =>
                                    s ? { ...s, activeArtifactId: msg.artifactId } : s
                                  );
                                  setRightMode('artifacts');
                                  setRightOpen(true);
                                  setLayoutMode('split');
                                }}
                                className="rounded-md border pears-border pears-card px-2 py-0.5 text-[10px] font-medium pears-text hover:border-gray-900"
                              >
                                {copy.workspace.showOutput}
                              </button>
                            )}
                            <span className="inline-flex items-center gap-1 text-[10px] pears-text-muted">
                              {msg.inferenceSource === 'on_device' ? (
                                <>
                                  <Cpu className="h-2.5 w-2.5 text-emerald-600" /> {copy.workspace.onDevice}
                                </>
                              ) : (
                                <>
                                  <Cloud className="h-2.5 w-2.5 text-blue-600" /> Gemini 3.8
                                </>
                              )}
                              {msg.agentName ? ` · ${msg.agentName}` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {(busy || streamingText) && (
                    <div className="flex gap-3">
                      <Loader2 className="mt-1 h-4 w-4 animate-spin pears-text-muted" />
                      <div className="rounded-2xl rounded-tl-sm border pears-border pears-surface px-3.5 py-2.5 text-xs pears-text-body">
                        {streamingText || copy.workspace.transforming}
                      </div>
                    </div>
                  )}

                  <div ref={endRef} />
                </div>

                {/* Bottom Input + 1-Tap Refinement Chips */}
                <div className="border-t pears-border pears-bg p-3.5">
                  {hasArtifacts && (
                    <div className="mb-2.5 flex gap-2 overflow-x-auto no-scrollbar">
                      {[
                        {
                          label: copy.workspace.refinements.shorter,
                          fmt: 'bullets' as OutputFormat,
                          p:
                            locale === 'ja'
                              ? 'さらに短く3点以内の箇条書きにしてください'
                              : 'Make this even shorter (3 bullets max)',
                        },
                        {
                          label: copy.workspace.refinements.simpler,
                          fmt: 'steps' as OutputFormat,
                          p:
                            locale === 'ja'
                              ? '身近なたとえを使ってさらにやさしく説明してください'
                              : 'Explain even more simply with an everyday analogy',
                        },
                        {
                          label: copy.workspace.refinements.table,
                          fmt: 'table' as OutputFormat,
                          p:
                            locale === 'ja'
                              ? '見やすい比較表にまとめてください'
                              : 'Convert this into a compact table',
                        },
                        {
                          label: copy.workspace.refinements.diagram,
                          fmt: 'diagram' as OutputFormat,
                          p:
                            locale === 'ja'
                              ? 'シンプルなフローチャート図解にしてください'
                              : 'Turn this into a clean diagram',
                        },
                        {
                          label: copy.workspace.refinements.listen,
                          fmt: 'audio' as OutputFormat,
                          p:
                            locale === 'ja'
                              ? '穏やかな音声で読み上げてください'
                              : 'Read this calmly aloud',
                        },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTriggerFormat(chip.fmt, chip.p)}
                          className="min-h-[36px] whitespace-nowrap rounded-full border pears-border pears-surface px-3.5 py-1.5 text-sm font-medium pears-text-body hover:border-gray-900 disabled:opacity-45"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      disabled={busy || independentDocLocked}
                      placeholder={
                        independentDocLocked
                          ? locale === 'ja'
                            ? '独立作成モード中のためAIチャットは一時停止中です'
                            : 'AI chat paused during Independent Mode (No-AI proof)'
                          : copy.workspace.chatPlaceholder
                      }
                      className="h-10 flex-1 rounded-xl border pears-border pears-card px-3.5 text-xs pears-text placeholder:opacity-55 focus:border-gray-900 focus:outline-none disabled:opacity-50 sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy || independentDocLocked || !input.trim()}
                      aria-label="Send"
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-900 text-white transition-colors hover:bg-gray-800 disabled:opacity-40"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </>
            )}
          </section>
        )}

        {/* PANEL 2: Right Output Canvas OR Open-Source Tiptap Document Studio */}
        {showingRight && (
          <div className="flex-1 overflow-hidden">
            {rightMode === 'doc' ? (
              <WorkspaceDocEditor
                workspaceId={session.id}
                defaultTitle={session.title}
                independentLocked={independentDocLocked}
                onToggleIndependentLock={(locked) => setIndependentDocLocked(locked)}
                onRequestSignIn={() => setAuthModalOpen(true)}
                onClose={() => {
                  if (hasArtifacts) {
                    setRightMode('artifacts');
                  } else {
                    setRightOpen(false);
                    setLeftOpen(true);
                    setLayoutMode('split');
                  }
                }}
              />
            ) : (
              <ArtifactCanvas
                artifacts={session.artifacts}
                activeArtifactId={session.activeArtifactId || null}
                resourceContent={session.content}
                onSelectArtifact={(id) =>
                  setSession((s) => (s ? { ...s, activeArtifactId: id } : s))
                }
                onClose={() => {
                  setRightOpen(false);
                  setLayoutMode('split');
                  setLeftOpen(true);
                }}
                expandedFull={layoutMode === 'output_full'}
                onToggleExpandFull={() =>
                  setLayoutMode((m) => (m === 'output_full' ? 'split' : 'output_full'))
                }
                onUpdateArtifactPayload={handleUpdateArtifactPayload}
                onRegenerateAudioVoice={(voice) =>
                  void handleTriggerFormat('audio', `Use voice ${voice} for a calm walkthrough`)
                }
                onJumpToCitation={handleJumpToCitation}
              />
            )}
          </div>
        )}
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        reason={copy.workspace.signInReason}
        onSuccess={() => {
          if (session) void performSaveToAccount(session);
        }}
      />
    </div>
  );
}
