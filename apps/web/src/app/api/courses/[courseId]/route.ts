import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import type {
  CohortPassportInsights,
  CourseMember,
  OutputFormat,
  PassportAdjustmentId,
} from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';
import { generateMemorableJoinCode } from '@/lib/courses/invite-code';

const UpdateCourseSettingsSchema = z.object({
  accessMode: z.enum(['open', 'private']).optional(),
  regenerateJoinCode: z.boolean().optional(),
  meetingPlatform: z.enum(['zoom', 'teams', 'meet', 'other']).optional(),
  meetingUrl: z.string().max(1000).optional(),
  lmsPlatform: z.enum(['canvas', 'moodle', 'google_classroom', 'blackboard', 'other']).optional(),
  lmsUrl: z.string().max(1000).optional(),
  syllabusUrl: z.string().max(1000).optional(),
  scheduleNote: z.string().max(200).optional(),
});

function sanitizeUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed.slice(0, 1000) : '';
}

export async function GET(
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

    const cd = courseSnap.data() || {};
    const isLecturer = cd.lecturerUid === user.uid;

    const enrollSnap = await courseRef.collection('enrollments').doc(user.uid).get();
    const enrollData = enrollSnap.exists ? enrollSnap.data() || {} : null;
    const enrollStatus = enrollData?.status || (enrollSnap.exists ? 'admitted' : null);

    if (!isLecturer) {
      if (!enrollSnap.exists) {
        return NextResponse.json({ error: 'Not enrolled in this course.' }, { status: 403 });
      }
      if (enrollStatus === 'pending') {
        return NextResponse.json(
          {
            error: 'Your join request is awaiting lecturer approval.',
            enrollmentStatus: 'pending',
            courseTitle: cd.title || 'Course',
          },
          { status: 403 }
        );
      }
      if (enrollStatus === 'rejected') {
        return NextResponse.json(
          {
            error: 'Access to this private course was not approved by the lecturer.',
            enrollmentStatus: 'rejected',
            courseTitle: cd.title || 'Course',
          },
          { status: 403 }
        );
      }
    }

    // Aggregate Cohort Learning Passport Insights & Lecturer Member Roster strictly server-side
    let cohortInsights: CohortPassportInsights | null = null;
    let members: CourseMember[] = [];
    let pendingCount = 0;

    if (isLecturer) {
      const allEnroll = await courseRef.collection('enrollments').limit(500).get();
      const adjCounts = new Map<string, number>();
      const fmtCounts = new Map<string, number>();
      const commCounts = new Map<string, number>();
      let admittedCount = 0;
      let sharedCount = 0;

      for (const doc of allEnroll.docs) {
        const ed = doc.data();
        const status: CourseMember['status'] =
          ed.status === 'pending' || ed.status === 'rejected' ? ed.status : 'admitted';
        if (status === 'pending') pendingCount += 1;
        if (status === 'admitted') admittedCount += 1;

        members.push({
          uid: ed.uid || doc.id,
          displayName: ed.displayName || 'Student',
          status,
          sharePassport: Boolean(ed.sharePassport),
          joinedAt:
            ed.joinedAt?.toDate?.()?.toISOString?.() ||
            ed.updatedAt?.toDate?.()?.toISOString?.() ||
            new Date().toISOString(),
        });

        if (status !== 'admitted' || !ed.sharePassport || !ed.passportSnapshot) continue;
        sharedCount += 1;
        const ps = ed.passportSnapshot as {
          adjustments?: string[];
          preferredFormats?: string[];
          preferredCommunication?: string;
        };
        for (const a of ps.adjustments || []) adjCounts.set(a, (adjCounts.get(a) || 0) + 1);
        for (const f of ps.preferredFormats || []) fmtCounts.set(f, (fmtCounts.get(f) || 0) + 1);
        if (ps.preferredCommunication) {
          commCounts.set(
            ps.preferredCommunication,
            (commCounts.get(ps.preferredCommunication) || 0) + 1
          );
        }
      }

      // Put pending requests first, then admitted, then rejected
      const orderRank = { pending: 0, admitted: 1, rejected: 2 };
      members = members.sort((a, b) => orderRank[a.status] - orderRank[b.status]);

      const denom = sharedCount || 1;
      cohortInsights = {
        enrolledCount: admittedCount,
        sharedPassportCount: sharedCount,
        topAdjustments: Array.from(adjCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([id, count]) => ({
            id: id as PassportAdjustmentId,
            count,
            pct: Math.round((count / denom) * 100),
          })),
        topFormats: Array.from(fmtCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([id, count]) => ({
            id: id as OutputFormat,
            count,
            pct: Math.round((count / denom) * 100),
          })),
        communicationPrefs: Array.from(commCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([id, count]) => ({
            id,
            count,
            pct: Math.round((count / denom) * 100),
          })),
      };
    }

    const [topicsSnap, questionsSnap, assignmentsSnap, submissionsSnap] = await Promise.all([
      courseRef.collection('topics').orderBy('createdAt', 'desc').limit(50).get(),
      courseRef.collection('questions').orderBy('createdAt', 'desc').limit(100).get(),
      courseRef.collection('assignments').orderBy('createdAt', 'desc').limit(40).get(),
      isLecturer
        ? courseRef.collection('submissions').orderBy('submittedAt', 'desc').limit(100).get()
        : courseRef
            .collection('submissions')
            .where('studentUid', '==', user.uid)
            .limit(40)
            .get(),
    ]);

    const topics = topicsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        courseId,
        title: d.title || 'Untitled Topic',
        weekLabel: d.weekLabel || 'Week 1',
        sourceType: d.sourceType || 'notes',
        fileName: d.fileName || undefined,
        slidesUrl: d.slidesUrl || undefined,
        videoMeetingUrl: d.videoMeetingUrl || undefined,
        readingUrl: d.readingUrl || undefined,
        instructions: d.instructions || undefined,
        rawContent: d.rawContent || '',
        adaptedCohortBrief: d.adaptedCohortBrief || undefined,
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });

    const questions = questionsSnap.docs.map((doc) => {
      const d = doc.data();
      const isAnon = Boolean(d.isAnonymous);
      return {
        id: doc.id,
        courseId,
        topicId: d.topicId || undefined,
        topicTitle: d.topicTitle || undefined,
        timing: d.timing || 'after_lecture',
        isAnonymous: isAnon,
        displayAuthor: isAnon ? 'Anonymous' : d.authorName || 'Student',
        isOwnQuestion: d.authorUid === user.uid,
        originalText: d.originalText || '',
        originalLanguage: d.originalLanguage || 'en',
        polishedText: d.polishedText || undefined,
        backTranslation: d.authorUid === user.uid ? d.backTranslation || undefined : undefined,
        inputMode: d.inputMode || 'text',
        upvotes: d.upvotes || 0,
        lecturerReply: d.lecturerReply || undefined,
        lecturerReplyTranslated: d.lecturerReplyTranslated || undefined,
        repliedAt: d.repliedAt?.toDate?.()?.toISOString?.() || undefined,
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });

    const assignments = assignmentsSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        courseId,
        title: d.title || 'Assignment',
        instructions: d.instructions || '',
        dueDateIso: d.dueDateIso || '',
        aiPolicy: d.aiPolicy || 'accessibility_only',
        aiPolicyNote: d.aiPolicyNote || '',
        allowedModes:
          Array.isArray(d.allowedModes) && d.allowedModes.length > 0
            ? d.allowedModes
            : ['writing', 'coding', 'maths'],
        provenanceRecommended: d.provenanceRecommended !== false,
        firstFiveMinStarter: d.firstFiveMinStarter || '',
        starterSteps: Array.isArray(d.starterSteps) ? d.starterSteps : [],
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      };
    });

    const submissions = submissionsSnap.docs
      .map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          assignmentId: d.assignmentId || '',
          courseId,
          studentUid: d.studentUid || '',
          studentName: d.studentName || 'Student',
          format: d.format || 'writing',
          codeLanguage: d.codeLanguage || undefined,
          content: d.content || '',
          workspaceId: d.workspaceId || undefined,
          fileName: d.fileName || undefined,
          provenance: d.provenance || undefined,
          status: d.status || 'submitted',
          lecturerFeedback: d.lecturerFeedback || undefined,
          submittedAt: d.submittedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        };
      })
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    return NextResponse.json({
      course: {
        id: courseId,
        code: cd.code || 'COURSE',
        title: cd.title || 'Untitled Course',
        term: cd.term || '2026–2027',
        institution: cd.institution || '',
        teachingLanguage: cd.teachingLanguage === 'ja' ? 'ja' : 'en',
        accessMode: cd.accessMode === 'private' ? 'private' : 'open',
        meetingPlatform: cd.meetingPlatform || undefined,
        meetingUrl: cd.meetingUrl || undefined,
        lmsPlatform: cd.lmsPlatform || undefined,
        lmsUrl: cd.lmsUrl || undefined,
        syllabusUrl: cd.syllabusUrl || undefined,
        scheduleNote: cd.scheduleNote || undefined,
        joinCode: cd.joinCode || '',
        lecturerUid: cd.lecturerUid,
        lecturerName: cd.lecturerName || 'Lecturer',
        studentCount: cohortInsights ? cohortInsights.enrolledCount : cd.studentCount || 0,
        sharedPassportCount: cohortInsights
          ? cohortInsights.sharedPassportCount
          : cd.sharedPassportCount || 0,
        pendingCount: isLecturer ? pendingCount : undefined,
        myRole: isLecturer ? 'lecturer' : 'student',
        myEnrollmentStatus: isLecturer ? 'admitted' : enrollStatus || 'admitted',
        myPassportShared: Boolean(enrollData?.sharePassport),
        createdAt: cd.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: cd.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      },
      cohortInsights,
      members: isLecturer ? members : [],
      topics,
      questions,
      assignments,
      submissions,
    });
  } catch (err) {
    console.error('[api/courses/[courseId] GET]', err);
    return NextResponse.json({ error: 'Failed to load course.' }, { status: 500 });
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
    const cd = courseSnap.data() || {};
    if (cd.lecturerUid !== user.uid) {
      return NextResponse.json(
        { error: 'Only the course lecturer can update course settings and access rules.' },
        { status: 403 }
      );
    }

    const parsed = UpdateCourseSettingsSchema.parse(await req.json());
    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (parsed.accessMode) updates.accessMode = parsed.accessMode;
    let nextJoinCode: string | undefined;
    if (parsed.regenerateJoinCode) {
      nextJoinCode = generateMemorableJoinCode(String(cd.code || 'PEARS'));
      updates.joinCode = nextJoinCode;
    }
    if (parsed.meetingPlatform !== undefined) updates.meetingPlatform = parsed.meetingPlatform;
    if (parsed.meetingUrl !== undefined) updates.meetingUrl = sanitizeUrl(parsed.meetingUrl);
    if (parsed.lmsPlatform !== undefined) updates.lmsPlatform = parsed.lmsPlatform;
    if (parsed.lmsUrl !== undefined) updates.lmsUrl = sanitizeUrl(parsed.lmsUrl);
    if (parsed.syllabusUrl !== undefined) updates.syllabusUrl = sanitizeUrl(parsed.syllabusUrl);
    if (parsed.scheduleNote !== undefined) updates.scheduleNote = parsed.scheduleNote.trim();

    await courseRef.set(updates, { merge: true });

    return NextResponse.json({
      ok: true,
      ...(nextJoinCode ? { joinCode: nextJoinCode } : {}),
    });
  } catch (err) {
    console.error('[api/courses/[courseId] PATCH]', err);
    return NextResponse.json({ error: 'Failed to update course settings.' }, { status: 400 });
  }
}
