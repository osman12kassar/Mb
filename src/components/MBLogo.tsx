import React from 'react';
import { Scissors } from 'lucide-react';

interface MBLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
}

export const MBLogo: React.FC<MBLogoProps> = ({
  size = 'md',
  showSubtitle = true,
  className = '',
}) => {
  if (size === 'sm') {
    return (
      <div className={`flex items-center gap-2.5 ${className}`} dir="ltr">
        <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-gold/40 flex flex-col items-center justify-center shrink-0">
          <Scissors className="w-3.5 h-3.5 text-gold -mb-0.5" strokeWidth={2.2} />
          <span className="font-display font-black text-[11px] leading-none tracking-wider text-gold">
            MB
          </span>
        </div>
        <div className="flex flex-col text-right" dir="rtl">
          <span className="font-display font-extrabold text-sm text-ivory leading-tight">
            مصطفى بولاد
          </span>
          {showSubtitle && (
            <span className="text-[10px] tracking-[0.12em] uppercase text-gold/80 font-medium leading-tight">
              Mostafa Boulad Salon
            </span>
          )}
        </div>
      </div>
    );
  }

  const boxSize = size === 'lg' ? 'w-24 h-24 rounded-3xl' : 'w-16 h-16 rounded-2xl';
  const scissorSize = size === 'lg' ? 'w-8 h-8' : 'w-5 h-5';
  const lettersSize = size === 'lg' ? 'text-3xl' : 'text-xl';

  return (
    <div className={`flex flex-col items-center text-center select-none ${className}`}>
      <div
        className={`${boxSize} bg-surface border border-gold/45 flex flex-col items-center justify-center mb-3`}
      >
        <Scissors className={`${scissorSize} text-gold mb-0.5`} strokeWidth={2} />
        <span
          className={`font-display font-black ${lettersSize} leading-none tracking-[0.08em] text-gold`}
          dir="ltr"
        >
          MB
        </span>
      </div>
      <div className="font-display font-extrabold text-ivory text-lg leading-tight">
        مصطفى بولاد
      </div>
      {showSubtitle && (
        <div
          className="text-[11px] uppercase tracking-[0.2em] text-gold/85 font-semibold mt-0.5"
          dir="ltr"
        >
          Mostafa Boulad Salon
        </div>
      )}
    </div>
  );
};
