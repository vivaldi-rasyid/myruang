import type { AdminRoom, RoomStatus } from './rooms-api'

/** Mis. "TULT 301 — Ruang Kelas 301". */
export const roomLabel = (r: Pick<AdminRoom, 'building' | 'number' | 'name'>) =>
  `${r.building.code} ${r.number}${r.name ? ` — ${r.name}` : ''}`

export const STATUS_LABEL: Record<RoomStatus, string> = {
  AVAILABLE: 'Tersedia',
  RESERVED: 'Dipesan',
  OCCUPIED: 'Terisi',
}

/** Nama berkas aman untuk unduhan, mis. `qr-TULT-301.png`. */
export const qrFileName = (r: Pick<AdminRoom, 'building' | 'number'>) =>
  `qr-${r.building.code}-${r.number}`.replace(/[^A-Za-z0-9._-]+/g, '-') + '.png'
