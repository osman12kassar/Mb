import { hashLockSecret } from './security';

const ACTIVATION_RECORD_KEY = 'mb_activation_device_v1';
const BURNED_CODES_KEY = 'mb_activation_burned_v1';
const GENERATED_LINKS_KEY = 'mb_activation_generated_v1';
const DEV_WHATSAPP_KEY = 'mb_activation_dev_phone_v1';

// Deterministic domain salts for self-contained offline verification
const ADMIN_SALT = 'mb_dev_admin_v1_salt';
const ADMIN_PASS_SHA256 = 'eb2c31455dddc30acb8d91c9894d2b70a62b0f9acddc4a244b59783cb0656c15';
const LINK_SIG_SALT = 'mb_barber_link_sig_v1';

export interface ActivationDeviceRecord {
  activated: boolean;
  code: string;
  userName: string;
  isAdminDevice: boolean;
  activatedAt: string;
}

export interface GeneratedActivationLink {
  id: string;
  code: string;
  userName: string;
  url: string;
  status: 'active' | 'used';
  createdAt: string;
  usedAt?: string;
}

export interface ConsumeLinkResult {
  status: 'none' | 'activated' | 'burned' | 'invalid';
  message?: string;
  record?: ActivationDeviceRecord;
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function computeLinkSignature(nonce: string, userName: string): Promise<string> {
  const normalized = userName.trim().toLowerCase();
  const payload = `${LINK_SIG_SALT}:${nonce.toUpperCase()}:${normalized}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 8)
      .toUpperCase();
  }
  const fallback = await hashLockSecret(`${nonce.toUpperCase()}:${normalized}`, LINK_SIG_SALT);
  return fallback.slice(0, 8).toUpperCase();
}

export async function verifyDeveloperPassword(input: string): Promise<boolean> {
  const candidate = input.trim();
  if (!candidate) return false;
  const computed = await hashLockSecret(candidate, ADMIN_SALT);
  return computed === ADMIN_PASS_SHA256;
}

export function getActivationRecord(): ActivationDeviceRecord | null {
  try {
    const raw = localStorage.getItem(ACTIVATION_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActivationDeviceRecord>;
    if (!parsed || parsed.activated !== true) return null;
    return {
      activated: true,
      code: typeof parsed.code === 'string' ? parsed.code : '',
      userName: typeof parsed.userName === 'string' ? parsed.userName : 'مستخدم',
      isAdminDevice: Boolean(parsed.isAdminDevice),
      activatedAt: typeof parsed.activatedAt === 'string' ? parsed.activatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function isDeviceActivated(): boolean {
  return Boolean(getActivationRecord()?.activated);
}

function saveActivationRecord(record: ActivationDeviceRecord): void {
  try {
    localStorage.setItem(ACTIVATION_RECORD_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

export function activateDeviceAsAdmin(): ActivationDeviceRecord {
  const record: ActivationDeviceRecord = {
    activated: true,
    code: 'ADMIN-MASTER',
    userName: 'المطوّر (المدير)',
    isAdminDevice: true,
    activatedAt: new Date().toISOString(),
  };
  saveActivationRecord(record);
  return record;
}

export function deactivateCurrentDevice(): void {
  try {
    localStorage.removeItem(ACTIVATION_RECORD_KEY);
  } catch {
    // ignore
  }
}

export function getBurnedCodes(): string[] {
  try {
    const raw = localStorage.getItem(BURNED_CODES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

function addBurnedCode(code: string): void {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return;
  const list = getBurnedCodes();
  if (!list.includes(normalized)) {
    list.push(normalized);
    try {
      localStorage.setItem(BURNED_CODES_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }
}

export function getGeneratedLinks(): GeneratedActivationLink[] {
  try {
    const raw = localStorage.getItem(GENERATED_LINKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GeneratedActivationLink[]) : [];
  } catch {
    return [];
  }
}

function saveGeneratedLinks(links: GeneratedActivationLink[]): void {
  try {
    localStorage.setItem(GENERATED_LINKS_KEY, JSON.stringify(links));
  } catch {
    // ignore
  }
}

export async function generateSingleUseLink(userName: string): Promise<GeneratedActivationLink> {
  const cleanName = userName.trim() || 'مستخدم جديد';
  const nonce = randomHex(4); // 8 hex chars
  const sig = await computeLinkSignature(nonce, cleanName);
  const code = `MB-${nonce}-${sig}`;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const url = `${origin}/?activate=${encodeURIComponent(code)}&user=${encodeURIComponent(cleanName)}`;

  const item: GeneratedActivationLink = {
    id: `${Date.now()}_${nonce}`,
    code,
    userName: cleanName,
    url,
    status: 'active',
    createdAt: new Date().toISOString(),
  };

  const links = getGeneratedLinks();
  links.unshift(item);
  saveGeneratedLinks(links);
  return item;
}

export function deleteGeneratedLink(id: string): GeneratedActivationLink[] {
  const next = getGeneratedLinks().filter((l) => l.id !== id);
  saveGeneratedLinks(next);
  return next;
}

export const DEFAULT_DEV_WHATSAPP_PHONE = '9613593148';
export const DEFAULT_DEV_WHATSAPP_MESSAGE =
  'مرحباً، أرغب في الحصول على رابط تفعيل لبرنامج إدارة صالون الحلاقة.';

export function getDeveloperWhatsAppPhone(): string {
  try {
    return localStorage.getItem(DEV_WHATSAPP_KEY)?.trim() || DEFAULT_DEV_WHATSAPP_PHONE;
  } catch {
    return DEFAULT_DEV_WHATSAPP_PHONE;
  }
}

export function buildDeveloperWhatsAppUrl(): string {
  const digits = getDeveloperWhatsAppPhone().replace(/\D/g, '') || DEFAULT_DEV_WHATSAPP_PHONE;
  return `https://wa.me/${encodeURIComponent(digits)}?text=${encodeURIComponent(
    DEFAULT_DEV_WHATSAPP_MESSAGE
  )}`;
}

export function setDeveloperWhatsAppPhone(phone: string): void {
  try {
    localStorage.setItem(DEV_WHATSAPP_KEY, phone.trim());
  } catch {
    // ignore
  }
}

export async function consumeActivationLinkFromUrl(): Promise<ConsumeLinkResult> {
  if (typeof window === 'undefined') return { status: 'none' };

  const params = new URLSearchParams(window.location.search);
  const rawCode = params.get('activate')?.trim();
  if (!rawCode) return { status: 'none' };

  const rawUser = params.get('user')?.trim() || 'مستخدم جديد';
  const upperCode = rawCode.toUpperCase();

  // Always strip the activation token from the address bar immediately
  const cleanUrl = window.location.pathname || '/';
  window.history.replaceState({}, '', cleanUrl);

  const burned = getBurnedCodes();
  const generated = getGeneratedLinks();
  const matchedGenerated = generated.find((l) => l.code.toUpperCase() === upperCode);

  // Already burned or already marked used
  if (burned.includes(upperCode) || matchedGenerated?.status === 'used') {
    return {
      status: 'burned',
      message: 'عذراً، هذا الرابط محروق (مُستخدم مسبقاً) ولا يمكن استخدامه مرتين.',
    };
  }

  // Validate self-verifying code structure & signature (MB-XXXXXXXX-YYYYYYYY)
  let isValid = Boolean(matchedGenerated);
  if (!isValid) {
    const parts = upperCode.split('-');
    if (parts.length === 3 && parts[0] === 'MB' && /^[0-9A-F]{8}$/.test(parts[1]) && /^[0-9A-F]{8}$/.test(parts[2])) {
      const expectedSig = await computeLinkSignature(parts[1], rawUser);
      isValid = expectedSig === parts[2];
    }
  }

  if (!isValid) {
    return {
      status: 'invalid',
      message: 'عذراً، رابط التفعيل غير صالح. يرجى طلب رابط جديد من المطوّر.',
    };
  }

  // Burn code permanently & activate device
  addBurnedCode(upperCode);
  if (matchedGenerated) {
    matchedGenerated.status = 'used';
    matchedGenerated.usedAt = new Date().toISOString();
    saveGeneratedLinks(generated);
  }

  const record: ActivationDeviceRecord = {
    activated: true,
    code: upperCode,
    userName: rawUser,
    isAdminDevice: false,
    activatedAt: new Date().toISOString(),
  };
  saveActivationRecord(record);

  return { status: 'activated', record };
}

export function isAdminRoutePath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.replace(/\/+$/, '');
  return p.endsWith('/admin');
}
