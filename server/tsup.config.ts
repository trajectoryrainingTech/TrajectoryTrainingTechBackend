import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    // Serverless handler used by the Vercel function in api/index.js.
    'src/serverless.ts',
    'src/scripts/seed.ts',
    'src/scripts/create-admin.ts',
    'src/scripts/sync-indexes.ts',
  ],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  splitting: false,
  // The shared modules are vendored into server/src/shared. Alias the import specifier to
  // that source so `node dist/index.js` bundles them with no separate build step.
  esbuildOptions(options) {
    options.alias = {
      ...(options.alias ?? {}),
      '@trajectory/shared': './src/shared/index.ts',
    };
  },
});
