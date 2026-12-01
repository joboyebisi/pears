import type { AppLocale, OutputFormat, ReadingLevel } from '@pears/shared';

export interface PearsCopy {
  nav: {
    courses: string;
    notes: string;
    passport: string;
    signIn: string;
    signOut: string;
    sensory: string;
    studentFallback: string;
  };
  home: {
    nanoBadge: string;
    cloudBadge: string;
    title: string;
    subtitle: string;
    tabCapture: string;
    tabRecord: string;
    placeholder: string;
    uploadFile: string;
    readingFile: string;
    start: string;
    opening: string;
    analyzingYoutube: string;
    extractingPdf: string;
    recentNotes: string;
    allNotes: string;
  };
  recorder: {
    recordingPrivately: string;
    paused: string;
    savedToVault: string;
    idleHint: string;
    startRecording: string;
    pause: string;
    resume: string;
    iLostTrack: string;
    recapping: string;
    saveNote: string;
    savedLocally: string;
    openWorkspace: string;
    quickCatchUp: string;
    liveNotesTranscript: string;
    keyPoints: (n: number) => string;
    transcriptPlaceholder: string;
    micBlocked: string;
    lectureTitlePrefix: string;
  };
  sensory: {
    heading: string;
    subheading: string;
    colorTheme: string;
    themes: { crisp_light: string; warm_paper: string; calm_dark: string };
    typeface: string;
    spacing: string;
    spacings: { normal: string; relaxed: string; wide: string };
    aiLanguage: string;
    aiLanguages: { auto: string; ja: string; en: string };
    furiganaAssist: string;
    readingRuler: string;
    zeroMotion: string;
    briefDefault: string;
    resetDefaults: string;
  };
  workspace: {
    notFound: string;
    notFoundSub: string;
    backHome: string;
    inputBtn: string;
    outputBtn: (n: number) => string;
    save: string;
    saved: string;
    signInToSave: string;
    signInReason: string;
    chatTab: string;
    watchVideo: string;
    readPdf: string;
    audioNotes: string;
    source: string;
    openYoutube: string;
    openPdf: string;
    viewArrow: string;
    readyPromptPrefix: string;
    readyPromptSuffix: string;
    showOutput: string;
    onDevice: string;
    transforming: string;
    chatPlaceholder: string;
    readingLevels: Record<ReadingLevel, string>;
    chips: Record<OutputFormat, string>;
    refinements: {
      shorter: string;
      simpler: string;
      table: string;
      diagram: string;
      listen: string;
    };
    aiOutPrefix: string;
  };
  notes: {
    kicker: string;
    title: string;
    uploadSyllabus: string;
    parsingSyllabus: string;
    recordLecture: string;
    gateTitle: string;
    gateBody: string;
    gateCta: string;
    allFolder: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptySub: string;
    startCapturing: string;
    synced: string;
    local: string;
    open: string;
    audio: string;
    sync: string;
    syncing: string;
    catchUpMarkers: (n: number) => string;
  };
}

