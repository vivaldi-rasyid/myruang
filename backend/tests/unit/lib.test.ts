import { afterAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PasswordSchema, generateTemporaryPassword, hashPassword, verifyPassword, verifyAgainstDummy } from '../../src/lib/password.js';
import { decryptSecret, encryptSecret } from '../../src/lib/crypto.js';
import { removeUploaded, saveImage, sniffImage } from '../../src/lib/uploads.js';
import { newReservationCode } from '../../src/modules/reservations/service.js';
import { config } from '../../src/config.js';

// Unit 9.1 — unit murni (tanpa HTTP/DB) untuk lib keamanan & unggahan.

describe('PasswordSchema (kebijakan sandi)', () => {
  it.each([
    ['abc12', false], // < 8
    ['abcdefgh', false], // tanpa angka
    ['12345678', false], // tanpa huruf
    ['abcdefg1', true], // batas bawah
    ['a1'.repeat(36), true], // 72 = batas bcrypt
    ['a1'.repeat(36) + 'x', false], // 73 > batas bcrypt
  ])('%s → %s', (pw, ok) => {
    expect(PasswordSchema.safeParse(pw).success).toBe(ok);
  });
});

describe('hash & verifikasi sandi', () => {
  it('hash ≠ plaintext, acak per panggilan, dan terverifikasi', async () => {
    const [a, b] = await Promise.all([hashPassword('Rahasia123'), hashPassword('Rahasia123')]);
    expect(a).not.toContain('Rahasia123');
    expect(a).not.toBe(b);
    expect(await verifyPassword('Rahasia123', a)).toBe(true);
    expect(await verifyPassword('rahasia123', a)).toBe(false);
  });
  it('verifyAgainstDummy selalu false (penyeragam waktu login)', async () => {
    expect(await verifyAgainstDummy('apa-saja')).toBe(false);
  });
});

describe('generateTemporaryPassword', () => {
  it('12 karakter, lolos kebijakan, tanpa karakter mirip, bervariasi', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(p).toHaveLength(12);
      expect(PasswordSchema.safeParse(p).success).toBe(true);
      expect(p).not.toMatch(/[O0Il1]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[a-z]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});

describe('encryptSecret / decryptSecret (AES-256-GCM)', () => {
  it('bolak-balik, IV acak, format v1', () => {
    const e1 = encryptSecret('refresh-token-google'), e2 = encryptSecret('refresh-token-google');
    expect(e1).toMatch(/^v1:[\w-]+:[\w-]+:[\w-]+$/);
    expect(e1).not.toBe(e2);
    expect(e1).not.toContain('refresh-token-google');
    expect(decryptSecret(e1)).toBe('refresh-token-google');
  });
  it('menolak data yang diubah (tag GCM) dan format asing', () => {
    const [v, iv, tag, ct] = encryptSecret('rahasia').split(':');
    const flipped = Buffer.from(ct, 'base64url'); flipped[0] ^= 0xff;
    expect(() => decryptSecret([v, iv, tag, flipped.toString('base64url')].join(':'))).toThrow();
    expect(() => decryptSecret('v2:a:b:c')).toThrow('Format kredensial tidak dikenal');
    expect(() => decryptSecret('bukan-format')).toThrow();
  });
});

describe('sniffImage (magic bytes, bukan ekstensi/Content-Type)', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from([0])]);
  it('mengenali png/jpg/webp', () => {
    expect(sniffImage(png)).toBe('png');
    expect(sniffImage(jpg)).toBe('jpg');
    expect(sniffImage(webp)).toBe('webp');
  });
  it('menolak skrip/HTML/SVG/berkas kosong/terpotong', () => {
    expect(sniffImage(Buffer.from('<script>alert(1)</script>'))).toBeUndefined();
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeUndefined();
    expect(sniffImage(Buffer.alloc(0))).toBeUndefined();
    expect(sniffImage(Buffer.from([0xff, 0xd8]))).toBeUndefined();
    expect(sniffImage(Buffer.from('RIFF....WAVE\0'))).toBeUndefined();
  });
});

describe('saveImage / removeUploaded (aman dari path traversal)', () => {
  const made: string[] = [];
  afterAll(async () => { for (const u of made) await removeUploaded(u); });

  it('simpan → URL /uploads/<folder>/<uuid>.<ext>, isi tersimpan, lalu terhapus', async () => {
    const url = await saveImage('unit91', Buffer.from('isi'), 'png');
    made.push(url);
    expect(url).toMatch(/^\/uploads\/unit91\/[0-9a-f-]{36}\.png$/);
    const abs = path.resolve(config.uploadDir, url.slice('/uploads/'.length));
    expect((await readFile(abs)).toString()).toBe('isi');
    await removeUploaded(url);
    await expect(stat(abs)).rejects.toThrow();
  });
  it('mengabaikan null, URL luar /uploads/, dan berkas yang sudah tidak ada', async () => {
    await expect(removeUploaded(null)).resolves.toBeUndefined();
    await expect(removeUploaded(undefined)).resolves.toBeUndefined();
    await expect(removeUploaded('https://evil.example/uploads/x.png')).resolves.toBeUndefined();
    await expect(removeUploaded('/uploads/unit91/tidak-ada.png')).resolves.toBeUndefined();
  });
  it('TIDAK menghapus berkas di luar uploadDir lewat ../', async () => {
    const dir = await mkdtemp(path.join(path.resolve(config.uploadDir, '..'), 'outside-'));
    const target = path.join(dir, 'penting.txt');
    await writeFile(target, 'jangan dihapus');
    const rel = path.relative(path.resolve(config.uploadDir), target).split(path.sep).join('/');
    await removeUploaded('/uploads/' + rel);
    expect((await readFile(target)).toString()).toBe('jangan dihapus');
    await rm(dir, { recursive: true, force: true });
  });
});

describe('newReservationCode', () => {
  it('format MR-xxxxx dan mencoba lagi bila kode terpakai', async () => {
    let calls = 0;
    const db = { reservation: { findUnique: async () => (++calls < 3 ? { id: 'x' } : null) } };
    const code = await newReservationCode(db as never);
    expect(code).toMatch(/^MR-\d{5}$/);
    expect(calls).toBe(3);
  });
  it('fallback berbasis waktu setelah 8 tabrakan beruntun', async () => {
    let calls = 0;
    const db = { reservation: { findUnique: async () => { calls++; return { id: 'x' }; } } };
    const code = await newReservationCode(db as never);
    expect(calls).toBe(8);
    expect(code).toMatch(/^MR-[0-9A-Z]+$/);
  });
});
