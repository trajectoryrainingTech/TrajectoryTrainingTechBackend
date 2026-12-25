import mongoose, { type InferSchemaType, type Model } from 'mongoose';
import { sectionOrder } from '@trajectory/shared';

// Mongoose is CommonJS; the default import is the only reliable one under ESM.
const { Schema } = mongoose;

/**
 * Mongoose models for editable content.
 * Section payloads are stored as Mixed and validated by the Zod schemas in
 * @trajectory/shared at the API boundary, which keeps the builder free to add
 * fields without a migration.
 */

export const seoSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 70 },
    metaDescription: { type: String, required: true, trim: true, maxlength: 170 },
    canonicalUrl: { type: String, default: '' },
    focusKeyword: { type: String, default: '' },
    secondaryKeywords: { type: [String], default: [] },
    ogImageId: { type: String, default: null },
    ogImageAlt: { type: String, default: '' },
    schemaType: {
      type: String,
      enum: ['Organization', 'Course', 'FAQPage', 'EducationalOrganization', 'WebPage'],
      default: 'WebPage',
    },
    noindex: { type: Boolean, default: false },
  },
  { _id: false },
);

export const sectionBlockSchema = new Schema(
  {
    id: { type: String, required: true },
    type: { type: String, required: true, enum: [...sectionOrder] },
    order: { type: Number, required: true, default: 0, min: 0 },
    visible: { type: Boolean, required: true, default: true },
    data: { type: Schema.Types.Mixed, default: {} },
    styleOverrides: { type: Schema.Types.Mixed, default: undefined },
    blockSeo: { type: Schema.Types.Mixed, default: undefined },
  },
  { _id: false },
);

/**
 * The live document holds the *working draft*. `published` keeps the last shipped
 * snapshot so the editor can publish and roll back in one click.
 */
const publishedSnapshotSchema = new Schema(
  {
    title: { type: String, required: true },
    sections: { type: [sectionBlockSchema], default: [] },
    seo: { type: seoSchema, required: true },
    revision: { type: Number, default: 0 },
    publishedAt: { type: Date, required: true },
  },
  { _id: false },
);

const pageSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
    revision: { type: Number, default: 0 },
    sections: { type: [sectionBlockSchema], default: [] },
    seo: { type: seoSchema, required: true },
    published: { type: publishedSnapshotSchema, default: null },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

pageSchema.index({ status: 1, slug: 1 });
pageSchema.index({ updatedAt: -1 });

export type PageDoc = InferSchemaType<typeof pageSchema>;
export const PageModel: Model<PageDoc> =
  (mongoose.models.Page as Model<PageDoc>) ?? mongoose.model<PageDoc>('Page', pageSchema);

/**
 * Immutable history of published snapshots. `published` on the Page is only the
 * most recent ship; this collection keeps every previous one so the builder can
 * roll a page back by date without reconstructing anything.
 */
const pageVersionSchema = new Schema(
  {
    pageId: { type: Schema.Types.ObjectId, ref: 'Page', required: true, index: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    revision: { type: Number, required: true },
    title: { type: String, required: true },
    sections: { type: [sectionBlockSchema], default: [] },
    seo: { type: seoSchema, required: true },
    publishedBy: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { timestamps: true },
);

pageVersionSchema.index({ slug: 1, createdAt: -1 });

export type PageVersionDoc = InferSchemaType<typeof pageVersionSchema>;
export const PageVersionModel: Model<PageVersionDoc> =
  (mongoose.models.PageVersion as Model<PageVersionDoc>) ??
  mongoose.model<PageVersionDoc>('PageVersion', pageVersionSchema);

const syllabusUnitSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    hours: { type: Number, min: 0 },
  },
  { _id: false },
);

const programSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    track: { type: String, required: true, enum: ['teachers', 'students', 'schools'] },
    domain: { type: String, required: true, enum: ['STEM', 'Robotics', 'IoT', 'AI'] },
    summary: { type: String, required: true, trim: true, maxlength: 400 },
    syllabus: { type: [syllabusUnitSchema], default: [] },
    outcomes: { type: [String], default: [] },
    prerequisites: { type: [String], default: [] },
    durationWeeks: { type: Number, min: 1 },
    contactHours: { type: Number, min: 1 },
    gradeBand: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
    seo: { type: seoSchema, required: true },
  },
  { timestamps: true },
);

