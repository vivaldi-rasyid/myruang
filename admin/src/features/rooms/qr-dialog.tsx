import { Download, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Spinner } from '@/components/ui/spinner'
import { qrFileName, roomLabel } from './room-utils'
import type { AdminRoom } from './rooms-api'

/** Isi QR = `qrCode` ruangan apa adanya (`MRQ-…`); aplikasi mobile mengirimnya ke `POST /checkins`. */
export const qrDataUrl = (code: string) =>
  QRCode.toDataURL(code, { width: 512, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })

/** Generator QR per ruangan: tampil, unduh PNG, cetak. */
export function QrDialog({ room, onClose }: { room: AdminRoom; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    qrDataUrl(room.qrCode).then(
      (u) => live && setUrl(u),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [room.qrCode])

  return (
    <Modal
      title="Kode QR ruangan"
      width={480}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button variant="secondary" disabled={!url} onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            Cetak
          </Button>
          {url ? (
            <a href={url} download={qrFileName(room)} className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-brand px-6 text-base font-semibold text-white hover:bg-brand-hover">
              <Download aria-hidden className="size-4" />
              Unduh PNG
            </a>
          ) : (
            <Button disabled>
              <Download aria-hidden className="size-4" />
              Unduh PNG
            </Button>
          )}
        </>
      }
    >
      <div className="print-area flex flex-col items-center gap-3 text-center">
        {failed ? (
          <Alert>Kode QR gagal dibuat. Tutup dan coba lagi.</Alert>
        ) : url ? (
          <img src={url} alt={`Kode QR untuk ${roomLabel(room)}`} className="size-64 max-w-full" />
        ) : (
          <div role="status" className="grid size-64 place-items-center">
            <Spinner className="size-6" />
          </div>
        )}
        <p className="font-heading text-lg font-bold">{roomLabel(room)}</p>
        <p className="text-sm text-text-secondary">{room.building.name} · Lantai {room.floor}</p>
        <p className="font-mono text-sm tracking-wide">{room.qrCode}</p>
        <p className="print:hidden text-xs text-text-secondary">
          Tempel di pintu ruangan. Mahasiswa memindai QR ini lewat aplikasi MyRuang untuk check-in.
        </p>
      </div>
    </Modal>
  )
}
