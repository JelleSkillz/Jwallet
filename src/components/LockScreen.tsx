import React, {useState} from 'react';
import {Fingerprint, Lock} from 'lucide-react';
import {hashPin, verifyWebAuthnLock} from '../lib/extras';
import type {AppSettings} from '../types';

interface LockScreenProps {
  settings: AppSettings;
  onUnlock: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({settings, onUnlock}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const handleBiometricUnlock = async () => {
    if (!settings.webAuthnCredentialId) return;
    setVerifying(true);
    setError(null);
    try {
      const ok = await verifyWebAuthnLock(settings.webAuthnCredentialId);
      if (ok) {
        onUnlock();
      } else {
        setError('Ontgrendelen mislukt. Probeer opnieuw.');
      }
    } catch {
      setError('Toestelslot werd geannuleerd of is niet beschikbaar. Gebruik eventueel je code.');
    } finally {
      setVerifying(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.pinHash) return;
    setVerifying(true);
    setError(null);
    try {
      const hashed = await hashPin(pin.trim());
      if (hashed === settings.pinHash) {
        onUnlock();
      } else {
        setError('Onjuiste pincode. Probeer opnieuw.');
        setPin('');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0D1117] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-[#262D38] p-7 text-center shadow-sm">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-[#1A56DB] dark:text-[#60A5FA] flex items-center justify-center">
          <Lock className="w-7 h-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-slate-100">
          TicketKluis is vergrendeld
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Ontgrendel met je toestelslot om je bewaarde tickets te openen.
        </p>

        {settings.webAuthnCredentialId && (
          <button
            type="button"
            disabled={verifying}
            onClick={handleBiometricUnlock}
            className="mt-6 w-full min-h-[52px] rounded-xl bg-[#1A56DB] hover:bg-[#1E40AF] text-white font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5" aria-hidden="true" />
            <span>{verifying ? 'Bezig met controleren...' : 'Ontgrendel met vingerafdruk'}</span>
          </button>
        )}

        {settings.pinHash && (
          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3 text-left">
            <label
              htmlFor="unlock-pin"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {settings.webAuthnCredentialId ? 'Of gebruik je reserve-pincode' : 'Voer je pincode in'}
            </label>
            <input
              id="unlock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-center font-mono text-xl tracking-[0.3em] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1A56DB]"
            />
            <button
              type="submit"
              disabled={verifying || pin.trim().length < 4}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              Ontgrendelen
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-rose-600 dark:text-rose-400 font-medium">
            {error}
          </p>
        )}
      </div>
    </div>
  );
};
