'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AuthModal } from '@/components/AuthModal';
import { useAuth } from '@/lib/firebase/auth-context';

export default function AuthPage() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user) router.replace('/');
  }, [user, router]);

  return (
    <div className="min-h-screen pears-bg">
      <AuthModal open={true} onClose={() => router.push('/')} />
    </div>
  );
}
