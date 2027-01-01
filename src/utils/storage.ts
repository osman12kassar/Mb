import type { AlertToneId, Appointment, SalonStoreState, SavedCustomer } from '../types';
import {
  ALERT_TONES,
  createDefaultState,
  DEFAULT_ALERT_TONE,
  DEFAULT_CLOSE_TIME,
  DEFAULT_INSIDE_TEMPLATE,
  DEFAULT_OPEN_TIME,
  DEFAULT_OUTSIDE_STATUS_TEXT,
  DEFAULT_OUTSIDE_TEMPLATE,
  DEFAULT_RESCHEDULE_TEMPLATE,
} from '../defaults';
import { generateId } from './format';

const STORAGE_KEY = 'mb_barber_state_v1';

function sanitizeState(raw: unknown): SalonStoreState {
  const fallback = createDefaultState();
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Partial<SalonStoreState>;
  const settingsSrc = (src.settings ?? {}) as Partial<SalonStoreState['settings']>;

  const appointments: Appointment[] = Array.isArray(src.appointments)
    ? src.appointments
        .filter((a) => a && typeof a === 'object' && typeof a.customerName === 'string' && typeof a.date === 'string' && typeof a.time === 'string')
        .map((a) => ({
          id: typeof a.id === 'string' && a.id ? a.id : generateId(),
          customerName: String(a.customerName).trim().slice(0, 80),
          phone: typeof a.phone === 'string' ? a.phone.trim().slice(0, 32) : '',
          date: a.date,
          time: a.time,
          service:
            a.service === 'hair' || a.service === 'beard' || a.service === 'hair_beard' || a.service === 'full_package'
              ? a.service
              : 'hair',
          status: a.status === 'completed' ? 'completed' : 'pending',
          paidAmount: typeof a.paidAmount === 'number' && Number.isFinite(a.paidAmount) ? Math.max(0, a.paidAmount) : undefined,
          paidCurrency: a.paidCurrency === 'LBP' ? 'LBP' : 'USD',
          notes: typeof a.notes === 'string' ? a.notes.slice(0, 200) : '',
          completedAt: typeof a.completedAt === 'string' ? a.completedAt : undefined,
          createdAt: typeof a.createdAt === 'string' ? a.createdAt : new Date().toISOString(),
        }))
    : [];

  const customers: SavedCustomer[] = Array.isArray(src.customers)
    ? src.customers
        .filter((c) => c && typeof c === 'object' && typeof c.name === 'string')
        .map((c) => ({
          id: typeof c.id === 'string' && c.id ? c.id : generateId(),
          name: String(c.name).trim().slice(0, 80),
          phone: typeof c.phone === 'string' ? c.phone.trim().slice(0, 32) : '',
          lastVisit: typeof c.lastVisit === 'string' ? c.lastVisit : undefined,
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
        }))
    : [];

  const reminderVal =
    settingsSrc.reminderOffsetMinutes === 0 ||
    settingsSrc.reminderOffsetMinutes === 10 ||
    settingsSrc.reminderOffsetMinutes === 15
      ? settingsSrc.reminderOffsetMinutes
      : 10;

  const validToneIds = new Set<string>(ALERT_TONES.map((t) => t.id));
  const selectedTone: AlertToneId =
    typeof settingsSrc.selectedTone === 'string' && validToneIds.has(settingsSrc.selectedTone)
      ? (settingsSrc.selectedTone as AlertToneId)
      : DEFAULT_ALERT_TONE;

  return {
    version: 1,
    appointments,
    customers,
    settings: {
      salonName: typeof settingsSrc.salonName === 'string' && settingsSrc.salonName.trim()
        ? settingsSrc.salonName.trim().slice(0, 80)
        : fallback.settings.salonName,
      ownerName: typeof settingsSrc.ownerName === 'string' && settingsSrc.ownerName.trim()
        ? settingsSrc.ownerName.trim().slice(0, 80)
        : fallback.settings.ownerName,
      salonPhone: typeof settingsSrc.salonPhone === 'string'
        ? settingsSrc.salonPhone.trim().slice(0, 32)
        : '',
      countryCode: typeof settingsSrc.countryCode === 'string' && settingsSrc.countryCode.replace(/\D/g, '')
        ? settingsSrc.countryCode.replace(/\D/g, '').slice(0, 5)
        : '961',
      presence: settingsSrc.presence === 'outside' ? 'outside' : 'inside',
      insideTemplate: typeof settingsSrc.insideTemplate === 'string' && settingsSrc.insideTemplate.trim()
        ? settingsSrc.insideTemplate.slice(0, 500)
        : DEFAULT_INSIDE_TEMPLATE,
      outsideTemplate: typeof settingsSrc.outsideTemplate === 'string' && settingsSrc.outsideTemplate.trim()
        ? settingsSrc.outsideTemplate.slice(0, 500)
        : DEFAULT_OUTSIDE_TEMPLATE,
      rescheduleTemplate: typeof settingsSrc.rescheduleTemplate === 'string' && settingsSrc.rescheduleTemplate.trim()
        ? settingsSrc.rescheduleTemplate.slice(0, 500)
        : DEFAULT_RESCHEDULE_TEMPLATE,
      outsideStatusText: typeof settingsSrc.outsideStatusText === 'string' && settingsSrc.outsideStatusText.trim()
        ? settingsSrc.outsideStatusText.slice(0, 500)
        : DEFAULT_OUTSIDE_STATUS_TEXT,
      soundAlertEnabled: typeof settingsSrc.soundAlertEnabled === 'boolean' ? settingsSrc.soundAlertEnabled : true,
      reminderOffsetMinutes: reminderVal,
      selectedTone,
      defaultCurrency: settingsSrc.defaultCurrency === 'LBP' ? 'LBP' : 'USD',
      linkedEmail: typeof settingsSrc.linkedEmail === 'string' ? settingsSrc.linkedEmail.trim().slice(0, 120) : '',
      lastSyncedAt: typeof settingsSrc.lastSyncedAt === 'string' ? settingsSrc.lastSyncedAt : null,
      hasEnteredBefore: Boolean(settingsSrc.hasEnteredBefore),
      appLock: {
        enabled: typeof settingsSrc.appLock?.enabled === 'boolean' ? settingsSrc.appLock.enabled : true,
        pinHash: typeof settingsSrc.appLock?.pinHash === 'string' ? settingsSrc.appLock.pinHash : '',
        pinSalt: typeof settingsSrc.appLock?.pinSalt === 'string' ? settingsSrc.appLock.pinSalt : '',
      },
    },
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
  };
}

