import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { DEFAULT_LEARNING_PASSPORT } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const JoinSchema = z.object({
  joinCode: z.string().min(4).max(12),
  sharePassport: z.boolean().default(true),
});

export async function POST(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { joinCode, sharePassport } = JoinSchema.parse(await req.json());
    const normalized = joinCode.trim().toUpperCase();
    const db = getAdminDb();

    const snap = await db
      .collection('courses')
      .where('joinCode', '==', normalized)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json(
        { error: 'No course found with that join code. Please check the 6-character code.' },
        { status: 404 }
      );
    }

    const courseDoc = snap.docs[0];
    const courseId = courseDoc.id;

    // Load student's zero-diagnosis Learning Passport snapshot (only non-PII preferences!)
    let passportSnapshot: Record<string, unknown> | null = null;
    if (sharePassport) {
      const pDoc = await db
        .collection('users')
        .doc(user.uid)
        .collection('passport')
        .doc('profile')
        .get();
      const pd = pDoc.exists ? pDoc.data() || {} : DEFAULT_LEARNING_PASSPORT;
      passportSnapshot = {
        adjustments: Array.isArray(pd.adjustments)
          ? pd.adjustments
          : DEFAULT_LEARNING_PASSPORT.adjustments,
        preferredFormats: Array.isArray(pd.preferredFormats)
          ? pd.preferredFormats
          : DEFAULT_LEARNING_PASSPORT.preferredFormats,
        preferredCommunication: pd.preferredCommunication || 'written_concise',
      };
    }

    const enrollRef = db
      .collection('courses')
      .doc(courseId)
      .collection('enrollments')
      .doc(user.uid);
    const existingEnroll = await enrollRef.get();
    const wasNew = !existingEnroll.exists;
    const wasSharing = Boolean(existingEnroll.data()?.sharePassport);

    await enrollRef.set(
      {
        uid: user.uid,
        sharePassport,
        passportSnapshot,
        joinedAt: existingEnroll.exists
          ? existingEnroll.data()?.joinedAt || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    // Update student's course link for fast GET /api/courses lookup
    await db
      .collection('users')
      .doc(user.uid)
      .collection('courseLinks')
      .doc(courseId)
      .set(
        {
          courseId,
          sharePassport,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

    // Maintain accurate aggregate counts on the course document
    const courseUpdates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (wasNew) courseUpdates.studentCount = FieldValue.increment(1);
    if (sharePassport && !wasSharing) {
      courseUpdates.sharedPassportCount = FieldValue.increment(1);
    } else if (!sharePassport && wasSharing) {
      courseUpdates.sharedPassportCount = FieldValue.increment(-1);
    }
    await db.collection('courses').doc(courseId).set(courseUpdates, { merge: true });

    return NextResponse.json({
      ok: true,
      courseId,
      title: courseDoc.data()?.title || 'Course',
      sharePassport,
    });
  } catch (err) {
    console.error('[api/courses/join POST]', err);
    return NextResponse.json({ error: 'Unable to join course.' }, { status: 400 });
  }
}
