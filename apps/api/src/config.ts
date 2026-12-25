import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const isServerless = Boolean(process.env.VERCEL);

export const config = {
  host: process.env.API_HOST ?? '127.0.0.1',
  port: Number(process.env.API_PORT ?? '4000'),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  appOrigin: process.env.APP_ORIGIN ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://127.0.0.1:5173'),
  databasePath: process.env.DATABASE_PATH
    ? path.resolve(repoRoot, process.env.DATABASE_PATH)
    : isServerless
      ? '/tmp/sharma-pharmacy.db'
      : path.resolve(repoRoot, './data/sharma-pharmacy.db'),
  backupDir: process.env.BACKUP_DIR
    ? path.resolve(repoRoot, process.env.BACKUP_DIR)
    : isServerless
      ? '/tmp/backups'
      : path.resolve(repoRoot, './data/backups'),
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(repoRoot, process.env.UPLOAD_DIR)
    : isServerless
      ? '/tmp/uploads'
      : path.resolve(repoRoot, './data/uploads'),
  webDistDir: path.resolve(repoRoot, 'apps/web/dist'),
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? 'sms_session',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? '24'),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isServerless,
  demoOwnerEmail: process.env.DEMO_OWNER_EMAIL ?? 'owner@sharma-demo.local',
  demoOwnerPassword: process.env.DEMO_OWNER_PASSWORD ?? 'ChangeMe@Local2026!',
  defaultTimezone: process.env.DEFAULT_TIMEZONE ?? 'Asia/Kolkata',
  defaultCurrency: process.env.DEFAULT_CURRENCY ?? 'INR',
};
