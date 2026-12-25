import { buildSeedPage, type PageSeo, type Program, type SectionBlock, type Testimonial } from '@trajectory/shared';
import { ensureDB, isDatabaseConfigured } from '../db/connect';
import { InquiryModel, PageModel, ProgramModel, TestimonialModel } from '../models/content';
import { normalizeSections } from './contentService';
import { AppError } from '../utils/errors';
import { hashIp } from '../utils/http';
import { logger } from '../config/logger';
import type { InquiryInput } from '@trajectory/shared';

/**
 * Public read/write service for the storefront.
 *
 * Once MongoDB is attached the database is the single source of truth: only `published`
 * pages and programs are returned, and an unpublished record is a 404 rather than a leak.
 * Before Atlas access exists the same shared blueprints that seed the database answer
 * instead, so the site renders end to end during setup.
 */

export interface PublicPageResult {
  slug: string;
  title: string;
  sections: SectionBlock[];
  seo: PageSeo;
}

export async function getPublicPage(slug: string): Promise<PublicPageResult> {
  const key = slug.toLowerCase();
  const seed = buildSeedPage(key);

  if (!isDatabaseConfigured()) {
    if (!seed) throw AppError.notFound(`No public page is stored under "${slug}"`);
    return seed;
  }

  const doc = await PageModel.findOne({ slug: key }).lean<{
    slug: string;
    title: string;
    status: string;
    sections?: SectionBlock[];
    seo: PageSeo;
    published?: { sections?: SectionBlock[]; seo: PageSeo } | null;
  } | null>();

  // A stored but unpublished page is intentionally invisible; the seed does not stand in for it.
  if (!doc) {
    if (!seed) throw AppError.notFound(`No public page is stored under "${slug}"`);
    logger.warn({ slug: key }, 'Public page requested before it was seeded; serving the shared blueprint');
    return seed;
  }

  if (doc.status !== 'published' || !doc.published) {
    throw AppError.notFound(`The page "${slug}" is not published`);
  }

  return {
    slug: doc.slug,
    title: doc.title,
    sections: normalizeSections((doc.published.sections ?? []) as SectionBlock[]),
    seo: doc.published.seo,
  };
}

interface LeanProgram {
  _id: unknown;
  slug: string;
  title: string;
  track: string;
  domain: string;
  summary: string;
  syllabus?: Array<{ title: string; body: string; hours?: number }>;
  outcomes?: string[];
  prerequisites?: string[];
  durationWeeks?: number;
  contactHours?: number;
  gradeBand?: string;
  featured?: boolean;
  order?: number;
  status: string;
  seo: Program['seo'];
  updatedAt?: Date;
}

function toProgram(doc: LeanProgram): Program {
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    track: doc.track as Program['track'],
    domain: doc.domain as Program['domain'],
    summary: doc.summary,
    syllabus: (doc.syllabus ?? []).map((unit) => ({
      title: unit.title,
      body: unit.body,
      hours: unit.hours,
    })),
    outcomes: doc.outcomes ?? [],
    prerequisites: doc.prerequisites ?? [],
    durationWeeks: doc.durationWeeks,
    contactHours: doc.contactHours,
    gradeBand: doc.gradeBand || undefined,
    featured: doc.featured ?? false,
    order: doc.order ?? 0,
    status: doc.status as Program['status'],
    seo: doc.seo,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
  };
}

export interface PublicProgramFilter {
  track?: Program['track'];
  domain?: Program['domain'];
}

