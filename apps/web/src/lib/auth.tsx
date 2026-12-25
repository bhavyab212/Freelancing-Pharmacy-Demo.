import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Permission, Role } from '@sharma/shared';
import { api, setCsrfToken } from './api';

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
  user: AuthUser | null;
  store: StoreInfo | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (perm: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const res = await api<{ user: AuthUser; store: StoreInfo; csrfToken: string }>('/auth/me');
      setUser(res.user);
      setStore(res.store);
      setCsrfToken(res.csrfToken);
    } catch {
      setUser(null);
      setStore(null);
      setCsrfToken('');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api<{ user: AuthUser; store: StoreInfo; csrfToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(res.user);
    setStore(res.store);
    setCsrfToken(res.csrfToken);
  };

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setStore(null);
    setCsrfToken('');
  };

  const can = (perm: Permission) => Boolean(user?.permissions?.includes(perm));

  return (
    <AuthContext.Provider value={{ user, store, loading, login, logout, refresh, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
