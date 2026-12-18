import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  MapPin,
  Pencil,
  Share2,
  StickyNote,
  Sun,
  Trash2,
} from 'lucide-react';
import {formatTicketDate} from '../lib/db';
import {acquireScreenWakeLock, shareTicketAsset} from '../lib/extras';
import {formatLabel, renderBarcodeToCanvas} from '../lib/qr';
import {CATEGORY_MAP, type Ticket, type TicketGroup} from '../types';
import {CategoryIcon} from './CategoryIcon';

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
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [barcodeRenderFailed, setBarcodeRenderFailed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const safeIndex = Math.min(activeIndex, Math.max(0, group.tickets.length - 1));
  const ticket = group.tickets[safeIndex];

  // Keep screen awake with Screen Wake Lock API while the entrance ticket screen is open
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
      setWakeLockActive(Boolean(lock));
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

  // Redraw razor-sharp QR/barcode on pure white background
  useEffect(() => {
    if (!ticket?.barcodeValue || !canvasRef.current) {
      setBarcodeRenderFailed(false);
      return;
    }
    const ok = renderBarcodeToCanvas(
      canvasRef.current,
      ticket.barcodeValue,
      ticket.barcodeFormat || 'QR_CODE',
    );
    setBarcodeRenderFailed(!ok);
  }, [ticket?.barcodeValue, ticket?.barcodeFormat, ticket?.id]);

  if (!ticket) return null;

  const meta = CATEGORY_MAP[ticket.category];
  const {dateLabel, timeLabel} = formatTicketDate(ticket.startDate);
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
      setShareFeedback(
        result === 'shared' ? 'Deelmenu geopend' : 'Ticketbestand gedownload om te delen',
      );
      window.setTimeout(() => setShareFeedback(null), 2600);
    } catch {
      setShareFeedback('Delen is niet gelukt op dit toestel.');
      window.setTimeout(() => setShareFeedback(null), 2600);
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

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-slate-950 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Ingangsscherm voor ${ticket.title}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Always-white top bar */}
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-100">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Terug naar overzicht"
            className="min-h-[44px] min-w-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 rounded-xl text-slate-900 font-semibold text-sm hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span>Terug</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <Sun className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>{wakeLockActive ? 'Scherm blijft aan' : 'Scanmodus (wit)'}</span>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 pt-5 pb-12">
        {/* Group switcher when multiple tickets belong to the same event */}
        {totalInGroup > 1 && (
          <div className="mb-5 flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              aria-label="Vorig ticket in groep"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-50 disabled:opacity-35"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="text-center">
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                Ticket {safeIndex + 1} van {totalInGroup}
              </p>
              <p className="text-xs text-slate-500">Veeg links of rechts om te wisselen</p>
            </div>

            <button
              type="button"
              disabled={safeIndex === totalInGroup - 1}
              onClick={() => setActiveIndex((i) => Math.min(totalInGroup - 1, i + 1))}
              aria-label="Volgend ticket in groep"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-50 disabled:opacity-35"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Maximum-size crisp QR / barcode area on pure white */}
        <section
          aria-label="Toegangscode"
          className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 flex flex-col items-center justify-center"
        >
          {ticket.barcodeValue && !barcodeRenderFailed ? (
            <>
              <div className="w-full flex items-center justify-center py-2">
                <canvas
                  ref={canvasRef}
                  aria-label={`${formatLabel(ticket.barcodeFormat)} voor ${ticket.title}`}
                  className="max-w-full max-h-[340px] w-auto h-auto object-contain"
                />
              </div>
              <p className="mt-3 font-mono text-xs text-slate-600 text-center break-all max-w-md select-all">
                {ticket.barcodeValue}
              </p>
            </>
          ) : ticket.thumbnailDataUrl ? (
            <div className="w-full flex flex-col items-center">
              <img
                src={ticket.thumbnailDataUrl}
                alt={`Originele weergave van ${ticket.title}`}
                referrerPolicy="no-referrer"
                className="max-h-[340px] w-auto object-contain rounded-xl border border-slate-100"
              />
              {ticket.originalFile && (
                <button
                  type="button"
                  onClick={() => onOpenOriginal(ticket)}
                  className="mt-3 min-h-[44px] px-4 rounded-xl bg-slate-100 text-slate-900 text-sm font-semibold hover:bg-slate-200"
                >
                  Open volledig origineel
                </button>
              )}
            </div>
          ) : (
            <div className="py-10 text-center text-slate-500">
              <p className="text-sm font-medium text-slate-700">
                Geen QR- of streepjescode gekoppeld aan dit ticket.
              </p>
              {ticket.bookingRef && (
                <p className="mt-2 font-mono text-lg font-bold text-slate-950">
                  {ticket.bookingRef}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Ticket core details */}
        <section className="mt-6 space-y-4">
          <div className="flex items-start gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{backgroundColor: meta.softBgLight, color: meta.color}}
            >
              <CategoryIcon category={ticket.category} className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold" style={{color: meta.color}}>
                {meta.label}
              </p>
              <h1 className="text-2xl font-bold text-slate-950 leading-tight mt-0.5">
                {ticket.title}
              </h1>
              <p className="mt-1.5 font-mono tabular-nums text-base font-semibold text-slate-800">
                {dateLabel}
                {timeLabel ? ` · ${timeLabel}` : ''}
              </p>
            </div>
          </div>

          {/* Clickable venue -> opens Google Maps */}
          {(ticket.venue || ticket.address) && mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 py-3.5 border-y border-slate-200 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors min-h-[56px]"
            >
              <div className="flex items-start gap-3 min-w-0">
                <MapPin className="w-5 h-5 text-[#1A56DB] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-semibold text-base text-slate-950">
                    {ticket.venue || ticket.address}
                  </div>
                  {ticket.venue && ticket.address && (
                    <div className="text-sm text-slate-600">{ticket.address}</div>
                  )}
                  <div className="text-xs text-[#1A56DB] font-medium mt-0.5">
                    Open route in Google Maps
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            </a>
          )}

          {/* Key metadata grid (clean unboxed rows) */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-1">
            {ticket.seat && (
              <div>
                <dt className="text-xs font-medium text-slate-500">Zitplaats</dt>
                <dd className="mt-0.5 text-base font-semibold text-slate-950 font-mono tabular-nums">
                  {ticket.seat}
                </dd>
              </div>
            )}
            {ticket.bookingRef && (
              <div>
                <dt className="text-xs font-medium text-slate-500">Boekingsnummer</dt>
                <dd className="mt-0.5 text-base font-semibold text-slate-950 font-mono tabular-nums select-all">
                  {ticket.bookingRef}
                </dd>
              </div>
            )}
            {ticket.price && (
              <div>
                <dt className="text-xs font-medium text-slate-500">Prijs</dt>
                <dd className="mt-0.5 text-base font-semibold text-slate-950 font-mono tabular-nums">
                  {ticket.price}
                </dd>
              </div>
            )}
          </dl>

          {ticket.note && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-start gap-3">
              <StickyNote className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-sm text-slate-800">
                <span className="font-semibold block text-xs text-slate-500 mb-0.5">Notitie</span>
                {ticket.note}
              </div>
            </div>
          )}
        </section>

        {/* Action buttons */}
        <section className="mt-7 pt-5 border-t border-slate-200 space-y-2.5">
          {shareFeedback && (
            <p role="status" className="text-sm text-[#1A56DB] font-medium mb-2">
              {shareFeedback}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onAddToCalendar(ticket)}
              className={`min-h-[48px] px-4 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
                ticket.calendarEventId
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-[#1A56DB] text-white hover:bg-[#1E40AF]'
              }`}
            >
              {ticket.calendarEventId ? (
                <>
                  <CalendarCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Al in agenda ✓</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>In agenda</span>
                </>
              )}
            </button>

            {ticket.originalFile && (
              <button
                type="button"
                onClick={() => onOpenOriginal(ticket)}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Origineel openen</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[46px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-slate-100 transition-colors"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Delen</span>
            </button>

            <button
              type="button"
              onClick={() => onEdit(ticket)}
              className="min-h-[46px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-slate-100 transition-colors"
            >
              <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bewerken</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[46px] px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-rose-100 transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Verwijderen</span>
            </button>
          </div>
        </section>
      </main>

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-ticket-heading"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
            <h2 id="delete-ticket-heading" className="text-lg font-bold text-slate-950">
              Ticket verwijderen?
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Weet je zeker dat je <strong>{ticket.title}</strong> wilt verwijderen uit TicketKluis?
              Dit kan niet ongedaan gemaakt worden.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50"
              >
                Annuleren
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirm}
                className="flex-1 min-h-[46px] rounded-xl bg-rose-600 text-white font-semibold text-sm hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Verwijderen...' : 'Verwijderen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
