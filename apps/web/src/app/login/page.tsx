'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PendingVerification, useCustomerAuth } from '@/components/CustomerAuthContext';
import { EmailCodeStep } from '@/components/EmailCodeStep';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/account';
  const { login } = useCustomerAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<PendingVerification | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const verification = await login(identifier, password);
      if (verification) setPending(verification);
      else router.push(nextUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="border border-cream bg-ivory p-8 shadow-sm">
        {pending ? (
          <EmailCodeStep
            pending={pending}
            onVerified={() => router.push(nextUrl)}
            onRestart={() => {
              setPending(null);
              setPassword('');
            }}
          />
        ) : (
        <>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">
          Matina Account
        </p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-charcoal">Sign In</h1>
        <p className="mt-2 text-xs text-charcoal/70">
          Sign in with your mobile number or email to complete your order and track deliveries.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider">
              Mobile Number or Email
            </label>
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="98XXXXXXXX or you@example.com"
              className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider">
                Password
              </label>
              <Link
                href={`/forgot-password?next=${encodeURIComponent(nextUrl)}`}
                className="text-xs text-terracotta hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
            />
          </div>

          {error && (
            <div className="border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-terracotta py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory hover:bg-maroon disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-charcoal/70">
          New to Matina?{' '}
          <Link
            href={`/register?next=${encodeURIComponent(nextUrl)}`}
            className="font-semibold text-terracotta hover:underline"
          >
            Create an account
          </Link>
        </p>
        </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
