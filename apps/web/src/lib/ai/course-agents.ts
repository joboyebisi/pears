'use client';

import { z } from 'zod';
import {
  CohortAdaptedBriefSchema,
  type CohortAdaptedBrief,
  type CohortPassportInsights,
  type InferenceSource,
  type QuestionTiming,
  type UserRole,
} from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';

// ============================================================================
// Pears Role-Guarded Multi-Agent Course Harness (November 2026)
// Orchestrates specialized, schema-validated agents over Firebase AI Logic
// Hybrid Inference (On-Device Gemini Nano -> Firebase AI Logic -> Vertex AI).
//
// Agents:
// 1. QuestionPolisherAgent       (student | lecturer) — removes anxiety/rambling & translates
// 2. CohortMaterialAdapterAgent  (lecturer only)      — adapts slides/notes to class passports
// 3. LecturerReplyClarityAgent   (lecturer only)      — crafts calm, plain + translated replies
// 4. AssignmentScaffolderAgent   (lecturer | student) — creates 5-min starter & micro-steps
// ============================================================================

export type CourseAgentId =
  | 'question_polisher'
  | 'cohort_material_adapter'
  | 'lecturer_reply_clarity'
  | 'assignment_scaffolder';

const AGENT_ROLE_MATRIX: Record<CourseAgentId, UserRole[]> = {
  question_polisher: ['student', 'lecturer'],
  cohort_material_adapter: ['lecturer'],
  lecturer_reply_clarity: ['lecturer'],
  assignment_scaffolder: ['lecturer', 'student'],
};

export function assertAgentRoleAllowed(agent: CourseAgentId, role: UserRole): void {
  if (!AGENT_ROLE_MATRIX[agent].includes(role)) {
    throw new Error(`RBAC denied: role "${role}" is not permitted to invoke agent "${agent}".`);
  }
}

