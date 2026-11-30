'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  DEFAULT_ACCESSIBILITY_PREFS,
  AccessibilityPreferencesSchema,
  FONT_SCALES,
  type AccessibilityPreferences,
  type AppLocale,
  type FontScale,
} from '@pears/shared';
import { PEARS_COPY, type PearsCopy } from '@/lib/i18n/translations';

const STORAGE_KEY = 'pears_accessibility_prefs_v1';

interface AccessibilityContextValue {
  prefs: AccessibilityPreferences;
  locale: AppLocale;
  effectiveAiLanguage: 'en' | 'ja';
  copy: PearsCopy;
  setLocale: (nextLocale: AppLocale) => void;
  updatePrefs: (patch: Partial<AccessibilityPreferences>) => void;
  stepFontScale: (delta: -1 | 1) => void;
  resetPrefs: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue>({
  prefs: DEFAULT_ACCESSIBILITY_PREFS,
  locale: 'en',
  effectiveAiLanguage: 'en',
  copy: PEARS_COPY.en,
  setLocale: () => {},
  updatePrefs: () => {},
  stepFontScale: () => {},
  resetPrefs: () => {},
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(DEFAULT_ACCESSIBILITY_PREFS);
  const [mouseY, setMouseY] = useState<number>(-200);

  useEffect(() => {
    try {
      const urlLang = new URLSearchParams(window.location.search).get('lang');
      const saved = localStorage.getItem(STORAGE_KEY);
      let nextPrefs = DEFAULT_ACCESSIBILITY_PREFS;

      if (saved) {
        const parsed = AccessibilityPreferencesSchema.safeParse(JSON.parse(saved));
        if (parsed.success) nextPrefs = parsed.data;
      } else {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const browserIsJa = (navigator.language || '').toLowerCase().startsWith('ja');
        nextPrefs = {
          ...nextPrefs,
          reducedMotion: prefersReduced,
          locale: browserIsJa ? 'ja' : 'en',
          fontFamily: browserIsJa ? 'biz_udpgothic' : 'inter',
        };
      }

      // Direct shareable link override: e.g. /?lang=ja for University of the Ryukyus collaborators
      if (urlLang === 'ja' || urlLang === 'en') {
        nextPrefs = {
          ...nextPrefs,
          locale: urlLang,
          fontFamily:
            urlLang === 'ja' && nextPrefs.fontFamily === 'inter'
              ? 'biz_udpgothic'
              : urlLang === 'en' && nextPrefs.fontFamily === 'biz_udpgothic'
                ? 'inter'
                : nextPrefs.fontFamily,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPrefs));
      }

      setPrefs(nextPrefs);
    } catch {
      // Keep defaults
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.locale;
    root.dataset.pearsLocale = prefs.locale;
    root.dataset.pearsTheme = prefs.theme;
    root.dataset.pearsFont = prefs.fontFamily;
    root.dataset.pearsFontScale = prefs.fontScale;
    root.dataset.pearsSpacing = prefs.letterSpacing;
    root.dataset.pearsReducedMotion = String(prefs.reducedMotion);
    root.dataset.pearsChunked = String(prefs.chunkedParagraphs);
    root.style.setProperty('--pears-line-height', String(prefs.lineHeight));
  }, [prefs]);

  useEffect(() => {
    if (!prefs.readingRuler) return;
    const onMove = (e: MouseEvent) => setMouseY(e.clientY);
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [prefs.readingRuler]);

  const updatePrefs = useCallback((patch: Partial<AccessibilityPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setLocale = useCallback(
    (nextLocale: AppLocale) => {
      setPrefs((prev) => {
        const nextFont =
          nextLocale === 'ja' && prev.fontFamily === 'inter'
            ? 'biz_udpgothic'
            : nextLocale === 'en' && prev.fontFamily === 'biz_udpgothic'
              ? 'inter'
              : prev.fontFamily;
        const next: AccessibilityPreferences = {
          ...prev,
          locale: nextLocale,
          fontFamily: nextFont,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    []
  );

  const stepFontScale = useCallback((delta: -1 | 1) => {
    setPrefs((prev) => {
      const idx = FONT_SCALES.indexOf(prev.fontScale);
      const safeIdx = idx === -1 ? 1 : idx;
      const nextIdx = Math.max(0, Math.min(FONT_SCALES.length - 1, safeIdx + delta));
      const nextFontScale: FontScale = FONT_SCALES[nextIdx];
      const next = { ...prev, fontScale: nextFontScale };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_ACCESSIBILITY_PREFS);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const effectiveAiLanguage: 'en' | 'ja' =
    prefs.aiOutputLanguage === 'auto' ? prefs.locale : prefs.aiOutputLanguage;

  return (
    <AccessibilityContext.Provider
      value={{
        prefs,
        locale: prefs.locale,
        effectiveAiLanguage,
        copy: PEARS_COPY[prefs.locale],
        setLocale,
        updatePrefs,
        stepFontScale,
        resetPrefs,
      }}
    >
      {children}
      {prefs.readingRuler && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 right-0 z-[60] h-11 border-y border-amber-400/40 bg-amber-200/15 transition-transform duration-75"
          style={{ top: `${Math.max(0, mouseY - 22)}px` }}
        />
      )}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
