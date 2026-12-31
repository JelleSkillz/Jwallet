import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, CreditCard, Plus, QrCode, Search, Settings, Trash2, X} from 'lucide-react';
import {AddTicketSheet} from './components/AddTicketSheet';
import {CalendarConnectModal} from './components/CalendarConnectModal';
import {CameraScannerModal} from './components/CameraScannerModal';
import {CleanupModal} from './components/CleanupModal';
import {ConfirmTicketModal} from './components/ConfirmTicketModal';
import {LockScreen} from './components/LockScreen';
import {LoyaltyCardDetailScreen} from './components/LoyaltyCardDetailScreen';
import {LoyaltyCardModal} from './components/LoyaltyCardModal';
import {LoyaltyCardsView} from './components/LoyaltyCardsView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OriginalFileModal} from './components/OriginalFileModal';
import {SettingsDrawer} from './components/SettingsDrawer';
import {TicketCard} from './components/TicketCard';
import {TicketDetailScreen} from './components/TicketDetailScreen';
import {downloadTicketIcs, initCalendarAuthListener, openNativeAndroidCalendar} from './lib/agenda';
import {
  consumeSharedTicketPayload,
  deleteLoyaltyCard,
  deleteTicket,
  deleteTicketsBulk,
  getAllLoyaltyCards,
  getAllTickets,
  getSettings,
  groupTickets,
  isTicketExpired,
  saveLoyaltyCard,
  saveSettings,
  saveTicket,
  seedDefaultLoyaltyCardsIfNeeded,
} from './lib/db';
import {checkAndDispatchReminders} from './lib/extras';
import {
  createDraftFromBarcode,
  createEmptyManualDraft,
  ingestTicketFile,
} from './lib/ingest';
import {DEFAULT_LOYALTY_CARDS, type LoyaltyStorePreset} from './lib/loyaltyStores';
import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  type AppSettings,
  type BarcodeFormat,
  type LoyaltyCard,
  type ParsedTicketDraft,
  type Ticket,
  type TicketCategory,
  type TicketGroup,
} from './types';

function getMonthHeader(startDateStr: string): {key: string; label: string} {
  if (!startDateStr) return {key: 'geen-datum', label: 'Zonder datum'};
  const d = new Date(startDateStr);
  if (Number.isNaN(d.getTime())) return {key: 'geen-datum', label: 'Zonder datum'};
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const label = new Intl.DateTimeFormat('nl-BE', {
    month: 'long',
    year: 'numeric',
  }).format(d);
  return {
    key: `${year}-${month}`,
    label: label.charAt(0).toUpperCase() + label.slice(1),
  };
}

