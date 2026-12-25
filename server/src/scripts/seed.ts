/**
 * First-run seed. Safe to run repeatedly: existing pages, programs and admins are left
 * untouched so an editor's work is never overwritten by a redeploy.
 *
 *   npm run seed
 */
import 'dotenv/config';
import {
  buildSeedPage,
  buildSeedSections,
  publicPageBlueprints,
  seedPrograms,
  staticPagesSeed,
  type SectionBlock,
} from '@trajectory/shared';
import { env } from '../config/env';
import { closeDB, ensureDB } from '../db/connect';
import { PageModel, ProgramModel } from '../models/content';
import { AdminUserModel } from '../models/identity';
import { hashPassword } from '../services/authService';
import { getSiteSettings, seedSocialChannels } from '../services/socialService';

async function seedAdmin(): Promise<void> {
  const email = env.ADMIN_SEED_EMAIL.toLowerCase();
  const existing = await AdminUserModel.findOne({ email });
  if (existing) {
    console.log(`• admin ${email} already exists — skipped`);
    return;
  }
  await AdminUserModel.create({
    email,
    name: env.ADMIN_SEED_NAME,
    passwordHash: await hashPassword(env.ADMIN_SEED_PASSWORD),
    role: 'owner',
    active: true,
  });
  console.log(`✓ created owner admin ${email}`);
  if (env.ADMIN_SEED_PASSWORD === 'change-me-strong-password') {
    console.log('  ! change ADMIN_SEED_PASSWORD before going live');
  }
}

async function seedHome(): Promise<void> {
  const existing = await PageModel.findOne({ slug: 'home' });
  if (existing) {
    console.log('• page home already exists — skipped');
    return;
  }
  const seed = buildSeedPage('home');
  if (!seed) throw new Error('The home blueprint is missing from @trajectory/shared');
  const { sections, seo } = seed;
  await PageModel.create({
    slug: 'home',
    title: 'Home',
    status: 'published',
    revision: 1,
    sections,
    seo,
    published: { title: 'Home', sections, seo, revision: 1, publishedAt: new Date() },
    publishedAt: new Date(),
  });
  console.log(`✓ seeded page home with ${sections.length} sections (published)`);
}

/**
 * The inner pages get an honest opening block only. Their detailed sections are added from
 * /admin once program and testimonial records exist — inventing proof points here would
 * defeat the point of an editorial CMS.
 */
async function seedStaticPages(): Promise<void> {
  for (const page of staticPagesSeed) {
    if (page.slug === 'home') continue;
    const blueprint = publicPageBlueprints[page.slug];
    if (!blueprint) continue;

    const existing = await PageModel.findOne({ slug: page.slug });
    if (existing) {
      console.log(`• page ${page.slug} already exists — skipped`);
      continue;
    }

    const sections: SectionBlock[] = buildSeedSections(page.slug);
    await PageModel.create({
      slug: page.slug,
      title: blueprint.title,
      status: blueprint.publish ? 'published' : 'draft',
      revision: 1,
      sections,
      seo: blueprint.seo,
      published: blueprint.publish
        ? { title: blueprint.title, sections, seo: blueprint.seo, revision: 1, publishedAt: new Date() }
        : null,
      publishedAt: blueprint.publish ? new Date() : null,
    });
    console.log(`✓ seeded page ${page.slug} (${blueprint.publish ? 'published' : 'draft'})`);
  }
}

/** The program catalogue, inserted per slug so a partial run repairs only what is missing. */
async function seedProgramCatalogue(): Promise<void> {
  let inserted = 0;
  for (const program of seedPrograms) {
    const existing = await ProgramModel.findOne({ slug: program.slug });
    if (existing) continue;
    await ProgramModel.create({
      slug: program.slug,
      title: program.title,
      track: program.track,
      domain: program.domain,
      summary: program.summary,
      syllabus: program.syllabus,
      outcomes: program.outcomes,
      prerequisites: program.prerequisites ?? [],
      durationWeeks: program.durationWeeks,
      contactHours: program.contactHours,
      gradeBand: program.gradeBand ?? '',
      featured: program.featured ?? false,
      order: program.order ?? 0,
      status: program.status,
      seo: program.seo,
    });
    inserted += 1;
  }
  console.log(
    inserted > 0
      ? `✓ seeded ${inserted} program${inserted === 1 ? '' : 's'}`
      : '• all programs already exist — skipped',
  );
}

/**
 * Seeds the verified social profiles and the singleton site settings (phone, WhatsApp,
 * email). Both are idempotent: an editor's later edits are never overwritten by a redeploy.
 */
async function seedSocial(): Promise<void> {
  const inserted = await seedSocialChannels();
  console.log(
    inserted > 0
      ? `✓ seeded ${inserted} social channel${inserted === 1 ? '' : 's'}`
      : '• all 5 social channels already exist — skipped',
  );
  const settings = await getSiteSettings();
  console.log(`✓ site contact settings ready (${settings.phoneDisplay})`);
}

async function main(): Promise<void> {
  if (!env.databaseConfigured) {
    console.error(
      'MONGODB_URI is not set (or still contains Atlas placeholders). Add it to server/.env and retry.',
    );
    process.exitCode = 1;
    return;
  }
  await ensureDB();
  await seedAdmin();
  await seedHome();
  await seedStaticPages();
  await seedProgramCatalogue();
  await seedSocial();
  console.log('\nSeed complete.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void closeDB();
  });
