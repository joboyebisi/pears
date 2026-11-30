'use client';

import { z } from 'zod';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  buildLanguageDirective,
  extractKeySentences,
  getSystemPrompt,
  makeId,
  parseJsonSafe,
  type HarnessContext,
  type HarnessRunResult,
} from './shared';

const VisualBlueprintSchema = z.object({
  title: z.string().default('Visual Explainer'),
  subtitle: z.string().nullish().transform((v) => v ?? ''),
  bigIdea: z.string().default(''),
  cards: z
    .array(
      z.object({
        badge: z.string().default('Key'),
        heading: z.string(),
        summary: z.string(),
        metric: z.string().nullish().transform((v) => v ?? ''),
      })
    )
    .min(1)
    .max(6),
  comparison: z
    .array(
      z.object({
        label: z.string(),
        score: z.number().min(10).max(100).default(70),
        note: z.string().default(''),
      })
    )
    .nullish()
    .transform((v) => v ?? []),
  takeaway: z.string().default(''),
});

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Deterministically compiles a structured visual blueprint (inspired by bentossell/visualise)
 * into a clean, interactive, self-contained editorial HTML visual page — zero broken JSON HTML escaping!
 */
function compileVisualExplainerHtml(bp: z.infer<typeof VisualBlueprintSchema>): string {
  const cardsHtml = bp.cards
    .map(
      (c, i) => `
      <button type="button" class="card" onclick="selectCard(${i})" id="card-${i}">
        <div class="card-top">
          <span class="badge">${escapeHtml(c.badge)}</span>
          ${c.metric ? `<span class="metric">${escapeHtml(c.metric)}</span>` : ''}
        </div>
        <h3>${escapeHtml(c.heading)}</h3>
        <p>${escapeHtml(c.summary)}</p>
      </button>`
    )
    .join('\n');

  const barsHtml =
    bp.comparison.length > 0
      ? `<section class="bars">
          <h4>Concept Weight & Emphasis</h4>
          ${bp.comparison
            .map(
              (b) => `
            <div class="bar-row">
              <div class="bar-head"><span>${escapeHtml(b.label)}</span><span class="muted">${escapeHtml(b.note)}</span></div>
              <div class="track"><div class="fill" style="width:${Math.max(12, Math.min(100, Math.round(b.score)))}%"></div></div>
            </div>`
            )
            .join('')}
        </section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; font-family: Inter, system-ui, -apple-system, sans-serif; color: #111827; background: #ffffff; line-height: 1.6; }
  header { border-bottom: 1px solid #e5e7eb; padding-bottom: 16px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
  .sub { margin: 6px 0 0; font-size: 13px; color: #6b7280; }
  .hero { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 14px; padding: 14px 16px; margin-bottom: 18px; font-size: 14px; }
  .hero strong { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #4b5563; margin-bottom: 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .card { text-align: left; cursor: pointer; background: #ffffff; border: 1.5px solid #e5e7eb; border-radius: 14px; padding: 14px; transition: border-color .15s, background .15s; }
  .card:hover, .card.active { border-color: #111827; background: #f9fafb; }
  .card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
  .badge { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; background: #111827; color: #fff; border-radius: 6px; padding: 2px 7px; }
  .metric { font-family: ui-monospace, monospace; font-size: 11px; color: #059669; font-weight: 600; }
  .card h3 { margin: 0 0 6px; font-size: 14px; color: #111827; }
  .card p { margin: 0; font-size: 12.5px; color: #374151; }
  .bars { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 14px; padding: 14px 16px; margin-bottom: 16px; }
  .bars h4 { margin: 0 0 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #6b7280; }
  .bar-row { margin-bottom: 10px; }
  .bar-head { display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; margin-bottom: 4px; }
  .muted { color: #6b7280; font-weight: 400; }
  .track { height: 8px; border-radius: 999px; background: #e5e7eb; overflow: hidden; }
  .fill { height: 100%; border-radius: 999px; background: #111827; }
  .takeaway { border: 1px solid #a7f3d0; background: #ecfdf5; color: #064e3b; border-radius: 12px; padding: 12px 14px; font-size: 13px; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(bp.title)}</h1>
    ${bp.subtitle ? `<p class="sub">${escapeHtml(bp.subtitle)}</p>` : ''}
  </header>
  ${bp.bigIdea ? `<div class="hero"><strong>Core Mental Model</strong>${escapeHtml(bp.bigIdea)}</div>` : ''}
  <div class="grid">${cardsHtml}</div>
  ${barsHtml}
  ${bp.takeaway ? `<div class="takeaway"><strong>Remember:</strong> ${escapeHtml(bp.takeaway)}</div>` : ''}
  <script>
    function selectCard(idx) {
      document.querySelectorAll('.card').forEach(function(el, i) {
        el.classList.toggle('active', i === idx);
      });
    }
    selectCard(0);
  </script>
</body>
</html>`;
}

