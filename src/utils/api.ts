import type { SalonAccountUser, SalonStoreState } from '../types';

export interface AuthResponse {
  ok: boolean;
  sessionToken: string;
  user: SalonAccountUser;
  salonData: Partial<SalonStoreState> | null;
}

interface ApiErrorPayload {
  message?: string;
  error?: string;
}

async function requestJson<T>(url: string, options: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!res.ok) {
    throw new Error(data.message || 'تعذر الاتصال بالخادم، تحقق من الإنترنت');
  }
  return data;
}

export async function registerSalonAccount(
  email: string,
  password: string,
  salonData: SalonStoreState
): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/salon/register', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      salonName: salonData.settings.salonName,
      salonData: {
        appointments: salonData.appointments,
        customers: salonData.customers,
        settings: salonData.settings,
        updatedAt: salonData.updatedAt,
      },
    }),
  });
}

export async function loginSalonAccount(email: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/salon/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutSalonAccount(sessionToken: string): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/salon/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken}` },
  });
}

export async function syncSalonData(
  sessionToken: string,
  salonData: SalonStoreState
): Promise<{ ok: boolean; syncedAt: string; user: SalonAccountUser }> {
  return requestJson('/api/salon/sync', {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken}` },
    body: JSON.stringify({
      salonData: {
        appointments: salonData.appointments,
        customers: salonData.customers,
        settings: salonData.settings,
        updatedAt: salonData.updatedAt,
      },
    }),
  });
}

export async function verifyEmailPassword(
  email: string,
  password: string
): Promise<{ ok: boolean; user: SalonAccountUser }> {
  return requestJson('/api/salon/verify-email-password', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}
