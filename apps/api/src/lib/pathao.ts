import { prisma } from './prisma';

export type PathaoEnvironment = 'sandbox' | 'production';

export interface PathaoConfig {
  environment: PathaoEnvironment;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  username: string;
  password: string;
  storeId?: number | null;
}

interface PathaoTokenCache {
  environment: PathaoEnvironment;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export const PATHAO_BASE_URLS: Record<PathaoEnvironment, string> = {
  sandbox: 'https://courier-api-sandbox.pathao.com',
  production: 'https://api-hermes.pathao.com',
};

/**
 * Default credentials come only from the environment (audit F-04); nothing is kept in
 * source. Values saved from the admin Settings page override these.
 *   Production: PATHAO_CLIENT_ID, PATHAO_CLIENT_SECRET, PATHAO_USERNAME, PATHAO_PASSWORD
 *   Sandbox:    PATHAO_SANDBOX_CLIENT_ID, PATHAO_SANDBOX_CLIENT_SECRET, ...
 */
function envDefaults(environment: PathaoEnvironment) {
  const prefix = environment === 'sandbox' ? 'PATHAO_SANDBOX_' : 'PATHAO_';
  return {
    baseUrl: process.env[`${prefix}BASE_URL`] || PATHAO_BASE_URLS[environment],
    clientId: process.env[`${prefix}CLIENT_ID`] || '',
    clientSecret: process.env[`${prefix}CLIENT_SECRET`] || '',
    username: process.env[`${prefix}USERNAME`] || '',
    password: process.env[`${prefix}PASSWORD`] || '',
  };
}

const MASK_PREFIX = '••••';

function maskSecret(value: string): string {
  if (!value) return '';
  return `${MASK_PREFIX}${value.slice(-4)}`;
}

/** True when the admin UI sent back nothing new for a secret field. */
function isUnchangedSecret(value: string | undefined): boolean {
  return value === undefined || value === '' || value.startsWith(MASK_PREFIX);
}

export type MaskedPathaoConfig = Omit<PathaoConfig, 'clientSecret' | 'password'> & {
  clientSecret: string;
  password: string;
  hasClientSecret: boolean;
  hasPassword: boolean;
};

/** Config safe to send to the browser: secrets are masked. */
export function maskPathaoConfig(config: PathaoConfig): MaskedPathaoConfig {
  return {
    ...config,
    clientSecret: maskSecret(config.clientSecret),
    password: maskSecret(config.password),
    hasClientSecret: Boolean(config.clientSecret),
    hasPassword: Boolean(config.password),
  };
}

const CONFIG_KEY = 'pathao_config';
const TOKEN_KEY = 'pathao_token';

// Short in-memory cache for location lists (30 mins)
const locationCache = new Map<string, { expiresAt: number; data: unknown }>();
const LOCATION_TTL_MS = 30 * 60 * 1000;

export async function getPathaoConfig(): Promise<PathaoConfig> {
  const row = await prisma.siteSetting.findUnique({ where: { key: CONFIG_KEY } });
  const saved = (row?.valueJson ?? {}) as Partial<PathaoConfig>;
  const environment: PathaoEnvironment =
    saved.environment === 'production' ? 'production' : 'sandbox';
  const preset = envDefaults(environment);

  return {
    environment,
    baseUrl: (saved.baseUrl || preset.baseUrl).replace(/\/+$/, ''),
    clientId: saved.clientId || preset.clientId,
    clientSecret: saved.clientSecret || preset.clientSecret,
    username: saved.username || preset.username,
    password: saved.password || preset.password,
    storeId: typeof saved.storeId === 'number' && saved.storeId > 0 ? saved.storeId : null,
  };
}

export async function savePathaoConfig(next: Partial<PathaoConfig>): Promise<PathaoConfig> {
  const current = await getPathaoConfig();
  const environment: PathaoEnvironment =
    next.environment === 'production'
      ? 'production'
      : next.environment === 'sandbox'
      ? 'sandbox'
      : current.environment;
  const preset = envDefaults(environment);
  const envChanged = environment !== current.environment;
  const base = envChanged ? { ...preset, storeId: null } : current;

  const merged: PathaoConfig = {
    environment,
    baseUrl: ((envChanged ? '' : next.baseUrl) || base.baseUrl || preset.baseUrl).replace(/\/+$/, ''),
    clientId: next.clientId || base.clientId,
    clientSecret: isUnchangedSecret(next.clientSecret) ? base.clientSecret : next.clientSecret!,
    username: next.username !== undefined && next.username !== '' ? next.username : base.username,
    password: isUnchangedSecret(next.password) ? base.password : next.password!,
    storeId: next.storeId !== undefined ? next.storeId : base.storeId ?? null,
  };

  await prisma.siteSetting.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, valueJson: merged as any },
    update: { valueJson: merged as any },
  });

  if (
    envChanged ||
    merged.username !== current.username ||
    merged.password !== current.password ||
    merged.clientId !== current.clientId ||
    merged.clientSecret !== current.clientSecret
  ) {
    await prisma.siteSetting.deleteMany({ where: { key: TOKEN_KEY } });
    locationCache.clear();
  }

  return merged;
}

