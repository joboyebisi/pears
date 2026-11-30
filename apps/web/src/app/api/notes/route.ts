import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { LocalNoteSchema } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

export async function GET(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getAdminDb();
    const snap = await db
      .collection('users')
      .doc(user.uid)
      .collection('notes')
      .orderBy('updatedAt', 'desc')
      .limit(50)
      .get();

    const notes = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        title: d.title || 'Untitled Note',
        sourceType: d.sourceType || 'text',
        courseTag: d.courseTag || 'Study',
        capturedOn: d.capturedOn === 'android' || d.capturedOn === 'extension' ? d.capturedOn : 'web',
        sourceUrl: d.sourceUrl || '',
        durationSeconds: d.durationSeconds || 0,
        transcriptText: d.transcriptText || '',
        segments: [],
        summaryHeadline: d.summaryHeadline || '',
        summaryBullets: Array.isArray(d.summaryBullets) ? d.summaryBullets : [],
        keyTerms: [],
        lostTrackMarkers: Array.isArray(d.lostTrackMarkers) ? d.lostTrackMarkers : [],
        hasLocalAudio: false,
        syncStatus: 'synced' as const,
        tokenCountEstimate: d.tokenCountEstimate || 0,
        lastInferenceSource: d.lastInferenceSource || 'cloud',
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });

    return NextResponse.json({ notes });
  } catch (err) {
    console.error('[api/notes GET]', err);
    return NextResponse.json({ error: 'Failed to load notes.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = LocalNoteSchema.parse(await req.json());
    const db = getAdminDb();
    const ref = db.collection('users').doc(user.uid).collection('notes').doc(parsed.id);

    await ref.set(
      {
        uid: user.uid,
        title: parsed.title.slice(0, 200),
        sourceType: parsed.sourceType,
        courseTag: (parsed.courseTag || 'Study').slice(0, 60),
        capturedOn: parsed.capturedOn || 'web',
        sourceUrl: (parsed.sourceUrl || '').slice(0, 2000),
        durationSeconds: Math.min(86400, Math.max(0, parsed.durationSeconds || 0)),
        transcriptText: (parsed.transcriptText || '').slice(0, 200000),
        summaryHeadline: (parsed.summaryHeadline || '').slice(0, 500),
        summaryBullets: (parsed.summaryBullets || []).slice(0, 50),
        lostTrackMarkers: (parsed.lostTrackMarkers || []).slice(0, 100),
        tokenCountEstimate: Math.min(2000000, Math.max(0, parsed.tokenCountEstimate || 0)),
        lastInferenceSource: parsed.lastInferenceSource,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true, id: parsed.id });
  } catch (err) {
    console.error('[api/notes POST]', err);
    return NextResponse.json({ error: 'Failed to save note.' }, { status: 400 });
  }
}
