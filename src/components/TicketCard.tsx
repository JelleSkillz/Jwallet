import React from 'react';
import type {TicketGroup} from '../types';

interface TicketCardProps {
  group: TicketGroup;
  expired?: boolean;
  showCountdown?: boolean;
  onSelect: (group: TicketGroup) => void;
}

function getDateColumnParts(startDateStr: string): {
  day: string;
  weekday: string;
  time: string;
  daysUntil: number | null;
} {
  if (!startDateStr) {
    return {day: '—', weekday: '', time: '', daysUntil: null};
  }
  const d = new Date(startDateStr);
  if (Number.isNaN(d.getTime())) {
    return {day: '—', weekday: '', time: '', daysUntil: null};
  }

  const day = String(d.getDate());
  const weekday = new Intl.DateTimeFormat('nl-BE', {weekday: 'short'})
    .format(d)
    .replace(/\.$/, '');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const time = `${hours}:${mins}`;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysUntil = Math.round(
    (startOfTarget.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24),
  );

  return {day, weekday, time, daysUntil};
}

function formatCountdownWithin14Days(daysUntil: number | null): string | null {
  if (daysUntil === null || daysUntil < 0 || daysUntil > 14) return null;
  if (daysUntil === 0) return 'vandaag';
  if (daysUntil === 1) return 'morgen';
  if (daysUntil === 2) return 'overmorgen';
  return `over ${daysUntil} dagen`;
}

export const TicketCard: React.FC<TicketCardProps> = ({
  group,
  expired = false,
  showCountdown = false,
  onSelect,
}) => {
  const ticket = group.primary;
  const count = group.tickets.length;
  const {day, weekday, time, daysUntil} = getDateColumnParts(ticket.startDate);
  const countdownLabel =
    !expired && showCountdown ? formatCountdownWithin14Days(daysUntil) : null;

  const secondaryParts: string[] = [];
  if (time) secondaryParts.push(time);
  if (ticket.venue) secondaryParts.push(ticket.venue);
  if (count > 1) secondaryParts.push(`${count} tickets`);

  return (
    <button
      type="button"
      onClick={() => onSelect(group)}
      aria-label={`Open ticket ${ticket.title}${time ? `, ${time}` : ''}${
        ticket.venue ? ` in ${ticket.venue}` : ''
      }${count > 1 ? `, ${count} tickets` : ''}`}
      className={`w-full min-h-[68px] py-3.5 px-1 text-left flex items-center gap-4 border-b border-[var(--tk-border)] transition-colors active:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--tk-primary-ink)] ${
        expired ? 'opacity-65' : ''
      }`}
    >
      {/* Compact date column */}
      <div className="w-11 shrink-0 text-center tabular-nums" aria-hidden="true">
        <div className="text-[1rem] font-semibold leading-tight text-[var(--tk-text)]">
          {day}
        </div>
        {weekday && (
          <div className="text-[0.8125rem] text-[var(--tk-text-secondary)] capitalize leading-tight mt-0.5">
            {weekday}
          </div>
        )}
      </div>

      {/* Main row content: title + "uur · zaal" */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[1rem] font-semibold text-[var(--tk-text)] truncate leading-snug">
            {ticket.title}
          </span>
        </div>

        {secondaryParts.length > 0 && (
          <div className="mt-0.5 text-[0.875rem] text-[var(--tk-text-secondary)] truncate tabular-nums">
            {secondaryParts.join(' · ')}
          </div>
        )}
      </div>

      {/* Mint countdown label ONLY on the next upcoming ticket within 14 days */}
      {countdownLabel && (
        <span className="shrink-0 px-2.5 py-1 rounded-[12px] bg-[var(--tk-secondary)] text-[var(--tk-secondary-ink)] text-[0.8125rem] font-semibold tabular-nums whitespace-nowrap">
          {countdownLabel}
        </span>
      )}
    </button>
  );
};
