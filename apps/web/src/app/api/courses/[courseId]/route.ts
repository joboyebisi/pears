import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import type {
  CohortPassportInsights,
  OutputFormat,
  PassportAdjustmentId,
} from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const UpdateCourseLinksSchema = z.object({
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
    if (!isLecturer && !enrollSnap.exists) {
      return NextResponse.json({ error: 'Not enrolled in this course.' }, { status: 403 });
    }

    // Aggregate Cohort Learning Passport Insights strictly server-side (Zero PII / Zero Diagnoses!)
    let cohortInsights: CohortPassportInsights | null = null;
    if (isLecturer) {
      const allEnroll = await courseRef.collection('enrollments').limit(500).get();
      const adjCounts = new Map<string, number>();
      const fmtCounts = new Map<string, number>();
      const commCounts = new Map<string, number>();
      let sharedCount = 0;

      for (const doc of allEnroll.docs) {
        const ed = doc.data();
        if (!ed.sharePassport || !ed.passportSnapshot) continue;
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

      const denom = sharedCount || 1;
      cohortInsights = {
        enrolledCount: allEnroll.size,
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

    // Fetch Topics, Questions, Assignments, and Scoped Submissions in parallel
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

    // CRITICAL PRIVACY GUARANTEE: Never return authorUid or real student name on anonymous questions!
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
        allowedModes: Array.isArray(d.allowedModes) && d.allowedModes.length > 0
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
        meetingPlatform: cd.meetingPlatform || undefined,
        meetingUrl: cd.meetingUrl || undefined,
        lmsPlatform: cd.lmsPlatform || undefined,
        lmsUrl: cd.lmsUrl || undefined,
        syllabusUrl: cd.syllabusUrl || undefined,
        scheduleNote: cd.scheduleNote || undefined,
        joinCode: cd.joinCode || '',
        lecturerUid: cd.lecturerUid,
        lecturerName: cd.lecturerName || 'Lecturer',
        studentCount: cd.studentCount || 0,
        sharedPassportCount: cd.sharedPassportCount || 0,
        myRole: isLecturer ? 'lecturer' : 'student',
        myPassportShared: Boolean(enrollSnap.data()?.sharePassport),
        createdAt: cd.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt: cd.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      },
      cohortInsights,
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
    if (courseSnap.data()?.lecturerUid !== user.uid) {
      return NextResponse.json(
        { error: 'Only the course lecturer can update classroom & LMS links.' },
        { status: 403 }
      );
    }

    const parsed = UpdateCourseLinksSchema.parse(await req.json());
    await courseRef.set(
      {
        meetingPlatform: parsed.meetingPlatform || 'zoom',
        meetingUrl: sanitizeUrl(parsed.meetingUrl),
        lmsPlatform: parsed.lmsPlatform || 'canvas',
        lmsUrl: sanitizeUrl(parsed.lmsUrl),
        syllabusUrl: sanitizeUrl(parsed.syllabusUrl),
        scheduleNote: (parsed.scheduleNote || '').trim(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/courses/[courseId] PATCH]', err);
    return NextResponse.json({ error: 'Failed to update course links.' }, { status: 400 });
  }
}
