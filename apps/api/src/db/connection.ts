import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface DbInstance {
  raw: DatabaseSync;
  transaction<T>(fn: () => T): T;
  close(): void;
}

export function openDatabase(dbPath: string): DbInstance {
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA busy_timeout = 5000;');
  raw.exec('PRAGMA synchronous = NORMAL;');

  return {
    raw,
    transaction<T>(fn: () => T): T {
      raw.exec('BEGIN IMMEDIATE;');
      try {
        const result = fn();
        raw.exec('COMMIT;');
        return result;
      } catch (err) {
        try {
          raw.exec('ROLLBACK;');
        } catch {
          // ignore rollback error if already rolled back
        }
        throw err;
      }
    },
    close() {
      raw.close();
    },
  };
}
