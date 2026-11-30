import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { SubmissionProvenanceSchema, type SubmissionProvenance } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const SubmitAssignmentSchema = z.object({
  assignmentId: z.string().min(1).max(128),
  format: z
    .enum(['writing', 'coding', 'maths', 'text', 'workspace_link', 'pdf_notes', 'checklist'])
    .default('writing'),
  codeLanguage: z.string().max(32).optional(),
  content: z.string().min(2).max(60000),
  workspaceId: z.string().max(128).optional(),
  fileName: z.string().max(180).optional(),
  provenance: SubmissionProvenanceSchema.optional(),
});

const ReviewSubmissionSchema = z.object({
  submissionId: z.string().min(1).max(128),
  lecturerFeedback: z.string().min(2).max(4000),
});

/**
 * Privacy-by-Design Server Filter:
 * Strips any granular provenance metrics the student explicitly opted NOT to share.
 */
function filterGranularProvenance(prov?: SubmissionProvenance): SubmissionProvenance | undefined {
  if (!prov || !prov.sharedByStudent) return undefined;
  const f = prov.sharedFields;
  return {
    sharedByStudent: true,
    sharedFields: f,
    aiPolicyAtSubmission: prov.aiPolicyAtSubmission,
    studioEnforcedNoAi: prov.studioEnforcedNoAi,
    ...(f.activeTime
      ? {
          activeSeconds: prov.activeSeconds,
          sessionCount: prov.sessionCount,
          editEventsCount: prov.editEventsCount,
        }
      : {}),
    ...(f.typingRatio
      ? {
          typedChars: prov.typedChars,
          deletedChars: prov.deletedChars,
          pastedChars: prov.pastedChars,
          pasteEventsCount: prov.pasteEventsCount,
          largePasteCount: prov.largePasteCount,
        }
      : {}),
    ...(f.aiCompliance
      ? {
          aiGenerativeCalls: prov.aiGenerativeCalls ?? 0,
          aiAccessibilityCalls: prov.aiAccessibilityCalls ?? 0,
          aiEvents: (prov.aiEvents || []).slice(0, 30),
        }
      : {}),
    ...(f.revisionTimeline ? { snapshots: (prov.snapshots || []).slice(0, 24) } : {}),
    ...(prov.integrityHash ? { integrityHash: prov.integrityHash } : {}),
    capturedAt: prov.capturedAt || new Date().toISOString(),
  };
}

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
      return NextResponse.json(
        { error: 'Join the course first to submit assignments.' },
        { status: 403 }
      );
    }

    const parsed = SubmitAssignmentSchema.parse(await req.json());
    const id = `sub_${parsed.assignmentId}_${user.uid.slice(0, 8)}_${Date.now().toString(36)}`;
    const filteredProvenance = filterGranularProvenance(parsed.provenance);

    await courseRef
      .collection('submissions')
      .doc(id)
      .set({
        assignmentId: parsed.assignmentId,
        studentUid: user.uid,
        studentName: user.name || user.email?.split('@')[0] || 'Student',
        format: parsed.format,
        ...(parsed.codeLanguage ? { codeLanguage: parsed.codeLanguage } : {}),
        content: parsed.content.trim(),
        ...(parsed.workspaceId ? { workspaceId: parsed.workspaceId } : {}),
        ...(parsed.fileName ? { fileName: parsed.fileName } : {}),
        ...(filteredProvenance ? { provenance: filteredProvenance } : {}),
        status: 'submitted',
        submittedAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[api/courses/[courseId]/submissions POST]', err);
    return NextResponse.json({ error: 'Failed to submit assignment.' }, { status: 400 });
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
        { error: 'Only the course lecturer can post review feedback.' },
        { status: 403 }
      );
    }

    const parsed = ReviewSubmissionSchema.parse(await req.json());
    await courseRef
      .collection('submissions')
      .doc(parsed.submissionId)
      .set(
        {
          status: 'reviewed',
          lecturerFeedback: parsed.lecturerFeedback.trim(),
          reviewedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/courses/[courseId]/submissions PATCH]', err);
    return NextResponse.json({ error: 'Failed to save feedback.' }, { status: 400 });
  }
}
