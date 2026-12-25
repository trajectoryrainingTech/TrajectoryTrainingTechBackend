import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { ensureDB } from '../db/connect';
import { AppError } from '../utils/errors';
import {
  SocialChannelModel,
  SocialImportBatchModel,
  SiteSettingsModel,
  type SocialImportBatchDoc,
} from '../models/content';
import { socialChannels, type ContentCategory, type SocialChannelSetting, type SocialImportBatch, type SocialItem, type SiteSettings, type SocialPage, type SocialSource, type SocialItemStatus } from '@trajectory/shared';

/**
 * Social curation service.
 *
 * Posts are imported as a batch (so an import can be reviewed and undone as a unit) and
 * every item lives inside that batch. Reads that cross batches — the queue, the public
 * highlights — go through an aggregation that unwinds `items`, which keeps a single
 * document model while still supporting filters and pagination.
 *
 * There is deliberately no scraping here: an admin pastes a JSON/CSV export the platform
 * actually provides, or types a post by hand.
 */

const SOCIAL_SOURCES: SocialSource[] = [
  'facebook_page',
  'facebook_group',
  'linkedin',
  'instagram',
  'whatsapp_group',
];

// ---------------------------------------------------------------------------
// Normalisation helpers
// ---------------------------------------------------------------------------

const TRACKING_PARAMS = new Set(['fbclid', 'igshid', 'igsh', 'si', 'gclid', 'mc_cid', 'mc_eid']);

/** Make a pasted link absolute and drop the tracking parameters share sheets append. */
export function normalizeUrl(raw: string): string {
  const value = (raw ?? '').trim();
  if (!value) return '';
  let absolute = value;
  if (absolute.startsWith('//')) absolute = `https:${absolute}`;
  else if (!/^https?:\/\//i.test(absolute)) {
    // A bare "example.com/path" from a paste is almost always an https URL.
    if (!/\s/.test(absolute) && absolute.includes('.')) absolute = `https://${absolute}`;
    else return value;
  }
  try {
    const url = new URL(absolute);
    for (const key of [...url.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) url.searchParams.delete(key);
    }
    // Normalise a trailing slash, but never strip the single root slash.
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.replace(/\/+$/, '');
    }
    return url.toString();
  } catch {
    return value;
  }
}

function normalizeHandle(raw: string): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ');
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((entry) => entry.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 12);
  }
  return [];
}

/** Accept the date shapes a Meta/LinkedIn/Instagram export actually uses. */
function parseDate(raw: unknown): Date | null {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const value = String(raw ?? '').trim();
  if (!value) return null;
  // Meta exports use "2024-05-01T09:30:00+0000"; Date handles the ISO variant.
  const direct = new Date(value);
  if (!Number.isNaN(direct.getTime())) return direct;
  const epoch = Number(value);
  if (Number.isFinite(epoch) && epoch > 0) {
    // Seconds vs milliseconds — anything under ~1e12 is seconds.
    return new Date(epoch < 1_000_000_000_000 ? epoch * 1000 : epoch);
  }
  return null;
}

/** Identity for de-duplication: the permalink wins, otherwise the first 200 chars of text. */
export function dedupeKeyFor(source: SocialSource, permalink: string, text: string): string {
  const basis = permalink
    ? permalink.toLowerCase()
    : text.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 200);
  return `${source}::${basis}`;
}

// ---------------------------------------------------------------------------
// Paste parsing (JSON and CSV) — never scraping
// ---------------------------------------------------------------------------

const HEADER_ALIASES: Record<string, string> = {
  text: 'text',
  message: 'text',
  caption: 'text',
  description: 'text',
  content: 'text',
  body: 'text',
  post: 'text',
  title: 'title',
  headline: 'title',
  permalink: 'permalink',
  url: 'permalink',
  link: 'permalink',
  posturl: 'permalink',
  post_url: 'permalink',
  link_url: 'permalink',
  postedat: 'postedAt',
  date: 'postedAt',
  datetime: 'postedAt',
  timestamp: 'postedAt',
  created_time: 'postedAt',
  created_at: 'postedAt',
  time: 'postedAt',
  alt: 'mediaAlt',
  alttext: 'mediaAlt',
  mediaalt: 'mediaAlt',
  tags: 'tags',
  category: 'category',
  cta: 'ctaUrl',
  ctaurl: 'ctaUrl',
  ctalabel: 'ctaLabel',
  excerpt: 'excerpt',
  summary: 'excerpt',
};

function canonicalHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** RFC-4180-ish CSV parse: quoted fields, escaped quotes, CRLF or LF. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') inQuotes = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((cell) => cell.trim().length > 0));
}

/** Parse a pasted payload into row-indexed records. Throws only when nothing can be read. */
export function parsePastedRecords(
  raw: string,
  method: 'json_paste' | 'csv_paste' | 'export_file',
): Array<{ row: number; record: Record<string, unknown> }> {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) throw AppError.badRequest('Paste the export content before importing');

  if (method === 'csv_paste') {
    const matrix = parseCsv(trimmed);
    if (matrix.length < 2) {
      throw AppError.badRequest('The CSV needs a header row and at least one post');
    }
    const header = (matrix[0] ?? []).map(canonicalHeader);
    return matrix.slice(1).map((cells, index) => {
      const record: Record<string, unknown> = {};
      header.forEach((key, column) => {
        const canonical = HEADER_ALIASES[key] ?? key;
        record[canonical] = cells[column] ?? '';
      });
      // Row numbers are 1-based against the original file, header included.
      return { row: index + 2, record };
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw AppError.badRequest('That JSON could not be parsed — check for a missing comma or quote');
  }

  const rows = extractArray(parsed);
  if (rows.length === 0) {
    throw AppError.badRequest('No posts were found in that JSON payload');
  }
  return rows.map((record, index) => ({ row: index + 1, record: unwrapRecord(record) }));
}

function extractArray(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const object = parsed as Record<string, unknown>;
    for (const key of ['items', 'posts', 'data', 'media', 'statuses', 'entries']) {
      if (Array.isArray(object[key])) return object[key] as unknown[];
    }
    return [object];
  }
  return [];
}

/** Meta and Instagram wrap each post; promote the inner node so field aliases line up. */
function unwrapRecord(record: unknown): Record<string, unknown> {
  if (!record || typeof record !== 'object') return { text: String(record ?? '') };
  const object = record as Record<string, unknown>;
  for (const key of ['node', 'post', 'data']) {
    const nested = object[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return { ...object, ...(nested as Record<string, unknown>) };
    }
  }
  return object;
}

// ---------------------------------------------------------------------------
// Candidate normalisation + validation
// ---------------------------------------------------------------------------

interface Candidate {
  source: SocialSource;
  permalink: string;
  dedupeKey: string;
  text: string;
  title: string;
  excerpt: string;
  postedAt: Date | null;
  mediaAlt: string;
  ctaLabel: string;
  ctaUrl: string;
  tags: string[];
  featured: boolean;
  category: ContentCategory | null;
  programSlug: string;
  externalUrl: string;
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

const CATEGORIES: ContentCategory[] = ['Teacher Training', 'Robotics', 'IoT', 'STEM', 'AI'];

function normalizeCategory(raw: unknown): ContentCategory | null {
  const value = String(raw ?? '').trim().toLowerCase();
  if (!value) return null;
  const match = CATEGORIES.find((entry) => entry.toLowerCase() === value);
  return match ?? null;
}

/** Rewrite arbitrary export keys onto the canonical field names the alias table defines. */
export function canonicalizeKeys(record: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    const canonical = HEADER_ALIASES[canonicalHeader(key)] ?? canonicalHeader(key);
    if (output[canonical] === undefined || output[canonical] === '') output[canonical] = value;
  }
  return output;
}

