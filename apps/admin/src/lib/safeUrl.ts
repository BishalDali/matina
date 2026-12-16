import { API_URL } from './api';

const apiOrigin = (() => {
  try {
    return new URL(API_URL).origin;
  } catch {
    return null;
  }
})();

/**
 * Returns the URL only if it points at a file served by our own API (https in production),
 * otherwise null. Use for any customer-supplied link before putting it in href/src, so
 * `javascript:` URLs and attacker-hosted pages are never rendered (audit F-05).
 */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value || !apiOrigin) return null;
  try {
    const url = new URL(value);
    const api = new URL(apiOrigin);
    const protocolOk = url.protocol === 'https:' || (api.protocol === 'http:' && url.protocol === 'http:');
    if (!protocolOk || url.origin !== apiOrigin) return null;
    return url.toString();
  } catch {
    return null;
  }
}
