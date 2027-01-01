import React, { useMemo, useState } from 'react';
import {
  Phone,
  MessageCircle,
  Check,
  Plus,
  Clock,
  Scissors,
  AlertCircle,
  Edit3,
  Trash2,
  RotateCcw,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  LogOut,
  BellRing,
  Copy,
  ExternalLink,
  CalendarClock,
  ArrowRight,
} from 'lucide-react';
import type { Appointment, Currency, SalonSettings, SavedCustomer, ServiceType } from '../types';
import { SERVICE_LABELS, SERVICE_OPTIONS } from '../defaults';
import {
  addMinutesToTime,
  buildCustomerBookingLinkUrl,
  buildCustomerBookingShareWhatsAppUrl,
  buildCustomerBookingWhatsAppUrl,
  buildRescheduleWhatsAppUrl,
  formatArabicFullDate,
  formatArabicLongDate,
  formatMoney,
  formatTime12h,
  generateMonthDays,
  generateTimeSlots,
  getCurrentTimeStr,
  getOutsideWhatsAppUrl,
  getReminderWhatsAppUrl,
  getTodayDateStr,
  normalizePhoneForWhatsApp,
  sanitizeTelHref,
  timeToMinutes,
} from '../utils/format';
import { copyTextToClipboard } from '../utils/alerts';
import { getOwnerWhatsAppPhone, getWorkingHours } from '../utils/storage';
import { BottomSheet } from '../components/BottomSheet';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ManualTimePicker } from '../components/ManualTimePicker';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { WhatsAppCallButton } from '../components/WhatsAppCallButton';

