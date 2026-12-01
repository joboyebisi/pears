'use client';

import type { InferenceSource, OutputFormat } from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  buildLanguageDirective,
  getSystemPrompt,
  type HarnessContext,
  type HarnessRunResult,
  type SpecialistAgentName,
} from './agents/shared';
import { runComprehensionAgent } from './agents/comprehension-agent';
import { runDiagramDesignAgent } from './agents/diagram-agent';
import { runInteractive3DSceneAgent } from './agents/scene3d-agent';
import { runVisualExplainerAgent } from './agents/visual-explainer-agent';
import { runStemTechnicalAgent } from './agents/stem-agent';
import { runAudioNarrationAgent } from './agents/audio-agent';
import { runSocraticTutorInitAgent } from './agents/socratic-tutor-agent';

export type { HarnessContext, HarnessRunResult, SpecialistAgentName };

// ============================================================================
// Pears Multi-Agent Coordinator Harness (November 2026)
// Routes every study intent to a dedicated specialist agent:
// - ComprehensionAgent      -> bullets, table, steps, quick_check
// - DiagramDesignAgent      -> diagram (editorial SVG + compiled Mermaid)
// - Interactive3DSceneAgent -> interactive_3d (Three.js bounded Scene IR)
// - VisualExplainerAgent    -> visual_explainer (interactive HTML cards/bars)
// - StemTechnicalAgent      -> equation, code, tasks, syllabus
// - AudioNarrationAgent     -> audio (Gemini 3.8 TTS + Web Speech fallback)
// ============================================================================

export function detectRequestedFormat(userMessage: string): OutputFormat | 'chat' {
  const lower = userMessage.toLowerCase();
  // Intent Guard (from janestreet/agent_skills/socratic-tutor):
  // Only activate Socratic Tutor on explicit teaching/drilling intent, never on casual factual queries.
  if (/(socratic|teach me|tutor me|drill me|coach me|guide me through|対話チューター|ソクラテス|一緒に解く|特訓)/.test(lower))
    return 'socratic_tutor';
  if (/(3d|three\.?js|spatial|rotate|exploded view|molecule model|立体|3dモデル|三次元)/.test(lower))
    return 'interactive_3d';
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

export async function runFormatTool(
  format: OutputFormat,
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  switch (format) {
    case 'bullets':
    case 'table':
    case 'steps':
    case 'quick_check':
      return runComprehensionAgent(format, ctx, extraInstruction);

    case 'diagram':
      return runDiagramDesignAgent(ctx, extraInstruction);

    case 'interactive_3d':
      return runInteractive3DSceneAgent(ctx, extraInstruction);

    case 'visual_explainer':
      return runVisualExplainerAgent(ctx, extraInstruction);

    case 'equation':
    case 'code':
    case 'tasks':
    case 'syllabus':
      return runStemTechnicalAgent(format, ctx, extraInstruction);

    case 'socratic_tutor':
      return runSocraticTutorInitAgent(ctx, extraInstruction);

    case 'audio':
      return runAudioNarrationAgent(ctx, extraInstruction);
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
  const systemPrompt = getSystemPrompt(ctx);
  const langDirective = buildLanguageDirective(ctx);

  // Enforce <= 3 back-and-forth turns before transforming into concrete visual output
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
      agentName: 'CoordinatorAgent',
    };
  } catch {
    const fallback = isJa
      ? '上の形式ボタンから、図解・3Dモデル・手順解説・比較表をすぐに作成できます。'
      : 'Pick any format button above to build a diagram, 3D model, table, or step guide right away.';
    onStreamChunk?.(fallback);
    return {
      chatReply: fallback,
      inferenceSource: 'on_device',
      agentName: 'CoordinatorAgent',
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
  const ctx: HarnessContext = {
    resourceTitle: 'Live Lecture',
    resourceContent: clean,
    readingLevel: 'everyday',
    verbosity: 'brief',
    ttsVoice: 'Vindemiatrix',
    outputLanguage,
  };

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      preferOnDevice: true,
      maxOutputTokens: 256,
      prompt: isJa
        ? isLostTrackRecap
          ? `学生が講義中に少し集中を切らしました。直前の内容を、穏やかで分かりやすい日本語で1〜2文（60文字以内）に要約してください：\n\n${clean}`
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
      .split(/(?<=[.!?。！？])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
    return {
      bullets: sentences.length ? sentences : [clean.slice(0, 120)],
      inferenceSource: 'on_device',
    };
  }
}
