// Vercel serverless entry point.
//
// Vercel's @vercel/node builder compiles TypeScript entries in `api/` on its own, but it
// does NOT apply the tsup esbuild alias that maps `@trajectory/shared` to the vendored
// source. A TS entry that imports `../src/app` therefore fails to resolve that specifier
// at build/run time and the function crashes before it can answer (FUNCTION_INVOCATION_FAILED
// on every path).
//
// This stub is plain JavaScript and has no imports of app source. It lazily loads the
// already-bundled Express app from the tsup output (`dist/serverless.js`) via a dynamic
// import with a static string, so @vercel/node's Node File Trace includes the built graph.
// If the load ever fails we answer with JSON 503 instead of an opaque 500.
let appPromise;

function loadApp() {
  if (!appPromise) {
    appPromise = import('../dist/serverless.js')
      .then((mod) => mod.default)
      .catch((error) => {
        // Clear the cache so a later invocation can retry after a transient failure.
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
