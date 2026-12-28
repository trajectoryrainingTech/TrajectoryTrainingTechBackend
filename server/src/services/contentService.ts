import { ensureDB } from '../db/connect';
import { PageModel, PageVersionModel } from '../models/content';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';
import type {
  AdminPageDetail,
  AdminPageSummary,
  PageSeo,
  PageVersionSummary,
  PublishStatus,
  SectionBlock,
} from '@trajectory/shared';

/**
 * Page content service.
 *
 * The stored document is always the *working draft*; the `published` sub-document is the
 * last thing visitors saw. Publishing copies draft → published and appends an immutable
 * row to PageVersion so a rollback has something concrete to restore.
 */

/** Trim every string in a nested payload; editors paste copy with trailing spaces constantly. */
function deepTrim<T>(value: T): T {
  if (typeof value === 'string') return value.trim() as unknown as T;
  if (Array.isArray(value)) return value.map((entry) => deepTrim(entry)) as unknown as T;
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      output[key] = deepTrim(entry);
    }
    return output as unknown as T;
  }
  return value;
}

/**
 * A section as it arrives in a draft write: everything a SectionBlock carries, but the
 * client may omit `id` for a block it just added, or `data` for an empty block.
 * `normalizeSections` fills both in before the value becomes a SectionBlock.
 */
export type DraftSection = Omit<SectionBlock, 'id' | 'data'> & {
  id?: string;
  data?: SectionBlock['data'];
};

/**
 * Reassign `order` from array position (the array *is* the order the client dragged into),
 * assign a stable id to any section that arrived without one, repair duplicate ids, and
 * normalise booleans so a malformed payload cannot produce a page that renders sections
 * twice or in a random sequence.
 */
export function normalizeSections(input: DraftSection[]): SectionBlock[] {
  const seen = new Set<string>();
  return input.map((section, index) => {
    const base = (section.id ?? '').trim() || `${section.type}-${index}`;
    let id = base;
    let suffix = 1;
    while (seen.has(id)) id = `${base}-${suffix++}`;
    seen.add(id);
    const trimmed = deepTrim(section);
    return {
      ...trimmed,
      id,
      order: index,
      visible: trimmed.visible !== false,
      data: trimmed.data ?? {},
    };
  });
}

interface LeanPage {
  _id: unknown;
  slug: string;
  title: string;
  status: string;
  revision: number;
  sections?: SectionBlock[];
  seo: PageSeo;
  published?: { revision?: number } | null;
  publishedAt?: Date | null;
  updatedAt?: Date;
}

function iso(value: Date | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null;
}

function toSummary(doc: LeanPage): AdminPageSummary {
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    status: doc.status as PublishStatus,
    revision: doc.revision,
    sectionCount: doc.sections?.length ?? 0,
    hasPublished: Boolean(doc.published),
    publishedAt: iso(doc.publishedAt),
    updatedAt: iso(doc.updatedAt) ?? '',
  };
}

function toDetail(doc: LeanPage): AdminPageDetail {
  const updatedAt = doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
  const publishedAt = doc.publishedAt ? new Date(doc.publishedAt).getTime() : 0;
  return {
    ...toSummary(doc),
    sections: normalizeSections(doc.sections ?? []),
    seo: doc.seo,
    // Anything saved after the last publish is, by definition, not live yet.
    hasUnpublishedChanges: !doc.published || updatedAt > publishedAt,
  };
}

export async function listPages(): Promise<AdminPageSummary[]> {
  await ensureDB();
  const docs = await PageModel.find()
    .sort({ slug: 1 })
    .lean<LeanPage[]>();
  return docs.map(toSummary);
}

export async function getPageDetail(slug: string): Promise<AdminPageDetail> {
  await ensureDB();
  const doc = await PageModel.findOne({ slug: slug.toLowerCase() }).lean<LeanPage | null>();
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);
  return toDetail(doc);
}

export interface DraftPatch {
  revision?: number;
  title?: string;
  status?: PublishStatus;
  sections?: DraftSection[];
  seo?: Partial<PageSeo>;
}

/**
 * Save the working draft. A caller that supplies `revision` opts into optimistic
 * concurrency: if someone else saved in the meantime the write is rejected rather
 * than silently discarding their work.
 */
