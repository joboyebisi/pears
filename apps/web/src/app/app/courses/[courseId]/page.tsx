'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  MessageSquareText,
  ClipboardCheck,
  BarChart3,
  Upload,
  Mic,
  MicOff,
  Send,
  ThumbsUp,
  CheckCircle2,
  ShieldCheck,
  EyeOff,
  User as UserIcon,
  Copy,
  Check,
  ArrowRight,
  Wand2,
  Languages,
} from 'lucide-react';
import {
  estimateTokenCount,
  type AssignmentSubmission,
  type CohortAdaptedBrief,
  type CohortPassportInsights,
  type Course,
  type CourseAssignment,
  type CourseQuestion,
  type CourseTopic,
  type QuestionTiming,
} from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { parsePdfFile } from '@/lib/ingest/pdf-client';
import {
  runAssignmentScaffolderAgent,
  runCohortMaterialAdapterAgent,
  runLecturerReplyAgent,
  runQuestionPolisherAgent,
  type PolishedQuestionResult,
} from '@/lib/ai/course-agents';
import {
  saveLocalNote,
  saveWorkspaceSession,
  syncNoteToCloud,
} from '@/lib/storage/local-vault';
import { ADJUSTMENT_META, PASSPORT_FORMAT_OPTIONS } from '@/lib/passport/labels';

interface CourseDetailPayload {
  course: Course;
  cohortInsights: CohortPassportInsights | null;
  topics: CourseTopic[];
  questions: CourseQuestion[];
  assignments: CourseAssignment[];
  submissions: AssignmentSubmission[];
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function CourseDetailPage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const courseId = decodeURIComponent(params?.courseId || '');
  const { user, getAuthHeaders } = useAuth();
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';

  const [data, setData] = useState<CourseDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'topics' | 'qa' | 'assignments' | 'insights'>('topics');
  const [copiedJoin, setCopiedJoin] = useState(false);

  // Lecturer Topic Upload + Cohort Adaptation Agent
  const [topicTitle, setTopicTitle] = useState('');
  const [topicWeek, setTopicWeek] = useState('Week 1');
  const [topicRaw, setTopicRaw] = useState('');
  const [topicFileName, setTopicFileName] = useState('');
  const [topicSourceType, setTopicSourceType] = useState<'notes' | 'pdf' | 'slides'>('notes');
  const [adaptedPreview, setAdaptedPreview] = useState<CohortAdaptedBrief | null>(null);
  const [adaptingTopic, setAdaptingTopic] = useState(false);
  const [savingTopic, setSavingTopic] = useState(false);

