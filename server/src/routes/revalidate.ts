import { Router } from 'express';
import { env } from '../config/env';
import { asyncHandler, safeEqual } from '../utils/http';
import { revalidatePaths } from '../services/seoService';

/**
 * Public on-demand revalidation webhook (Next.js-style).
 *
 * A host that caches public HTML can POST here after a publish to refresh specific
 * paths. The handler is a safe no-op when REVALIDATE_URL is unset, and is guarded by a
 * shared secret whenever REVALIDATE_SECRET is configured, so an unauthenticated caller
 * can never drive cache invalidation on a locked-down deployment.
 */
export const revalidateRouter = Router();

revalidateRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    if (env.REVALIDATE_SECRET) {
      const provided = String(req.headers['x-revalidate-secret'] ?? '');
      if (!provided || !safeEqual(provided, env.REVALIDATE_SECRET)) {
        res.status(401).json({
          ok: false,
          error: { code: 'UNAUTHORIZED', message: 'A valid revalidation secret is required' },
        });
        return;
      }
    }

    const body = (req.body ?? {}) as { paths?: unknown };
    const paths = Array.isArray(body.paths)
      ? body.paths.filter((path): path is string => typeof path === 'string' && path.length > 0)
      : ['/'];

    const result = await revalidatePaths(paths.length > 0 ? paths : ['/']);
    res.status(202).json({ ok: true, data: result });
  }),
);
