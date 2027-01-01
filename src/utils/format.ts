import type { Appointment, Currency, PresenceStatus, SalonSettings, ServiceType } from '../types';
import { SERVICE_LABELS } from '../defaults';

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeStr(): string {
  const now = new Date();
  const roundedMin = Math.ceil(now.getMinutes() / 15) * 15;
  const d = new Date(now);
  d.setMinutes(roundedMin, 0, 0);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface CalendarDayItem {
  dateStr: string;
  dayNumber: number;
  weekdayShort: string;
  monthShort: string;
  isToday: boolean;
}

const ARABIC_WEEKDAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const ARABIC_MONTHS = [
  'كانون ٢',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين ١',
  'تشرين ٢',
  'كانون ١',
];

export function generateMonthDays(daysCount = 30): CalendarDayItem[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = formatDateISO(today);
  const list: CalendarDayItem[] = [];

  for (let i = 0; i < daysCount; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dateStr = formatDateISO(d);
    list.push({
      dateStr,
      dayNumber: d.getDate(),
      weekdayShort: ARABIC_WEEKDAYS[d.getDay()],
      monthShort: ARABIC_MONTHS[d.getMonth()],
      isToday: dateStr === todayStr,
    });
  }
  return list;
}

const ARABIC_WEEKDAYS_LONG = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];
const ARABIC_MONTHS_LONG = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
];

export function formatArabicLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  const weekday = ARABIC_WEEKDAYS_LONG[date.getDay()];
  const month = ARABIC_MONTHS_LONG[date.getMonth()];
  return `${weekday}، ${d} ${month} ${y}`;
}

export function formatArabicFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  const weekday = ARABIC_WEEKDAYS[date.getDay()];
  const month = ARABIC_MONTHS[date.getMonth()];
  if (dateStr === getTodayDateStr()) {
    return `اليوم • ${weekday} ${d} ${month}`;
  }
  return `${weekday} ${d} ${month} ${y}`;
}

export function formatTime12h(time24: string): string {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return time24;
  const period = hRaw >= 12 ? 'م' : 'ص';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, '0')} ${period}`;
}

export function addMinutesToTime(time24: string, minutesToAdd: number): string {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return time24;
  const total = ((hRaw * 60 + mRaw + minutesToAdd) % 1440 + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sanitizeCountryCode(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits || '961';
}

export function normalizePhoneForWhatsApp(rawPhone: string, countryCode: string): string {
  const cleanCode = sanitizeCountryCode(countryCode);
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';

  // Remove international 00 prefix if user pasted full number
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // If already starts with country code and looks long enough, strip any stray leading 0 after code
  if (digits.startsWith(cleanCode) && digits.length >= cleanCode.length + 7) {
    const rest = digits.slice(cleanCode.length).replace(/^0+/, '');
    return `${cleanCode}${rest}`;
  }
  // Strip leading zeros (e.g. 03 -> 3, 070 -> 70)
  digits = digits.replace(/^0+/, '');
  return `${cleanCode}${digits}`;
}

export function sanitizeTelHref(rawPhone: string): string {
  const clean = rawPhone.replace(/[^\d+\s-]/g, '').trim();
  return clean ? `tel:${clean}` : '#';
}

export function buildWhatsAppMessage(
  template: string,
  customerName: string,
  time24: string
): string {
  const formattedTime = formatTime12h(time24);
  return template
    .replaceAll('[الاسم]', customerName.trim() || 'عزيزي')
    .replaceAll('[الوقت الجديد]', formattedTime)
    .replaceAll('[الوقت]', formattedTime);
}

export function buildWhatsAppUrl(
  rawPhone: string,
  countryCode: string,
  message: string
): string {
  const waPhone = normalizePhoneForWhatsApp(rawPhone, countryCode);
  if (!waPhone) return '#';
  return `https://wa.me/${encodeURIComponent(waPhone)}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppCallUrl(rawPhone: string, countryCode: string): string {
  const waPhone = normalizePhoneForWhatsApp(rawPhone, countryCode);
  if (!waPhone) return '#';
  return `https://wa.me/${encodeURIComponent(waPhone)}`;
}

