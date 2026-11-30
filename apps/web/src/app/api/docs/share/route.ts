import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { SubmissionProvenanceSchema, type SubmissionProvenance } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const ShareDocSchema = z.object({
  title: z.string().min(1).max(180),
  authorLabel: z.string().max(80).default('Student'),
  courseLabel: z.string().max(80).default(''),
  htmlContent: z.string().min(1).max(120000),
  plainText: z.string().min(1).max(80000),
  provenance: SubmissionProvenanceSchema.optional(),
});

/**
 * Strict server-side HTML sanitizer for Tiptap StarterKit rich text
 * before rendering on the read-only lecturer verification page.
 */
function sanitizeRichHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|input|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

function filterProvenance(prov?: SubmissionProvenance): SubmissionProvenance | undefined {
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

export async function POST(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) {
    return NextResponse.json(
      { error: 'Please sign in to create a verifiable share link for your lecturer.' },
      { status: 401 }
    );
  }

  try {
    const parsed = ShareDocSchema.parse(await req.json());
    const db = getAdminDb();
    const shareId = crypto.randomBytes(9).toString('base64url');
    const safeHtml = sanitizeRichHtml(parsed.htmlContent);
    const filteredProv = filterProvenance(parsed.provenance);

    await db
      .collection('sharedDocs')
      .doc(shareId)
      .set({
        ownerUid: user.uid,
        title: parsed.title.trim(),
        authorLabel: (parsed.authorLabel || user.name || 'Student').trim().slice(0, 80),
        courseLabel: parsed.courseLabel.trim().slice(0, 80),
        htmlContent: safeHtml,
        plainText: parsed.plainText.trim(),
        ...(filteredProv ? { provenance: filteredProv } : {}),
        createdAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({
      ok: true,
      shareId,
      verifyPath: `/verify/${shareId}`,
    });
  } catch (err) {
    console.error('[api/docs/share POST]', err);
    return NextResponse.json({ error: 'Failed to publish verifiable share link.' }, { status: 400 });
  }
}
