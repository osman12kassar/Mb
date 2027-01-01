import React, { useRef, useState } from 'react';
import {
  Mail,
  RefreshCw,
  LogOut,
  ShieldCheck,
  MessageCircle,
  Download,
  Upload,
  RotateCcw,
  KeyRound,
  BellRing,
  Volume2,
  Share,
  PlusSquare,
  Smartphone,
  Check,
  Square,
  Clock,
} from 'lucide-react';
import type {
  AlertToneId,
  AppLockConfig,
  SalonAccountUser,
  SalonSettings,
  SalonStoreState,
} from '../types';
import {
  ALERT_TONES,
  DEFAULT_INSIDE_TEMPLATE,
  DEFAULT_OUTSIDE_STATUS_TEXT,
  DEFAULT_OUTSIDE_TEMPLATE,
  DEFAULT_RESCHEDULE_TEMPLATE,
} from '../defaults';
import { generateSaltHex, hashLockSecret } from '../utils/security';
import {
  formatTime12h,
  generateTimeSlots,
  sanitizeCountryCode,
} from '../utils/format';
import {
  playReminderChime,
  requestNotificationPermission,
  stopReminderChime,
  triggerDeviceVibration,
} from '../utils/alerts';
import {
  exportSalonBackupJson,
  getOwnerWhatsAppPhone,
  getWorkingHours,
  parseSalonBackupJson,
  setOwnerWhatsAppPhone,
  setWorkingHours,
} from '../utils/storage';
import { buildDeveloperWhatsAppUrl } from '../utils/activation';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { BottomSheet } from '../components/BottomSheet';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PinKeypad } from '../components/PinKeypad';
import { AuthSheet } from '../components/AuthSheet';

