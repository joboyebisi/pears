'use client';

import {
  DEFAULT_LEARNING_PASSPORT,
  LearningPassportSchema,
  type LearningPassport,
  type LocalNote,
  type WorkspaceArtifact,
  type WorkspaceMessage,
} from '@pears/shared';
import { getFirebaseAuth } from '@/lib/firebase/client';

// ============================================================================
// Pears Offline-First Local Vault (IndexedDB + Authenticated Firestore Backend)
// Stores notes, live audio blobs, native PDF/video file blobs, and workspaces.
// ============================================================================

const DB_NAME = 'pears_local_vault_v2';
const DB_VERSION = 1;

export interface StoredFileBlob {
  id: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  updatedAt: string;
}

export interface StoredWorkspaceSession {
  id: string;
  noteId?: string;
  title: string;
  sourceType: LocalNote['sourceType'];
  sourceUrl?: string;
  youtubeVideoId?: string;
  hasLocalFile?: boolean;
  localFileMime?: string;
  localFileName?: string;
  content: string;
  messages: WorkspaceMessage[];
  artifacts: WorkspaceArtifact[];
  activeArtifactId?: string;
  updatedAt: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('notes')) {
        db.createObjectStore('notes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('audioBlobs')) {
        db.createObjectStore('audioBlobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('fileBlobs')) {
        db.createObjectStore('fileBlobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('workspaces')) {
        db.createObjectStore('workspaces', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openVaultDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openVaultDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAuthHeaders(): Promise<Record<string, string> | null> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) return null;
  try {
    const token = await user.getIdToken();
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  } catch {
    return null;
  }
}

// --- Notes Vault ---

export async function listLocalNotes(): Promise<LocalNote[]> {
  const local = await idbGetAll<LocalNote>('notes');

  // Merge cloud notes seamlessly when signed in
  const headers = await getAuthHeaders();
  if (headers) {
    try {
      const res = await fetch('/api/notes', { headers });
      if (res.ok) {
        const data = (await res.json()) as { notes?: LocalNote[] };
        const byId = new Map<string, LocalNote>();
        for (const n of data.notes || []) byId.set(n.id, n);
        for (const n of local) {
          const existing = byId.get(n.id);
          if (!existing || new Date(n.updatedAt) >= new Date(existing.updatedAt)) {
            byId.set(n.id, n);
          }
        }
        return Array.from(byId.values()).sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      }
    } catch {
      // Offline: return local notes cleanly
    }
  }

  return local.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getLocalNote(id: string): Promise<LocalNote | null> {
  return idbGet<LocalNote>('notes', id);
}

export async function saveLocalNote(note: LocalNote): Promise<void> {
  await idbPut('notes', note);
}

export async function deleteLocalNote(id: string): Promise<void> {
  await idbDelete('notes', id);
  await idbDelete('audioBlobs', id).catch(() => {});
  await idbDelete('fileBlobs', id).catch(() => {});
  await idbDelete('workspaces', id).catch(() => {});
}

// --- Ephemeral Guest Session Store (In-tab only — never persisted until user signs in) ---

const GUEST_SESSION_PREFIX = 'pears_guest_ws_';
const guestFileCache = new Map<string, StoredFileBlob>();

export function saveGuestWorkspaceSession(session: StoredWorkspaceSession): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`${GUEST_SESSION_PREFIX}${session.id}`, JSON.stringify(session));
  } catch {
    // Ignore quota errors in ephemeral guest mode
  }
}

export function getGuestWorkspaceSession(id: string): StoredWorkspaceSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${GUEST_SESSION_PREFIX}${id}`);
    return raw ? (JSON.parse(raw) as StoredWorkspaceSession) : null;
  } catch {
    return null;
  }
}

export function saveGuestFileBlob(resourceId: string, blob: Blob, fileName: string): void {
  guestFileCache.set(resourceId, {
    id: resourceId,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    fileName,
    updatedAt: new Date().toISOString(),
  });
}

export function getGuestFileBlob(resourceId: string): StoredFileBlob | null {
  return guestFileCache.get(resourceId) ?? null;
}

export async function promoteGuestSessionToSaved(
  session: StoredWorkspaceSession,
  note: LocalNote
): Promise<boolean> {
  const guestBlob = guestFileCache.get(session.id);
  if (guestBlob) {
    await saveLocalFileBlob(session.id, guestBlob.blob, guestBlob.fileName);
  }
  await saveLocalNote(note);
  await saveWorkspaceSession(session);
  const synced = await syncNoteToCloud(note);
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem(`${GUEST_SESSION_PREFIX}${session.id}`);
  }
  return synced;
}

// --- Recorded Audio & Uploaded PDF / Video Blobs ---

export async function saveLocalAudioBlob(noteId: string, blob: Blob): Promise<void> {
  await idbPut('audioBlobs', { id: noteId, blob, updatedAt: new Date().toISOString() });
}

export async function getLocalAudioBlob(noteId: string): Promise<Blob | null> {
  const rec = await idbGet<{ id: string; blob: Blob }>('audioBlobs', noteId);
  return rec?.blob ?? null;
}

export async function saveLocalFileBlob(
  resourceId: string,
  blob: Blob,
  fileName: string
): Promise<void> {
  await idbPut<StoredFileBlob>('fileBlobs', {
    id: resourceId,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    fileName,
    updatedAt: new Date().toISOString(),
  });
}

export async function getLocalFileBlob(resourceId: string): Promise<StoredFileBlob | null> {
  const guest = getGuestFileBlob(resourceId);
  if (guest) return guest;
  return idbGet<StoredFileBlob>('fileBlobs', resourceId);
}

// --- Workspace Sessions ---

export async function saveWorkspaceSession(session: StoredWorkspaceSession): Promise<void> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    // Guest Mode: keep session ephemeral in current browser tab until signed in
    saveGuestWorkspaceSession(session);
    return;
  }

  await idbPut('workspaces', session);

  // Background persist to Cloud Firestore when authenticated
  const headers = await getAuthHeaders();
  if (headers) {
    void fetch(`/api/workspaces/${encodeURIComponent(session.id)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        title: session.title,
        sourceType: session.sourceType,
        sourceUrl: session.sourceUrl || '',
        content: session.content,
        messages: session.messages,
        artifacts: session.artifacts,
        activeArtifactId: session.activeArtifactId || '',
      }),
    }).catch(() => {});
  }
}

