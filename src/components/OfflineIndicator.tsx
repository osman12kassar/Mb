import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-center">
      <div className="max-w-lg mx-auto flex items-center justify-center gap-2 text-xs text-amber-300 font-medium">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>وضع بدون إنترنت — جميع المواعيد محفوظة على هاتفك</span>
      </div>
    </div>
  );
};
