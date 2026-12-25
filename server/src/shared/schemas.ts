/**
 * Zod schemas shared by the Express validators and the React forms.
 * One definition means the client and the API never disagree about what is valid.
 */

import { z } from 'zod';

export const sectionTypeSchema = z.enum([
  'hero',
  'mission',
  'teacher_training',
  'student_tracks',
  'iot_robotics_labs',
  'social_showcase',
  'testimonials',
  'faq',
  'cta_contact',
]);

export const statusSchema = z.enum(['draft', 'published', 'archived']);
export const roleSchema = z.enum(['owner', 'editor', 'viewer']);

export const linkTargetSchema = z.object({
  label: z.string().trim().min(1).max(60),
  href: z.string().trim().min(1).max(400),
  external: z.boolean().optional(),
});

export const styleOverridesSchema = z.object({
  background: z.enum(['navy', 'royal', 'teal', 'white', 'inherit']).optional(),
  textColor: z.enum(['navy', 'royal', 'teal', 'white', 'inherit']).optional(),
  spacingTop: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
  spacingBottom: z.enum(['none', 'sm', 'md', 'lg', 'xl']).optional(),
  layout: z.enum(['full', 'split', 'grid']).optional(),
  accentRule: z.boolean().optional(),
});

export const blockSeoSchema = z.object({
  title: z.string().trim().max(70).optional(),
  metaDescription: z.string().trim().max(170).optional(),
  heading: z.string().trim().max(90).optional(),
  focusKeyword: z.string().trim().max(60).optional(),
  noindex: z.boolean().optional(),
});

/** Section data is intentionally permissive at the boundary and normalised per type in the API. */
export const sectionBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: sectionTypeSchema,
  order: z.number().int().min(0).max(999),
  visible: z.boolean(),
  data: z.record(z.unknown()),
  styleOverrides: styleOverridesSchema.optional(),
  blockSeo: blockSeoSchema.optional(),
});

export const pageSeoSchema = z.object({
  title: z.string().trim().min(10).max(70),
  metaDescription: z.string().trim().min(50).max(170),
  canonicalUrl: z.string().url().optional().or(z.literal('')),
  focusKeyword: z.string().trim().max(60).optional(),
  secondaryKeywords: z.array(z.string().trim().max(60)).max(8).optional(),
  ogImageId: z.string().trim().max(64).nullable().optional(),
  ogImageAlt: z.string().trim().max(140).optional(),
  schemaType: z.enum(['Organization', 'Course', 'FAQPage', 'EducationalOrganization', 'WebPage']),
  noindex: z.boolean().optional(),
});

export const pageUpdateSchema = z.object({
  /** Optimistic concurrency: a stale revision is rejected instead of overwriting. */
  revision: z.number().int().min(0).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  status: statusSchema.optional(),
  sections: z.array(sectionBlockSchema).max(40).optional(),
  seo: pageSeoSchema.partial().optional(),
});

export const programTrackSchema = z.enum(['teachers', 'students', 'schools']);
export const programDomainSchema = z.enum(['STEM', 'Robotics', 'IoT', 'AI']);

export const programSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase words separated by hyphens'),
  title: z.string().trim().min(4).max(120),
  track: programTrackSchema,
  domain: programDomainSchema,
  summary: z.string().trim().min(40).max(400),
  syllabus: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        body: z.string().trim().min(10).max(1200),
        hours: z.number().int().min(0).max(400).optional(),
      }),
    )
    .max(30)
    .default([]),
  outcomes: z.array(z.string().trim().min(5).max(300)).max(20).default([]),
  prerequisites: z.array(z.string().trim().max(300)).max(20).optional(),
  durationWeeks: z.number().int().min(1).max(104).optional(),
  contactHours: z.number().int().min(1).max(600).optional(),
  gradeBand: z.string().trim().max(60).optional(),
  featured: z.boolean().optional(),
  order: z.number().int().min(0).max(999).optional(),
  status: statusSchema.optional(),
  seo: pageSeoSchema.partial().optional(),
});

