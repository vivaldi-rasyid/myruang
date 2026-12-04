import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';

/** Kebijakan kata sandi: 8–72 karakter (batas bcrypt), minimal satu huruf dan satu angka. */
export const PasswordSchema = z
  .string()
  .min(8, 'Minimal 8 karakter')
  .max(72, 'Maksimal 72 karakter')
  .regex(/[A-Za-z]/, 'Harus mengandung huruf')
  .regex(/\d/, 'Harus mengandung angka');

export const hashPassword = (plain: string) => bcrypt.hash(plain, config.BCRYPT_ROUNDS);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Hash pengganti agar waktu respons login tidak membocorkan apakah email terdaftar.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-not-used', config.BCRYPT_ROUNDS);
export const verifyAgainstDummy = (plain: string) => bcrypt.compare(plain, DUMMY_HASH);

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
/** Kata sandi sementara 12 karakter (tanpa karakter mirip), dijamin memuat huruf & angka. */
export function generateTemporaryPassword(): string {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick('ABCDEFGHJKLMNPQRSTUVWXYZ'), pick('abcdefghijkmnopqrstuvwxyz'), pick('23456789')];
  while (chars.length < 12) chars.push(pick(ALPHABET));
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
