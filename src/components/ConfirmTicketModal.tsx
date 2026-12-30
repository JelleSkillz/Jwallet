import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, Loader2, QrCode, Sparkles, X} from 'lucide-react';
import {parseTicketWithAI} from '../lib/ai';
import {findDuplicateTicket} from '../lib/db';
import {detectCategoryByKeywords} from '../lib/parse';
import {
  CATEGORIES,
  type BarcodeFormat,
  type ParsedTicketDraft,
  type Ticket,
  type TicketCategory,
} from '../types';

interface ConfirmTicketModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  draft: ParsedTicketDraft | null;
  existingTicket?: Ticket | null;
  initialNotice?: string;
  defaultAddToCalendar: boolean;
  geminiApiKey?: string;
  multiTicketCount?: number;
  onClose: () => void;
  onSave: (
    ticket: Ticket,
    options: {addToCalendar: boolean; updateExistingCalendarEvent: boolean; saveAll?: boolean},
  ) => Promise<void>;
  onOpenExistingDuplicate?: (ticket: Ticket) => void;
}

interface ToggleSwitchProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({id, label, checked, onChange}) => (
  <div className="min-h-[44px] flex items-center justify-between gap-3 py-1">
    <label htmlFor={id} className="text-[0.9375rem] font-medium text-[var(--tk-text)] select-none">
      {label}
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tk-primary-ink)] ${
        checked ? 'bg-[var(--tk-primary)]' : 'bg-[#D1D5DB]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-[22px] w-[22px] rounded-full transition-transform ${
          checked
            ? 'translate-x-[23px] bg-[var(--tk-primary-ink)]'
            : 'translate-x-[3px] bg-white'
        }`}
      />
    </button>
  </div>
);

export const ConfirmTicketModal: React.FC<ConfirmTicketModalProps> = ({
  open,
  mode,
  draft,
  existingTicket,
  defaultAddToCalendar,
  geminiApiKey,
  multiTicketCount = 1,
  onClose,
  onSave,
  onOpenExistingDuplicate,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TicketCategory>('overig');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [venue, setVenue] = useState('');
  const [address, setAddress] = useState('');
  const [seat, setSeat] = useState('');
  const [price, setPrice] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [note, setNote] = useState('');
  const [barcodeValue, setBarcodeValue] = useState('');
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>('QR_CODE');

  const [saveAllTickets, setSaveAllTickets] = useState(true);
  const [addToCalendar, setAddToCalendar] = useState(defaultAddToCalendar);
  const [updateCalendarEvent, setUpdateCalendarEvent] = useState(true);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateTicket, setDuplicateTicket] = useState<Ticket | null>(null);
  const [saving, setSaving] = useState(false);

  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setAiBusy(false);
    setAiError(null);
    setFormError(null);
    setDuplicateTicket(null);
    setCategoryTouched(false);
    setShowMoreDetails(false);
    setSaveAllTickets(true);

    if (mode === 'edit' && existingTicket) {
      setTitle(existingTicket.title);
      setCategory(existingTicket.category);
      setStartDate(existingTicket.startDate.slice(0, 16));
      setEndDate(existingTicket.endDate ? existingTicket.endDate.slice(0, 16) : '');
      setVenue(existingTicket.venue);
      setAddress(existingTicket.address || '');
      setSeat(existingTicket.seat || '');
      setPrice(existingTicket.price || '');
      setBookingRef(existingTicket.bookingRef || '');
      setNote(existingTicket.note || '');
      setBarcodeValue(existingTicket.barcodeValue || '');
      setBarcodeFormat(existingTicket.barcodeFormat || 'QR_CODE');
      setAddToCalendar(false);
      setUpdateCalendarEvent(Boolean(existingTicket.calendarEventId));
      return;
    }

    if (draft) {
      setTitle(draft.title.value);
      setCategory(draft.category);
      setStartDate(draft.startDate.value.slice(0, 16));
      setEndDate(draft.endDate.value ? draft.endDate.value.slice(0, 16) : '');
      setVenue(draft.venue.value);
      setAddress(draft.address.value);
      setSeat(draft.seat.value);
      setPrice(draft.price.value);
      setBookingRef(draft.bookingRef.value);
      setNote('');
      setBarcodeValue(draft.barcodeValue || '');
      setBarcodeFormat(draft.barcodeFormat || 'QR_CODE');
      setAddToCalendar(defaultAddToCalendar);
    }
  }, [open, mode, draft, existingTicket, defaultAddToCalendar]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const hasQr = Boolean(barcodeValue.trim());
  const canUseAi =
    mode === 'create' && draft !== null && (Boolean(draft.originalFile) || Boolean(draft.rawText));
  const hasMultipleTickets = mode === 'create' && multiTicketCount > 1;

  const handleAiFallback = async () => {
    if (!draft || !canUseAi || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const aiData = await parseTicketWithAI({
        originalFile: draft.originalFile,
        extractedText: draft.rawText,
        apiKey: geminiApiKey,
      });

      const nextTitle = aiData.titel?.trim() || title;
      const nextVenue = aiData.locatie?.trim() || venue;
      const nextAddress = aiData.adres?.trim() || address;
      const nextSeat = aiData.zitplaats?.trim() || seat;
      const nextPrice = aiData.prijs?.trim() || price;
      const nextBooking = aiData.boekingsnummer?.trim() || bookingRef;
      const nextStart = aiData.startdatum_tijd?.trim()
        ? aiData.startdatum_tijd.trim().slice(0, 16)
        : startDate;
      const nextEnd = aiData.einddatum_tijd?.trim()
        ? aiData.einddatum_tijd.trim().slice(0, 16)
        : endDate;

      setTitle(nextTitle);
      setVenue(nextVenue);
      setAddress(nextAddress);
      setSeat(nextSeat);
      setPrice(nextPrice);
      setBookingRef(nextBooking);
      setStartDate(nextStart);
      setEndDate(nextEnd);

      if (!categoryTouched && category === 'overig') {
        const keywordCat = detectCategoryByKeywords(
          [nextTitle, nextVenue, nextAddress, draft.rawText || ''].join(' '),
        );
        setCategory(keywordCat);
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Slim inlezen met AI is niet gelukt.',
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setDuplicateTicket(null);

    if (!title.trim()) {
      setFormError('Vul een titel in.');
      return;
    }
    if (!startDate.trim()) {
      setFormError('Vul een startdatum en uur in.');
      return;
    }

    setSaving(true);
    try {
      const dup = await findDuplicateTicket(
        {
          barcodeValue: barcodeValue.trim() || undefined,
          bookingRef: bookingRef.trim() || undefined,
        },
        mode === 'edit' ? existingTicket?.id : undefined,
      );

      if (dup) {
        setDuplicateTicket(dup);
        setSaving(false);
        return;
      }

      const nowIso = new Date().toISOString();
      const ticket: Ticket = {
        id:
          mode === 'edit' && existingTicket
            ? existingTicket.id
            : crypto.randomUUID
              ? crypto.randomUUID()
              : `tk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: title.trim(),
        category,
        startDate: startDate.trim(),
        endDate: endDate.trim() || undefined,
        venue: venue.trim(),
        address: address.trim() || undefined,
        seat: seat.trim() || undefined,
        price: price.trim() || undefined,
        bookingRef: bookingRef.trim() || undefined,
        note: note.trim() || undefined,
        barcodeValue: barcodeValue.trim() || undefined,
        barcodeFormat: barcodeValue.trim() ? barcodeFormat : undefined,
        originalFile: mode === 'edit' ? existingTicket?.originalFile : draft?.originalFile,
        thumbnailDataUrl:
          mode === 'edit' ? existingTicket?.thumbnailDataUrl : draft?.thumbnailDataUrl,
        calendarEventId: mode === 'edit' ? existingTicket?.calendarEventId : undefined,
        calendarId: mode === 'edit' ? existingTicket?.calendarId : undefined,
        createdAt: mode === 'edit' && existingTicket ? existingTicket.createdAt : nowIso,
        updatedAt: nowIso,
      };

      await onSave(ticket, {
        addToCalendar: mode === 'create' && addToCalendar,
        updateExistingCalendarEvent:
          mode === 'edit' && Boolean(existingTicket?.calendarEventId) && updateCalendarEvent,
        saveAll: hasMultipleTickets ? saveAllTickets : false,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Bewaren mislukt.');
    } finally {
      setSaving(false);
    }
  };

  const saveLabel =
    mode === 'edit'
      ? 'Ticket bewaren'
      : hasMultipleTickets && saveAllTickets
        ? `${multiTicketCount} tickets bewaren`
        : 'Ticket bewaren';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-ticket-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] rounded-t-[24px] sm:rounded-[24px] bg-white flex flex-col overflow-hidden tk-sheet-enter"
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartY.current === null || saving) return;
          const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
          if (endY - touchStartY.current > 96) {
            onClose();
          }
          touchStartY.current = null;
        }}
      >
        {/* Sheet Header */}
        <div className="px-5 pt-3 pb-3 border-b border-[var(--tk-border)] shrink-0">
          <div
            className="w-10 h-1 rounded-full bg-[#E5E7EB] mx-auto mb-3 sm:hidden"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-3">
            <h2
              id="confirm-ticket-title"
              className="text-[1.25rem] font-bold text-[var(--tk-text)]"
            >
              {mode === 'edit' ? 'Ticket bewerken' : 'Ticket controleren'}
            </h2>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Sluiten"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text-secondary)] hover:bg-[var(--tk-surface-muted)]"
            >
              <X className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Top row: QR status + 44px AI sparkle icon */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--tk-border)]">
            {hasQr ? (
              <div
                className="inline-flex items-center gap-2 text-[0.875rem] font-semibold text-[var(--tk-qr-ok)]"
                aria-label="QR herkend"
              >
                <QrCode className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                <span>QR herkend</span>
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-2 text-[0.875rem] font-medium text-[var(--tk-text-secondary)]"
                aria-label="Geen QR herkend"
              >
                <span className="relative inline-flex items-center justify-center" aria-hidden="true">
                  <QrCode className="w-5 h-5" strokeWidth={1.8} />
                  <span className="absolute w-6 h-[1.8px] bg-[var(--tk-text-secondary)] -rotate-45 rounded-full" />
                </span>
                <span>Geen QR herkend</span>
              </div>
            )}

            <button
              type="button"
              disabled={!canUseAi || aiBusy}
              onClick={handleAiFallback}
              aria-label="Slim inlezen met AI"
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-[12px] text-[var(--tk-primary-ink)] hover:bg-[var(--tk-primary-soft)] disabled:opacity-30"
            >
              {aiBusy ? (
                <Loader2 className="w-[22px] h-[22px] animate-spin" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Sparkles className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>

          {aiError && (
            <p role="alert" className="text-[0.8125rem] font-medium text-[var(--tk-danger)]">
              {aiError}
            </p>
          )}

          {formError && (
            <p role="alert" className="text-[0.8125rem] font-medium text-[var(--tk-danger)]">
              {formError}
            </p>
          )}

          {duplicateTicket && (
            <div
              role="alert"
              className="py-2.5 border-y border-[var(--tk-border)] flex items-center justify-between gap-3"
            >
              <span className="text-[0.875rem] text-[var(--tk-danger)] font-medium">
                Ticket bestaat al ({duplicateTicket.title})
              </span>
              {onOpenExistingDuplicate && (
                <button
                  type="button"
                  onClick={() => onOpenExistingDuplicate(duplicateTicket)}
                  className="min-h-[44px] px-3 text-[0.875rem] font-semibold text-[var(--tk-primary-ink)] shrink-0"
                >
                  Openen
                </button>
              )}
            </div>
          )}

          {/* Switches */}
          <div className="space-y-1">
            {hasMultipleTickets && (
              <ToggleSwitch
                id="switch-save-all"
                label={`Alle ${multiTicketCount} tickets bewaren`}
                checked={saveAllTickets}
                onChange={setSaveAllTickets}
              />
            )}

            {mode === 'create' ? (
              <ToggleSwitch
                id="switch-calendar"
                label="In agenda zetten"
                checked={addToCalendar}
                onChange={setAddToCalendar}
              />
            ) : existingTicket?.calendarEventId ? (
              <ToggleSwitch
                id="switch-calendar-update"
                label="Agenda-afspraak bijwerken"
                checked={updateCalendarEvent}
                onChange={setUpdateCalendarEvent}
              />
            ) : null}
          </div>

          {/* Primary borderless light-gray fields */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="ticket-title"
                className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
              >
                Titel *
              </label>
              <input
                id="ticket-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Naam van evenement"
                className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-start"
                className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
              >
                Start *
              </label>
              <input
                id="ticket-start"
                type="datetime-local"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] tabular-nums focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-venue"
                className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
              >
                Plaats
              </label>
              <input
                id="ticket-venue"
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Zaal, stadion of station"
                className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Collapsible "Meer details" */}
          <div>
            <button
              type="button"
              aria-expanded={showMoreDetails}
              onClick={() => setShowMoreDetails((v) => !v)}
              className="min-h-[44px] w-full flex items-center justify-between text-[0.875rem] font-medium text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)]"
            >
              <span>Meer details</span>
              {showMoreDetails ? (
                <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>

            {showMoreDetails && (
              <div className="mt-2 space-y-3 pb-1">
                <div>
                  <label
                    htmlFor="ticket-end"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                  >
                    Einde
                  </label>
                  <input
                    id="ticket-end"
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] tabular-nums focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ticket-address"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                  >
                    Adres
                  </label>
                  <input
                    id="ticket-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Straat en stad"
                    className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="ticket-seat"
                      className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                    >
                      Zitplaats
                    </label>
                    <input
                      id="ticket-seat"
                      type="text"
                      value={seat}
                      onChange={(e) => setSeat(e.target.value)}
                      placeholder="Rij, stoel"
                      className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ticket-price"
                      className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                    >
                      Prijs
                    </label>
                    <input
                      id="ticket-price"
                      type="text"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="€ 45,00"
                      className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ticket-booking"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                  >
                    Boekingsnummer
                  </label>
                  <input
                    id="ticket-booking"
                    type="text"
                    value={bookingRef}
                    onChange={(e) => setBookingRef(e.target.value)}
                    placeholder="Order- of referentienummer"
                    className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ticket-note"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                  >
                    Notitie
                  </label>
                  <textarea
                    id="ticket-note"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Persoonlijke notitie"
                    className="w-full py-3 px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ticket-barcode"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1"
                  >
                    QR- of barcodewaarde
                  </label>
                  <input
                    id="ticket-barcode"
                    type="text"
                    value={barcodeValue}
                    onChange={(e) => setBarcodeValue(e.target.value)}
                    placeholder="Code"
                    className="w-full min-h-[48px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] font-mono text-[0.875rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom category selector: 6 small text buttons, selected in mint */}
          <div className="pt-3 border-t border-[var(--tk-border)]">
            <div className="text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-2">
              Categorie
            </div>
            <div role="group" aria-label="Categorie" className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setCategory(cat.id);
                      setCategoryTouched(true);
                    }}
                    className={`min-h-[40px] px-3.5 rounded-[12px] text-[0.8125rem] font-medium transition-colors ${
                      selected
                        ? 'bg-[var(--tk-secondary)] text-[var(--tk-secondary-ink)] font-semibold'
                        : 'bg-[var(--tk-surface-muted)] text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)]'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single wide save button (no Cancel button) */}
          <div className="pt-2 pb-safe sm:pb-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.9375rem] disabled:opacity-50"
            >
              {saving ? 'Bewaren...' : saveLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
