import React from 'react';
import {getStorePreset} from '../lib/loyaltyStores';

interface StoreLogoProps {
  storeId: string;
  storeName: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 rounded-[10px]',
  md: 'w-11 h-11 rounded-[12px]',
  lg: 'w-14 h-14 rounded-[14px]',
};

/** Official bundled SVG logos in public/logos/ (100% offline in PWA & Android APK). */
const OFFICIAL_LOGO_ASSETS: Record<string, {src: string; paddingClass?: string}> = {
  'albert-heijn': {src: '/logos/albert-heijn.svg', paddingClass: 'p-1'},
  aldi: {src: '/logos/aldi.svg', paddingClass: 'p-0.5'},
  brico: {src: '/logos/brico.svg', paddingClass: 'p-1'},
  colruyt: {src: '/logos/colruyt.svg', paddingClass: 'p-1'},
  decathlon: {src: '/logos/decathlon.svg', paddingClass: 'p-1'},
  delhaize: {src: '/logos/delhaize.svg', paddingClass: 'p-1'},
  gamma: {src: '/logos/gamma.svg', paddingClass: 'p-1'},
  ikea: {src: '/logos/ikea.svg', paddingClass: 'p-1'},
  kruidvat: {src: '/logos/kruidvat.svg', paddingClass: 'p-1'},
  lidl: {src: '/logos/lidl.svg', paddingClass: 'p-0'},
  vab: {src: '/logos/vab.svg', paddingClass: 'p-1'},
};

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export const StoreLogo: React.FC<StoreLogoProps> = ({
  storeId,
  storeName,
  size = 'md',
}) => {
  const official = OFFICIAL_LOGO_ASSETS[storeId];
  const baseCls = `${SIZE_CLASSES[size]} shrink-0 overflow-hidden border border-[var(--tk-border)] bg-white flex items-center justify-center select-none`;

  if (official) {
    return (
      <div className={`${baseCls} ${official.paddingClass || 'p-1'}`} title={storeName}>
        <img
          src={official.src}
          alt={storeName}
          className="w-full h-full object-contain"
          loading="lazy"
          draggable={false}
        />
      </div>
    );
  }

  const renderFallback = () => {
    switch (storeId) {
      case 'carrefour':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#FFFFFF" />
            <path d="M12 32 L26 18 L30 22 L20 32 L30 42 L26 46 Z" fill="#E30613" />
            <path d="M52 32 L38 18 L34 22 L44 32 L34 42 L38 46 Z" fill="#004E9E" />
            <circle cx="32" cy="32" r="4" fill="#004E9E" />
          </svg>
        );

      case 'action':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#002F87" />
            <rect x="0" y="47" width="64" height="7" fill="#00A9E0" />
            <text
              x="32"
              y="36"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="13.5"
              letterSpacing="0.5"
            >
              ACTION
            </text>
          </svg>
        );

      case 'hema':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#E30613" />
            <text
              x="32"
              y="39"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="17"
              letterSpacing="0.8"
            >
              HEMA
            </text>
          </svg>
        );

      case 'as-adventure':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#1F2937" />
            <text
              x="32"
              y="34"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="800"
              fontSize="16"
              letterSpacing="0.5"
            >
              A.S.
            </text>
            <text
              x="32"
              y="47"
              textAnchor="middle"
              fill="#9CA3AF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="600"
              fontSize="7.5"
              letterSpacing="0.8"
            >
              ADVENTURE
            </text>
          </svg>
        );

      default: {
        const preset = getStorePreset(storeId);
        const bg = preset?.accentBg || '#F3F4F6';
        const fg = preset?.accentText || '#374151';
        return (
          <div
            className="w-full h-full flex items-center justify-center font-bold text-[0.9375rem] tracking-tight"
            style={{backgroundColor: bg, color: fg}}
            aria-hidden="true"
          >
            {getInitials(storeName)}
          </div>
        );
      }
    }
  };

  return (
    <div className={baseCls} title={storeName}>
      {renderFallback()}
    </div>
  );
};
