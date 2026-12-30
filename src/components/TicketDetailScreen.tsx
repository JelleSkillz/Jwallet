import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  FileText,
  MoreVertical,
  Navigation,
  Pencil,
  Share2,
  Sun,
  Trash2,
} from 'lucide-react';
import {formatTicketDate} from '../lib/db';
import {acquireScreenWakeLock, shareTicketAsset} from '../lib/extras';
import {formatLabel, renderBarcodeToDataUrl} from '../lib/qr';
import type {Ticket, TicketGroup} from '../types';

interface TicketDetailScreenProps {
  group: TicketGroup;
  initialTicketId?: string;
  onClose: () => void;
  onAddToCalendar: (ticket: Ticket) => void;
  onOpenOriginal: (ticket: Ticket) => void;
  onEdit: (ticket: Ticket) => void;
  onDelete: (ticket: Ticket) => Promise<void>;
}

export const TicketDetailScreen: React.FC<TicketDetailScreenProps> = ({
  group,
  initialTicketId,
  onClose,
  onAddToCalendar,
  onOpenOriginal,
  onEdit,
  onDelete,
}) => {
  const initialIndex = Math.max(
    0,
    group.tickets.findIndex((t) => t.id === initialTicketId),
  );
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = Math.min(activeIndex, Math.max(0, group.tickets.length - 1));
  const ticket = group.tickets[safeIndex];

  // Render barcode/QR to a crisp PNG data URL via a fresh offscreen canvas for each ticket
  const barcodeDataUrl = useMemo(() => {
    if (!ticket?.barcodeValue) return null;
    return renderBarcodeToDataUrl(ticket.barcodeValue, ticket.barcodeFormat || 'QR_CODE');
  }, [ticket?.barcodeValue, ticket?.barcodeFormat, ticket?.id]);

  // Keep screen awake with Screen Wake Lock API while the QR screen is open
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const engageLock = async () => {
      const lock = await acquireScreenWakeLock();
      if (cancelled) {
        lock?.release().catch(() => {});
        return;
      }
      sentinel = lock;
    };

    engageLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        engageLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      sentinel?.release().catch(() => {});
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDelete) {
          setConfirmDelete(false);
        } else if (menuOpen) {
          setMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete, menuOpen, onClose]);

  // Close 3-dots menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  if (!ticket) return null;

  const {fullLabel} = formatTicketDate(ticket.startDate);
  const totalInGroup = group.tickets.length;

  const mapsQuery = encodeURIComponent(
    [ticket.venue, ticket.address].filter(Boolean).join(', '),
  );
  const mapsUrl = mapsQuery
    ? `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`
    : null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || totalInGroup <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 48) {
      if (delta < 0 && safeIndex < totalInGroup - 1) {
        setActiveIndex(safeIndex + 1);
      } else if (delta > 0 && safeIndex > 0) {
        setActiveIndex(safeIndex - 1);
      }
    }
  };

  const handleShare = async () => {
    try {
      const result = await shareTicketAsset(ticket);
      setShareFeedback(result === 'shared' ? 'Deelmenu geopend' : 'Ticketbestand gedownload');
      window.setTimeout(() => setShareFeedback(null), 2400);
    } catch {
      setShareFeedback('Delen is niet gelukt.');
      window.setTimeout(() => setShareFeedback(null), 2400);
    }
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    try {
      await onDelete(ticket);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const peopleDisplay = ticket.seat
    ? ticket.seat
    : totalInGroup > 1
      ? `${totalInGroup} personen`
      : '1 persoon';

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-[var(--tk-text)] flex flex-col overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Ticket ${ticket.title}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Compact Top Bar */}
      <header className="shrink-0 bg-white border-b border-[var(--tk-border)]">
        <div className="max-w-2xl mx-auto px-4 min-h-[52px] py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Terug"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] shrink-0"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[1rem] font-semibold text-[var(--tk-text)] truncate leading-tight">
                {ticket.title}
              </h1>
              <p className="text-[0.8125rem] text-[var(--tk-text-secondary)] truncate tabular-nums">
                {fullLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center shrink-0 -mr-1.5">
            <span
              className="min-h-[44px] min-w-[36px] flex items-center justify-center text-[var(--tk-amber)]"
              role="img"
              aria-label="Scherm blijft aan"
              title="Scherm blijft aan"
            >
              <Sun className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </span>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Meer opties"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
              >
                <MoreVertical className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1 w-52 rounded-[12px] bg-white border border-[var(--tk-border)] py-1 z-30"
                >
                  {ticket.originalFile && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenOriginal(ticket);
                      }}
                      className="w-full min-h-[44px] px-4 text-left text-[0.9375rem] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] flex items-center gap-3"
                    >
                      <FileText className="w-[18px] h-[18px] text-[var(--tk-text-secondary)]" strokeWidth={1.8} aria-hidden="true" />
                      <span>Origineel openen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(ticket);
                    }}
                    className="w-full min-h-[44px] px-4 text-left text-[0.9375rem] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] flex items-center gap-3"
                  >
                    <Pencil className="w-[18px] h-[18px] text-[var(--tk-text-secondary)]" strokeWidth={1.8} aria-hidden="true" />
                    <span>Bewerken</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(true);
                    }}
                    className="w-full min-h-[44px] px-4 text-left text-[0.9375rem] text-[var(--tk-danger)] hover:bg-[#FEF2F2] flex items-center gap-3"
                  >
                    <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                    <span>Verwijderen</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Single-page compact layout */}
      <main className="w-full max-w-2xl mx-auto flex-1 flex flex-col justify-between px-4 pt-3 pb-4">
        <div>
          {/* Crisp QR / Barcode card with mint border (20px radius), pure black on white */}
          <section
            aria-label="Toegangscode"
            className="bg-white rounded-[20px] border-2 border-[var(--tk-secondary)] px-4 py-3 flex flex-col items-center justify-center"
          >
            {barcodeDataUrl ? (
              <>
                <img
                  key={ticket.id}
                  src={barcodeDataUrl}
                  alt={`${formatLabel(ticket.barcodeFormat)} voor ${ticket.title}`}
                  className="max-w-full max-h-[190px] w-auto h-auto object-contain"
                />
                <p className="mt-1.5 font-mono text-[0.75rem] text-[var(--tk-text-secondary)] text-center break-all select-all">
                  {ticket.barcodeValue}
                </p>
              </>
            ) : ticket.thumbnailDataUrl ? (
              <img
                src={ticket.thumbnailDataUrl}
                alt={`Originele weergave van ${ticket.title}`}
                referrerPolicy="no-referrer"
                className="max-h-[190px] w-auto object-contain rounded-[12px]"
              />
            ) : (
              <div className="py-10 text-center text-[0.875rem] text-[var(--tk-text-secondary)]">
                Geen QR-code beschikbaar
              </div>
            )}
          </section>

          {/* Compact gray link below QR card */}
          {ticket.originalFile && (
            <div className="mt-1 text-center">
              <button
                type="button"
                onClick={() => onOpenOriginal(ticket)}
                className="min-h-[36px] px-3 text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)]"
              >
                Open volledig origineel
              </button>
            </div>
          )}

          {/* Text tab switcher when multiple tickets belong to this event */}
          {totalInGroup > 1 && (
            <div
              role="tablist"
              aria-label="Tickets voor dit evenement"
              className="mt-1 flex items-center justify-center gap-6 border-b border-[var(--tk-border)]"
            >
              {group.tickets.map((item, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveIndex(idx)}
                    className={`min-h-[40px] px-2 text-[0.875rem] border-b-2 transition-colors ${
                      active
                        ? 'border-[var(--tk-primary-ink)] text-[var(--tk-text)] font-semibold'
                        : 'border-transparent text-[var(--tk-text-secondary)] font-medium hover:text-[var(--tk-text)]'
                    }`}
                  >
                    Ticket {idx + 1}
                  </button>
                );
              })}
            </div>
          )}

          {/* Venue + Google Maps route icon */}
          {(ticket.venue || ticket.address) && (
            <div className="mt-2 py-2 border-b border-[var(--tk-border)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[0.9375rem] font-semibold text-[var(--tk-text)] truncate">
                  {ticket.venue || ticket.address}
                </div>
                {ticket.venue && ticket.address && (
                  <div className="text-[0.8125rem] text-[var(--tk-text-secondary)] truncate">
                    {ticket.address}
                  </div>
                )}
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Route openen in Google Maps"
                  className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-[12px] text-[var(--tk-primary-ink)] hover:bg-[var(--tk-primary-soft)] shrink-0"
                >
                  <Navigation className="w-[20px] h-[20px]" strokeWidth={1.8} aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {/* Three compact detail rows */}
          <dl className="divide-y divide-[var(--tk-border)] border-b border-[var(--tk-border)]">
            <div className="py-2 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Personen</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] text-right">
                {peopleDisplay}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Boekingsnummer</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] font-mono text-right break-all">
                {ticket.bookingRef || '—'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Prijs</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] tabular-nums text-right">
                {ticket.price || '—'}
              </dd>
            </div>
            {ticket.note && (
              <div className="py-2 flex items-start justify-between gap-4">
                <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)] shrink-0">Notitie</dt>
                <dd className="text-[0.875rem] text-[var(--tk-text)] text-right">{ticket.note}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Bottom action buttons: In agenda & Delen */}
        <div className="pt-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onAddToCalendar(ticket)}
              className="min-h-[44px] px-4 rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.9375rem] inline-flex items-center justify-center gap-2"
            >
              <CalendarPlus className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              <span>In agenda</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-4 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.9375rem] inline-flex items-center justify-center gap-2"
            >
              <Share2 className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              <span>Delen</span>
            </button>
          </div>

          {shareFeedback && (
            <p
              role="status"
              className="mt-2 text-center text-[0.8125rem] text-[var(--tk-text-secondary)]"
            >
              {shareFeedback}
            </p>
          )}
        </div>
      </main>

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setConfirmDelete(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-[24px] sm:rounded-[24px] bg-white px-5 pt-5 pb-safe sm:pb-6 tk-sheet-enter">
            <h2
              id="delete-confirm-title"
              className="text-[1.25rem] font-bold text-[var(--tk-text)]"
            >
              Ticket verwijderen?
            </h2>
            <p className="mt-1.5 text-[0.875rem] text-[var(--tk-text-secondary)]">
              {ticket.title} wordt definitief gewist van dit toestel.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="min-h-[48px] rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.9375rem]"
              >
                Annuleer
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirm}
                className="min-h-[48px] rounded-[12px] bg-[var(--tk-danger)] text-white font-semibold text-[0.9375rem] disabled:opacity-50"
              >
                {deleting ? 'Wissen...' : 'Verwijderen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