interface AppointmentsViewProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  appointments: Appointment[];
  customers: SavedCustomer[];
  settings: SalonSettings;
  onAddAppointment: (data: {
    customerName: string;
    phone: string;
    date: string;
    time: string;
    service: ServiceType;
    notes?: string;
  }) => void;
  onUpdateAppointment: (id: string, patch: Partial<Appointment>) => void;
  onCompleteAppointment: (id: string, amount: number, currency: Currency) => void;
  onRestoreAppointment: (id: string) => void;
  onDeleteAppointment: (id: string) => void;
  onDelayPending15Min: (dateStr: string) => void;
  prefillCustomer?: { name: string; phone: string } | null;
  onClearPrefillCustomer?: () => void;
  onNotify?: (message: string, tone?: 'gold' | 'green' | 'amber' | 'red') => void;
}

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({
  selectedDate,
  onSelectDate,
  appointments,
  customers,
  settings,
  onAddAppointment,
  onUpdateAppointment,
  onCompleteAppointment,
  onRestoreAppointment,
  onDeleteAppointment,
  onDelayPending15Min,
  prefillCustomer,
  onClearPrefillCustomer,
  onNotify,
}) => {
  const days = useMemo(() => generateMonthDays(30), []);

  // Dismissible install notice on Home (full permanent button lives in Settings)
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('mb_install_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleDismissInstall = () => {
    setInstallDismissed(true);
    try {
      sessionStorage.setItem('mb_install_banner_dismissed', '1');
    } catch {
      // ignore
    }
  };

  // Day counts map for calendar strip
  const countByDate = useMemo(() => {
    const map: Record<string, { total: number; pending: number }> = {};
    for (const a of appointments) {
      if (!map[a.date]) map[a.date] = { total: 0, pending: 0 };
      map[a.date].total += 1;
      if (a.status === 'pending') map[a.date].pending += 1;
    }
    return map;
  }, [appointments]);

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedDate]
  );

  const pendingList = useMemo(
    () => dayAppointments.filter((a) => a.status === 'pending'),
    [dayAppointments]
  );
  const completedList = useMemo(
    () => dayAppointments.filter((a) => a.status === 'completed'),
    [dayAppointments]
  );

  const nextAppointment = pendingList[0] ?? null;
  const waitingRest = pendingList.slice(1);

  // Add / Edit Appointment modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(selectedDate);
  const [time, setTime] = useState(getCurrentTimeStr());
  const [service, setService] = useState<ServiceType>('hair');
  const [notes, setNotes] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [formError, setFormError] = useState('');

  // Reschedule / Delay modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(selectedDate);
  const [rescheduleTime, setRescheduleTime] = useState('12:00');
  const [rescheduleSavedInfo, setRescheduleSavedInfo] = useState<{
    name: string;
    phone: string;
    newTime: string;
    newDate: string;
  } | null>(null);

  // Complete / Edit Payment modal state
  const [payTarget, setPayTarget] = useState<Appointment | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payCurrency, setPayCurrency] = useState<Currency>(settings.defaultCurrency);

  // Delete confirm state
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null);

  // Completed section toggle
  const [completedOpen, setCompletedOpen] = useState(true);

  // Quick WhatsApp booking modal state
  const [quickWaOpen, setQuickWaOpen] = useState(false);
  const [quickWaName, setQuickWaName] = useState('');
  const [quickWaTime, setQuickWaTime] = useState(getCurrentTimeStr());

  const openQuickWaModal = () => {
    setQuickWaName('');
    setQuickWaTime(getCurrentTimeStr());
    setQuickWaOpen(true);
  };

  const cleanQuickWaName = quickWaName.trim();
  const quickWaMessage = cleanQuickWaName
    ? `مرحباً ${cleanQuickWaName}، تم حجز موعدك في ${settings.salonName || 'صالون مصطفى بولاد'} يوم ${formatArabicLongDate(selectedDate)} الساعة ${formatTime12h(quickWaTime)}. ننتظرك!`
    : `مرحباً، تم حجز موعدك في ${settings.salonName || 'صالون مصطفى بولاد'} يوم ${formatArabicLongDate(selectedDate)} الساعة ${formatTime12h(quickWaTime)}. ننتظرك!`;
  const quickWaUrl = `https://wa.me/?text=${encodeURIComponent(quickWaMessage)}`;

  // 3-button row: Copy link, Share link, & Time Slots Schedule modal
  const bookingLinkUrl = buildCustomerBookingLinkUrl();
  const bookingShareUrl = buildCustomerBookingShareWhatsAppUrl(settings.salonName);
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [slotsWorkingHours, setSlotsWorkingHours] = useState(() => getWorkingHours());
  const [quickSlotTime, setQuickSlotTime] = useState<string | null>(null);
  const [slotCustName, setSlotCustName] = useState('');
  const [slotCustPhone, setSlotCustPhone] = useState('');
  const [slotService, setSlotService] = useState<ServiceType>('hair');
  const [slotError, setSlotError] = useState('');
  const [slotBookedInfo, setSlotBookedInfo] = useState<{
    name: string;
    phone: string;
    time: string;
    service: ServiceType;
    waUrl: string;
  } | null>(null);
  const [copiedInline, setCopiedInline] = useState(false);

  const scheduleSlots = useMemo(
    () => generateTimeSlots(slotsWorkingHours.openTime, slotsWorkingHours.closeTime, 30),
    [slotsWorkingHours.openTime, slotsWorkingHours.closeTime]
  );

  const openSlotsModal = () => {
    setSlotsWorkingHours(getWorkingHours());
    setQuickSlotTime(null);
    setSlotBookedInfo(null);
    setSlotError('');
    setSlotsOpen(true);
  };

  const handleCopyBookingLink = async () => {
    const copied = await copyTextToClipboard(bookingLinkUrl);
    if (copied) {
      setCopiedInline(true);
      window.setTimeout(() => setCopiedInline(false), 1800);
    }
    onNotify?.(
      copied
        ? 'تم نسخ رابط حجز العملاء (/?book=true) بنجاح'
        : `تعذر النسخ التلقائي، الرابط: ${bookingLinkUrl}`,
      copied ? 'green' : 'amber'
    );
  };

  const openQuickSlotBooking = (slotTime: string) => {
    setQuickSlotTime(slotTime);
    setSlotCustName('');
    setSlotCustPhone('');
    setSlotService('hair');
    setSlotError('');
    setSlotBookedInfo(null);
  };

  const handleConfirmQuickSlotBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSlotTime) return;
    const cleanName = slotCustName.trim();
    const cleanPhone = slotCustPhone.trim();
    if (!cleanName) {
      setSlotError('يرجى إدخال اسم الزبون');
      return;
    }

    onAddAppointment({
      customerName: cleanName,
      phone: cleanPhone,
      date: selectedDate,
      time: quickSlotTime,
      service: slotService,
    });

    const ownerPhone =
      getOwnerWhatsAppPhone() ||
      (settings.salonPhone?.trim()
        ? normalizePhoneForWhatsApp(settings.salonPhone, settings.countryCode)
        : '');

    const waUrl = buildCustomerBookingWhatsAppUrl({
      ownerPhone,
      customerName: cleanName,
      customerPhone: cleanPhone || 'غير مضاف',
      service: slotService,
      date: selectedDate,
      time: quickSlotTime,
      salonName: settings.salonName || 'صالون مصطفى بولاد (MB Barber)',
    });

    setSlotBookedInfo({
      name: cleanName,
      phone: cleanPhone,
      time: quickSlotTime,
      service: slotService,
      waUrl,
    });

    try {
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // Fallback link is shown in confirmation card
    }
  };

  // Open prefilled modal when triggered from CustomersView
  React.useEffect(() => {
    if (!prefillCustomer) return;
    setEditingId(null);
    setCustomerName(prefillCustomer.name);
    setPhone(prefillCustomer.phone);
    setDate(selectedDate);
    setTime(getCurrentTimeStr());
    setService('hair');
    setNotes('');
    setFormError('');
    setFormOpen(true);
    onClearPrefillCustomer?.();
  }, [prefillCustomer, selectedDate, onClearPrefillCustomer]);

  const openNewForm = () => {
    setEditingId(null);
    setCustomerName('');
    setPhone('');
    setDate(selectedDate);
    setTime(getCurrentTimeStr());
    setService('hair');
    setNotes('');
    setFormError('');
    setShowSuggestions(false);
    setFormOpen(true);
  };

  const openEditForm = (appt: Appointment) => {
    setEditingId(appt.id);
    setCustomerName(appt.customerName);
    setPhone(appt.phone);
    setDate(appt.date);
    setTime(appt.time);
    setService(appt.service);
    setNotes(appt.notes || '');
    setFormError('');
    setShowSuggestions(false);
    setFormOpen(true);
  };

  const openRescheduleModal = (appt: Appointment) => {
    setRescheduleTarget(appt);
    setRescheduleDate(appt.date);
    setRescheduleTime(appt.time);
    setRescheduleSavedInfo(null);
  };

  const openCompleteModal = (appt: Appointment) => {
    setPayTarget(appt);
    setPayAmount(appt.paidAmount != null && appt.paidAmount > 0 ? String(appt.paidAmount) : '');
    setPayCurrency(appt.paidCurrency || settings.defaultCurrency);
  };

  // Smart autocomplete suggestions
  const suggestions = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 6);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '___')
      )
      .slice(0, 6);
  }, [customers, customerName]);

  // Duplicate time collision check for Add/Edit
  const conflictingAppointment = useMemo(() => {
    if (!date || !time) return null;
    return (
      appointments.find(
        (a) =>
          a.id !== editingId &&
          a.status === 'pending' &&
          a.date === date &&
          a.time === time
      ) ?? null
    );
  }, [appointments, date, time, editingId]);

  // Duplicate time collision check for Reschedule
  const rescheduleConflict = useMemo(() => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) return null;
    return (
      appointments.find(
        (a) =>
          a.id !== rescheduleTarget.id &&
          a.status === 'pending' &&
          a.date === rescheduleDate &&
          a.time === rescheduleTime
      ) ?? null
    );
  }, [appointments, rescheduleTarget, rescheduleDate, rescheduleTime]);

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    if (!cleanName) {
      setFormError('يرجى إدخال اسم الزبون');
      return;
    }
    if (!date || !time) {
      setFormError('يرجى اختيار التاريخ والوقت');
      return;
    }
    if (conflictingAppointment) {
      setFormError(
        `يوجد موعد محجوز مسبقاً الساعة ${formatTime12h(time)} باسم "${conflictingAppointment.customerName}". اختر وقتاً آخر.`
      );
      return;
    }

    if (editingId) {
      onUpdateAppointment(editingId, {
        customerName: cleanName,
        phone: cleanPhone,
        date,
        time,
        service,
        notes: notes.trim(),
      });
    } else {
      onAddAppointment({
        customerName: cleanName,
        phone: cleanPhone,
        date,
        time,
        service,
        notes: notes.trim(),
      });
    }
    onSelectDate(date);
    setFormOpen(false);
  };

  const handleSaveReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || rescheduleConflict) return;

    onUpdateAppointment(rescheduleTarget.id, {
      date: rescheduleDate,
      time: rescheduleTime,
    });
    onSelectDate(rescheduleDate);

    setRescheduleSavedInfo({
      name: rescheduleTarget.customerName,
      phone: rescheduleTarget.phone,
      newTime: rescheduleTime,
      newDate: rescheduleDate,
    });
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const num = Number(payAmount);
    const amount = Number.isFinite(num) && num >= 0 ? num : 0;
    if (payTarget.status === 'completed') {
      onUpdateAppointment(payTarget.id, {
        paidAmount: amount,
        paidCurrency: payCurrency,
      });
    } else {
      onCompleteAppointment(payTarget.id, amount, payCurrency);
    }
    setPayTarget(null);
  };

  const todayStr = getTodayDateStr();
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  const renderSoonBadge = (appt: Appointment) => {
    if (appt.status !== 'pending' || appt.date !== todayStr) return null;
    const apptMin = timeToMinutes(appt.time);
    if (apptMin < 0) return null;
    const diff = apptMin - nowMinutes;
    if (diff < -15 || diff > 10) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gold/18 border border-gold/45 text-gold text-[10px] font-bold tabular-nums shrink-0">
        <BellRing className="w-3 h-3" />
        <span>{diff > 0 ? `بعد ${diff} د` : 'الآن'}</span>
      </span>
    );
  };

  const renderFiveActions = (appt: Appointment) => (
    <div className="space-y-2">
      <div className="grid grid-cols-5 gap-1.5">
        {/* 1. WhatsApp Call (Long press = regular tel: fallback) */}
        <WhatsAppCallButton
          phone={appt.phone}
          countryCode={settings.countryCode}
          ariaLabel={`اتصال واتساب مع ${appt.customerName} (اضغط مطوّلاً للاتصال العادي)`}
        />

        {/* 2. WhatsApp 10-minute Reminder (always active; opens contact picker if no phone) */}
        <a
          href={getReminderWhatsAppUrl(appt, settings)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`تذكير واتساب ${appt.customerName}`}
          title="رسالة تذكير عبر واتساب"
          className="h-11 rounded-xl border bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 flex items-center justify-center transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
        </a>

        {/* 3. Reschedule / Delay */}
        <button
          type="button"
          onClick={() => openRescheduleModal(appt)}
          aria-label={`تأجيل موعد ${appt.customerName}`}
          title="تأجيل الموعد"
          className="h-11 rounded-xl border border-amber-500/35 bg-amber-500/12 text-amber-300 flex items-center justify-center hover:bg-amber-500/25 transition-colors cursor-pointer"
        >
          <Clock className="w-4 h-4" />
        </button>

        {/* 4. Complete / Check-off */}
        <button
          type="button"
          onClick={() => openCompleteModal(appt)}
          aria-label={`إنجاز موعد ${appt.customerName}`}
          title="إنجاز وشطب"
          className="h-11 rounded-xl bg-gold text-obsidian flex items-center justify-center hover:bg-gold-hover transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" strokeWidth={2.8} />
        </button>

        {/* 5. Delete */}
        <button
          type="button"
          onClick={() => setDeleteTarget(appt)}
          aria-label={`حذف موعد ${appt.customerName}`}
          title="حذف الموعد"
          className="h-11 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 flex items-center justify-center hover:bg-red-500/20 transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Direct "Outside the Salon" WhatsApp quick message */}
      <a
        href={getOutsideWhatsAppUrl(appt, settings)}
        target="_blank"
        rel="noopener noreferrer"
        className={`w-full h-9 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
          appt.phone
            ? 'bg-orange-500/12 border-orange-500/35 text-orange-300 hover:bg-orange-500/22'
            : 'bg-surface-elevated/40 border-line/40 text-ivory/25 pointer-events-none'
        }`}
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>إرسال رسالة «خارج الصالون» عبر واتساب</span>
      </a>
    </div>
  );

  return (
    <div className="space-y-4 pb-16">
      {/* Optional dismissible install prompt */}
      {!installDismissed && (
        <PWAInstallButton
          variant="card"
          dismissible
          onDismiss={handleDismissInstall}
        />
      )}

      {/* 30-day horizontal calendar strip */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2 text-xs text-ivory/70 font-semibold">
            <CalendarDays className="w-4 h-4 text-gold" />
            <span>{formatArabicFullDate(selectedDate)}</span>
          </div>
          <span className="text-[11px] text-ivory/50 tabular-nums">
            {pendingList.length} بانتظار • {completedList.length} منجز
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
          {days.map((day) => {
            const active = day.dateStr === selectedDate;
            const info = countByDate[day.dateStr];
            const total = info?.total ?? 0;

            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => onSelectDate(day.dateStr)}
                className={`shrink-0 w-[56px] py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-gold border-gold text-obsidian'
                    : day.isToday
                    ? 'bg-surface border-gold/55 text-ivory'
                    : 'bg-surface border-line text-ivory/75 hover:border-gold/35'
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
                  className={`text-[10px] font-bold tabular-nums min-h-[14px] leading-[14px] px-1.5 rounded-md ${
                    total === 0
                      ? 'opacity-0'
                      : active
                      ? 'bg-obsidian/15 text-obsidian'
                      : 'bg-gold/15 text-gold'
                  }`}
                >
                  {total > 0 ? total : '0'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Actions Row: Copy Customer Link, Share via WhatsApp, Time Slots Schedule */}
      <section className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleCopyBookingLink}
          className="h-12 px-1.5 rounded-xl border border-gold/40 bg-gold/12 text-gold text-[11px] font-bold flex flex-col items-center justify-center gap-1 hover:bg-gold hover:text-obsidian transition-colors cursor-pointer leading-none"
        >
          <Copy className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-full">{copiedInline ? 'تم النسخ!' : 'نسخ رابط العملاء'}</span>
        </button>

        <a
          href={bookingShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-12 px-1.5 rounded-xl border border-[#25D366]/45 bg-[#25D366]/14 text-[#25D366] text-[11px] font-bold flex flex-col items-center justify-center gap-1 hover:bg-[#25D366]/24 transition-colors leading-none"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-full">مشاركة عبر واتساب</span>
        </a>

        <button
          type="button"
          onClick={openSlotsModal}
          className="h-12 px-1.5 rounded-xl border border-line bg-surface text-ivory text-[11px] font-bold flex flex-col items-center justify-center gap-1 hover:border-gold/45 hover:text-gold transition-colors cursor-pointer leading-none"
        >
          <CalendarClock className="w-3.5 h-3.5 text-gold shrink-0" />
          <span className="truncate max-w-full">جدول الأوقات</span>
        </button>
      </section>

      {/* Delay 15 min action when outside shop */}
      {settings.presence === 'outside' && pendingList.length > 0 && (
        <div className="bg-orange-500/12 border border-orange-500/35 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-orange-300">أنت الآن خارج المحل</p>
            <p className="text-[11px] text-ivory/65 mt-0.5">
              يمكنك تأخير جميع المواعيد المتبقية لليوم بضغطة واحدة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDelayPending15Min(selectedDate)}
            className="h-11 px-3 rounded-xl bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 hover:bg-orange-400 transition-colors cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تأخير مواعيد اليوم 15 دقيقة</span>
          </button>
        </div>
      )}

      {/* Hero Card: Next Appointment Now */}
      {nextAppointment ? (
        <section className="bg-surface border border-gold/55 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold text-gold tracking-wide">
                الموعد القادم الآن
              </span>
              {renderSoonBadge(nextAppointment)}
            </div>
            <div className="flex items-center gap-1.5 text-sm font-display font-extrabold text-ivory tabular-nums">
              <Clock className="w-4 h-4 text-gold" />
              <span>{formatTime12h(nextAppointment.time)}</span>
            </div>
          </div>

          <div className="flex items-start justify-between gap-3 mb-3.5">
            <button
              type="button"
              onClick={() => openEditForm(nextAppointment)}
              className="min-w-0 flex-1 text-right cursor-pointer"
            >
              <h2 className="font-display font-extrabold text-xl text-ivory truncate">
                {nextAppointment.customerName}
              </h2>
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-ivory/65">
                <span className="flex items-center gap-1">
                  <Scissors className="w-3.5 h-3.5 text-gold/80" />
                  {SERVICE_LABELS[nextAppointment.service]}
                </span>
                {nextAppointment.phone && (
                  <span className="tabular-nums" dir="ltr">
                    {nextAppointment.phone}
                  </span>
                )}
              </div>
              {nextAppointment.notes && (
                <p className="text-xs text-ivory/50 mt-1.5">{nextAppointment.notes}</p>
              )}
            </button>

            <button
              type="button"
              onClick={() => openEditForm(nextAppointment)}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-ivory/55 hover:text-gold hover:bg-surface-elevated cursor-pointer shrink-0"
              aria-label="تعديل بيانات الموعد"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>

          {/* 5 Organized Direct Action Buttons */}
          {renderFiveActions(nextAppointment)}
        </section>
      ) : (
        <section className="bg-surface border border-line rounded-2xl p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-gold/12 border border-gold/30 flex items-center justify-center mx-auto mb-3">
            <Scissors className="w-6 h-6 text-gold" />
          </div>
          <p className="font-display font-bold text-base text-ivory">
            {completedList.length > 0
              ? 'أنجزت جميع مواعيد هذا اليوم!'
              : 'لا توجد مواعيد منتظرة في هذا اليوم'}
          </p>
          <p className="text-xs text-ivory/55 mt-1 mb-4">
            اضغط على زر (+) لإضافة حجز جديد بسرعة.
          </p>
          <button
            type="button"
            onClick={openQuickWaModal}
            className="h-11 px-5 rounded-xl bg-gold text-obsidian text-xs font-bold inline-flex items-center gap-1.5 hover:bg-gold-hover cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>حجز موعد عبر واتساب</span>
          </button>
        </section>
      )}

      {/* Remaining Waiting Queue */}
      {waitingRest.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="font-display font-bold text-sm text-ivory/85 px-0.5">
            قائمة الانتظار ({waitingRest.length})
          </h3>
          {waitingRest.map((appt) => (
            <div
              key={appt.id}
              className="bg-surface border border-line rounded-2xl p-3.5 space-y-3"
            >
              <button
                type="button"
                onClick={() => openEditForm(appt)}
                className="w-full flex items-start justify-between gap-2 text-right cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-display font-bold text-base text-ivory truncate">
                    {appt.customerName}
                  </div>
                  <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-0.5 text-xs text-ivory/55">
                    <span>{SERVICE_LABELS[appt.service]}</span>
                    {appt.phone && (
                      <span className="tabular-nums" dir="ltr">
                        {appt.phone}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0 mt-0.5">
                  <span className="text-xs font-display font-extrabold text-gold tabular-nums">
                    {formatTime12h(appt.time)}
                  </span>
                  {renderSoonBadge(appt)}
                </div>
              </button>

              {/* 5 Organized Action Buttons in One Row */}
              {renderFiveActions(appt)}
            </div>
          ))}
        </section>
      )}

      {/* Completed Appointments Section */}
      {completedList.length > 0 && (
        <section className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => setCompletedOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-0.5 py-1 text-sm font-display font-bold text-ivory/65 hover:text-ivory cursor-pointer"
          >
            <span>المواعيد المنجزة ({completedList.length})</span>
            {completedOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {completedOpen && (
            <div className="space-y-2">
              {completedList.map((appt) => (
                <div
                  key={appt.id}
                  className="bg-surface/65 border border-line/80 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-sm text-ivory/60 line-through truncate">
                        {appt.customerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[11px] text-ivory/45">
                      <span className="tabular-nums">{formatTime12h(appt.time)}</span>
                      <span>{SERVICE_LABELS[appt.service]}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openCompleteModal(appt)}
                      className="h-10 px-3 rounded-xl bg-surface-elevated border border-gold/30 text-gold text-xs font-bold tabular-nums hover:border-gold cursor-pointer"
                    >
                      {formatMoney(appt.paidAmount ?? 0, appt.paidCurrency ?? 'USD')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestoreAppointment(appt.id)}
                      aria-label="إرجاع للانتظار"
                      className="w-10 h-10 rounded-xl bg-surface-elevated border border-line text-ivory/55 flex items-center justify-center hover:text-gold hover:border-gold/40 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Floating Add Button */}
      <button
        type="button"
        onClick={openNewForm}
        aria-label="إضافة موعد جديد"
        className="fixed bottom-24 left-4 z-30 w-14 h-14 rounded-2xl bg-gold text-obsidian flex items-center justify-center shadow-[0_8px_24px_rgba(212,175,55,0.3)] hover:bg-gold-hover active:scale-95 transition-all cursor-pointer"
      >
        <Plus className="w-7 h-7" strokeWidth={2.5} />
      </button>

      {/* Add / Edit Appointment Sheet with Manual Numeric Time Picker */}
      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'تعديل الموعد' : 'إضافة موعد جديد'}
        subtitle="أدخل الوقت بالأرقام مباشرة لتسريع الحجز"
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          {/* Customer Name with Autocomplete */}
          <div className="relative">
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              اسم الزبون *
            </label>
            <input
              type="text"
              value={customerName}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="مثال: أحمد خليل"
              className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
              required
            />

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute z-20 right-0 left-0 top-full mt-1.5 bg-surface-elevated border border-gold/35 rounded-xl overflow-hidden shadow-xl max-h-48 overflow-y-auto">
                {suggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setCustomerName(c.name);
                      if (c.phone) setPhone(c.phone);
                      setShowSuggestions(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-right hover:bg-gold/15 border-b border-line/60 last:border-b-0 cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-ivory">{c.name}</span>
                    {c.phone && (
                      <span className="text-xs text-ivory/55 tabular-nums" dir="ltr">
                        {c.phone}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Phone + Fallback Regular Call */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-ivory/75">
                رقم الهاتف (واتساب واتصال)
              </label>
              {phone.trim() && (
                <a
                  href={sanitizeTelHref(phone)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-gold hover:text-gold-hover"
                >
                  <Phone className="w-3 h-3" />
                  <span>اتصال هاتفي عادي (بديل)</span>
                </a>
              )}
            </div>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="03 123 456"
              className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums placeholder:text-ivory/30 focus:border-gold focus:outline-none"
            />
          </div>

          {/* Date */}
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">التاريخ *</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-12 px-3 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
              required
            />
          </div>

          {/* Custom Fast Manual Time Picker */}
          <ManualTimePicker
            label="وقت الموعد (إدخال يدوي سريع) *"
            value={time}
            onChange={setTime}
          />

          {/* Smart duplicate-time warning */}
          {conflictingAppointment && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/12 border border-red-500/35 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                تنبيه: يوجد موعد محجوز في نفس الوقت الساعة{' '}
                <strong className="tabular-nums">{formatTime12h(time)}</strong> باسم{' '}
                <strong>{conflictingAppointment.customerName}</strong>.
              </span>
            </div>
          )}

          {/* Service Type */}
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">نوع الخدمة</label>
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

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">ملاحظة (اختياري)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: تخفيف خفيف، ماكينة رقم 2..."
              className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
            />
          </div>

          {formError && <p className="text-xs text-red-400 font-medium">{formError}</p>}

          <div className="flex gap-2.5 pt-1">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  const found = appointments.find((a) => a.id === editingId);
                  if (found) {
                    setFormOpen(false);
                    setDeleteTarget(found);
                  }
                }}
                className="h-12 px-4 rounded-xl border border-red-500/35 bg-red-500/12 text-red-300 font-bold text-xs hover:bg-red-500/20 cursor-pointer"
              >
                حذف
              </button>
            )}
            <button
              type="submit"
              disabled={Boolean(conflictingAppointment)}
              className="flex-1 h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover disabled:opacity-45 cursor-pointer"
            >
              {editingId ? 'حفظ التعديلات' : 'تأكيد الحجز'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Reschedule / Delay Modal */}
      <BottomSheet
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          setRescheduleTarget(null);
          setRescheduleSavedInfo(null);
        }}
        title={rescheduleTarget ? `تأجيل موعد ${rescheduleTarget.customerName}` : 'تأجيل الموعد'}
        subtitle={
          rescheduleSavedInfo
            ? 'تم تعديل الوقت وترتيب القائمة تلقائياً'
            : 'عدّل الساعة والدقيقة يدوياً أو استخدم أزرار الزيادة السريعة'
        }
      >
        {rescheduleSavedInfo ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-center space-y-1">
              <p className="text-sm font-bold text-emerald-300">
                تم تحديث موعد {rescheduleSavedInfo.name}
              </p>
              <p className="text-base font-display font-extrabold text-ivory tabular-nums">
                {formatTime12h(rescheduleSavedInfo.newTime)} • {rescheduleSavedInfo.newDate}
              </p>
            </div>

            {rescheduleSavedInfo.phone && (
              <a
                href={buildRescheduleWhatsAppUrl(
                  rescheduleSavedInfo.phone,
                  rescheduleSavedInfo.name,
                  rescheduleSavedInfo.newTime,
                  settings
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setRescheduleTarget(null);
                  setRescheduleSavedInfo(null);
                }}
                className="w-full h-12 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-500 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>إرسال الوقت الجديد عبر واتساب</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setRescheduleTarget(null);
                setRescheduleSavedInfo(null);
              }}
              className="w-full h-11 rounded-xl border border-line bg-surface-elevated text-ivory/85 text-xs font-bold hover:text-ivory cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveReschedule} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ivory/75 mb-1.5">التاريخ</label>
              <input
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full h-12 px-3 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
                required
              />
            </div>

            <ManualTimePicker
              label="الوقت الجديد (إدخال يدوي)"
              value={rescheduleTime}
              onChange={setRescheduleTime}
            />

            {/* Quick increment buttons */}
            <div>
              <p className="text-[11px] font-semibold text-ivory/55 mb-2">زيادة سريعة:</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTime((prev) => addMinutesToTime(prev, 15))}
                  className="h-11 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-extrabold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
                >
                  +15 د
                </button>
                <button
                  type="button"
                  onClick={() => setRescheduleTime((prev) => addMinutesToTime(prev, 30))}
                  className="h-11 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-extrabold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
                >
                  +30 د
                </button>
                <button
                  type="button"
                  onClick={() => setRescheduleTime((prev) => addMinutesToTime(prev, 60))}
                  className="h-11 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-extrabold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
                >
                  +1 س
                </button>
              </div>
            </div>

            {rescheduleConflict && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/12 border border-red-500/35 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  هذا التوقيت محجوز باسم <strong>{rescheduleConflict.customerName}</strong>. اختر وقتاً آخر.
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(rescheduleConflict)}
              className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover disabled:opacity-45 cursor-pointer"
            >
              حفظ الوقت الجديد
            </button>
          </form>
        )}
      </BottomSheet>

      {/* Complete / Payment Modal */}
      <BottomSheet
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget?.status === 'completed' ? 'تعديل المبلغ المقبوض' : 'إنجاز الموعد وتسجيل الدفعة'}
        subtitle={
          payTarget ? `${payTarget.customerName} • ${SERVICE_LABELS[payTarget.service]}` : undefined
        }
      >
        <form onSubmit={handleConfirmPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">العملة</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayCurrency('USD')}
                className={`h-12 rounded-xl border font-bold text-sm transition-colors cursor-pointer ${
                  payCurrency === 'USD'
                    ? 'bg-gold border-gold text-obsidian'
                    : 'bg-surface-elevated border-line text-ivory/80'
                }`}
              >
                دولار ($)
              </button>
              <button
                type="button"
                onClick={() => setPayCurrency('LBP')}
                className={`h-12 rounded-xl border font-bold text-sm transition-colors cursor-pointer ${
                  payCurrency === 'LBP'
                    ? 'bg-gold border-gold text-obsidian'
                    : 'bg-surface-elevated border-line text-ivory/80'
                }`}
              >
                ليرة (ل.ل)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              المبلغ المقبوض ({payCurrency === 'USD' ? '$' : 'ل.ل'})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              dir="ltr"
              autoFocus
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={payCurrency === 'USD' ? '10' : '500000'}
              className="w-full h-14 px-4 rounded-xl bg-surface-elevated border border-line text-ivory text-center font-display font-extrabold text-2xl tabular-nums placeholder:text-ivory/25 focus:border-gold focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover cursor-pointer"
          >
            {payTarget?.status === 'completed' ? 'حفظ المبلغ' : 'تأكيد الإنجاز والشطب'}
          </button>
        </form>
      </BottomSheet>

      {/* Quick WhatsApp Booking Modal */}
      <BottomSheet
        open={quickWaOpen}
        onClose={() => setQuickWaOpen(false)}
        title="حجز موعد عبر واتساب"
        subtitle={`التاريخ المحدد: ${formatArabicLongDate(selectedDate)}`}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              اسم الزبون
            </label>
            <input
              type="text"
              value={quickWaName}
              onChange={(e) => setQuickWaName(e.target.value)}
              placeholder="أدخل اسم الزبون..."
              className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
            />
          </div>

          <ManualTimePicker
            label="اختر الساعة / وقت الموعد"
            value={quickWaTime}
            onChange={setQuickWaTime}
          />

          <div className="rounded-xl bg-surface-elevated border border-line p-3.5 space-y-1.5">
            <p className="text-[11px] font-bold text-gold">معاينة رسالة الحجز:</p>
            <p className="text-xs text-ivory/85 leading-relaxed">{quickWaMessage}</p>
          </div>

          <a
            href={quickWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setQuickWaOpen(false)}
            className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>إرسال عبر واتساب</span>
          </a>
        </div>
      </BottomSheet>

      {/* Time Slots Schedule Modal (Booked = Red, Available = Green, Instant Booking + WhatsApp) */}
      <BottomSheet
        open={slotsOpen}
        onClose={() => {
          setSlotsOpen(false);
          setQuickSlotTime(null);
          setSlotBookedInfo(null);
        }}
        title={
          slotBookedInfo
            ? 'تم تسجيل الموعد!'
            : quickSlotTime
            ? `حجز سريع — ${formatTime12h(quickSlotTime)}`
            : 'جدول الأوقات'
        }
        subtitle={`${formatArabicLongDate(selectedDate)} • ${formatTime12h(
          slotsWorkingHours.openTime
        )} — ${formatTime12h(slotsWorkingHours.closeTime)}`}
      >
        {slotBookedInfo ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-center space-y-1.5">
              <p className="text-sm font-bold text-emerald-300">
                تم حفظ موعد {slotBookedInfo.name} بنجاح
              </p>
              <p className="text-base font-display font-extrabold text-ivory tabular-nums">
                {formatTime12h(slotBookedInfo.time)} • {SERVICE_LABELS[slotBookedInfo.service]}
              </p>
              <p className="text-[11px] text-ivory/60">
                اضغط الزر أدناه إذا لم يُفتح واتساب تلقائياً لإرسال التفاصيل إلى رقم صاحب المحل.
              </p>
            </div>

            <a
              href={slotBookedInfo.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 rounded-xl bg-[#25D366] text-obsidian font-extrabold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>إرسال تفاصيل الحجز عبر واتساب</span>
            </a>

            <button
              type="button"
              onClick={() => {
                setSlotBookedInfo(null);
                setQuickSlotTime(null);
              }}
              className="w-full h-11 rounded-xl border border-line bg-surface-elevated text-ivory/85 text-xs font-bold hover:border-gold/40 cursor-pointer"
            >
              العودة إلى جدول الأوقات
            </button>
          </div>
        ) : quickSlotTime ? (
          <form onSubmit={handleConfirmQuickSlotBooking} className="space-y-4">
            <button
              type="button"
              onClick={() => setQuickSlotTime(null)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-gold hover:text-gold-hover cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>تغيير الوقت</span>
            </button>

            <div>
              <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
                اسم الزبون *
              </label>
              <input
                type="text"
                autoFocus
                value={slotCustName}
                onChange={(e) => setSlotCustName(e.target.value)}
                placeholder="مثال: أحمد خليل"
                className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
                رقم الهاتف (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={slotCustPhone}
                onChange={(e) => setSlotCustPhone(e.target.value)}
                placeholder="03 123 456"
                className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums placeholder:text-ivory/30 focus:border-gold focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
                نوع الخدمة (اختياري)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SERVICE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSlotService(opt.value)}
                    className={`h-10 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      slotService === opt.value
                        ? 'bg-gold border-gold text-obsidian'
                        : 'bg-surface-elevated border-line text-ivory/80 hover:border-gold/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {slotError && <p className="text-xs text-red-400 font-semibold">{slotError}</p>}

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>تأكيد الحجز وإرسال عبر واتساب</span>
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            {(() => {
              const bookedCount = scheduleSlots.filter((s) =>
                dayAppointments.some((a) => a.time === s)
              ).length;
              const availableCount = Math.max(0, scheduleSlots.length - bookedCount);
              return (
                <div className="flex items-center justify-between text-xs font-bold px-0.5 tabular-nums">
                  <span className="text-emerald-300 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    متاح ({availableCount})
                  </span>
                  <span className="text-red-300 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                    محجوز ({bookedCount})
                  </span>
                </div>
              );
            })()}

            {scheduleSlots.length === 0 ? (
              <p className="text-xs text-ivory/55 text-center py-6">
                يرجى ضبط وقت فتح وإغلاق المحل من صفحة الإعدادات.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-[58dvh] overflow-y-auto pl-0.5">
                {scheduleSlots.map((slot) => {
                  const matched =
                    dayAppointments.find((a) => a.status === 'pending' && a.time === slot) ??
                    dayAppointments.find((a) => a.time === slot);

                  if (matched) {
                    return (
                      <div
                        key={slot}
                        className="rounded-xl border border-red-500/45 bg-red-500/14 px-3 py-2.5 space-y-1 text-right"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display font-extrabold text-xs text-red-100 tabular-nums">
                            {formatTime12h(slot)}
                          </span>
                          <span className="text-[10px] font-bold text-red-300 bg-red-500/20 px-1.5 py-0.5 rounded-md">
                            محجوز
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-red-200 truncate">
                          {matched.customerName}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => openQuickSlotBooking(slot)}
                      className="rounded-xl border border-emerald-500/45 bg-emerald-500/14 px-3 py-2.5 space-y-1 text-right hover:bg-emerald-500/24 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-extrabold text-xs text-emerald-100 tabular-nums">
                          {formatTime12h(slot)}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded-md">
                          متاح
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-emerald-200/80">
                        اضغط للحجز السريع
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteAppointment(deleteTarget.id);
        }}
        title="حذف الموعد"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف موعد ${deleteTarget.customerName}؟`
            : ''
        }
        confirmText="نعم، حذف"
      />
    </div>
  );
};
