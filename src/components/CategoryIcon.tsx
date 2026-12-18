import React from 'react';
import {
  Clapperboard,
  Landmark,
  Music,
  Ticket as TicketIcon,
  TrainFront,
  Trophy,
} from 'lucide-react';
import type {TicketCategory} from '../types';

interface CategoryIconProps {
  category: TicketCategory;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  category,
  className = 'w-5 h-5',
}) => {
  switch (category) {
    case 'concert':
      return <Music className={className} aria-hidden="true" />;
    case 'theater':
      return <Clapperboard className={className} aria-hidden="true" />;
    case 'museum':
      return <Landmark className={className} aria-hidden="true" />;
    case 'sport':
      return <Trophy className={className} aria-hidden="true" />;
    case 'reizen':
      return <TrainFront className={className} aria-hidden="true" />;
    case 'overig':
    default:
      return <TicketIcon className={className} aria-hidden="true" />;
  }
};
