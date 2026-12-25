import { config } from './config.js';
import { openDatabase } from './db/connection.js';
import { migrateDatabase } from './db/schema.js';
import { seedDatabase } from './db/seed-data.js';
import { buildApp } from './app.js';

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
seedDatabase(db); // idempotent on empty DB

const app = buildApp(db, { serveWeb: true });

app.listen({ host: config.host, port: config.port }).then((address) => {
  console.log(`Sharma Medical Store API listening at ${address}`);
  console.log(`Demo owner email: ${config.demoOwnerEmail}`);
}).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
