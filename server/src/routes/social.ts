import { Router } from 'express';
import { asyncHandler } from '../utils/http';
import { isDatabaseConfigured } from '../db/connect';
import { apiLimiter } from '../middleware/rateLimit';
import { listHighlights, listPublicChannels } from '../services/socialService';
import {
  categorySchema,
  socialSourceSchema,
  type ContentCategory,
  type SocialSource,
} from '@trajectory/shared';

/**
 * Public social reads. Only `published` items are ever returned, and channel links come
 * from the curated, visible set. When the database is not attached the routes answer with
 * empty data rather than an error so the storefront still renders.
 */
export const socialRouter = Router();

// Same permissive public budget as /content: these feed the storefront and the crawler.
socialRouter.use(apiLimiter);

function asCategory(raw: unknown): ContentCategory | undefined {
  const parsed = categorySchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function asPlatform(raw: unknown): SocialSource | undefined {
  const parsed = socialSourceSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

socialRouter.get(
  '/highlights',
  asyncHandler(async (req, res) => {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, data: { items: [], total: 0, page: 1, pageSize: 12 } });
      return;
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(Math.max(1, Number(req.query.pageSize) || 12), 48);
    const data = await listHighlights({
      category: asCategory(req.query.category),
      source: asPlatform(req.query.source),
      page,
      pageSize,
    });
    // Public payloads never carry the review trail or batch bookkeeping.
    res.json({
      ok: true,
      data: {
        ...data,
        items: data.items.map((item) => ({
          id: item.id,
          source: item.source,
          permalink: item.permalink,
          text: item.text,
          title: item.title,
          excerpt: item.excerpt,
          postedAt: item.postedAt,
          mediaIds: item.mediaIds,
          mediaAlt: item.mediaAlt,
          ctaLabel: item.ctaLabel,
          ctaUrl: item.ctaUrl,
          tags: item.tags,
          featured: item.featured,
          category: item.category,
          programSlug: item.programSlug,
          externalUrl: item.externalUrl,
        })),
      },
    });
  }),
);

socialRouter.get(
  '/channels',
  asyncHandler(async (_req, res) => {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, data: [] });
      return;
    }
    res.json({ ok: true, data: await listPublicChannels() });
  }),
);
