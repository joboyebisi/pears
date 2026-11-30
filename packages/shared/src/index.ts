import { z } from 'zod';

// ============================================================================
// Pears Shared Domain Schemas (November 2026)
// ============================================================================

export const SOURCE_TYPES = [
  'live_recording',
  'youtube',
  'pdf',
  'video_upload',
  'audio_upload',
  'image',
  'text',
  'assignment',
  'web_url',
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

export const OUTPUT_FORMATS = [
  'bullets',
  'table',
  'diagram',
  'visual_explainer',
  'steps',
  'tasks',
  'syllabus',
  'quick_check',
  'code',
  'equation',
  'audio',
] as const;

export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

export const INFERENCE_SOURCES = ['on_device', 'cloud', 'none'] as const;
export type InferenceSource = (typeof INFERENCE_SOURCES)[number];

export const ACCESSIBILITY_THEMES = ['crisp_light', 'warm_paper', 'calm_dark'] as const;
export type AccessibilityTheme = (typeof ACCESSIBILITY_THEMES)[number];

export const ACCESSIBILITY_FONTS = [
  'inter',
  'lexend',
  'atkinson',
  'opendyslexic',
  'biz_udpgothic',
] as const;
export type AccessibilityFont = (typeof ACCESSIBILITY_FONTS)[number];

export const FONT_SCALES = ['sm', 'md', 'lg', 'xl', 'xxl'] as const;
export type FontScale = (typeof FONT_SCALES)[number];

export const FONT_SCALE_PERCENT: Record<FontScale, number> = {
  sm: 94,
  md: 100,
  lg: 112.5,
  xl: 125,
  xxl: 137.5,
};

export const APP_LOCALES = ['en', 'ja'] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export const AI_OUTPUT_LANGUAGES = ['auto', 'en', 'ja'] as const;
export type AiOutputLanguage = (typeof AI_OUTPUT_LANGUAGES)[number];

export const READING_LEVELS = ['everyday', 'high_school', 'university'] as const;
export type ReadingLevel = (typeof READING_LEVELS)[number];

export const SourceCitationSchema = z.object({
  label: z.string().min(1).max(32), // e.g. "04:12" or "p. 3"
  seconds: z.number().min(0).optional(),
  page: z.number().int().min(1).optional(),
});

export type SourceCitation = z.infer<typeof SourceCitationSchema>;

export const AccessibilityPreferencesSchema = z.object({
  locale: z.enum(APP_LOCALES).default('en'),
  aiOutputLanguage: z.enum(AI_OUTPUT_LANGUAGES).default('auto'),
  furiganaAssist: z.boolean().default(true),
  theme: z.enum(ACCESSIBILITY_THEMES).default('crisp_light'),
  fontFamily: z.enum(ACCESSIBILITY_FONTS).default('inter'),
  fontScale: z.enum(FONT_SCALES).default('md'),
  lineHeight: z.number().min(1.2).max(2.5).default(1.75),
  letterSpacing: z.enum(['normal', 'relaxed', 'wide']).default('normal'),
  readingRuler: z.boolean().default(false),
  chunkedParagraphs: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  verbosity: z.enum(['brief', 'balanced', 'detailed']).default('brief'),
  defaultFormat: z.enum(['ask', 'bullets', 'table', 'diagram', 'steps', 'tasks', 'audio']).default('ask'),
  ttsVoice: z.string().min(1).max(60).default('Vindemiatrix'),
  ttsSpeed: z.number().min(0.5).max(2.0).default(1.0),
  cloudSyncEnabled: z.boolean().default(false),
});

export type AccessibilityPreferences = z.infer<typeof AccessibilityPreferencesSchema>;

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPreferences =
  AccessibilityPreferencesSchema.parse({});

export const LostTrackMarkerSchema = z.object({
  id: z.string(),
  timestampSec: z.number().min(0),
  snippet: z.string(),
  catchUpSummary: z.string(),
  createdAt: z.string(),
});

export type LostTrackMarker = z.infer<typeof LostTrackMarkerSchema>;

export const TranscriptSegmentSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  text: z.string(),
});