export const testimonialSchema = z.object({
  quote: z.string().trim().min(20).max(600),
  author: z.string().trim().min(2).max(90),
  role: z.string().trim().min(2).max(90),
  institution: z.string().trim().max(140).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  programSlug: z.string().trim().max(80).optional().or(z.literal('')),
  featured: z.boolean().optional(),
  order: z.number().int().min(0).max(999).optional(),
  status: statusSchema.optional(),
});

export const categorySchema = z.enum(['Teacher Training', 'Robotics', 'IoT', 'STEM', 'AI']);

export const socialSourceSchema = z.enum([
  'facebook_page',
  'facebook_group',
  'linkedin',
  'instagram',
  'whatsapp_group',
]);

export const socialItemSchema = z.object({
  source: socialSourceSchema,
  permalink: z.string().trim().max(500).optional().or(z.literal('')),
  text: z.string().trim().min(5).max(5000),
  title: z.string().trim().max(140).optional().or(z.literal('')),
  excerpt: z.string().trim().max(400).optional().or(z.literal('')),
  postedAt: z.string().trim().max(40).optional().or(z.literal('')),
  mediaIds: z.array(z.string().trim().max(64)).max(10).optional(),
  mediaAlt: z.string().trim().max(200).optional().or(z.literal('')),
  ctaLabel: z.string().trim().max(60).optional().or(z.literal('')),
  ctaUrl: z.string().trim().max(500).optional().or(z.literal('')),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  featured: z.boolean().optional(),
  category: categorySchema.optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'published']).optional(),
  programSlug: z.string().trim().max(80).optional().or(z.literal('')),
  externalUrl: z.string().trim().max(500).optional().or(z.literal('')),
});

export const importBatchSchema = z.object({
  source: socialSourceSchema,
  method: z.enum(['json_paste', 'csv_paste', 'export_file', 'manual']),
  /** Raw pasted payload; parsed server-side so a bad row cannot corrupt the batch. */
  raw: z.string().max(2_000_000).optional(),
  items: z.array(socialItemSchema).max(500).optional(),
});

/** Curated edits to a single queued post. Every field is optional; only supplied ones change. */
export const socialItemUpdateSchema = z.object({
  title: z.string().trim().max(140).optional().or(z.literal('')),
  text: z.string().trim().min(5).max(5000).optional(),
  excerpt: z.string().trim().max(400).optional().or(z.literal('')),
  permalink: z.string().trim().max(500).optional().or(z.literal('')),
  category: categorySchema.nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  featured: z.boolean().optional(),
  programSlug: z.string().trim().max(80).optional().or(z.literal('')),
  externalUrl: z.string().trim().max(500).optional().or(z.literal('')),
  ctaLabel: z.string().trim().max(60).optional().or(z.literal('')),
  ctaUrl: z.string().trim().max(500).optional().or(z.literal('')),
  mediaIds: z.array(z.string().trim().max(64)).max(10).optional(),
  mediaAlt: z.string().trim().max(200).optional().or(z.literal('')),
  postedAt: z.string().trim().max(40).optional().or(z.literal('')),
});

/** Admin edits to a seeded channel. The key and url are the only identity fields kept stable. */
export const socialChannelUpdateSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  handle: z.string().trim().max(120).optional().or(z.literal('')),
  url: z.string().trim().url('Enter the full profile URL').max(500).optional(),
  note: z.string().trim().max(280).optional().or(z.literal('')),
  visible: z.boolean().optional(),
  order: z.number().int().min(0).max(99).optional(),
});

export const siteSettingsSchema = z.object({
  phoneDisplay: z.string().trim().min(7).max(40),
  phoneE164: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{7,20}$/, 'Enter the number in international format with an optional +'),
  whatsappE164: z
    .string()
    .trim()
    .regex(/^[0-9]{7,20}$/, 'Enter the WhatsApp number as digits only, without + or spaces'),
  email: z.string().trim().email('Enter a valid email').max(160),
});

