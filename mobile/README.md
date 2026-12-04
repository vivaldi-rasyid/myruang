# MyRuang — Mobile (Flutter)

Aplikasi mahasiswa MyRuang. Arsitektur clean ringan per fitur (`presentation/domain/data`),
Riverpod + go_router + Dio. Lihat `docs/design/figma-index.md` untuk token desain.

## Menjalankan
```powershell
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000   # emulator Android → backend lokal
flutter analyze ; flutter test
```
`API_BASE_URL` default `http://10.0.2.2:3000` (host lokal dari emulator Android). Perangkat fisik: pakai IP LAN
komputer. Produksi: wajib `https://`. HTTP cleartext hanya diizinkan di build debug.

## Struktur `lib/`
- `core/config` env (`--dart-define`) · `core/theme` token Figma + tema Light/Dark · `core/network` Dio, interceptor
  refresh-token (single-flight, rotasi 5A), `ApiException` · `core/storage` secure storage · `core/realtime` Socket.IO ·
  `core/router` go_router + guard sesi · `core/widgets` komponen reusable (Button, TextField, StatusBadge, FilterChip,
  SearchBar, RoomCard, Toast, Skeleton, Empty/ErrorState, Dialog, BottomNav).
- `features/<fitur>/{data,domain,presentation}` — diisi di Unit 6B–6E.
