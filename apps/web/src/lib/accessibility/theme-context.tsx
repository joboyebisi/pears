'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  DEFAULT_ACCESSIBILITY_PREFS,
  AccessibilityPreferencesSchema,
  type AccessibilityPreferences,
} from '@pears/shared';

const STORAGE_KEY = 'pears_accessibility_prefs_v1';

interface AccessibilityContextValue {
  prefs: AccessibilityPreferences;
  updatePrefs: (patch: Partial<AccessibilityPreferences>) => void;
  resetPrefs: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue>({
  prefs: DEFAULT_ACCESSIBILITY_PREFS,
  updatePrefs: () => {},
  resetPrefs: () => {},
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(DEFAULT_ACCESSIBILITY_PREFS);
  const [mouseY, setMouseY] = useState<number>(-200);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = AccessibilityPreferencesSchema.safeParse(JSON.parse(saved));
        if (parsed.success) setPrefs(parsed.data);
      } else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setPrefs((p) => ({ ...p, reducedMotion: true }));
      }
    } catch {
      // Keep defaults
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.pearsTheme = prefs.theme;
    root.dataset.pearsFont = prefs.fontFamily;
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

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_ACCESSIBILITY_PREFS);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <AccessibilityContext.Provider value={{ prefs, updatePrefs, resetPrefs }}>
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
