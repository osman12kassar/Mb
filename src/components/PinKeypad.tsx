import React from 'react';
import { Delete } from 'lucide-react';

interface PinKeypadProps {
  value: string;
  length?: number;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: boolean;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export const PinKeypad: React.FC<PinKeypadProps> = ({
  value,
  length = 4,
  onChange,
  disabled = false,
  error = false,
}) => {
  const handlePress = (key: string) => {
    if (disabled) return;
    if (key === 'back') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === '' || value.length >= length) return;
    onChange(value + key);
  };

  return (
    <div className="flex flex-col items-center w-full max-w-[280px] mx-auto select-none">
      {/* PIN dots indicator */}
      <div className="flex items-center justify-center gap-4 mb-6" dir="ltr">
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-transform duration-150 ${
                error
                  ? 'border-red-400 bg-red-400 scale-105'
                  : filled
                  ? 'border-gold bg-gold scale-110'
                  : 'border-ivory/30 bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {/* Tactile numeric keypad */}
      <div className="grid grid-cols-3 gap-3 w-full" dir="ltr">
        {KEYS.map((key, idx) => {
          if (key === '') {
            return <div key={`empty-${idx}`} className="h-16" />;
          }
          if (key === 'back') {
            return (
              <button
                key="back"
                type="button"
                disabled={disabled || value.length === 0}
                onClick={() => handlePress('back')}
                className="h-16 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center text-ivory/80 hover:text-gold hover:border-gold/40 active:scale-95 disabled:opacity-35 transition-all cursor-pointer"
                aria-label="مسح رقم"
              >
                <Delete className="w-6 h-6" />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => handlePress(key)}
              className="h-16 rounded-2xl bg-surface border border-line font-display font-bold text-2xl text-ivory tabular-nums hover:border-gold/50 hover:text-gold active:bg-gold/15 active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
};