export function buildRescheduleWhatsAppUrl(
  rawPhone: string,
  customerName: string,
  newTime24: string,
  settings: Pick<SalonSettings, 'countryCode' | 'rescheduleTemplate'>
): string {
  const msg = buildWhatsAppMessage(settings.rescheduleTemplate, customerName, newTime24);
  return buildWhatsAppUrl(rawPhone, settings.countryCode, msg);
}

export function timeToMinutes(time24: string): number {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return -1;
  return hRaw * 60 + mRaw;
}

export function parse24hTo12hParts(time24: string): { hour: number; minute: number; period: 'AM' | 'PM' } {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  const safeH = Number.isNaN(hRaw) ? 12 : Math.max(0, Math.min(23, hRaw));
  const safeM = Number.isNaN(mRaw) ? 0 : Math.max(0, Math.min(59, mRaw));
  const period: 'AM' | 'PM' = safeH >= 12 ? 'PM' : 'AM';
  const hour = safeH % 12 === 0 ? 12 : safeH % 12;
  return { hour, minute: safeM, period };
}

export function build24hFrom12hParts(hour: number, minute: number, period: 'AM' | 'PM'): string {
  const clampedH = Math.max(1, Math.min(12, Math.floor(hour || 12)));
  const clampedM = Math.max(0, Math.min(59, Math.floor(minute || 0)));
  let h24 = clampedH % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(clampedM).padStart(2, '0')}`;
}

export function getActiveWhatsAppUrl(
  appointment: Pick<Appointment, 'customerName' | 'phone' | 'time'>,
  settings: Pick<SalonSettings, 'countryCode' | 'presence' | 'insideTemplate' | 'outsideTemplate'>
): string {
  const presence: PresenceStatus = settings.presence;
  const tpl = presence === 'outside' ? settings.outsideTemplate : settings.insideTemplate;
  const msg = buildWhatsAppMessage(tpl, appointment.customerName, appointment.time);
  return buildWhatsAppUrl(appointment.phone, settings.countryCode, msg);
}

export function getOutsideWhatsAppUrl(
  appointment: Pick<Appointment, 'customerName' | 'phone' | 'time'>,
  settings: Pick<SalonSettings, 'countryCode' | 'outsideTemplate'>
): string {
  const msg = buildWhatsAppMessage(settings.outsideTemplate, appointment.customerName, appointment.time);
  return buildWhatsAppUrl(appointment.phone, settings.countryCode, msg);
}

export function getReminderWhatsAppUrl(
  appointment: Pick<Appointment, 'customerName' | 'phone' | 'time'>,
  settings: Pick<SalonSettings, 'countryCode' | 'salonName'>
): string {
  const name = appointment.customerName.trim() || 'عزيزي';
  const salon = settings.salonName?.trim() || 'صالون مصطفى بولاد';
  const formattedTime = formatTime12h(appointment.time);
  const msg = `مرحباً ${name}، نذكّرك بأن موعدك في ${salon} اليوم الساعة ${formattedTime} (بعد 10 دقائق). ننتظرك!`;
  const waPhone = normalizePhoneForWhatsApp(appointment.phone, settings.countryCode || '961');
  if (!waPhone) {
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  }
  return `https://wa.me/${encodeURIComponent(waPhone)}?text=${encodeURIComponent(msg)}`;
}

