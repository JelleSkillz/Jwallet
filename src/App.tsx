import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Plus, Search, Settings, Ticket as TicketIcon, Trash2, X} from 'lucide-react';
import {AddTicketSheet} from './components/AddTicketSheet';
import {CalendarConnectModal} from './components/CalendarConnectModal';
import {CameraScannerModal} from './components/CameraScannerModal';
import {CategoryIcon} from './components/CategoryIcon';
import {CleanupModal} from './components/CleanupModal';
import {ConfirmTicketModal} from './components/ConfirmTicketModal';
import {LockScreen} from './components/LockScreen';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OriginalFileModal} from './components/OriginalFileModal';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsDrawer} from './components/SettingsDrawer';
import {TicketCard} from './components/TicketCard';
import {TicketDetailScreen} from './components/TicketDetailScreen';
import {initCalendarAuthListener} from './lib/agenda';
import {
  consumeSharedTicketPayload,
  deleteTicket,
  deleteTicketsBulk,
  getAllTickets,
  getSettings,
  groupTickets,
  isTicketExpired,
  saveSettings,
  saveTicket,
} from './lib/db';
import {checkAndDispatchReminders} from './lib/extras';
import {
  createDraftFromBarcode,
  createEmptyManualDraft,
  ingestTicketFile,
} from './lib/ingest';
import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  type AppSettings,
  type BarcodeFormat,
  type ParsedTicketDraft,
  type Ticket,
  type TicketGroup,
} from './types';

type ActiveTab = 'komend' | 'vervallen';

