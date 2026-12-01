# Pears — Product Requirements Document (PRD)

**Document Version:** 2.0 *(Web + Mobile Connected Release)*  
**Date:** November 30, 2026  
**Official Research Project:** *Engineering Inclusion: How AI can Deliver Meaningful Support for Neurodivergent Students in STEM Education*  
**Funder:** The Royal Academy of Engineering  
**Consortium Partners:** University of Plymouth · The Open University · Pye Interactive Limited *(Job Oyebisi, Founder)* · University of the Ryukyus *(Japan)* · TECwomen CIC  
**Product Name:** **Pears** *(Pairs + Peer + Digestible Form · **P**ersonalised, **E**xplainable, **A**ccessible **R**epresentations & **S**upport)*  
**Platforms:**
- **Pears Web** — Next.js 15 App Router PWA (`apps/web`), live on Google Cloud Run (`https://pears-web-100628703692.us-central1.run.app`, direct Japanese URL `/?lang=ja`)
- **Pears Extension** — Manifest V3 Chrome Extension (`apps/extension`) with Side Panel + 1-Click Capture + On-Device Nano Quick Summary
- **Pears Android** — Native Kotlin + Jetpack Compose (`apps/android`, package `app.pears.android`, API 26+, Gemini Nano 4 + Bidirectional Firestore Sync + Native Share Sheet)  
**AI Architecture:** 3-Tier Hybrid Inference (On-Device Gemini Nano 4 / Chrome Built-in AI → Firebase AI Logic → Cloud Run Vertex AI `gemini-3.8-flash` / `gemini-4-hydrogen` / `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`)  
**Repository:** `https://github.com/joboyebisi/pears.git`  
**Status:** Production Prototype Live (`pears-learning`) — Web, Extension, & Connected Mobile Active

---

## 1. Executive Summary & Vision

**Pears** is a calm, accessible, AI-powered learning workspace engineered specifically for **neurodivergent students** (ADHD, dyslexia, autism, executive dysfunction, and sensory-processing differences).

Traditional study tools and AI chat apps overwhelm neurodivergent learners with walls of verbose prose, cluttered navigation, multi-step onboarding forms, and rigid text-only responses. Pears flips that paradigm:

1. **Zero-Friction Entry:** Drop any learning material — a YouTube lecture, uploaded video, textbook PDF, slide deck, whiteboard photo, or a **live recorded lecture** — into one ultra-clean input bar.
2. **Proactive Multi-Format Agent:** Immediately upon capturing a resource, Pears smoothly expands into a calm workspace and **asks the student which format they want** (concise bullet points, comparison table, visual schematic/diagram, step-by-step walkthrough, manageable task breakdown, or spoken audio).
3. **Private, Fast, Hybrid On-Device AI:** Powered by the **Firebase AI Logic Hybrid Inference SDK**, Pears runs summaries, quick clarifications, and live lecture notes **on-device first** (Gemini Nano in Chrome/Edge and Gemini Nano 4 via Android AICore) for instant speed, offline privacy, and zero inference cost — and seamlessly hands off long textbooks, multi-hour videos, schematics, and neural TTS to cloud Gemini models when needed.
4. **Live Recording & Offline-First Notes Vault:** Students on both Web and Android can record lectures live, receive non-verbose real-time summaries stored locally on their device, access them in a dedicated **Notes Vault**, and open any note straight into the interactive multi-format workspace.

---

## 2. Target Users & Neurodivergent Learning Pillars

### 2.1 Core Accessibility Pillars

Every design token, prompt template, agent behavior, and UI interaction must satisfy these five pillars:

| Pillar | What Pears Delivers | Anti-Pattern Eliminated |
|---|---|---|
| **1. Simplify Complex Content** | Translates dense academic jargon into plain, concrete language with optional reading-level slider (Everyday / High School / University). | Dense academic paragraphs and walls of unbroken text. |
| **2. Concise Lecture & Reading Summaries** | Produces tight, scannable, non-verbose summaries (3–7 core points + key terms) — on-device offline for short notes, cloud handoff for long documents. | Verbose, padded AI summaries that take as long to read as the original. |
| **3. Step-by-Step Explanations** | Breaks concepts into numbered, sequential steps with "why this step matters" micro-callouts and concrete analogies. | Jumping across 5 conceptual leaps in a single paragraph. |
| **4. Multi-Format Representation** | Renders information natively as **concise text, bullet lists, sortable tables, visual diagrams/schematics, annotated code sections, KaTeX equations with symbol glossaries, interactive HTML visual explainers, and spoken audio**. | Forcing visual or auditory learners into text-only markdown streams. |
| **5. Manageable Assignment Breakdown** | Decomposes essays, problem sets, and projects into bite-sized micro-tasks (5–20 min each) with a **First 5-Minute Starter Step** to overcome ADHD task initiation paralysis. | Vague, intimidating assignment instructions with no clear starting point. |

### 2.2 Primary Personas

- **ADHD / Executive Function Student:** Struggles to start assignments, loses track mid-lecture, gets distracted by busy dashboards. Needs a 1-tap **Live Record + "I Lost Track" bookmark button**, micro-task checklists with time estimates, and a distraction-free Focus Mode.
- **Dyslexic Student:** Fatigued by dense blocks of small text and glare. Needs **Warm Paper/Sepia theme**, **Lexend / Atkinson Hyperlegible / OpenDyslexic** font toggles, generous line-height, visual diagrams, and **one-tap spoken Audio Walkthroughs**.
- **Autistic / Sensory-Sensitive Student:** Overwhelmed by unpredictable animations, noisy badges/XP popups, and ambiguous instructions. Needs the **crisp monochrome aesthetic**, strict `prefers-reduced-motion` support, predictable spatial layout, and literal step-by-step clarity.
- **Offline / Commuting / Privacy-Conscious Student:** Records lectures in halls with poor Wi-Fi and wants study notes kept private on their own laptop or Android phone via on-device Gemini Nano.

---

## 3. Audit & Evolution from Base Repository (`chatpye-dev`)

An audit of [`joboyebisi/chatpye-dev`](https://github.com/joboyebisi/chatpye-dev) shows a mature Next.js 15 / React 19 / TypeScript / Tailwind codebase built for enterprise video learning (*SkillProof Studio*). For **Pears**, we will carry forward its strongest engineering foundations, strip out enterprise/multi-cloud bloat, and introduce Pears' clean UI, hybrid AI, live recording, and multi-format agentic harness.

| Category | Modules in `chatpye-dev` | Action for **Pears** | Rationale |
|---|---|---|---|
| **Framework & Tooling** | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Zod, Jest, Playwright | **KEEP** | Proven, fast, modern web stack compatible with Firebase App Hosting / Cloud Run. |
| **Resource Ingestion Pipeline** | `src/lib/resources/types.ts`, `state-machine.ts`, `youtube-import.ts`, `src/lib/youtube.ts`, `src/lib/text-chunking.ts`, `src/lib/ocr-service.ts` | **KEEP & EXPAND** | Extend `ResourceSourceType` beyond `youtube`/`pdf`/`video_upload` to include `live_recording`, `local_note`, `audio_upload`, `image_whiteboard`, and `assignment_brief`. |
| **Agent Orchestration Pattern** | `src/lib/agents/identity.ts`, `orchestrator.ts`, `audit.ts`, `memory.ts` | **REFACTOR** | Replace enterprise SkillProof agents (`assessor`, `xAPI`, `rubric`) with Pears' **Accessible Learning Agent Harness** (`IntakeAgent`, `FormatRouterAgent`, `SimplifierAgent`, `VisualExplainerAgent`, `TaskDecomposerAgent`, `AudioNarratorAgent`) with strict tool permissions. |
| **Firebase Core** | `src/lib/firebase/config.ts`, `admin.ts`, `session.ts`, `src/lib/gcp/*` | **KEEP & UPGRADE** | Standardize on **Firebase-first stack**: Firebase Auth (authenticated-users mode), Firebase AI Logic Hybrid SDK, Firebase App Check (limited-use tokens), Firebase Remote Config, Firestore, Cloud Storage for Firebase. |
| **Workspace & Notes UI** | `src/components/workspace/WorkspaceShell.tsx` (3,048 LOC monolith), `StudyPanel.tsx`, `src/app/dashboard/notes/page.tsx` | **REDESIGN & MODULARIZE** | Decompose the 3,048-line dark-mode `WorkspaceShell` into clean, lightweight, light-mode modular components following the attached UI aesthetic + Gemini/ChatGPT-style expandable Artifact Canvas. |
| **Legacy Multi-Cloud & Bloat** | `@aws-sdk/*` (Bedrock, S3, SQS, Rekognition, Textract, Transcribe, Lambda), `@clerk/nextjs`, `mongodb`/`mongoose`, `drizzle`/Aurora, Enterprise SkillProof HR dashboards, Pods, Community Threads, XP gamification, Referrals, Stripe paywalls, Chrome extension scaffolding | **REMOVE** | Eliminates cognitive clutter, removes duplicate auth/storage stacks, lowers attack surface, and ensures a single cohesive Google/Firebase production architecture. |
| **New Core Systems** | *(Not in `chatpye-dev`)* | **BUILD NEW** | 1) Firebase AI Logic Hybrid Inference Layer (Web + Android)<br>2) Live Lecture Recorder + Offline-First Local Notes Vault<br>3) Proactive Format-Chooser & Multi-Format Expandable Canvas<br>4) Visual Explainer & Scientific Schematic Engines<br>5) Native Gemini TTS Audio Output<br>6) Native Android App (Kotlin + Compose + Gemini Nano 4) |

---

## 4. Design System, Aesthetics & Neurodivergent Theme Architecture

### 4.1 Visual Direction (Grounded in Attached UI Reference)

Pears adopts the ultra-clean, high-clarity design language of the attached reference HTML:
- **Canvas & Surfaces:** Crisp pure white `#FFFFFF` primary canvas, `gray-50` (`#F9FAFB`) secondary cards, `gray-100` (`#F3F4F6`) subtle dividers, `gray-200` (`#E5E7EB`) crisp 1px borders.
- **Ink & Contrast:** `gray-900` (`#111827`) primary headings, `gray-700` (`#374151`) body copy, `gray-500` (`#6B7280`) muted metadata — WCAG AAA contrast where possible, never jarring neon-on-black.
- **Typography:** `Inter` / `Geist` (`letter-spacing: -0.04em` / `-0.02em` on display headings, `text-wrap: balance`), paired with `Geist Mono` for code and KaTeX for math.
- **Depth & Restraint:** Subtle `glass-panel` (`rgba(255,255,255,0.75)` + `backdrop-filter: blur(12px)`), soft `shadow-xs`/`shadow-sm`, subtle radial dot grid on the landing hero only (zero background patterns inside the active study workspace so reading stays completely calm).
- **Accent Discipline:** Monochrome `gray-900` primary actions, subtle gradient text accents reserved strictly for the landing headline and active format highlights, and soft pastel semantic badges (`green-50/600` for On-Device/Private status, `blue-50/600` for Cloud Handoff, `amber-50/600` for Live Recording).