function normalizeCandidate(
  source: SocialSource,
  record: Record<string, unknown>,
): { candidate?: Candidate; error?: string } {
  const canonical = canonicalizeKeys(record);
  const permalink = normalizeUrl(firstString(canonical, ['permalink']));
  // Instagram's export puts the caption in `title`; treat it as body text when no other text exists.
  const text = firstString(canonical, ['text']) || firstString(canonical, ['title']);

  if (text.length < 5) {
    // A post that is only a link is still usable: the permalink becomes the body.
    if (permalink) return buildCandidate(source, { text: permalink, permalink, record: canonical });
    return { error: 'No caption or text was found in this row' };
  }
  if (text.length > 5000) {
    return { error: 'That caption is longer than 5000 characters — trim it before importing' };
  }
  return buildCandidate(source, { text, permalink, record: canonical });
}

function buildCandidate(
  source: SocialSource,
  input: { text: string; permalink: string; record: Record<string, unknown> },
): { candidate: Candidate } {
  const { text, permalink, record } = input;
  return {
    candidate: {
      source,
      permalink,
      dedupeKey: dedupeKeyFor(source, permalink, text),
      text,
      title: firstString(record, ['title']),
      excerpt: firstString(record, ['excerpt']),
      postedAt: parseDate(record.postedAt),
      mediaAlt: firstString(record, ['mediaAlt']),
      ctaLabel: firstString(record, ['ctaLabel']),
      ctaUrl: normalizeUrl(firstString(record, ['ctaUrl'])),
      tags: parseTags(record.tags),
      featured: record.featured === true || String(record.featured ?? '').toLowerCase() === 'true',
      category: normalizeCategory(record.category),
      programSlug: firstString(record, ['programSlug']),
      externalUrl: normalizeUrl(firstString(record, ['externalUrl'])),
    },
  };
}

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------

interface LeanSubItem {
  _id: unknown;
  source: string;
  permalink?: string;
  dedupeKey?: string;
  text: string;
  title?: string;
  excerpt?: string;
  postedAt?: Date | null;
  mediaIds?: string[];
  mediaAlt?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  tags?: string[];
  featured?: boolean;
  category?: string | null;
  status: string;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  programSlug?: string | null;
  externalUrl?: string | null;
  createdAt?: Date;
}

function isoOrNull(value: Date | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null;
}

export function toSocialItem(item: LeanSubItem, batchId?: string): SocialItem {
  return {
    id: String(item._id),
    source: item.source as SocialSource,
    permalink: item.permalink || undefined,
    text: item.text,
    title: item.title || undefined,
    excerpt: item.excerpt || undefined,
    postedAt: isoOrNull(item.postedAt),
    mediaIds: item.mediaIds ?? [],
    mediaAlt: item.mediaAlt || undefined,
    ctaLabel: item.ctaLabel || undefined,
    ctaUrl: item.ctaUrl || undefined,
    tags: item.tags ?? [],
    featured: Boolean(item.featured),
    category: (item.category as ContentCategory | null) ?? undefined,
    status: item.status as SocialItemStatus,
    reviewedBy: item.reviewedBy ?? null,
    reviewedAt: isoOrNull(item.reviewedAt),
    programSlug: item.programSlug ?? null,
    externalUrl: item.externalUrl ?? null,
    ...(batchId ? { batchId } : {}),
  };
}

