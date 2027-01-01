import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  MessageCircle,
  CheckCircle2,
  Scissors,
  AlertCircle,
  Phone,
  User,
} from 'lucide-react';
import type { SalonSettings, ServiceType } from '../types';
import { SERVICE_LABELS, SERVICE_OPTIONS } from '../defaults';
import {
  buildCustomerBookingWhatsAppUrl,
  formatArabicFullDate,
  formatArabicLongDate,
  formatTime12h,
  generateMonthDays,
  generateTimeSlots,
  getTodayDateStr,
  normalizePhoneForWhatsApp,
  timeToMinutes,
} from '../utils/format';
import { getOwnerWhatsAppPhone, getWorkingHours } from '../utils/storage';
import { MBLogo } from '../components/MBLogo';

interface CustomerBookingViewProps {
  settings: SalonSettings;
}

export const CustomerBookingView: React.FC<CustomerBookingViewProps> = ({ settings }) => {
  const days = useMemo(() => generateMonthDays(30), []);
  const workingHours = useMemo(() => getWorkingHours(), []);
  const timeSlots = useMemo(
    () => generateTimeSlots(workingHours.openTime, workingHours.closeTime, 30),
    [workingHours.openTime, workingHours.closeTime]
  );

  const ownerPhone = useMemo(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get('phone') || '';
      const cleanedUrlPhone = fromUrl.replace(/\D/g, '').replace(/^00/, '');
      if (cleanedUrlPhone) return cleanedUrlPhone;
    }
    const dedicated = getOwnerWhatsAppPhone();
    if (dedicated) return dedicated;
    if (settings.salonPhone?.trim()) {
      return normalizePhoneForWhatsApp(settings.salonPhone, settings.countryCode);
    }
    return '';
  }, [settings.salonPhone, settings.countryCode]);

  const todayStr = useMemo(() => getTodayDateStr(), []);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [service, setService] = useState<ServiceType>('hair');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Determine available slots for selected date (disable already-passed slots when today is selected)
  const nowMinutes = useMemo(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }, []);

  const isSlotPast = (slot: string, dateStr: string): boolean => {
    if (dateStr !== todayStr) return false;
    const slotMin = timeToMinutes(slot);
    return slotMin >= 0 && slotMin <= nowMinutes;
  };

  const firstAvailableSlot = useMemo(() => {
    const found = timeSlots.find((s) => !isSlotPast(s, selectedDate));
    return found ?? '';
  }, [timeSlots, selectedDate, todayStr, nowMinutes]);

  const [selectedTime, setSelectedTime] = useState<string>(() => {
    const initial = timeSlots.find((s) => !isSlotPast(s, todayStr));
    return initial ?? timeSlots[0] ?? '10:00';
  });

  const [formError, setFormError] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState<{
    customerName: string;
    customerPhone: string;
    service: ServiceType;
    date: string;
    time: string;
    waUrl: string;
  } | null>(null);

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const firstValid = timeSlots.find((s) => {
      if (dateStr !== todayStr) return true;
      return timeToMinutes(s) > nowMinutes;
    });
    if (selectedTime && dateStr === todayStr && timeToMinutes(selectedTime) <= nowMinutes) {
      setSelectedTime(firstValid ?? '');
    } else if (!selectedTime && firstValid) {
      setSelectedTime(firstValid);
    }
    setFormError('');
  };

  const effectiveTime =
    selectedTime && !isSlotPast(selectedTime, selectedDate) ? selectedTime : firstAvailableSlot;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();

    if (!cleanName) {
      setFormError('يرجى إدخال اسمك الكامل');
      return;
    }
    if (!cleanPhone) {
      setFormError('يرجى إدخال رقم هاتفك للتواصل وتأكيد الموعد');
      return;
    }
    if (!selectedDate) {
      setFormError('يرجى اختيار التاريخ');
      return;
    }
    if (!effectiveTime) {
      setFormError('لا توجد أوقات متبقية متاحة اليوم، يرجى اختيار يوم آخر من التقويم.');
      return;
    }

    const waUrl = buildCustomerBookingWhatsAppUrl({
      ownerPhone,
      customerName: cleanName,
      customerPhone: cleanPhone,
      service,
      date: selectedDate,
      time: effectiveTime,
      salonName: settings.salonName || 'صالون مصطفى بولاد (MB Barber)',
    });

    setSubmittedInfo({
      customerName: cleanName,
      customerPhone: cleanPhone,
      service,
      date: selectedDate,
      time: effectiveTime,
      waUrl,
    });

    // Open WhatsApp directly to the owner's number in a new tab
    try {
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // Fallback button is shown immediately below
    }
  };

  return (
    <div className="min-h-dvh bg-obsidian text-ivory flex flex-col">
      <header className="sticky top-0 z-30 bg-obsidian/92 backdrop-blur-md border-b border-line pt-safe">
        <div className="max-w-lg mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <MBLogo size="sm" />
          <span className="text-[11px] font-bold text-gold bg-gold/12 border border-gold/35 px-3 py-1.5 rounded-xl whitespace-nowrap">
            حجز موعد أونلاين
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-5">
        <div className="space-y-1">
          <h1 className="font-display font-extrabold text-xl text-ivory">
            احجز موعدك في {settings.salonName || 'صالون مصطفى بولاد'}
          </h1>
          <p className="text-xs text-ivory/60 leading-relaxed">
            اختر اليوم والوقت المناسبين وأرسل طلب الحجز مباشرة عبر واتساب.
          </p>
        </div>

        {!ownerPhone && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-orange-500/12 border border-orange-500/35 text-xs text-orange-200 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-orange-300" />
            <span>
              تنبيه: لم يتم ضبط رقم واتساب صاحب المحل في الإعدادات بعد. عند تأكيد الحجز سيفتح واتساب مع رسالة جاهزة لتختار المحادثة.
            </span>
          </div>
        )}

        {submittedInfo ? (
          <section className="bg-surface border border-gold/45 rounded-2xl p-5 space-y-4 animate-sheet-up">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              </div>
              <h2 className="font-display font-extrabold text-lg text-ivory">
                تم تجهيز طلب الحجز!
              </h2>
              <p className="text-xs text-ivory/65 leading-relaxed">
                إذا لم يُفتح واتساب تلقائياً، اضغط على الزر الأخضر أدناه لإرسال تفاصيل حجزك مباشرة إلى صاحب الصالون.
              </p>
            </div>

            <div className="bg-surface-elevated border border-line rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ivory/55">الاسم:</span>
                <span className="font-bold text-ivory">{submittedInfo.customerName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ivory/55">رقم الهاتف:</span>
                <span className="font-bold text-ivory tabular-nums" dir="ltr">
                  {submittedInfo.customerPhone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ivory/55">الخدمة:</span>
                <span className="font-bold text-gold">{SERVICE_LABELS[submittedInfo.service]}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ivory/55">التاريخ:</span>
                <span className="font-bold text-ivory">{formatArabicLongDate(submittedInfo.date)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ivory/55">الوقت:</span>
                <span className="font-bold text-gold tabular-nums">
                  {formatTime12h(submittedInfo.time)}
                </span>
              </div>
            </div>

            <a
              href={submittedInfo.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 rounded-xl bg-[#25D366] text-obsidian font-extrabold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>فتح واتساب وإرسال الحجز</span>
            </a>

            <button
              type="button"
              onClick={() => setSubmittedInfo(null)}
              className="w-full h-11 rounded-xl border border-line bg-surface-elevated text-ivory/80 text-xs font-bold hover:border-gold/40 hover:text-ivory cursor-pointer"
            >
              حجز موعد آخر أو تعديل التفاصيل
            </button>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Customer Name & Phone */}
            <section className="bg-surface border border-line rounded-2xl p-4 space-y-3.5">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-ivory/75 mb-1.5">
                  <User className="w-3.5 h-3.5 text-gold" />
                  <span>الاسم الكامل *</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="مثال: أحمد خليل"
                  className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-ivory/75 mb-1.5">
                  <Phone className="w-3.5 h-3.5 text-gold" />
                  <span>رقم الهاتف *</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="03 123 456"
                  className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-ivory/75 mb-1.5">
                  <Scissors className="w-3.5 h-3.5 text-gold" />
                  <span>نوع الخدمة *</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SERVICE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setService(opt.value)}
                      className={`h-11 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        service === opt.value
                          ? 'bg-gold border-gold text-obsidian'
                          : 'bg-surface-elevated border-line text-ivory/80 hover:border-gold/40'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 30-day Horizontal Calendar Strip */}
            <section className="bg-surface border border-line rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-ivory">
                  <CalendarDays className="w-4 h-4 text-gold" />
                  <span>اختر اليوم (30 يوماً)</span>
                </div>
                <span className="text-[11px] font-semibold text-gold">
                  {formatArabicFullDate(selectedDate)}
                </span>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                {days.map((day) => {
                  const active = day.dateStr === selectedDate;
                  return (
                    <button
                      key={day.dateStr}
                      type="button"
                      onClick={() => handleSelectDate(day.dateStr)}
                      className={`shrink-0 w-[60px] py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-gold border-gold text-obsidian'
                          : day.isToday
                          ? 'bg-surface-elevated border-gold/55 text-ivory'
                          : 'bg-surface-elevated border-line text-ivory/75 hover:border-gold/35'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-semibold ${
                          active ? 'text-obsidian/80' : 'text-ivory/55'
                        }`}
                      >
                        {day.weekdayShort}
                      </span>
                      <span className="font-display font-extrabold text-lg leading-none tabular-nums">
                        {day.dayNumber}
                      </span>
                      <span
                        className={`text-[9px] font-bold leading-none ${
                          active ? 'text-obsidian/75' : 'text-ivory/45'
                        }`}
                      >
                        {day.monthShort}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Auto-generated 30-minute Time Slots */}
            <section className="bg-surface border border-line rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-ivory">
                  <Clock className="w-4 h-4 text-gold" />
                  <span>اختر الوقت المتاح</span>
                </div>
                <span className="text-[11px] font-semibold text-ivory/55 tabular-nums">
                  {formatTime12h(workingHours.openTime)} — {formatTime12h(workingHours.closeTime)}
                </span>
              </div>

              {timeSlots.length === 0 ? (
                <p className="text-xs text-ivory/55 text-center py-4">
                  يرجى ضبط ساعات العمل من صفحة الإعدادات لتوليد الأوقات المتاحة.
                </p>
              ) : (
                <>
                  {selectedDate === todayStr && !firstAvailableSlot && (
                    <p className="text-xs text-orange-300 bg-orange-500/12 border border-orange-500/35 rounded-xl px-3 py-2">
                      انتهت أوقات العمل المتاحة لليوم، يرجى اختيار يوم آخر من التقويم أعلاه.
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {timeSlots.map((slot) => {
                      const disabled = isSlotPast(slot, selectedDate);
                      const active = !disabled && effectiveTime === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setSelectedTime(slot);
                            setFormError('');
                          }}
                          className={`h-11 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                            disabled
                              ? 'bg-surface-elevated/35 border-line/40 text-ivory/25 cursor-not-allowed line-through'
                              : active
                              ? 'bg-gold border-gold text-obsidian cursor-pointer'
                              : 'bg-surface-elevated border-line text-ivory/85 hover:border-gold/45 cursor-pointer'
                          }`}
                        >
                          {formatTime12h(slot)}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {formError && (
              <p className="text-xs text-red-400 font-semibold text-center">{formError}</p>
            )}

            <button
              type="submit"
              className="w-full h-13 rounded-2xl bg-gold text-obsidian font-display font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover active:scale-[0.99] transition-all cursor-pointer shadow-[0_8px_24px_rgba(212,175,55,0.22)]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>تأكيد الحجز</span>
            </button>
          </form>
        )}

        <footer className="pt-2 pb-4 text-center">
          <p className="text-[11px] font-medium text-ivory/35">
            نظام إدارة صالون مصطفى بولاد - MB
          </p>
        </footer>
      </main>
    </div>
  );
};
