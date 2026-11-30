import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { ASSIGNMENT_AI_POLICIES, ASSIGNMENT_RESPONSE_MODES } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const CreateAssignmentSchema = z.object({
  title: z.string().min(2).max(180),
  instructions: z.string().min(4).max(20000),
  dueDateIso: z.string().max(32).default(''),
  aiPolicy: z.enum(ASSIGNMENT_AI_POLICIES).default('accessibility_only'),
  aiPolicyNote: z.string().max(500).default(''),
  allowedModes: z
    .array(z.enum(ASSIGNMENT_RESPONSE_MODES))
    .min(1)
    .max(4)
    .default(['writing', 'coding', 'maths']),
  provenanceRecommended: z.boolean().default(true),
  firstFiveMinStarter: z.string().max(300).default(''),
  starterSteps: z.array(z.string().max(200)).max(8).default([]),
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
        { error: 'Only the course lecturer can publish assignments.' },
        { status: 403 }
      );
    }

    const parsed = CreateAssignmentSchema.parse(await req.json());
    const id = `asg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    await courseRef.collection('assignments').doc(id).set({
      title: parsed.title.trim(),
      instructions: parsed.instructions.trim(),
      dueDateIso: parsed.dueDateIso.trim(),
      aiPolicy: parsed.aiPolicy,
      aiPolicyNote: parsed.aiPolicyNote.trim(),
      allowedModes: parsed.allowedModes,
      provenanceRecommended: parsed.provenanceRecommended,
      firstFiveMinStarter: parsed.firstFiveMinStarter.trim(),
      starterSteps: parsed.starterSteps,
      createdAt: FieldValue.serverTimestamp(),
    });

    await courseRef.set({ updatedAt: FieldValue.serverTimestamp() }, { merge: true });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[api/courses/[courseId]/assignments POST]', err);
    return NextResponse.json({ error: 'Failed to publish assignment.' }, { status: 400 });
  }
}