export async function getWorkspaceSession(id: string): Promise<StoredWorkspaceSession | null> {
  const guest = getGuestWorkspaceSession(id);
  if (guest) return guest;

  const local = await idbGet<StoredWorkspaceSession>('workspaces', id);
  if (local) return local;

  const headers = await getAuthHeaders();
  if (headers) {
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(id)}`, { headers });
      if (res.ok) {
        const data = (await res.json()) as { workspace?: StoredWorkspaceSession };
        if (data.workspace) {
          await idbPut('workspaces', data.workspace);
          return data.workspace;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function syncNoteToCloud(note: LocalNote): Promise<boolean> {
  const headers = await getAuthHeaders();
  if (!headers) return false;

  try {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers,
      body: JSON.stringify(note),
    });
    if (!res.ok) return false;
    await saveLocalNote({ ...note, syncStatus: 'synced', updatedAt: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

export async function listLocalWorkspaces(): Promise<StoredWorkspaceSession[]> {
  return idbGetAll<StoredWorkspaceSession>('workspaces');
}

// --- Pears Learning Passport (Local-First + Cloud Firestore Bidirectional Sync) ---

const PASSPORT_STORAGE_KEY = 'pears_learning_passport_v1';

export async function loadLearningPassport(): Promise<{
  passport: LearningPassport;
  syncedFromCloud: boolean;
}> {
  let localPassport: LearningPassport = DEFAULT_LEARNING_PASSPORT;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(PASSPORT_STORAGE_KEY);
      if (raw) {
        const parsed = LearningPassportSchema.safeParse(JSON.parse(raw));
        if (parsed.success) localPassport = parsed.data;
      }
    } catch {
      // Keep defaults
    }
  }

  const headers = await getAuthHeaders();
  if (headers) {
    try {
      const res = await fetch('/api/passport', { headers });
      if (res.ok) {
        const data = (await res.json()) as { passport?: LearningPassport; exists?: boolean };
        if (data.passport && data.exists) {
          const parsed = LearningPassportSchema.safeParse(data.passport);
          if (parsed.success) {
            if (typeof window !== 'undefined') {
              localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(parsed.data));
            }
            return { passport: parsed.data, syncedFromCloud: true };
          }
        }
      }
    } catch {
      // Offline fallback to local
    }
  }

  return { passport: localPassport, syncedFromCloud: false };
}

export async function saveLearningPassport(passport: LearningPassport): Promise<boolean> {
  const stamped: LearningPassport = {
    ...passport,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(stamped));
    } catch {
      // Ignore quota
    }
  }

  const headers = await getAuthHeaders();
  if (!headers) return false;

  try {
    const res = await fetch('/api/passport', {
      method: 'PUT',
      headers,
      body: JSON.stringify(stamped),
    });
    return res.ok;
  } catch {
    return false;
  }
}
