'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookMarked, GraduationCap, IdCard, LogOut, User as UserIcon } from 'lucide-react';
import { PearsLogo } from '@/components/PearsLogo';
import { SensoryBar } from '@/components/SensoryBar';
import { LanguageToggle } from '@/components/LanguageToggle';
import { AuthModal } from '@/components/AuthModal';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';

export function Navbar() {
  const pathname = usePathname();
  const { user, role, signOut, firebaseReady } = useAuth();
  const { copy } = useAccessibility();
  const [authOpen, setAuthOpen] = useState(false);

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'bg-gray-900 text-white shadow-2xs'
        : 'pears-text-body hover:pears-surface hover:pears-text'
    }`;

  return (
    <>
      <nav className="fixed top-0 z-50 w-full border-b pears-border glass-panel">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          {/* Left: Brand */}
          <Link href="/" className="flex flex-shrink-0 items-center gap-2.5">
            <PearsLogo size={24} className="pears-text" />
            <span className="text-sm font-semibold tracking-tight pears-text">pears</span>
          </Link>

          {/* Center: Clean, Spacious Primary Navigation */}
          <div className="flex items-center gap-1 sm:gap-2">
            <Link href="/app/courses" className={navLinkClass(Boolean(pathname?.startsWith('/app/courses')))}>
              <GraduationCap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.nav.courses}</span>
            </Link>

            <Link href="/app/notes" className={navLinkClass(Boolean(pathname?.startsWith('/app/notes')))}>
              <BookMarked className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.nav.notes}</span>
            </Link>

            {user ? (
              <Link href="/app/passport" className={navLinkClass(Boolean(pathname?.startsWith('/app/passport')))}>
                <IdCard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.nav.passport}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className={navLinkClass(false)}
              >
                <IdCard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.nav.passport}</span>
              </button>
            )}
          </div>

          {/* Right: Quiet Controls & Account */}
          <div className="flex flex-shrink-0 items-center gap-2.5 sm:gap-3">
            <LanguageToggle />
            <SensoryBar />

            {user ? (
              <div className="flex items-center gap-2 border-l pears-border pl-2.5 sm:pl-3">
                <span className="hidden items-center gap-1.5 text-xs font-medium pears-text-body lg:inline-flex">
                  <UserIcon className="h-3.5 w-3.5 pears-text-muted" />
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || copy.nav.studentFallback}
                  {role === 'lecturer' && (
                    <span className="rounded-md bg-gray-900 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      Tutor
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title={copy.nav.signOut}
                  className="rounded-lg p-1.5 pears-text-muted transition-colors hover:pears-surface hover:pears-text"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              firebaseReady && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="rounded-full bg-gray-900 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-800"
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