export default function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('komend');
  const [searchQuery, setSearchQuery] = useState('');

  // Flow states
  const [addSheetOpen, setAddSheetOpen] = useState(false);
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const refreshTickets = useCallback(async () => {
    const all = await getAllTickets();
    setTickets(all);
    return all;
  }, []);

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
        showToast(
          'Bestand kon niet worden uitgelezen. Probeer een scherpere foto of vul het ticket handmatig aan.',
        );
        setAddSheetOpen(false);
        setConfirmMode('create');
        setEditingTicket(null);
        setActiveDraft(createEmptyManualDraft(extraText));
        setDraftNotice(
          'Automatisch uitlezen is niet gelukt bij dit bestand. Je kunt het ticket hieronder handmatig invullen.',
        );
        setConfirmOpen(true);
      } finally {
        setIngesting(false);
      }
    },
    [showToast],
  );

  // Initial load: IndexedDB tickets, settings, and Web Share Target payload
  useEffect(() => {
    let active = true;

    const boot = async () => {
      try {
        const [loadedTickets, loadedSettings] = await Promise.all([
          getAllTickets(),
          getSettings(),
        ]);
        if (!active) return;
        setTickets(loadedTickets);
        setSettings(loadedSettings);
        if (!loadedSettings.lockEnabled) {
          setUnlocked(true);
        }

        // Handle incoming Android / PWA Web Share Target files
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
            setDraftNotice('Gedeelde tekst uitgelezen — kijk de velden even na.');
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

  // Local reminder check on load and every 5 minutes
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

  // Split upcoming vs expired automatically (no manual action required)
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

  // Filtered by search query (title + venue/address only)
  const filteredTickets = useMemo(() => {
    const pool = activeTab === 'komend' ? upcomingTickets : expiredTickets;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q) ||
        (t.address || '').toLowerCase().includes(q),
    );
  }, [activeTab, upcomingTickets, expiredTickets, searchQuery]);

  // All grouped tickets for looking up active detail group cleanly
  const allGroupsMap = useMemo(() => {
    const map = new Map<string, TicketGroup>();
    const combined = [
      ...groupTickets(upcomingTickets, 'asc'),
      ...groupTickets(expiredTickets, 'desc'),
    ];
    for (const g of combined) {
      map.set(g.groupKey, g);
    }
    return map;
  }, [upcomingTickets, expiredTickets]);

  // "Eerstvolgende" hero group pinned at top of Komend tab
  const nextUpcomingGroup = useMemo(() => {
    if (activeTab !== 'komend' || searchQuery.trim().length > 0) return null;
    const groups = groupTickets(upcomingTickets, 'asc');
    return groups[0] || null;
  }, [activeTab, searchQuery, upcomingTickets]);

  // Categorized groups sorted by date within each category
  const categorizedSections = useMemo(() => {
    const sortDir = activeTab === 'komend' ? 'asc' : 'desc';
    return CATEGORIES.map((cat) => {
      const catTickets = filteredTickets.filter((t) => t.category === cat.id);
      const groups = groupTickets(catTickets, sortDir);
      return {category: cat, groups, ticketCount: catTickets.length};
    }).filter((section) => section.groups.length > 0);
  }, [filteredTickets, activeTab]);

  const activeDetailGroup = selectedGroupKey ? allGroupsMap.get(selectedGroupKey) || null : null;

  const handleBarcodeScanned = useCallback((value: string, format: BarcodeFormat) => {
    setCameraOpen(false);
    setAddSheetOpen(false);
    setConfirmMode('create');
    setEditingTicket(null);
    setActiveDraft(createDraftFromBarcode(value, format));
    setDraftNotice(
      'Code gescand! Vul de titel, datum en plaats aan en tik op Bewaren.',
    );
    setConfirmOpen(true);
  }, []);

  const handleOpenManual = useCallback(() => {
    setAddSheetOpen(false);
    setCameraOpen(false);
    setConfirmMode('create');
    setEditingTicket(null);
    setActiveDraft(createEmptyManualDraft());
    setDraftNotice(undefined);
    setConfirmOpen(true);
  }, []);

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
      showToast(`"${ticket.title}" bewaard in TicketKluis.`);
      if (options.addToCalendar) {
        setCalendarModalMode('create');
        setCalendarModalTicket(ticket);
      }
    } else {
      showToast('Ticket bijgewerkt.');
      if (options.updateExistingCalendarEvent && ticket.calendarEventId) {
        setCalendarModalMode('update');
        setCalendarModalTicket(ticket);
      }
    }
  };

  const handleDeleteTicket = async (ticket: Ticket) => {
    await deleteTicket(ticket.id);
    const updated = await refreshTickets();
    showToast(`"${ticket.title}" verwijderd.`);

    // If no tickets remain in this group, close detail screen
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0D1117] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          TicketKluis laden...
        </div>
      </div>
    );
  }

  if (settings.lockEnabled && !unlocked) {
    return <LockScreen settings={settings} onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <div
      className="min-h-screen bg-[#F6F7F9] dark:bg-[#0D1117] text-[#0F172A] dark:text-[#F1F5F9] pb-28"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Hidden file input for switching directly from Camera to File picker */}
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

      {/* Compact Top App Bar (<= 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 bg-[#F6F7F9]/90 dark:bg-[#0D1117]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1F2630]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
              TicketKluis
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Instellingen openen"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <Settings className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* Search bar (title & venue only) + Komend / Vervallen tabs */}
        <section aria-label="Zoeken en overzicht" className="space-y-3.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Zoek op titel of plaats..."
              aria-label="Zoek ticket op titel of plaats"
              className="w-full min-h-[48px] pl-11 pr-11 rounded-2xl bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#262D38] text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1A56DB] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Zoekveld wissen"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Ticketstatus"
              className="inline-flex items-center p-1 rounded-xl bg-slate-200/75 dark:bg-[#161B22] border border-slate-200/70 dark:border-[#262D38] w-full sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'komend'}
                onClick={() => setActiveTab('komend')}
                className={`flex-1 sm:flex-none min-h-[44px] px-5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 ${
                  activeTab === 'komend'
                    ? 'bg-white dark:bg-[#232B37] text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Komend</span>
                <span className="font-mono tabular-nums text-xs opacity-70">
                  {upcomingTickets.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'vervallen'}
                onClick={() => setActiveTab('vervallen')}
                className={`flex-1 sm:flex-none min-h-[44px] px-5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 ${
                  activeTab === 'vervallen'
                    ? 'bg-white dark:bg-[#232B37] text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Vervallen</span>
                <span className="font-mono tabular-nums text-xs opacity-70">
                  {expiredTickets.length}
                </span>
              </button>
            </div>

            {activeTab === 'vervallen' && expiredTickets.length > 0 && (
              <button
                type="button"
                onClick={() => setCleanupOpen(true)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#2A3340] bg-white dark:bg-[#161B22] text-rose-700 dark:text-rose-400 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Opruimen</span>
              </button>
            )}
          </div>
        </section>

        {/* Empty state when vault has no tickets at all */}
        {tickets.length === 0 ? (
          <section className="rounded-3xl bg-white dark:bg-[#161B22] border border-slate-200/90 dark:border-[#262D38] px-6 py-12 sm:py-16 text-center max-w-xl mx-auto">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-[#1A56DB] dark:text-[#60A5FA] flex items-center justify-center">
              <TicketIcon className="w-7 h-7" aria-hidden="true" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-950 dark:text-white">
              Bewaar al je tickets veilig op zak
            </h1>
            <p className="mt-2.5 text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
              Voeg een PDF, foto of QR-code toe — of deel een ticket rechtstreeks vanuit Gmail naar
              TicketKluis. Alles blijft offline op je toestel en opent razendsnel aan de ingang.
            </p>
            <button
              type="button"
              onClick={() => setAddSheetOpen(true)}
              className="mt-7 min-h-[52px] px-7 rounded-2xl bg-[#1A56DB] hover:bg-[#1E40AF] text-white font-semibold text-base inline-flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.985]"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Ticket toevoegen</span>
            </button>
          </section>
        ) : categorizedSections.length === 0 ? (
          <section className="rounded-3xl bg-white dark:bg-[#161B22] border border-slate-200/80 dark:border-[#262D38] px-6 py-10 text-center max-w-lg mx-auto">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {searchQuery.trim()
                ? 'Geen tickets gevonden'
                : activeTab === 'komend'
                  ? 'Geen komende tickets'
                  : 'Geen vervallen tickets'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {searchQuery.trim()
                ? `Geen enkel ticket komt overeen met "${searchQuery}".`
                : activeTab === 'komend'
                  ? 'Tik op + om een nieuw ticket toe te voegen.'
                  : 'Voorbije tickets verschijnen hier automatisch zodra het evenement afgelopen is.'}
            </p>
            {activeTab === 'komend' && !searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setAddSheetOpen(true)}
                className="mt-5 min-h-[48px] px-6 rounded-xl bg-[#1A56DB] text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-[#1E40AF]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ticket toevoegen</span>
              </button>
            )}
          </section>
        ) : (
          <div className="space-y-8">
            {/* Next upcoming ticket spotlight ("Eerstvolgende") */}
            {nextUpcomingGroup && (
              <section aria-label="Eerstvolgende ticket">
                <TicketCard
                  group={nextUpcomingGroup}
                  featured
                  onSelect={(group) => {
                    setSelectedGroupKey(group.groupKey);
                    setSelectedTicketId(group.primary.id);
                  }}
                />
              </section>
            )}

            {/* Categorized ticket sections */}
            {categorizedSections.map(({category, groups, ticketCount}) => (
              <section key={category.id} aria-labelledby={`cat-heading-${category.id}`}>
                <div className="flex items-center justify-between gap-2 mb-3 px-0.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span style={{color: category.color}} className="shrink-0">
                      <CategoryIcon category={category.id} className="w-5 h-5" />
                    </span>
                    <h2
                      id={`cat-heading-${category.id}`}
                      className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
                    >
                      {category.label}
                    </h2>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {ticketCount} {ticketCount === 1 ? 'ticket' : 'tickets'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {groups.map((group) => (
                    <TicketCard
                      key={group.groupKey}
                      group={group}
                      expired={activeTab === 'vervallen'}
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
      </main>

      {/* Single "+" FAB in bottom-right thumb zone */}
      <button
        type="button"
        onClick={() => setAddSheetOpen(true)}
        aria-label="Ticket toevoegen"
        className="fixed bottom-5 right-5 z-30 h-14 px-5 rounded-2xl bg-[#1A56DB] hover:bg-[#1E40AF] text-white shadow-lg shadow-[#1A56DB]/25 inline-flex items-center justify-center gap-2 font-semibold text-base transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A56DB]"
      >
        <Plus className="w-6 h-6" aria-hidden="true" />
        <span className="hidden sm:inline">Ticket toevoegen</span>
      </button>

      {/* Non-intrusive toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 text-sm font-medium text-center shadow-xl"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />

      {/* Modals & Screens */}
      <AddTicketSheet
        open={addSheetOpen}
        busy={ingesting}
        onClose={() => setAddSheetOpen(false)}
        onFileSelected={(file) => handleFileSelected(file)}
        onOpenCamera={() => {
          setAddSheetOpen(false);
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
          hiddenFileInputRef.current?.click();
        }}
        onSwitchToManual={handleOpenManual}
      />

      <ConfirmTicketModal
        open={confirmOpen}
        mode={confirmMode}
        draft={activeDraft}
        existingTicket={editingTicket}
        initialNotice={draftNotice}
        defaultAddToCalendar={settings.autoAddToCalendarDefault}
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
          onAddToCalendar={(t) => {
            setCalendarModalMode(t.calendarEventId ? 'update' : 'create');
            setCalendarModalTicket(t);
          }}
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
          await refreshTickets();
        }}
        onCalendarAuthChanged={() => setCalendarAuthTick((n) => n + 1)}
      />
    </div>
  );
}
