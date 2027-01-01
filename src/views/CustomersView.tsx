import React, { useMemo, useRef, useState } from 'react';
import { Search, Phone, MessageCircle, CalendarPlus, Trash2, Users, LogOut } from 'lucide-react';
import type { Appointment, SalonSettings, SavedCustomer } from '../types';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  formatMoney,
  getOutsideWhatsAppUrl,
  normalizePhoneKey,
  sanitizeTelHref,
} from '../utils/format';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { WhatsAppCallButton } from '../components/WhatsAppCallButton';

interface CustomersViewProps {
  customers: SavedCustomer[];
  appointments: Appointment[];
  settings: SalonSettings;
  onQuickBook: (customer: { name: string; phone: string }) => void;
  onDeleteCustomer: (id: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  appointments,
  settings,
  onQuickBook,
  onDeleteCustomer,
}) => {
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SavedCustomer | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const dismissKeyboard = () => {
    searchInputRef.current?.blur();
  };

  const enriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = customers.map((c) => {
      const cPhoneKey = normalizePhoneKey(c.phone);
      const related = appointments.filter(
        (a) =>
          (cPhoneKey && normalizePhoneKey(a.phone) === cPhoneKey) ||
          a.customerName.trim().toLowerCase() === c.name.trim().toLowerCase()
      );
      const completed = related.filter((a) => a.status === 'completed');
      let totalUSD = 0;
      let totalLBP = 0;
      for (const a of completed) {
        if (a.paidCurrency === 'LBP') totalLBP += a.paidAmount || 0;
        else totalUSD += a.paidAmount || 0;
      }
      return {
        ...c,
        visitsCount: completed.length,
        totalUSD,
        totalLBP,
      };
    });

    const filtered = q
      ? items.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '___')
        )
      : items;

    return filtered.sort((a, b) => b.visitsCount - a.visitsCount || a.name.localeCompare(b.name, 'ar'));
  }, [customers, appointments, query]);

  return (
    <div className="space-y-4 pb-8">
      <div>
        <h2 className="font-display font-extrabold text-xl text-ivory">قاعدة الزبائن</h2>
        <p className="text-xs text-ivory/55 mt-0.5 tabular-nums">
          {customers.length} زبون محفوظ تلقائياً للحجز السريع
        </p>
      </div>

      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          dismissKeyboard();
        }}
        className="relative"
      >
        <Search className="w-4 h-4 text-ivory/40 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchInputRef}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              dismissKeyboard();
            }
          }}
          placeholder="ابحث بالاسم أو رقم الهاتف..."
          className="w-full h-12 pr-10 pl-4 rounded-xl bg-surface border border-line text-ivory text-sm placeholder:text-ivory/35 focus:border-gold focus:outline-none"
        />
      </form>

      {enriched.length === 0 ? (
        <div className="bg-surface border border-line rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-gold/12 border border-gold/30 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6 text-gold" />
          </div>
          <p className="font-display font-bold text-sm text-ivory">
            {query ? 'لا توجد نتائج مطابقة للبحث' : 'لم يُحفظ أي زبون بعد'}
          </p>
          <p className="text-xs text-ivory/50 mt-1">
            أي زبون تضيف له موعداً سيظهر هنا تلقائياً مع سجل زياراته.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {enriched.map((c) => {
            const msg = buildWhatsAppMessage(
              settings.presence === 'outside' ? settings.outsideTemplate : settings.insideTemplate,
              c.name,
              '—'
            );
            const waUrl = buildWhatsAppUrl(c.phone, settings.countryCode, msg);
            const outsideWaUrl = getOutsideWhatsAppUrl(
              { customerName: c.name, phone: c.phone, time: '—' },
              settings
            );

            return (
              <div
                key={c.id}
                className="bg-surface border border-line rounded-2xl p-3.5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base text-ivory truncate">
                      {c.name}
                    </h3>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-ivory/55">
                      {c.phone && (
                        <a
                          href={sanitizeTelHref(c.phone)}
                          title="اتصال هاتفي عادي (بديل)"
                          className="inline-flex items-center gap-1 text-ivory/75 hover:text-gold transition-colors tabular-nums"
                        >
                          <Phone className="w-3 h-3 text-gold/80" />
                          <span dir="ltr">{c.phone}</span>
                        </a>
                      )}
                      <span className="tabular-nums">{c.visitsCount} زيارة منجزة</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-ivory/40 hover:text-red-400 hover:bg-surface-elevated cursor-pointer shrink-0"
                    aria-label="حذف الزبون"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {(c.totalUSD > 0 || c.totalLBP > 0) && (
                  <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
                    {c.totalUSD > 0 && (
                      <span className="text-gold">إجمالي: {formatMoney(c.totalUSD, 'USD')}</span>
                    )}
                    {c.totalLBP > 0 && (
                      <span className="text-ivory/75">{formatMoney(c.totalLBP, 'LBP')}</span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <WhatsAppCallButton
                    phone={c.phone}
                    countryCode={settings.countryCode}
                    label="اتصال"
                    ariaLabel={`اتصال واتساب مع ${c.name} (اضغط مطوّلاً للاتصال العادي)`}
                    className={`h-11 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition-colors select-none ${
                      c.phone
                        ? 'bg-[#25D366]/14 border-[#25D366]/45 text-[#25D366] hover:bg-[#25D366]/24'
                        : 'bg-surface-elevated/40 border-line/40 text-ivory/30 pointer-events-none'
                    }`}
                  />
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`h-11 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold ${
                      c.phone
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-surface-elevated/40 border-line/40 text-ivory/30 pointer-events-none'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>واتساب</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onQuickBook({ name: c.name, phone: c.phone })}
                    className="h-11 rounded-xl bg-gold/18 border border-gold/45 text-gold flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-gold hover:text-obsidian transition-colors cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    <span>حجز جديد</span>
                  </button>
                </div>

                <a
                  href={outsideWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full h-9 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    c.phone
                      ? 'bg-orange-500/12 border-orange-500/35 text-orange-300 hover:bg-orange-500/22'
                      : 'bg-surface-elevated/40 border-line/40 text-ivory/25 pointer-events-none'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>إرسال رسالة «خارج الصالون» عبر واتساب</span>
                </a>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteCustomer(deleteTarget.id);
        }}
        title="حذف الزبون من القائمة"
        message={
          deleteTarget
            ? `سيُحذف "${deleteTarget.name}" من الاقتراحات السريعة دون حذف سجل مواعيده السابقة.`
            : ''
        }
        confirmText="حذف"
      />
    </div>
  );
};
