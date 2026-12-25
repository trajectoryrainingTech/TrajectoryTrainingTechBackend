/**
 * Create or update an admin account without going through the seed's "skip if exists" rule.
 *
 *   npm run create-admin -- --email afroz@trajectorytraining.org --name "Afroz Anees" --role owner
 *
 * Flags: --email --name --role (owner|editor|viewer) --password --deactivate
 * Values fall back to the ADMIN_SEED_* environment variables, then to safe defaults.
 */
import 'dotenv/config';
import { env } from '../config/env';
import { closeDB, ensureDB } from '../db/connect';
import { AdminUserModel } from '../models/identity';
import { hashPassword } from '../services/authService';
import type { AdminRole } from '@trajectory/shared';

function readFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  if (index !== -1) return process.argv[index + 1];
  return undefined;
}

const ROLES: AdminRole[] = ['owner', 'editor', 'viewer'];

async function main(): Promise<void> {
  if (!env.databaseConfigured) {
    console.error('MONGODB_URI is not set. Add it to server/.env and retry.');
    process.exitCode = 1;
    return;
  }

  const email = (readFlag('email') ?? env.ADMIN_SEED_EMAIL).toLowerCase().trim();
  const name = readFlag('name') ?? env.ADMIN_SEED_NAME;
  const roleArg = (readFlag('role') ?? 'owner') as AdminRole;
  const password = readFlag('password') ?? env.ADMIN_SEED_PASSWORD;
  const deactivate = process.argv.includes('--deactivate');

  if (!ROLES.includes(roleArg)) {
    console.error(`Invalid role "${roleArg}". Use one of: ${ROLES.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  if (!deactivate && password.length < 8) {
    console.error('Password must be at least 8 characters');
    process.exitCode = 1;
    return;
  }

  await ensureDB();

  const existing = await AdminUserModel.findOne({ email }).select('+passwordHash');
  if (existing) {
    existing.name = name;
    existing.role = roleArg;
    existing.active = !deactivate;
    if (!deactivate && readFlag('password')) {
      existing.passwordHash = await hashPassword(password);
      // Changing the password invalidates every existing session.
      existing.tokenVersion += 1;
      existing.failedLoginCount = 0;
      existing.lockedUntil = null;
    }
    await existing.save();
    console.log(`✓ updated ${email} (role ${roleArg}${deactivate ? ', deactivated' : ''})`);
  } else {
    await AdminUserModel.create({
      email,
      name,
      role: roleArg,
      passwordHash: await hashPassword(password),
      active: !deactivate,
    });
    console.log(`✓ created ${email} (role ${roleArg})`);
  }
}

main()
  .catch((error: unknown) => {
    console.error('Failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void closeDB();
  });