export async function listPublicPrograms(filter: PublicProgramFilter = {}): Promise<Program[]> {
  if (!isDatabaseConfigured()) {
    // Import lazily so the shared catalogue is only read when it is actually the answer.
    const { seedPrograms } = await import('@trajectory/shared');
    return seedPrograms
      .filter((program) => (!filter.track || program.track === filter.track))
      .filter((program) => (!filter.domain || program.domain === filter.domain))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  const query: Record<string, unknown> = { status: 'published' };
  if (filter.track) query.track = filter.track;
  if (filter.domain) query.domain = filter.domain;

  const docs = await ProgramModel.find(query)
    .sort({ order: 1, title: 1 })
    .lean<LeanProgram[]>();
  return docs.map(toProgram);
}

export async function getPublicProgram(slug: string): Promise<Program | null> {
  const key = slug.toLowerCase();

  if (!isDatabaseConfigured()) {
    const { findSeedProgram } = await import('@trajectory/shared');
    return findSeedProgram(key) ?? null;
  }

  const doc = await ProgramModel.findOne({ slug: key, status: 'published' }).lean<LeanProgram | null>();
  return doc ? toProgram(doc) : null;
}

interface LeanTestimonial {
  _id: unknown;
  quote: string;
  author: string;
  role: string;
  institution?: string;
  city?: string;
  programSlug?: string;
  featured?: boolean;
  order?: number;
  status: string;
}

function toTestimonial(doc: LeanTestimonial): Testimonial {
  return {
    id: String(doc._id),
    quote: doc.quote,
    author: doc.author,
    role: doc.role,
    institution: doc.institution || undefined,
    city: doc.city || undefined,
    programSlug: doc.programSlug || undefined,
    featured: doc.featured ?? false,
    order: doc.order ?? 0,
    status: doc.status as Testimonial['status'],
  };
}

/**
 * Featured testimonials for the storefront. Returns an empty list rather than the seed
 * because publishing invented quotes would damage the credibility the consultancy sells.
 */
export async function listPublicTestimonials(limit = 6): Promise<Testimonial[]> {
  if (!isDatabaseConfigured()) return [];
  const docs = await TestimonialModel.find({ status: 'published' })
    .sort({ featured: -1, order: 1 })
    .limit(Math.min(Math.max(limit, 1), 24))
    .lean<LeanTestimonial[]>();
  return docs.map(toTestimonial);
}

export interface InquiryMeta {
  ip?: string;
  userAgent?: string;
}

export interface InquiryResult {
  id: string;
  createdAt: string;
}

export async function createInquiry(input: InquiryInput, meta: InquiryMeta): Promise<InquiryResult> {
  // Throws DatabaseNotConfiguredError (→ 503) when Atlas is not attached.
  await ensureDB();
  const doc = await InquiryModel.create({
    name: input.name,
    organization: input.organization ?? '',
    role: input.role ?? '',
    phone: input.phone,
    email: input.email ?? '',
    programInterest: input.programInterest ?? '',
    city: input.city ?? '',
    message: input.message,
    source: input.source || 'website',
    meta: {
      // Personal data minimisation: a keyed hash, never the raw address.
      ipHash: hashIp(meta.ip),
      userAgent: (meta.userAgent ?? '').slice(0, 300),
    },
  });
  logger.info({ inquiryId: String(doc._id) }, 'Inquiry received');
  return { id: String(doc._id), createdAt: (doc.createdAt as Date).toISOString() };
}

export interface PublicSettings {
  phoneDisplay: string;
  phoneE164: string;
  whatsappE164: string;
  email: string;
}

/** Contact details for the header, footer and contact page, with the shared defaults as fallback. */
export async function getPublicSettings(): Promise<PublicSettings> {
  const { contact, site } = await import('@trajectory/shared');
  const fallback: PublicSettings = {
    phoneDisplay: contact.phoneDisplay,
    phoneE164: contact.phoneE164,
    whatsappE164: contact.whatsappE164,
    email: site.email,
  };
  if (!isDatabaseConfigured()) return fallback;

  const { SiteSettingsModel } = await import('../models/content');
  const doc = await SiteSettingsModel.findOne({ singleton: 'site' }).lean<{
    phoneDisplay: string;
    phoneE164: string;
    whatsappE164: string;
    email: string;
  } | null>();
  if (!doc) return fallback;
  return {
    phoneDisplay: doc.phoneDisplay,
    phoneE164: doc.phoneE164,
    whatsappE164: doc.whatsappE164,
    email: doc.email,
  };
}
