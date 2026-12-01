'use client';

import type { SyllabusDeadlinesPayload, WorkspaceArtifact } from '@pears/shared';

// ============================================================================
// Pears Universal Export Engine (November 2026)
// 1-Click exports: Notion/Markdown, Google Docs (Rich HTML), Anki CSV,
// Clean Print/PDF, and RFC 5545 .ics + Google Calendar links.
// ============================================================================

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsvCell(text: string): string {
  const clean = text.replace(/\r?\n/g, '<br>').replace(/"/g, '""');
  return `"${clean}"`;
}

export function artifactToMarkdown(artifact: WorkspaceArtifact): string {
  const lines: string[] = [`# ${artifact.title}`, ''];

  if (artifact.type === 'summary') {
    const p = artifact.payload as {
      oneLineTakeaway: string;
      bullets: Array<{ point: string; detail?: string; citation?: { label: string } }>;
      keyTerms?: Array<{ term: string; simpleMeaning: string }>;
    };
    lines.push(`> **Takeaway:** ${p.oneLineTakeaway}`, '');
    for (const b of p.bullets || []) {
      const cite = b.citation?.label ? ` \`[${b.citation.label}]\`` : '';
      lines.push(`- **${b.point}**${cite}${b.detail ? ` — ${b.detail}` : ''}`);
    }
    if (p.keyTerms?.length) {
      lines.push('', '## Key Terms');
      for (const k of p.keyTerms) lines.push(`- **${k.term}:** ${k.simpleMeaning}`);
    }
    return lines.join('\n');
  }

  if (artifact.type === 'table') {
    const p = artifact.payload as {
      caption: string;
      columns: string[];
      rows: string[][];
      rowCitations?: Array<{ label: string } | null>;
      takeaway?: string;
    };
    const hasCites = p.rowCitations?.some(Boolean);
    const cols = hasCites ? [...p.columns, 'Source'] : p.columns;
    lines.push(`_${p.caption}_`, '');
    lines.push(`| ${cols.join(' | ')} |`);
    lines.push(`| ${cols.map(() => '---').join(' | ')} |`);
    p.rows.forEach((row, i) => {
      const cells = hasCites ? [...row, p.rowCitations?.[i]?.label || ''] : row;
      lines.push(`| ${cells.join(' | ')} |`);
    });
    if (p.takeaway) lines.push('', `> ${p.takeaway}`);
    return lines.join('\n');
  }

  if (artifact.type === 'steps') {
    const p = artifact.payload as {
      goal: string;
      analogy?: string;
      steps: Array<{
        number: number;
        title: string;
        explanation: string;
        whyItMatters?: string;
        citation?: { label: string };
      }>;
    };
    lines.push(`**Goal:** ${p.goal}`, '');
    if (p.analogy) lines.push(`> **Analogy:** ${p.analogy}`, '');
    for (const s of p.steps || []) {
      const cite = s.citation?.label ? ` \`[${s.citation.label}]\`` : '';
      lines.push(`${s.number}. **${s.title}**${cite} — ${s.explanation}`);
      if (s.whyItMatters) lines.push(`   - _Why it matters:_ ${s.whyItMatters}`);
    }
    return lines.join('\n');
  }

  if (artifact.type === 'tasks') {
    const p = artifact.payload as {
      firstFiveMinStarter: string;
      tasks: Array<{ title: string; action: string; estimatedMinutes: number; done: boolean }>;
    };
    lines.push(`> **First 5-Minute Step:** ${p.firstFiveMinStarter}`, '');
    for (const t of p.tasks || []) {
      lines.push(`- [${t.done ? 'x' : ' '}] **${t.title}** (${t.estimatedMinutes}m) — ${t.action}`);
    }
    return lines.join('\n');
  }

  if (artifact.type === 'syllabus') {
    const p = artifact.payload as SyllabusDeadlinesPayload;
    lines.push(`**Course:** ${p.courseCode} — ${p.courseTitle}`, '');
    for (const d of p.deadlines || []) {
      lines.push(`- [${d.done ? 'x' : ' '}] **${d.dueDateIso}** · ${d.title} (${d.type})`);
      for (const step of d.weeklyMicroSteps || []) {
        lines.push(`  - ${step}`);
      }
    }
    return lines.join('\n');
  }

  if (artifact.type === 'interactive_3d') {
    const p = artifact.payload as {
      title: string;
      subtitle?: string;
      plainLanguageAlt: string;
      objects?: Array<{ label: string; description: string }>;
      steps?: Array<{ title: string; explanation: string }>;
    };
    lines.push(`_${p.subtitle || p.plainLanguageAlt}_`, '');
    if (p.objects?.length) {
      lines.push('## 3D Model Components');
      for (const o of p.objects) lines.push(`- **${o.label}:** ${o.description}`);
    }
    if (p.steps?.length) {
      lines.push('', '## Guided Walkthrough');
      for (const s of p.steps) lines.push(`- **${s.title}:** ${s.explanation}`);
    }
    return lines.join('\n');
  }

  if (artifact.type === 'socratic_tutor') {
    const p = artifact.payload as {
      topic: string;
      subskills?: Array<{ title: string; mastery: string; summary?: string }>;
      history?: Array<{ question: string; studentAnswer: string; coachFeedback: string }>;
    };
    lines.push(`## Subskill Map: ${p.topic}`, '');
    for (const s of p.subskills || []) {
      lines.push(`- **${s.title}** (${s.mastery.replace('_', ' ')})${s.summary ? ` — ${s.summary}` : ''}`);
    }
    if (p.history?.length) {
      lines.push('', '## Guided Practice Log');
      p.history.forEach((h, i) => {
        lines.push(`${i + 1}. **Q:** ${h.question}`);
        lines.push(`   - **My answer:** ${h.studentAnswer}`);
        lines.push(`   - **Coach note:** ${h.coachFeedback}`);
      });
    }
    return lines.join('\n');
  }

  if (artifact.type === 'quick_check') {
    const p = artifact.payload as {
      topic: string;
      prompts: Array<{ question: string; hint: string; answer: string; citation?: { label: string } }>;
    };
    lines.push(`## Quick Check: ${p.topic}`, '');
    p.prompts?.forEach((q, idx) => {
      const cite = q.citation?.label ? ` \`[${q.citation.label}]\`` : '';
      lines.push(`### ${idx + 1}. ${q.question}${cite}`);
      lines.push(`- **Hint:** ${q.hint}`);
      lines.push(`- **Answer:** ${q.answer}`, '');
    });
    return lines.join('\n');
  }

  if (artifact.type === 'code') {
    const p = artifact.payload as { language: string; summary: string; code: string };
    lines.push(p.summary, '', `\`\`\`${p.language}`, p.code, '```');
    return lines.join('\n');
  }

  if (artifact.type === 'equation') {
    const p = artifact.payload as {
      title: string;
      latex: string;
      plainEnglish: string;
      symbols: Array<{ symbol: string; meaning: string }>;
    };
    lines.push(`$$${p.latex}$$`, '', p.plainEnglish, '');
    for (const s of p.symbols || []) lines.push(`- \`${s.symbol}\`: ${s.meaning}`);
    return lines.join('\n');
  }

  if (artifact.type === 'diagram_mermaid') {
    const p = artifact.payload as { caption: string; mermaidCode: string; plainLanguageAlt: string };
    lines.push(p.caption, '', '```mermaid', p.mermaidCode, '```', '', p.plainLanguageAlt);
    return lines.join('\n');
  }

  if (artifact.type === 'audio') {
    const p = artifact.payload as { scriptTurns: Array<{ speaker?: string; text: string }> };
    for (const t of p.scriptTurns || []) {
      lines.push(t.speaker ? `**${t.speaker}:** ${t.text}` : t.text, '');
    }
    return lines.join('\n');
  }

  return JSON.stringify(artifact.payload, null, 2);
}

export function artifactToRichHtml(artifact: WorkspaceArtifact): string {
  const md = artifactToMarkdown(artifact);
  // Crisp clean HTML for Google Docs paste & Clean Print / Save as PDF
  const bodyLines = md.split('\n').map((line) => {
    if (line.startsWith('# ')) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
    if (line.startsWith('## ')) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
    if (line.startsWith('### ')) return `<h3>${escapeHtml(line.slice(4))}</h3>`;
    if (line.startsWith('> ')) return `<blockquote>${escapeHtml(line.slice(2))}</blockquote>`;
    if (line.startsWith('- ')) return `<li>${escapeHtml(line.slice(2))}</li>`;
    if (!line.trim()) return '<br/>';
    return `<p>${escapeHtml(line)}</p>`;
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(artifact.title)}</title>
  <style>
    body { font-family: Inter, -apple-system, sans-serif; color: #111827; max-width: 720px; margin: 40px auto; line-height: 1.7; padding: 0 20px; }
    h1 { font-size: 22px; margin-bottom: 12px; }
    h2 { font-size: 16px; margin-top: 24px; }
    blockquote { border-left: 3px solid #111827; margin: 12px 0; padding: 6px 14px; background: #f9fafb; }
    li { margin-bottom: 6px; }
  </style>
</head>
<body>${bodyLines.join('\n')}</body>
</html>`;
}

export function artifactToAnkiCsv(artifact: WorkspaceArtifact): string {
  const cards: Array<[string, string]> = [];

  if (artifact.type === 'interactive_3d') {
    const p = artifact.payload as {
      objects?: Array<{ label: string; description: string }>;
    };
    for (const o of p.objects || []) {
      if (o.label && o.description) cards.push([`3D Part: ${o.label}`, o.description]);
    }
  } else if (artifact.type === 'socratic_tutor') {
    const p = artifact.payload as {
      subskills?: Array<{ title: string; summary?: string }>;
      history?: Array<{ question: string; coachFeedback: string }>;
    };
    for (const h of p.history || []) {
      if (h.question && h.coachFeedback) cards.push([h.question, h.coachFeedback]);
    }
    if (cards.length === 0) {
      for (const s of p.subskills || []) {
        if (s.title && s.summary) cards.push([`Explain: ${s.title}`, s.summary]);
      }
    }
  } else if (artifact.type === 'quick_check') {
    const p = artifact.payload as { prompts: Array<{ question: string; answer: string; hint?: string }> };
    for (const q of p.prompts || []) {
      cards.push([q.question, q.hint ? `${q.answer} (Hint: ${q.hint})` : q.answer]);
    }
  } else if (artifact.type === 'summary') {
    const p = artifact.payload as {
      bullets: Array<{ point: string; detail?: string }>;
      keyTerms?: Array<{ term: string; simpleMeaning: string }>;
    };
    for (const k of p.keyTerms || []) cards.push([`Define: ${k.term}`, k.simpleMeaning]);
    for (const b of p.bullets || []) {
      if (b.detail) cards.push([b.point, b.detail]);
    }
  } else if (artifact.type === 'table') {
    const p = artifact.payload as { columns: string[]; rows: string[][] };
    for (const row of p.rows || []) {
      if (row.length >= 2) {
        cards.push([`${p.columns[0]}: ${row[0]}`, row.slice(1).join(' — ')]);
      }
    }
  } else if (artifact.type === 'steps') {
    const p = artifact.payload as { steps: Array<{ number: number; title: string; explanation: string }> };
    for (const s of p.steps || []) cards.push([`Step ${s.number}: ${s.title}`, s.explanation]);
  } else if (artifact.type === 'equation') {
    const p = artifact.payload as { title: string; latex: string; plainEnglish: string; symbols: Array<{ symbol: string; meaning: string }> };
    cards.push([`Equation: ${p.title}`, `${p.latex} — ${p.plainEnglish}`]);
    for (const s of p.symbols || []) cards.push([`Symbol ${s.symbol} in ${p.title}`, s.meaning]);
  }

  if (cards.length === 0) {
    cards.push([artifact.title, artifactToMarkdown(artifact).slice(0, 400)]);
  }

  return cards.map(([front, back]) => `${escapeCsvCell(front)},${escapeCsvCell(back)}`).join('\n');
}

export async function copyForGoogleDocs(artifact: WorkspaceArtifact): Promise<void> {
  const html = artifactToRichHtml(artifact);
  const plain = artifactToMarkdown(artifact);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const item = new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([plain], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    return;
  }
  await navigator.clipboard.writeText(plain);
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function printCleanPdf(artifact: WorkspaceArtifact): void {
  const html = artifactToRichHtml(artifact);
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}

// --- RFC 5545 .ics Calendar & Google Calendar Deep-Link Exporters ---

function toIcsDate(isoDate: string): string {
  const clean = isoDate.replace(/[^0-9]/g, '').slice(0, 8);
  return clean.length === 8 ? clean : '20261201';
}

export function buildSyllabusIcs(payload: SyllabusDeadlinesPayload): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pears//Accessible Study Calendar//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const d of payload.deadlines || []) {
    const dt = toIcsDate(d.dueDateIso);
    const desc = (d.weeklyMicroSteps || []).map((s, i) => `${i + 1}. ${s}`).join('\\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${d.id}@pears.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dt}`,
      `SUMMARY:[${payload.courseCode}] ${d.title}`,
      `DESCRIPTION:${desc || `${d.type} due for ${payload.courseTitle}`}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildGoogleCalendarUrl(
  courseCode: string,
  deadline: SyllabusDeadlinesPayload['deadlines'][number]
): string {
  const dt = toIcsDate(deadline.dueDateIso);
  const details = (deadline.weeklyMicroSteps || [])
    .map((s, i) => `${i + 1}. ${s}`)
    .join('\n');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[${courseCode}] ${deadline.title}`,
    dates: `${dt}/${dt}`,
    details: details || `${deadline.type} — generated by Pears`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
