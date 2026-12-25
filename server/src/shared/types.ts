/**
 * Domain types shared by the Express API, the Next.js renderer and the admin builder.
 * These mirror the Mongoose schemas in `server/src/models` — keep them in sync.
 */

import type { sectionOrder } from './tokens';

export type SectionType = (typeof sectionOrder)[number];

export type PublishStatus = 'draft' | 'published' | 'archived';

export type ProgramTrack = 'teachers' | 'students' | 'schools';
export type ProgramDomain = 'STEM' | 'Robotics' | 'IoT' | 'AI';

export type ContentCategory = 'Teacher Training' | 'Robotics' | 'IoT' | 'STEM' | 'AI';

/** A media record stored in GridFS (or the configured storage adapter). */
export interface MediaAsset {
  id: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
  alt: string;
  caption?: string;
  checksum: string;
  /** WebP derivative id when conversion succeeded, otherwise null. */
  webpId: string | null;
  uploadedBy?: string;
  createdAt: string;
}

export type LinkTarget = { label: string; href: string; external?: boolean };

/** Per-section SEO overrides; anything empty falls back to the page-level meta. */
export interface BlockSeo {
  title?: string;
  metaDescription?: string;
  heading?: string;
  focusKeyword?: string;
  noindex?: boolean;
}

export interface StyleOverrides {
  /** Token names, not raw hex — keeps the palette enforceable. */
  background?: 'navy' | 'royal' | 'teal' | 'white' | 'inherit';
  textColor?: 'navy' | 'royal' | 'teal' | 'white' | 'inherit';
  spacingTop?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  spacingBottom?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  /** Two-column split on desktop, stacked on mobile. */
  layout?: 'full' | 'split' | 'grid';
  /** Only honest anchors get the teal underline treatment. */
  accentRule?: boolean;
}

export interface HeroData {
  eyebrow?: string;
  heading: string;
  subheading?: string;
  primaryCta?: LinkTarget;
  secondaryCta?: LinkTarget;
  /** Grid of short proof points rendered beside the heading. */
  stats?: Array<{ value: string; label: string }>;
  mediaId?: string | null;
}

export interface MissionData {
  heading: string;
  body: string;
  imageId?: string | null;
  points?: string[];
}

export interface TrainingData {
  heading: string;
  body: string;
  imageId?: string | null;
  bullets?: string[];
  cta?: LinkTarget;
  /** Duration chips, e.g. "5 days", "35 contact hours". */
  facts?: Array<{ label: string; value: string }>;
}

export interface TracksData {
  heading: string;
  subheading?: string;
  /** Each card links to a program slug where one exists. */
  tracks?: Array<{
    track: ProgramTrack;
    title: string;
    body: string;
    items?: string[];
    cta?: LinkTarget;
  }>;
}

export interface LabsData {
  heading: string;
  subheading?: string;
  imageId?: string | null;
  items?: Array<{
    domain: ProgramDomain;
    title: string;
    body: string;
    grades?: string;
    equipment?: string[];
  }>;
}

export interface SocialShowcaseData {
  heading: string;
  subheading?: string;
  /** Empty array = pull the latest approved items at render time. */
  items?: Array<{ mediaId?: string | null; caption: string; url?: string; channel?: string; date?: string }>;
  followCta?: LinkTarget;
}

export interface TestimonialsData {
  heading: string;
  subheading?: string;
  /** Empty array = pull featured testimonials from the database. */
  items?: Array<{
    quote: string;
    author: string;
    role: string;
    institution?: string;
    city?: string;
  }>;
}

export interface FaqData {
  heading: string;
  subheading?: string;
  items?: Array<{ question: string; answer: string }>;
}

export interface CtaContactData {
  heading: string;
  body?: string;
  /** Rendered as the inquiry form anchor + WhatsApp button. */
  showForm?: boolean;
  points?: string[];
}

export type SectionData =
  | HeroData
  | MissionData
  | TrainingData
  | TracksData
  | LabsData
  | SocialShowcaseData
  | TestimonialsData
  | FaqData
  | CtaContactData
  | Record<string, unknown>;

export interface SectionBlock {
  /** Stable id so drag-and-drop reordering and rollback stay deterministic. */
  id: string;
  type: SectionType;
  order: number;
  visible: boolean;
  data: SectionData;
  styleOverrides?: StyleOverrides;
  blockSeo?: BlockSeo;
}

export type SchemaType = 'Organization' | 'Course' | 'FAQPage' | 'EducationalOrganization' | 'WebPage';

export interface PageSeo {
  title: string;
  metaDescription: string;
  canonicalUrl?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  ogImageId?: string | null;
  ogImageAlt?: string;
  schemaType: SchemaType;
  noindex?: boolean;
}

