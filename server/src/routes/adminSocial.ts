import { Router } from 'express';
import { asyncHandler, clientIp } from '../utils/http';
import { AppError } from '../utils/errors';
import { parseOrThrow } from '../middleware/errorHandler';
import { authenticate, requireCsrf, requireEditor } from '../middleware/auth';
import { recordAudit } from '../services/authService';
import {
  createImportBatch,
  deleteItem,
  getSiteSettings,
  listChannels,
  listQueue,
  queueCounts,
  setItemStatus,
  updateChannel,
  updateItem,
  updateSiteSettings,
} from '../services/socialService';
import {
  categorySchema,
  importBatchSchema,
  siteSettingsSchema,
  socialChannelUpdateSchema,
  socialItemUpdateSchema,
  socialSourceSchema,
  type ContentCategory,
  type SocialItemStatus,
  type SocialSource,
} from '@trajectory/shared';

/**
 * Social curation API. Every route here requires an authenticated admin; writes also
 * require the editor role and a CSRF token, and each mutation is written to the audit log.
 *
 * Ingestion is paste-only by design: an admin supplies a JSON/CSV export or types a post.
 * There is no scraping endpoint because none of these platforms offer one that survives a
 * layout change.
 */
export const adminSocialRouter = Router();

adminSocialRouter.use(authenticate);

const STATUSES: SocialItemStatus[] = ['pending', 'approved', 'rejected', 'published'];

function asStatus(raw: unknown): SocialItemStatus | undefined {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return STATUSES.includes(value as SocialItemStatus) ? (value as SocialItemStatus) : undefined;
}

function asPlatform(raw: unknown): SocialSource | undefined {
  const parsed = socialSourceSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function asCategory(raw: unknown): ContentCategory | undefined {
  const parsed = categorySchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function asPage(raw: unknown): number | undefined {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
}

function auditMeta(req: Parameters<typeof clientIp>[0]) {
  return { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' };
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

adminSocialRouter.post(
  '/import',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(
      importBatchSchema,
      req.body,
      'That import payload could not be read',
    );
    const result = await createImportBatch(
      { source: input.source, method: input.method, raw: input.raw, items: input.items },
      req.admin!.email,
    );
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'social.import',
      entityType: 'social_batch',
      entityId: result.batch.id,
      meta: auditMeta(req),
      detail: {
        source: input.source,
        method: input.method,
        accepted: result.accepted,
        duplicates: result.duplicates,
        rejected: result.rejected,
      },
    });
    res.status(201).json({ ok: true, data: result });
  }),
);

// ---------------------------------------------------------------------------
// Review queue
// ---------------------------------------------------------------------------

adminSocialRouter.get(
  '/queue',
  asyncHandler(async (req, res) => {
    const data = await listQueue({
      status: asStatus(req.query.status),
      platform: asPlatform(req.query.platform),
      category: asCategory(req.query.category),
      search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      page: asPage(req.query.page),
      pageSize: asPage(req.query.pageSize),
    });
    res.json({ ok: true, data });
  }),
);

adminSocialRouter.get(
  '/queue/counts',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await queueCounts() });
  }),
);

// ---------------------------------------------------------------------------
// Channel settings + contact details
// ---------------------------------------------------------------------------

adminSocialRouter.get(
  '/channels',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listChannels() });
  }),
);

adminSocialRouter.patch(
  '/channels/:key',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const key = asPlatform(req.params.key);
    if (!key) throw AppError.notFound('That channel is not configured');
    const patch = parseOrThrow(
      socialChannelUpdateSchema,
      req.body,
      'That channel change could not be read',
    );
    const channel = await updateChannel(key, patch);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'social.channel_update',
      entityType: 'social_channel',
      entityId: key,
      meta: auditMeta(req),
      detail: patch as Record<string, unknown>,
    });
    res.json({ ok: true, data: channel });
  }),
);

adminSocialRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getSiteSettings() });
  }),
);

adminSocialRouter.patch(
  '/settings',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(
      siteSettingsSchema,
      req.body,
      'Those contact details could not be read',
    );
    const settings = await updateSiteSettings(input);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'site.settings_update',
      entityType: 'site_settings',
      entityId: settings.id,
      meta: auditMeta(req),
    });
    res.json({ ok: true, data: settings });
  }),
);

// ---------------------------------------------------------------------------
// Single item: edit, status, delete
// ---------------------------------------------------------------------------

adminSocialRouter.patch(
  '/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const patch = parseOrThrow(
      socialItemUpdateSchema,
      req.body,
      'That post edit could not be read',
    );
    const item = await updateItem(id, patch, req.admin!.email);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'social.update',
      entityType: 'social_item',
      entityId: id,
      meta: auditMeta(req),
      detail: { fields: Object.keys(patch) },
    });
    res.json({ ok: true, data: item });
  }),
);

const STATUS_ACTIONS: Array<{ path: string; status: SocialItemStatus }> = [
  { path: 'approve', status: 'approved' },
  { path: 'unpublish', status: 'approved' },
  { path: 'reject', status: 'rejected' },
  { path: 'publish', status: 'published' },
];

for (const action of STATUS_ACTIONS) {
  adminSocialRouter.post(
    `/:id/${action.path}`,
    requireEditor,
    requireCsrf,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const item = await setItemStatus(id, action.status, req.admin!.email);
      await recordAudit({
        actorId: req.admin!.userId,
        actorEmail: req.admin!.email,
        action: `social.${action.path}`,
        entityType: 'social_item',
        entityId: id,
        meta: auditMeta(req),
        detail: { status: action.status },
      });
      res.json({ ok: true, data: item });
    }),
  );
}

adminSocialRouter.delete(
  '/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await deleteItem(id, req.admin!.email);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'social.delete',
      entityType: 'social_item',
      entityId: id,
      meta: auditMeta(req),
    });
    res.json({ ok: true, data: result });
  }),
);