### 4.2 Neurodivergent Accessibility & Sensory Themes (Built-In)

Accessible from a persistent, quiet **Sensory Settings Pill** in the workspace top bar (persisted locally + synced to user profile):

| Setting | Options | Default |
|---|---|---|
| **Color Theme** | **Crisp Light** (`#FFFFFF`, attached UI), **Warm Paper** (`#FAF6EE`, low-glare sepia for dyslexia/Irlen), **Calm Dark** (`#16181D`, soft charcoal, low-glare) | Crisp Light |
| **Typeface** | `Inter` (default), `Lexend` (scientifically spaced for reading fluency), `Atkinson Hyperlegible`, `OpenDyslexic` | Inter |
| **Line & Letter Spacing** | Standard (`1.6`), Relaxed (`1.85`), Wide (`2.1` + `+0.02em` tracking) | Relaxed (`1.85`) |
| **Reading Aids** | Optional **Reading Ruler** (gentle horizontal highlight bar following cursor/scroll), **Chunked Paragraphs** (max 3 lines per block), **Bold Key Anchors** toggle | Chunked Paragraphs ON |
| **Motion** | Respects OS `prefers-reduced-motion`; explicit **Zero Motion** toggle disables all transitions and hero text rotation | System / Calm |
| **Summary Verbosity** | **Brief (Default)** (short bullets, <= 120 words per section), **Balanced**, **Detailed** | Brief |

### 4.3 Information Architecture & Simplified User Flows

```mermaid
flowchart LR
  Landing["Landing Page (Clean UI + 1-Bar Intake)"] --> AuthGate["Gentle Sign-In or Offline Local Mode"]
  AuthGate --> Home["Simplified Entrant Space (Drop / Paste / Record)"]
  Home --> LiveRec["Live Lecture Recorder"]
  Home --> Upload["YouTube / Video / PDF / Photo / Text"]
  LiveRec --> NotesVault["Local Notes Vault (IndexedDB / Room)"]
  NotesVault -->|"Open in Workspace"| Workspace["Expandable Interactive Workspace"]
  Upload -->|"Resource Captured"| Workspace
  Workspace --> FormatPrompt["Agent Asks Preferred Output Format"]
  FormatPrompt --> Canvas["Expandable Multi-Format Canvas"]
  Canvas --> FollowUp["Iterative Chat: Explain / Table / Diagram / Code / Math / Audio / Tasks"]
```

#### Key Screens

1. **Landing Page (`/`):**
   - Clean sticky glass navbar (`pears` mark, *How It Works*, *Accessibility*, *Android & Web*, *Log in*, *Start Free*).
   - Hero section matching attached UI: status pill (`On-Device AI · Private & Fast`), rotating capability headline (*Turn complex lectures into* → `Clear Bullet Points` / `Visual Diagrams` / `Step-by-Step Guides` / `Simple Tables` / `Spoken Audio` / `Manageable Tasks`), calm subtitle, primary CTA (`Open Workspace` + `Record a Lecture`).
   - Interactive **Workspace Preview Window** (adapted from the attached HTML app window preview) demonstrating a YouTube lecture or recorded note transforming into a clean multi-format output with a visible `On-Device` badge.
   - Clean 4-card **Bento Grid** highlighting: (1) *On-Device First, Cloud When Needed*, (2) *Live Lecture Capture & Local Vault*, (3) *Choose Your Format*, (4) *Built for Neurodivergent Minds*.
   - Minimal footer (remove the unrelated booking calendar from the reference template).

2. **Simplified Entrant Space (`/app`):**
   - Single calm centered prompt/capture card — **maximum 3 clear actions**:
     1. **Paste Link or Drop File** (YouTube URL, PDF/textbook, video, slides, image, assignment brief)
     2. **Record Live Lecture** (one-tap mic start — works offline immediately)
     3. **Open a Saved Note** (quick row of 3–4 recent local notes + link to full Notes Vault)
   - No overwhelming sidebars, popups, or dashboards on first entry.

3. **Expandable Interactive Workspace (`/app/workspace/[resourceId]`):**
   - **State A (Capture Confirmed):** Resource header chip (title, source icon, word/token count, `On-Device` vs `Cloud` execution badge) + Agent welcome card with **6 clean 1-tap Format Pills**:
     - `Bullet Summary` · `Table` · `Diagram` · `Step-by-Step` · `Task Breakdown` · `Audio`
   - **State B (Expanded Multi-Format Space — Gemini / ChatGPT Canvas Pattern):**
     - **Left Collapsible Rail** (collapsed by default in Focus Mode): Switch between resources and saved Local Notes.
     - **Center Conversation Column** (`40%–45%` width when Canvas open, `100%` centered max-`760px` when Canvas collapsed): Concise, non-verbose dialogue + inline quick-action chips under every reply (`Make simpler`, `Turn into table`, `Draw diagram`, `Show equation`, `Listen`, `Save to Notes`).
     - **Right Expandable Format Canvas** (`55%–60%` width, expandable to full-screen): Renders rich multi-format artifacts with version/tab switcher (e.g., *Summary* | *Diagram* | *Tasks* | *Code* | *Audio*), copy/export (Markdown, HTML, PNG/SVG, WAV, PDF), and direct follow-up edits ("simplify row 2", "add analogy to step 4").

4. **Notes Vault (`/app/notes`):**
   - Dedicated, searchable, offline-first library of all **Live Recorded Lecture Notes**, imported summaries, and saved artifacts.
   - Filterable by source (`Live Recording`, `YouTube`, `Textbook/PDF`, `Saved Artifact`), tagged by course/subject, shows sync status (`Local Only` / `Synced`), audio playback + transcript preview, and a prominent **"Open in Workspace"** button on every note.

---

## 5. Hybrid On-Device + Cloud AI Architecture

### 5.1 Design Principle: Prefer On-Device, Escalate Seamlessly to Cloud

On-device inference via **Gemini Nano** is fast, private, works offline in lecture halls, and costs \$0 per token — but is not available on every device and has a strict **4,000-token context window** (~3,000 English words). Cloud inference via **Firebase AI Logic** handles long textbooks, videos, complex multi-tool reasoning, high-fidelity schematics, and neural TTS.

```mermaid
flowchart TD
  Req["User Prompt or Resource Action"] --> Gate{"Capability & Token Preflight"}
  Gate -->|"Short text under 3,500 tokens AND simple format AND local model AVAILABLE"| Local["On-Device Model (Gemini Nano / Chrome AI / Android AICore)"]
  Gate -->|"Offline AND local model UNAVAILABLE"| Queue["Save Locally + Queue for Cloud Sync When Online"]
  Gate -->|"Over 3,500 tokens OR Video/PDF/Large Doc OR Schematic Image OR Gemini TTS OR Local Unavailable"| AuthCheck{"Firebase Auth + App Check Verified?"}
  AuthCheck -->|"Yes"| Cloud["Cloud Gemini via Firebase AI Logic SDK (Remote Config Model)"]
  AuthCheck -->|"No"| PromptSignIn["Gentle 1-Click Sign-In Prompt"]
  Local -->|"Runtime failure / quota"| Cloud
  Local --> UI["Render Stream + Badge: On-Device Private"]
  Cloud --> UI2["Render Stream + Badge: Cloud Gemini"]
```

### 5.2 Routing Matrix (On-Device vs. Cloud Handoff)

| Task / Workload | Preferred Execution | Cloud Handoff Trigger | Firebase AI Logic Mode |
|---|---|---|---|
| **Live Lecture Rolling Micro-Summary** (3–5 min transcript chunks) | **On-Device (Gemini Nano)** | Device lacks Nano or AICore unavailable | `PREFER_ON_DEVICE` |
| **Short Note / Paragraph Simplification** (< 3,500 tokens) | **On-Device (Gemini Nano)** | Input exceeds `on_device_token_threshold` (Remote Config default: `3500`) | `PREFER_ON_DEVICE` |
| **Quick Bullet Summary / Key Terms / Short Task Split** | **On-Device (Gemini Nano)** | Output needs > 1,500 tokens or input > 3,500 tokens | `PREFER_ON_DEVICE` |
| **Long Document / Textbook / Multi-Hour YouTube Video** | **Cloud Gemini** | Always Cloud (map-reduce or long-context; files > 20 MB via Cloud Storage URL) | `ONLY_IN_CLOUD` |
| **Complex Multi-Tool Agentic Turn / Structured Table / Visual Explainer HTML** | **Hybrid → Cloud Preferred** | Complex schema / multi-part context | `PREFER_IN_CLOUD` |
| **Scientific Schematic Image Generation (Nano Banana)** | **Cloud Gemini Image Model** | Requires cloud image modality (Blaze plan) | `ONLY_IN_CLOUD` |
| **Neural Audio Walkthrough (Gemini TTS)** | **Cloud Gemini TTS** (Offline fallback: OS/Web Speech TTS) | Offline falls back automatically to native Web Speech / Android `TextToSpeech` | `ONLY_IN_CLOUD` + local fallback |

### 5.3 Web Platform Implementation (Chrome, Edge & Other Browsers)

- **SDK:** Official Firebase Modular Web SDK (`firebase@latest`, `firebase/ai`, `firebase/app-check`, `firebase/remote-config`, `firebase/auth`).
- **Initialization Pattern:**
  - Initialize `AppCheck` with `ReCaptchaEnterpriseProvider` (debug token via gitignored `NEXT_PUBLIC_APP_CHECK_DEBUG_TOKEN` in dev only — **never hardcoded**).
  - Initialize AI Logic with `getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true })` to enforce 5-minute replay-protected tokens.
  - Create hybrid model with `getGenerativeModel(ai, { model: remoteConfigModelName, mode: InferenceMode.PREFER_ON_DEVICE })` — always specifying a **stable Gemini 3+/4 cloud fallback model** fetched from Remote Config (never Gemini 1.x/2.x deprecated models, never `-latest`).
- **Browser Capability Detection:**
  - Chrome 139+ / supported Chromium Edge with built-in Gemini Nano: runs locally via Firebase Hybrid SDK (`PREFER_ON_DEVICE`).
  - Safari, Firefox, older Edge/Chrome, mobile browsers: Firebase Hybrid SDK automatically and silently routes to the configured cloud Gemini model — zero broken UI.
- **Large File Handling:** Files <= 20 MB may pass as inline Base64 parts; files > 20 MB (long videos, full textbooks) upload to **Cloud Storage for Firebase** (user-scoped path) and pass via Cloud Storage URI to avoid HTTP 413 errors.

### 5.4 Android Platform Implementation (Kotlin + Jetpack Compose + Gemini Nano 4)

