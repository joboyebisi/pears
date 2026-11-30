'use client';

import { useState } from 'react';
import { SlidersHorizontal, Sun, BookOpen, Moon, RotateCcw, X } from 'lucide-react';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import {
  FONT_SCALES,
  FONT_SCALE_PERCENT,
  type AccessibilityFont,
  type AccessibilityTheme,
  type AiOutputLanguage,
  type FontScale,
} from '@pears/shared';

export function SensoryBar() {
  const { prefs, locale, copy, updatePrefs, stepFontScale, resetPrefs } = useAccessibility();
  const [open, setOpen] = useState(false);
  const isJa = locale === 'ja';
  const currentScaleIdx = FONT_SCALES.indexOf(prefs.fontScale);
  const scalePct = Math.round(FONT_SCALE_PERCENT[prefs.fontScale] || 100);

  const themes: Array<{ id: AccessibilityTheme; label: string; icon: typeof Sun }> = [
    { id: 'crisp_light', label: copy.sensory.themes.crisp_light, icon: Sun },
    { id: 'warm_paper', label: copy.sensory.themes.warm_paper, icon: BookOpen },
    { id: 'calm_dark', label: copy.sensory.themes.calm_dark, icon: Moon },
  ];

  const fonts: Array<{ id: AccessibilityFont; label: string }> = [
    { id: 'inter', label: 'Inter' },
    { id: 'lexend', label: 'Lexend' },
    { id: 'atkinson', label: 'Atkinson' },
    { id: 'opendyslexic', label: 'Dyslexic' },
    { id: 'biz_udpgothic', label: 'BIZ UD (日本語UD)' },
  ];

  const aiLangOptions: Array<{ id: AiOutputLanguage; label: string }> = [
    { id: 'auto', label: copy.sensory.aiLanguages.auto },
    { id: 'ja', label: copy.sensory.aiLanguages.ja },
    { id: 'en', label: copy.sensory.aiLanguages.en },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={copy.sensory.heading}
        className="inline-flex items-center gap-1.5 rounded-lg border pears-border px-2.5 py-1.5 text-xs font-medium pears-text-body hover:opacity-80 transition-opacity"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{copy.nav.sensory}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 rounded-xl pears-card p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold pears-text">{copy.sensory.heading}</p>
              <p className="text-[11px] pears-text-muted">{copy.sensory.subheading}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 pears-text-muted hover:opacity-75"
              aria-label="Close sensory settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 text-xs">
            {/* WCAG 2.2 Accessible Text Size Scaling (A- / % / A+) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="font-medium pears-text-muted">
                  {isJa ? '文字サイズ（アプリ全体に適用）' : 'Text Size (App-Wide)'}
                </p>
                <span className="font-mono text-[11px] font-semibold pears-text">{scalePct}%</span>
              </div>
              <div
                role="group"
                aria-label={isJa ? '文字サイズ調整' : 'Text size controls'}
                className="grid grid-cols-5 gap-1"
              >
                <button
                  type="button"
                  onClick={() => stepFontScale(-1)}
                  disabled={currentScaleIdx <= 0}
                  aria-label={isJa ? '文字を小さくする' : 'Decrease text size'}
                  className="min-h-[36px] rounded-lg border pears-border pears-surface text-xs font-bold pears-text hover:border-gray-900 disabled:opacity-35"
                >
                  A−
                </button>
                {(['md', 'lg', 'xl'] as FontScale[]).map((sc) => {
                  const active = prefs.fontScale === sc;
                  const lbl = sc === 'md' ? '100%' : sc === 'lg' ? '113%' : '125%';
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => updatePrefs({ fontScale: sc })}
                      className={`min-h-[36px] rounded-lg border text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'pears-border pears-text-body hover:opacity-80'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => stepFontScale(1)}
                  disabled={currentScaleIdx >= FONT_SCALES.length - 1}
                  aria-label={isJa ? '文字を大きくする' : 'Increase text size'}
                  className="min-h-[36px] rounded-lg border pears-border pears-surface text-sm font-bold pears-text hover:border-gray-900 disabled:opacity-35"
                >
                  A+
                </button>
              </div>
            </div>

            {/* Theme */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">{copy.sensory.colorTheme}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {themes.map((t) => {
                  const Icon = t.icon;
                  const active = prefs.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updatePrefs({ theme: t.id })}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-all ${
                        active
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'pears-border pears-text-body hover:opacity-80'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typeface */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">{copy.sensory.typeface}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {fonts.map((f) => {
                  const active = prefs.fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updatePrefs({ fontFamily: f.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium ${
                        f.id === 'biz_udpgothic' ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'pears-border pears-text-body hover:opacity-80'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Output Language (supports Cross-Lingual Study: EN source -> JA output) */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">{copy.sensory.aiLanguage}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {aiLangOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePrefs({ aiOutputLanguage: opt.id })}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                      prefs.aiOutputLanguage === opt.id
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'pears-border pears-text-body'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spacing */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">{copy.sensory.spacing}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['normal', 'relaxed', 'wide'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() =>
                      updatePrefs({
                        letterSpacing: sp,
                        lineHeight: sp === 'wide' ? 2.0 : sp === 'relaxed' ? 1.85 : 1.65,
                      })
                    }
                    className={`rounded-lg border px-2 py-1 text-[11px] ${
                      prefs.letterSpacing === sp
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'pears-border pears-text-body'
                    }`}
                  >
                    {copy.sensory.spacings[sp]}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2 border-t pears-border pt-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">{copy.sensory.furiganaAssist}</span>
                <input
                  type="checkbox"
                  checked={prefs.furiganaAssist}
                  onChange={(e) => updatePrefs({ furiganaAssist: e.target.checked })}
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">{copy.sensory.readingRuler}</span>
                <input
                  type="checkbox"
                  checked={prefs.readingRuler}
                  onChange={(e) => updatePrefs({ readingRuler: e.target.checked })}
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">{copy.sensory.zeroMotion}</span>
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => updatePrefs({ reducedMotion: e.target.checked })}
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">{copy.sensory.briefDefault}</span>
                <input
                  type="checkbox"
                  checked={prefs.verbosity === 'brief'}
                  onChange={(e) =>
                    updatePrefs({ verbosity: e.target.checked ? 'brief' : 'balanced' })
                  }
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
            </div>

            <div className="flex justify-end border-t pears-border pt-2">
              <button
                type="button"
                onClick={resetPrefs}
                className="inline-flex items-center gap-1 text-[11px] pears-text-muted hover:opacity-80"
              >
                <RotateCcw className="h-3 w-3" /> {copy.sensory.resetDefaults}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
