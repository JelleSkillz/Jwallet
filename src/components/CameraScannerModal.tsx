import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, CameraOff, FileUp, PenLine, X} from 'lucide-react';
import {decodeBarcodeFromCanvas} from '../lib/qr';
import type {BarcodeFormat} from '../types';

interface CameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScanned: (value: string, format: BarcodeFormat) => void;
  onSwitchToFile: () => void;
  onSwitchToManual: () => void;
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  open,
  onClose,
  onScanned,
  onSwitchToFile,
  onSwitchToManual,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    if (!open) return;

    let active = true;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCamera = async () => {
      setError(null);
      setCameraReady(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          'Je browser ondersteunt geen rechtstreekse camera-toegang. Kies een foto of PDF, of vul het ticket handmatig in.',
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: 'environment'},
            width: {ideal: 1280},
            height: {ideal: 720},
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setCameraReady(true);

          const scanFrame = () => {
            if (!active || !videoRef.current || !canvasRef.current) return;
            const v = videoRef.current;
            if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              const c = canvasRef.current;
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              const ctx = c.getContext('2d', {willReadFrequently: true});
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const decoded = decodeBarcodeFromCanvas(c);
                if (decoded) {
                  active = false;
                  stream?.getTracks().forEach((t) => t.stop());
                  onScanned(decoded.value, decoded.format);
                  return;
                }
              }
            }
            timerId = window.setTimeout(scanFrame, 260);
          };

          timerId = window.setTimeout(scanFrame, 300);
        }
      } catch (err) {
        console.error('Camera error:', err);
        setError(
          'Geen toegang tot de camera. Geef toestemming in je browser, kies een foto of voeg het ticket handmatig toe.',
        );
      }
    };

    startCamera();

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onScanned]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950 text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Camera scanner voor QR-codes en streepjescodes"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-white/10">
        <h2 className="text-base font-bold">Scan QR of streepjescode</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sluit camera"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white hover:bg-white/10"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Viewfinder */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-black">
        {!error ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            {/* Scanning frame guide */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-3xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.48)]" />
              <p className="mt-6 text-sm font-medium text-white text-center max-w-xs drop-shadow">
                {cameraReady
                  ? 'Richt op de QR-code, streepjescode, PDF417 of Aztec-code van je ticket.'
                  : 'Camera wordt gestart...'}
              </p>
            </div>
          </>
        ) : (
          <div className="max-w-sm mx-auto p-6 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mb-4">
              <CameraOff className="w-7 h-7 text-slate-300" aria-hidden="true" />
            </div>
            <div className="flex items-start gap-2.5 text-left rounded-2xl bg-rose-500/15 border border-rose-400/30 p-4 text-sm text-rose-100">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
              <p>{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom fallback controls */}
      <div className="p-4 pb-safe bg-slate-950 border-t border-white/10 flex items-center gap-3">
        <button
          type="button"
          onClick={onSwitchToFile}
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
          <span>Bestand kiezen</span>
        </button>
        <button
          type="button"
          onClick={onSwitchToManual}
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <PenLine className="w-4 h-4" aria-hidden="true" />
          <span>Handmatig</span>
        </button>
      </div>
    </div>
  );
};
