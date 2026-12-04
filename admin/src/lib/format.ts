const wib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** API = UTC ISO; UI = WIB. */
export const formatWib = (iso: string | null | undefined) => (iso ? `${wib.format(new Date(iso))} WIB` : '—')
