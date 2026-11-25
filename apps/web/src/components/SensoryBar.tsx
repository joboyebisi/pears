'use client';

import { useState } from 'react';
import { SlidersHorizontal, Sun, BookOpen, Moon, RotateCcw, X } from 'lucide-react';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import type { AccessibilityFont, AccessibilityTheme } from '@pears/shared';

export function SensoryBar() {
  const { prefs, updatePrefs, resetPrefs } = useAccessibility();
  const [open, setOpen] = useState(false);

  const themes: Array<{ id: AccessibilityTheme; label: string; icon: typeof Sun }> = [
    { id: 'crisp_light', label: 'Crisp Light', icon: Sun },
    { id: 'warm_paper', label: 'Warm Paper', icon: BookOpen },
    { id: 'calm_dark', label: 'Calm Dark', icon: Moon },
  ];

  const fonts: Array<{ id: AccessibilityFont; label: string }> = [
    { id: 'inter', label: 'Inter' },
    { id: 'lexend', label: 'Lexend' },
    { id: 'atkinson', label: 'Atkinson' },
    { id: 'opendyslexic', label: 'Dyslexic' },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Open Sensory and Accessibility Settings"
        className="inline-flex items-center gap-1.5 rounded-lg border pears-border px-2.5 py-1.5 text-xs font-medium pears-text-body hover:opacity-80 transition-opacity"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Sensory</span>
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 rounded-xl pears-card p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold pears-text">Sensory & Reading Comfort</p>
              <p className="text-[11px] pears-text-muted">Tailor visuals to reduce mental load</p>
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
            {/* Theme */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">Color Theme</p>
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
              <p className="mb-1.5 font-medium pears-text-muted">Readable Typeface</p>
              <div className="grid grid-cols-2 gap-1.5">
                {fonts.map((f) => {
                  const active = prefs.fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updatePrefs({ fontFamily: f.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium ${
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

            {/* Spacing */}
            <div>
              <p className="mb-1.5 font-medium pears-text-muted">Spacing & Verbosity</p>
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
                    className={`rounded-lg border px-2 py-1 text-[11px] capitalize ${
                      prefs.letterSpacing === sp
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'pears-border pears-text-body'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2 border-t pears-border pt-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">Focus Reading Ruler</span>
                <input
                  type="checkbox"
                  checked={prefs.readingRuler}
                  onChange={(e) => updatePrefs({ readingRuler: e.target.checked })}
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">Zero Motion (Calm Mode)</span>
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => updatePrefs({ reducedMotion: e.target.checked })}
                  className="h-4 w-4 accent-gray-900"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span className="pears-text-body">Brief Summaries Default</span>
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
                <RotateCcw className="h-3 w-3" /> Reset defaults
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
