import React, { useMemo, useState } from 'react';
import {
  MessageCircle,
  RotateCcw,
  Edit3,
  CheckCircle2,
  Clock,
  CalendarDays,
} from 'lucide-react';
import type { Appointment, Currency, SalonSettings } from '../types';
import { SERVICE_LABELS } from '../defaults';
import {
  buildDailyReportText,
  computeDaySummary,
  formatArabicLongDate,
  formatMoney,
  formatTime12h,
  getTodayDateStr,
  normalizePhoneForWhatsApp,
} from '../utils/format';
import { BottomSheet } from '../components/BottomSheet';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AccountsViewProps {
  appointments: Appointment[];
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  settings: SalonSettings;
  onUpdatePayment: (id: string, amount: number, currency: Currency) => void;
  onResetAccounts: () => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  appointments,
  selectedDate,
  onSelectDate,
  settings,
  onUpdatePayment,
  onResetAccounts,
}) => {
  const [resetOpen, setResetOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Appointment | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editCurrency, setEditCurrency] = useState<Currency>('USD');

  const daySummary = useMemo(
    () => computeDaySummary(appointments, selectedDate),
    [appointments, selectedDate]
  );

  // Month totals for current month of selectedDate
  const monthPrefix = selectedDate.slice(0, 7);
  const monthTotals = useMemo(() => {
    let usd = 0;
    let lbp = 0;
    let count = 0;
    for (const a of appointments) {
      if (a.status === 'completed' && a.date.startsWith(monthPrefix)) {
        count += 1;
        if (a.paidCurrency === 'LBP') lbp += a.paidAmount || 0;
        else usd += a.paidAmount || 0;
      }
    }
    return { usd, lbp, count };
  }, [appointments, monthPrefix]);

  const fullLongDate = useMemo(() => formatArabicLongDate(selectedDate), [selectedDate]);
  const isToday = selectedDate === getTodayDateStr();

  const reportText = useMemo(
    () => buildDailyReportText(settings.salonName, selectedDate, appointments),
    [settings.salonName, selectedDate, appointments]
  );

  // WhatsApp report URL: sends automatically to saved salon phone, or opens contact chooser if empty
  const salonWaPhone = settings.salonPhone?.trim()
    ? normalizePhoneForWhatsApp(settings.salonPhone, settings.countryCode)
    : '';
  const reportWhatsAppHref = salonWaPhone
    ? `https://wa.me/${encodeURIComponent(salonWaPhone)}?text=${encodeURIComponent(reportText)}`
    : `https://wa.me/?text=${encodeURIComponent(reportText)}`;

  const openEdit = (appt: Appointment) => {
    setEditTarget(appt);
    setEditAmount(String(appt.paidAmount ?? 0));
    setEditCurrency(appt.paidCurrency ?? 'USD');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const val = Number(editAmount);
    onUpdatePayment(editTarget.id, Number.isFinite(val) && val >= 0 ? val : 0, editCurrency);
    setEditTarget(null);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-extrabold text-xl text-ivory">الحسابات والغلة</h2>
          <p className="text-xs text-ivory/55 mt-0.5">
            {isToday ? 'غلة اليوم الحالي وتفاصيل المقبوضات' : 'سجل الغلة للتاريخ المحدد'}
          </p>
        </div>
        {!isToday && (
          <button
            type="button"
            onClick={() => onSelectDate(getTodayDateStr())}
            className="h-10 px-3 rounded-xl border border-gold/45 bg-gold/12 text-xs font-bold text-gold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer shrink-0"
          >
            العودة لليوم
          </button>
        )}
      </div>

      {/* Date switcher */}
      <input
        type="date"
        value={selectedDate}
        onChange={(e) => onSelectDate(e.target.value)}
        aria-label="اختيار تاريخ الغلة"
        className="w-full h-12 px-3.5 rounded-xl bg-surface border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
      />

      {/* Full Inline Daily Register Report Card */}
      <section className="bg-surface border border-gold/45 rounded-2xl p-4 space-y-4">
        {/* Untruncated Full Arabic Date */}
        <div className="flex items-start gap-2.5 pb-3 border-b border-line">
          <CalendarDays className="w-5 h-5 text-gold shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-gold">تقرير غلة اليوم</p>
            <p className="font-display font-extrabold text-base text-ivory leading-snug break-words mt-0.5">
              {fullLongDate}
            </p>
          </div>
        </div>

        {/* Totals USD & LBP */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-surface-elevated border border-line">
            <span className="block text-[11px] text-ivory/55 mb-1">إجمالي الدولار ($)</span>
            <span className="font-display font-extrabold text-2xl text-gold tabular-nums">
              {formatMoney(daySummary.totalUSD, 'USD')}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-elevated border border-line">
            <span className="block text-[11px] text-ivory/55 mb-1">إجمالي الليرة (ل.ل)</span>
            <span className="font-display font-extrabold text-lg text-ivory tabular-nums leading-8 break-words">
              {formatMoney(daySummary.totalLBP, 'LBP')}
            </span>
          </div>
        </div>

        {/* Completed vs Pending counts */}
        <div className="grid grid-cols-2 gap-3 text-xs pt-0.5">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">المنجزين: {daySummary.completedCount}</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-surface-elevated border border-line text-ivory/80 font-bold">
            <Clock className="w-4 h-4 text-gold shrink-0" />
            <span className="tabular-nums">المتبقين: {daySummary.pendingCount}</span>
          </div>
        </div>

        {/* Inline Detailed Completed Customers List */}
        <div className="space-y-2 pt-1 border-t border-line">
          <h3 className="font-display font-bold text-sm text-ivory/90 pt-2">
            الزبائن المنجزين ({daySummary.completed.length})
          </h3>
          {daySummary.completed.length === 0 ? (
            <p className="rounded-xl bg-surface-elevated/60 border border-line p-4 text-center text-xs text-ivory/50">
              لا توجد مبالغ مسجلة لهذا اليوم بعد.
            </p>
          ) : (
            <div className="space-y-2">
              {daySummary.completed
                .slice()
                .sort((a, b) => a.time.localeCompare(b.time))
                .map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-surface-elevated border border-line px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-ivory truncate">
                        {a.customerName}
                      </p>
                      <p className="text-[11px] text-ivory/50 mt-0.5">
                        {SERVICE_LABELS[a.service]} •{' '}
                        <span className="tabular-nums">{formatTime12h(a.time)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="h-10 px-3 rounded-xl bg-surface border border-gold/40 text-gold text-xs font-bold flex items-center gap-1.5 tabular-nums hover:border-gold cursor-pointer shrink-0"
                    >
                      <span>{formatMoney(a.paidAmount ?? 0, a.paidCurrency ?? 'USD')}</span>
                      <Edit3 className="w-3.5 h-3.5 opacity-80" />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Wide Clear Green WhatsApp-Only Send Button */}
        <div className="pt-1 space-y-1.5">
          <a
            href={reportWhatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-13 rounded-xl bg-[#25D366] text-obsidian font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-[#22c35e] active:scale-[0.99] transition-all"
          >
            <MessageCircle className="w-5 h-5" />
            <span>إرسال التقرير عبر واتساب</span>
          </a>
          <p className="text-[11px] text-ivory/45 text-center">
            {salonWaPhone
              ? `سيُرسل تلقائياً إلى رقم الصالون: ${settings.salonPhone}`
              : 'سيفتح واتساب لاختيار جهة الاتصال (يمكنك حفظ رقم الصالون في الإعدادات)'}
          </p>
        </div>
      </section>

      {/* Monthly Overview */}
      <div className="bg-surface border border-line rounded-2xl p-4">
        <p className="text-xs text-ivory/55 font-semibold mb-2">
          ملخص الشهر (<span dir="ltr" className="tabular-nums">{monthPrefix}</span>)
        </p>
        <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
          <span className="font-bold text-gold">{formatMoney(monthTotals.usd, 'USD')}</span>
          <span className="font-bold text-ivory">{formatMoney(monthTotals.lbp, 'LBP')}</span>
          <span className="text-xs text-ivory/60">{monthTotals.count} زبون</span>
        </div>
      </div>

      {/* Protected Reset Button */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="w-full h-12 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>تصفير الحساب (محمي بتأكيد مزدوج)</span>
        </button>
      </div>

      {/* Edit Payment Sheet */}
      <BottomSheet
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="تعديل المبلغ المقبوض"
        subtitle={editTarget?.customerName}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEditCurrency('USD')}
              className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${
                editCurrency === 'USD'
                  ? 'bg-gold border-gold text-obsidian'
                  : 'bg-surface-elevated border-line text-ivory/75'
              }`}
            >
              دولار ($)
            </button>
            <button
              type="button"
              onClick={() => setEditCurrency('LBP')}
              className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${
                editCurrency === 'LBP'
                  ? 'bg-gold border-gold text-obsidian'
                  : 'bg-surface-elevated border-line text-ivory/75'
              }`}
            >
              ليرة (ل.ل)
            </button>
          </div>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            dir="ltr"
            value={editAmount}
            onChange={(e) => setEditAmount(e.target.value)}
            className="w-full h-14 px-4 rounded-xl bg-surface-elevated border border-line text-ivory text-center font-display font-extrabold text-2xl tabular-nums focus:border-gold focus:outline-none"
          />
          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover cursor-pointer"
          >
            حفظ التعديل
          </button>
        </form>
      </BottomSheet>

      {/* Double Confirmation Reset */}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={onResetAccounts}
        doubleConfirm
        title="تصفير الحسابات؟"
        message="سيؤدي هذا إلى تصفير جميع المبالغ المقبوضة وحذف المواعيد المنجزة من الحساب. يُنصح بتصدير نسخة احتياطية أولاً."
        confirmText="متابعة التصفير"
        secondTitle="تأكيد نهائي لتصفير الحساب"
        secondMessage="هل أنت متأكد 100% من رغبتك في تصفير جميع الأرقام؟ لا يمكن التراجع بعد هذه الخطوة."
        secondConfirmText="نعم، صفّر الحساب الآن"
      />
    </div>
  );
};
