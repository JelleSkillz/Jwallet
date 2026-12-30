import React, {useEffect, useRef} from 'react';
import {Camera, FileUp, Link2, PenLine, X} from 'lucide-react';

interface AddTicketSheetProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onOpenFile: () => void;
  onOpenLink: () => void;
  onOpenCamera: () => void;
  onOpenManual: () => void;
}

export const AddTicketSheet: React.FC<AddTicketSheetProps> = ({
  open,
  busy,
  onClose,
  onOpenFile,
  onOpenLink,
  onOpenCamera,
  onOpenManual,
}) => {
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const rows = [
    {label: 'Bestand kiezen', icon: FileUp, onClick: onOpenFile},
    {label: 'Link plakken', icon: Link2, onClick: onOpenLink},
    {label: 'Camera scannen', icon: Camera, onClick: onOpenCamera},
    {label: 'Handmatig invullen', icon: PenLine, onClick: onOpenManual},
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-ticket-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-white px-5 pt-3 pb-safe sm:pb-6 tk-sheet-enter"
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartY.current === null || busy) return;
          const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
          if (endY - touchStartY.current > 64) {
            onClose();
          }
          touchStartY.current = null;
        }}
      >
        <div
          className="w-10 h-1 rounded-full bg-[#E5E7EB] mx-auto mb-4 sm:hidden"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-3 mb-2">
          <h2
            id="add-ticket-title"
            className="text-[1.25rem] font-bold text-[var(--tk-text)]"
          >
            Ticket toevoegen
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-[12px] text-[var(--tk-text-secondary)] hover:bg-[var(--tk-surface-muted)]"
          >
            <X className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-[var(--tk-border)]">
          {rows.map(({label, icon: Icon, onClick}) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              onClick={onClick}
              className="w-full min-h-[60px] py-3 flex items-center gap-4 text-left active:bg-[#F9FAFB] disabled:opacity-50"
            >
              <div
                className="w-11 h-11 rounded-full bg-[var(--tk-primary-soft)] text-[var(--tk-primary-ink)] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={1.8} />
              </div>
              <span className="text-[1rem] font-semibold text-[var(--tk-text)]">
                {label}
              </span>
            </button>
          ))}
        </div>

        {busy && (
          <p
            role="status"
            className="mt-3 text-center text-[0.875rem] font-medium text-[var(--tk-primary-ink)]"
          >
            Ticket uitlezen...
          </p>
        )}
      </div>
    </div>
  );
};
