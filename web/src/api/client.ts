const KIOSK_KEY = 'nutrition_kiosk_token';
const HOUSEHOLD_SEEN_KEY = 'nutrition_household_seen';

export type SeenHouseholdHint = {
  householdName: string | null;
  seenAt: string;
};

export function rememberEstablishedHousehold(householdName: string | null): void {
  try {
    const payload: SeenHouseholdHint = { householdName, seenAt: new Date().toISOString() };
    localStorage.setItem(HOUSEHOLD_SEEN_KEY, JSON.stringify(payload));
  } catch {
    // Storage unavailable (private mode, quota, etc.)
  }
}

export function readPreviouslySeenHousehold(): SeenHouseholdHint | null {
  try {
    const raw = localStorage.getItem(HOUSEHOLD_SEEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SeenHouseholdHint>;
    if (typeof parsed.seenAt !== 'string') return null;
    return { householdName: typeof parsed.householdName === 'string' ? parsed.householdName : null, seenAt: parsed.seenAt };
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export function captureKioskToken(): void {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('kiosk');
  if (!token) return;
  sessionStorage.setItem(KIOSK_KEY, token);
  url.searchParams.delete('kiosk');
  window.history.replaceState({}, '', `${url.pathname}${url.search}`);
}

export function clearKioskToken(): void {
  sessionStorage.removeItem(KIOSK_KEY);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const token = sessionStorage.getItem(KIOSK_KEY);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, { ...init, headers, credentials: 'same-origin' });
  const body = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) {
    const fallback = response.status >= 500
      ? `Server error (HTTP ${response.status})`
      : `Request failed (HTTP ${response.status})`;
    throw new ApiError(body.error ?? fallback, response.status);
  }
  return body as T;
}
