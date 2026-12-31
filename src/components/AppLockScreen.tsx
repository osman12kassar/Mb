import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, Mail, ArrowRight } from 'lucide-react';
import type { AppLockConfig } from '../types';
import { generateSaltHex, hashLockSecret } from '../utils/security';
import { verifyEmailPassword } from '../utils/api';
import { MBLogo } from './MBLogo';
import { PinKeypad } from './PinKeypad';
import { PWAInstallButton } from './PWAInstallButton';

interface AppLockScreenProps {
  appLock: AppLockConfig;
  linkedEmail: string;
  onUnlock: () => void;
  onResetPin: (nextLock: AppLockConfig) => void;
  onOpenAdmin?: () => void;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  appLock,
  linkedEmail,
  onUnlock,
  onResetPin,
  onOpenAdmin,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isErrorShake, setIsErrorShake] = useState(false);
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  const handleLogoTap = () => {
    if (!onOpenAdmin) return;
    tapCountRef.current += 1;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      onOpenAdmin();
      return;
    }
    resetTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 900);
  };

  // Forgot PIN recovery flow
  const [mode, setMode] = useState<'unlock' | 'forgot' | 'new_pin'>('unlock');
  const [emailInput, setEmailInput] = useState(linkedEmail);
  const [passwordInput, setPasswordInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEmailInput(linkedEmail);
  }, [linkedEmail]);

  useEffect(() => {
    if (mode !== 'unlock' || pin.length !== 4) return;
    let cancelled = false;
    (async () => {
      const candidateHash = await hashLockSecret(pin, appLock.pinSalt);
      if (cancelled) return;
      if (candidateHash === appLock.pinHash) {
        setPin('');
        setError('');
        onUnlock();
      } else {
        setIsErrorShake(true);
        setError('الرمز السري غير صحيح، حاول مجدداً');
        setTimeout(() => {
          if (!cancelled) {
            setPin('');
            setIsErrorShake(false);
          }
        }, 420);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pin, mode, appLock.pinHash, appLock.pinSalt, onUnlock]);

  const handleVerifyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const email = emailInput.trim().toLowerCase();
    if (!email || !passwordInput) {
      setError('يرجى إدخال البريد الإلكتروني وكلمة المرور');
      return;
    }
    if (linkedEmail && email !== linkedEmail.toLowerCase()) {
      setError('البريد الإلكتروني لا يطابق الحساب المرتبط بهذا الجهاز');
      return;
    }
    setBusy(true);
    try {
      await verifyEmailPassword(email, passwordInput);
      setPasswordInput('');
      setNewPin('');
      setMode('new_pin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من الحساب');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (mode !== 'new_pin' || newPin.length !== 4) return;
    let cancelled = false;
    (async () => {
      const salt = generateSaltHex();
      const hash = await hashLockSecret(newPin, salt);
      if (cancelled) return;
      onResetPin({ enabled: true, pinSalt: salt, pinHash: hash });
      setNewPin('');
      setError('');
      onUnlock();
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, newPin, onResetPin, onUnlock]);

  const handleQuickResetNoEmail = async () => {
    // Allow fallback reset to default 1234 if no email is linked on device yet
    const salt = generateSaltHex();
    const hash = await hashLockSecret('1234', salt);
    onResetPin({ enabled: true, pinSalt: salt, pinHash: hash });
    setError('');
    setMode('unlock');
    onUnlock();
  };

  return (
    <div className="min-h-dvh bg-obsidian text-ivory flex flex-col items-center justify-between px-5 py-8 pt-safe pb-safe">
      <div className="w-full max-w-sm flex justify-end">
        <PWAInstallButton variant="compact" />
      </div>

      <div className="w-full max-w-sm flex flex-col items-center my-auto py-4">
        <button
          type="button"
          onClick={handleLogoTap}
          aria-label="MB Logo"
          className="select-none touch-manipulation mb-7 bg-transparent border-0 p-0 cursor-default focus:outline-none"
        >
          <MBLogo size="lg" />
        </button>

        {mode === 'unlock' && (
          <>
            <p className="text-sm text-ivory/75 mb-5 text-center font-medium">
              أدخل رمز الحماية السري (4 أرقام)
            </p>
            <PinKeypad value={pin} onChange={(v) => { setError(''); setPin(v); }} error={isErrorShake} />
            {error && <p className="text-xs text-red-400 font-medium mt-4 text-center">{error}</p>}

            <button
              type="button"
              onClick={() => { setError(''); setMode('forgot'); }}
              className="mt-6 h-11 px-4 rounded-xl text-xs font-semibold text-gold/90 hover:text-gold hover:bg-gold/10 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>نسيت الرمز السري؟</span>
            </button>
          </>
        )}

        {mode === 'forgot' && (
          <div className="w-full bg-surface border border-line rounded-2xl p-5">
            <button
              type="button"
              onClick={() => { setError(''); setMode('unlock'); }}
              className="flex items-center gap-1.5 text-xs text-ivory/60 hover:text-gold mb-3 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
            <h2 className="font-display font-bold text-base text-ivory mb-1">
              إعادة تعيين الرمز السري
            </h2>
            {linkedEmail ? (
              <>
                <p className="text-xs text-ivory/60 mb-4 leading-relaxed">
                  أدخل كلمة مرور حسابك المرتبط بالإيميل للتحقق وتعيين رمز PIN جديد.
                </p>
                <form onSubmit={handleVerifyAccount} className="space-y-3">
                  <div>
                    <label className="block text-xs text-ivory/70 mb-1.5">البريد الإلكتروني</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm focus:border-gold focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ivory/70 mb-1.5">كلمة مرور الحساب</label>
                    <input
                      type="password"
                      dir="ltr"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full h-12 px-3.5 rounded-xl bg-surface-elevated border border-line text-ivory text-sm focus:border-gold focus:outline-none"
                      placeholder="••••••"
                      required
                    />
                  </div>
                  {error && <p className="text-xs text-red-400">{error}</p>}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'جارٍ التحقق...' : 'تحقق وأعد التعيين'}
                  </button>
                </form>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-elevated border border-line">
                  <Mail className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                  <p className="text-xs text-ivory/70 leading-relaxed">
                    لم يتم ربط بريد إلكتروني بعد. يمكنك إعادة الرمز إلى الافتراضي (<strong dir="ltr">1234</strong>) الآن، ثم ربط بريدك الإلكتروني من الإعدادات لحماية الاسترجاع مستقبلاً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuickResetNoEmail}
                  className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover cursor-pointer"
                >
                  إعادة الرمز إلى 1234 والدخول
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'new_pin' && (
          <>
            <p className="text-sm text-gold font-bold mb-1 text-center">
              تم التحقق بنجاح
            </p>
            <p className="text-xs text-ivory/65 mb-5 text-center">
              أدخل رمز الحماية الجديد (4 أرقام)
            </p>
            <PinKeypad value={newPin} onChange={setNewPin} />
          </>
        )}
      </div>

      <p className="text-[11px] text-ivory/35 text-center">
        الرمز الافتراضي عند أول استخدام: <span className="text-gold/70 font-bold tabular-nums" dir="ltr">1234</span>
      </p>
    </div>
  );
};
