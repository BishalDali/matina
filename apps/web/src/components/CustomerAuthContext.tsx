'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';

export interface CustomerUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
}

/** Returned when the account must confirm its email before it can sign in. */
export interface PendingVerification {
  verificationRequired: true;
  pendingToken: string;
  /** Masked address the code was sent to, e.g. si***@gmail.com */
  email: string;
  emailSent: boolean;
  resendInSeconds: number;
}

type SignedIn = { customer: CustomerUser };
type AuthResult = SignedIn | PendingVerification;

interface CustomerAuthContextValue {
  customer: CustomerUser | null;
  loading: boolean;
  refreshCustomer: () => Promise<void>;
  /** Resolves to a PendingVerification when an email code is needed, otherwise null. */
  login: (identifier: string, password: string) => Promise<PendingVerification | null>;
  register: (data: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<PendingVerification | null>;
  verifyEmail: (pendingToken: string, code: string) => Promise<void>;
  resetPassword: (identifier: string, code: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue>({
  customer: null,
  loading: true,
  refreshCustomer: async () => {},
  login: async () => null,
  register: async () => null,
  verifyEmail: async () => {},
  resetPassword: async () => {},
  logout: async () => {},
});

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCustomer = useCallback(async () => {
    try {
      const res = await apiFetch<{ customer: CustomerUser }>('/auth/me');
      setCustomer(res.customer);
    } catch {
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomer();
  }, [refreshCustomer]);

  const handleAuthResult = (res: AuthResult): PendingVerification | null => {
    if ('verificationRequired' in res && res.verificationRequired) return res;
    setCustomer((res as SignedIn).customer);
    return null;
  };

  const login = async (identifier: string, password: string) => {
    const res = await apiFetch<AuthResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    return handleAuthResult(res);
  };

  const register = async (data: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
  }) => {
    const res = await apiFetch<AuthResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return handleAuthResult(res);
  };

  const verifyEmail = async (pendingToken: string, code: string) => {
    const res = await apiFetch<SignedIn>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ pendingToken, code }),
    });
    setCustomer(res.customer);
  };

  const resetPassword = async (identifier: string, code: string, password: string) => {
    const res = await apiFetch<SignedIn>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ identifier, code, password }),
    });
    setCustomer(res.customer);
  };

  const logout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setCustomer(null);
  };

  return (
    <CustomerAuthContext.Provider
      value={{ customer, loading, refreshCustomer, login, register, verifyEmail, resetPassword, logout }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth() {
  return useContext(CustomerAuthContext);
}
