import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env';
import { asyncHandler } from '../utils/http';
import { AppError } from '../utils/errors';
import { authenticate, requireCsrf, requireEditor } from '../middleware/auth';
import { parseOrThrow } from '../middleware/errorHandler';
import { getStorage, toMediaAsset } from '../services/mediaService';
import { mediaAltSchema } from '@trajectory/shared';
import { MediaMetaModel, type MediaMetaDoc } from '../models/media';
import type { Types } from 'mongoose';

/**
 * Media routes.
 *  - Reads are public and heavily cacheable so the public site can render images.
 *  - Writes require an authenticated editor and a CSRF token.
 */
export const mediaRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MEDIA_MAX_BYTES, files: 1 },
});

mediaRouter.post(
  '/',
  authenticate,
  requireEditor,
  requireCsrf,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw AppError.badRequest('Attach an image file in the "file" field');

    // Alt text is validated before anything is written, so it can never be skipped.
    const { alt, caption } = parseOrThrow(
      mediaAltSchema,
      { alt: req.body?.alt, caption: req.body?.caption },
      'Describe the image before uploading',
    );

    const asset = await getStorage().save({
      buffer: req.file.buffer,
      filename: req.file.originalname || 'upload',
      alt,
      caption: caption || '',
      uploadedBy: req.admin?.email ?? '',
    });

    res.status(201).json({ ok: true, data: asset });
  }),
);

mediaRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const items = await MediaMetaModel.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<Array<MediaMetaDoc & { _id: Types.ObjectId; createdAt?: Date }>>();
    res.json({
      ok: true,
      data: items.map((item) => ({
        id: String(item._id),
        filename: item.filename,
        alt: item.alt,
        caption: item.caption ?? '',
        mimeType: item.mimeType,
        byteSize: item.byteSize,
        width: item.width,
        height: item.height,
        checksum: item.checksum,
        webpId: item.webpFileId ? String(item.webpFileId) : null,
        createdAt: item.createdAt?.toISOString() ?? '',
      })),
    });
  }),
);

mediaRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const requested = req.query.variant;
    const variant = requested === 'original' || requested === 'webp' ? requested : 'auto';

    const { stream, contentType, length, etag, filename } = await getStorage().openStream(id, variant);

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(length));
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filename)}"`);

    // Honour conditional requests so repeat visits cost a 304, not a stream.
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    stream.on('error', (error) => {
      res.destroy(error instanceof Error ? error : undefined);
    });
    stream.pipe(res);
  }),
);

mediaRouter.delete(
  '/:id',
  authenticate,
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    await getStorage().remove(String(req.params.id));
    res.json({ ok: true, data: { id: String(req.params.id), deleted: true } });
  }),
);

mediaRouter.get(
  '/:id/meta',
  asyncHandler(async (req, res) => {
    const doc = await MediaMetaModel.findById(String(req.params.id));
    if (!doc) throw AppError.notFound('That image does not exist');
    res.json({ ok: true, data: toMediaAsset(doc) });
  }),
);
