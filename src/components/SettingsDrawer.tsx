import React, {useRef, useState} from 'react';
import {
  Bell,
  Calendar,
  Download,
  Fingerprint,
  Globe,
  LogOut,
  Upload,
  X,
} from 'lucide-react';
import {getCalendarAuthStatus, signOutGoogleCalendar} from '../lib/agenda';
import {exportBackupJson, importBackupJson} from '../lib/db';
import {
  hashPin,
  isPlatformBiometricAvailable,
  registerWebAuthnLock,
  requestNotificationPermission,
} from '../lib/extras';
import type {AppSettings} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsDrawerProps {
  open: boolean;
  settings: AppSettings;
  ticketCount: number;
  onClose: () => void;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onBackupImported: () => Promise<void>;
  onCalendarAuthChanged: () => void;
}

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
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const calendarAuth = getCalendarAuthStatus();

  const handleToggleReminders = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!settings.remindersEnabled) {
      const perm = await requestNotificationPermission();
      if (perm !== 'granted') {
        setErrorMessage(
          'Meldingen zijn geblokkeerd door je browser. Sta meldingen toe in de site-instellingen.',
        );
        return;
      }
      await onUpdateSettings({...settings, remindersEnabled: true});
      setStatusMessage('Herinneringen ingeschakeld voor de dag zelf en 2 uur vooraf.');
    } else {
      await onUpdateSettings({...settings, remindersEnabled: false});
      setStatusMessage('Herinneringen uitgeschakeld.');
    }
  };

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
          setStatusMessage('Vergrendeling met vingerafdruk / toestelslot actief.');
          return;
        } catch {
          // Fall back smoothly to PIN setup if user cancels or iframe restricts WebAuthn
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
    setStatusMessage('App-vergrendeling met pincode ingeschakeld.');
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
      setErrorMessage('Exporteren van back-up is mislukt.');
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
        err instanceof Error ? err.message : 'Importeren van back-up is mislukt.',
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#161B22] h-full overflow-y-auto border-l border-slate-200 dark:border-[#262D38] px-5 py-5 flex flex-col">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#242B35]">
          <h2
            id="settings-title"
            className="text-xl font-bold text-slate-900 dark:text-slate-100"
          >
            Instellingen
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit instellingen"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5 flex-1">
          {statusMessage && (
            <p
              role="status"
              className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
            >
              {statusMessage}
            </p>
          )}
          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errorMessage}
            </p>
          )}

          {/* Taal */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Taal</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Nederlands (België)
                </div>
              </div>
            </div>
          </div>

          {/* Herinneringen */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#242B35]">
            <button
              type="button"
              onClick={handleToggleReminders}
              className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Herinneringen
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Melding op de dag zelf en 2 uur vooraf
                  </div>
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  settings.remindersEnabled
                    ? 'text-[#1A56DB] dark:text-[#60A5FA]'
                    : 'text-slate-400'
                }`}
              >
                {settings.remindersEnabled ? 'Aan' : 'Uit'}
              </span>
            </button>
          </div>

          {/* Vergrendeling */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#242B35] space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleLock}
              className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3">
                <Fingerprint className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    App-vergrendeling
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Toestelslot, vingerafdruk of pincode bij openen
                  </div>
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  settings.lockEnabled
                    ? 'text-[#1A56DB] dark:text-[#60A5FA]'
                    : 'text-slate-400'
                }`}
              >
                {settings.lockEnabled ? 'Aan' : 'Uit'}
              </span>
            </button>

            {showPinSetup && (
              <form onSubmit={handleSavePinLock} className="space-y-2.5 pl-8">
                <label
                  htmlFor="setup-pin"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Kies een pincode (minstens 4 cijfers)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="setup-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••"
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] font-mono text-base text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-[#1A56DB] text-white text-sm font-semibold"
                  >
                    Bewaar
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Google Agenda status */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#242B35] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Calendar className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Google Agenda
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {calendarAuth.hasToken
                      ? `Gekoppeld (${calendarAuth.user?.email || 'actief'})`
                      : 'Niet gekoppeld — .ics altijd beschikbaar'}
                  </div>
                </div>
              </div>
              {calendarAuth.hasToken && (
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Loskoppelen</span>
                </button>
              )}
            </div>
          </div>

          {/* Back-up en herstel */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#242B35] space-y-2.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Back-up en herstel
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Bewaar één JSON-bestand met al je tickets (inclusief PDF&apos;s en QR-codes) voor een
              nieuw toestel.
            </p>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="min-h-[46px] px-3 rounded-xl border border-slate-200 dark:border-[#2A3340] text-slate-800 dark:text-slate-100 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1C232D]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Exporteren</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => importInputRef.current?.click()}
                className="min-h-[46px] px-3 rounded-xl border border-slate-200 dark:border-[#2A3340] text-slate-800 dark:text-slate-100 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1C232D]"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Importeren</span>
              </button>
            </div>
          </div>

          {/* In-app PWA install prompt */}
          <div className="pt-4 border-t border-slate-100 dark:border-[#242B35]">
            <PWAInstallButton />
          </div>
        </div>

        <p className="mt-6 pt-4 border-t border-slate-100 dark:border-[#242B35] text-xs text-slate-400 text-center">
          TicketKluis · 100% lokaal op je toestel
        </p>
      </div>
    </div>
  );
};
