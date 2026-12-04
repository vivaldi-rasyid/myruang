// Konversi SKPL/DPPL markdown → .docx (A4, sampul, header/footer bernomor, tabel berborder, diagram Mermaid sebagai gambar).
// Jalankan: npm run build   (render-diagrams.mjs dulu, lalu berkas ini). Keluaran: ../SKPL_MyRuang_final.docx, ../DPPL_MyRuang_final.docx
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, LevelFormat, Packer, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx';
import { readFileSync, writeFileSync } from 'node:fs';

const FONT = 'Arial';
const CONTENT_W = 9638; // A4 11906 − 2×1134 (margin 2 cm)
const manifest = JSON.parse(readFileSync('img/manifest.json', 'utf8'));
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' };
const CELL_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };

const DOCS = [
  { key: 'SKPL', md: '../SKPL_MyRuang_final.md', out: '../SKPL_MyRuang_final.docx', id: 'SKPL-MYRUANG', title: 'SPESIFIKASI KEBUTUHAN PERANGKAT LUNAK' },
  { key: 'DPPL', md: '../DPPL_MyRuang_final.md', out: '../DPPL_MyRuang_final.docx', id: 'DPPL-MYRUANG', title: 'DOKUMEN DESKRIPSI PERANCANGAN PERANGKAT LUNAK' },
];

