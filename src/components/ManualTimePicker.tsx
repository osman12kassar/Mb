import React, { useEffect, useRef, useState } from 'react';
import { build24hFrom12hParts, parse24hTo12hParts } from '../utils/format';

interface ManualTimePickerProps {
  value: string; // HH:mm 24h
  onChange: (nextTime24: string) => void;
  label?: string;
}

export const ManualTimePicker: React.FC<ManualTimePickerProps> = ({
  value,
  onChange,
  label = 'الوقت',
}) => {
  const initial = parse24hTo12hParts(value);
  const [hourText, setHourText] = useState(String(initial.hour));
  const [minuteText, setMinuteText] = useState(String(initial.minute).padStart(2, '0'));
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);

  const isEditingHourRef = useRef(false);
  const isEditingMinuteRef = useRef(false);
  const prevHourRef = useRef(String(initial.hour));
  const prevMinuteRef = useRef(String(initial.minute).padStart(2, '0'));

  // Sync external updates (e.g. +15 / +30 / +60 buttons or opening modal)
  // WITHOUT overwriting whichever field the user is actively typing in.
  useEffect(() => {
    const parts = parse24hTo12hParts(value);
    const nextH = String(parts.hour);
    const nextM = String(parts.minute).padStart(2, '0');

    setPeriod(parts.period);
    if (!isEditingHourRef.current) {
      setHourText(nextH);
      prevHourRef.current = nextH;
    }
    if (!isEditingMinuteRef.current) {
      setMinuteText(nextM);
      prevMinuteRef.current = nextM;
    }
  }, [value]);

  const commit = (hStr: string, mStr: string, p: 'AM' | 'PM') => {
    const hNum = parseInt(hStr || prevHourRef.current, 10);
    const mNum = parseInt(mStr === '' ? prevMinuteRef.current : mStr, 10);
    const safeH = Number.isNaN(hNum) ? 12 : Math.max(1, Math.min(12, hNum));
    const safeM = Number.isNaN(mNum) ? 0 : Math.max(0, Math.min(59, mNum));
    onChange(build24hFrom12hParts(safeH, safeM, p));
  };

  const handleHourFocus = () => {
    isEditingHourRef.current = true;
    prevHourRef.current = hourText || prevHourRef.current;
    setHourText('');
  };

  const handleHourChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setHourText(digits);
    if (digits !== '') {
      const h = parseInt(digits, 10);
      if (h >= 1 && h <= 12) {
        commit(digits, minuteText, period);
      }
    }
  };

  const handleHourBlur = () => {
    isEditingHourRef.current = false;
    const rawVal = hourText.trim() === '' ? prevHourRef.current : hourText;
    let h = parseInt(rawVal, 10);
    if (Number.isNaN(h) || h < 1) h = 1;
    if (h > 12) h = 12;
    const formatted = String(h);
    setHourText(formatted);
    prevHourRef.current = formatted;
    commit(formatted, minuteText, period);
  };

  const handleMinuteFocus = () => {
    isEditingMinuteRef.current = true;
    prevMinuteRef.current = minuteText || prevMinuteRef.current;
    setMinuteText('');
  };

  const handleMinuteChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setMinuteText(digits);
    if (digits !== '') {
      const m = parseInt(digits, 10);
      if (m >= 0 && m <= 59) {
        commit(hourText, digits, period);
      }
    }
  };

  const handleMinuteBlur = () => {
    isEditingMinuteRef.current = false;
    const rawVal = minuteText.trim() === '' ? prevMinuteRef.current : minuteText;
    let m = parseInt(rawVal, 10);
    if (Number.isNaN(m) || m < 0) m = 0;
    if (m > 59) m = 59;
    const formatted = String(m).padStart(2, '0');
    setMinuteText(formatted);
    prevMinuteRef.current = formatted;
    commit(hourText, formatted, period);
  };

  const handlePeriodChange = (nextPeriod: 'AM' | 'PM') => {
    setPeriod(nextPeriod);
    commit(hourText, minuteText, nextPeriod);
  };

  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-ivory/75 mb-1.5">{label}</label>
      )}
      <div className="flex items-stretch gap-2" dir="ltr">
        {/* Hour box */}
        <div className="flex-1 flex flex-col">
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={hourText}
            onFocus={handleHourFocus}
            onChange={(e) => handleHourChange(e.target.value)}
            onBlur={handleHourBlur}
            aria-label="الساعة"
            placeholder={prevHourRef.current || '12'}
            className="w-full h-13 px-2 rounded-xl bg-surface-elevated border border-line text-ivory text-center font-display font-extrabold text-xl tabular-nums placeholder:text-ivory/25 focus:border-gold focus:outline-none"
          />
          <span className="text-[10px] text-ivory/45 text-center mt-1">الساعة (1-12)</span>
        </div>

        <div className="h-13 flex items-center justify-center font-display font-black text-xl text-gold/80">
          :
        </div>

        {/* Minute box */}
        <div className="flex-1 flex flex-col">
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={minuteText}
            onFocus={handleMinuteFocus}
            onChange={(e) => handleMinuteChange(e.target.value)}
            onBlur={handleMinuteBlur}
            aria-label="الدقيقة"
            placeholder={prevMinuteRef.current || '00'}
            className="w-full h-13 px-2 rounded-xl bg-surface-elevated border border-line text-ivory text-center font-display font-extrabold text-xl tabular-nums placeholder:text-ivory/25 focus:border-gold focus:outline-none"
          />
          <span className="text-[10px] text-ivory/45 text-center mt-1">الدقيقة (00-59)</span>
        </div>

        {/* AM / PM quick toggle */}
        <div className="flex flex-col">
          <div className="h-13 p-1 rounded-xl bg-surface-elevated border border-line grid grid-cols-2 gap-1 w-[92px]">
            <button
              type="button"
              onClick={() => handlePeriodChange('AM')}
              className={`rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                period === 'AM'
                  ? 'bg-gold text-obsidian'
                  : 'text-ivory/65 hover:text-ivory'
              }`}
            >
              ص
            </button>
            <button
              type="button"
              onClick={() => handlePeriodChange('PM')}
              className={`rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                period === 'PM'
                  ? 'bg-gold text-obsidian'
                  : 'text-ivory/65 hover:text-ivory'
              }`}
            >
              م
            </button>
          </div>
          <span className="text-[10px] text-ivory/45 text-center mt-1">صباحاً / مساءً</span>
        </div>
      </div>
    </div>
  );
};
