import React, { useRef } from 'react';
import { PhoneCall } from 'lucide-react';
import { buildWhatsAppCallUrl, sanitizeTelHref } from '../utils/format';

interface WhatsAppCallButtonProps {
  phone: string;
  countryCode: string;
  label?: string;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
  onFallbackTel?: () => void;
}

const LONG_PRESS_MS = 1000;

export const WhatsAppCallButton: React.FC<WhatsAppCallButtonProps> = ({
  phone,
  countryCode,
  label,
  ariaLabel = 'اتصال واتساب (اضغط مطوّلاً للاتصال العادي)',
  className = '',
  iconClassName = 'w-4 h-4',
  onFallbackTel,
}) => {
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const waCallHref = buildWhatsAppCallUrl(phone, countryCode);
  const telHref = sanitizeTelHref(phone);
  const disabled = !phone || waCallHref === '#';

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = () => {
    if (disabled) return;
    longPressedRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onFallbackTel?.();
      if (telHref !== '#') {
        const a = document.createElement('a');
        a.href = telHref;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    }, LONG_PRESS_MS);
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled || longPressedRef.current) {
      e.preventDefault();
      longPressedRef.current = false;
    }
  };

  return (
    <a
      href={waCallHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      aria-disabled={disabled}
      title="ضغطة: اتصال واتساب • ضغطة مطوّلة: اتصال هاتفي عادي"
      onPointerDown={handlePointerDown}
      onPointerUp={clearTimer}
      onPointerLeave={clearTimer}
      onPointerCancel={clearTimer}
      onContextMenu={(e) => {
        if (!disabled) e.preventDefault();
      }}
      onClick={handleClick}
      className={
        className ||
        `h-11 rounded-xl border flex items-center justify-center gap-1.5 transition-colors select-none ${
          disabled
            ? 'bg-surface-elevated/40 border-line/40 text-ivory/25 pointer-events-none'
            : 'bg-[#25D366]/14 border-[#25D366]/45 text-[#25D366] hover:bg-[#25D366]/24'
        }`
      }
    >
      <PhoneCall className={iconClassName} />
      {label && <span>{label}</span>}
    </a>
  );
};
