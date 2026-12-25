/**
 * Create every index the Mongoose models declare.
 *
 * Production connects with `autoIndex: false` so index builds never happen on a boot.
 * Run this once after the first deploy (and again after any model index change):
 *
 *   npm run db:indexes
 *
 * Idempotent: `syncIndexes()` drops indexes that are no longer declared and creates the
 * ones that are, so a re-run is always safe.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { closeDB, ensureDB } from '../db/connect';

// Importing the model modules registers their schemas (and therefore their indexes).
import '../models/content';
import '../models/identity';
import '../models/media';

async function main(): Promise<void> {
  if (!env.databaseConfigured) {
    console.error('MONGODB_URI is not set (or still contains Atlas placeholders). Add it to server/.env and retry.');
    process.exitCode = 1;
    return;
  }

  await ensureDB();

  const names = Object.keys(mongoose.models);
  for (const name of names) {
    const model = mongoose.models[name];
    if (!model) continue;
    await model.syncIndexes();
    console.log(`✓ ${name}`);
  }
  console.log(`\nIndexes synced for ${names.length} model${names.length === 1 ? '' : 's'}.`);
}

main()
  .catch((error: unknown) => {
    console.error('Index sync failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void closeDB();
  });
