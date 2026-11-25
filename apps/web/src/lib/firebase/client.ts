'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import {
  getRemoteConfig,
  fetchAndActivate,
  getString,
  getNumber,
  type RemoteConfig,
} from 'firebase/remote-config';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';

// Pears Firebase Client Bootstrap (November 2026)
// Enforces App Check with limited-use tokens (replay protection) and Remote Config model resolution.

export interface PearsRemoteAiConfig {
  cloudModelPrimary: string;
  cloudModelReasoning: string;
  ttsModelFast: string;
  ttsModelStudio: string;
  ttsDefaultVoice: string;
  vertexLocation: string;
  onDeviceTokenThreshold: number;
  maxOutputTokensConcise: number;
}

export const DEFAULT_REMOTE_AI_CONFIG: PearsRemoteAiConfig = {
  cloudModelPrimary: 'gemini-3.8-flash',
  cloudModelReasoning: 'gemini-4-hydrogen',
  ttsModelFast: 'gemini-3.8-flash-lite-tts',
  ttsModelStudio: 'gemini-3.8-flash-tts',
  ttsDefaultVoice: 'Vindemiatrix',
  vertexLocation: 'global',
  onDeviceTokenThreshold: 3500,
  maxOutputTokensConcise: 1024,
};

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'pears-learning',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;
let aiInstance: AI | null = null;
let appCheckInstance: AppCheck | null = null;
let remoteConfigInstance: RemoteConfig | null = null;
let cachedRemoteAiConfig: PearsRemoteAiConfig = { ...DEFAULT_REMOTE_AI_CONFIG };

export function isFirebaseReady(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === 'undefined' || !isFirebaseReady()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return appInstance;
}

export function ensureAppCheck(): AppCheck | null {
  if (typeof window === 'undefined') return null;
  if (appCheckInstance) return appCheckInstance;
  const app = getFirebaseApp();
  if (!app) return null;

  // Never hardcode debug tokens; load dynamically from gitignored env in development only.
  if (process.env.NODE_ENV === 'development') {
    const debugToken = process.env.NEXT_PUBLIC_APP_CHECK_DEBUG_TOKEN;
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken || true;
  }

  const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!recaptchaSiteKey) {
    return null;
  }

  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    return appCheckInstance;
  } catch {
    return null;
  }
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!authInstance) authInstance = getAuth(app);
  return authInstance;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!dbInstance) dbInstance = getFirestore(app);
  return dbInstance;
}

export function getFirebaseStorage(): FirebaseStorage | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!storageInstance) storageInstance = getStorage(app);
  return storageInstance;
}

export function getFirebaseAI(): AI | null {
  const app = getFirebaseApp();
  if (!app) return null;
  ensureAppCheck();
  if (!aiInstance) {
    // Enforce replay protection with limited-use App Check tokens when App Check is active
    aiInstance = getAI(app, {
      backend: new GoogleAIBackend(),
      useLimitedUseAppCheckTokens: Boolean(appCheckInstance),
    });
  }
  return aiInstance;
}

export async function loadRemoteAiConfig(): Promise<PearsRemoteAiConfig> {
  const app = getFirebaseApp();
  if (!app || typeof window === 'undefined') return cachedRemoteAiConfig;

  try {
    if (!remoteConfigInstance) {
      remoteConfigInstance = getRemoteConfig(app);
      remoteConfigInstance.settings.minimumFetchIntervalMillis =
        process.env.NODE_ENV === 'development' ? 60_000 : 3_600_000;
      remoteConfigInstance.defaultConfig = {
        ai_cloud_model_primary: DEFAULT_REMOTE_AI_CONFIG.cloudModelPrimary,
        ai_cloud_model_reasoning: DEFAULT_REMOTE_AI_CONFIG.cloudModelReasoning,
        ai_tts_model_fast: DEFAULT_REMOTE_AI_CONFIG.ttsModelFast,
        ai_tts_model_studio: DEFAULT_REMOTE_AI_CONFIG.ttsModelStudio,
        ai_tts_default_voice: DEFAULT_REMOTE_AI_CONFIG.ttsDefaultVoice,
        ai_vertex_location: DEFAULT_REMOTE_AI_CONFIG.vertexLocation,
        on_device_token_threshold: DEFAULT_REMOTE_AI_CONFIG.onDeviceTokenThreshold,
        ai_max_output_tokens_concise: DEFAULT_REMOTE_AI_CONFIG.maxOutputTokensConcise,
      };
    }

    await fetchAndActivate(remoteConfigInstance);

    cachedRemoteAiConfig = {
      cloudModelPrimary:
        getString(remoteConfigInstance, 'ai_cloud_model_primary') ||
        DEFAULT_REMOTE_AI_CONFIG.cloudModelPrimary,
      cloudModelReasoning:
        getString(remoteConfigInstance, 'ai_cloud_model_reasoning') ||
        DEFAULT_REMOTE_AI_CONFIG.cloudModelReasoning,
      ttsModelFast:
        getString(remoteConfigInstance, 'ai_tts_model_fast') ||
        DEFAULT_REMOTE_AI_CONFIG.ttsModelFast,
      ttsModelStudio:
        getString(remoteConfigInstance, 'ai_tts_model_studio') ||
        DEFAULT_REMOTE_AI_CONFIG.ttsModelStudio,
      ttsDefaultVoice:
        getString(remoteConfigInstance, 'ai_tts_default_voice') ||
        DEFAULT_REMOTE_AI_CONFIG.ttsDefaultVoice,
      vertexLocation:
        getString(remoteConfigInstance, 'ai_vertex_location') ||
        DEFAULT_REMOTE_AI_CONFIG.vertexLocation,
      onDeviceTokenThreshold:
        getNumber(remoteConfigInstance, 'on_device_token_threshold') ||
        DEFAULT_REMOTE_AI_CONFIG.onDeviceTokenThreshold,
      maxOutputTokensConcise:
        getNumber(remoteConfigInstance, 'ai_max_output_tokens_concise') ||
        DEFAULT_REMOTE_AI_CONFIG.maxOutputTokensConcise,
    };
  } catch {
    // Offline or first load: safely keep in-app defaults
  }

  return cachedRemoteAiConfig;
}

export function getCachedRemoteAiConfig(): PearsRemoteAiConfig {
  return cachedRemoteAiConfig;
}

export async function signInWithGoogle(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase Authentication is not configured.');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase Authentication is not configured.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function signUpWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase Authentication is not configured.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function sendResetEmail(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase Authentication is not configured.');
  await sendPasswordResetEmail(auth, email);
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (auth) await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