export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const LocalNoteSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(200),
  sourceType: z.enum(SOURCE_TYPES),
  courseTag: z.string().max(60).optional().default('General'),
  capturedOn: z.enum(['web', 'android', 'extension']).optional().default('web'),
  sourceUrl: z.string().max(2000).optional().default(''),
  durationSeconds: z.number().min(0).optional().default(0),
  transcriptText: z.string().default(''),
  segments: z.array(TranscriptSegmentSchema).default([]),
  summaryHeadline: z.string().default(''),
  summaryBullets: z.array(z.string()).default([]),
  keyTerms: z.array(z.object({ term: z.string(), definition: z.string() })).default([]),
  lostTrackMarkers: z.array(LostTrackMarkerSchema).default([]),
  hasLocalAudio: z.boolean().default(false),
  syncStatus: z.enum(['local_only', 'syncing', 'synced']).default('local_only'),
  tokenCountEstimate: z.number().min(0).default(0),
  lastInferenceSource: z.enum(INFERENCE_SOURCES).default('none'),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type LocalNote = z.infer<typeof LocalNoteSchema>;

// ============================================================================
// Pears Learning Passport (Zero-Diagnosis, Student-Owned Reasonable Adjustments)
// Synced bidirectionally across Web (/app/passport) & Android (Passport tab).
// ============================================================================

export const PASSPORT_ADJUSTMENT_IDS = [
  'slides_ahead',
  'private_audio_recording',
  'structured_lab_steps',
  'captions_and_transcripts',
  'milestone_deadlines',
  'concise_written_instructions',
  'quiet_low_glare_seating',
  'alternative_oral_or_visual_check',
] as const;

export type PassportAdjustmentId = (typeof PASSPORT_ADJUSTMENT_IDS)[number];

export const LearningPassportSchema = z.object({
  studentLabel: z.string().max(80).default(''),
  institution: z.string().max(120).default(''),
  courses: z.array(z.string().max(40)).max(12).default([]),
  preferredFormats: z.array(z.enum(OUTPUT_FORMATS)).max(6).default(['steps', 'table', 'bullets']),
  adjustments: z
    .array(z.enum(PASSPORT_ADJUSTMENT_IDS))
    .max(12)
    .default([
      'slides_ahead',
      'private_audio_recording',
      'structured_lab_steps',
      'concise_written_instructions',
    ]),
  preferredCommunication: z.enum(['written_concise', 'visual_checklist', 'audio_or_chat']).default('written_concise'),
  customNote: z.string().max(400).default(''),
  shareAnonymizedInsights: z.boolean().default(true),
  updatedAt: z.string().default(() => new Date().toISOString()),
});

export type LearningPassport = z.infer<typeof LearningPassportSchema>;

export const DEFAULT_LEARNING_PASSPORT: LearningPassport = LearningPassportSchema.parse({});

// ============================================================================
// RBAC & Inclusive Course Hub (Lecturers / Tutors + Neurodivergent & ESL Students)
// Supports Cohort Passport Insights, AI Material Adaptation, Low-Anxiety
// Pre/Post-Lecture Anonymous Multilingual Q&A, and Multi-Format Assignments.
// ============================================================================

export const USER_ROLES = ['student', 'lecturer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CohortAdaptedBriefSchema = z.object({
  preLecturePreview: z.string(),
  plainLanguageSummary: z.string(),
  keyTerms: z.array(z.object({ term: z.string(), simpleMeaning: z.string() })).default([]),
  stepByStepGuide: z.array(z.string()).default([]),
  cohortTailoringNote: z.string().default(''),
});

export type CohortAdaptedBrief = z.infer<typeof CohortAdaptedBriefSchema>;

export const MEETING_PLATFORMS = ['zoom', 'teams', 'meet', 'other'] as const;
export type MeetingPlatform = (typeof MEETING_PLATFORMS)[number];

export const LMS_PLATFORMS = ['canvas', 'moodle', 'google_classroom', 'blackboard', 'other'] as const;
export type LmsPlatform = (typeof LMS_PLATFORMS)[number];

