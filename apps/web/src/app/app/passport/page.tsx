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

const ADJUSTMENT_LABELS: Record<
  PassportAdjustmentId,
  { en: string; ja: string; detailEn: string; detailJa: string }
> = {
  slides_ahead: {
    en: 'Share slides 24h before lecture',
    ja: '講義資料・スライドの事前共有',
    detailEn: 'Previewing structure reduces working-memory overload in fast STEM lectures.',
    detailJa: '事前に全体像を確認することで、講義中のワーキングメモリ負荷を軽減します。',
  },
  private_audio_recording: {
    en: 'Private audio recording in class',
    ja: '講義のプライベート音声録音',
    detailEn: 'On-device recording prevents losing the lecture thread during focus shifts.',
    detailJa: '端末内録音により、集中が途切れた箇所を後から静かに復習できます。',
  },
  structured_lab_steps: {
    en: 'Numbered step-by-step lab sheets',
    ja: '番号付きの段階的な実験・実習手順書',
    detailEn: 'Short numbered steps prevent task-initiation paralysis in labs.',
    detailJa: '短い番号付き手順により、実験・課題の着手ハードルを下げます。',
  },
  captions_and_transcripts: {
    en: 'Captions & transcripts on videos',
    ja: '講義動画の字幕・テキスト提供',
    detailEn: 'Pairing audio with readable text improves retention and reduces fatigue.',
    detailJa: '音声とテキストを併用することで理解と記憶定着が安定します。',
  },
  milestone_deadlines: {
    en: 'Milestone check-ins for large coursework',
    ja: '大型課題の中間マイルストーン設定',
    detailEn: 'Breaking multi-week STEM projects into weekly steps supports pacing.',
    detailJa: '複数週の課題を週次ステップに分けることで計画的に進めやすくなります。',
  },
  concise_written_instructions: {
    en: 'Concise written task instructions',
    ja: '簡潔な箇条書きでの課題指示',
    detailEn: 'Clear bulleted requirements avoid ambiguity in open-ended assignments.',
    detailJa: '曖昧さを減らし、求められる要件を正確に把握できます。',
  },
  quiet_low_glare_seating: {
    en: 'Quiet / low-glare seating option',
    ja: '静かで眩しさを抑えた座席配慮',
    detailEn: 'Minimizes sensory fatigue during dense exams and lab sessions.',
    detailJa: '試験や実習中の感覚過負荷を抑え、集中を維持しやすくします。',
  },
  alternative_oral_or_visual_check: {
    en: 'Flexible format to demonstrate mastery',
    ja: '図解・口頭など柔軟な理解確認',
    detailEn: 'Allows showing conceptual mastery via diagrams, code, or structured walk-throughs.',
    detailJa: '記述だけでなく図解・コード・構造化説明で理解度を示せます。',
  },
};

const FORMAT_OPTIONS: Array<{ id: OutputFormat; en: string; ja: string }> = [
  { id: 'steps', en: 'Step-by-Step Guides', ja: '手順解説' },
  { id: 'table', en: 'Comparison Tables', ja: '比較表' },
  { id: 'bullets', en: 'Concise Bullets', ja: '簡潔な箇条書き' },
  { id: 'diagram', en: 'Visual Diagrams', ja: '図解・フローチャート' },
  { id: 'tasks', en: 'Micro-Task Breakdowns', ja: 'マイクロタスク分解' },
  { id: 'audio', en: 'Calm Spoken Audio', ja: '音声解説' },
];

