import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/alert'
import { Select, Textarea } from '@/components/ui/controls'
import { Field } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Spinner } from '@/components/ui/spinner'
import { useToast } from '@/components/ui/toast'
import { toApiError } from '@/lib/api-error'
import { assetUrl } from '@/lib/env'
import { cn } from '@/lib/cn'
import {
  useBuildings,
  useFacilities,
  useRemoveImage,
  useRoomDetail,
  useSaveRoom,
  useUploadImage,
  type AdminRoomDetail,
  type RoomInput,
} from './rooms-api'

export interface RoomFormState {
  buildingId: string
  number: string
  name: string
  floor: string
  capacity: string
  description: string
  isActive: boolean
  /** facilityId → jumlah (string agar bisa diketik). */
  facilities: Record<string, string>
}

export type RoomFormErrors = Partial<Record<'buildingId' | 'number' | 'name' | 'floor' | 'capacity' | 'description' | 'facilities', string>>

export const emptyRoomForm = (): RoomFormState => ({
  buildingId: '',
  number: '',
  name: '',
  floor: '1',
  capacity: '',
  description: '',
  isActive: true,
  facilities: {},
})

export const formFromDetail = (d: AdminRoomDetail): RoomFormState => ({
  buildingId: d.building.id,
  number: d.number,
  name: d.name ?? '',
  floor: String(d.floor),
  capacity: String(d.capacity),
  description: d.description ?? '',
  isActive: d.isActive,
  facilities: Object.fromEntries(d.facilities.map((f) => [f.id, String(f.quantity)])),
})

const isInt = (s: string) => /^-?\d+$/.test(s.trim())

/** Mencerminkan batas skema backend (`POST /admin/rooms`). */
export function validateRoom(f: RoomFormState): { errors: RoomFormErrors; input: RoomInput | null } {
  const e: RoomFormErrors = {}
  if (!f.buildingId) e.buildingId = 'Pilih gedung.'
  const number = f.number.trim()
  if (!number) e.number = 'Nomor ruangan wajib diisi.'
  else if (number.length > 20) e.number = 'Maksimal 20 karakter.'
  if (f.name.trim().length > 100) e.name = 'Maksimal 100 karakter.'
  const floor = Number(f.floor)
  if (!isInt(f.floor) || floor < -2 || floor > 50) e.floor = 'Lantai harus bilangan bulat antara -2 dan 50.'
  const capacity = Number(f.capacity)
  if (!f.capacity.trim()) e.capacity = 'Kapasitas wajib diisi.'
  else if (!isInt(f.capacity) || capacity < 1 || capacity > 5000) e.capacity = 'Kapasitas harus bilangan bulat 1–5000.'
  if (f.description.length > 1000) e.description = 'Maksimal 1000 karakter.'
  const facilities: RoomInput['facilities'] = []
  for (const [facilityId, q] of Object.entries(f.facilities)) {
    const quantity = Number(q)
    if (!isInt(q) || quantity < 1 || quantity > 500) {
      e.facilities = 'Jumlah fasilitas harus bilangan bulat 1–500.'
      break
    }
    facilities.push({ facilityId, quantity })
  }
  if (Object.keys(e).length > 0) return { errors: e, input: null }
  return {
    errors: e,
    input: {
      buildingId: f.buildingId,
      number,
      name: f.name.trim() || null,
      floor,
      capacity,
      description: f.description.trim() || null,
      isActive: f.isActive,
      facilities,
    },
  }
}

