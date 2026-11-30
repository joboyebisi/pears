import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';

/**
 * Public read-only lecturer verification endpoint.
 * Never returns ownerUid or private email — returns ONLY the document and the
 * granular provenance signals the student explicitly opted in to share.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  try {
    const { shareId } = await context.params;
    if (!shareId || shareId.length > 64) {
      return NextResponse.json({ error: 'Invalid share link.' }, { status: 400 });
    }

    const db = getAdminDb();
    const snap = await db.collection('sharedDocs').doc(shareId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Shared document not found.' }, { status: 404 });
    }

    const d = snap.data() || {};
    return NextResponse.json({
      shareId,
      title: d.title || 'Untitled Document',
      authorLabel: d.authorLabel || 'Student',
      courseLabel: d.courseLabel || '',
      htmlContent: d.htmlContent || '',
      plainText: d.plainText || '',
      provenance: d.provenance || null,
      createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
    });
  } catch (err) {
    console.error('[api/docs/share/[shareId] GET]', err);
    return NextResponse.json({ error: 'Unable to load shared document.' }, { status: 500 });
  }
}