export interface Page {
  id: string;
  slug: string;
  title: string;
  status: PublishStatus;
  sections: SectionBlock[];
  seo: PageSeo;
  /** Draft revision pointer used by the one-click rollback. */
  publishedAt?: string | null;
  updatedAt: string;
}

/** A shipped snapshot kept for the builder's rollback list. */
export interface PageVersionSummary {
  id: string;
  revision: number;
  title: string;
  publishedBy: string;
  note: string;
  sectionCount: number;
  createdAt: string;
}

export interface AdminPageSummary {
  id: string;
  slug: string;
  title: string;
  status: PublishStatus;
  revision: number;
  sectionCount: number;
  hasPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

/** What the visual builder edits: the working draft plus enough state to show drift from the last publish. */
export interface AdminPageDetail extends AdminPageSummary {
  sections: SectionBlock[];
  seo: PageSeo;
  hasUnpublishedChanges: boolean;
}

export interface ProgramSeo extends PageSeo {
  schemaType: 'Course';
}

export interface Program {
  id: string;
  slug: string;
  title: string;
  track: ProgramTrack;
  domain: ProgramDomain;
  summary: string;
  /** Structured syllabus units. */
  syllabus: Array<{ title: string; body: string; hours?: number }>;
  outcomes: string[];
  prerequisites?: string[];
  durationWeeks?: number;
  contactHours?: number;
  gradeBand?: string;
  featured?: boolean;
  order?: number;
  status: PublishStatus;
  seo: ProgramSeo;
  updatedAt: string;
}

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  institution?: string;
  city?: string;
  programSlug?: string;
  featured: boolean;
  order: number;
  status: PublishStatus;
}

export type SocialSource = 'facebook_page' | 'facebook_group' | 'linkedin' | 'instagram' | 'whatsapp_group';

export type SocialItemStatus = 'pending' | 'approved' | 'rejected' | 'published';

export interface SocialItem {
  id: string;
  source: SocialSource;
  /** Original permalink — required for attribution, never rewritten. */
  permalink?: string;
  /** The post body exactly as captured; never truncated on the way in. */
  text: string;
  /** Optional editorial heading shown on the site in place of a raw caption. */
  title?: string;
  /** Hand-written summary used for cards and meta descriptions. */
  excerpt?: string;
  postedAt?: string | null;
  mediaIds: string[];
  /** Alt text for the attached image — required whenever mediaIds is non-empty. */
  mediaAlt?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  tags: string[];
  /** Pinned to the top of the public showcase. */
  featured: boolean;
  category?: ContentCategory;
  status: SocialItemStatus;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  /** Detected or manually matched program slug for internal linking. */
  programSlug?: string | null;
  externalUrl?: string | null;
  /** Batch the item was imported with; set on queue reads. */
  batchId?: string;
  createdAt?: string;
}

export interface SocialImportBatch {
  id: string;
  source: SocialSource;
  /** 'json_paste' | 'csv_paste' | 'export_file' | 'manual' */
  method: 'json_paste' | 'csv_paste' | 'export_file' | 'manual';
  importedBy?: string;
  importedAt: string;
  itemCount: number;
  status: 'parsed' | 'needs_review' | 'completed' | 'failed';
  /** Per-row parse errors, so nothing is silently dropped. */
  errors: Array<{ row: number; message: string }>;
  items: SocialItem[];
}

/** Outcome of an import request, so the admin UI can report exactly what happened. */
export interface SocialImportResult {
  batch: SocialImportBatch;
  accepted: number;
  duplicates: number;
  rejected: number;
}

export interface SocialPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** A seeded social profile as stored and edited in the admin. */
export interface SocialChannelSetting {
  id: string;
  key: SocialSource;
  label: string;
  handle: string;
  url: string;
  /** Whether the Phase 4 importer accepts a bulk export for this channel. */
  importable: boolean;
  note: string;
  order: number;
  visible: boolean;
  updatedAt: string;
}

/** Contact details shown in the header, footer and contact page. */
export interface SiteSettings {
  id: string;
  phoneDisplay: string;
  phoneE164: string;
  whatsappE164: string;
  email: string;
  updatedAt: string;
}

export type InquiryStatus = 'new' | 'contacted' | 'scheduled' | 'won' | 'closed';

export interface Inquiry {
  id: string;
  name: string;
  organization?: string;
  role?: string;
  phone: string;
  email?: string;
  programInterest?: string;
  city?: string;
  message: string;
  status: InquiryStatus;
  source?: string;
  createdAt: string;
}

export interface SeoAudit {
  id: string;
  entityType: 'page' | 'program' | 'section';
  entityId: string;
  targetKeywords: string[];
  wordCount: number;
  densityMap: Record<string, number>;
  headingOutline: Array<{ level: number; text: string }>;
  imageAltCoverage: number;
  internalLinkCount: number;
  readability: number;
  issues: Array<{ severity: 'error' | 'warning' | 'notice'; field: string; message: string }>;
  score: number;
  updatedAt: string;
}

