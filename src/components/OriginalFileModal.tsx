import React, {useEffect, useState} from 'react';
import {Download, Loader2, X} from 'lucide-react';
import {renderPdfPagesForViewer} from '../lib/pdf';
import type {Ticket} from '../types';

interface OriginalFileModalProps {
  ticket: Ticket | null;
  onClose: () => void;
}

export const OriginalFileModal: React.FC<OriginalFileModalProps> = ({ticket, onClose}) => {
  const [pages, setPages] = useState<string[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ticket?.originalFile) return;

    let revokedUrl: string | null = null;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPages([]);
      setImageUrl(null);

      try {
        const {blob, mimeType, name} = ticket.originalFile!;
        if (mimeType === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) {
          const rendered = await renderPdfPagesForViewer(blob);
          if (active) setPages(rendered);
        } else {
          revokedUrl = URL.createObjectURL(blob);
          if (active) setImageUrl(revokedUrl);
        }
      } catch (err) {
        console.error('Origineel laden mislukt:', err);
        if (active) {
          setError('Het originele bestand kon niet weergegeven worden. Je kunt het wel downloaden.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [ticket]);

  if (!ticket?.originalFile) return null;

  const handleDownload = () => {
    const file = ticket.originalFile!;
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-slate-950/95 text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Origineel bestand voor ${ticket.title}`}
    >
      <div className="flex items-center justify-between gap-3 px-4 h-14 border-b border-white/10 shrink-0">
        <h2 className="text-sm font-semibold truncate">{ticket.originalFile.name}</h2>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download origineel bestand"
            className="min-h-[44px] px-3 rounded-xl hover:bg-white/10 inline-flex items-center gap-1.5 text-sm font-medium"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Downloaden</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center gap-4">
        {loading && (
          <div className="my-auto flex items-center gap-2 text-sm text-slate-300">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            <span>Bestand openen...</span>
          </div>
        )}

        {error && (
          <div className="my-auto max-w-sm text-center space-y-3">
            <p className="text-sm text-rose-300">{error}</p>
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[46px] px-5 rounded-xl bg-white text-slate-950 font-semibold text-sm"
            >
              Download bestand
            </button>
          </div>
        )}

        {imageUrl && (
          <img
            src={imageUrl}
            alt={ticket.title}
            referrerPolicy="no-referrer"
            className="max-w-full rounded-xl bg-white shadow-lg"
          />
        )}

        {pages.map((src, idx) => (
          <img
            key={idx}
            src={src}
            alt={`Pagina ${idx + 1} van ${ticket.title}`}
            referrerPolicy="no-referrer"
            className="max-w-full sm:max-w-2xl rounded-xl bg-white shadow-lg"
          />
        ))}
      </div>
    </div>
  );
};
