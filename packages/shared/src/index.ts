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
