import crypto from 'crypto';
import { prisma } from './prisma';
import { getCustomerJwtSecret } from './env';
import { codeEmail, CodePurpose } from './email-templates';
import { sendMail } from './mailer';
import { getEmailBrand } from './emails';

/**
 * Email one-time codes for verification and password reset.
 * - 6 digits from a CSPRNG; only an HMAC of the code is stored, never the code itself.
 * - Valid for OTP_TTL_MINUTES, single use, at most OTP_MAX_ATTEMPTS wrong guesses.
 * - Sending a new code retires older unused codes for the same purpose.
 * - Resends are limited per account: one per OTP_RESEND_COOLDOWN_S, OTP_MAX_SENDS_PER_HOUR per hour.
 * Codes are never logged or returned by the API.
 */

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_S = 60;
export const OTP_MAX_SENDS_PER_HOUR = 5;

export type { CodePurpose };

function hashCode(customerId: string, purpose: CodePurpose, code: string): string {
  return crypto
    .createHmac('sha256', getCustomerJwtSecret())
    .update(`${customerId}:${purpose}:${code}`)
    .digest('hex');
}

export class OtpRateLimitError extends Error {
  status = 429;
  constructor(public retryAfterSeconds: number) {
    super(
      retryAfterSeconds > 120
        ? 'Too many codes requested. Please try again later.'
        : `Please wait ${retryAfterSeconds} seconds before requesting another code.`
    );
  }
}

/** Seconds until another code may be sent, or 0 if one may be sent now. */
export async function otpCooldownSeconds(customerId: string, purpose: CodePurpose): Promise<number> {
  const now = Date.now();
  const recent = await prisma.emailOtp.findMany({
    where: { customerId, purpose, createdAt: { gte: new Date(now - 60 * 60 * 1000) } },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  if (recent.length >= OTP_MAX_SENDS_PER_HOUR) {
    const oldest = recent[recent.length - 1]!.createdAt.getTime();
    return Math.max(1, Math.ceil((oldest + 60 * 60 * 1000 - now) / 1000));
  }
  const last = recent[0]?.createdAt.getTime();
  if (last && now - last < OTP_RESEND_COOLDOWN_S * 1000) {
    return Math.ceil((last + OTP_RESEND_COOLDOWN_S * 1000 - now) / 1000);
  }
  return 0;
}

/** Creates a code, emails it from noreply@, and retires older unused codes. */
export async function issueOtp(
  customer: { id: string; email: string; fullName: string },
  purpose: CodePurpose
): Promise<void> {
  const wait = await otpCooldownSeconds(customer.id, purpose);
  if (wait > 0) throw new OtpRateLimitError(wait);

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const now = new Date();
  await prisma.$transaction([
    prisma.emailOtp.updateMany({
      where: { customerId: customer.id, purpose, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.emailOtp.create({
      data: {
        customerId: customer.id,
        email: customer.email.toLowerCase(),
        purpose,
        codeHash: hashCode(customer.id, purpose, code),
        expiresAt: new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  const brand = await getEmailBrand();
  const mail = codeEmail({
    purpose,
    code,
    expiryMinutes: OTP_TTL_MINUTES,
    fullName: customer.fullName,
    brand,
  });
  await sendMail('noreply', { to: customer.email, ...mail });
}

export type OtpCheck = 'ok' | 'invalid' | 'expired' | 'too_many_attempts';

/**
 * Checks a code against the newest unused code for this customer and purpose.
 * A correct code is consumed atomically, so it works once even under concurrent requests.
 */
export async function consumeOtp(customerId: string, purpose: CodePurpose, code: string): Promise<OtpCheck> {
  const otp = await prisma.emailOtp.findFirst({
    where: { customerId, purpose, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp) return 'invalid';
  if (otp.expiresAt.getTime() < Date.now()) return 'expired';
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return 'too_many_attempts';

  const expected = Buffer.from(otp.codeHash, 'hex');
  const given = Buffer.from(hashCode(customerId, purpose, String(code).trim()), 'hex');
  const match = expected.length === given.length && crypto.timingSafeEqual(expected, given);

  if (!match) {
    const updated = await prisma.emailOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    return updated.attempts >= OTP_MAX_ATTEMPTS ? 'too_many_attempts' : 'invalid';
  }

  const res = await prisma.emailOtp.updateMany({
    where: { id: otp.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return res.count === 1 ? 'ok' : 'invalid';
}

export const OTP_ERROR_MESSAGES: Record<Exclude<OtpCheck, 'ok'>, string> = {
  invalid: 'That code is not correct. Please check the email and try again.',
  expired: 'That code has expired. Please request a new one.',
  too_many_attempts: 'Too many incorrect attempts. Please request a new code.',
};

/** Masks an email for display, e.g. si***@gmail.com. */
export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  const visible = user.slice(0, Math.min(2, Math.max(1, user.length - 1)));
  return `${visible}${'*'.repeat(Math.max(3, user.length - visible.length))}@${domain}`;
}
