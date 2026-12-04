# Changelog — Rename & Perubahan Teknologi (Rev B)

Riwayat: aplikasi sebelumnya bernama **Tempat-In**; sejak Rev B bernama **MyRuang**. Berkas ini satu-satunya (selain PROJECT_PROGRESS.md dan docs/01) yang boleh menyebut nama lama.

## Penggantian nama (diterapkan pada dokumen final di Fase 10.1)
| Dokumen | Lokasi | Dari → Ke |
|---|---|---|
| SKPL | Sampul, header/footer | TEMPAT-IN / SKPL-TEMPAT-IN → MyRuang / SKPL-MYRUANG |
| SKPL | 1.1, 1.2, 1.3 (#1), 2.1, 2.2, 2.4, 2.5, 3.2.1.6 (langkah 3, "Tempatin") | Tempat-In → MyRuang |
| DPPL | Sampul, header/footer (DPPL-TEMPATIN) | → DPPL-MYRUANG |
| DPPL | 1.1, 1.2, 1.4 [1], 2.1, 2.2 | Tempat-In → MyRuang |
| Kode | applicationId `id.myruang.myruang`, Dart package `myruang`, DB `myruang`, package.json `myruang-*`, docker project `myruang` | sudah MyRuang sejak scaffold |

## Penggantian teknologi
| Aspek | Lama | Baru |
|---|---|---|
| Mobile | web & mobile hybrid | Flutter (Dart) |
| Backend | Node.js atau Laravel | Node.js + TypeScript + Fastify + Prisma |
| Database | MySQL | PostgreSQL 16 |
| Admin | web (tidak spesifik) | React + Vite + TS |
| Auth | SSO Tel-U | AuthProvider (lokal email kampus + JWT; adapter OIDC SSO) |

Fitur, FR, NFR, dan alur bisnis tidak berubah.