export function loadSalonState(): SalonStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveSalonState(state: SalonStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota full or restricted
  }
}

export function exportSalonBackupJson(state: SalonStoreState): void {
  const payload = {
    app: 'Mostafa Boulad - MB Barber',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `mb-barber-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseSalonBackupJson(text: string): SalonStoreState {
  const parsed = JSON.parse(text) as { data?: unknown } & Record<string, unknown>;
  const candidate = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
  return sanitizeState(candidate);
}

// --- Owner WhatsApp Phone & Working Hours (dedicated localStorage keys) ---
const OWNER_WHATSAPP_KEY = 'mb_owner_whatsapp_phone_v1';
const WORKING_OPEN_KEY = 'mb_working_open_time_v1';
const WORKING_CLOSE_KEY = 'mb_working_close_time_v1';

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function sanitizeInternationalPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 18);
}

export function getOwnerWhatsAppPhone(): string {
  try {
    return sanitizeInternationalPhone(localStorage.getItem(OWNER_WHATSAPP_KEY) || '');
  } catch {
    return '';
  }
}

export function setOwnerWhatsAppPhone(rawPhone: string): string {
  const cleaned = sanitizeInternationalPhone(rawPhone);
  try {
    if (cleaned) {
      localStorage.setItem(OWNER_WHATSAPP_KEY, cleaned);
    } else {
      localStorage.removeItem(OWNER_WHATSAPP_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
  return cleaned;
}

export function getWorkingHours(): { openTime: string; closeTime: string } {
  try {
    const rawOpen = localStorage.getItem(WORKING_OPEN_KEY)?.trim() || '';
    const rawClose = localStorage.getItem(WORKING_CLOSE_KEY)?.trim() || '';
    return {
      openTime: TIME_HHMM_RE.test(rawOpen) ? rawOpen : DEFAULT_OPEN_TIME,
      closeTime: TIME_HHMM_RE.test(rawClose) ? rawClose : DEFAULT_CLOSE_TIME,
    };
  } catch {
    return { openTime: DEFAULT_OPEN_TIME, closeTime: DEFAULT_CLOSE_TIME };
  }
}

export function setWorkingHours(openTime: string, closeTime: string): { openTime: string; closeTime: string } {
  const safeOpen = TIME_HHMM_RE.test(openTime.trim()) ? openTime.trim() : DEFAULT_OPEN_TIME;
  const safeClose = TIME_HHMM_RE.test(closeTime.trim()) ? closeTime.trim() : DEFAULT_CLOSE_TIME;
  try {
    localStorage.setItem(WORKING_OPEN_KEY, safeOpen);
    localStorage.setItem(WORKING_CLOSE_KEY, safeClose);
  } catch {
    // ignore storage quota errors
  }
  return { openTime: safeOpen, closeTime: safeClose };
}
