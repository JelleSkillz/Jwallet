import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Download, Loader2, Minus, Plus, RotateCcw, X} from 'lucide-react';
import {renderPdfPagesForViewer} from '../lib/pdf';
import type {Ticket} from '../types';

interface OriginalFileModalProps {
  ticket: Ticket | null;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function clampZoom(val: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(val * 100) / 100));
}

export const OriginalFileModal: React.FC<OriginalFileModalProps> = ({ticket, onClose}) => {
  const [pages, setPages] = useState<string[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(1);
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    centerRatioX: number;
    centerRatioY: number;
  } | null>(null);
  const lastTapRef = useRef<{time: number; x: number; y: number} | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    if (!ticket?.originalFile) return;

    let revokedUrl: string | null = null;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPages([]);
      setImageUrl(null);
      setZoom(1);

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

  const applyZoomCentered = useCallback(
    (nextZoomRaw: number, focusClientX?: number, focusClientY?: number) => {
      const container = scrollRef.current;
      const prevZoom = zoomRef.current;
      const nextZoom = clampZoom(nextZoomRaw);
      if (!container || nextZoom === prevZoom) {
        setZoom(nextZoom);
        return;
      }

      const rect = container.getBoundingClientRect();
      const relX =
        focusClientX !== undefined ? focusClientX - rect.left : rect.width / 2;
      const relY =
        focusClientY !== undefined ? focusClientY - rect.top : rect.height / 2;

      const contentX = container.scrollLeft + relX;
      const contentY = container.scrollTop + relY;
      const ratio = nextZoom / prevZoom;

      zoomRef.current = nextZoom;
      setZoom(nextZoom);

      requestAnimationFrame(() => {
        if (!scrollRef.current) return;
        scrollRef.current.scrollLeft = Math.max(0, contentX * ratio - relX);
        scrollRef.current.scrollTop = Math.max(0, contentY * ratio - relY);
      });
    },
    [],
  );

  // Non-passive touch listeners so two-finger pinch-to-zoom is smooth on Android WebView
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !ticket?.originalFile) return;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = getTouchDist(t1, t2);
        if (dist > 0) {
          const rect = el.getBoundingClientRect();
          const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
          const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
          pinchRef.current = {
            startDist: dist,
            startZoom: zoomRef.current,
            centerRatioX: (el.scrollLeft + midX) / Math.max(1, el.scrollWidth),
            centerRatioY: (el.scrollTop + midY) / Math.max(1, el.scrollHeight),
          };
        }
      } else if (e.touches.length === 1) {
        const now = Date.now();
        const t = e.touches[0];
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 300 &&
          Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 36
        ) {
          lastTapRef.current = null;
          const targetZoom = zoomRef.current > 1.2 ? 1 : 2.5;
          applyZoomCentered(targetZoom, t.clientX, t.clientY);
        } else {
          lastTapRef.current = {time: now, x: t.clientX, y: t.clientY};
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = getTouchDist(t1, t2);
        const nextZoom = clampZoom(
          pinchRef.current.startZoom * (dist / pinchRef.current.startDist),
        );
        const midX = (t1.clientX + t2.clientX) / 2;
        const midY = (t1.clientY + t2.clientY) / 2;
        applyZoomCentered(nextZoom, midX, midY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current = null;
      }
    };

    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', onTouchEnd, {passive: true});

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [ticket, applyZoomCentered]);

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
      className="fixed inset-0 z-60 bg-white text-[var(--tk-text)] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Origineel bestand voor ${ticket.title}`}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 px-4 min-h-[54px] border-b border-[var(--tk-border)] shrink-0 bg-white">
        <h2 className="text-[0.9375rem] font-semibold truncate">{ticket.originalFile.name}</h2>
        <div className="flex items-center gap-1 shrink-0 -mr-1.5">
          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download origineel bestand"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)] inline-flex items-center justify-center gap-1.5 text-[0.875rem] font-medium"
          >
            <Download className="w-[20px] h-[20px]" strokeWidth={1.8} aria-hidden="true" />
            <span className="hidden sm:inline">Downloaden</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-[var(--tk-text)] hover:bg-[var(--tk-surface-muted)]"
          >
            <X className="w-[22px] h-[22px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Pinch-zoomable & pannable document viewport */}
      <div
        ref={scrollRef}
        style={{touchAction: 'pan-x pan-y'}}
        className="flex-1 overflow-auto bg-[#F3F4F6] p-3"
      >
        {loading && (
          <div className="h-full flex items-center justify-center gap-2 text-[0.875rem] text-[var(--tk-text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            <span>Bestand openen...</span>
          </div>
        )}

        {error && (
          <div className="h-full flex flex-col items-center justify-center max-w-sm mx-auto text-center space-y-3">
            <p className="text-[0.875rem] text-[var(--tk-danger)]">{error}</p>
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[46px] px-5 rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.875rem]"
            >
              Download bestand
            </button>
          </div>
        )}

        {!loading && !error && (
          <div
            style={{width: `${zoom * 100}%`}}
            className="flex flex-col items-center gap-3 mx-auto min-w-full"
          >
            {imageUrl && (
              <img
                src={imageUrl}
                alt={ticket.title}
                referrerPolicy="no-referrer"
                className="w-full h-auto rounded-[12px] bg-white select-none"
                draggable={false}
              />
            )}

            {pages.map((src, idx) => (
              <img
                key={idx}
                src={src}
                alt={`Pagina ${idx + 1} van ${ticket.title}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto rounded-[12px] bg-white select-none"
                draggable={false}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom Zoom Controls (one-hand fallback + reset) */}
      {!loading && !error && (
        <div className="shrink-0 bg-white border-t border-[var(--tk-border)] px-4 py-2 pb-safe flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyZoomCentered(zoom - 0.5)}
            aria-label="Uitzoomen"
            className="min-h-[44px] min-w-[44px] rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] flex items-center justify-center disabled:opacity-35"
          >
            <Minus className="w-[20px] h-[20px]" strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => applyZoomCentered(1)}
            aria-label="Zoom herstellen naar 100%"
            className="min-h-[44px] min-w-[76px] px-3 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] text-[0.875rem] font-semibold tabular-nums inline-flex items-center justify-center gap-1.5"
          >
            {zoom > 1 && <RotateCcw className="w-3.5 h-3.5 text-[var(--tk-text-secondary)]" strokeWidth={1.8} aria-hidden="true" />}
            <span>{Math.round(zoom * 100)}%</span>
          </button>

          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyZoomCentered(zoom + 0.5)}
            aria-label="Inzoomen"
            className="min-h-[44px] min-w-[44px] rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] flex items-center justify-center disabled:opacity-35"
          >
            <Plus className="w-[20px] h-[20px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
