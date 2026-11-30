'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Code,
  Undo2,
  Redo2,
  Lock,
  Unlock,
  Share2,
  Clock,
  Keyboard,
  History,
  ShieldCheck,
  BookmarkPlus,
  Download,
  Printer,
  Copy,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';
import {
  buildSubmissionProvenance,
  computeTypedRatioPct,
  createInitialProvenanceMetrics,
  formatDurationCompact,
  type GranularShareToggles,
  type LiveProvenanceMetrics,
} from '@/lib/provenance/tracker';

interface WorkspaceDocEditorProps {
  workspaceId: string;
  defaultTitle: string;
  independentLocked: boolean;
  onToggleIndependentLock: (locked: boolean) => void;
  onRequestSignIn: () => void;
  onClose?: () => void;
}

export function WorkspaceDocEditor({
  workspaceId,
  defaultTitle,
  independentLocked,
  onToggleIndependentLock,
  onRequestSignIn,
  onClose,
}: WorkspaceDocEditorProps) {
  const { user, getAuthHeaders } = useAuth();
  const { locale } = useAccessibility();
  const isJa = locale === 'ja';

  const storageKey = `pears_workspace_doc_v1_${workspaceId}`;

  const [docTitle, setDocTitle] = useState(defaultTitle || (isJa ? '無題のドキュメント' : 'Untitled Document'));
  const [courseLabel, setCourseLabel] = useState('');
  const [metrics, setMetrics] = useState<LiveProvenanceMetrics>(() =>
    createInitialProvenanceMetrics()
  );
  const [shareDrawerOpen, setShareDrawerOpen] = useState(false);
  const [shareReceipt, setShareReceipt] = useState(true);
  const [sharedFields, setSharedFields] = useState<GranularShareToggles>({
    aiCompliance: true,
    activeTime: true,
    typingRatio: true,
    revisionTimeline: true,
  });

  const [publishingLink, setPublishingLink] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareError, setShareError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [savedCheckpointToast, setSavedCheckpointToast] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  const lastActivityRef = useRef<number>(Date.now());
  const lastTextLenRef = useRef<number>(0);
  const lastSnapTimeRef = useRef<number>(Date.now());
  const lastSnapLenRef = useRef<number>(0);
  const restoredRef = useRef(false);

  const captureSnapshot = (plainText: string, force = false) => {
    const trimmed = plainText.trim();
    if (!trimmed) return;
    const now = Date.now();
    const elapsed = now - lastSnapTimeRef.current;
    const delta = Math.abs(trimmed.length - lastSnapLenRef.current);
    if (!force && elapsed < 45000 && delta < 90) return;

    lastSnapTimeRef.current = now;
    lastSnapLenRef.current = trimmed.length;
    setMetrics((prev) => ({
      ...prev,
      snapshots: [
        ...prev.snapshots.slice(-23),
        {
          atIso: new Date(now).toISOString(),
          elapsedSec: prev.activeSeconds,
          charCount: trimmed.length,
          preview: trimmed.slice(0, 2800),
        },
      ],
    }));
    if (force) {
      setSavedCheckpointToast(true);
      setTimeout(() => setSavedCheckpointToast(false), 1800);
    }
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: isJa
          ? 'ここから静かに書き始めましょう。見出し・箇条書き・コードブロックが使え、作成プロセス履歴が自動でローカル保存されます…'
          : 'Start writing calmly here. Headings, lists, quotes, and code blocks are ready — your draft and process checkpoints auto-save locally…',
      }),
    ],
    content: '',
    editorProps: {
      attributes: {
        class: 'pears-tiptap min-h-[360px] px-1 py-2 text-base',
      },
      handlePaste: (_view, event) => {
        const pasted = event.clipboardData?.getData('text/plain') || '';
        if (pasted) {
          lastActivityRef.current = Date.now();
          const len = pasted.length;
          setMetrics((prev) => ({
            ...prev,
            typedChars: Math.max(0, prev.typedChars - len),
            pastedChars: prev.pastedChars + len,
            pasteEventsCount: prev.pasteEventsCount + 1,
            largePasteCount: len >= 120 ? prev.largePasteCount + 1 : prev.largePasteCount,
          }));
        }
        return false; // Let ProseMirror handle normal paste insertion
      },
    },
    onUpdate: ({ editor: ed }) => {
      const plain = ed.getText();
      const html = ed.getHTML();
      const diff = plain.length - lastTextLenRef.current;
      lastTextLenRef.current = plain.length;
      lastActivityRef.current = Date.now();

      setCharCount(plain.length);
      setWordCount(plain.trim().split(/\s+/).filter(Boolean).length);

      if (restoredRef.current) {
        setMetrics((prev) => ({
          ...prev,
          editEventsCount: prev.editEventsCount + 1,
          typedChars: diff > 0 ? prev.typedChars + diff : prev.typedChars,
          deletedChars: diff < 0 ? prev.deletedChars + Math.abs(diff) : prev.deletedChars,
        }));
        captureSnapshot(plain, false);
      }

      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            docTitle,
            courseLabel,
            html,
            plain,
          })
        );
      } catch {
        // Ignore quota errors
      }
    },
  });

  // Restore saved doc + provenance metrics once editor mounts
  useEffect(() => {
    if (!editor || restoredRef.current) return;
    try {
      const savedDoc = localStorage.getItem(storageKey);
      const savedProv = localStorage.getItem(`${storageKey}_prov`);
      if (savedDoc) {
        const parsed = JSON.parse(savedDoc) as {
          docTitle?: string;
          courseLabel?: string;
          html?: string;
          plain?: string;
        };
        if (parsed.docTitle) setDocTitle(parsed.docTitle);
        if (parsed.courseLabel) setCourseLabel(parsed.courseLabel);
        if (parsed.html) {
          editor.commands.setContent(parsed.html);
          const p = editor.getText();
          lastTextLenRef.current = p.length;
          lastSnapLenRef.current = p.length;
          setCharCount(p.length);
          setWordCount(p.trim().split(/\s+/).filter(Boolean).length);
        }
      }
      if (savedProv) {
        const parsedProv = JSON.parse(savedProv) as LiveProvenanceMetrics;
        setMetrics({
          ...parsedProv,
          sessionCount: (parsedProv.sessionCount || 1) + 1,
        });
      }
    } catch {
      // Ignore corrupt draft
    } finally {
      restoredRef.current = true;
    }
  }, [editor, storageKey]);

  // Persist provenance metrics locally
  useEffect(() => {
    if (!restoredRef.current) return;
    try {
      localStorage.setItem(`${storageKey}_prov`, JSON.stringify(metrics));
    } catch {
      // Ignore
    }
  }, [metrics, storageKey]);

  // Active authoring clock (pauses automatically after 45s idle)
  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() - lastActivityRef.current <= 45000) {
        setMetrics((prev) => ({ ...prev, activeSeconds: prev.activeSeconds + 1 }));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const typedPct = computeTypedRatioPct(metrics.typedChars, metrics.pastedChars);

  const handleMintVerifiableLink = async () => {
    if (!editor) return;
    if (!user) {
      onRequestSignIn();
      return;
    }
    const plainText = editor.getText().trim();
    if (!plainText) return;

    setPublishingLink(true);
    setShareError('');
    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        onRequestSignIn();
        return;
      }

      const provenance = await buildSubmissionProvenance({
        assignmentId: workspaceId,
        content: plainText,
        aiPolicy: independentLocked ? 'no_ai' : 'accessibility_only',
        shareReceipt,
        sharedFields,
        metrics,
      });

      const res = await fetch('/api/docs/share', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: docTitle.trim() || defaultTitle,
          authorLabel: user.displayName || user.email?.split('@')[0] || 'Student',
          courseLabel: courseLabel.trim(),
          htmlContent: editor.getHTML(),
          plainText,
          provenance,
        }),
      });
      const data = (await res.json()) as { verifyPath?: string; error?: string };
      if (!res.ok || !data.verifyPath) {
        throw new Error(data.error || 'Could not create verifiable share link.');
      }
      setShareUrl(`${window.location.origin}${data.verifyPath}`);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Unable to create share link.');
    } finally {
      setPublishingLink(false);
    }
  };

  const handleExportWordDoc = async () => {
    if (!editor) return;
    const plain = editor.getText().trim();
    const prov = await buildSubmissionProvenance({
      assignmentId: workspaceId,
      content: plain,
      aiPolicy: independentLocked ? 'no_ai' : 'accessibility_only',
      shareReceipt,
      sharedFields,
      metrics,
    });

    const provFooter = prov
      ? `<hr style="margin-top:32px;border:none;border-top:1px solid #d1d5db;" />
         <div style="font-family:sans-serif;font-size:12px;color:#374151;margin-top:16px;">
           <strong>Pears Authorship Provenance Certificate</strong><br/>
           Mode: ${prov.studioEnforcedNoAi ? 'Verified Independent (No Generative AI)' : 'Calm Writing Studio (0 Generative AI)'}<br/>
           ${prov.activeSeconds !== undefined ? `Active Authoring Time: ${formatDurationCompact(prov.activeSeconds, false)} (${prov.sessionCount || 1} sessions)<br/>` : ''}
           ${prov.typedChars !== undefined ? `Typed vs. Pasted: ${computeTypedRatioPct(prov.typedChars, prov.pastedChars)}% typed incrementally<br/>` : ''}
           ${prov.snapshots ? `Revision Checkpoints Captured: ${prov.snapshots.length}<br/>` : ''}
           ${prov.integrityHash ? `Verification Digest: <code>${prov.integrityHash}</code>` : ''}
         </div>`
      : '';

    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${docTitle}</title></head><body style="font-family:Inter,Arial,sans-serif;line-height:1.7;max-width:720px;margin:40px auto;color:#111827;"><h1>${docTitle}</h1>${editor.getHTML()}${provFooter}</body></html>`;
    const blob = new Blob([fullHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'pears-document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintWithCertificate = async () => {
    if (!editor) return;
    const win = window.open('', '_blank', 'width=860,height=900');
    if (!win) return;
    const plain = editor.getText().trim();
    const prov = await buildSubmissionProvenance({
      assignmentId: workspaceId,
      content: plain,
      aiPolicy: independentLocked ? 'no_ai' : 'accessibility_only',
      shareReceipt,
      sharedFields,
      metrics,
    });
    const cert = prov
      ? `<section style="margin-top:32px;padding:16px;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;font-size:12px;">
          <strong>Pears Authorship Provenance Receipt</strong>
          <p style="margin:6px 0 0;">Policy: ${prov.studioEnforcedNoAi ? 'Verified Independent (No AI)' : '0 Generative AI Calls'} · Active Time: ${formatDurationCompact(prov.activeSeconds || 0, isJa)} · Typed: ${computeTypedRatioPct(prov.typedChars, prov.pastedChars)}% · Checkpoints: ${prov.snapshots?.length || 0}</p>
          <p style="margin:4px 0 0;font-family:monospace;font-size:11px;color:#6b7280;">Digest: ${prov.integrityHash || ''}</p>
        </section>`
      : '';
    win.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${docTitle}</title><style>body{font-family:Inter,system-ui,sans-serif;line-height:1.7;max-width:740px;margin:40px auto;padding:0 24px;color:#111827;} pre{background:#f3f4f6;padding:12px;border-radius:8px;overflow:auto;}</style></head><body><h1>${docTitle}</h1>${editor.getHTML()}${cert}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  if (!editor) {
    return (
      <div className="flex h-full items-center justify-center pears-bg text-xs pears-text-muted">
        {isJa ? 'エディタを準備中…' : 'Preparing calm document studio…'}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden pears-bg pears-text">
      {/* Subtle Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pears-border pears-surface px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            {
              icon: Heading1,
              label: 'H1',
              active: editor.isActive('heading', { level: 1 }),
              run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
            },
            {
              icon: Heading2,
              label: 'H2',
              active: editor.isActive('heading', { level: 2 }),
              run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
            },
            {
              icon: Bold,
              label: 'Bold',
              active: editor.isActive('bold'),
              run: () => editor.chain().focus().toggleBold().run(),
            },
            {
              icon: Italic,
              label: 'Italic',
              active: editor.isActive('italic'),
              run: () => editor.chain().focus().toggleItalic().run(),
            },
            {
              icon: List,
              label: 'Bullet list',
              active: editor.isActive('bulletList'),
              run: () => editor.chain().focus().toggleBulletList().run(),
            },
            {
              icon: ListOrdered,
              label: 'Ordered list',
              active: editor.isActive('orderedList'),
              run: () => editor.chain().focus().toggleOrderedList().run(),
            },
            {
              icon: Quote,
              label: 'Quote',
              active: editor.isActive('blockquote'),
              run: () => editor.chain().focus().toggleBlockquote().run(),
            },
            {
              icon: Code,
              label: 'Code block',
              active: editor.isActive('codeBlock'),
              run: () => editor.chain().focus().toggleCodeBlock().run(),
            },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                title={btn.label}
                aria-label={btn.label}
                onClick={btn.run}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  btn.active
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-transparent pears-text-body hover:pears-card hover:pears-border'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

          <span className="mx-1 h-4 w-px bg-gray-300/60" />

          <button
            type="button"
            title="Undo"
            aria-label="Undo"
            onClick={() => editor.chain().focus().undo().run()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg pears-text-muted hover:pears-card"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Redo"
            aria-label="Redo"
            onClick={() => editor.chain().focus().redo().run()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg pears-text-muted hover:pears-card"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Independent Work Lock (No AI Verification) */}
          <button
            type="button"
            onClick={() => onToggleIndependentLock(!independentLocked)}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              independentLocked
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'pears-border pears-card pears-text-body hover:border-gray-900'
            }`}
          >
            {independentLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>
              {independentLocked
                ? isJa
                  ? '独立作成ロック中 (AIオフ)'
                  : 'Independent Mode (No AI)'
                : isJa
                  ? 'AIオフで証明作成'
                  : 'Lock No-AI Proof'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => captureSnapshot(editor.getText(), true)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1 text-xs font-medium pears-text hover:border-gray-900"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {savedCheckpointToast
                ? isJa
                  ? '記録済'
                  : 'Saved'
                : `${metrics.snapshots.length}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShareDrawerOpen((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1 text-xs font-medium text-white hover:bg-gray-800"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{isJa ? '教員に共有・証明' : 'Share & Provenance'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document editor"
              className="rounded-lg p-1.5 pears-text-muted hover:pears-card"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Share & Granular Provenance Panel */}
      {shareDrawerOpen && (
        <div className="border-b pears-border pears-surface px-5 py-4 text-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold pears-text">
                {isJa
                  ? '教員へドキュメントと作成プロセス証明を共有（Pears未導入の教員にも共有可能）'
                  : 'Share Document & Authorship Provenance With Any Lecturer'}
              </p>
              <p className="mt-0.5 text-xs pears-text-muted">
                {isJa
                  ? '教員がPearsを使っていなくても、閲覧専用の検証リンクやWord(.doc)・PDF証明書で本人作成を明確に証明できます。'
                  : 'Works even if your lecturer is not on Pears yet — mint a read-only verification link with revision replay or export a Word/PDF certificate.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShareDrawerOpen(false)}
              className="rounded-md p-1 pears-text-muted hover:pears-card"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={courseLabel}
              onChange={(e) => setCourseLabel(e.target.value)}
              placeholder={isJa ? '科目コード（任意・例: COMP 204）' : 'Module / Course code (optional, e.g. COMP 204)'}
              className="rounded-lg border pears-border pears-bg px-3 py-1.5 text-xs pears-text"
            />
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border pears-border pears-card px-3 py-1.5">
              <input
                type="checkbox"
                checked={shareReceipt}
                onChange={(e) => setShareReceipt(e.target.checked)}
                className="h-4 w-4 accent-gray-900"
              />
              <span className="font-medium pears-text">
                {isJa ? '作成プロセス証明レシートを添付' : 'Attach Granular Provenance Receipt'}
              </span>
            </label>
          </div>

          {shareReceipt && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { key: 'aiCompliance' as const, icon: ShieldCheck, label: isJa ? 'AI不使用ログ' : 'AI Policy Log' },
                { key: 'activeTime' as const, icon: Clock, label: formatDurationCompact(metrics.activeSeconds, isJa) },
                { key: 'typingRatio' as const, icon: Keyboard, label: `${typedPct}% ${isJa ? '手入力' : 'typed'}` },
                { key: 'revisionTimeline' as const, icon: History, label: `${Math.max(1, metrics.snapshots.length)} ${isJa ? '履歴' : 'checkpoints'}` },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      sharedFields[item.key] ? 'border-gray-900 pears-card pears-text' : 'pears-border opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sharedFields[item.key]}
                      onChange={(e) =>
                        setSharedFields((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 accent-gray-900"
                    />
                    <Icon className="h-3.5 w-3.5 flex-shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={publishingLink || charCount === 0}
              onClick={() => void handleMintVerifiableLink()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-45"
            >
              <Share2 className="h-3.5 w-3.5" />
              {publishingLink
                ? isJa
                  ? '共有リンク作成中…'
                  : 'Creating Verification Link…'
                : isJa
                  ? '教員用 検証リンクを発行'
                  : 'Create Lecturer Verification Link'}
            </button>

            <button
              type="button"
              disabled={charCount === 0}
              onClick={() => void handleExportWordDoc()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border pears-border pears-card px-3.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              {isJa ? 'Word (.doc) 書き出し' : 'Export .doc'}
            </button>

            <button
              type="button"
              disabled={charCount === 0}
              onClick={() => void handlePrintWithCertificate()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border pears-border pears-card px-3.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900 disabled:opacity-45"
            >
              <Printer className="h-3.5 w-3.5" />
              {isJa ? 'PDF証明書を印刷' : 'Print / PDF Certificate'}
            </button>
          </div>

          {shareError && <p className="text-xs text-rose-600">{shareError}</p>}

          {shareUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-950">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-emerald-800">
                  {isJa ? '教員用 検証リンクが発行されました' : 'Verifiable Lecturer Link Ready'}
                </p>
                <p className="truncate font-mono text-[11px]">{shareUrl}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-1.5 text-[11px] font-medium text-white"
                >
                  {copiedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedUrl ? (isJa ? 'コピー済' : 'Copied') : isJa ? 'コピー' : 'Copy'}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-900"
                >
                  <ExternalLink className="h-3 w-3" />
                  {isJa ? '開く' : 'Open'}
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Distraction-Free Open-Source Document Canvas */}
      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-10">
        <div className="mx-auto max-w-2xl space-y-4">
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            aria-label={isJa ? 'ドキュメントタイトル' : 'Document title'}
            placeholder={isJa ? 'タイトルを入力…' : 'Document title…'}
            className="w-full bg-transparent text-2xl font-semibold tracking-tight pears-text placeholder:opacity-40 focus:outline-none sm:text-3xl"
          />
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Quiet Bottom Telemetry Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pears-border pears-surface px-4 py-2 font-mono text-[11px] pears-text-muted">
        <div className="flex items-center gap-3">
          <span>
            {wordCount} {isJa ? '語' : 'words'} · {charCount} {isJa ? '文字' : 'chars'}
          </span>
          <span>·</span>
          <span>
            {formatDurationCompact(metrics.activeSeconds, isJa)} ({metrics.sessionCount}x)
          </span>
          <span>·</span>
          <span>
            {typedPct}% {isJa ? '手入力' : 'typed'}
          </span>
        </div>
        <span>
          {independentLocked
            ? isJa
              ? '独立作成モード（生成AIオフ）'
              : 'Independent Mode · 0 Generative AI'
            : isJa
              ? 'ローカル自動保存中'
              : 'Open-Source Tiptap Studio · Auto-saved'}
        </span>
      </div>
    </div>
  );
}
