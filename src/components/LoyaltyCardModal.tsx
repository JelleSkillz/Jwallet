import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Camera, ImageUp, Search, X} from 'lucide-react';
import {
  LOYALTY_STORE_PRESETS,
  getStorePreset,
  inferLoyaltyBarcodeFormat,
  type LoyaltyStorePreset,
} from '../lib/loyaltyStores';
import {decodeBarcodeFromImageFile, renderBarcodeToDataUrl} from '../lib/qr';
import type {BarcodeFormat, LoyaltyCard} from '../types';
import {StoreLogo} from './StoreLogo';

interface LoyaltyCardModalProps {
  open: boolean;
  editingCard: LoyaltyCard | null;
  initialPreset?: LoyaltyStorePreset | null;
  scannedBarcode?: {value: string; format: BarcodeFormat} | null;
  onClose: () => void;
  onOpenCamera: () => void;
  onSave: (card: LoyaltyCard) => Promise<void>;
}

const FORMAT_OPTIONS: Array<{value: BarcodeFormat; label: string}> = [
  {value: 'EAN_13', label: 'EAN-13 (13 cijfers)'},
  {value: 'UPC_A', label: 'UPC-A (12 cijfers)'},
  {value: 'CODE_128', label: 'Code 128 (streepjescode)'},
  {value: 'QR_CODE', label: 'QR-code'},
  {value: 'EAN_8', label: 'EAN-8'},
  {value: 'CODE_39', label: 'Code 39'},
  {value: 'ITF', label: 'ITF'},
  {value: 'PDF_417', label: 'PDF417'},
  {value: 'AZTEC', label: 'Aztec'},
  {value: 'DATA_MATRIX', label: 'DataMatrix'},
];

