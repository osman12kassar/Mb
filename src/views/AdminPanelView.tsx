import React, { useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Link2,
  Copy,
  MessageCircle,
  Trash2,
  ArrowRight,
  Check,
  Flame,
  UserCheck,
  LogOut,
} from 'lucide-react';
import {
  activateDeviceAsAdmin,
  deactivateCurrentDevice,
  deleteGeneratedLink,
  generateSingleUseLink,
  getActivationRecord,
  getDeveloperWhatsAppPhone,
  getGeneratedLinks,
  setDeveloperWhatsAppPhone,
  verifyDeveloperPassword,
} from '../utils/activation';
import type { GeneratedActivationLink } from '../utils/activation';
import { copyTextToClipboard } from '../utils/alerts';
import { MBLogo } from '../components/MBLogo';

interface AdminPanelViewProps {
  countryCode: string;
  onExitToApp: () => void;
  onActivationChanged: () => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  countryCode: _countryCode,
  onExitToApp,
  onActivationChanged,
}) => {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [busyLogin, setBusyLogin] = useState(false);

  const [targetName, setTargetName] = useState('');
  const [links, setLinks] = useState<GeneratedActivationLink[]>(() => getGeneratedLinks());
  const [latestLink, setLatestLink] = useState<GeneratedActivationLink | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [devPhone, setDevPhone] = useState(() => getDeveloperWhatsAppPhone());
  const [notice, setNotice] = useState('');
  const [currentRecord, setCurrentRecord] = useState(() => getActivationRecord());

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setBusyLogin(true);
    try {
      const ok = await verifyDeveloperPassword(password);
      if (ok) {
        setAuthed(true);
        setPassword('');
        setLinks(getGeneratedLinks());
        setCurrentRecord(getActivationRecord());
      } else {
        setLoginError('كلمة مرور المطوّر غير صحيحة');
      }
    } finally {
      setBusyLogin(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = targetName.trim();
    if (!clean) {
      showTempNotice('يرجى كتابة اسم الزبون أو العامل أولاً');
      return;
    }
    const created = await generateSingleUseLink(clean);
    setLatestLink(created);
    setLinks(getGeneratedLinks());
    setTargetName('');
    await copyTextToClipboard(created.url);
    showTempNotice(`تم توليد رابط تفعيل "${created.userName}" ونسخه للحافظة`);
  };

  const handleCopy = async (item: GeneratedActivationLink) => {
    const ok = await copyTextToClipboard(item.url);
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
      showTempNotice('تم نسخ رابط التفعيل للحافظة');
    }
  };

  const handleDelete = (id: string) => {
    const next = deleteGeneratedLink(id);
    setLinks(next);
    if (latestLink?.id === id) setLatestLink(null);
    showTempNotice('تم حذف الرابط من السجل');
  };

  const handleActivateAdminDevice = () => {
    const rec = activateDeviceAsAdmin();
    setCurrentRecord(rec);
    onActivationChanged();
    showTempNotice('تم تفعيل هذا الجهاز كمدير بنجاح');
    onExitToApp();
  };

  const handleDeactivateDevice = () => {
    deactivateCurrentDevice();
    setCurrentRecord(null);
    onActivationChanged();
    showTempNotice('تم إلغاء تفعيل هذا الجهاز (يمكنك الآن اختبار شاشة القفل)');
  };

  const handleSaveDevPhone = () => {
    setDeveloperWhatsAppPhone(devPhone);
    showTempNotice('تم حفظ رقم واتساب المطوّر بنجاح');
  };

  const buildShareWhatsAppUrl = (item: GeneratedActivationLink) => {
    const text = `مرحباً ${item.userName}، هذا رابط التفعيل الخاص بك لمرة واحدة لتطبيق صالون مصطفى بولاد (MB Barber):\n${item.url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  if (!authed) {
    return (
      <div className="min-h-dvh bg-obsidian text-ivory flex flex-col items-center justify-center px-5 py-8 pt-safe pb-safe">
        <div className="w-full max-w-sm space-y-6">
          <MBLogo size="lg" />

          <div className="bg-surface border border-gold/40 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-gold">
              <KeyRound className="w-5 h-5" />
              <h1 className="font-display font-extrabold text-base">لوحة تحكم المطوّر السرية</h1>
            </div>
            <p className="text-xs text-ivory/60 leading-relaxed">
              أدخل كلمة مرور المطوّر لإدارة روابط التفعيل المحروقة وتفعيل الأجهزة.
            </p>

            <form onSubmit={handleLogin} className="space-y-3">
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة مرور المطوّر"
                autoFocus
                className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm focus:border-gold focus:outline-none"
                required
              />
              {loginError && (
                <p className="text-xs text-red-400 font-semibold">{loginError}</p>
              )}
              <button
                type="submit"
                disabled={busyLogin}
                className="w-full h-12 rounded-xl bg-gold text-obsidian font-extrabold text-sm hover:bg-gold-hover disabled:opacity-60 cursor-pointer"
              >
                {busyLogin ? 'جارٍ التحقق...' : 'دخول إلى لوحة المطوّر'}
              </button>
            </form>

            <button
              type="button"
              onClick={onExitToApp}
              className="w-full h-10 text-xs text-ivory/55 hover:text-gold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة إلى التطبيق</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-obsidian text-ivory pb-12 pt-safe">
      <header className="sticky top-0 z-20 bg-obsidian/92 backdrop-blur-md border-b border-line">
        <div className="max-w-lg mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-gold" />
            <div>
              <h1 className="font-display font-extrabold text-sm text-ivory">
                لوحة تحكم المطوّر (/admin)
              </h1>
              <p className="text-[11px] text-gold/80">توليد روابط التفعيل المحروقة</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToApp}
            className="h-10 px-3 rounded-xl border border-line bg-surface text-xs font-bold text-ivory/80 hover:border-gold/45 hover:text-gold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>التطبيق</span>
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {notice && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2.5 text-xs font-bold text-emerald-200 animate-fade-in">
            {notice}
          </div>
        )}

        {/* Current Device Admin Activation */}
        <section className="bg-surface border border-gold/45 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm text-ivory">حالة هذا الجهاز</h2>
              <p className="text-xs text-ivory/60 mt-0.5">
                {currentRecord?.activated
                  ? `مفعّل باسم: ${currentRecord.userName}`
                  : 'غير مفعّل حالياً (شاشة القفل ظاهرة للزوار)'}
              </p>
            </div>
            <UserCheck
              className={`w-5 h-5 shrink-0 ${
                currentRecord?.activated ? 'text-emerald-400' : 'text-ivory/35'
              }`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleActivateAdminDevice}
              className="h-12 rounded-xl bg-gold text-obsidian font-extrabold text-xs hover:bg-gold-hover cursor-pointer"
            >
              تفعيل هذا الجهاز كمدير
            </button>
            {currentRecord?.activated && (
              <button
                type="button"
                onClick={handleDeactivateDevice}
                className="h-12 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-red-500/20 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>إلغاء التفعيل للاختبار</span>
              </button>
            )}
          </div>
        </section>

        {/* Generate New Burned Link */}
        <section className="bg-surface border border-line rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-gold">
            <Link2 className="w-4 h-4" />
            <h2 className="font-display font-bold text-sm text-ivory">
              توليد رابط تفعيل محروق جديد
            </h2>
          </div>

          <form onSubmit={handleGenerate} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
                اسم الزبون أو العامل
              </label>
              <input
                type="text"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="مثال: علي - كرسي 2"
                className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-gold text-obsidian font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              <span>توليد رابط تفعيل محروق</span>
            </button>
          </form>

          {latestLink && (
            <div className="rounded-xl bg-surface-elevated border border-gold/40 p-3.5 space-y-2.5">
              <p className="text-[11px] font-bold text-gold">
                الرابط الجاهز لـ "{latestLink.userName}":
              </p>
              <p
                dir="ltr"
                className="text-[11px] text-ivory/80 break-all bg-obsidian/70 rounded-lg p-2.5 border border-line select-all"
              >
                {latestLink.url}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(latestLink)}
                  className="h-10 rounded-xl border border-gold/40 bg-gold/12 text-gold text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-gold hover:text-obsidian cursor-pointer"
                >
                  {copiedId === latestLink.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === latestLink.id ? 'تم النسخ' : 'نسخ الرابط'}</span>
                </button>
                <a
                  href={buildShareWhatsAppUrl(latestLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 rounded-xl bg-[#25D366] text-obsidian text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#22c35e]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>إرسال واتساب</span>
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Developer WhatsApp Phone for Lock Screen */}
        <section className="bg-surface border border-line rounded-2xl p-4 space-y-2.5">
          <label className="block text-xs font-bold text-ivory/85">
            رقم واتساب المطوّر (يظهر في شاشة قفل التفعيل)
          </label>
          <div className="flex gap-2">
            <input
              type="tel"
              dir="ltr"
              value={devPhone}
              onChange={(e) => setDevPhone(e.target.value)}
              placeholder="03 123 456"
              className="flex-1 h-11 px-3 rounded-xl bg-surface-elevated border border-line text-ivory text-sm tabular-nums focus:border-gold focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveDevPhone}
              className="h-11 px-4 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-bold hover:bg-gold hover:text-obsidian cursor-pointer"
            >
              حفظ
            </button>
          </div>
        </section>

        {/* History of Generated Links */}
        <section className="space-y-2.5">
          <h2 className="font-display font-bold text-sm text-ivory/90 px-0.5 tabular-nums">
            سجل الروابط المولّدة ({links.length})
          </h2>

          {links.length === 0 ? (
            <p className="bg-surface border border-line rounded-2xl p-5 text-center text-xs text-ivory/50">
              لم يتم توليد أي روابط تفعيل بعد.
            </p>
          ) : (
            links.map((item) => (
              <div
                key={item.id}
                className="bg-surface border border-line rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-ivory truncate">
                      {item.userName}
                    </p>
                    <p className="text-[11px] text-ivory/50 tabular-nums mt-0.5" dir="ltr">
                      {item.code}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-1 rounded-lg border shrink-0 ${
                      item.status === 'used'
                        ? 'bg-red-500/12 border-red-500/35 text-red-300'
                        : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                    }`}
                  >
                    {item.status === 'used' ? 'محروق (مستخدم)' : 'جديد (جاهز)'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="h-10 rounded-xl border border-line bg-surface-elevated text-ivory text-xs font-bold flex items-center justify-center gap-1 hover:border-gold/45 hover:text-gold cursor-pointer"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-gold" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === item.id ? 'تم' : 'نسخ'}</span>
                  </button>
                  <a
                    href={buildShareWhatsAppUrl(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 rounded-xl bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366] text-xs font-bold flex items-center justify-center gap-1 hover:bg-[#25D366]/25"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>واتساب</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="h-10 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-xs font-bold flex items-center justify-center gap-1 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
};
