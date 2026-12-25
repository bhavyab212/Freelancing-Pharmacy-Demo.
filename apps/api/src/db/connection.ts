import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface DbInstance {
  raw: DatabaseSync;
  transaction<T>(fn: () => T): T;
  close(): void;
}

export function openDatabase(dbPath: string): DbInstance {
  let targetPath = dbPath;
  let raw: DatabaseSync;
  try {
    const dir = path.dirname(targetPath);
    if (targetPath !== ':memory:' && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    raw = new DatabaseSync(targetPath);
  } catch (err) {
    console.warn(`Failed to open SQLite at ${targetPath}, falling back to :memory:`, err);
    targetPath = ':memory:';
    raw = new DatabaseSync(':memory:');
  }
  raw.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    raw.exec('PRAGMA journal_mode = WAL;');
    raw.exec('PRAGMA busy_timeout = 5000;');
    raw.exec('PRAGMA synchronous = NORMAL;');
  }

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
