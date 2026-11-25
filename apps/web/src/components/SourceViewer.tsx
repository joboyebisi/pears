'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileText, Play, Volume2, Image as ImageIcon } from 'lucide-react';
import {
  getLocalAudioBlob,
  getLocalFileBlob,
  type StoredWorkspaceSession,
} from '@/lib/storage/local-vault';

export interface SourceJumpTarget {
  seconds?: number;
  page?: number;
  nonce: number;
}

function extractYoutubeId(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.replace('/', '').slice(0, 11) || null;
    if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
      return u.pathname.split('/')[2]?.slice(0, 11) || null;
    }
    return u.searchParams.get('v')?.slice(0, 11) || null;
  } catch {
    return null;
  }
}

interface SourceViewerProps {
  session: StoredWorkspaceSession;
  expanded: boolean;
  jumpTarget?: SourceJumpTarget | null;
}

export function SourceViewer({ session, expanded, jumpTarget }: SourceViewerProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string>(session.localFileMime || '');
  const [showTranscript, setShowTranscript] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const youtubeId = session.youtubeVideoId || extractYoutubeId(session.sourceUrl);

  // Seek recorded audio when a timestamp citation is clicked
  useEffect(() => {
    if (jumpTarget?.seconds !== undefined && audioRef.current) {
      audioRef.current.currentTime = jumpTarget.seconds;
      void audioRef.current.play().catch(() => {});
    }
  }, [jumpTarget]);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    async function loadMedia() {
      if (session.sourceType === 'live_recording') {
        const audio = await getLocalAudioBlob(session.noteId || session.id);
        if (audio && active) {
          createdUrl = URL.createObjectURL(audio);
          setObjectUrl(createdUrl);
          setFileMime(audio.type || 'audio/webm');
        }
        return;
      }

      if (session.hasLocalFile || session.sourceType === 'pdf' || session.sourceType === 'video_upload' || session.sourceType === 'image') {
        const stored = await getLocalFileBlob(session.id);
        if (stored && active) {
          createdUrl = URL.createObjectURL(stored.blob);
          setObjectUrl(createdUrl);
          setFileMime(stored.mimeType);
        }
      }
    }

    void loadMedia();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [session.id, session.noteId, session.sourceType, session.hasLocalFile]);

  // 1. Native YouTube Video Player (supports exact citation timestamp jump)
  if (session.sourceType === 'youtube' && youtubeId) {
    const startParam =
      jumpTarget?.seconds !== undefined
        ? `&start=${Math.max(0, Math.floor(jumpTarget.seconds))}&autoplay=1`
        : '';
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="overflow-hidden rounded-xl border pears-border bg-black">
          <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
            <iframe
              key={`${youtubeId}_${jumpTarget?.nonce ?? 0}`}
              title={session.title}
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0&modestbranding=1${startParam}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pears-text-muted">
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="inline-flex items-center gap-1.5 font-medium pears-text-body hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            {showTranscript ? 'Hide extracted notes' : 'Show extracted transcript'}
          </button>
          {session.sourceUrl && (
            <a
              href={session.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:underline"
            >
              YouTube <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {showTranscript && (
          <div className="flex-1 overflow-y-auto rounded-xl border pears-border pears-surface p-4 text-xs leading-relaxed pears-text-body whitespace-pre-wrap">
            {session.content}
          </div>
        )}
      </div>
    );
  }

  // 2. Native PDF Reader + Accessible Extracted Text Toggle (Expandable for comfortable reading)
  if (session.sourceType === 'pdf') {
    const activePage = jumpTarget?.page ?? 1;
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pears-text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium pears-text">
            <FileText className="h-3.5 w-3.5" />
            <span className="truncate max-w-[220px]">
              {session.localFileName || `${session.title}.pdf`}
            </span>
            {jumpTarget?.page && (
              <span className="rounded border pears-border pears-surface px-1.5 py-0.5 font-mono text-[10px]">
                p. {activePage}
              </span>
            )}
          </span>
          <div className="flex items-center gap-3">
            {objectUrl && (
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                className="font-medium pears-text-body hover:underline"
              >
                {showTranscript ? 'Show PDF view' : 'Readable text'}
              </button>
            )}
            {objectUrl && (
              <a
                href={`${objectUrl}#page=${activePage}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
              >
                Open PDF tab <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {objectUrl && !showTranscript ? (
          <iframe
            key={`${session.id}_pdf_${activePage}_${jumpTarget?.nonce ?? 0}`}
            title={session.title}
            src={`${objectUrl}#page=${activePage}&view=FitH`}
            className={`w-full flex-1 rounded-xl border pears-border bg-white ${
              expanded ? 'min-h-[72vh]' : 'min-h-[420px]'
            }`}
          />
        ) : (
          <div className="flex-1 overflow-y-auto rounded-xl border pears-border pears-surface p-4 text-xs leading-relaxed pears-text-body whitespace-pre-wrap">
            {session.content}
          </div>
        )}
      </div>
    );
  }

  // 3. Uploaded Video Player
  if (session.sourceType === 'video_upload' && objectUrl) {
    return (
      <div className="flex h-full flex-col gap-3">
        <video controls src={objectUrl} className="w-full rounded-xl border pears-border bg-black" />
        <p className="inline-flex items-center gap-1.5 text-xs pears-text-muted">
          <Play className="h-3.5 w-3.5" /> {session.localFileName || session.title}
        </p>
      </div>
    );
  }

  // 4. Uploaded Image / Whiteboard Photo
  if (session.sourceType === 'image' && objectUrl) {
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="overflow-hidden rounded-xl border pears-border pears-surface p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={objectUrl}
            alt={session.title}
            className="max-h-[65vh] w-full rounded-lg object-contain"
          />
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs pears-text-muted">
          <ImageIcon className="h-3.5 w-3.5" /> {session.localFileName || session.title}
        </p>
      </div>
    );
  }

  // 5. Live Recorded Lecture Audio + Transcript
  if (session.sourceType === 'live_recording') {
    return (
      <div className="flex h-full flex-col gap-3">
        {objectUrl && (
          <div className="rounded-xl border pears-border pears-surface p-3">
            <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium pears-text">
              <Volume2 className="h-3.5 w-3.5" /> Recorded Lecture Audio ({fileMime || 'audio'})
            </p>
            <audio ref={audioRef} controls src={objectUrl} className="h-9 w-full" />
          </div>
        )}
        <div className="flex-1 overflow-y-auto rounded-xl border pears-border pears-surface p-4 text-xs leading-relaxed pears-text-body whitespace-pre-wrap">
          {session.content}
        </div>
      </div>
    );
  }

  // 6. Plain Text / Reading / Assignment Source
  return (
    <div className="h-full overflow-y-auto rounded-xl border pears-border pears-surface p-4 text-sm leading-relaxed pears-text-body whitespace-pre-wrap">
      {session.content}
    </div>
  );
}
