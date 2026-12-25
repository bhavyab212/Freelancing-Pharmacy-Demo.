import React, { createContext, useContext, useState } from 'react';
import type { Permission, Role } from '@sharma/shared';
import { getDemoAuthPayload } from './demoEngine';

export interface AuthUser {
  id: string;
  storeId: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string;
  permissions: Permission[];
}

export interface StoreInfo {
  id: string;
  name: string;
  subtitle: string;
  owner_name: string;
  phone: string;
  email: string;
  address: string;
  pin_code: string;
  logo_url: string;
  store_photo_url: string;
  currency: string;
  timezone: string;
  date_format: string;
  default_tax_mode: 'exclusive' | 'inclusive';
  round_to_rupee: number;
  drug_licence_no?: string;
  gstin?: string;
}

interface AuthContextValue {
  user: AuthUser;
  store: StoreInfo;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (perm: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initial = getDemoAuthPayload();
  const [user, setUser] = useState<AuthUser>(initial.user as AuthUser);
  const [store, setStore] = useState<StoreInfo>(initial.store as StoreInfo);

  const refresh = async () => {
    const next = getDemoAuthPayload();
    setUser(next.user as AuthUser);
    setStore(next.store as StoreInfo);
  };

  const login = async (_email: string, _password: string) => {
    await refresh();
  };

  const logout = async () => {
    // Auth is disabled in open demo mode; keep owner active
    await refresh();
  };

  const can = (_perm: Permission) => true;

  return (
    <AuthContext.Provider value={{ user, store, loading: false, login, logout, refresh, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
