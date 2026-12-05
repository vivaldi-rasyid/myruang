import { readFileSync } from 'node:fs';
import type { PrismaClient } from '@prisma/client';
import { SignJWT, importPKCS8 } from 'jose';
import { config } from '../config.js';
import { appNowMs } from './clock.js';

export interface PushMessage { title: string; body: string; data?: Record<string, string> }
export interface PushProviderImpl {
  /** 'invalid' = token sudah tidak berlaku (hapus dari DB) */
  send(token: string, msg: PushMessage): Promise<'ok' | 'invalid'>;
}

export const logProvider: PushProviderImpl = { async send() { return 'ok'; } };

interface ServiceAccount { project_id: string; client_email: string; private_key: string }
function loadServiceAccount(): ServiceAccount {
  const raw = config.FCM_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FCM_SERVICE_ACCOUNT belum diisi');
  return JSON.parse(raw.trim().startsWith('{') ? raw : readFileSync(raw, 'utf8')) as ServiceAccount;
}

let cached: { token: string; exp: number } | null = null;
async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cached && cached.exp - 60_000 > appNowMs()) return cached.token;
  const key = await importPKCS8(sa.private_key, 'RS256');
  const jwt = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' }).setIssuer(sa.client_email).setSubject(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token').setIssuedAt().setExpirationTime('55m').sign(key);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  if (!r.ok) throw new Error(`Token FCM gagal (${r.status})`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: appNowMs() + j.expires_in * 1000 };
  return cached.token;
}

/** FCM HTTP v1 (HW-2). Butuh service account (R-2). Belum diuji terhadap FCM sungguhan. */
export const fcmProvider: PushProviderImpl = {
  async send(token, msg) {
    const sa = loadServiceAccount();
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST', headers: { authorization: `Bearer ${await accessToken(sa)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, notification: { title: msg.title, body: msg.body }, data: msg.data ?? {}, android: { priority: 'HIGH' } } }),
    });
    if (r.ok) return 'ok';
    const txt = await r.text();
    if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(txt)) return 'invalid';
    throw new Error(`FCM ${r.status}`);
  },
};

/** Adapter aktif (dapat diganti di tes). */
export const pushState: { provider: PushProviderImpl } = { provider: config.PUSH_PROVIDER === 'fcm' ? fcmProvider : logProvider };

/** Kirim push ke semua perangkat pengguna; token tak berlaku dihapus. Tidak pernah melempar. */
export async function sendPushToUser(prisma: PrismaClient, userId: string, msg: PushMessage): Promise<number> {
  let sent = 0;
  try {
    const tokens = await prisma.deviceToken.findMany({ where: { userId }, select: { id: true, token: true } });
    for (const t of tokens) {
      try {
        const res = await pushState.provider.send(t.token, msg);
        if (res === 'invalid') await prisma.deviceToken.deleteMany({ where: { id: t.id } });
        else sent++;
      } catch { /* satu perangkat gagal tidak menghentikan yang lain */ }
    }
  } catch { /* abaikan */ }
  return sent;
}