function stripJson(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

const PolishedQuestionSchema = z.object({
  polishedQuestion: z.string().min(2),
  detectedLanguage: z.string().default('en'),
  backTranslation: z.string().default(''),
  clarityNote: z.string().default(''),
  suggestedTiming: z.enum(['before_lecture', 'after_lecture', 'feedback']).default('after_lecture'),
});

export type PolishedQuestionResult = z.infer<typeof PolishedQuestionSchema> & {
  inferenceSource: InferenceSource;
};

/**
 * Agent 1: QuestionPolisherAgent
 * Helps neurodivergent & international/ESL students formulate clear, confident questions
 * in the course's teaching language (removing self-doubt/filler while preserving exact intent),
 * and returns a back-translation in the student's native language so they can verify trust.
 */
export async function runQuestionPolisherAgent(params: {
  role: UserRole;
  rawText: string;
  courseTitle: string;
  topicTitle?: string;
  teachingLanguage: 'en' | 'ja';
  studentUiLanguage: 'en' | 'ja';
  timing: QuestionTiming;
}): Promise<PolishedQuestionResult> {
  assertAgentRoleAllowed('question_polisher', params.role);

  const targetLangName = params.teachingLanguage === 'ja' ? 'polite natural Japanese (日本語)' : 'clear, concise academic English';
  const backLangName = params.studentUiLanguage === 'ja' ? 'Japanese (日本語)' : 'English';

  const systemInstruction = `You are Pears QuestionPolisherAgent, helping neurodivergent and international STEM students ask clear, low-anxiety questions or give constructive lecture feedback.
RULES:
1. Preserve the student's exact conceptual question — NEVER invent technical assumptions they didn't ask.
2. Remove apologetic filler ("sorry if this is dumb", "I might be wrong") and make it concise (1–3 calm sentences).
3. Translate smoothly into ${targetLangName}.
4. Provide a faithful back-translation into ${backLangName} so the student knows exactly what the lecturer will read.
5. Output ONLY raw valid JSON with no markdown fences.`;

  const prompt = `Course: "${params.courseTitle}"${params.topicTitle ? ` · Topic: "${params.topicTitle}"` : ''}
Context: ${params.timing}
Student draft:
${params.rawText.slice(0, 2000)}

Return ONLY JSON:
{"polishedQuestion":"...","detectedLanguage":"en or ja or other","backTranslation":"...","clarityNote":"<= 16 words explaining how it was clarified","suggestedTiming":"${params.timing}"}`;

  try {
    const res = await generateHybridContent({
      systemInstruction,
      prompt,
      preferOnDevice: params.teachingLanguage === params.studentUiLanguage,
      responseMimeType: 'application/json',
      maxOutputTokens: 700,
    });
    const parsed = PolishedQuestionSchema.parse(JSON.parse(stripJson(res.text)));
    return { ...parsed, inferenceSource: res.inferenceSource };
  } catch {
    return {
      polishedQuestion: params.rawText.trim(),
      detectedLanguage: params.studentUiLanguage,
      backTranslation: params.rawText.trim(),
      clarityNote:
        params.studentUiLanguage === 'ja'
          ? '元の文章をそのまま送信できます。'
          : 'Your original question is clear and ready to send.',
      suggestedTiming: params.timing,
      inferenceSource: 'on_device',
    };
  }
}

/**
 * Agent 2: CohortMaterialAdapterAgent (Lecturer RBAC Only)
 * Reads the course's anonymized Cohort Learning Passport Insights and adapts raw lecture
 * slides/PDF/notes into a calm UDL companion bundle (3-min pre-lecture preview, plain-language
 * summary, key terms glossary, and step-by-step guide).
 */
export async function runCohortMaterialAdapterAgent(params: {
  role: UserRole;
  courseTitle: string;
  topicTitle: string;
  rawContent: string;
  teachingLanguage: 'en' | 'ja';
  cohortInsights: CohortPassportInsights;
}): Promise<{ brief: CohortAdaptedBrief; inferenceSource: InferenceSource }> {
  assertAgentRoleAllowed('cohort_material_adapter', params.role);

  const topAdj = params.cohortInsights.topAdjustments
    .slice(0, 4)
    .map((a) => `${a.id} (${a.pct}%)`)
    .join(', ');
  const topFmt = params.cohortInsights.topFormats
    .slice(0, 4)
    .map((f) => `${f.id} (${f.pct}%)`)
    .join(', ');

  const langRule =
    params.teachingLanguage === 'ja'
      ? 'Write ALL text values in calm, plain Japanese (やさしい日本語 with parenthetical furigana for hard STEM kanji).'
      : 'Write ALL text values in concise, plain, active-voice English (short sentences, zero jargon walls).';

  const systemInstruction = `You are Pears CohortMaterialAdapterAgent assisting a university STEM lecturer under Universal Design for Learning (UDL).
${langRule}
Tailor the adaptation to the class's aggregated zero-diagnosis Learning Passport profile. Return ONLY valid raw JSON.`;

  const prompt = `Course: "${params.courseTitle}"
Topic: "${params.topicTitle}"
Cohort Passport Insights (${params.cohortInsights.sharedPassportCount} shared passports):
- Top classroom needs: ${topAdj || 'slides ahead, structured steps, concise instructions'}
- Top preferred formats: ${topFmt || 'steps, table, bullets'}

Raw Lecture Slides / Notes:
${params.rawContent.slice(0, 24000)}

Return ONLY JSON:
{"preLecturePreview":"2-3 calm sentences (<= 45 words) students can skim in 2 minutes before class","plainLanguageSummary":"3-4 short plain sentences","keyTerms":[{"term":"...","simpleMeaning":"<= 12 words"}],"stepByStepGuide":["Step 1 (<= 18 words)","Step 2","Step 3","Step 4"],"cohortTailoringNote":"1 sentence explaining how this matches the class passport profile"}`;

  try {
    const res = await generateHybridContent({
      systemInstruction,
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 1600,
    });
    const brief = CohortAdaptedBriefSchema.parse(JSON.parse(stripJson(res.text)));
    return { brief, inferenceSource: res.inferenceSource };
  } catch {
    const snippet = params.rawContent.slice(0, 260).trim();
    return {
      brief: {
        preLecturePreview: snippet || `Preview of ${params.topicTitle}.`,
        plainLanguageSummary: snippet || `Core notes for ${params.topicTitle}.`,
        keyTerms: [],
        stepByStepGuide: [
          'Skim the topic heading and core terms before class.',
          'Open the full notes in Pears Workspace to switch between Tables, Steps, or Audio.',
        ],
        cohortTailoringNote: 'Structured for low cognitive load and pre-lecture scanning.',
      },
      inferenceSource: 'on_device',
    };
  }
}

const CalmReplySchema = z.object({
  calmReply: z.string().min(2),
  translatedReply: z.string().default(''),
});

/**
 * Agent 3: LecturerReplyClarityAgent (Lecturer RBAC Only)
 * Helps lecturers send calm, concise, non-overwhelming replies — and automatically translates
 * the reply back into an international student's original language when different!
 */
export async function runLecturerReplyAgent(params: {
  role: UserRole;
  questionText: string;
  draftReply: string;
  teachingLanguage: 'en' | 'ja';
  studentOriginalLanguage?: string;
}): Promise<{ calmReply: string; translatedReply: string; inferenceSource: InferenceSource }> {
  assertAgentRoleAllowed('lecturer_reply_clarity', params.role);

  const needsTranslation =
    params.studentOriginalLanguage &&
    params.studentOriginalLanguage !== params.teachingLanguage &&
    params.studentOriginalLanguage !== 'unknown';

  const systemInstruction = `You are Pears LecturerReplyClarityAgent. Refine a lecturer's reply so it is warm, clear, concrete, and low-cognitive-load (max 3 short sentences or bullets, zero condescension). Return ONLY raw valid JSON.`;

  const prompt = `Student question: ${params.questionText.slice(0, 800)}
Lecturer draft reply: ${params.draftReply.slice(0, 1200)}
Course language: ${params.teachingLanguage}
${needsTranslation ? `Also translate the refined reply faithfully into language code "${params.studentOriginalLanguage}" in "translatedReply".` : 'Set "translatedReply" to "".'}

Return ONLY JSON: {"calmReply":"...","translatedReply":"..."}`;

  try {
    const res = await generateHybridContent({
      systemInstruction,
      prompt,
      preferOnDevice: !needsTranslation,
      responseMimeType: 'application/json',
      maxOutputTokens: 600,
    });
    const parsed = CalmReplySchema.parse(JSON.parse(stripJson(res.text)));
    return { ...parsed, inferenceSource: res.inferenceSource };
  } catch {
    return {
      calmReply: params.draftReply.trim(),
      translatedReply: '',
      inferenceSource: 'on_device',
    };
  }
}

const ScaffoldSchema = z.object({
  firstFiveMinStarter: z.string().min(2),
  starterSteps: z.array(z.string()).min(1).max(6),
});

/**
 * Agent 4: AssignmentScaffolderAgent
 * Turns a dense assignment brief into a zero-friction First 5-Minute Starter Step +
 * 4–5 calm milestone steps so neurodivergent students can initiate work immediately.
 */
export async function runAssignmentScaffolderAgent(params: {
  role: UserRole;
  title: string;
  instructions: string;
  language: 'en' | 'ja';
}): Promise<{ firstFiveMinStarter: string; starterSteps: string[]; inferenceSource: InferenceSource }> {
  assertAgentRoleAllowed('assignment_scaffolder', params.role);

  const langGuide =
    params.language === 'ja'
      ? 'Write all text in calm, concise Japanese (やさしい日本語).'
      : 'Write all text in concise, encouraging plain English.';

  try {
    const res = await generateHybridContent({
      systemInstruction: `You are Pears AssignmentScaffolderAgent. Break university STEM assignments into calm micro-steps that eliminate ADHD task-initiation paralysis. ${langGuide} Return ONLY raw valid JSON.`,
      prompt: `Assignment: "${params.title}"\nInstructions:\n${params.instructions.slice(0, 8000)}\n\nReturn ONLY JSON: {"firstFiveMinStarter":"<= 18 words","starterSteps":["Step 1 (<= 16 words)","Step 2","Step 3","Step 4"]}`,
      preferOnDevice: true,
      responseMimeType: 'application/json',
      maxOutputTokens: 600,
    });
    const parsed = ScaffoldSchema.parse(JSON.parse(stripJson(res.text)));
    return { ...parsed, inferenceSource: res.inferenceSource };
  } catch {
    return {
      firstFiveMinStarter:
        params.language === 'ja'
          ? 'まず課題文の見出しと締切だけを読み、必要な提出形式を確認しましょう。'
          : 'Open the brief, read only the prompt heading, and list 2 keywords.',
      starterSteps:
        params.language === 'ja'
          ? ['提出形式と締切を確認する', '必要な講義資料を1つ開く', '最初の見出し・箇条書きを作る', '見直して提出する']
          : ['Confirm due date and submission format', 'Open one related topic note', 'Draft 3 short outline points', 'Review calmly and submit'],
      inferenceSource: 'on_device',
    };
  }
}
