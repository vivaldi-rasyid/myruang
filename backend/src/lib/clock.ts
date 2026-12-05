// Jam aplikasi. Normal = jam sistem. Mode demo (env DEMO_NOW, mis. 2026-12-26T03:00:00Z) mengunci
// "sekarang" ke tanggal/jam itu saat server menyala lalu berjalan maju seperti biasa (offset tetap),
// sehingga data seed demo tidak pernah basi. Semua kode backend memakai appNow()/appNowMs(), bukan Date.now().
const demoStart = process.env.DEMO_NOW ? new Date(process.env.DEMO_NOW).getTime() : NaN;
const OFFSET_MS = Number.isNaN(demoStart) ? 0 : demoStart - Date.now();

export const isDemoClock = OFFSET_MS !== 0;
export const appNowMs = (): number => Date.now() + OFFSET_MS;
export const appNow = (): Date => new Date(appNowMs());
