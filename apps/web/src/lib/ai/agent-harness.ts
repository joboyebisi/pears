'use client';

import {
  BulletSummaryPayloadSchema,
  TablePayloadSchema,
  DiagramMermaidPayloadSchema,
  VisualExplainerPayloadSchema,
  StepByStepPayloadSchema,
  TaskBreakdownPayloadSchema,
  SyllabusDeadlinesPayloadSchema,
  QuickCheckPayloadSchema,
  CodeExplainerPayloadSchema,
  EquationExplainerPayloadSchema,
  type ArtifactType,
  type InferenceSource,
  type OutputFormat,
  type ReadingLevel,
  type WorkspaceArtifact,
} from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  synthesizeSingleSpeakerAudio,
  synthesizeTwoSpeakerStudyDialogue,
} from '@/lib/ai/tts-engine';

// ============================================================================
// Pears Strict Non-Verbose Agentic Harness (November 2026)
// Hard cognitive-load rules:
// - Chat turns: STRICT <= 2 short sentences (<= 28 words). Zero filler.
// - Max 3 back-and-forth turns before concrete output renders in Output Panel.
// - Bullets: max 5 bullets, <= 14 words per bullet.
// - Table cells: <= 10 words per cell.
// ============================================================================

const STRICT_NON_VERBOSE_SYSTEM = `You are Pears, a calm study assistant for neurodivergent students.
STRICT NON-VERBOSITY RULES (NEVER VIOLATE):
1. ZERO greetings or filler ("Sure!", "Great question!", "Here is a comprehensive overview", "Let's dive in").
2. For chat replies: MAXIMUM 2 short sentences (under 28 words total).
3. Use short, concrete, active-voice sentences. One idea per sentence.
4. Never repeat the user's question back to them.
5. Never exceed 3 back-and-forth exchanges — produce the requested format directly.
6. When JSON is requested, return ONLY raw valid JSON matching the exact schema with no markdown fences.`;

const STRICT_NON_VERBOSE_SYSTEM_JA = `あなたは神経発達症（ADHD・ディスレクシア・ASD等）の大学生を支える穏やかな学習アシスタント「Pears」です。
厳守ルール（非冗長・低認知負荷）：
1. 前置き・挨拶・感嘆文は一切禁止（「承知いたしました！」「素晴らしい質問ですね」「詳しく解説します」などは書かない）。
2. チャット返答は最大2文・70文字以内。1文につき1つの要点だけを書く。
3. 穏やかな「です・ます」調で、短く具体的な表現を使う。
4. ユーザーの質問を繰り返さない。
5. JSONを求められた場合は、マークダウンのコードブロックなしで有効なJSONのみを返す（JSONキー名は英語スキーマのまま維持し、値のテキストを自然な日本語にする）。`;

export interface HarnessContext {
  resourceTitle: string;
  resourceContent: string;
  readingLevel: ReadingLevel;
  verbosity: 'brief' | 'balanced' | 'detailed';
  ttsVoice: string;
  userTurnCount?: number;
  outputLanguage?: 'en' | 'ja';
  furiganaAssist?: boolean;
}

function buildLanguageDirective(ctx: HarnessContext): string {
  if (ctx.outputLanguage !== 'ja') return '';
  const levelGuide =
    ctx.readingLevel === 'everyday'
      ? ctx.furiganaAssist !== false
        ? '「やさしい日本語」で書く（短い文、平易な語彙、難しいSTEM専門漢字には括弧でふりがなを添える例：光合成（こうごうせい）、微分（びぶん））。'
        : '「やさしい日本語」で書く（短い文、平易な語彙）。'
      : ctx.readingLevel === 'university'
        ? '大学のSTEM専門水準の簡潔な日本語で書き、主要な英語専門用語は括弧で併記する（例：固有値 (eigenvalue)）。'
        : '高校〜大学基礎水準の分かりやすい標準的な日本語で簡潔に書く。';
  return `\nLANGUAGE REQUIREMENT: Write ALL human-readable output values in natural, native Japanese (日本語), even if the source material is in English. Keep JSON field keys exact. ${levelGuide}`;
}

