'use client';

import { useEffect, useRef, useState } from 'react';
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
import { AuthModal } from '@/components/AuthModal';
import { ArtifactCanvas } from '@/components/ArtifactCanvas';
import { SourceViewer, type SourceJumpTarget } from '@/components/SourceViewer';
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

const TEMPLATE_CHIPS: Array<{
  id: OutputFormat;
  label: string;
  icon: typeof ListChecks;
}> = [
  { id: 'bullets', label: 'Bullets', icon: ListChecks },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'diagram', label: 'Diagram', icon: GitBranch },
  { id: 'steps', label: 'Step-by-Step', icon: Footprints },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'quick_check', label: 'Quick Check', icon: HelpCircle },
  { id: 'syllabus', label: 'Syllabus Dates', icon: Calendar },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'visual_explainer', label: 'Visual Page', icon: LayoutGrid },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'equation', label: 'Equation', icon: Sigma },
];

type PanelLayoutMode = 'split' | 'input_wide' | 'input_full' | 'output_full';

export default function WorkspacePage() {
  const params = useParams<{ resourceId: string }>();
  const searchParams = useSearchParams();
  const resourceId = decodeURIComponent(params?.resourceId || '');
  const { prefs } = useAccessibility();
  const { user } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<SourceJumpTarget | null>(null);
  const autoRanRef = useRef(false);

  const [session, setSession] = useState<StoredWorkspaceSession | null>(null);
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('everyday');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');

  // Two independently collapsible & expandable panels
  const [leftTab, setLeftTab] = useState<'chat' | 'source'>('chat');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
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
        if (existing.artifacts.length > 0) {
          setRightOpen(true);
          setLayoutMode('split');
        }
      }
    }
    if (resourceId) void hydrate();
  }, [resourceId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: prefs.reducedMotion ? 'auto' : 'smooth' });
  }, [session?.messages, streamingText, prefs.reducedMotion]);

  // Auto-trigger Syllabus extraction when arriving via "Upload Syllabus"
  useEffect(() => {
    const autoFmt = searchParams.get('autoFormat') as OutputFormat | null;
    if (autoFmt === 'syllabus' && session && session.artifacts.length === 0 && !autoRanRef.current) {
      autoRanRef.current = true;
      void handleTriggerFormat('syllabus', 'Extract all syllabus deadlines and weekly prep steps');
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
    resourceTitle: session?.title || 'Study Material',
    resourceContent: session?.content || '',
    readingLevel,
    verbosity: prefs.verbosity,
    ttsVoice: prefs.ttsVoice,
    userTurnCount,
  });

  const handleTriggerFormat = async (format: OutputFormat, extraInstruction = '') => {
    if (!session || busy) return;
    setBusy(true);
    setStreamingText('');
    setLeftTab('chat');

    const userMsg: WorkspaceMessage = {
      id: `m_${Date.now().toString(36)}`,
      role: 'user',
      text: extraInstruction || `Format: ${format.replace('_', ' ')}`,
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
      setRightOpen(true);
      setLayoutMode('split');
    }
    setBusy(false);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !session || busy) return;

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
        <p className="text-base font-semibold pears-text">Resource not found</p>
        <p className="mt-1.5 text-xs pears-text-muted">
          Drop a YouTube lecture, PDF, or live note on the home screen to start.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </Link>
      </div>
    );
  }

  const hasArtifacts = session.artifacts.length > 0;
  const showingRight = rightOpen && hasArtifacts && layoutMode !== 'input_full';
  const showingLeft = leftOpen && layoutMode !== 'output_full';

  // Width calculation: Output is much bigger (62%) by default; Input can expand to 62% or 100% for PDF/YouTube!
  const leftWidthClass = !showingRight
    ? 'mx-auto w-full max-w-3xl'
    : layoutMode === 'input_wide'
      ? 'w-full md:w-[60%] md:flex-none'
      : 'w-full md:w-[38%] md:flex-none';

  const sourceTabLabel =
    session.sourceType === 'youtube'
      ? 'Watch Video'
      : session.sourceType === 'pdf'
        ? 'Read PDF'
        : session.sourceType === 'live_recording'
          ? 'Audio & Notes'
          : 'Source';

  return (
    <div className="flex h-screen flex-col overflow-hidden pears-bg pears-text">
      {/* Single Minimal Top Bar */}
      <header className="flex h-14 flex-shrink-0 items-center justify-between gap-3 border-b pears-border pears-bg px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2" title="Back to Home">
            <PearsLogo size={22} className="pears-text" />
          </Link>
          <span className="text-gray-300">/</span>
          <h1 className="truncate text-sm font-semibold pears-text">{session.title}</h1>
        </div>

        <div className="flex items-center gap-2">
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
              <span className="hidden sm:inline">Input</span>
            </button>
          )}

          {hasArtifacts && !showingRight && (
            <button
              type="button"
              onClick={() => {
                setRightOpen(true);
                setLayoutMode('split');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Output ({session.artifacts.length})</span>
            </button>
          )}

          <select
            value={readingLevel}
            onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
            aria-label="Reading level"
            className="hidden rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text sm:block"
          >
            <option value="everyday">Everyday</option>
            <option value="high_school">High School</option>
            <option value="university">University</option>
          </select>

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
            {savedNotice ? 'Saved' : user ? 'Save' : 'Sign in to save'}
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
                  Chat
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
                          ? 'Open YouTube video player'
                          : 'Open PDF reader'}
                      </span>
                      <span className="text-[11px] pears-text-muted">View →</span>
                    </button>
                  )}

                  {/* Agent Turn 1: Concise 1-Line Prompt + Clickable Template Format Chips */}
                  <div className="flex gap-3">
                    <div className="mt-0.5 flex-shrink-0">
                      <PearsLogo size={24} className="pears-text" />
                    </div>
                    <div className="flex-1 space-y-3">
                      <p className="text-sm font-medium pears-text">
                        Ready. Choose how you want <span className="underline decoration-gray-300 underline-offset-4">{session.title}</span> transformed:
                      </p>

                      {/* Clean Clickable Template Format Chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {TEMPLATE_CHIPS.map((chip) => {
                          const Icon = chip.icon;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTriggerFormat(chip.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border pears-border pears-card px-3 py-1.5 text-xs font-medium pears-text-body transition-all hover:border-gray-900 hover:pears-text disabled:opacity-45"
                            >
                              <Icon className="h-3.5 w-3.5 pears-text-muted" />
                              {chip.label}
                            </button>
                          );
                        })}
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
                                  setRightOpen(true);
                                  setLayoutMode('split');
                                }}
                                className="rounded-md border pears-border pears-card px-2 py-0.5 text-[10px] font-medium pears-text hover:border-gray-900"
                              >
                                Show output →
                              </button>
                            )}
                            <span className="inline-flex items-center gap-1 text-[10px] pears-text-muted">
                              {msg.inferenceSource === 'on_device' ? (
                                <>
                                  <Cpu className="h-2.5 w-2.5 text-emerald-600" /> On-Device
                                </>
                              ) : (
                                <>
                                  <Cloud className="h-2.5 w-2.5 text-blue-600" /> Gemini 3.8
                                </>
                              )}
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
                        {streamingText || 'Transforming cleanly…'}
                      </div>
                    </div>
                  )}

                  <div ref={endRef} />
                </div>

                {/* Bottom Input + 1-Tap Refinement Chips */}
                <div className="border-t pears-border pears-bg p-3.5">
                  {hasArtifacts && (
                    <div className="mb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                      {[
                        { label: 'Shorter', fmt: 'bullets' as OutputFormat, p: 'Make this even shorter (3 bullets max)' },
                        { label: 'Simpler', fmt: 'steps' as OutputFormat, p: 'Explain even more simply with an everyday analogy' },
                        { label: 'Table', fmt: 'table' as OutputFormat, p: 'Convert this into a compact table' },
                        { label: 'Diagram', fmt: 'diagram' as OutputFormat, p: 'Turn this into a clean diagram' },
                        { label: 'Listen', fmt: 'audio' as OutputFormat, p: 'Read this calmly aloud' },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTriggerFormat(chip.fmt, chip.p)}
                          className="whitespace-nowrap rounded-full border pears-border pears-surface px-2.5 py-1 text-[11px] font-medium pears-text-body hover:border-gray-400 disabled:opacity-45"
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
                      disabled={busy}
                      placeholder="Ask a quick question or pick a format chip…"
                      className="h-10 flex-1 rounded-xl border pears-border pears-card px-3.5 text-xs pears-text placeholder:opacity-55 focus:border-gray-900 focus:outline-none disabled:opacity-50 sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy || !input.trim()}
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

        {/* PANEL 2: Much Bigger Right Output Canvas (62% Default, Collapsible & Full-Screen Expandable) */}
        {showingRight && (
          <div className="flex-1 overflow-hidden">
            <ArtifactCanvas
              artifacts={session.artifacts}
              activeArtifactId={session.activeArtifactId || null}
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
          </div>
        )}
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        reason="Sign in to save this study session and keep your work across devices."
        onSuccess={() => {
          if (session) void performSaveToAccount(session);
        }}
      />
    </div>
  );
}
