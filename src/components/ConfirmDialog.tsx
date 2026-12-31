import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'danger' | 'gold';
  doubleConfirm?: boolean;
  secondTitle?: string;
  secondMessage?: string;
  secondConfirmText?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'تأكيد',
  cancelText = 'إلغاء',
  tone = 'danger',
  doubleConfirm = false,
  secondTitle = 'تأكيد نهائي أخير',
  secondMessage = 'هذا الإجراء لا يمكن التراجع عنه. هل أنت متأكد تماماً؟',
  secondConfirmText = 'نعم، نفّذ الآن',
}) => {
  const [step, setStep] = useState<1 | 2>(1);

  useEffect(() => {
    if (open) setStep(1);
  }, [open]);

  if (!open) return null;

  const handleConfirmClick = () => {
    if (doubleConfirm && step === 1) {
      setStep(2);
      return;
    }
    onConfirm();
    onClose();
  };

  const activeTitle = step === 2 ? secondTitle : title;
  const activeMessage = step === 2 ? secondMessage : message;
  const activeConfirm = step === 2 ? secondConfirmText : confirmText;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm bg-surface border border-line rounded-2xl p-5 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                  : 'bg-gold/15 text-gold border border-gold/30'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base text-ivory">{activeTitle}</h3>
              {doubleConfirm && (
                <p className="text-[11px] text-ivory/45 mt-0.5 tabular-nums">
                  الخطوة {step} من 2
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-ivory/50 hover:text-ivory hover:bg-surface-elevated cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-ivory/75 leading-relaxed mb-5">{activeMessage}</p>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 rounded-xl border border-line bg-surface-elevated text-ivory/85 font-semibold text-sm hover:bg-white/5 transition-colors cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={handleConfirmClick}
            className={`flex-1 h-12 rounded-xl font-bold text-sm transition-colors cursor-pointer ${
              tone === 'danger'
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-gold text-obsidian hover:bg-gold-hover'
            }`}
          >
            {activeConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};
