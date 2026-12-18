import {parseTicketText} from './parse';
import type {TicketCategory} from '../types';

export interface TicketParserTestCase {
  id: string;
  label: string;
  rawText: string;
  expected: {
    titleIncludes: string;
    category: TicketCategory;
    startDate: string;
    venueIncludes: string;
    seatIncludes?: string;
    price?: string;
    bookingRef?: string;
  };
}

/**
 * 8 realistische testgevallen voor de lokale regex-uitlezing
 * (concert, bioscoop, museum, NMBS-trein, vliegtuig, voetbal, theater, festival).
 */
export const TICKET_PARSER_TEST_CASES: TicketParserTestCase[] = [
  {
    id: 'concert-ab',
    label: 'Concert — Ancienne Belgique (NL)',
    rawText: `E-TICKET
Ticketmaster België
Stromae — Multitude Live
za 14 maart 2026 20u
Locatie: Ancienne Belgique
Adres: Anspachlaan 110, 1000 Brussel
Staanplaats
Prijs: € 58,50
Ordernummer: TM-BE-948271`,
    expected: {
      titleIncludes: 'Stromae',
      category: 'concert',
      startDate: '2026-03-14T20:00',
      venueIncludes: 'Ancienne Belgique',
      seatIncludes: 'Staanplaats',
      price: '€ 58,50',
      bookingRef: 'TM-BE-948271',
    },
  },
  {
    id: 'bioscoop-kinepolis',
    label: 'Bioscoop — Kinepolis Antwerpen (NL)',
    rawText: `KINEPOLIS
Film: Dune: Messiah (IMAX)
Datum: 21/05/2026 om 19u45
Locatie: Kinepolis Antwerpen
Zaal 7, Rij 11, Stoel 14
Totaal: € 16,90
Boekingsnummer: KIN-884321`,
    expected: {
      titleIncludes: 'Dune: Messiah',
      category: 'theater',
      startDate: '2026-05-21T19:45',
      venueIncludes: 'Kinepolis Antwerpen',
      seatIncludes: 'Zaal 7',
      price: '€ 16,90',
      bookingRef: 'KIN-884321',
    },
  },
  {
    id: 'museum-kmska',
    label: 'Museum — KMSKA Antwerpen (NL tijdslot)',
    rawText: `TOEGANGSBEWIJS MUSEUM
Ensor & De Modernen
Datum: 04 april 2026 14:00 - 15:30
Locatie: KMSKA
Adres: Leopold de Waelplaats 1, 2000 Antwerpen
Prijs: € 20,00
Referentie: KMSKA-2026-4410`,
    expected: {
      titleIncludes: 'Ensor',
      category: 'museum',
      startDate: '2026-04-04T14:00',
      venueIncludes: 'KMSKA',
      price: '€ 20,00',
      bookingRef: 'KMSKA-2026-4410',
    },
  },
  {
    id: 'trein-nmbs',
    label: 'NMBS-trein — Antwerpen naar Brussel (NL/FR)',
    rawText: `NMBS / SNCB — BILLET DE TRAIN
Antwerpen-Centraal -> Brussel-Zuid
Datum: 18/06/2026 08:12
2e klas · Vrije zitplaats
Prijs: € 8,40
Referentie: NMBS7749201`,
    expected: {
      titleIncludes: 'Antwerpen-Centraal → Brussel-Zuid',
      category: 'reizen',
      startDate: '2026-06-18T08:12',
      venueIncludes: 'Antwerpen-Centraal',
      seatIncludes: '2e klas',
      price: '€ 8,40',
      bookingRef: 'NMBS7749201',
    },
  },
  {
    id: 'vliegtuig-brussels-airlines',
    label: 'Vliegtuig — Brussels Airlines (EN)',
    rawText: `BOARDING PASS — BRUSSELS AIRLINES
Flight: SN 3701 BRU -> BCN
Date: March 29, 2026 8:30 AM
Airport: Brussels Airport
Gate A42 · Seat 14A
Booking Ref: X9K2LP`,
    expected: {
      titleIncludes: 'SN 3701',
      category: 'reizen',
      startDate: '2026-03-29T08:30',
      venueIncludes: 'Brussels Airport',
      seatIncludes: 'Stoel 14A',
      bookingRef: 'X9K2LP',
    },
  },
  {
    id: 'voetbal-club-brugge',
    label: 'Voetbal — Jupiler Pro League (NL)',
    rawText: `TOEGANGSBEWIJS
Wedstrijd: Club Brugge - RSC Anderlecht
Datum: 12 april 2026 om 18u30
Locatie: Jan Breydelstadion
Tribune Oost, Vak 214, Rij 8, Stoel 19
Prijs: € 42,00
Ordernummer: FCB-662019`,
    expected: {
      titleIncludes: 'Club Brugge',
      category: 'sport',
      startDate: '2026-04-12T18:30',
      venueIncludes: 'Jan Breydelstadion',
      seatIncludes: 'Vak 214',
      price: '€ 42,00',
      bookingRef: 'FCB-662019',
    },
  },
  {
    id: 'theater-frans',
    label: 'Theater — Voorstelling in het Frans (FR)',
    rawText: `BILLET THÉÂTRE
Le Malade Imaginaire
Le 19 novembre 2026 à 20h30
Lieu: Théâtre Royal du Parc
Rang 4, Siège 12
Prix: 34,00 €
Référence: TRP-50182`,
    expected: {
      titleIncludes: 'Le Malade Imaginaire',
      category: 'theater',
      startDate: '2026-11-19T20:30',
      venueIncludes: 'Théâtre Royal du Parc',
      seatIncludes: 'Rij 4',
      price: '€ 34,00',
      bookingRef: 'TRP-50182',
    },
  },
  {
    id: 'festival-werchter',
    label: 'Festival — Rock Werchter dagticket (EN/NL)',
    rawText: `LIVE NATION BELGIUM
Event: Rock Werchter — Zaterdag Dagticket
Date: July 4, 2026 1:00 PM
Venue: Festivalpark Werchter
Algemene toegang
EUR 137.00
Booking code: RW26-88341`,
    expected: {
      titleIncludes: 'Rock Werchter',
      category: 'concert',
      startDate: '2026-07-04T13:00',
      venueIncludes: 'Festivalpark Werchter',
      seatIncludes: 'Algemene toegang',
      price: '€ 137,00',
      bookingRef: 'RW26-88341',
    },
  },
];

