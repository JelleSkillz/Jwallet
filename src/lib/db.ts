import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type BackupPayload,
  type BackupTicketRecord,
  type LoyaltyCard,
  type StoredOriginalFile,
  type Ticket,
  type TicketGroup,
} from '../types';

interface TicketKluisDB extends DBSchema {
  tickets: {
    key: string;
    value: Ticket;
    indexes: {'by-startDate': string; 'by-category': string};
  };
  settings: {
    key: string;
    value: AppSettings;
  };
  loyaltyCards: {
    key: string;
    value: LoyaltyCard;
    indexes: {'by-storeName': string};
  };
}

const DB_NAME = 'ticketkluis-db';
const DB_VERSION = 2;
const SETTINGS_KEY = 'app-settings';
const SHARED_CACHE_NAME = 'ticketkluis-shared-inbox';
const SHARED_PAYLOAD_URL = '/__shared_ticket_payload';

let dbPromise: Promise<IDBPDatabase<TicketKluisDB>> | null = null;

function getDb(): Promise<IDBPDatabase<TicketKluisDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TicketKluisDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tickets')) {
          const store = db.createObjectStore('tickets', {keyPath: 'id'});
          store.createIndex('by-startDate', 'startDate');
          store.createIndex('by-category', 'category');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
        if (!db.objectStoreNames.contains('loyaltyCards')) {
          const cardStore = db.createObjectStore('loyaltyCards', {keyPath: 'id'});
          cardStore.createIndex('by-storeName', 'storeName');
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllTickets(): Promise<Ticket[]> {
  const db = await getDb();
  return db.getAll('tickets');
}

export async function getTicketById(id: string): Promise<Ticket | undefined> {
  const db = await getDb();
  return db.get('tickets', id);
}

export async function saveTicket(ticket: Ticket): Promise<void> {
  const db = await getDb();
  await db.put('tickets', ticket);
}

export async function deleteTicket(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('tickets', id);
}

export async function deleteTicketsBulk(ids: string[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('tickets', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}

export async function getAllLoyaltyCards(): Promise<LoyaltyCard[]> {
  const db = await getDb();
  const cards = await db.getAll('loyaltyCards');
  return cards.sort((a, b) => a.storeName.localeCompare(b.storeName, 'nl-BE'));
}

export async function saveLoyaltyCard(card: LoyaltyCard): Promise<void> {
  const db = await getDb();
  await db.put('loyaltyCards', card);
}

export async function deleteLoyaltyCard(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('loyaltyCards', id);
}

export async function seedDefaultLoyaltyCardsIfNeeded(
  defaults: LoyaltyCard[],
): Promise<{cards: LoyaltyCard[]; settings: AppSettings}> {
  const [settings, existing] = await Promise.all([getSettings(), getAllLoyaltyCards()]);
  if (settings.defaultLoyaltyCardsSeeded) {
    // Migrate previously seeded Delhaize 12-digit card from CODE_128 to UPC_A
    const delhaize = existing.find(
      (c) =>
        c.id === 'default-delhaize' &&
        c.cardNumber.trim() === '450160062293' &&
        c.barcodeFormat === 'CODE_128',
    );
    if (delhaize) {
      await saveLoyaltyCard({
        ...delhaize,
        barcodeFormat: 'UPC_A',
        updatedAt: new Date().toISOString(),
      });
      const updated = await getAllLoyaltyCards();
      return {cards: updated, settings};
    }
    return {cards: existing, settings};
  }

  const existingIds = new Set(existing.map((c) => c.id));
  const existingNumbers = new Set(existing.map((c) => c.cardNumber.trim()));
  for (const card of defaults) {
    if (existingIds.has(card.id) || existingNumbers.has(card.cardNumber.trim())) {
      continue;
    }
    await saveLoyaltyCard(card);
  }

  const nextSettings: AppSettings = {...settings, defaultLoyaltyCardsSeeded: true};
  await saveSettings(nextSettings);
  const cards = await getAllLoyaltyCards();
  return {cards, settings: nextSettings};
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const stored = await db.get('settings', SETTINGS_KEY);
  return {...DEFAULT_SETTINGS, ...(stored || {})};
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', settings, SETTINGS_KEY);
}

/** Checks if a ticket with the exact same QR/barcode value or booking reference already exists. */
export async function findDuplicateTicket(
  candidate: {barcodeValue?: string; bookingRef?: string},
  excludeId?: string,
): Promise<Ticket | null> {
  const all = await getAllTickets();
  const normBarcode = candidate.barcodeValue?.trim();
  const normBooking = candidate.bookingRef?.trim().toLowerCase();

  for (const existing of all) {
    if (excludeId && existing.id === excludeId) continue;
    if (normBarcode && existing.barcodeValue?.trim() === normBarcode) {
      return existing;
    }
    if (
      normBooking &&
      normBooking.length >= 4 &&
      existing.bookingRef?.trim().toLowerCase() === normBooking
    ) {
      return existing;
    }
  }
  return null;
}

/** A ticket is expired once endDate (or startDate + 4 hours) has passed. */
export function isTicketExpired(ticket: Pick<Ticket, 'startDate' | 'endDate'>, now = new Date()): boolean {
  if (!ticket.startDate) return false;
  const start = new Date(ticket.startDate);
  if (Number.isNaN(start.getTime())) return false;

  if (ticket.endDate) {
    const end = new Date(ticket.endDate);
    if (!Number.isNaN(end.getTime())) {
      return now.getTime() > end.getTime();
    }
  }

  const expiryMs = start.getTime() + 4 * 60 * 60 * 1000;
  return now.getTime() > expiryMs;
}

export function getTicketGroupKey(ticket: Pick<Ticket, 'title' | 'startDate'>): string {
  const normalizedTitle = ticket.title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const datePart = ticket.startDate ? ticket.startDate.slice(0, 10) : 'geen-datum';
  return `${normalizedTitle}__${datePart}`;
}

/** Groups multiple tickets for the same event (same title + same date) into a single stacked card. */
export function groupTickets(tickets: Ticket[], sortDirection: 'asc' | 'desc'): TicketGroup[] {
  const sorted = [...tickets].sort((a, b) => {
    const ta = new Date(a.startDate).getTime() || 0;
    const tb = new Date(b.startDate).getTime() || 0;
    return sortDirection === 'asc' ? ta - tb : tb - ta;
  });

  const map = new Map<string, Ticket[]>();
  for (const ticket of sorted) {
    const key = getTicketGroupKey(ticket);
    const list = map.get(key) || [];
    list.push(ticket);
    map.set(key, list);
  }

  return Array.from(map.entries()).map(([groupKey, list]) => ({
    groupKey,
    primary: list[0],
    tickets: list,
  }));
}

export function getCountdownLabel(startDateStr: string, now = new Date()): string | null {
  if (!startDateStr) return null;
  const target = new Date(startDateStr);
  if (Number.isNaN(target.getTime())) return null;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round(
    (startOfTarget.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays < 0) return null;
  if (diffDays === 0) return 'Vandaag';
  if (diffDays === 1) return 'Morgen';
  if (diffDays === 2) return 'Overmorgen';
  return `Over ${diffDays} dagen`;
}

export function formatTicketDate(startDateStr: string): {
  dateLabel: string;
  timeLabel: string;
  fullLabel: string;
} {
  if (!startDateStr) {
    return {dateLabel: 'Geen datum', timeLabel: '', fullLabel: 'Geen datum'};
  }
  const d = new Date(startDateStr);
  if (Number.isNaN(d.getTime())) {
    return {dateLabel: startDateStr, timeLabel: '', fullLabel: startDateStr};
  }

  const dateLabel = new Intl.DateTimeFormat('nl-BE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(d);

  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const timeLabel = `${hours}:${mins}`;
  return {
    dateLabel,
    timeLabel,
    fullLabel: `${dateLabel} · ${timeLabel}`,
  };
}

export type CleanupPeriod = '1m' | '6m' | '1y' | 'all';

export function filterExpiredForCleanup(tickets: Ticket[], period: CleanupPeriod, now = new Date()): Ticket[] {
  const expired = tickets.filter((t) => isTicketExpired(t, now));
  if (period === 'all') return expired;

  const cutoff = new Date(now);
  if (period === '1m') cutoff.setMonth(cutoff.getMonth() - 1);
  if (period === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
  if (period === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);

  return expired.filter((t) => {
    const dt = new Date(t.endDate || t.startDate);
    return !Number.isNaN(dt.getTime()) && dt.getTime() < cutoff.getTime();
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], {type: mimeType});
}

export async function exportBackupJson(): Promise<string> {
  const [tickets, loyaltyCards] = await Promise.all([getAllTickets(), getAllLoyaltyCards()]);
  const records: BackupTicketRecord[] = [];

  for (const t of tickets) {
    const {originalFile, ...rest} = t;
    const record: BackupTicketRecord = {...rest};
    if (originalFile?.blob) {
      record.originalFileBase64 = await blobToBase64(originalFile.blob);
      record.originalFileName = originalFile.name;
      record.originalFileMimeType = originalFile.mimeType;
    }
    records.push(record);
  }

  const payload: BackupPayload = {
    app: 'TicketKluis',
    version: 2,
    exportedAt: new Date().toISOString(),
    tickets: records,
    loyaltyCards,
  };
  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(jsonText: string): Promise<{
  imported: number;
  skipped: number;
}> {
  const parsed = JSON.parse(jsonText) as Partial<BackupPayload>;
  if (parsed.app !== 'TicketKluis' || !Array.isArray(parsed.tickets)) {
    throw new Error('Dit bestand is geen geldige TicketKluis-back-up.');
  }

  let imported = 0;
  let skipped = 0;

  for (const rec of parsed.tickets) {
    if (!rec.id || !rec.title) {
      skipped += 1;
      continue;
    }

    const dup = await findDuplicateTicket({
      barcodeValue: rec.barcodeValue,
      bookingRef: rec.bookingRef,
    });
    const byId = await getTicketById(rec.id);
    if (dup || byId) {
      skipped += 1;
      continue;
    }

    let originalFile: StoredOriginalFile | undefined;
    if (rec.originalFileBase64 && rec.originalFileMimeType) {
      originalFile = {
        blob: base64ToBlob(rec.originalFileBase64, rec.originalFileMimeType),
        name: rec.originalFileName || 'ticket',
        mimeType: rec.originalFileMimeType,
      };
    }

    const ticket: Ticket = {
      id: rec.id,
      title: rec.title,
      category: rec.category || 'overig',
      startDate: rec.startDate || new Date().toISOString().slice(0, 16),
      endDate: rec.endDate,
      venue: rec.venue || '',
      address: rec.address,
      seat: rec.seat,
      price: rec.price,
      bookingRef: rec.bookingRef,
      note: rec.note,
      barcodeValue: rec.barcodeValue,
      barcodeFormat: rec.barcodeFormat,
      thumbnailDataUrl: rec.thumbnailDataUrl,
      calendarEventId: rec.calendarEventId,
      calendarId: rec.calendarId,
      createdAt: rec.createdAt || new Date().toISOString(),
      updatedAt: rec.updatedAt || new Date().toISOString(),
      originalFile,
    };

    await saveTicket(ticket);
    imported += 1;
  }

  if (Array.isArray(parsed.loyaltyCards)) {
    const existingCards = await getAllLoyaltyCards();
    const existingIds = new Set(existingCards.map((c) => c.id));
    for (const card of parsed.loyaltyCards) {
      if (!card.id || !card.storeName || existingIds.has(card.id)) continue;
      await saveLoyaltyCard({
        id: card.id,
        storeId: card.storeId || 'custom',
        storeName: card.storeName,
        cardNumber: card.cardNumber || '',
        barcodeFormat: card.barcodeFormat || 'EAN_13',
        note: card.note,
        createdAt: card.createdAt || new Date().toISOString(),
        updatedAt: card.updatedAt || new Date().toISOString(),
      });
    }
  }

  return {imported, skipped};
}

/** Reads and removes any file shared to TicketKluis via the PWA Web Share Target. */
export async function consumeSharedTicketPayload(): Promise<{
  file?: File;
  sharedTitle?: string;
  sharedText?: string;
} | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(SHARED_CACHE_NAME);
    const response = await cache.match(SHARED_PAYLOAD_URL);
    if (!response) return null;

    const mimeType = response.headers.get('Content-Type') || 'application/octet-stream';
    const filename = decodeURIComponent(response.headers.get('X-Shared-Filename') || 'gedeeld-ticket');
    const sharedTitle = decodeURIComponent(response.headers.get('X-Shared-Title') || '');
    const sharedText = decodeURIComponent(response.headers.get('X-Shared-Text') || '');

    const blob = await response.blob();
    await cache.delete(SHARED_PAYLOAD_URL);

    if (mimeType.startsWith('text/plain')) {
      const textContent = await blob.text();
      return {sharedTitle, sharedText: sharedText || textContent};
    }

    const file = new File([blob], filename, {type: mimeType});
    return {file, sharedTitle, sharedText};
  } catch (err) {
    console.error('Fout bij uitlezen gedeeld ticket:', err);
    return null;
  }
}
