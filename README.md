<p align="center">
  <img src="docs/assets/pears-hero-banner.svg" alt="Pears — Engineering Inclusion: Accessible Hybrid AI Learning Workspace for Neurodivergent STEM Students" width="100%" />
</p>

<p align="center">
  <a href="https://pears-web-100628703692.us-central1.run.app">
    <img src="https://img.shields.io/badge/Live_Demo_(EN)-Cloud_Run-111827?style=for-the-badge" alt="Live Demo English" />
  </a>
  <a href="https://pears-web-100628703692.us-central1.run.app/?lang=ja">
    <img src="https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E%E7%89%88%E3%83%87%E3%83%A2-Cloud_Run-047857?style=for-the-badge" alt="Live Demo Japanese" />
  </a>
  <img src="https://img.shields.io/badge/Funded_by-Royal_Academy_of_Engineering-1d4ed8?style=for-the-badge" alt="Funded by The Royal Academy of Engineering" />
  <img src="https://img.shields.io/badge/Accessibility-WCAG_2.2_AA-059669?style=for-the-badge" alt="WCAG 2.2 AA" />
</p>

<p align="center">
  <strong>Official Research Project:</strong> <em>Engineering Inclusion: How AI can Deliver Meaningful Support for Neurodivergent Students in STEM Education</em>
</p>

---

## Research Consortium

**Pears** is developed under a multi-institution international collaboration funded by **The Royal Academy of Engineering**:

| Partner Organisation | Role in Consortium |
|---|---|
| **University of Plymouth** | Academic Research Partner (UK) |
| **The Open University** | Academic Research Partner (UK) |
| **Pye Interactive Limited** | Technology & Product Lead — **Job Oyebisi** *(Founder)* |
| **University of the Ryukyus** | International Academic Partner (Japan) |
| **TECwomen CIC** | Inclusion & Community Engagement Partner |

---

## Why “Pears”?

Built from four initial learner-centred goals — **convert complex content into simpler formats**, **summarise lectures and readings**, **produce step-by-step explanations**, and **present information in multiple formats (text, tables, bullet points, diagrams, audio)** — the name **Pears** reflects the product’s design philosophy:

- **“Pairs” (Dual-Panel Grounding):** Always pairs the original STEM source (PDF, YouTube lecture, or live recording) side-by-side with its simplified representation so citations stay verifiable.
- **Calm Study “Peer”:** Feels like a patient, non-judgemental peer rather than a clinical remediation tool or hype-AI chatbot.
- **Digestible, Organic Form:** Breaks dense academic walls into calm, bite-sized portions with clean monochrome geometry — zero flashing animations or generic AI-sparkle noise.
- **P · E · A · R · S:** **P**ersonalised · **E**xplainable · **A**ccessible · **R**epresentations · **S**upport.

---

## Workspace & Interface Overview

<p align="center">
  <img src="docs/assets/pears-workspace-preview.svg" alt="Pears Two-Panel Collapsible & Expandable Study Workspace" width="100%" />
</p>

### Core Academic Capabilities