export interface HarnessRunResult {
  chatReply: string;
  artifact?: WorkspaceArtifact;
  suggestedChips?: Array<{ label: string; format: OutputFormat; prompt: string }>;
  inferenceSource: InferenceSource;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const startObj = trimmed.indexOf('{');
  const endObj = trimmed.lastIndexOf('}');
  if (startObj >= 0 && endObj > startObj) {
    return trimmed.slice(startObj, endObj + 1);
  }
  return trimmed;
}

export function detectRequestedFormat(userMessage: string): OutputFormat | 'chat' {
  const lower = userMessage.toLowerCase();
  if (/(syllabus|due date|deadlines|calendar|ics|semester schedule|シラバス|締切|締め切り|提出期限|日程)/.test(lower))
    return 'syllabus';
  if (/(quick check|active recall|flashcard|self[- ]test|quiz|test me|recall|確認|クイズ|小テスト|復習問題|暗記)/.test(lower))
    return 'quick_check';
  if (/(audio|read aloud|listen|speak|podcast|voice|narrate|音声|読み上げ|聴く|聞く|ポッドキャスト)/.test(lower))
    return 'audio';
  if (/(visual explainer|visual page|interactive page|infographic|slide|card deck|ビジュアル|視覚解説|スライド)/.test(lower))
    return 'visual_explainer';
  if (/(diagram|flowchart|chart|mind ?map|schematic|visual|map out|図解|図に|フローチャート|マインドマップ)/.test(lower))
    return 'diagram';
  if (/(table|compare|comparison|matrix|grid|columns|表に|比較表|一覧表|マトリクス)/.test(lower))
    return 'table';
  if (/(task|assignment|checklist|break ?down|to-?do|plan|schedule|deadline|タスク|課題|チェックリスト|分解|計画)/.test(lower))
    return 'tasks';
  if (/(equation|formula|math|latex|solve|symbol|variable|数式|公式|方程式|記号)/.test(lower))
    return 'equation';
  if (/(code|python|javascript|typescript|kotlin|java|c\+\+|snippet|program|algorithm|コード|プログラム|アルゴリズム)/.test(lower))
    return 'code';
  if (/(step[- ]by[- ]step|walk ?through|how does|explain simply|simpler|手順|ステップ|順番に|わかりやすく|簡単に)/.test(lower))
    return 'steps';
  if (/(bullet|summary|summarize|summarise|key points|tl;?dr|notes|brief|shorter|箇条書き|要約|まとめ|要点|短く)/.test(lower))
    return 'bullets';
  return 'chat';
}

