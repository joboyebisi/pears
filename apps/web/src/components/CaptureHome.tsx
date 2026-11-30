'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Mic,
  Paperclip,
  ArrowRight,
  Cpu,
  Cloud,
  BookMarked,
  Clock,
  FileUp,
  PenLine,
  Lock,
} from 'lucide-react';
import { estimateTokenCount, type LocalNote, type SourceType } from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { LiveRecorder } from '@/components/LiveRecorder';
import { detectOnDeviceStatus, type LocalModelStatus } from '@/lib/ai/hybrid-engine';
import {
  listLocalNotes,
  saveGuestFileBlob,
  saveGuestWorkspaceSession,
  saveLocalFileBlob,
  saveLocalNote,
  saveWorkspaceSession,
  syncNoteToCloud,
} from '@/lib/storage/local-vault';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { parsePdfFile } from '@/lib/ingest/pdf-client';

type HomeMainTab = 'adapt' | 'write' | 'record';

function CaptureHomeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { copy, locale } = useAccessibility();
  const isJa = locale === 'ja';
  const paramTab = searchParams.get('tab');
  const initialTab: HomeMainTab =
    paramTab === 'record' ? 'record' : paramTab === 'write' ? 'write' : 'adapt';

  const [activeTab, setActiveTab] = useState<HomeMainTab>(initialTab);
  const [inputValue, setInputValue] = useState('');
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [docNoAiDefault, setDocNoAiDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const [nanoStatus, setNanoStatus] = useState<LocalModelStatus>('unavailable');
  const [recentNotes, setRecentNotes] = useState<LocalNote[]>([]);

  useEffect(() => {
    void detectOnDeviceStatus().then(setNanoStatus);
    if (user) {
      void listLocalNotes().then((items) => setRecentNotes(items.slice(0, 4)));
    } else {
      setRecentNotes([]);
    }
  }, [user]);

  useEffect(() => {
    const extUrl = searchParams.get('url');
    const extText = searchParams.get('text');
    if (extUrl && !inputValue) setInputValue(extUrl);
    else if (extText && !inputValue) setInputValue(extText);
  }, [searchParams, inputValue]);

  const openMaterialInWorkspace = async (params: {
    title: string;
    sourceType: SourceType;
    sourceUrl?: string;
    youtubeVideoId?: string;
    fileBlob?: File;
    content: string;
    queryString?: string;
  }) => {
    const id = `res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const qs = params.queryString ? `?${params.queryString}` : '';

    const workspaceSession = {
      id,
      noteId: id,
      title: params.title.slice(0, 180),
      sourceType: params.sourceType,
      sourceUrl: params.sourceUrl || '',
      youtubeVideoId: params.youtubeVideoId,
      hasLocalFile: Boolean(params.fileBlob),
      localFileMime: params.fileBlob?.type,
      localFileName: params.fileBlob?.name,
      content: params.content,
      messages: [],
      artifacts: [],
      updatedAt: nowIso,
    };

    if (!user) {
      if (params.fileBlob) {
        saveGuestFileBlob(id, params.fileBlob, params.fileBlob.name);
      }
      saveGuestWorkspaceSession(workspaceSession);
      router.push(`/app/workspace/${encodeURIComponent(id)}${qs}`);
      return;
    }

    if (params.fileBlob) {
      await saveLocalFileBlob(id, params.fileBlob, params.fileBlob.name);
    }

    const note: LocalNote = {
      id,
      title: params.title.slice(0, 180),
      sourceType: params.sourceType,
      courseTag: params.sourceType === 'youtube' ? 'Video' : params.sourceType === 'pdf' ? 'PDF' : 'Study',
      capturedOn: 'web',
      sourceUrl: params.sourceUrl || '',
      durationSeconds: 0,
      transcriptText: params.content,
      segments: [],
      summaryHeadline: params.title,
      summaryBullets: [],
      keyTerms: [],
      lostTrackMarkers: [],
      hasLocalAudio: false,
      syncStatus: 'local_only',
      tokenCountEstimate: estimateTokenCount(params.content),
      lastInferenceSource: 'none',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await saveLocalNote(note);
    await saveWorkspaceSession(workspaceSession);
    void syncNoteToCloud(note);

    router.push(`/app/workspace/${encodeURIComponent(id)}${qs}`);
  };

  const handleOpenWritingStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusLabel(isJa ? 'ドキュメントスタジオを起動中…' : 'Opening calm writing studio…');
    try {
      await openMaterialInWorkspace({
        title:
          docTitleDraft.trim() ||
          (isJa ? '新しいレポート・課題ドキュメント' : 'New Study Document'),
        sourceType: 'text',
        content: '',
        queryString: docNoAiDefault ? 'panel=doc&lockNoAi=1' : 'panel=doc',
      });
    } catch {
      setSubmitting(false);
      setStatusLabel('');
    }
  };

  const handleCaptureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inputValue.trim();
    if (!raw) return;

    setSubmitting(true);
    setError('');

    try {
      const isYoutube = /(youtube\.com|youtu\.be)/i.test(raw) && !raw.includes('\n');
      if (isYoutube) {
        setStatusLabel(copy.home.analyzingYoutube);
        const res = await fetch('/api/ingest/youtube', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: raw }),
        });
        const data = (await res.json()) as {
          error?: string;
          videoId?: string;
          title?: string;
          watchUrl?: string;
          transcriptText?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Could not load YouTube video.');

        await openMaterialInWorkspace({
          title: data.title || 'YouTube Lecture',
          sourceType: 'youtube',
          sourceUrl: data.watchUrl || raw,
          youtubeVideoId: data.videoId,
          content: data.transcriptText || '',
        });
        return;
      }

      setStatusLabel(copy.home.opening);
      const isAssignment = /\b(assignment|essay|rubric|due|submit|requirements|problem set)\b/i.test(
        raw
      );
      const firstLine = raw.split('\n').find((l) => l.trim())?.trim() || '';
      await openMaterialInWorkspace({
        title: firstLine.slice(0, 68) || (isAssignment ? 'Assignment Brief' : 'Study Reading'),
        sourceType: isAssignment ? 'assignment' : 'text',
        content: raw,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setSubmitting(false);
      setStatusLabel('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setStatusLabel(`Loading ${file.name}…`);
    setError('');

    try {
      let title = file.name.replace(/\.[^.]+$/, '');
      let text = '';
      let sourceType: SourceType = 'text';

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        sourceType = 'pdf';
        setStatusLabel(copy.home.extractingPdf);
        const parsed = await parsePdfFile(file);
        title = parsed.title || title;
        text = parsed.extractedText;
      } else if (file.type.startsWith('video/')) {
        sourceType = 'video_upload';
        text = `Video loaded: "${file.name}" (${Math.round((file.size / (1024 * 1024)) * 10) / 10} MB).`;
      } else if (file.type.startsWith('image/')) {
        sourceType = 'image';
        text = `Study photo loaded: "${file.name}".`;
      } else {
        text = (await file.text()).slice(0, 60000);
      }

      await openMaterialInWorkspace({
        title,
        sourceType,
        fileBlob: file,
        content: text,
        queryString: sourceType === 'pdf' ? 'adapt=1' : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file.');
      setSubmitting(false);
      setStatusLabel('');
    } finally {
      e.target.value = '';
    }
  };

  const mainTabs: Array<{
    id: HomeMainTab;
    label: string;
    icon: typeof FileUp;
  }> = [
    {
      id: 'adapt',
      label: isJa ? 'PDF・スライド・YT' : 'Adapt PDF / Slides / YT',
      icon: FileUp,
    },
    {
      id: 'write',
      label: isJa ? '証明つき執筆' : 'Write Doc',
      icon: PenLine,
    },
    {
      id: 'record',
      label: isJa ? '講義録音' : 'Record Live',
      icon: Mic,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col pears-bg pears-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 pb-16 pt-28 sm:px-6">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-5 inline-flex items-center gap-1.5 rounded-full border pears-border pears-card px-3 py-1 text-[11px] font-medium pears-text-muted shadow-xs">
            {nanoStatus === 'available' ? (
              <>
                <Cpu className="h-3 w-3 text-emerald-600" />
                <span>{copy.home.nanoBadge}</span>
              </>
            ) : (
              <>
                <Cloud className="h-3 w-3 text-emerald-600" />
                <span>{copy.home.cloudBadge}</span>
              </>
            )}
          </div>

          <h1 className="text-balanced text-3xl font-semibold tracking-tighter pears-text sm:text-5xl">
            {copy.home.title}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed pears-text-muted">
            {copy.home.subtitle}
          </p>
        </div>

        {/* Fine, Compact, Tactile 3-Tab Strip (Centered & Narrower Than Capture Card) */}
        <div className="mb-4 flex justify-center">
          <div
            role="tablist"
            aria-label={isJa ? '学習モード選択' : 'Primary study modes'}
            className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border pears-border pears-surface p-1 shadow-2xs"
          >
            {mainTabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-gray-900 font-semibold text-white shadow-xs'
                      : 'pears-text-body hover:pears-card hover:pears-text hover:shadow-2xs'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Single Clean Workspace Surface */}
        <div className="rounded-2xl border pears-border pears-card p-5 shadow-sm sm:p-6">
          {activeTab === 'adapt' ? (
            <form onSubmit={handleCaptureSubmit} className="space-y-3">
              <textarea
                rows={4}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    void handleCaptureSubmit(e);
                  }
                }}
                placeholder={copy.home.placeholder}
                aria-label={copy.home.placeholder}
                className="w-full resize-none bg-transparent px-1 py-1 text-sm leading-relaxed pears-text placeholder:opacity-50 focus:outline-none"
              />

              {error && <p className="px-1 text-xs text-rose-600">{error}</p>}
              {submitting && statusLabel && (
                <p className="px-1 text-xs font-medium pears-text-muted">{statusLabel}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pears-border pt-3.5">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border-2 pears-border pears-surface px-4 py-2 text-sm font-medium pears-text transition-colors hover:border-gray-900">
                  <Paperclip className="h-4 w-4" />
                  <span>
                    {submitting
                      ? copy.home.readingFile
                      : isJa
                        ? 'PDF・スライドを選択'
                        : 'Upload PDF / Slides'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,video/*,audio/*,image/*"
                    disabled={submitting}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting || !inputValue.trim()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gray-900 px-5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {submitting ? statusLabel || copy.home.opening : copy.home.start}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : activeTab === 'write' ? (
            <form onSubmit={handleOpenWritingStudio} className="space-y-4">
              <div>
                <h2 className="text-base font-semibold pears-text">
                  {isJa
                    ? '静かなドキュメントスタジオ（作成プロセス証明つき）'
                    : 'Calm Open-Source Writing Studio with Authorship Provenance'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed pears-text-muted">
                  {isJa
                    ? 'レポート・実験ノート・課題を落ち着いて執筆し、Pears未導入の教員にも共有できる閲覧専用の検証リンクやWord/PDF証明書を発行できます。'
                    : 'Write essays, lab reports, or notes in a distraction-free editor and share a verifiable provenance link (revision replay, typed ratio, 0-AI proof) with any lecturer — even if they are not on Pears.'}
                </p>
              </div>

              <input
                type="text"
                value={docTitleDraft}
                onChange={(e) => setDocTitleDraft(e.target.value)}
                placeholder={
                  isJa
                    ? 'ドキュメントのタイトル（例：第4回 実験レポート）'
                    : 'Document title (e.g. Week 4 Lab Report or Essay Draft)'
                }
                className="w-full rounded-xl border pears-border pears-bg px-3.5 py-2.5 text-sm pears-text focus:border-gray-900 focus:outline-none"
              />

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border pears-border pears-surface px-3.5 py-2.5 text-xs pears-text-body">
                <input
                  type="checkbox"
                  checked={docNoAiDefault}
                  onChange={(e) => setDocNoAiDefault(e.target.checked)}
                  className="h-4 w-4 accent-gray-900"
                />
                <Lock className="h-3.5 w-3.5 flex-shrink-0 text-emerald-700" />
                <span>
                  {isJa
                    ? '独立作成モード（生成AIオフ・感覚配慮は有効）で開始してAI不使用を証明する'
                    : 'Start in Independent Mode (Generative AI locked off · Sensory aids stay active)'}
                </span>
              </label>

              <div className="flex justify-end border-t pears-border pt-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                >
                  <PenLine className="h-4 w-4" />
                  {submitting
                    ? statusLabel
                    : isJa
                      ? 'ドキュメントスタジオを開く'
                      : 'Open Writing & Provenance Studio'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <LiveRecorder
              onSaved={(note) => setRecentNotes((prev) => [note, ...prev].slice(0, 4))}
            />
          )}
        </div>

        {/* Recent Notes — Only shown when notes exist */}
        {recentNotes.length > 0 && (
          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                <BookMarked className="h-3 w-3" /> {copy.home.recentNotes}
              </span>
              <Link
                href="/app/notes"
                className="text-xs font-medium pears-text-muted hover:underline"
              >
                {copy.home.allNotes}
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recentNotes.map((note) => (
                <Link
                  key={note.id}
                  href={`/app/workspace/${encodeURIComponent(note.id)}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border pears-border pears-card px-4 py-3 transition-colors hover:border-gray-300"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold pears-text">{note.title}</p>
                      {note.capturedOn === 'android' && (
                        <span className="flex-shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                          Mobile
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] pears-text-muted">
                      <span className="capitalize">{note.sourceType.replace('_', ' ')}</span>
                      {note.lostTrackMarkers?.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-amber-700">
                            {note.lostTrackMarkers.length} recap
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <Clock className="h-2.5 w-2.5" />
                      <span>{new Date(note.updatedAt).toLocaleDateString()}</span>
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 flex-shrink-0 pears-text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export function CaptureHome() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center pears-bg text-xs pears-text-muted">
          Loading…
        </div>
      }
    >
      <CaptureHomeInner />
    </Suspense>
  );
}
