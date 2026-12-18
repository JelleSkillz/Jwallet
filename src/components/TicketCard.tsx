import React from 'react';
import {CalendarCheck2, Layers, MapPin, QrCode} from 'lucide-react';
import {formatTicketDate, getCountdownLabel} from '../lib/db';
import {CATEGORY_MAP, type TicketGroup} from '../types';
import {CategoryIcon} from './CategoryIcon';

interface TicketCardProps {
  group: TicketGroup;
  expired?: boolean;
  featured?: boolean;
  onSelect: (group: TicketGroup) => void;
}

export const TicketCard: React.FC<TicketCardProps> = ({
  group,
  expired = false,
  featured = false,
  onSelect,
}) => {
  const ticket = group.primary;
  const meta = CATEGORY_MAP[ticket.category];
  const {dateLabel, timeLabel} = formatTicketDate(ticket.startDate);
  const countdown = expired ? null : getCountdownLabel(ticket.startDate);
  const count = group.tickets.length;

  const isUrgentCountdown = countdown === 'Vandaag' || countdown === 'Morgen';

  return (
    <div className="relative">
      {/* Subtle stacked pass card edge when multiple tickets belong to the same event */}
      {count > 1 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-3 -bottom-1.5 h-4 rounded-b-2xl border border-t-0 ${
            expired
              ? 'bg-slate-100 dark:bg-[#141920] border-slate-200 dark:border-[#242B35]'
              : 'bg-white/80 dark:bg-[#1B222C] border-slate-200/90 dark:border-[#2A3340]'
          }`}
        />
      )}

      <button
        type="button"
        onClick={() => onSelect(group)}
        aria-label={`Open ticket ${ticket.title}, ${dateLabel} ${timeLabel}${
          ticket.venue ? ` in ${ticket.venue}` : ''
        }${count > 1 ? `, ${count} tickets` : ''}`}
        className={`group relative w-full text-left rounded-2xl transition-transform duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A56DB] ${
          featured
            ? 'p-5 bg-white dark:bg-[#161B22] border border-slate-200/95 dark:border-[#2A3340] shadow-sm hover:shadow-md'
            : expired
              ? 'p-4 bg-slate-100/80 dark:bg-[#12161C] border border-slate-200/80 dark:border-[#212731] opacity-75 hover:opacity-95'
              : 'p-4 bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#262D38] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:hover:border-[#364152]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          {/* Category emblem + main text */}
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: expired ? 'rgba(100,116,139,0.12)' : meta.softBgLight,
                color: expired ? '#64748B' : meta.color,
              }}
            >
              <CategoryIcon category={ticket.category} className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              {/* Quiet unboxed kicker line: countdown + ticket count (no pill capsules) */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium mb-1">
                {featured && (
                  <span className="text-[#1A56DB] dark:text-[#60A5FA] font-semibold">
                    Eerstvolgende
                  </span>
                )}
                {featured && countdown && (
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                )}
                {countdown && (
                  <span
                    className={
                      isUrgentCountdown
                        ? 'text-[#1A56DB] dark:text-[#60A5FA] font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }
                  >
                    {countdown}
                  </span>
                )}
                {expired && (
                  <span className="text-slate-500 dark:text-slate-400">Vervallen</span>
                )}
                {count > 1 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      {count} tickets
                    </span>
                  </>
                )}
              </div>

              {/* Ticket title */}
              <h3
                className={`font-bold tracking-tight leading-snug truncate ${
                  featured ? 'text-lg sm:text-xl' : 'text-base'
                } ${
                  expired
                    ? 'text-slate-600 dark:text-slate-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {ticket.title}
              </h3>

              {/* Date, time & venue as clean unboxed metadata */}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
                <span className="font-mono tabular-nums text-[13px] font-medium text-slate-800 dark:text-slate-200">
                  {dateLabel}
                  {timeLabel ? ` · ${timeLabel}` : ''}
                </span>
                {ticket.venue && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 truncate max-w-[210px] sm:max-w-[280px]">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate">{ticket.venue}</span>
                    </span>
                  </>
                )}
              </div>

              {/* Optional seat / calendar indicator */}
              {(ticket.seat || ticket.calendarEventId) && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {ticket.seat && (
                    <span className="font-mono tabular-nums truncate max-w-[220px]">
                      {ticket.seat}
                    </span>
                  )}
                  {ticket.seat && ticket.calendarEventId && (
                    <span aria-hidden="true">·</span>
                  )}
                  {ticket.calendarEventId && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <CalendarCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                      In agenda
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right QR icon affordance */}
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              expired
                ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-400'
                : 'bg-slate-100 dark:bg-[#202732] text-slate-700 dark:text-slate-200 group-hover:bg-[#1A56DB] group-hover:text-white'
            }`}
            aria-hidden="true"
          >
            <QrCode className="w-5 h-5" />
          </div>
        </div>
      </button>
    </div>
  );
};
