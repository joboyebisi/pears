# Pears

**Calm, accessible AI learning for neurodivergent students.**

Built with **Next.js** (Web), **Manifest V3** (Chrome Extension), and **Kotlin + Jetpack Compose** (Android with Gemini Nano 4) — powered by the **Firebase AI Logic Hybrid Inference SDK** and **Gemini 3.8 TTS**.

**Live Web URL (Google Cloud Run):** https://pears-web-100628703692.us-central1.run.app

---

## Registered Firebase / GCP Project (`pears-learning`)

| Platform | Firebase App Name | App ID / Package | Location |
|---|---|---|---|
| **Web (Next.js)** | `Pears Web` | `1:100628703692:web:c80ba0b27f158b3f0bd569` | `apps/web` |
| **Chrome Extension (MV3)** | `Pears Extension` | `1:100628703692:web:703ce98dffebe5760bd569` | `apps/extension` |
| **Android (Kotlin + Nano 4)** | `Pears Android` | `app.pears.android` (`1:100628703692:android:af7d160ccd85e6200bd569`) | `apps/android` |

---

## Core Capabilities

- **On-Device First Hybrid AI:** Runs short summaries, rolling lecture bullets, and clarifications privately offline via Chrome Built-in Gemini Nano and Android AICore Gemini Nano 4, automatically handing long textbooks, YouTube lectures, and complex visuals to Cloud Gemini via Firebase AI Logic.
- **Live Lecture Recorder + Local Notes Vault:** Record lectures offline on Web (IndexedDB) and Android (Foreground Service + Room), tap **"I Lost Track"** for an instant 2-sentence ADHD catch-up recap, and open any saved note straight into the interactive workspace.
- **Proactive Multi-Format Expandable Workspace:** Captures YouTube links, videos, PDFs, photos, assignments, or recorded notes and asks how the student wants to view it first — **Bullet Summary, Sortable Table, Mermaid Diagram, Sandboxed Visual Explainer, Step-by-Step Guide, Manageable Assignment Tasks (with First 5-Min Starter), Annotated Code, KaTeX Equation + Symbol Glossary, or Gemini 3.8 TTS Audio Walkthrough (Single & 2-Speaker Dialogue)**.
- **Neurodivergent Sensory Themes:** Crisp Light (default), Warm Paper (low-glare sepia), Calm Dark, Lexend / Atkinson Hyperlegible / OpenDyslexic font presets, adjustable spacing, Focus Reading Ruler, Zero Motion, and Brief Summary mode.

---

## Quick Start

### 1. Web App (Next.js)
```bash
npm install
npm run dev
```

### 2. Chrome Extension (`Pears Extension`)
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/extension/`.
3. Open the **Pears Extension** side panel on any YouTube video or reading tab, enter your Cloud Run / local URL, and click **Open in Pears Workspace**.

### 3. Android App (`Pears Android` — Kotlin + Gemini Nano 4)
1. Open `apps/android` in Android Studio (API 26+ / Android 8.0+).
2. `apps/android/app/google-services.json` is pre-configured (gitignored).
3. For local debug builds with App Check, add `APP_CHECK_DEBUG_TOKEN=<your_token>` to gitignored `apps/android/local.properties`.

### 4. Firebase Provisioning & Security Hardening
```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use pears-learning
npx -y firebase-tools@latest init ailogic
npx -y firebase-tools@latest deploy --only firestore:rules,storage,remoteconfig
```

© 2026 Pears.
