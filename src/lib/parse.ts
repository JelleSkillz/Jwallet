import type {FieldConfidence, ParsedTicketDraft, TicketCategory} from '../types';

const MONTHS: Record<string, number> = {
  // Nederlands
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maart: 3,
  mrt: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  augustus: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
  // Frans
  janvier: 1,
  'janv.': 1,
  janv: 1,
  fevrier: 2,
  février: 2,
  fev: 2,
  fév: 2,
  mars: 3,
  avril: 4,
  avr: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  juil: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  octobre: 10,
  oct: 10,
  novembre: 11,
  decembre: 12,
  décembre: 12,
  déc: 12,
  // Engels
  january: 1,
  february: 2,
  march: 3,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  october: 10,
};

const CATEGORY_KEYWORDS: Array<{category: TicketCategory; patterns: RegExp[]}> = [
  {
    category: 'reizen',
    patterns: [
      /\b(nmbs|sncb|thalys|eurostar|tgv|ic\s?\d+|trein|train|billet de train|spoor|perron|station|gare)\b/i,
      /\b(boarding pass|instapkaart|vlucht|flight|brussels airlines|ryanair|klm|lufthansa|transavia|tui fly|gate\s+[a-z]?\d+|zaventem|bru\s*[-→]\s*[a-z]{3}|charleroi airport)\b/i,
      /\b(de lijn|flixbus|mivb|stib|tec|busrit|coach)\b/i,
    ],
  },
  {
    category: 'sport',
    patterns: [
      /\b(stadion|stadium|arena|voetbal|football|match|wedstrijd|jupiler pro league|club brugge|anderlecht|antwerp|gent|genk|standard|union|rode duivels|diables rouges|koning boudewijn|jan breydel|lotto park|bosuil|cegeka|tennis|wielrennen|marathon|koers|tribune)\b/i,
    ],
  },
  {
    category: 'museum',
    patterns: [
      /\b(museum|musée|musee|tentoonstelling|exposition|exhibition|kmska|bozar|magritte|atomium|mas\b|m hka|groeninge|rubenshuis|train world|belvue|plantin|kunsthal|galerie|gallery|bezoek|tijdslot|time slot)\b/i,
    ],
  },
  {
    category: 'theater',
    patterns: [
      /\b(kinepolis|ugc|pathé|pathe|lumière|lumiere|sphinx|cinema|bioscoop|film|zaal\s+\d+|salle\s+\d+|theater|théâtre|schouwburg|opera|ballet|voorstelling|musical|comedy|stand-up|ntgent|kvs|bourla|stadsschouwburg|de singel|capitole|kursaal)\b/i,
    ],
  },
  {
    category: 'concert',
    patterns: [
      /\b(concert|festival|live nation|ticketmaster|sportpaleis|afas dome|vorst nationaal|forest national|anci?enne belgique|\bab\b|trix|de roma|lotto arena|ing arena|paleis 12|palais 12|pukkelpop|rock werchter|tomorrowland|graspop|dour|suikerrock|lokerse feesten|cactus|muziekclub|standing|staanplaats|golden circle|gig|tour)\b/i,
    ],
  },
];

/**
 * Deterministic keyword-based category assignment.
 * AI is never allowed to decide or overwrite the category automatically.
 */
