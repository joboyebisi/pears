import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { CohortAdaptedBriefSchema } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const CreateTopicSchema = z.object({
  title: z.string().min(2).max(180),
  weekLabel: z.string().max(40).default('Week 1'),
  sourceType: z.enum(['pdf', 'slides', 'notes', 'youtube']).default('notes'),
  fileName: z.string().max(180).optional(),
  rawContent: z.string().min(4).max(120000),
  adaptedCohortBrief: CohortAdaptedBriefSchema.optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { courseId } = await context.params;
    const db = getAdminDb();
    const courseRef = db.collection('courses').doc(courseId);
    const courseSnap = await courseRef.get();
    if (!courseSnap.exists) {
      return NextResponse.json({ error: 'Course not found.' }, { status: 404 });
    }
    if (courseSnap.data()?.lecturerUid !== user.uid) {
      return NextResponse.json(
        { error: 'Only the course lecturer can publish topic materials.' },
        { status: 403 }
      );
    }

    const parsed = CreateTopicSchema.parse(await req.json());
    const id = `top_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    await courseRef
      .collection('topics')
      .doc(id)
      .set({
        title: parsed.title.trim(),
        weekLabel: parsed.weekLabel.trim() || 'Week 1',
        sourceType: parsed.sourceType,
        ...(parsed.fileName ? { fileName: parsed.fileName } : {}),
        rawContent: parsed.rawContent,
        ...(parsed.adaptedCohortBrief ? { adaptedCohortBrief: parsed.adaptedCohortBrief } : {}),
        createdAt: FieldValue.serverTimestamp(),
      });

    await courseRef.set({ updatedAt: FieldValue.serverTimestamp() }, { merge: true });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[api/courses/[courseId]/topics POST]', err);
    return NextResponse.json({ error: 'Failed to publish topic material.' }, { status: 400 });
  }
}