async function issueTokenRequest(
  config: PathaoConfig,
  body: Record<string, string>
): Promise<PathaoTokenCache> {
  const res = await fetch(`${config.baseUrl}/aladdin/api/v1/issue-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    message?: string;
  };

  if (!res.ok || !payload.access_token) {
    throw Object.assign(
      new Error(payload.message || `Pathao authentication failed (${res.status})`),
      { status: 502 }
    );
  }

  const expiresInSec = Number(payload.expires_in) || 432000;
  const nextToken: PathaoTokenCache = {
    environment: config.environment,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token || '',
    expiresAt: Date.now() + expiresInSec * 1000,
  };

  await prisma.siteSetting.upsert({
    where: { key: TOKEN_KEY },
    create: { key: TOKEN_KEY, valueJson: nextToken as any },
    update: { valueJson: nextToken as any },
  });

  return nextToken;
}

/**
 * Returns a valid Pathao Bearer token from DB cache, refreshing or re-issuing as needed.
 */
export async function getPathaoAccessToken(forceRefresh = false): Promise<{
  token: string;
  config: PathaoConfig;
}> {
  const config = await getPathaoConfig();

  if (!forceRefresh) {
    const tokenRow = await prisma.siteSetting.findUnique({ where: { key: TOKEN_KEY } });
    const cached = tokenRow?.valueJson as Partial<PathaoTokenCache> | undefined;

    if (
      cached?.accessToken &&
      cached.environment === config.environment &&
      typeof cached.expiresAt === 'number' &&
      cached.expiresAt - 60_000 > Date.now()
    ) {
      return { token: cached.accessToken, config };
    }

    if (cached?.refreshToken && cached.environment === config.environment) {
      try {
        const refreshed = await issueTokenRequest(config, {
          client_id: config.clientId,
          client_secret: config.clientSecret,
          grant_type: 'refresh_token',
          refresh_token: cached.refreshToken,
        });
        return { token: refreshed.accessToken, config };
      } catch {
        // Fall through to password grant
      }
    }
  }

  if (!config.username || !config.password) {
    throw Object.assign(
      new Error('Pathao Merchant username and password are not configured in Admin Settings.'),
      { status: 400 }
    );
  }

  const issued = await issueTokenRequest(config, {
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: 'password',
    username: config.username,
    password: config.password,
  });

  return { token: issued.accessToken, config };
}

async function pathaoFetch<T>(
  endpoint: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const { token, config } = await getPathaoAccessToken(false);
  const res = await fetch(`${config.baseUrl}${endpoint}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });

  if (res.status === 401 && retryOn401) {
    await getPathaoAccessToken(true);
    return pathaoFetch<T>(endpoint, init, false);
  }

  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const detail =
      json?.errors && typeof json.errors === 'object'
        ? Object.values(json.errors).flat().join('; ')
        : '';
    throw Object.assign(
      new Error(detail || json?.message || `Pathao API error (${res.status})`),
      { status: res.status >= 400 && res.status < 500 ? 400 : 502 }
    );
  }

  return json as T;
}

export interface PathaoCity {
  city_id: number;
  city_name: string;
}

export interface PathaoZone {
  zone_id: number;
  zone_name: string;
}

export interface PathaoArea {
  area_id: number;
  area_name: string;
  home_delivery_available: boolean;
  pickup_available: boolean;
}

export interface PathaoStore {
  store_id: number;
  store_name: string;
  store_address: string;
  is_active: number;
  city_id: number;
  zone_id: number;
  is_default_store: boolean | number;
}

export async function fetchPathaoCities(): Promise<PathaoCity[]> {
  const key = 'cities';
  const hit = locationCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as PathaoCity[];

  const res = await pathaoFetch<{ data?: { data?: PathaoCity[] } }>('/aladdin/api/v1/city-list');
  const list = res.data?.data ?? [];
  locationCache.set(key, { expiresAt: Date.now() + LOCATION_TTL_MS, data: list });
  return list;
}

export async function fetchPathaoZones(cityId: number): Promise<PathaoZone[]> {
  const key = `zones:${cityId}`;
  const hit = locationCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as PathaoZone[];

  const res = await pathaoFetch<{ data?: { data?: PathaoZone[] } }>(
    `/aladdin/api/v1/cities/${cityId}/zone-list`
  );
  const list = res.data?.data ?? [];
  locationCache.set(key, { expiresAt: Date.now() + LOCATION_TTL_MS, data: list });
  return list;
}

