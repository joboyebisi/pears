import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const MemberActionSchema = z.object({
  studentUid: z.string().min(1).max(128),
  action: z.enum(['admit', 'reject', 'remove']),
});

/**
 * Lecturer RBAC Enrollment Governance API:
 * Admit pending join requests, reject requests, or remove admitted students cleanly.
 */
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
    if (courseSnap.data()?.lecturerUid !== user.uid) {
      return NextResponse.json(
        { error: 'Only the course lecturer can admit, reject, or remove students.' },
        { status: 403 }
      );
    }

    const { studentUid, action } = MemberActionSchema.parse(await req.json());
    const enrollRef = courseRef.collection('enrollments').doc(studentUid);
    const linkRef = db.collection('users').doc(studentUid).collection('courseLinks').doc(courseId);

    const enrollSnap = await enrollRef.get();
    if (!enrollSnap.exists) {
      return NextResponse.json({ error: 'Enrollment record not found.' }, { status: 404 });
    }

    const prev = enrollSnap.data() || {};
    const prevStatus = prev.status || 'admitted';
    const shared = Boolean(prev.sharePassport);

    if (action === 'remove') {
      await Promise.all([enrollRef.delete(), linkRef.delete()]);
    } else {
      const nextStatus = action === 'admit' ? 'admitted' : 'rejected';
      await Promise.all([
        enrollRef.set(
          {
            status: nextStatus,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        ),
        linkRef.set(
          {
            courseId,
            status: nextStatus,
            sharePassport: shared,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        ),
      ]);
    }

    // Recount admitted/pending/shared cleanly to guarantee zero drift
    const allEnroll = await courseRef.collection('enrollments').limit(500).get();
    let studentCount = 0;
    let sharedPassportCount = 0;
    let pendingCount = 0;

    for (const d of allEnroll.docs) {
      const ed = d.data();
      const st = ed.status || 'admitted';
      if (st === 'admitted') {
        studentCount += 1;
        if (ed.sharePassport) sharedPassportCount += 1;
      } else if (st === 'pending') {
        pendingCount += 1;
      }
    }

    await courseRef.set(
      {
        studentCount,
        sharedPassportCount,
        pendingCount,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      prevStatus,
      action,
      studentCount,
      sharedPassportCount,
      pendingCount,
    });
  } catch (err) {
    console.error('[api/courses/[courseId]/members PATCH]', err);
    return NextResponse.json({ error: 'Failed to update member status.' }, { status: 400 });
  }
}