export async function updatePageDraft(
  slug: string,
  patch: DraftPatch,
): Promise<AdminPageDetail> {
  await ensureDB();
  const doc = await PageModel.findOne({ slug: slug.toLowerCase() });
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);

  if (typeof patch.revision === 'number' && patch.revision !== doc.revision) {
    throw AppError.conflict(
      'This page was changed in another tab or by another editor. Reload before saving.',
    );
  }

  if (patch.title !== undefined) doc.title = patch.title;
  if (patch.status !== undefined) doc.status = patch.status;
  if (patch.sections !== undefined) doc.set('sections', normalizeSections(patch.sections));
  if (patch.seo !== undefined) {
    doc.set('seo', { ...doc.toObject().seo, ...deepTrim(patch.seo) });
  }
  doc.revision = doc.revision + 1;

  await doc.save();
  return toDetail(doc.toObject() as LeanPage);
}

export interface PublishResult {
  page: AdminPageDetail;
  version: PageVersionSummary;
}

/**
 * Ship the current draft. The snapshot is appended to the version history first, so a
 * failure to record history never leaves a publish that cannot be rolled back.
 */
export async function publishPage(slug: string, actor: string, note = ''): Promise<PublishResult> {
  await ensureDB();
  const doc = await PageModel.findOne({ slug: slug.toLowerCase() });
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);

  const sections = normalizeSections(doc.toObject().sections as SectionBlock[]);
  const seo = doc.toObject().seo as PageSeo;

  if (sections.length === 0) {
    throw AppError.badRequest('Add at least one section before publishing this page');
  }

  const publishedAt = new Date();
  const nextRevision = doc.revision + 1;

  const version = await PageVersionModel.create({
    pageId: doc._id,
    slug: doc.slug,
    revision: nextRevision,
    title: doc.title,
    sections,
    seo,
    publishedBy: actor,
    note: note || `Published revision ${nextRevision}`,
  });

  doc.set('sections', sections);
  doc.set('published', { title: doc.title, sections, seo, revision: nextRevision, publishedAt });
  doc.status = 'published';
  doc.publishedAt = publishedAt;
  doc.revision = nextRevision;
  await doc.save();

  logger.info({ slug: doc.slug, revision: nextRevision, actor }, 'Page published');

  return {
    page: toDetail(doc.toObject() as LeanPage),
    version: {
      id: String(version._id),
      revision: version.revision,
      title: version.title,
      publishedBy: version.publishedBy,
      note: version.note,
      sectionCount: version.sections.length,
      createdAt: (version.createdAt as Date).toISOString(),
    },
  };
}

/** Put an earlier shipped snapshot back into the draft — the edit is not live until re-published. */
export async function rollbackToVersion(
  slug: string,
  versionId: string,
): Promise<AdminPageDetail> {
  await ensureDB();
  const doc = await PageModel.findOne({ slug: slug.toLowerCase() });
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);

  const version = await PageVersionModel.findOne({ _id: versionId, slug: doc.slug });
  if (!version) throw AppError.notFound('That version is not part of this page history');

  doc.title = version.title;
  doc.set('sections', normalizeSections(version.toObject().sections as SectionBlock[]));
  doc.set('seo', version.toObject().seo);
  doc.revision = doc.revision + 1;
  await doc.save();

  logger.info({ slug: doc.slug, fromVersion: versionId, actor: 'rollback' }, 'Draft restored from version');
  return toDetail(doc.toObject() as LeanPage);
}

/** Throw away local edits and reload the last shipped snapshot into the draft. */
export async function discardDraftToPublished(slug: string): Promise<AdminPageDetail> {
  await ensureDB();
  const doc = await PageModel.findOne({ slug: slug.toLowerCase() });
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);
  const snapshot = doc.toObject().published;
  if (!snapshot) throw AppError.badRequest('This page has never been published, so there is nothing to discard to');

  doc.title = snapshot.title;
  doc.set('sections', normalizeSections(snapshot.sections as SectionBlock[]));
  doc.set('seo', snapshot.seo);
  doc.revision = doc.revision + 1;
  await doc.save();
  return toDetail(doc.toObject() as LeanPage);
}

export async function listVersions(slug: string): Promise<PageVersionSummary[]> {
  await ensureDB();
  const docs = await PageVersionModel.find({ slug: slug.toLowerCase() })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean<
      Array<{
        _id: unknown;
        revision: number;
        title: string;
        publishedBy: string;
        note: string;
        sections?: unknown[];
        createdAt: Date;
      }>
    >();
  return docs.map((doc) => ({
    id: String(doc._id),
    revision: doc.revision,
    title: doc.title,
    publishedBy: doc.publishedBy,
    note: doc.note,
    sectionCount: doc.sections?.length ?? 0,
    createdAt: new Date(doc.createdAt).toISOString(),
  }));
}