function toBatch(doc: {
  _id: unknown;
  source: string;
  method: string;
  importedBy?: string;
  createdAt?: Date;
  items?: LeanSubItem[];
  status: string;
  parseErrors?: Array<{ row?: number | null; message?: string | null }>;
}): SocialImportBatch {
  const items = (doc.items ?? []).map((item) => toSocialItem(item, String(doc._id)));
  return {
    id: String(doc._id),
    source: doc.source as SocialSource,
    method: doc.method as SocialImportBatch['method'],
    importedBy: doc.importedBy,
    importedAt: isoOrNull(doc.createdAt) ?? new Date().toISOString(),
    itemCount: items.length,
    status: doc.status as SocialImportBatch['status'],
    errors: (doc.parseErrors ?? []).map((entry) => ({ row: entry.row ?? 0, message: entry.message ?? '' })),
    items,
  };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface ImportInput {
  source: SocialSource;
  method: 'json_paste' | 'csv_paste' | 'export_file' | 'manual';
  raw?: string;
  items?: Array<Record<string, unknown>>;
}

export async function createImportBatch(
  input: ImportInput,
  actorEmail: string,
): Promise<{ batch: SocialImportBatch; accepted: number; duplicates: number; rejected: number }> {
  await ensureDB();

  const errors: Array<{ row: number; message: string }> = [];
  const records: Array<{ row: number; record: Record<string, unknown> }> = [];

  if (input.raw) {
    if (input.method === 'manual') {
      throw AppError.badRequest('Manual entries are submitted as structured items, not raw text');
    }
    records.push(...parsePastedRecords(input.raw, input.method));
  }

  if (input.items) {
    input.items.forEach((record, index) => records.push({ row: index + 1, record }));
  }

  if (records.length === 0) {
    throw AppError.badRequest('Nothing to import — paste an export or add a post first');
  }
  if (records.length > 500) {
    throw AppError.badRequest('That is more than 500 posts. Split the export and import it in parts');
  }

  const candidates: Candidate[] = [];
  for (const { row, record } of records) {
    const { candidate, error } = normalizeCandidate(input.source, record);
    if (error || !candidate) {
      errors.push({ row, message: error ?? 'This row could not be read' });
      continue;
    }
    candidates.push(candidate);
  }

  // Drop anything already imported, then drop repeats inside this same payload.
  const keys = candidates.map((candidate) => candidate.dedupeKey);
  const existing = keys.length
    ? await SocialImportBatchModel.find({ 'items.dedupeKey': { $in: keys } })
        .select('items.dedupeKey')
        .lean<Array<{ items?: Array<{ dedupeKey?: string }> }>>()
    : [];
  const seen = new Set<string>();
  for (const batch of existing) {
    for (const item of batch.items ?? []) {
      if (item.dedupeKey) seen.add(item.dedupeKey);
    }
  }

  let duplicates = 0;
  const fresh: Candidate[] = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.dedupeKey)) {
      duplicates += 1;
      continue;
    }
    seen.add(candidate.dedupeKey);
    fresh.push(candidate);
  }

  if (fresh.length === 0 && errors.length === 0) {
    throw AppError.badRequest('Every post in that payload has already been imported');
  }

  const items = fresh.map((candidate) => ({
    source: candidate.source,
    permalink: candidate.permalink,
    dedupeKey: candidate.dedupeKey,
    text: candidate.text,
    title: candidate.title,
    excerpt: candidate.excerpt,
    postedAt: candidate.postedAt,
    mediaAlt: candidate.mediaAlt,
    ctaLabel: candidate.ctaLabel,
    ctaUrl: candidate.ctaUrl,
    tags: candidate.tags,
    featured: candidate.featured,
    category: candidate.category,
    programSlug: candidate.programSlug || null,
    externalUrl: candidate.externalUrl || null,
    status: 'pending' as const,
  }));

  const created = await SocialImportBatchModel.create({
    source: input.source,
    method: input.method,
    importedBy: actorEmail,
    itemCount: items.length,
    status: items.length > 0 ? 'needs_review' : 'failed',
    parseErrors: errors,
    items,
  });

  logger.info(
    { batchId: String(created._id), source: input.source, accepted: items.length, duplicates, rejected: errors.length },
    'Social import stored',
  );

  return {
    batch: toBatch(created.toObject()),
    accepted: items.length,
    duplicates,
    rejected: errors.length,
  };
}

// ---------------------------------------------------------------------------
// Queue reads
// ---------------------------------------------------------------------------

export interface QueueQuery {
  status?: SocialItemStatus;
  platform?: SocialSource;
  category?: ContentCategory;
  search?: string;
  page?: number;
  pageSize?: number;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildItemMatch(query: QueueQuery): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  if (query.status) match['items.status'] = query.status;
  if (query.platform) match['items.source'] = query.platform;
  if (query.category) match['items.category'] = query.category;
  if (query.search) match['items.text'] = { $regex: escapeRegex(query.search), $options: 'i' };
  return match;
}

