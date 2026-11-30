import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const CreateCourseSchema = z.object({
  code: z.string().min(2).max(24),
  title: z.string().min(2).max(160),
  term: z.string().max(40).default('2026–2027'),
  institution: z.string().max(120).default(''),
  teachingLanguage: z.enum(['en', 'ja']).default('en'),
});

function generateJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function GET(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const db = getAdminDb();
    // 1. Courses taught by this user
    const taughtSnap = await db
      .collection('courses')
      .where('lecturerUid', '==', user.uid)
      .limit(40)
      .get();

    // 2. Courses enrolled by this user (tracked on users/{uid}/courseLinks/{courseId})
    const linkSnap = await db
      .collection('users')
      .doc(user.uid)
      .collection('courseLinks')
      .limit(40)
      .get();

    const byId = new Map<string, Record<string, unknown>>();

    for (const doc of taughtSnap.docs) {
      const d = doc.data();
      byId.set(doc.id, {
        id: doc.id,
        code: d.code || 'COURSE',
        title: d.title || 'Untitled Course',
        term: d.term || '2026–2027',
        institution: d.institution || '',
        teachingLanguage: d.teachingLanguage === 'ja' ? 'ja' : 'en',
        joinCode: d.joinCode || '',
        lecturerUid: d.lecturerUid,
        lecturerName: d.lecturerName || 'Lecturer',
        studentCount: d.studentCount || 0,
        sharedPassportCount: d.sharedPassportCount || 0,
        myRole: 'lecturer',
        myPassportShared: false,
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      });
    }

    for (const link of linkSnap.docs) {
      if (byId.has(link.id)) continue;
      const courseDoc = await db.collection('courses').doc(link.id).get();
      if (!courseDoc.exists) continue;
      const d = courseDoc.data() || {};
      const ld = link.data() || {};
      byId.set(courseDoc.id, {
        id: courseDoc.id,
        code: d.code || 'COURSE',
        title: d.title || 'Untitled Course',
        term: d.term || '2026–2027',
        institution: d.institution || '',
        teachingLanguage: d.teachingLanguage === 'ja' ? 'ja' : 'en',
        joinCode: d.joinCode || '',
        lecturerUid: d.lecturerUid,
        lecturerName: d.lecturerName || 'Lecturer',
        studentCount: d.studentCount || 0,
        sharedPassportCount: d.sharedPassportCount || 0,
        myRole: 'student',
        myPassportShared: Boolean(ld.sharePassport),
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      });
    }

    const courses = Array.from(byId.values()).sort(
      (a, b) =>
        new Date(String(b.updatedAt)).getTime() - new Date(String(a.updatedAt)).getTime()
    );

    return NextResponse.json({ courses });
  } catch (err) {
    console.error('[api/courses GET]', err);
    return NextResponse.json({ error: 'Failed to load courses.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const db = getAdminDb();
    // Enforce RBAC: only users with role === 'lecturer' may create courses
    const userDoc = await db.collection('users').doc(user.uid).get();
    if (userDoc.data()?.role !== 'lecturer') {
      return NextResponse.json(
        { error: 'Only Lecturer / Tutor accounts can create a course. Switch your role to Lecturer first.' },
        { status: 403 }
      );
    }

    const parsed = CreateCourseSchema.parse(await req.json());
    const id = `crs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const joinCode = generateJoinCode();

    const record = {
      code: parsed.code.trim().toUpperCase(),
      title: parsed.title.trim(),
      term: parsed.term.trim() || '2026–2027',
      institution: parsed.institution.trim(),
      teachingLanguage: parsed.teachingLanguage,
      joinCode,
      lecturerUid: user.uid,
      lecturerName: user.name || user.email?.split('@')[0] || 'Lecturer',
      studentCount: 0,
      sharedPassportCount: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await db.collection('courses').doc(id).set(record);

    return NextResponse.json({
      ok: true,
      course: {
        id,
        ...record,
        myRole: 'lecturer',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('[api/courses POST]', err);
    return NextResponse.json({ error: 'Failed to create course.' }, { status: 400 });
  }
}
