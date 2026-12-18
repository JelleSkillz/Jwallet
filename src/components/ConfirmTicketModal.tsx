import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Loader2,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import {parseTicketWithAI} from '../lib/ai';
import {findDuplicateTicket} from '../lib/db';
import {detectCategoryByKeywords, shouldOfferAiFallback} from '../lib/parse';
import {formatLabel} from '../lib/qr';
import {
  CATEGORIES,
  type BarcodeFormat,
  type ParsedTicketDraft,
  type Ticket,
  type TicketCategory,
} from '../types';
import {CategoryIcon} from './CategoryIcon';

interface ConfirmTicketModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  draft: ParsedTicketDraft | null;
  existingTicket?: Ticket | null;
  initialNotice?: string;
  defaultAddToCalendar: boolean;
  onClose: () => void;
  onSave: (
    ticket: Ticket,
    options: {addToCalendar: boolean; updateExistingCalendarEvent: boolean},
  ) => Promise<void>;
  onOpenExistingDuplicate?: (ticket: Ticket) => void;
}

export const ConfirmTicketModal: React.FC<ConfirmTicketModalProps> = ({
  open,
  mode,
  draft,
  existingTicket,
  initialNotice,
  defaultAddToCalendar,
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
  const [addToCalendar, setAddToCalendar] = useState(defaultAddToCalendar);
  const [updateCalendarEvent, setUpdateCalendarEvent] = useState(true);

  const [aiBusy, setAiBusy] = useState(false);
  const [aiDone, setAiDone] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateTicket, setDuplicateTicket] = useState<Ticket | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAiBusy(false);
    setAiDone(false);
    setAiError(null);
    setFormError(null);
    setDuplicateTicket(null);
    setCategoryTouched(false);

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

  if (!open) return null;

  const canOfferAi =
    mode === 'create' &&
    draft !== null &&
    !aiDone &&
    (Boolean(draft.originalFile) || Boolean(draft.rawText)) &&
    shouldOfferAiFallback(draft);

  const handleAiFallback = async () => {
    if (!draft) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const aiData = await parseTicketWithAI({
        originalFile: draft.originalFile,
        extractedText: draft.rawText,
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

      // Category stays strictly rule-based (keyword match), NEVER chosen by AI
      if (!categoryTouched && category === 'overig') {
        const keywordCat = detectCategoryByKeywords(
          [nextTitle, nextVenue, nextAddress, draft.rawText || ''].join(' '),
        );
        setCategory(keywordCat);
      }

      setAiDone(true);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Slim inlezen met AI is mislukt. Vul het ticket handmatig aan.',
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
      setFormError('Vul minstens een titel in voor je ticket.');
      return;
    }
    if (!startDate.trim()) {
      setFormError('Kies een datum en uur zodat we je ticket op de juiste plek zetten.');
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
            : crypto.randomUUID ? crypto.randomUUID() : `tk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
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
        originalFile:
          mode === 'edit' ? existingTicket?.originalFile : draft?.originalFile,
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
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Opslaan mislukt. Probeer opnieuw.',
      );
    } finally {
      setSaving(false);
    }
  };

  const titleNeedsCheck =
    mode === 'create' && draft && (!draft.title.value || draft.title.confidence === 'laag') && !aiDone;
  const dateNeedsCheck =
    mode === 'create' &&
    draft &&
    (!draft.startDate.value || draft.startDate.confidence === 'laag') &&
    !aiDone;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-ticket-heading"
    >
      <div className="w-full sm:max-w-lg max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161B22] border-t sm:border border-slate-200 dark:border-[#262D38] shadow-2xl overflow-hidden">
        {/* Sticky header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-[#242B35] shrink-0">
          <div>
            <h2
              id="confirm-ticket-heading"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {mode === 'edit' ? 'Ticket bewerken' : 'Ticket controleren'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'edit'
                ? 'Pas de gegevens aan en bewaar.'
                : 'Kijk de uitgelezen velden even na vóór je bewaart.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form id="confirm-ticket-form" onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {initialNotice && mode === 'create' && (
            <div className="rounded-2xl bg-slate-100/90 dark:bg-[#1C232D] px-4 py-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {initialNotice}
            </div>
          )}

          {/* Duplicate warning */}
          {duplicateTicket && (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-950 dark:text-amber-100">
                  <p className="font-bold">Dit ticket heb je al</p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-200">
                    Dezelfde QR-code of hetzelfde boekingsnummer staat al bij{' '}
                    <strong>{duplicateTicket.title}</strong>.
                  </p>
                </div>
              </div>
              {onOpenExistingDuplicate && (
                <button
                  type="button"
                  onClick={() => onOpenExistingDuplicate(duplicateTicket)}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 transition-colors"
                >
                  Open bestaand ticket
                </button>
              )}
            </div>
          )}

          {/* Optional Gemini AI fallback: ONLY when title/date missing or low confidence */}
          {canOfferAi && (
            <div className="rounded-2xl border border-slate-200 dark:border-[#2A3340] bg-slate-50 dark:bg-[#1B222C] p-4 space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                Dit ticket wordt naar Google AI gestuurd.
              </p>
              <button
                type="button"
                disabled={aiBusy}
                onClick={handleAiFallback}
                className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {aiBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Gegevens worden uitgelezen...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Slim inlezen met AI</span>
                  </>
                )}
              </button>
              {aiError && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {aiError}
                </p>
              )}
            </div>
          )}

          {aiDone && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Velden aangevuld met AI — controleer even of alles klopt.</span>
            </div>
          )}

          {/* Thumbnail + barcode summary */}
          {(draft?.thumbnailDataUrl || barcodeValue) && (
            <div className="flex items-center gap-3.5 py-2 border-b border-slate-100 dark:border-[#242B35]">
              {draft?.thumbnailDataUrl && (
                <img
                  src={draft.thumbnailDataUrl}
                  alt="Voorbeeld van ticket"
                  referrerPolicy="no-referrer"
                  className="w-12 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0 bg-white"
                />
              )}
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <QrCode className="w-4 h-4 text-[#1A56DB] dark:text-[#60A5FA]" aria-hidden="true" />
                  <span>
                    {barcodeValue
                      ? `${formatLabel(barcodeFormat)} herkend`
                      : 'Geen barcode gevonden (origineel blijft bewaard)'}
                  </span>
                </div>
                {barcodeValue && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {barcodeValue}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Title */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="ticket-title"
                className="text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Titel *
              </label>
              {titleNeedsCheck && (
                <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                  Controleer even
                </span>
              )}
            </div>
            <input
              id="ticket-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="bv. Stromae, Kinepolis, NMBS Antwerpen → Brussel"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 text-base focus:outline-none focus:border-[#1A56DB]"
            />
          </div>

          {/* Category selector */}
          <div>
            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Categorie
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      setCategoryTouched(true);
                    }}
                    className={`min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#1A56DB] bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-slate-950 dark:text-white'
                        : 'border-slate-200 dark:border-[#2A3340] bg-white dark:bg-[#0D1117] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1C232D]'
                    }`}
                  >
                    <span style={{color: cat.color}} className="shrink-0">
                      <CategoryIcon category={cat.id} className="w-4 h-4" />
                    </span>
                    <span className="truncate">{cat.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Start & End Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="ticket-start"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Startdatum en uur *
                </label>
                {dateNeedsCheck && (
                  <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                    Controleer even
                  </span>
                )}
              </div>
              <input
                id="ticket-start"
                type="datetime-local"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-sm tabular-nums focus:outline-none focus:border-[#1A56DB]"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-end"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Einde (optioneel)
              </label>
              <input
                id="ticket-end"
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-sm tabular-nums focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
          </div>

          {/* Venue & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ticket-venue"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Plaats / locatie
              </label>
              <input
                id="ticket-venue"
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="bv. Ancienne Belgique"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 text-base focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
            <div>
              <label
                htmlFor="ticket-address"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Adres (voor Google Maps)
              </label>
              <input
                id="ticket-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="bv. Anspachlaan 110, Brussel"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 text-base focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
          </div>

          {/* Seat, BookingRef, Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="ticket-seat"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Zitplaats
              </label>
              <input
                id="ticket-seat"
                type="text"
                value={seat}
                onChange={(e) => setSeat(e.target.value)}
                placeholder="bv. Rij 8, Stoel 14"
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
            <div>
              <label
                htmlFor="ticket-ref"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Boekingsnummer
              </label>
              <input
                id="ticket-ref"
                type="text"
                value={bookingRef}
                onChange={(e) => setBookingRef(e.target.value)}
                placeholder="bv. TM-948271"
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-sm focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
            <div>
              <label
                htmlFor="ticket-price"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Prijs
              </label>
              <input
                id="ticket-price"
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="bv. € 45,00"
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-sm focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
          </div>

          {/* Personal Note */}
          <div>
            <label
              htmlFor="ticket-note"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Notitie (optioneel)
            </label>
            <input
              id="ticket-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="bv. Afspraak om 19u aan de hoofdingang"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 text-base focus:outline-none focus:border-[#1A56DB]"
            />
          </div>

          {/* Manual barcode input when none detected */}
          {!draft?.barcodeValue && (
            <div>
              <label
                htmlFor="ticket-barcode"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                QR- of barcodewaarde (optioneel)
              </label>
              <input
                id="ticket-barcode"
                type="text"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                placeholder="Code of nummer op het ticket"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2F3947] bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-sm focus:outline-none focus:border-[#1A56DB]"
              />
            </div>
          )}

          {/* Calendar toggle */}
          {mode === 'create' ? (
            <label className="flex items-center justify-between gap-3 pt-2 cursor-pointer min-h-[48px]">
              <div className="flex items-center gap-3">
                <CalendarPlus className="w-5 h-5 text-[#1A56DB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                <div>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Meteen in agenda zetten
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Via Google Agenda of als .ics-bestand met herinnering 2u vooraf
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={addToCalendar}
                onChange={(e) => setAddToCalendar(e.target.checked)}
                className="w-5 h-5 accent-[#1A56DB] rounded cursor-pointer"
              />
            </label>
          ) : existingTicket?.calendarEventId ? (
            <label className="flex items-center justify-between gap-3 pt-2 cursor-pointer min-h-[48px]">
              <div className="flex items-center gap-3">
                <CalendarPlus className="w-5 h-5 text-[#1A56DB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                <div>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Afspraak in Google Agenda bijwerken
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    We vragen eerst bevestiging voor we je agenda aanpassen
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={updateCalendarEvent}
                onChange={(e) => setUpdateCalendarEvent(e.target.checked)}
                className="w-5 h-5 accent-[#1A56DB] rounded cursor-pointer"
              />
            </label>
          ) : null}

          {formError && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400 font-medium">
              {formError}
            </p>
          )}
        </form>

        {/* Sticky footer CTA */}
        <div className="px-5 py-3.5 pb-safe sm:pb-4 border-t border-slate-100 dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-[#2A3340] text-slate-700 dark:text-slate-200 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Annuleren
          </button>
          <button
            type="submit"
            form="confirm-ticket-form"
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1A56DB] hover:bg-[#1E40AF] text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Bewaren...</span>
              </>
            ) : (
              <span>{mode === 'edit' ? 'Wijzigingen bewaren' : 'Bewaren'}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