const QUEUE_PROJECTION = {
  _id: 0,
  id: { $toString: '$items._id' },
  batchId: { $toString: '$_id' },
  source: '$items.source',
  permalink: '$items.permalink',
  text: '$items.text',
  title: '$items.title',
  excerpt: '$items.excerpt',
  postedAt: '$items.postedAt',
  mediaIds: '$items.mediaIds',
  mediaAlt: '$items.mediaAlt',
  ctaLabel: '$items.ctaLabel',
  ctaUrl: '$items.ctaUrl',
  tags: '$items.tags',
  featured: '$items.featured',
  category: '$items.category',
  status: '$items.status',
  reviewedBy: '$items.reviewedBy',
  reviewedAt: '$items.reviewedAt',
  programSlug: '$items.programSlug',
  externalUrl: '$items.externalUrl',
  createdAt: '$items.createdAt',
} as const;

interface QueueRow extends LeanSubItem {
  id: string;
  batchId: string;
}

export async function listQueue(query: QueueQuery): Promise<SocialPage<SocialItem>> {
  await ensureDB();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(Math.max(1, query.pageSize ?? 20), 100);
  const itemMatch = buildItemMatch(query);

  const pipeline: mongoose.PipelineStage[] = [
    ...(Object.keys(itemMatch).length ? [{ $match: itemMatch }] : []),
    { $unwind: '$items' },
    ...(Object.keys(itemMatch).length ? [{ $match: itemMatch }] : []),
    // Featured first, then newest; the id keeps the order stable across pages.
    { $sort: { 'items.featured': -1, 'items.postedAt': -1, 'items._id': -1 } },
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize },
    { $project: QUEUE_PROJECTION },
  ];

  const countPipeline: mongoose.PipelineStage[] = [
    { $unwind: '$items' },
    ...(Object.keys(itemMatch).length ? [{ $match: itemMatch }] : []),
    { $count: 'total' },
  ];

  const [rows, countResult] = await Promise.all([
    SocialImportBatchModel.aggregate<QueueRow>(pipeline),
    SocialImportBatchModel.aggregate<{ total: number }>(countPipeline),
  ]);

  return {
    items: rows.map((row) => toSocialItem(row, row.batchId)),
    total: countResult[0]?.total ?? 0,
    page,
    pageSize,
  };
}

export async function queueCounts(): Promise<Record<SocialItemStatus | 'all', number>> {
  await ensureDB();
  const grouped = await SocialImportBatchModel.aggregate<{ _id: string; count: number }>([
    { $unwind: '$items' },
    { $group: { _id: '$items.status', count: { $sum: 1 } } },
  ]);
  const counts: Record<SocialItemStatus | 'all', number> = {
    pending: 0,
    approved: 0,
    rejected: 0,
    published: 0,
    all: 0,
  };
  for (const entry of grouped) {
    const key = entry._id as SocialItemStatus;
    if (key in counts) counts[key] = entry.count;
    counts.all += entry.count;
  }
  return counts;
}

/** Published items only, for the public community hub. */
export async function listHighlights(query: {
  category?: ContentCategory;
  source?: SocialSource;
  page?: number;
  pageSize?: number;
}): Promise<SocialPage<SocialItem>> {
  return listQueue({
    ...query,
    status: 'published',
  });
}

// ---------------------------------------------------------------------------
// Item mutations
// ---------------------------------------------------------------------------

async function loadBatchWithItem(id: string) {
  if (!mongoose.isValidObjectId(id)) throw AppError.notFound('That post does not exist');
  const batch = await SocialImportBatchModel.findOne({ 'items._id': id });
  if (!batch) throw AppError.notFound('That post does not exist');
  const item = batch.items.find((entry) => String(entry._id) === id);
  if (!item) throw AppError.notFound('That post does not exist');
  return { batch, item };
}

export interface ItemPatch {
  title?: string;
  text?: string;
  excerpt?: string;
  permalink?: string;
  category?: ContentCategory | null;
  tags?: string[];
  featured?: boolean;
  programSlug?: string;
  externalUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  mediaIds?: string[];
  mediaAlt?: string;
  postedAt?: string;
}