export function runParserSelfTest(): {
  passed: number;
  total: number;
  failures: Array<{id: string; reasons: string[]}>;
} {
  const failures: Array<{id: string; reasons: string[]}> = [];

  for (const tc of TICKET_PARSER_TEST_CASES) {
    const res = parseTicketText(tc.rawText);
    const reasons: string[] = [];

    if (!res.title.value.toLowerCase().includes(tc.expected.titleIncludes.toLowerCase())) {
      reasons.push(`titel verwacht "${tc.expected.titleIncludes}", kreeg "${res.title.value}"`);
    }
    if (res.category !== tc.expected.category) {
      reasons.push(`categorie verwacht "${tc.expected.category}", kreeg "${res.category}"`);
    }
    if (res.startDate.value !== tc.expected.startDate) {
      reasons.push(`startDate verwacht "${tc.expected.startDate}", kreeg "${res.startDate.value}"`);
    }
    if (!res.venue.value.toLowerCase().includes(tc.expected.venueIncludes.toLowerCase())) {
      reasons.push(`locatie verwacht "${tc.expected.venueIncludes}", kreeg "${res.venue.value}"`);
    }
    if (
      tc.expected.seatIncludes &&
      !res.seat.value.toLowerCase().includes(tc.expected.seatIncludes.toLowerCase())
    ) {
      reasons.push(`zitplaats verwacht "${tc.expected.seatIncludes}", kreeg "${res.seat.value}"`);
    }
    if (tc.expected.price && res.price.value !== tc.expected.price) {
      reasons.push(`prijs verwacht "${tc.expected.price}", kreeg "${res.price.value}"`);
    }
    if (tc.expected.bookingRef && res.bookingRef.value !== tc.expected.bookingRef) {
      reasons.push(`boekingsnummer verwacht "${tc.expected.bookingRef}", kreeg "${res.bookingRef.value}"`);
    }

    if (reasons.length > 0) {
      failures.push({id: tc.id, reasons});
    }
  }

  return {
    passed: TICKET_PARSER_TEST_CASES.length - failures.length,
    total: TICKET_PARSER_TEST_CASES.length,
    failures,
  };
}