export const CourseSchema = z.object({
  id: z.string(),
  code: z.string().min(2).max(24),
  title: z.string().min(2).max(160),
  term: z.string().max(40).default('2026–2027'),
  institution: z.string().max(120).default(''),
  teachingLanguage: z.enum(['en', 'ja']).default('en'),
  meetingPlatform: z.enum(MEETING_PLATFORMS).optional(),
  meetingUrl: z.string().max(1000).optional(),
  lmsPlatform: z.enum(LMS_PLATFORMS).optional(),
  lmsUrl: z.string().max(1000).optional(),
  syllabusUrl: z.string().max(1000).optional(),
  scheduleNote: z.string().max(200).optional(),
  joinCode: z.string().min(4).max(12),
  lecturerUid: z.string(),
  lecturerName: z.string().max(80).default('Lecturer'),
  studentCount: z.number().int().min(0).default(0),
  sharedPassportCount: z.number().int().min(0).default(0),
  myRole: z.enum(USER_ROLES).optional(),
  myPassportShared: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Course = z.infer<typeof CourseSchema>;

export const CourseTopicSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  title: z.string().min(2).max(180),
  weekLabel: z.string().max(40).default('Week 1'),
  sourceType: z.enum(['pdf', 'slides', 'notes', 'youtube']).default('notes'),
  fileName: z.string().max(180).optional(),
  slidesUrl: z.string().max(1000).optional(),
  videoMeetingUrl: z.string().max(1000).optional(),
  readingUrl: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  rawContent: z.string().max(120000),
  adaptedCohortBrief: CohortAdaptedBriefSchema.optional(),
  createdAt: z.string(),
});

export type CourseTopic = z.infer<typeof CourseTopicSchema>;

export const QUESTION_TIMINGS = ['before_lecture', 'after_lecture', 'feedback'] as const;
export type QuestionTiming = (typeof QUESTION_TIMINGS)[number];

export const CourseQuestionSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  topicId: z.string().optional(),
  topicTitle: z.string().max(180).optional(),
  timing: z.enum(QUESTION_TIMINGS).default('after_lecture'),
  isAnonymous: z.boolean().default(true),
  displayAuthor: z.string().max(80).default('Anonymous'),
  isOwnQuestion: z.boolean().optional(),
  originalText: z.string().min(2).max(4000),
  originalLanguage: z.string().max(32).default('en'),
  polishedText: z.string().max(4000).optional(),
  backTranslation: z.string().max(4000).optional(),
  inputMode: z.enum(['text', 'voice', 'guided_chip']).default('text'),
  upvotes: z.number().int().min(0).default(0),
  lecturerReply: z.string().max(4000).optional(),
  lecturerReplyTranslated: z.string().max(4000).optional(),
  repliedAt: z.string().optional(),
  createdAt: z.string(),
});

export type CourseQuestion = z.infer<typeof CourseQuestionSchema>;

// AI Assessment Scale (Perkins et al. 2024–2025) adapted for Accessible STEM:
// Sensory accessibility (font scaling, Warm Paper, Reading Ruler) ALWAYS stays active!
export const ASSIGNMENT_AI_POLICIES = [
  'no_ai',
  'accessibility_only',
  'ai_assisted_disclosed',
] as const;
export type AssignmentAiPolicy = (typeof ASSIGNMENT_AI_POLICIES)[number];

export const ASSIGNMENT_RESPONSE_MODES = [
  'writing',
  'coding',
  'maths',
  'pdf_notes',
] as const;
export type AssignmentResponseMode = (typeof ASSIGNMENT_RESPONSE_MODES)[number];

export const CourseAssignmentSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  title: z.string().min(2).max(180),
  instructions: z.string().min(4).max(20000),
  dueDateIso: z.string().max(32).default(''),
  aiPolicy: z.enum(ASSIGNMENT_AI_POLICIES).default('accessibility_only'),
  aiPolicyNote: z.string().max(500).default(''),
  allowedModes: z
    .array(z.enum(ASSIGNMENT_RESPONSE_MODES))
    .min(1)
    .max(4)
    .default(['writing', 'coding', 'maths']),
  provenanceRecommended: z.boolean().default(true),
  firstFiveMinStarter: z.string().max(300).default(''),
  starterSteps: z.array(z.string().max(200)).max(8).default([]),
  createdAt: z.string(),
});