  // Low-Anxiety Multilingual Q&A Composer
  const [qTiming, setQTiming] = useState<QuestionTiming>('after_lecture');
  const [qTopicId, setQTopicId] = useState('');
  const [qAnonymous, setQAnonymous] = useState(true);
  const [qDraft, setQDraft] = useState('');
  const [qInputMode, setQInputMode] = useState<'text' | 'voice' | 'guided_chip'>('text');
  const [qListening, setQListening] = useState(false);
  const [polishingQ, setPolishingQ] = useState(false);
  const [polishedQ, setPolishedQ] = useState<PolishedQuestionResult | null>(null);
  const [submittingQ, setSubmittingQ] = useState(false);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);

  // Lecturer Reply State
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyBusyId, setReplyBusyId] = useState<string | null>(null);

  // Assignments & Submissions
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDue, setAsgDue] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgStarter, setAsgStarter] = useState('');
  const [asgSteps, setAsgSteps] = useState<string[]>([]);
  const [scaffoldingAsg, setScaffoldingAsg] = useState(false);
  const [savingAsg, setSavingAsg] = useState(false);

  const [subOpenId, setSubOpenId] = useState<string | null>(null);
  const [subFormat, setSubFormat] = useState<'text' | 'pdf_notes' | 'checklist'>('text');
  const [subContent, setSubContent] = useState('');
  const [subFileName, setSubFileName] = useState('');
  const [submittingAsg, setSubmittingAsg] = useState(false);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const loadCourse = useCallback(async () => {
    const headers = await getAuthHeaders();
    if (!headers || !courseId) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, { headers });
      const json = (await res.json()) as CourseDetailPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not load course.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load course.');
    } finally {
      setLoading(false);
    }
  }, [courseId, getAuthHeaders]);

  useEffect(() => {
    if (user) void loadCourse();
  }, [user, loadCourse]);

  const isLecturer = data?.course.myRole === 'lecturer';

  // --- Lecturer: Upload PDF into Topic Draft ---
  const handleTopicPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdaptingTopic(true);
    try {
      const parsed = await parsePdfFile(file);
      setTopicFileName(file.name);
      setTopicSourceType('pdf');
      if (!topicTitle) setTopicTitle(parsed.title);
      setTopicRaw(parsed.extractedText);
    } finally {
      setAdaptingTopic(false);
      e.target.value = '';
    }
  };

  // --- Lecturer: Run CohortMaterialAdapterAgent ---
  const handleAdaptTopicForCohort = async () => {
    if (!data || !topicRaw.trim()) return;
    setAdaptingTopic(true);
    try {
      const res = await runCohortMaterialAdapterAgent({
        role: 'lecturer',
        courseTitle: data.course.title,
        topicTitle: topicTitle || 'Lecture Topic',
        rawContent: topicRaw,
        teachingLanguage: data.course.teachingLanguage,
        cohortInsights: data.cohortInsights || {
          enrolledCount: 0,
          sharedPassportCount: 0,
          topAdjustments: [],
          topFormats: [],
          communicationPrefs: [],
        },
      });
      setAdaptedPreview(res.brief);
    } finally {
      setAdaptingTopic(false);
    }
  };

  const handlePublishTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicTitle.trim() || !topicRaw.trim()) return;
    setSavingTopic(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/topics`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: topicTitle,
          weekLabel: topicWeek,
          sourceType: topicSourceType,
          fileName: topicFileName || undefined,
          rawContent: topicRaw,
          adaptedCohortBrief: adaptedPreview || undefined,
        }),
      });
      if (res.ok) {
        setTopicTitle('');
        setTopicRaw('');
        setTopicFileName('');
        setAdaptedPreview(null);
        await loadCourse();
      }
    } finally {
      setSavingTopic(false);
    }
  };

  // --- Student: Open any Lecturer Topic or Assignment right inside their personal Multi-Format Workspace! ---
  const openMaterialInPersonalWorkspace = async (title: string, content: string, sourceType: 'pdf' | 'text' | 'assignment') => {
    if (!data) return;
    const id = `crs_${courseId.slice(-5)}_${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    const note = {
      id,
      title: `${data.course.code}: ${title}`.slice(0, 180),
      sourceType,
      courseTag: data.course.code,
      capturedOn: 'web' as const,
      sourceUrl: '',
      durationSeconds: 0,
      transcriptText: content,
      segments: [],
      summaryHeadline: title,
      summaryBullets: [],
      keyTerms: [],
      lostTrackMarkers: [],
      hasLocalAudio: false,
      syncStatus: 'local_only' as const,
      tokenCountEstimate: estimateTokenCount(content),
      lastInferenceSource: 'none' as const,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveLocalNote(note);
    await saveWorkspaceSession({
      id,
      noteId: id,
      title: note.title,
      sourceType,
      content,
      messages: [],
      artifacts: [],
      updatedAt: nowIso,
    });
    void syncNoteToCloud(note);
    router.push(`/app/workspace/${encodeURIComponent(id)}`);
  };

  // --- Student: Voice Input for Low-Anxiety Questions ---
  const toggleQuestionVoice = () => {
    if (qListening) {
      speechRef.current?.stop();
      setQListening(false);
      return;
    }
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;
    if (!SpeechCtor) return;
    const rec = new SpeechCtor();
    rec.lang = isJa ? 'ja-JP' : 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const spoken = e.results[0]?.[0]?.transcript || '';
      if (spoken) {
        setQDraft((prev) => `${prev ? `${prev} ` : ''}${spoken}`);
        setQInputMode('voice');
      }
    };
    rec.onend = () => setQListening(false);
    rec.start();
    speechRef.current = rec;
    setQListening(true);
  };

  // --- Student: Run QuestionPolisherAgent (Clarify + Translate + Back-Translate!) ---
  const handlePolishQuestion = async () => {
    if (!data || !qDraft.trim()) return;
    setPolishingQ(true);
    try {
      const topicObj = data.topics.find((t) => t.id === qTopicId);
      const res = await runQuestionPolisherAgent({
        role: isLecturer ? 'lecturer' : 'student',
        rawText: qDraft,
        courseTitle: data.course.title,
        topicTitle: topicObj?.title,
        teachingLanguage: data.course.teachingLanguage,
        studentUiLanguage: locale,
        timing: qTiming,
      });
      setPolishedQ(res);
    } finally {
      setPolishingQ(false);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !qDraft.trim()) return;
    setSubmittingQ(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const topicObj = data.topics.find((t) => t.id === qTopicId);
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/questions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topicId: topicObj?.id,
          topicTitle: topicObj?.title,
          timing: qTiming,
          isAnonymous: qAnonymous,
          originalText: qDraft.trim(),
          originalLanguage: polishedQ?.detectedLanguage || locale,
          polishedText: polishedQ?.polishedQuestion,
          backTranslation: polishedQ?.backTranslation,
          inputMode: qInputMode,
        }),
      });
      if (res.ok) {
        setQDraft('');
        setPolishedQ(null);
        setQInputMode('text');
        await loadCourse();
      }
    } finally {
      setSubmittingQ(false);
    }
  };

  const handleUpvote = async (questionId: string) => {
    const headers = await getAuthHeaders();
    if (!headers) return;
    await fetch(`/api/courses/${encodeURIComponent(courseId)}/questions`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ action: 'upvote', questionId }),
    });
    await loadCourse();
  };

  const handleSendLecturerReply = async (q: CourseQuestion, useAiClarity: boolean) => {
    const draft = (replyDrafts[q.id] || '').trim();
    if (!draft || !data) return;
    setReplyBusyId(q.id);
    try {
      let finalReply = draft;
      let translatedReply = '';
      if (useAiClarity) {
        const aiRes = await runLecturerReplyAgent({
          role: 'lecturer',
          questionText: q.polishedText || q.originalText,
          draftReply: draft,
          teachingLanguage: data.course.teachingLanguage,
          studentOriginalLanguage: q.originalLanguage,
        });
        finalReply = aiRes.calmReply;
        translatedReply = aiRes.translatedReply;
      }
      const headers = await getAuthHeaders();
      if (!headers) return;
      await fetch(`/api/courses/${encodeURIComponent(courseId)}/questions`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          action: 'reply',
          questionId: q.id,
          lecturerReply: finalReply,
          lecturerReplyTranslated: translatedReply || undefined,
        }),
      });
      setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
      await loadCourse();
    } finally {
      setReplyBusyId(null);
    }
  };

  // --- Lecturer: Scaffold & Create Assignment ---
  const handleScaffoldAssignment = async () => {
    if (!asgTitle.trim() || !asgInstructions.trim() || !data) return;
    setScaffoldingAsg(true);
    try {
      const res = await runAssignmentScaffolderAgent({
        role: 'lecturer',
        title: asgTitle,
        instructions: asgInstructions,
        language: data.course.teachingLanguage,
      });
      setAsgStarter(res.firstFiveMinStarter);
      setAsgSteps(res.starterSteps);
    } finally {
      setScaffoldingAsg(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgTitle.trim() || !asgInstructions.trim()) return;
    setSavingAsg(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/assignments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: asgTitle,
          dueDateIso: asgDue,
          instructions: asgInstructions,
          firstFiveMinStarter: asgStarter,
          starterSteps: asgSteps,
        }),
      });
      if (res.ok) {
        setAsgTitle('');
        setAsgDue('');
        setAsgInstructions('');
        setAsgStarter('');
        setAsgSteps([]);
        await loadCourse();
      }
    } finally {
      setSavingAsg(false);
    }
  };

  const handleSubmissionPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmittingAsg(true);
    try {
      const parsed = await parsePdfFile(file);
      setSubFormat('pdf_notes');
      setSubFileName(file.name);
      setSubContent(parsed.extractedText);
    } finally {
      setSubmittingAsg(false);
      e.target.value = '';
    }
  };

  const handleSubmitAssignment = async (assignmentId: string) => {
    if (!subContent.trim()) return;
    setSubmittingAsg(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          assignmentId,
          format: subFormat,
          content: subContent,
          fileName: subFileName || undefined,
        }),
      });
      if (res.ok) {
        setSubOpenId(null);
        setSubContent('');
        setSubFileName('');
        await loadCourse();
      }
    } finally {
      setSubmittingAsg(false);
    }
  };

  const handleReviewSubmission = async (submissionId: string) => {
    const fb = (feedbackDrafts[submissionId] || '').trim();
    if (!fb) return;
    const headers = await getAuthHeaders();
    if (!headers) return;
    await fetch(`/api/courses/${encodeURIComponent(courseId)}/submissions`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ submissionId, lecturerFeedback: fb }),
    });
    setFeedbackDrafts((prev) => ({ ...prev, [submissionId]: '' }));
    await loadCourse();
  };

  return (
    <div className="min-h-screen pears-bg pears-text">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-24 sm:px-6">
        <Link
          href="/app/courses"
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium pears-text-muted hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {isJa ? 'コース一覧へ戻る' : 'All Courses'}
        </Link>

        {loading ? (
          <p className="text-xs pears-text-muted">{isJa ? '読み込み中…' : 'Loading course…'}</p>
        ) : error || !data ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-700">
            {error || 'Course not found.'}
          </div>
        ) : (
          <>
            {/* Course Hero Header */}
            <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border pears-border pears-card p-6 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-gray-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {data.course.code}
                  </span>
                  <span className="rounded-full border pears-border pears-surface px-2.5 py-0.5 text-[10px] font-medium pears-text-muted">
                    {data.course.teachingLanguage === 'ja' ? '開講言語: 日本語' : 'Taught in English'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    {data.course.sharedPassportCount}{' '}
                    {isJa ? '件のパスポート共有' : 'Shared Passports'}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight pears-text">
                  {data.course.title}
                </h1>
                <p className="mt-0.5 text-xs pears-text-muted">
                  {data.course.institution || data.course.term} · {data.course.lecturerName}
                </p>
              </div>

              {isLecturer && (
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <span className="text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
                    {isJa ? '学生用 参加コード' : 'Student Join Code'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(data.course.joinCode);
                      setCopiedJoin(true);
                      setTimeout(() => setCopiedJoin(false), 1800);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border pears-border pears-surface px-3.5 py-2 font-mono text-sm font-bold pears-text hover:border-gray-400"
                  >
                    {data.course.joinCode}
                    {copiedJoin ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 pears-text-muted" />
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Clean Navigation Tabs */}
            <div className="mb-6 flex flex-wrap gap-1.5 rounded-xl border pears-border pears-surface p-1">
              {[
                {
                  id: 'topics' as const,
                  label: isJa ? `講義資料 (${data.topics.length})` : `Topics & Slides (${data.topics.length})`,
                  icon: BookOpen,
                },
                {
                  id: 'qa' as const,
                  label: isJa ? `質問・フィードバック (${data.questions.length})` : `Q&A & Feedback (${data.questions.length})`,
                  icon: MessageSquareText,
                },
                {
                  id: 'assignments' as const,
                  label: isJa ? `課題・提出 (${data.assignments.length})` : `Assignments (${data.assignments.length})`,
                  icon: ClipboardCheck,
                },
                ...(isLecturer
                  ? [
                      {
                        id: 'insights' as const,
                        label: isJa ? 'クラスのパスポート傾向' : 'Cohort Passports',
                        icon: BarChart3,
                      },
                    ]
                  : []),
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                      tab === t.id ? 'bg-gray-900 text-white' : 'pears-text-muted hover:opacity-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* =============================================================== */}
            {/* TAB 1: TOPICS & LECTURER SLIDES (COHORT AI ADAPTATION!)         */}
            {/* =============================================================== */}
            {tab === 'topics' && (
              <div className="space-y-6">
                {isLecturer && (
                  <form
                    onSubmit={handlePublishTopic}
                    className="rounded-2xl border pears-border pears-card p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold pears-text">
                          {isJa
                            ? '講義スライド・資料を公開（クラス傾向に自動最適化）'
                            : 'Publish Topic Slides / Notes (With Cohort AI Adaptation)'}
                        </h2>
                        <p className="text-xs pears-text-muted">
                          {isJa
                            ? 'PDFを添付するか本文を貼り付け、AIで履修学生のパスポート傾向に合わせた事前プレビューを生成できます。'
                            : 'Upload a slide PDF or paste notes — CohortMaterialAdapterAgent tailors a 2-minute preview, glossary, and step guide to your class passports.'}
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-400">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{topicFileName || (isJa ? 'PDFを添付' : 'Upload Slide PDF')}</span>
                        <input type="file" accept=".pdf" onChange={handleTopicPdf} className="hidden" />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={topicWeek}
                        onChange={(e) => setTopicWeek(e.target.value)}
                        placeholder="Week 1"
                        className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={topicTitle}
                        onChange={(e) => setTopicTitle(e.target.value)}
                        placeholder={isJa ? 'トピック名（例：第3回 固有値分解）' : 'Topic Title (e.g. Eigenvalue Decomposition)'}
                        className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none sm:col-span-2"
                      />
                    </div>

                    <textarea
                      rows={4}
                      required
                      value={topicRaw}
                      onChange={(e) => setTopicRaw(e.target.value)}
                      placeholder={
                        isJa
                          ? '講義ノートやスライドのテキストを貼り付け（または上のPDFボタンで自動抽出）…'
                          : 'Paste teaching notes / slide text (or upload a PDF above to auto-extract [Page N] text)…'
                      }
                      className="w-full rounded-xl border pears-border pears-bg p-3 text-xs leading-relaxed pears-text focus:border-gray-900 focus:outline-none"
                    />

                    {adaptedPreview && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs space-y-2 text-emerald-950">
                        <p className="font-semibold text-emerald-800">
                          {isJa ? 'クラス向けAI最適化プレビュー' : 'Cohort-Adapted Preview Ready'} ·{' '}
                          <span className="font-normal">{adaptedPreview.cohortTailoringNote}</span>
                        </p>
                        <p>{adaptedPreview.preLecturePreview}</p>
                        {adaptedPreview.stepByStepGuide.length > 0 && (
                          <ol className="list-decimal pl-5 space-y-0.5 text-[11px]">
                            {adaptedPreview.stepByStepGuide.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={adaptingTopic || !topicRaw.trim()}
                        onClick={() => void handleAdaptTopicForCohort()}
                        className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-4 py-2 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        {adaptingTopic
                          ? isJa
                            ? 'AI最適化中…'
                            : 'Adapting for Cohort…'
                          : isJa
                            ? 'クラスの傾向に合わせてAI最適化'
                            : 'Adapt for This Cohort (AI)'}
                      </button>
                      <button
                        type="submit"
                        disabled={savingTopic || !topicTitle.trim() || !topicRaw.trim()}
                        className="rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                      >
                        {savingTopic
                          ? isJa
                            ? '公開中…'
                            : 'Publishing…'
                          : isJa
                            ? '学生に公開'
                            : 'Publish Topic'}
                      </button>
                    </div>
                  </form>
                )}

                {data.topics.length === 0 ? (
                  <div className="rounded-2xl border border-dashed pears-border p-10 text-center text-xs pears-text-muted">
                    {isJa
                      ? 'まだ講義資料が公開されていません。'
                      : 'No lecture topics published yet.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.topics.map((topic) => (
                      <div key={topic.id} className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div>
                            <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-gray-700">
                              {topic.weekLabel}
                            </span>
                            <h3 className="mt-1.5 text-base font-semibold pears-text">
                              {topic.title}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void openMaterialInPersonalWorkspace(
                                topic.title,
                                topic.rawContent,
                                topic.sourceType === 'pdf' ? 'pdf' : 'text'
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
                          >
                            {isJa ? '自分の形式で学ぶ（ワークスペース）' : 'Open & Adapt in My Workspace'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {topic.adaptedCohortBrief ? (
                          <div className="rounded-xl border pears-border pears-surface p-4 text-xs space-y-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                              {isJa ? '2分間の講義前プレビュー（AI最適化）' : '2-Minute Pre-Lecture Preview (Cohort-Adapted)'}
                            </p>
                            <p className="leading-relaxed pears-text-body">
                              {topic.adaptedCohortBrief.preLecturePreview}
                            </p>
                            {topic.adaptedCohortBrief.keyTerms.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {topic.adaptedCohortBrief.keyTerms.slice(0, 6).map((kt, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-lg border pears-border pears-card px-2 py-1 text-[11px]"
                                  >
                                    <strong className="pears-text">{kt.term}:</strong>{' '}
                                    <span className="pears-text-muted">{kt.simpleMeaning}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="line-clamp-3 text-xs leading-relaxed pears-text-muted">
                            {topic.rawContent}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* =============================================================== */}
            {/* TAB 2: LOW-ANXIETY ANONYMOUS MULTILINGUAL Q&A & FEEDBACK        */}
            {/* =============================================================== */}
            {tab === 'qa' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSubmitQuestion}
                  className="rounded-2xl border pears-border pears-card p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold pears-text">
                        {isJa
                          ? '講義前後の質問・フィードバック（匿名・多言語対応）'
                          : 'Low-Anxiety Pre/Post-Lecture Questions & Feedback'}
                      </h2>
                      <p className="text-xs pears-text-muted">
                        {isJa
                          ? '母語のまま入力または音声入力してもOK。AIが意図を保ったまま講義言語へ丁寧に整え、逆翻訳で確認してから送信できます。'
                          : 'Write or speak in any language. Ask anonymously without peer pressure — Pears AI polishes & translates while showing you a back-translation first.'}
                      </p>
                    </div>
                  </div>

                  {/* Timing + Anonymity + Topic Select */}
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        ['before_lecture', isJa ? '講義前の質問' : 'Before Lecture'],
                        ['after_lecture', isJa ? '講義後の質問' : 'After Lecture'],
                        ['feedback', isJa ? '講義フィードバック' : 'Lecture Feedback'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setQTiming(id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          qTiming === id
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'pears-border pears-surface pears-text-body'
                        }`}
                      >
                        {label}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setQAnonymous((v) => !v)}
                      className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        qAnonymous
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'pears-border pears-surface pears-text-body'
                      }`}
                    >
                      {qAnonymous ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          {isJa ? '匿名で送信（名前非公開）' : 'Anonymous (Identity Hidden)'}
                        </>
                      ) : (
                        <>
                          <UserIcon className="h-3.5 w-3.5" />
                          {isJa ? '実名で送信' : 'Ask with My Name'}
                        </>
                      )}
                    </button>
                  </div>

                  {/* Guided Low-Friction Prompt Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {(isJa
                      ? [
                          'この概念の具体例を1つ追加していただけますか？',
                          '数式の変形ステップをもう少しゆっくり解説してほしいです。',
                          '課題の最初の進め方を確認したいです。',
                        ]
                      : [
                          'Could you walk through one concrete worked example of this?',
                          'I lost track during the derivation step — could you clarify?',
                          'Could you confirm the first step for this week’s lab/assignment?',
                        ]
                    ).map((promptChip) => (
                      <button
                        key={promptChip}
                        type="button"
                        onClick={() => {
                          setQDraft(promptChip);
                          setQInputMode('guided_chip');
                        }}
                        className="rounded-full border pears-border pears-surface px-3 py-1 text-[11px] pears-text-body hover:border-gray-400"
                      >
                        {promptChip}
                      </button>
                    ))}
                  </div>

                  {data.topics.length > 0 && (
                    <select
                      value={qTopicId}
                      onChange={(e) => setQTopicId(e.target.value)}
                      className="rounded-xl border pears-border pears-bg px-3 py-1.5 text-xs pears-text"
                    >
                      <option value="">
                        {isJa ? '関連トピックを選択（任意）' : 'Link to a topic (optional)'}
                      </option>
                      {data.topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.weekLabel}: {t.title}
                        </option>
                      ))}
                    </select>
                  )}

                  <textarea
                    rows={3}
                    required
                    value={qDraft}
                    onChange={(e) => {
                      setQDraft(e.target.value);
                      setPolishedQ(null);
                    }}
                    placeholder={
                      isJa
                        ? 'どんな短いメモでも、日本語・英語・母語のままでも入力できます…'
                        : 'Type in English, Japanese, or your first language — rough notes are totally fine…'
                    }
                    className="w-full rounded-xl border pears-border pears-bg p-3 text-xs leading-relaxed pears-text focus:border-gray-900 focus:outline-none"
                  />

                  {/* AI-Polished & Back-Translated Preview */}
                  {polishedQ && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs space-y-2 text-blue-950">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-blue-800">
                        <Languages className="h-3.5 w-3.5" />
                        {isJa
                          ? 'AIが整えた送信文（教員に届く文章）'
                          : 'Polished & Translated Question (What Lecturer Reads)'}
                      </p>
                      <p className="font-medium text-gray-900">{polishedQ.polishedQuestion}</p>
                      {polishedQ.backTranslation && (
                        <p className="border-t border-blue-200/70 pt-2 text-[11px] text-blue-900">
                          <strong>{isJa ? '意味の確認（逆翻訳）：' : 'Back-translation check: '}</strong>
                          {polishedQ.backTranslation}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleQuestionVoice}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                          qListening
                            ? 'border-red-300 bg-red-50 text-red-700'
                            : 'pears-border pears-surface pears-text'
                        }`}
                      >
                        {qListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        {qListening
                          ? isJa
                            ? '音声停止'
                            : 'Stop Mic'
                          : isJa
                            ? '音声で入力'
                            : 'Voice Input'}
                      </button>

                      <button
                        type="button"
                        disabled={polishingQ || !qDraft.trim()}
                        onClick={() => void handlePolishQuestion()}
                        className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        {polishingQ
                          ? isJa
                            ? 'AIで整形・翻訳中…'
                            : 'Polishing & Translating…'
                          : isJa
                            ? 'AIで丁寧に整える・翻訳'
                            : 'Polish & Translate (AI)'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submittingQ || !qDraft.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submittingQ
                        ? isJa
                          ? '送信中…'
                          : 'Sending…'
                        : qAnonymous
                          ? isJa
                            ? '匿名で送信'
                            : 'Send Anonymously'
                          : isJa
                            ? '質問を送信'
                            : 'Send Question'}
                    </button>
                  </div>
                </form>

                {/* Questions Feed */}
                <div className="space-y-3.5">
                  {data.questions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed pears-border p-10 text-center text-xs pears-text-muted">
                      {isJa
                        ? 'まだ質問はありません。最初の質問を匿名で送ってみましょう。'
                        : 'No questions yet. Ask a pre-lecture or post-lecture question anonymously above.'}
                    </div>
                  ) : (
                    data.questions.map((q) => (
                      <div key={q.id} className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pears-text-muted">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border pears-border pears-surface px-2 py-0.5 font-semibold pears-text">
                              {q.isAnonymous
                                ? isJa
                                  ? '匿名学生'
                                  : 'Anonymous'
                                : q.displayAuthor}
                            </span>
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-700">
                              {q.timing.replace('_', ' ')}
                            </span>
                            {q.topicTitle && (
                              <span className="text-[11px] font-medium pears-text-body">
                                · {q.topicTitle}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleUpvote(q.id)}
                            className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-2.5 py-1 text-[11px] font-medium pears-text hover:border-gray-400"
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span>{q.upvotes}</span>
                          </button>
                        </div>

                        <p className="text-sm font-medium leading-relaxed pears-text">
                          {q.polishedText || q.originalText}
                        </p>

                        {q.polishedText && q.polishedText !== q.originalText && (
                          <p className="text-[11px] pears-text-muted">
                            {isJa ? '元の入力: ' : 'Original note: '}
                            {q.originalText}
                          </p>
                        )}

                        {q.lecturerReply ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs space-y-1.5 text-emerald-950">
                            <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isJa ? '担当教員からの回答' : 'Lecturer Reply'}
                            </p>
                            <p className="leading-relaxed">{q.lecturerReply}</p>
                            {q.lecturerReplyTranslated && (
                              <p className="border-t border-emerald-200/70 pt-1.5 text-[11px] text-emerald-900">
                                <strong>{isJa ? '翻訳：' : 'Translated: '}</strong>
                                {q.lecturerReplyTranslated}
                              </p>
                            )}
                          </div>
                        ) : (
                          isLecturer && (
                            <div className="space-y-2 border-t pears-border pt-3">
                              <textarea
                                rows={2}
                                value={replyDrafts[q.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                placeholder={
                                  isJa
                                    ? '穏やかで簡潔な回答を入力…'
                                    : 'Write a calm, concise reply…'
                                }
                                className="w-full rounded-xl border pears-border pears-bg p-2.5 text-xs pears-text focus:border-gray-900 focus:outline-none"
                              />
                              <div className="flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={replyBusyId === q.id || !(replyDrafts[q.id] || '').trim()}
                                  onClick={() => void handleSendLecturerReply(q, true)}
                                  className="inline-flex items-center gap-1 rounded-lg border pears-border pears-surface px-3 py-1.5 text-[11px] font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                                >
                                  <Wand2 className="h-3 w-3" />
                                  {isJa ? 'AIで簡潔化・翻訳して返信' : 'Calm & Translate Reply (AI)'}
                                </button>
                                <button
                                  type="button"
                                  disabled={replyBusyId === q.id || !(replyDrafts[q.id] || '').trim()}
                                  onClick={() => void handleSendLecturerReply(q, false)}
                                  className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-[11px] font-medium text-white disabled:opacity-45"
                                >
                                  {isJa ? '返信する' : 'Post Reply'}
                                </button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* =============================================================== */}
            {/* TAB 3: ASSIGNMENTS & MULTI-FORMAT SUBMISSIONS                   */}
            {/* =============================================================== */}
            {tab === 'assignments' && (
              <div className="space-y-6">
                {isLecturer && (
                  <form
                    onSubmit={handleCreateAssignment}
                    className="rounded-2xl border pears-border pears-card p-5 space-y-4"
                  >
                    <h2 className="text-sm font-semibold pears-text">
                      {isJa ? '課題を作成（5分スターター手順をAI自動生成）' : 'Create Assignment (With AI 5-Minute Starter Scaffolding)'}
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={asgTitle}
                        onChange={(e) => setAsgTitle(e.target.value)}
                        placeholder={isJa ? '課題タイトル' : 'Assignment Title'}
                        className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text sm:col-span-2"
                      />
                      <input
                        type="date"
                        value={asgDue}
                        onChange={(e) => setAsgDue(e.target.value)}
                        className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text"
                      />
                    </div>
                    <textarea
                      rows={3}
                      required
                      value={asgInstructions}
                      onChange={(e) => setAsgInstructions(e.target.value)}
                      placeholder={isJa ? '課題の要件・提出内容を入力…' : 'Assignment instructions and rubric…'}
                      className="w-full rounded-xl border pears-border pears-bg p-3 text-xs pears-text"
                    />
                    {asgStarter && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-950 space-y-1.5">
                        <p className="font-semibold text-emerald-800">
                          {isJa ? '最初の5分ステップ：' : 'First 5-Minute Starter: '}
                          {asgStarter}
                        </p>
                        <ol className="list-decimal pl-5 text-[11px] space-y-0.5">
                          {asgSteps.map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={scaffoldingAsg || !asgInstructions.trim()}
                        onClick={() => void handleScaffoldAssignment()}
                        className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-4 py-2 text-xs font-medium pears-text disabled:opacity-45"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        {scaffoldingAsg
                          ? isJa
                            ? 'ステップ生成中…'
                            : 'Scaffolding…'
                          : isJa
                            ? '5分ステップをAI生成'
                            : 'Generate 5-Min Starter (AI)'}
                      </button>
                      <button
                        type="submit"
                        disabled={savingAsg}
                        className="rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white"
                      >
                        {isJa ? '課題を公開' : 'Publish Assignment'}
                      </button>
                    </div>
                  </form>
                )}

                {data.assignments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed pears-border p-10 text-center text-xs pears-text-muted">
                    {isJa ? 'まだ課題がありません。' : 'No assignments posted yet.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.assignments.map((asg) => {
                      const relatedSubs = data.submissions.filter((s) => s.assignmentId === asg.id);
                      return (
                        <div key={asg.id} className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="text-base font-semibold pears-text">{asg.title}</h3>
                              {asg.dueDateIso && (
                                <p className="mt-0.5 font-mono text-[11px] pears-text-muted">
                                  Due: {asg.dueDateIso}
                                </p>
                              )}
                            </div>
                            {!isLecturer && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void openMaterialInPersonalWorkspace(
                                      asg.title,
                                      asg.instructions,
                                      'assignment'
                                    )
                                  }
                                  className="rounded-xl border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-400"
                                >
                                  {isJa ? 'ワークスペースで分解' : 'Break Down in Workspace'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSubOpenId((prev) => (prev === asg.id ? null : asg.id))
                                  }
                                  className="rounded-xl bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white"
                                >
                                  {isJa ? '課題を提出' : 'Submit Work'}
                                </button>
                              </div>
                            )}
                          </div>

                          <p className="text-xs leading-relaxed pears-text-body whitespace-pre-wrap">
                            {asg.instructions}
                          </p>

                          {asg.firstFiveMinStarter && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-950 space-y-1">
                              <p className="font-semibold text-amber-800">
                                {isJa ? '最初の5分ステップ：' : 'First 5-Minute Starter: '}
                                {asg.firstFiveMinStarter}
                              </p>
                              {asg.starterSteps.length > 0 && (
                                <ol className="list-decimal pl-5 text-[11px] space-y-0.5">
                                  {asg.starterSteps.map((s, i) => (
                                    <li key={i}>{s}</li>
                                  ))}
                                </ol>
                              )}
                            </div>
                          )}

                          {/* Student Submission Drawer */}
                          {!isLecturer && subOpenId === asg.id && (
                            <div className="rounded-xl border pears-border pears-surface p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold pears-text">
                                  {isJa ? '提出形式を選択' : 'Submit Your Assignment'}
                                </span>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border pears-border pears-card px-3 py-1 text-[11px] font-medium pears-text">
                                  <Upload className="h-3 w-3" />
                                  {subFileName || (isJa ? 'PDFで提出' : 'Upload PDF')}
                                  <input type="file" accept=".pdf" onChange={handleSubmissionPdf} className="hidden" />
                                </label>
                              </div>
                              <textarea
                                rows={4}
                                value={subContent}
                                onChange={(e) => setSubContent(e.target.value)}
                                placeholder={
                                  isJa
                                    ? '回答本文、要点まとめ、またはワークスペースの出力を貼り付け…'
                                    : 'Paste your written response, structured notes, or uploaded PDF text…'
                                }
                                className="w-full rounded-xl border pears-border pears-bg p-3 text-xs pears-text"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSubOpenId(null)}
                                  className="rounded-lg border pears-border px-3 py-1.5 text-xs pears-text-muted"
                                >
                                  {isJa ? '閉じる' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={submittingAsg || !subContent.trim()}
                                  onClick={() => void handleSubmitAssignment(asg.id)}
                                  className="rounded-lg bg-gray-900 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-45"
                                >
                                  {submittingAsg
                                    ? isJa
                                      ? '提出中…'
                                      : 'Submitting…'
                                    : isJa
                                      ? '提出を確定'
                                      : 'Submit Assignment'}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Submissions List (Lecturer sees all; Student sees own) */}
                          {relatedSubs.length > 0 && (
                            <div className="space-y-2 border-t pears-border pt-3">
                              <p className="text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                                {isLecturer
                                  ? `${isJa ? '提出物' : 'Student Submissions'} (${relatedSubs.length})`
                                  : isJa
                                    ? 'あなたの提出状況'
                                    : 'Your Submission'}
                              </p>
                              {relatedSubs.map((sub) => (
                                <div
                                  key={sub.id}
                                  className="rounded-xl border pears-border pears-surface p-3.5 text-xs space-y-2"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold pears-text">
                                      {sub.studentName} {sub.fileName ? `· ${sub.fileName}` : ''}
                                    </span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        sub.status === 'reviewed'
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-gray-200 text-gray-700'
                                      }`}
                                    >
                                      {sub.status}
                                    </span>
                                  </div>
                                  <p className="line-clamp-4 whitespace-pre-wrap pears-text-body">
                                    {sub.content}
                                  </p>
                                  {sub.lecturerFeedback ? (
                                    <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-emerald-950">
                                      <strong>{isJa ? '教員フィードバック：' : 'Lecturer feedback: '}</strong>
                                      {sub.lecturerFeedback}
                                    </p>
                                  ) : (
                                    isLecturer && (
                                      <div className="flex gap-2">
                                        <input
                                          type="text"
                                          value={feedbackDrafts[sub.id] || ''}
                                          onChange={(e) =>
                                            setFeedbackDrafts((prev) => ({
                                              ...prev,
                                              [sub.id]: e.target.value,
                                            }))
                                          }
                                          placeholder={
                                            isJa
                                              ? '簡潔で前向きなフィードバックを入力…'
                                              : 'Write calm, constructive feedback…'
                                          }
                                          className="flex-1 rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => void handleReviewSubmission(sub.id)}
                                          className="rounded-lg bg-gray-900 px-3 py-1.5 text-[11px] font-medium text-white"
                                        >
                                          {isJa ? '送信' : 'Save'}
                                        </button>
                                      </div>
                                    )
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* =============================================================== */}
            {/* TAB 4 (LECTURER ONLY): AGGREGATED ZERO-PII COHORT PASSPORTS     */}
            {/* =============================================================== */}
            {tab === 'insights' && isLecturer && data.cohortInsights && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border pears-border pears-card p-5">
                    <p className="text-xs pears-text-muted">
                      {isJa ? '履修登録学生数' : 'Enrolled Students'}
                    </p>
                    <p className="mt-1 font-mono text-3xl font-semibold pears-text">
                      {data.cohortInsights.enrolledCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border pears-border pears-card p-5">
                    <p className="text-xs pears-text-muted">
                      {isJa
                        ? 'パスポートを匿名共有している学生'
                        : 'Students Sharing Zero-Diagnosis Passports'}
                    </p>
                    <p className="mt-1 font-mono text-3xl font-semibold text-emerald-700">
                      {data.cohortInsights.sharedPassportCount}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                    <h3 className="text-sm font-semibold pears-text">
                      {isJa ? 'クラスで最も要望が高い配慮' : 'Top Classroom & Lab Adjustments in This Cohort'}
                    </h3>
                    {data.cohortInsights.topAdjustments.length === 0 ? (
                      <p className="text-xs pears-text-muted">
                        {isJa
                          ? '学生が参加コードでコースに参加すると自動集計されます。'
                          : 'Share your join code with students to populate live cohort insights.'}
                      </p>
                    ) : (
                      data.cohortInsights.topAdjustments.map((item) => (
                        <div key={item.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium pears-text">
                              {ADJUSTMENT_META[item.id]
                                ? isJa
                                  ? ADJUSTMENT_META[item.id].ja
                                  : ADJUSTMENT_META[item.id].en
                                : item.id}
                            </span>
                            <span className="font-mono pears-text-muted">
                              {item.pct}% ({item.count})
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full pears-surface">
                            <div
                              className="h-full rounded-full bg-gray-900"
                              style={{ width: `${Math.max(8, item.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                    <h3 className="text-sm font-semibold pears-text">
                      {isJa ? 'クラスが好む学習フォーマット' : 'Preferred Multi-Format Representations'}
                    </h3>
                    {data.cohortInsights.topFormats.length === 0 ? (
                      <p className="text-xs pears-text-muted">
                        {isJa ? 'まだデータがありません。' : 'No shared formats yet.'}
                      </p>
                    ) : (
                      data.cohortInsights.topFormats.map((item) => {
                        const opt = PASSPORT_FORMAT_OPTIONS.find((o) => o.id === item.id);
                        return (
                          <div key={item.id} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium pears-text">
                                {opt ? (isJa ? opt.ja : opt.en) : item.id}
                              </span>
                              <span className="font-mono pears-text-muted">
                                {item.pct}% ({item.count})
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full pears-surface">
                              <div
                                className="h-full rounded-full bg-emerald-700"
                                style={{ width: `${Math.max(8, item.pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
