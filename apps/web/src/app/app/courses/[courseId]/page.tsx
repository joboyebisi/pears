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
  Video,
  ExternalLink,
  Link2,
  FileSpreadsheet,
  Lock,
  Code2,
  Download,
  Settings2,
  Users,
  Globe,
  RefreshCw,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  estimateTokenCount,
  type AssignmentAiPolicy,
  type AssignmentResponseMode,
  type AssignmentSubmission,
  type CohortAdaptedBrief,
  type CohortPassportInsights,
  type Course,
  type CourseAccessMode,
  type CourseAssignment,
  type CourseMember,
  type CourseQuestion,
  type CourseTopic,
  type LmsPlatform,
  type MeetingPlatform,
  type QuestionTiming,
  type SubmissionProvenance,
} from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { AssignmentResponseStudio } from '@/components/AssignmentResponseStudio';
import { ProvenanceReceiptCard } from '@/components/ProvenanceReceiptCard';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { parsePdfFile } from '@/lib/ingest/pdf-client';
import {
  runAssignmentScaffolderAgent,
  runCohortMaterialAdapterAgent,
  runLecturerReplyAgent,
  runQuestionPolisherAgent,
  runSyllabusImporterAgent,
  type ImportedSyllabusDraft,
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
  members?: CourseMember[];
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
  const [tab, setTab] = useState<'topics' | 'qa' | 'assignments' | 'members' | 'insights'>('topics');
  const [copiedJoin, setCopiedJoin] = useState(false);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [memberActionUid, setMemberActionUid] = useState<string | null>(null);
  const [updatingAccess, setUpdatingAccess] = useState(false);

  // Lecturer Topic Upload + Cohort Adaptation Agent + Rich Links
  const [topicTitle, setTopicTitle] = useState('');
  const [topicWeek, setTopicWeek] = useState('Week 1');
  const [topicRaw, setTopicRaw] = useState('');
  const [topicInstructions, setTopicInstructions] = useState('');
  const [topicSlidesUrl, setTopicSlidesUrl] = useState('');
  const [topicVideoUrl, setTopicVideoUrl] = useState('');
  const [topicReadingUrl, setTopicReadingUrl] = useState('');
  const [topicFileName, setTopicFileName] = useState('');
  const [topicSourceType, setTopicSourceType] = useState<'notes' | 'pdf' | 'slides'>('notes');
  const [adaptedPreview, setAdaptedPreview] = useState<CohortAdaptedBrief | null>(null);
  const [adaptingTopic, setAdaptingTopic] = useState(false);
  const [savingTopic, setSavingTopic] = useState(false);

  // Lecturer Course Integrations & Syllabus Quick-Importer
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [editMeetingPlatform, setEditMeetingPlatform] = useState<MeetingPlatform>('zoom');
  const [editMeetingUrl, setEditMeetingUrl] = useState('');
  const [editLmsPlatform, setEditLmsPlatform] = useState<LmsPlatform>('canvas');
  const [editLmsUrl, setEditLmsUrl] = useState('');
  const [editSyllabusUrl, setEditSyllabusUrl] = useState('');
  const [editScheduleNote, setEditScheduleNote] = useState('');
  const [savingLinks, setSavingLinks] = useState(false);

  const [importerOpen, setImporterOpen] = useState(false);
  const [syllabusRaw, setSyllabusRaw] = useState('');
  const [importingSyllabus, setImportingSyllabus] = useState(false);
  const [importedDraft, setImportedDraft] = useState<ImportedSyllabusDraft | null>(null);
  const [publishingBatch, setPublishingBatch] = useState(false);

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

  // Assignments, AI Policy & Response Studio
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDue, setAsgDue] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgAiPolicy, setAsgAiPolicy] = useState<AssignmentAiPolicy>('no_ai');
  const [asgPolicyNote, setAsgPolicyNote] = useState('');
  const [asgModes, setAsgModes] = useState<AssignmentResponseMode[]>(['writing', 'coding', 'maths']);
  const [asgProvenanceRec, setAsgProvenanceRec] = useState(true);
  const [asgStarter, setAsgStarter] = useState('');
  const [asgSteps, setAsgSteps] = useState<string[]>([]);
  const [scaffoldingAsg, setScaffoldingAsg] = useState(false);
  const [savingAsg, setSavingAsg] = useState(false);

  const [studioAssignment, setStudioAssignment] = useState<CourseAssignment | null>(null);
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
      setEditMeetingPlatform(json.course.meetingPlatform || 'zoom');
      setEditMeetingUrl(json.course.meetingUrl || '');
      setEditLmsPlatform(json.course.lmsPlatform || 'canvas');
      setEditLmsUrl(json.course.lmsUrl || '');
      setEditSyllabusUrl(json.course.syllabusUrl || '');
      setEditScheduleNote(json.course.scheduleNote || '');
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
          slidesUrl: topicSlidesUrl.trim() || undefined,
          videoMeetingUrl: topicVideoUrl.trim() || undefined,
          readingUrl: topicReadingUrl.trim() || undefined,
          instructions: topicInstructions.trim() || undefined,
          rawContent: topicRaw,
          adaptedCohortBrief: adaptedPreview || undefined,
        }),
      });
      if (res.ok) {
        setTopicTitle('');
        setTopicRaw('');
        setTopicInstructions('');
        setTopicSlidesUrl('');
        setTopicVideoUrl('');
        setTopicReadingUrl('');
        setTopicFileName('');
        setAdaptedPreview(null);
        await loadCourse();
      }
    } finally {
      setSavingTopic(false);
    }
  };

  // --- Lecturer: Save Classroom Video & LMS Integration Links ---
  const handleSaveCourseLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLinks(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          meetingPlatform: editMeetingPlatform,
          meetingUrl: editMeetingUrl,
          lmsPlatform: editLmsPlatform,
          lmsUrl: editLmsUrl,
          syllabusUrl: editSyllabusUrl,
          scheduleNote: editScheduleNote,
        }),
      });
      if (res.ok) {
        setIntegrationsOpen(false);
        await loadCourse();
      }
    } finally {
      setSavingLinks(false);
    }
  };

  // --- Lecturer RBAC: Toggle Open/Private Access, Regenerate Memorable Invite Link, Admit/Reject/Remove ---
  const handleUpdateAccessMode = async (nextMode: CourseAccessMode) => {
    setUpdatingAccess(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ accessMode: nextMode }),
      });
      if (res.ok) await loadCourse();
    } finally {
      setUpdatingAccess(false);
    }
  };

  const handleRegenerateInviteCode = async () => {
    setUpdatingAccess(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ regenerateJoinCode: true }),
      });
      if (res.ok) await loadCourse();
    } finally {
      setUpdatingAccess(false);
    }
  };

  const handleMemberAction = async (studentUid: string, action: 'admit' | 'reject' | 'remove') => {
    setMemberActionUid(studentUid);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/members`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ studentUid, action }),
      });
      if (res.ok) await loadCourse();
    } finally {
      setMemberActionUid(null);
    }
  };

  const handleExportCourseJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.course.code.toLowerCase().replace(/\s+/g, '-')}-pears-course.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Lecturer: 1-Click Syllabus / Canvas / Moodle Outline Importer ---
  const handleSyllabusPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingSyllabus(true);
    try {
      const parsed = await parsePdfFile(file);
      setSyllabusRaw(parsed.extractedText);
    } finally {
      setImportingSyllabus(false);
      e.target.value = '';
    }
  };

  const handleParseSyllabus = async () => {
    if (!data || !syllabusRaw.trim()) return;
    setImportingSyllabus(true);
    try {
      const res = await runSyllabusImporterAgent({
        role: 'lecturer',
        courseTitle: data.course.title,
        rawSyllabus: syllabusRaw,
        teachingLanguage: data.course.teachingLanguage,
      });
      setImportedDraft(res.draft);
    } finally {
      setImportingSyllabus(false);
    }
  };

  const handleConfirmSyllabusImport = async () => {
    if (!importedDraft || importedDraft.topics.length === 0) return;
    setPublishingBatch(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/topics`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topics: importedDraft.topics.map((t) => ({
            weekLabel: t.weekLabel,
            title: t.title,
            sourceType: 'notes',
            instructions: t.instructions || undefined,
            slidesUrl: t.slidesUrl || undefined,
            readingUrl: t.readingUrl || undefined,
            rawContent: t.summaryNotes || t.instructions || t.title,
          })),
        }),
      });
      if (res.ok) {
        if (importedDraft.scheduleNote && !editScheduleNote) {
          await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              meetingPlatform: editMeetingPlatform,
              meetingUrl: editMeetingUrl,
              lmsPlatform: editLmsPlatform,
              lmsUrl: editLmsUrl,
              syllabusUrl: editSyllabusUrl,
              scheduleNote: importedDraft.scheduleNote,
            }),
          });
        }
        setImportedDraft(null);
        setSyllabusRaw('');
        setImporterOpen(false);
        await loadCourse();
      }
    } finally {
      setPublishingBatch(false);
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
          aiPolicy: asgAiPolicy,
          aiPolicyNote: asgPolicyNote,
          allowedModes: asgModes.length > 0 ? asgModes : ['writing', 'coding', 'maths'],
          provenanceRecommended: asgProvenanceRec,
          firstFiveMinStarter: asgStarter,
          starterSteps: asgSteps,
        }),
      });
      if (res.ok) {
        setAsgTitle('');
        setAsgDue('');
        setAsgInstructions('');
        setAsgPolicyNote('');
        setAsgStarter('');
        setAsgSteps([]);
        await loadCourse();
      }
    } finally {
      setSavingAsg(false);
    }
  };

  const toggleAllowedMode = (m: AssignmentResponseMode) => {
    setAsgModes((prev) =>
      prev.includes(m)
        ? prev.length > 1
          ? prev.filter((item) => item !== m)
          : prev
        : [...prev, m]
    );
  };

  const handleStudioSubmit = async (payload: {
    assignmentId: string;
    format: AssignmentResponseMode;
    codeLanguage?: string;
    content: string;
    fileName?: string;
    provenance?: SubmissionProvenance;
  }) => {
    const headers = await getAuthHeaders();
    if (!headers) return;
    const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/submissions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await loadCourse();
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
            {/* Course Hero Header + Live Class & LMS Continuity */}
            <div className="mb-6 space-y-4 rounded-2xl border pears-border pears-card p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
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
                    {data.course.scheduleNote ? ` · ${data.course.scheduleNote}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {data.course.meetingUrl && (
                    <a
                      href={data.course.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
                    >
                      <Video className="h-3.5 w-3.5" />
                      {isJa ? 'オンライン講義に参加' : 'Join Live Class'}
                      <ExternalLink className="h-3 w-3 opacity-80" />
                    </a>
                  )}

                  {data.course.lmsUrl && (
                    <a
                      href={data.course.lmsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {data.course.lmsPlatform === 'moodle'
                        ? 'Moodle'
                        : data.course.lmsPlatform === 'google_classroom'
                          ? 'Classroom'
                          : data.course.lmsPlatform === 'blackboard'
                            ? 'Blackboard'
                            : 'Canvas / LMS'}
                      <ExternalLink className="h-3 w-3 pears-text-muted" />
                    </a>
                  )}

                  {data.course.syllabusUrl && (
                    <a
                      href={data.course.syllabusUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3 py-2 text-xs font-medium pears-text hover:border-gray-900"
                    >
                      {isJa ? 'シラバス' : 'Syllabus'}
                      <ExternalLink className="h-3 w-3 pears-text-muted" />
                    </a>
                  )}

                  {isLecturer && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIntegrationsOpen((v) => !v)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3 py-2 text-xs font-medium pears-text hover:border-gray-900"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        {isJa ? '連携・講義リンク設定' : 'Class & LMS Links'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const link = `${window.location.origin}/join/${encodeURIComponent(data.course.joinCode)}`;
                          await navigator.clipboard.writeText(link);
                          setCopiedInviteLink(true);
                          setTimeout(() => setCopiedInviteLink(false), 1800);
                        }}
                        title={isJa ? 'クリックで参加できる招待リンクをコピー' : 'Copy memorable clickable invite link'}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-card px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                      >
                        {copiedInviteLink ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            {isJa ? '招待リンクをコピー済' : 'Invite Link Copied'}
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5 pears-text-muted" />
                            {isJa ? '招待リンクをコピー' : 'Copy Invite Link'}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(data.course.joinCode);
                          setCopiedJoin(true);
                          setTimeout(() => setCopiedJoin(false), 1800);
                        }}
                        title={isJa ? '学生用参加コードをコピー' : 'Copy student join code'}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border pears-border pears-surface px-3.5 py-2 font-mono text-xs font-bold pears-text hover:border-gray-900"
                      >
                        {data.course.joinCode}
                        {copiedJoin ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 pears-text-muted" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Lecturer Integrations & LTI 1.3 Readiness Drawer */}
              {isLecturer && integrationsOpen && (
                <form
                  onSubmit={handleSaveCourseLinks}
                  className="space-y-3 rounded-xl border pears-border pears-surface p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold pears-text">
                        {isJa
                          ? 'ビデオ会議・LMS連携（Zoom / Teams / Meet / Canvas / Moodle）'
                          : 'Classroom Video & LMS Integrations'}
                      </p>
                      <p className="text-[11px] pears-text-muted">
                        {isJa
                          ? '設定したリンクは履修学生のヘッダーに表示され、ワンクリックで講義参加・シラバス閲覧ができます。'
                          : 'Students see 1-click Join Class & LMS links in this course header. Institutional LTI 1.3 Advantage (Deep Linking, NRPS, AGS) supported via university deployment.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCourseJson}
                      className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-3 py-1.5 text-[11px] font-medium pears-text hover:border-gray-900"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isJa ? 'コースJSON書き出し' : 'Export Course JSON'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={editMeetingPlatform}
                      onChange={(e) => setEditMeetingPlatform(e.target.value as MeetingPlatform)}
                      className="rounded-lg border pears-border pears-bg px-2.5 py-1.5 text-xs pears-text"
                    >
                      <option value="zoom">Zoom</option>
                      <option value="teams">Microsoft Teams</option>
                      <option value="meet">Google Meet</option>
                      <option value="other">Other Video</option>
                    </select>
                    <input
                      type="url"
                      value={editMeetingUrl}
                      onChange={(e) => setEditMeetingUrl(e.target.value)}
                      placeholder="https://zoom.us/j/... or Teams / Meet link"
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-2"
                    />
                    <select
                      value={editLmsPlatform}
                      onChange={(e) => setEditLmsPlatform(e.target.value as LmsPlatform)}
                      className="rounded-lg border pears-border pears-bg px-2.5 py-1.5 text-xs pears-text"
                    >
                      <option value="canvas">Canvas LMS</option>
                      <option value="moodle">Moodle</option>
                      <option value="google_classroom">Google Classroom</option>
                      <option value="blackboard">Blackboard / DLE</option>
                      <option value="other">Other LMS</option>
                    </select>
                    <input
                      type="url"
                      value={editLmsUrl}
                      onChange={(e) => setEditLmsUrl(e.target.value)}
                      placeholder="https://canvas... or Moodle module URL"
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-2"
                    />
                    <input
                      type="url"
                      value={editSyllabusUrl}
                      onChange={(e) => setEditSyllabusUrl(e.target.value)}
                      placeholder={isJa ? 'シラバスURL（任意）' : 'External syllabus URL (optional)'}
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text"
                    />
                    <input
                      type="text"
                      value={editScheduleNote}
                      onChange={(e) => setEditScheduleNote(e.target.value)}
                      placeholder={isJa ? '開講時間・教室メモ' : 'Schedule & room note (e.g. Mon/Wed 10:00)'}
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-2"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIntegrationsOpen(false)}
                      className="rounded-lg border pears-border px-3 py-1.5 text-xs pears-text-muted"
                    >
                      {isJa ? '閉じる' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={savingLinks}
                      className="rounded-lg bg-gray-900 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-45"
                    >
                      {savingLinks ? (isJa ? '保存中…' : 'Saving…') : isJa ? 'リンクを保存' : 'Save Links'}
                    </button>
                  </div>
                </form>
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
                        id: 'members' as const,
                        label: isJa
                          ? `参加管理・RBAC${(data.course.pendingCount || 0) > 0 ? ` (${data.course.pendingCount}件承認待ち)` : ''}`
                          : `Members & Access${(data.course.pendingCount || 0) > 0 ? ` (${data.course.pendingCount} pending)` : ''}`,
                        icon: Users,
                      },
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
                  <div className="space-y-4">
                    {/* 1-Click Syllabus / Canvas / Moodle Bulk Importer */}
                    <div className="rounded-2xl border pears-border pears-surface p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 pears-text" />
                          <div>
                            <p className="text-xs font-semibold pears-text">
                              {isJa
                                ? 'シラバス / LMS講義計画から一括インポート'
                                : 'Quick-Import Weekly Topics from Syllabus / Canvas / Moodle'}
                            </p>
                            <p className="text-[11px] pears-text-muted">
                              {isJa
                                ? 'シラバスPDFを添付するか週ごとの計画を貼り付けると、AIが全トピックと学生向け案内を自動生成します。'
                                : 'Upload a syllabus PDF or paste your module outline — Pears auto-extracts weekly topics, instructions, and detected links in 1 click.'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setImporterOpen((v) => !v)}
                          className="rounded-xl border pears-border pears-card px-3.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900"
                        >
                          {importerOpen
                            ? isJa
                              ? '閉じる'
                              : 'Hide Importer'
                            : isJa
                              ? 'シラバスを一括取り込み'
                              : 'Import Syllabus'}
                        </button>
                      </div>

                      {importerOpen && (
                        <div className="space-y-3 border-t pears-border pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-medium pears-text-muted">
                              {isJa
                                ? 'PDFアップロード または テキスト貼り付け'
                                : 'Upload syllabus PDF or paste Canvas/Moodle module schedule'}
                            </span>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border pears-border pears-card px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-900">
                              <Upload className="h-3.5 w-3.5" />
                              {isJa ? 'シラバスPDFを選択' : 'Upload Syllabus PDF'}
                              <input
                                type="file"
                                accept=".pdf"
                                onChange={handleSyllabusPdf}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <textarea
                            rows={4}
                            value={syllabusRaw}
                            onChange={(e) => setSyllabusRaw(e.target.value)}
                            placeholder={
                              isJa
                                ? '例:\n第1回: 線形空間と基底\n第2回: 固有値と固有ベクトル (https://...)\n第3回: 特異値分解と応用…'
                                : 'Example:\nWeek 1: Vector Spaces & Linear Independence\nWeek 2: Eigenvalues & Eigenvectors (slides: https://...)\nWeek 3: Singular Value Decomposition…'
                            }
                            className="w-full rounded-xl border pears-border pears-bg p-3 text-xs pears-text"
                          />

                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={importingSyllabus || !syllabusRaw.trim()}
                              onClick={() => void handleParseSyllabus()}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-45"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                              {importingSyllabus
                                ? isJa
                                  ? 'トピックを解析中…'
                                  : 'Extracting Topics…'
                                : isJa
                                  ? '週ごとのトピックを自動抽出'
                                  : 'Extract Weekly Topics (AI)'}
                            </button>
                          </div>

                          {importedDraft && importedDraft.topics.length > 0 && (
                            <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-emerald-900">
                                  {isJa
                                    ? `${importedDraft.topics.length}件のトピックを抽出しました`
                                    : `Ready to import ${importedDraft.topics.length} structured topics`}
                                </p>
                                <button
                                  type="button"
                                  disabled={publishingBatch}
                                  onClick={() => void handleConfirmSyllabusImport()}
                                  className="rounded-lg bg-gray-900 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-45"
                                >
                                  {publishingBatch
                                    ? isJa
                                      ? '登録中…'
                                      : 'Importing…'
                                    : isJa
                                      ? `全${importedDraft.topics.length}件をコースに追加`
                                      : `Import All ${importedDraft.topics.length} Topics`}
                                </button>
                              </div>
                              <ul className="space-y-1 text-[11px]">
                                {importedDraft.topics.map((t, idx) => (
                                  <li key={idx} className="rounded-lg bg-white/80 px-2.5 py-1.5">
                                    <strong className="font-mono">{t.weekLabel}:</strong> {t.title}
                                    {t.instructions && (
                                      <span className="block text-emerald-800/80">
                                        {t.instructions}
                                      </span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Publish Single Topic With Slide Links, Video Link & Clear Instructions */}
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
                              ? 'PDF添付・スライドURL・オンライン授業リンク・学生への案内を1か所にまとめ、AIでクラス傾向に合わせて最適化します。'
                              : 'Attach slides PDF or URLs, add a class video link & clear instructions — CohortMaterialAdapterAgent builds a 2-minute preview tailored to your class passports.'}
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

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="url"
                          value={topicSlidesUrl}
                          onChange={(e) => setTopicSlidesUrl(e.target.value)}
                          placeholder={isJa ? 'スライドURL（Google Slides / PDF等）' : 'Slides link (Google Slides / OneDrive / PDF)'}
                          className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                        />
                        <input
                          type="url"
                          value={topicVideoUrl}
                          onChange={(e) => setTopicVideoUrl(e.target.value)}
                          placeholder={isJa ? 'この回のZoom / Teams URL（任意）' : 'Session Zoom / Teams / Meet URL (optional)'}
                          className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                        />
                        <input
                          type="url"
                          value={topicReadingUrl}
                          onChange={(e) => setTopicReadingUrl(e.target.value)}
                          placeholder={isJa ? '参考文献・教材リンク（任意）' : 'Reading / recording URL (optional)'}
                          className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                        />
                      </div>

                      <input
                        type="text"
                        value={topicInstructions}
                        onChange={(e) => setTopicInstructions(e.target.value)}
                        placeholder={
                          isJa
                            ? '学生への案内（例：講義前にプレビューを2分読み、疑問があれば匿名質問へ）'
                            : 'Simple student instructions (e.g. Skim the 2-min preview before class, then join Zoom at 10:00)'
                        }
                        className="w-full rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                      />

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
                  </div>
                )}

                {data.topics.length === 0 ? (
                  <div className="rounded-2xl border border-dashed pears-border p-10 text-center text-xs pears-text-muted">
                    {isJa
                      ? 'まだ講義資料が公開されていません。'
                      : 'No lecture topics published yet.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.topics.map((topic) => {
                      const sessionVideoUrl = topic.videoMeetingUrl || data.course.meetingUrl;
                      return (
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
                            <div className="flex flex-wrap gap-2">
                              {topic.slidesUrl && (
                                <a
                                  href={topic.slidesUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  {isJa ? 'スライドを開く' : 'Open Slides'}
                                </a>
                              )}
                              {sessionVideoUrl && (
                                <a
                                  href={sessionVideoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  {isJa ? '授業に参加' : 'Join Class'}
                                </a>
                              )}
                              {topic.readingUrl && (
                                <a
                                  href={topic.readingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border pears-border pears-surface px-3 py-2 text-xs font-medium pears-text hover:border-gray-900"
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                  {isJa ? '教材リンク' : 'Reading'}
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void openMaterialInPersonalWorkspace(
                                    topic.title,
                                    topic.rawContent,
                                    topic.sourceType === 'pdf' ? 'pdf' : 'text'
                                  )
                                }
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
                              >
                                {isJa ? '自分の形式で学ぶ（ワークスペース）' : 'Open & Adapt in My Workspace'}
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {topic.instructions && (
                            <p className="rounded-xl border pears-border pears-surface px-3.5 py-2.5 text-xs leading-relaxed pears-text-body">
                              <strong className="pears-text">
                                {isJa ? '進め方：' : 'How to follow: '}
                              </strong>
                              {topic.instructions}
                            </p>
                          )}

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
                      );
                    })}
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
                        className="min-h-[38px] rounded-full border pears-border pears-surface px-4 py-1.5 text-sm pears-text-body hover:border-gray-900"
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
            {/* TAB 3: ASSIGNMENTS, STUDIO (WRITING/CODING/MATHS) & PROVENANCE  */}
            {/* =============================================================== */}
            {tab === 'assignments' && (
              <div className="space-y-6">
                {isLecturer && (
                  <form
                    onSubmit={handleCreateAssignment}
                    className="rounded-2xl border pears-border pears-card p-5 space-y-4"
                  >
                    <div>
                      <h2 className="text-sm font-semibold pears-text">
                        {isJa
                          ? '課題を作成（AI利用ポリシー・回答スタジオ・作成証明対応）'
                          : 'Create Assignment (AI Assessment Policy · Studio Modes · Provenance)'}
                      </h2>
                      <p className="mt-0.5 text-xs pears-text-muted">
                        {isJa
                          ? 'AI禁止の課題でも感覚配慮（文字拡大・配色等）は維持しつつ、生成AIをロックして本人作成プロセス証明を受け取れます。'
                          : 'Set Perkins AI Assessment Scale rules — even on No-AI work, neurodivergent sensory aids stay active while generative AI is locked and verifiable process provenance proves authentic authorship.'}
                      </p>
                    </div>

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

                    {/* Lecturer AI Policy Selector (Perkins AI Assessment Scale) */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          {
                            id: 'no_ai' as const,
                            title: isJa ? 'レベル1: AI不使用（独立作成）' : 'Level 1: No AI (Independent)',
                            desc: isJa
                              ? '生成AIをロック。文字拡大・配色など感覚配慮のみ有効'
                              : 'Generative AI locked. Sensory aids stay ON.',
                          },
                          {
                            id: 'accessibility_only' as const,
                            title: isJa ? 'レベル2: 課題文の配慮支援のみ' : 'Level 2: Accessibility Aids Only',
                            desc: isJa
                              ? '課題文の要約・翻訳のみ可（解答生成なし）'
                              : 'Prompt simplification/translation only. No drafting.',
                          },
                          {
                            id: 'ai_assisted_disclosed' as const,
                            title: isJa ? 'レベル3: AI支援可（開示記録）' : 'Level 3: AI-Assisted (Disclosed)',
                            desc: isJa
                              ? 'ヒント等のAI支援可・作成履歴レシートに自動記録'
                              : 'Socratic hints allowed & logged in receipt.',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAsgAiPolicy(opt.id)}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            asgAiPolicy === opt.id
                              ? 'border-gray-900 bg-gray-900 text-white'
                              : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                          }`}
                        >
                          <p className="text-xs font-semibold">{opt.title}</p>
                          <p className={`mt-0.5 text-[11px] ${asgAiPolicy === opt.id ? 'text-gray-200' : 'pears-text-muted'}`}>
                            {opt.desc}
                          </p>
                        </button>
                      ))}
                    </div>

                    {/* Allowed Response Studio Modes + Provenance Recommendation */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border pears-border pears-surface p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium pears-text-muted">
                          {isJa ? '回答スタジオ形式：' : 'Studio Modes:'}
                        </span>
                        {(
                          [
                            ['writing', isJa ? '文章' : 'Writing'],
                            ['coding', isJa ? 'コード' : 'Coding'],
                            ['maths', isJa ? '数学 (LaTeX)' : 'Maths (LaTeX)'],
                            ['pdf_notes', 'PDF'],
                          ] as const
                        ).map(([m, lbl]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => toggleAllowedMode(m)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              asgModes.includes(m)
                                ? 'border-gray-900 bg-gray-900 text-white'
                                : 'pears-border pears-card pears-text-muted'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>

                      <label className="flex cursor-pointer items-center gap-2 text-xs pears-text-body">
                        <input
                          type="checkbox"
                          checked={asgProvenanceRec}
                          onChange={(e) => setAsgProvenanceRec(e.target.checked)}
                          className="h-4 w-4 accent-gray-900"
                        />
                        <span>
                          {isJa ? '作成プロセス証明の添付を推奨' : 'Recommend Opt-In Provenance Receipt'}
                        </span>
                      </label>
                    </div>

                    <input
                      type="text"
                      value={asgPolicyNote}
                      onChange={(e) => setAsgPolicyNote(e.target.value)}
                      placeholder={
                        isJa
                          ? 'AIポリシー補足メモ（任意：例「計算過程は自分の言葉で記入」）'
                          : 'Optional AI policy note for students (e.g. "Show every derivation step in your own words")'
                      }
                      className="w-full rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text"
                    />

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
                      const policy = asg.aiPolicy || 'accessibility_only';
                      const policyChip =
                        policy === 'no_ai'
                          ? {
                              cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                              text: isJa ? 'AI不使用（感覚配慮は有効）' : 'No AI · Sensory Aids Active',
                            }
                          : policy === 'accessibility_only'
                            ? {
                                cls: 'border-amber-200 bg-amber-50 text-amber-900',
                                text: isJa ? '課題文の配慮支援のみ可' : 'Accessibility Aids Only',
                              }
                            : {
                                cls: 'border-blue-200 bg-blue-50 text-blue-800',
                                text: isJa ? 'AI支援可（開示記録）' : 'AI-Assisted · Disclosed',
                              };

                      return (
                        <div key={asg.id} className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-semibold pears-text">{asg.title}</h3>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${policyChip.cls}`}
                                >
                                  {policy === 'no_ai' ? (
                                    <Lock className="h-3 w-3" />
                                  ) : (
                                    <ShieldCheck className="h-3 w-3" />
                                  )}
                                  {policyChip.text}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] pears-text-muted">
                                {asg.dueDateIso && <span>Due: {asg.dueDateIso}</span>}
                                {asg.allowedModes && asg.allowedModes.length > 0 && (
                                  <span>· Modes: {asg.allowedModes.join(', ')}</span>
                                )}
                              </div>
                            </div>
                            {!isLecturer && (
                              <div className="flex flex-wrap gap-2">
                                {policy !== 'no_ai' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void openMaterialInPersonalWorkspace(
                                        asg.title,
                                        asg.instructions,
                                        'assignment'
                                      )
                                    }
                                    className="min-h-[38px] rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                                  >
                                    {isJa ? 'ワークスペースで分解' : 'Break Down in Workspace'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setStudioAssignment(asg)}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
                                >
                                  <Code2 className="h-3.5 w-3.5" />
                                  {isJa ? '回答スタジオを開く（文章・コード・数式）' : 'Open Assignment Studio'}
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

                          {/* Submissions List (Lecturer sees all + Provenance Replay; Student sees own) */}
                          {relatedSubs.length > 0 && (
                            <div className="space-y-3 border-t pears-border pt-3">
                              <p className="text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                                {isLecturer
                                  ? `${isJa ? '提出物・作成証明' : 'Student Submissions & Provenance'} (${relatedSubs.length})`
                                  : isJa
                                    ? 'あなたの提出状況'
                                    : 'Your Submission'}
                              </p>
                              {relatedSubs.map((sub) => (
                                <div
                                  key={sub.id}
                                  className="rounded-xl border pears-border pears-surface p-4 text-xs space-y-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold pears-text">
                                        {sub.studentName} {sub.fileName ? `· ${sub.fileName}` : ''}
                                      </span>
                                      <span className="rounded-md border pears-border pears-card px-2 py-0.5 font-mono text-[10px] pears-text-muted">
                                        {sub.format}
                                        {sub.codeLanguage ? ` (${sub.codeLanguage})` : ''}
                                      </span>
                                    </div>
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

                                  {sub.provenance && sub.provenance.sharedByStudent && (
                                    <ProvenanceReceiptCard
                                      provenance={sub.provenance}
                                      isJa={isJa}
                                    />
                                  )}

                                  <pre
                                    className={`max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border pears-border pears-bg p-3 text-xs leading-relaxed pears-text-body ${
                                      sub.format === 'coding' || sub.format === 'maths'
                                        ? 'font-mono'
                                        : 'font-sans'
                                    }`}
                                  >
                                    {sub.content}
                                  </pre>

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
            {/* TAB 4 (LECTURER ONLY): RBAC ACCESS, INVITE LINK & MEMBER ADMIT  */}
            {/* =============================================================== */}
            {tab === 'members' && isLecturer && (
              <div className="space-y-6">
                {/* Shareable Memorable Invite Link + Access Mode Switch */}
                <div className="rounded-2xl border pears-border pears-card p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold pears-text">
                        {isJa ? '参加リンク・アクセス権限（RBAC）' : 'Memorable Invite Link & Course Access Governance'}
                      </h2>
                      <p className="mt-0.5 text-xs pears-text-muted">
                        {isJa
                          ? 'コード入りの覚えやすいリンクを共有できます。非公開（承認制）にすると、学生の参加を1名ずつ承認・却下できます。'
                          : 'Share the code-embedded link with students. Switch between Open Enrollment and Private RBAC Approval anytime.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={updatingAccess}
                      onClick={() => void handleRegenerateInviteCode()}
                      className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {isJa ? 'コード・リンクを再発行' : 'Rotate Code & Link'}
                    </button>
                  </div>

                  {/* Memorable Link Box */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border pears-border pears-surface px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
                        {isJa ? '学生用 クリック参加リンク' : 'Clickable Student Invite URL'}
                      </p>
                      <p className="truncate font-mono text-xs font-semibold pears-text">
                        {typeof window !== 'undefined'
                          ? `${window.location.origin}/join/${data.course.joinCode}`
                          : `/join/${data.course.joinCode}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const link = `${window.location.origin}/join/${encodeURIComponent(data.course.joinCode)}`;
                        await navigator.clipboard.writeText(link);
                        setCopiedInviteLink(true);
                        setTimeout(() => setCopiedInviteLink(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800"
                    >
                      {copiedInviteLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedInviteLink ? (isJa ? 'コピー済' : 'Copied') : isJa ? 'リンクをコピー' : 'Copy Link'}
                    </button>
                  </div>

                  {/* Open vs Private Access Toggle */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={updatingAccess}
                      onClick={() => void handleUpdateAccessMode('open')}
                      className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-xs transition-colors ${
                        data.course.accessMode !== 'private'
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                      }`}
                    >
                      <Globe className="h-4 w-4 flex-shrink-0" />
                      <span>
                        <strong className="block">{isJa ? 'オープン参加' : 'Open Enrollment'}</strong>
                        <span className={`text-[11px] ${data.course.accessMode !== 'private' ? 'text-gray-200' : 'pears-text-muted'}`}>
                          {isJa ? 'リンク・コードを持つ学生が即座に参加できます' : 'Students with the link/code join immediately'}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={updatingAccess}
                      onClick={() => void handleUpdateAccessMode('private')}
                      className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-xs transition-colors ${
                        data.course.accessMode === 'private'
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                      }`}
                    >
                      <Lock className="h-4 w-4 flex-shrink-0" />
                      <span>
                        <strong className="block">{isJa ? '非公開・承認制 (RBAC)' : 'Private · Lecturer Approval'}</strong>
                        <span className={`text-[11px] ${data.course.accessMode === 'private' ? 'text-gray-200' : 'pears-text-muted'}`}>
                          {isJa ? '参加リクエストを教員が承認するまで教材はロックされます' : 'Materials stay locked until you admit each student'}
                        </span>
                      </span>
                    </button>
                  </div>
                </div>

                {/* Pending Requests + Admitted Roster */}
                {(() => {
                  const members = data.members || [];
                  const pending = members.filter((m) => m.status === 'pending');
                  const admitted = members.filter((m) => m.status === 'admitted');
                  const rejected = members.filter((m) => m.status === 'rejected');

                  return (
                    <div className="space-y-4">
                      {/* Pending Join Requests */}
                      <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                        <h3 className="text-sm font-semibold pears-text">
                          {isJa
                            ? `参加リクエスト（承認待ち：${pending.length}名）`
                            : `Pending Join Requests (${pending.length})`}
                        </h3>
                        {pending.length === 0 ? (
                          <p className="text-xs pears-text-muted">
                            {isJa
                              ? '現在承認待ちの学生はいません。'
                              : 'No pending requests right now.'}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {pending.map((m) => (
                              <div
                                key={m.uid}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-xs"
                              >
                                <div>
                                  <p className="font-semibold pears-text">{m.displayName}</p>
                                  <p className="text-[11px] pears-text-muted">
                                    {m.sharePassport
                                      ? isJa
                                        ? 'パスポート匿名共有あり'
                                        : 'Zero-diagnosis passport opt-in'
                                      : isJa
                                        ? 'パスポート非共有'
                                        : 'Passport private'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={memberActionUid === m.uid}
                                    onClick={() => void handleMemberAction(m.uid, 'admit')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                                  >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    {isJa ? '承認する' : 'Admit'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={memberActionUid === m.uid}
                                    onClick={() => void handleMemberAction(m.uid, 'reject')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-45"
                                  >
                                    <UserX className="h-3.5 w-3.5" />
                                    {isJa ? '却下' : 'Reject'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Admitted Students */}
                      <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                        <h3 className="text-sm font-semibold pears-text">
                          {isJa
                            ? `履修中の学生（${admitted.length}名）`
                            : `Admitted Students (${admitted.length})`}
                        </h3>
                        {admitted.length === 0 ? (
                          <p className="text-xs pears-text-muted">
                            {isJa
                              ? '上の招待リンクを共有すると学生がここに表示されます。'
                              : 'Share your memorable invite link above to enroll students.'}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {admitted.map((m) => (
                              <div
                                key={m.uid}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border pears-border pears-surface px-4 py-3 text-xs"
                              >
                                <div>
                                  <p className="font-semibold pears-text">{m.displayName}</p>
                                  <p className="text-[11px] pears-text-muted">
                                    {m.sharePassport
                                      ? isJa
                                        ? 'パスポート共有中'
                                        : 'Passport shared'
                                      : isJa
                                        ? 'パスポート非共有'
                                        : 'Passport private'}{' '}
                                    · {new Date(m.joinedAt).toLocaleDateString()}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={memberActionUid === m.uid}
                                  onClick={() => void handleMemberAction(m.uid, 'remove')}
                                  className="rounded-lg border pears-border pears-card px-3 py-1 text-[11px] font-medium pears-text-muted hover:border-rose-300 hover:text-rose-700 disabled:opacity-45"
                                >
                                  {isJa ? '退出させる' : 'Remove'}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Rejected Requests (Re-Admittable Anytime) */}
                      {rejected.length > 0 && (
                        <div className="rounded-2xl border pears-border pears-surface p-4 space-y-2">
                          <h4 className="text-xs font-semibold pears-text-muted">
                            {isJa ? `却下済み (${rejected.length})` : `Rejected Requests (${rejected.length})`}
                          </h4>
                          {rejected.map((m) => (
                            <div
                              key={m.uid}
                              className="flex items-center justify-between rounded-lg border pears-border pears-card px-3 py-2 text-xs"
                            >
                              <span className="pears-text-muted">{m.displayName}</span>
                              <button
                                type="button"
                                disabled={memberActionUid === m.uid}
                                onClick={() => void handleMemberAction(m.uid, 'admit')}
                                className="rounded-md border pears-border px-2.5 py-1 text-[11px] font-medium pears-text hover:border-gray-900"
                              >
                                {isJa ? '承認に変更' : 'Admit'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* =============================================================== */}
            {/* TAB 5 (LECTURER ONLY): AGGREGATED ZERO-PII COHORT PASSPORTS     */}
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

      {studioAssignment && data && (
        <AssignmentResponseStudio
          courseId={courseId}
          courseTitle={`${data.course.code} · ${data.course.title}`}
          teachingLanguage={data.course.teachingLanguage}
          assignment={studioAssignment}
          isJa={isJa}
          onClose={() => setStudioAssignment(null)}
          onSubmit={handleStudioSubmit}
        />
      )}
    </div>
  );
}