export type CourseAssignment = z.infer<typeof CourseAssignmentSchema>;

export const ProvenanceSnapshotSchema = z.object({
  atIso: z.string().max(40),
  elapsedSec: z.number().min(0),
  charCount: z.number().int().min(0),
  preview: z.string().max(3000),
});

export type ProvenanceSnapshot = z.infer<typeof ProvenanceSnapshotSchema>;

export const ProvenanceAiEventSchema = z.object({
  atIso: z.string().max(40),
  action: z.string().max(120),
  category: z.enum(['accessibility', 'generative']),
});

export type ProvenanceAiEvent = z.infer<typeof ProvenanceAiEventSchema>;

export const SubmissionProvenanceSchema = z.object({
  sharedByStudent: z.boolean().default(false),
  sharedFields: z.object({
    aiCompliance: z.boolean().default(true),
    activeTime: z.boolean().default(true),
    typingRatio: z.boolean().default(true),
    revisionTimeline: z.boolean().default(true),
  }),
  aiPolicyAtSubmission: z.enum(ASSIGNMENT_AI_POLICIES).default('accessibility_only'),
  studioEnforcedNoAi: z.boolean().default(false),
  activeSeconds: z.number().min(0).optional(),
  sessionCount: z.number().int().min(1).optional(),
  editEventsCount: z.number().int().min(0).optional(),
  typedChars: z.number().int().min(0).optional(),
  deletedChars: z.number().int().min(0).optional(),
  pastedChars: z.number().int().min(0).optional(),
  pasteEventsCount: z.number().int().min(0).optional(),
  largePasteCount: z.number().int().min(0).optional(),
  aiGenerativeCalls: z.number().int().min(0).optional(),
  aiAccessibilityCalls: z.number().int().min(0).optional(),
  aiEvents: z.array(ProvenanceAiEventSchema).max(30).optional(),
  snapshots: z.array(ProvenanceSnapshotSchema).max(24).optional(),
  integrityHash: z.string().max(128).optional(),
  capturedAt: z.string().max(40).optional(),
});

export type SubmissionProvenance = z.infer<typeof SubmissionProvenanceSchema>;

export const AssignmentSubmissionSchema = z.object({
  id: z.string(),
  assignmentId: z.string(),
  courseId: z.string(),
  studentUid: z.string(),
  studentName: z.string().max(80),
  format: z
    .enum(['writing', 'coding', 'maths', 'text', 'workspace_link', 'pdf_notes', 'checklist'])
    .default('writing'),
  codeLanguage: z.string().max(32).optional(),
  content: z.string().min(2).max(60000),
  workspaceId: z.string().max(128).optional(),
  fileName: z.string().max(180).optional(),
  provenance: SubmissionProvenanceSchema.optional(),
  status: z.enum(['submitted', 'reviewed']).default('submitted'),
  lecturerFeedback: z.string().max(4000).optional(),
  submittedAt: z.string(),
});

export type AssignmentSubmission = z.infer<typeof AssignmentSubmissionSchema>;

export interface CohortPassportInsights {
  enrolledCount: number;
  sharedPassportCount: number;
  topAdjustments: Array<{ id: PassportAdjustmentId; count: number; pct: number }>;
  topFormats: Array<{ id: OutputFormat; count: number; pct: number }>;
  communicationPrefs: Array<{ id: string; count: number; pct: number }>;
}

// ============================================================================
// Structured Multi-Format Artifact Payloads (with Source-Grounded Citations)
// ============================================================================

export const BulletSummaryPayloadSchema = z.object({
  headline: z.string(),
  readingLevel: z.enum(READING_LEVELS).default('everyday'),
  bullets: z.array(
    z.object({
      point: z.string(),
      detail: z.string().optional(),
      citation: SourceCitationSchema.optional(),
    })
  ),
  keyTerms: z.array(z.object({ term: z.string(), simpleMeaning: z.string() })).default([]),
  oneLineTakeaway: z.string(),
});

