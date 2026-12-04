import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import { toApiError } from '@/lib/api-error'
import { roomLabel } from './room-utils'
import { useDeleteRoom, type AdminRoom } from './rooms-api'

/** Konfirmasi hapus (Figma "Rooms / Hapus"): soft delete + audit log. */
export function DeleteRoomDialog({ room, onClose }: { room: AdminRoom; onClose: () => void }) {
  const del = useDeleteRoom()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)

  return (
    <Modal
      title="Hapus ruangan?"
      width={480}
      onClose={onClose}
      dismissible={!del.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={del.isPending} data-autofocus>
            Batal
          </Button>
          <Button
            variant="danger"
            loading={del.isPending}
            onClick={() =>
              del.mutate(room.id, {
                onSuccess: (r) => {
                  toast.success(
                    r.cancelledReservations > 0
                      ? `Ruangan dihapus. ${r.cancelledReservations} pemesanan mendatang dibatalkan.`
                      : 'Ruangan dihapus.',
                  )
                  onClose()
                },
                onError: (e) => setError(toApiError(e).message),
              })
            }
          >
            <Trash2 aria-hidden className="size-4" />
            Hapus ruangan
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {error && <Alert>{error}</Alert>}
        <p>
          Anda akan menghapus <strong>{roomLabel(room)}</strong>.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-text-secondary">
          <li>Ruangan disembunyikan dari mahasiswa (soft delete); riwayat penggunaan tetap tersimpan.</li>
          <li>Pemesanan mendatang yang sudah dikonfirmasi akan dibatalkan.</li>
          <li>Nomor ruangan ini tidak dapat dipakai ulang di gedung yang sama.</li>
          <li>Aksi dicatat di audit log.</li>
        </ul>
      </div>
    </Modal>
  )
}
