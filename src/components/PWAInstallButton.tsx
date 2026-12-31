import React, { useState } from 'react';
import { Download, MoreVertical, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BottomSheet } from './BottomSheet';

interface PWAInstallButtonProps {
  variant?: 'card' | 'button' | 'compact';
  dismissible?: boolean;
  onDismiss?: () => void;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'card',
  dismissible = false,
  onDismiss,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled && variant !== 'card') {
    return null;
  }

  if (isInstalled && dismissible) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setGuideOpen(true);
    } else {
      setGuideOpen(true);
    }
  };

  if (variant === 'button') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className={`w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm flex items-center justify-center gap-2 hover:bg-gold-hover active:scale-[0.99] transition-all cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4" />
          <span>تثبيت التطبيق على الهاتف</span>
        </button>
        <InstallGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} isIOS={isIOS} />
      </>
    );
  }

  if (variant === 'compact') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className={`h-10 px-3.5 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-bold flex items-center gap-1.5 hover:bg-gold/25 transition-colors cursor-pointer whitespace-nowrap ${className}`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>تثبيت التطبيق</span>
        </button>
        <InstallGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} isIOS={isIOS} />
      </>
    );
  }

  return (
    <>
      <div className={`bg-surface border border-gold/30 rounded-2xl p-3.5 relative ${className}`}>
        {isInstalled ? (
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-display font-bold text-sm text-ivory">التطبيق مثبّت على جهازك</p>
              <p className="text-xs text-ivory/55 mt-0.5">
                يعمل تطبيق MB Barber بملء الشاشة وبدون إنترنت.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-xs sm:text-sm text-ivory">
                تثبيت التطبيق على الهاتف
              </p>
              <p className="text-[11px] text-ivory/55 mt-0.5 leading-snug">
                أيقونة MB على الشاشة الرئيسية وعمل بدون إنترنت.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClick}
                className="h-10 px-3 rounded-xl bg-gold text-obsidian font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gold-hover cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تثبيت</span>
              </button>
              {dismissible && onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="إغلاق إشعار التثبيت"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-ivory/50 hover:text-ivory hover:bg-surface-elevated cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <InstallGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} isIOS={isIOS} />
    </>
  );
};

const InstallGuideSheet: React.FC<{ open: boolean; onClose: () => void; isIOS: boolean }> = ({
  open,
  onClose,
  isIOS,
}) => (
  <BottomSheet
    open={open}
    onClose={onClose}
    title="تثبيت تطبيق MB Barber على الهاتف"
    subtitle="يعمل بملء الشاشة كالتطبيقات الأصلية وبدون إنترنت"
  >
    <div className="space-y-4">
      {isIOS ? (
        <div className="space-y-3">
          <p className="text-sm font-bold text-gold">خطوات التثبيت على آيفون (Safari):</p>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <Share className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              1. اضغط على زر <strong>مشاركة (Share)</strong> أسفل متصفح Safari.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <PlusSquare className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <CheckCircle2 className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              3. اضغط <strong>إضافة (Add)</strong> لتظهر أيقونة <strong>MB</strong> الذهبية على هاتفك.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-bold text-gold">خطوات التثبيت على أندرويد (Chrome):</p>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <MoreVertical className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              1. افتح الرابط في متصفح <strong>Chrome</strong> واضغط على النقاط الثلاث أعلى الشاشة.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <Download className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              2. اختر <strong>تثبيت التطبيق (Install app)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line">
            <CheckCircle2 className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <p className="text-sm text-ivory/85 leading-relaxed">
              3. افتح أيقونة <strong>MB</strong> الجديدة بملء الشاشة وبدون الحاجة للإنترنت.
            </p>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full h-12 rounded-xl bg-gold text-obsidian font-bold text-sm hover:bg-gold-hover cursor-pointer"
      >
        حسناً، فهمت
      </button>
    </div>
  </BottomSheet>
);
