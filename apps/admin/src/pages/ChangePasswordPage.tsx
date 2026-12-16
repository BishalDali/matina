import { FormEvent, useState } from 'react';
import { adminFetch } from '../lib/api';

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await adminFetch('/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password changed. You have been signed out on all other devices.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">Change Password</h1>
      <p className="mt-1 text-sm text-gray-500">
        Use at least 10 characters. Changing your password signs out your other sessions.
      </p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-3 border bg-white p-5">
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Current password"
          className="w-full border px-3 py-2 text-sm"
        />
        <input
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password"
          className="w-full border px-3 py-2 text-sm"
        />
        <input
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm new password"
          className="w-full border px-3 py-2 text-sm"
        />
        {error && <p className="text-xs text-red-700">{error}</p>}
        {message && <p className="text-xs text-emerald-700">{message}</p>}
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-charcoal py-2.5 text-xs font-semibold uppercase tracking-wider text-ivory disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Change Password'}
        </button>
      </form>
    </div>
  );
}
