'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';

export interface CustomerUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
}

interface CustomerAuthContextValue {
  customer: CustomerUser | null;
  loading: boolean;
  refreshCustomer: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (data: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue>({
  customer: null,
  loading: true,
  refreshCustomer: async () => {},
  login: async () => {},
  register: async () => {},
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

  const login = async (identifier: string, password: string) => {
    const res = await apiFetch<{ customer: CustomerUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setCustomer(res.customer);
  };

  const register = async (data: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
  }) => {
    const res = await apiFetch<{ customer: CustomerUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setCustomer(res.customer);
  };

  const logout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setCustomer(null);
  };

  return (
    <CustomerAuthContext.Provider
      value={{ customer, loading, refreshCustomer, login, register, logout }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth() {
  return useContext(CustomerAuthContext);
}
