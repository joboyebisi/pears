import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { DEFAULT_LEARNING_PASSPORT } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const JoinSchema = z.object({
  joinCode: z.string().min(4).max(28),
  sharePassport: z.boolean().default(true),
});

/**
 * Public-safe invite preview for clickable /join/[code] links.
 * Returns ONLY basic course identity and open/private status — zero student or topic data.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawCode = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (!rawCode || rawCode.length > 28) {
      return NextResponse.json({ error: 'Invalid invite code.' }, { status: 400 });
    }

    const db = getAdminDb();
    const snap = await db
      .collection('courses')
      .where('joinCode', '==', rawCode)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json(
        { error: 'Invite link not found or code has been rotated by the lecturer.' },
        { status: 404 }
      );
    }

    const doc = snap.docs[0];
    const d = doc.data() || {};
    return NextResponse.json({
      courseId: doc.id,
      code: d.code || 'COURSE',
      title: d.title || 'Untitled Course',
      term: d.term || '2026–2027',
      institution: d.institution || '',
      lecturerName: d.lecturerName || 'Lecturer',
      teachingLanguage: d.teachingLanguage === 'ja' ? 'ja' : 'en',
      accessMode: d.accessMode === 'private' ? 'private' : 'open',
      joinCode: d.joinCode || rawCode,
    });
  } catch (err) {
    console.error('[api/courses/join GET]', err);
    return NextResponse.json({ error: 'Could not look up invite link.' }, { status: 500 });
  }
}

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
        { error: 'No course found with that invite code. Please check the link or ask your lecturer.' },
        { status: 404 }
      );
    }

    const courseDoc = snap.docs[0];
    const courseId = courseDoc.id;
    const cd = courseDoc.data() || {};

    // Lecturer opening their own invite link goes straight into the course
    if (cd.lecturerUid === user.uid) {
      return NextResponse.json({
        ok: true,
        courseId,
        title: cd.title || 'Course',
        status: 'admitted',
        sharePassport: false,
      });
    }

    // Load student's zero-diagnosis Learning Passport snapshot (only non-PII preferences)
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
    const prevData = existingEnroll.exists ? existingEnroll.data() || {} : null;
    const prevStatus = prevData?.status || (existingEnroll.exists ? 'admitted' : null);
    const wasSharing = Boolean(prevData?.sharePassport);

    const isPrivate = cd.accessMode === 'private';
    const nextStatus: 'admitted' | 'pending' =
      prevStatus === 'admitted' ? 'admitted' : isPrivate ? 'pending' : 'admitted';

    const studentName = user.name || user.email?.split('@')[0] || 'Student';

    await enrollRef.set(
      {
        uid: user.uid,
        displayName: studentName,
        status: nextStatus,
        sharePassport,
        passportSnapshot,
        joinedAt: prevData?.joinedAt || FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    await db
      .collection('users')
      .doc(user.uid)
      .collection('courseLinks')
      .doc(courseId)
      .set(
        {
          courseId,
          status: nextStatus,
          sharePassport,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

    // Maintain accurate counts (only admitted students count toward studentCount & sharedPassportCount)
    const courseUpdates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (nextStatus === 'admitted') {
      if (prevStatus !== 'admitted') {
        courseUpdates.studentCount = FieldValue.increment(1);
        if (sharePassport) courseUpdates.sharedPassportCount = FieldValue.increment(1);
      } else if (sharePassport && !wasSharing) {
        courseUpdates.sharedPassportCount = FieldValue.increment(1);
      } else if (!sharePassport && wasSharing) {
        courseUpdates.sharedPassportCount = FieldValue.increment(-1);
      }
      if (prevStatus === 'pending') {
        courseUpdates.pendingCount = FieldValue.increment(-1);
      }
    } else if (nextStatus === 'pending' && prevStatus !== 'pending') {
      courseUpdates.pendingCount = FieldValue.increment(1);
    }

    await db.collection('courses').doc(courseId).set(courseUpdates, { merge: true });

    return NextResponse.json({
      ok: true,
      courseId,
      title: cd.title || 'Course',
      status: nextStatus,
      accessMode: isPrivate ? 'private' : 'open',
      sharePassport,
    });
  } catch (err) {
    console.error('[api/courses/join POST]', err);
    return NextResponse.json({ error: 'Unable to join course.' }, { status: 400 });
  }
}
