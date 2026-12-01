'use client';

import type {
  InferenceSource,
  OutputFormat,
  ReadingLevel,
  WorkspaceArtifact,
} from '@pears/shared';

export type SpecialistAgentName =
  | 'CoordinatorAgent'
  | 'ComprehensionAgent'
  | 'DiagramDesignAgent'
  | 'Interactive3DSceneAgent'
  | 'VisualExplainerAgent'
  | 'StemTechnicalAgent'
  | 'AudioNarrationAgent'
  | 'SocraticTutorAgent';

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

export interface HarnessRunResult {
  chatReply: string;
  artifact?: WorkspaceArtifact;
  suggestedChips?: Array<{ label: string; format: OutputFormat; prompt: string }>;
  inferenceSource: InferenceSource;
  agentName?: SpecialistAgentName;
}

export const STRICT_NON_VERBOSE_SYSTEM = `You are Pears, a calm study assistant for neurodivergent students.
STRICT NON-VERBOSITY RULES (NEVER VIOLATE):
1. ZERO greetings or filler ("Sure!", "Great question!", "Here is a comprehensive overview", "Let's dive in").
2. For chat replies: MAXIMUM 2 short sentences (under 28 words total).
3. Use short, concrete, active-voice sentences. One idea per sentence.
4. Never repeat the user's question back to them.
5. Never exceed 3 back-and-forth exchanges — produce the requested format directly.
6. When JSON is requested, return ONLY raw valid JSON matching the exact schema with no markdown fences.`;

export const STRICT_NON_VERBOSE_SYSTEM_JA = `あなたは神経発達症（ADHD・ディスレクシア・ASD等）の大学生を支える穏やかな学習アシスタント「Pears」です。
厳守ルール（非冗長・低認知負荷）：
1. 前置き・挨拶・感嘆文は一切禁止（「承知いたしました！」「素晴らしい質問ですね」「詳しく解説します」などは書かない）。
2. チャット返答は最大2文・70文字以内。1文につき1つの要点だけを書く。
3. 穏やかな「です・ます」調で、短く具体的な表現を使う。
4. ユーザーの質問を繰り返さない。
5. JSONを求められた場合は、マークダウンのコードブロックなしで有効なJSONのみを返す（JSONキー名は英語スキーマのまま維持し、値のテキストを自然な日本語にする）。`;

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getSystemPrompt(ctx: HarnessContext): string {
  return ctx.outputLanguage === 'ja' ? STRICT_NON_VERBOSE_SYSTEM_JA : STRICT_NON_VERBOSE_SYSTEM;
}

export function buildLanguageDirective(ctx: HarnessContext): string {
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

export function stripJsonFences(raw: string): string {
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

export function parseJsonSafe<T = unknown>(raw: string): T {
  const candidate = stripJsonFences(raw);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Strip trailing commas before closing braces/brackets as a light self-heal
    const repaired = candidate.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired) as T;
  }
}

export function extractKeySentences(content: string, max = 5): string[] {
  const clean = content.replace(/\[Page \d+\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  return clean
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10)
    .slice(0, max);
}
