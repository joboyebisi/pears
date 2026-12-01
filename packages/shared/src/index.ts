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
  'interactive_3d',
  'visual_explainer',
  'steps',
  'tasks',
  'syllabus',
  'quick_check',
  'socratic_tutor',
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
  seconds: z.number().min(0).nullish().transform((v) => v ?? undefined),
  page: z.number().int().min(1).nullish().transform((v) => v ?? undefined),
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

export const COURSE_ACCESS_MODES = ['open', 'private'] as const;
export type CourseAccessMode = (typeof COURSE_ACCESS_MODES)[number];

export const ENROLLMENT_STATUSES = ['admitted', 'pending', 'rejected'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export interface CourseMember {
  uid: string;
  displayName: string;
  status: EnrollmentStatus;
  sharePassport: boolean;
  joinedAt: string;
}

export const CourseSchema = z.object({
  id: z.string(),
  code: z.string().min(2).max(24),
  title: z.string().min(2).max(160),
  term: z.string().max(40).default('2026–2027'),
  institution: z.string().max(120).default(''),
  teachingLanguage: z.enum(['en', 'ja']).default('en'),
  accessMode: z.enum(COURSE_ACCESS_MODES).default('open'),
  meetingPlatform: z.enum(MEETING_PLATFORMS).optional(),
  meetingUrl: z.string().max(1000).optional(),
  lmsPlatform: z.enum(LMS_PLATFORMS).optional(),
  lmsUrl: z.string().max(1000).optional(),
  syllabusUrl: z.string().max(1000).optional(),
  scheduleNote: z.string().max(200).optional(),
  joinCode: z.string().min(4).max(24),
  lecturerUid: z.string(),
  lecturerName: z.string().max(80).default('Lecturer'),
  studentCount: z.number().int().min(0).default(0),
  sharedPassportCount: z.number().int().min(0).default(0),
  pendingCount: z.number().int().min(0).optional(),
  myRole: z.enum(USER_ROLES).optional(),
  myEnrollmentStatus: z.enum(ENROLLMENT_STATUSES).optional(),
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

const optStr = () => z.string().nullish().transform((v) => v ?? undefined);
const optCitation = () => SourceCitationSchema.nullish().transform((v) => v ?? undefined);

export const BulletSummaryPayloadSchema = z.object({
  headline: z.string().default('Summary'),
  readingLevel: z.enum(READING_LEVELS).nullish().transform((v) => v ?? 'everyday'),
  bullets: z.array(
    z.object({
      point: z.string(),
      detail: optStr(),
      citation: optCitation(),
    })
  ).min(1),
  keyTerms: z
    .array(z.object({ term: z.string(), simpleMeaning: z.string() }))
    .nullish()
    .transform((v) => v ?? []),
  oneLineTakeaway: z.string().default(''),
});

export const TablePayloadSchema = z.object({
  caption: z.string().default('Comparison Table'),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())),
  rowCitations: z
    .array(SourceCitationSchema.nullable())
    .nullish()
    .transform((v) => v ?? undefined),
  takeaway: optStr(),
});

export const EditorialDiagramNodeSchema = z.object({
  id: z.string().min(1).max(24),
  label: z.string().min(1).max(60),
  sublabel: z.string().max(110).nullish().transform((v) => v ?? undefined),
  detail: z.string().max(260).nullish().transform((v) => v ?? undefined),
  group: z.enum(['primary', 'secondary', 'input', 'output', 'highlight']).nullish().transform((v) => v ?? 'primary'),
  column: z.number().int().min(0).max(5).nullish().transform((v) => v ?? undefined),
  row: z.number().int().min(0).max(5).nullish().transform((v) => v ?? undefined),
});

export const EditorialDiagramEdgeSchema = z.object({
  from: z.string().min(1).max(24),
  to: z.string().min(1).max(24),
  label: z.string().max(48).nullish().transform((v) => v ?? undefined),
});

export const DiagramMermaidPayloadSchema = z.object({
  caption: z.string().default('Concept Diagram'),
  diagramType: z
    .enum(['flow', 'architecture', 'cycle', 'hierarchy', 'comparison'])
    .nullish()
    .transform((v) => v ?? 'flow'),
  nodes: z.array(EditorialDiagramNodeSchema).max(12).nullish().transform((v) => v ?? []),
  edges: z.array(EditorialDiagramEdgeSchema).max(18).nullish().transform((v) => v ?? []),
  mermaidCode: z.string().default(''),
  plainLanguageAlt: z.string().default('Concept diagram'),
});

export type DiagramPayload = z.infer<typeof DiagramMermaidPayloadSchema>;

// Strictly bounded declarative 3D Scene IR (inspired by google/three-live & open-3d-skills)
const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

export const Scene3DObjectSchema = z.object({
  id: z.string().min(1).max(32),
  label: z.string().min(1).max(60),
  description: z.string().max(240).default(''),
  shape: z
    .enum(['sphere', 'box', 'cylinder', 'cone', 'torus', 'plane', 'ring', 'octahedron'])
    .default('sphere'),
  position: Vec3Schema.default([0, 0, 0]),
  rotation: Vec3Schema.nullish().transform((v) => v ?? [0, 0, 0] as [number, number, number]),
  scale: Vec3Schema.default([1, 1, 1]),
  color: z.string().max(24).default('#3b82f6'),
  opacity: z.number().min(0.1).max(1).nullish().transform((v) => v ?? 1),
  metalness: z.number().min(0).max(1).nullish().transform((v) => v ?? 0.15),
  roughness: z.number().min(0).max(1).nullish().transform((v) => v ?? 0.45),
  explodeVector: Vec3Schema.nullish().transform((v) => v ?? undefined),
  group: optStr(),
});

export const Scene3DConnectionSchema = z.object({
  fromId: z.string().min(1).max(32),
  toId: z.string().min(1).max(32),
  color: z.string().max(24).nullish().transform((v) => v ?? '#64748b'),
  thickness: z.number().min(0.02).max(0.3).nullish().transform((v) => v ?? 0.06),
  label: optStr(),
});

export const Scene3DStepSchema = z.object({
  title: z.string().min(1).max(64),
  explanation: z.string().min(1).max(240),
  focusObjectId: optStr(),
  cameraPosition: Vec3Schema.default([5, 4, 6]),
  target: Vec3Schema.default([0, 0, 0]),
});

export const Interactive3DScenePayloadSchema = z.object({
  title: z.string().min(1).max(140),
  subtitle: optStr(),
  domain: z
    .enum(['molecule', 'geometry', 'architecture', 'biology', 'physics', 'circuit', 'concept'])
    .nullish()
    .transform((v) => v ?? 'concept'),
  showGrid: z.boolean().nullish().transform((v) => v ?? true),
  showAxes: z.boolean().nullish().transform((v) => v ?? false),
  objects: z.array(Scene3DObjectSchema).min(1).max(36),
  connections: z.array(Scene3DConnectionSchema).max(40).nullish().transform((v) => v ?? []),
  steps: z.array(Scene3DStepSchema).max(6).nullish().transform((v) => v ?? []),
  plainLanguageAlt: z.string().default('Interactive 3D STEM visualization'),
});

export type Interactive3DScenePayload = z.infer<typeof Interactive3DScenePayloadSchema>;

export const VisualExplainerPayloadSchema = z.object({
  title: z.string().default('Visual Explainer'),
  subtitle: optStr(),
  htmlDocument: z.string().min(10),
});

export const StepByStepPayloadSchema = z.object({
  goal: z.string().default('Step-by-step guide'),
  analogy: optStr(),
  steps: z.array(
    z.object({
      number: z.number(),
      title: z.string(),
      explanation: z.string(),
      whyItMatters: optStr(),
      citation: optCitation(),
    })
  ).min(1),
});

export const TaskBreakdownPayloadSchema = z.object({
  assignmentTitle: z.string().default('Study Plan'),
  totalEstimatedMinutes: z.number().nullish().transform((v) => v ?? 25),
  firstFiveMinStarter: z.string().default('Open your notes and skim the first heading.'),
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      action: z.string(),
      estimatedMinutes: z.number().nullish().transform((v) => v ?? 10),
      difficulty: z.enum(['easy', 'medium', 'focus']).nullish().transform((v) => v ?? 'easy'),
      done: z.boolean().nullish().transform((v) => v ?? false),
    })
  ).min(1),
});

