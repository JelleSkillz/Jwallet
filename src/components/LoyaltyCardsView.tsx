import React from 'react';
import {ChevronRight, Plus} from 'lucide-react';
import {LOYALTY_STORE_PRESETS, type LoyaltyStorePreset} from '../lib/loyaltyStores';
import type {LoyaltyCard} from '../types';
import {StoreLogo} from './StoreLogo';

interface LoyaltyCardsViewProps {
  cards: LoyaltyCard[];
  searchQuery?: string;
  onSelectCard: (card: LoyaltyCard) => void;
  onQuickAddPreset: (preset: LoyaltyStorePreset) => void;
  onOpenAdd: () => void;
}

export const LoyaltyCardsView: React.FC<LoyaltyCardsViewProps> = ({
  cards,
  searchQuery = '',
  onSelectCard,
  onQuickAddPreset,
  onOpenAdd,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const visibleCards = q
    ? cards.filter(
        (c) =>
          c.storeName.toLowerCase().includes(q) ||
          c.cardNumber.toLowerCase().includes(q) ||
          (c.note || '').toLowerCase().includes(q),
      )
    : cards;

  const featuredPresets = LOYALTY_STORE_PRESETS.filter((p) => p.featured);

  if (cards.length === 0) {
    return (
      <div className="pt-4 pb-8">
        <div className="py-6 text-center">
          <p className="text-[1rem] font-semibold text-[var(--tk-text)]">
            Nog geen klantenkaarten
          </p>
          <p className="mt-1 text-[0.875rem] text-[var(--tk-text-secondary)]">
            Kies een winkel hieronder of voeg zelf een kaart toe.
          </p>
        </div>

        <section aria-labelledby="quick-stores-heading" className="mt-2">
          <h2
            id="quick-stores-heading"
            className="text-[0.8125rem] font-medium text-[var(--tk-text-secondary)] pb-2 border-b border-[var(--tk-border)]"
          >
            Snel toevoegen
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {featuredPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onQuickAddPreset(preset)}
                className="min-h-[88px] px-2 py-3 rounded-[14px] border border-[var(--tk-border)] bg-white hover:bg-[#F9FAFB] active:bg-[var(--tk-surface-muted)] flex flex-col items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tk-primary-ink)]"
              >
                <StoreLogo storeId={preset.id} storeName={preset.name} size="md" />
                <span className="text-[0.8125rem] font-medium text-[var(--tk-text)] truncate max-w-full">
                  {preset.name}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={onOpenAdd}
              className="min-h-[44px] px-5 rounded-[12px] bg-[var(--tk-surface-muted)] text-[var(--tk-text)] font-semibold text-[0.875rem] inline-flex items-center justify-center gap-2 hover:bg-[#E5E7EB] transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
              <span>Andere winkel toevoegen</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (visibleCards.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-[1rem] font-semibold text-[var(--tk-text)]">
          Geen klantenkaarten gevonden
        </p>
      </div>
    );
  }

  return (
    <div>
      {visibleCards.map((card) => (
        <button
          key={card.id}
          type="button"
          onClick={() => onSelectCard(card)}
          aria-label={`Open klantenkaart ${card.storeName}`}
          className="w-full min-h-[68px] py-3.5 px-1 text-left flex items-center gap-4 border-b border-[var(--tk-border)] transition-colors active:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--tk-primary-ink)]"
        >
          <StoreLogo storeId={card.storeId} storeName={card.storeName} size="md" />

          <div className="min-w-0 flex-1">
            <div className="text-[1rem] font-semibold text-[var(--tk-text)] truncate leading-snug">
              {card.storeName}
            </div>
            <div className="mt-0.5 text-[0.875rem] text-[var(--tk-text-secondary)] truncate tabular-nums">
              {card.note
                ? `${card.note}${card.cardNumber ? ` · ${card.cardNumber}` : ''}`
                : card.cardNumber || 'Geen kaartnummer'}
            </div>
          </div>

          <ChevronRight
            className="w-[18px] h-[18px] text-[var(--tk-text-secondary)] shrink-0 opacity-60"
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
};
