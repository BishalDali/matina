'use client';

import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { PendingVerification, useCustomerAuth } from './CustomerAuthContext';

/**
 * Second step of registration (and of signing in to an unverified account): enter the
 * 6-digit code we emailed. Submits on its own once six digits are typed or pasted.
 */
export function EmailCodeStep({
  pending,
  onVerified,
  onRestart,
}: {
  pending: PendingVerification;
  onVerified: () => void;
  /** Called when the verification session expired and the customer must sign in again. */
  onRestart: () => void;
}) {
  const { verifyEmail } = useCustomerAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState(
    pending.emailSent ? '' : 'We could not send the email just now. Please tap "Send a new code".'
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(pending.resendInSeconds);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitted = useRef('');

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const submit = async (value: string) => {
    if (value.length !== 6 || busy) return;
    submitted.current = value;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await verifyEmail(pending.pendingToken, value);
      onVerified();
    } catch (err) {
      if (err instanceof ApiError && err.data.restart) {
        onRestart();
        return;
      }
      setError(err instanceof Error ? err.message : 'Verification failed');
      setCode('');
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6 && digits !== submitted.current) void submit(digits);
  };

  const resend = async () => {
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ resendInSeconds: number; email: string }>('/auth/verify-email/resend', {
        method: 'POST',
        body: JSON.stringify({ pendingToken: pending.pendingToken }),
      });
      setNotice(`A new code is on its way to ${res.email}.`);
      setWait(res.resendInSeconds);
      submitted.current = '';
      setCode('');
      inputRef.current?.focus();
    } catch (err) {
      if (err instanceof ApiError && err.data.restart) {
        onRestart();
        return;
      }
      if (err instanceof ApiError && typeof err.data.resendInSeconds === 'number') {
        setWait(err.data.resendInSeconds);
      }
      setError(err instanceof Error ? err.message : 'Could not send a new code');
    }
  };

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta">One last step</p>
      <h1 className="mt-1 font-serif text-3xl font-medium text-charcoal">Check your email</h1>
      <p className="mt-2 text-sm text-charcoal/75">
        We sent a 6-digit code to <span className="font-semibold text-charcoal">{pending.email}</span>. Enter it
        below to verify your email address.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
        className="mt-6 space-y-4"
      >
        <div>
          <label htmlFor="email-code" className="block text-xs font-semibold uppercase tracking-wider">
            Verification code
          </label>
          <input
            id="email-code"
            ref={inputRef}
            value={code}
            onChange={(e) => onChange(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="••••••"
            aria-describedby="email-code-help"
            className="mt-1.5 w-full border border-cream bg-ivory px-3.5 py-3 text-center font-mono text-2xl tracking-[0.6em] text-charcoal"
          />
          <p id="email-code-help" className="mt-1.5 text-xs text-charcoal/60">
            The code is valid for 10 minutes. Can&apos;t find it? Check your spam or promotions folder.
          </p>
        </div>

        {error && (
          <div role="alert" className="border border-red-700/30 bg-red-50 p-3 text-xs text-red-900">
            {error}
          </div>
        )}
        {notice && !error && (
          <div role="status" className="border border-cream bg-stone/60 p-3 text-xs text-charcoal">
            {notice}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="w-full bg-terracotta py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory hover:bg-maroon disabled:opacity-50"
        >
          {busy ? 'Verifying...' : 'Verify Email'}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between text-xs text-charcoal/70">
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0}
          className="font-semibold text-terracotta hover:underline disabled:cursor-default disabled:text-charcoal/50 disabled:no-underline"
        >
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
        <button type="button" onClick={onRestart} className="hover:underline">
          Back
        </button>
      </div>
    </div>
  );
}
