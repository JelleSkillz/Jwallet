import {formatTicketDate, isTicketExpired} from './db';
import {renderBarcodeToPngBlob} from './qr';
import type {AppSettings, Ticket} from '../types';

// --- 1. Local Notification Reminders ---

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function checkAndDispatchReminders(
  tickets: Ticket[],
  settings: AppSettings,
): string[] {
  if (!settings.remindersEnabled) return [];
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return [];

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const newlyNotified: string[] = [];

  for (const ticket of tickets) {
    if (isTicketExpired(ticket, now)) continue;
    const start = new Date(ticket.startDate);
    if (Number.isNaN(start.getTime())) continue;

    const ticketDay = start.toISOString().slice(0, 10);
    const diffMs = start.getTime() - now.getTime();
    const {timeLabel} = formatTicketDate(ticket.startDate);

    // Morning / same-day reminder
    const dayKey = `day:${ticket.id}:${todayStr}`;
    if (
      ticketDay === todayStr &&
      diffMs > 0 &&
      !settings.notifiedKeys.includes(dayKey)
    ) {
      const hour = start.getHours();
      const prefix = hour >= 18 ? 'Vanavond' : 'Vandaag';
      new Notification(`${prefix}: ${ticket.title}`, {
        body: `${timeLabel}${ticket.venue ? ` · ${ticket.venue}` : ''} — Tik om je ticket te openen.`,
        icon: '/pwa-192x192.png',
        tag: dayKey,
      });
      newlyNotified.push(dayKey);
    }

    // 2-hour urgent reminder
    const soonKey = `soon:${ticket.id}`;
    if (
      diffMs > 0 &&
      diffMs <= 2 * 60 * 60 * 1000 &&
      !settings.notifiedKeys.includes(soonKey)
    ) {
      new Notification(`Binnenkort: ${ticket.title}`, {
        body: `Begint om ${timeLabel}${ticket.venue ? ` in ${ticket.venue}` : ''}.`,
        icon: '/pwa-192x192.png',
        tag: soonKey,
      });
      newlyNotified.push(soonKey);
    }
  }

  return newlyNotified;
}

// --- 2. Screen Wake Lock (Entrance Ticket Screen) ---

export async function acquireScreenWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    if ('wakeLock' in navigator && navigator.wakeLock) {
      return await navigator.wakeLock.request('screen');
    }
  } catch {
    // Gracefully ignored if browser/iframe restricts Wake Lock
  }
  return null;
}

// --- 3. WebAuthn Biometric Lock + PIN Fallback ---

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const buf = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerWebAuthnLock(): Promise<string> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {name: 'TicketKluis'},
      user: {
        id: userId,
        name: 'ticketkluis-gebruiker',
        displayName: 'TicketKluis Eigenaar',
      },
      pubKeyCredParams: [
        {alg: -7, type: 'public-key'},
        {alg: -257, type: 'public-key'},
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Toestelslot werd geannuleerd.');
  }
  return bufferToBase64Url(credential.rawId);
}

export async function verifyWebAuthnLock(credentialId: string): Promise<boolean> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: base64UrlToBuffer(credentialId),
          type: 'public-key',
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  return Boolean(assertion);
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`ticketkluis-v1:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// --- 4. Share Ticket (Original File or High-Res QR Image) ---

export async function shareTicketAsset(ticket: Ticket): Promise<'shared' | 'downloaded'> {
  const {fullLabel} = formatTicketDate(ticket.startDate);
  const summaryText = [
    ticket.title,
    fullLabel,
    ticket.venue,
    ticket.seat ? `Zitplaats: ${ticket.seat}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  let shareFile: File | null = null;
  if (ticket.originalFile?.blob) {
    shareFile = new File([ticket.originalFile.blob], ticket.originalFile.name, {
      type: ticket.originalFile.mimeType,
    });
  } else if (ticket.barcodeValue) {
    const pngBlob = await renderBarcodeToPngBlob(ticket.barcodeValue, ticket.barcodeFormat);
    if (pngBlob) {
      const safeName = ticket.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 36);
      shareFile = new File([pngBlob], `${safeName || 'ticket'}-qr.png`, {type: 'image/png'});
    }
  }

  if (navigator.share) {
    try {
      if (shareFile && navigator.canShare && navigator.canShare({files: [shareFile]})) {
        await navigator.share({
          title: ticket.title,
          text: summaryText,
          files: [shareFile],
        });
        return 'shared';
      }
      await navigator.share({
        title: ticket.title,
        text: summaryText,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Fallback download when Web Share API is unavailable (e.g. desktop browser)
  if (shareFile) {
    const url = URL.createObjectURL(shareFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = shareFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }

  if (navigator.clipboard) {
    await navigator.clipboard.writeText(summaryText);
  }
  return 'downloaded';
}
