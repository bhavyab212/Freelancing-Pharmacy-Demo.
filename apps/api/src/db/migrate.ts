import { config } from '../config.js';
import { openDatabase } from './connection.js';
import { migrateDatabase } from './schema.js';

const db = openDatabase(config.databasePath);
migrateDatabase(db.raw);
db.close();
console.log(`Database migrated successfully at ${config.databasePath}`);
