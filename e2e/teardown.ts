import { execSync } from 'node:child_process';

/** Hapus data uji E2E (bertanda "E2E-") setelah seluruh tes. */
export default async function teardown() {
  if (process.env.E2E_KEEP_DATA) return;
  try {
    console.log(execSync('npx tsx scripts/purge-e2e.ts', { cwd: '../backend', encoding: 'utf8' }).trim());
  } catch (e) {
    console.warn('purge-e2e gagal — jalankan manual: cd backend && npx tsx scripts/purge-e2e.ts', (e as Error).message);
  }
}
