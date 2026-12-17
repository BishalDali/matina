'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PendingVerification, useCustomerAuth } from '@/components/CustomerAuthContext';
import { EmailCodeStep } from '@/components/EmailCodeStep';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/account';
  const { register } = useCustomerAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<PendingVerification | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const verification = await register({ fullName, phone, email, password });
      if (verification) setPending(verification);
      else router.push(nextUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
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
            onRestart={() => router.push(`/login?next=${encodeURIComponent(nextUrl)}`)}
          />
        ) : (
        <>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">
          Join Matina
        </p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-charcoal">Create Account</h1>
        <p className="mt-2 text-xs text-charcoal/70">
          Create your account to place orders with Cash on Delivery or Checkout by Fonepay. We&apos;ll
          email you a code to confirm your address.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider">Full Name *</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Sita Maharjan"
              className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider">Mobile Number *</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider">Email *</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider">Password *</label>
            <input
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
            <div className="border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-terracotta py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory hover:bg-maroon disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-charcoal/70">
          Already have an account?{' '}
          <Link
            href={`/login?next=${encodeURIComponent(nextUrl)}`}
            className="font-semibold text-terracotta hover:underline"
          >
            Sign in
          </Link>
        </p>
        </>
        )}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
