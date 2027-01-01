import jsQR from 'jsqr';
import {
  BarcodeFormat as ZXingFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import bwipjs from 'bwip-js/browser';
import type {BarcodeFormat} from '../types';

export interface DecodedBarcode {
  value: string;
  format: BarcodeFormat;
}

export function mapZXingFormat(format: ZXingFormat): BarcodeFormat {
  switch (format) {
    case ZXingFormat.QR_CODE:
      return 'QR_CODE';
    case ZXingFormat.CODE_128:
      return 'CODE_128';
    case ZXingFormat.PDF_417:
      return 'PDF_417';
    case ZXingFormat.AZTEC:
      return 'AZTEC';
    case ZXingFormat.EAN_13:
      return 'EAN_13';
    case ZXingFormat.UPC_A:
      return 'UPC_A';
    case ZXingFormat.EAN_8:
      return 'EAN_8';
    case ZXingFormat.CODE_39:
      return 'CODE_39';
    case ZXingFormat.ITF:
      return 'ITF';
    case ZXingFormat.DATA_MATRIX:
      return 'DATA_MATRIX';
    default:
      return 'UNKNOWN';
  }
}

export function formatLabel(format?: BarcodeFormat): string {
  switch (format) {
    case 'QR_CODE':
      return 'QR-code';
    case 'CODE_128':
      return 'Streepjescode (Code 128)';
    case 'PDF_417':
      return 'PDF417-code';
    case 'AZTEC':
      return 'Aztec-code';
    case 'EAN_13':
      return 'EAN-13 streepjescode';
    case 'UPC_A':
      return 'UPC-A streepjescode';
    case 'EAN_8':
      return 'EAN-8 streepjescode';
    case 'CODE_39':
      return 'Code 39 streepjescode';
    case 'ITF':
      return 'ITF streepjescode';
    case 'DATA_MATRIX':
      return 'DataMatrix-code';
    default:
      return 'Code';
  }
}

function decodeWithZXing(imageData: ImageData): DecodedBarcode | null {
  try {
    const {data, width, height} = imageData;
    const luminances = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      luminances[j] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
    }
    const source = new RGBLuminanceSource(luminances, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const reader = new MultiFormatReader();
    const hints = new Map();
    hints.set(DecodeHintType.TRY_HARDER, true);
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      ZXingFormat.QR_CODE,
      ZXingFormat.CODE_128,
      ZXingFormat.PDF_417,
      ZXingFormat.AZTEC,
      ZXingFormat.EAN_13,
      ZXingFormat.UPC_A,
      ZXingFormat.EAN_8,
      ZXingFormat.CODE_39,
      ZXingFormat.ITF,
      ZXingFormat.DATA_MATRIX,
    ]);
    reader.setHints(hints);
    const result = reader.decode(bitmap);
    if (result?.getText()) {
      return {
        value: result.getText(),
        format: mapZXingFormat(result.getBarcodeFormat()),
      };
    }
  } catch {
    // Not found in this pass
  }
  return null;
}

function decodeCanvasRegion(
  canvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): DecodedBarcode | null {
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx || sw <= 20 || sh <= 20) return null;
  const imgData = ctx.getImageData(sx, sy, sw, sh);

  // Fast pass: jsQR for QR codes
  const qr = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth',
  });
  if (qr?.data) {
    return {value: qr.data, format: 'QR_CODE'};
  }

  // Multi-format pass: ZXing (Code128, PDF417, Aztec, DataMatrix, EAN13, QR)
  return decodeWithZXing(imgData);
}

/**
 * Decodes QR or 1D/2D barcodes locally from a rendered canvas (full page + quadrants for dense PDF tickets).
 */
