import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import sharp from 'sharp';
import type { MediaAsset } from '@trajectory/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { ensureDB, getConnection } from '../db/connect';
import { MediaMetaModel, type MediaMetaDoc } from '../models/media';
import { AppError } from '../utils/errors';
import { sha256Hex } from '../utils/http';
import { detectImage, looksLikeSvg } from '../utils/imageSignature';

const { GridFSBucket } = mongoose.mongo;
type GridFSBucketInstance = InstanceType<typeof GridFSBucket>;

export interface UploadInput {
  buffer: Buffer;
  filename: string;
  /** Mandatory: an image without alt text is not publishable and is not stored. */
  alt: string;
  caption?: string;
  uploadedBy?: string;
}

export interface MediaVariantStream {
  stream: NodeJS.ReadableStream;
  contentType: string;
  length: number;
  etag: string;
  filename: string;
}

export type MediaVariant = 'auto' | 'original' | 'webp';

/**
 * Storage is behind an interface so an S3 or Cloudinary adapter can be added
 * without touching the routes. Only the GridFS driver ships in this build; see
 * DEPLOYMENT.md before switching STORAGE_DRIVER.
 */
export interface StorageAdapter {
  readonly driver: string;
  save(input: UploadInput): Promise<MediaAsset>;
  openStream(id: string, variant: MediaVariant): Promise<MediaVariantStream>;
  remove(id: string): Promise<void>;
}

async function bucket(): Promise<GridFSBucketInstance> {
  await ensureDB();
  const db = getConnection().db;
  if (!db) throw AppError.serviceUnavailable('MongoDB connection is not ready');
  return new GridFSBucket(db, { bucketName: env.GRIDFS_BUCKET, chunkSizeBytes: 255 * 1024 });
}

