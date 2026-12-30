import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import serverlessHandler from '../src/serverless';

/**
 * Baseline security posture of the API, asserted over HTTP.
 *
 * These run with no MongoDB URI, which is deliberate: it proves the admin surface is
 * closed before the database is even a factor, and that a missing database degrades
 * to a clean 503 rather than a stack trace.
 */

const app = createApp();

describe('API security posture', () => {
  it('sets the hardening headers and hides the server banner', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('reports health without a database attached and never leaks a connection string', async () => {
    const res = await request(app).get('/api/health');

    expect(res.body.ok).toBe(true);
    expect(res.body.data.database.configured).toBe(false);
    expect(res.body.data.database.readyState).toBe('disconnected');
    expect(JSON.stringify(res.body)).not.toContain('mongodb://');
  });

  it('answers every SEO admin read with 401 when no session is present', async () => {
    const paths = [
      '/api/admin/seo/pages',
      '/api/admin/seo/pages/home',
      '/api/admin/seo/off-page',
      '/api/admin/seo/backlinks',
      '/api/admin/seo/citations',
      '/api/admin/seo/indexation',
    ];

    for (const path of paths) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
      expect(res.body.error.code, path).toBe('UNAUTHORIZED');
    }
  });

  it('rejects an unauthenticated write to the SEO admin API', async () => {
    const res = await request(app).put('/api/admin/seo/pages/home').send({ revision: 0 });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns a structured 404 envelope for an unknown API route', async () => {
    const res = await request(app).get('/api/definitely-not-a-route');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: expect.any(String) },
    });
  });

  it('serves the storefront from the shared blueprints before Atlas is attached', async () => {
    const page = await request(app).get('/api/content/pages/home');
    expect(page.status).toBe(200);
    expect(page.body.data.slug).toBe('home');
    expect(Array.isArray(page.body.data.sections)).toBe(true);

    const programs = await request(app).get('/api/content/programs');
    expect(programs.status).toBe(200);
    expect(Array.isArray(programs.body.data)).toBe(true);
  });

  it('answers 503 rather than crashing when a write needs a database that is not attached', async () => {
    const res = await request(app).post('/api/inquiries').send({
      name: 'Test Principal',
      phone: '03001234567',
      message: 'We would like a lab plan for our school in Karachi.',
    });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_NOT_CONFIGURED');
  });

  it('allows the deployed site origins with credentials', async () => {
    const origins = [
      'https://trajectorytraining.org',
      'https://www.trajectorytraining.org',
      'https://trajectory-training-tech-wyqz.vercel.app',
    ];

    for (const origin of origins) {
      const res = await request(app).get('/api/health').set('Origin', origin);
      expect(res.status, origin).toBe(200);
      expect(res.headers['access-control-allow-origin'], origin).toBe(origin);
      expect(res.headers['access-control-allow-credentials'], origin).toBe('true');
    }
  });

  it('exposes the same app as the Vercel serverless handler', async () => {
    expect(typeof serverlessHandler).toBe('function');

    const res = await request(serverlessHandler).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('answers /favicon.ico with an empty 204 instead of a 404 or 500', async () => {
    const res = await request(app).get('/favicon.ico');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('accepts an on-demand revalidation ping as a safe 202', async () => {
    const res = await request(app).post('/api/revalidate').send({ paths: ['/', '/programs'] });
    expect(res.status).toBe(202);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.paths).toEqual(['/', '/programs']);
  });

  it('echoes the exact allow-listed Origin on preflight, never a wildcard', async () => {
    const origin = 'https://www.trajectorytraining.org';
    const res = await request(app)
      .options('/api/health')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['vary']).toContain('Origin');
  });

  it('keeps CORS headers on an error response so the browser can read it', async () => {
    const origin = 'https://trajectorytraining.org';
    const res = await request(app).get('/api/definitely-not-a-route').set('Origin', origin);

    expect(res.status).toBe(404);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('serves a disallowed Origin without CORS headers instead of a masked 500', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
