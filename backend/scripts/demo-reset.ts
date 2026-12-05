// Reset data demo: drop skema + terapkan ulang migrasi (`prisma migrate reset`), lalu seed untuk tanggal demo.
// `audit_logs` dilindungi trigger append-only (TRUNCATE ditolak) → reset skema adalah jalur yang sah.
// MENGHAPUS SEMUA DATA di database dev. Hentikan backend dulu (koneksi terbuka menghalangi drop).
// Pakai: npm run demo:reset   (ubah tanggal: DEMO_NOW=2026-12-26T03:00:00Z npm run demo:reset)
import 'dotenv/config';
import { spawnSync } from 'node:child_process';

const DEMO_NOW = process.env.DEMO_NOW ?? '2026-12-26T03:00:00Z';
const run = (args: string[], env: NodeJS.ProcessEnv = process.env) => {
  const r = spawnSync('npx', args, { stdio: 'inherit', shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

console.log('Reset skema + migrasi …');
run(['prisma', 'migrate', 'reset', '--force', '--skip-seed', '--skip-generate']);
console.log(`Seed untuk ${DEMO_NOW} …`);
run(['tsx', 'prisma/seed.ts'], { ...process.env, SEED_NOW: DEMO_NOW, DEMO_NOW });
