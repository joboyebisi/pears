import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';
import { generateMemorableJoinCode } from '@/lib/courses/invite-code';

const CreateCourseSchema = z.object({
  code: z.string().min(2).max(24),
  title: z.string().min(2).max(160),
  term: z.string().max(40).default('2026–2027'),
  institution: z.string().max(120).default(''),
  teachingLanguage: z.enum(['en', 'ja']).default('en'),
  accessMode: z.enum(['open', 'private']).default('open'),
  meetingPlatform: z.enum(['zoom', 'teams', 'meet', 'other']).optional(),
  meetingUrl: z.string().max(1000).optional(),
  lmsPlatform: z.enum(['canvas', 'moodle', 'google_classroom', 'blackboard', 'other']).optional(),
  lmsUrl: z.string().max(1000).optional(),
  syllabusUrl: z.string().max(1000).optional(),
  scheduleNote: z.string().max(200).optional(),
});

function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 1000);
  return undefined;
}

export async function GET(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const db = getAdminDb();
    const taughtSnap = await db
      .collection('courses')
      .where('lecturerUid', '==', user.uid)
      .limit(40)
      .get();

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
        accessMode: d.accessMode === 'private' ? 'private' : 'open',
        meetingPlatform: d.meetingPlatform || undefined,
        meetingUrl: d.meetingUrl || undefined,
        lmsPlatform: d.lmsPlatform || undefined,
        lmsUrl: d.lmsUrl || undefined,
        syllabusUrl: d.syllabusUrl || undefined,
        scheduleNote: d.scheduleNote || undefined,
        joinCode: d.joinCode || '',
        lecturerUid: d.lecturerUid,
        lecturerName: d.lecturerName || 'Lecturer',
        studentCount: d.studentCount || 0,
        sharedPassportCount: d.sharedPassportCount || 0,
        pendingCount: d.pendingCount || 0,
        myRole: 'lecturer',
        myEnrollmentStatus: 'admitted',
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
        accessMode: d.accessMode === 'private' ? 'private' : 'open',
        meetingPlatform: d.meetingPlatform || undefined,
        meetingUrl: d.meetingUrl || undefined,
        lmsPlatform: d.lmsPlatform || undefined,
        lmsUrl: d.lmsUrl || undefined,
        syllabusUrl: d.syllabusUrl || undefined,
        scheduleNote: d.scheduleNote || undefined,
        joinCode: d.joinCode || '',
        lecturerUid: d.lecturerUid,
        lecturerName: d.lecturerName || 'Lecturer',
        studentCount: d.studentCount || 0,
        sharedPassportCount: d.sharedPassportCount || 0,
        myRole: 'student',
        myEnrollmentStatus:
          ld.status === 'pending' || ld.status === 'rejected' ? ld.status : 'admitted',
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
    const userDoc = await db.collection('users').doc(user.uid).get();
    if (userDoc.data()?.role !== 'lecturer') {
      return NextResponse.json(
        { error: 'Only Lecturer / Tutor accounts can create a course. Switch your role to Lecturer first.' },
        { status: 403 }
      );
    }

    const parsed = CreateCourseSchema.parse(await req.json());
    const id = `crs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const normalizedCode = parsed.code.trim().toUpperCase();
    const joinCode = generateMemorableJoinCode(normalizedCode);

    const safeMeetingUrl = sanitizeHttpUrl(parsed.meetingUrl);
    const safeLmsUrl = sanitizeHttpUrl(parsed.lmsUrl);
    const safeSyllabusUrl = sanitizeHttpUrl(parsed.syllabusUrl);

    const record = {
      code: normalizedCode,
      title: parsed.title.trim(),
      term: parsed.term.trim() || '2026–2027',
      institution: parsed.institution.trim(),
      teachingLanguage: parsed.teachingLanguage,
      accessMode: parsed.accessMode,
      ...(parsed.meetingPlatform ? { meetingPlatform: parsed.meetingPlatform } : {}),
      ...(safeMeetingUrl ? { meetingUrl: safeMeetingUrl } : {}),
      ...(parsed.lmsPlatform ? { lmsPlatform: parsed.lmsPlatform } : {}),
      ...(safeLmsUrl ? { lmsUrl: safeLmsUrl } : {}),
      ...(safeSyllabusUrl ? { syllabusUrl: safeSyllabusUrl } : {}),
      ...(parsed.scheduleNote?.trim() ? { scheduleNote: parsed.scheduleNote.trim() } : {}),
      joinCode,
      lecturerUid: user.uid,
      lecturerName: user.name || user.email?.split('@')[0] || 'Lecturer',
      studentCount: 0,
      sharedPassportCount: 0,
      pendingCount: 0,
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
        myEnrollmentStatus: 'admitted',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('[api/courses POST]', err);
    return NextResponse.json({ error: 'Failed to create course.' }, { status: 400 });
  }
}
