import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const MAGIC: { ext: 'jpg' | 'png' | 'webp'; test: (b: Buffer) => boolean }[] = [
  { ext: 'jpg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', test: (b) => b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];

/** Jenis gambar dari isi file (magic bytes); Content-Type/ekstensi klien diabaikan. */
export const sniffImage = (buf: Buffer) => MAGIC.find((m) => m.test(buf))?.ext;

/** Simpan ke UPLOAD_DIR/<folder>/<uuid>.<ext>; nama dibuat server. Mengembalikan URL relatif (/uploads/...). */
export async function saveImage(folder: string, buf: Buffer, ext: string): Promise<string> {
  const file = `${randomUUID()}.${ext}`;
  const dir = path.join(config.uploadDir, folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), buf);
  return `/uploads/${folder}/${file}`;
}

/** Hapus file dengan aman: hanya di dalam uploadDir, ENOENT diabaikan. */
export async function removeUploaded(url: string | null | undefined) {
  if (!url?.startsWith('/uploads/')) return;
  const root = path.resolve(config.uploadDir);
  const abs = path.resolve(root, url.slice('/uploads/'.length));
  if (!abs.startsWith(root + path.sep)) return;
  try { await unlink(abs); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
}