export default function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCard[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);

  // Navigation & search state
  const [showExpiredView, setShowExpiredView] = useState(false);
  const [showLoyaltyView, setShowLoyaltyView] = useState(false);
  const [loyaltySearchMode, setLoyaltySearchMode] = useState(false);
  const [loyaltySearchQuery, setLoyaltySearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<'all' | TicketCategory>('all');

  // Loyalty cards flow state
  const [selectedLoyaltyCardId, setSelectedLoyaltyCardId] = useState<string | null>(null);
  const [loyaltyModalOpen, setLoyaltyModalOpen] = useState(false);
  const [editingLoyaltyCard, setEditingLoyaltyCard] = useState<LoyaltyCard | null>(null);
  const [initialLoyaltyPreset, setInitialLoyaltyPreset] = useState<LoyaltyStorePreset | null>(null);
  const [loyaltyScannedBarcode, setLoyaltyScannedBarcode] = useState<{
    value: string;
    format: BarcodeFormat;
  } | null>(null);
  const [cameraMode, setCameraMode] = useState<'ticket' | 'loyalty'>('ticket');

  // Flow states
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [linkSheetOpen, setLinkSheetOpen] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'create' | 'edit'>('create');
  const [activeDraft, setActiveDraft] = useState<ParsedTicketDraft | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | undefined>(undefined);
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);

  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | undefined>(undefined);
  const [originalViewerTicket, setOriginalViewerTicket] = useState<Ticket | null>(null);

  const [calendarModalTicket, setCalendarModalTicket] = useState<Ticket | null>(null);
  const [calendarModalMode, setCalendarModalMode] = useState<'create' | 'update'>('create');

  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [, setCalendarAuthTick] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const hiddenFileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const loyaltySearchInputRef = useRef<HTMLInputElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshTickets = useCallback(async () => {
    const all = await getAllTickets();
    setTickets(all);
    return all;
  }, []);

  const refreshLoyaltyCards = useCallback(async () => {
    const all = await getAllLoyaltyCards();
    setLoyaltyCards(all);
    return all;
  }, []);

  useEffect(() => {
    if (searchMode) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchMode]);

  useEffect(() => {
    if (loyaltySearchMode) {
      window.setTimeout(() => loyaltySearchInputRef.current?.focus(), 40);
    }
  }, [loyaltySearchMode]);

  useEffect(() => {
    if (linkSheetOpen) {
      window.setTimeout(() => linkInputRef.current?.focus(), 80);
    }
  }, [linkSheetOpen]);

  // Android hardware/gesture Back button: close topmost sheet/modal/sub-view before exiting app
  useEffect(() => {
    const win = window as Window & {__ticketKluisHandleBack?: () => boolean};
    win.__ticketKluisHandleBack = () => {
      if (originalViewerTicket) {
        setOriginalViewerTicket(null);
        return true;
      }
      if (calendarModalTicket) {
        setCalendarModalTicket(null);
        return true;
      }
      if (cleanupOpen) {
        setCleanupOpen(false);
        return true;
      }
      if (cameraOpen) {
        setCameraOpen(false);
        return true;
      }
      if (loyaltyModalOpen) {
        setLoyaltyModalOpen(false);
        setEditingLoyaltyCard(null);
        setInitialLoyaltyPreset(null);
        setLoyaltyScannedBarcode(null);
        return true;
      }
      if (selectedLoyaltyCardId) {
        setSelectedLoyaltyCardId(null);
        return true;
      }
      if (confirmOpen) {
        setConfirmOpen(false);
        setActiveDraft(null);
        setEditingTicket(null);
        return true;
      }
      if (linkSheetOpen) {
        setLinkSheetOpen(false);
        return true;
      }
      if (addSheetOpen) {
        setAddSheetOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (selectedGroupKey) {
        setSelectedGroupKey(null);
        setSelectedTicketId(undefined);
        return true;
      }
      if (loyaltySearchMode) {
        setLoyaltySearchMode(false);
        setLoyaltySearchQuery('');
        return true;
      }
      if (showLoyaltyView) {
        setShowLoyaltyView(false);
        return true;
      }
      if (searchMode) {
        setSearchMode(false);
        setSearchQuery('');
        setSearchCategory('all');
        return true;
      }
      if (showExpiredView) {
        setShowExpiredView(false);
        return true;
      }
      return false;
    };
    return () => {
      delete win.__ticketKluisHandleBack;
    };
  }, [
    originalViewerTicket,
    calendarModalTicket,
    cleanupOpen,
    cameraOpen,
    loyaltyModalOpen,
    selectedLoyaltyCardId,
    confirmOpen,
    linkSheetOpen,
    addSheetOpen,
    settingsOpen,
    selectedGroupKey,
    loyaltySearchMode,
    showLoyaltyView,
    searchMode,
    showExpiredView,
  ]);

  const handleFileSelected = useCallback(
    async (file: File, extraText?: string) => {
      setIngesting(true);
      try {
        const {draft, notice} = await ingestTicketFile(file, extraText);
        setAddSheetOpen(false);
        setCameraOpen(false);
        setConfirmMode('create');
        setEditingTicket(null);
        setActiveDraft(draft);
        setDraftNotice(notice);
        setConfirmOpen(true);
      } catch (err) {
        console.error('Bestand uitlezen mislukt:', err);
        showToast('Bestand kon niet worden uitgelezen. Vul het ticket handmatig aan.');
        setAddSheetOpen(false);
        setConfirmMode('create');
        setEditingTicket(null);
        setActiveDraft(createEmptyManualDraft(extraText));
        setDraftNotice(undefined);
        setConfirmOpen(true);
      } finally {
        setIngesting(false);
      }
    },
    [showToast],
  );

  // Initial load: IndexedDB tickets, loyalty cards, settings, and Web Share Target payload
  useEffect(() => {
    let active = true;

    const boot = async () => {
      try {
        const [loadedTickets, seededLoyalty] = await Promise.all([
          getAllTickets(),
          seedDefaultLoyaltyCardsIfNeeded(DEFAULT_LOYALTY_CARDS),
        ]);
        if (!active) return;
        setTickets(loadedTickets);
        setLoyaltyCards(seededLoyalty.cards);
        setSettings(seededLoyalty.settings);
        if (!seededLoyalty.settings.lockEnabled) {
          setUnlocked(true);
        }

        const shared = await consumeSharedTicketPayload();
        if (shared && active) {
          const url = new URL(window.location.href);
          if (url.searchParams.has('shared')) {
            url.searchParams.delete('shared');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
          const extra = [shared.sharedTitle, shared.sharedText].filter(Boolean).join('\n');
          if (shared.file) {
            await handleFileSelected(shared.file, extra);
          } else if (extra) {
            setConfirmMode('create');
            setEditingTicket(null);
            setActiveDraft(createEmptyManualDraft(extra));
            setDraftNotice(undefined);
            setConfirmOpen(true);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    boot();

    const unsubAuth = initCalendarAuthListener(() => {
      setCalendarAuthTick((n) => n + 1);
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, [handleFileSelected]);

  // Local reminder check
  useEffect(() => {
    if (loading || !settings.remindersEnabled || tickets.length === 0) return;

    const runCheck = async () => {
      const fired = checkAndDispatchReminders(tickets, settings);
      if (fired.length > 0) {
        const nextSettings: AppSettings = {
          ...settings,
          notifiedKeys: [...settings.notifiedKeys, ...fired].slice(-120),
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
      }
    };

    runCheck();
    const interval = window.setInterval(runCheck, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [loading, tickets, settings]);

  // Split upcoming vs expired automatically
  const {upcomingTickets, expiredTickets} = useMemo(() => {
    const now = new Date();
    const upcoming: Ticket[] = [];
    const expired: Ticket[] = [];
    for (const t of tickets) {
      if (isTicketExpired(t, now)) {
        expired.push(t);
      } else {
        upcoming.push(t);
      }
    }
    return {upcomingTickets: upcoming, expiredTickets: expired};
  }, [tickets]);

  const upcomingGroups = useMemo(() => groupTickets(upcomingTickets, 'asc'), [upcomingTickets]);
  const expiredGroups = useMemo(() => groupTickets(expiredTickets, 'desc'), [expiredTickets]);

  const nextUpcomingGroup = upcomingGroups[0] || null;

  // All grouped tickets for detail lookup
  const allGroupsMap = useMemo(() => {
    const map = new Map<string, TicketGroup>();
    for (const g of [...upcomingGroups, ...expiredGroups]) {
      map.set(g.groupKey, g);
    }
    return map;
  }, [upcomingGroups, expiredGroups]);

  // Visible groups depending on search mode or expired view
  const visibleGroups = useMemo(() => {
    if (showExpiredView) {
      return expiredGroups;
    }

    let pool = upcomingGroups;
    if (searchMode) {
      const q = searchQuery.trim().toLowerCase();
      pool = pool.filter((g) => {
        const t = g.primary;
        if (searchCategory !== 'all' && t.category !== searchCategory) {
          return false;
        }
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.venue.toLowerCase().includes(q) ||
          (t.address || '').toLowerCase().includes(q)
        );
      });
    }
    return pool;
  }, [showExpiredView, expiredGroups, upcomingGroups, searchMode, searchQuery, searchCategory]);

  // Group visible tickets by month
  const monthlySections = useMemo(() => {
    const map = new Map<string, {key: string; label: string; groups: TicketGroup[]}>();
    for (const g of visibleGroups) {
      const {key, label} = getMonthHeader(g.primary.startDate);
      const existing = map.get(key);
      if (existing) {
        existing.groups.push(g);
      } else {
        map.set(key, {key, label, groups: [g]});
      }
    }
    return Array.from(map.values());
  }, [visibleGroups]);

  const activeDetailGroup = selectedGroupKey ? allGroupsMap.get(selectedGroupKey) || null : null;
  const activeLoyaltyCard = useMemo(
    () => (selectedLoyaltyCardId ? loyaltyCards.find((c) => c.id === selectedLoyaltyCardId) || null : null),
    [selectedLoyaltyCardId, loyaltyCards],
  );

  const handleBarcodeScanned = useCallback(
    (value: string, format: BarcodeFormat) => {
      setCameraOpen(false);
      if (cameraMode === 'loyalty') {
        setLoyaltyScannedBarcode({value, format});
        return;
      }
      setAddSheetOpen(false);
      setConfirmMode('create');
      setEditingTicket(null);
      setActiveDraft(createDraftFromBarcode(value, format));
      setDraftNotice(undefined);
      setConfirmOpen(true);
    },
    [cameraMode],
  );

  const handleSaveLoyaltyCard = async (card: LoyaltyCard) => {
    const isEdit = Boolean(editingLoyaltyCard);
    await saveLoyaltyCard(card);
    await refreshLoyaltyCards();
    setLoyaltyModalOpen(false);
    setEditingLoyaltyCard(null);
    setInitialLoyaltyPreset(null);
    setLoyaltyScannedBarcode(null);
    showToast(isEdit ? `${card.storeName} bijgewerkt.` : `${card.storeName} toegevoegd.`);
  };

  const handleDeleteLoyaltyCard = async (card: LoyaltyCard) => {
    await deleteLoyaltyCard(card.id);
    await refreshLoyaltyCards();
    setSelectedLoyaltyCardId(null);
    showToast(`${card.storeName} verwijderd.`);
  };

  const handleOpenManual = useCallback(() => {
    setAddSheetOpen(false);
    setCameraOpen(false);
    setConfirmMode('create');
    setEditingTicket(null);
    setActiveDraft(createEmptyManualDraft());
    setDraftNotice(undefined);
    setConfirmOpen(true);
  }, []);

  const handleOpenLinkPaste = useCallback(() => {
    setAddSheetOpen(false);
    setLinkInput('');
    setLinkSheetOpen(true);
  }, []);

  const handleSubmitLink = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = linkInput.trim();
    setLinkSheetOpen(false);
    setConfirmMode('create');
    setEditingTicket(null);
    setActiveDraft(createEmptyManualDraft(raw || undefined));
    setDraftNotice(undefined);
    setConfirmOpen(true);
  };

  const triggerCalendarAction = useCallback(
    (ticket: Ticket, mode: 'create' | 'update') => {
      if (settings.calendarExportMethod === 'ics') {
        downloadTicketIcs(ticket, settings.reminderMinutesBefore);
        showToast('.ics-bestand gedownload.');
        return;
      }
      if (openNativeAndroidCalendar(ticket)) {
        showToast('Agenda geopend.');
        return;
      }
      setCalendarModalMode(mode);
      setCalendarModalTicket(ticket);
    },
    [settings.calendarExportMethod, settings.reminderMinutesBefore, showToast],
  );

  const handleSaveTicket = async (
    ticket: Ticket,
    options: {addToCalendar: boolean; updateExistingCalendarEvent: boolean},
  ) => {
    await saveTicket(ticket);
    await refreshTickets();
    setConfirmOpen(false);
    setActiveDraft(null);
    setEditingTicket(null);

    if (confirmMode === 'create') {
      showToast(`"${ticket.title}" bewaard.`);
      if (options.addToCalendar) {
        triggerCalendarAction(ticket, 'create');
      }
    } else {
      showToast('Ticket bijgewerkt.');
      if (options.updateExistingCalendarEvent && ticket.calendarEventId) {
        triggerCalendarAction(ticket, 'update');
      }
    }
  };

  const handleDeleteTicket = async (ticket: Ticket) => {
    await deleteTicket(ticket.id);
    const updated = await refreshTickets();
    showToast(`"${ticket.title}" verwijderd.`);

    const remaining = updated.filter(
      (t) =>
        t.title.trim().toLowerCase() === ticket.title.trim().toLowerCase() &&
        t.startDate.slice(0, 10) === ticket.startDate.slice(0, 10),
    );
    if (remaining.length === 0) {
      setSelectedGroupKey(null);
      setSelectedTicketId(undefined);
    }
  };

  const handleCalendarSynced = async (
    ticketId: string,
    eventId: string,
    calendarId: string,
  ) => {
    const target = tickets.find((t) => t.id === ticketId) || calendarModalTicket;
    if (!target) return;
    const updated: Ticket = {
      ...target,
      calendarEventId: eventId,
      calendarId,
      updatedAt: new Date().toISOString(),
    };
    await saveTicket(updated);
    await refreshTickets();
  };

  const handleCleanupExpired = async (ids: string[]) => {
    await deleteTicketsBulk(ids);
    await refreshTickets();
    showToast(`${ids.length} vervallen ticket(s) opgeruimd.`);
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelected(file);
    }
  };

  const closeSearchMode = () => {
    setSearchMode(false);
    setSearchQuery('');
    setSearchCategory('all');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <span className="text-[0.9375rem] text-[var(--tk-text-secondary)]">Laden...</span>
      </div>
    );
  }

  if (settings.lockEnabled && !unlocked) {
    return <LockScreen settings={settings} onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <div
      className="min-h-screen bg-[var(--tk-bg)] text-[var(--tk-text)] pb-28"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Hidden file input for File picker (from AddTicketSheet or Camera switch) */}
      <input
        ref={hiddenFileInputRef}
        type="file"
        accept="application/pdf,image/*,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileSelected(file);
          e.target.value = '';
        }}
      />

      {/* Minimal Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[var(--tk-border)]">
        <div className="max-w-2xl mx-auto px-4 min-h-[60px] py-2 flex items-center justify-between gap-2">
          {showLoyaltyView ? (
            loyaltySearchMode ? (
              <div className="w-full flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    className="w-[18px] h-[18px] text-[var(--tk-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <input
                    ref={loyaltySearchInputRef}
                    type="search"
                    value={loyaltySearchQuery}
                    onChange={(e) => setLoyaltySearchQuery(e.target.value)}
                    placeholder="Zoek winkel of kaartnummer"
                    aria-label="Zoek klantenkaart"
                    className="w-full min-h-[44px] pl-10 pr-9 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                  />
                  {loyaltySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setLoyaltySearchQuery('')}
                      aria-label="Zoekveld wissen"
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--tk-text-secondary)]"
                    >
                      <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLoyaltySearchMode(false);
                    setLoyaltySearchQuery('');
                  }}
                  className="min-h-[44px] px-2 text-[0.9375rem] font-medium text-[var(--tk-primary-ink)] shrink-0"
                >
                  Annuleer
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLoyaltyView(false);
                      setLoyaltySearchMode(false);
                      setLoyaltySearchQuery('');
                    }}
                    aria-label="Terug naar tickets"
                    className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                  >
                    <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <h1 className="text-[1.25rem] font-bold tracking-tight text-[var(--tk-text)] truncate">
                    Klantenkaarten
                  </h1>
                </div>

                {loyaltyCards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLoyaltySearchMode(true)}
                    aria-label="Zoek klantenkaart"
                    className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                  >
                    <Search className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </>
            )
          ) : showExpiredView ? (
            <>
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowExpiredView(false)}
                  aria-label="Terug naar komende tickets"
                  className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                >
                  <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                </button>
                <h1 className="text-[1.25rem] font-bold tracking-tight text-[var(--tk-text)] truncate">
                  Vervallen tickets
                </h1>
              </div>

              {expiredTickets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCleanupOpen(true)}
                  className="min-h-[44px] px-3 rounded-[12px] text-[0.875rem] font-medium text-[var(--tk-danger)] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  <span>Opruimen</span>
                </button>
              )}
            </>
          ) : searchMode ? (
            <div className="w-full flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-[18px] h-[18px] text-[var(--tk-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Zoek ticket of plaats"
                  aria-label="Zoek ticket op titel of plaats"
                  className="w-full min-h-[44px] pl-10 pr-9 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Zoekveld wissen"
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--tk-text-secondary)]"
                  >
                    <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={closeSearchMode}
                className="min-h-[44px] px-2 text-[0.9375rem] font-medium text-[var(--tk-primary-ink)] shrink-0"
              >
                Annuleer
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-[1.75rem] font-bold tracking-tight text-[var(--tk-text)] truncate">
                TicketKluis
              </h1>

              <div className="flex items-center shrink-0 -mr-1.5">
                <button
                  type="button"
                  onClick={() => setSearchMode(true)}
                  aria-label="Zoeken"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                >
                  <Search className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!nextUpcomingGroup}
                  onClick={() => {
                    if (!nextUpcomingGroup) return;
                    setSelectedGroupKey(nextUpcomingGroup.groupKey);
                    setSelectedTicketId(nextUpcomingGroup.primary.id);
                  }}
                  aria-label="Inkom QR openen"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] disabled:opacity-30"
                >
                  <QrCode className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowLoyaltyView(true)}
                  aria-label="Klantenkaarten"
                  title="Klantenkaarten"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                >
                  <CreditCard className="w-[21px] h-[21px]" strokeWidth={1.7} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Instellingen"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
                >
                  <Settings className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Category text filters — visible ONLY in search mode */}
        {searchMode && !showExpiredView && !showLoyaltyView && (
          <div
            role="group"
            aria-label="Filter op categorie"
            className="max-w-2xl mx-auto px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              aria-pressed={searchCategory === 'all'}
              onClick={() => setSearchCategory('all')}
              className={`min-h-[36px] px-3 rounded-[12px] text-[0.8125rem] font-medium whitespace-nowrap shrink-0 transition-colors ${
                searchCategory === 'all'
                  ? 'bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold'
                  : 'text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)]'
              }`}
            >
              Alles
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={searchCategory === cat.id}
                onClick={() => setSearchCategory(cat.id)}
                className={`min-h-[36px] px-3 rounded-[12px] text-[0.8125rem] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  searchCategory === cat.id
                    ? 'bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold'
                    : 'text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)]'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-3">
        {showLoyaltyView ? (
          <LoyaltyCardsView
            cards={loyaltyCards}
            searchQuery={loyaltySearchQuery}
            onSelectCard={(card) => setSelectedLoyaltyCardId(card.id)}
            onQuickAddPreset={(preset) => {
              setEditingLoyaltyCard(null);
              setInitialLoyaltyPreset(preset);
              setLoyaltyScannedBarcode(null);
              setLoyaltyModalOpen(true);
            }}
            onOpenAdd={() => {
              setEditingLoyaltyCard(null);
              setInitialLoyaltyPreset(null);
              setLoyaltyScannedBarcode(null);
              setLoyaltyModalOpen(true);
            }}
          />
        ) : (
          <>
            {monthlySections.length === 0 ? (
              <div className="py-20 text-center">
                <p className="text-[1rem] font-semibold text-[var(--tk-text)]">
                  {searchMode
                    ? 'Geen tickets gevonden'
                    : showExpiredView
                      ? 'Geen vervallen tickets'
                      : 'Nog geen tickets'}
                </p>
                {!searchMode && !showExpiredView && (
                  <button
                    type="button"
                    onClick={() => setAddSheetOpen(true)}
                    className="mt-5 min-h-[48px] px-6 rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.9375rem] inline-flex items-center justify-center gap-2"
                  >
                    <Plus className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                    <span>Ticket toevoegen</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {monthlySections.map((section) => (
                  <section key={section.key} aria-labelledby={`month-${section.key}`}>
                    <h2
                      id={`month-${section.key}`}
                      className="text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] pb-2 border-b border-[var(--tk-border)]"
                    >
                      {section.label}
                    </h2>
                    <div>
                      {section.groups.map((group) => (
                        <TicketCard
                          key={group.groupKey}
                          group={group}
                          expired={showExpiredView}
                          showCountdown={
                            !showExpiredView &&
                            !searchMode &&
                            nextUpcomingGroup?.groupKey === group.groupKey
                          }
                          onSelect={(g) => {
                            setSelectedGroupKey(g.groupKey);
                            setSelectedTicketId(g.primary.id);
                          }}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* Quiet secondary links at bottom of Home (no tabs) */}
            {!showExpiredView && !searchMode && (
              <div className="mt-8 pt-2 flex items-center justify-center gap-1 flex-wrap text-center">
                <button
                  type="button"
                  onClick={() => setShowLoyaltyView(true)}
                  className="min-h-[44px] px-3 text-[0.875rem] font-medium text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)] tabular-nums"
                >
                  Klantenkaarten ({loyaltyCards.length})
                </button>
                <span className="text-[var(--tk-text-secondary)] opacity-40" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setShowExpiredView(true)}
                  className="min-h-[44px] px-3 text-[0.875rem] font-medium text-[var(--tk-text-secondary)] hover:text-[var(--tk-text)] tabular-nums"
                >
                  Vervallen tickets ({expiredTickets.length})
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* 56px Periwinkle "+" FAB */}
      {!showExpiredView && (
        <button
          type="button"
          onClick={() => {
            if (showLoyaltyView) {
              setEditingLoyaltyCard(null);
              setInitialLoyaltyPreset(null);
              setLoyaltyScannedBarcode(null);
              setLoyaltyModalOpen(true);
            } else {
              setAddSheetOpen(true);
            }
          }}
          aria-label={showLoyaltyView ? 'Klantenkaart toevoegen' : 'Ticket toevoegen'}
          className="fixed bottom-6 right-5 z-30 w-14 h-14 rounded-[16px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tk-primary-ink)]"
        >
          <Plus className="w-7 h-7" strokeWidth={2} aria-hidden="true" />
        </button>
      )}

      {/* Minimal toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] rounded-[12px] bg-[#111827] text-white px-4 py-3 text-[0.875rem] font-medium text-center"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />

      {/* Link paste mini-sheet */}
      {linkSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="link-paste-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLinkSheetOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmitLink}
            className="w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-white px-5 pt-4 pb-safe sm:pb-6 tk-sheet-enter"
          >
            <div className="w-10 h-1 rounded-full bg-[#E5E7EB] mx-auto mb-4 sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 id="link-paste-title" className="text-[1.25rem] font-bold text-[var(--tk-text)]">
                Link plakken
              </h2>
              <button
                type="button"
                onClick={() => setLinkSheetOpen(false)}
                aria-label="Sluiten"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text-secondary)]"
              >
                <X className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
            <input
              ref={linkInputRef}
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://..."
              aria-label="Ticketlink"
              className="w-full min-h-[48px] px-4 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
            />
            <button
              type="submit"
              className="mt-4 w-full min-h-[48px] rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.9375rem]"
            >
              Doorgaan
            </button>
          </form>
        </div>
      )}

      {/* Sheets & Screens */}
      <AddTicketSheet
        open={addSheetOpen}
        busy={ingesting}
        onClose={() => setAddSheetOpen(false)}
        onOpenFile={() => {
          setAddSheetOpen(false);
          hiddenFileInputRef.current?.click();
        }}
        onOpenLink={handleOpenLinkPaste}
        onOpenCamera={() => {
          setAddSheetOpen(false);
          setCameraMode('ticket');
          setCameraOpen(true);
        }}
        onOpenManual={handleOpenManual}
      />

      <CameraScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScanned={handleBarcodeScanned}
        onSwitchToFile={() => {
          setCameraOpen(false);
          if (cameraMode === 'ticket') {
            hiddenFileInputRef.current?.click();
          }
        }}
        onSwitchToManual={() => {
          if (cameraMode === 'loyalty') {
            setCameraOpen(false);
          } else {
            handleOpenManual();
          }
        }}
      />

      <ConfirmTicketModal
        open={confirmOpen}
        mode={confirmMode}
        draft={activeDraft}
        existingTicket={editingTicket}
        initialNotice={draftNotice}
        defaultAddToCalendar={settings.autoAddToCalendarDefault}
        geminiApiKey={settings.geminiApiKey}
        onClose={() => {
          setConfirmOpen(false);
          setActiveDraft(null);
          setEditingTicket(null);
        }}
        onSave={handleSaveTicket}
        onOpenExistingDuplicate={(dup) => {
          setConfirmOpen(false);
          const groupKey = `${dup.title.trim().toLowerCase().replace(/\s+/g, ' ')}__${dup.startDate.slice(0, 10)}`;
          setSelectedGroupKey(groupKey);
          setSelectedTicketId(dup.id);
        }}
      />

      {activeDetailGroup && (
        <TicketDetailScreen
          group={activeDetailGroup}
          initialTicketId={selectedTicketId}
          onClose={() => {
            setSelectedGroupKey(null);
            setSelectedTicketId(undefined);
          }}
          onAddToCalendar={(t) =>
            triggerCalendarAction(t, t.calendarEventId ? 'update' : 'create')
          }
          onOpenOriginal={(t) => setOriginalViewerTicket(t)}
          onEdit={(t) => {
            setConfirmMode('edit');
            setEditingTicket(t);
            setActiveDraft(null);
            setDraftNotice(undefined);
            setConfirmOpen(true);
          }}
          onDelete={handleDeleteTicket}
        />
      )}

      {activeLoyaltyCard && (
        <LoyaltyCardDetailScreen
          card={activeLoyaltyCard}
          onClose={() => setSelectedLoyaltyCardId(null)}
          onEdit={(card) => {
            setEditingLoyaltyCard(card);
            setInitialLoyaltyPreset(null);
            setLoyaltyScannedBarcode(null);
            setLoyaltyModalOpen(true);
          }}
          onDelete={handleDeleteLoyaltyCard}
        />
      )}

      <LoyaltyCardModal
        open={loyaltyModalOpen}
        editingCard={editingLoyaltyCard}
        initialPreset={initialLoyaltyPreset}
        scannedBarcode={loyaltyScannedBarcode}
        onClose={() => {
          setLoyaltyModalOpen(false);
          setEditingLoyaltyCard(null);
          setInitialLoyaltyPreset(null);
          setLoyaltyScannedBarcode(null);
        }}
        onOpenCamera={() => {
          setCameraMode('loyalty');
          setCameraOpen(true);
        }}
        onSave={handleSaveLoyaltyCard}
      />

      <OriginalFileModal
        ticket={originalViewerTicket}
        onClose={() => setOriginalViewerTicket(null)}
      />

      <CalendarConnectModal
        open={Boolean(calendarModalTicket)}
        ticket={calendarModalTicket}
        mode={calendarModalMode}
        onClose={() => setCalendarModalTicket(null)}
        onSynced={handleCalendarSynced}
      />

      <CleanupModal
        open={cleanupOpen}
        tickets={tickets}
        onClose={() => setCleanupOpen(false)}
        onConfirmCleanup={handleCleanupExpired}
      />

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        ticketCount={tickets.length}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onBackupImported={async () => {
          await Promise.all([refreshTickets(), refreshLoyaltyCards()]);
        }}
        onCalendarAuthChanged={() => setCalendarAuthTick((n) => n + 1)}
      />
    </div>
  );
}
