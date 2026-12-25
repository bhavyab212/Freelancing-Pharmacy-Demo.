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
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const bundledDb = path.resolve(__dirname, '..', '..', '..', 'data', 'sharma-pharmacy.db');
  if (fs.existsSync(bundledDb)) {
    fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
    fs.copyFileSync(bundledDb, config.databasePath);
  }
}

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
seedDatabase(db); // idempotent if DB already populated

// In Vercel Services mode, `web` is deployed as its own service.
const app = buildApp(db, { serveWeb: !isVercel });

if (!isVercel) {
  app.listen({ host: config.host, port: config.port }).then((address) => {
    console.log(`Sharma Medical Store API listening at ${address}`);
    console.log(`Demo owner email: ${config.demoOwnerEmail}`);
  }).catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
