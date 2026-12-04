// Membangun logo MyRuang (SVG mandiri; font Plus Jakarta Sans disematkan). Jalankan: node build-logo.mjs
// Desain: rumah (garis navy) + pintu merah terbuka + pin lokasi + wordmark "My" navy / "Ruang" merah.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const font = readFileSync(join(here, '../../../admin/node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2')).toString('base64')

const C = { navy: '#2B3145', red: '#B6252A', redDark: '#8E1A1F', white: '#FFFFFF' }
const D = { navy: '#FFFFFF', red: '#FF6B70', redDark: '#D9494F', white: '#0F172A' } // untuk latar gelap

const fontCss = `<style>@font-face{font-family:'PJS';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:200 800}</style>`
let uid = 0

/** Simbol (koordinat asli 740..1260 × 180..680). `hole` = warna lubang pin / bagian dalam. */
const mark = (c) => {
  const id = `h${++uid}`
  return `
  <path d="M760 601H826M826 612V270L1000 208L1175 270V612M1018 601H1240" fill="none" stroke="${c.navy}" stroke-width="22" stroke-linejoin="miter" stroke-miterlimit="10"/>
  <path d="M852 290L1000 240V662L852 614Z" fill="${c.red}"/>
  <rect x="967" y="432" width="14" height="40" rx="7" fill="${c.white}"/>
  <clipPath id="${id}"><rect x="1082" y="330" width="80" height="230"/></clipPath>
  <path d="M1082 543C1082 543 1018 455 1018 412a64 64 0 0 1 128 0C1146 455 1082 543 1082 543Z" fill="${c.red}"/>
  <path d="M1082 543C1082 543 1018 455 1018 412a64 64 0 0 1 128 0C1146 455 1082 543 1082 543Z" fill="${c.redDark}" clip-path="url(#${id})"/>
  <circle cx="1082" cy="412" r="29" fill="${c.white}"/>`
}

const text = (c, x, y, size, anchor) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="PJS, 'Plus Jakarta Sans', system-ui, sans-serif" font-size="${size}" letter-spacing="${-size * 0.015}"><tspan font-weight="800" fill="${c.navy}">My</tspan><tspan font-weight="800" fill="${c.red}">Ruang</tspan></text>`

const wrap = (vb, body, bg = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="MyRuang">${fontCss}${bg}${body}</svg>\n`

const files = {
  // Hanya simbol
  'myruang-mark.svg': wrap('730 170 530 520', mark(C)),
  // Bertumpuk (simbol di atas, wordmark di bawah)
  'myruang-logo.svg': wrap('500 170 1000 790', mark(C) + text(C, 1000, 880, 200, 'middle')),
  'myruang-logo-dark.svg': wrap('500 170 1000 790', mark(D) + text(D, 1000, 880, 200, 'middle'), '<rect x="500" y="170" width="1000" height="790" fill="#0F172A"/>'),
  // Horizontal (simbol kiri, wordmark kanan)
  'myruang-logo-horizontal.svg': wrap('720 170 1560 540', mark(C) + text(C, 1290, 520, 250, 'start')),
  // Ikon aplikasi: kotak putih membulat + simbol (Android adaptive/iOS tidak memangkas simbol)
  'myruang-app-icon.svg': wrap(
    '0 0 1024 1024',
    `<rect width="1024" height="1024" rx="230" fill="#fff"/><g transform="translate(167.5 180.5) scale(1.3)"><g transform="translate(-730 -170)">${mark(C)}</g></g>`,
  ),
}
for (const [name, svg] of Object.entries(files)) writeFileSync(join(here, name), svg)

const uri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`
const img = (n, w, extra = '') => `<img src="${uri(files[n])}" style="width:${w};${extra}" alt="${n}">`
writeFileSync(
  join(here, 'preview.html'),
  `<!doctype html><meta charset="utf-8"><title>Logo MyRuang</title>
<body style="margin:0;font-family:system-ui;background:#f1f5f9;padding:32px;display:grid;gap:24px;max-width:1000px">
<section style="background:#fff;border-radius:16px;padding:24px;text-align:center">${img('myruang-logo.svg', '420px')}</section>
<section style="background:#fff;border-radius:16px;padding:24px">${img('myruang-logo-horizontal.svg', '100%', 'max-width:720px')}</section>
<section style="background:#0F172A;border-radius:16px;padding:24px;text-align:center">${img('myruang-logo-dark.svg', '420px')}</section>
<section style="background:#fff;border-radius:16px;padding:24px;display:flex;gap:24px;align-items:end;flex-wrap:wrap">
  ${img('myruang-app-icon.svg', '180px', 'border:1px solid #e2e8f0;border-radius:40px')}${img('myruang-app-icon.svg', '64px', 'border:1px solid #e2e8f0;border-radius:14px')}${img('myruang-app-icon.svg', '32px')}
  ${img('myruang-mark.svg', '120px')}${img('myruang-mark.svg', '48px')}${img('myruang-mark.svg', '24px')}
</section></body>`,
)
console.log('logo ditulis di', here)
