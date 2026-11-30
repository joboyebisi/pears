'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Users,
  Plus,
  ArrowRight,
  KeyRound,
  ShieldCheck,
  IdCard,
  Copy,
  Check,
  Video,
  Link2,
  Lock,
  Globe,
  Clock,
} from 'lucide-react';
import type {
  Course,
  CourseAccessMode,
  LmsPlatform,
  MeetingPlatform,
  UserRole,
} from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { AuthModal } from '@/components/AuthModal';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';

export default function CoursesHubPage() {
  const { user, role, loading: authLoading, setUserRole, getAuthHeaders } = useAuth();
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';

  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Student Join Course State
  const [joinCode, setJoinCode] = useState('');
  const [sharePassport, setSharePassport] = useState(true);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');

  // Lecturer Create Course State
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [institution, setInstitution] = useState('');
  const [teachingLanguage, setTeachingLanguage] = useState<'en' | 'ja'>(isJa ? 'ja' : 'en');
  const [accessMode, setAccessMode] = useState<CourseAccessMode>('open');
  const [meetingPlatform, setMeetingPlatform] = useState<MeetingPlatform>('zoom');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [lmsPlatform, setLmsPlatform] = useState<LmsPlatform>('canvas');
  const [lmsUrl, setLmsUrl] = useState('');
  const [scheduleNote, setScheduleNote] = useState('');
  const [showLinksForm, setShowLinksForm] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    const headers = await getAuthHeaders();
    if (!headers) return;
    setLoadingCourses(true);
    try {
      const res = await fetch('/api/courses', { headers });
      if (res.ok) {
        const data = (await res.json()) as { courses?: Course[] };
        setCourses(data.courses || []);
      }
    } finally {
      setLoadingCourses(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (user) void loadCourses();
    else setCourses([]);
  }, [user, loadCourses]);

  const handleRoleSwitch = async (next: UserRole) => {
    await setUserRole(next);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) return;
    setCreateBusy(true);
    setCreateError('');
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error('Sign in required.');
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: code.trim(),
          title: title.trim(),
          institution: institution.trim(),
          teachingLanguage,
          accessMode,
          meetingPlatform: meetingUrl.trim() ? meetingPlatform : undefined,
          meetingUrl: meetingUrl.trim() || undefined,
          lmsPlatform: lmsUrl.trim() ? lmsPlatform : undefined,
          lmsUrl: lmsUrl.trim() || undefined,
          scheduleNote: scheduleNote.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not create course.');
      setCode('');
      setTitle('');
      setInstitution('');
      setMeetingUrl('');
      setLmsUrl('');
      setScheduleNote('');
      setShowLinksForm(false);
      await loadCourses();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create course.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleJoinCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoinBusy(true);
    setJoinMessage('');
    try {
      const headers = await getAuthHeaders();
      if (!headers) throw new Error('Sign in required.');
      const res = await fetch('/api/courses/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ joinCode: joinCode.trim(), sharePassport }),
      });
      const data = (await res.json()) as {
        error?: string;
        title?: string;
        status?: 'admitted' | 'pending';
      };
      if (!res.ok) throw new Error(data.error || 'Could not join course.');
      setJoinCode('');
      setJoinMessage(
        data.status === 'pending'
          ? isJa
            ? `「${data.title}」へ参加リクエストを送信しました（教員の承認待ち）。`
            : `Join request sent to "${data.title}" — waiting for lecturer approval.`
          : isJa
            ? `「${data.title}」に参加しました。`
            : `Joined "${data.title}" successfully.`
      );
      await loadCourses();
    } catch (err) {
      setJoinMessage(err instanceof Error ? err.message : 'Unable to join.');
    } finally {
      setJoinBusy(false);
    }
  };

  const copyCode = async (jc: string) => {
    await navigator.clipboard.writeText(jc);
    setCopiedCode(jc);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const copyInviteLink = async (jc: string) => {
    const link = `${window.location.origin}/join/${encodeURIComponent(jc)}`;
    await navigator.clipboard.writeText(link);
    setCopiedLink(jc);
    setTimeout(() => setCopiedLink(null), 1800);
  };

  return (
    <div className="min-h-screen pears-bg pears-text">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-24 sm:px-6">
        {!authLoading && !user ? (
          <div className="mx-auto max-w-xl rounded-3xl border pears-border pears-card p-10 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-900 text-white">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight pears-text">
              {isJa
                ? 'ログインしてコース・匿名質問・課題提出を利用'
                : 'Sign in to access Pears Courses & Classroom Q&A'}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed pears-text-muted">
              {isJa
                ? '学生は講義前後の匿名質問・多言語翻訳・資料の形式変換・課題提出ができ、教員はクラスの学習パスポート傾向から資料をAIで最適化できます。'
                : 'Students join courses to share zero-diagnosis Learning Passports, adapt lecturer slides, ask anonymous multilingual questions, and submit assignments. Lecturers get cohort passport insights and AI material adaptation.'}
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-gray-800"
            >
              {isJa ? 'ログイン / アカウント作成' : 'Sign in or Create Account'}{' '}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
          </div>
        ) : (
          <>
            {/* Header + Clean RBAC Role Switcher */}
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
                  <GraduationCap className="h-3.5 w-3.5" />
                  {isJa ? 'インクルーシブSTEMコースハブ（RBAC対応）' : 'Inclusive STEM Course Hub · RBAC'}
                </p>
                <h1 className="text-3xl font-semibold tracking-tight pears-text">
                  {isJa ? 'コース＆講義サポート' : 'Courses & Classroom Hub'}
                </h1>
              </div>

              <div className="flex flex-col items-start gap-1 sm:items-end">
                <span className="text-[10px] font-semibold uppercase tracking-wider pears-text-muted">
                  {isJa ? 'アカウント権限' : 'Active Role'}
                </span>
                <div className="inline-flex rounded-xl border pears-border pears-surface p-1">
                  <button
                    type="button"
                    onClick={() => void handleRoleSwitch('student')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      role === 'student' ? 'bg-gray-900 text-white' : 'pears-text-muted'
                    }`}
                  >
                    {isJa ? '学生モード' : 'Student'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRoleSwitch('lecturer')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      role === 'lecturer' ? 'bg-gray-900 text-white' : 'pears-text-muted'
                    }`}
                  >
                    {isJa ? '教員・チューター' : 'Lecturer / Tutor'}
                  </button>
                </div>
              </div>
            </div>

            {/* Role-Specific Action Panel */}
            {role === 'lecturer' ? (
              <form
                onSubmit={handleCreateCourse}
                className="mb-8 rounded-2xl border pears-border pears-card p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold pears-text">
                      {isJa ? '新しいコースを作成（教員専用）' : 'Create a New Course (Lecturer / Tutor)'}
                    </h2>
                    <p className="mt-0.5 text-xs pears-text-muted">
                      {isJa
                        ? '参加コードを発行し、学生の匿名学習パスポート傾向・資料AI最適化・匿名質問ボックスをまとめて管理できます。'
                        : 'Generates a 6-character join code so students can share zero-diagnosis Learning Passports, adapt your slides, ask anonymous questions, and submit assignments.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder={isJa ? '科目コード (COMP 204)' : 'Course Code (COMP 204)'}
                    className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={isJa ? '講義タイトル' : 'Course Title (e.g. Linear Algebra)'}
                    className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none sm:col-span-2"
                  />
                  <select
                    value={teachingLanguage}
                    onChange={(e) => setTeachingLanguage(e.target.value as 'en' | 'ja')}
                    aria-label="Teaching language"
                    className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text"
                  >
                    <option value="en">Taught in English</option>
                    <option value="ja">日本語で開講 (Japanese)</option>
                  </select>
                </div>

                {/* Access Governance: Open vs Private (Lecturer Approval) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAccessMode('open')}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                      accessMode === 'open'
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                    }`}
                  >
                    <Globe className="h-4 w-4 flex-shrink-0" />
                    <span>
                      <strong className="block">
                        {isJa ? 'オープン参加（リンク・コードで即参加）' : 'Open Access (Instant Join via Link/Code)'}
                      </strong>
                      <span className={`text-[11px] ${accessMode === 'open' ? 'text-gray-200' : 'pears-text-muted'}`}>
                        {isJa ? '招待リンクを受け取った学生がすぐに入室できます' : 'Students join immediately using the memorable invite link'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessMode('private')}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                      accessMode === 'private'
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                    }`}
                  >
                    <Lock className="h-4 w-4 flex-shrink-0" />
                    <span>
                      <strong className="block">
                        {isJa ? '非公開・承認制（教員が承認/却下）' : 'Private RBAC (Lecturer Admits / Rejects)'}
                      </strong>
                      <span className={`text-[11px] ${accessMode === 'private' ? 'text-gray-200' : 'pears-text-muted'}`}>
                        {isJa ? '学生の参加リクエストを確認して承認・却下できます' : 'Students request access via link; you admit or reject each'}
                      </span>
                    </span>
                  </button>
                </div>

                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder={
                      isJa
                        ? '大学・学部名（例：琉球大学 / プリマス大学）'
                        : 'Institution (e.g. University of Plymouth / Ryukyus)'
                    }
                    className="flex-1 rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLinksForm((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {isJa ? 'Zoom / LMSリンクを追加' : 'Add Live Class & LMS Links'}
                  </button>
                  <button
                    type="submit"
                    disabled={createBusy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {createBusy
                      ? isJa
                        ? '作成中…'
                        : 'Creating…'
                      : isJa
                        ? 'コースを作成'
                        : 'Create Course'}
                  </button>
                </div>

                {showLinksForm && (
                  <div className="grid grid-cols-1 gap-3 rounded-xl border pears-border pears-surface p-3.5 sm:grid-cols-3">
                    <select
                      value={meetingPlatform}
                      onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatform)}
                      aria-label="Video platform"
                      className="rounded-lg border pears-border pears-bg px-2.5 py-1.5 text-xs pears-text"
                    >
                      <option value="zoom">Zoom</option>
                      <option value="teams">Microsoft Teams</option>
                      <option value="meet">Google Meet</option>
                      <option value="other">Other Video Link</option>
                    </select>
                    <input
                      type="url"
                      value={meetingUrl}
                      onChange={(e) => setMeetingUrl(e.target.value)}
                      placeholder="https://zoom.us/j/... or Teams/Meet URL"
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-2"
                    />
                    <select
                      value={lmsPlatform}
                      onChange={(e) => setLmsPlatform(e.target.value as LmsPlatform)}
                      aria-label="LMS platform"
                      className="rounded-lg border pears-border pears-bg px-2.5 py-1.5 text-xs pears-text"
                    >
                      <option value="canvas">Canvas LMS</option>
                      <option value="moodle">Moodle</option>
                      <option value="google_classroom">Google Classroom</option>
                      <option value="blackboard">Blackboard / DLE</option>
                      <option value="other">Other LMS</option>
                    </select>
                    <input
                      type="url"
                      value={lmsUrl}
                      onChange={(e) => setLmsUrl(e.target.value)}
                      placeholder={isJa ? 'LMSコースURL（任意）' : 'LMS module URL (Canvas / Moodle, optional)'}
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={scheduleNote}
                      onChange={(e) => setScheduleNote(e.target.value)}
                      placeholder={
                        isJa
                          ? '開講時間・教室メモ（例：毎週火・木 10:30 / B204・オンライン）'
                          : 'Class schedule note (e.g. Tue & Thu 10:00 · Room B204 / Zoom)'
                      }
                      className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text sm:col-span-3"
                    />
                  </div>
                )}
                {createError && <p className="text-xs text-rose-600">{createError}</p>}
              </form>
            ) : (
              <form
                onSubmit={handleJoinCourse}
                className="mb-8 rounded-2xl border pears-border pears-card p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold pears-text">
                      {isJa ? '参加コードでコースに参加' : 'Join a Course with Join Code'}
                    </h2>
                    <p className="mt-0.5 text-xs pears-text-muted">
                      {isJa
                        ? '講義スライドの形式変換、講義前後の匿名・多言語質問、課題提出がすべて1つの静かな画面で使えます。'
                        : 'Adapt lecturer slides to your format, ask low-anxiety anonymous or translated questions, and submit assignments.'}
                    </p>
                  </div>
                  <Link
                    href="/app/passport"
                    className="inline-flex items-center gap-1 text-xs font-medium pears-text underline decoration-gray-300 underline-offset-4"
                  >
                    <IdCard className="h-3.5 w-3.5" />
                    {isJa ? 'マイパスポートを見る' : 'View My Passport'}
                  </Link>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 pears-text-muted" />
                    <input
                      type="text"
                      required
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder={
                        isJa
                          ? '参加コード（例：COMP204-K7M9）または招待URL末尾'
                          : 'Memorable invite code (e.g. COMP204-K7M9)'
                      }
                      className="w-full rounded-xl border pears-border pears-bg py-2 pl-9 pr-3 font-mono text-xs uppercase pears-text focus:border-gray-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={joinBusy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
                  >
                    {joinBusy
                      ? isJa
                        ? '参加中…'
                        : 'Joining…'
                      : isJa
                        ? 'コースに参加'
                        : 'Join Course'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs pears-text-body">
                  <input
                    type="checkbox"
                    checked={sharePassport}
                    onChange={(e) => setSharePassport(e.target.checked)}
                    className="h-4 w-4 accent-gray-900"
                  />
                  <span>
                    {isJa
                      ? '診断名を含まない学習サポートパスポートを匿名統計として担当教員と共有する（推奨）'
                      : 'Share my zero-diagnosis Learning Passport into anonymous cohort insights for this lecturer (recommended)'}
                  </span>
                </label>

                {joinMessage && <p className="text-xs font-medium text-emerald-700">{joinMessage}</p>}
              </form>
            )}

            {/* Courses Grid */}
            {loadingCourses ? (
              <p className="text-xs pears-text-muted">
                {isJa ? 'コースを読み込み中…' : 'Loading courses…'}
              </p>
            ) : courses.length === 0 ? (
              <div className="rounded-2xl border border-dashed pears-border p-12 text-center">
                <p className="text-sm font-medium pears-text">
                  {role === 'lecturer'
                    ? isJa
                      ? 'まだ作成したコースがありません'
                      : 'No courses created yet'
                    : isJa
                      ? 'まだ参加中のコースがありません'
                      : 'No courses joined yet'}
                </p>
                <p className="mt-1 text-xs pears-text-muted">
                  {role === 'lecturer'
                    ? isJa
                      ? '上のフォームから最初のSTEMコースを作成して参加コードを発行しましょう。'
                      : 'Create your first STEM course above to receive a join code and unlock Cohort Passport Insights.'
                    : isJa
                      ? '教員から共有された6桁の参加コードを入力するか、教員モードに切り替えてコース作成を試せます。'
                      : 'Enter a 6-character code from your lecturer above, or switch to Lecturer / Tutor mode to test creating a course.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {courses.map((course) => (
                  <div
                    key={course.id}
                    className="flex flex-col justify-between rounded-2xl border pears-border pears-card p-5 transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-md bg-gray-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {course.code}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              course.accessMode === 'private'
                                ? 'bg-amber-50 text-amber-800'
                                : 'border pears-border pears-surface pears-text-muted'
                            }`}
                          >
                            {course.accessMode === 'private' ? (
                              <>
                                <Lock className="h-2.5 w-2.5" />
                                {isJa ? '承認制' : 'Private'}
                              </>
                            ) : (
                              <>
                                <Globe className="h-2.5 w-2.5" />
                                {isJa ? 'オープン' : 'Open'}
                              </>
                            )}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              course.myRole === 'lecturer'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {course.myRole === 'lecturer'
                              ? isJa
                                ? '担当教員'
                                : 'Lecturer'
                              : isJa
                                ? '履修学生'
                                : 'Student'}
                          </span>
                        </div>
                      </div>

                      <h3 className="mt-3 text-base font-semibold pears-text">{course.title}</h3>
                      <p className="mt-0.5 text-xs pears-text-muted">
                        {course.institution || course.term} · {course.lecturerName}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] pears-text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {course.studentCount} {isJa ? '名' : 'students'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {course.sharedPassportCount}{' '}
                          {isJa ? 'パスポート共有' : 'passports shared'}
                        </span>
                        {course.meetingUrl && (
                          <span className="inline-flex items-center gap-1 font-medium pears-text">
                            <Video className="h-3.5 w-3.5" />
                            {course.meetingPlatform === 'teams'
                              ? 'Teams'
                              : course.meetingPlatform === 'meet'
                                ? 'Meet'
                                : 'Zoom'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pears-border pt-3.5">
                      {course.myRole === 'lecturer' ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyCode(course.joinCode)}
                            className="inline-flex items-center gap-1.5 rounded-lg border pears-border pears-surface px-2.5 py-1 font-mono text-[11px] font-semibold pears-text hover:border-gray-900"
                          >
                            {copiedCode === course.joinCode ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                {isJa ? 'コピー済' : 'Copied'}
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                {course.joinCode}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyInviteLink(course.joinCode)}
                            className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1 text-[11px] font-medium pears-text hover:border-gray-900"
                          >
                            {copiedLink === course.joinCode ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                {isJa ? 'リンクコピー済' : 'Link Copied'}
                              </>
                            ) : (
                              <>
                                <Link2 className="h-3 w-3" />
                                {isJa ? '招待リンク' : 'Copy Link'}
                              </>
                            )}
                          </button>
                        </div>
                      ) : course.myEnrollmentStatus === 'pending' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                          <Clock className="h-3 w-3" />
                          {isJa ? '教員の承認待ち' : 'Pending Approval'}
                        </span>
                      ) : (
                        <span className="text-[11px] pears-text-muted">
                          {course.myPassportShared
                            ? isJa
                              ? 'パスポート共有中'
                              : 'Passport shared'
                            : isJa
                              ? 'パスポート非共有'
                              : 'Passport private'}
                        </span>
                      )}

                      {course.myRole !== 'lecturer' && course.myEnrollmentStatus === 'pending' ? (
                        <span className="text-[11px] pears-text-muted">
                          {isJa ? '承認後に開けます' : 'Unlocks on admission'}
                        </span>
                      ) : (
                        <Link
                          href={`/app/courses/${encodeURIComponent(course.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                        >
                          {course.myRole === 'lecturer' && (course.pendingCount || 0) > 0
                            ? `${isJa ? 'コースを開く' : 'Open'} (${course.pendingCount} ${isJa ? '承認待ち' : 'pending'})`
                            : isJa
                              ? 'コースを開く'
                              : 'Open Course'}{' '}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
