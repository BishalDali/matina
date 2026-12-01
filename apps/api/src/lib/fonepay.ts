import crypto from 'crypto';

const FONEPAY_BASE_URL =
  process.env.FONEPAY_BASE_URL ||
  'https://dev-external-gateway-new.fonepay.com/merchantThirdparty';
const FONEPAY_BASE_PATH =
  process.env.FONEPAY_BASE_PATH || '/api/merchant/third-party/v2';
const FONEPAY_USERNAME = process.env.FONEPAY_USERNAME || '';
const FONEPAY_PASSWORD = process.env.FONEPAY_PASSWORD || '';
const FONEPAY_TERMINAL_ID = process.env.FONEPAY_TERMINAL_ID || '';
const FONEPAY_PRIVATE_KEY = process.env.FONEPAY_PRIVATE_KEY || '';

let cachedToken: { token: string; expiresAt: number } | null = null;

function formatPkcs8Pem(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.includes('-----BEGIN')) {
    return trimmed.replace(/\\n/g, '\n');
  }
  const clean = trimmed.replace(/[\r\n\s]/g, '');
  const lines = clean.match(/.{1,64}/g)?.join('\n') || clean;
  return `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----`;
}

export function isFonepayConfigured(): boolean {
  return Boolean(
    FONEPAY_USERNAME &&
      FONEPAY_PASSWORD &&
      FONEPAY_TERMINAL_ID &&
      FONEPAY_PRIVATE_KEY
  );
}

export function signFonepayPayload(payload: string): string {
  if (!FONEPAY_PRIVATE_KEY) {
    throw new Error('FONEPAY_PRIVATE_KEY is not configured');
  }
  const pem = formatPkcs8Pem(FONEPAY_PRIVATE_KEY);
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(payload, 'utf8');
  signer.end();
  return signer.sign(pem, 'base64');
}

export async function getFonepayToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.token;
  }

  if (!isFonepayConfigured()) {
    throw new Error('Fonepay credentials are not configured on the server.');
  }

  const rawBody = JSON.stringify({
    username: FONEPAY_USERNAME,
    password: FONEPAY_PASSWORD,
  });
  const basicAuth =
    'Basic ' +
    Buffer.from(`${FONEPAY_USERNAME}:${FONEPAY_PASSWORD}`, 'utf8').toString('base64');
  const signature = signFonepayPayload(rawBody);

  const res = await fetch(`${FONEPAY_BASE_URL}${FONEPAY_BASE_PATH}/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: basicAuth,
      signature,
    },
    body: rawBody,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Fonepay OAuth login failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as {
    accessToken: string;
    expiresIn?: number;
  };

  const bearer = data.accessToken.startsWith('Bearer ')
    ? data.accessToken
    : `Bearer ${data.accessToken}`;
  const ttlMs = Math.max(60, (data.expiresIn ?? 3600) - 60) * 1000;

  cachedToken = {
    token: bearer,
    expiresAt: Date.now() + ttlMs,
  };
  return bearer;
}

export interface FonepayBank {
  bankName: string;
  bankCode: string;
  bankIcon: string;
  packageName: string;
  intentScheme: string;
}

export async function fetchFonepayBanks(mobileNo?: string): Promise<FonepayBank[]> {
  const token = await getFonepayToken();
  const signature = signFonepayPayload('');

  const headers: Record<string, string> = {
    paymentMode: 'INTENT',
    Authorization: token,
    signature,
  };
  if (mobileNo) {
    headers.mobileNo = mobileNo;
  }

  const res = await fetch(`${FONEPAY_BASE_URL}${FONEPAY_BASE_PATH}/banks/list`, {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Fonepay bank list failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { bankDetails?: FonepayBank[] };
  return data.bankDetails || [];
}

export interface FonepayQrResponse {
  qrString: string;
  qrMessage: string;
  qrDisplayName?: string;
  status: string;
  terminalId: number | string;
  prn: string;
  terminalName?: string;
  websocketId: string;
  location?: string;
  fonepayPanNumber?: string;
}

export async function generateFonepayIntentQr(params: {
  amount: number;
  billId: string;
  referenceLabel: string;
}): Promise<FonepayQrResponse> {
  const token = await getFonepayToken();
  const rawBody = JSON.stringify({
    amount: Number(params.amount.toFixed(2)),
    billId: params.billId,
    terminalId: FONEPAY_TERMINAL_ID,
    paymentMode: 'QR',
    referenceLabel: params.referenceLabel,
    qrType: 'INTENT_QR',
  });
  const signature = signFonepayPayload(rawBody);

  const res = await fetch(
    `${FONEPAY_BASE_URL}${FONEPAY_BASE_PATH}/generate-intent-qr`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
        signature,
      },
      body: rawBody,
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Fonepay QR generation failed (${res.status}): ${text}`);
  }

  return (await res.json()) as FonepayQrResponse;
}

export interface FonepayStatusResponse {
  prn: string;
  merchantCode: string;
  paymentStatus: 'success' | 'pending' | 'failed' | string;
  fonepayTraceId?: number | string;
  requestedAmount?: string;
  totalTransactionAmount?: string;
  paymentMessage?: string;
}

export async function checkFonepayPaymentStatus(
  referenceLabel: string
): Promise<FonepayStatusResponse> {
  const token = await getFonepayToken();
  const rawBody = JSON.stringify({
    terminalId: FONEPAY_TERMINAL_ID,
    referenceLabel,
  });
  const signature = signFonepayPayload(rawBody);

  const res = await fetch(
    `${FONEPAY_BASE_URL}${FONEPAY_BASE_PATH}/thirdPartyDynamicQrGetStatus`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
        signature,
      },
      body: rawBody,
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Fonepay status check failed (${res.status}): ${text}`);
  }

  return (await res.json()) as FonepayStatusResponse;
}
