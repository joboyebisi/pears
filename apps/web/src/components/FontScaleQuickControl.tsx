'use client';

import { FONT_SCALES, FONT_SCALE_PERCENT } from '@pears/shared';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface FontScaleQuickControlProps {
  compact?: boolean;
}

/**
 * WCAG 2.2 Accessible 1-Tap Text Size Control (A- / % / A+)
 * Scales root <html> rem units cleanly across the entire app, preserving
 * line-height, tap targets, and layout integrity up to 137.5% (+ browser zoom).
 */
export function FontScaleQuickControl({ compact = false }: FontScaleQuickControlProps) {
  const { prefs, locale, stepFontScale, updatePrefs } = useAccessibility();
  const isJa = locale === 'ja';
  const currentIdx = FONT_SCALES.indexOf(prefs.fontScale);
  const canDecrease = currentIdx > 0;
  const canIncrease = currentIdx < FONT_SCALES.length - 1;
  const pct = Math.round(FONT_SCALE_PERCENT[prefs.fontScale] || 100);

  return (
    <div
      role="group"
      aria-label={isJa ? '文字サイズ調整' : 'Text size controls'}
      className="inline-flex items-center rounded-lg border pears-border pears-card p-0.5"
    >
      <button
        type="button"
        onClick={() => stepFontScale(-1)}
        disabled={!canDecrease}
        title={isJa ? '文字を小さくする' : 'Decrease text size'}
        aria-label={isJa ? '文字を小さくする' : 'Decrease text size'}
        className={`inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md px-1.5 text-xs font-semibold pears-text-body transition-colors hover:pears-surface disabled:opacity-35 ${
          compact ? '' : 'px-2'
        }`}
      >
        A−
      </button>

      {!compact && (
        <button
          type="button"
          onClick={() => updatePrefs({ fontScale: 'md' })}
          title={isJa ? '標準サイズ(100%)に戻す' : 'Reset text size to 100%'}
          aria-label={isJa ? `現在の文字サイズ ${pct}%、クリックで標準に戻す` : `Current text size ${pct}%, click to reset`}
          className="min-h-[28px] px-1.5 font-mono text-[11px] font-medium pears-text-muted hover:pears-text"
        >
          {pct}%
        </button>
      )}

      <button
        type="button"
        onClick={() => stepFontScale(1)}
        disabled={!canIncrease}
        title={isJa ? '文字を大きくする' : 'Increase text size'}
        aria-label={isJa ? '文字を大きくする' : 'Increase text size'}
        className={`inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md px-1.5 text-sm font-bold pears-text transition-colors hover:pears-surface disabled:opacity-35 ${
          compact ? '' : 'px-2'
        }`}
      >
        A+
      </button>
    </div>
  );
}