async function writeFile(
  instance: GridFSBucketInstance,
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<mongoose.Types.ObjectId> {
  const upload = instance.openUploadStream(filename, {
    contentType,
    metadata: { uploadedAt: new Date().toISOString(), service: 'trajectory-api' },
  });
  await pipeline(Readable.from(buffer), upload);
  return upload.id;
}

export function toMediaAsset(meta: mongoose.HydratedDocument<MediaMetaDoc>): MediaAsset {
  const webpId = meta.webpFileId ? String(meta.webpFileId) : null;
  return {
    id: String(meta._id),
    filename: meta.filename,
    mimeType: meta.mimeType,
    byteSize: meta.byteSize,
    width: meta.width,
    height: meta.height,
    alt: meta.alt,
    caption: meta.caption || undefined,
    checksum: meta.checksum,
    webpId,
    uploadedBy: meta.uploadedBy || undefined,
    createdAt: (meta.get('createdAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
  };
}

class GridFsStorageAdapter implements StorageAdapter {
  readonly driver = 'gridfs';

  async save(input: UploadInput): Promise<MediaAsset> {
    const { buffer, filename, alt, caption = '', uploadedBy = '' } = input;

    if (buffer.byteLength > env.MEDIA_MAX_BYTES) {
      throw AppError.tooLarge(
        `Images must be smaller than ${Math.round(env.MEDIA_MAX_BYTES / (1024 * 1024))} MB`,
      );
    }
    if (looksLikeSvg(buffer)) {
      throw AppError.unsupportedMedia('SVG uploads are not accepted — use PNG, JPEG, WebP or AVIF');
    }

    const detected = detectImage(buffer);
    if (!detected) {
      throw AppError.unsupportedMedia('That file is not a readable JPEG, PNG, GIF, WebP or AVIF image');
    }
    if (!env.allowedImageMime.includes(detected.mimeType)) {
      throw AppError.unsupportedMedia(`${detected.mimeType} is not an accepted image type`);
    }

    const checksum = sha256Hex(buffer);

    // Identical bytes with identical alt text are the same asset.
    const existing = await MediaMetaModel.findOne({ checksum, alt });
    if (existing) return toMediaAsset(existing);

    const pipelineInstance = sharp(buffer, {
      failOn: 'error',
      animated: detected.mimeType === 'image/gif',
    });
    const metadata = await pipelineInstance.metadata();
    if (!metadata.width || !metadata.height) {
      throw AppError.badRequest('That image could not be read — the file may be truncated');
    }

    // WebP is a derivative, not a requirement: if conversion fails the original is still stored.
    let webpBuffer: Buffer | null = null;
    try {
      webpBuffer = await pipelineInstance.webp({ quality: 82, effort: 4 }).toBuffer();
    } catch (error) {
      logger.warn({ err: error, filename }, 'WebP conversion failed; storing the original only');
    }

    const instance = await bucket();
    const safeName = filename.replace(/[^\w.-]+/g, '_').slice(0, 120) || `image.${detected.extension}`;
    const originalFileId = await writeFile(instance, safeName, buffer, detected.mimeType);
    let webpFileId: mongoose.Types.ObjectId | null = null;
    if (webpBuffer) {
      webpFileId = await writeFile(instance, `${safeName}.webp`, webpBuffer, 'image/webp');
    }

    const created = await MediaMetaModel.create({
      filename: safeName,
      alt,
      caption,
      mimeType: detected.mimeType,
      byteSize: buffer.byteLength,
      width: metadata.width,
      height: metadata.height,
      checksum,
      originalFileId,
      webpFileId,
      webpByteSize: webpBuffer?.byteLength ?? 0,
      uploadedBy,
    });

    logger.info({ mediaId: String(created._id), width: metadata.width, height: metadata.height }, 'Media stored');
    return toMediaAsset(created);
  }

  async openStream(id: string, variant: MediaVariant): Promise<MediaVariantStream> {
    if (!mongoose.isValidObjectId(id)) throw AppError.notFound('That image does not exist');
    const meta = await MediaMetaModel.findById(id);
    if (!meta) throw AppError.notFound('That image does not exist');

    const useWebp = variant === 'webp' || (variant === 'auto' && Boolean(meta.webpFileId));
    const fileId = useWebp && meta.webpFileId ? meta.webpFileId : meta.originalFileId;
    const instance = await bucket();

    const stream = instance.openDownloadStream(new mongoose.Types.ObjectId(String(fileId)));
    const contentType = useWebp && meta.webpFileId ? 'image/webp' : meta.mimeType;
    const length = useWebp && meta.webpFileId ? meta.webpByteSize || meta.byteSize : meta.byteSize;

    return {
      stream,
      contentType,
      length,
      // Cache key changes whenever the bytes change, so responses can be immutable.
      etag: `"${meta.checksum.slice(0, 24)}-${useWebp ? 'webp' : 'orig'}"`,
      filename: useWebp ? `${meta.filename}.webp` : meta.filename,
    };
  }

  async remove(id: string): Promise<void> {
    if (!mongoose.isValidObjectId(id)) throw AppError.notFound('That image does not exist');
    const meta = await MediaMetaModel.findById(id);
    if (!meta) throw AppError.notFound('That image does not exist');

    const instance = await bucket();
    for (const fileId of [meta.originalFileId, meta.webpFileId]) {
      if (!fileId) continue;
      try {
        await instance.delete(new mongoose.Types.ObjectId(String(fileId)));
      } catch (error) {
        // Already gone is a success for a delete request; anything else is worth logging.
        logger.warn({ err: error, fileId: String(fileId) }, 'GridFS delete skipped');
      }
    }
    await MediaMetaModel.deleteOne({ _id: meta._id });
    logger.info({ mediaId: id }, 'Media deleted');
  }
}

const adapters: Record<string, StorageAdapter> = {
  gridfs: new GridFsStorageAdapter(),
};

export function getStorage(): StorageAdapter {
  const adapter = adapters[env.STORAGE_DRIVER];
  if (!adapter) {
    throw AppError.serviceUnavailable(
      `STORAGE_DRIVER="${env.STORAGE_DRIVER}" is not enabled in this build. Only "gridfs" is available; see DEPLOYMENT.md.`,
    );
  }
  return adapter;
}