export function detectCategoryByKeywords(text: string): TicketCategory {
  const normalized = text.normalize('NFC');
  const scores: Record<TicketCategory, number> = {
    concert: 0,
    theater: 0,
    museum: 0,
    sport: 0,
    reizen: 0,
    overig: 0,
  };

  for (const rule of CATEGORY_KEYWORDS) {
    for (const pattern of rule.patterns) {
      const matches = normalized.match(new RegExp(pattern.source, 'gi'));
      if (matches) {
        scores[rule.category] += matches.length;
      }
    }
  }

  let best: TicketCategory = 'overig';
  let bestScore = 0;
  for (const cat of ['reizen', 'sport', 'museum', 'theater', 'concert'] as TicketCategory[]) {
    if (scores[cat] > bestScore) {
      bestScore = scores[cat];
      best = cat;
    }
  }
  return best;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalIso(year: number, month: number, day: number, hour: number, minute: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
}

interface ExtractedDateTime {
  startIso: string;
  endIso: string;
  confidence: FieldConfidence;
}

function parseTimeToken(rawHour: string, rawMinute?: string, ampm?: string): {h: number; m: number} | null {
  let h = Number.parseInt(rawHour, 10);
  const m = rawMinute ? Number.parseInt(rawMinute, 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59) return null;

  if (ampm) {
    const lower = ampm.toLowerCase();
    if (lower === 'pm' && h < 12) h += 12;
    if (lower === 'am' && h === 12) h = 0;
  }
  if (h < 0 || h > 23) return null;
  return {h, m};
}

function extractTimesFromLineOrText(text: string): Array<{h: number; m: number}> {
  const results: Array<{h: number; m: number}> = [];
  // Matches: 20u, 20u30, 20h, 20h30, 20:30, 8 PM, 8:30 PM, 08:15
  const timeRegex =
    /(?:^|[\s,·•\-–àom@])(\d{1,2})(?:(?::|u|h)(\d{2})|\s?(u|h)(?!\w)|\s?(am|pm))(?:\s?(am|pm))?(?=$|[\s.,;)\-–/])/gi;

  let m: RegExpExecArray | null;
  while ((m = timeRegex.exec(text)) !== null) {
    const rawH = m[1];
    const rawM = m[2];
    const ampm = m[4] || m[5];
    const parsed = parseTimeToken(rawH, rawM, ampm);
    if (parsed) {
      results.push(parsed);
    }
  }
  return results;
}

function extractDateTime(text: string): ExtractedDateTime {
  const monthNames = Object.keys(MONTHS)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace('.', '\\.'))
    .join('|');

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;
  let matchIndex = -1;
  let matchEnd = -1;
  let confidence: FieldConfidence = 'laag';

  // Pattern 1: "14 maart 2026", "za 14 mrt 2026", "14 mars 2026"
  const dmyWord = new RegExp(
    `\\b(\\d{1,2})(?:er|e|st|nd|rd|th)?\\s+(${monthNames})\\.?\\s+(\\d{4})\\b`,
    'i',
  );
  // Pattern 2: "March 14, 2026" or "March 14 2026"
  const mdyWord = new RegExp(
    `\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`,
    'i',
  );
  // Pattern 3: "14/03/2026", "14-03-2026", "14.03.2026"
  const dmyNum = /\b(0?[1-9]|[12]\d|3[01])[/\-.](0?[1-9]|1[0-2])[/\-.](20\d{2})\b/;
  // Pattern 4: ISO "2026-03-14"
  const isoNum = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/;

  const m1 = dmyWord.exec(text);
  const m2 = mdyWord.exec(text);
  const m3 = dmyNum.exec(text);
  const m4 = isoNum.exec(text);

  if (m1) {
    day = Number.parseInt(m1[1], 10);
    month = MONTHS[m1[2].toLowerCase()] ?? MONTHS[m1[2].toLowerCase().replace(/\.$/, '')] ?? null;
    year = Number.parseInt(m1[3], 10);
    matchIndex = m1.index;
    matchEnd = m1.index + m1[0].length;
    confidence = 'hoog';
  } else if (m2) {
    month = MONTHS[m2[1].toLowerCase()] ?? MONTHS[m2[1].toLowerCase().replace(/\.$/, '')] ?? null;
    day = Number.parseInt(m2[2], 10);
    year = Number.parseInt(m2[3], 10);
    matchIndex = m2.index;
    matchEnd = m2.index + m2[0].length;
    confidence = 'hoog';
  } else if (m3) {
    day = Number.parseInt(m3[1], 10);
    month = Number.parseInt(m3[2], 10);
    year = Number.parseInt(m3[3], 10);
    matchIndex = m3.index;
    matchEnd = m3.index + m3[0].length;
    confidence = 'hoog';
  } else if (m4) {
    year = Number.parseInt(m4[1], 10);
    month = Number.parseInt(m4[2], 10);
    day = Number.parseInt(m4[3], 10);
    matchIndex = m4.index;
    matchEnd = m4.index + m4[0].length;
    confidence = 'hoog';
  }

  if (!year || !month || !day) {
    return {startIso: '', endIso: '', confidence: 'laag'};
  }

  // Search for time near the matched date first (same line / next 80 chars), then whole text
  const localWindow = text.slice(Math.max(0, matchIndex - 20), Math.min(text.length, matchEnd + 90));
  let times = extractTimesFromLineOrText(localWindow);
  if (times.length === 0) {
    times = extractTimesFromLineOrText(text);
  }

  // Check explicit time range like "14:00 - 15:30" or "10u00 tot 12u00"
  const rangeMatch = localWindow.match(
    /(\d{1,2})[:uh](\d{2})\s*(?:-|–|tot|au|to)\s*(\d{1,2})[:uh](\d{2})/i,
  );
  if (rangeMatch) {
    const s = parseTimeToken(rangeMatch[1], rangeMatch[2]);
    const e = parseTimeToken(rangeMatch[3], rangeMatch[4]);
    if (s && e) {
      return {
        startIso: toLocalIso(year, month, day, s.h, s.m),
        endIso: toLocalIso(year, month, day, e.h, e.m),
        confidence: 'hoog',
      };
    }
  }

  if (times.length > 0) {
    const start = times[0];
    let endIso = '';
    if (times.length >= 2) {
      const candidateEnd = times[1];
      if (
        candidateEnd.h > start.h ||
        (candidateEnd.h === start.h && candidateEnd.m > start.m)
      ) {
        // Only treat as end time if labeled with aankomst/arrival/einde/tot or dash
        if (/(aankomst|arrivée|arrival|tot|einde|end|[-–→])/i.test(localWindow)) {
          endIso = toLocalIso(year, month, day, candidateEnd.h, candidateEnd.m);
        }
      }
    }
    return {
      startIso: toLocalIso(year, month, day, start.h, start.m),
      endIso,
      confidence,
    };
  }

  // Date found without time
  return {
    startIso: toLocalIso(year, month, day, 12, 0),
    endIso: '',
    confidence: 'laag',
  };
}

