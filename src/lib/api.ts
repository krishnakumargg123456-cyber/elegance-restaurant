// In-memory token store (never stored in localStorage/sessionStorage per security guidelines)
let authTokenMemory: string | null = null;
let guestSessionMemory: string | null = null;
let kitchenDeviceTokenMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenMemory = token;
}

export function clearAuthToken(): void {
  authTokenMemory = null;
}

export function getAuthToken(): string | null {
  return authTokenMemory;
}

export function setGuestSessionId(sessionId: string | null): void {
  guestSessionMemory = sessionId;
}

export function getGuestSessionId(): string | null {
  return guestSessionMemory;
}

export function setKitchenDeviceToken(token: string | null): void {
  kitchenDeviceTokenMemory = token;
}

export function getKitchenDeviceToken(): string | null {
  return kitchenDeviceTokenMemory;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;
  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  if (authTokenMemory) {
    headers.Authorization = `Bearer ${authTokenMemory}`;
  }
  if (guestSessionMemory) {
    headers['x-sanju-guest-session'] = guestSessionMemory;
  }
  if (kitchenDeviceTokenMemory) {
    headers['x-kitchen-device-token'] = kitchenDeviceTokenMemory;
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { error: text || 'Unexpected response' };
  }

  if (!res.ok) {
    throw new ApiError(
      String(parsed.error || `Request failed (${res.status})`),
      res.status,
      parsed.code ? String(parsed.code) : undefined,
      parsed
    );
  }

  return parsed as T;
}
