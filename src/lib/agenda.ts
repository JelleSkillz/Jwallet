import {initializeApp, getApps} from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {Ticket} from '../types';

export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of CALENDAR_SCOPES) {
  provider.addScope(scope);
}

// Strict in-memory token storage (never persisted in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;

export function initCalendarAuthListener(
  onChange: (state: {user: User | null; hasToken: boolean}) => void,
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      cachedUser = user;
      onChange({user, hasToken: true});
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedUser = null;
      onChange({user: null, hasToken: false});
    }
  });
}

export function getCalendarAuthStatus(): {user: User | null; hasToken: boolean} {
  return {user: cachedUser, hasToken: Boolean(cachedAccessToken)};
}

/**
 * Triggered ONLY when the user explicitly requests Google Calendar sign-in
 * (e.g. first tap on "In agenda").
 */
export async function signInForGoogleCalendar(): Promise<{user: User; accessToken: string}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Geen toegangstoken ontvangen van Google Agenda.');
    }
    cachedAccessToken = credential.accessToken;
    cachedUser = result.user;
    return {user: result.user, accessToken: cachedAccessToken};
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleCalendar(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
  cachedUser = null;
}

export function getInMemoryCalendarToken(): string | null {
  return cachedAccessToken;
}

function buildCalendarEventBody(ticket: Ticket) {
  const start = new Date(ticket.startDate);
  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  let end = ticket.endDate ? new Date(ticket.endDate) : null;
  if (!end || Number.isNaN(end.getTime()) || end.getTime() <= validStart.getTime()) {
    end = new Date(validStart.getTime() + 2 * 60 * 60 * 1000);
  }

  const descLines: string[] = [];
  if (ticket.seat) descLines.push(`Zitplaats: ${ticket.seat}`);
  if (ticket.bookingRef) descLines.push(`Boekingsnummer: ${ticket.bookingRef}`);
  if (ticket.price) descLines.push(`Prijs: ${ticket.price}`);
  if (ticket.note) descLines.push(`Notitie: ${ticket.note}`);
  descLines.push('Bewaard in TicketKluis');

  const location = [ticket.venue, ticket.address].filter(Boolean).join(', ');
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Brussels';

  return {
    summary: ticket.title,
    location: location || undefined,
    description: descLines.join('\n'),
    start: {
      dateTime: validStart.toISOString(),
      timeZone,
    },
    end: {
      dateTime: end.toISOString(),
      timeZone,
    },
    reminders: {
      useDefault: false,
      overrides: [{method: 'popup', minutes: 120}],
    },
  };
}

export async function createGoogleCalendarEvent(
  ticket: Ticket,
  calendarId = 'primary',
): Promise<{eventId: string; calendarId: string; htmlLink?: string}> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildCalendarEventBody(ticket)),
    },
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Agenda-fout (${res.status}): ${errText.slice(0, 140)}`);
  }

  const created = (await res.json()) as {id: string; htmlLink?: string};
  return {eventId: created.id, calendarId, htmlLink: created.htmlLink};
}

export async function updateGoogleCalendarEvent(
  ticket: Ticket,
): Promise<{eventId: string; calendarId: string}> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!ticket.calendarEventId) {
    return createGoogleCalendarEvent(ticket, ticket.calendarId || 'primary');
  }

  const calId = ticket.calendarId || 'primary';
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(ticket.calendarEventId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildCalendarEventBody(ticket)),
    },
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  if (res.status === 404) {
    // Event was removed in Google Calendar; recreate cleanly
    return createGoogleCalendarEvent(ticket, calId);
  }
  if (!res.ok) {
    throw new Error(`Bijwerken in Google Agenda mislukt (${res.status}).`);
  }

  const updated = (await res.json()) as {id: string};
  return {eventId: updated.id, calendarId: calId};
}

// --- Offline .ics fallback (zero sign-in required) ---

function formatIcsUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const h = String(date.getUTCHours()).padStart(2, '0');
  const min = String(date.getUTCMinutes()).padStart(2, '0');
  const s = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${h}${min}${s}Z`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function generateTicketIcs(ticket: Ticket, reminderMinutesBefore = 120): string {
  const start = new Date(ticket.startDate);
  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  let end = ticket.endDate ? new Date(ticket.endDate) : null;
  if (!end || Number.isNaN(end.getTime()) || end.getTime() <= validStart.getTime()) {
    end = new Date(validStart.getTime() + 2 * 60 * 60 * 1000);
  }

  const descParts: string[] = [];
  if (ticket.seat) descParts.push(`Zitplaats: ${ticket.seat}`);
  if (ticket.bookingRef) descParts.push(`Boekingsnummer: ${ticket.bookingRef}`);
  if (ticket.price) descParts.push(`Prijs: ${ticket.price}`);
  if (ticket.note) descParts.push(`Notitie: ${ticket.note}`);
  descParts.push('Bewaard in TicketKluis');

  const location = [ticket.venue, ticket.address].filter(Boolean).join(', ');
  const uid = `${ticket.id}@ticketkluis.local`;
  const triggerMinutes = Math.max(5, Math.round(reminderMinutesBefore || 120));

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TicketKluis//NL-BE//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(validStart)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(ticket.title)}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${triggerMinutes}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Herinnering: ${ticket.title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadTicketIcs(ticket: Ticket, reminderMinutesBefore = 120): void {
  const ics = generateTicketIcs(ticket, reminderMinutesBefore);
  const blob = new Blob([ics], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const safeName = ticket.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'ticket'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Opens the native Android Calendar app (e.g. Google Calendar) directly via CalendarContract
 * ACTION_INSERT intent when running inside the Capacitor Android APK.
 * Requires no OAuth popup or extra permissions.
 */
export function openNativeAndroidCalendar(ticket: Ticket): boolean {
  const bridge = (
    window as Window & {
      TicketKluisNative?: {
        openCalendarEvent?: (
          title: string,
          location: string,
          description: string,
          beginTimeMillis: number,
          endTimeMillis: number,
        ) => boolean;
      };
    }
  ).TicketKluisNative;

  if (!bridge?.openCalendarEvent) {
    return false;
  }

  const start = new Date(ticket.startDate);
  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  let end = ticket.endDate ? new Date(ticket.endDate) : null;
  if (!end || Number.isNaN(end.getTime()) || end.getTime() <= validStart.getTime()) {
    end = new Date(validStart.getTime() + 2 * 60 * 60 * 1000);
  }

  const descParts: string[] = [];
  if (ticket.seat) descParts.push(`Zitplaats: ${ticket.seat}`);
  if (ticket.bookingRef) descParts.push(`Boekingsnummer: ${ticket.bookingRef}`);
  if (ticket.price) descParts.push(`Prijs: ${ticket.price}`);
  if (ticket.note) descParts.push(`Notitie: ${ticket.note}`);
  descParts.push('Bewaard in TicketKluis');

  const location = [ticket.venue, ticket.address].filter(Boolean).join(', ');

  return bridge.openCalendarEvent(
    ticket.title,
    location,
    descParts.join('\n'),
    validStart.getTime(),
    end.getTime(),
  );
}
