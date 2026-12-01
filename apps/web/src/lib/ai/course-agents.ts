'use client';

import { z } from 'zod';
import {
  CohortAdaptedBriefSchema,
  type AssignmentAiPolicy,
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
// 1. QuestionPolisherAgent        (student | lecturer) — removes anxiety/rambling & translates
// 2. CohortMaterialAdapterAgent   (lecturer only)      — adapts slides/notes to class passports
// 3. LecturerReplyClarityAgent    (lecturer only)      — crafts calm, plain + translated replies
// 4. AssignmentScaffolderAgent    (lecturer | student) — creates 5-min starter & micro-steps
// 5. SyllabusImporterAgent        (lecturer only)      — imports Canvas/Moodle/PDF outline -> topics
// 6. AssignmentPolicyHelperAgent  (student | lecturer) — strictly enforces Lecturer AI Policy
// ============================================================================

export type CourseAgentId =
  | 'question_polisher'
  | 'cohort_material_adapter'
  | 'lecturer_reply_clarity'
  | 'assignment_scaffolder'
  | 'syllabus_importer'
  | 'assignment_policy_helper';

const AGENT_ROLE_MATRIX: Record<CourseAgentId, UserRole[]> = {
  question_polisher: ['student', 'lecturer'],
  cohort_material_adapter: ['lecturer'],
  lecturer_reply_clarity: ['lecturer'],
  assignment_scaffolder: ['lecturer', 'student'],
  syllabus_importer: ['lecturer'],
  assignment_policy_helper: ['student', 'lecturer'],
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

  const targetLangName =
    params.teachingLanguage === 'ja'
      ? 'polite natural Japanese (日本語)'
      : 'clear, concise academic English';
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

const ImportedSyllabusSchema = z.object({
  scheduleNote: z.string().max(200).optional(),
  topics: z
    .array(
      z.object({
        weekLabel: z.string().max(40).default('Week 1'),
        title: z.string().min(2).max(180),
        instructions: z.string().max(800).default(''),
        slidesUrl: z.string().max(1000).optional(),
        readingUrl: z.string().max(1000).optional(),
        summaryNotes: z.string().max(4000).default(''),
      })
    )
    .max(16)
    .default([]),
});

export type ImportedSyllabusDraft = z.infer<typeof ImportedSyllabusSchema>;

/**
 * Agent 5: SyllabusImporterAgent (Lecturer RBAC Only)
 * Converts pasted Canvas/Moodle/PDF syllabi into structured weekly topics & instructions.
 */
export async function runSyllabusImporterAgent(params: {
  role: UserRole;
  courseTitle: string;
  rawSyllabus: string;
  teachingLanguage: 'en' | 'ja';
}): Promise<{ draft: ImportedSyllabusDraft; inferenceSource: InferenceSource }> {
  assertAgentRoleAllowed('syllabus_importer', params.role);

  const langRule =
    params.teachingLanguage === 'ja'
      ? 'Output topic titles and student instructions in calm, plain Japanese.'
      : 'Output topic titles and student instructions in concise, plain English.';

  try {
    const res = await generateHybridContent({
      systemInstruction: `You are Pears SyllabusImporterAgent helping a university lecturer import a course outline or LMS syllabus into structured weekly topics. ${langRule} Preserve any real http/https URLs for slides or readings if present in the source; never invent fake URLs. Return ONLY valid raw JSON.`,
      prompt: `Course: "${params.courseTitle}"
Raw Syllabus / Module Outline:
${params.rawSyllabus.slice(0, 20000)}

Return ONLY JSON:
{"scheduleNote":"optional class meeting time/room if mentioned","topics":[{"weekLabel":"Week 1","title":"Topic title","instructions":"1-2 calm sentences telling students what to review before/after class","slidesUrl":"optional https URL from text","readingUrl":"optional https URL from text","summaryNotes":"brief key concepts from the outline"}]}`,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 2000,
    });
    const parsed = ImportedSyllabusSchema.parse(JSON.parse(stripJson(res.text)));
    return { draft: parsed, inferenceSource: res.inferenceSource };
  } catch {
    const lines = params.rawSyllabus
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 4)
      .slice(0, 8);
    return {
      draft: {
        topics: lines.map((line, idx) => ({
          weekLabel: `Week ${idx + 1}`,
          title: line.slice(0, 120),
          instructions:
            params.teachingLanguage === 'ja'
              ? '講義前に概要を確認し、疑問点は匿名質問ボックスに送ってください。'
              : 'Skim the topic notes before class and post questions anonymously in Q&A.',
          summaryNotes: line,
        })),
      },
      inferenceSource: 'on_device',
    };
  }
}

/**
 * Agent 6: AssignmentPolicyHelperAgent
 * Strictly enforces the Lecturer's AI Assessment Scale policy inside the Assignment Studio:
 * - 'no_ai'                 -> throws policy error (hard-blocked!)
 * - 'accessibility_only'    -> ONLY simplifies/translates prompt wording or creates a checklist; NEVER writes answers
 * - 'ai_assisted_disclosed' -> provides Socratic hints/feedback, logged transparently in Provenance
 */
export async function runAssignmentPolicyHelperAgent(params: {
  role: UserRole;
  aiPolicy: AssignmentAiPolicy;
  mode: 'simplify_prompt' | 'translate_prompt' | 'socratic_hint';
  assignmentTitle: string;
  instructions: string;
  studentDraft?: string;
  targetLanguage: 'en' | 'ja';
}): Promise<{ text: string; category: 'accessibility' | 'generative'; inferenceSource: InferenceSource }> {
  assertAgentRoleAllowed('assignment_policy_helper', params.role);

  if (params.aiPolicy === 'no_ai') {
    throw new Error('AI policy block: This assignment is locked to Independent Work (No AI).');
  }

  if (params.aiPolicy === 'accessibility_only' && params.mode === 'socratic_hint') {
    throw new Error(
      'AI policy block: Only non-generative prompt accessibility aids are permitted on this assignment.'
    );
  }

  const category: 'accessibility' | 'generative' =
    params.mode === 'socratic_hint' ? 'generative' : 'accessibility';

  const langRule =
    params.targetLanguage === 'ja'
      ? 'Respond in calm, plain Japanese (やさしい日本語), under 90 Japanese characters per bullet.'
      : 'Respond in concise, plain English (<= 80 words total).';

  const modePrompt =
    params.mode === 'simplify_prompt'
      ? `Rewrite ONLY the lecturer's assignment prompt below into 3–4 short, concrete bullet points so a student with ADHD/dyslexia understands what is asked. NEVER write any part of the student's answer or solution.`
      : params.mode === 'translate_prompt'
        ? `Faithfully translate ONLY the lecturer's assignment prompt into ${params.targetLanguage === 'ja' ? 'natural Japanese' : 'plain English'}. NEVER solve or answer the prompt.`
        : `Act as a strict Socratic Coach (adapted from Jane Street's socratic-tutor). NEVER write, rewrite, or complete ANY sentence, equation, or code of the student's assignment answer. Validate one thing they did well in <= 12 words, then ask STRICTLY ONE guiding Socratic question (<= 22 words) that helps them discover the next logical improvement themselves.`;

  const res = await generateHybridContent({
    systemInstruction: `You are Pears AssignmentPolicyHelperAgent. ${langRule} Strictly obey academic integrity boundaries.`,
    prompt: `${modePrompt}

Assignment: "${params.assignmentTitle}"
Lecturer Prompt:
${params.instructions.slice(0, 6000)}
${params.mode === 'socratic_hint' && params.studentDraft ? `\nStudent's current draft:\n${params.studentDraft.slice(0, 3000)}` : ''}`,
    preferOnDevice: params.mode === 'simplify_prompt',
    maxOutputTokens: 450,
  });

  return {
    text: res.text.trim(),
    category,
    inferenceSource: res.inferenceSource,
  };
}