export async function updateItem(id: string, patch: ItemPatch, actorEmail: string): Promise<SocialItem> {
  await ensureDB();
  const { batch, item } = await loadBatchWithItem(id);

  if (patch.title !== undefined) item.title = patch.title.slice(0, 140);
  if (patch.text !== undefined) item.text = patch.text;
  if (patch.excerpt !== undefined) item.excerpt = patch.excerpt.slice(0, 400);
  if (patch.permalink !== undefined) item.permalink = normalizeUrl(patch.permalink);
  if (patch.category !== undefined) item.category = patch.category ?? null;
  if (patch.tags !== undefined) item.tags = patch.tags;
  if (patch.featured !== undefined) item.featured = patch.featured;
  if (patch.programSlug !== undefined) item.programSlug = patch.programSlug || null;
  if (patch.externalUrl !== undefined) item.externalUrl = normalizeUrl(patch.externalUrl) || null;
  if (patch.ctaLabel !== undefined) item.ctaLabel = patch.ctaLabel.slice(0, 60);
  if (patch.ctaUrl !== undefined) item.ctaUrl = normalizeUrl(patch.ctaUrl) || '';
  if (patch.mediaIds !== undefined) item.mediaIds = patch.mediaIds;
  if (patch.mediaAlt !== undefined) item.mediaAlt = patch.mediaAlt.slice(0, 200);
  if (patch.postedAt !== undefined) item.postedAt = parseDate(patch.postedAt);

  // An attached image without alt text is not publishable, so it is rejected here.
  if ((item.mediaIds ?? []).length > 0 && !(item.mediaAlt ?? '').trim()) {
    throw AppError.badRequest('Describe the attached image before saving', {
      mediaAlt: 'Alt text is required when an image is attached',
    });
  }

  // Identity follows the permalink/text, so recompute it after an edit.
  item.dedupeKey = dedupeKeyFor(item.source as SocialSource, item.permalink ?? '', item.text);
  item.reviewedBy = actorEmail;
  item.reviewedAt = new Date();

  await batch.save();
  return toSocialItem(item.toObject() as LeanSubItem);
}

export async function setItemStatus(
  id: string,
  status: SocialItemStatus,
  actorEmail: string,
): Promise<SocialItem> {
  await ensureDB();
  const { batch, item } = await loadBatchWithItem(id);

  if (status === 'published') {
    if (item.status !== 'approved' && item.status !== 'published') {
      throw AppError.badRequest('Approve this post before publishing it to the site');
    }
    if (!item.category) {
      throw AppError.badRequest('Choose a category before publishing — it drives the community filters');
    }
  }

  item.status = status;
  item.reviewedBy = actorEmail;
  item.reviewedAt = new Date();
  await batch.save();

  if (status === 'published') {
    await triggerRevalidate(['/', '/community']);
  }
  if (status === 'approved') {
    // No public change yet; nothing to revalidate.
    logger.debug({ id }, 'Post approved');
  }
  return toSocialItem(item.toObject() as LeanSubItem);
}

export async function deleteItem(id: string, actorEmail: string): Promise<{ id: string; deleted: true }> {
  await ensureDB();
  if (!mongoose.isValidObjectId(id)) throw AppError.notFound('That post does not exist');
  const result = await SocialImportBatchModel.updateOne(
    { 'items._id': id },
    { $pull: { items: { _id: new mongoose.Types.ObjectId(id) } } },
  );
  if (result.matchedCount === 0) throw AppError.notFound('That post does not exist');
  // Empty batches are noise in the audit trail; drop them once their last item is gone.
  await SocialImportBatchModel.deleteMany({ items: { $size: 0 }, importedBy: { $ne: '' } });
  logger.info({ id, actorEmail }, 'Social post deleted');
  return { id, deleted: true };
}

// ---------------------------------------------------------------------------
// Channels + site settings
// ---------------------------------------------------------------------------

export async function listChannels(): Promise<SocialChannelSetting[]> {
  await ensureDB();
  const docs = await SocialChannelModel.find().sort({ order: 1, label: 1 }).lean<
    Array<{
      _id: unknown;
      key: string;
      label: string;
      handle: string;
      url: string;
      importable: boolean;
      note: string;
      order: number;
      visible: boolean;
      updatedAt: Date;
    }>
  >();
  return docs.map((doc) => ({
    id: String(doc._id),
    key: doc.key as SocialSource,
    label: doc.label,
    handle: doc.handle,
    url: doc.url,
    importable: Boolean(doc.importable),
    note: doc.note,
    order: doc.order,
    visible: Boolean(doc.visible),
    updatedAt: isoOrNull(doc.updatedAt) ?? '',
  }));
}

