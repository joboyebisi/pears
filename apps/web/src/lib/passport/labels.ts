import type { OutputFormat, PassportAdjustmentId } from '@pears/shared';

export const ADJUSTMENT_META: Record<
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

export const PASSPORT_FORMAT_OPTIONS: Array<{ id: OutputFormat; en: string; ja: string }> = [
  { id: 'steps', en: 'Step-by-Step Guides', ja: '手順解説' },
  { id: 'table', en: 'Comparison Tables', ja: '比較表' },
  { id: 'bullets', en: 'Concise Bullets', ja: '簡潔な箇条書き' },
  { id: 'diagram', en: 'Visual Diagrams', ja: '図解・フローチャート' },
  { id: 'tasks', en: 'Micro-Task Breakdowns', ja: 'マイクロタスク分解' },
  { id: 'audio', en: 'Calm Spoken Audio', ja: '音声解説' },
];
