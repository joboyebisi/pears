'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookMarked, GraduationCap, IdCard, LogOut, User as UserIcon } from 'lucide-react';
import { PearsLogo } from '@/components/PearsLogo';
import { SensoryBar } from '@/components/SensoryBar';
import { FontScaleQuickControl } from '@/components/FontScaleQuickControl';
import { LanguageToggle } from '@/components/LanguageToggle';
import { AuthModal } from '@/components/AuthModal';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';

export function Navbar() {
  const pathname = usePathname();
  const { user, role, signOut, firebaseReady } = useAuth();
  const { copy } = useAccessibility();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <>
      <nav className="fixed top-0 z-50 w-full border-b pears-border glass-panel">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <PearsLogo size={24} className="pears-text" />
            <span className="text-sm font-semibold tracking-tight pears-text">pears</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/app/courses"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                pathname?.startsWith('/app/courses')
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'pears-border pears-text-body hover:opacity-80'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.nav.courses}</span>
            </Link>

            <Link
              href="/app/notes"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                pathname?.startsWith('/app/notes')
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'pears-border pears-text-body hover:opacity-80'
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{copy.nav.notes}</span>
            </Link>

            {user ? (
              <Link
                href="/app/passport"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  pathname?.startsWith('/app/passport')
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'pears-border pears-text-body hover:opacity-80'
                }`}
              >
                <IdCard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.nav.passport}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border pears-border px-2.5 py-1.5 text-xs font-medium pears-text-body hover:opacity-80"
              >
                <IdCard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.nav.passport}</span>
              </button>
            )}

            <div className="hidden sm:block">
              <FontScaleQuickControl compact />
            </div>

            <LanguageToggle />

            <SensoryBar />

            {user ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden items-center gap-1.5 rounded-lg border pears-border px-2.5 py-1.5 text-xs pears-text-body lg:inline-flex">
                  <UserIcon className="h-3 w-3" />
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || copy.nav.studentFallback}
                  {role === 'lecturer' && (
                    <span className="rounded bg-gray-900 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      Tutor
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title={copy.nav.signOut}
                  className="rounded-lg border pears-border p-1.5 pears-text-muted hover:opacity-80"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              firebaseReady && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-800"
                >
                  {copy.nav.signIn}
                </button>
              )
            )}
          </div>
        </div>
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
