export type ServiceType = 'hair' | 'beard' | 'hair_beard' | 'full_package';

export type Currency = 'USD' | 'LBP';

export type PresenceStatus = 'inside' | 'outside';

export type SalonTab = 'appointments' | 'customers' | 'accounts' | 'settings';

export interface Appointment {
  id: string;
  customerName: string;
  phone: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24h)
  service: ServiceType;
  status: 'pending' | 'completed';
  paidAmount?: number;
  paidCurrency?: Currency;
  notes?: string;
  completedAt?: string;
  createdAt: string;
}

export interface SavedCustomer {
  id: string;
  name: string;
  phone: string;
  lastVisit?: string;
  createdAt: string;
}

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string;
  pinSalt: string;
}

export type AlertToneId =
  | 'tone_1'
  | 'tone_2'
  | 'tone_3'
  | 'tone_4'
  | 'tone_5'
  | 'tone_6'
  | 'tone_7'
  | 'tone_8'
  | 'tone_9'
  | 'tone_10';

export interface SalonSettings {
  salonName: string;
  ownerName: string;
  salonPhone: string;
  countryCode: string; // e.g. "961"
  presence: PresenceStatus;
  insideTemplate: string;
  outsideTemplate: string;
  rescheduleTemplate: string;
  outsideStatusText: string;
  soundAlertEnabled: boolean;
  reminderOffsetMinutes: 0 | 10 | 15;
  selectedTone: AlertToneId;
  defaultCurrency: Currency;
  linkedEmail: string;
  lastSyncedAt: string | null;
  hasEnteredBefore: boolean;
  appLock: AppLockConfig;
}

export interface SalonStoreState {
  version: number;
  appointments: Appointment[];
  customers: SavedCustomer[];
  settings: SalonSettings;
  updatedAt: string;
}

export interface SalonAccountUser {
  id: string;
  email: string;
  salonName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ToastNotice {
  message: string;
  tone?: 'gold' | 'green' | 'amber' | 'red';
  undoLabel?: string;
  onUndo?: () => void;
}