export const PEARS_COPY: Record<AppLocale, PearsCopy> = {
  en: {
    nav: {
      courses: 'Courses',
      notes: 'Notes',
      passport: 'Passport',
      signIn: 'Sign in',
      signOut: 'Sign out',
      sensory: 'Sensory',
      studentFallback: 'Student',
    },
    home: {
      nanoBadge: 'On-Device Gemini Nano',
      cloudBadge: 'Hybrid AI · Gemini 3.8',
      title: 'What are we learning today?',
      subtitle:
        'One calm step at a time. Drop a YouTube lecture, PDF, notes, or record live — Pears adapts it to the format that fits your brain.',
      tabCapture: 'Add Material',
      tabRecord: 'Record Live',
      placeholder: 'Paste a YouTube link, reading, or assignment...',
      uploadFile: 'Upload PDF or file',
      readingFile: 'Reading file…',
      start: 'Start',
      opening: 'Opening…',
      analyzingYoutube: 'Analyzing YouTube lecture…',
      extractingPdf: 'Extracting text & pages…',
      recentNotes: 'Recent Notes',
      allNotes: 'All notes →',
    },
    recorder: {
      recordingPrivately: 'Recording privately on this device',
      paused: 'Paused',
      savedToVault: 'Saved to Notes Vault',
      idleHint: 'Captures audio & concise key points offline',
      startRecording: 'Start Recording',
      pause: 'Pause',
      resume: 'Resume',
      iLostTrack: 'I Lost Track',
      recapping: 'Recapping…',
      saveNote: 'Save Note',
      savedLocally: 'Lecture saved locally',
      openWorkspace: 'Open Workspace',
      quickCatchUp: 'Quick Catch-Up',
      liveNotesTranscript: 'Live Notes & Transcript',
      keyPoints: (n) => ` (${n} key points)`,
      transcriptPlaceholder: 'Spoken words appear here — or type quick notes...',
      micBlocked: 'Microphone blocked — type live notes below instead.',
      lectureTitlePrefix: 'Lecture Note',
    },
    sensory: {
      heading: 'Sensory & Reading Comfort',
      subheading: 'Tailor visuals to reduce mental load',
      colorTheme: 'Color Theme',
      themes: {
        crisp_light: 'Crisp Light',
        warm_paper: 'Warm Paper',
        calm_dark: 'Calm Dark',
      },
      typeface: 'Readable Typeface',
      spacing: 'Spacing & Verbosity',
      spacings: { normal: 'Normal', relaxed: 'Relaxed', wide: 'Wide' },
      aiLanguage: 'AI Response Language',
      aiLanguages: { auto: 'Match UI', ja: '日本語', en: 'English' },
      furiganaAssist: 'Furigana for Japanese STEM terms',
      readingRuler: 'Focus Reading Ruler',
      zeroMotion: 'Zero Motion (Calm Mode)',
      briefDefault: 'Brief Summaries Default',
      resetDefaults: 'Reset defaults',
    },
    workspace: {
      notFound: 'Resource not found',
      notFoundSub: 'Drop a YouTube lecture, PDF, or live note on the home screen to start.',
      backHome: 'Back to Home',
      inputBtn: 'Input',
      outputBtn: (n) => `Output (${n})`,
      save: 'Save',
      saved: 'Saved',
      signInToSave: 'Sign in to save',
      signInReason: 'Sign in to save this study session and keep your work across devices.',
      chatTab: 'Chat',
      watchVideo: 'Watch Video',
      readPdf: 'Read PDF',
      audioNotes: 'Audio & Notes',
      source: 'Source',
      openYoutube: 'Open YouTube video player',
      openPdf: 'Open PDF reader',
      viewArrow: 'View →',
      readyPromptPrefix: 'Ready. Choose how you want ',
      readyPromptSuffix: ' transformed:',
      showOutput: 'Show output →',
      onDevice: 'On-Device',
      transforming: 'Transforming cleanly…',
      chatPlaceholder: 'Ask a quick question or pick a format chip…',
      readingLevels: {
        everyday: 'Everyday',
        high_school: 'High School',
        university: 'University',
      },
      chips: {
        bullets: 'Bullets',
        table: 'Table',
        diagram: 'Diagram',
        interactive_3d: 'Interactive 3D',
        steps: 'Step-by-Step',
        tasks: 'Tasks',
        quick_check: 'Quick Check',
        socratic_tutor: 'Socratic Tutor',
        syllabus: 'Syllabus Dates',
        audio: 'Audio',
        visual_explainer: 'Visual Page',
        code: 'Code',
        equation: 'Equation',
      },
      refinements: {
        shorter: 'Shorter',
        simpler: 'Simpler',
        table: 'Table',
        diagram: 'Diagram',
        listen: 'Listen',
      },
      aiOutPrefix: 'AI:',
    },
    notes: {
      kicker: 'Saved Courses & Recordings',
      title: 'Notes Vault',
      uploadSyllabus: 'Upload Syllabus',
      parsingSyllabus: 'Parsing syllabus…',
      recordLecture: 'Record Lecture',
      gateTitle: 'Sign in to save & view your Notes Vault',
      gateBody:
        'You can explore Pears in guest mode anytime, and sign in with Google or Email to organize course folders, extract syllabus calendars, and keep your work synced.',
      gateCta: 'Sign in or Create Account',
      allFolder: 'All',
      searchPlaceholder: 'Search titles, transcripts, or course folders (e.g. BIO 101)...',
      emptyTitle: 'No saved notes in this folder yet',
      emptySub: 'Capture a YouTube lecture, upload a syllabus, or record live to start your course vault.',
      startCapturing: 'Start Capturing',
      synced: 'Synced',
      local: 'Local',
      open: 'Open',
      audio: 'Audio',
      sync: 'Sync',
      syncing: 'Syncing…',
      catchUpMarkers: (n) => `${n} catch-up marker(s)`,
    },
  },
  ja: {
    nav: {
      courses: 'コース',
      notes: 'ノート',
      passport: 'パスポート',
      signIn: 'ログイン',
      signOut: 'ログアウト',
      sensory: '表示設定',
      studentFallback: '学生',
    },
    home: {
      nanoBadge: '端末内 Gemini Nano',
      cloudBadge: 'ハイブリッドAI · Gemini 3.8',
      title: '今日は何を学びますか？',
      subtitle:
        '焦らず一歩ずつ。YouTube講義、PDF、資料、またはライブ録音を入れると、あなたの脳に合う見やすい形式に整えます。',
      tabCapture: '教材を追加',
      tabRecord: '講義を録音',
      placeholder: 'YouTubeリンク、講義ノート、課題文を貼り付け…',
      uploadFile: 'PDF・ファイルを添付',
      readingFile: '読み込み中…',
      start: 'はじめる',
      opening: '開いています…',
      analyzingYoutube: 'YouTube講義を解析中…',
      extractingPdf: 'PDFのテキストとページを抽出中…',
      recentNotes: '最近のノート',
      allNotes: 'すべて見る →',
    },
    recorder: {
      recordingPrivately: 'この端末内でプライベート録音中',
      paused: '一時停止中',
      savedToVault: 'ノートに保存しました',
      idleHint: 'オフラインで音声と要点を静かに記録します',
      startRecording: '録音を開始',
      pause: '一時停止',
      resume: '再開',
      iLostTrack: '聞き逃した',
      recapping: '直前を要約中…',
      saveNote: 'ノートを保存',
      savedLocally: '講義をローカルに保存しました',
      openWorkspace: 'ワークスペースを開く',
      quickCatchUp: '直前のクイック要約',
      liveNotesTranscript: 'ライブ要点・文字起こし',
      keyPoints: (n) => `（要点 ${n}件）`,
      transcriptPlaceholder: '話した内容が表示されます（メモを直接入力もできます）…',
      micBlocked: 'マイクが許可されていません。下に直接メモを入力できます。',
      lectureTitlePrefix: '講義ノート',
    },
    sensory: {
      heading: '視覚・読みやすさ設定',
      subheading: '認知負荷を減らす画面に調整できます',
      colorTheme: '配色テーマ',
      themes: {
        crisp_light: 'ライト',
        warm_paper: 'クリーム紙',
        calm_dark: 'ダーク',
      },
      typeface: '読みやすい書体',
      spacing: '文字間・行間',
      spacings: { normal: '標準', relaxed: 'やや広め', wide: '広め' },
      aiLanguage: 'AIの回答言語',
      aiLanguages: { auto: '画面に合わせる', ja: '日本語', en: 'English' },
      furiganaAssist: '専門用語にふりがな補助',
      readingRuler: 'フォーカス読書定規',
      zeroMotion: 'アニメーション停止',
      briefDefault: '簡潔な要約を標準にする',
      resetDefaults: '初期設定に戻す',
    },
    workspace: {
      notFound: '教材が見つかりません',
      notFoundSub: 'ホーム画面からYouTube講義・PDF・録音を追加して始めましょう。',
      backHome: 'ホームに戻る',
      inputBtn: '入力パネル',
      outputBtn: (n) => `出力 (${n})`,
      save: '保存',
      saved: '保存済み',
      signInToSave: 'ログインして保存',
      signInReason: 'ログインすると、この学習セッションとノートを安全に保存できます。',
      chatTab: 'チャット',
      watchVideo: '動画を見る',
      readPdf: 'PDFを読む',
      audioNotes: '音声・メモ',
      source: '元の資料',
      openYoutube: 'YouTube動画プレイヤーを開く',
      openPdf: 'PDFリーダーを開く',
      viewArrow: '開く →',
      readyPromptPrefix: '準備完了。「',
      readyPromptSuffix: '」の変換形式を選んでください：',
      showOutput: '出力を表示 →',
      onDevice: '端末内AI',
      transforming: 'わかりやすく整理中…',
      chatPlaceholder: '短い質問を入力するか、上の形式チップを選択…',
      readingLevels: {
        everyday: 'やさしい日本語',
        high_school: '標準（基礎）',
        university: '大学STEM専門',
      },
      chips: {
        bullets: '箇条書き',
        table: '比較表',
        diagram: '図解',
        interactive_3d: 'インタラクティブ3D',
        steps: '手順解説',
        tasks: 'タスク分解',
        quick_check: '確認クイズ',
        socratic_tutor: '対話チューター',
        syllabus: 'シラバス締切',
        audio: '音声解説',
        visual_explainer: 'ビジュアル解説',
        code: 'コード解説',
        equation: '数式解説',
      },
      refinements: {
        shorter: 'もっと短く',
        simpler: 'もっと簡単に',
        table: '表にする',
        diagram: '図にする',
        listen: '音声で聴く',
      },
      aiOutPrefix: 'AI言語:',
    },
    notes: {
      kicker: '保存した講義・科目フォルダ',
      title: 'ノート一覧',
      uploadSyllabus: 'シラバスを登録',
      parsingSyllabus: 'シラバス解析中…',
      recordLecture: '講義を録音',
      gateTitle: 'ログインしてノート一覧を保存・閲覧',
      gateBody:
        'ゲストモードでもすぐに試せます。Googleまたはメールでログインすると、科目フォルダ整理やシラバス日程抽出を保存できます。',
      gateCta: 'ログイン・アカウント作成',
      allFolder: 'すべて',
      searchPlaceholder: 'タイトル・文字起こし・科目タグ（例：情報科学101）を検索…',
      emptyTitle: 'このフォルダにまだノートがありません',
      emptySub: 'YouTube講義、PDF、シラバス、またはライブ録音から学習を始めましょう。',
      startCapturing: '学習を始める',
      synced: '同期済み',
      local: 'ローカル',
      open: '開く',
      audio: '音声',
      sync: '同期',
      syncing: '同期中…',
      catchUpMarkers: (n) => `聞き逃し要約 ${n}件`,
    },
  },
};
