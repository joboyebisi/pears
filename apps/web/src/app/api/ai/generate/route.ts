import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const RequestSchema = z.object({
  prompt: z.string().min(1).max(60000),
  systemInstruction: z.string().max(4000).optional(),
  model: z.string().max(80).optional(),
  responseMimeType: z.enum(['text/plain', 'application/json']).optional(),
  maxOutputTokens: z.number().int().min(64).max(8192).optional(),
});

const ALLOWED_MODELS = new Set([
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-4-hydrogen',
]);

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
    const body = RequestSchema.parse(await req.json());
    const requestedModel = body.model && ALLOWED_MODELS.has(body.model)
      ? body.model
      : 'gemini-3.8-flash';

    const ai = getServerAiClient();

    // Ensure enough output budget so JSON/summaries never truncate
    const maxOutputTokens = Math.max(1024, body.maxOutputTokens ?? 2048);

    const runModel = async (modelId: string) =>
      ai.models.generateContent({
        model: modelId,
        contents: body.prompt,
        config: {
          systemInstruction: body.systemInstruction,
          maxOutputTokens,
          temperature: body.responseMimeType === 'application/json' ? 0.25 : 0.45,
          ...(body.responseMimeType === 'application/json'
            ? { responseMimeType: 'application/json' }
            : {}),
        },
      });

    let modelUsed = requestedModel;
    let response;
    try {
      response = await runModel(requestedModel);
    } catch (primaryErr) {
      if (requestedModel !== 'gemini-3.8-flash') {
        modelUsed = 'gemini-3.8-flash';
        response = await runModel('gemini-3.8-flash');
      } else {
        throw primaryErr;
      }
    }

    const text = response.text || '';
    if (!text.trim()) {
      return NextResponse.json(
        { error: 'Model returned empty text.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      text,
      modelUsed,
      inferenceSource: 'cloud',
    });
  } catch (err) {
    console.error('[api/ai/generate] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI generation failed.' },
      { status: 500 }
    );
  }
}
