'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Mic,
  ArrowRight,
  Trash2,
  CloudUpload,
  CheckCircle2,
  Play,
  BookMarked,
  AlertCircle,
  Calendar,
  Folder,
  Tag,
} from 'lucide-react';
import { estimateTokenCount, type LocalNote } from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { AuthModal } from '@/components/AuthModal';
import {
  deleteLocalNote,
  getLocalAudioBlob,
  listLocalNotes,
  saveLocalFileBlob,
  saveLocalNote,
  saveWorkspaceSession,
  syncNoteToCloud,
} from '@/lib/storage/local-vault';
import { useAuth } from '@/lib/firebase/auth-context';
import { parsePdfFile } from '@/lib/ingest/pdf-client';

export default function NotesVaultPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [query, setQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<string>('All');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState('');
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const loadNotes = async () => {
    const all = await listLocalNotes();
    setNotes(all);
  };

  useEffect(() => {
    if (user) {
      void loadNotes();
    } else {
      setNotes([]);
    }
  }, [user]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Dynamic quiet Course Folders (e.g. BIO 101, PSYC 204, Lecture)
  const courseFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      const tag = (n.courseTag || 'General').trim() || 'General';
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const filtered = notes.filter((n) => {
    const tag = (n.courseTag || 'General').trim() || 'General';
    if (selectedCourse !== 'All' && tag !== selectedCourse) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      n.title.toLowerCase().includes(q) ||
      n.transcriptText.toLowerCase().includes(q) ||
      tag.toLowerCase().includes(q)
    );
  });

  const handlePlayAudio = async (noteId: string) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const blob = await getLocalAudioBlob(noteId);
    if (!blob) return;
    setAudioUrl(URL.createObjectURL(blob));
    setPlayingNoteId(noteId);
  };

  const handleSync = async (note: LocalNote) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setSyncingId(note.id);
    await syncNoteToCloud(note);
    await loadNotes();
    setSyncingId(null);
  };

  const handleSaveCourseTag = async (note: LocalNote) => {
    const clean = tagDraft.trim().slice(0, 40) || 'General';
    const updated: LocalNote = {
      ...note,
      courseTag: clean,
      updatedAt: new Date().toISOString(),
    };
    await saveLocalNote(updated);
    if (user) void syncNoteToCloud(updated);
    setEditingTagId(null);
    await loadNotes();
  };

  const handleSyllabusUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      setAuthModalOpen(true);
      e.target.value = '';
      return;
    }

    setUploadingSyllabus(true);
    setUploadError('');

    try {
      const id = `syl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

      let extractedText = '';
      let docTitle = file.name.replace(/\.[^.]+$/, '');

      if (isPdf) {
        const parsed = await parsePdfFile(file);
        extractedText = parsed.extractedText;
        if (parsed.title) docTitle = parsed.title;
      } else {
        extractedText = (await file.text()).slice(0, 60000);
      }

      const courseMatch = `${file.name} ${extractedText.slice(0, 600)}`.match(
        /\b([A-Za-z]{2,4}[-_\s]?\d{3})\b/
      );
      const courseTag = courseMatch
        ? courseMatch[1].replace(/[-_]/g, ' ').toUpperCase()
        : 'Syllabus';

      await saveLocalFileBlob(id, file, file.name);

      const note: LocalNote = {
        id,
        title: docTitle,
        sourceType: isPdf ? 'pdf' : 'assignment',
        courseTag,
        sourceUrl: '',
        durationSeconds: 0,
        transcriptText:
          extractedText.length > 40
            ? extractedText.slice(0, 80000)
            : `Uploaded syllabus: "${file.name}". Extract all deadlines and weekly study steps.`,
        segments: [],
        summaryHeadline: `${courseTag} Syllabus`,
        summaryBullets: [],
        keyTerms: [],
        lostTrackMarkers: [],
        hasLocalAudio: false,
        syncStatus: 'local_only',
        tokenCountEstimate: estimateTokenCount(extractedText),
        lastInferenceSource: 'none',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveLocalNote(note);
      await saveWorkspaceSession({
        id,
        noteId: id,
        title: note.title,
        sourceType: note.sourceType,
        hasLocalFile: true,
        localFileMime: file.type,
        localFileName: file.name,
        content: note.transcriptText,
        messages: [],
        artifacts: [],
        updatedAt: nowIso,
      });
      void syncNoteToCloud(note);

      router.push(`/app/workspace/${encodeURIComponent(id)}?autoFormat=syllabus`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not parse syllabus file.');
      setUploadingSyllabus(false);
    } finally {
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    await deleteLocalNote(id);
    await loadNotes();
  };

  return (
    <div className="min-h-screen pears-bg pears-text">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-24 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
              <BookMarked className="h-3.5 w-3.5" /> Saved Courses & Recordings
            </p>
            <h1 className="text-3xl font-semibold tracking-tight pears-text">Notes Vault</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border pears-border pears-card px-3.5 py-2 text-xs font-medium pears-text-body hover:border-gray-400">
              <Calendar className="h-3.5 w-3.5" />
              <span>{uploadingSyllabus ? 'Parsing syllabus…' : 'Upload Syllabus'}</span>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                disabled={uploadingSyllabus}
                onChange={handleSyllabusUpload}
                className="hidden"
              />
            </label>

            <Link
              href="/?tab=record"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-gray-800"
            >
              <Mic className="h-3.5 w-3.5" />
              Record Lecture
            </Link>
          </div>
        </div>

        {uploadError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {uploadError}
          </div>
        )}

        {/* Auth Gate: Guest Mode Explores Freely, Sign In Required to Save/Access Notes Vault */}
        {!authLoading && !user ? (
          <div className="rounded-2xl border pears-border pears-card p-10 text-center shadow-xs">
            <BookMarked className="mx-auto mb-3 h-7 w-7 pears-text" />
            <h2 className="text-lg font-semibold pears-text">
              Sign in to save & view your Notes Vault
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed pears-text-muted">
              You can explore Pears in guest mode anytime, and sign in with Google or Email to
              organize course folders, extract syllabus calendars, and keep your work synced.
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-gray-800"
            >
              Sign in or Create Account <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
          </div>
        ) : (
          <>
            {/* Quiet Course Folder Pills */}
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCourse('All')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedCourse === 'All'
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'pears-border pears-card pears-text-body hover:border-gray-400'
                }`}
              >
                <Folder className="h-3 w-3" />
                All ({notes.length})
              </button>
              {courseFolders.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedCourse(tag)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCourse === tag
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'pears-border pears-card pears-text-body hover:border-gray-400'
                  }`}
                >
                  <span>{tag}</span>
                  <span className="opacity-60">{count}</span>
                </button>
              ))}
            </div>

            {/* Clean Search */}
            <div className="relative mb-6">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 pears-text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles, transcripts, or course folders (e.g. BIO 101)..."
                className="w-full rounded-xl border pears-border pears-card py-2.5 pl-10 pr-4 text-sm pears-text focus:border-gray-900 focus:outline-none"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed pears-border p-12 text-center">
                <p className="text-sm font-medium pears-text">No saved notes in this folder yet</p>
                <p className="mt-1 text-xs pears-text-muted">
                  Capture a YouTube lecture, upload a syllabus, or record live to start your course
                  vault.
                </p>
                <Link
                  href="/"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white"
                >
                  Start Capturing <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filtered.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-2xl border pears-border pears-card p-5 transition-shadow hover:shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] pears-text-muted">
                          {editingTagId === note.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSaveCourseTag(note);
                              }}
                              className="inline-flex items-center gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={tagDraft}
                                onChange={(e) => setTagDraft(e.target.value)}
                                placeholder="e.g. BIO 101"
                                className="w-28 rounded-md border pears-border pears-bg px-2 py-0.5 text-[11px] pears-text focus:border-gray-900 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="rounded bg-gray-900 px-2 py-0.5 text-[10px] font-medium text-white"
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTagId(note.id);
                                setTagDraft(note.courseTag || 'General');
                              }}
                              title="Click to assign course folder (e.g. BIO 101)"
                              className="inline-flex items-center gap-1 rounded-md border pears-border pears-surface px-2 py-0.5 font-medium pears-text hover:border-gray-400"
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {note.courseTag || 'General'}
                            </button>
                          )}

                          <span className="capitalize">{note.sourceType.replace('_', ' ')}</span>
                          <span>·</span>
                          <span>{new Date(note.updatedAt).toLocaleDateString()}</span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              note.syncStatus === 'synced'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'pears-surface pears-text-muted'
                            }`}
                          >
                            {note.syncStatus === 'synced' ? (
                              <>
                                <CheckCircle2 className="h-2.5 w-2.5" /> Synced
                              </>
                            ) : (
                              'Local'
                            )}
                          </span>
                        </div>

                        <h2 className="text-base font-semibold pears-text">{note.title}</h2>

                        {note.summaryBullets.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-xs pears-text-body">
                            {note.summaryBullets.slice(0, 3).map((b, i) => (
                              <li key={i} className="flex gap-2">
                                <span className="text-gray-400">•</span>
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="line-clamp-2 text-xs pears-text-muted">
                            {note.transcriptText}
                          </p>
                        )}

                        {note.lostTrackMarkers.length > 0 && (
                          <p className="inline-flex items-center gap-1 pt-1 text-[11px] font-medium text-amber-700">
                            <AlertCircle className="h-3 w-3" />
                            {note.lostTrackMarkers.length} catch-up marker(s)
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0">
                        {note.hasLocalAudio && (
                          <button
                            type="button"
                            onClick={() => void handlePlayAudio(note.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-2 text-xs font-medium pears-text-body hover:opacity-80"
                          >
                            <Play className="h-3.5 w-3.5" /> Audio
                          </button>
                        )}

                        {note.syncStatus !== 'synced' && (
                          <button
                            type="button"
                            onClick={() => void handleSync(note)}
                            disabled={syncingId === note.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border pears-border px-3 py-2 text-xs font-medium pears-text-muted hover:opacity-80 disabled:opacity-50"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            {syncingId === note.id ? 'Syncing…' : 'Sync'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleDelete(note.id)}
                          aria-label={`Delete ${note.title}`}
                          className="rounded-lg border pears-border p-2 pears-text-muted hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        <Link
                          href={`/app/workspace/${encodeURIComponent(note.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-gray-800"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>

                    {playingNoteId === note.id && audioUrl && (
                      <div className="mt-4 border-t pears-border pt-3">
                        <audio controls src={audioUrl} className="h-9 w-full" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