| Capability | How It Reduces Cognitive Load |
|---|---|
| **Two-Panel Collapsible & Expandable Workspace** | Starts as a single calm capture screen (*“What are we learning today?”*), then opens into a **38% / 62%** split where both panels expand independently for comfortable PDF reading or YouTube viewing alongside big, clean outputs. |
| **Strict Non-Verbose Chip Agent (`≤ 3` Turns)** | Hard caps (`≤ 28 words` / `≤ 70文字` per chat reply, zero filler) paired with 11 clickable **Format Template Chips**: *Bullets, Comparison Table, Mermaid Diagram, Sandboxed Visual Explainer, Step-by-Step, Micro-Tasks (5-min starter), Quick Check, Syllabus Dates, Annotated Code, KaTeX Equations,* and *Neural Audio*. |
| **2-Tier Page-Accurate PDF & Multimodal YouTube** | Server-side `unpdf` (Mozilla `pdf.js`) extracts clean `[Page N]` text from compressed PDFs, with automatic `gemini-3.8-flash` multimodal OCR fallback for scanned/equation-heavy PDFs and direct YouTube video analysis with `[MM:SS]` timestamps. |
| **Source-Grounded Citations** | Every bullet, table row, step, and recall prompt links back to its exact `§ p. N` PDF page or `▶ MM:SS` video/audio timestamp — click any citation pill to jump directly in the embedded viewer. |
| **Live Lecture Recorder + ADHD “I Lost Track”** | Private offline audio recording (IndexedDB / Android Foreground Service) with rolling key-point bullets and a 1-tap **“I Lost Track” / 「聞き逃した」** focus-rescue catch-up summary. |
| **Course Folders & Syllabus Deadline Extractor** | Quiet module tags (`BIO 101`, `COMP 204`) in the Notes Vault plus 1-click syllabus upload that extracts exams/assignments into weekly micro-steps with **`.ics`** and **Google Calendar** export. |
| **Low-Stress Active Recall & Universal Export** | Calm 3-prompt **Quick Check** (gentle hints, private self-rating, zero scores/streaks) plus 1-click export to **Notion / Markdown**, **Google Docs**, **Anki (`.csv`)**, and **Clean Print / PDF**. |
| **Guest-First → Authenticated Sync** | Students can explore any source immediately in Guest Mode; signing in (Google OAuth or Email/Password) promotes their active workspace seamlessly into owner-isolated Cloud Firestore. |

---

## Native Bilingual Support: English & Japanese (`EN | 日本語`)

Designed directly with our **University of the Ryukyus** collaborators to go far beyond basic UI string translation:

- **1-Click Switcher & Direct URL:** Toggle **`EN | 日本語`** from the navbar or workspace header, or share `https://pears-web-100628703692.us-central1.run.app/?lang=ja` to launch directly in Japanese.
- **Japanese Universal Design Font (`BIZ UDPGothic`):** Automatically switches to Morisawa’s **BIZ UDPGothic** (researched for Japanese developmental dyslexia to distinguish visually confusable kana/kanji) alongside `Lexend`, `Atkinson Hyperlegible`, and `OpenDyslexic`.
- **Neurodivergent Japanese Reading Modes:**
  - **やさしい日本語** *(Plain Japanese)* — short sentences + optional parenthetical **furigana** on STEM kanji (e.g., `光合成（こうごうせい）`).
  - **標準（基礎）** *(Clear Standard Japanese)* — calm polite `です・ます` explanations.
  - **大学STEM専門** *(University STEM)* — retains formal Japanese terminology with English terms in parentheses (e.g., `固有値 (eigenvalue)`).
- **Cross-Lingual Study Mode:** Decouples **AI Response Language** (`Match UI / 日本語 / English`) from UI language so Japanese students can upload English STEM PDFs or YouTube lectures and receive native Japanese summaries, tables, steps, and **`ja-JP` Gemini 3.8 TTS audio** — plus **`ja-JP` live lecture speech recognition** and CJK-aware PDF/YouTube ingestion.

---

## 3-Tier Hybrid On-Device & Cloud Architecture

<p align="center">
  <img src="docs/assets/pears-architecture.svg" alt="Pears 3-Tier Hybrid On-Device and Cloud AI Architecture" width="100%" />
</p>

```mermaid
flowchart LR
  Input["YouTube / PDF / Live Audio / Text"] --> Ingest["2-Tier Ingestion\n(unpdf + Gemini 3.8 OCR / Video)"]
  Ingest --> Router{"Hybrid AI Router\n(< 3,500 tokens?)"}
  Router -->|"Yes · Offline & Private"| Nano["Tier 1: On-Device\nGemini Nano / Nano 4"]
  Router -->|"Long / Multimodal / TTS"| Cloud["Tier 2 & 3: Firebase AI Logic\n& Vertex AI Gemini 3.8"]
  Nano --> Canvas["Expandable 62% Output Canvas\n(Cited Multi-Format Artifacts + Export)"]
  Cloud --> Canvas
```

---

## Multi-Platform Ecosystem (`pears-learning`)

