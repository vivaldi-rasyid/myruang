// Jalankan backend dalam MODE DEMO: jam aplikasi dikunci ke 26 Des 2026 10:00 WIB saat server menyala
// (lalu berjalan maju normal). Data seed demo (npm run demo:reset) tidak pernah basi.
// Pakai: npm run demo           (ubah tanggal: DEMO_NOW=2026-12-26T03:00:00Z npm run demo)
process.env.DEMO_NOW ??= '2026-12-26T03:00:00Z';
await import('../src/server.js');
