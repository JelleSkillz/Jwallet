import React, {useEffect, useRef, useState} from 'react';
import {Download, Upload, X} from 'lucide-react';
import {getCalendarAuthStatus, signOutGoogleCalendar} from '../lib/agenda';
import {exportBackupJson, importBackupJson} from '../lib/db';
import {
  hashPin,
  isPlatformBiometricAvailable,
  registerWebAuthnLock,
} from '../lib/extras';
import type {AppSettings} from '../types';

interface SettingsDrawerProps {
  open: boolean;
  settings: AppSettings;
  ticketCount: number;
  onClose: () => void;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onBackupImported: () => Promise<void>;
  onCalendarAuthChanged: () => void;
}

const REMINDER_OPTIONS = [
  {minutes: 30, label: '30 min'},
  {minutes: 60, label: '1 uur'},
  {minutes: 120, label: '2 uur'},
  {minutes: 1440, label: '1 dag'},
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  settings,
  ticketCount,
  onClose,
  onUpdateSettings,
  onBackupImported,
  onCalendarAuthChanged,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setApiKeyInput(settings.geminiApiKey || '');
    }
  }, [open, settings.geminiApiKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const calendarAuth = getCalendarAuthStatus();

  const handleToggleLock = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (settings.lockEnabled) {
      await onUpdateSettings({
        ...settings,
        lockEnabled: false,
        webAuthnCredentialId: undefined,
        pinHash: undefined,
      });
      setShowPinSetup(false);
      setStatusMessage('App-vergrendeling uitgeschakeld.');
      return;
    }

    setBusy(true);
    try {
      const bioAvailable = await isPlatformBiometricAvailable();
      if (bioAvailable) {
        try {
          const credId = await registerWebAuthnLock();
          await onUpdateSettings({
            ...settings,
            lockEnabled: true,
            webAuthnCredentialId: credId,
          });
          setStatusMessage('Vergrendeling actief.');
          return;
        } catch {
          setShowPinSetup(true);
          return;
        }
      }
      setShowPinSetup(true);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePinLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) {
      setErrorMessage('Kies een pincode van minstens 4 cijfers.');
      return;
    }
    const pinHash = await hashPin(pinInput.trim());
    await onUpdateSettings({
      ...settings,
      lockEnabled: true,
      pinHash,
    });
    setPinInput('');
    setShowPinSetup(false);
    setErrorMessage(null);
    setStatusMessage('Pincode ingesteld.');
  };

  const handleExport = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const json = await exportBackupJson();
      const blob = new Blob([json], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ticketkluis-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage(`Back-up met ${ticketCount} ticket(s) gedownload.`);
    } catch {
      setErrorMessage('Exporteren is mislukt.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const {imported, skipped} = await importBackupJson(text);
      await onBackupImported();
      setStatusMessage(
        `${imported} ticket(s) hersteld${skipped > 0 ? ` (${skipped} dubbele overgeslagen)` : ''}.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Importeren is mislukt.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleCalendar();
    onCalendarAuthChanged();
    setStatusMessage('Afgekoppeld van Google Agenda.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex justify-end tk-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-white h-full overflow-y-auto px-5 py-4 flex flex-col tk-sheet-enter">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--tk-border)]">
          <h2 id="settings-title" className="text-[1.25rem] font-bold text-[var(--tk-text)]">
            Instellingen
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text-secondary)] hover:bg-[var(--tk-surface-muted)]"
          >
            <X className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-6 flex-1">
          {statusMessage && (
            <p role="status" className="text-[0.8125rem] font-medium text-[var(--tk-qr-ok)]">
              {statusMessage}
            </p>
          )}
          {errorMessage && (
            <p role="alert" className="text-[0.8125rem] font-medium text-[var(--tk-danger)]">
              {errorMessage}
            </p>
          )}

          {/* Agenda */}
          <section aria-labelledby="settings-agenda-heading" className="space-y-4">
            <h3
              id="settings-agenda-heading"
              className="text-[0.8125rem] font-semibold text-[var(--tk-text-secondary)] uppercase tracking-wide"
            >
              Agenda
            </h3>

            {/* Default "In agenda zetten" toggle */}
            <div className="min-h-[44px] flex items-center justify-between gap-3">
              <label
                htmlFor="settings-auto-cal"
                className="text-[0.9375rem] font-medium text-[var(--tk-text)]"
              >
                In agenda zetten standaard aan
              </label>
              <button
                id="settings-auto-cal"
                type="button"
                role="switch"
                aria-checked={settings.autoAddToCalendarDefault}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    autoAddToCalendarDefault: !settings.autoAddToCalendarDefault,
                  })
                }
                className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors ${
                  settings.autoAddToCalendarDefault ? 'bg-[var(--tk-primary)]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-[22px] w-[22px] rounded-full transition-transform ${
                    settings.autoAddToCalendarDefault
                      ? 'translate-x-[23px] bg-[var(--tk-primary-ink)]'
                      : 'translate-x-[3px] bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Reminder time options */}
            <div>
              <div className="text-[0.875rem] font-medium text-[var(--tk-text)] mb-2">
                Herinnering vooraf
              </div>
              <div role="group" aria-label="Tijd van herinnering" className="grid grid-cols-4 gap-2">
                {REMINDER_OPTIONS.map((opt) => {
                  const active = (settings.reminderMinutesBefore ?? 120) === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateSettings({...settings, reminderMinutesBefore: opt.minutes})
                      }
                      className={`min-h-[44px] rounded-[12px] text-[0.8125rem] font-medium transition-colors ${
                        active
                          ? 'bg-[var(--tk-secondary)] text-[var(--tk-secondary-ink)] font-semibold'
                          : 'bg-[var(--tk-surface-muted)] text-[var(--tk-text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Google Agenda vs .ics */}
            <div>
              <div className="text-[0.875rem] font-medium text-[var(--tk-text)] mb-2">
                Agenda-methode
              </div>
              <div role="group" aria-label="Agenda-methode" className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={(settings.calendarExportMethod ?? 'google') === 'google'}
                  onClick={() =>
                    onUpdateSettings({...settings, calendarExportMethod: 'google'})
                  }
                  className={`min-h-[44px] px-3 rounded-[12px] text-[0.875rem] font-medium transition-colors ${
                    (settings.calendarExportMethod ?? 'google') === 'google'
                      ? 'bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold'
                      : 'bg-[var(--tk-surface-muted)] text-[var(--tk-text-secondary)]'
                  }`}
                >
                  Google Agenda
                </button>
                <button
                  type="button"
                  aria-pressed={settings.calendarExportMethod === 'ics'}
                  onClick={() => onUpdateSettings({...settings, calendarExportMethod: 'ics'})}
                  className={`min-h-[44px] px-3 rounded-[12px] text-[0.875rem] font-medium transition-colors ${
                    settings.calendarExportMethod === 'ics'
                      ? 'bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold'
                      : 'bg-[var(--tk-surface-muted)] text-[var(--tk-text-secondary)]'
                  }`}
                >
                  .ics-bestand
                </button>
              </div>

              {calendarAuth.hasToken && (
                <div className="mt-2 flex items-center justify-between text-[0.8125rem] text-[var(--tk-text-secondary)]">
                  <span className="truncate">{calendarAuth.user?.email || 'Gekoppeld'}</span>
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    className="min-h-[44px] px-2 text-[var(--tk-danger)] font-medium shrink-0"
                  >
                    Loskoppelen
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Back-up en herstel */}
          <section
            aria-labelledby="settings-backup-heading"
            className="pt-5 border-t border-[var(--tk-border)] space-y-3"
          >
            <h3
              id="settings-backup-heading"
              className="text-[0.8125rem] font-semibold text-[var(--tk-text-secondary)] uppercase tracking-wide"
            >
              Back-up en herstel
            </h3>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="min-h-[48px] px-3 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.875rem] inline-flex items-center justify-center gap-2"
              >
                <Download className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                <span>Exporteren</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => importInputRef.current?.click()}
                className="min-h-[48px] px-3 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.875rem] inline-flex items-center justify-center gap-2"
              >
                <Upload className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                <span>Importeren</span>
              </button>
            </div>
          </section>

          {/* Vergrendeling */}
          <section
            aria-labelledby="settings-lock-heading"
            className="pt-5 border-t border-[var(--tk-border)] space-y-3"
          >
            <div className="min-h-[44px] flex items-center justify-between gap-3">
              <label
                id="settings-lock-heading"
                htmlFor="settings-lock-switch"
                className="text-[0.9375rem] font-medium text-[var(--tk-text)]"
              >
                App-vergrendeling
              </label>
              <button
                id="settings-lock-switch"
                type="button"
                role="switch"
                disabled={busy}
                aria-checked={settings.lockEnabled}
                onClick={handleToggleLock}
                className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors ${
                  settings.lockEnabled ? 'bg-[var(--tk-primary)]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-[22px] w-[22px] rounded-full transition-transform ${
                    settings.lockEnabled
                      ? 'translate-x-[23px] bg-[var(--tk-primary-ink)]'
                      : 'translate-x-[3px] bg-white'
                  }`}
                />
              </button>
            </div>

            {showPinSetup && (
              <form onSubmit={handleSavePinLock} className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Pincode (4+ cijfers)"
                  aria-label="Kies een pincode"
                  className="flex-1 min-h-[44px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] font-mono text-[0.9375rem] text-[var(--tk-text)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] text-[0.875rem] font-semibold"
                >
                  Bewaar
                </button>
              </form>
            )}
          </section>

          {/* AI (Slim inlezen) */}
          <section
            aria-labelledby="settings-ai-heading"
            className="pt-5 border-t border-[var(--tk-border)] space-y-2.5"
          >
            <h3
              id="settings-ai-heading"
              className="text-[0.8125rem] font-semibold text-[var(--tk-text-secondary)] uppercase tracking-wide"
            >
              AI (Slim inlezen)
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMessage(null);
                await onUpdateSettings({
                  ...settings,
                  geminiApiKey: apiKeyInput.trim() || undefined,
                });
                setStatusMessage(
                  apiKeyInput.trim()
                    ? 'Gemini API-sleutel lokaal bewaard.'
                    : 'Gemini API-sleutel gewist.',
                );
              }}
              className="space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIza..."
                  aria-label="Gemini API-sleutel"
                  className="flex-1 min-h-[44px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] font-mono text-[0.875rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] text-[0.875rem] font-semibold shrink-0"
                >
                  Bewaar
                </button>
              </div>
              <p className="text-[0.8125rem] text-[var(--tk-text-secondary)] leading-relaxed">
                Blijft lokaal op dit toestel. Gratis sleutel via{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-[var(--tk-primary-ink)]"
                >
                  aistudio.google.com/apikey
                </a>
                .
              </p>
            </form>
          </section>

          {/* Hulp: Gmail-uitleg */}
          <section
            aria-labelledby="settings-help-heading"
            className="pt-5 border-t border-[var(--tk-border)] space-y-2 pb-safe"
          >
            <h3
              id="settings-help-heading"
              className="text-[0.8125rem] font-semibold text-[var(--tk-text-secondary)] uppercase tracking-wide"
            >
              Hulp
            </h3>
            <p className="text-[0.875rem] text-[var(--tk-text-secondary)] leading-relaxed">
              Tickets uit Gmail toevoegen: houd een link of PDF ingedrukt of kies{' '}
              <span className="text-[var(--tk-text)] font-medium">Delen</span> en dan{' '}
              <span className="text-[var(--tk-text)] font-medium">TicketKluis</span>. Zo blijft je
              mailbox privé.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
