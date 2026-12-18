import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Installeer TicketKluis op je startscherm"
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A56DB] ${
          compact
            ? 'px-3 text-sm text-[#1A56DB] dark:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800'
            : 'w-full px-4 py-3 text-sm bg-[#1A56DB] text-white hover:bg-[#1E40AF]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Installeer app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="TicketKluis op iPhone of iPad installeren"
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A56DB] ${
            compact
              ? 'px-3 text-sm text-[#1A56DB] dark:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800'
              : 'w-full px-4 py-3 text-sm border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Share className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Op startscherm</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161B22] p-6 shadow-xl border border-slate-200 dark:border-[#262D38]">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  Zet TicketKluis op je startscherm
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Sluiten"
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  Tik onderaan in Safari op de knop <strong>Deel</strong>.
                </li>
                <li>
                  Scrol naar beneden en kies <strong>Zet op beginscherm</strong>.
                </li>
                <li>
                  Tik op <strong>Voeg toe</strong> — je tickets werken daarna ook volledig offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[48px] rounded-xl bg-[#1A56DB] text-white font-semibold text-sm hover:bg-[#1E40AF] transition-colors"
              >
                Begrepen
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
