import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { CohortAdaptedBriefSchema } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed.slice(0, 1000) : undefined;
}

const SingleTopicSchema = z.object({
  title: z.string().min(2).max(180),
  weekLabel: z.string().max(40).default('Week 1'),
  sourceType: z.enum(['pdf', 'slides', 'notes', 'youtube']).default('notes'),
  fileName: z.string().max(180).optional(),
  slidesUrl: z.string().max(1000).optional(),
  videoMeetingUrl: z.string().max(1000).optional(),
  readingUrl: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  rawContent: z.string().min(2).max(120000),
  adaptedCohortBrief: CohortAdaptedBriefSchema.optional(),
});

const BulkTopicsSchema = z.object({
  topics: z.array(SingleTopicSchema).min(1).max(20),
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

    const body = await req.json();
    const items = Array.isArray(body?.topics)
      ? BulkTopicsSchema.parse(body).topics
      : [SingleTopicSchema.parse(body)];

    const batch = db.batch();
    const ids: string[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const id = `top_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      ids.push(id);
      const safeSlides = sanitizeHttpUrl(item.slidesUrl);
      const safeVideo = sanitizeHttpUrl(item.videoMeetingUrl);
      const safeReading = sanitizeHttpUrl(item.readingUrl);

      batch.set(courseRef.collection('topics').doc(id), {
        title: item.title.trim(),
        weekLabel: item.weekLabel.trim() || `Week ${i + 1}`,
        sourceType: item.sourceType,
        ...(item.fileName ? { fileName: item.fileName } : {}),
        ...(safeSlides ? { slidesUrl: safeSlides } : {}),
        ...(safeVideo ? { videoMeetingUrl: safeVideo } : {}),
        ...(safeReading ? { readingUrl: safeReading } : {}),
        ...(item.instructions?.trim() ? { instructions: item.instructions.trim() } : {}),
        rawContent: item.rawContent,
        ...(item.adaptedCohortBrief ? { adaptedCohortBrief: item.adaptedCohortBrief } : {}),
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    batch.set(courseRef, { updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await batch.commit();

    return NextResponse.json({ ok: true, id: ids[0], ids, count: ids.length });
  } catch (err) {
    console.error('[api/courses/[courseId]/topics POST]', err);
    return NextResponse.json({ error: 'Failed to publish topic material.' }, { status: 400 });
  }
}
