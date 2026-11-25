import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { estimateTokenCount } from '@pears/shared';
import { extractText, getDocumentProxy, getMeta } from 'unpdf';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_GEMINI_INLINE_PDF_BYTES = 18 * 1024 * 1024; // 18 MB safe inlineData limit
const MAX_STORED_CHARS = 90000;

function getServerAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) return new GoogleGenAI({ apiKey });
  return new GoogleGenAI({
    vertexai: true,
    project:
      process.env.GCP_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      'pears-learning',
    location: process.env.GEMINI_VERTEX_LOCATION || 'global',
  });
}

function cleanExtractedPageText(raw: string): string {
  return raw
    // Rejoin words broken across lines with hyphens (e.g. "electro-\nmagnetic")
    .replace(/([A-Za-z])-\s*\n\s*([a-z])/g, '$1$2')
    // Normalize non-breaking spaces and control characters
    .replace(/\u00a0/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    // Collapse repeated spaces on a line while preserving paragraph breaks
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function countReadableWords(text: string): number {
  const latinMatches = text.match(/[A-Za-z0-9]{2,}/g);
  // Count Japanese Hiragana, Katakana, and CJK Kanji characters (~2 chars ≈ 1 semantic word)
  const cjkMatches = text.match(/[\u3040-\u30ff\u3400-\u9fff]/g);
  return (latinMatches ? latinMatches.length : 0) + Math.floor((cjkMatches ? cjkMatches.length : 0) / 2);
}

async function extractPdfWithGemini(bytes: Uint8Array, filename: string): Promise<string> {
  const ai = getServerAiClient();
  const base64Pdf = Buffer.from(bytes).toString('base64');

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: base64Pdf,
            },
          },
          {
            text: `Extract the full readable study text from this PDF ("${filename}") accurately and cleanly in the document's ORIGINAL language (e.g., preserve Japanese as Japanese, English as English).
CRITICAL RULES:
1. Prefix EVERY page with an exact marker on its own line: [Page 1], [Page 2], etc., matching the actual PDF page numbers so students can jump directly to each page.
2. Preserve headings, bullet points, table contents, syllabus dates, and key STEM equations (use clean inline LaTeX like $E = mc^2$ where helpful).
3. Omit repetitive page headers/footers and decorative watermarks.
4. Do NOT add commentary or introductory filler — output only the extracted [Page N] content.`,
          },
        ],
      },
    ],
    config: {
      maxOutputTokens: 8192,
      temperature: 0.1,
    },
  });

  return response.text?.trim() || '';
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please upload a PDF file.' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: 'The uploaded PDF is empty.' }, { status: 400 });
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: 'PDF is larger than 25 MB. Please upload a smaller chapter or split the file.' },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Quick PDF magic header sanity check (%PDF-)
    const header = Buffer.from(bytes.subarray(0, 16)).toString('latin1');
    if (!header.includes('%PDF-')) {
      return NextResponse.json(
        { error: 'This file does not appear to be a valid PDF document.' },
        { status: 400 }
      );
    }

    const fallbackTitle = file.name.replace(/\.pdf$/i, '').trim() || 'Uploaded PDF';
    let docTitle = fallbackTitle;
    let totalPages = 0;
    let extractedText = '';
    let extractionMethod: 'pdfjs' | 'gemini_pdf' | 'fallback' = 'fallback';
    let pdfjsParseError = false;

    // Tier 1: Fast, zero-cost, page-accurate Mozilla pdf.js extraction via unpdf
    // Pass a cloned Uint8Array so pdf.js never detaches `bytes` if Tier 2 fallback runs
    try {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      try {
        const meta = await getMeta(pdf);
        const metaTitle =
          typeof meta?.info?.Title === 'string' ? meta.info.Title.trim() : '';
        if (metaTitle && metaTitle.length >= 3 && !/^untitled|microsoft word|powerpoint/i.test(metaTitle)) {
          docTitle = metaTitle.slice(0, 160);
        }
      } catch {
        // Metadata is optional
      }

      const result = await extractText(pdf, { mergePages: false });
      totalPages = result.totalPages || 0;
      const pages = Array.isArray(result.text) ? result.text : [String(result.text || '')];

      const formattedPages = pages
        .map((pageText, idx) => {
          const cleaned = cleanExtractedPageText(pageText);
          if (!cleaned) return '';
          return `[Page ${idx + 1}]\n${cleaned}`;
        })
        .filter(Boolean);

      if (formattedPages.length > 0) {
        extractedText = formattedPages.join('\n\n');
        extractionMethod = 'pdfjs';
      }
    } catch (err) {
      pdfjsParseError = true;
      console.warn('[api/ingest/pdf] unpdf extraction failed, will try Gemini fallback:', err);
    }

    // Tier 2: Automatic Gemini 3.8 Flash multimodal PDF OCR fallback when PDF is scanned,
    // image-based, encrypted/quirky font-encoded, or yields too little readable text per page
    const readableWords = countReadableWords(extractedText);
    const wordsPerPage = totalPages > 0 ? readableWords / totalPages : readableWords;
    const needsMultimodalFallback =
      pdfjsParseError ||
      readableWords < 25 ||
      (totalPages > 0 && wordsPerPage < 15 && bytes.byteLength <= MAX_GEMINI_INLINE_PDF_BYTES);

    if (needsMultimodalFallback && bytes.byteLength <= MAX_GEMINI_INLINE_PDF_BYTES) {
      try {
        const geminiText = await extractPdfWithGemini(bytes, file.name);
        if (countReadableWords(geminiText) > readableWords) {
          extractedText = geminiText;
          extractionMethod = 'gemini_pdf';
          if (!totalPages) {
            const pageMatches = geminiText.match(/\[Page\s+(\d+)\]/gi);
            if (pageMatches?.length) totalPages = pageMatches.length;
          }
        }
      } catch (err) {
        console.warn('[api/ingest/pdf] Gemini multimodal PDF fallback failed:', err);
      }
    }

    const truncated = extractedText.length > MAX_STORED_CHARS;
    const finalText = truncated
      ? `${extractedText.slice(0, MAX_STORED_CHARS)}\n\n[Note: Document truncated at ${MAX_STORED_CHARS.toLocaleString()} characters for workspace speed. Full PDF remains readable in the Source panel.]`
      : extractedText;

    if (!finalText || countReadableWords(finalText) < 5) {
      return NextResponse.json(
        {
          title: docTitle,
          pageCount: totalPages,
          extractedText: `PDF document loaded: "${file.name}" (${Math.round(file.size / 1024)} KB). This PDF appears to be password-protected or image-only without selectable text. You can still view it in the Source panel or paste specific excerpts to study.`,
          extractionMethod: 'fallback',
          tokenCountEstimate: 30,
          truncated: false,
          warning: 'Limited selectable text found in this PDF.',
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      title: docTitle,
      pageCount: totalPages,
      extractedText: finalText,
      extractionMethod,
      tokenCountEstimate: estimateTokenCount(finalText),
      truncated,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to parse PDF file.' },
      { status: 500 }
    );
  }
}
