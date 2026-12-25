import { config } from '../config.js';
import { openDatabase } from './connection.js';
import { migrateDatabase } from './schema.js';
import { seedDatabase } from './seed-data.js';

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
const result = seedDatabase(db);
db.close();

if (result.seeded) {
  console.log(`Seeded Sharma Medical Store demo database at ${config.databasePath}`);
  console.log(`Demo owner login: ${config.demoOwnerEmail}`);
} else {
  console.log(`Database already seeded (store ${result.storeId}). Skipping.`);
}
