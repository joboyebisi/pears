'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  GraduationCap,
  Lock,
  Globe,
  ShieldCheck,
  ArrowRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { AuthModal } from '@/components/AuthModal';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface CourseInvitePreview {
  courseId: string;
  code: string;
  title: string;
  term: string;
  institution: string;
  lecturerName: string;
  teachingLanguage: 'en' | 'ja';
  accessMode: 'open' | 'private';
  joinCode: string;
}

export default function CourseInviteJoinPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const inviteCode = decodeURIComponent(params?.code || '').trim().toUpperCase();
  const { user, loading: authLoading, getAuthHeaders } = useAuth();
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';

  const [preview, setPreview] = useState<CourseInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sharePassport, setSharePassport] = useState(true);
  const [joining, setJoining] = useState(false);
  const [joinStatus, setJoinStatus] = useState<'idle' | 'admitted' | 'pending'>('idle');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    if (!inviteCode) return;
    setLoading(true);
    fetch(`/api/courses/join?code=${encodeURIComponent(inviteCode)}`)
      .then(async (res) => {
        const data = (await res.json()) as CourseInvitePreview & { error?: string };
        if (!res.ok) throw new Error(data.error || 'Course invite not found.');
        setPreview(data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load course invite.');
      })
      .finally(() => setLoading(false));
  }, [inviteCode]);

  const handleJoinNow = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setJoining(true);
    setError('');
    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        setAuthModalOpen(true);
        return;
      }
      const res = await fetch('/api/courses/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ joinCode: inviteCode, sharePassport }),
      });
      const data = (await res.json()) as {
        courseId?: string;
        status?: 'admitted' | 'pending';
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Could not join course.');
      if (data.status === 'pending') {
        setJoinStatus('pending');
      } else if (data.courseId) {
        setJoinStatus('admitted');
        router.push(`/app/courses/${encodeURIComponent(data.courseId)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen pears-bg pears-text">
      <Navbar />

      <main className="mx-auto flex max-w-xl flex-col items-center px-4 pb-20 pt-28 sm:px-6">
        {loading ? (
          <p className="text-sm pears-text-muted">
            {isJa ? 'コース招待リンクを確認中…' : 'Checking course invite…'}
          </p>
        ) : error && !preview ? (
          <div className="w-full rounded-3xl border pears-border pears-card p-8 text-center space-y-3">
            <p className="text-base font-semibold pears-text">
              {isJa ? '招待リンクが見つかりません' : 'Invite Link Unavailable'}
            </p>
            <p className="text-xs pears-text-muted">{error}</p>
            <Link
              href="/app/courses"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white"
            >
              {isJa ? 'コース一覧へ' : 'Go to Courses'}
            </Link>
          </div>
        ) : preview ? (
          <div className="w-full rounded-3xl border pears-border pears-card p-7 sm:p-9 shadow-sm space-y-6">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-gray-900 text-white">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-gray-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {preview.code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      preview.accessMode === 'private'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {preview.accessMode === 'private' ? (
                      <>
                        <Lock className="h-3 w-3" />
                        {isJa ? '非公開・承認制' : 'Private · Lecturer Approval'}
                      </>
                    ) : (
                      <>
                        <Globe className="h-3 w-3" />
                        {isJa ? 'オープン参加' : 'Open Enrollment'}
                      </>
                    )}
                  </span>
                </div>

                <h1 className="mt-2 text-2xl font-semibold tracking-tight pears-text">
                  {preview.title}
                </h1>
                <p className="mt-1 text-xs pears-text-muted">
                  {preview.institution || preview.term} · {preview.lecturerName} ·{' '}
                  <span className="font-mono">{preview.joinCode}</span>
                </p>
              </div>
            </div>

            {joinStatus === 'pending' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-2 text-amber-950">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <Clock className="h-4 w-4" />
                  {isJa
                    ? '参加リクエストを送信しました（教員の承認待ち）'
                    : 'Join Request Sent — Waiting for Lecturer Approval'}
                </p>
                <p className="text-xs leading-relaxed">
                  {isJa
                    ? 'このコースは承認制（非公開）です。担当教員が承認すると「コース」画面からすぐに入室できます。'
                    : 'This course uses Private RBAC approval. As soon as your lecturer admits your request, this course will unlock under Courses.'}
                </p>
                <Link
                  href="/app/courses"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white"
                >
                  {isJa ? 'マイコースへ戻る' : 'Back to My Courses'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : joinStatus === 'admitted' ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-medium text-emerald-900 inline-flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                {isJa ? '参加完了！コースを開いています…' : 'Enrolled! Opening course…'}
              </div>
            ) : (
              <>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border pears-border pears-surface p-4 text-xs pears-text-body">
                  <input
                    type="checkbox"
                    checked={sharePassport}
                    onChange={(e) => setSharePassport(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-gray-900"
                  />
                  <span>
                    <strong className="inline-flex items-center gap-1 pears-text">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      {isJa
                        ? '診断名を含まない学習サポートパスポートを匿名統計で共有する（推奨）'
                        : 'Share my zero-diagnosis Learning Passport into anonymous cohort insights (recommended)'}
                    </strong>
                    <span className="mt-0.5 block text-[11px] pears-text-muted">
                      {isJa
                        ? '個人が特定されたり診断名が開示されることは一切ありません。'
                        : 'No diagnosis or personal identity is ever exposed in cohort statistics.'}
                    </span>
                  </span>
                </label>

                {error && <p className="text-xs text-rose-600">{error}</p>}

                <button
                  type="button"
                  disabled={joining || authLoading}
                  onClick={() => void handleJoinNow()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gray-900 px-5 py-3 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                >
                  {joining
                    ? isJa
                      ? '処理中…'
                      : 'Processing…'
                    : !user
                      ? isJa
                        ? 'ログインしてコースに参加'
                        : 'Sign in to Join Course'
                      : preview.accessMode === 'private'
                        ? isJa
                          ? '参加リクエストを送信（承認制）'
                          : 'Request to Join Course'
                        : isJa
                          ? 'このコースに参加する'
                          : 'Join Course Now'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        ) : null}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        reason={
          isJa
            ? 'ログインすると、招待リンクからコースに参加できます。'
            : 'Sign in to join this course via the lecturer invite link.'
        }
        onSuccess={() => {
          void handleJoinNow();
        }}
      />
    </div>
  );
}