export const SyllabusDeadlinesPayloadSchema = z.object({
  courseCode: z.string().nullish().transform((v) => v || 'COURSE'),
  courseTitle: z.string().default('Course Deadlines'),
  deadlines: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      dueDateIso: z.string(), // YYYY-MM-DD
      type: z.enum(['exam', 'assignment', 'reading', 'lab', 'project']).nullish().transform((v) => v ?? 'assignment'),
      estimatedMinutes: z.number().nullish().transform((v) => v ?? undefined),
      weeklyMicroSteps: z.array(z.string()).nullish().transform((v) => v ?? []),
      done: z.boolean().nullish().transform((v) => v ?? false),
    })
  ),
});

export type SyllabusDeadlinesPayload = z.infer<typeof SyllabusDeadlinesPayloadSchema>;

export const QuickCheckPayloadSchema = z.object({
  topic: z.string().default('Quick Check'),
  prompts: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      hint: z.string().default('Think about the main concept from the notes.'),
      answer: z.string(),
      citation: optCitation(),
    })
  ).min(1),
});

export type QuickCheckPayload = z.infer<typeof QuickCheckPayloadSchema>;

// Neurodivergent-Adapted Socratic Tutor (inspired by janestreet/agent_skills/socratic-tutor)
// Calm growth mastery states ('new' -> 'exploring' -> 'getting_it' -> 'solid') replace punitive numeric scores.
export const SOCRATIC_MASTERY_LEVELS = ['new', 'exploring', 'getting_it', 'solid'] as const;
export type SocraticMasteryLevel = (typeof SOCRATIC_MASTERY_LEVELS)[number];

