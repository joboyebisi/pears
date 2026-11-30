'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Mic,
  Square,
  Pause,
  Play,
  Bookmark,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  estimateTokenCount,
  type InferenceSource,
  type LocalNote,
  type LostTrackMarker,
} from '@pears/shared';
import { summarizeLiveLectureChunk } from '@/lib/ai/agent-harness';
import {
  saveGuestFileBlob,
  saveGuestWorkspaceSession,
  saveLocalAudioBlob,
  saveLocalNote,
  saveWorkspaceSession,
  syncNoteToCloud,
} from '@/lib/storage/local-vault';
import { useAuth } from '@/lib/firebase/auth-context';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function LiveRecorder({ onSaved }: { onSaved?: (note: LocalNote) => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const { locale, effectiveAiLanguage, copy } = useAccessibility();

  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'saved'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [rollingBullets, setRollingBullets] = useState<string[]>([]);
  const [lostTrackMarkers, setLostTrackMarkers] = useState<LostTrackMarker[]>([]);
  const [inferenceSource, setInferenceSource] = useState<InferenceSource>('on_device');
  const [statusNote, setStatusNote] = useState('');
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [recapLoading, setRecapLoading] = useState(false);
  const [showLiveText, setShowLiveText] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSummarizedIdxRef = useRef(0);
  const statusRef = useRef(status);
  statusRef.current = status;

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (status !== 'recording') return;
    const unsummarized = transcript.slice(lastSummarizedIdxRef.current).trim();
    const hasCjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(unsummarized);
    const enoughText = hasCjk
      ? unsummarized.length >= 90
      : unsummarized.split(/\s+/).length >= 35;
    if (!enoughText) return;

    lastSummarizedIdxRef.current = transcript.length;
    void summarizeLiveLectureChunk(unsummarized, false, effectiveAiLanguage).then((res) => {
      if (res.bullets.length) {
        setRollingBullets((prev) => [...prev, ...res.bullets].slice(-10));
        setInferenceSource(res.inferenceSource);
      }
    });
  }, [transcript, status, effectiveAiLanguage]);

  const stopTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      speechRef.current?.stop();
    } catch {
      // ignore
    }
    speechRef.current = null;
  };

  const startRecording = async () => {
    setStatusNote('');
    setSavedNoteId(null);
    setElapsedSec(0);
    setTranscript('');
    setRollingBullets([]);
    setLostTrackMarkers([]);
    audioChunksRef.current = [];
    lastSummarizedIdxRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) audioChunksRef.current.push(evt.data);
      };
      recorder.start(2000);
      mediaRecorderRef.current = recorder;
    } catch {
      setShowLiveText(true);
      setStatusNote(copy.recorder.micBlocked);
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = locale === 'ja' ? 'ja-JP' : 'en-US';
        recognition.onresult = (event) => {
          let finalAppend = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) finalAppend += `${res[0].transcript.trim()} `;
            else interim += res[0].transcript;
          }
          if (finalAppend) setTranscript((prev) => `${prev}${finalAppend}`);
          setInterimText(interim);
        };
        recognition.onend = () => {
          if (statusRef.current === 'recording') {
            try {
              recognition.start();
            } catch {
              // ignore
            }
          }
        };
        recognition.start();
        speechRef.current = recognition;
      } catch {
        // ignore
      }
    }

    setStatus('recording');
    timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
  };

  const togglePause = () => {
    if (status === 'recording') {
      mediaRecorderRef.current?.pause();
      try {
        speechRef.current?.stop();
      } catch {
        // ignore
      }
      if (timerRef.current) clearInterval(timerRef.current);
      setStatus('paused');
    } else if (status === 'paused') {
      mediaRecorderRef.current?.resume();
      try {
        speechRef.current?.start();
      } catch {
        // ignore
      }
      timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
      setStatus('recording');
    }
  };

  const handleLostTrack = useCallback(async () => {
    setRecapLoading(true);
    const recentChunk =
      `${transcript} ${interimText}`.trim().slice(-600) ||
      (locale === 'ja'
        ? 'タイムスタンプを記録しました。次の発言内容を要約します。'
        : 'Timestamp marked — recap will summarize your next spoken notes.');
    const res = await summarizeLiveLectureChunk(recentChunk, true, effectiveAiLanguage);
    const marker: LostTrackMarker = {
      id: `lt_${Date.now().toString(36)}`,
      timestampSec: elapsedSec,
      snippet: recentChunk.slice(-160),
      catchUpSummary: res.bullets.join(' '),
      createdAt: new Date().toISOString(),
    };
    setLostTrackMarkers((prev) => [marker, ...prev]);
    setInferenceSource(res.inferenceSource);
    setRecapLoading(false);
  }, [elapsedSec, interimText, transcript, effectiveAiLanguage, locale]);

  const stopAndSave = async () => {
    stopTracks();

    let audioBlob: Blob | null = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      const rec = mediaRecorderRef.current;
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        rec.stop();
        rec.stream.getTracks().forEach((t) => t.stop());
      });
      if (audioChunksRef.current.length > 0) {
        audioBlob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
      }
    }
    mediaRecorderRef.current = null;

    const fullText = `${transcript} ${interimText}`.trim();
    const noteId = `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const finalTitle = `${copy.recorder.lectureTitlePrefix} — ${new Date().toLocaleDateString(
      locale === 'ja' ? 'ja-JP' : 'en-US',
      {
        month: 'short',
        day: 'numeric',
      }
    )}`;

    let finalBullets = rollingBullets;
    let finalSource = inferenceSource;
    if (fullText && finalBullets.length === 0) {
      const res = await summarizeLiveLectureChunk(fullText.slice(0, 4000), false, effectiveAiLanguage);
      finalBullets = res.bullets;
      finalSource = res.inferenceSource;
    }

    const note: LocalNote = {
      id: noteId,
      title: finalTitle,
      sourceType: 'live_recording',
      courseTag: 'Lecture',
      capturedOn: 'web',
      sourceUrl: '',
      durationSeconds: elapsedSec,
      transcriptText: fullText || 'Audio lecture saved locally to your Notes Vault.',
      segments: [],
      summaryHeadline: finalBullets[0] || finalTitle,
      summaryBullets: finalBullets,
      keyTerms: [],
      lostTrackMarkers,
      hasLocalAudio: Boolean(audioBlob),
      syncStatus: 'local_only',
      tokenCountEstimate: estimateTokenCount(fullText),
      lastInferenceSource: finalSource,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const wsSession = {
      id: noteId,
      noteId,
      title: note.title,
      sourceType: 'live_recording' as const,
      content: note.transcriptText,
      messages: [],
      artifacts: [],
      updatedAt: nowIso,
    };

    if (!user) {
      // Guest Mode: open ephemeral session; signing in saves it permanently
      if (audioBlob) saveGuestFileBlob(noteId, audioBlob, `${note.title}.webm`);
      saveGuestWorkspaceSession(wsSession);
    } else {
      await saveLocalNote(note);
      if (audioBlob) {
        await saveLocalAudioBlob(noteId, audioBlob);
      }
      await saveWorkspaceSession(wsSession);
      void syncNoteToCloud(note);
    }

    setSavedNoteId(noteId);
    setStatus('saved');
    if (user) onSaved?.(note);
  };

  useEffect(() => {
    return () => {
      stopTracks();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return (
    <div className="space-y-4 py-2">
      {/* Ultra-Clean Centered Minimal Recorder */}
      <div className="flex flex-col items-center text-center">
        <div
          className={`mb-3 flex h-14 w-14 items-center justify-center rounded-full border transition-colors ${
            status === 'recording'
              ? 'border-red-200 bg-red-50 text-red-600'
              : 'pears-border pears-surface pears-text'
          }`}
        >
          <Mic className="h-5 w-5" />
        </div>

        <p className="font-mono text-2xl font-medium tracking-tight pears-text">
          {formatDuration(elapsedSec)}
        </p>
        <p className="mt-1 text-xs pears-text-muted">
          {status === 'recording'
            ? copy.recorder.recordingPrivately
            : status === 'paused'
              ? copy.recorder.paused
              : status === 'saved'
                ? copy.recorder.savedToVault
                : copy.recorder.idleHint}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {status === 'idle' || status === 'saved' ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-gray-800"
            >
              <Mic className="h-3.5 w-3.5" />
              {copy.recorder.startRecording}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-1.5 rounded-xl border pears-border pears-bg px-4 py-2 text-xs font-medium pears-text-body hover:opacity-80"
              >
                {status === 'recording' ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> {copy.recorder.pause}
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> {copy.recorder.resume}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleLostTrack()}
                disabled={recapLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <Bookmark className="h-3.5 w-3.5" />
                {recapLoading ? copy.recorder.recapping : copy.recorder.iLostTrack}
              </button>

              <button
                type="button"
                onClick={() => void stopAndSave()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-800"
              >
                <Square className="h-3 w-3 fill-current" />
                {copy.recorder.saveNote}
              </button>
            </>
          )}
        </div>
      </div>

      {statusNote && <p className="text-center text-xs text-amber-700">{statusNote}</p>}

      {/* Instant Saved Action */}
      {status === 'saved' && savedNoteId && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-emerald-950">
          <div className="flex items-center gap-2 text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{copy.recorder.savedLocally}</span>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/app/workspace/${encodeURIComponent(savedNoteId)}`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
          >
            {copy.recorder.openWorkspace} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Lost-Track Instant Catch-Up Strip */}
      {lostTrackMarkers.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950">
          <p className="font-semibold text-amber-800">{copy.recorder.quickCatchUp}</p>
          {lostTrackMarkers.slice(0, 2).map((m) => (
            <p key={m.id}>
              <span className="mr-2 font-mono text-[10px] font-semibold text-amber-700">
                {formatDuration(m.timestampSec)}
              </span>
              {m.catchUpSummary}
            </p>
          ))}
        </div>
      )}

      {/* Quiet Collapsible Live Notes / Transcript (Only visible once recording or toggled) */}
      {(status !== 'idle' || transcript.length > 0) && (
        <div className="border-t pears-border pt-3">
          <button
            type="button"
            onClick={() => setShowLiveText((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium pears-text-muted hover:opacity-100"
          >
            <span>
              {copy.recorder.liveNotesTranscript}
              {rollingBullets.length > 0 ? copy.recorder.keyPoints(rollingBullets.length) : ''}
            </span>
            {showLiveText ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showLiveText && (
            <div className="mt-3 space-y-3">
              {rollingBullets.length > 0 && (
                <ul className="space-y-1 rounded-xl border pears-border pears-surface p-3 text-xs pears-text-body">
                  {rollingBullets.map((b, i) => (
                    <li key={i}>• {b}</li>
                  ))}
                </ul>
              )}
              <textarea
                rows={4}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder={copy.recorder.transcriptPlaceholder}
                className="w-full resize-none rounded-xl border pears-border pears-bg p-3 text-xs leading-relaxed pears-text focus:border-gray-900 focus:outline-none"
              />
              {interimText && <p className="text-[11px] italic pears-text-muted">{interimText}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
