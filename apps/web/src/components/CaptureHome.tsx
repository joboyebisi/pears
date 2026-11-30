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
  FileText,
  FileUp,
  PenLine,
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

function CaptureHomeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { copy, locale } = useAccessibility();
  const isJa = locale === 'ja';
  const initialTab = searchParams.get('tab') === 'record' ? 'record' : 'capture';

  const [activeTab, setActiveTab] = useState<'capture' | 'record'>(initialTab);
  const [inputValue, setInputValue] = useState('');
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

  const handleOpenWritingStudio = async () => {
    setSubmitting(true);
    setStatusLabel(isJa ? 'ドキュメントスタジオを起動中…' : 'Opening calm writing studio…');
    try {
      await openMaterialInWorkspace({
        title: isJa ? '新しいレポート・課題ドキュメント' : 'New Study Document',
        sourceType: 'text',
        content: '',
        queryString: 'panel=doc',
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

  return (
    <div className="flex min-h-screen flex-col pears-bg pears-text">
      <Navbar />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 pb-16 pt-24 sm:px-6">
        <div className="mb-8 flex flex-col items-center text-center">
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

        {/* Minimal 2-Mode Switcher */}
        <div className="mb-5 flex justify-center">
          <div className="inline-flex rounded-xl border pears-border pears-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab('capture')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'capture'
                  ? 'bg-gray-900 text-white shadow-xs'
                  : 'pears-text-muted hover:opacity-100'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              {copy.home.tabCapture}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('record')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'record'
                  ? 'bg-gray-900 text-white shadow-xs'
                  : 'pears-text-muted hover:opacity-100'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {copy.home.tabRecord}
            </button>
          </div>
        </div>

        {/* Single Clean Capture Surface */}
        <div className="rounded-2xl border pears-border pears-card p-4 shadow-sm sm:p-5">
          {activeTab === 'capture' ? (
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

              <div className="flex items-center justify-between border-t pears-border pt-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text-body transition-colors hover:border-gray-300">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>{submitting ? copy.home.readingFile : copy.home.uploadFile}</span>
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {submitting ? statusLabel || copy.home.opening : copy.home.start}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          ) : (
            <LiveRecorder
              onSaved={(note) => setRecentNotes((prev) => [note, ...prev].slice(0, 4))}
            />
          )}
        </div>

        {/* Quick-Start Prompt Chips (Self-Service PDF Adaptation & Calm Writing with Provenance) */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border pears-border pears-card px-4 py-2 text-sm font-medium pears-text-body shadow-2xs transition-colors hover:border-gray-900 hover:pears-text">
            <FileUp className="h-4 w-4 pears-text-muted" />
            <span>
              {isJa ? '講義PDFを自分の形式に変換' : 'Adapt a PDF / Lecture Slides'}
            </span>
            <input
              type="file"
              accept=".pdf"
              disabled={submitting}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleOpenWritingStudio()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border pears-border pears-card px-4 py-2 text-sm font-medium pears-text-body shadow-2xs transition-colors hover:border-gray-900 hover:pears-text disabled:opacity-45"
          >
            <PenLine className="h-4 w-4 pears-text-muted" />
            <span>
              {isJa ? '作成証明つきドキュメントを書く' : 'Write Doc with Provenance'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab((t) => (t === 'record' ? 'capture' : 'record'))}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border pears-border pears-surface px-4 py-2 text-sm font-medium pears-text-body transition-colors hover:border-gray-900 hover:pears-text"
          >
            <Mic className="h-4 w-4 pears-text-muted" />
            <span>
              {activeTab === 'record'
                ? isJa
                  ? '教材入力に戻る'
                  : 'Back to Material Input'
                : isJa
                  ? 'ライブ講義を録音'
                  : 'Record Live Lecture'}
            </span>
          </button>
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
