import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { pwaService } from '../services/pwaService';

export const OfflineStatusBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(pwaService.isOnline());
  const [hasUpdate, setHasUpdate] = useState<boolean>(pwaService.hasUpdate());

  useEffect(() => {
    const unsubConnection = pwaService.onConnectionChange((online) => setIsOnline(online));
    const unsubUpdate = pwaService.onUpdateAvailable(() => setHasUpdate(true));

    return () => {
      unsubConnection();
      unsubUpdate();
    };
  }, []);

  const handleUpdateClick = () => {
    pwaService.applyUpdate();
  };

  // Само истински известия: прекъсната връзка или нова версия
  if (isOnline && !hasUpdate) {
    return null;
  }

  return (
    // Стои над бутона за обратна връзка, за да не закрива „×“.
    // Плаващо известие (fixed) — не измества съдържанието, когато се появи след зареждане (CLS = 0)
    <aside
      data-print-hide
      aria-label="Системни известия за връзка"
      aria-live="polite"
      className="fixed bottom-32 left-3 right-3 sm:left-auto sm:right-4 lg:bottom-20 sm:max-w-md z-40 rounded-xl bg-white text-slate-700 text-xs border border-slate-200 shadow-lg shadow-slate-900/10"
    >
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Offline indicator */}
        {!isOnline && (
          <div className="flex items-center gap-2 text-amber-800 font-semibold">
            <WifiOff className="w-4 h-4 text-amber-600 flex-shrink-0" aria-hidden="true" />
            <span>
              Няма връзка. Отворените уроци, тестовете и формулите работят и без интернет.
            </span>
          </div>
        )}

        {/* Update available prompt */}
        {hasUpdate && (
          <div className="flex items-center gap-2 text-emerald-800 font-medium">
            <RefreshCw className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <span>Има нова версия на сайта.</span>
            <button
              onClick={handleUpdateClick}
              className="ml-2 px-2.5 py-1 rounded-md bg-brand-sapphire hover:bg-brand-sapphire-dark text-white text-xs font-semibold transition-colors"
            >
              Презареди сега
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
