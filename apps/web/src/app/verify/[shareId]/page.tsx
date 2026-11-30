'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Printer, ShieldCheck, FileText, ArrowLeft } from 'lucide-react';
import type { SubmissionProvenance } from '@pears/shared';
import { PearsLogo } from '@/components/PearsLogo';
import { FontScaleQuickControl } from '@/components/FontScaleQuickControl';
import { LanguageToggle } from '@/components/LanguageToggle';
import { ProvenanceReceiptCard } from '@/components/ProvenanceReceiptCard';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface SharedDocPayload {
  shareId: string;
  title: string;
  authorLabel: string;
  courseLabel: string;
  htmlContent: string;
  plainText: string;
  provenance: SubmissionProvenance | null;
  createdAt: string;
}

export default function VerifySharedDocPage() {
  const params = useParams<{ shareId: string }>();
  const shareId = decodeURIComponent(params?.shareId || '');
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';

  const [doc, setDoc] = useState<SharedDocPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!shareId) return;
    setLoading(true);
    fetch(`/api/docs/share/${encodeURIComponent(shareId)}`)
      .then(async (res) => {
        const data = (await res.json()) as SharedDocPayload & { error?: string };
        if (!res.ok) throw new Error(data.error || 'Document not found.');
        setDoc(data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load verification dossier.');
      })
      .finally(() => setLoading(false));
  }, [shareId]);

  return (
    <div className="min-h-screen pears-bg pears-text">
      <header className="sticky top-0 z-40 border-b pears-border glass-panel print:hidden">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <PearsLogo size={24} className="pears-text" />
            <span className="text-sm font-semibold tracking-tight pears-text">pears</span>
            <span className="hidden rounded-full border pears-border pears-surface px-2.5 py-0.5 text-[10px] font-medium pears-text-muted sm:inline-block">
              {isJa ? '作成プロセス検証ページ' : 'Verified Authorship Dossier'}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <FontScaleQuickControl compact />
            <LanguageToggle />
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{isJa ? '印刷 / PDF' : 'Print / PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {loading ? (
          <p className="text-sm pears-text-muted">
            {isJa ? 'ドキュメントと作成証明を読み込み中…' : 'Loading verified document dossier…'}
          </p>
        ) : error || !doc ? (
          <div className="rounded-2xl border pears-border pears-card p-8 text-center space-y-3">
            <p className="text-base font-semibold pears-text">
              {isJa ? '共有ドキュメントが見つかりませんでした' : 'Shared Document Not Found'}
            </p>
            <p className="text-xs pears-text-muted">{error}</p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {isJa ? 'Pearsトップへ' : 'Back to Pears'}
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Lecturer Verification Header Card */}
            <section className="rounded-3xl border pears-border pears-card p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pears-border pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {isJa ? 'Pears 作成履歴共有ドキュメント' : 'Pears Authorship-Verified Document'}
                    </span>
                    {doc.courseLabel && (
                      <span className="rounded-md bg-gray-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {doc.courseLabel}
                      </span>
                    )}
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight pears-text sm:text-3xl">
                    {doc.title}
                  </h1>
                  <p className="text-xs pears-text-muted">
                    {isJa ? '作成者：' : 'Author: '}
                    <strong className="pears-text">{doc.authorLabel}</strong> ·{' '}
                    {new Date(doc.createdAt).toLocaleString()}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-surface px-3 py-1.5 font-mono text-[11px] pears-text-muted">
                  <FileText className="h-3.5 w-3.5" />
                  ID: {doc.shareId}
                </span>
              </div>

              {/* Granular Opt-In Provenance Receipt + Draftback-style Replay */}
              {doc.provenance && doc.provenance.sharedByStudent ? (
                <ProvenanceReceiptCard provenance={doc.provenance} isJa={isJa} />
              ) : (
                <p className="rounded-xl border pears-border pears-surface p-3.5 text-xs pears-text-muted">
                  {isJa
                    ? 'このドキュメントは本文のみが共有されています（作成プロセス履歴は非添付）。'
                    : 'This document was shared as clean text only (no process provenance attached).'}
                </p>
              )}

              {/* Typeset Document Body */}
              <article
                className="pears-tiptap pt-2 text-base"
                dangerouslySetInnerHTML={{ __html: doc.htmlContent }}
              />
            </section>

            <footer className="text-center text-[11px] pears-text-muted">
              {isJa
                ? 'Pears · Engineering Inclusion（王立工学アカデミー助成）— 誤検知の多いAIチェッカーに頼らず、透明な作成プロセスで学びを尊重します。'
                : 'Shared via Pears · Engineering Inclusion (Royal Academy of Engineering) — celebrating authentic human authorship without error-prone AI detectors.'}
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}
