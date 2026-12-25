import { createApp } from './app';

/**
 * Serverless (Vercel) entry point.
 *
 * `src/index.ts` remains the long-running entry: it calls `app.listen()` and installs
 * signal handlers. Vercel's Node runtime supplies the HTTP server itself, so here we
 * return the composed Express app as the default handler instead.
 *
 * The app opens its Mongoose connection lazily through `ensureDB()` (see src/db/connect.ts),
 * so an idle cold start never touches MongoDB.
 */
export default createApp();
