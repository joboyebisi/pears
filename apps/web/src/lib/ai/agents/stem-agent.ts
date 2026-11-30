'use client';

import {
  CodeExplainerPayloadSchema,
  EquationExplainerPayloadSchema,
  SyllabusDeadlinesPayloadSchema,
  TaskBreakdownPayloadSchema,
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

export type StemTechnicalFormat = 'equation' | 'code' | 'tasks' | 'syllabus';

/**
 * StemTechnicalAgent
 * Specialist agent for Equations (KaTeX + symbol legend), Annotated Code,
 * ADHD-friendly 5-Min Task Breakdowns, and Syllabus Deadline Extraction.
 */
export async function runStemTechnicalAgent(
  format: StemTechnicalFormat,
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 26000);
  const langDirective = buildLanguageDirective(ctx);

  const prompts: Record<StemTechnicalFormat, string> = {
    equation: `Extract or explain the key mathematical equation from "${ctx.resourceTitle}" (${ctx.readingLevel} level). If no explicit formula appears, provide the canonical STEM formula that best models the concept. Keep plain-English symbol meanings ultra-concise. ${extraInstruction}
Return ONLY raw JSON:
{"title":"...","latex":"A\\mathbf{v} = \\lambda\\mathbf{v}","plainEnglish":"<= 20 words","symbols":[{"symbol":"\\lambda","meaning":"<= 8 words","exampleValue":"2"}],"workedExample":"<= 28 words"}

Source:
${excerpt}`,
    code: `Write a short, clean, runnable annotated code example illustrating "${ctx.resourceTitle}" (${ctx.readingLevel} level). Keep line annotations under 14 words each. ${extraInstruction}
Return ONLY raw JSON:
{"language":"python","summary":"<= 18 words","code":"def example(x):\\n    return x * 2","annotations":[{"lines":"1-2","explanation":"<= 14 words"}]}

Source:
${excerpt}`,
    tasks: `Break "${ctx.resourceTitle}" into 4 to 6 bite-sized micro-tasks (5-15 min each) for a neurodivergent student. Include an ultra-easy First 5-Minute Starter Step. ${extraInstruction}
Return ONLY raw JSON:
{"assignmentTitle":"...","totalEstimatedMinutes":40,"firstFiveMinStarter":"<= 18 words","tasks":[{"id":"t1","title":"<= 6 words","action":"<= 16 words","estimatedMinutes":10,"difficulty":"easy","done":false}]}

Source:
${excerpt}`,
    syllabus: `Extract all exams, assignments, labs, projects, and key reading deadlines from this syllabus/course material ("${ctx.resourceTitle}"). Today's date is 2026-11-30; infer realistic YYYY-MM-DD dates if only month/day or week numbers are given. Include 2-3 calm weekly micro-steps (<= 12 words each) per deadline. ${extraInstruction}
Return ONLY raw JSON:
{"courseCode":"STEM 101","courseTitle":"...","deadlines":[{"id":"d1","title":"...","dueDateIso":"2026-12-10","type":"assignment","estimatedMinutes":45,"weeklyMicroSteps":["Step 1","Step 2"],"done":false}]}

Source:
${excerpt}`,
  };

  const replyMap = isJa
    ? {
        equation: '右側に数式と記号の意味をまとめました。',
        code: '右側に注釈付きコード解説を用意しました。',
        tasks: 'タスク計画を作成しました。まずは5分ステップから始めましょう。',
        syllabus: 'シラバスの締切と週次ステップを抽出しました。カレンダーに書き出せます。',
      }
    : {
        equation: 'Equation and symbol legend ready on the right.',
        code: 'Annotated code example ready on the right.',
        tasks: 'Task plan ready. Begin with the 5-minute starter step.',
        syllabus: 'Deadlines extracted with weekly micro-steps. Export to .ics or Google Calendar.',
      };

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt: `${prompts[format]}${langDirective}`,
      preferOnDevice: format === 'tasks',
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    });

    const raw = parseJsonSafe(res.text);
    const payload =
      format === 'equation'
        ? EquationExplainerPayloadSchema.parse(raw)
        : format === 'code'
          ? CodeExplainerPayloadSchema.parse(raw)
          : format === 'tasks'
            ? TaskBreakdownPayloadSchema.parse(raw)
            : SyllabusDeadlinesPayloadSchema.parse(raw);

    return {
      chatReply: replyMap[format],
      inferenceSource: res.inferenceSource,
      agentName: 'StemTechnicalAgent',
      artifact: {
        id: makeId('art'),
        type: format,
        title: `${ctx.resourceTitle} — ${format}`,
        payload,
        inferenceSource: res.inferenceSource,
        agentName: 'StemTechnicalAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const sentences = extractKeySentences(ctx.resourceContent, 3);
    const fallbackPayload =
      format === 'equation'
        ? {
            title: ctx.resourceTitle,
            latex: 'y = f(x)',
            plainEnglish:
              sentences[0] ||
              (isJa
                ? '入力 x から出力 y への対応関係を表す基本式です。'
                : 'Each input x maps cleanly to an output value y.'),
            symbols: [
              { symbol: 'x', meaning: isJa ? '入力変数' : 'Input variable', exampleValue: '2' },
              { symbol: 'y', meaning: isJa ? '出力結果' : 'Output result', exampleValue: '4' },
            ],
            workedExample: isJa
              ? '具体的な数値 x = 2 を代入して変化を確認しましょう。'
              : 'Substitute a simple number like x = 2 to verify the relationship.',
          }
        : format === 'code'
          ? {
              language: 'python',
              summary: sentences[0] || `Clean structured Python example for ${ctx.resourceTitle}.`,
              code: `def summarize_concept(steps):\n    for idx, step in enumerate(steps, start=1):\n        print(f"Step {idx}: {step}")\n\nsummarize_concept(["Identify input", "Apply rule", "Check result"])`,
              annotations: [
                { lines: '1', explanation: isJa ? '処理手順を関数として定義' : 'Define a clear reusable function' },
                { lines: '2-3', explanation: isJa ? '各ステップを順番に出力' : 'Walk through each step in order' },
              ],
            }
          : format === 'syllabus'
            ? {
                courseCode: 'STEM',
                courseTitle: ctx.resourceTitle,
                deadlines: [
                  {
                    id: 'd1',
                    title: isJa ? `${ctx.resourceTitle} 復習チェック` : `Review ${ctx.resourceTitle}`,
                    dueDateIso: '2026-12-07',
                    type: 'assignment' as const,
                    estimatedMinutes: 30,
                    weeklyMicroSteps: isJa
                      ? ['見出しと要点を5分で確認', '確認クイズを3問解く']
                      : ['Skim key points for 5 minutes', 'Try 3 calm recall prompts'],
                    done: false,
                  },
                ],
              }
            : {
                assignmentTitle: ctx.resourceTitle,
                totalEstimatedMinutes: 20,
                firstFiveMinStarter: isJa
                  ? `まず「${ctx.resourceTitle}」の最初の見出しとキーワード2つだけを確認しましょう。`
                  : `Read just the first heading and 2 key terms in "${ctx.resourceTitle}".`,
                tasks: [
                  {
                    id: 't1',
                    title: isJa ? '最初の5分スタート' : 'Skim the core idea',
                    action: isJa ? '要点を3つだけ拾い読む' : 'Read the first 3 key points.',
                    estimatedMinutes: 5,
                    difficulty: 'easy' as const,
                    done: false,
                  },
                  {
                    id: 't2',
                    title: isJa ? '難しい語句を2つ確認' : 'Clarify 2 unfamiliar terms',
                    action: isJa ? 'やさしい言葉で意味を確認' : 'Check plain-English meanings for 2 terms.',
                    estimatedMinutes: 10,
                    difficulty: 'medium' as const,
                    done: false,
                  },
                  {
                    id: 't3',
                    title: isJa ? '1文で振り返り' : 'One-sentence recap',
                    action: isJa ? '自分の言葉で要点をまとめる' : 'Write the main takeaway in your own words.',
                    estimatedMinutes: 5,
                    difficulty: 'focus' as const,
                    done: false,
                  },
                ],
              };

    return {
      chatReply: replyMap[format],
      inferenceSource: 'on_device',
      agentName: 'StemTechnicalAgent',
      artifact: {
        id: makeId('art'),
        type: format,
        title: `${ctx.resourceTitle} — ${format}`,
        payload: fallbackPayload,
        inferenceSource: 'on_device',
        agentName: 'StemTechnicalAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}
