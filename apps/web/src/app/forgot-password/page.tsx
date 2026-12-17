'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/api';
import { useCustomerAuth } from '@/components/CustomerAuthContext';

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/account';
}

function ForgotPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = safeNext(searchParams.get('next'));
  const { resetPassword } = useCustomerAuth();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const requestCode = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ message: string; resendInSeconds: number }>('/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setNotice(res.message);
      setWait(res.resendInSeconds);
      setStep('reset');
    } catch (err) {
      if (err instanceof ApiError && typeof err.data.resendInSeconds === 'number') {
        setWait(err.data.resendInSeconds);
        setStep('reset');
      }
      setError(err instanceof Error ? err.message : 'Could not send the code');
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await resetPassword(identifier, code, password);
      router.push(nextUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset the password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="border border-cream bg-ivory p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">Matina Account</p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-charcoal">Reset Password</h1>

        {step === 'request' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void requestCode();
            }}
            className="mt-6 space-y-4"
          >
            <p className="text-xs text-charcoal/70">
              Enter the email or mobile number on your account. We&apos;ll email you a 6-digit code.
            </p>
            <div>
              <label htmlFor="identifier" className="block text-xs font-semibold uppercase tracking-wider">
                Email or Mobile Number
              </label>
              <input
                id="identifier"
                required
                autoFocus
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or 98XXXXXXXX"
                className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
              />
            </div>
            {error && (
              <div role="alert" className="border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-terracotta py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory hover:bg-maroon disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Email Me a Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitReset} className="mt-6 space-y-4">
            {notice && (
              <div role="status" className="border border-cream bg-stone/60 p-3 text-xs text-charcoal">
                {notice} The code is valid for 10 minutes.
              </div>
            )}
            <div>
              <label htmlFor="reset-code" className="block text-xs font-semibold uppercase tracking-wider">
                6-digit code
              </label>
              <input
                id="reset-code"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-3 text-center font-mono text-2xl tracking-[0.6em] text-charcoal"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="block text-xs font-semibold uppercase tracking-wider">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
              />
            </div>
            {error && (
              <div role="alert" className="border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading || code.length !== 6 || password.length < 8}
              className="w-full bg-terracotta py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory hover:bg-maroon disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Set New Password'}
            </button>
            <div className="flex items-center justify-between text-xs text-charcoal/70">
              <button
                type="button"
                onClick={requestCode}
                disabled={wait > 0 || loading}
                className="font-semibold text-terracotta hover:underline disabled:cursor-default disabled:text-charcoal/50 disabled:no-underline"
              >
                {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('request');
                  setCode('');
                  setError('');
                  setNotice('');
                }}
                className="hover:underline"
              >
                Use a different email
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-charcoal/70">
          Remembered it?{' '}
          <Link href={`/login?next=${encodeURIComponent(nextUrl)}`} className="font-semibold text-terracotta hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading...</div>}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
