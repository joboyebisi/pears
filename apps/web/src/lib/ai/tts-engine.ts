'use client';

import { getGenerativeModel, ResponseModality } from 'firebase/ai';
import { getFirebaseAI, getCachedRemoteAiConfig, loadRemoteAiConfig } from '@/lib/firebase/client';

// ============================================================================
// Pears Gemini 3.8 TTS Client Engine (November 2026)
// Uses `gemini-3.8-flash-lite-tts` (fast everyday read-aloud) and
// `gemini-3.8-flash-tts` (studio 2-speaker study dialogues).
// Strictly follows Gemini 3.8 TTS rules:
// - Verbatim transcript in TextPart.text (NO legacy [Audio Profile] blocks)
// - Delivery style & speaker in `speechMetadata: { style, speaker }`
// - Angle-bracket inline cues (<short pause>, <long pause>)
// - Omits forbidden sampling parameters (temperature, topP, topK, systemInstruction)
// - Unary returns complete WAV (audio/wav); Streaming returns raw 24kHz PCM (audio/l16)
// ============================================================================

export const PEARS_TTS_VOICES = [
  { name: 'Vindemiatrix', label: 'Vindemiatrix — Gentle & calm (Recommended)', gender: 'Female' },
  { name: 'Sulafat', label: 'Sulafat — Warm & reassuring', gender: 'Female' },
  { name: 'Erinome', label: 'Erinome — Clear & articulate', gender: 'Female' },
  { name: 'Charon', label: 'Charon — Informative tutor', gender: 'Male' },
  { name: 'Iapetus', label: 'Iapetus — Clear & steady', gender: 'Male' },
  { name: 'Kore', label: 'Kore — Firm & focused', gender: 'Female' },
  { name: 'Puck', label: 'Puck — Upbeat study partner', gender: 'Male' },
  { name: 'Achird', label: 'Achird — Friendly & approachable', gender: 'Male' },
] as const;

export interface SingleSpeakerTtsRequest {
  verbatimText: string;
  voiceName?: string;
  style?: string;
  languageCode?: string;
  studioQuality?: boolean;
}

export interface MultiSpeakerTtsRequest {
  turns: Array<{ speaker: string; text: string; style?: string }>;
  speakers: [
    { speaker: string; voiceName: string },
    { speaker: string; voiceName: string }
  ];
  languageCode?: string;
}

export interface TtsSynthesisResult {
  audioDataUrl?: string;
  mimeType: string;
  modelUsed: string;
  usedFallbackSpeech: boolean;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildWavFromPcm24kMono16Bit(pcmChunks: Uint8Array[]): Blob {
  const totalBytes = pcmChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + totalBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, 1, true); // Channels = 1 (mono)
  view.setUint32(24, 24000, true); // SampleRate = 24000 Hz
  view.setUint32(28, 48000, true); // ByteRate = 24000 * 1 * 2
  view.setUint16(32, 2, true); // BlockAlign = 2
  view.setUint16(34, 16, true); // BitsPerSample = 16
  writeAscii(36, 'data');
  view.setUint32(40, totalBytes, true);

  return new Blob([header, ...(pcmChunks as BlobPart[])], { type: 'audio/wav' });
}

export async function synthesizeSingleSpeakerAudio(
  req: SingleSpeakerTtsRequest
): Promise<TtsSynthesisResult> {
  const config = await loadRemoteAiConfig().catch(() => getCachedRemoteAiConfig());
  const ai = getFirebaseAI();
  const voiceName = req.voiceName || config.ttsDefaultVoice;
  const modelName = req.studioQuality ? config.ttsModelStudio : config.ttsModelFast;

  if (ai) {
    try {
      // Strictly omit temperature, topP, topK, systemInstruction (unsupported on Gemini 3.8 TTS)
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          responseModalities: [ResponseModality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
            ...(req.languageCode ? { languageCode: req.languageCode } : {}),
          },
        } as Record<string, unknown>,
      });

      const promptParts = [
        {
          text: req.verbatimText.slice(0, 12000),
          ...(req.style ? { speechMetadata: { style: req.style } } : {}),
        },
      ];

      // Unary request returns a complete WAV file (audio/wav, 24kHz, mono, 16-bit PCM)
      const result = await model.generateContent(promptParts as unknown as string);
      const inlineDataParts = result.response.inlineDataParts?.();
      if (inlineDataParts?.[0]?.inlineData?.data) {
        const mimeType = inlineDataParts[0].inlineData.mimeType || 'audio/wav';
        const dataUrl = `data:${mimeType};base64,${inlineDataParts[0].inlineData.data}`;
        return {
          audioDataUrl: dataUrl,
          mimeType,
          modelUsed: modelName,
          usedFallbackSpeech: false,
        };
      }
    } catch {
      // Fall through to live server Gemini 3.8 TTS route
    }
  }

  // Server-side Vertex AI / Gemini 3.8 TTS fallback
  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'single',
        verbatimText: req.verbatimText.slice(0, 12000),
        voiceName,
        style: req.style,
        languageCode: req.languageCode,
        studioQuality: req.studioQuality,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        audioDataUrl: string;
        mimeType: string;
        modelUsed: string;
      };
      return {
        audioDataUrl: data.audioDataUrl,
        mimeType: data.mimeType,
        modelUsed: data.modelUsed,
        usedFallbackSpeech: false,
      };
    }
  } catch {
    // Offline browser fallback below
  }

  return {
    mimeType: 'speech/browser-native',
    modelUsed: 'web-speech-synthesis',
    usedFallbackSpeech: true,
  };
}

