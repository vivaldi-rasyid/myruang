import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ALLOWED_EMAIL_DOMAINS: z.string().default('student.telkomuniversity.ac.id,telkomuniversity.ac.id'),
  AUTH_PROVIDER: z.enum(['local', 'oidc']).default('local'),
  ACCESS_TTL_MIN: z.coerce.number().int().min(1).default(15),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).default(14),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  /** Swagger UI di /docs; default mati di production */
  /** folder upload foto ruangan (relatif ke cwd atau absolut) */
  UPLOAD_DIR: z.string().default('uploads'),
  /** folder hasil `flutter build web` yang disajikan di `/` (kosong/tak ada = tidak disajikan) */
  WEB_DIR: z.string().default("../mobile/build/web"),
  UPLOAD_MAX_MB: z.coerce.number().min(0.1).max(20).default(5),
  /** kunci enkripsi kredensial kalender (AES-256-GCM); kosong = diturunkan dari JWT_REFRESH_SECRET (dev saja) */
  CALENDAR_ENC_KEY: z.string().min(16).optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** log = tidak mengirim push (hanya log); fcm = FCM HTTP v1 */
  PUSH_PROVIDER: z.enum(['log', 'fcm']).default('log'),
  /** JSON service account Firebase (isi JSON langsung ATAU path file) — jangan di-commit */
  FCM_SERVICE_ACCOUNT: z.string().optional(),
  DOCS_ENABLED: z.enum(['true', 'false']).optional(),
});

const parsed = schema.parse(process.env);

export const config = {
  ...parsed,
  corsOrigins: parsed.CORS_ORIGINS.split(',').map((s) => s.trim()),
  docsEnabled: (parsed.DOCS_ENABLED ?? (parsed.NODE_ENV === 'production' ? 'false' : 'true')) === 'true',
  allowedEmailDomains: parsed.ALLOWED_EMAIL_DOMAINS.split(',').map((s) => s.trim().toLowerCase()),
  uploadDir: path.resolve(parsed.UPLOAD_DIR),
  webDir: path.resolve(parsed.WEB_DIR),
  version: process.env.npm_package_version ?? '0.1.0',
};
export type Config = typeof config;
