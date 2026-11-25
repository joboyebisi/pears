import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    service: 'pears-web',
    status: 'ok',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'pears-learning',
    timestamp: new Date().toISOString(),
  });
}