export function decodeBarcodeFromCanvas(canvas: HTMLCanvasElement): DecodedBarcode | null {
  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return null;

  // 1. Full image pass
  const full = decodeCanvasRegion(canvas, 0, 0, w, h);
  if (full) return full;

  // 2. Quadrant & strip passes (PDF tickets often place a small QR in top-right or bottom half)
  const regions: Array<[number, number, number, number]> = [
    [Math.floor(w * 0.45), 0, Math.floor(w * 0.55), Math.floor(h * 0.55)], // top-right
    [0, 0, Math.floor(w * 0.55), Math.floor(h * 0.55)], // top-left
    [0, Math.floor(h * 0.45), w, Math.floor(h * 0.55)], // bottom half
    [Math.floor(w * 0.2), Math.floor(h * 0.2), Math.floor(w * 0.6), Math.floor(h * 0.6)], // center
  ];

  for (const [sx, sy, sw, sh] of regions) {
    const hit = decodeCanvasRegion(canvas, sx, sy, sw, sh);
    if (hit) return hit;
  }

  return null;
}

function mapFormatToBwipBcid(format?: BarcodeFormat): string {
  switch (format) {
    case 'CODE_128':
      return 'code128';
    case 'PDF_417':
      return 'pdf417';
    case 'AZTEC':
      return 'azteccode';
    case 'EAN_13':
      return 'ean13';
    case 'UPC_A':
      return 'upca';
    case 'EAN_8':
      return 'ean8';
    case 'CODE_39':
      return 'code39';
    case 'ITF':
      return 'interleaved2of5';
    case 'DATA_MATRIX':
      return 'datamatrix';
    case 'QR_CODE':
    default:
      return 'qrcode';
  }
}

/**
 * Redraws a stored raw barcode/QR value crisply onto a white canvas for maximum gate legibility.
 */
export function renderBarcodeToCanvas(
  canvas: HTMLCanvasElement,
  value: string,
  format: BarcodeFormat = 'QR_CODE',
): boolean {
  const bcid = mapFormatToBwipBcid(format);
  const isLinear =
    format === 'CODE_128' ||
    format === 'EAN_13' ||
    format === 'UPC_A' ||
    format === 'EAN_8' ||
    format === 'CODE_39' ||
    format === 'ITF';

  const baseOptions = {
    bcid,
    text: value,
    scale: isLinear ? 4 : 7,
    paddingwidth: isLinear ? 12 : 8,
    paddingheight: 8,
    backgroundcolor: 'FFFFFF',
    ...(isLinear
      ? {
          height: 28,
          includetext: true,
          textxalign: 'center' as const,
        }
      : {}),
  };

  try {
    bwipjs.toCanvas(canvas, baseOptions);
    return true;
  } catch (err) {
    // Fallback to CODE_128 for linear formats or QR if specific format constraints fail (e.g. non-numeric EAN13)
    const fallbackBcid = isLinear && bcid !== 'code128' ? 'code128' : 'qrcode';
    if (bcid !== fallbackBcid) {
      try {
        bwipjs.toCanvas(canvas, {
          bcid: fallbackBcid,
          text: value,
          scale: fallbackBcid === 'code128' ? 4 : 7,
          paddingwidth: 8,
          paddingheight: 8,
          backgroundcolor: 'FFFFFF',
          ...(fallbackBcid === 'code128'
            ? {
                height: 26,
                includetext: true,
                textxalign: 'center' as const,
              }
            : {}),
        });
        return true;
      } catch {
        console.error('Barcode render fallback failed:', err);
      }
    }
    return false;
  }
}

export function renderBarcodeToDataUrl(
  value: string,
  format: BarcodeFormat = 'QR_CODE',
): string | null {
  if (!value.trim()) return null;
  const canvas = document.createElement('canvas');
  const ok = renderBarcodeToCanvas(canvas, value, format);
  if (!ok || canvas.width === 0 || canvas.height === 0) return null;
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function renderBarcodeToPngBlob(
  value: string,
  format: BarcodeFormat = 'QR_CODE',
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  const ok = renderBarcodeToCanvas(canvas, value, format);
  if (!ok) return null;
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

/** Decodes a QR or barcode from an uploaded image File (e.g. screenshot of a loyalty card). */
export async function decodeBarcodeFromImageFile(file: File): Promise<DecodedBarcode | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Afbeelding laden mislukt'));
      el.src = url;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return decodeBarcodeFromCanvas(canvas);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
