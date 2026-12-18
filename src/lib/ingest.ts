import {parseTicketText} from './parse';
import {extractPdfContent, loadImageToCanvas} from './pdf';
import {decodeBarcodeFromCanvas} from './qr';
import type {BarcodeFormat, ParsedTicketDraft} from '../types';

export interface IngestResult {
  draft: ParsedTicketDraft;
  notice?: string;
}

/**
 * Local-first ticket ingestion pipeline:
 * 1. Extract QR/barcode locally (PDF rendered via pdf.js or image canvas)
 * 2. Extract text locally from PDF and parse via NL/FR/EN regex rules
 * 3. Never calls AI automatically — caller displays confirmation screen + optional AI button if needed.
 */
export async function ingestTicketFile(
  file: File,
  extraSharedText?: string,
): Promise<IngestResult> {
  const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const originalFile = {
    blob: file,
    name: file.name,
    mimeType: mime,
  };

  if (mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const pdfData = await extractPdfContent(file);

    let barcodeValue: string | undefined;
    let barcodeFormat: BarcodeFormat | undefined;

    for (const canvas of pdfData.pageCanvases) {
      const hit = decodeBarcodeFromCanvas(canvas);
      if (hit) {
        barcodeValue = hit.value;
        barcodeFormat = hit.format;
        break;
      }
    }

    const combinedText = [extraSharedText, pdfData.text].filter(Boolean).join('\n');
    const draft = parseTicketText(combinedText);
    draft.barcodeValue = barcodeValue;
    draft.barcodeFormat = barcodeFormat;
    draft.originalFile = originalFile;
    draft.thumbnailDataUrl = pdfData.thumbnailDataUrl;
    draft.sourceLabel = file.name;

    let notice: string | undefined;
    if (!barcodeValue) {
      notice =
        'Geen QR- of streepjescode gevonden in deze PDF. Het originele bestand blijft wel bewaard zodat je het aan de ingang kunt tonen.';
    }
    return {draft, notice};
  }

  if (mime.startsWith('image/')) {
    const {canvas, thumbnailDataUrl} = await loadImageToCanvas(file);
    const hit = decodeBarcodeFromCanvas(canvas);

    const combinedText = [extraSharedText, hit?.value && !/^https?:\/\//i.test(hit.value) ? hit.value : '']
      .filter(Boolean)
      .join('\n');

    const draft = parseTicketText(combinedText);
    draft.barcodeValue = hit?.value;
    draft.barcodeFormat = hit?.format;
    draft.originalFile = originalFile;
    draft.thumbnailDataUrl = thumbnailDataUrl;
    draft.sourceLabel = file.name;

    let notice: string | undefined;
    if (!hit) {
      notice =
        'Geen QR gevonden. Probeer de foto scherper te nemen, gebruik "Slim inlezen met AI" of vul het ticket handmatig aan.';
    } else if (!draft.title.value || !draft.startDate.value) {
      notice =
        'Code herkend! Vul titel, datum en locatie aan of tik op "Slim inlezen met AI" om de afbeelding te laten lezen.';
    }
    return {draft, notice};
  }

  // Fallback for plain text shared payloads
  const textBody = extraSharedText || (await file.text());
  const draft = parseTicketText(textBody);
  draft.sourceLabel = file.name;
  return {draft};
}

export function createDraftFromBarcode(
  value: string,
  format: BarcodeFormat,
): ParsedTicketDraft {
  const looksLikePlainData = !/^https?:\/\//i.test(value) && value.length > 6;
  const draft = parseTicketText(looksLikePlainData ? value : '');
  draft.barcodeValue = value;
  draft.barcodeFormat = format;
  draft.sourceLabel = 'Gescande code';
  return draft;
}

export function createEmptyManualDraft(initialText?: string): ParsedTicketDraft {
  if (initialText?.trim()) {
    const draft = parseTicketText(initialText);
    draft.sourceLabel = 'Gedeelde tekst';
    return draft;
  }
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 2);
  const localIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:00`;

  return {
    title: {value: '', confidence: 'laag'},
    category: 'overig',
    startDate: {value: localIso, confidence: 'laag'},
    endDate: {value: '', confidence: 'laag'},
    venue: {value: '', confidence: 'laag'},
    address: {value: '', confidence: 'laag'},
    seat: {value: '', confidence: 'laag'},
    price: {value: '', confidence: 'laag'},
    bookingRef: {value: '', confidence: 'laag'},
    sourceLabel: 'Handmatig',
  };
}
