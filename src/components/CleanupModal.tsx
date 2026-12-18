import React, {useState} from 'react';
import {Trash2, X} from 'lucide-react';
import {filterExpiredForCleanup, type CleanupPeriod} from '../lib/db';
import type {Ticket} from '../types';

interface CleanupModalProps {
  open: boolean;
  tickets: Ticket[];
  onClose: () => void;
  onConfirmCleanup: (ids: string[]) => Promise<void>;
}

const PERIOD_OPTIONS: Array<{id: CleanupPeriod; label: string}> = [
  {id: '1m', label: 'Ouder dan 1 maand'},
  {id: '6m', label: 'Ouder dan 6 maanden'},
  {id: '1y', label: 'Ouder dan 1 jaar'},
  {id: 'all', label: 'Alle vervallen tickets'},
];

export const CleanupModal: React.FC<CleanupModalProps> = ({
  open,
  tickets,
  onClose,
  onConfirmCleanup,
}) => {
  const [period, setPeriod] = useState<CleanupPeriod>('all');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const matching = filterExpiredForCleanup(tickets, period);

  const handleCleanup = async () => {
    if (matching.length === 0) return;
    setBusy(true);
    try {
      await onConfirmCleanup(matching.map((t) => t.id));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="cleanup-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161B22] border-t sm:border border-slate-200 dark:border-[#262D38] p-6 pb-safe sm:pb-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="cleanup-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Vervallen tickets opruimen
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Kies welke voorbije tickets je definitief wilt verwijderen.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {PERIOD_OPTIONS.map((opt) => {
            const count = filterExpiredForCleanup(tickets, opt.id).length;
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`w-full min-h-[48px] px-4 rounded-xl border flex items-center justify-between text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#1A56DB] bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-slate-950 dark:text-white'
                    : 'border-slate-200 dark:border-[#2A3340] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1C232D]'
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {count} {count === 1 ? 'ticket' : 'tickets'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-slate-200 dark:border-[#2A3340] text-slate-700 dark:text-slate-200 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Annuleren
          </button>
          <button
            type="button"
            disabled={busy || matching.length === 0}
            onClick={handleCleanup}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {busy
                ? 'Opruimen...'
                : matching.length > 0
                  ? `Verwijder (${matching.length})`
                  : 'Niets te wissen'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