// ── Inline: **tebal**, *miring*, `kode`, [teks](url) ──
function inline(text, base = {}) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m;
  const push = (t, o = {}) => { if (t) runs.push(new TextRun({ text: t, font: FONT, ...base, ...o })); };
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) push(tok.slice(2, -2), { bold: true });
    else if (tok.startsWith('`')) push(tok.slice(1, -1), { font: 'Consolas', size: (base.size ?? 22) - 2, shading: { type: ShadingType.CLEAR, fill: 'EEF0F3', color: 'auto' } });
    else if (tok.startsWith('[')) push(tok.slice(1, tok.indexOf(']')));
    else push(tok.slice(1, -1), { italics: true });
    last = m.index + tok.length;
  }
  push(text.slice(last));
  return runs;
}
const plain = (t) => t.replace(/\*\*|`|\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

// ── Tabel ──
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}
function buildTable(lines) {
  const rows = lines.filter((l, i) => !(i === 1 && /^\s*\|?\s*:?-{2,}/.test(l))).map(splitRow);
  const header = rows[0];
  const headerEmpty = header.every((c) => c === '');
  const body = rows.slice(1);
  const cols = Math.max(...body.map((r) => r.length));
  // lebar kolom ∝ panjang isi (dibatasi), minimal 8%
  const weights = Array.from({ length: cols }, (_, c) => {
    const lens = body.map((r) => plain(r[c] ?? '').length);
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    return Math.max(8, Math.min(60, Math.sqrt(avg) * 6 + Math.min(Math.max(...lens), 80) * 0.15));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let widths = weights.map((w) => Math.round((w / sum) * CONTENT_W));
  widths[widths.length - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0);
  const size = cols >= 5 ? 17 : 19;
  const mkCell = (txt, c, { head, label }) => new TableCell({
    width: { size: widths[c], type: WidthType.DXA }, borders: CELL_BORDERS,
    shading: head ? { type: ShadingType.CLEAR, fill: 'B6252A', color: 'auto' } : label ? { type: ShadingType.CLEAR, fill: 'F3F4F6', color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: inline(txt ?? '', head ? { bold: true, color: 'FFFFFF', size } : label ? { bold: true, size } : { size }) })],
  });
  const trs = [];
  if (!headerEmpty) trs.push(new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, c) => mkCell(h, c, { head: true })) }));
  for (const r of body) trs.push(new TableRow({ cantSplit: r.join('').length < 900, children: Array.from({ length: cols }, (_, c) => mkCell(r[c], c, { label: headerEmpty && c === 0 })) }));
  return [new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths, rows: trs }), new Paragraph({ spacing: { before: 0, after: 120 }, children: [] })];
}

// ── Gambar ──
function buildImage(id, caption) {
  const { w, h } = manifest[id];
  const scale = Math.min(640 / w, 800 / h, 1.2);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 }, children: [new ImageRun({ type: 'png', data: readFileSync(`img/${id}.png`), transformation: { width: Math.round(w * scale), height: Math.round(h * scale) }, altText: { title: caption, description: caption, name: id } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 200 }, children: [new TextRun({ text: caption, italics: true, size: 18, font: FONT, color: '4B5563' })] }),
  ];
}

// ── Sampul ──
function cover(d) {
  const c = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: o.before ?? 0, after: o.after ?? 120 }, children: [new TextRun({ text: t, font: FONT, size: o.size ?? 24, bold: o.bold, italics: o.italics, color: o.color })] });
  const authors = [['Salman Baihaqi', '103012400008'], ['Muhammad Vivaldi Rasyid', '103012400249'], ['Dzikra Langit Nandiasa', '103012430053']];
  const aw = [5400, 2600];
  const arow = (a, n) => new TableRow({ children: [a, n].map((t, i) => new TableCell({ width: { size: aw[i], type: WidthType.DXA }, borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } }, children: [new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: t, font: FONT, size: 24 })] })] })) });
  return [
    c(d.title, { before: 1800, size: 34, bold: true, color: 'B6252A', after: 240 }),
    c('MyRuang: Aplikasi Pantau dan Booking Ruangan Kosong', { size: 30, bold: true, after: 60 }),
    c('(sebelumnya "Tempat-In")', { italics: true, color: '4B5563', after: 600 }),
    c('untuk:', { after: 60 }),
    c('Mahasiswa dan Admin Fasilitas Telkom University', { bold: true, after: 700 }),
    c('Dipersiapkan oleh:', { after: 120 }),
    new Table({ alignment: AlignmentType.CENTER, width: { size: 8000, type: WidthType.DXA }, columnWidths: aw, rows: authors.map(([a, n]) => arow(a, n)) }),
    c('Program Studi S1 Informatika', { before: 900, bold: true, after: 0 }),
    c('Fakultas Informatika', { after: 0 }),
    c('Universitas Telkom', { after: 300 }),
    c('Revisi B (final) — 4 Desember 2026', { bold: true, color: 'B6252A' }),
    new Paragraph({ children: [new TextRun({ text: '', break: 0 })], pageBreakBefore: true }),
  ];
}

// ── Konversi isi ──
function convert(d) {
  const lines = readFileSync(d.md, 'utf8').replace(/\r\n/g, '\n').split('\n');
  // lewati blok sampul (sampai '---' pertama)
  let i = lines.findIndex((l) => l.trim() === '---') + 1;
  const toc = []; // [level, text]
  for (const l of lines.slice(i)) { const m = /^(##|###) (.+)$/.exec(l); if (m && !/^Daftar Isi$/.test(plain(m[2]).replace(/^\d+\.\s*/, ''))) toc.push([m[1].length - 1, plain(m[2])]); }
  const out = [];
  let num = 0, figNo = 0, curHeading = '', listInstance = 0, h1Count = 0;
  const flushPara = (buf) => { if (!buf.length) return; const t = buf.join(' '); const allBold = /^\*\*[^*]+\*\*$/.test(t.trim()); out.push(new Paragraph({ keepNext: allBold, spacing: { before: allBold ? 160 : 0, after: 120, line: 276 }, children: inline(t, { size: 22 }) })); buf.length = 0; };
  const para = [];
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { flushPara(para); i++; continue; }
    if (line.trim() === '---') { flushPara(para); i++; continue; }
    const h = /^(#{2,4}) (.+)$/.exec(line);
    if (h) {
      flushPara(para);
      const lvl = h[1].length - 1; const text = plain(h[2]); curHeading = text;
      if (lvl === 1 && /Daftar Isi$/.test(text)) {
        out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: h1Count++ > 0, children: [new TextRun({ text, font: FONT })] }));
        for (const [l, t] of toc) out.push(new Paragraph({ spacing: { before: 0, after: 40 }, indent: { left: (l - 1) * 360 }, children: [new TextRun({ text: t, font: FONT, size: l === 1 ? 22 : 20, bold: l === 1 })] }));
        // lewati isi ringkas "Daftar Isi" di md
        i++; while (i < lines.length && !/^#{2,4} /.test(lines[i]) && lines[i].trim() !== '---') i++;
        continue;
      }
      const heading = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][lvl - 1];
      out.push(new Paragraph({ heading, pageBreakBefore: lvl === 1 && h1Count++ > 0, children: [new TextRun({ text, font: FONT })] }));
      i++; continue;
    }
    if (line.startsWith('```')) {
      flushPara(para);
      const lang = line.slice(3).trim(); const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      if (lang === 'mermaid') { figNo++; out.push(...buildImage(`${d.key}-${manifest[`${d.key}-${figNo}`] ? figNo : figNo}`, `Gambar ${figNo}. ${curHeading}`)); }
      else for (const b of buf) out.push(new Paragraph({ spacing: { before: 0, after: 0 }, shading: { type: ShadingType.CLEAR, fill: 'F3F4F6', color: 'auto' }, children: [new TextRun({ text: b || ' ', font: 'Consolas', size: 18 })] }));
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flushPara(para);
      const buf = []; while (i < lines.length && /^\s*\|/.test(lines[i])) buf.push(lines[i++]);
      out.push(...buildTable(buf)); continue;
    }
    const bl = /^(\s*)- (.+)$/.exec(line);
    const nl = /^(\s*)(\d+)\. (.+)$/.exec(line);
    if (bl || nl) {
      flushPara(para);
      const numbered = !!nl; if (numbered) listInstance++;
      while (i < lines.length) {
        const b = /^(\s*)- (.+)$/.exec(lines[i]); const n = /^(\s*)(\d+)\. (.+)$/.exec(lines[i]);
        if (numbered ? !n : !b) break;
        const m = numbered ? n : b; const txt = numbered ? m[3] : m[2];
        out.push(new Paragraph({ numbering: { reference: numbered ? 'num' : 'bul', level: 0, instance: listInstance }, spacing: { before: 0, after: 60, line: 276 }, children: inline(txt, { size: 22 }) }));
        i++;
      }
      continue;
    }
    if (line.startsWith('> ')) {
      flushPara(para);
      const buf = []; while (i < lines.length && lines[i].startsWith('> ')) buf.push(lines[i++].slice(2));
      out.push(new Paragraph({ spacing: { before: 60, after: 160 }, indent: { left: 240 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'B6252A', space: 8 } }, children: inline(buf.join(' '), { size: 21, italics: true, color: '374151' }) }));
      continue;
    }
    para.push(line.trim()); i++;
    // baris yang berakhir dengan dua spasi/akhir paragraf ditangani oleh baris kosong
  }
  flushPara(para);
  return out;
}