function extractBookingRef(text: string): {value: string; confidence: FieldConfidence} {
  const labeled = text.match(
    /(?:boekingsnummer|reservatienummer|reservatiecode|ordernummer|order\s*(?:nr|no|#)?|bestelnummer|referentie|reference|référence|booking\s*(?:ref|code|id)?|pnr|ticket\s*(?:nr|no|#)|dossier)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{3,22})/i,
  );
  if (labeled && labeled[1]) {
    return {value: labeled[1].trim(), confidence: 'hoog'};
  }
  return {value: '', confidence: 'laag'};
}

function extractPrice(text: string): {value: string; confidence: FieldConfidence} {
  const euroBefore = text.match(/(?:€|EUR)[ \t]?(\d{1,4}(?:[.,]\d{2})?)/i);
  if (euroBefore) {
    return {value: `€ ${euroBefore[1].replace('.', ',')}`, confidence: 'hoog'};
  }
  const euroAfter = text.match(/\b(\d{1,4}[.,]\d{2})[ \t]?(?:€|EUR)(?=$|[\s,;.)])/i);
  if (euroAfter) {
    return {value: `€ ${euroAfter[1].replace('.', ',')}`, confidence: 'hoog'};
  }
  return {value: '', confidence: 'laag'};
}

function extractSeat(text: string): {value: string; confidence: FieldConfidence} {
  // Multi-part seat: "Vak 214, Rij 8, Stoel 14" or "Zaal 4 · Rij F · Stoel 12"
  const structuredParts: string[] = [];
  const patterns: Array<[string, RegExp]> = [
    ['Zaal', /\b(?:zaal|salle|hall)[ \t]*[:#-]?[ \t]*([A-Z0-9]{1,5})\b/i],
    ['Tribune', /\b(?:tribune|stand)[ \t]*[:#-]?[ \t]*([A-Z0-9\- ]{1,12}?)(?=[,\n·|]|$)/i],
    ['Vak', /\b(?:vak|blok|bloc|block|sectie|section|zone)[ \t]*[:#-]?[ \t]*([A-Z0-9]{1,6})\b/i],
    ['Rijtuig', /\b(?:rijtuig|voiture|coach|wagon)[ \t]*[:#-]?[ \t]*([A-Z0-9]{1,4})\b/i],
    ['Rij', /\b(?:rij|rang|row)[ \t]*[:#-]?[ \t]*([A-Z0-9]{1,4})\b/i],
    ['Stoel', /\b(?:stoel|plaats|zitplaats|siège|siege|place|seat)[ \t]*[:#-]?[ \t]*([A-Z0-9]{1,6})\b/i],
  ];

  for (const [label, regex] of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const val = m[1].trim();
      if (!/^(vrij|free|open|staan|standing|prijs|prix|price)$/i.test(val)) {
        structuredParts.push(`${label} ${val}`);
      }
    }
  }

  if (structuredParts.length > 0) {
    return {value: structuredParts.join(', '), confidence: 'hoog'};
  }

  if (/\b(staanplaats|standing|fosse|algemene toegang|vrije zitplaats|geen vaste plaats|2e klas|2de klas|1e klas|1ste klas)\b/i.test(text)) {
    const m = text.match(
      /\b(staanplaats|standing|fosse|algemene toegang|vrije zitplaats|2e klas|2de klas|1e klas|1ste klas)\b/i,
    );
    if (m) return {value: m[1], confidence: 'hoog'};
  }

  return {value: '', confidence: 'laag'};
}

function extractVenueAndAddress(text: string): {
  venue: string;
  venueConf: FieldConfidence;
  address: string;
  addressConf: FieldConfidence;
} {
  let venue = '';
  let venueConf: FieldConfidence = 'laag';
  let address = '';
  let addressConf: FieldConfidence = 'laag';

  // Explicit venue label
  const venueLabel = text.match(
    /(?:locatie|plaats|zaal|venue|lieu|stadion|vertrek|station|luchthaven|airport)\s*[:\-]\s*([^\n]{2,80})/i,
  );
  if (venueLabel && venueLabel[1]) {
    venue = venueLabel[1].trim();
    venueConf = 'hoog';
  }

  // Known Belgian venues fallback
  if (!venue) {
    const knownVenues = [
      'Sportpaleis Antwerpen',
      'AFAS Dome',
      'Lotto Arena',
      'Ancienne Belgique',
      'Vorst Nationaal',
      'Forest National',
      'ING Arena',
      'Paleis 12',
      'De Roma',
      'Trix',
      'Kinepolis Antwerpen',
      'Kinepolis Brussel',
      'Kinepolis Gent',
      'Kinepolis Leuven',
      'Kinepolis Brugge',
      'Kinepolis Hasselt',
      'KMSKA',
      'BOZAR',
      'Atomium',
      'MAS',
      'Jan Breydelstadion',
      'Koning Boudewijnstadion',
      'Lotto Park',
      'Bosuilstadion',
      'Cegeka Arena',
      'Planet Group Arena',
      'NTGent',
      'Bourlaschouwburg',
      'Stadsschouwburg Antwerpen',
      'Capitole Gent',
      'Brussels Airport',
      'Brussels-Midi',
      'Brussel-Zuid',
      'Brussel-Centraal',
      'Antwerpen-Centraal',
      'Gent-Sint-Pieters',
      'Leuven',
    ];
    let earliestIndex = Infinity;
    for (const kv of knownVenues) {
      const m = new RegExp(`\\b${kv.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').exec(text);
      if (m && m.index < earliestIndex) {
        earliestIndex = m.index;
        venue = kv;
        venueConf = 'hoog';
      }
    }
  }

  // Explicit address label
  const addrLabel = text.match(/(?:adres|adresse|address)\s*[:\-]\s*([^\n]{4,100})/i);
  if (addrLabel && addrLabel[1]) {
    address = addrLabel[1].trim();
    addressConf = 'hoog';
  } else {
    // Belgian postal code pattern: Street 12, 2000 Antwerpen
    const beAddress = text.match(
      /([A-ZÀ-ÿ][a-zà-ÿ\-'\s]+(?:straat|laan|plein|lei|kaai|dreef|steenweg|weg|boulevard|avenue|rue|place)\s+\d+[a-zA-Z]?(?:[,\s]+\d{4}\s+[A-ZÀ-ÿ][a-zà-ÿ\- ]+)?)/,
    );
    if (beAddress && beAddress[1]) {
      address = beAddress[1].trim();
      addressConf = 'hoog';
    }
  }

  return {venue, venueConf, address, addressConf};
}

function extractTitle(text: string, venue: string): {value: string; confidence: FieldConfidence} {
  // 1. Explicit label
  const labeled = text.match(/(?:evenement|event|titel|voorstelling|film|wedstrijd|match|vlucht|flight|traject|rit)\s*[:\-]\s*([^\n]{2,90})/i);
  if (labeled && labeled[1]) {
    return {value: labeled[1].trim(), confidence: 'hoog'};
  }

  // 2. Train / flight route line e.g. "Antwerpen-Centraal -> Brussel-Zuid" or "BRU -> BCN"
  const routeLine = text.match(
    /\b([A-ZÀ-ÿ][A-Za-zÀ-ÿ\- ]{2,28})[ \t]*(?:->|→)[ \t]*([A-ZÀ-ÿ][A-Za-zÀ-ÿ\- ]{2,28})\b/,
  );
  if (routeLine) {
    return {value: `${routeLine[1].trim()} → ${routeLine[2].trim()}`, confidence: 'hoog'};
  }

  // 3. First meaningful non-boilerplate line
  const boilerplate =
    /^(e-?ticket|ticket|toegangsbewijs|billet|boarding pass|instapkaart|orderbevestiging|bevestiging|ticketmaster|live nation|nmbs|sncb|kinepolis|factuur|pdf|pagina\s*\d+|print|bewaar|scan|qr|barcode)/i;

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && l.length <= 90);

  for (const line of lines) {
    if (boilerplate.test(line)) continue;
    if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}/.test(line)) continue;
    if (/^(datum|date|uur|time|locatie|plaats|adres|stoel|rij|vak|prijs|order|boeking|referentie)\b/i.test(line)) {
      continue;
    }
    if (venue && line.toLowerCase() === venue.toLowerCase()) continue;
    return {value: line, confidence: 'hoog'};
  }

  return {value: '', confidence: 'laag'};
}

/**
 * Pure, UI-independent local regex parser for ticket text (NL / FR / EN).
 */
export function parseTicketText(rawText: string): ParsedTicketDraft {
  const cleanText = rawText.replace(/\r\n/g, '\n').trim();
  const category = detectCategoryByKeywords(cleanText);
  const dt = extractDateTime(cleanText);
  const {venue, venueConf, address, addressConf} = extractVenueAndAddress(cleanText);
  const title = extractTitle(cleanText, venue);
  const seat = extractSeat(cleanText);
  const price = extractPrice(cleanText);
  const bookingRef = extractBookingRef(cleanText);

  return {
    title,
    category,
    startDate: {value: dt.startIso, confidence: dt.confidence},
    endDate: {value: dt.endIso, confidence: dt.endIso ? 'hoog' : 'laag'},
    venue: {value: venue, confidence: venueConf},
    address: {value: address, confidence: addressConf},
    seat,
    price,
    bookingRef,
    rawText: cleanText,
  };
}

/**
 * Gemini AI fallback is ONLY offered when title or startDate is missing or has low confidence.
 */
export function shouldOfferAiFallback(draft: ParsedTicketDraft): boolean {
  const titleWeak = !draft.title.value.trim() || draft.title.confidence === 'laag';
  const dateWeak = !draft.startDate.value.trim() || draft.startDate.confidence === 'laag';
  return titleWeak || dateWeak;
}