export function generateTimeSlots(openTime: string, closeTime: string, stepMinutes = 30): string[] {
  const openMin = timeToMinutes(openTime);
  const closeMin = timeToMinutes(closeTime);
  const safeStep = stepMinutes > 0 ? stepMinutes : 30;
  const start = openMin >= 0 ? openMin : 10 * 60;
  const end = closeMin >= 0 && closeMin >= start ? closeMin : 21 * 60;
  if (end < start) return [];

  const slots: string[] = [];
  for (let m = start; m <= end; m += safeStep) {
    const hh = String(Math.floor(m / 60) % 24).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}

export function buildCustomerBookingLinkUrl(): string {
  if (typeof window === 'undefined') return '/?book=true';
  return `${window.location.origin}/?book=true`;
}

export function buildCustomerBookingShareWhatsAppUrl(salonName = 'صالون مصطفى بولاد (MB Barber)'): string {
  const bookingUrl = buildCustomerBookingLinkUrl();
  const message = [
    `مرحباً! يمكنك الآن حجز موعدك في ${salonName} بسهولة عبر الرابط التالي:`,
    bookingUrl,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildCustomerBookingWhatsAppUrl(params: {
  ownerPhone: string;
  customerName: string;
  customerPhone: string;
  service: ServiceType;
  date: string;
  time: string;
  salonName?: string;
}): string {
  const cleanOwner = params.ownerPhone.replace(/\D/g, '').replace(/^00/, '');
  const formattedDate = formatArabicLongDate(params.date);
  const formattedTime = formatTime12h(params.time);
  const salon = params.salonName || 'صالون مصطفى بولاد (MB Barber)';

  const message = [
    `مرحباً، أرغب بحجز موعد في ${salon}:`,
    `• الاسم: ${params.customerName.trim()}`,
    `• رقم الهاتف: ${params.customerPhone.trim()}`,
    `• الخدمة: ${SERVICE_LABELS[params.service]}`,
    `• التاريخ: ${formattedDate} (${params.date})`,
    `• الوقت: ${formattedTime}`,
  ].join('\n');

  if (!cleanOwner) {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${encodeURIComponent(cleanOwner)}?text=${encodeURIComponent(message)}`;
}

export function formatMoney(amount: number, currency: Currency): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') {
    const formatted = Number.isInteger(safe)
      ? safe.toLocaleString('en-US')
      : safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `$${formatted}`;
  }
  return `${Math.round(safe).toLocaleString('en-US')} ل.ل`;
}

export function computeDaySummary(appointments: Appointment[], dateStr: string) {
  const dayItems = appointments.filter((a) => a.date === dateStr);
  const completed = dayItems.filter((a) => a.status === 'completed');
  const pending = dayItems.filter((a) => a.status === 'pending');

  let totalUSD = 0;
  let totalLBP = 0;
  for (const item of completed) {
    const amt = Number(item.paidAmount) || 0;
    if (item.paidCurrency === 'LBP') totalLBP += amt;
    else totalUSD += amt;
  }

  return {
    total: dayItems.length,
    completedCount: completed.length,
    pendingCount: pending.length,
    totalUSD,
    totalLBP,
    completed,
    pending,
  };
}

export function buildDailyReportText(
  salonName: string,
  dateStr: string,
  appointments: Appointment[]
): string {
  const s = computeDaySummary(appointments, dateStr);
  const longDate = formatArabicLongDate(dateStr);
  const lines = [
    `📊 تقرير غلة اليوم — ${salonName} (MB Barber)`,
    `📅 التاريخ: ${longDate}`,
    `─────────────────`,
    `✅ الزبائن المنجزين: ${s.completedCount}`,
    `⏳ المواعيد المتبقية: ${s.pendingCount}`,
    `💵 إجمالي الدولار: ${formatMoney(s.totalUSD, 'USD')}`,
    `💴 إجمالي الليرة: ${formatMoney(s.totalLBP, 'LBP')}`,
  ];

  if (s.completed.length > 0) {
    lines.push(`─────────────────`, `تفاصيل المنجزين:`);
    s.completed
      .slice()
      .sort((a, b) => a.time.localeCompare(b.time))
      .forEach((item, idx) => {
        const pay = formatMoney(item.paidAmount ?? 0, item.paidCurrency ?? 'USD');
        lines.push(`${idx + 1}. ${item.customerName} (${SERVICE_LABELS[item.service]}) — ${pay}`);
      });
  }

  return lines.join('\n');
}

export function normalizePhoneKey(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^0+/, '');
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
