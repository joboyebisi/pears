import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { DEFAULT_LEARNING_PASSPORT, LearningPassportSchema } from '@pears/shared';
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
      .collection('passport')
      .doc('profile')
      .get();

    if (!snap.exists) {
      return NextResponse.json({
        passport: {
          ...DEFAULT_LEARNING_PASSPORT,
          studentLabel: user.name || '',
        },
        exists: false,
      });
    }

    const d = snap.data() || {};
    const parsed = LearningPassportSchema.safeParse({
      studentLabel: d.studentLabel ?? user.name ?? '',
      institution: d.institution ?? '',
      courses: Array.isArray(d.courses) ? d.courses : [],
      preferredFormats: Array.isArray(d.preferredFormats) ? d.preferredFormats : undefined,
      adjustments: Array.isArray(d.adjustments) ? d.adjustments : undefined,
      preferredCommunication: d.preferredCommunication ?? 'written_concise',
      customNote: d.customNote ?? '',
      shareAnonymizedInsights:
        typeof d.shareAnonymizedInsights === 'boolean' ? d.shareAnonymizedInsights : true,
      updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
    });

    return NextResponse.json({
      passport: parsed.success ? parsed.data : DEFAULT_LEARNING_PASSPORT,
      exists: true,
    });
  } catch (err) {
    console.error('[api/passport GET]', err);
    return NextResponse.json({ error: 'Failed to load Learning Passport.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const parsed = LearningPassportSchema.parse(await req.json());
    const db = getAdminDb();
    await db
      .collection('users')
      .doc(user.uid)
      .collection('passport')
      .doc('profile')
      .set(
        {
          uid: user.uid,
          studentLabel: parsed.studentLabel.slice(0, 80),
          institution: parsed.institution.slice(0, 120),
          courses: parsed.courses.slice(0, 12),
          preferredFormats: parsed.preferredFormats.slice(0, 6),
          adjustments: parsed.adjustments.slice(0, 12),
          preferredCommunication: parsed.preferredCommunication,
          customNote: parsed.customNote.slice(0, 400),
          shareAnonymizedInsights: parsed.shareAnonymizedInsights,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, passport: parsed });
  } catch (err) {
    console.error('[api/passport PUT]', err);
    return NextResponse.json({ error: 'Failed to save Learning Passport.' }, { status: 400 });
  }
}
