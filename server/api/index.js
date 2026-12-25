// Vercel serverless entry point.
//
// The Express app is pre-bundled by tsup into dist/serverless.js (see src/serverless.ts),
// which inlines the vendored @trajectory/shared modules. Re-exporting that bundle keeps the
// deploy free of tsconfig path-alias resolution at build time.
export { default } from '../dist/serverless.js';
