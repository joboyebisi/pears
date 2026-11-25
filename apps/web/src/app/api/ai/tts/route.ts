import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const SingleTtsSchema = z.object({
  mode: z.literal('single'),
  verbatimText: z.string().min(1).max(12000),
  voiceName: z.string().min(1).max(60).default('Vindemiatrix'),
  style: z.string().max(200).optional(),
  languageCode: z.string().max(20).optional(),
  studioQuality: z.boolean().optional(),
});

const MultiTtsSchema = z.object({
  mode: z.literal('multi'),
  turns: z
    .array(
      z.object({
        speaker: z.string().min(1).max(40),
        text: z.string().min(1).max(4000),
        style: z.string().max(200).optional(),
      })
    )
    .min(1)
    .max(20),
  speakers: z.tuple([
    z.object({ speaker: z.string(), voiceName: z.string() }),
    z.object({ speaker: z.string(), voiceName: z.string() }),
  ]),
  languageCode: z.string().max(20).optional(),
});

const TtsRequestSchema = z.discriminatedUnion('mode', [SingleTtsSchema, MultiTtsSchema]);

function getServerAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    return new GoogleGenAI({ apiKey });
  }
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'pears-learning',
    location: process.env.GEMINI_VERTEX_LOCATION || 'global',
  });
}

export async function POST(req: Request) {
  try {
    const body = TtsRequestSchema.parse(await req.json());
    const ai = getServerAiClient();

    const modelName =
      body.mode === 'multi' || body.studioQuality
        ? 'gemini-3.8-flash-tts'
        : 'gemini-3.8-flash-lite-tts';

    const speechConfig =
      body.mode === 'multi'
        ? {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: body.speakers.map((s) => ({
                speaker: s.speaker,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: s.voiceName } },
              })),
            },
            ...(body.languageCode ? { languageCode: body.languageCode } : {}),
          }
        : {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: body.voiceName },
            },
            ...(body.languageCode ? { languageCode: body.languageCode } : {}),
          };

    const parts =
      body.mode === 'multi'
        ? body.turns.map((t) => ({
            text: t.text,
            speechMetadata: {
              speaker: t.speaker,
              ...(t.style ? { style: t.style } : {}),
            },
          }))
        : [
            {
              text: body.verbatimText,
              ...(body.style ? { speechMetadata: { style: body.style } } : {}),
            },
          ];

    // Strictly omit unsupported TTS parameters (temperature, topP, topK, systemInstruction)
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: 'user', parts: parts as unknown as Array<{ text: string }> }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig,
      } as Record<string, unknown>,
    });

    const respParts = response.candidates?.[0]?.content?.parts || [];
    const audioPart = respParts.find(
      (p) => p.inlineData?.data && (p.inlineData.mimeType || '').startsWith('audio/')
    );

    if (!audioPart?.inlineData?.data) {
      return NextResponse.json({ error: 'No audio returned by Gemini TTS.' }, { status: 502 });
    }

    const mimeType = audioPart.inlineData.mimeType || 'audio/wav';
    return NextResponse.json({
      audioDataUrl: `data:${mimeType};base64,${audioPart.inlineData.data}`,
      mimeType,
      modelUsed: modelName,
    });
  } catch (err) {
    console.error('[api/ai/tts] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'TTS synthesis failed.' },
      { status: 500 }
    );
  }
}
