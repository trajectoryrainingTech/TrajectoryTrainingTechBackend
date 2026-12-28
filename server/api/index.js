// Vercel serverless entry point.
//
// Vercel supplies the HTTP server, so this handler delegates to the Express app exported by
// the tsup bundle in dist/serverless.js (see src/serverless.ts). The bundle is imported
// lazily inside the handler so that a startup failure — a missing or malformed environment
// variable, for example — is answered with an explicit JSON response instead of an uncaught
// crash that Vercel reports as FUNCTION_INVOCATION_FAILED.
//
// The specifier is a string literal so Vercel's Node File Trace bundles the built file (and
// its dependency graph) with the function. dist/ is produced by `npm run build`.

let appPromise;

function loadApp() {
  if (!appPromise) {
    appPromise = import('../dist/serverless.js')
      .then((mod) => mod.default)
      .catch((error) => {
        // Do not cache a rejection: a later invocation on a warm instance can retry.
        appPromise = undefined;
        throw error;
      });
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const app = await loadApp();
    return app(req, res);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('content-type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify({ ok: false, error: 'server_unavailable', message }));
    return undefined;
  }
}
