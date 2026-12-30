import { createApp } from '../src/app';

/**
 * Vercel serverless entry.
 *
 * Vercel routes every request here (see server/vercel.json) and passes the original
 * path, so the exported Express app serves /api/health, /api/media/:id and the rest
 * of the router under API_PREFIX exactly as the long-running `node dist/index.js`
 * host does. No listener is opened and no database connection is forced at import
 * time: connections are opened lazily on the first request that needs one.
 */
const app = createApp();

export default app;
