import { createApp } from './app';

/**
 * Serverless entry compiled by tsup to `dist/serverless.js`.
 *
 * The Vercel stub in `api/index.js` imports this module and hands the exported Express
 * app to the runtime. No listener is opened and no database connection is forced at
 * import time: connections are opened lazily on the first request that needs one.
 */
export default createApp();
