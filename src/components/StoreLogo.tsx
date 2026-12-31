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
  const cls = `${SIZE_CLASSES[size]} shrink-0 overflow-hidden border border-[var(--tk-border)] bg-white flex items-center justify-center select-none`;

  const renderSvg = () => {
    switch (storeId) {
      case 'aldi':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#00205B" />
            <rect x="4" y="4" width="56" height="56" rx="8" fill="none" stroke="#00B5E2" strokeWidth="2.5" />
            {/* Stylized Aldi A bars */}
            <path d="M24 37 L32 13 L40 37" fill="none" stroke="#00B5E2" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M28 37 L32 23 L36 37" fill="none" stroke="#FF6A00" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="25.5" y1="31" x2="38.5" y2="31" stroke="#E30613" strokeWidth="2.6" strokeLinecap="round" />
            <text
              x="32"
              y="52"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="800"
              fontSize="13.5"
              letterSpacing="1.2"
            >
              ALDI
            </text>
          </svg>
        );

      case 'delhaize':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#E30613" />
            {/* Stylized Delhaize lion emblem */}
            <path
              d="M32 11 C25 11 20 15.5 20 22 C20 26.5 22.5 30 26 32 L24 39 L30 36 L34 36 L40 39 L38 32 C41.5 30 44 26.5 44 22 C44 15.5 39 11 32 11 Z"
              fill="#FFFFFF"
              opacity="0.96"
            />
            <circle cx="28.5" cy="21" r="1.7" fill="#E30613" />
            <circle cx="35.5" cy="21" r="1.7" fill="#E30613" />
            <path d="M29 26 Q32 28.5 35 26" fill="none" stroke="#E30613" strokeWidth="1.8" strokeLinecap="round" />
            <text
              x="32"
              y="54"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="800"
              fontSize="10.2"
              letterSpacing="0.5"
            >
              DELHAIZE
            </text>
          </svg>
        );

      case 'gamma':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#004F9F" />
            <polygon points="0,42 64,20 64,46 0,64" fill="#FFED00" opacity="0.16" />
            <rect x="6" y="21" width="52" height="22" rx="4" fill="#FFED00" />
            <text
              x="32"
              y="36.5"
              textAnchor="middle"
              fill="#004F9F"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="12.5"
              letterSpacing="0.4"
            >
              GAMMA
            </text>
          </svg>
        );

      case 'colruyt':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#FFFFFF" />
            <rect x="0" y="0" width="64" height="10" fill="#F37021" />
            <rect x="0" y="54" width="64" height="10" fill="#1F2937" />
            {/* Iconic Colruyt orange dot/arc */}
            <circle cx="32" cy="24" r="8.5" fill="#F37021" />
            <circle cx="32" cy="24" r="3.6" fill="#FFFFFF" />
            <text
              x="32"
              y="47"
              textAnchor="middle"
              fill="#111827"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="800"
              fontSize="11.2"
              letterSpacing="0.3"
            >
              COLRUYT
            </text>
          </svg>
        );

      case 'albert-heijn':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#00ADE6" />
            <text
              x="32"
              y="43"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="31"
              letterSpacing="-1.5"
            >
              ah
            </text>
          </svg>
        );

      case 'brico':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#FFD100" />
            <path d="M12 24 L32 12 L52 24" fill="none" stroke="#111827" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="8" y="29" width="48" height="22" rx="4" fill="#111827" />
            <text
              x="32"
              y="44.5"
              textAnchor="middle"
              fill="#FFD100"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="13.5"
              letterSpacing="0.6"
            >
              BRICO
            </text>
          </svg>
        );

      case 'vab':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#D91A2A" />
            <rect x="0" y="48" width="64" height="16" fill="#003B71" />
            <text
              x="32"
              y="37"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="22"
              letterSpacing="1"
            >
              VAB
            </text>
          </svg>
        );

      case 'lidl':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#0050AA" />
            <circle cx="32" cy="32" r="24" fill="#FFF000" stroke="#E60A14" strokeWidth="3" />
            <text
              x="32"
              y="38"
              textAnchor="middle"
              fill="#0050AA"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="16"
              letterSpacing="0.6"
            >
              L<tspan fill="#E60A14">i</tspan>DL
            </text>
          </svg>
        );

      case 'ikea':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#0058A3" />
            <ellipse cx="32" cy="32" rx="27" ry="16" fill="#FFDA1A" />
            <text
              x="32"
              y="38"
              textAnchor="middle"
              fill="#0058A3"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="16.5"
              letterSpacing="0.8"
            >
              IKEA
            </text>
          </svg>
        );

      case 'carrefour':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#FFFFFF" />
            <path d="M12 32 L26 18 L30 22 L20 32 L30 42 L26 46 Z" fill="#E30613" />
            <path d="M52 32 L38 18 L34 22 L44 32 L34 42 L38 46 Z" fill="#004E9E" />
            <circle cx="32" cy="32" r="4" fill="#004E9E" />
          </svg>
        );

      case 'kruidvat':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#E4002B" />
            <rect x="6" y="21" width="52" height="22" rx="11" fill="#FFD100" />
            <text
              x="32"
              y="36"
              textAnchor="middle"
              fill="#111827"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="10.2"
              letterSpacing="0.2"
            >
              KRUIDVAT
            </text>
          </svg>
        );

      case 'decathlon':
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <rect width="64" height="64" fill="#0082C3" />
            <text
              x="32"
              y="37"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight="900"
              fontSize="10.2"
              letterSpacing="0.4"
            >
              DECATHLON
            </text>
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
    <div className={cls} title={storeName}>
      {renderSvg()}
    </div>
  );
};
