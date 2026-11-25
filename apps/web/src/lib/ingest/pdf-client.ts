'use client';

export interface ParsedPdfResult {
  title: string;
  pageCount: number;
  extractedText: string;
  extractionMethod: 'pdfjs' | 'gemini_pdf' | 'fallback';
  tokenCountEstimate: number;
  truncated?: boolean;
  warning?: string;
}

/**
 * Uploads a PDF to `/api/ingest/pdf` for accurate page-by-page `[Page N]` extraction
 * (Mozilla pdf.js via unpdf, with automatic Gemini 3.8 Flash multimodal OCR fallback
 * for scanned or image-heavy STEM PDFs).
 */
export async function parsePdfFile(file: File): Promise<ParsedPdfResult> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch('/api/ingest/pdf', {
    method: 'POST',
    body: formData,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<ParsedPdfResult> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || `Could not parse "${file.name}".`);
  }

  return {
    title: data.title || file.name.replace(/\.pdf$/i, ''),
    pageCount: data.pageCount ?? 0,
    extractedText:
      data.extractedText ||
      `PDF document loaded: "${file.name}". View it in the Source panel.`,
    extractionMethod: data.extractionMethod || 'fallback',
    tokenCountEstimate: data.tokenCountEstimate ?? 0,
    truncated: data.truncated,
    warning: data.warning,
  };
}