- **Minimum Requirements:** Android API Level 26+ (Android 8.0+), Kotlin Coroutines + Flow, Jetpack Compose Material 3 themed with Pears' Crisp Light / Warm Paper / Calm Dark design tokens.
- **Dependencies (`app/build.gradle.kts`):**
  - `platform("com.google.firebase:firebase-bom:<latest>")`
  - `com.google.firebase:firebase-ai`
  - `com.google.firebase:firebase-ai-ondevice`
  - `com.google.mlkit:genai-prompt:1.0.0-beta4` (for direct Gemini Nano lifecycle telemetry, token counting, warmup, and KSP Structured Output where needed)
  - `com.google.firebase:firebase-appcheck-playintegrity` (release) & `firebase-appcheck-debug` (debug builds only, debug secret injected via gitignored `local.properties` `manifestPlaceholders`)
  - `com.google.firebase:firebase-config`, `firebase-auth`, `firebase-firestore`, `androidx.room:*`
- **Gemini Nano 4 Lifecycle & Setup Resilience:**
  1. **Preflight Status Check:** Always call `generativeModel.checkStatus()` *before* displaying on-device UI controls:
     - `AVAILABLE`: Call `warmup()` on workspace entry to pre-load Nano into memory and cut first-token latency.
     - `DOWNLOADABLE`: Show a non-intrusive card in Settings/Banner ("Enable Private Offline AI — Download Gemini Nano") and stream progress via `download().collect { DownloadStarted / DownloadProgress / DownloadCompleted / DownloadFailed }`. Meanwhile, route prompts smoothly to cloud.
     - `DOWNLOADING`: Show quiet progress ring; route prompts to cloud until ready.
     - `UNAVAILABLE`: Silently route to cloud; never show scary errors.
  2. **Token Window Guard:** Always call `countTokens(request)` before on-device execution; if `totalTokens >= 3500` (Remote Config threshold) or expected output exceeds local budget, automatically route to cloud Gemini via Firebase AI Logic.
  3. **Multimodal Local Input:** Support up to 10 whiteboard/textbook page bitmaps + text prompt locally via `ImagePart(bitmap)` when within token limits.
  4. **AICore Error Handling Matrix:**
     - `4-CONNECTION_ERROR / 601-BINDING_FAILURE` → Silent cloud fallback + optional non-blocking tip in Diagnostics ("Update Android AICore").
     - `3-PREPARATION_ERROR / 606-FEATURE_NOT_FOUND` (including unlocked bootloader devices) → Mark device cloud-only for current session; zero user-facing crash.
     - `1-DOWNLOAD_ERROR / 0-UNKNOWN` → Retry backoff when network resumes; use cloud immediately.
     - **AICore Per-App Inference Quota Exceeded** → Automatic fallback to cloud Gemini with subtle badge switch.

---

## 6. Live Lecture Recording & Offline-First Notes Vault (Web & Android)

### 6.1 Functional Flow

```mermaid
sequenceDiagram
  actor Student
  participant Rec as Live Recorder (Web / Android)
  participant LocalDB as Local Vault (IndexedDB / Room)
  participant Nano as On-Device Gemini Nano
  participant Cloud as Firestore + Cloud Storage (Optional Sync)
  participant WS as Pears Multi-Format Workspace

  Student->>Rec: Tap Record Lecture
  loop Every 60-90 seconds (or on Pause)
    Rec->>LocalDB: Append audio chunk + live transcript segment
    Rec->>Nano: Summarize latest chunk (non-verbose, 2-3 bullets)
    Nano-->>Rec: Concise rolling note bullets
    Rec->>LocalDB: Persist rolling bullets locally
  end
  Student->>Rec: Tap "I Lost Track" Marker (ADHD focus rescue)
  Rec->>LocalDB: Save timestamped bookmark + 30-sec recap request
  Student->>Rec: Tap Stop & Save
  Rec->>LocalDB: Finalize Note + Onboard to Notes Vault
  opt Authenticated & Online
    LocalDB-->>Cloud: Background encrypted sync
  end
  Student->>WS: Tap "Open in Workspace" from Notes Vault
  WS->>Student: Expand workspace & ask preferred format (Bullets / Table / Diagram / Tasks / Audio)
```

### 6.2 Core Capabilities

- **Cross-Platform Recording:**
  - **Web:** `MediaRecorder` API (`audio/webm;codecs=opus`) + continuous live transcription (Web Speech API where supported, with client-side chunked fallback / Gemini multimodal audio transcription when synced to cloud) + IndexedDB / Origin Private File System (OPFS) persistence so closing a tab never loses a lecture.
  - **Android:** Foreground Service with persistent notification (continues recording reliably with screen locked or while switching apps), local `MediaRecorder` (`audio/mp4` AAC), on-device `SpeechRecognizer` / local audio buffering, and Room SQLite database persistence.
- **Low-Cognitive-Load Recording HUD:**
  - Calm waveform indicator, elapsed timer, **one giant Pause/Resume button**, **one "I Lost Track" quick-flag button** (auto-marks timestamp and generates a 2-sentence plain-English catch-up summary of the last 60 seconds!), and a quiet live-updating bullet feed (capped to concise non-verbose bullets).
- **Onboarding & Access in Notes Vault:**
  - Every stopped recording automatically receives a clean AI-generated title, date, duration, concise summary preview, and course/topic tag — stored locally immediately and visible in **Notes Vault** (`/app/notes` on Web, **Notes** bottom tab on Android).
  - **One-Tap "Open in Workspace":** Loads the note's transcript, audio timeline, and "I Lost Track" bookmarks directly into the full Pears Workspace so the student can ask for tables, diagrams, equations, code examples, task lists, or an audio walkthrough.
- **Privacy & Consent Notice:** Subtle reminder banner on first recording to respect classroom recording policies; raw audio stays local-only unless the user enables Cloud Sync.

---

## 7. Agentic Architecture & Multi-Format Output Engine

### 7.1 Agentic Harness Design

Pears uses a clean, deterministic, **tool-calling agent harness** inspired by `chatpye-dev`'s role-and-tool boundary design (`assertToolAllowed`), refactored strictly for neurodivergent learning:

1. **Orchestrator (`PearsHarness`):**
   - Receives user input or captured resource.
   - Runs **Hybrid Route Classifier** (token count + modality + device capability + Remote Config policy → On-Device vs. Cloud).
   - Enforces **Concise-First System Prompt** (short sentences, active voice, max 3-line paragraphs, bold key concepts, zero filler phrases like *"Certainly! Here is a comprehensive overview..."*).
   - Emits typed UI events (`resource_captured`, `format_choice_prompt`, `tool_started`, `stream_delta`, `artifact_ready`, `inference_source_badge`) so the workspace expands predictably.

2. **Proactive Post-Capture Format Chooser:**
   - The moment ANY resource (YouTube URL, video, PDF, textbook chapter, image, or recorded lecture note) finishes ingestion, the agent **does NOT dump a 1,000-word essay**.
   - Instead, it outputs a 1-sentence confirmation (*"I've read your Biology Lecture (24 min). How would you like to explore it first?"*) and renders an interactive **Format Picker Card** inside the conversation:
     - **Bullet Summary** (Key points only — fast & concise)
     - **Table** (Compare concepts, dates, formulas, or pros/cons)
     - **Diagram / Visual Map** (Flowchart, mind map, or scientific schematic)
     - **Step-by-Step Guide** (Numbered walkthrough in plain English)
     - **Break Into Tasks** (Turn reading/assignment into 10–15 min steps)
     - **Audio Walkthrough** (Calm spoken explanation)

3. **Tool Registry (Strictly Schema-Validated via Zod / Gemini Function Calling):**

| Tool Name | Purpose & Output Format | Rendering Target in Expandable Canvas | Execution Tier |
|---|---|---|---|
| `generate_bullet_summary` | Non-verbose hierarchical bullets (3–7 takeaways + glossary of tricky terms). | Canvas **Summary** tab (with Reading Level toggle) | `PREFER_ON_DEVICE` (< 3.5k tokens) / Cloud |
| `generate_structured_table` | Outputs strict JSON `{ title, columns[], rows[][], takeaway }`. | Interactive sortable/searchable **Table** view with CSV/Markdown copy | `PREFER_ON_DEVICE` / Cloud |
| `generate_diagram_schematic` | Dual-engine diagramming:<br>1) **Structured Diagrams:** Validated Mermaid/SVG (flowcharts, timelines, concept maps, sequence, state) rendered cleanly in light/warm/dark themes.<br>2) **Publication Scientific Schematics** (inspired by `K-Dense-AI/scientific-schematics`): For biological pathways, anatomy, circuits, physics setups, invokes Firebase AI Logic **Nano Banana** image model + automated vision self-critique pass for label legibility and accuracy. | Zoomable, pan-able **Diagram** tab with PNG/SVG download | Mermaid: Hybrid<br>Nano Banana Schematic: Cloud |
| `generate_visual_explainer` | Inspired by `nicobailon/visual-explainer`: Generates a clean, self-contained, sandboxed HTML/CSS/SVG visual card deck or interactive concept map (`prefers-reduced-motion` compliant, zero external scripts, inherits Pears Crisp Light / Warm Paper / Calm Dark theme). | Sandboxed `iframe` (`sandbox="allow-scripts"` no-origin) **Visual Explainer** tab with Print/Export HTML | Cloud Gemini |
| `generate_step_by_step` | Numbered sequential guide with collapsible "Why?" hints, real-world analogy toggle, and progress checkmarks. | Interactive **Steps** view (one step highlighted at a time in Focus Mode) | `PREFER_ON_DEVICE` / Cloud |
| `decompose_assignment_tasks` | Breaks an assignment/syllabus/reading into atomic tasks (`title`, `minutes`, `difficulty`, `firstFiveMinAction`, `dependencies`). | Interactive **Task Checklist** with built-in gentle Pomodoro/focus timer (no stressful flashing red countdowns) | `PREFER_ON_DEVICE` / Cloud |
| `generate_code_explainer` | Clean syntax-highlighted code with line-by-line plain-English annotations and "Run/Trace mentally" walkthrough. | **Code** tab with copy button + line-focus highlight | Hybrid |
| `generate_equation_explainer` | Renders LaTeX formulas via KaTeX + plain-English **Symbol Glossary Table** (every variable explained simply) + worked numeric example. | **Math / Equations** tab | Hybrid |
| `generate_audio_walkthrough` | Synthesizes calm, clear spoken audio directly on the client via Firebase AI Logic **Gemini 3.8 TTS** (`gemini-3.8-flash-lite-tts` for fast everyday read-aloud / accessibility narration across 103 languages; `gemini-3.8-flash-tts` for studio-grade 2-speaker study dialogues & complex terminology across 132 languages — **never** the shut-down `gemini-3.1-flash-tts-preview`). Uses verbatim `TextPart` scripts with `SpeechMetadata(style, speaker)` (e.g., `"calm, clear, unhurried tutor"`) and angle-bracket pause tags (`<short pause>`, `<long pause>`), never legacy `[Audio Profile]` blocks, and omits unsupported sampling params (`temperature`, `topP`, `topK`, `systemInstruction`). Supports `generateContentStream` (`audio/l16` 24 kHz 16-bit mono PCM via Web Audio API / Android `AudioTrack`) for instant time-to-first-audio and unary `generateContent` (`audio/wav` with 44-byte RIFF header) for save/download, plus offline OS/Web Speech TTS fallback. | Persistent mini **Audio Player** bar (`0.75x / 1.0x / 1.25x / 1.5x` speed, voice picker from 30 core prebuilt voices like `Kore`, `Charon`, `Erinome`, `Vindemiatrix`, `Sulafat`) + Single-Speaker & 2-Speaker Study Dialogue modes | Cloud Gemini 3.8 TTS + Offline OS TTS fallback |
| `save_artifact_to_notes` | Persists any generated table, summary, diagram, or task plan back into the student's Local Notes Vault. | Confirmation toast + linked card in Notes Vault | Local + Sync |