| Platform | Firebase App Name | Identifier / Package | Directory |
|---|---|---|---|
| **Web PWA (Next.js 15)** | `Pears Web` | `1:100628703692:web:c80ba0b27f158b3f0bd569` | [`apps/web`](apps/web) |
| **Chrome Extension (MV3)** | `Pears Extension` | `1:100628703692:web:703ce98dffebe5760bd569` | [`apps/extension`](apps/extension) |
| **Android (Kotlin + Nano 4)** | `Pears Android` | `app.pears.android` (`1:100628703692:android:af7d160ccd85e6200bd569`) | [`apps/android`](apps/android) |

### Repository Layout

```text
pears/
├── apps/
│   ├── web/                 # Next.js 15 App Router PWA, API routes (PDF/YouTube/AI/TTS/Notes), EN+JA UI
│   ├── extension/           # Chrome Manifest V3 Side Panel + 1-click tab capture + Chrome Nano summary
│   └── android/             # Native Kotlin + Jetpack Compose + ML Kit Gemini Nano 4 + Room offline vault
├── packages/
│   └── shared/              # Shared TypeScript & Zod schemas (citations, sensory prefs, 11 artifact payloads)
├── docs/
│   ├── PRD.md               # Full Product Requirements Document & University/Enterprise Roadmap
│   ├── assets/              # Vector illustrations for README & research documentation
│   └── presentation/        # 10-slide Royal Academy of Engineering deck (.pptx & interactive .html)
├── AGENTS_HANDOFF.md        # Complete engineering handoff & verification guide
├── Dockerfile               # Multi-stage standalone Next.js container for Cloud Run
├── cloudbuild.yaml          # Automated Cloud Build pipeline
├── firestore.rules          # Owner-isolated Cloud Firestore security rules
├── storage.rules            # Firebase Cloud Storage security rules
└── remote_config.json       # Zero-redeploy Gemini model & TTS configuration flags
```

---

## Quick Start

### 1. Web App (`apps/web`)

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
# Populate your Firebase Web App config (and optional GEMINI_API_KEY for local dev)
npm run dev
```

Type-check the monorepo:

```bash
npm run type-check
```

### 2. Chrome Extension (`apps/extension`)

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/extension/`.
3. Open the **Pears** side panel on any YouTube lecture or reading tab and click **Open in Pears Workspace**.

### 3. Android App (`apps/android` — Kotlin + Gemini Nano 4)

1. Open `apps/android` in Android Studio (Android 8.0 / API 26+).
2. Place your Firebase `google-services.json` in `apps/android/app/` (gitignored).
3. For local debug builds with App Check, add `APP_CHECK_DEBUG_TOKEN=<token>` to gitignored `apps/android/local.properties`.

### 4. Cloud Run & Firebase Deployment

```bash
# Build container via Cloud Build (pass your Firebase Web API key at build time)
gcloud builds submit --config=cloudbuild.yaml \
  --substitutions=_FIREBASE_API_KEY=<YOUR_FIREBASE_WEB_API_KEY> \
  --project=pears-learning .

# Deploy to Cloud Run
gcloud run deploy pears-web \
  --image=us-central1-docker.pkg.dev/pears-learning/pears/pears-web:latest \
  --region=us-central1 --project=pears-learning --allow-unauthenticated

# Deploy Firebase rules & Remote Config (review rules first)
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use pears-learning
npx -y firebase-tools@latest deploy --only firestore:rules,storage,remoteconfig
```

---

## Documentation & Research Deck

- **Product Requirements & University Roadmap:** [`docs/PRD.md`](docs/PRD.md)
- **Engineering Handoff Guide:** [`AGENTS_HANDOFF.md`](AGENTS_HANDOFF.md)
- **Research Group Presentation (PowerPoint):** [`docs/presentation/Pears-Engineering-Inclusion-Presentation.pptx`](docs/presentation/Pears-Engineering-Inclusion-Presentation.pptx)
- **Research Group Presentation (Interactive HTML / Print-to-PDF):** [`docs/presentation/pears-research-presentation.html`](docs/presentation/pears-research-presentation.html)

---

<p align="center">
  <sub>© 2026 Pears · <em>Engineering Inclusion</em> · Funded by The Royal Academy of Engineering · Built by Pye Interactive Limited &amp; Consortium Partners</sub>
</p>