// Every public listing filters on status and sorts by order; filters add track/domain.
programSchema.index({ status: 1, order: 1, title: 1 });
programSchema.index({ status: 1, track: 1, domain: 1 });

export type ProgramDoc = InferSchemaType<typeof programSchema>;
export const ProgramModel: Model<ProgramDoc> =
  (mongoose.models.Program as Model<ProgramDoc>) ?? mongoose.model<ProgramDoc>('Program', programSchema);

const testimonialSchema = new Schema(
  {
    quote: { type: String, required: true, trim: true, maxlength: 600 },
    author: { type: String, required: true, trim: true, maxlength: 90 },
    role: { type: String, required: true, trim: true, maxlength: 90 },
    institution: { type: String, default: '' },
    city: { type: String, default: '' },
    programSlug: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
  },
  { timestamps: true },
);

testimonialSchema.index({ status: 1, featured: -1, order: 1 });

export type TestimonialDoc = InferSchemaType<typeof testimonialSchema>;
export const TestimonialModel: Model<TestimonialDoc> =
  (mongoose.models.Testimonial as Model<TestimonialDoc>) ??
  mongoose.model<TestimonialDoc>('Testimonial', testimonialSchema);

const inquirySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    organization: { type: String, default: '' },
    role: { type: String, default: '' },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    email: { type: String, default: '' },
    programInterest: { type: String, default: '' },
    city: { type: String, default: '' },
    message: { type: String, required: true, maxlength: 4000 },
    status: {
      type: String,
      enum: ['new', 'contacted', 'scheduled', 'won', 'closed'],
      default: 'new',
    },
    source: { type: String, default: 'website' },
    // Personal data minimisation: the raw IP is never stored, only a salted hash.
    meta: {
      ipHash: { type: String, default: '' },
      userAgent: { type: String, default: '' },
    },
  },
  { timestamps: true },
);

// Admin triage is always "new first, newest first".
inquirySchema.index({ status: 1, createdAt: -1 });
inquirySchema.index({ createdAt: -1 });

export type InquiryDoc = InferSchemaType<typeof inquirySchema>;
export const InquiryModel: Model<InquiryDoc> =
  (mongoose.models.Inquiry as Model<InquiryDoc>) ?? mongoose.model<InquiryDoc>('Inquiry', inquirySchema);

export const socialItemSchema = new Schema(
  {
    source: {
      type: String,
      required: true,
      enum: ['facebook_page', 'facebook_group', 'linkedin', 'instagram', 'whatsapp_group'],
    },
    permalink: { type: String, default: '' },
    /** Derivable identity for de-duplication: source + permalink, else source + text. */
    dedupeKey: { type: String, default: '' },
    text: { type: String, required: true, maxlength: 5000 },
    title: { type: String, default: '', maxlength: 140 },
    excerpt: { type: String, default: '', maxlength: 400 },
    postedAt: { type: Date, default: null },
    mediaIds: { type: [String], default: [] },
    /** Alt text for the attached image; enforced when mediaIds is non-empty. */
    mediaAlt: { type: String, default: '', maxlength: 200 },
    ctaLabel: { type: String, default: '', maxlength: 60 },
    ctaUrl: { type: String, default: '', maxlength: 500 },
    tags: { type: [String], default: [] },
    featured: { type: Boolean, default: false },
    category: {
      type: String,
      enum: ['Teacher Training', 'Robotics', 'IoT', 'STEM', 'AI', null],
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'published'],
      default: 'pending',
    },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    programSlug: { type: String, default: null },
    externalUrl: { type: String, default: null },
  },
  { _id: true },
);

const batchErrorSchema = new Schema({ row: Number, message: String }, { _id: false });

const socialImportBatchSchema = new Schema(
  {
    source: {
      type: String,
      required: true,
      enum: ['facebook_page', 'facebook_group', 'linkedin', 'instagram', 'whatsapp_group'],
    },
    method: {
      type: String,
      required: true,
      enum: ['json_paste', 'csv_paste', 'export_file', 'manual'],
    },
    importedBy: { type: String, default: '' },
    itemCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['parsed', 'needs_review', 'completed', 'failed'],
      default: 'needs_review',
    },
    // Named `parseErrors`, not `errors`: Mongoose reserves `errors` for validation state.
    parseErrors: { type: [batchErrorSchema], default: [] },
    items: { type: [socialItemSchema], default: [] },
  },
  { timestamps: true },
);

