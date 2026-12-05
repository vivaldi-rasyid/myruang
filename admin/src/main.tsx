import '@/index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app'
import { syncClock } from '@/lib/app-clock'

// Ikuti jam server (mode demo mengunci tanggal) sebelum layar pertama digambar.
await syncClock()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
