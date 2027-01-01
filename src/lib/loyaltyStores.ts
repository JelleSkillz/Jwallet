import type {BarcodeFormat, LoyaltyCard} from '../types';

export interface LoyaltyStorePreset {
  id: string;
  name: string;
  subtitle?: string;
  defaultFormat: BarcodeFormat;
  featured?: boolean;
  /** Subtle fallback accent color for custom/monogram badges */
  accentBg: string;
  accentText: string;
}

export const LOYALTY_STORE_PRESETS: LoyaltyStorePreset[] = [
  {
    id: 'aldi',
    name: 'Aldi',
    defaultFormat: 'EAN_13',
    featured: true,
    accentBg: '#00205B',
    accentText: '#FFFFFF',
  },
  {
    id: 'delhaize',
    name: 'Delhaize',
    subtitle: 'SuperPlus',
    defaultFormat: 'EAN_13',
    featured: true,
    accentBg: '#E30613',
    accentText: '#FFFFFF',
  },
  {
    id: 'gamma',
    name: 'Gamma',
    defaultFormat: 'EAN_13',
    featured: true,
    accentBg: '#004F9F',
    accentText: '#FFED00',
  },
  {
    id: 'colruyt',
    name: 'Colruyt',
    subtitle: 'Xtra',
    defaultFormat: 'QR_CODE',
    featured: true,
    accentBg: '#F37021',
    accentText: '#FFFFFF',
  },
  {
    id: 'albert-heijn',
    name: 'Albert Heijn',
    subtitle: 'Bonuskaart',
    defaultFormat: 'EAN_13',
    featured: true,
    accentBg: '#00ADE6',
    accentText: '#FFFFFF',
  },
  {
    id: 'brico',
    name: 'Brico',
    defaultFormat: 'EAN_13',
    featured: true,
    accentBg: '#FFD100',
    accentText: '#111827',
  },
  {
    id: 'vab',
    name: 'VAB',
    defaultFormat: 'CODE_128',
    featured: true,
    accentBg: '#D91A2A',
    accentText: '#FFFFFF',
  },
  {
    id: 'lidl',
    name: 'Lidl',
    subtitle: 'Lidl Plus',
    defaultFormat: 'QR_CODE',
    featured: true,
    accentBg: '#0050AA',
    accentText: '#FFF000',
  },
  {
    id: 'ikea',
    name: 'IKEA',
    subtitle: 'IKEA Family',
    defaultFormat: 'CODE_128',
    featured: true,
    accentBg: '#0058A3',
    accentText: '#FFDA1A',
  },
  {
    id: 'carrefour',
    name: 'Carrefour',
    subtitle: 'Bonus Card',
    defaultFormat: 'EAN_13',
    accentBg: '#004E9E',
    accentText: '#FFFFFF',
  },
  {
    id: 'kruidvat',
    name: 'Kruidvat',
    defaultFormat: 'EAN_13',
    accentBg: '#E4002B',
    accentText: '#FFFFFF',
  },
  {
    id: 'decathlon',
    name: 'Decathlon',
    defaultFormat: 'EAN_13',
    accentBg: '#0082C3',
    accentText: '#FFFFFF',
  },
  {
    id: 'action',
    name: 'Action',
    defaultFormat: 'QR_CODE',
    accentBg: '#002F87',
    accentText: '#FFFFFF',
  },
  {
    id: 'hema',
    name: 'HEMA',
    defaultFormat: 'EAN_13',
    accentBg: '#E30613',
    accentText: '#FFFFFF',
  },
  {
    id: 'as-adventure',
    name: 'A.S.Adventure',
    defaultFormat: 'CODE_128',
    accentBg: '#1F2937',
    accentText: '#FFFFFF',
  },
];

export const LOYALTY_STORE_MAP: Record<string, LoyaltyStorePreset> =
  LOYALTY_STORE_PRESETS.reduce(
    (acc, preset) => {
      acc[preset.id] = preset;
      return acc;
    },
    {} as Record<string, LoyaltyStorePreset>,
  );

export function getStorePreset(storeId: string): LoyaltyStorePreset | undefined {
  return LOYALTY_STORE_MAP[storeId];
}

export function inferLoyaltyBarcodeFormat(
  rawValue: string,
  fallback: BarcodeFormat = 'CODE_128',
): BarcodeFormat {
  const trimmed = rawValue.trim();
  if (!trimmed) return fallback;
  if (/^\d{13}$/.test(trimmed)) return 'EAN_13';
  if (/^\d{12}$/.test(trimmed)) return 'UPC_A';
  if (/^\d{8}$/.test(trimmed)) return 'EAN_8';
  if (/^https?:\/\//i.test(trimmed) || trimmed.length > 28) return 'QR_CODE';
  return fallback;
}

const DEFAULT_CARD_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export const DEFAULT_LOYALTY_CARDS: LoyaltyCard[] = [
  {
    id: 'default-albert-heijn',
    storeId: 'albert-heijn',
    storeName: 'Albert Heijn',
    cardNumber: '2621685030441',
    barcodeFormat: 'EAN_13',
    note: 'Bonuskaart',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-aldi',
    storeId: 'aldi',
    storeName: 'Aldi',
    cardNumber: '652bbc6717ea0c4fa39ab8e37cfbd320be',
    barcodeFormat: 'QR_CODE',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-brico',
    storeId: 'brico',
    storeName: 'Brico',
    cardNumber: '2740109602573',
    barcodeFormat: 'EAN_13',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-colruyt',
    storeId: 'colruyt',
    storeName: 'Colruyt',
    cardNumber: ']C1961148543847133960316504',
    barcodeFormat: 'QR_CODE',
    note: 'Xtra',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-delhaize',
    storeId: 'delhaize',
    storeName: 'Delhaize',
    cardNumber: '450160062293',
    barcodeFormat: 'UPC_A',
    note: 'SuperPlus',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-gamma',
    storeId: 'gamma',
    storeName: 'Gamma',
    cardNumber: '2613159084968',
    barcodeFormat: 'EAN_13',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-ikea',
    storeId: 'ikea',
    storeName: 'IKEA',
    cardNumber: '6275980178021694955',
    barcodeFormat: 'CODE_128',
    note: 'IKEA Family',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-lidl',
    storeId: 'lidl',
    storeName: 'Lidl',
    cardNumber: '773200080892394700',
    barcodeFormat: 'QR_CODE',
    note: 'Lidl Plus',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
  {
    id: 'default-vab',
    storeId: 'vab',
    storeName: 'VAB',
    cardNumber: '65660653',
    barcodeFormat: 'CODE_128',
    createdAt: DEFAULT_CARD_TIMESTAMP,
    updatedAt: DEFAULT_CARD_TIMESTAMP,
  },
];
