import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="space-y-3 text-center">
        <h1 className="font-heading text-3xl font-bold">Halaman tidak ditemukan</h1>
        <p className="text-text-secondary">Alamat yang Anda buka tidak ada.</p>
        <Link to="/" className="font-semibold text-brand hover:underline">
          Kembali ke dashboard
        </Link>
      </div>
    </main>
  )
}
