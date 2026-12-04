# Figma Index — MyRuang

**File:** MyRuang – Design
**URL:** https://www.figma.com/design/uKXOoA496iPIR123daqVIQ
**fileKey:** `uKXOoA496iPIR123daqVIQ` · Plan: Starter (team "Muhammad Vivaldi Rasyid's team")

## Batasan paket Starter (ditemukan di Unit 2.1)
- Maks **3 halaman** → rencana 6 halaman diganti: `Design System` (0:1), `Mobile` (1:43), `Admin` (1:44). Cover/Foundations/Components/Prototype menjadi **Section** di dalam halaman; alur prototype ditaruh di halaman Mobile/Admin.
- Maks **1 mode per koleksi** → mode Dark dibuat sebagai koleksi terpisah `Color Dark` (nama variabel identik dengan `Color Light`). Jika upgrade ke Professional, gabungkan jadi satu koleksi `Color` dengan mode Light/Dark.

## Variabel (semua scope diset eksplisit, code syntax WEB `var(--…)`)
| Koleksi | Jumlah | Catatan |
|---|---|---|
| Primitives | 35 | ramp `indigo/50–900` (NAMA lama dipertahankan agar binding utuh, NILAI kini ramp merah Telkom: 600 = `#B6252A`, 400 = `#FF6B70` untuk Dark), slate 50–950, green/amber/red, white/black (scope kosong = tersembunyi) |
| Color Light | 23 | alias ke Primitives: bg/*, text/*, border/*, brand/*, status/*, feedback/* |
| Color Dark | 23 | idem, nilai mode gelap |
| Spacing | 7 | space/1..12 = 4,8,12,16,24,32,48 |
| Radius | 5 | sm 8, md 12, lg 16, xl 24, full 999 |
| Typography | 2 | font/heading = Plus Jakarta Sans, font/body = Inter |

Token kunci: brand/primary `#B6252A` (Dark `#FF6B70`; sebelumnya Indigo `#4F46E5`) · status available `#16A34A` / reserved `#F59E0B` / occupied `#DC2626` (+ varian `-bg`).

## Text styles (9)
Display/32 · Heading/H1 (24) · H2 (20) · H3 (16) · Body/Large (16) · Body/Medium (14) · Caption (12) · Label (14 Medium) · Button (16 Semi Bold).
Catatan nama font: Plus Jakarta Sans memakai style `SemiBold`; Inter memakai `Semi Bold`.

## Node
| Node | Isi |
|---|---|
| 1:155 | Foundations / Colors / Light (swatch terikat variabel) |
| 1:194 | Foundations / Colors / Dark |

| 4:5 | Section **Components** (halaman Design System, di bawah Foundations, x0 y640) — 12 komponen mobile, 45 varian |

## Effect styles (3, ditambah di Unit 2.2)
Shadow/sm · Shadow/md · Shadow/lg (drop shadow slate-900 alpha 6/10/14%).

## Komponen mobile (Unit 2.2) — semua fill/stroke/radius/padding/gap terikat variabel (Color Light, Spacing, Radius) + text style
| Komponen | Node (component set) | Varian / catatan |
|---|---|---|
| Button | 4:70 | Type=Primary/Secondary/Ghost/Danger × State=Default/Pressed/Disabled/Loading (16); tinggi 48; prop `Label`; **Danger = outline merah tua + ikon (Unit 8.2, bukan solid)** |
| Input | 4:96 | State=Default/Focus/Error/Disabled; Error = ikon + pesan; prop `Label`,`Value` |
| FilterChip | 4:104 | Selected=false/true (true + ikon centang); prop `Label` |
| StatusBadge | 4:122 | Status=Available/Reserved/Occupied; ikon + label (Tersedia/Dipesan/Terisi), label text/primary agar kontras AA |
| SearchBar | 5:20 | State=Default/Focused/Filled |
| RoomCard | 5:158 | Status=Available/Reserved/Occupied; berisi instance StatusBadge; prop `Name` |
| BottomNav | 5:268 | Active=Home/Search/Calendar/Profile (Beranda/Cari/Kalender/Profil) |
| Dialog | 6:31 | Type=Default/Destructive; memakai instance Button |
| Toast | 6:50 | Type=Success/Error/Info |
| Skeleton | 6:67 | Type=Card/Row/Text |
| EmptyState | 6:69 | komponen tunggal (ikon, judul, pesan, Button Secondary) |
| ErrorState | 6:78 | komponen tunggal (ikon, judul, pesan, Button Primary "Coba lagi") |

Ikon: Lucide outline (stroke 1.75) di-import via SVG, warna terikat variabel; bukan komponen terpisah (belum ada INSTANCE_SWAP — kandidat perbaikan di Unit 2.3/Fase 3).
Catatan: Danger/Pressed memakai isi `status/occupied-bg` (diubah di 8.2; sebelumnya ring) — peta kode & gap: `docs/design/code-connect-map.md`; semua komponen hanya Light (koleksi Color Dark belum dipakai binding — mode Dark penuh butuh upgrade paket).

## Komponen admin web (Unit 2.3) — Section `Components / Admin` (node 7:21, halaman Design System, di bawah Components)
Admin = web (React+Vite), desktop 1440/1024. Semua terikat variabel + text style; memakai instance Button/Input/FilterChip/StatusBadge dari Unit 2.2.
| Komponen | Node | Varian / catatan |
|---|---|---|
| Sidebar | 7:282 | Active=Dashboard/Rooms/Moderation/Accounts/Reports (+Calendar, Audit ditambah di Unit 3.5); 240×640 |
| Topbar | 7:284 | komponen tunggal 1200×64; prop `Title` |
| StatCard | 7:322 | Trend=Up/Down/Neutral (ikon + teks); prop `Label`,`Value` |
| ChartFrame | 7:371 | Type=Bar/Line; filter rentang = FilterChip; plot placeholder (ganti Recharts) |
| TableRow | 8:112 | Type=Header/Default/Hover/Selected (kolom Ruangan, Gedung, Kapasitas, Status, Aksi) |
| DataTable | 8:114 | header + 4 baris (instance TableRow) + pagination |
| FormSection | 8:227 | form 2 kolom (instance Input) + Batal/Simpan |
| Modal | 8:299 | Type=Form/Destructive; lebar 480 |
Catatan: tidak ada komponen panel detail samping moderasi & toolbar filter tabel — disusun dari komponen ini saat Fase 3.5.

## Layar mobile (Fase 3) — halaman `Mobile` (1:43), 390×844, tema Light
**Unit 3.1** — Section `3.1 Auth & Onboarding` (9:170), 9 frame, dibangun dari instance komponen Unit 2.2:
| Frame | Node | Catatan |
|---|---|---|
| Splash | 9:171 | latar brand/primary, logo + tagline (logo MyRuang baru 2026-12-04: simbol di kotak putih; logo yang sama di Login/Login Error/Login Loading, Sidebar admin [7 varian di Design System], dan panel brand Login admin; sumber di `docs/design/logo/`) |
| Onboarding 1/2/3 | 9:188 / 9:208 / 9:228 | Cari ruangan · Status real-time · Check-in QR; Lewati, dots, Lanjut/Mulai |
| Login | 9:257 | Input Email + Kata sandi, Button Primary |
| Login / Error | 9:291 | banner error + Input State=Error |
| Login / Loading | 9:339 | Input Disabled + Button Loading |
| Home (P002) | 9:375 | sapaan, ikon Saved & Customer Service, SearchBar + tombol filter, FilterChip, RoomCard ×2, BottomNav Home |
| Home / Loading | 9:537 | Skeleton Card |
Catatan: ikon header Home mengikuti DPPL (FilterIcon, SavedButton, CustomerServiceButton). Filter aktif memakai warna brand (kini merah Telkom, revisi 2026-12-04). Belum ada varian ukuran 360/430 dan dark (komponen kunci dark ditunda).

**Unit 3.2** — Section `3.2 Search & Detail` (11:382, halaman Mobile, di bawah 3.1), 10 frame 390×844:
| Frame | Node | Catatan |
|---|---|---|
| Search (P001) | 11:383 | SearchBar Focused + tombol filter, riwayat pencarian (tag + ikon X), filter disarankan, BottomNav Search |
| Search / Results | 11:475 | filter aktif (FilterChip selected), jumlah hasil, RoomCard Available/Reserved |
| Search / Empty | 11:629 | EmptyState "Ruangan tidak ditemukan" |
| Filter sheet | 11:697 | bottom sheet: Gedung, Kapasitas, Fasilitas, Status; Batal / Terapkan; scrim opacity 45% |
| Detail (P003) / Available · Reserved · Occupied | 12:619 · 12:717 · 12:815 | carousel gambar + Back/More, StatusBadge, banner status, fasilitas, deskripsi, kartu lokasi; action bar: Report, Simpan, tombol utama (Book Now / Pesan slot berikutnya / Sedang terisi [Disabled]) |
| Map | 12:915 | peta placeholder + pin status (ikon+warna), RoomCard peek, tombol lokasi |
| Saved | 12:1055 | daftar ruangan tersimpan |
| Saved / Empty | 12:1156 | EmptyState |
Catatan: peta = ilustrasi placeholder (implementasi nyata di Fase 6, mis. peta denah kampus); carousel gambar & card ruangan memakai placeholder ikon sampai ada foto. Tombol Book Now Occupied = Disabled; Reserved menawarkan slot berikutnya.

**Unit 3.3** — Section `3.3 Aksi` (13:811, halaman Mobile, di bawah 3.2), 14 frame 390×844:
| Frame | Node | Catatan |
|---|---|---|
| Booking | 13:812 | ringkasan ruangan, chip Tanggal / Waktu mulai (slot penuh = pudar) / Durasi, ringkasan, Konfirmasi |
| Booking / Success | 13:893 | kode pemesanan MR-20481 |
| Booking / Conflict | 13:913 | banner "slot baru saja dipesan", tombol Disabled |
| QR Scan | 13:1001 | viewfinder, senter, input kode manual |
| Check-in/out (P004) / Active | 13:1020 | ring countdown (donut arc), "Booking berakhir 14:30" (Time_Teks), tombol Check Out |
| Check-in/out (P004) / Early | 13:1098 | check-in dibuka 15 menit sebelum mulai; hitung mundur; tombol Disabled |
| Check-out / Auto | 13:1171 | waktu habis → check-out otomatis |
| Check-out / Confirm | 13:1185 | Dialog konfirmasi di atas scrim |
| Report (P005) / Uploading / Filled / Success | 15:882 · 15:934 · 15:992 · 15:1050 | progress form 3 segmen, dropdown masalah, deskripsi, unggah foto (kosong → 60% → terunggah ✓), sukses |
| Notifications / Empty | 15:1064 · 15:1114 | pengingat booking, waktu hampir habis, laporan divalidasi, ruangan tersimpan tersedia; unread = latar brand/subtle + titik |
Catatan: aturan "check-in dibuka 15 menit sebelum" & kode booking adalah asumsi desain (tetap sesuaikan dgn keputusan A-… doc 01 saat backend). Kamera QR = placeholder gelap. Dropdown & textarea Report dibuat lokal (bukan komponen); kandidat dijadikan komponen Select/Textarea bila dipakai ulang di 3.4.

**Unit 3.4** — Section `3.4 Jadwal & Akun` (16:894, halaman Mobile, di bawah 3.3), 10 frame 390×844:
| Frame | Node | Catatan |
|---|---|---|
| Schedule (P006) | 16:895 | kalender bulanan (hari ini ter-highlight, titik event), Ruangan tersedia + See all, BottomNav Kalender |
| Schedule / Loading | 16:1113 | Skeleton pada daftar |
| Schedule / Calendar failed | 16:1292 | popup Dialog "Kalender gagal dimuat" (Tutup / Coba lagi) — status memakai data terakhir |
| See all (Ruangan tersedia) | 16:1449 | daftar baris ringkas + FilterChip |
| My bookings | 18:1104 | segmented tabs Mendatang/Berlangsung/Riwayat, kartu pesanan (Batalkan, Check-in) |
| My bookings / Empty | 18:1194 | EmptyState |
| Profile | 18:1246 | identitas, statistik, menu (Pesanan, Tersimpan, Notifikasi, Pengaturan, CS), Keluar |
| Profile / Logout confirm | 18:1410 | Dialog Destructive |
| Settings | 18:1335 | toggle notifikasi, tema, bahasa, ubah kata sandi, hapus riwayat pencarian |
| Customer service | 18:1482 | kartu bantuan, FAQ accordion, tombol Hubungi admin |
Catatan: "hari ini" pada seluruh mock = 8 Des 2026 (data contoh). Segmented tabs, toggle, baris menu, baris ruangan, kartu pesanan, dropdown/textarea Report dibuat lokal di frame — kandidat komponen (Select, Textarea, Toggle, SegmentedTabs, ListRow) untuk dirapikan sebelum Fase 6. Halaman Settings/Profile belum dirinci per state error. Belum ada varian dark.

## Komponen admin tambahan (Unit 3.5) — Section `Components / Admin` (7:21), dibuat karena dipakai ulang di layar admin
| Komponen | Node | Varian / catatan |
|---|---|---|
| Sidebar (diperluas) | 7:282 | varian baru `Active=Calendar` (21:290) & `Active=Audit` (21:368); semua varian kini punya item Kalender + Audit log (7 varian) |
| Pill | 21:456 | Tone=Neutral/Brand/Success/Warning/Danger; prop `Label`; penanda peran, status laporan/akun/sinkron, jenis aktivitas (teks selalu ada) |
| Select | 21:457 | label + nilai + chevron, lebar 240 (FILL di form); prop `Label`,`Value` |
| Textarea | 21:463 | tinggi field 104; prop `Label`,`Value` |
| Toggle | 21:471 | State=Off/On 44×24 |
| Tab | 21:476 | Selected=false/true (garis bawah brand); prop `Label` |
Belum jadi komponen (dibuat lokal per layar, kandidat Fase 7A): tabel fleksibel (kolom bebas; `TableRow`/`DataTable` 2.3 hanya 5 kolom tetap), toolbar pencarian + dropdown filter, pagination, kartu KPI skeleton, popover menu, modal form lebar (`Modal / Form`), drawer detail, scrim (rectangle `bg/overlay` opacity 0.45).
Catatan teknis: tombol Button di admin memakai lebar HUG + padding `space/6` (komponen Button aslinya padding 0, lebar tetap). Nilai `Input`/`Select` yang terisi diberi warna `text/primary` (default komponen = warna placeholder).

## Layar admin web (Unit 3.5) — halaman `Admin` (1:44), Light, 6 Section, 46 frame
Frame 1440×900 (dashboard 1440×1040, laporan 1440×1380) kecuali varian @1024. Semua dibangun dari instance komponen 2.2/2.3 + komponen di atas, terikat variabel & text style. Data contoh: "hari ini" = Senin 8 Des 2026; nama/NIM/ruangan fiktif.
**3.5a Login & Dashboard** (Section 23:170)
| Frame | Node | Catatan |
|---|---|---|
| Login · /Error · /Loading | 23:171 · 23:218 · 23:275 | panel brand + form; error = banner + Input Error ("3 percobaan lagi"); loading = Input Disabled + Button Loading |
| Dashboard | 23:324 | header + chip periode + Ekspor, 4 StatCard, 2 ChartFrame (Bar/Line), tabel "Laporan terbaru" |
| Dashboard / Loading · / Empty | 23:569 · 23:704 | skeleton · KPI kosong + empty state (Tambah ruangan / Hubungkan kalender) |
| Dashboard @1024 | 23:857 | KPI 2×2, grafik ditumpuk, kolom tabel dikurangi |
**3.5b P007 Kelola Ruangan** (Section 24:717)
| Frame | Node | Catatan |
|---|---|---|
| Rooms | 24:718 | toolbar (search, Gedung, Status, Urutkan), tabel 8 baris + StatusBadge, aksi edit/hapus, pagination |
| Rooms / Loading · Empty · Error | 24:1067 · 24:1186 · 24:1304 | skeleton · "Ruangan tidak ditemukan" + Reset filter · gagal memuat + Coba lagi |
| Rooms / Tambah · Edit (validasi) | 24:1423 · 24:1843 | modal form 640: nama, gedung, lantai, kapasitas, status awal, fasilitas (FilterChip), deskripsi; Edit menampilkan error kapasitas |
| Rooms / Hapus | 24:2269 | Modal Destructive (soft delete + audit log) |
| Rooms / Sukses | 24:2631 | Toast Success kanan bawah |
| Rooms @1024 | 24:2985 | kolom Fasilitas/Diperbarui disembunyikan |
**3.5c P008 Moderasi Laporan** (Section 26:1731)
| Frame | Node | Catatan |
|---|---|---|
| Moderation | 26:1732 | tab Crowdsourcing/Riwayat, chip status, tabel laporan + panel detail 400 (foto bukti, info, catatan admin, Tidak valid / Valid) |
| Moderation / Belum dipilih · Loading · Kosong | 26:1987 · 26:2208 · 26:2329 | panel placeholder · skeleton · "Semua laporan sudah ditinjau" |
| Moderation / Sukses valid | 26:2447 | baris & panel berstatus Valid, banner + Toast |
| Moderation / Tolak (alasan) | 26:2710 | modal alasan penolakan (dikirim ke pelapor) |
| Moderation @1024 (drawer) | 26:2982 | detail sebagai drawer 420 di atas scrim |
**3.5d P009 Manajemen Akun** (Section 27:2400)
| Frame | Node | Catatan |
|---|---|---|
| Accounts | 27:2401 | tab Semua/Mahasiswa/Admin, toolbar, tabel (peran & status = Pill), aksi edit + menu |
| Accounts / Loading · Tidak ditemukan | 27:2735 · 27:2857 | skeleton · empty state |
| Accounts / Menu aksi | 27:2980 | popover: Edit, Reset kata sandi, Nonaktifkan, Hapus akun (merah) |
| Accounts / Tambah · Edit | 27:3339 · 27:3719 | modal 560 (Edit: email Disabled, tombol Reset kata sandi) + Toggle Akun aktif |
| Accounts / Nonaktifkan · Reset kata sandi · Sukses | 27:4098 · 27:4445 · 27:4792 | Modal Destructive · modal konfirmasi · Toast |
**3.5e P010 Laporan Pemanfaatan** (Section 28:3313)
| Frame | Node | Catatan |
|---|---|---|
| Reports (Utilization) | 28:3314 | tab, chip periode + dropdown gedung/rentang tanggal, 4 StatCard, 2 ChartFrame, heatmap jam × hari, tabel penggunaan (tanggal, ruangan, digunakan untuk, pengguna, durasi) |
| Reports / Crowdsourcing | 28:3717 | KPI & grafik laporan, tabel ruangan dengan laporan terbanyak |
| Reports / Loading · Kosong | 28:4002 · 28:4158 | skeleton · "Tidak ada data pada periode ini" |
| Reports / Menu ekspor · Sukses ekspor | 28:4289 · 28:4720 | popover CSV / PDF / Excel · Toast |
**3.5f Kalender & Audit Log** (Section 30:4130)
| Frame | Node | Catatan |
|---|---|---|
| Calendar settings | 30:4131 | kartu koneksi Google Calendar, tabel pemetaan kalender→ruangan (Toggle sinkron, status), panel pengaturan (interval, zona waktu, toggle, catatan prioritas status A-8) |
| Calendar / Belum terhubung · Menyinkronkan · Gagal sinkron | 30:4386 · 30:4526 · 30:4783 | empty (Hubungkan / kalender tiruan demo) · Button Loading + status "Menyinkronkan" · banner error + semua status Gagal |
| Audit log | 30:5046 | tabel read-only (waktu, admin, aktivitas = Pill, objek, detail), filter, Ekspor CSV |
| Audit log / Loading · Kosong · Detail | 30:5309 · 30:5429 · 30:5549 | skeleton · empty · drawer sebelum/sesudah + ID log + IP |

**Prototype (Starter mendukung):** flow starting point "Alur utama admin" → Login (23:171). Reaction ON_CLICK→NAVIGATE (dissolve 0,2 dtk): Login "Masuk" → Dashboard; item Sidebar di semua frame (Dashboard/Ruangan/Moderasi/Akun/Laporan/Kalender/Audit/Keluar→Login); Dashboard "Lihat semua"→Moderation, Ekspor→Reports; Rooms Tambah/Edit/Hapus → modal → Sukses; Moderation Valid → Sukses valid, Tidak valid → modal Tolak; Accounts Tambah/Edit/menu aksi → modal/konfirmasi → Sukses; Reports Ekspor → menu → Sukses ekspor; Audit baris 1 → Detail. Alur utama: Login → Dashboard → Ruangan → Moderasi.
**Asumsi desain Unit 3.5 (catat untuk implementasi):** (1) Sidebar diperluas jadi 7 menu (tambah Kalender & Audit log); DPPL hanya menyebut 5 area. (2) Ekspor laporan = CSV + PDF + Excel (roadmap menyebut CSV/PDF, DPPL menyebut Excel). (3) Hapus ruangan/akun = soft delete + audit log (A-4). (4) Moderasi: catatan opsional saat Valid, alasan wajib saat Tidak valid dan dikirim ke pelapor. (5) Tab "Riwayat moderasi" & "Crowdsourcing" pada Laporan hanya tab; isi tab Riwayat belum didesain. (6) Heatmap/grafik = placeholder visual (ChartFrame, diganti Recharts di 7A); heatmap ditemani tabel sebagai alternatif aksesibel. (7) Kalender hanya izin baca; "kalender tiruan (demo)" untuk dev (R-2). (8) Peta/detail akun mahasiswa per-user, reset massal, dan pengaturan profil admin belum didesain. (9) Status loading memakai blok skeleton lokal (bukan komponen Skeleton mobile). (10) Belum ada varian dark & 1024 untuk Akun, Laporan, Kalender, Audit.

Verifikasi: `get_variable_defs(1:155)` mengembalikan seluruh token + text style yang dipakai.
