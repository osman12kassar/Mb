import React, { useState } from 'react';
import { Mail, Lock, LogIn, UserPlus, ArrowLeft } from 'lucide-react';
import type { SalonAccountUser, SalonStoreState } from '../types';
import { loginSalonAccount, registerSalonAccount } from '../utils/api';
import { MBLogo } from './MBLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthSheetProps {
  initialMode?: 'login' | 'register';
  fullScreen?: boolean;
  currentState: SalonStoreState;
  onAuthenticated: (
    sessionToken: string,
    user: SalonAccountUser,
    remoteData: Partial<SalonStoreState> | null
  ) => void;
  onQuickEnter?: () => void;
  onClose?: () => void;
}

export const AuthSheet: React.FC<AuthSheetProps> = ({
  initialMode = 'login',
  fullScreen = false,
  currentState,
  onAuthenticated,
  onQuickEnter,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState(currentState.settings.linkedEmail || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('يرجى إدخال بريد إلكتروني صحيح');
      return;
    }
    if (password.length < 6) {
      setError('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
      return;
    }

    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await registerSalonAccount(cleanEmail, password, currentState)
          : await loginSalonAccount(cleanEmail, password);
      onAuthenticated(res.sessionToken, res.user, res.salonData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إتمام العملية');
    } finally {
      setBusy(false);
    }
  };

  const formContent = (
    <div className="w-full max-w-sm mx-auto">
      {fullScreen && <MBLogo size="lg" className="mb-7" />}

      <div className="bg-surface border border-line rounded-2xl p-5">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-elevated border border-line mb-5">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-gold text-obsidian' : 'text-ivory/65 hover:text-ivory'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-gold text-obsidian' : 'text-ivory/65 hover:text-ivory'
            }`}
          >
            إنشاء حساب جديد
          </button>
        </div>

        <p className="text-xs text-ivory/60 mb-4 leading-relaxed">
          {mode === 'login'
            ? 'سجّل دخولك لاسترجاع مواعيدك وحساباتك ومزامنتها بأمان.'
            : 'اربط بريدك الإلكتروني لحفظ نسخة احتياطية ومزامنة بيانات الصالون.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-ivory/40 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-12 pr-10 pl-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ivory/75 mb-1.5">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-ivory/40 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 أحرف على الأقل"
                className="w-full h-12 pr-10 pl-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm placeholder:text-ivory/30 focus:border-gold focus:outline-none"
                required
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 font-medium bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover disabled:opacity-60 transition-colors cursor-pointer"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>
              {busy
                ? 'جارٍ المعالجة...'
                : mode === 'login'
                ? 'دخول وحفظ الجلسة'
                : 'ربط الحساب والمتابعة'}
            </span>
          </button>
        </form>

        {onQuickEnter && (
          <button
            type="button"
            onClick={onQuickEnter}
            className="w-full h-12 mt-3 rounded-xl border border-line bg-surface-elevated text-ivory/85 text-xs font-semibold flex items-center justify-center gap-2 hover:border-gold/40 hover:text-gold transition-colors cursor-pointer"
          >
            <span>الدخول السريع (بدون إنترنت الآن)</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        {onClose && !fullScreen && (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 mt-2 text-xs text-ivory/50 hover:text-ivory cursor-pointer"
          >
            إلغاء
          </button>
        )}
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-dvh bg-obsidian text-ivory flex flex-col justify-between px-5 py-8 pt-safe pb-safe">
        <div className="w-full max-w-sm mx-auto flex justify-end">
          <PWAInstallButton variant="compact" />
        </div>
        <div className="my-auto py-4">{formContent}</div>
        <p className="text-[11px] text-ivory/35 text-center">
          البيانات تُحفظ محلياً تلقائياً وتعمل بدون إنترنت بالكامل
        </p>
      </div>
    );
  }

  return formContent;
};