interface SettingsViewProps {
  state: SalonStoreState;
  sessionUser: SalonAccountUser | null;
  isSyncing: boolean;
  onUpdateSettings: (patch: Partial<SalonSettings>) => void;
  onUpdateAppLock: (nextLock: AppLockConfig) => void;
  onAuthenticated: (
    sessionToken: string,
    user: SalonAccountUser,
    remoteData: Partial<SalonStoreState> | null
  ) => void;
  onManualSync: () => void;
  onLogout: () => void;
  onImportState: (nextState: SalonStoreState) => void;
  onResetAccounts: () => void;
  onNotify: (message: string, tone?: 'gold' | 'green' | 'amber' | 'red') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  sessionUser,
  isSyncing,
  onUpdateSettings,
  onUpdateAppLock,
  onAuthenticated,
  onManualSync,
  onLogout,
  onImportState,
  onResetAccounts,
  onNotify,
}) => {
  const { settings } = state;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // Change PIN modal state
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinStep, setPinStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [secondPin, setSecondPin] = useState('');
  const [pinError, setPinError] = useState('');

  // Local template draft state
  const [salonPhone, setSalonPhone] = useState(settings.salonPhone || '');
  const [countryCode, setCountryCode] = useState(settings.countryCode);
  const [insideTpl, setInsideTpl] = useState(settings.insideTemplate);
  const [outsideTpl, setOutsideTpl] = useState(settings.outsideTemplate);
  const [rescheduleTpl, setRescheduleTpl] = useState(settings.rescheduleTemplate);
  const [outsideStatusText, setOutsideStatusText] = useState(settings.outsideStatusText);

  // Owner WhatsApp & working hours state (persisted in dedicated localStorage keys)
  const [ownerWhatsApp, setOwnerWhatsApp] = useState<string>(() => getOwnerWhatsAppPhone());
  const [openTime, setOpenTime] = useState<string>(() => getWorkingHours().openTime);
  const [closeTime, setCloseTime] = useState<string>(() => getWorkingHours().closeTime);
  const generatedSlotCount = generateTimeSlots(openTime, closeTime, 30).length;

  const handleOwnerWhatsAppChange = (value: string) => {
    setOwnerWhatsApp(value);
    setOwnerWhatsAppPhone(value);
  };

  const handleOpenTimeChange = (value: string) => {
    setOpenTime(value);
    setWorkingHours(value, closeTime);
  };

  const handleCloseTimeChange = (value: string) => {
    setCloseTime(value);
    setWorkingHours(openTime, value);
  };

  const handleSaveBookingSettings = () => {
    const cleaned = setOwnerWhatsAppPhone(ownerWhatsApp);
    setOwnerWhatsApp(cleaned);
    const savedHours = setWorkingHours(openTime, closeTime);
    setOpenTime(savedHours.openTime);
    setCloseTime(savedHours.closeTime);
    onNotify('تم حفظ رقم واتساب صاحب المحل وساعات العمل بنجاح', 'green');
  };

  const handleSaveTemplates = () => {
    onUpdateSettings({
      salonPhone: salonPhone.trim(),
      countryCode: sanitizeCountryCode(countryCode),
      insideTemplate: insideTpl.trim() || DEFAULT_INSIDE_TEMPLATE,
      outsideTemplate: outsideTpl.trim() || DEFAULT_OUTSIDE_TEMPLATE,
      rescheduleTemplate: rescheduleTpl.trim() || DEFAULT_RESCHEDULE_TEMPLATE,
      outsideStatusText: outsideStatusText.trim() || DEFAULT_OUTSIDE_STATUS_TEXT,
    });
    onNotify('تم حفظ رقم الصالون ورسائل الواتساب بنجاح', 'green');
  };

  const [previewingTone, setPreviewingTone] = useState<AlertToneId | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
      stopReminderChime();
    };
  }, []);

  const handlePlayTonePreview = (toneId: AlertToneId, durationSec: number) => {
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    if (previewingTone === toneId) {
      stopReminderChime();
      setPreviewingTone(null);
      return;
    }
    setPreviewingTone(toneId);
    playReminderChime(toneId);
    previewTimerRef.current = window.setTimeout(() => {
      setPreviewingTone(null);
    }, Math.ceil(durationSec * 1000) + 150);
  };

  const handleSelectTone = (toneId: AlertToneId, durationSec: number) => {
    onUpdateSettings({ selectedTone: toneId });
    handlePlayTonePreview(toneId, durationSec);
  };

  const handleTestAlertSound = async () => {
    const activeMeta = ALERT_TONES.find((t) => t.id === settings.selectedTone) ?? ALERT_TONES[3];
    handlePlayTonePreview(activeMeta.id, activeMeta.durationSec);
    triggerDeviceVibration();
    const perm = await requestNotificationPermission();
    onNotify(
      perm === 'granted'
        ? `تم تشغيل ${activeMeta.label} وتفعيل إشعارات النظام`
        : `تم تشغيل ${activeMeta.label} بنجاح`,
      'gold'
    );
  };

  const openChangePin = () => {
    setPinStep('enter');
    setFirstPin('');
    setSecondPin('');
    setPinError('');
    setPinModalOpen(true);
  };

  React.useEffect(() => {
    if (!pinModalOpen) return;
    if (pinStep === 'enter' && firstPin.length === 4) {
      setTimeout(() => {
        setPinStep('confirm');
        setPinError('');
      }, 150);
    }
  }, [pinModalOpen, pinStep, firstPin]);

  React.useEffect(() => {
    if (!pinModalOpen || pinStep !== 'confirm' || secondPin.length !== 4) return;
    let cancelled = false;
    (async () => {
      if (secondPin !== firstPin) {
        setPinError('الرمزان غير متطابقين، حاول مجدداً');
        setTimeout(() => {
          if (!cancelled) {
            setPinStep('enter');
            setFirstPin('');
            setSecondPin('');
          }
        }, 450);
        return;
      }
      const salt = generateSaltHex();
      const hash = await hashLockSecret(secondPin, salt);
      if (cancelled) return;
      onUpdateAppLock({ enabled: true, pinSalt: salt, pinHash: hash });
      setPinModalOpen(false);
      onNotify('تم تحديث رمز الحماية السري بنجاح', 'green');
    })();
    return () => {
      cancelled = true;
    };
  }, [pinModalOpen, pinStep, firstPin, secondPin, onUpdateAppLock, onNotify]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSalonBackupJson(text);
      onImportState(parsed);
      setSalonPhone(parsed.settings.salonPhone || '');
      setCountryCode(parsed.settings.countryCode);
      setInsideTpl(parsed.settings.insideTemplate);
      setOutsideTpl(parsed.settings.outsideTemplate);
      setRescheduleTpl(parsed.settings.rescheduleTemplate);
      setOutsideStatusText(parsed.settings.outsideStatusText);
      onNotify('تم استيراد النسخة الاحتياطية بنجاح', 'green');
    } catch {
      onNotify('ملف النسخة الاحتياطية غير صالح', 'red');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h2 className="font-display font-extrabold text-xl text-ivory">الإعدادات والحماية</h2>
        <p className="text-xs text-ivory/55 mt-0.5">
          التثبيت، التنبيهات الصوتية، الحساب، الرمز السري، ورسائل الواتساب
        </p>
      </div>

      {/* Permanent PWA Install Card + Inline iPhone Safari Guide */}
      <div className="space-y-2.5">
        <PWAInstallButton variant="card" />

        <div className="bg-surface border border-line rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-gold">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>خطوات التثبيت السريعة على الآيفون (iOS):</span>
          </div>
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1.5 text-[11px] text-ivory/80 leading-relaxed">
            <span>1. الفتح في متصفح <strong className="text-ivory">Safari</strong></span>
            <span className="text-gold">←</span>
            <span className="inline-flex items-center gap-1">
              2. زر <strong className="text-ivory">المشاركة</strong>
              <Share className="w-3.5 h-3.5 text-gold inline" />
            </span>
            <span className="text-gold">←</span>
            <span className="inline-flex items-center gap-1">
              3. <strong className="text-ivory">إضافة إلى الصفحة الرئيسية</strong>
              <PlusSquare className="w-3.5 h-3.5 text-gold inline" />
            </span>
          </div>
        </div>
      </div>

      {/* Owner WhatsApp, Customer Booking Link & Working Hours */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-gold shrink-0" />
          <div>
            <h3 className="font-display font-bold text-sm text-ivory">
              حجز العملاء المباشر وساعات العمل
            </h3>
            <p className="text-[11px] text-ivory/55">
              يُحفظ رقم الواتساب وساعات العمل في هذا الجهاز تلقائياً
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
            رقم واتساب صاحب المحل (صيغة دولية مثل 96170123456)
          </label>
          <input
            type="tel"
            dir="ltr"
            value={ownerWhatsApp}
            onChange={(e) => handleOwnerWhatsAppChange(e.target.value)}
            placeholder="96170123456"
            className="w-full h-11 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums placeholder:text-ivory/30 focus:border-gold focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              وقت فتح المحل
            </label>
            <input
              type="time"
              dir="ltr"
              value={openTime}
              onChange={(e) => handleOpenTimeChange(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              وقت إغلاق المحل
            </label>
            <input
              type="time"
              dir="ltr"
              value={closeTime}
              onChange={(e) => handleCloseTimeChange(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
            />
          </div>
        </div>

        <p className="text-[11px] text-ivory/55 tabular-nums">
          الأوقات المتولدة تلقائياً كل 30 دقيقة:{' '}
          <span className="text-gold font-bold">{generatedSlotCount} وقتاً</span>{' '}
          ({formatTime12h(openTime)} — {formatTime12h(closeTime)})
        </p>

        <button
          type="button"
          onClick={handleSaveBookingSettings}
          className="w-full h-11 rounded-xl bg-gold text-obsidian text-xs font-bold hover:bg-gold-hover cursor-pointer"
        >
          حفظ رقم الواتساب وساعات العمل
        </button>
      </section>

      {/* Audio & Visual Reminder Settings */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-gold shrink-0" />
            <div>
              <h3 className="font-display font-bold text-sm text-ivory">
                التنبيه الصوتي للمواعيد
              </h3>
              <p className="text-[11px] text-ivory/55">
                يفحص الساعة كل 30 ثانية مع رنة واهتزاز وإشعار
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.soundAlertEnabled}
            onClick={() =>
              onUpdateSettings({ soundAlertEnabled: !settings.soundAlertEnabled })
            }
            className={`w-12 h-7 rounded-full border transition-colors p-0.5 cursor-pointer shrink-0 ${
              settings.soundAlertEnabled
                ? 'bg-gold border-gold'
                : 'bg-surface-elevated border-line'
            }`}
          >
            <span
              className={`block w-5.5 h-5.5 rounded-full bg-obsidian transition-transform ${
                settings.soundAlertEnabled ? '-translate-x-5' : 'translate-x-0 bg-ivory/60'
              }`}
            />
          </button>
        </div>

        <div>
          <p className="text-xs font-semibold text-ivory/75 mb-2">وقت التذكير:</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 0, label: 'عند الموعد' },
                { value: 10, label: 'قبل 10 د' },
                { value: 15, label: 'قبل 15 د' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings({ reminderOffsetMinutes: opt.value })}
                className={`h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  settings.reminderOffsetMinutes === opt.value
                    ? 'bg-gold border-gold text-obsidian'
                    : 'bg-surface-elevated border-line text-ivory/75 hover:border-gold/40'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 10 Offline Web Audio Alert Tones */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-ivory/75">اختر نغمة المنبه (10 نغمات بدون إنترنت):</p>
            <span className="text-[11px] text-gold font-bold tabular-nums">
              {ALERT_TONES.find((t) => t.id === settings.selectedTone)?.label.split('(')[0].trim()}
            </span>
          </div>

          <div className="space-y-1.5">
            {ALERT_TONES.map((tone) => {
              const selected = settings.selectedTone === tone.id;
              const isPlaying = previewingTone === tone.id;
              return (
                <div
                  key={tone.id}
                  onClick={() => handleSelectTone(tone.id, tone.durationSec)}
                  role="radio"
                  aria-checked={selected}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectTone(tone.id, tone.durationSec);
                    }
                  }}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-gold/12 border-gold/55'
                      : 'bg-surface-elevated border-line hover:border-gold/35'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-5 h-5 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-gold border-gold text-obsidian'
                          : 'border-ivory/30 bg-transparent'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-bold leading-snug ${
                          selected ? 'text-gold' : 'text-ivory'
                        }`}
                      >
                        {tone.label}
                      </p>
                      <p className="text-[11px] text-ivory/55 leading-snug mt-0.5">
                        {tone.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectTone(tone.id, tone.durationSec);
                    }}
                    aria-label={isPlaying ? `إيقاف ${tone.label}` : `تشغيل / معاينة ${tone.label}`}
                    className={`h-9 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                      isPlaying
                        ? 'bg-gold text-obsidian border-gold'
                        : 'bg-surface border-line text-ivory/80 hover:border-gold/50 hover:text-gold'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleTestAlertSound}
          className="w-full h-11 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-bold flex items-center justify-center gap-2 hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>تجربة صوت التنبيه المعتمد</span>
        </button>
      </section>

      {/* Email Account & Sync */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <Mail className="w-5 h-5 text-gold shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-ivory">حساب البريد والمزامنة</h3>
            <p className="text-xs text-ivory/55 truncate" dir="ltr">
              {settings.linkedEmail || 'غير مرتبط ببريد إلكتروني بعد'}
            </p>
          </div>
        </div>

        {sessionUser ? (
          <div className="space-y-2.5">
            {settings.lastSyncedAt && (
              <p className="text-[11px] text-emerald-300 tabular-nums">
                آخر مزامنة: {new Date(settings.lastSyncedAt).toLocaleString('ar-LB')}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSyncing}
                onClick={onManualSync}
                className="h-11 rounded-xl bg-gold text-obsidian text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-gold-hover disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'جارٍ المزامنة...' : 'مزامنة الآن'}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="h-11 rounded-xl border border-line bg-surface-elevated text-ivory/80 text-xs font-bold flex items-center justify-center gap-1.5 hover:text-red-300 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="w-full h-11 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-bold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
          >
            {settings.linkedEmail ? 'تسجيل الدخول للمزامنة' : 'ربط بريد إلكتروني وكلمة مرور'}
          </button>
        )}
      </section>

      {/* Security PIN Lock */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-gold shrink-0" />
            <div>
              <h3 className="font-display font-bold text-sm text-ivory">قفل التطبيق (PIN)</h3>
              <p className="text-[11px] text-ivory/55">يطلب رمزاً من 4 أرقام عند فتح التطبيق</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.appLock.enabled}
            onClick={() =>
              onUpdateAppLock({
                ...settings.appLock,
                enabled: !settings.appLock.enabled,
              })
            }
            className={`w-12 h-7 rounded-full border transition-colors p-0.5 cursor-pointer shrink-0 ${
              settings.appLock.enabled
                ? 'bg-gold border-gold'
                : 'bg-surface-elevated border-line'
            }`}
          >
            <span
              className={`block w-5.5 h-5.5 rounded-full bg-obsidian transition-transform ${
                settings.appLock.enabled ? '-translate-x-5' : 'translate-x-0 bg-ivory/60'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={openChangePin}
          className="w-full h-11 rounded-xl border border-line bg-surface-elevated text-ivory text-xs font-bold flex items-center justify-center gap-2 hover:border-gold/45 hover:text-gold transition-colors cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          <span>تغيير الرمز السري (4 أرقام)</span>
        </button>
      </section>

      {/* WhatsApp Templates, Status Text & Country Code */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <MessageCircle className="w-5 h-5 text-gold shrink-0" />
          <div>
            <h3 className="font-display font-bold text-sm text-ivory">إعدادات رسائل وحالة الواتساب</h3>
            <p className="text-[11px] text-ivory/55">
              استخدم <span className="text-gold">[الاسم]</span> و <span className="text-gold">[الوقت]</span> و <span className="text-gold">[الوقت الجديد]</span>
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
            رقم الصالون لاستلام تقرير الغلة عبر واتساب (اختياري)
          </label>
          <input
            type="tel"
            dir="ltr"
            value={salonPhone}
            onChange={(e) => setSalonPhone(e.target.value)}
            placeholder="03 123 456"
            className="w-full h-11 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums placeholder:text-ivory/30 focus:border-gold focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
            رمز الدولة (الافتراضي 961 للبنان)
          </label>
          <input
            type="text"
            dir="ltr"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            placeholder="961"
            className="w-full h-11 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-emerald-300">
              رسالة "داخل المحل"
            </label>
            <button
              type="button"
              onClick={() => setInsideTpl(DEFAULT_INSIDE_TEMPLATE)}
              className="text-[11px] text-ivory/50 hover:text-gold cursor-pointer"
            >
              استعادة
            </button>
          </div>
          <textarea
            rows={2}
            value={insideTpl}
            onChange={(e) => setInsideTpl(e.target.value)}
            className="w-full p-3 rounded-xl bg-surface-elevated border border-line text-ivory text-xs leading-relaxed focus:border-gold focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-orange-300">
              رسالة "خارج المحل"
            </label>
            <button
              type="button"
              onClick={() => setOutsideTpl(DEFAULT_OUTSIDE_TEMPLATE)}
              className="text-[11px] text-ivory/50 hover:text-gold cursor-pointer"
            >
              استعادة
            </button>
          </div>
          <textarea
            rows={2}
            value={outsideTpl}
            onChange={(e) => setOutsideTpl(e.target.value)}
            className="w-full p-3 rounded-xl bg-surface-elevated border border-line text-ivory text-xs leading-relaxed focus:border-gold focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-amber-300">
              رسالة "تعديل / تأجيل الموعد"
            </label>
            <button
              type="button"
              onClick={() => setRescheduleTpl(DEFAULT_RESCHEDULE_TEMPLATE)}
              className="text-[11px] text-ivory/50 hover:text-gold cursor-pointer"
            >
              استعادة
            </button>
          </div>
          <textarea
            rows={2}
            value={rescheduleTpl}
            onChange={(e) => setRescheduleTpl(e.target.value)}
            className="w-full p-3 rounded-xl bg-surface-elevated border border-line text-ivory text-xs leading-relaxed focus:border-gold focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-ivory/80">
              نص حالة واتساب عند "خارج المحل"
            </label>
            <button
              type="button"
              onClick={() => setOutsideStatusText(DEFAULT_OUTSIDE_STATUS_TEXT)}
              className="text-[11px] text-ivory/50 hover:text-gold cursor-pointer"
            >
              استعادة
            </button>
          </div>
          <textarea
            rows={2}
            value={outsideStatusText}
            onChange={(e) => setOutsideStatusText(e.target.value)}
            className="w-full p-3 rounded-xl bg-surface-elevated border border-line text-ivory text-xs leading-relaxed focus:border-gold focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleSaveTemplates}
          className="w-full h-11 rounded-xl bg-gold text-obsidian text-xs font-bold hover:bg-gold-hover cursor-pointer"
        >
          حفظ نصوص الواتساب والحالة
        </button>
      </section>

      {/* Backup Export / Import */}
      <section className="bg-surface border border-line rounded-2xl p-4 space-y-3">
        <h3 className="font-display font-bold text-sm text-ivory">النسخ الاحتياطي (JSON)</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              exportSalonBackupJson(state);
              onNotify('تم تصدير النسخة الاحتياطية بنجاح', 'gold');
            }}
            className="h-12 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير نسخة</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-12 rounded-xl border border-line bg-surface-elevated text-ivory text-xs font-bold flex items-center justify-center gap-1.5 hover:border-gold/45 hover:text-gold transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد نسخة</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileImport}
          className="hidden"
        />
      </section>

      {/* Reset Accounts */}
      <button
        type="button"
        onClick={() => setResetOpen(true)}
        className="w-full h-12 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-red-500/20 cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" />
        <span>تصفير الحساب (محمي بتأكيد مزدوج)</span>
      </button>

      {/* Contact Developer via WhatsApp */}
      <a
        href={buildDeveloperWhatsAppUrl()}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full h-12 rounded-xl border border-[#25D366]/45 bg-[#25D366]/14 text-[#25D366] text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#25D366]/24 transition-colors"
      >
        <MessageCircle className="w-4 h-4" />
        <span>تواصل مع المطوّر عبر واتساب</span>
      </a>

      {/* Auth Modal */}
      <BottomSheet
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="ربط حساب البريد الإلكتروني"
      >
        <AuthSheet
          currentState={state}
          onAuthenticated={(token, user, remoteData) => {
            onAuthenticated(token, user, remoteData);
            setAuthModalOpen(false);
          }}
          onClose={() => setAuthModalOpen(false)}
        />
      </BottomSheet>

      {/* Change PIN Sheet */}
      <BottomSheet
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="تغيير رمز الحماية السري"
        subtitle={
          pinStep === 'enter'
            ? 'أدخل الرمز السري الجديد (4 أرقام)'
            : 'أعد إدخال الرمز الجديد للتأكيد'
        }
      >
        <div className="py-2">
          <PinKeypad
            value={pinStep === 'enter' ? firstPin : secondPin}
            onChange={pinStep === 'enter' ? setFirstPin : setSecondPin}
            error={Boolean(pinError)}
          />
          {pinError && (
            <p className="text-xs text-red-400 text-center font-semibold mt-4">{pinError}</p>
          )}
        </div>
      </BottomSheet>

      {/* Double Confirmation Reset */}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={onResetAccounts}
        doubleConfirm
        title="تصفير الحسابات؟"
        message="سيؤدي هذا إلى تصفير جميع المبالغ المقبوضة وحذف المواعيد المنجزة. تأكد من حفظ نسخة احتياطية قبل المتابعة."
        confirmText="متابعة التصفير"
        secondTitle="تأكيد نهائي لتصفير الحساب"
        secondMessage="هل أنت متأكد تماماً من تصفير جميع الأرقام الآن؟"
        secondConfirmText="نعم، صفّر الحساب"
      />
    </div>
  );
};
