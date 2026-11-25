'use client';

import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { estimateTokenCount, type InferenceSource } from '@pears/shared';
import {
  getFirebaseAI,
  getCachedRemoteAiConfig,
  loadRemoteAiConfig,
} from '@/lib/firebase/client';

export type LocalModelStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface HybridGenerateOptions {
  prompt: string;
  systemInstruction?: string;
  preferOnDevice?: boolean;
  requireReasoningModel?: boolean;
  responseMimeType?: 'text/plain' | 'application/json';
  maxOutputTokens?: number;
  onStreamChunk?: (accumulatedText: string) => void;
}

export interface HybridGenerateResult {
  text: string;
  inferenceSource: InferenceSource;
  modelUsed: string;
  tokenEstimate: number;
}

declare global {
  interface Window {
    LanguageModel?: {
      availability: () => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
      create: (opts?: {
        systemPrompt?: string;
        initialPrompts?: Array<{ role: string; content: string }>;
      }) => Promise<{
        prompt: (input: string) => Promise<string>;
        promptStreaming?: (input: string) => AsyncIterable<string>;
        destroy?: () => void;
      }>;
    };
  }
}

export async function detectOnDeviceStatus(): Promise<LocalModelStatus> {
  if (typeof window === 'undefined') return 'unavailable';
  try {
    if (window.LanguageModel?.availability) {
      const status = await window.LanguageModel.availability();
      if (status === 'available' || status === 'downloadable' || status === 'downloading') {
        return status;
      }
    }
  } catch {
    // Ignore browser capability probe errors
  }
  return 'unavailable';
}

export async function generateHybridContent(
  options: HybridGenerateOptions
): Promise<HybridGenerateResult> {
  const config = await loadRemoteAiConfig().catch(() => getCachedRemoteAiConfig());
  const tokenEstimate = estimateTokenCount(
    `${options.systemInstruction || ''}\n${options.prompt}`
  );
  const localStatus = await detectOnDeviceStatus();

  const shouldTryOnDevice =
    (options.preferOnDevice ?? true) &&
    !options.requireReasoningModel &&
    tokenEstimate < config.onDeviceTokenThreshold &&
    localStatus === 'available';

  // Tier 1: Direct On-Device Gemini Nano (fast, private, free, works offline)
  if (shouldTryOnDevice && typeof window !== 'undefined' && window.LanguageModel?.create) {
    try {
      const session = await window.LanguageModel.create({
        systemPrompt: options.systemInstruction,
      });
      try {
        if (options.onStreamChunk && session.promptStreaming) {
          let full = '';
          for await (const chunk of session.promptStreaming(options.prompt)) {
            full += chunk;
            options.onStreamChunk(full);
          }
          if (full.trim()) {
            return {
              text: full,
              inferenceSource: 'on_device',
              modelUsed: 'gemini-nano-local',
              tokenEstimate,
            };
          }
        }
        const text = await session.prompt(options.prompt);
        if (text.trim()) {
          options.onStreamChunk?.(text);
          return {
            text,
            inferenceSource: 'on_device',
            modelUsed: 'gemini-nano-local',
            tokenEstimate,
          };
        }
      } finally {
        session.destroy?.();
      }
    } catch {
      // Fall through cleanly to Firebase AI Logic / Cloud Run Vertex AI
    }
  }

  const cloudModelName = options.requireReasoningModel
    ? config.cloudModelReasoning
    : config.cloudModelPrimary;

  // Tier 2: Firebase AI Logic Hybrid Client SDK (when provisioned & authenticated)
  const ai = getFirebaseAI();
  if (ai) {
    try {
      const mode = shouldTryOnDevice
        ? InferenceMode.PREFER_ON_DEVICE
        : InferenceMode.ONLY_IN_CLOUD;

      const model = getGenerativeModel(ai, {
        model: cloudModelName,
        mode,
        systemInstruction: options.systemInstruction,
        generationConfig: {
          maxOutputTokens: Math.max(1024, options.maxOutputTokens ?? config.maxOutputTokensConcise),
          temperature: options.responseMimeType === 'application/json' ? 0.25 : 0.45,
          ...(options.responseMimeType === 'application/json'
            ? { responseMimeType: 'application/json' }
            : {}),
        },
      });

      if (options.onStreamChunk && options.responseMimeType !== 'application/json') {
        const streamResult = await model.generateContentStream(options.prompt);
        let full = '';
        for await (const chunk of streamResult.stream) {
          const delta = chunk.text();
          if (delta) {
            full += delta;
            options.onStreamChunk(full);
          }
        }
        const finalResp = await streamResult.response;
        const usedOnDevice =
          (finalResp as unknown as { inferenceSource?: string })?.inferenceSource === 'ON_DEVICE';
        const finalText = full || finalResp.text();
        if (finalText.trim()) {
          return {
            text: finalText,
            inferenceSource: usedOnDevice ? 'on_device' : 'cloud',
            modelUsed: usedOnDevice ? 'gemini-nano-firebase' : cloudModelName,
            tokenEstimate,
          };
        }
      } else {
        const result = await model.generateContent(options.prompt);
        const text = result.response.text();
        if (text.trim()) {
          options.onStreamChunk?.(text);
          const usedOnDevice =
            (result.response as unknown as { inferenceSource?: string })?.inferenceSource ===
            'ON_DEVICE';
          return {
            text,
            inferenceSource: usedOnDevice ? 'on_device' : 'cloud',
            modelUsed: usedOnDevice ? 'gemini-nano-firebase' : cloudModelName,
            tokenEstimate,
          };
        }
      }
    } catch {
      // Seamlessly fall back to Tier 3 Cloud Run Vertex AI API route
    }
  }

  // Tier 3: Live Cloud Run / Next.js Vertex AI Gemini endpoint (pears-learning ADC / GEMINI_API_KEY)
  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: options.prompt,
      systemInstruction: options.systemInstruction,
      model: cloudModelName,
      responseMimeType: options.responseMimeType,
      maxOutputTokens: Math.max(1024, options.maxOutputTokens ?? 2048),
    }),
  });

  if (!res.ok) {
    throw new Error(`Cloud AI request failed (${res.status})`);
  }

  const data = (await res.json()) as {
    text: string;
    modelUsed: string;
    inferenceSource: InferenceSource;
  };
  options.onStreamChunk?.(data.text);

  return {
    text: data.text,
    inferenceSource: data.inferenceSource || 'cloud',
    modelUsed: data.modelUsed || cloudModelName,
    tokenEstimate,
  };
}
