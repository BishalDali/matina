/**
 * Central access to secrets that must be configured before the API starts.
 * Values are read lazily so that dotenv has loaded before first use, and
 * `assertRequiredSecrets()` is called at startup so a missing or weak secret
 * stops the server instead of silently falling back to a known value.
 */

const MIN_SECRET_LENGTH = 32;

const REQUIRED_SECRETS = ['ADMIN_JWT_SECRET', 'CUSTOMER_JWT_SECRET'] as const;
type RequiredSecret = (typeof REQUIRED_SECRETS)[number];

function readSecret(name: RequiredSecret): string {
  const value = process.env[name];
  if (!value || value.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `${name} must be set to a random value of at least ${MIN_SECRET_LENGTH} characters ` +
        `(generate one with: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")`
    );
  }
  return value;
}

export function assertRequiredSecrets(): void {
  for (const name of REQUIRED_SECRETS) readSecret(name);
  if (process.env.ADMIN_JWT_SECRET === process.env.CUSTOMER_JWT_SECRET) {
    throw new Error('ADMIN_JWT_SECRET and CUSTOMER_JWT_SECRET must be different values');
  }
}

export const getAdminJwtSecret = () => readSecret('ADMIN_JWT_SECRET');
export const getCustomerJwtSecret = () => readSecret('CUSTOMER_JWT_SECRET');

export const JWT_ISSUER = 'matina-api';
export const ADMIN_JWT_AUDIENCE = 'matina-admin';
export const CUSTOMER_JWT_AUDIENCE = 'matina-storefront';

export function getApiPublicUrl(): string {
  return (process.env.API_PUBLIC_URL || 'http://localhost:4000').replace(/\/+$/, '');
}

/**
 * True only for URLs that point at a file this API stored under /uploads/<subdir>/ (audit F-05).
 * Rejects javascript:, data:, other hosts and path tricks.
 */
export function isOwnUploadUrl(value: string, subdir: string): boolean {
  return isApiUrlUnder(value, `/uploads/${subdir}/`);
}

/** True only for plain URLs on the API origin whose path starts with `pathPrefix`. */
export function isApiUrlUnder(value: string, pathPrefix: string): boolean {
  try {
    const url = new URL(value);
    const api = new URL(getApiPublicUrl());
    return (
      url.origin === api.origin &&
      url.pathname.startsWith(pathPrefix) &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

/** Browser origins allowed to call the admin API with the admin cookie. */
export function getAdminOrigins(): string[] {
  return (process.env.ADMIN_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
