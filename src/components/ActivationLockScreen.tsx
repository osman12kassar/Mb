import React, { useRef } from 'react';
import { ShieldAlert, MessageCircle, Flame } from 'lucide-react';
import { MBLogo } from './MBLogo';
import { buildDeveloperWhatsAppUrl } from '../utils/activation';

interface ActivationLockScreenProps {
  errorMessage?: string | null;
  errorType?: 'burned' | 'invalid' | null;
  countryCode?: string;
  onOpenAdmin: () => void;
}

const TAP_RESET_MS = 900;

export const ActivationLockScreen: React.FC<ActivationLockScreenProps> = ({
  errorMessage,
  errorType,
  onOpenAdmin,
}) => {
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  const handleLogoTap = () => {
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
    }, TAP_RESET_MS);
  };

  const waHref = buildDeveloperWhatsAppUrl();

  return (
    <div className="min-h-dvh bg-obsidian text-ivory flex flex-col items-center justify-between px-5 py-10 pt-safe pb-safe">
      <div className="w-full max-w-sm flex justify-center">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gold/80 tracking-wide">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>حماية الترخيص التجاري</span>
        </span>
      </div>

      <div className="w-full max-w-sm my-auto space-y-6 text-center">
        {/* 3 rapid taps on MB logo open secret /admin developer password prompt */}
        <button
          type="button"
          onClick={handleLogoTap}
          aria-label="MB Logo"
          className="inline-block select-none touch-manipulation bg-transparent border-0 p-0 cursor-default focus:outline-none"
        >
          <MBLogo size="lg" />
        </button>

        <div className="bg-surface border border-gold/40 rounded-2xl p-5 space-y-4">
          {errorMessage && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/12 border border-red-500/35 text-right text-xs text-red-300 leading-relaxed">
              <Flame className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span className="font-bold">{errorMessage}</span>
            </div>
          )}

          {!errorMessage && (
            <h1 className="font-display font-extrabold text-xl text-gold leading-snug">
              نسخة محمية - يتطلب التفعيل
            </h1>
          )}

          {errorType === 'burned' && (
            <h1 className="font-display font-extrabold text-lg text-ivory leading-snug">
              نسخة محمية - يتطلب رابطاً جديداً
            </h1>
          )}

          <p className="text-sm text-ivory/75 leading-relaxed">
            للحصول على نسختك الخاصة أو تفعيل جهاز إضافي للعمال، يرجى التواصل مع المطوّر.
          </p>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-13 rounded-xl bg-[#25D366] text-obsidian font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-[#22c35e] transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            <span>تواصل مع المطوّر عبر واتساب</span>
          </a>
        </div>
      </div>

      <p className="text-[11px] text-ivory/35 text-center">
        نظام إدارة صالون مصطفى بولاد - MB
      </p>
    </div>
  );
};