function buildOfflineLocalFallbackArtifact(
  format: OutputFormat,
  ctx: HarnessContext
): HarnessRunResult {
  const sentences = ctx.resourceContent
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
  const top = sentences.slice(0, 5);
  const now = new Date().toISOString();

  if (format === 'table') {
    const rows = (top.length ? top : [ctx.resourceContent.slice(0, 120) || 'Captured study note']).map(
      (s, i) => [`Point ${i + 1}`, s.slice(0, 90), 'Review']
    );
    return {
      chatReply: 'Table ready on the right.',
      inferenceSource: 'on_device',
      artifact: {
        id: makeId('art'),
        type: 'table',
        title: `${ctx.resourceTitle} — Table`,
        inferenceSource: 'on_device',
        readingLevel: ctx.readingLevel,
        createdAt: now,
        payload: {
          caption: ctx.resourceTitle,
          columns: ['Topic', 'Core Idea', 'Next Step'],
          rows,
        },
      },
    };
  }

  if (format === 'tasks') {
    const tasks = [
      {
        id: 't1',
        title: 'Skim the core idea',
        action: `Read the first 3 key points of "${ctx.resourceTitle}".`,
        estimatedMinutes: 5,
        difficulty: 'easy' as const,
        done: false,
      },
      {
        id: 't2',
        title: 'Clarify 2 hard terms',
        action: 'Pick two unfamiliar terms and ask for a plain-English analogy.',
        estimatedMinutes: 10,
        difficulty: 'medium' as const,
        done: false,
      },
      {
        id: 't3',
        title: 'Two-sentence recap',
        action: 'Write or speak the main takeaway in your own words.',
        estimatedMinutes: 5,
        difficulty: 'focus' as const,
        done: false,
      },
    ];
    return {
      chatReply: 'Task plan ready. Start with the 5-minute step.',
      inferenceSource: 'on_device',
      artifact: {
        id: makeId('art'),
        type: 'tasks',
        title: `${ctx.resourceTitle} — Tasks`,
        inferenceSource: 'on_device',
        readingLevel: ctx.readingLevel,
        createdAt: now,
        payload: {
          assignmentTitle: ctx.resourceTitle,
          totalEstimatedMinutes: 20,
          firstFiveMinStarter: tasks[0].action,
          tasks,
        },
      },
    };
  }

  if (format === 'diagram') {
    const safeTitle = ctx.resourceTitle.replace(/["\[\]]/g, '').slice(0, 34);
    const mermaidCode = `flowchart TD
  A["${safeTitle}"] --> B["Core Concept"]
  A --> C["Key Steps"]
  B --> D["Plain Meaning"]
  C --> E["Example"]`;
    return {
      chatReply: 'Diagram ready on the right.',
      inferenceSource: 'on_device',
      artifact: {
        id: makeId('art'),
        type: 'diagram_mermaid',
        title: `${ctx.resourceTitle} — Diagram`,
        inferenceSource: 'on_device',
        readingLevel: ctx.readingLevel,
        createdAt: now,
        payload: {
          caption: ctx.resourceTitle,
          mermaidCode,
          plainLanguageAlt: `Flowchart connecting ${ctx.resourceTitle} to core concepts, steps, and examples.`,
        },
      },
    };
  }

  if (format === 'steps') {
    const steps = (top.length ? top : ['Read the core concept carefully.']).map((s, i) => ({
      number: i + 1,
      title: `Step ${i + 1}`,
      explanation: s,
    }));
    return {
      chatReply: 'Step-by-step guide ready on the right.',
      inferenceSource: 'on_device',
      artifact: {
        id: makeId('art'),
        type: 'steps',
        title: `${ctx.resourceTitle} — Steps`,
        inferenceSource: 'on_device',
        readingLevel: ctx.readingLevel,
        createdAt: now,
        payload: {
          goal: ctx.resourceTitle,
          steps,
        },
      },
    };
  }

  return {
    chatReply: 'Concise bullets ready on the right.',
    inferenceSource: 'on_device',
    artifact: {
      id: makeId('art'),
      type: 'summary',
      title: `${ctx.resourceTitle} — Summary`,
      inferenceSource: 'on_device',
      readingLevel: ctx.readingLevel,
      createdAt: now,
      payload: {
        headline: ctx.resourceTitle,
        readingLevel: ctx.readingLevel,
        bullets: (top.length ? top : [ctx.resourceContent.slice(0, 140) || 'Saved locally.']).map(
          (p) => ({ point: p })
        ),
        keyTerms: [],
        oneLineTakeaway: top[0] || ctx.resourceTitle,
      },
    },
  };
}

export async function runFormatTool(
  format: OutputFormat,
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const excerpt = ctx.resourceContent.slice(0, 28000);
  const now = new Date().toISOString();
  const isJa = ctx.outputLanguage === 'ja';
  const systemPrompt = isJa ? STRICT_NON_VERBOSE_SYSTEM_JA : STRICT_NON_VERBOSE_SYSTEM;
  const langDirective = buildLanguageDirective(ctx);

  // Audio Walkthrough via Gemini 3.8 TTS
  if (format === 'audio') {
    const isDialogue = /dialogue|podcast|two|2 speaker|対話|ポッドキャスト|2人/i.test(extraInstruction);
    let scriptText = excerpt.slice(0, 900);
    let inferenceSource: InferenceSource = 'cloud';

    try {
      const scriptRes = await generateHybridContent({
        systemInstruction: systemPrompt,
        preferOnDevice: true,
        prompt: isDialogue
          ? isJa
            ? `「${ctx.resourceTitle}」について、穏やかで短い2人の学習対話（合計4ターン・220文字以内）を自然な日本語で作成してください。自然な間に <short pause> を入れてください。JSONのみ返す：{"turns":[{"speaker":"Tutor","text":"..."},{"speaker":"Student","text":"..."}]}\n\n資料:\n${excerpt.slice(0, 8000)}`
            : `Write a concise 2-speaker study dialogue (4 short turns total, under 120 words) explaining "${ctx.resourceTitle}" at a ${ctx.readingLevel} level. Use <short pause> where natural. Return ONLY raw JSON: {"turns":[{"speaker":"Tutor","text":"..."},{"speaker":"Student","text":"..."}]}\n\nMaterial:\n${excerpt.slice(0, 8000)}`
          : isJa
            ? `「${ctx.resourceTitle}」の要点を、穏やかで聞き取りやすい日本語で読み上げ原稿（220文字以内）にまとめてください。文の区切りに <short pause> を入れてください。読み上げる本文のみ出力してください。${langDirective}\n\n資料:\n${excerpt.slice(0, 8000)}`
            : `Write a calm, non-verbose spoken summary (under 110 words) of "${ctx.resourceTitle}" at a ${ctx.readingLevel} level. Use <short pause> between points. Output ONLY the verbatim spoken words.\n\nMaterial:\n${excerpt.slice(0, 8000)}`,
        responseMimeType: isDialogue ? 'application/json' : 'text/plain',
      });
      scriptText = scriptRes.text;
      inferenceSource = scriptRes.inferenceSource;
    } catch {
      // Fallback to direct excerpt
    }

    if (isDialogue) {
      let turns: Array<{ speaker: string; text: string }> = isJa
        ? [
            { speaker: 'Tutor', text: `「${ctx.resourceTitle}」の要点を簡潔に説明します。 <short pause>` },
            { speaker: 'Student', text: '短くお願いします。' },
            { speaker: 'Tutor', text: excerpt.slice(0, 220) || '1つずつ落ち着いて確認しましょう。' },
          ]
        : [
            { speaker: 'Tutor', text: `Here is ${ctx.resourceTitle} in plain English. <short pause>` },
            { speaker: 'Student', text: 'Keep it brief.' },
            { speaker: 'Tutor', text: excerpt.slice(0, 280) || 'Focus on one core concept at a time.' },
          ];
      try {
        const parsed = JSON.parse(stripJsonFences(scriptText));
        if (Array.isArray(parsed.turns) && parsed.turns.length > 0) turns = parsed.turns;
      } catch {
        // Keep fallback
      }

      const tts = await synthesizeTwoSpeakerStudyDialogue({
        turns: turns.map((t) => ({
          speaker: t.speaker,
          text: t.text,
          style: t.speaker === 'Tutor' ? 'calm, clear, unhurried tutor' : 'curious student',
        })),
        speakers: [
          { speaker: 'Tutor', voiceName: ctx.ttsVoice || 'Vindemiatrix' },
          { speaker: 'Student', voiceName: 'Puck' },
        ],
        languageCode: isJa ? 'ja-JP' : 'en-US',
      });

      return {
        chatReply: isJa ? '右側に音声対話を用意しました。' : 'Audio dialogue ready on the right.',
        inferenceSource: tts.usedFallbackSpeech ? 'on_device' : 'cloud',
        artifact: {
          id: makeId('art'),
          type: 'audio',
          title: isJa ? `${ctx.resourceTitle} — 音声対話` : `${ctx.resourceTitle} — Audio Dialogue`,
          inferenceSource: tts.usedFallbackSpeech ? 'on_device' : 'cloud',
          readingLevel: ctx.readingLevel,
          createdAt: now,
          payload: {
            title: isJa ? `${ctx.resourceTitle} — 音声対話` : `${ctx.resourceTitle} — Audio Dialogue`,
            mode: 'two_speaker_dialogue',
            voiceName: ctx.ttsVoice || 'Vindemiatrix',
            secondaryVoiceName: 'Puck',
            style: 'calm, clear study dialogue',
            scriptTurns: turns,
            audioDataUrl: tts.audioDataUrl,
            usedFallbackSpeech: tts.usedFallbackSpeech,
          },
        },
      };
    }

    const tts = await synthesizeSingleSpeakerAudio({
      verbatimText: scriptText,
      voiceName: ctx.ttsVoice || 'Vindemiatrix',
      style: 'calm, clear, unhurried tutor',
      languageCode: isJa ? 'ja-JP' : 'en-US',
    });

    return {
      chatReply: isJa ? '右側に音声解説を用意しました。' : 'Audio walkthrough ready on the right.',
      inferenceSource: tts.usedFallbackSpeech ? 'on_device' : inferenceSource,
      artifact: {
        id: makeId('art'),
        type: 'audio',
        title: isJa ? `${ctx.resourceTitle} — 音声解説` : `${ctx.resourceTitle} — Audio`,
        inferenceSource: tts.usedFallbackSpeech ? 'on_device' : 'cloud',
        readingLevel: ctx.readingLevel,
        createdAt: now,
        payload: {
          title: isJa ? `${ctx.resourceTitle} — 音声解説` : `${ctx.resourceTitle} — Audio`,
          mode: 'single_speaker',
          voiceName: ctx.ttsVoice || 'Vindemiatrix',
          style: 'calm, clear, unhurried tutor',
          scriptTurns: [{ text: scriptText }],
          audioDataUrl: tts.audioDataUrl,
          usedFallbackSpeech: tts.usedFallbackSpeech,
        },
      },
    };
  }

  const formatPromptMap: Record<
    Exclude<OutputFormat, 'audio'>,
    { type: ArtifactType; prompt: string; preferOnDevice: boolean; reasoning?: boolean }
  > = {
    bullets: {
      type: 'summary',
      preferOnDevice: true,
      prompt: `Summarize "${ctx.resourceTitle}" (${ctx.readingLevel} level). STRICTLY 3 to 5 bullets, MAX 14 words per bullet point, 1 short detail sentence max.
When the source includes [MM:SS] timestamps or [Page N] markers, attach an exact grounded "citation": {"label":"04:12","seconds":252} or {"label":"p. 3","page":3} on each bullet. ${extraInstruction}
Return ONLY raw JSON:
{"headline":"...","readingLevel":"${ctx.readingLevel}","bullets":[{"point":"Short point","detail":"1 short sentence","citation":{"label":"01:20","seconds":80}}],"keyTerms":[{"term":"...","simpleMeaning":"<= 12 words"}],"oneLineTakeaway":"<= 18 words"}

Source:
${excerpt}`,
    },
    table: {
      type: 'table',
      preferOnDevice: true,
      prompt: `Convert "${ctx.resourceTitle}" into a crisp table (${ctx.readingLevel} level). MAX 4 columns, MAX 6 rows, MAX 10 words per cell.
If source has [MM:SS] or [Page N] markers, include matching "rowCitations" array (same length as rows, each {"label":"02:15","seconds":135} or {"label":"p. 2","page":2} or null). ${extraInstruction}
Return ONLY raw JSON:
{"caption":"...","columns":["Col 1","Col 2","Col 3"],"rows":[["...","...","..."]],"rowCitations":[{"label":"02:15","seconds":135}],"takeaway":"<= 15 words"}

Source:
${excerpt}`,
    },
    diagram: {
      type: 'diagram_mermaid',
      preferOnDevice: false,
      prompt: `Create a clean Mermaid flowchart (flowchart TD or flowchart LR) for "${ctx.resourceTitle}". MAX 8 nodes, quote EVERY node label in double quotes, NO HTML tags. ${extraInstruction}
Return ONLY raw JSON:
{"caption":"...","mermaidCode":"flowchart TD\\n  A[\\"Start\\"] --> B[\\"Next\\"]","plainLanguageAlt":"1-2 sentence screen-reader summary"}

Source:
${excerpt}`,
    },
    visual_explainer: {
      type: 'visual_explainer',
      preferOnDevice: false,
      reasoning: true,
      prompt: `Create a clean, self-contained HTML visual explainer for "${ctx.resourceTitle}" (${ctx.readingLevel} level). Use white/neutral cards, crisp SVG connectors, generous whitespace, prefers-reduced-motion CSS, ZERO external scripts/fonts, and concise non-verbose labels. ${extraInstruction}
Return ONLY raw JSON:
{"title":"...","subtitle":"<= 12 words","htmlDocument":"<!doctype html><html><head><meta charset=\\"utf-8\\"><style>...</style></head><body>...</body></html>"}

Source:
${excerpt}`,
    },
    steps: {
      type: 'steps',
      preferOnDevice: true,
      prompt: `Explain "${ctx.resourceTitle}" step by step (${ctx.readingLevel} level). STRICTLY 4 to 6 numbered steps, MAX 2 short sentences per step, plus 1 short analogy.
When source has [MM:SS] or [Page N] markers, attach grounded "citation": {"label":"03:10","seconds":190} or {"label":"p. 4","page":4} per step. ${extraInstruction}
Return ONLY raw JSON:
{"goal":"<= 12 words","analogy":"<= 25 words","steps":[{"number":1,"title":"<= 6 words","explanation":"<= 25 words","whyItMatters":"<= 14 words","citation":{"label":"03:10","seconds":190}}]}

Source:
${excerpt}`,
    },
    tasks: {
      type: 'tasks',
      preferOnDevice: true,
      prompt: `Break "${ctx.resourceTitle}" into 4 to 6 bite-sized micro-tasks (5-15 min each) for a neurodivergent student. Include an ultra-easy First 5-Minute Starter Step. ${extraInstruction}
Return ONLY raw JSON:
{"assignmentTitle":"...","totalEstimatedMinutes":40,"firstFiveMinStarter":"<= 18 words","tasks":[{"id":"t1","title":"<= 6 words","action":"<= 16 words","estimatedMinutes":10,"difficulty":"easy","done":false}]}

Source:
${excerpt}`,
    },
    syllabus: {
      type: 'syllabus',
      preferOnDevice: false,
      prompt: `Extract all exams, assignments, labs, projects, and key reading deadlines from this syllabus/course material ("${ctx.resourceTitle}"). Today's date is 2026-11-24; infer realistic YYYY-MM-DD dates if only month/day or week numbers are given. For each deadline, include 2-3 calm weekly micro-steps (<= 12 words each). ${extraInstruction}
Return ONLY raw JSON:
{"courseCode":"BIO 101","courseTitle":"...","deadlines":[{"id":"d1","title":"...","dueDateIso":"2026-12-04","type":"assignment","estimatedMinutes":45,"weeklyMicroSteps":["Step 1","Step 2"],"done":false}]}

Source:
${excerpt}`,
    },
    quick_check: {
      type: 'quick_check',
      preferOnDevice: true,
      prompt: `Create EXACTLY 3 calm, low-stress active-recall self-check prompts from "${ctx.resourceTitle}" (${ctx.readingLevel} level). Keep questions friendly and answers concise (<= 22 words). Include a gentle 1-sentence hint and optional source citation if [MM:SS] or [Page N] appears in the source. ${extraInstruction}
Return ONLY raw JSON:
{"topic":"...","prompts":[{"id":"q1","question":"...","hint":"...","answer":"...","citation":{"label":"02:05","seconds":125}}]}

Source:
${excerpt}`,
    },
    code: {
      type: 'code',
      preferOnDevice: false,
      prompt: `Write a short, clean annotated code example for "${ctx.resourceTitle}" (${ctx.readingLevel} level). Keep annotations under 14 words each. ${extraInstruction}
Return ONLY raw JSON:
{"language":"python","summary":"<= 18 words","code":"...","annotations":[{"lines":"1-3","explanation":"<= 14 words"}]}

Source:
${excerpt}`,
    },
    equation: {
      type: 'equation',
      preferOnDevice: false,
      prompt: `Extract or explain the key equation from "${ctx.resourceTitle}" (${ctx.readingLevel} level). Keep plain-English meanings ultra-concise. ${extraInstruction}
Return ONLY raw JSON:
{"title":"...","latex":"E = mc^2","plainEnglish":"<= 20 words","symbols":[{"symbol":"E","meaning":"<= 8 words","exampleValue":"..."}],"workedExample":"<= 25 words"}

Source:
${excerpt}`,
    },
  };

  const spec = formatPromptMap[format];

  try {
    const res = await generateHybridContent({
      systemInstruction: systemPrompt,
      prompt: `${spec.prompt}${langDirective}`,
      preferOnDevice: spec.preferOnDevice,
      requireReasoningModel: spec.reasoning,
      responseMimeType: 'application/json',
      maxOutputTokens: format === 'visual_explainer' ? 4096 : 2048,
    });

    const parsedRaw = JSON.parse(stripJsonFences(res.text));
    const schemaByType: Record<Exclude<ArtifactType, 'audio'>, { parse: (v: unknown) => unknown }> = {
      summary: BulletSummaryPayloadSchema,
      table: TablePayloadSchema,
      diagram_mermaid: DiagramMermaidPayloadSchema,
      visual_explainer: VisualExplainerPayloadSchema,
      steps: StepByStepPayloadSchema,
      tasks: TaskBreakdownPayloadSchema,
      syllabus: SyllabusDeadlinesPayloadSchema,
      quick_check: QuickCheckPayloadSchema,
      code: CodeExplainerPayloadSchema,
      equation: EquationExplainerPayloadSchema,
    };

    const validatedPayload = schemaByType[spec.type as Exclude<ArtifactType, 'audio'>].parse(
      parsedRaw
    );

    const shortReplies: Record<Exclude<OutputFormat, 'audio'>, string> = isJa
      ? {
          bullets: '右側に要点と出典リンクをまとめました。ページや時刻をタップして移動できます。',
          table: '右側に比較表をまとめました。',
          diagram: '右側に図解を作成しました。',
          visual_explainer: '右側にビジュアル解説を作成しました。',
          steps: '右側に手順解説を用意しました。「1ステップずつ」表示も使えます。',
          tasks: 'タスク計画を作成しました。まずは5分ステップから始めましょう。',
          syllabus: 'シラバスの締切と週次ステップを抽出しました。カレンダーに書き出せます。',
          quick_check: 'スコアなしの穏やかな確認クイズを3問用意しました。',
          code: '右側に注釈付きコード解説を用意しました。',
          equation: '右側に数式と記号の意味をまとめました。',
        }
      : {
          bullets: 'Bullet summary ready with source citations. Tap any timestamp or page pill to jump.',
          table: 'Comparison table ready on the right.',
          diagram: 'Diagram mapped on the right.',
          visual_explainer: 'Visual explainer ready on the right.',
          steps: 'Step-by-step guide ready. Try "One step at a time" to stay focused.',
          tasks: 'Task plan ready. Begin with the 5-minute starter step.',
          syllabus: 'Deadlines extracted with weekly micro-steps. Export to Google Calendar or .ics on the right.',
          quick_check: '3 calm self-check prompts ready — no scores, just gentle recall.',
          code: 'Annotated code example ready on the right.',
          equation: 'Equation and symbol legend ready on the right.',
        };

    return {
      chatReply: shortReplies[format],
      inferenceSource: res.inferenceSource,
      artifact: {
        id: makeId('art'),
        type: spec.type,
        title: `${ctx.resourceTitle} — ${format.replace('_', ' ')}`,
        payload: validatedPayload,
        inferenceSource: res.inferenceSource,
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    return buildOfflineLocalFallbackArtifact(format, ctx);
  }
}

export async function runConversationalTurn(
  userMessage: string,
  ctx: HarnessContext,
  historySummary: string,
  onStreamChunk?: (text: string) => void
): Promise<HarnessRunResult> {
  const detected = detectRequestedFormat(userMessage);
  if (detected !== 'chat') {
    return runFormatTool(detected, ctx, `User request: ${userMessage}`);
  }

  const isJa = ctx.outputLanguage === 'ja';
  const systemPrompt = isJa ? STRICT_NON_VERBOSE_SYSTEM_JA : STRICT_NON_VERBOSE_SYSTEM;
  const langDirective = buildLanguageDirective(ctx);

  // Enforce the <= 3 back-and-forth rule: by turn 2+, proactively transform into concise bullets if still conversational
  if (
    (ctx.userTurnCount ?? 0) >= 2 &&
    /(help|understand|study|explain|learn|what is|教えて|説明|理解|勉強|とは)/i.test(userMessage)
  ) {
    return runFormatTool('bullets', ctx, `Focus on: ${userMessage}`);
  }

  try {
    const res = await generateHybridContent({
      systemInstruction: systemPrompt,
      preferOnDevice: true,
      onStreamChunk,
      maxOutputTokens: 320,
      prompt: isJa
        ? `教材: 「${ctx.resourceTitle}」${langDirective}
直前の会話:
${historySummary}

元の資料:
${ctx.resourceContent.slice(0, 18000)}

質問: ${userMessage}

必ず1〜2文（70文字以内）の簡潔で穏やかな日本語で回答してください。前置き不要。`
        : `Resource: "${ctx.resourceTitle}" (${ctx.readingLevel} level)
Recent turns:
${historySummary}

Source:
${ctx.resourceContent.slice(0, 18000)}

Question: ${userMessage}

Reply in STRICTLY 1 to 2 short plain-English sentences (under 35 words). No filler.`,
    });

    return {
      chatReply: res.text.trim(),
      inferenceSource: res.inferenceSource,
    };
  } catch {
    const fallback = isJa
      ? '上の形式チップを選ぶと、箇条書き・表・図解・手順解説をすぐに作成できます。'
      : 'Tap any format chip above to build a summary, table, diagram, or task plan right away.';
    onStreamChunk?.(fallback);
    return {
      chatReply: fallback,
      inferenceSource: 'on_device',
    };
  }
}

export async function summarizeLiveLectureChunk(
  chunkText: string,
  isLostTrackRecap = false,
  outputLanguage: 'en' | 'ja' = 'en'
): Promise<{ bullets: string[]; inferenceSource: InferenceSource }> {
  const clean = chunkText.trim();
  if (!clean) return { bullets: [], inferenceSource: 'none' };
  const isJa = outputLanguage === 'ja';

  try {
    const res = await generateHybridContent({
      systemInstruction: isJa ? STRICT_NON_VERBOSE_SYSTEM_JA : STRICT_NON_VERBOSE_SYSTEM,
      preferOnDevice: true,
      maxOutputTokens: 256,
      prompt: isJa
        ? isLostTrackRecap
          ? `学生が講義中に少し集中を切らしました。直前に話された内容を、穏やかで分かりやすい日本語で1〜2文（60文字以内）に要約してください：\n\n${clean}`
          : `この講義内容から重要な要点を2つ、箇条書き（「- 」形式・各30文字以内）の自然な日本語で抽出してください：\n\n${clean}`
        : isLostTrackRecap
          ? `A student lost focus in lecture. In 2 ultra-short sentences (max 24 words total), recap what was just said:\n\n${clean}`
          : `Distill this lecture segment into 2 concise bullets (max 12 words each). Output only "- " lines:\n\n${clean}`,
    });

    const bullets = res.text
      .split('\n')
      .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
      .filter((line) => line.length > 4)
      .slice(0, 3);

    return {
      bullets: bullets.length ? bullets : [clean.slice(0, 120)],
      inferenceSource: res.inferenceSource,
    };
  } catch {
    const sentences = clean
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
    return {
      bullets: sentences.length ? sentences : [clean.slice(0, 120)],
      inferenceSource: 'on_device',
    };
  }
}
