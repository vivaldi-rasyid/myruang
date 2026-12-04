# Paket Uji SUS — MyRuang (NFR-U01: skor ≥ 80, ≥ 5 responden)

> **Status: BELUM DIJALANKAN.** SUS butuh responden nyata; hasil tidak boleh dikarang. Berkas ini menyiapkan skenario, kuesioner, dan skrip skor.

## Cara
1. Rekrut ≥ 5 mahasiswa (bukan anggota tim). Beri APK/aplikasi mobile + akun uji (buat lewat admin) dan, untuk 1–2 responden, akses admin web.
2. Skenario tugas (±10 menit, amati tanpa membantu; catat sukses/gagal & waktu):
   - T1 Cari ruangan kosong berkapasitas ≥ 30 lalu buka detailnya.
   - T2 Lihat status ruangan & perkiraan keramaian.
   - T3 Pesan ruangan 1 jam besok, lalu batalkan.
   - T4 Check-in dengan QR (atau kode manual), lalu Check Out.
   - T5 Laporkan ruangan kotor dengan foto.
   - T6 (admin) Tambah ruangan, cetak QR, moderasi satu laporan.
3. Setelah tugas, responden mengisi kuesioner di bawah (skala 1 = sangat tidak setuju … 5 = sangat setuju).
4. Isi `sus-responses.csv` (satu baris per responden, 10 kolom nilai) lalu jalankan: `node docs/test/sus-score.mjs docs/test/sus-responses.csv`.

## Kuesioner SUS (versi Indonesia)
1. Saya pikir saya akan sering menggunakan aplikasi MyRuang.
2. Saya merasa aplikasi ini terlalu rumit tanpa alasan.
3. Saya pikir aplikasi ini mudah digunakan.
4. Saya pikir saya butuh bantuan orang teknis untuk dapat menggunakan aplikasi ini.
5. Saya merasa berbagai fungsi dalam aplikasi ini terintegrasi dengan baik.
6. Saya pikir ada terlalu banyak ketidakkonsistenan dalam aplikasi ini.
7. Saya membayangkan kebanyakan orang akan belajar menggunakan aplikasi ini dengan sangat cepat.
8. Saya merasa aplikasi ini sangat merepotkan untuk digunakan.
9. Saya merasa sangat percaya diri menggunakan aplikasi ini.
10. Saya perlu belajar banyak hal sebelum dapat menggunakan aplikasi ini.

## Skor
Butir ganjil: (nilai − 1); butir genap: (5 − nilai); jumlahkan × 2,5 → 0–100 per responden; rata-rata dibandingkan target 80 (≥ 68 = di atas rata-rata industri).
