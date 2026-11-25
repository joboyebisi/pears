# Pears — Engineering & Agent Handoff Guide

**Last Updated:** November 24, 2026  
**Project Name:** Pears (Accessible AI Learning Workspace for Neurodivergent Students)  
**Firebase / GCP Project ID:** `pears-learning` (Project Number `100628703692`, Billing Account `01EA35-887DEC-3EDD52`)  
**Live Web Deployment (Google Cloud Run):** `https://pears-web-100628703692.us-central1.run.app`

---

## 1. Product Principles (Non-Negotiable for All Future Agents)

1. **Calm, Minimal Aesthetic:** Pure `#FFFFFF` default (`Crisp Light`), plus `Warm Paper` (`#FAF6EE`) and `Calm Dark` (`#16181D`), Lexend/Atkinson Hyperlegible/OpenDyslexic typography, Focus Reading Ruler, Zero Motion.
2. **Custom Brand Mark Only:** Always use `PearsLogo` (`apps/web/src/components/PearsLogo.tsx`) and crisp functional icons — **NEVER** use generic AI sparkle/star icons (`Sparkles`).
3. **Strict Non-Verbosity:**
   - Chat replies MUST stay under **2 short sentences (< 28 words)** with zero filler openers.
   - Format transformation MUST complete in **<= 3 back-and-forth interactions** using clickable Format Template Chips.
4. **Two-Panel Collapsible & Expandable Workspace:**
   - Starts cleanly centered like ChatGPT/Gemini (`CaptureHome` at `/`).
   - Expands into **Left Input/Chat/Source Panel (38% default, collapsible, expandable to 60%/100% for YouTube video watching & PDF reading)** and **Right Output Canvas Panel (62% default, collapsible, expandable to 100%)**.
5. **Hybrid On-Device First AI:** Prefer Chrome Built-in Gemini Nano / Android AICore Gemini Nano 4 (`< 3,500` tokens) → Firebase AI Logic Hybrid SDK → Cloud Run Vertex AI Gemini (`gemini-3.8-flash` / `gemini-4-hydrogen`).
6. **Current Dating Only:** Keep all dates/copyrights current (**November 2026 / © 2026 Pears**). Never import legacy `chatpye-dev` dates, AWS SDKs, Clerk, or MongoDB.

---

## 2. Live Infrastructure & Registered Apps

| Surface | Firebase App Name | App ID / Package | Path |
|---|---|---|---|
| **Web (Next.js 15)** | `Pears Web` | `1:100628703692:web:c80ba0b27f158b3f0bd569` | `apps/web` |
| **Chrome Extension (MV3)** | `Pears Extension` | `1:100628703692:web:703ce98dffebe5760bd569` | `apps/extension` |
| **Android (Kotlin + Compose)** | `Pears Android` | `app.pears.android` (`1:100628703692:android:af7d160ccd85e6200bd569`) | `apps/android` |

### Enabled Cloud Services (`pears-learning`)
- **Cloud Run:** `pears-web` (`us-central1`, Artifact Registry `us-central1-docker.pkg.dev/pears-learning/pears/pears-web`)
- **Service Account IAM:** `100628703692-compute@developer.gserviceaccount.com` holds `roles/aiplatform.user` and `roles/datastore.user` (no hardcoded Gemini API key needed on Cloud Run!).
- **Cloud Firestore:** `(default)` database in `nam5` (`FIRESTORE_NATIVE`).
- **Firebase Auth:** Initialized (`Identity Platform`); Email/Password sign-in enabled; Authorized domains include `localhost`, `pears-learning.firebaseapp.com`, `pears-learning.web.app`, and `pears-web-100628703692.us-central1.run.app`.
- **Verified Live Models on `pears-learning`:**
  - Text / Multimodal: `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.5-flash`
  - TTS (Audio): `gemini-3.8-flash-lite-tts` (fast read-aloud), `gemini-3.8-flash-tts` (studio 2-speaker dialogues)
  - **NEVER** use Gemini 1.x/2.x or shut-down `gemini-3.1-flash-tts-preview`.

---

## 3. Repository Architecture & Key Files

