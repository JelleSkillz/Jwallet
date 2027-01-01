export type TicketCategory =
  | 'concert'
  | 'theater'
  | 'museum'
  | 'sport'
  | 'reizen'
  | 'overig';

export type BarcodeFormat =
  | 'QR_CODE'
  | 'CODE_128'
  | 'PDF_417'
  | 'AZTEC'
  | 'EAN_13'
  | 'UPC_A'
  | 'EAN_8'
  | 'CODE_39'
  | 'ITF'
  | 'DATA_MATRIX'
  | 'UNKNOWN';

export type FieldConfidence = 'hoog' | 'laag';

export interface CategoryMeta {
  id: TicketCategory;
  label: string;
  shortLabel: string;
  color: string;
  softBgLight: string;
  softBgDark: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'concert',
    label: 'Concerten & festivals',
    shortLabel: 'Concerten',
    color: '#C026D3',
    softBgLight: '#FAE8FF',
    softBgDark: 'rgba(192, 38, 211, 0.16)',
  },
  {
    id: 'theater',
    label: 'Theater & film',
    shortLabel: 'Theater & film',
    color: '#E11D48',
    softBgLight: '#FFE4E6',
    softBgDark: 'rgba(225, 29, 72, 0.16)',
  },
  {
    id: 'museum',
    label: 'Musea & tentoonstellingen',
    shortLabel: 'Musea',
    color: '#D97706',
    softBgLight: '#FEF3C7',
    softBgDark: 'rgba(217, 119, 6, 0.16)',
  },
  {
    id: 'sport',
    label: 'Sport',
    shortLabel: 'Sport',
    color: '#059669',
    softBgLight: '#D1FAE5',
    softBgDark: 'rgba(5, 150, 105, 0.16)',
  },
  {
    id: 'reizen',
    label: 'Reizen (trein/vlucht/bus)',
    shortLabel: 'Reizen',
    color: '#0284C7',
    softBgLight: '#E0F2FE',
    softBgDark: 'rgba(2, 132, 199, 0.16)',
  },
  {
    id: 'overig',
    label: 'Overig',
    shortLabel: 'Overig',
    color: '#475569',
    softBgLight: '#F1F5F9',
    softBgDark: 'rgba(148, 163, 184, 0.16)',
  },
];

export const CATEGORY_MAP: Record<TicketCategory, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TicketCategory, CategoryMeta>,
);

export interface StoredOriginalFile {
  blob: Blob;
  name: string;
  mimeType: string;
}

export interface Ticket {
  id: string;
  title: string;
  category: TicketCategory;
  /** ISO string (local YYYY-MM-DDTHH:mm or full ISO) */
  startDate: string;
  /** Optional ISO string */
  endDate?: string;
  venue: string;
  address?: string;
  seat?: string;
  price?: string;
  bookingRef?: string;
  note?: string;
  barcodeValue?: string;
  barcodeFormat?: BarcodeFormat;
  originalFile?: StoredOriginalFile;
  thumbnailDataUrl?: string;
  calendarEventId?: string;
  calendarId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TicketGroup {
  groupKey: string;
  primary: Ticket;
  tickets: Ticket[];
}

export interface ParsedField<T = string> {
  value: T;
  confidence: FieldConfidence;
}

export interface ParsedTicketDraft {
  title: ParsedField<string>;
  category: TicketCategory;
  startDate: ParsedField<string>;
  endDate: ParsedField<string>;
  venue: ParsedField<string>;
  address: ParsedField<string>;
  seat: ParsedField<string>;
  price: ParsedField<string>;
  bookingRef: ParsedField<string>;
  barcodeValue?: string;
  barcodeFormat?: BarcodeFormat;
  originalFile?: StoredOriginalFile;
  thumbnailDataUrl?: string;
  rawText?: string;
  sourceLabel?: string;
}

export interface AppSettings {
  remindersEnabled: boolean;
  reminderMinutesBefore: number;
  lockEnabled: boolean;
  webAuthnCredentialId?: string;
  pinHash?: string;
  autoAddToCalendarDefault: boolean;
  calendarExportMethod: 'google' | 'ics';
  preferredCalendarId: string;
  geminiApiKey?: string;
  notifiedKeys: string[];
  defaultLoyaltyCardsSeeded?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  remindersEnabled: false,
  reminderMinutesBefore: 120,
  lockEnabled: false,
  autoAddToCalendarDefault: true,
  calendarExportMethod: 'google',
  preferredCalendarId: 'primary',
  notifiedKeys: [],
};

export interface BackupTicketRecord {
  id: string;
  title: string;
  category: TicketCategory;
  startDate: string;
  endDate?: string;
  venue: string;
  address?: string;
  seat?: string;
  price?: string;
  bookingRef?: string;
  note?: string;
  barcodeValue?: string;
  barcodeFormat?: BarcodeFormat;
  thumbnailDataUrl?: string;
  calendarEventId?: string;
  calendarId?: string;
  createdAt: string;
  updatedAt: string;
  originalFileBase64?: string;
  originalFileName?: string;
  originalFileMimeType?: string;
}

export interface LoyaltyCard {
  id: string;
  /** Preset store ID (e.g. 'aldi', 'delhaize') or 'custom' */
  storeId: string;
  /** Display name of the store */
  storeName: string;
  /** Card number or raw QR/barcode payload */
  cardNumber: string;
  /** Barcode format used to render the scannable code */
  barcodeFormat: BarcodeFormat;
  /** Optional short label or note (e.g. 'Xtra', 'Gezinskaart') */
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackupPayload {
  app: 'TicketKluis';
  version: 1 | 2;
  exportedAt: string;
  tickets: BackupTicketRecord[];
  loyaltyCards?: LoyaltyCard[];
}
