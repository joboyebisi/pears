'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User } from 'firebase/auth';
import type { UserRole } from '@pears/shared';
import {
  subscribeAuth,
  signInWithGoogle,
  signOutUser,
  loadRemoteAiConfig,
  isFirebaseReady,
} from '@/lib/firebase/client';

interface AuthContextValue {
  user: User | null;
  role: UserRole;
  loading: boolean;
  firebaseReady: boolean;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  setUserRole: (nextRole: UserRole) => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string> | null>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  role: 'student',
  loading: true,
  firebaseReady: false,
  signInGoogle: async () => {},
  signOut: async () => {},
  setUserRole: async () => {},
  getAuthHeaders: async () => null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [loading, setLoading] = useState(true);
  const firebaseReady = isFirebaseReady();

  const fetchUserRole = useCallback(async (u: User) => {
    try {
      const token = await u.getIdToken();
      const res = await fetch('/api/user/role', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { role?: UserRole };
        setRole(data.role === 'lecturer' ? 'lecturer' : 'student');
      }
    } catch {
      setRole('student');
    }
  }, []);

  useEffect(() => {
    void loadRemoteAiConfig();
    const unsub = subscribeAuth((u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        void fetchUserRole(u);
      } else {
        setRole('student');
      }
    });
    return unsub;
  }, [fetchUserRole]);

  const signInGoogle = async () => {
    await signInWithGoogle();
  };

  const signOut = async () => {
    await signOutUser();
    setRole('student');
  };

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    if (!user) return null;
    try {
      const token = await user.getIdToken();
      return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
    } catch {
      return null;
    }
  }, [user]);

  const setUserRole = useCallback(
    async (nextRole: UserRole) => {
      setRole(nextRole);
      const headers = await getAuthHeaders();
      if (!headers) return;
      await fetch('/api/user/role', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ role: nextRole }),
      }).catch(() => {});
    },
    [getAuthHeaders]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        loading,
        firebaseReady,
        signInGoogle,
        signOut,
        setUserRole,
        getAuthHeaders,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
