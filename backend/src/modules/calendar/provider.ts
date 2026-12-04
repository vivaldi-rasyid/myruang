import { createHash } from 'node:crypto';
import type { CalendarProvider } from '@prisma/client';
import { config } from '../../config.js';

export interface ProviderEvent { externalId: string; title: string; startsAt: Date; endsAt: Date }
export interface FetchArgs {
  calendar: { externalId: string; accountEmail: string | null; credentials: { refreshToken?: string } | null };
  window: { from: Date; to: Date };
  rooms: { id: string; number: string }[];
}
/** Hasil per ruangan; satu event kalender boleh muncul di beberapa ruangan terpetakan. */
export interface CalendarProviderImpl { fetchEvents(a: FetchArgs): Promise<Map<string, ProviderEvent[]>> }

const HOUR = 3_600_000;
const WIB = 7 * HOUR;

/**
 * Kalender tiruan (dev/demo, R-2): jadwal kuliah deterministik per ruangan — Senin–Jumat WIB,
 * 1–2 sesi/hari (08:00–10:00, 13:00–15:00) pada ruangan yang "terpilih" oleh hash id.
 */
export const mockProvider: CalendarProviderImpl = {
  async fetchEvents({ window, rooms }) {
    const out = new Map<string, ProviderEvent[]>();
    const day0 = Math.floor((window.from.getTime() + WIB) / (24 * HOUR));
    const days = Math.ceil((window.to.getTime() - window.from.getTime()) / (24 * HOUR)) + 1;
    for (const r of rooms) {
      const h = createHash('sha256').update(r.id).digest();
      const evs: ProviderEvent[] = [];
      for (let d = 0; d < days; d++) {
        const dayIdx = day0 + d;
        const dow = (dayIdx + 3) % 7; // 1970-01-01 = Kamis → Senin=0
        if (dow > 4) continue;
        const slots = [[8, 10], [13, 15]].filter((_, i) => (h[(dow + i) % 32] & 1) === 1);
        for (const [a, b] of slots) {
          const startsAt = new Date(dayIdx * 24 * HOUR - WIB + a * HOUR);
          const endsAt = new Date(dayIdx * 24 * HOUR - WIB + b * HOUR);
          if (endsAt > window.from && startsAt < window.to) evs.push({ externalId: `mock-${dayIdx}-${a}`, title: 'Kuliah terjadwal', startsAt, endsAt });
        }
      }
      out.set(r.id, evs);
    }
    return out;
  },
};

interface GEvent { id: string; status?: string; summary?: string; start?: { dateTime?: string }; end?: { dateTime?: string } }

/** Google Calendar API v3 (events.list) via refresh token. Memerlukan GOOGLE_CLIENT_ID/SECRET (R-2). Belum diuji terhadap Google sungguhan. */
export const googleProvider: CalendarProviderImpl = {
  async fetchEvents({ calendar, window, rooms }) {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) throw new Error('Google Calendar belum dikonfigurasi (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET).');
    const refreshToken = calendar.credentials?.refreshToken;
    if (!refreshToken) throw new Error('Kalender belum diotorisasi (refresh token kosong).');
    const tr = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.GOOGLE_CLIENT_ID, client_secret: config.GOOGLE_CLIENT_SECRET, refresh_token: refreshToken, grant_type: 'refresh_token' }),
    });
    if (!tr.ok) throw new Error(`Otorisasi Google gagal (${tr.status}). Hubungkan ulang kalender.`);
    const { access_token } = (await tr.json()) as { access_token: string };
    const events: ProviderEvent[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page++) {
      const u = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.externalId)}/events`);
      u.search = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeMin: window.from.toISOString(), timeMax: window.to.toISOString(), ...(pageToken && { pageToken }) }).toString();
      const r = await fetch(u, { headers: { authorization: `Bearer ${access_token}` } });
      if (!r.ok) throw new Error(`Google Calendar mengembalikan ${r.status}.`);
      const j = (await r.json()) as { items?: GEvent[]; nextPageToken?: string };
      for (const e of j.items ?? []) {
        if (e.status === 'cancelled' || !e.start?.dateTime || !e.end?.dateTime) continue; // lewati event sehari penuh/dibatalkan
        events.push({ externalId: e.id, title: (e.summary ?? 'Terjadwal').slice(0, 200), startsAt: new Date(e.start.dateTime), endsAt: new Date(e.end.dateTime) });
      }
      pageToken = j.nextPageToken;
      if (!pageToken) break;
    }
    return new Map(rooms.map((r) => [r.id, events]));
  },
};

/** Registri adapter (dapat diganti di tes). */
export const providers: Record<CalendarProvider, CalendarProviderImpl> = { MOCK: mockProvider, GOOGLE: googleProvider };