socialImportBatchSchema.index({ status: 1, createdAt: -1 });
socialImportBatchSchema.index({ source: 1, createdAt: -1 });
// Supports the review queue without loading whole batches.
socialImportBatchSchema.index({ 'items.status': 1 });
socialImportBatchSchema.index({ 'items.source': 1, 'items.status': 1 });
socialImportBatchSchema.index({ 'items.category': 1 });
// De-duplication lookups during import.
socialImportBatchSchema.index({ 'items.dedupeKey': 1 });

export type SocialImportBatchDoc = InferSchemaType<typeof socialImportBatchSchema>;
export const SocialImportBatchModel: Model<SocialImportBatchDoc> =
  (mongoose.models.SocialImportBatch as Model<SocialImportBatchDoc>) ??
  mongoose.model<SocialImportBatchDoc>('SocialImportBatch', socialImportBatchSchema);

const headingOutlineSchema = new Schema({ level: Number, text: String }, { _id: false });
const seoIssueSchema = new Schema(
  {
    severity: { type: String, enum: ['error', 'warning', 'notice'] },
    field: String,
    message: String,
  },
  { _id: false },
);

const seoAuditSchema = new Schema(
  {
    entityType: { type: String, required: true, enum: ['page', 'program', 'section'] },
    entityId: { type: String, required: true },
    targetKeywords: { type: [String], default: [] },
    wordCount: { type: Number, default: 0 },
    densityMap: { type: Schema.Types.Mixed, default: {} },
    headingOutline: { type: [headingOutlineSchema], default: [] },
    imageAltCoverage: { type: Number, default: 0 },
    internalLinkCount: { type: Number, default: 0 },
    readability: { type: Number, default: 0 },
    issues: { type: [seoIssueSchema], default: [] },
    score: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true },
);

seoAuditSchema.index({ entityType: 1, entityId: 1 }, { unique: true });

export type SeoAuditDoc = InferSchemaType<typeof seoAuditSchema>;
export const SeoAuditModel: Model<SeoAuditDoc> =
  (mongoose.models.SeoAudit as Model<SeoAuditDoc>) ?? mongoose.model<SeoAuditDoc>('SeoAudit', seoAuditSchema);

/**
 * The five verified Trajectory profiles. Seeded once and then editable, so the
 * header, footer and community hub always link to the same curated set.
 */
const socialChannelSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: ['facebook_page', 'facebook_group', 'linkedin', 'instagram', 'whatsapp_group'],
    },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    handle: { type: String, default: '', maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    importable: { type: Boolean, default: false },
    note: { type: String, default: '', maxlength: 280 },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true },
);

socialChannelSchema.index({ order: 1, label: 1 });

export type SocialChannelDoc = InferSchemaType<typeof socialChannelSchema>;
export const SocialChannelModel: Model<SocialChannelDoc> =
  (mongoose.models.SocialChannel as Model<SocialChannelDoc>) ??
  mongoose.model<SocialChannelDoc>('SocialChannel', socialChannelSchema);

/** Singleton document holding the public contact details. */
const siteSettingsSchema = new Schema(
  {
    singleton: { type: String, required: true, unique: true, default: 'site' },
    phoneDisplay: { type: String, required: true, default: '+92 336 2246010' },
    phoneE164: { type: String, required: true, default: '+923362246010' },
    whatsappE164: { type: String, required: true, default: '923362246010' },
    email: { type: String, required: true, default: 'info@trajectorytraining.org' },
  },
  { timestamps: true },
);

export type SiteSettingsDoc = InferSchemaType<typeof siteSettingsSchema>;
export const SiteSettingsModel: Model<SiteSettingsDoc> =
  (mongoose.models.SiteSettings as Model<SiteSettingsDoc>) ??
  mongoose.model<SiteSettingsDoc>('SiteSettings', siteSettingsSchema);