export type AdminRole = 'owner' | 'editor' | 'viewer';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  lastLogin?: string | null;
}

/** Off-page authority workspace (Phase 6.3). */
export interface BacklinkRecord {
  id: string;
  targetUrl: string;
  sourceUrl: string;
  sourceDomain: string;
  anchorText?: string;
  /** 'dofollow' | 'nofollow' | 'ugc' | 'sponsored' | 'unknown' */
  rel: string;
  status: 'live' | 'pending' | 'lost' | 'broken';
  outreachStatus: 'not_started' | 'contacted' | 'replied' | 'secured' | 'declined';
  /** Date the outreach was last sent (ISO `YYYY-MM-DD`), or null when no contact has been made. */
  outreachDate?: string | null;
  notes?: string;
  discoveredAt: string;
  lastCheckedAt?: string | null;
}

export interface DirectoryCitation {
  id: string;
  name: string;
  url: string;
  category: 'edtech' | 'stem' | 'schools' | 'business' | 'government';
  status: 'not_listed' | 'submitted' | 'listed' | 'rejected';
  notes?: string;
  updatedAt: string;
}

export interface IndexationNote {
  id: string;
  label: string;
  /** 'gsc' | 'bing' | 'manual' */
  channel: 'gsc' | 'bing' | 'manual';
  status: 'ok' | 'attention' | 'blocked';
  detail: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// On-page analysis (Phase 6.2)
// ---------------------------------------------------------------------------

export type SeoIssueSeverity = 'error' | 'warning' | 'notice';

export interface SeoIssue {
  severity: SeoIssueSeverity;
  field: string;
  message: string;
}

/** Placement and density for one target keyword. */
export interface SeoKeywordStat {
  keyword: string;
  role: 'primary' | 'secondary';
  count: number;
  /** Share of body words, as a percentage rounded to two decimals. */
  density: number;
  inTitle: boolean;
  inDescription: boolean;
  inHeadings: boolean;
  inFirstParagraph: boolean;
}

/** Per-section breakdown so an editor can see which block is pulling the score down. */
export interface SeoSectionAnalysis {
  id: string;
  type: SectionType;
  label: string;
  visible: boolean;
  /** Section heading as it will be emitted, after any block-level SEO override. */
  heading: string;
  headingLevel: 1 | 2 | 3 | null;
  wordCount: number;
  imageCount: number;
  imagesWithAlt: number;
  internalLinkCount: number;
  externalLinkCount: number;
  keywordHits: number;
  blockSeo?: BlockSeo;
  issues: SeoIssue[];
}

export interface SeoLengthCheck {
  value: string;
  length: number;
  target: { min: number; max: number };
  status: 'short' | 'ok' | 'long';
}

/** The deterministic result of scoring one page or program. */
export interface SeoAnalysis {
  entityType: 'page' | 'program';
  entityId: string;
  path: string;
  wordCount: number;
  /** Flesch reading ease, clamped to 0–100. */
  readability: number;
  keywordStats: SeoKeywordStat[];
  headingOutline: Array<{ level: number; text: string }>;
  h1Count: number;
  imageCount: number;
  /** Percentage of images that carry alt text, 0–100. */
  imageAltCoverage: number;
  internalLinkCount: number;
  externalLinkCount: number;
  metaTitle: SeoLengthCheck;
  metaDescription: SeoLengthCheck;
  sections: SeoSectionAnalysis[];
  issues: SeoIssue[];
  score: number;
}

/** What the /admin/seo on-page workspace loads for the selected page. */
export interface SeoPageDetail {
  slug: string;
  path: string;
  title: string;
  status: PublishStatus;
  revision: number;
  updatedAt: string;
  /** Keywords carried over from the last saved audit, so the workspace reopens where it left off. */
  targetKeywords: string[];
  seo: PageSeo;
  analysis: SeoAnalysis;
}

/** A row in the /admin/seo page picker. */
export interface SeoPageListItem {
  entityType: 'page' | 'program';
  slug: string;
  path: string;
  title: string;
  status: PublishStatus;
}

// ---------------------------------------------------------------------------
// Off-page authority workspace (Phase 6.3)
// ---------------------------------------------------------------------------

export interface BacklinkSummary {
  total: number;
  live: number;
  pending: number;
  lost: number;
  broken: number;
  dofollow: number;
  /** Distinct referring domains, the number search engines actually weigh. */
  domains: number;
}

export interface OffPageOverview {
  backlinks: BacklinkRecord[];
  backlinkSummary: BacklinkSummary;
  citations: DirectoryCitation[];
  indexation: IndexationNote[];
}

/** Uniform API envelope so the client never guesses the shape. */
export interface ApiOk<T> {
  ok: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErr {
  ok: false;
  error: { code: string; message: string; fields?: Record<string, string> };
}

export type ApiResult<T> = ApiOk<T> | ApiErr;
