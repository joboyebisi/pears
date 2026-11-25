import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const SaveWorkspaceSchema = z.object({
  title: z.string().min(1).max(200),
  sourceType: z.string().max(40),
  sourceUrl: z.string().max(2000).optional(),
  content: z.string().max(200000),
  messages: z.array(z.unknown()).max(100),
  artifacts: z.array(z.unknown()).max(50),
  activeArtifactId: z.string().max(128).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const db = getAdminDb();
    const doc = await db.collection('users').doc(user.uid).collection('workspaces').doc(id).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }
    const d = doc.data()!;
    return NextResponse.json({
      workspace: {
        id: doc.id,
        title: d.title,
        sourceType: d.sourceType,
        sourceUrl: d.sourceUrl || '',
        content: d.content || '',
        messages: d.messages || [],
        artifacts: d.artifacts || [],
        activeArtifactId: d.activeArtifactId,
        updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('[api/workspaces GET]', err);
    return NextResponse.json({ error: 'Failed to load workspace' }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = SaveWorkspaceSchema.parse(await req.json());
    const db = getAdminDb();
    const ref = db.collection('users').doc(user.uid).collection('workspaces').doc(id);

    await ref.set(
      {
        uid: user.uid,
        title: body.title,
        sourceType: body.sourceType,
        sourceUrl: body.sourceUrl || '',
        content: body.content,
        messages: body.messages,
        artifacts: body.artifacts,
        activeArtifactId: body.activeArtifactId || '',
        processingState: 'ready',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[api/workspaces PUT]', err);
    return NextResponse.json({ error: 'Failed to save workspace' }, { status: 400 });
  }
}