export async function synthesizeTwoSpeakerStudyDialogue(
  req: MultiSpeakerTtsRequest
): Promise<TtsSynthesisResult> {
  const config = await loadRemoteAiConfig().catch(() => getCachedRemoteAiConfig());
  const ai = getFirebaseAI();
  const modelName = config.ttsModelStudio; // gemini-3.8-flash-tts excels at multi-speaker dialogues

  if (ai) {
    try {
      const model = getGenerativeModel(ai, {
        model: modelName,
        generationConfig: {
          responseModalities: [ResponseModality.AUDIO],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: req.speakers.map((s) => ({
                speaker: s.speaker,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: s.voiceName } },
              })),
            },
            ...(req.languageCode ? { languageCode: req.languageCode } : {}),
          },
        } as Record<string, unknown>,
      });

      const promptParts = req.turns.map((turn) => ({
        text: turn.text,
        speechMetadata: {
          speaker: turn.speaker,
          ...(turn.style ? { style: turn.style } : {}),
        },
      }));

      const result = await model.generateContent(promptParts as unknown as string);
      const inlineDataParts = result.response.inlineDataParts?.();
      if (inlineDataParts?.[0]?.inlineData?.data) {
        const mimeType = inlineDataParts[0].inlineData.mimeType || 'audio/wav';
        return {
          audioDataUrl: `data:${mimeType};base64,${inlineDataParts[0].inlineData.data}`,
          mimeType,
          modelUsed: modelName,
          usedFallbackSpeech: false,
        };
      }
    } catch {
      // Fall through to live server Gemini 3.8 TTS route
    }
  }

  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'multi',
        turns: req.turns,
        speakers: req.speakers,
        languageCode: req.languageCode,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        audioDataUrl: string;
        mimeType: string;
        modelUsed: string;
      };
      return {
        audioDataUrl: data.audioDataUrl,
        mimeType: data.mimeType,
        modelUsed: data.modelUsed,
        usedFallbackSpeech: false,
      };
    }
  } catch {
    // Offline fallback below
  }

  return {
    mimeType: 'speech/browser-native',
    modelUsed: 'web-speech-synthesis',
    usedFallbackSpeech: true,
  };
}

export async function streamSingleSpeakerAudio(
  req: SingleSpeakerTtsRequest,
  onStartPlayback?: () => void
): Promise<Blob | null> {
  const config = await loadRemoteAiConfig().catch(() => getCachedRemoteAiConfig());
  const ai = getFirebaseAI();
  if (!ai || typeof window === 'undefined') return null;

  const modelName = req.studioQuality ? config.ttsModelStudio : config.ttsModelFast;
  const voiceName = req.voiceName || config.ttsDefaultVoice;

  const model = getGenerativeModel(ai, {
    model: modelName,
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName } },
      },
    } as Record<string, unknown>,
  });

  const promptParts = [
    {
      text: req.verbatimText.slice(0, 12000),
      ...(req.style ? { speechMetadata: { style: req.style } } : {}),
    },
  ];

  const streamResult = await model.generateContentStream(promptParts as unknown as string);
  const audioCtx = new AudioContext({ sampleRate: 24000 });
  let nextPlayTime = audioCtx.currentTime;
  const pcmChunks: Uint8Array[] = [];
  let started = false;

  for await (const chunk of streamResult.stream) {
    const parts = chunk.inlineDataParts?.();
    if (!parts?.[0]?.inlineData?.data) continue;
    const bytes = base64ToUint8Array(parts[0].inlineData.data);
    pcmChunks.push(bytes);

    // Convert 16-bit signed little-endian PCM to Float32 for Web Audio playback
    const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = audioCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioCtx.destination);

    const playAt = Math.max(nextPlayTime, audioCtx.currentTime + 0.02);
    source.start(playAt);
    nextPlayTime = playAt + buffer.duration;

    if (!started) {
      started = true;
      onStartPlayback?.();
    }
  }

  return pcmChunks.length > 0 ? buildWavFromPcm24kMono16Bit(pcmChunks) : null;
}

export function speakWithBrowserFallback(text: string, speed = 1.0, lang?: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  const hasJapanese = /[\u3040-\u30ff\u4e00-\u9fff]/.test(cleanText);
  utterance.lang = lang || (hasJapanese ? 'ja-JP' : 'en-US');
  utterance.rate = Math.min(2, Math.max(0.5, speed));
  window.speechSynthesis.speak(utterance);
}

export function stopBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