export const SocraticSubskillSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string().default(''),
  mastery: z.enum(SOCRATIC_MASTERY_LEVELS).nullish().transform((v) => v ?? 'new'),
  attempts: z.number().int().min(0).nullish().transform((v) => v ?? 0),
});

export const SocraticQuestionSchema = z.object({
  prompt: z.string().min(4),
  gentleHint: z.string().default('Look back at the core definition in your notes.'),
  workedStep: z.string().default(''),
  isSpacedReview: z.boolean().nullish().transform((v) => v ?? false),
  citation: optCitation(),
});

export const SocraticHistoryTurnSchema = z.object({
  subskillId: z.string(),
  question: z.string(),
  studentAnswer: z.string(),
  coachFeedback: z.string(),
  outcome: z.enum(['solid', 'partial', 'skipped']).default('partial'),
  atIso: z.string(),
});

export const SocraticTutorPayloadSchema = z.object({
  topic: z.string().default('Guided Study'),
  phase: z
    .enum(['diagnostic', 'guided', 'spaced_review', 'complete'])
    .nullish()
    .transform((v) => v ?? 'diagnostic'),
  subskills: z.array(SocraticSubskillSchema).min(2).max(8),
  activeSubskillId: z.string(),
  currentQuestion: SocraticQuestionSchema,
  history: z
    .array(SocraticHistoryTurnSchema)
    .nullish()
    .transform((v) => v ?? []),
});

export type SocraticTutorPayload = z.infer<typeof SocraticTutorPayloadSchema>;

export const CodeExplainerPayloadSchema = z.object({
  language: z.string().default('python'),
  summary: z.string().default('Annotated code walkthrough'),
  code: z.string().min(1),
  annotations: z
    .array(
      z.object({
        lines: z.string(),
        explanation: z.string(),
      })
    )
    .nullish()
    .transform((v) => v ?? []),
});

export const EquationExplainerPayloadSchema = z.object({
  title: z.string().default('Key Equation'),
  latex: z.string().min(1),
  plainEnglish: z.string().default(''),
  symbols: z
    .array(
      z.object({
        symbol: z.string(),
        meaning: z.string(),
        exampleValue: optStr(),
      })
    )
    .nullish()
    .transform((v) => v ?? []),
  workedExample: optStr(),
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
  | 'interactive_3d'
  | 'visual_explainer'
  | 'steps'
  | 'tasks'
  | 'syllabus'
  | 'quick_check'
  | 'socratic_tutor'
  | 'code'
  | 'equation'
  | 'audio';

export interface WorkspaceArtifact {
  id: string;
  type: ArtifactType;
  title: string;
  payload: unknown;
  inferenceSource: InferenceSource;
  agentName?: string;
  readingLevel?: ReadingLevel;
  createdAt: string;
}

export interface WorkspaceMessage {
  id: string;
  role: 'user' | 'assistant' | 'format_prompt';
  text: string;
  artifactId?: string;
  agentName?: string;
  inferenceSource: InferenceSource;
  createdAt: string;
}

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  const byChars = Math.ceil(text.length / 3.6);
  const byWords = Math.ceil(text.trim().split(/\s+/).filter(Boolean).length * 1.35);
  return Math.max(byChars, byWords);
}
