import fs from 'node:fs';
import { config } from '../config.js';
import { openDatabase } from './connection.js';
import { migrateDatabase } from './schema.js';
import { seedDatabase } from './seed-data.js';

if (process.env.ALLOW_DEMO_RESET !== 'YES') {
  console.error('Refusing to reset database without ALLOW_DEMO_RESET=YES environment variable.');
  process.exit(1);
}

for (const ext of ['', '-wal', '-shm']) {
  const file = `${config.databasePath}${ext}`;
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
seedDatabase(db, { force: true });
db.close();
console.log(`Demo database reset and re-seeded at ${config.databasePath}`);
