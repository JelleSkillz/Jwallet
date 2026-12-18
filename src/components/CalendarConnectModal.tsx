import React, {useState} from 'react';
import {CalendarCheck2, CalendarPlus, Download, Loader2, X} from 'lucide-react';
import {
  createGoogleCalendarEvent,
  downloadTicketIcs,
  getCalendarAuthStatus,
  signInForGoogleCalendar,
  updateGoogleCalendarEvent,
} from '../lib/agenda';
import {formatTicketDate} from '../lib/db';
import type {Ticket} from '../types';

interface CalendarConnectModalProps {
  open: boolean;
  ticket: Ticket | null;
  mode: 'create' | 'update';
  onClose: () => void;
  onSynced: (ticketId: string, eventId: string, calendarId: string) => Promise<void>;
}

export const CalendarConnectModal: React.FC<CalendarConnectModalProps> = ({
  open,
  ticket,
  mode,
  onClose,
  onSynced,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  if (!open || !ticket) return null;

  const {hasToken, user} = getCalendarAuthStatus();
  const {fullLabel} = formatTicketDate(ticket.startDate);
  const isUpdate = mode === 'update' || Boolean(ticket.calendarEventId);

  const handleGoogleSync = async () => {
    setBusy(true);
    setError(null);
    setDoneMessage(null);

    try {
      if (!getCalendarAuthStatus().hasToken) {
        await signInForGoogleCalendar();
      }

      const result = isUpdate
        ? await updateGoogleCalendarEvent(ticket)
        : await createGoogleCalendarEvent(ticket, ticket.calendarId || 'primary');

      await onSynced(ticket.id, result.eventId, result.calendarId);
      setDoneMessage(
        isUpdate
          ? 'Je afspraak in Google Agenda is bijgewerkt.'
          : 'Ticket toegevoegd aan je Google Agenda met een herinnering 2 uur vooraf.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AUTH_EXPIRED' || msg === 'AUTH_REQUIRED') {
        setError('Je Google-sessie is verlopen. Log even opnieuw in of download het .ics-bestand.');
      } else {
        setError(
          'Aanmelden of synchroniseren met Google Agenda is niet gelukt. Controleer of pop-ups zijn toegestaan of download het .ics-bestand hieronder.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadIcs = () => {
    downloadTicketIcs(ticket);
    setDoneMessage('Agenda-bestand (.ics) gedownload. Tik erop om het in je agenda te openen.');
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161B22] border-t sm:border border-slate-200 dark:border-[#262D38] p-6 pb-safe sm:pb-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-[#1A56DB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              {isUpdate ? (
                <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
              ) : (
                <CalendarPlus className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id="calendar-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {isUpdate ? 'Agenda-afspraak bijwerken?' : 'In je agenda zetten'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Herinnering wordt 2 uur vooraf ingesteld
              </p>
            </div>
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

        {/* Summary of what will be added/updated */}
        <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-[#262D38] p-4 text-sm space-y-1">
          <p className="font-bold text-slate-900 dark:text-slate-100">{ticket.title}</p>
          <p className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {fullLabel}
          </p>
          {ticket.venue && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {[ticket.venue, ticket.address].filter(Boolean).join(', ')}
            </p>
          )}
          {ticket.seat && (
            <p className="text-xs text-slate-500 dark:text-slate-400">Zitplaats: {ticket.seat}</p>
          )}
        </div>

        {doneMessage ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
              {doneMessage}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-xl bg-[#1A56DB] text-white font-semibold text-sm hover:bg-[#1E40AF]"
            >
              Klaar
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {hasToken ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSync}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#1A56DB] hover:bg-[#1E40AF] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Bezig met Google Agenda...</span>
                  </>
                ) : (
                  <span>
                    {isUpdate
                      ? `Bevestig bijwerken (${user?.email || 'Google Agenda'})`
                      : `Zet in Google Agenda (${user?.email || 'primair'})`}
                  </span>
                )}
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Meld eenmalig aan met Google om dit ticket rechtstreeks in je Google Agenda te
                  bewaren. TicketKluis vraagt enkel toegang om agenda-afspraken aan te maken.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSync}
                  className="gsi-material-button"
                >
                  {busy ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  )}
                  <span>
                    {isUpdate
                      ? 'Aanmelden met Google om bij te werken'
                      : 'Aanmelden met Google voor Agenda'}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownloadIcs}
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-[#2A3340] text-slate-800 dark:text-slate-200 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1C232D] transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Zonder inloggen: download .ics-bestand</span>
            </button>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