export const TablePayloadSchema = z.object({
  caption: z.string(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())),
  rowCitations: z.array(SourceCitationSchema.nullable()).optional(),
  takeaway: z.string().optional(),
});

export const DiagramMermaidPayloadSchema = z.object({
  caption: z.string(),
  mermaidCode: z.string(),
  plainLanguageAlt: z.string(),
});

export const VisualExplainerPayloadSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  htmlDocument: z.string(),
});

export const StepByStepPayloadSchema = z.object({
  goal: z.string(),
  analogy: z.string().optional(),
  steps: z.array(
    z.object({
      number: z.number(),
      title: z.string(),
      explanation: z.string(),
      whyItMatters: z.string().optional(),
      citation: SourceCitationSchema.optional(),
    })
  ),
});

export const TaskBreakdownPayloadSchema = z.object({
  assignmentTitle: z.string(),
  totalEstimatedMinutes: z.number(),
  firstFiveMinStarter: z.string(),
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      action: z.string(),
      estimatedMinutes: z.number(),
      difficulty: z.enum(['easy', 'medium', 'focus']),
      done: z.boolean().default(false),
    })
  ),
});

export const SyllabusDeadlinesPayloadSchema = z.object({
  courseCode: z.string().default('COURSE'),
  courseTitle: z.string(),
  deadlines: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      dueDateIso: z.string(), // YYYY-MM-DD
      type: z.enum(['exam', 'assignment', 'reading', 'lab', 'project']).default('assignment'),
      estimatedMinutes: z.number().optional(),
      weeklyMicroSteps: z.array(z.string()).default([]),
      done: z.boolean().default(false),
    })
  ),
});

export type SyllabusDeadlinesPayload = z.infer<typeof SyllabusDeadlinesPayloadSchema>;

export const QuickCheckPayloadSchema = z.object({
  topic: z.string(),
  prompts: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      hint: z.string(),
      answer: z.string(),
      citation: SourceCitationSchema.optional(),
    })
  ),
});

export type QuickCheckPayload = z.infer<typeof QuickCheckPayloadSchema>;

export const CodeExplainerPayloadSchema = z.object({
  language: z.string(),
  summary: z.string(),
  code: z.string(),
  annotations: z.array(
    z.object({
      lines: z.string(),
      explanation: z.string(),
    })
  ),
});

export const EquationExplainerPayloadSchema = z.object({
  title: z.string(),
  latex: z.string(),
  plainEnglish: z.string(),
  symbols: z.array(
    z.object({
      symbol: z.string(),
      meaning: z.string(),
      exampleValue: z.string().optional(),
    })
  ),
  workedExample: z.string().optional(),
});

export const AudioWalkthroughPayloadSchema = z.object({
  title: z.string(),
  mode: z.enum(['single_speaker', 'two_speaker_dialogue']),
  voiceName: z.string(),
  secondaryVoiceName: z.string().optional(),
  style: z.string(),
  scriptTurns: z.array(
    z.object({
      speaker: z.string().optional(),
      text: z.string(),
    })
  ),
  audioDataUrl: z.string().optional(),
  usedFallbackSpeech: z.boolean().default(false),
});

export type ArtifactType =
  | 'summary'
  | 'table'
  | 'diagram_mermaid'
  | 'visual_explainer'
  | 'steps'
  | 'tasks'
  | 'syllabus'
  | 'quick_check'
  | 'code'
  | 'equation'
  | 'audio';

export interface WorkspaceArtifact {
  id: string;
  type: ArtifactType;
  title: string;
  payload: unknown;
  inferenceSource: InferenceSource;
  readingLevel?: ReadingLevel;
  createdAt: string;
}

export interface WorkspaceMessage {
  id: string;
  role: 'user' | 'assistant' | 'format_prompt';
  text: string;
  artifactId?: string;
  inferenceSource: InferenceSource;
  createdAt: string;
}

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  const byChars = Math.ceil(text.length / 3.6);
  const byWords = Math.ceil(text.trim().split(/\s+/).filter(Boolean).length * 1.35);
  return Math.max(byChars, byWords);
}