export default function PassportAndInsightsPage() {
  const { prefs, locale } = useAccessibility();
  const { user } = useAuth();
  const isJa = locale === 'ja';

  const [tab, setTab] = useState<'passport' | 'stakeholder'>('passport');
  const [passport, setPassport] = useState<LearningPassport>(DEFAULT_LEARNING_PASSPORT);
  const [courseDraft, setCourseDraft] = useState('');
  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [workspaces, setWorkspaces] = useState<StoredWorkspaceSession[]>([]);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'local'>('idle');
  const [copied, setCopied] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [useDemoPreview, setUseDemoPreview] = useState(false);

  useEffect(() => {
    void loadLearningPassport().then(({ passport: loaded, syncedFromCloud }) => {
      setPassport({
        ...loaded,
        studentLabel: loaded.studentLabel || user?.displayName || '',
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
    const next = exists
      ? passport.adjustments.filter((a) => a !== id)
      : [...passport.adjustments, id];
    updatePassport({ adjustments: next });
  };

  const toggleFormat = (id: OutputFormat) => {
    const exists = passport.preferredFormats.includes(id);
    const next = exists
      ? passport.preferredFormats.filter((f) => f !== id)
      : [...passport.preferredFormats, id].slice(0, 6);
    updatePassport({ preferredFormats: next });
  };

  const addCourse = () => {
    const clean = courseDraft.trim().toUpperCase().slice(0, 24);
    if (!clean || passport.courses.includes(clean)) return;
    updatePassport({ courses: [...passport.courses, clean].slice(0, 12) });
    setCourseDraft('');
  };

  const handleSaveSync = async () => {
    setSyncStatus('saving');
    const synced = await saveLearningPassport(passport);
    setSyncStatus(synced ? 'synced' : 'local');
  };

  // Compute real format usage & cognitive friction moments from synced notes + workspaces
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
          {
            noteId: '',
            title: isJa ? '有機化学 反応機構（SN1 / SN2）' : 'Organic Chemistry — SN1 vs SN2 Mechanisms',
            courseTag: 'CHEM 104',
            capturedOn: 'android' as const,
            timestampSec: 1245,
            summary: isJa
              ? '立体反転の口頭説明が速く聞き逃し → 比較表＋出典リンクで定着。'
              : 'Rapid verbal explanation of stereochemical inversion; resolved via side-by-side Table.',
          },
        ],
      };
    }

    const totalArtifacts = Array.from(formatCounts.values()).reduce((a, b) => a + b, 0) || 1;
    const formatBars = Array.from(formatCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([key, count]) => ({
        label: key.replace('_', ' '),
        count,
        pct: Math.round((count / totalArtifacts) * 100),
      }));

    return {
      isDemo: false,
      totalSessions: notes.length + workspaces.length,
      mobileSyncedCount: notes.filter((n) => n.capturedOn === 'android').length,
      formatBars,
      frictionItems,
    };
  }, [notes, workspaces, useDemoPreview, isJa]);

  const buildPlainPassportText = () => {
    const header = isJa
      ? `【Pears 学習サポートパスポート（診断名非開示・配慮希望カード）】\n氏名/イニシャル: ${passport.studentLabel || '学生'}\n所属: ${passport.institution || '大学STEM課程'}\n履修科目: ${passport.courses.join(', ') || 'STEM科目全般'}`
      : `PEARS LEARNING SUPPORT PASSPORT (Zero-Diagnosis Preferences Card)\nStudent: ${passport.studentLabel || 'STEM Student'}\nInstitution: ${passport.institution || 'University STEM Programme'}\nCourses: ${passport.courses.join(', ') || 'STEM Modules'}`;

    const adjLines = passport.adjustments
      .map((id) => `• ${isJa ? ADJUSTMENT_LABELS[id].ja : ADJUSTMENT_LABELS[id].en}`)
      .join('\n');

    const fmtLines = passport.preferredFormats
      .map((f) => {
        const match = FORMAT_OPTIONS.find((o) => o.id === f);
        return match ? (isJa ? match.ja : match.en) : f;
      })
      .join(' · ');

    const sensorySummary = isJa
      ? `視覚・読みやすさ設定: テーマ(${prefs.theme}) / 書体(${prefs.fontFamily}) / 音声速度(${prefs.ttsSpeed}x)`
      : `Sensory & Reading Profile: Theme (${prefs.theme}), Font (${prefs.fontFamily}), Audio (${prefs.ttsSpeed}x)`;

    const noteLine = passport.customNote
      ? `\n${isJa ? '補足メモ' : 'Personal Note'}: ${passport.customNote}`
      : '';

    return `${header}\n\n${isJa ? '講義・実習で特に助かる配慮:' : 'Classroom & Lab Practices That Help Me Learn Best:'}\n${adjLines}\n\n${isJa ? '理解しやすい表現形式:' : 'Most Effective Study Representations:'}\n${fmtLines}\n\n${sensorySummary}${noteLine}\n\nGenerated via Pears (Engineering Inclusion · Royal Academy of Engineering)`;
  };

  const handleCopyEmailCard = async () => {
    await navigator.clipboard.writeText(buildPlainPassportText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportResearchCsv = () => {
    const rows = [
      ['course_tag', 'source_device', 'timestamp_sec', 'friction_summary_anonymized'],
      ...insights.frictionItems.map((item) => [
        item.courseTag,
        item.capturedOn,
        String(item.timestampSec),
        `"${item.summary.replace(/"/g, '""')}"`,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pears-anonymized-stem-insights-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="min-h-screen pears-bg pears-text">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-24 sm:px-6 print:pt-4">
        {/* Page Header */}
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end print:hidden">
          <div>
            <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider pears-text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {isJa
                ? '診断名非開示・端末間同期（Web ↔ Android）'
                : 'Zero-Diagnosis · Synced Across Web & Android'}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight pears-text">
              {isJa ? '学習サポートパスポート＆インサイト' : 'Learning Passport & Insights'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed pears-text-muted">
              {isJa
                ? '毎学期同じ説明を繰り返す負担をなくします。Pearsでの学習スタイルから教員・支援室向けの1枚カードを自動生成し、匿名化されたつまずき傾向も確認できます。'
                : 'Eliminate accommodation fatigue. Auto-generate a 1-page, diagnosis-free support card for STEM lecturers from how you actually learn in Pears — and view opt-in anonymized friction insights.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border pears-border pears-surface p-1">
            <button
              type="button"
              onClick={() => setTab('passport')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === 'passport' ? 'bg-gray-900 text-white' : 'pears-text-muted hover:opacity-100'
              }`}
            >
              <IdCard className="h-3.5 w-3.5" />
              {isJa ? 'マイパスポート' : 'My Passport'}
            </button>
            <button
              type="button"
              onClick={() => setTab('stakeholder')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === 'stakeholder'
                  ? 'bg-gray-900 text-white'
                  : 'pears-text-muted hover:opacity-100'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {isJa ? '教員・研究インサイト' : 'Stakeholder Insights'}
            </button>
          </div>
        </div>

        {tab === 'passport' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT EDITOR COLUMN (hidden on Print so only clean 1-page Passport prints!) */}
            <section className="space-y-5 lg:col-span-6 print:hidden">
              <div className="rounded-2xl border pears-border pears-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold pears-text">
                    {isJa ? '1. 基本プロフィール（任意）' : '1. Student Context (Optional)'}
                  </h2>
                  <span className="inline-flex items-center gap-1 text-[11px] pears-text-muted">
                    <Smartphone className="h-3 w-3 text-emerald-600" />
                    {syncStatus === 'synced'
                      ? isJa
                        ? 'スマホと同期済み'
                        : 'Synced with Android'
                      : isJa
                        ? 'ローカル保存'
                        : 'Local draft'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={passport.studentLabel}
                    onChange={(e) => updatePassport({ studentLabel: e.target.value })}
                    placeholder={isJa ? '氏名またはイニシャル' : 'Name or initials'}
                    className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={passport.institution}
                    onChange={(e) => updatePassport({ institution: e.target.value })}
                    placeholder={
                      isJa ? '大学・学部（例：琉球大学 工学部）' : 'University / Dept (e.g. Plymouth STEM)'
                    }
                    className="rounded-xl border pears-border pears-bg px-3 py-2 text-xs pears-text focus:border-gray-900 focus:outline-none"
                  />
                </div>

                {/* Course Tag Adder */}
                <div>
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
                      placeholder={isJa ? '科目を追加（例：COMP 204）' : 'Add module tag (e.g. COMP 204)'}
                      className="flex-1 rounded-xl border pears-border pears-bg px-3 py-1.5 text-xs pears-text focus:border-gray-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addCourse}
                      className="inline-flex items-center gap-1 rounded-xl border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-400"
                    >
                      <Plus className="h-3.5 w-3.5" /> {isJa ? '追加' : 'Add'}
                    </button>
                  </div>
                  {passport.courses.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {passport.courses.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 rounded-md border pears-border pears-surface px-2 py-0.5 text-[11px] font-medium pears-text"
                        >
                          {c}
                          <button
                            type="button"
                            onClick={() =>
                              updatePassport({
                                courses: passport.courses.filter((x) => x !== c),
                              })
                            }
                            aria-label={`Remove ${c}`}
                          >
                            <X className="h-3 w-3 opacity-60 hover:opacity-100" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Actionable Classroom & Lab Preferences */}
              <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                <h2 className="text-sm font-semibold pears-text">
                  {isJa
                    ? '2. 講義・実験で特に助かる配慮（診断名なし）'
                    : '2. Classroom & Lab Practices That Help Me'}
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PASSPORT_ADJUSTMENT_IDS.map((id) => {
                    const active = passport.adjustments.includes(id);
                    const meta = ADJUSTMENT_LABELS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleAdjustment(id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'pears-border pears-surface pears-text-body hover:border-gray-400'
                        }`}
                      >
                        <p className="text-xs font-semibold">{isJa ? meta.ja : meta.en}</p>
                        <p
                          className={`mt-1 text-[10.5px] leading-snug ${
                            active ? 'text-gray-300' : 'pears-text-muted'
                          }`}
                        >
                          {isJa ? meta.detailJa : meta.detailEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preferred Study Formats + Custom Note */}
              <div className="rounded-2xl border pears-border pears-card p-5 space-y-3">
                <h2 className="text-sm font-semibold pears-text">
                  {isJa ? '3. 理解しやすい学習形式 & 一言メモ' : '3. Preferred Formats & Short Note'}
                </h2>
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
                            : 'pears-border pears-bg pears-text-body'
                        }`}
                      >
                        {isJa ? opt.ja : opt.en}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={2}
                  value={passport.customNote}
                  onChange={(e) => updatePassport({ customNote: e.target.value })}
                  placeholder={
                    isJa
                      ? '担当教員へ伝えたい補足（例：質問は講義後にチャットやメールで送りたいです）'
                      : 'Optional note for lecturers (e.g. "I process verbal questions best when also written on the board.")'
                  }
                  className="w-full resize-none rounded-xl border pears-border pears-bg p-3 text-xs pears-text focus:border-gray-900 focus:outline-none"
                />

                <label className="flex cursor-pointer items-center justify-between pt-1 text-xs">
                  <span className="pears-text-body">
                    {isJa
                      ? '匿名の学習傾向を研究インサイトに含める（個人情報なし）'
                      : 'Contribute zero-PII format & friction counts to Stakeholder Insights'}
                  </span>
                  <input
                    type="checkbox"
                    checked={passport.shareAnonymizedInsights}
                    onChange={(e) =>
                      updatePassport({ shareAnonymizedInsights: e.target.checked })
                    }
                    className="h-4 w-4 accent-gray-900"
                  />
                </label>

                <div className="flex items-center justify-between border-t pears-border pt-3">
                  {!user ? (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="text-xs font-medium text-amber-800 hover:underline"
                    >
                      {isJa
                        ? 'ログインするとAndroid端末と自動同期します →'
                        : 'Sign in to sync this Passport with Android →'}
                    </button>
                  ) : (
                    <span className="text-[11px] pears-text-muted">
                      {isJa ? 'Cloud Firestoreへ安全に同期' : 'Owner-isolated Firestore sync'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSaveSync()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
                  >
                    <CloudCheck className="h-3.5 w-3.5" />
                    {syncStatus === 'saving'
                      ? isJa
                        ? '保存中…'
                        : 'Saving…'
                      : syncStatus === 'synced'
                        ? isJa
                          ? '同期済み'
                          : 'Synced'
                        : isJa
                          ? '保存して同期'
                          : 'Save & Sync'}
                  </button>
                </div>
              </div>
            </section>

            {/* RIGHT LIVE PRINTABLE 1-PAGE LECTURER PASSPORT CARD */}
            <section className="lg:col-span-6">
              <div className="sticky top-20 space-y-3 print:static">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <span className="text-xs font-semibold uppercase tracking-wider pears-text-muted">
                    {isJa ? '共有用1枚カード プレビュー' : 'Shareable 1-Page Lecturer Card'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyEmailCard()}
                      className="inline-flex items-center gap-1.5 rounded-lg border pears-border pears-card px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-400"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          {isJa ? 'コピー済み' : 'Copied'}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          {isJa ? 'メール文をコピー' : 'Copy Email Card'}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {isJa ? 'PDF印刷' : 'Print / PDF'}
                    </button>
                  </div>
                </div>

                {/* Crisp Editorial Printable Card */}
                <article className="rounded-2xl border pears-border bg-white p-6 text-gray-900 shadow-sm print:border-gray-300 print:shadow-none">
                  <div className="flex items-start justify-between border-b border-gray-200 pb-4">
                    <div className="flex items-center gap-2.5">
                      <PearsLogo size={28} className="text-gray-900" />
                      <div>
                        <p className="text-sm font-semibold tracking-tight text-gray-900">
                          {isJa ? 'Pears 学習サポートパスポート' : 'Pears Learning Support Passport'}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {isJa
                            ? '診断名非開示 · 実践的な学習環境のリクエスト'
                            : 'Zero-Diagnosis · Actionable STEM Learning Preferences'}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                      UDL Aligned
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '学生' : 'Student'}
                      </p>
                      <p className="mt-0.5 font-semibold text-gray-900">
                        {passport.studentLabel || (isJa ? 'STEM履修学生' : 'STEM Student')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '所属・科目' : 'Institution / Modules'}
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800">
                        {passport.institution || (isJa ? '大学STEM課程' : 'Higher Education STEM')}
                        {passport.courses.length > 0 ? ` · ${passport.courses.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      {isJa
                        ? '講義・実験で特に効果が高いサポート'
                        : 'What Helps My Brain Learn Best in Lectures & Labs'}
                    </p>
                    <ul className="mt-2.5 space-y-2">
                      {passport.adjustments.map((id) => (
                        <li key={id} className="flex items-start gap-2 text-xs text-gray-800">
                          <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gray-900" />
                          <div>
                            <span className="font-semibold text-gray-900">
                              {isJa ? ADJUSTMENT_LABELS[id].ja : ADJUSTMENT_LABELS[id].en}
                            </span>
                            <span className="text-gray-600">
                              {' — '}
                              {isJa ? ADJUSTMENT_LABELS[id].detailJa : ADJUSTMENT_LABELS[id].detailEn}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '最適な情報形式' : 'Preferred Representations'}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {passport.preferredFormats.map((f) => {
                          const opt = FORMAT_OPTIONS.find((o) => o.id === f);
                          return (
                            <span
                              key={f}
                              className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-800"
                            >
                              {opt ? (isJa ? opt.ja : opt.en) : f}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                        {isJa ? '現在の視覚・音声設定（自動連携）' : 'Active Sensory Profile (Auto-Synced)'}
                      </p>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-gray-700">
                        {isJa
                          ? `配色: ${prefs.theme} · 書体: ${prefs.fontFamily} · 行間: ${prefs.lineHeight} · 音声: ${prefs.ttsSpeed}x`
                          : `Theme: ${prefs.theme.replace('_', ' ')} · Font: ${prefs.fontFamily} · Line: ${prefs.lineHeight} · Audio: ${prefs.ttsSpeed}x`}
                      </p>
                    </div>
                  </div>

                  {passport.customNote && (
                    <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                      <span className="font-semibold text-gray-900">
                        {isJa ? '学生からのメモ：' : 'Note from student: '}
                      </span>
                      {passport.customNote}
                    </div>
                  )}

                  <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-3 text-[10px] text-gray-400">
                    <span>Engineering Inclusion · Royal Academy of Engineering</span>
                    <span>© 2026 Pears</span>
                  </div>
                </article>
              </div>
            </section>
          </div>
        ) : (
          /* STAKEHOLDER & RESEARCHER INSIGHTS VIEW (Zero-PII Pedagogy & Friction Map) */
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border pears-border pears-card p-5">
              <div>
                <h2 className="text-sm font-semibold pears-text">
                  {isJa
                    ? '匿名化された学習摩擦＆形式インサイト（教員・研究チーム向け）'
                    : 'Anonymized Course Friction & Format Effectiveness (Lecturers & Researchers)'}
                </h2>
                <p className="mt-1 text-xs pears-text-muted">
                  {isJa
                    ? '個人情報・診断名を一切含まず、「講義のどこで負荷が上がったか」と「どの表現形式が理解を助けたか」を可視化します。'
                    : 'Zero PII and zero diagnosis tags — surfaces where lectures triggered cognitive overload ("I Lost Track") and which multi-format representations unlocked understanding.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!insights.isDemo && insights.frictionItems.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setUseDemoPreview(true)}
                    className="rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text hover:border-gray-400"
                  >
                    {isJa ? 'サンプル研究データを表示' : 'Preview Sample Cohort View'}
                  </button>
                )}
                {insights.isDemo && (
                  <button
                    type="button"
                    onClick={() => setUseDemoPreview(false)}
                    className="rounded-lg border pears-border pears-surface px-3 py-1.5 text-xs font-medium pears-text"
                  >
                    {isJa ? '自分のデータに戻る' : 'Back to My Live Data'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportResearchCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isJa ? '研究用CSV出力' : 'Export Research CSV'}
                </button>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border pears-border pears-card p-4">
                <p className="text-[11px] font-medium pears-text-muted">
                  {isJa ? '記録された学習セッション' : 'Tracked Study Sessions'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold pears-text">
                  {insights.totalSessions}
                </p>
              </div>
              <div className="rounded-2xl border pears-border pears-card p-4">
                <p className="text-[11px] font-medium pears-text-muted">
                  {isJa ? 'Androidから同期された講義' : 'Lectures Synced from Android'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700">
                  {insights.mobileSyncedCount}
                </p>
              </div>
              <div className="rounded-2xl border pears-border pears-card p-4">
                <p className="text-[11px] font-medium pears-text-muted">
                  {isJa ? '認知負荷・聞き逃しポイント' : 'Cognitive Friction Moments'}
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-amber-700">
                  {insights.frictionItems.length}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Format Effectiveness */}
              <div className="rounded-2xl border pears-border pears-card p-5">
                <h3 className="text-sm font-semibold pears-text">
                  {isJa ? '理解を助けた表現形式の割合' : 'Format Effectiveness Distribution'}
                </h3>
                {insights.formatBars.length === 0 ? (
                  <p className="mt-4 text-xs pears-text-muted">
                    {isJa
                      ? 'ワークスペースで変換形式（手順解説・表・図解など）を使うと、ここに自動集計されます。'
                      : 'Generate artifacts in any workspace (or click "Preview Sample Cohort View" above) to see format distribution.'}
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

              {/* Cognitive Friction Timeline */}
              <div className="rounded-2xl border pears-border pears-card p-5">
                <h3 className="text-sm font-semibold pears-text">
                  {isJa
                    ? '講義中のつまずきタイムライン（聞き逃した箇所）'
                    : 'Lecture Friction Timeline ("I Lost Track" Clusters)'}
                </h3>
                {insights.frictionItems.length === 0 ? (
                  <p className="mt-4 text-xs pears-text-muted">
                    {isJa
                      ? 'WebまたはAndroidでライブ録音中に「聞き逃した」を押すと、振り返りポイントがここに集まります。'
                      : 'Tap "I Lost Track" during Web or Android live recording to log timestamped friction moments for review.'}
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {insights.frictionItems.slice(0, 6).map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                            {item.courseTag} · {formatMmSs(item.timestampSec)}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-gray-600">
                            {item.capturedOn === 'android' ? 'Android' : 'Web'}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-gray-900">{item.title}</p>
                        <p className="mt-1 leading-relaxed text-amber-900">{item.summary}</p>
                        {item.noteId && (
                          <Link
                            href={`/app/workspace/${encodeURIComponent(item.noteId)}`}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-gray-900 hover:underline"
                          >
                            {isJa ? 'ワークスペースで復習する' : 'Review in Workspace'}{' '}
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        reason={
          isJa
            ? 'ログインすると学習サポートパスポートがWebとAndroid間で自動同期されます。'
            : 'Sign in to sync your Learning Passport and lecture notes seamlessly between Web and Android.'
        }
        onSuccess={() => void handleSaveSync()}
      />
    </div>
  );
}
