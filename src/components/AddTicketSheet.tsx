import React, {useRef} from 'react';
import {Camera, FileUp, PenLine, Share2, X} from 'lucide-react';

interface AddTicketSheetProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onFileSelected: (file: File) => void;
  onOpenCamera: () => void;
  onOpenManual: () => void;
}

export const AddTicketSheet: React.FC<AddTicketSheetProps> = ({
  open,
  busy,
  onClose,
  onFileSelected,
  onOpenCamera,
  onOpenManual,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-ticket-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161B22] border-t sm:border border-slate-200 dark:border-[#262D38] px-5 pt-3 pb-safe sm:pb-6 shadow-2xl">
        <div
          className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 sm:hidden"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-3 mb-4">
          <h2
            id="add-ticket-title"
            className="text-xl font-bold text-slate-900 dark:text-slate-100"
          >
            Ticket toevoegen
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/*,.pdf"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[64px] px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-[#2A3340] bg-slate-50/70 dark:bg-[#1C232D] hover:bg-slate-100 dark:hover:bg-[#222B38] flex items-center gap-4 text-left transition-colors active:scale-[0.99] disabled:opacity-60"
          >
            <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] dark:bg-[#1A56DB]/20 text-[#1A56DB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <FileUp className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-base text-slate-900 dark:text-slate-100">
                Bestand kiezen
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                PDF-ticket, foto of schermafbeelding
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onOpenCamera}
            className="w-full min-h-[64px] px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-[#2A3340] bg-slate-50/70 dark:bg-[#1C232D] hover:bg-slate-100 dark:hover:bg-[#222B38] flex items-center gap-4 text-left transition-colors active:scale-[0.99] disabled:opacity-60"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-base text-slate-900 dark:text-slate-100">
                Camera scannen
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                QR-code, streepjescode, PDF417 of Aztec
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onOpenManual}
            className="w-full min-h-[56px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-[#2A3340] hover:bg-slate-50 dark:hover:bg-[#1C232D] flex items-center gap-4 text-left transition-colors active:scale-[0.99] disabled:opacity-60"
          >
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <PenLine className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-base text-slate-900 dark:text-slate-100">
                Handmatig invullen
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Zelf titel, datum, plaats en code toevoegen
              </div>
            </div>
          </button>
        </div>

        {/* Tip for Gmail / Android Web Share Target */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#242B35] flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <Share2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1A56DB] dark:text-[#60A5FA]" aria-hidden="true" />
          <p>
            <strong className="text-slate-800 dark:text-slate-200 font-semibold">
              Tip voor Gmail:
            </strong>{' '}
            open een ticket-bijlage in Gmail of een andere app, tik op <em>Delen</em> en kies{' '}
            <strong>TicketKluis</strong>. Zo blijft je mailbox privé.
          </p>
        </div>

        {busy && (
          <div className="mt-4 text-center text-sm font-medium text-[#1A56DB] dark:text-[#60A5FA]">
            Ticket wordt lokaal uitgelezen...
          </div>
        )}
      </div>
    </div>
  );
};
