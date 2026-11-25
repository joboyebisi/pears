'use client';

import { useAccessibility } from '@/lib/accessibility/theme-context';

export function LanguageToggle() {
  const { locale, setLocale } = useAccessibility();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className="inline-flex items-center rounded-lg border pears-border pears-surface p-0.5 text-[11px] font-medium"
    >
      <button
        type="button"
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
        className={`rounded-md px-2 py-1 transition-colors ${
          locale === 'en'
            ? 'bg-gray-900 text-white'
            : 'pears-text-muted hover:opacity-100'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale('ja')}
        aria-pressed={locale === 'ja'}
        className={`rounded-md px-2 py-1 transition-colors ${
          locale === 'ja'
            ? 'bg-gray-900 text-white'
            : 'pears-text-muted hover:opacity-100'
        }`}
      >
        日本語
      </button>
    </div>
  );
}
