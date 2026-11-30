'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  IdCard,
  BarChart3,
  Printer,
  Copy,
  Check,
  Download,
  CloudCheck,
  Smartphone,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  SlidersHorizontal,
  GraduationCap,
  Plus,
  X,
} from 'lucide-react';
import {
  DEFAULT_LEARNING_PASSPORT,
  PASSPORT_ADJUSTMENT_IDS,
  type LearningPassport,
  type LocalNote,
  type OutputFormat,
  type PassportAdjustmentId,
} from '@pears/shared';
import { Navbar } from '@/components/Navbar';
import { PearsLogo } from '@/components/PearsLogo';
import { AuthModal } from '@/components/AuthModal';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import { useAuth } from '@/lib/firebase/auth-context';
import {
  listLocalNotes,
  listLocalWorkspaces,
  loadLearningPassport,
  saveLearningPassport,
  type StoredWorkspaceSession,
} from '@/lib/storage/local-vault';
import { ADJUSTMENT_META, PASSPORT_FORMAT_OPTIONS as FORMAT_OPTIONS } from '@/lib/passport/labels';

export default function PassportPage() {
  const { prefs, locale } = useAccessibility();
  const { user, loading: authLoading } = useAuth();
  const isJa = locale === 'ja';

  const [tab, setTab] = useState<'passport' | 'insights'>('passport');
  const [customising, setCustomising] = useState(false);
  const [passport, setPassport] = useState<LearningPassport>(DEFAULT_LEARNING_PASSPORT);
  const [courseDraft, setCourseDraft] = useState('');
  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [workspaces, setWorkspaces] = useState<StoredWorkspaceSession[]>([]);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'local'>('idle');
  const [copied, setCopied] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [useDemoPreview, setUseDemoPreview] = useState(false);

  useEffect(() => {
    if (!user) return;
    void loadLearningPassport().then(({ passport: loaded, syncedFromCloud }) => {
      setPassport({
        ...loaded,
        studentLabel: loaded.studentLabel || user.displayName || '',
      });
      setSyncStatus(syncedFromCloud ? 'synced' : 'local');
    });
    void listLocalNotes().then(setNotes);
    void listLocalWorkspaces().then(setWorkspaces);
  }, [user]);

  const updatePassport = (patch: Partial<LearningPassport>) => {
    setPassport((prev) => ({ ...prev, ...patch }));
    setSyncStatus('idle');
  };

  const toggleAdjustment = (id: PassportAdjustmentId) => {
    const exists = passport.adjustments.includes(id);
    updatePassport({
      adjustments: exists
        ? passport.adjustments.filter((a) => a !== id)
        : [...passport.adjustments, id],
    });
  };

  const toggleFormat = (id: OutputFormat) => {
    const exists = passport.preferredFormats.includes(id);
    updatePassport({
      preferredFormats: exists
        ? passport.preferredFormats.filter((f) => f !== id)
        : [...passport.preferredFormats, id].slice(0, 6),
    });
  };

  const addCourse = () => {
    const clean = courseDraft.trim().toUpperCase().slice(0, 24);
    if (!clean || passport.courses.includes(clean)) return;
    updatePassport({ courses: [...passport.courses, clean].slice(0, 12) });
    setCourseDraft('');
  };

  const handleSaveAndClose = async () => {
    setSyncStatus('saving');
    const synced = await saveLearningPassport(passport);
    setSyncStatus(synced ? 'synced' : 'local');
    setCustomising(false);
  };

  const insights = useMemo(() => {
    const formatCounts = new Map<string, number>();
    for (const ws of workspaces) {
      for (const art of ws.artifacts || []) {
        formatCounts.set(art.type, (formatCounts.get(art.type) || 0) + 1);
      }
    }
    const frictionItems = notes.flatMap((n) =>
      (n.lostTrackMarkers || []).map((m) => ({
        noteId: n.id,
        title: n.title,
        courseTag: n.courseTag || 'STEM',
        capturedOn: n.capturedOn || 'web',
        timestampSec: m.timestampSec,
        summary: m.catchUpSummary || m.snippet,
      }))
    );

    const hasRealData = formatCounts.size > 0 || frictionItems.length > 0;
    if (!hasRealData && useDemoPreview) {
      return {
        isDemo: true,
        totalSessions: 14,
        mobileSyncedCount: 6,
        formatBars: [
          { label: isJa ? '手順解説 (Step-by-Step)' : 'Step-by-Step Guides', count: 11, pct: 42 },
          { label: isJa ? '比較表 (Table)' : 'Comparison Tables', count: 7, pct: 27 },
          { label: isJa ? '簡潔な箇条書き (Bullets)' : 'Concise Bullets', count: 5, pct: 19 },
          { label: isJa ? '音声解説 (Gemini 3.8 TTS)' : 'Calm Audio (Gemini 3.8 TTS)', count: 3, pct: 12 },
        ],
        frictionItems: [
          {
            noteId: '',
            title: isJa ? '線形代数 第4回 — 固有値と固有ベクトル' : 'Linear Algebra Wk 4 — Eigenvalues & Eigenvectors',
            courseTag: 'MATH 201',
            capturedOn: 'android' as const,
            timestampSec: 862,
            summary: isJa
              ? '行列式の展開から特性方程式への移行で負荷上昇 → 段階的手順と図解で解消。'
              : 'Pace spiked moving from determinant expansion to characteristic polynomial; resolved via Step-by-Step.',
          },
        ],
      };
    }

    const total = Array.from(formatCounts.values()).reduce((a, b) => a + b, 0) || 1;
    return {
      isDemo: false,
      totalSessions: notes.length + workspaces.length,
      mobileSyncedCount: notes.filter((n) => n.capturedOn === 'android').length,
      formatBars: Array.from(formatCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([key, count]) => ({
          label: key.replace('_', ' '),
          count,
          pct: Math.round((count / total) * 100),
        })),
      frictionItems,
    };
  }, [notes, workspaces, useDemoPreview, isJa]);

  const buildPlainPassportText = () => {
    const header = isJa
      ? `【Pears 学習サポートパスポート（診断名非開示）】\n学生: ${passport.studentLabel || 'STEM履修学生'}\n所属: ${passport.institution || '大学STEM課程'}\n履修科目: ${passport.courses.join(', ') || 'STEM科目全般'}`
      : `PEARS LEARNING SUPPORT PASSPORT (Zero-Diagnosis Preferences Card)\nStudent: ${passport.studentLabel || 'STEM Student'}\nInstitution: ${passport.institution || 'University STEM Programme'}\nCourses: ${passport.courses.join(', ') || 'STEM Modules'}`;

    const adjLines = passport.adjustments
      .map((id) => `• ${isJa ? ADJUSTMENT_META[id].ja : ADJUSTMENT_META[id].en}`)
      .join('\n');

    const fmtLines = passport.preferredFormats
      .map((f) => {
        const opt = FORMAT_OPTIONS.find((o) => o.id === f);
        return opt ? (isJa ? opt.ja : opt.en) : f;
      })
      .join(' · ');

    return `${header}\n\n${isJa ? '講義・実験で特に助かる配慮:' : 'What Helps Me Learn Best in Lectures & Labs:'}\n${adjLines}\n\n${isJa ? '最適な表現形式:' : 'Preferred Representations:'} ${fmtLines}${passport.customNote ? `\n\n${isJa ? '補足' : 'Note'}: ${passport.customNote}` : ''}\n\nGenerated via Pears · Engineering Inclusion (Royal Academy of Engineering)`;
  };

  const handleCopyEmailCard = async () => {
    await navigator.clipboard.writeText(buildPlainPassportText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportCsv = () => {
    const rows = [
      ['course_tag', 'device', 'timestamp_sec', 'anonymized_friction_summary'],
      ...insights.frictionItems.map((i) => [
        i.courseTag,
        i.capturedOn,
        String(i.timestampSec),
        `"${i.summary.replace(/"/g, '""')}"`,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pears-stem-insights-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatMmSs = (sec: number) =>
    `${Math.floor(sec / 60).toString().padStart(2, '0')}:${Math.floor(sec % 60).toString().padStart(2, '0')}`;

  return (
    <div className="min-h-screen pears-bg pears-text">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="mx-auto max-w-4xl px-4 pb-20 pt-24 sm:px-6 print:max-w-none print:p-0">
        {/* Strict Auth Gate: Passport requires sign-in */}
        {!authLoading && !user ? (
          <div className="mx-auto max-w-xl rounded-3xl border pears-border pears-card p-10 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-900 text-white">
              <IdCard className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight pears-text">
              {isJa
                ? 'ログインして学習サポートパスポートを作成・共有'
                : 'Sign in to access your Learning Passport'}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed pears-text-muted">
              {isJa
                ? '診断名を開示せず、講義や実験で助けになる配慮を1枚カードにまとめて教員・コースと安全に共有できます。WebとAndroidで自動同期されます。'
                : 'Your zero-diagnosis 1-page support card stays private to your account, syncs across Web & Android, and lets you share preferences with your courses or ask anonymous pre/post-lecture questions.'}
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-gray-800"
            >
              {isJa ? 'ログイン / アカウント作成' : 'Sign in or Create Account'}{' '}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <AuthModal
              open={authModalOpen}
              onClose={() => setAuthModalOpen(false)}
              reason={
                isJa
                  ? '学習サポートパスポートとコース連携を使うにはログインが必要です。'
                  : 'Sign in to create, customise, and share your Learning Passport with lecturers and courses.'
              }
            />
          </div>
        ) : (
          <>
            {/* Clean Top Bar: Primary Tabs + Action Buttons */}
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
              <div className="inline-flex rounded-xl border pears-border pears-surface p-1">
                <button
                  type="button"
                  onClick={() => setTab('passport')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'passport' ? 'bg-gray-900 text-white' : 'pears-text-muted hover:opacity-100'
                  }`}
                >
                  <IdCard className="h-3.5 w-3.5" />
                  {isJa ? '1ページパスポート' : '1-Page Passport'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('insights')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'insights' ? 'bg-gray-900 text-white' : 'pears-text-muted hover:opacity-100'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  {isJa ? '学習インサイト' : 'My Insights'}
                </button>
              </div>

              {tab === 'passport' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomising(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-card px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-900"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {isJa ? 'パスポートを編集' : 'Customise Passport'}
                  </button>
                  <Link
                    href="/app/courses"
                    className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-3.5 py-2 text-xs font-medium pears-text hover:border-gray-400"
                  >
                    <GraduationCap className="h-3.5 w-3.5" />
                    {isJa ? 'コースと共有' : 'Share with Course'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmailCard()}
                    className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-card px-3 py-2 text-xs font-medium pears-text hover:border-gray-400"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        {isJa ? 'コピー済み' : 'Copied'}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {isJa ? 'コピー' : 'Copy'}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-gray-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {isJa ? 'PDF印刷' : 'Print / PDF'}
                  </button>
                </div>
              )}
            </div>

            {tab === 'passport' ? (
              /* ============================================================ */
              /* MAIN HERO: ELEVATED SHAREABLE 1-PAGE LEARNING PASSPORT CARD  */
              /* ============================================================ */
              <article className="overflow-hidden rounded-3xl border border-gray-200 bg-white text-gray-900 shadow-lg print:rounded-none print:border-gray-300 print:shadow-none">
                {/* Editorial Top Accent Strip */}
                <div className="h-1.5 w-full bg-gray-900" />

                <div className="p-7 sm:p-10">
                  {/* Passport Header */}
                  <div className="flex flex-col justify-between gap-4 border-b border-gray-200 pb-6 sm:flex-row sm:items-start">
                    <div className="flex items-start gap-3.5">
                      <PearsLogo size={38} className="mt-0.5 text-gray-900" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
                            {isJa ? '学習サポートパスポート' : 'Learning Support Passport'}
                          </h1>
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {isJa ? '診断名非開示 · UDL' : 'Zero-Diagnosis · UDL'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {isJa
                            ? '講義・実験・課題で最大の力を発揮するための実践的リクエストカード'
                            : 'Student-owned 1-page guide to the classroom, lab, and reading practices that help me learn best.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-gray-500 print:hidden">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        {syncStatus === 'synced'
                          ? isJa
                            ? 'Web・Android同期済み'
                            : 'Synced · Web & Android'
                          : isJa
                            ? 'クラウド保護'
                            : 'Private Account'}
                      </span>
                    </div>
                  </div>

                  {/* Student & Course Identity Strip */}
                  <div className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-gray-100 bg-gray-50/80 p-4 sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '学生' : 'Student'}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-gray-900">
                        {passport.studentLabel || user?.displayName || (isJa ? 'STEM履修学生' : 'STEM Student')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '所属機関' : 'Institution / Programme'}
                      </p>
                      <p className="mt-1 text-sm font-medium text-gray-800">
                        {passport.institution || (isJa ? '大学STEM課程' : 'Higher Education STEM')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '対象科目' : 'Active Modules'}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {passport.courses.length > 0 ? (
                          passport.courses.map((c) => (
                            <span
                              key={c}
                              className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-800"
                            >
                              {c}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-500">
                            {isJa ? '履修中の全STEM科目' : 'All enrolled STEM modules'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actionable Classroom & Lab Support Grid */}
                  <div className="mt-7">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                        {isJa
                          ? '講義・実験で特に効果が高い配慮事項'
                          : 'Actionable Classroom & Lab Practices That Support My Learning'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCustomising(true)}
                        className="text-xs font-medium text-gray-600 underline decoration-gray-300 underline-offset-4 hover:text-gray-900 print:hidden"
                      >
                        {isJa ? '項目を編集 →' : 'Edit items →'}
                      </button>
                    </div>

                    <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {passport.adjustments.map((id) => {
                        const meta = ADJUSTMENT_META[id];
                        return (
                          <div
                            key={id}
                            className="rounded-2xl border border-gray-200 bg-white p-4"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-gray-900" />
                              <div>
                                <p className="text-xs font-semibold text-gray-900">
                                  {isJa ? meta.ja : meta.en}
                                </p>
                                <p className="mt-1 text-[11.5px] leading-relaxed text-gray-600">
                                  {isJa ? meta.detailJa : meta.detailEn}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Multi-Format & Sensory Profile Strip */}
                  <div className="mt-7 grid grid-cols-1 gap-4 border-t border-gray-100 pt-6 sm:grid-cols-2">
                    <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '最も理解しやすい情報表現' : 'Most Effective Study Formats'}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {passport.preferredFormats.map((f) => {
                          const opt = FORMAT_OPTIONS.find((o) => o.id === f);
                          return (
                            <span
                              key={f}
                              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-900"
                            >
                              {opt ? (isJa ? opt.ja : opt.en) : f}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '視覚・読みやすさ・言語設定（自動連携）' : 'Active Sensory & Language Profile'}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs text-gray-800">
                        <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-1">
                          {prefs.theme.replace('_', ' ')}
                        </span>
                        <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-1">
                          {prefs.fontFamily}
                        </span>
                        <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-1">
                          {isJa ? `行間 ${prefs.lineHeight}` : `Line ${prefs.lineHeight}`}
                        </span>
                        <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-1">
                          {isJa ? `音声 ${prefs.ttsSpeed}x` : `Audio ${prefs.ttsSpeed}x`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {passport.customNote && (
                    <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-xs leading-relaxed text-gray-700">
                      <span className="font-semibold text-gray-900">
                        {isJa ? '担当教員への補足メモ：' : 'Personal note for lecturers: '}
                      </span>
                      {passport.customNote}
                    </div>
                  )}

                  {/* Footer Call-to-Action inside Passport */}
                  <div className="mt-7 flex flex-col justify-between gap-2 border-t border-gray-100 pt-4 text-[11px] text-gray-500 sm:flex-row sm:items-center">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {isJa
                        ? 'Pears · Engineering Inclusion（英国王立工学アカデミー助成）'
                        : 'Pears · Engineering Inclusion (Funded by The Royal Academy of Engineering)'}
                    </span>
                    <span className="font-mono text-[10px]">© 2026 Pears</span>
                  </div>
                </div>
              </article>
            ) : (
              /* ============================================================ */
              /* PERSONAL & RESEARCH INSIGHTS TAB                             */
              /* ============================================================ */
              <section className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border pears-border pears-card p-5">
                  <div>
                    <h2 className="text-sm font-semibold pears-text">
                      {isJa
                        ? 'あなたの学習形式とつまずき傾向（匿名CSV出力対応）'
                        : 'Format Effectiveness & Cognitive Friction Insights'}
                    </h2>
                    <p className="mt-1 text-xs pears-text-muted">
                      {isJa
                        ? 'コースの教員と共有される統計はすべて匿名化され、個人の診断名やノート本文は一切含まれません。'
                        : 'Any cohort insights shared with lecturers are aggregated with zero PII and zero diagnostic labels.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!insights.isDemo && insights.frictionItems.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setUseDemoPreview(true)}
                        className="rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text"
                      >
                        {isJa ? 'サンプル表示' : 'Preview Sample'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isJa ? '研究用CSV' : 'Export CSV'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border pears-border pears-card p-5">
                    <h3 className="text-sm font-semibold pears-text">
                      {isJa ? 'よく使っている理解形式' : 'Most Effective Formats'}
                    </h3>
                    {insights.formatBars.length === 0 ? (
                      <p className="mt-4 text-xs pears-text-muted">
                        {isJa
                          ? 'ワークスペースで変換形式を使うとここに表示されます。'
                          : 'Generate formats in Workspace to populate your personal profile.'}
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {insights.formatBars.map((bar) => (
                          <div key={bar.label} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium capitalize pears-text">{bar.label}</span>
                              <span className="font-mono pears-text-muted">
                                {bar.pct}% ({bar.count})
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full pears-surface">
                              <div
                                className="h-full rounded-full bg-gray-900"
                                style={{ width: `${Math.max(8, bar.pct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border pears-border pears-card p-5">
                    <h3 className="text-sm font-semibold pears-text">
                      {isJa ? '聞き逃し・高負荷タイムライン' : 'Cognitive Friction Moments'}
                    </h3>
                    {insights.frictionItems.length === 0 ? (
                      <p className="mt-4 text-xs pears-text-muted">
                        {isJa
                          ? '録音中に「聞き逃した」を押すと、復習ポイントがここに集約されます。'
                          : 'Tap "I Lost Track" during Web or Android live lectures to track review moments.'}
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {insights.frictionItems.slice(0, 5).map((item, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between font-semibold text-amber-950">
                              <span className="inline-flex items-center gap-1">
                                <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                                {item.courseTag} · {formatMmSs(item.timestampSec)}
                              </span>
                              <span className="text-[10px] font-normal text-gray-600">
                                {item.capturedOn}
                              </span>
                            </div>
                            <p className="mt-1 text-amber-900">{item.summary}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* ================================================================== */}
      /* SLIDE-OVER DRAWER: CUSTOMISE LEARNING PASSPORT (ON DEMAND ONLY!)    */
      /* ================================================================== */
      {customising && (
        <div
          className="fixed inset-0 z-[70] flex justify-end bg-black/35 backdrop-blur-xs print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-lg flex-col border-l pears-border pears-bg shadow-2xl">
            <div className="flex items-center justify-between border-b pears-border px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold pears-text">
                  {isJa ? '学習サポートパスポートを編集' : 'Customise Your Learning Passport'}
                </h2>
                <p className="text-[11px] pears-text-muted">
                  {isJa ? '変更内容は1ページカードとAndroidに即反映されます' : 'Updates your 1-page card and syncs to Android & shared courses'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomising(false)}
                className="rounded-lg p-1.5 pears-text-muted hover:opacity-80"
                aria-label="Close customiser"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="space-y-2.5">
                <label className="text-xs font-semibold pears-text">
                  {isJa ? '学生名・所属' : 'Identity & Institution'}
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={passport.studentLabel}
                    onChange={(e) => updatePassport({ studentLabel: e.target.value })}
                    placeholder={isJa ? '氏名またはイニシャル' : 'Name or initials'}
                    className="rounded-xl border pears-border pears-card px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={passport.institution}
                    onChange={(e) => updatePassport({ institution: e.target.value })}
                    placeholder={isJa ? '大学・学部' : 'University / Dept'}
                    className="rounded-xl border pears-border pears-card px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={courseDraft}
                    onChange={(e) => setCourseDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCourse();
                      }
                    }}
                    placeholder={isJa ? '科目を追加（例：COMP 204）' : 'Add course (e.g. COMP 204)'}
                    className="flex-1 rounded-xl border pears-border pears-card px-3 py-1.5 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCourse}
                    className="inline-flex items-center gap-1 rounded-xl border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text"
                  >
                    <Plus className="h-3.5 w-3.5" /> {isJa ? '追加' : 'Add'}
                  </button>
                </div>
                {passport.courses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {passport.courses.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 rounded-md border pears-border pears-surface px-2 py-0.5 text-[11px] font-medium pears-text"
                      >
                        {c}
                        <button
                          type="button"
                          onClick={() =>
                            updatePassport({ courses: passport.courses.filter((x) => x !== c) })
                          }
                        >
                          <X className="h-3 w-3 opacity-60" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold pears-text">
                  {isJa ? '講義・実験で助かる配慮（診断名なし）' : 'Classroom & Lab Practices'}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {PASSPORT_ADJUSTMENT_IDS.map((id) => {
                    const active = passport.adjustments.includes(id);
                    const meta = ADJUSTMENT_META[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleAdjustment(id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'pears-border pears-card pears-text-body hover:border-gray-400'
                        }`}
                      >
                        <p className="text-xs font-semibold">{isJa ? meta.ja : meta.en}</p>
                        <p className={`mt-0.5 text-[11px] ${active ? 'text-gray-300' : 'pears-text-muted'}`}>
                          {isJa ? meta.detailJa : meta.detailEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold pears-text">
                  {isJa ? '理解しやすい表現形式' : 'Preferred Study Formats'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FORMAT_OPTIONS.map((opt) => {
                    const active = passport.preferredFormats.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleFormat(opt.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                          active
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'pears-border pears-card pears-text-body'
                        }`}
                      >
                        {isJa ? opt.ja : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold pears-text">
                  {isJa ? '担当教員への一言メモ（任意）' : 'Optional Note for Lecturers'}
                </label>
                <textarea
                  rows={3}
                  value={passport.customNote}
                  onChange={(e) => updatePassport({ customNote: e.target.value })}
                  placeholder={
                    isJa
                      ? '例：口頭での質問が難しいため、講義前後のテキスト質問を活用したいです。'
                      : 'e.g. "I process verbal questions best when also written concisely."'
                  }
                  className="w-full resize-none rounded-xl border pears-border pears-card p-3 text-xs pears-text focus:border-gray-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t pears-border px-5 py-3.5">
              <button
                type="button"
                onClick={() => setCustomising(false)}
                className="rounded-xl border pears-border px-4 py-2 text-xs font-medium pears-text-muted"
              >
                {isJa ? 'キャンセル' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAndClose()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-5 py-2 text-xs font-medium text-white hover:bg-gray-800"
              >
                <CloudCheck className="h-3.5 w-3.5" />
                {syncStatus === 'saving'
                  ? isJa
                    ? '保存中…'
                    : 'Saving…'
                  : isJa
                    ? '保存して反映'
                    : 'Save & Sync'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