```text
Pears/
├── AGENTS_HANDOFF.md                     # This handoff guide
├── docs/PRD.md                           # Full Product Requirements Document
├── firebase.json                         # Firestore, Storage & Remote Config bindings
├── .firebaserc                           # Default project: pears-learning
├── firestore.rules                       # Prototype owner-isolated Firestore rules (review before prod)
├── storage.rules                         # Prototype user-scoped Storage rules
├── remote_config.json                    # Dynamic stable model names & token thresholds
├── Dockerfile & cloudbuild.yaml          # Standalone Next.js Cloud Run build pipeline
├── packages/shared/src/index.ts          # Shared Zod schemas (Notes, Artifacts, Sensory Prefs)
├── apps/web/src/
│   ├── app/page.tsx                      # Main landing -> CaptureHome ("What are we learning today?")
│   ├── app/auth/page.tsx                 # Dedicated Google OAuth + Email/Password auth page
│   ├── app/app/notes/page.tsx            # Offline-first Local Notes Vault + Cloud Firestore sync
│   ├── app/app/workspace/[resourceId]/page.tsx  # 2-panel collapsible/expandable Workspace
│   ├── app/api/ai/generate/route.ts      # Vertex AI / optional GEMINI_API_KEY text/JSON endpoint
│   ├── app/api/ai/tts/route.ts           # Gemini 3.8 TTS WAV synthesis endpoint
│   ├── app/api/ingest/youtube/route.ts   # oEmbed + captions + Gemini 3.8 native YouTube video fallback
│   ├── app/api/notes/route.ts            # Authenticated Firebase Admin Firestore notes API
│   ├── app/api/workspaces/[id]/route.ts  # Authenticated Firebase Admin Firestore workspace API
│   ├── components/PearsLogo.tsx          # Custom geometric Pears SVG mark
│   ├── components/AuthModal.tsx          # Google OAuth + Email/Password Sign-In / Sign-Up modal
│   ├── components/CaptureHome.tsx        # Ultra-clean single-box capture + LiveRecorder toggle
│   ├── components/LiveRecorder.tsx       # Minimal offline recorder + "I Lost Track" catch-up
│   ├── components/SourceViewer.tsx       # Native YouTube embed + native PDF iframe + audio/image viewer
│   ├── components/ArtifactCanvas.tsx     # Big right Output Canvas (11 formats, citations, Quick Check, Universal Export)
│   ├── components/SensoryBar.tsx         # Theme, dyslexia fonts, spacing, reading ruler, zero-motion
│   └── lib/
│       ├── export/exporters.ts           # Notion/MD, Google Docs HTML, Anki CSV, Clean Print/PDF, .ics + Google Calendar
│       ├── firebase/client.ts            # Firebase Web SDK + App Check + Remote Config + Auth
│       ├── firebase/admin.ts             # Firebase Admin SDK (ID token verification + Firestore)
│       ├── ai/hybrid-engine.ts           # 3-tier Hybrid router (Nano -> Firebase AI Logic -> Cloud Run)
│       ├── ai/tts-engine.ts              # Gemini 3.8 TTS client + server fallback + Web Speech fallback
│       ├── ai/agent-harness.ts           # Strict non-verbose <= 3-turn chip agent & Zod validators
│       └── storage/local-vault.ts        # IndexedDB v2 (notes, audioBlobs, fileBlobs, workspaces) + sync
├── apps/extension/                       # Manifest V3 Chrome Extension ("Pears Extension")
└── apps/android/                         # Kotlin + Jetpack Compose + ML Kit GenAI Prompt (Gemini Nano 4)
```

---

## 4. Critical Rules for Gemini 3.8 TTS & Hybrid AI

When touching `tts-engine.ts`, `/api/ai/tts`, or `PearsHybridAiEngine.kt`:
- **Verbatim transcripts only** in `TextPart.text` — put style/speaker in `SpeechMetadata(style, speaker)`.
- Use **angle-bracket tags** (`<short pause>`, `<long pause>`) — **NEVER** legacy `[Audio Profile]` or `[slowly]` square-bracket syntax.
- **NEVER** pass `temperature`, `topP`, `topK`, `candidateCount`, or `systemInstruction` to TTS models (returns `400 INVALID_ARGUMENT`).
- Unary `generateContent` returns a complete WAV (`audio/wav`, 44-byte RIFF header, 24 kHz mono 16-bit PCM); streaming `generateContentStream` returns raw PCM chunks (`audio/l16`).

---

## 5. Build, Verify & Deploy Commands

### Local Development
```powershell
npm install
npm run type-check
npm run dev
```

### Deploy Web to Google Cloud Run (`pears-learning`)
```powershell
gcloud builds submit --config=cloudbuild.yaml --project=pears-learning --region=us-central1
gcloud run deploy pears-web `
  --image us-central1-docker.pkg.dev/pears-learning/pears/pears-web:latest `
  --region us-central1 --platform managed --allow-unauthenticated --port 8080 `
  --set-env-vars "GCP_PROJECT_ID=pears-learning,GEMINI_VERTEX_LOCATION=global" `
  --project pears-learning
```

### Firebase CLI Provisioning & Rules/Config Deployment
```powershell
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use pears-learning
npx -y firebase-tools@latest init ailogic
npx -y firebase-tools@latest deploy --only firestore:rules,storage,remoteconfig
```

---

## 6. Pending Human / Console Security Actions (Checklist)

1. **Enable Google OAuth Provider in Firebase Console:** Go to Firebase Console (`pears-learning`) → **Authentication → Sign-in method → Google → Enable** (Email/Password and Authorized Domains are already active!).
2. **Provision Firebase AI Logic Client Path:** Run `npx -y firebase-tools@latest init ailogic` (the server-side Vertex AI fallback already works live on Cloud Run today).
3. **Review & Deploy Rules + Remote Config:** Review `firestore.rules`, `storage.rules`, and `remote_config.json`, then run `npx -y firebase-tools@latest deploy --only firestore:rules,storage,remoteconfig`.
4. **Enforce App Check & Quotas Before Broad Launch:**
   - Create a reCAPTCHA Enterprise site key for `pears-web-100628703692.us-central1.run.app`, set `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`, and enforce App Check.
   - Enable Play Integrity for `app.pears.android`, Authenticated-Users Mode on AI Logic, 30 RPM per-user rate limit, GCP API key restrictions, and Blaze billing budget alerts.
5. **Next Engineering Enhancements:**
   - Add PDF server-side OCR / `pdf-parse` or Gemini multimodal PDF upload to Cloud Storage (`> 20 MB`) for scanned image-only textbooks.
   - Add automated Jest unit tests for `agent-harness.ts` & Playwright E2E suite for the 2-panel Workspace.
   - Build & sign the Android APK/AAB in `apps/android` with Android Studio + test Gemini Nano 4 on a supported Pixel/Android device.