export const LoyaltyCardModal: React.FC<LoyaltyCardModalProps> = ({
  open,
  editingCard,
  initialPreset,
  scannedBarcode,
  onClose,
  onOpenCamera,
  onSave,
}) => {
  const [step, setStep] = useState<'pick' | 'form'>('pick');
  const [storeFilter, setStoreFilter] = useState('');
  const [storeId, setStoreId] = useState<string>('custom');
  const [storeName, setStoreName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>('EAN_13');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Reset modal state whenever opened or target changes
  useEffect(() => {
    if (!open) return;
    setError(null);
    setStoreFilter('');

    if (editingCard) {
      setStep('form');
      setStoreId(editingCard.storeId);
      setStoreName(editingCard.storeName);
      setCardNumber(editingCard.cardNumber);
      setBarcodeFormat(editingCard.barcodeFormat || 'EAN_13');
      setNote(editingCard.note || '');
    } else if (initialPreset) {
      setStep('form');
      setStoreId(initialPreset.id);
      setStoreName(initialPreset.name);
      setCardNumber('');
      setBarcodeFormat(initialPreset.defaultFormat);
      setNote(initialPreset.subtitle || '');
    } else {
      setStep('pick');
      setStoreId('custom');
      setStoreName('');
      setCardNumber('');
      setBarcodeFormat('EAN_13');
      setNote('');
    }
  }, [open, editingCard, initialPreset]);

  // Apply barcode returned from CameraScannerModal
  useEffect(() => {
    if (!open || !scannedBarcode) return;
    setCardNumber(scannedBarcode.value);
    setBarcodeFormat(
      scannedBarcode.format !== 'UNKNOWN'
        ? scannedBarcode.format
        : inferLoyaltyBarcodeFormat(scannedBarcode.value, barcodeFormat),
    );
    setError(null);
  }, [open, scannedBarcode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredPresets = useMemo(() => {
    const q = storeFilter.trim().toLowerCase();
    if (!q) return LOYALTY_STORE_PRESETS;
    return LOYALTY_STORE_PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.subtitle || '').toLowerCase().includes(q),
    );
  }, [storeFilter]);

  const previewUrl = useMemo(() => {
    if (!cardNumber.trim()) return null;
    return renderBarcodeToDataUrl(cardNumber.trim(), barcodeFormat);
  }, [cardNumber, barcodeFormat]);

  if (!open) return null;

  const handleSelectPreset = (preset: LoyaltyStorePreset) => {
    setStoreId(preset.id);
    setStoreName(preset.name);
    setBarcodeFormat(preset.defaultFormat);
    if (!note && preset.subtitle) {
      setNote(preset.subtitle);
    }
    setStep('form');
  };

  const handleSelectCustom = () => {
    setStoreId('custom');
    setStoreName(storeFilter.trim());
    setBarcodeFormat('CODE_128');
    setStep('form');
  };

  const handleCardNumberChange = (val: string) => {
    setCardNumber(val);
    const preset = getStorePreset(storeId);
    const fallback = preset?.defaultFormat || barcodeFormat;
    if (/^\d{13}$/.test(val.trim())) {
      setBarcodeFormat('EAN_13');
    } else if (/^\d{12}$/.test(val.trim())) {
      setBarcodeFormat('UPC_A');
    } else if (/^\d{8}$/.test(val.trim())) {
      setBarcodeFormat('EAN_8');
    } else if (/^https?:\/\//i.test(val.trim())) {
      setBarcodeFormat('QR_CODE');
    } else if (!val.trim() && preset) {
      setBarcodeFormat(fallback);
    }
  };

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingImage(true);
    setError(null);
    try {
      const decoded = await decodeBarcodeFromImageFile(file);
      if (decoded) {
        setCardNumber(decoded.value);
        setBarcodeFormat(
          decoded.format !== 'UNKNOWN'
            ? decoded.format
            : inferLoyaltyBarcodeFormat(decoded.value, barcodeFormat),
        );
      } else {
        setError('Geen streepjescode of QR-code gevonden op deze afbeelding.');
      }
    } finally {
      setDecodingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = storeName.trim();
    const cleanNumber = cardNumber.trim();

    if (!cleanName) {
      setError('Vul de naam van de winkel in.');
      return;
    }
    if (!cleanNumber) {
      setError('Scan of typ het kaartnummer.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const card: LoyaltyCard = {
        id:
          editingCard?.id ||
          (typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `card-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
        storeId,
        storeName: cleanName,
        cardNumber: cleanNumber,
        barcodeFormat,
        note: note.trim() || undefined,
        createdAt: editingCard?.createdAt || now,
        updatedAt: now,
      };
      await onSave(card);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 tk-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loyalty-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[90vh] flex flex-col rounded-t-[24px] sm:rounded-[24px] bg-white tk-sheet-enter overflow-hidden">
        <div className="px-5 pt-4 pb-3 border-b border-[var(--tk-border)] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#E5E7EB] mx-auto mb-3 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 id="loyalty-modal-title" className="text-[1.25rem] font-bold text-[var(--tk-text)]">
              {editingCard
                ? 'Klantenkaart bewerken'
                : step === 'pick'
                  ? 'Winkel kiezen'
                  : 'Klantenkaart toevoegen'}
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
        </div>

        <div className="overflow-y-auto px-5 py-4 pb-safe sm:pb-6 flex-1">
          {step === 'pick' ? (
            <div>
              <div className="relative mb-4">
                <Search
                  className="w-[18px] h-[18px] text-[var(--tk-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={storeFilter}
                  onChange={(e) => setStoreFilter(e.target.value)}
                  placeholder="Zoek winkel (bv. Colruyt, Delhaize...)"
                  aria-label="Zoek winkel"
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {filteredPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="min-h-[88px] px-2 py-3 rounded-[14px] border border-[var(--tk-border)] bg-white hover:bg-[#F9FAFB] active:bg-[var(--tk-surface-muted)] flex flex-col items-center justify-center gap-2 transition-colors"
                  >
                    <StoreLogo storeId={preset.id} storeName={preset.name} size="md" />
                    <span className="text-[0.8125rem] font-medium text-[var(--tk-text)] truncate max-w-full">
                      {preset.name}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSelectCustom}
                className="mt-4 w-full min-h-[46px] rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.9375rem] hover:bg-[#E5E7EB] transition-colors"
              >
                {storeFilter.trim()
                  ? `"${storeFilter.trim()}" als andere winkel toevoegen`
                  : 'Andere winkel toevoegen'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelected}
              />

              {/* Selected store summary */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-[14px] border border-[var(--tk-border)] bg-[#FAFAFB]">
                <div className="flex items-center gap-3 min-w-0">
                  <StoreLogo
                    storeId={storeId}
                    storeName={storeName || 'Winkel'}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="text-[0.9375rem] font-semibold text-[var(--tk-text)] truncate">
                      {storeName || 'Andere winkel'}
                    </div>
                    <div className="text-[0.75rem] text-[var(--tk-text-secondary)]">
                      {storeId === 'custom' ? 'Eigen winkel' : 'Winkellogo gekoppeld'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('pick')}
                  className="min-h-[36px] px-3 rounded-[10px] text-[0.8125rem] font-semibold text-[var(--tk-primary-ink)] hover:bg-[var(--tk-primary-soft)] shrink-0"
                >
                  Wijzig
                </button>
              </div>

              {storeId === 'custom' && (
                <div>
                  <label
                    htmlFor="loyalty-store-name"
                    className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1.5"
                  >
                    Naam van de winkel
                  </label>
                  <input
                    id="loyalty-store-name"
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Bv. Standaard Boekhandel"
                    required
                    className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                  />
                </div>
              )}

              {/* Quick scan / photo decode actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="min-h-[44px] px-3 rounded-[12px] bg-[var(--tk-primary-soft)] text-[var(--tk-primary-ink)] font-semibold text-[0.875rem] inline-flex items-center justify-center gap-2 hover:bg-[var(--tk-primary)]/40 transition-colors"
                >
                  <Camera className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  <span>Kaart scannen</span>
                </button>
                <button
                  type="button"
                  disabled={decodingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="min-h-[44px] px-3 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.875rem] inline-flex items-center justify-center gap-2 hover:bg-[#E5E7EB] transition-colors disabled:opacity-50"
                >
                  <ImageUp className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  <span>{decodingImage ? 'Uitlezen...' : 'Foto kiezen'}</span>
                </button>
              </div>

              {/* Card number */}
              <div>
                <label
                  htmlFor="loyalty-card-number"
                  className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1.5"
                >
                  Kaartnummer of code
                </label>
                <input
                  id="loyalty-card-number"
                  type="text"
                  value={cardNumber}
                  onChange={(e) => handleCardNumberChange(e.target.value)}
                  placeholder="Typ of scan het nummer op je kaart"
                  required
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] font-mono text-[0.9375rem] text-[var(--tk-text)] placeholder:font-sans placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                />
              </div>

              {/* Barcode format */}
              <div>
                <label
                  htmlFor="loyalty-barcode-format"
                  className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1.5"
                >
                  Codeformaat
                </label>
                <select
                  id="loyalty-barcode-format"
                  value={barcodeFormat}
                  onChange={(e) => setBarcodeFormat(e.target.value as BarcodeFormat)}
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] focus:outline-none"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional note */}
              <div>
                <label
                  htmlFor="loyalty-note"
                  className="block text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] mb-1.5"
                >
                  Notitie (optioneel)
                </label>
                <input
                  id="loyalty-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Bv. SuperPlus, Xtra of Gezinskaart"
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[0.9375rem] text-[var(--tk-text)] placeholder:text-[var(--tk-text-secondary)] focus:outline-none"
                />
              </div>

              {/* Live barcode preview */}
              {previewUrl && (
                <div className="rounded-[16px] border border-[var(--tk-border)] bg-white p-3 flex flex-col items-center">
                  <img
                    src={previewUrl}
                    alt="Voorbeeld van streepjescode"
                    className="max-h-[96px] w-auto object-contain"
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-[0.875rem] text-[var(--tk-danger)] font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-[12px] bg-[var(--tk-primary)] text-[var(--tk-primary-ink)] font-semibold text-[0.9375rem] disabled:opacity-50"
              >
                {saving
                  ? 'Bewaren...'
                  : editingCard
                    ? 'Wijzigingen bewaren'
                    : 'Klantenkaart bewaren'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