/**
 * VisualExplainerAgent (Informed by bentossell/visualise)
 * Generates interactive visual explainer pages deterministically from validated blueprints.
 */
export async function runVisualExplainerAgent(
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 22000);

  const prompt = `You are Pears VisualExplainerAgent (informed by bentossell/visualise: interactive visual cards, crisp bars, zero clutter).
Turn "${ctx.resourceTitle}" (${ctx.readingLevel} level) into a scannable visual explainer blueprint. ${extraInstruction}
Return ONLY raw valid JSON:
{"title":"...","subtitle":"<= 12 words","bigIdea":"1 crisp mental-model sentence (<= 24 words)","cards":[{"badge":"Step 1","heading":"<= 5 words","summary":"<= 20 words","metric":"optional short tag"}],"comparison":[{"label":"Concept A","score":85,"note":"short reason"}],"takeaway":"<= 18 words"}

Source:
${excerpt}${buildLanguageDirective(ctx)}`;

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    });

    const bp = VisualBlueprintSchema.parse(parseJsonSafe(res.text));
    const htmlDocument = compileVisualExplainerHtml(bp);

    return {
      chatReply: isJa
        ? '右側にビジュアル解説ページを作成しました。各カードをクリックして確認できます。'
        : 'Interactive visual explainer ready on the right. Click any card to focus it.',
      inferenceSource: res.inferenceSource,
      agentName: 'VisualExplainerAgent',
      artifact: {
        id: makeId('art'),
        type: 'visual_explainer',
        title: isJa ? `${ctx.resourceTitle} — ビジュアル解説` : `${ctx.resourceTitle} — Visual Page`,
        payload: {
          title: bp.title,
          subtitle: bp.subtitle || undefined,
          htmlDocument,
        },
        inferenceSource: res.inferenceSource,
        agentName: 'VisualExplainerAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const sentences = extractKeySentences(ctx.resourceContent, 4);
    const fallbackBp = VisualBlueprintSchema.parse({
      title: ctx.resourceTitle,
      subtitle: isJa ? '重要ポイントの視覚カード整理' : 'Interactive concept cards',
      bigIdea: sentences[0] || ctx.resourceTitle,
      cards: (sentences.length ? sentences : [ctx.resourceTitle]).map((s, idx) => ({
        badge: `${isJa ? '要点' : 'Part'} ${idx + 1}`,
        heading: s.slice(0, 38),
        summary: s.slice(0, 130),
        metric: '',
      })),
      comparison: [],
      takeaway: sentences[sentences.length - 1] || ctx.resourceTitle,
    });

    return {
      chatReply: isJa
        ? '右側にビジュアル解説カードを作成しました。'
        : 'Visual explainer ready on the right.',
      inferenceSource: 'on_device',
      agentName: 'VisualExplainerAgent',
      artifact: {
        id: makeId('art'),
        type: 'visual_explainer',
        title: isJa ? `${ctx.resourceTitle} — ビジュアル解説` : `${ctx.resourceTitle} — Visual Page`,
        payload: {
          title: fallbackBp.title,
          subtitle: fallbackBp.subtitle || undefined,
          htmlDocument: compileVisualExplainerHtml(fallbackBp),
        },
        inferenceSource: 'on_device',
        agentName: 'VisualExplainerAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}
