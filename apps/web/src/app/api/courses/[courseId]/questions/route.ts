import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { QUESTION_TIMINGS } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const CreateQuestionSchema = z.object({
  topicId: z.string().max(128).optional(),
  topicTitle: z.string().max(180).optional(),
  timing: z.enum(QUESTION_TIMINGS).default('after_lecture'),
  isAnonymous: z.boolean().default(true),
  originalText: z.string().min(2).max(4000),
  originalLanguage: z.string().max(32).default('en'),
  polishedText: z.string().max(4000).optional(),
  backTranslation: z.string().max(4000).optional(),
  inputMode: z.enum(['text', 'voice', 'guided_chip']).default('text'),
});

const PatchQuestionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('upvote'),
    questionId: z.string().min(1),
  }),
  z.object({
    action: z.literal('reply'),
    questionId: z.string().min(1),
    lecturerReply: z.string().min(2).max(4000),
    lecturerReplyTranslated: z.string().max(4000).optional(),
  }),
]);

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

    const isLecturer = courseSnap.data()?.lecturerUid === user.uid;
    const enrollSnap = await courseRef.collection('enrollments').doc(user.uid).get();
    if (!isLecturer && !enrollSnap.exists) {
      return NextResponse.json({ error: 'Join the course first to post a question.' }, { status: 403 });
    }

    const parsed = CreateQuestionSchema.parse(await req.json());
    const id = `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    await courseRef
      .collection('questions')
      .doc(id)
      .set({
        authorUid: user.uid,
        authorName: user.name || user.email?.split('@')[0] || 'Student',
        isAnonymous: parsed.isAnonymous,
        timing: parsed.timing,
        ...(parsed.topicId ? { topicId: parsed.topicId } : {}),
        ...(parsed.topicTitle ? { topicTitle: parsed.topicTitle } : {}),
        originalText: parsed.originalText.trim(),
        originalLanguage: parsed.originalLanguage,
        ...(parsed.polishedText ? { polishedText: parsed.polishedText.trim() } : {}),
        ...(parsed.backTranslation ? { backTranslation: parsed.backTranslation.trim() } : {}),
        inputMode: parsed.inputMode,
        upvotes: 0,
        createdAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[api/courses/[courseId]/questions POST]', err);
    return NextResponse.json({ error: 'Failed to submit question.' }, { status: 400 });
  }
}

export async function PATCH(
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

    const isLecturer = courseSnap.data()?.lecturerUid === user.uid;
    const body = PatchQuestionSchema.parse(await req.json());
    const qRef = courseRef.collection('questions').doc(body.questionId);

    if (body.action === 'upvote') {
      const enrollSnap = await courseRef.collection('enrollments').doc(user.uid).get();
      if (!isLecturer && !enrollSnap.exists) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      await qRef.set({ upvotes: FieldValue.increment(1) }, { merge: true });
      return NextResponse.json({ ok: true });
    }

    // Strict RBAC: Only the course lecturer can post official lecturer replies
    if (!isLecturer) {
      return NextResponse.json(
        { error: 'Only the course lecturer can reply officially to questions.' },
        { status: 403 }
      );
    }

    await qRef.set(
      {
        lecturerReply: body.lecturerReply.trim(),
        ...(body.lecturerReplyTranslated
          ? { lecturerReplyTranslated: body.lecturerReplyTranslated.trim() }
          : {}),
        repliedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/courses/[courseId]/questions PATCH]', err);
    return NextResponse.json({ error: 'Failed to update question.' }, { status: 400 });
  }
}
