import { config } from '../apps/api/dist/config.js';
import { openDatabase } from '../apps/api/dist/db/connection.js';
import { migrateDatabase } from '../apps/api/dist/db/schema.js';
import { seedDatabase } from '../apps/api/dist/db/seed-data.js';
import { buildApp } from '../apps/api/dist/app.js';

let readyAppPromise = null;

async function getApp() {
  if (!readyAppPromise) {
    readyAppPromise = (async () => {
      const db = openDatabase(config.databasePath);
      migrateDatabase(db.raw);
      seedDatabase(db); // idempotent on cold-start /tmp DB
      const app = buildApp(db, { serveWeb: false });
      await app.ready();
      return app;
    })();
  }
  return readyAppPromise;
}

async function readRawBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export default async function handler(req, res) {
  const app = await getApp();
  const payload = await readRawBody(req);

  const headers = { ...req.headers };
  delete headers['content-length'];
  delete headers['transfer-encoding'];

  const response = await app.inject({
    method: req.method,
    url: req.url,
    headers,
    payload,
  });

  res.statusCode = response.statusCode;
  for (const [key, value] of Object.entries(response.headers)) {
    if (value !== undefined && key.toLowerCase() !== 'content-length') {
      res.setHeader(key, value);
    }
  }
  res.end(response.rawPayload);
}
