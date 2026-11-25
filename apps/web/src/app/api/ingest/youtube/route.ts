import { NextResponse } from 'next/server';
import { YoutubeTranscript } from '@danielxceron/youtube-transcript';
import { GoogleGenAI } from '@google/genai';
import { estimateTokenCount } from '@pears/shared';

function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      return url.pathname.replace('/', '').slice(0, 11) || null;
    }
    if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/')) {
      return url.pathname.split('/')[2]?.slice(0, 11) || null;
    }
    return url.searchParams.get('v')?.slice(0, 11) || null;
  } catch {
    return null;
  }
}

function getServerAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) return new GoogleGenAI({ apiKey });
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'pears-learning',
    location: process.env.GEMINI_VERTEX_LOCATION || 'global',
  });
}

async function analyzeYouTubeDirectlyWithGemini(watchUrl: string, title: string): Promise<string> {
  const ai = getServerAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            fileData: {
              fileUri: watchUrl,
              mimeType: 'video/mp4',
            },
          },
          {
            text: `Extract a clean, accurate, structured study transcript and key concepts from this YouTube video ("${title}") in the video's ORIGINAL spoken language (e.g., Japanese if spoken in Japanese, English if spoken in English).
CRITICAL: Prefix EVERY section and key point with its approximate video timestamp in exact [MM:SS] format (e.g., [01:25], [04:40]) so students can jump straight to that moment.
Include:
1. Main topic & thesis (2 sentences)
2. Chronological [MM:SS]-timestamped section notes with key terms, definitions, examples, and steps actually spoken/shown in the video.`,
          },
        ],
      },
    ],
    config: {
      maxOutputTokens: 4096,
      temperature: 0.2,
    },
  });
  return response.text?.trim() || '';
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { url?: string };
    const videoId = extractYouTubeVideoId(body?.url || '');
    if (!videoId) {
      return NextResponse.json(
        { error: 'Please paste a valid YouTube link.' },
        { status: 400 }
      );
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

    // 1. Fetch clean metadata via YouTube oEmbed
    let title = `YouTube Lecture (${videoId})`;
    let author = 'YouTube';
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
        if (meta.title) title = meta.title;
        if (meta.author_name) author = meta.author_name;
      }
    } catch {
      // Non-fatal metadata fallback
    }

    // 2. Try fast caption extraction first
    let segments: Array<{ startSec: number; endSec: number; text: string }> = [];
    let transcriptText = '';
    let extractionMethod: 'captions' | 'gemini_video' | 'metadata_only' = 'metadata_only';

    try {
      const raw = await YoutubeTranscript.fetchTranscript(videoId);
      if (raw && raw.length > 0) {
        segments = raw.map((item) => ({
          startSec: Math.round(item.offset / 1000),
          endSec: Math.round((item.offset + item.duration) / 1000),
          text: item.text.replace(/\s+/g, ' ').trim(),
        }));
        // Inject [MM:SS] markers every ~30s so AI can emit exact clickable timestamp citations
        let lastMarkedSec = -30;
        transcriptText = segments
          .map((s) => {
            if (s.startSec - lastMarkedSec >= 30) {
              lastMarkedSec = s.startSec;
              const m = Math.floor(s.startSec / 60).toString().padStart(2, '0');
              const sec = (s.startSec % 60).toString().padStart(2, '0');
              return `[${m}:${sec}] ${s.text}`;
            }
            return s.text;
          })
          .join(' ');
        extractionMethod = 'captions';
      }
    } catch {
      // Caption scraping often blocked on cloud IPs; fall through to native Gemini multimodal video analysis
    }

    // 3. Native Vertex AI Gemini 3.8 Flash YouTube analysis fallback (works even when captions are blocked!)
    if (!transcriptText || transcriptText.length < 80) {
      try {
        const geminiExtracted = await analyzeYouTubeDirectlyWithGemini(watchUrl, title);
        if (geminiExtracted.length > 60) {
          transcriptText = geminiExtracted;
          extractionMethod = 'gemini_video';
        }
      } catch (err) {
        console.warn('[api/ingest/youtube] Gemini direct video analysis fallback failed:', err);
      }
    }

    if (!transcriptText) {
      transcriptText = `Video loaded: "${title}" by ${author} (${watchUrl}). Watch the embedded video on the left and ask Pears any question or paste notes to transform them.`;
    }

    return NextResponse.json({
      videoId,
      title,
      author,
      watchUrl,
      transcriptText,
      segments: segments.slice(0, 500),
      tokenCountEstimate: estimateTokenCount(transcriptText),
      hasCaptions: extractionMethod !== 'metadata_only',
      extractionMethod,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to ingest YouTube URL.' },
      { status: 500 }
    );
  }
}
