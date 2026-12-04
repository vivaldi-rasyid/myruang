import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const API = 'http://localhost:3000/api/v1';
export const RUN = Date.now().toString(36);
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin.demo@telkomuniversity.ac.id';
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_PASSWORD ?? 'MyRuang-Dev-2026!';
export const NEW_PASSWORD = 'E2e-Sandi-Baru-123';
/** PNG 1×1 valid */
export const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export type Auth = { authorization: string };

export async function apiLogin(request: APIRequestContext, email: string, password: string): Promise<Auth> {
  const r = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(r.status(), await r.text()).toBe(200);
  return { authorization: `Bearer ${(await r.json()).accessToken}` };
}

export async function uiLogin(page: Page, email = ADMIN_EMAIL, password = ADMIN_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email kampus').fill(email);
  await page.getByLabel('Kata sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByText(/Selamat datang/)).toBeVisible();
}

/** multipart POST /reports dengan foto */
export async function postReport(request: APIRequestContext, auth: Auth, fields: Record<string, string>, withPhoto = true) {
  return request.post(`${API}/reports`, {
    headers: auth,
    multipart: { ...fields, ...(withPhoto ? { photo: { name: 'bukti.png', mimeType: 'image/png', buffer: PNG_1PX } } : {}) },
  });
}
