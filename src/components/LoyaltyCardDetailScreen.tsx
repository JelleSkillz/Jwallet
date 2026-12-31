import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, MoreVertical, Pencil, Sun, Trash2} from 'lucide-react';
import {acquireScreenWakeLock} from '../lib/extras';
import {formatLabel, renderBarcodeToDataUrl} from '../lib/qr';
import type {LoyaltyCard} from '../types';
import {StoreLogo} from './StoreLogo';

interface LoyaltyCardDetailScreenProps {
  card: LoyaltyCard;
  onClose: () => void;
  onEdit: (card: LoyaltyCard) => void;
  onDelete: (card: LoyaltyCard) => Promise<void>;
}

export const LoyaltyCardDetailScreen: React.FC<LoyaltyCardDetailScreenProps> = ({
  card,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const barcodeDataUrl = useMemo(() => {
    if (!card.cardNumber.trim()) return null;
    return renderBarcodeToDataUrl(card.cardNumber.trim(), card.barcodeFormat || 'EAN_13');
  }, [card.cardNumber, card.barcodeFormat, card.id]);

  // Keep screen awake while scanning at the checkout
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

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    try {
      await onDelete(card);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-[var(--tk-text)] flex flex-col overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Klantenkaart ${card.storeName}`}
    >
      {/* Compact Top Bar */}
      <header className="shrink-0 bg-white border-b border-[var(--tk-border)]">
        <div className="max-w-2xl mx-auto px-4 min-h-[56px] py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Terug"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] shrink-0"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <StoreLogo storeId={card.storeId} storeName={card.storeName} size="sm" />
            <div className="min-w-0 ml-1">
              <h1 className="text-[1rem] font-semibold text-[var(--tk-text)] truncate leading-tight">
                {card.storeName}
              </h1>
              {card.note && (
                <p className="text-[0.8125rem] text-[var(--tk-text-secondary)] truncate">
                  {card.note}
                </p>
              )}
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
                  className="absolute right-0 mt-1 w-48 rounded-[12px] bg-white border border-[var(--tk-border)] py-1 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(card);
                    }}
                    className="w-full min-h-[44px] px-4 text-left text-[0.9375rem] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] flex items-center gap-3"
                  >
                    <Pencil
                      className="w-[18px] h-[18px] text-[var(--tk-text-secondary)]"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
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

      {/* Main scannable card */}
      <main className="w-full max-w-2xl mx-auto flex-1 flex flex-col justify-between px-4 pt-5 pb-6">
        <div>
          <section
            aria-label="Klantenkaart code"
            className="bg-white rounded-[20px] border-2 border-[var(--tk-secondary)] px-5 py-6 flex flex-col items-center justify-center"
          >
            {barcodeDataUrl ? (
              <>
                <img
                  key={card.id}
                  src={barcodeDataUrl}
                  alt={`${formatLabel(card.barcodeFormat)} voor ${card.storeName}`}
                  className="max-w-full max-h-[210px] w-auto h-auto object-contain"
                />
                <p className="mt-3 font-mono text-[0.9375rem] font-medium text-[var(--tk-text)] text-center break-all select-all tabular-nums tracking-wide">
                  {card.cardNumber}
                </p>
              </>
            ) : (
              <div className="py-10 text-center text-[0.875rem] text-[var(--tk-text-secondary)]">
                Geen streepjescode of QR-code ingesteld
              </div>
            )}
          </section>

          <dl className="mt-5 divide-y divide-[var(--tk-border)] border-t border-b border-[var(--tk-border)]">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Winkel</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] text-right">
                {card.storeName}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Kaartnummer</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] font-mono text-right break-all">
                {card.cardNumber || '—'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)]">Codeformaat</dt>
              <dd className="text-[0.875rem] font-medium text-[var(--tk-text)] text-right">
                {formatLabel(card.barcodeFormat)}
              </dd>
            </div>
            {card.note && (
              <div className="py-2.5 flex items-start justify-between gap-4">
                <dt className="text-[0.8125rem] text-[var(--tk-text-secondary)] shrink-0">
                  Notitie
                </dt>
                <dd className="text-[0.875rem] text-[var(--tk-text)] text-right">{card.note}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="pt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onEdit(card)}
            className="min-h-[44px] px-4 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.9375rem] inline-flex items-center justify-center gap-2"
          >
            <Pencil className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
            <span>Bewerken</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[44px] px-4 rounded-[12px] bg-[#FEF2F2] text-[var(--tk-danger)] font-semibold text-[0.9375rem] inline-flex items-center justify-center gap-2"
          >
            <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
            <span>Verwijderen</span>
          </button>
        </div>
      </main>

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="loyalty-delete-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setConfirmDelete(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-[24px] sm:rounded-[24px] bg-white px-5 pt-5 pb-safe sm:pb-6 tk-sheet-enter">
            <h2
              id="loyalty-delete-confirm-title"
              className="text-[1.25rem] font-bold text-[var(--tk-text)]"
            >
              Klantenkaart verwijderen?
            </h2>
            <p className="mt-1.5 text-[0.875rem] text-[var(--tk-text-secondary)]">
              {card.storeName} wordt definitief gewist van dit toestel.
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
