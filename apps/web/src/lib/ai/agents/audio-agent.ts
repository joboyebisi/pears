'use client';

import type { InferenceSource } from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  synthesizeSingleSpeakerAudio,
  synthesizeTwoSpeakerStudyDialogue,
} from '@/lib/ai/tts-engine';
import {
  buildLanguageDirective,
  getSystemPrompt,
  makeId,
  parseJsonSafe,
  type HarnessContext,
  type HarnessRunResult,
} from './shared';

/**
 * AudioNarrationAgent
 * Generates calm single-speaker walkthroughs and two-speaker study dialogues
 * powered by Gemini 3.8 TTS (en-US / ja-JP) with automatic offline Web Speech fallback.
 */
export async function runAudioNarrationAgent(
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 8000);
  const isDialogue = /dialogue|podcast|two|2 speaker|対話|ポッドキャスト|2人/i.test(
    extraInstruction
  );

  let scriptText = excerpt.slice(0, 900) || ctx.resourceTitle;
  let inferenceSource: InferenceSource = 'cloud';

  try {
    const scriptRes = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      preferOnDevice: true,
      prompt: isDialogue
        ? isJa
          ? `「${ctx.resourceTitle}」について、穏やかで短い2人の学習対話（合計4ターン・220文字以内）を自然な日本語で作成してください。自然な間に <short pause> を入れてください。JSONのみ返す：{"turns":[{"speaker":"Tutor","text":"..."},{"speaker":"Student","text":"..."}]}\n\n資料:\n${excerpt}`
          : `Write a concise 2-speaker study dialogue (4 short turns total, under 120 words) explaining "${ctx.resourceTitle}" at a ${ctx.readingLevel} level. Use <short pause> where natural. Return ONLY raw JSON: {"turns":[{"speaker":"Tutor","text":"..."},{"speaker":"Student","text":"..."}]}\n\nMaterial:\n${excerpt}`
        : isJa
          ? `「${ctx.resourceTitle}」の要点を、穏やかで聞き取りやすい日本語で読み上げ原稿（220文字以内）にまとめてください。文の区切りに <short pause> を入れてください。読み上げる本文のみ出力してください。${buildLanguageDirective(ctx)}\n\n資料:\n${excerpt}`
          : `Write a calm, non-verbose spoken summary (under 110 words) of "${ctx.resourceTitle}" at a ${ctx.readingLevel} level. Use <short pause> between points. Output ONLY the verbatim spoken words.\n\nMaterial:\n${excerpt}`,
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
      const parsed = parseJsonSafe<{ turns?: Array<{ speaker: string; text: string }> }>(scriptText);
      if (Array.isArray(parsed.turns) && parsed.turns.length > 0) turns = parsed.turns;
    } catch {
      // Keep fallback turns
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
      agentName: 'AudioNarrationAgent',
      artifact: {
        id: makeId('art'),
        type: 'audio',
        title: isJa ? `${ctx.resourceTitle} — 音声対話` : `${ctx.resourceTitle} — Audio Dialogue`,
        inferenceSource: tts.usedFallbackSpeech ? 'on_device' : 'cloud',
        agentName: 'AudioNarrationAgent',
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
    agentName: 'AudioNarrationAgent',
    artifact: {
      id: makeId('art'),
      type: 'audio',
      title: isJa ? `${ctx.resourceTitle} — 音声解説` : `${ctx.resourceTitle} — Audio`,
      inferenceSource: tts.usedFallbackSpeech ? 'on_device' : 'cloud',
      agentName: 'AudioNarrationAgent',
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
