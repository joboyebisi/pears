'use client';

import { z } from 'zod';
import {
  SocraticTutorPayloadSchema,
  type InferenceSource,
  type SocraticMasteryLevel,
  type SocraticTutorPayload,
} from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  buildLanguageDirective,
  extractKeySentences,
  getSystemPrompt,
  makeId,
  parseJsonSafe,
  type HarnessContext,
  type HarnessRunResult,
} from './shared';

/**
 * SocraticTutorAgent (Neurodivergent-Adapted from janestreet/agent_skills/socratic-tutor)
 * - Decomposes any lecture/PDF/video into 4–6 concrete STEM subskills.
 * - Uses calm growth states ('new' -> 'exploring' -> 'getting_it' -> 'solid') instead of anxiety-inducing 0–5 scores.
 * - Strictly 1 short question at a time, with always-available Gentle Hint & Worked Step escape hatch.
 * - Gently revisits earlier 'exploring'/'getting_it' subskills for spaced consolidation.
 */
export async function runSocraticTutorInitAgent(
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 24000);

  const prompt = `You are Pears SocraticTutorAgent (adapted from Jane Street's socratic-tutor for neurodivergent & international STEM learners).
RULES:
1. Break "${ctx.resourceTitle}" (${ctx.readingLevel} level) into 4 to 6 bite-sized, concrete subskills ordered from foundational to applied.
2. Create ONE warm, concrete diagnostic question for subskill 1 (STRICTLY 1 question, <= 24 words, never a multi-part wall).
3. Include a supportive "gentleHint" (<= 18 words) and a clear "workedStep" escape-hatch explanation (<= 30 words) so the student never feels trapped.
4. If the source contains [Page N] or [MM:SS], attach an exact grounded "citation". ${extraInstruction}

Return ONLY raw valid JSON:
{"topic":"...","phase":"diagnostic","subskills":[{"id":"s1","title":"<= 6 words","summary":"<= 14 words","mastery":"new","attempts":0},{"id":"s2","title":"...","summary":"...","mastery":"new","attempts":0}],"activeSubskillId":"s1","currentQuestion":{"prompt":"1 short concrete question?","gentleHint":"<= 18 words","workedStep":"<= 30 words","isSpacedReview":false},"history":[]}

Source:
${excerpt}${buildLanguageDirective(ctx)}`;

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    });

    const parsed = SocraticTutorPayloadSchema.parse(parseJsonSafe(res.text));
    const validIds = new Set(parsed.subskills.map((s) => s.id));
    const safeActive = validIds.has(parsed.activeSubskillId)
      ? parsed.activeSubskillId
      : parsed.subskills[0].id;

    const payload: SocraticTutorPayload = {
      ...parsed,
      activeSubskillId: safeActive,
      history: [],
    };

    return {
      chatReply: isJa
        ? '右側にサブスキルマップと1問目の対話チューターを用意しました。自分のペースで1問ずつ進められます。'
        : 'Socratic Tutor & Subskill Map ready on the right — 1 calm question at a time, with hints always available.',
      inferenceSource: res.inferenceSource,
      agentName: 'SocraticTutorAgent',
      artifact: {
        id: makeId('art'),
        type: 'socratic_tutor',
        title: isJa ? `${ctx.resourceTitle} — 対話チューター` : `${ctx.resourceTitle} — Socratic Tutor`,
        payload,
        inferenceSource: res.inferenceSource,
        agentName: 'SocraticTutorAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const sentences = extractKeySentences(ctx.resourceContent, 4);
    const s0 = sentences[0] || ctx.resourceTitle;
    const s1 = sentences[1] || s0;
    const s2 = sentences[2] || s0;

    const fallback: SocraticTutorPayload = {
      topic: ctx.resourceTitle,
      phase: 'diagnostic',
      subskills: [
        {
          id: 's1',
          title: isJa ? '基本概念の把握' : 'Core Definition',
          summary: s0.slice(0, 80),
          mastery: 'new',
          attempts: 0,
        },
        {
          id: 's2',
          title: isJa ? '仕組みと関係性' : 'How Parts Connect',
          summary: s1.slice(0, 80),
          mastery: 'new',
          attempts: 0,
        },
        {
          id: 's3',
          title: isJa ? '具体例への当てはめ' : 'Concrete Example',
          summary: s2.slice(0, 80),
          mastery: 'new',
          attempts: 0,
        },
        {
          id: 's4',
          title: isJa ? '自分の言葉での整理' : 'Applied Synthesis',
          summary: isJa ? '学んだ内容を1文でつなげる' : 'Connect the concept to a practical STEM problem.',
          mastery: 'new',
          attempts: 0,
        },
      ],
      activeSubskillId: 's1',
      currentQuestion: {
        prompt: isJa
          ? `「${ctx.resourceTitle}」を一言で表すと、何が一番のポイントだと思いますか？`
          : `In your own words, what is the single main idea behind "${ctx.resourceTitle}"?`,
        gentleHint: isJa
          ? '専門用語を使わなくても大丈夫です。身近な言い換えで考えてみましょう。'
          : 'No formal jargon needed — try describing what it does in everyday words.',
        workedStep: s0.slice(0, 160),
        isSpacedReview: false,
      },
      history: [],
    };

    return {
      chatReply: isJa
        ? '右側にサブスキルマップと対話チューターを用意しました。'
        : 'Socratic Tutor & Subskill Map ready on the right.',
      inferenceSource: 'on_device',
      agentName: 'SocraticTutorAgent',
      artifact: {
        id: makeId('art'),
        type: 'socratic_tutor',
        title: isJa ? `${ctx.resourceTitle} — 対話チューター` : `${ctx.resourceTitle} — Socratic Tutor`,
        payload: fallback,
        inferenceSource: 'on_device',
        agentName: 'SocraticTutorAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}

const StepResponseSchema = z.object({
  coachFeedback: z.string().min(2),
  outcome: z.enum(['solid', 'partial', 'skipped']).default('partial'),
  updatedMastery: z.enum(['new', 'exploring', 'getting_it', 'solid']).default('exploring'),
  nextSubskillId: z.string().optional(),
  nextQuestion: z.object({
    prompt: z.string().min(4),
    gentleHint: z.string().default('Break it down to one small piece first.'),
    workedStep: z.string().default(''),
    isSpacedReview: z.boolean().nullish().transform((v) => v ?? false),
  }),
});

/**
 * Evaluates one student answer warmly, updates subskill mastery,
 * and returns strictly ONE next guiding question (with gentle spaced review when ready).
 */
export async function runSocraticTutorStepAgent(params: {
  payload: SocraticTutorPayload;
  studentAnswer: string;
  targetSubskillId?: string;
  resourceContent: string;
  language: 'en' | 'ja';
  readingLevel: 'everyday' | 'high_school' | 'university';
}): Promise<{ nextPayload: SocraticTutorPayload; coachFeedback: string; inferenceSource: InferenceSource }> {
  const isJa = params.language === 'ja';
  const currentSub =
    params.payload.subskills.find((s) => s.id === (params.targetSubskillId || params.payload.activeSubskillId)) ||
    params.payload.subskills[0];

  // Pick a calm next subskill candidate (or revisit an earlier 'exploring' subskill for spaced review)
  const otherSubskills = params.payload.subskills.filter((s) => s.id !== currentSub.id);
  const nextNew = otherSubskills.find((s) => s.mastery === 'new' || s.mastery === 'exploring');
  const reviewCandidate = params.payload.subskills.find(
    (s) => s.id !== currentSub.id && s.mastery === 'getting_it' && params.payload.history.length >= 2
  );
  const suggestedNext = params.targetSubskillId
    ? currentSub
    : reviewCandidate || nextNew || otherSubskills[0] || currentSub;

  const langGuide = isJa
    ? 'Write ALL feedback and questions in warm, calm, concise Japanese (やさしい日本語). Keep feedback <= 60 characters and question <= 55 characters.'
    : 'Write ALL feedback and questions in warm, calm, concise plain English. Validate what the student got right first (<= 24 words), then ask strictly ONE focused follow-up question (<= 22 words).';

  const prompt = `You are Pears SocraticTutorAgent (inclusive neurodivergent Socratic coaching).
Topic: "${params.payload.topic}" (${params.readingLevel} level)
Current subskill: ${currentSub.id} — "${currentSub.title}" (${currentSub.summary})
Question asked: "${params.payload.currentQuestion.prompt}"
Student's response: "${params.studentAnswer.slice(0, 1200)}"

All subskills:
${params.payload.subskills.map((s) => `- ${s.id}: ${s.title} [${s.mastery}]`).join('\n')}

Suggested next subskill: ${suggestedNext.id} (${suggestedNext.title})${reviewCandidate && suggestedNext.id === reviewCandidate.id ? ' — gentle spaced check-in!' : ''}

RULES:
1. NEVER shame or say blunt "Wrong!". Acknowledge any accurate intuition first, then gently clarify or nudge.
2. Update "updatedMastery" for ${currentSub.id}: "solid" if clearly understood, "getting_it" if mostly right, "exploring" if still building intuition.
3. Ask strictly ONE short next question in "nextQuestion.prompt" (either deepening ${currentSub.id} if "exploring", or moving to ${suggestedNext.id} if "getting_it"/"solid").
4. Always provide a supportive "gentleHint" and concise "workedStep".
${langGuide}

Reference excerpt:
${params.resourceContent.slice(0, 10000)}

Return ONLY raw JSON:
{"coachFeedback":"...","outcome":"solid|partial|skipped","updatedMastery":"new|exploring|getting_it|solid","nextSubskillId":"${suggestedNext.id}","nextQuestion":{"prompt":"...","gentleHint":"...","workedStep":"...","isSpacedReview":${Boolean(reviewCandidate && suggestedNext.id === reviewCandidate.id)}}}`;

  try {
    const res = await generateHybridContent({
      systemInstruction: isJa
        ? 'あなたは穏やかで励まし上手なソクラテス式STEMチューターです。有効なJSONのみを返してください。'
        : 'You are a warm, calm, concise Socratic STEM tutor for neurodivergent learners. Return ONLY valid raw JSON.',
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 1024,
    });

    const parsed = StepResponseSchema.parse(parseJsonSafe(res.text));

    const updatedSubskills = params.payload.subskills.map((s) =>
      s.id === currentSub.id
        ? {
            ...s,
            mastery: parsed.updatedMastery as SocraticMasteryLevel,
            attempts: (s.attempts || 0) + 1,
          }
        : s
    );

    const allSolid = updatedSubskills.every((s) => s.mastery === 'solid');
    const validIds = new Set(updatedSubskills.map((s) => s.id));
    const nextActiveId =
      parsed.nextSubskillId && validIds.has(parsed.nextSubskillId)
        ? parsed.nextSubskillId
        : suggestedNext.id;

    const nextPayload: SocraticTutorPayload = {
      ...params.payload,
      phase: allSolid
        ? 'complete'
        : parsed.nextQuestion.isSpacedReview
          ? 'spaced_review'
          : 'guided',
      subskills: updatedSubskills,
      activeSubskillId: nextActiveId,
      currentQuestion: {
        prompt: parsed.nextQuestion.prompt,
        gentleHint: parsed.nextQuestion.gentleHint,
        workedStep: parsed.nextQuestion.workedStep,
        isSpacedReview: Boolean(parsed.nextQuestion.isSpacedReview),
      },
      history: [
        ...params.payload.history.slice(-15),
        {
          subskillId: currentSub.id,
          question: params.payload.currentQuestion.prompt,
          studentAnswer: params.studentAnswer.trim() || (isJa ? '(スキップ)' : '(Skipped)'),
          coachFeedback: parsed.coachFeedback,
          outcome: parsed.outcome,
          atIso: new Date().toISOString(),
        },
      ],
    };

    return {
      nextPayload,
      coachFeedback: parsed.coachFeedback,
      inferenceSource: res.inferenceSource,
    };
  } catch {
    const nextMastery: SocraticMasteryLevel =
      params.studentAnswer.trim().length > 12 ? 'getting_it' : 'exploring';
    const updatedSubskills = params.payload.subskills.map((s) =>
      s.id === currentSub.id
        ? { ...s, mastery: nextMastery, attempts: (s.attempts || 0) + 1 }
        : s
    );
    const feedback = isJa
      ? '良い視点です。今の考え方をもとに次のサブスキルも確認してみましょう。'
      : 'Good thinking — let’s build on that with one quick question on the next subskill.';
    const nextPayload: SocraticTutorPayload = {
      ...params.payload,
      phase: 'guided',
      subskills: updatedSubskills,
      activeSubskillId: suggestedNext.id,
      currentQuestion: {
        prompt: isJa
          ? `「${suggestedNext.title}」について、自分の言葉で1つ特徴を挙げると？`
          : `How would you describe "${suggestedNext.title}" in one plain sentence?`,
        gentleHint: suggestedNext.summary || (isJa ? '身近な例に置き換えてみましょう。' : 'Think of one everyday example.'),
        workedStep: suggestedNext.summary || params.payload.topic,
        isSpacedReview: false,
      },
      history: [
        ...params.payload.history.slice(-15),
        {
          subskillId: currentSub.id,
          question: params.payload.currentQuestion.prompt,
          studentAnswer: params.studentAnswer.trim() || '(Skipped)',
          coachFeedback: feedback,
          outcome: 'partial',
          atIso: new Date().toISOString(),
        },
      ],
    };
    return { nextPayload, coachFeedback: feedback, inferenceSource: 'on_device' };
  }
}
