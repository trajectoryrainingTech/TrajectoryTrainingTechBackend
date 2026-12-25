import mongoose, { type InferSchemaType, type Model } from 'mongoose';

// Mongoose is CommonJS; the default import is the only reliable one under ESM.
const { Schema } = mongoose;

/**
 * Metadata for GridFS-stored media. The bytes live in the GridFS bucket; everything
 * a client or an SEO audit needs to know (dimensions, alt text, checksum) lives here
 * so it can be queried and indexed.
 */
const mediaMetaSchema = new Schema(
  {
    filename: { type: String, required: true, trim: true, maxlength: 200 },
    /** Required by policy: an image without alt text cannot be uploaded. */
    alt: { type: String, required: true, trim: true, maxlength: 200 },
    caption: { type: String, default: '', maxlength: 300 },
    mimeType: { type: String, required: true },
    byteSize: { type: Number, required: true, min: 1 },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    /** sha256 of the original bytes — used for de-duplication and integrity checks. */
    checksum: { type: String, required: true, index: true },
    originalFileId: { type: Schema.Types.ObjectId, required: true },
    webpFileId: { type: Schema.Types.ObjectId, default: null },
    webpByteSize: { type: Number, default: 0 },
    uploadedBy: { type: String, default: '' },
    /** Media referenced by generated OG images or seeded content. */
    source: { type: String, default: 'upload' },
  },
  { timestamps: true },
);

// Identical bytes with identical alt text are the same asset: reuse instead of duplicating.
mediaMetaSchema.index({ checksum: 1, alt: 1 });
mediaMetaSchema.index({ createdAt: -1 });

export type MediaMetaDoc = InferSchemaType<typeof mediaMetaSchema>;
export const MediaMetaModel: Model<MediaMetaDoc> =
  (mongoose.models.MediaMeta as Model<MediaMetaDoc>) ??
  mongoose.model<MediaMetaDoc>('MediaMeta', mediaMetaSchema);
