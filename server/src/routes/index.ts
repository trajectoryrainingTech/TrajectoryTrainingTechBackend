import { Router } from 'express';
import { healthRouter } from './health';
import { mediaRouter } from './media';
import { authRouter } from './auth';
import { adminContentRouter } from './adminContent';
import { adminSocialRouter } from './adminSocial';
import { adminSeoRouter } from './adminSeo';
import { socialRouter } from './social';
import { contentRouter } from './content';
import { inquiriesRouter } from './inquiries';
import { revalidateRouter } from './revalidate';

/**
 * API surface. Routers are mounted under API_PREFIX by app.ts.
 */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/media', mediaRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/content', contentRouter);
apiRouter.use('/social', socialRouter);
apiRouter.use('/inquiries', inquiriesRouter);
apiRouter.use('/revalidate', revalidateRouter);
apiRouter.use('/admin/social', adminSocialRouter);
apiRouter.use('/admin/seo', adminSeoRouter);
apiRouter.use('/admin', adminContentRouter);