/** Public read: visible channels only, in display order. */
export async function listPublicChannels(): Promise<SocialChannelSetting[]> {
  const channels = await listChannels();
  return channels.filter((channel) => channel.visible);
}

export async function updateChannel(
  key: SocialSource,
  patch: Record<string, unknown>,
): Promise<SocialChannelSetting> {
  await ensureDB();
  const doc = await SocialChannelModel.findOne({ key });
  if (!doc) throw AppError.notFound('That channel is not configured');

  if (typeof patch.label === 'string') doc.label = patch.label;
  if (typeof patch.handle === 'string') doc.handle = normalizeHandle(patch.handle);
  if (typeof patch.url === 'string') doc.url = normalizeUrl(patch.url);
  if (typeof patch.note === 'string') doc.note = patch.note;
  if (typeof patch.visible === 'boolean') doc.visible = patch.visible;
  if (typeof patch.order === 'number') doc.order = patch.order;
  await doc.save();

  const [mapped] = (await listChannels()).filter((channel) => channel.key === key);
  if (!mapped) throw AppError.notFound('That channel is not configured');
  return mapped;
}

/** Idempotent: inserts the five verified profiles if the collection is empty of a key. */
export async function seedSocialChannels(): Promise<number> {
  await ensureDB();
  let inserted = 0;
  for (const [index, channel] of socialChannels.entries()) {
    const existing = await SocialChannelModel.findOne({ key: channel.key });
    if (existing) continue;
    await SocialChannelModel.create({
      key: channel.key,
      label: channel.label,
      handle: channel.handle,
      url: normalizeUrl(channel.url),
      importable: channel.importable,
      note: channel.note,
      order: index,
      visible: true,
    });
    inserted += 1;
  }
  return inserted;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  await ensureDB();
  const doc = await SiteSettingsModel.findOne({ singleton: 'site' });
  if (!doc) {
    const created = await SiteSettingsModel.create({ singleton: 'site' });
    return mapSiteSettings(created.toObject());
  }
  return mapSiteSettings(doc.toObject());
}

function mapSiteSettings(doc: {
  _id: unknown;
  phoneDisplay: string;
  phoneE164: string;
  whatsappE164: string;
  email: string;
  updatedAt?: Date;
}): SiteSettings {
  return {
    id: String(doc._id),
    phoneDisplay: doc.phoneDisplay,
    phoneE164: doc.phoneE164,
    whatsappE164: doc.whatsappE164,
    email: doc.email,
    updatedAt: isoOrNull(doc.updatedAt) ?? '',
  };
}

export async function updateSiteSettings(input: {
  phoneDisplay: string;
  phoneE164: string;
  whatsappE164: string;
  email: string;
}): Promise<SiteSettings> {
  await ensureDB();
  const doc = await SiteSettingsModel.findOneAndUpdate(
    { singleton: 'site' },
    { $set: input },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return mapSiteSettings(doc.toObject());
}

// ---------------------------------------------------------------------------
// On-demand revalidation (optional)
// ---------------------------------------------------------------------------

/**
 * Best-effort ping to the Next.js revalidate route. Publishing must succeed even if the
 * client is mid-deploy, so a failure here is logged, never thrown.
 */
export async function triggerRevalidate(paths: string[]): Promise<void> {
  if (!env.REVALIDATE_URL || !env.REVALIDATE_SECRET) return;
  try {
    const response = await fetch(env.REVALIDATE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-revalidate-secret': env.REVALIDATE_SECRET,
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      logger.warn({ status: response.status, paths }, 'Revalidation hook rejected the request');
    }
  } catch (error) {
    logger.warn({ err: error, paths }, 'Revalidation hook could not be reached');
  }
}

export { SOCIAL_SOURCES };
export type { SocialImportBatchDoc };