for (const d of DOCS) {
  const body = convert(d);
  const hStyle = (size, before) => ({ run: { font: FONT, size, bold: true, color: 'B6252A' }, paragraph: { spacing: { before, after: 120 }, keepNext: true } });
  const doc = new Document({
    creator: 'Tim MyRuang', title: `${d.title} — MyRuang (Revisi B)`, description: 'Versi final 4 Desember 2026',
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: hStyle(30, 240).run, paragraph: { ...hStyle(30, 240).paragraph, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { ...hStyle(26, 200).run, color: '1F2937' }, paragraph: { ...hStyle(26, 200).paragraph, outlineLevel: 1 } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { ...hStyle(23, 160).run, color: '374151' }, paragraph: { ...hStyle(23, 160).paragraph, outlineLevel: 2 } },
      ],
    },
    numbering: { config: [
      { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      { reference: 'num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
    ] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1200, left: 1134, right: 1134, header: 600, footer: 500 } }, titlePage: true },
      headers: {
        default: new Header({ children: [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'B6252A', space: 4 } }, children: [new TextRun({ text: `Prodi S1 Informatika - Universitas Telkom   |   ${d.id}   |   Revisi B`, font: FONT, size: 16, color: '4B5563' })] })] }),
        first: new Header({ children: [new Paragraph({ children: [] })] }),
      },
      footers: {
        default: new Footer({ children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [new TextRun({ children: ['Halaman ', PageNumber.CURRENT, ' dari ', PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: '4B5563' })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Dokumen ini milik Prodi S1 Informatika - Universitas Telkom dan bersifat rahasia. Dilarang mereproduksi tanpa sepengetahuan Program Studi.', font: FONT, size: 13, color: '6B7280' })] }),
        ] }),
        first: new Footer({ children: [new Paragraph({ children: [] })] }),
      },
      children: [...cover(d), ...body],
    }],
  });
  writeFileSync(d.out, await Packer.toBuffer(doc));
  console.log('ditulis', d.out);
}