export async function fetchPathaoAreas(zoneId: number): Promise<PathaoArea[]> {
  const key = `areas:${zoneId}`;
  const hit = locationCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as PathaoArea[];

  const res = await pathaoFetch<{ data?: { data?: PathaoArea[] } }>(
    `/aladdin/api/v1/zones/${zoneId}/area-list`
  );
  const list = res.data?.data ?? [];
  locationCache.set(key, { expiresAt: Date.now() + LOCATION_TTL_MS, data: list });
  return list;
}

export async function fetchPathaoStores(): Promise<PathaoStore[]> {
  const res = await pathaoFetch<{ data?: { data?: PathaoStore[] } }>('/aladdin/api/v1/stores');
  return res.data?.data ?? [];
}

export async function createPathaoStore(params: {
  name: string;
  contactName: string;
  contactNumber: string;
  secondaryContact?: string;
  otpNumber?: string;
  address: string;
  cityId: number;
  zoneId: number;
  areaId: number;
}): Promise<{ message: string; storeName: string; stores: PathaoStore[] }> {
  const res = await pathaoFetch<{
    message?: string;
    data?: { store_name?: string };
  }>('/aladdin/api/v1/stores', {
    method: 'POST',
    body: JSON.stringify({
      name: params.name.trim(),
      contact_name: params.contactName.trim(),
      contact_number: params.contactNumber.trim(),
      ...(params.secondaryContact?.trim()
        ? { secondary_contact: params.secondaryContact.trim() }
        : {}),
      ...(params.otpNumber?.trim() ? { otp_number: params.otpNumber.trim() } : {}),
      address: params.address.trim(),
      city_id: params.cityId,
      zone_id: params.zoneId,
      area_id: params.areaId,
    }),
  });

  const stores = await fetchPathaoStores();
  const created = stores.find(
    (s) => s.store_name?.toLowerCase() === params.name.trim().toLowerCase()
  );
  if (created) {
    await savePathaoConfig({ storeId: Number(created.store_id) });
  }

  return {
    message: res.message || 'Store created successfully.',
    storeName: res.data?.store_name || params.name.trim(),
    stores,
  };
}

export async function createPathaoOrder(params: {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  cityId: number;
  zoneId: number;
  areaId?: number | null;
  specialInstruction?: string | null;
  itemQuantity: number;
  itemWeight?: string | null;
  itemDescription: string;
  amountToCollect: number;
}): Promise<{
  consignmentId: string;
  merchantOrderId: string;
  orderStatus: string;
  deliveryFee: number;
}> {
  const config = await getPathaoConfig();
  let storeId = config.storeId;

  if (!storeId) {
    const stores = await fetchPathaoStores();
    const active = stores.find((s) => Number(s.is_active) === 1) ?? stores[0];
    if (!active) {
      throw Object.assign(
        new Error('No Pathao Store found for this merchant account. Please create/configure a store in Pathao Settings.'),
        { status: 400 }
      );
    }
    storeId = Number(active.store_id);
    await savePathaoConfig({ storeId });
  }

  const cleanAddress = params.address.trim().slice(0, 220);
  const recipientAddress =
    cleanAddress.length >= 3 ? cleanAddress : `${cleanAddress}, Nepal`;

  const body: Record<string, unknown> = {
    store_id: storeId,
    merchant_order_id: params.orderNumber,
    recipient_name: params.customerName.trim().slice(0, 100),
    recipient_phone: params.phone.trim(),
    recipient_address: recipientAddress,
    recipient_city: params.cityId,
    recipient_zone: params.zoneId,
    delivery_type: 48,
    item_type: 2,
    item_quantity: Math.max(1, params.itemQuantity),
    item_weight: params.itemWeight?.trim() || '0.5',
    item_description: params.itemDescription.slice(0, 250),
    amount_to_collect: Math.max(0, Math.round(params.amountToCollect)),
  };

  if (params.areaId) {
    body.recipient_area = params.areaId;
  }
  if (params.specialInstruction?.trim()) {
    body.special_instruction = params.specialInstruction.trim().slice(0, 250);
  }

  const res = await pathaoFetch<{
    data?: {
      consignment_id?: string;
      merchant_order_id?: string;
      order_status?: string;
      delivery_fee?: number;
    };
  }>('/aladdin/api/v1/orders', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  if (!res.data?.consignment_id) {
    throw Object.assign(new Error('Pathao did not return a consignment_id'), { status: 502 });
  }

  return {
    consignmentId: res.data.consignment_id,
    merchantOrderId: res.data.merchant_order_id || params.orderNumber,
    orderStatus: res.data.order_status || 'Pending',
    deliveryFee: Number(res.data.delivery_fee) || 0,
  };
}
