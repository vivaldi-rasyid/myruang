// Render blok ```mermaid di SKPL/DPPL → PNG (img/<dok>-<n>.png) + img/manifest.json (lebar/tinggi piksel).
import { chromium } from '../../../e2e/node_modules/@playwright/test/index.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const docs = { SKPL: '../SKPL_MyRuang_final.md', DPPL: '../DPPL_MyRuang_final.md' };
mkdirSync('img', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1400, height: 800 } });
await page.setContent('<html><body style="margin:0;background:#fff"><div id="out"></div></body></html>');
await page.addScriptTag({ path: 'node_modules/mermaid/dist/mermaid.min.js' });
await page.evaluate(() => mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'loose', flowchart: { useMaxWidth: false }, sequence: { useMaxWidth: false, wrap: true, width: 130, actorMargin: 20, messageMargin: 28, boxMargin: 6, messageFontSize: 13, actorFontSize: 13, noteFontSize: 12, mirrorActors: false }, er: { useMaxWidth: false, layoutDirection: 'LR', minEntityWidth: 70, entityPadding: 10, fontSize: 12 }, class: { useMaxWidth: false } }));
const manifest = {};
for (const [key, file] of Object.entries(docs)) {
  const md = readFileSync(file, 'utf8');
  const blocks = [...md.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]);
  let n = 0;
  for (const code of blocks) {
    n++;
    const id = `${key}-${n}`;
    const err = await page.evaluate(async ({ code, n }) => {
      try {
        const { svg } = await mermaid.render('g' + n + Math.random().toString(36).slice(2, 6), code);
        document.getElementById('out').innerHTML = svg;
        return null;
      } catch (e) { return String(e); }
    }, { code, n });
    if (err) throw new Error(`Mermaid ${id} gagal: ${err}`);
    const el = page.locator('#out svg').first();
    const box = await el.boundingBox();
    await el.screenshot({ path: `img/${id}.png` });
    manifest[id] = { w: Math.round(box.width), h: Math.round(box.height) };
    console.log(id, manifest[id]);
  }
}
writeFileSync('img/manifest.json', JSON.stringify(manifest, null, 2));
await browser.close();