4. **Iterative Follow-Up Conversations:**
   - Once an artifact is open in the Canvas, every follow-up message ("make step 3 simpler", "turn this into a table", "explain the equation in paragraph 2", "add a code example in Python", "read this aloud slowly") passes the active resource context + current artifact reference to the harness, updating the Canvas smoothly without losing previous tabs.

---

## 8. Security, Privacy & Firebase Production Readiness Requirements

All items from the **Firebase AI Logic Production Checklist** are mandatory release gates before public launch.

### 8.1 Environment & Project Hygiene
- **FR-SEC-01 (Separate Firebase Projects):** Provision three isolated projects: `pears-dev`, `pears-staging`, and `pears-prod`. Never share API keys, App Check tokens, or Firestore data across environments.
- **FR-SEC-02 (Mandatory AI Logic Provisioning):** Run `npx -y firebase-tools@latest init ailogic` on every Firebase project to enable the Gemini API service properly (preventing `PERMISSION_DENIED` errors).

### 8.2 Access Control & Abuse Prevention
- **FR-SEC-03 (Enforce Firebase App Check + Replay Protection):**
  - **Web:** `ReCaptchaEnterpriseProvider` with `isTokenAutoRefreshEnabled: true` and `getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true })`.
  - **Android:** `PlayIntegrityAppCheckProviderFactory` in release builds with `Firebase.ai(backend = GenerativeBackend.googleAI(), useLimitedUseAppCheckTokens = true)`.
  - **Enforce App Check** in Firebase Console for Firebase AI Logic, Firestore, and Cloud Storage (aligned with Firebase's automatic enforcement effective November 2, 2026).
  - **Debug Tokens:** Never hardcode or commit debug tokens. Use `NEXT_PUBLIC_APP_CHECK_DEBUG_TOKEN` (Web gitignored `.env.local`) and `APP_CHECK_DEBUG_TOKEN` (Android gitignored `local.properties` → `manifestPlaceholders`), and encrypted CI secrets.
- **FR-SEC-04 (Restrict Firebase API Keys in Google Cloud Console):**
  - **Application Restrictions:** Restrict Web API keys by exact HTTP referrers (`https://pears.app/*`, preview/localhost only in dev project); restrict Android API keys by package name (`app.pears.android`) + release SHA-1 fingerprint.
  - **API Restrictions Allowlist:** Strictly allowlist ONLY required APIs: `firebasevertexai.googleapis.com` (Firebase AI Logic), Identity Toolkit / Firebase Auth, Firestore, Cloud Storage, Firebase Installations, Firebase Remote Config, and App Check.
- **FR-SEC-05 (Enforce Authenticated-Users Mode):**
  - Enable **Authenticated-Users Mode** on Firebase AI Logic so every cloud AI request must carry a valid Firebase Authentication token (unauthenticated requests rejected with `401: unauthenticated`).
  - Supported Auth providers: Google Sign-In + Email/Password (Firebase Auth). Offline local-only note recording and on-device Nano summarization work even before sign-in; cloud handoff triggers a calm 1-click sign-in modal.
- **FR-SEC-06 (Firestore & Cloud Storage Security Rules):**
  - Strict owner-only rules: users can read/write ONLY `/users/{uid}/**` when `request.auth != null && request.auth.uid == uid`.
  - Validate file MIME types and max upload sizes in Storage rules (e.g., max 100 MB video/audio, max 50 MB PDF, max 10 MB image).
  - Audit all security rules via the installed `firebase-security-rules-auditor` skill and automated Firebase Emulator unit tests before deployment.
- **FR-SEC-07 (Sandboxed Visual Explainer Rendering):**
  - All AI-generated HTML Visual Explainers run inside strictly sandboxed `iframe` containers with restrictive CSP (`default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:`), preventing XSS, cookie theft, or external tracking beacons.

### 8.3 Monitoring, Quotas & Billing Protection
- **FR-OBS-01 (Firebase AI Monitoring & Cloud Trace):** Enable Firebase AI Monitoring in the Firebase Console to track request volume, on-device vs. cloud split ratio, latency (P50/P95), token consumption, and error rates, with Cloud Trace inspection for slow cloud requests.
- **FR-OBS-02 (Per-User Rate Limits & Project Quotas):** Configure per-user RPM rate limits in Firebase AI Logic (start at **30 RPM per authenticated user**, tightened from the 100 RPM default) plus GCP project-level token/request quotas to prevent denial-of-wallet attacks.
- **FR-OBS-03 (Blaze Plan Budget Alerts & Spend Caps):** Configure Google Cloud Billing budget alerts at 50%, 80%, and 100% thresholds + automated spend cap / circuit-breaker notifications for `pears-prod`.
- **FR-OBS-04 (Crashlytics & Error Telemetry):** Firebase Crashlytics on Android + structured client error logging on Web (stripping all PII and student note content).

### 8.4 Dynamic Configuration Management
- **FR-CFG-01 (Stable Models Only — Zero Hardcoded Versions):**
  - Production **MUST** use only **stable Gemini 3+/4 model versions** verified against `https://firebase.google.com/docs/ai-logic/models.md.txt` (e.g., `gemini-4-hydrogen` or current GA Gemini Flash/Pro tier). **NEVER** deploy Gemini 1.x/2.x deprecated models, preview strings, or `-latest` aliases to production.
- **FR-CFG-02 (Firebase Remote Config + Server Prompt Templates):**
  - Manage all runtime AI parameters remotely via `remote_config.json` (deployed with `npx -y firebase-tools@latest deploy --only remoteconfig`) with safe in-app defaults:
    - `ai_cloud_model_primary` (stable GA model for long-doc & multi-format)
    - `ai_cloud_model_fast` (stable low-latency fallback)
    - `ai_tts_model_fast` (default `gemini-3.8-flash-lite-tts` — everyday read-aloud & accessibility summaries)
    - `ai_tts_model_studio` (default `gemini-3.8-flash-tts` — 2-speaker study dialogues & multilingual terminology)
    - `ai_tts_default_voice` (default `Vindemiatrix` or `Charon` / `Kore` from 30 core prebuilt voices)
    - `ai_schematic_image_model` (Nano Banana image model)
    - `ai_vertex_location` (`global` default, or regional override by user country when using Agent Platform / Vertex AI backend)
    - `on_device_token_threshold` (default `3500`)
    - `ai_max_output_tokens_concise` (default `1024`)
    - `minimum_app_version_web` & `minimum_app_version_android` (for gentle upgrade prompts)
  - Use **Firebase Server Prompt Templates** where available so neurodivergent formatting prompts can be tuned server-side without pushing an app release.

---

## 9. System & Data Architecture

### 9.1 High-Level Architecture

```mermaid
flowchart TB
  subgraph Clients["Client Platforms"]
    Web["Web App (Next.js 15 PWA - Chrome / Edge / Safari / Firefox)"]
    Android["Android App (Kotlin + Jetpack Compose, API 26+)"]
  end

  subgraph OnDevice["On-Device Local Layer (Fast, Private, Offline)"]
    WebLocal["IndexedDB + OPFS Vault + MediaRecorder + Chrome Gemini Nano"]
    AndLocal["Room SQLite Vault + Foreground Audio Service + Android AICore Gemini Nano 4"]
  end

  subgraph Firebase["Firebase & Google Cloud Platform"]
    AppCheck["Firebase App Check (reCAPTCHA Enterprise / Play Integrity + Replay Protection)"]
    Auth["Firebase Auth (Authenticated-Users Mode)"]
    RemoteCfg["Firebase Remote Config + Server Prompt Templates"]
    AILogic["Firebase AI Logic (Gemini GA / Nano Banana / Gemini TTS)"]
    Firestore["Cloud Firestore (User-Isolated Sync)"]
    Storage["Cloud Storage for Firebase (Large PDFs / Videos / Synced Audio)"]
    Hosting["Firebase App Hosting / Cloud Run (Next.js SSR & Ingestion Helpers)"]
    Monitor["Firebase AI Monitoring + Cloud Trace + Billing Alerts"]
  end

  Web --> WebLocal
  Android --> AndLocal
  Web --> AppCheck
  Android --> AppCheck
  AppCheck --> Auth
  Auth --> AILogic
  Auth --> Firestore
  Auth --> Storage
  RemoteCfg --> Web
  RemoteCfg --> Android
  Web --> Hosting
  Hosting --> Storage
  AILogic --> Monitor
```

### 9.2 Core Data Model (Local-First + Optional Firestore Sync)

#### Local Store (`IndexedDB` on Web / `Room` on Android) & Firestore (`/users/{uid}/...`)

1. **`notes/{noteId}` (Local Notes Vault & Live Recordings)**
   - `id`, `uid`, `title`, `sourceType` (`live_recording` | `youtube` | `pdf` | `video_upload` | `image` | `text` | `assignment`)
   - `createdAt`, `updatedAt`, `durationSeconds?`, `courseTag?`, `syncStatus` (`local_only` | `syncing` | `synced`)
   - `localAudioRef?` (OPFS handle / Android file URI), `cloudAudioUrl?`
   - `rawTranscript` (array of `{ startSec, endSec, text }`)
   - `lostTrackMarkers` (array of `{ timestampSec, catchUpSummary }`)
   - `conciseSummary` (`{ headline, bullets[], keyTerms[] }`)
   - `tokenCountEstimate`, `lastInferenceSource` (`on_device` | `cloud`)

2. **`workspaces/{workspaceId}` (Interactive Study Sessions)**
   - `id`, `uid`, `sourceNoteId` / `resourceRef`, `sourceType`, `title`, `processingState` (`capturing` | `extracting` | `ready` | `failed`)
   - `preferredInitialFormat?` (`bullets` | `table` | `diagram` | `steps` | `tasks` | `audio`)
   - `activeArtifactId?`, `createdAt`, `updatedAt`

3. **`workspaces/{workspaceId}/messages/{messageId}`**
   - `id`, `role` (`user` | `assistant` | `format_prompt`), `text`, `toolCalls[]`, `artifactId?`, `inferenceSource` (`on_device` | `cloud`), `createdAt`

4. **`workspaces/{workspaceId}/artifacts/{artifactId}` (Expandable Canvas Items)**
   - `id`, `type` (`summary` | `table` | `diagram_mermaid` | `diagram_schematic` | `visual_explainer` | `steps` | `tasks` | `code` | `equation` | `audio`)
   - `title`, `payload` (typed JSON / Mermaid / sanitized HTML / LaTeX / WAV blob ref), `readingLevel`, `version`, `createdAt`

5. **`users/{uid}/preferences/accessibility`**
   - `theme` (`crisp_light` | `warm_paper` | `calm_dark`), `fontFamily`, `lineHeight`, `letterSpacing`, `readingRuler`, `reducedMotion`, `verbosity` (`brief` | `balanced` | `detailed`), `defaultFormat`, `ttsVoice`, `ttsSpeed`, `cloudSyncEnabled`

---

## 10. Comprehensive Functional & Non-Functional Requirements

### 10.1 Functional Requirements Checklist

| ID | Category | Requirement | Platform | Priority |
|---|---|---|---|---|
| **FR-01** | Landing & Entry | Clean `#FFFFFF` landing page matching attached UI aesthetic with single-step entry to Workspace or Live Recorder. | Web | P0 |
| **FR-02** | Entrant UX | Simplified entrant dashboard with max 3 clear actions (Drop/Paste Resource, Record Lecture, Open Note) and zero clutter. | Web, Android | P0 |
| **FR-03** | Ingestion | Support YouTube URL intake (transcript + metadata extraction), local video upload, PDF/textbook upload, image/whiteboard capture, and pasted text/assignment prompts. | Web, Android | P0 |
| **FR-04** | Large Files | Automatically upload files > 20 MB to user-scoped Cloud Storage for Firebase and pass URI to Firebase AI Logic. | Web, Android | P0 |
| **FR-05** | Live Recording | One-tap live audio recording with real-time transcription and periodic concise on-device rolling bullet summaries. | Web, Android | P0 |
| **FR-06** | ADHD Rescue | One-tap **"I Lost Track"** marker during live recording that bookmarks the timestamp and generates a 2-sentence catch-up recap. | Web, Android | P0 |
| **FR-07** | Local Notes Vault | Store recorded notes locally offline (IndexedDB/OPFS on Web, Room on Android) with search, course tags, audio playback, and optional cloud sync. | Web, Android | P0 |
| **FR-08** | Note-to-Workspace | One-tap **"Open in Workspace"** on any saved note to immediately launch multi-format AI interaction. | Web, Android | P0 |
| **FR-09** | Hybrid Inference | Route short tasks (< 3,500 tokens) via `InferenceMode.PREFER_ON_DEVICE` (Gemini Nano) and seamlessly fall back to Cloud Gemini when unavailable or over token budget. | Web, Android | P0 |
| **FR-10** | Transparency Badge | Display a quiet, honest execution badge (`On-Device · Private` vs `Cloud`) on every generated message/artifact. | Web, Android | P0 |
| **FR-11** | Proactive Format Prompt | Immediately after resource capture, agent asks the user which format they want via 1-tap format pills before generating long output. | Web, Android | P0 |
| **FR-12** | Expandable Canvas | Smoothly expand workspace into split Conversation + Multi-Format Artifact Canvas (Gemini / ChatGPT style) with full-screen expand & tab history. | Web, Android | P0 |
| **FR-13** | Bullet Summary | Generate concise, non-verbose bullet summaries with adjustable reading level and key-term definitions. | Web, Android | P0 |
| **FR-14** | Tables | Generate structured JSON comparison/summary tables with sorting, filtering, and copy/export. | Web, Android | P0 |
| **FR-15** | Diagrams & Schematics | Generate clean Mermaid/SVG diagrams AND publication-quality scientific schematics (Nano Banana + critic loop) with zoom/pan/export. | Web, Android | P1 |
| **FR-16** | Visual Explainer | Generate sandboxed self-contained HTML/SVG interactive visual explainers (`nicobailon/visual-explainer` pattern) honoring theme & reduced motion. | Web, Android | P1 |
| **FR-17** | Step-by-Step | Generate numbered step-by-step explanations with progressive disclosure and analogy mode. | Web, Android | P0 |
| **FR-18** | Assignment Tasks | Break assignments/readings into manageable micro-tasks (5–20 min) with a highlighted "First 5-Minute Step", checkable progress, and gentle timer. | Web, Android | P0 |
| **FR-19** | Code & Equations | Render syntax-highlighted annotated code sections and KaTeX equations with plain-English symbol glossaries. | Web, Android | P1 |
| **FR-20** | Audio Output (TTS) | Synthesize calm spoken walkthroughs (single-speaker or 2-speaker study dialogue) directly on Web (Next.js) and Android (Kotlin) via Firebase AI Logic **Gemini 3.8 TTS** (`gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`) using `SpeechMetadata.style`, `<short pause>` tags, streaming 24 kHz PCM (`audio/l16`), unary WAV (`audio/wav`) export, 8,192-token input chunking, and offline OS/Web Speech TTS fallback. | Web, Android | P1 |
| **FR-24** | Fresh Codebase Hygiene | All newly authored files, footers (`© 2026 Pears`), migrations, docs, and metadata must carry current **November 2026** dates — never legacy dates from `chatpye-dev` or the HTML UI reference. | Web, Extension, Android | P0 |
| **FR-25** | Chrome Extension (`Pears Extension`) | Manifest V3 Chrome Extension with calm Side Panel: 1-click capture of active YouTube video, PDF, or webpage; instant concise on-device Gemini Nano summary (fallback to cloud via Firebase AI Logic); save directly to Notes Vault; and 1-click **"Open in Pears Workspace"** on the assigned Cloud Run / Firebase URL. | Chrome Extension | P0 |
| **FR-21** | Accessibility Bar | Persistent Sensory Settings bar: Crisp Light / Warm Paper / Calm Dark themes, Lexend / Atkinson / OpenDyslexic fonts, line-spacing, reading ruler, zero-motion, brief mode. | Web, Android | P0 |
| **FR-22** | Android Nano 4 | Full ML Kit GenAI Prompt / Firebase AI On-Device lifecycle (`checkStatus`, `download` progress UI, `warmup`, `countTokens`, AICore error handling, API 26+). | Android | P0 (Phase 5) |
| **FR-23** | Security & Ops | App Check enforced + replay protection, API key restrictions, Authenticated-Users Mode, Remote Config model switching, AI Monitoring, rate limits, spend caps. | Web, Android | P0 |

### 10.2 Non-Functional Requirements

- **Performance:** First token < 400 ms on-device (after `warmup()`); < 1.5 s streaming start on cloud; Landing LCP < 1.5 s.
- **Offline Resilience:** 100% of recording, Notes Vault browsing, and Gemini Nano short-note summarization (on supported devices) must work with zero network connectivity.
- **Accessibility Compliance:** WCAG 2.2 AA minimum (AAA target for body text contrast), full keyboard navigation, screen-reader ARIA landmarks and live regions (`aria-live="polite"` for streaming updates without overwhelming screen readers).
- **Privacy:** Local-only notes never leave the user's device unless the user explicitly enables Cloud Sync or triggers a Cloud Handoff action. Zero training on student notes.
- **Reliability:** Zero uncaught crashes when AICore or Chrome Built-in AI is unavailable, downloading, or on an unlocked bootloader; clean automatic fallback to Cloud.

---

## 11. Phased Implementation Roadmap

### Phase 0 — Firebase Infrastructure, Security & Repo Bootstrap (Week 1)
- Initialize clean Pears monorepo structure (`apps/web`, `apps/android`, `packages/shared-schemas`, `firebase/`).
- Set up separate Firebase projects (`pears-dev`, `pears-staging`, `pears-prod`), run `npx -y firebase-tools@latest init ailogic`, enable Firebase Auth, Firestore, Cloud Storage, Remote Config, and App Check (reCAPTCHA Enterprise + Play Integrity).
- Configure `remote_config.json` with verified stable Gemini 3+/4 model names, thresholds, and location settings.
- Write & audit `firestore.rules` and `storage.rules` (owner-only isolation).
- Port clean ingestion utilities from `chatpye-dev` (`youtube.ts`, `text-chunking.ts`, resource state machine) — zero AWS/Clerk/MongoDB code.

### Phase 1 — Clean Design System, Landing Page & Simplified Entrant UI (Weeks 2–3)
- Build the Pears Design System (`Crisp Light` matching attached HTML, `Warm Paper`, `Calm Dark`, neurodivergent typography & spacing tokens, Sensory Bar).
- Build the Landing Page (`/`) and Simplified Entrant Space (`/app`) with Firebase Auth sign-in and guest/offline local start.
- Implement multi-source intake (YouTube URL, PDF/textbook text & page extraction, local video/audio upload, whiteboard photo, pasted text).

### Phase 2 — Hybrid Inference Engine, Live Lecture Recorder & Local Notes Vault (Weeks 3–5)
- Implement `PearsHybridAI` service using Firebase AI Logic Web SDK (`InferenceMode.PREFER_ON_DEVICE`, `useLimitedUseAppCheckTokens: true`, token-count preflight, automatic cloud handoff, Remote Config model resolution).
- Build Web Live Lecture Recorder (`MediaRecorder` + live transcription + rolling concise on-device summaries + **"I Lost Track"** rescue button).
- Build offline-first Local Notes Vault (IndexedDB/OPFS + optional Firestore/Storage sync) with **"Open in Workspace"** deep-linking.

### Phase 3 — Agentic Harness & Expandable Multi-Format Workspace (Weeks 5–7)
- Build `PearsHarness` orchestrator with Proactive Post-Capture Format Chooser and schema-validated tool calling.
- Build the Gemini/ChatGPT-style **Expandable Format Canvas** with full-screen mode and artifact tabs:
  - Concise Bullet Summaries & Step-by-Step Walkthroughs
  - Interactive Sortable Tables
  - Manageable Assignment Task Breakdown + gentle Focus Timer
  - Code Sections & KaTeX Equation + Symbol Glossary
  - Mermaid/SVG Diagrams + Nano Banana Scientific Schematics + Sandboxed Visual Explainers
  - Streaming Gemini TTS Audio Walkthrough Player + WAV export + offline SpeechSynthesis fallback.

### Phase 4 — Production Security Hardening, QA & Web Launch (Week 8)
- Complete full **Firebase AI Logic Production Checklist** verification:
  - App Check enforced + replay protection tested (verify 403 without token, 200 with limited-use token)
  - API key HTTP referrer & API allowlist restrictions locked in GCP Console
  - Authenticated-Users Mode enforced (verify 401 unauthenticated)
  - AI Monitoring dashboards, 30 RPM per-user rate limit, Blaze budget alerts & spend caps active
- Accessibility audit (keyboard, NVDA/VoiceOver, contrast, reduced motion, dyslexia font verification) + Playwright E2E suite.
- Deploy live Web app to Firebase App Hosting / Cloud Run.

### Phase 5 — Native Android App with Gemini Nano 4 (Weeks 9–12)
- Scaffold Kotlin + Jetpack Compose Android app (`apps/android`, minSdk 26) mirroring Pears' Crisp Light / Warm Paper / Calm Dark theme and Sensory Bar.
- Integrate Firebase AI Logic Android SDK (`firebase-ai`, `firebase-ai-ondevice`), ML Kit GenAI Prompt API (`com.google.mlkit:genai-prompt:1.0.0-beta4`), Play Integrity App Check (`useLimitedUseAppCheckTokens = true`), and Remote Config.
- Implement full Gemini Nano 4 lifecycle (`checkStatus`, download progress banner, `warmup`, `countTokens`, AICore error handling, multimodal camera/whiteboard `ImagePart`).
- Build Android Foreground Service Live Lecture Recorder + Room offline Notes Vault + Firestore bi-directional sync with Web.
- Build native Compose Expandable Multi-Format Workspace (including `AudioTrack` streaming 24 kHz PCM playback for Gemini TTS and WebView sandbox for Visual Explainers).
- Internal & Play Store testing with Play Integrity + API key SHA-1 restrictions verified.

---

## 12. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Gemini Nano unavailable on user's browser or older Android phone** | Local inference fails or stalls | `PREFER_ON_DEVICE` + `checkStatus()` preflight silently routes to Cloud Gemini; never block UI or expose AICore/Chrome errors. |
| **Long lecture/textbook exceeds Nano's 4,000-token limit** | Truncated or degraded summary | Strict `countTokens()` preflight gate (`< 3500` tokens on-device); automatic chunking for live notes and automatic Cloud handoff for long docs. |
| **API abuse / unexpected Blaze billing spike** | Denial-of-wallet | Enforced App Check with limited-use replay-protected tokens + Authenticated-Users Mode + 30 RPM per-user rate limit + GCP budget alerts & spend caps + on-device offloading of routine tasks. |
| **Model deprecation breaks live apps** | Production outage | Zero hardcoded models; all cloud model IDs managed dynamically via Firebase Remote Config + stable Gemini 3+/4 versions only. |
| **Verbose or visually noisy AI output overwhelms neurodivergent students** | Core UX failure | Concise-first system instructions, proactive format picker before dumping text, strict paragraph length limits, Sensory Bar defaults. |
| **YouTube transcript unavailable on some videos** | Empty context | Graceful fallback to Gemini multimodal video/audio analysis via Cloud Storage or prompt user to upload caption/audio. |

---

## 13. Google Cloud & Firebase Setup Checklist (Actions Needed Before Phase 0 Build)

To provision Pears cleanly and securely on your Google Cloud & Firebase account, here is every item we will configure together:

1. **Firebase / GCP Project Selection:** Confirm whether to create new isolated projects (`pears-dev`, `pears-prod`) or attach to an existing GCP billing account (Blaze plan is needed for Nano Banana schematics, Cloud Storage > free tier, and production quotas).
2. **Firebase CLI / Plugin Connection:** Connect the **Firebase** plugin (or sign in via `npx firebase-tools login`) so we can run:
   - `npx -y firebase-tools@latest init ailogic` (mandatory to enable Firebase AI Logic)
   - `npx -y firebase-tools@latest deploy --only firestore:rules,storage,remoteconfig`
3. **reCAPTCHA Enterprise Site Key (Web App Check):** Create a reCAPTCHA Enterprise key in Google Cloud Console for your web domains and bind it in Firebase Console → App Check.
4. **Play Integrity & SHA-1 (Android Phase 5):** Register Android app package (`app.pears.android`) and release SHA-1 in Firebase Console & GCP API key restrictions.
5. **Firebase Console Security Switches:**
   - Enforce **App Check** on Firebase AI Logic, Firestore, and Cloud Storage.
   - Enable **Authenticated-Users Mode** on Firebase AI Logic.
   - Set **Per-User Rate Limit** (recommended: 30 RPM) & **Blaze Budget Alerts / Spend Cap**.
6. **Confirm Current Stable Model IDs:** Verify the exact GA Gemini 3+/4 text, TTS, and image model IDs active in your project from `https://firebase.google.com/docs/ai-logic/models.md.txt` and store them in `remote_config.json`.

---

## 14. University & Enterprise Production Roadmap (Zero-Clutter Institutional Architecture)

To sell and deploy **Pears** across universities (US Disability Support Services / ADA Title II compliance, UK Disabled Students' Allowance / DSA, campus-wide licenses) **without ever compromising Pears' whisper-clean student interface**, institutional power should live **behind the scenes** and in a separate `/institution` admin portal — never inside the student's study screen.

### 14.1 Tier 1 — Cloud Storage & Durable Media Infrastructure
- **User-Scoped Cloud Storage for Firebase + Signed URLs:** Store uploaded textbook PDFs, lecture slides, high-bitrate live lecture recordings, and synthesized WAV audio files in user-isolated buckets (`/users/{uid}/uploads`, `/users/{uid}/recordings`) with lifecycle archival rules and per-student storage quotas (e.g., 5 GB free / 50 GB university seat).
- **Large-Document & Scanned PDF Pipeline:** Server-side PDF text + layout + math OCR (Document AI / Gemini multimodal PDF file URI) so even scanned 400-page course packs or handwritten lab sheets become readable, searchable, and clickable inside the expandable Left Source Panel with page-level citations.
- **Audio-Synced Timestamps (Genio / Glean Parity):** Link every concise rolling bullet and "I Lost Track" marker to its exact audio millisecond so students tap any bullet to jump straight to that moment in the professor's recording.

### 14.2 Tier 2 — University Identity, LMS Interoperability & Zero-Friction Access
- **University SSO (SAML 2.0 / OIDC) & `.edu` Auto-Provisioning:** Firebase Identity Platform SAML/OIDC federation with **Microsoft Entra ID (Azure AD), Okta, Google Workspace for Education, and Shibboleth/InCommon** — one click with a campus login automatically unlocks the student's university seat.
- **LTI 1.3 LMS Deep Integration (Canvas, Blackboard, Moodle, Brightspace):** Embed Pears cleanly inside university LMS courses so students can launch Pears straight from a syllabus, PDF reading, or Panopto/Echo360 lecture recording without separate accounts or copy-pasting.

### 14.3 Tier 3 — Regulatory Compliance & University Procurement Readiness
- **FERPA, GDPR & Zero-Data-Retention (ZDR):** Vertex AI enterprise data governance (zero training on student prompts/notes), regional data residency (`nam5` US / `eur3` EU), automated GDPR "Export All Data" & "Delete Account & All Blobs" self-service controls, and PII-minimized logging.
- **ADA Title II (April 2026 WCAG 2.1/2.2 AA Mandate) & VPAT 2.5:** Publish an audited VPAT / ACR (Accessibility Conformance Report) covering keyboard navigation, NVDA/JAWS/VoiceOver ARIA compliance, non-text alt descriptions for every generated diagram/equation, and sensory theme contrast ratios.
- **HECVAT & SOC 2 Type II Readiness:** Audit logs, Customer-Managed Encryption Keys (CMEK) option for enterprise tenants, App Check replay protection, and per-tenant spend caps.

### 14.4 Tier 4 — High-Impact Neurodivergent Study Features (Kept Quiet Behind Chips)
- **Course & Term Folders (Quiet Left Drawer):** Group notes, PDFs, lectures, and assignment task lists by course (`BIO 101`, `PSYC 204`) with automatic syllabus deadline extraction → calendar export (`.ics` / Google Calendar).
- **Source-Grounded Citations:** Every bullet, table row, or step links directly back to the exact PDF page number or YouTube/audio timestamp (prevents hallucination anxiety and builds academic integrity).
- **Gentle Spaced-Repetition Active Recall:** One optional chip (`Quick Check`) turns any saved note into 3 low-stress flashcard prompts with zero streak shaming or noisy XP popups.
- **Export Anywhere:** One-click export to **Notion, Google Docs, Anki deck (`.apkg`/CSV), Markdown, Clean Print/PDF, and WAV Audio**.
- **Privacy-Preserving University Admin Portal (`/institution` — Invisible to Students):** Seat provisioning, aggregate anonymized adoption/accessibility-mode metrics (never exposing individual student notes or disability disclosures), budget caps, and custom SSO/LMS configuration.

---

## 15. Flagship Differentiator & Delivered v2.0 Updates (Web + Mobile Connected Experience)

### 15.1 Delivered Platform Capabilities (Verified November 2026)

Since v1.0, the following production systems have been implemented and verified across Web (`apps/web`), Chrome Extension (`apps/extension`), and Mobile (`apps/android`):

1. **Zero-Clutter Capture Landing & Two-Panel Collapsible/Expandable Workspace (`38% / 62%`):**
   - `/` is the calm capture surface (*"What are we learning today?"* / *「今日は何を学びますか？」*).
   - Inside `/app/workspace/[resourceId]`, the Left Panel (`38%`, expandable to `60%` / `100%`) hosts both the strict non-verbose chip agent (`<= 28 words` / `<= 70文字`, `<= 3` turns) AND native embedded YouTube video / PDF reading; the Right Canvas (`62%`, expandable to `100%`) renders 11 Zod-validated output formats.
2. **2-Tier Page-Accurate PDF & Multimodal YouTube Ingestion:**
   - `POST /api/ingest/pdf`: Tier 1 server-side `unpdf` (Mozilla `pdf.js`) extracts CJK-safe `[Page N]` text from compressed PDFs up to 25 MB; Tier 2 automatically escalates scanned or equation-heavy PDFs to Vertex AI `gemini-3.8-flash` multimodal OCR.
   - `POST /api/ingest/youtube`: Fast caption extraction with automatic `gemini-3.8-flash` direct YouTube video analysis fallback emitting `[MM:SS]` timestamps.
3. **Source-Grounded Citations, Course Folders, Syllabus Calendar, Low-Stress Recall, & Universal Export:**
   - Clickable `§ p. N` and `▶ MM:SS` citation pills seek the embedded PDF/YouTube/audio viewer directly.
   - Quiet Course Folders (`BIO 101`, `COMP 204`) + 1-click Syllabus upload extracting weekly micro-steps into `.ics` and Google Calendar.
   - Low-stress `Quick Check` (3 calm recall prompts, zero scores/streaks) + Universal Export (`Notion / Markdown`, `Google Docs`, `Anki .csv`, `Clean Print / PDF`).
4. **Native Bilingual English & Japanese (`EN | 日本語`) — University of the Ryukyus Ready:**
   - Quiet `EN | 日本語` switcher in Navbar, Workspace, and Android Top Bar + direct shareable URL `/?lang=ja`.
   - **BIZ UDPGothic** (Morisawa Universal Design Japanese dyslexia font), **やさしい日本語 (Yasashii Nihongo) + Furigana** mode, **University STEM bilingual terms** (`固有値 (eigenvalue)`), **Cross-Lingual Study Mode** (English STEM PDF/video → native Japanese output), native **`ja-JP` Gemini 3.8 TTS**, and **`ja-JP` live lecture speech recognition**.

### 15.2 Research-Backed Killer Feature: Pears Learning Passport & Connected Cross-Device Continuity

Higher-education STEM neurodiversity research consistently documents the **"STEM Retention Paradox"** and **"accommodation fatigue"**: neurodivergent students enroll in STEM at equal or higher rates than neurotypical peers but drop out at disproportionate rates because they must repeatedly disclose diagnoses and negotiate adjustments across multiple lecturers and lab modules each term — while STEM faculty lack actionable insight into *where* lectures trigger working-memory overload.

**Pears Learning Passport & Connected Continuity** solves both sides in one quiet, connected workflow across **Web (`/app/passport`)** and **Android (`Passport` tab)**:

| Stakeholder | What Pears Delivers | Privacy & Inclusion Guarantee |
|---|---|---|
| **Neurodivergent STEM Students (Web + Android)** | **1. Zero-Diagnosis Digital Learning Passport:** Auto-synthesized from the student's real Pears sensory settings (`Warm Paper`, `Lexend` / `BIZ UDPGothic`, reading level, audio pacing) and top-used formats (*Step-by-Step*, *Tables*, *Bullets*), plus toggleable classroom/lab preferences (*share slides 24h ahead*, *private recording*, *structured lab sheets*, *milestone deadlines*). Exports in 1 click as a **Printable Lecturer Card (EN / 日本語)**, copyable email note, or Android Share Sheet card.<br>**2. Seamless Phone ↔ Laptop Continuity:** Record a lecture and tap **"I Lost Track / 聞き逃した"** on Android in the lecture hall → the note, course tag, and timestamped **Cognitive Friction Moments** sync via Cloud Firestore (`/users/{uid}/notes`) straight to Pears Web for immediate desk review. | **Zero medical diagnosis disclosed.** Student owns and toggles every line item; stored exclusively under `/users/{uid}/passport/profile`. |
| **STEM Lecturers & Disability Support Officers** | **Actionable, 1-Page Reasonable-Adjustment Summary:** Replaces bureaucratic 8-page clinical letters with concrete, immediately usable classroom & lab practices (*what actually helps this student succeed*). | Strictly student-shared; no raw student notes or recordings exposed. |
| **University Leaders & Royal Academy of Engineering Research Consortium** | **Opt-In Stakeholder & Cohort Friction Insights:** Aggregated view of **Format Effectiveness** (which formats unlocked understanding) and **Cognitive Friction Clusters** (when `"I Lost Track"` spikes during STEM lectures), with 1-click **Zero-PII Research CSV Export** for empirical evaluation (NASA-TLX, task-initiation latency, retention). | Strictly opt-in (`shareAnonymizedInsights`), zero PII, zero individual disability tags. |

### 15.3 Connected Mobile Architecture Specification (`apps/android`)

To ensure parity and genuine Web ↔ Mobile continuity:
- **Design System Parity:** Custom geometric Compose `PearsLogoMark()` (zero star/sparkle icons), Material 3 rounded vector icons, Crisp Light / Warm Paper / Calm Dark sensory themes, and bilingual `EN | 日本語` switcher.
- **4-Tab Connected Navigation:**
  1. **Capture & Live Record:** Paste/text/URL capture + Live Lecture Recorder with elapsed timer, course tag selector, and 1-tap **"I Lost Track / 聞き逃した"** ADHD focus-rescue powered by on-device Gemini Nano 4.
  2. **Workspace:** 6 format chips (`Bullets`, `Table`, `Step-by-Step`, `Tasks`, `Quick Check`, `Audio TTS`) with honest `On-Device · Gemini Nano 4` vs `Cloud · Gemini 3.8` badge and `en-US` / `ja-JP` streaming 24 kHz PCM `AudioTrack` playback.
  3. **Notes Vault:** Room SQLite offline-first store merged bidirectionally with Cloud Firestore (`/users/{uid}/notes`), showing device origin badges (`Phone` vs `Web`) and friction-marker counts.
  4. **Learning Passport:** Real-time Firestore-synced Digital Learning Passport (`/users/{uid}/passport/profile`) with 1-tap Android native Share Sheet (`Intent.ACTION_SEND`) to share the diagnosis-free support card with any lecturer or disability advisor.
- **Unified Firestore Sync Contract (`/users/{uid}/...`):** Both Web (`apps/web/src/app/api/notes`, `/api/passport`, `/api/workspaces/[id]`) and Android (`PearsCloudSyncRepository.kt`) read/write identical owner-isolated Firestore paths governed by `firestore.rules`.

---

## 16. v2.1 End-to-End RBAC Course Hub, Low-Anxiety Multilingual Q&A, & Multi-Agent Harness

### 16.1 Research Grounding: Neurodivergent + International/ESL Curb-Cut Effect
Higher-education STEM literature confirms that rapid verbally dominated lectures create intersecting barriers: **working-memory overload & social masking** for neurodivergent students and **Foreign Language Classroom Anxiety (FLCA)** for international students studying STEM in a second language. Structured, asynchronous, pre/post-lecture Q&A backchannels (avoiding noisy live chat feeds that overwhelm ADHD learners) with optional anonymity and AI polishing/translation lower affective barriers for *both* cohorts simultaneously.

### 16.2 Role-Based Access Control (RBAC: `student` vs. `lecturer`)
- **Authority & Enforcement:** User roles are persisted server-side in `/users/{uid}` via `/api/user/role` (direct client role self-escalation blocked in `firestore.rules`). All `/courses/**` documents are mediated strictly through Firebase Admin SDK API routes (`/api/courses/**`), ensuring:
  1. **Zero-Leak Anonymity:** On anonymous questions (`isAnonymous: true`), `authorUid` and `authorName` are **never returned** in API responses to lecturers or peers.
  2. **Zero-PII Cohort Aggregation:** Lecturers receive only aggregated percentages of shared Learning Passports — never individual diagnoses or personal notes.
  3. **Scoped Submissions:** Lecturers review all submissions in courses they own; students view and submit only their own work.

### 16.3 Role-Guarded Multi-Agent Harness (`course-agents.ts` + Firebase AI Logic Hybrid)
Controlled by `assertAgentRoleAllowed(agentId, role)` and backed by `generateHybridContent` (On-Device Gemini Nano → Firebase AI Logic → Vertex AI `gemini-3.8-flash`):

| Agent | Permitted Roles | Capability |
|---|---|---|
| **`QuestionPolisherAgent`** | `student`, `lecturer` | Removes apologetic/anxious filler, structures rough voice/text drafts into clear academic questions in the course's teaching language (`EN`/`JA`), and returns a **back-translation** in the student's native language so international students trust every word before sending. |
| **`CohortMaterialAdapterAgent`** | `lecturer` only | Reads the course's live aggregated Cohort Learning Passport profile and adapts raw uploaded PDF slides or teaching notes into a 2-minute pre-lecture preview, plain-language summary, key-terms glossary, and numbered step-by-step guide. |
| **`LecturerReplyClarityAgent`** | `lecturer` only | Refines lecturer replies into calm, non-verbose guidance and translates them back into the asking student's first language when different from the teaching language. |
| **`AssignmentScaffolderAgent`** | `lecturer`, `student` | Generates a **First 5-Minute Starter Step** and 4–5 calm micro-steps for every course assignment to eliminate ADHD task-initiation paralysis. |

### 16.4 End-to-End Workflows
- **Auth-Gated Learning Passport (`/app/passport`):** Clicking Passport in the navbar requires sign-in. Signed-in learners see their elevated **Shareable 1-Page Passport Card** as the hero view with a slide-over **Customise Passport** drawer, **Share with Course**, **Copy**, and **Print/PDF**.
- **Course Hub (`/app/courses` & `/app/courses/[courseId]`):**
  - **Lecturers:** Create course → share 6-char Join Code → view **Cohort Passport Insights** → upload topic slides/PDFs + click **Adapt for This Cohort (AI)** → reply to pre/post-lecture & anonymous feedback questions → publish scaffolded assignments & review student submissions.
  - **Students:** Join course via code (opt-in zero-diagnosis Passport sharing) → click **Open & Adapt in My Workspace** on any lecturer topic to transform slides into Bullets, Tables, Diagrams, Step-by-Step, Quick Check, or Audio → ask **Before/After Lecture Questions or Give Feedback** via typing, **Voice Input**, or guided chips (Named or **Anonymous**, any language + AI Polish/Translate) → **Submit Assignments** (text, PDF upload, or checklist) with calm lecturer feedback.

---

## 17. v2.2 System-Wide Accessible Typography, Classroom & LMS Continuity, Multi-Mode Assignment Studio, & Granular Opt-In Authorship Provenance

### 17.1 Research-Backed System-Wide Font Size Scaling (WCAG 2.2)
- **Root `rem` Scaling Architecture:** Following WCAG 2.2 Resize Text (1.4.4), Text Spacing (1.4.12), Target Size Minimum (2.5.8), and Focus Appearance (2.4.13), Pears scales the root `<html>` font-size via `data-pears-font-scale` (`sm` 94%, `md` 100%, `lg` 112.5%, `xl` 125%, `xxl` 137.5%) — proportionally scaling every `rem`-based component across Web without layout breakage, paired with Jetpack Compose `LocalDensity` `fontScale` scaling (`100%` → `113%` → `125%` → `138%`) on Android.
- **Persistent 1-Tap `A− / % / A+` Controls:** Accessible native `<button>` control group (`FontScaleQuickControl`) is surfaced directly in the Navbar, Workspace header, Assignment Studio header, and `SensoryBar`, persisting automatically via `localStorage` and synced preferences.
- **Enlarged Neurodivergent Prompt Chips:** Workspace format template chips (`TEMPLATE_CHIPS`), refinement chips, and Q&A guided prompt chips use generous `text-sm` typography with `>= 38–42px` hit targets so dyslexic, low-vision, and ADHD learners can scan and tap comfortably at default `100%` and beyond.

### 17.2 Lecturer Course Setup, Video-Conferencing & LMS Integrations
- **Immediate Classroom Continuity:** Lecturers attach **Zoom, Microsoft Teams, or Google Meet** links, **Canvas / Moodle / Google Classroom / Blackboard** module URLs, syllabus links, and per-topic **Slides URLs, Session Video URLs, Reading Links, and Student Instructions** — surfacing 1-click **Join Live Class**, **Open Slides**, and **Open & Adapt in My Workspace** actions directly for students.
- **1-Click Syllabus / Module Outline Bulk Importer (`SyllabusImporterAgent`):** Lecturers upload a Syllabus PDF or paste a Canvas/Moodle weekly schedule to automatically extract structured weekly topics, clear student instructions, and real slide/reading URLs in one click, plus 1-click **Export Course JSON**.
- **Institutional LTI 1.3 Advantage Roadmap:** Designed for seamless campus deployment via 1EdTech LTI 1.3 Advantage — **Deep Linking** (embed Pears topics/studios inside Canvas & Moodle modules), **NRPS** (automatic roster & role sync), and **AGS** (grade & review passback).

### 17.3 Multi-Mode Assignment Response Studio (Writing, Coding, Maths) & Lecturer AI Policy Enforcement
Grounded in the **AI Assessment Scale (Perkins, Roe, Furze & MacVaugh, 2024–2025)** and ethical neurodiversity principles (**sensory accessibility is never academic misconduct**):

| Policy Tier | Studio Enforcement | Always-On Neurodivergent Accommodations |
|---|---|---|
| **Level 1: Independent Work (`no_ai`)** | Generative AI tools are **hard-locked off** inside the Assignment Studio (`AssignmentPolicyHelperAgent` rejects calls; Workspace breakdown hidden). | `A− / A+` Font Scaling, Warm Paper / Calm Dark, Reading Ruler, BIZ UDPGothic / Lexend / OpenDyslexic, lecturer's 5-min checklist. |
| **Level 2: Accessibility & Scaffolding Only (`accessibility_only`)** | Answer drafting remains locked; only non-generative **Simplify Prompt** & **Translate Prompt** aids are permitted and logged (`0 generative AI calls`). | All sensory accommodations + logged non-generative prompt accessibility aids. |
| **Level 3: AI-Assisted with Disclosure (`ai_assisted_disclosed`)** | Prompt aids + **Socratic Draft Hints** enabled, with every invocation transparently logged in the Provenance Receipt. | All sensory accommodations + transparent AI disclosure log. |

- **Dedicated Authoring Modes (`AssignmentResponseStudio`):**
  - **Writing Mode:** Calm distraction-free prose editor with word/char counter and local multi-session autosave.
  - **Coding Mode:** Monospace studio with language selector (Python, JS/TS, Java, C/C++, SQL, MATLAB/R), line-number gutter, and Tab-indent support.
  - **Maths / STEM Mode:** Split LaTeX editor + live **KaTeX rendered preview** and 1-click symbol insert chips (`\frac`, `\sum`, `\int`, `\sqrt`, `\alpha`, `\beta`, `\lambda`, `\implies`, matrices).

### 17.4 Granular Opt-In Authorship Provenance (Draftback / Process Feedback Model)
Rather than relying on high-false-positive AI text detectors (which disproportionately misclassify neurodivergent and non-native English/Japanese students), Pears celebrates authentic human process with **student-controlled, privacy-first provenance**:
- **Local Capture:** Tracks active authoring duration (pauses after 45s idle), multi-session count, typed vs. deleted vs. pasted characters (including large-paste `>= 120 chars` count), AI policy compliance calls (`0 generative AI` verification), and capped **Revision Timeline Checkpoints** (up to 24 snapshots) bound by a client-side **SHA-256 verification digest**.
- **Granular Opt-In Sharing:** Before submitting, students explicitly inspect and toggle which signals to attach (`AI Policy Log`, `Active Time & Sessions`, `Typed vs. Paste Summary`, `Revision Timeline Replay`), and `/api/courses/[courseId]/submissions` strips any unshared fields server-side before saving.
- **Lecturer Verification View (`ProvenanceReceiptCard`):** Displays the Verified Policy Badge, Typed-vs.-Pasted bar, AI event log, SHA-256 receipt hash, and an interactive **Revision Timeline Scrubber & Play/Pause Replay**.

### 17.5 Self-Service Student Adaptation & Open-Source Workspace Docs (Non-Pears Lecturer Parity)
- **Landing Page Self-Service Chips (`CaptureHome`):** Students whose lecturers are not yet using Pears can click **`Adapt a PDF / Lecture Slides`** directly on the landing page to parse any PDF into their preferred format immediately, or click **`Write Doc with Provenance`** to open the calm writing studio in 1 click.
- **Open-Source Tiptap / ProseMirror Document Studio (`WorkspaceDocEditor`):** Integrated non-disruptively inside `/app/workspace/[resourceId]` via a clean `Write Doc` toggle so students can read adapted slides/notes on the Left while writing formatted essays, lab reports, or code blocks on the Right — with an opt-in **Independent Mode (`No AI` Lock)** that pauses AI tools in the workspace while preserving all sensory aids.
- **Universal Lecturer Verification Dossier (`/verify/[shareId]`):** Students can share their document + selected granular provenance signals with **any** lecturer (no Pears account required) via a read-only verification URL (`/verify/[shareId]`, backed by `/api/docs/share` + server-sanitized HTML & privacy-filtered provenance), a Word-compatible `.doc` export with provenance certificate, or a clean Print/PDF certificate.
- **Android Mobile Parity (`MainActivity.kt`):** Mirrors the full experience with native `OpenDocument` PDF adaptation chip, `A+` Compose density text scaling, and a calm `Write Doc (Provenance)` mode with `No AI` lock, active timer, typed ratio, SHA-256 verification digest, and native Share Sheet export.

### 17.6 Multi-Agent Adaptation Harness, Editorial Diagrams & Interactive 3D STEM Explorer
- **Coordinated Multi-Agent Architecture (`apps/web/src/lib/ai/agents/`):** Replaced the single monolithic prompt runner with a dedicated **`CoordinatorAgent`** (`agent-harness.ts`) orchestrating 6 specialist agents, each with null-safe Zod schemas, automatic Vertex AI model fallback (`gemini-3.8-flash`), and format-true offline resilience:
  1. **`ComprehensionAgent`:** `bullets`, `steps`, `table`, `quick_check` with source-grounded citations.
  2. **`DiagramDesignAgent`** *(informed by `cathrynlavery/diagram-design`)*: Generates semantic structured diagram specs rendered natively by `EditorialDiagramViewer` as crisp, clickable editorial SVG maps (zero Mermaid syntax crashes) plus a deterministically compiled valid Mermaid view & 1-click SVG download.
  3. **`Interactive3DSceneAgent`** *(informed by `google/three-live`, `moh4696/open-3d-skills`, and `bentossell/visualise`)*: Emits strictly bounded Three.js declarative Scene IR (`<= 36` safe primitives, zero `eval()`) rendered in `Interactive3DViewer` with OrbitControls, **Exploded View slider**, **Guided Camera Viewpoint Steps**, click-to-inspect part cards, and `prefers-reduced-motion` awareness.
  4. **`VisualExplainerAgent`** *(informed by `bentossell/visualise`)*: Compiles structured visual card & emphasis-bar blueprints deterministically into interactive sandboxed HTML visual explainers.
  5. **`StemTechnicalAgent`:** `equation` (with `katex.min.css` loaded in `ArtifactCanvas`), `code`, `tasks` (5-min starter), `syllabus` (`.ics` + Google Calendar).
  6. **`AudioNarrationAgent`:** Single-speaker & two-speaker Gemini 3.8 TTS (`en-US` / `ja-JP`) + Web Speech fallback.
- **Ordered High-Visibility Format Grid (Web + Android):** Organized all 12 adaptation buttons into 3 clear scannable categories (`1. Understand & Listen`, `2. Visualize & Explore in 3D`, `3. STEM Tools & Action Plan`) with `min-h-[52px]` high-contrast cards on Web and matching grouped chips + deep-link handoff (`?autoFormat=diagram` / `?autoFormat=interactive_3d`) on Android.
- **Streamlined 3-Tab Landing & Memorable Course Invite Governance:** Replaced the old 2-tab landing bar on Web & Android with 3 clean core tabs (**Adapt a PDF / Lecture Slides / YT Video** | **Write Doc with Provenance** | **Record Live Lecture**). Courses now generate human-friendly code-embedded invite links (`/join/COMP204-K7M9`), with lecturer-controlled **Open vs. Private (Approval Required)** RBAC, **Admit / Reject / Remove** roster actions, and 1-click **Rotate Code & Link**.

### 17.7 Neurodivergent-Adapted Socratic Tutor Agent & Assignment Integrity Coaching
Informed by Jane Street's `socratic-tutor` skill architecture (`janestreet/agent_skills/socratic-tutor`) and adapted specifically for ADHD, autistic, dyslexic, and international STEM learners:
- **7th Specialist Agent (`SocraticTutorAgent` in `apps/web/src/lib/ai/agents/socratic-tutor-agent.ts`):**
  - **Strict Intent Guard:** Activates *only* when the learner explicitly clicks the **Socratic Tutor** chip or asks to be coached/drilled (`socratic`, `teach me`, `tutor me`, `drill me`, `対話チューター`, `ソクラテス`, `一緒に解く`) — never ambushing casual factual questions.
  - **Visual Subskill Map (Zero-Shame Growth States):** Decomposes any uploaded PDF, lecture transcript, or YouTube video into 4–6 concrete STEM subskills tracked with calm growth states (`New` → `Exploring` → `Getting It` → `Solid`) instead of stressful numeric grades or streaks.
  - **Calm 1-Question-at-a-Time Loop with Escape Hatches (`SocraticTutorViewer.tsx`):** Strictly 1 short, concrete question per turn, with clickable source citations (`§ p. N` / `▶ MM:SS`), `Gentle Hint`, `Show Worked Step`, `Skip for now`, warm intuition-first feedback, gentle opt-in spaced review check-ins, and Markdown / Anki `.csv` export.
- **Upgraded Assignment Studio Socratic Coach (`course-agents.ts` & `AssignmentResponseStudio.tsx`):** On Level 3 (`ai_assisted_disclosed`) assignments, `socratic_hint` enforces a strict no-answer-handout policy (1 guiding question + 1 next-step thought nudge, zero draft text written by AI) and records `"Socratic coaching question (0 answer text written by AI)"` in the student's Provenance Receipt.
- **Android Mobile Parity (`MainActivity.kt`):** Adds an on-device **Socratic Tutor** chip (4 subskills + 1 guiding question + gentle hint via Gemini Nano / Hybrid AI) and a synced **Subskill Map (Web)** deep-link (`?autoFormat=socratic_tutor`).