export const inquirySchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  organization: z.string().trim().max(160).optional().or(z.literal('')),
  role: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s()-]{7,20}$/, 'Enter a phone or WhatsApp number we can reach'),
  email: z.string().trim().email('Enter a valid email').max(160).optional().or(z.literal('')),
  programInterest: z.string().trim().max(160).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  message: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(4000),
  source: z.string().trim().max(60).optional().or(z.literal('')),
  /** Honeypot — bots fill this, humans never see it. Non-empty submissions are rejected. */
  website: z.string().max(0).optional().or(z.literal('')),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
});

export const mediaAltSchema = z.object({
  alt: z.string().trim().min(8, 'Alt text is required and must describe the image').max(200),
  caption: z.string().trim().max(300).optional().or(z.literal('')),
});

export const backlinkSchema = z.object({
  targetUrl: z.string().trim().min(1).max(500),
  sourceUrl: z.string().url().max(500),
  anchorText: z.string().trim().max(200).optional().or(z.literal('')),
  rel: z.enum(['dofollow', 'nofollow', 'ugc', 'sponsored', 'unknown']).optional(),
  status: z.enum(['live', 'pending', 'lost', 'broken']).optional(),
  outreachStatus: z.enum(['not_started', 'contacted', 'replied', 'secured', 'declined']).optional(),
  outreachDate: z
    .union([z.literal(''), z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')])
    .optional(),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const directoryCitationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  url: z.string().url().max(500),
  category: z.enum(['edtech', 'stem', 'schools', 'business', 'government']),
  status: z.enum(['not_listed', 'submitted', 'listed', 'rejected']).optional(),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const indexationNoteSchema = z.object({
  label: z.string().trim().min(2).max(120),
  channel: z.enum(['gsc', 'bing', 'manual']),
  status: z.enum(['ok', 'attention', 'blocked']),
  detail: z.string().trim().min(2).max(600),
});

export const seoAuditRequestSchema = z.object({
  entityType: z.enum(['page', 'program', 'section']),
  entityId: z.string().trim().min(1).max(64),
  targetKeywords: z.array(z.string().trim().max(60)).max(12).default([]),
});

/** A section-level SEO override keyed by the stable block id. */
export const seoSectionOverrideSchema = z.object({
  id: z.string().trim().min(1).max(64),
  blockSeo: blockSeoSchema.optional(),
});

/**
 * Admin save from the on-page scorer: meta fields, target keywords and any
 * section-level overrides in a single optimistic-concurrency write.
 */
export const seoPageUpdateSchema = z.object({
  revision: z.number().int().min(0).optional(),
  targetKeywords: z.array(z.string().trim().max(60)).max(12).optional(),
  seo: pageSeoSchema.partial().optional(),
  sections: z.array(seoSectionOverrideSchema).max(40).optional(),
});

/** Paths an editor asks Next.js to rebuild on demand. */
export const revalidateRequestSchema = z.object({
  paths: z.array(z.string().trim().min(1).max(300)).min(1).max(50),
});

/** Partial edits to an off-page record; only the supplied fields change. */
export const backlinkUpdateSchema = backlinkSchema.partial();
export const directoryCitationUpdateSchema = directoryCitationSchema.partial();
export const indexationNoteUpdateSchema = indexationNoteSchema.partial();

export type InquiryInput = z.infer<typeof inquirySchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProgramInput = z.infer<typeof programSchema>;
export type TestimonialInput = z.infer<typeof testimonialSchema>;
export type SocialItemInput = z.infer<typeof socialItemSchema>;
export type SocialItemUpdateInput = z.infer<typeof socialItemUpdateSchema>;
export type SocialChannelUpdateInput = z.infer<typeof socialChannelUpdateSchema>;
export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;
export type ImportBatchInput = z.infer<typeof importBatchSchema>;
export type BacklinkInput = z.infer<typeof backlinkSchema>;
export type BacklinkUpdateInput = z.infer<typeof backlinkUpdateSchema>;
export type DirectoryCitationInput = z.infer<typeof directoryCitationSchema>;
export type IndexationNoteInput = z.infer<typeof indexationNoteSchema>;
export type SeoPageUpdateInput = z.infer<typeof seoPageUpdateSchema>;
export type RevalidateRequestInput = z.infer<typeof revalidateRequestSchema>;
export type MediaAltInput = z.infer<typeof mediaAltSchema>;
