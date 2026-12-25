import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { openDatabase } from './db/connection.js';
import { migrateDatabase } from './db/schema.js';
import { seedDatabase } from './db/seed-data.js';
import { buildApp } from './app.js';

const isVercel = Boolean(process.env.VERCEL);

// On Vercel, copy bundled demo DB into writable /tmp on cold start if available
if (isVercel && !fs.existsSync(config.databasePath)) {
  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const bundledDb = path.resolve(__dirname, '..', '..', '..', 'data', 'sharma-pharmacy.db');
    if (fs.existsSync(bundledDb)) {
      fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
      fs.copyFileSync(bundledDb, config.databasePath);
    }
  } catch (err) {
    console.warn('Could not copy bundled demo DB to /tmp, will seed fresh:', err);
  }
}

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
seedDatabase(db); // idempotent if DB already populated

// In Vercel Services mode, `web` is deployed as its own service.
const app = buildApp(db, { serveWeb: !isVercel });

const listenHost = isVercel ? '0.0.0.0' : config.host;
const listenPort = Number(process.env.PORT ?? config.port);

// Vercel's Fastify runtime detects and wraps `app.listen(...)` directly.
app.listen({ host: listenHost, port: listenPort }).then((address) => {
  console.log(`Sharma Medical Store API listening at ${address}`);
  console.log(`Demo owner email: ${config.demoOwnerEmail}`);
}).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
