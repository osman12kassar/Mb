import type { AlertToneId, SalonStoreState, ServiceType } from './types';

export const DEFAULT_APP_PIN = '1234';

export const DEFAULT_ALERT_TONE: AlertToneId = 'tone_4';

export interface AlertToneMeta {
  id: AlertToneId;
  label: string;
  description: string;
  durationSec: number;
}

export const ALERT_TONES: AlertToneMeta[] = [
  { id: 'tone_1', label: 'نغمة 1 (جرس قصير)', description: 'رنة خفيفة وسريعة لمرة واحدة (ثانية واحدة)', durationSec: 1 },
  { id: 'tone_2', label: 'نغمة 2 (نغمتان هادئتان)', description: 'دقة مزدوجة ناعمة (ثانيتان)', durationSec: 2 },
  { id: 'tone_3', label: 'نغمة 3 (تنبيه ديجيتال قصير)', description: 'صوت ساعة رقمية سريع', durationSec: 1.4 },
  { id: 'tone_4', label: 'نغمة 4 (موسيقية قصيرة)', description: '3 نغمات متصاعدة لطيفة', durationSec: 1.6 },
  { id: 'tone_5', label: 'نغمة 5 (جرس فندقي)', description: 'رنة معدنية واضحة متوسطة الطول (3 ثوانٍ)', durationSec: 3 },
  { id: 'tone_6', label: 'نغمة 6 (تنبيه متكرر)', description: '4 رنات متتالية منتظمة', durationSec: 2.6 },
  { id: 'tone_7', label: 'نغمة 7 (نغمة صالون حماسية)', description: 'لحن سريع وواضح متوسط الطول (4 ثوانٍ)', durationSec: 4 },
  { id: 'tone_8', label: 'نغمة 8 (منبه طويل قوي)', description: 'رنين مستمر متقطع لمدة 5 ثوانٍ (مثالي وقت السيشوار)', durationSec: 5 },
  { id: 'tone_9', label: 'نغمة 9 (تنبيه متصاعد طويل)', description: 'يبدأ هادئاً ثم يرتفع تدريجياً لمدة 6 ثوانٍ', durationSec: 6 },
  { id: 'tone_10', label: 'نغمة 10 (جرس إنذار واضح)', description: 'نغمة مزدوجة قوية تتكرر 4 مرات لا يمكن تفويتها', durationSec: 4.4 },
];

export const SERVICE_LABELS: Record<ServiceType, string> = {
  hair: 'شعر',
  beard: 'ذقن',
  hair_beard: 'شعر وذقن',
  full_package: 'باقة كاملة',
};

export const SERVICE_OPTIONS: { value: ServiceType; label: string }[] = [
  { value: 'hair', label: 'شعر' },
  { value: 'beard', label: 'ذقن' },
  { value: 'hair_beard', label: 'شعر وذقن' },
  { value: 'full_package', label: 'باقة كاملة' },
];

export const DEFAULT_INSIDE_TEMPLATE =
  'مرحباً [الاسم]، نذكّرك بأن موعدك في صالون مصطفى بولاد اليوم الساعة [الوقت] (بعد 10 دقائق). ننتظرك!';

export const DEFAULT_OUTSIDE_TEMPLATE =
  'مرحباً [الاسم]، أعتذر منك أنا حالياً خارج صالون مصطفى بولاد، سأعود قريباً وأؤكد معك موعدك.';

export const DEFAULT_RESCHEDULE_TEMPLATE =
  'مرحباً [الاسم]، تم تعديل موعدك في صالون مصطفى بولاد ليصبح الساعة [الوقت الجديد].';

export const DEFAULT_OPEN_TIME = '10:00';
export const DEFAULT_CLOSE_TIME = '21:00';

export const DEFAULT_OUTSIDE_STATUS_TEXT =
  'أعتذر من زبائني الكرام، أنا حالياً خارج صالون مصطفى بولاد لظرف طارئ وسأعود قريباً ✂️';

export function createDefaultState(): SalonStoreState {
  const nowIso = new Date().toISOString();
  return {
    version: 1,
    appointments: [],
    customers: [],
    settings: {
      salonName: 'صالون مصطفى بولاد',
      ownerName: 'مصطفى بولاد',
      salonPhone: '',
      countryCode: '961',
      presence: 'inside',
      insideTemplate: DEFAULT_INSIDE_TEMPLATE,
      outsideTemplate: DEFAULT_OUTSIDE_TEMPLATE,
      rescheduleTemplate: DEFAULT_RESCHEDULE_TEMPLATE,
      outsideStatusText: DEFAULT_OUTSIDE_STATUS_TEXT,
      soundAlertEnabled: true,
      reminderOffsetMinutes: 10,
      selectedTone: DEFAULT_ALERT_TONE,
      defaultCurrency: 'USD',
      linkedEmail: '',
      lastSyncedAt: null,
      hasEnteredBefore: false,
      appLock: {
        enabled: true,
        pinHash: '',
        pinSalt: '',
      },
    },
    updatedAt: nowIso,
  };
}
