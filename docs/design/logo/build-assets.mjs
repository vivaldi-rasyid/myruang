// Mengekspor PNG ikon dari SVG (butuh @resvg/resvg-js: npm i --no-save @resvg/resvg-js di folder ini atau scratch).
// Pemakaian: node build-assets.mjs <path-ke-node_modules-resvg>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')
const { Resvg } = createRequire(process.argv[2] + '/')('@resvg/resvg-js')
const png = (svg, w) => new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render().asPng()

const mark = readFileSync(join(here, 'myruang-mark.svg'), 'utf8')
const iconRound = readFileSync(join(here, 'myruang-app-icon.svg'), 'utf8')
const iconSquare = iconRound.replace('rx="230"', 'rx="0"')

// Mobile: logo di dalam aplikasi
mkdirSync(join(root, 'mobile/assets/images'), { recursive: true })
writeFileSync(join(root, 'mobile/assets/images/myruang_mark.png'), png(mark, 512))

// Android launcher (legacy, kotak membulat)
for (const [d, s] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }))
  writeFileSync(join(root, `mobile/android/app/src/main/res/mipmap-${d}/ic_launcher.png`), png(iconRound, s))

// iOS (kotak penuh; iOS yang membulatkan)
const ios = join(root, 'mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset')
const sizes = { '20x20@1x': 20, '20x20@2x': 40, '20x20@3x': 60, '29x29@1x': 29, '29x29@2x': 58, '29x29@3x': 87, '40x40@1x': 40, '40x40@2x': 80, '40x40@3x': 120, '60x60@2x': 120, '60x60@3x': 180, '76x76@1x': 76, '76x76@2x': 152, '83.5x83.5@2x': 167, '1024x1024@1x': 1024 }
for (const [k, s] of Object.entries(sizes)) writeFileSync(join(ios, `Icon-App-${k}.png`), png(iconSquare, s))

// Pratinjau & web admin
writeFileSync(join(here, 'myruang-app-icon-1024.png'), png(iconRound, 1024))
writeFileSync(join(here, 'myruang-mark-512.png'), png(mark, 512))
console.log('ok')
