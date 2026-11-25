'use client';

import { useState } from 'react';
import { X, Mail, Lock, ArrowRight } from 'lucide-react';
import { PearsLogo } from '@/components/PearsLogo';
import {
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  sendResetEmail,
} from '@/lib/firebase/client';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  reason?: string;
  onSuccess?: () => void;
}

export function AuthModal({ open, onClose, reason, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (!open) return null;

  const finishSuccess = () => {
    onSuccess?.();
    onClose();
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInWithGoogle();
      finishSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
        setError(
          'Google sign-in is awaiting one-click activation in Firebase Console (Authentication → Sign-in method → Google). Email sign-in works right now.'
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing.');
      } else {
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendResetEmail(email.trim());
        setNotice('Password reset link sent — check your inbox.');
      } catch (err) {
        setError((err instanceof Error ? err.message : 'Could not send reset email.').replace('Firebase: ', ''));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
      finishSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Pears"
    >
      <div className="relative w-full max-w-sm rounded-2xl border pears-border pears-card p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute right-4 top-4 rounded-lg p-1 pears-text-muted hover:opacity-75"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex flex-col items-center text-center">
          <PearsLogo size={32} className="mb-3 pears-text" />
          <h2 className="text-lg font-semibold tracking-tight pears-text">
            {mode === 'signin'
              ? 'Sign in to Pears'
              : mode === 'signup'
                ? 'Create your Pears account'
                : 'Reset password'}
          </h2>
          <p className="mt-1 text-xs pears-text-muted">
            {reason || 'Sign in to save your work, notes, and study sessions across devices.'}
          </p>
        </div>

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogle()}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border pears-border pears-bg px-4 py-2.5 text-xs font-medium pears-text transition-colors hover:opacity-85 disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-[11px] pears-text-muted">
              <div className="h-px flex-1 bg-gray-200" />
              <span>or email</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>
          </>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 pears-text-muted" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="University or personal email"
              className="w-full rounded-xl border pears-border pears-bg py-2.5 pl-9 pr-3 text-xs pears-text focus:border-gray-900 focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 pears-text-muted" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (6+ characters)"
                className="w-full rounded-xl border pears-border pears-bg py-2.5 pl-9 pr-3 text-xs pears-text focus:border-gray-900 focus:outline-none"
              />
            </div>
          )}

          {error && <p className="text-xs leading-snug text-rose-600">{error}</p>}
          {notice && <p className="text-xs leading-snug text-emerald-700">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gray-900 py-2.5 text-xs font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
          >
            {busy
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in with Email'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Link'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="mt-4 flex flex-col items-center gap-1.5 text-xs pears-text-muted">
          {mode === 'signin' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                  setNotice('');
                }}
                className="text-[11px] hover:underline"
              >
                Forgot password?
              </button>
              <div>
                New to Pears?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                    setNotice('');
                  }}
                  className="font-medium pears-text underline underline-offset-2"
                >
                  Create account
                </button>
              </div>
            </>
          )}
          {mode !== 'signin' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
                setNotice('');
              }}
              className="font-medium pears-text underline underline-offset-2"
            >
              Back to Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