const FIELDS = ['buildingId', 'number', 'name', 'floor', 'capacity', 'description'] as const
const MAX_IMAGE = 5 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function PhotoSection({ detail }: { detail: AdminRoomDetail }) {
  const toast = useToast()
  const upload = useUploadImage(detail.id)
  const remove = useRemoveImage(detail.id)
  const input = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const onPick = (file: File | undefined) => {
    setMsg(null)
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) return setMsg('Format foto harus JPG, PNG, atau WebP.')
    if (file.size > MAX_IMAGE) return setMsg('Ukuran foto maksimal 5 MB.')
    upload.mutate(file, {
      onSuccess: () => toast.success('Foto ditambahkan.'),
      onError: (e) => setMsg(toApiError(e).message),
    })
    if (input.current) input.current.value = ''
  }

  return (
    <section aria-labelledby="foto-heading" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 id="foto-heading" className="text-sm font-medium">
          Foto ruangan ({detail.images.length}/10)
        </h3>
        <Button
          variant="secondary"
          className="h-9 px-3 text-sm"
          loading={upload.isPending}
          disabled={detail.images.length >= 10}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden className="size-4" />
          Tambah foto
        </Button>
        <input
          ref={input}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="sr-only"
          aria-label="Pilih file foto"
          tabIndex={-1}
          onChange={(e) => onPick(e.target.files?.[0])}
        />
      </div>
      {msg && <Alert>{msg}</Alert>}
      {detail.images.length === 0 ? (
        <p className="text-sm text-text-secondary">Belum ada foto. JPG, PNG, atau WebP, maks. 5 MB.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {detail.images.map((img, i) => (
            <li key={img.id} className="relative">
              <img src={assetUrl(img.url)} alt={`Foto ruangan ${i + 1}`} className="aspect-video w-full rounded-sm border border-border object-cover" />
              <button
                type="button"
                aria-label={`Hapus foto ${i + 1}`}
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(img.id, {
                    onSuccess: () => toast.success('Foto dihapus.'),
                    onError: (e) => setMsg(toApiError(e).message),
                  })
                }
                className="absolute right-1 top-1 grid size-8 place-items-center rounded-full bg-bg text-red-800 shadow-sm hover:bg-occupied-bg"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function RoomForm({ detail, onClose }: { detail: AdminRoomDetail | null; onClose: () => void }) {
  const toast = useToast()
  const buildings = useBuildings()
  const facilities = useFacilities()
  const save = useSaveRoom()
  const [f, setF] = useState<RoomFormState>(() => (detail ? formFromDetail(detail) : emptyRoomForm()))
  const [errors, setErrors] = useState<RoomFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const edit = detail !== null

  const set = <K extends keyof RoomFormState>(k: K, v: RoomFormState[K]) => setF((s) => ({ ...s, [k]: v }))

  const toggleFacility = (id: string) =>
    setF((s) => {
      const next = { ...s.facilities }
      if (id in next) delete next[id]
      else next[id] = '1'
      return { ...s, facilities: next }
    })

  const onSubmit = (ev: FormEvent) => {
    ev.preventDefault()
    setFormError(null)
    const { errors: errs, input } = validateRoom(f)
    setErrors(errs)
    if (!input) return
    save.mutate(
      { id: detail?.id ?? null, input },
      {
        onSuccess: () => {
          toast.success(edit ? 'Perubahan ruangan disimpan.' : 'Ruangan ditambahkan.')
          onClose()
        },
        onError: (raw) => {
          const e = toApiError(raw)
          const mapped: RoomFormErrors = {}
          for (const k of FIELDS) {
            const m = e.fieldMessage(k)
            if (m) mapped[k] = m
          }
          if (e.code === 'ROOM_NUMBER_TAKEN') mapped.number = 'Nomor ruangan sudah dipakai di gedung ini.'
          setErrors(mapped)
          if (Object.keys(mapped).length === 0) setFormError(e.message)
        },
      },
    )
  }

  const err = (k: keyof RoomFormErrors) => errors[k]

  return (
    <Modal
      title={edit ? 'Edit ruangan' : 'Tambah ruangan'}
      onClose={onClose}
      dismissible={!save.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Batal
          </Button>
          <Button type="submit" form="room-form" loading={save.isPending}>
            {edit ? 'Simpan perubahan' : 'Simpan ruangan'}
          </Button>
        </>
      }
    >
      <form id="room-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Gedung"
            value={f.buildingId}
            error={err('buildingId')}
            onChange={(e) => set('buildingId', e.target.value)}
            disabled={buildings.isPending}
            data-autofocus
          >
            <option value="">{buildings.isPending ? 'Memuat…' : 'Pilih gedung'}</option>
            {buildings.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>
          <Field label="Nomor ruangan" value={f.number} error={err('number')} onChange={(e) => set('number', e.target.value)} maxLength={21} />
        </div>
        {buildings.isError && <Alert>Daftar gedung gagal dimuat. Tutup dan coba lagi.</Alert>}
        <Field label="Nama ruangan (opsional)" value={f.name} error={err('name')} onChange={(e) => set('name', e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lantai" inputMode="numeric" value={f.floor} error={err('floor')} onChange={(e) => set('floor', e.target.value)} />
          <Field label="Kapasitas (orang)" inputMode="numeric" value={f.capacity} error={err('capacity')} onChange={(e) => set('capacity', e.target.value)} />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Fasilitas</legend>
          {facilities.isPending && <Spinner className="size-4" />}
          {facilities.isError && <Alert>Daftar fasilitas gagal dimuat.</Alert>}
          <div className="flex flex-wrap gap-2">
            {facilities.data?.map((fa) => {
              const on = fa.id in f.facilities
              return (
                <label
                  key={fa.id}
                  className={cn(
                    'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand',
                    on ? 'border-brand bg-brand-subtle text-brand' : 'border-border bg-bg text-text-secondary hover:bg-bg-subtle',
                  )}
                >
                  <input type="checkbox" className="size-4 accent-brand" checked={on} onChange={() => toggleFacility(fa.id)} />
                  {fa.name}
                </label>
              )
            })}
          </div>
          {Object.keys(f.facilities).length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {facilities.data
                ?.filter((fa) => fa.id in f.facilities)
                .map((fa) => (
                  <li key={fa.id}>
                    <Field
                      label={`Jumlah ${fa.name}`}
                      inputMode="numeric"
                      value={f.facilities[fa.id]}
                      onChange={(e) => setF((s) => ({ ...s, facilities: { ...s.facilities, [fa.id]: e.target.value } }))}
                    />
                  </li>
                ))}
            </ul>
          )}
          {err('facilities') && <p className="text-xs text-occupied">{err('facilities')}</p>}
        </fieldset>

        <Textarea label="Deskripsi (opsional)" value={f.description} error={err('description')} onChange={(e) => set('description', e.target.value)} />

        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 size-4 accent-brand" checked={f.isActive} onChange={(e) => set('isActive', e.target.checked)} />
          <span className="text-sm">
            <span className="font-medium">Ruangan aktif</span>
            <span className="block text-text-secondary">Ruangan nonaktif tidak terlihat dan tidak dapat dipesan mahasiswa.</span>
          </span>
        </label>

        {detail ? (
          <PhotoSection detail={detail} />
        ) : (
          <p className="text-sm text-text-secondary">Foto dapat ditambahkan setelah ruangan disimpan (buka Edit).</p>
        )}
      </form>
    </Modal>
  )
}

/** Dialog tambah (`roomId` null) atau edit; edit memuat detail (foto, deskripsi, jumlah fasilitas) lebih dulu. */
export function RoomFormDialog({ roomId, onClose }: { roomId: string | null; onClose: () => void }) {
  const detail = useRoomDetail(roomId)
  if (roomId === null) return <RoomForm detail={null} onClose={onClose} />
  if (detail.data) return <RoomForm detail={detail.data} onClose={onClose} />
  return (
    <Modal title="Edit ruangan" onClose={onClose}>
      {detail.isError ? (
        <div className="space-y-3">
          <Alert>{toApiError(detail.error).message}</Alert>
          <Button variant="secondary" onClick={() => detail.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : (
        <div role="status" className="flex items-center gap-2 text-text-secondary">
          <Spinner className="size-4" /> Memuat data ruangan…
        </div>
      )}
    </Modal>
  )
}
