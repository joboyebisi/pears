import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { USER_ROLES, type UserRole } from '@pears/shared';
import { getAdminDb, verifyRequestUser } from '@/lib/firebase/admin';

const RoleUpdateSchema = z.object({
  role: z.enum(USER_ROLES),
});

export async function GET(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const db = getAdminDb();
    const snap = await db.collection('users').doc(user.uid).get();
    const rawRole = snap.data()?.role;
    const role: UserRole = rawRole === 'lecturer' ? 'lecturer' : 'student';
    return NextResponse.json({ role, uid: user.uid });
  } catch (err) {
    console.error('[api/user/role GET]', err);
    return NextResponse.json({ role: 'student' as UserRole });
  }
}

export async function PUT(req: Request) {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { role } = RoleUpdateSchema.parse(await req.json());
    const db = getAdminDb();
    const ref = db.collection('users').doc(user.uid);
    const snap = await ref.get();

    await ref.set(
      {
        uid: user.uid,
        role,
        displayName: user.name || snap.data()?.displayName || '',
        email: user.email || snap.data()?.email || '',
        ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true, role });
  } catch (err) {
    console.error('[api/user/role PUT]', err);
    return NextResponse.json({ error: 'Failed to update role.' }, { status: 400 });
  }
}
