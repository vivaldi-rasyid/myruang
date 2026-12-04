# Peta Figma ↔ Kode & Sinkron Token (Unit 8.2)

_Diperbarui 2026-12-04._ File Figma `uKXOoA496iPIR123daqVIQ`.

## Status Code Connect
**Tidak dapat dipakai pada paket Starter** — Figma menolak `send_code_connect_mappings` ("perlu seat Dev/Full pada Organization/Enterprise"). Sebagai pengganti:
1. Setiap komponen di bawah memiliki baris `Kode — …` di **description** komponen Figma (terlihat di Dev Mode/Inspect).
2. Tabel ini = sumber pemetaan; bila kelak paket di-upgrade, kirim ulang dengan `add_code_connect_map` (label `Flutter` / `React`).

## Pemetaan komponen
| Figma (node) | Flutter (`mobile/lib/core/widgets/`) | React (`admin/src/components/`) |
|---|---|---|
| Button 4:70 | `app_button.dart` → `AppButton` | `ui/button.tsx` → `Button` |
| Input 4:96 | `app_text_field.dart` → `AppTextField` | `ui/field.tsx` (field form) |
| FilterChip 4:104 | `app_filter_chip.dart` → `AppFilterChip` | — |
| StatusBadge 4:122 | `room_status.dart` → `StatusBadge` | `ui/controls.tsx` → `Pill` (tone) |
| SearchBar 5:20 | `app_search_bar.dart` → `AppSearchBar` | — |
| RoomCard 5:158 | `room_card.dart` → `RoomCard` | — |
| BottomNav 5:268 | `app_bottom_nav.dart` → `AppBottomNav` | — |
| Dialog 6:31 | `app_dialog.dart` → `showAppDialog` | `ui/modal.tsx` → `Modal` |
| Toast 6:50 | `app_toast.dart` → `showAppToast` | `ui/toast.tsx` |
| Skeleton 6:67 | `skeleton.dart` → `Skeleton` | `ui/controls.tsx` → `Skeleton` |
| EmptyState 6:69 / ErrorState 6:78 | `state_views.dart` | `ui/alert.tsx` + keadaan kosong per halaman |
| Sidebar 7:282 / Topbar 7:284 | — | `layout/app-layout.tsx`, `layout/nav.ts` |
| StatCard 7:322 / ChartFrame 7:371 | — | `ui/chart-frame.tsx` (+ `ui/charts.tsx`, Recharts) |
| Modal 8:299 | — | `ui/modal.tsx` |
| Pill 21:456 | — | `ui/controls.tsx` → `Pill` |
Tidak dipetakan (tersusun dari komponen lain, tak ada widget tunggal): DataTable, TableRow, FormSection, Tab/Select/Textarea/Toggle (ada di `ui/controls.tsx`, belum diberi tautan).

## Sinkron token (diaudit 2026-12-04, nilai ter-resolve dari Figma)
| Token | Figma | `mobile/lib/core/theme/tokens.dart` | `admin/src/index.css` |
|---|---|---|---|
| Color Light (16 token yang dipakai) | ✔ | ✔ identik | ✔ identik |
| Color Dark (15 token yang dipakai) | ✔ | ✔ identik | (admin hanya Light) |
| Spacing 4/8/12/16/24/32/48 | ✔ | ✔ | pakai skala Tailwind |
| Radius 8/12/16/24/999 | ✔ | ✔ | ✔ (sm–xl) |
| Danger fg (red-800 `#991B1B`) | `Primitives/red/800` | **baru** `AppColors.dangerFg` (Dark = `#F87171`) | `border-red-800 text-red-800` |
Tidak ada di kode (sengaja): `bg/elevated`, `bg/overlay` (diganti `overlay` turunan), `border/strong`, `brand/primary-hover` Dark (`#EE7B7F`), `feedback/*` (= status). Ramp Primitives masih bernama `indigo/*` bernilai merah (disengaja; mengubah nama merusak binding).

## Perubahan Figma di Unit 8.2
- **Button `Type=Danger` × 4 state** (4:60/62/64/66) → outline: Default = isi `bg/default` + garis 1.5 `red/800` + teks `red/800` + ikon `icon/trash-2`; Pressed = isi `status/occupied-bg`; Disabled = isi `bg/subtle`, garis `border/default`, teks `text/muted`; Loading = outline + loader merah. Dialog/Modal Destructive (instance) ikut berubah.
- Catatan teknis: setelah `setBoundVariableForPaint`, warna ter-resolve untuk alias `Color Light` (mis. `text/muted`) tersimpan hitam di node → label Disabled & loader tampil hitam; diperbaiki dengan menyalin paint ter-resolve dari varian Secondary Disabled. Binding variabel tetap ada pada label, tetapi periksa visual bila variabel diubah.
- Ikon Trash2 dibuat dari SVG Lucide; stroke diset manual 1.46 (stroke tidak ikut skala).

## Gap desain ↔ implementasi yang MASIH terbuka (butuh keputusan user bila ingin disatukan)
| # | Gap | Figma | Kode | Usulan |
|---|---|---|---|---|
| 1 | ~~Button Secondary~~ ✅ **SELESAI** (keputusan user: ikut Figma) | isi `brand/subtle`, tanpa garis | Flutter `AppButton` & admin `Button`: kini isi brand-subtle tanpa garis (pressed/hover = border default) | — |
| 2 | Tautan "Lupa kata sandi?" (Login mobile & admin) | ada | tidak ada (tak ada endpoint reset mandiri, A-1) | hapus dari Figma |
| 3 | Statistik Profil, toggle notifikasi/Bahasa di Pengaturan | ada | tidak ada (tak ada endpoint) | hapus dari Figma atau tambah API |
| 4 | Filter kapasitas rentang, status, jumlah hasil, "Dekat saya", peta | ada | disederhanakan (lihat catatan 6C/6D) | sesuaikan Figma |
| 5 | Admin: filter Status Tersedia/Dipesan/Terisi, kolom Diperbarui, ekspor PDF, chart kedua Dashboard, chip periode | ada | tidak ada (API) | sesuaikan Figma |
| 6 | Dark mode mobile | koleksi `Color Dark` ada, komponen hanya terikat Light | tema Dark ada di kode | butuh paket Professional untuk mode asli |
