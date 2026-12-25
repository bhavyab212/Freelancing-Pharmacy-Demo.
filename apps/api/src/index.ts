import { config } from './config.js';
import { openDatabase } from './db/connection.js';
import { migrateDatabase } from './db/schema.js';
import { seedDatabase } from './db/seed-data.js';
import { buildApp } from './app.js';

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
seedDatabase(db); // idempotent on empty DB

// In Vercel Services mode, `web` is deployed as its own service.
const isVercel = Boolean(process.env.VERCEL);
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
