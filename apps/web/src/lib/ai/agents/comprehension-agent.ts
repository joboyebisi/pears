'use client';

import {
  BulletSummaryPayloadSchema,
  QuickCheckPayloadSchema,
  StepByStepPayloadSchema,
  TablePayloadSchema,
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

export type ComprehensionFormat = 'bullets' | 'table' | 'steps' | 'quick_check';

/**
 * ComprehensionAgent
 * Specialist agent for Bullets, Comparison Tables, Step-by-Step Walkthroughs,
 * and Low-Stress Quick Check recall prompts with source-grounded citations.
 */
export async function runComprehensionAgent(
  format: ComprehensionFormat,
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 26000);
  const langDirective = buildLanguageDirective(ctx);

  const prompts: Record<ComprehensionFormat, string> = {
    bullets: `Summarize "${ctx.resourceTitle}" (${ctx.readingLevel} level). STRICTLY 3 to 5 bullets, MAX 14 words per bullet point, 1 short detail sentence max.
When the source includes [MM:SS] timestamps or [Page N] markers, attach an exact grounded "citation": {"label":"04:12","seconds":252} or {"label":"p. 3","page":3}. Omit citation if none exists. ${extraInstruction}
Return ONLY raw JSON:
{"headline":"...","readingLevel":"${ctx.readingLevel}","bullets":[{"point":"Short point","detail":"1 short sentence"}],"keyTerms":[{"term":"...","simpleMeaning":"<= 12 words"}],"oneLineTakeaway":"<= 18 words"}

Source:
${excerpt}`,
    table: `Convert "${ctx.resourceTitle}" into a crisp comparison table (${ctx.readingLevel} level). MAX 4 columns, MAX 6 rows, MAX 10 words per cell.
If source has [MM:SS] or [Page N] markers, include matching "rowCitations" array. ${extraInstruction}
Return ONLY raw JSON:
{"caption":"...","columns":["Col 1","Col 2","Col 3"],"rows":[["...","...","..."]],"takeaway":"<= 15 words"}

Source:
${excerpt}`,
    steps: `Explain "${ctx.resourceTitle}" step by step (${ctx.readingLevel} level). STRICTLY 4 to 6 numbered steps, MAX 2 short sentences per step, plus 1 short everyday analogy.
When source has [MM:SS] or [Page N] markers, attach grounded "citation". ${extraInstruction}
Return ONLY raw JSON:
{"goal":"<= 12 words","analogy":"<= 25 words","steps":[{"number":1,"title":"<= 6 words","explanation":"<= 25 words","whyItMatters":"<= 14 words"}]}

Source:
${excerpt}`,
    quick_check: `Create EXACTLY 3 calm, low-stress active-recall self-check prompts from "${ctx.resourceTitle}" (${ctx.readingLevel} level). Keep questions friendly and answers concise (<= 22 words). Include a gentle 1-sentence hint. ${extraInstruction}
Return ONLY raw JSON:
{"topic":"...","prompts":[{"id":"q1","question":"...","hint":"...","answer":"..."}]}

Source:
${excerpt}`,
  };

  const typeMap = {
    bullets: 'summary' as const,
    table: 'table' as const,
    steps: 'steps' as const,
    quick_check: 'quick_check' as const,
  };

  const replyMap = isJa
    ? {
        bullets: '右側に要点と出典リンクをまとめました。',
        table: '右側に比較表をまとめました。',
        steps: '右側に手順解説を用意しました。「1ステップずつ」表示も使えます。',
        quick_check: 'スコアなしの穏やかな確認クイズを3問用意しました。',
      }
    : {
        bullets: 'Bullet summary ready with source citations on the right.',
        table: 'Comparison table ready on the right.',
        steps: 'Step-by-step guide ready. Try "One step at a time" to stay focused.',
        quick_check: '3 calm self-check prompts ready — no scores, just gentle recall.',
      };

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt: `${prompts[format]}${langDirective}`,
      preferOnDevice: true,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    });

    const raw = parseJsonSafe(res.text);
    const payload =
      format === 'bullets'
        ? BulletSummaryPayloadSchema.parse(raw)
        : format === 'table'
          ? TablePayloadSchema.parse(raw)
          : format === 'steps'
            ? StepByStepPayloadSchema.parse(raw)
            : QuickCheckPayloadSchema.parse(raw);

    return {
      chatReply: replyMap[format],
      inferenceSource: res.inferenceSource,
      agentName: 'ComprehensionAgent',
      artifact: {
        id: makeId('art'),
        type: typeMap[format],
        title: `${ctx.resourceTitle} — ${format.replace('_', ' ')}`,
        payload,
        inferenceSource: res.inferenceSource,
        agentName: 'ComprehensionAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const top = extractKeySentences(ctx.resourceContent, 4);
    const baseText = top[0] || ctx.resourceContent.slice(0, 140) || ctx.resourceTitle;

    const fallbackPayload =
      format === 'table'
        ? {
            caption: ctx.resourceTitle,
            columns: isJa ? ['トピック', '要点', '次の確認'] : ['Topic', 'Core Idea', 'Next Step'],
            rows: (top.length ? top : [baseText]).map((s, i) => [
              `${isJa ? '要点' : 'Point'} ${i + 1}`,
              s.slice(0, 88),
              isJa ? '復習' : 'Review',
            ]),
            takeaway: baseText.slice(0, 100),
          }
        : format === 'steps'
          ? {
              goal: ctx.resourceTitle,
              steps: (top.length ? top : [baseText]).map((s, i) => ({
                number: i + 1,
                title: `${isJa ? 'ステップ' : 'Step'} ${i + 1}`,
                explanation: s,
              })),
            }
          : format === 'quick_check'
            ? {
                topic: ctx.resourceTitle,
                prompts: [
                  {
                    id: 'q1',
                    question: isJa
                      ? `「${ctx.resourceTitle}」の最も重要な要点を自分の言葉で説明すると？`
                      : `In one plain sentence, what is the main idea of "${ctx.resourceTitle}"?`,
                    hint: isJa ? '最初の見出しや結論を思い出してみましょう。' : 'Look back at the core takeaway.',
                    answer: baseText.slice(0, 140),
                  },
                  {
                    id: 'q2',
                    question: isJa
                      ? 'この内容が実際の問題や実験でどう役立ちますか？'
                      : 'How does this concept apply to a concrete STEM example?',
                    hint: isJa ? '身近な具体例を1つ挙げてみましょう。' : 'Connect it to one real example.',
                    answer: (top[1] || baseText).slice(0, 140),
                  },
                  {
                    id: 'q3',
                    question: isJa
                      ? '次に確認しておきたい専門用語や疑問点はありますか？'
                      : 'Which single term or step needs one more quick review?',
                    hint: isJa ? '1つだけ絞ると負担が少なくなります。' : 'Pick just one item to keep focus calm.',
                    answer: (top[2] || baseText).slice(0, 140),
                  },
                ],
              }
            : {
                headline: ctx.resourceTitle,
                readingLevel: ctx.readingLevel,
                bullets: (top.length ? top : [baseText]).map((p) => ({ point: p })),
                keyTerms: [],
                oneLineTakeaway: baseText.slice(0, 120),
              };

    return {
      chatReply: replyMap[format],
      inferenceSource: 'on_device',
      agentName: 'ComprehensionAgent',
      artifact: {
        id: makeId('art'),
        type: typeMap[format],
        title: `${ctx.resourceTitle} — ${format.replace('_', ' ')}`,
        payload: fallbackPayload,
        inferenceSource: 'on_device',
        agentName: 'ComprehensionAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}
