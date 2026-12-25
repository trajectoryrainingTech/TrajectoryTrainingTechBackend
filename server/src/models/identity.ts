import mongoose, { type InferSchemaType, type Model } from 'mongoose';

// Mongoose is CommonJS; the default import is the only reliable one under ESM.
const { Schema } = mongoose;

/**
 * Admin identity and the audit trail for privileged actions.
 * Kept in a separate file from public content so it is obvious what must never
 * be exposed through a public route.
 */

const adminUserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 90 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: ['owner', 'editor', 'viewer'], default: 'editor' },
    lastLogin: { type: Date, default: null },
    // Brute-force protection state lives on the account, not only in memory.
    failedLoginCount: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    // Incremented on password change and "sign out everywhere"; checked against the JWT.
    tokenVersion: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

adminUserSchema.index({ lockedUntil: 1 });

export type AdminUserDoc = InferSchemaType<typeof adminUserSchema>;
export const AdminUserModel: Model<AdminUserDoc> =
  (mongoose.models.AdminUser as Model<AdminUserDoc>) ?? mongoose.model<AdminUserDoc>('AdminUser', adminUserSchema);

/** Refresh tokens are stored hashed so a database leak cannot be replayed. */
const refreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'AdminUser', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByHash: { type: String, default: null },
    userAgent: { type: String, default: '' },
    ipHash: { type: String, default: '' },
  },
  { timestamps: true },
);

// TTL index: expired rows are removed automatically instead of growing forever.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RefreshTokenDoc = InferSchemaType<typeof refreshTokenSchema>;
export const RefreshTokenModel: Model<RefreshTokenDoc> =
  (mongoose.models.RefreshToken as Model<RefreshTokenDoc>) ??
  mongoose.model<RefreshTokenDoc>('RefreshToken', refreshTokenSchema);

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'AdminUser', default: null, index: true },
    actorEmail: { type: String, default: '' },
    action: { type: String, required: true },
    entityType: { type: String, default: '' },
    entityId: { type: String, default: '' },
    outcome: { type: String, enum: ['success', 'failure'], default: 'success' },
    ipHash: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    detail: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema>;
export const AuditLogModel: Model<AuditLogDoc> =
  (mongoose.models.AuditLog as Model<AuditLogDoc>) ?? mongoose.model<AuditLogDoc>('AuditLog', auditLogSchema);

/** Off-page authority workspace records (Phase 6.3). */
const backlinkSchema = new Schema(
  {
    targetUrl: { type: String, required: true, trim: true },
    sourceUrl: { type: String, required: true, trim: true },
    sourceDomain: { type: String, required: true, trim: true, lowercase: true },
    anchorText: { type: String, default: '' },
    rel: {
      type: String,
      enum: ['dofollow', 'nofollow', 'ugc', 'sponsored', 'unknown'],
      default: 'unknown',
    },
    status: { type: String, enum: ['live', 'pending', 'lost', 'broken'], default: 'pending' },
    outreachStatus: {
      type: String,
      enum: ['not_started', 'contacted', 'replied', 'secured', 'declined'],
      default: 'not_started',
    },
    notes: { type: String, default: '' },
    outreachDate: { type: Date, default: null },
    discoveredAt: { type: Date, default: Date.now },
    lastCheckedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

backlinkSchema.index({ sourceDomain: 1 });
backlinkSchema.index({ status: 1, outreachStatus: 1 });

export type BacklinkDoc = InferSchemaType<typeof backlinkSchema>;
export const BacklinkModel: Model<BacklinkDoc> =
  (mongoose.models.Backlink as Model<BacklinkDoc>) ?? mongoose.model<BacklinkDoc>('Backlink', backlinkSchema);

const directoryCitationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['edtech', 'stem', 'schools', 'business', 'government'],
    },
    status: {
      type: String,
      enum: ['not_listed', 'submitted', 'listed', 'rejected'],
      default: 'not_listed',
    },
    notes: { type: String, default: '' },
  },
  { timestamps: true },
);

directoryCitationSchema.index({ category: 1, status: 1 });

export type DirectoryCitationDoc = InferSchemaType<typeof directoryCitationSchema>;
export const DirectoryCitationModel: Model<DirectoryCitationDoc> =
  (mongoose.models.DirectoryCitation as Model<DirectoryCitationDoc>) ??
  mongoose.model<DirectoryCitationDoc>('DirectoryCitation', directoryCitationSchema);

const indexationNoteSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    channel: { type: String, required: true, enum: ['gsc', 'bing', 'manual'] },
    status: { type: String, required: true, enum: ['ok', 'attention', 'blocked'], default: 'attention' },
    detail: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

indexationNoteSchema.index({ channel: 1, status: 1 });

export type IndexationNoteDoc = InferSchemaType<typeof indexationNoteSchema>;
export const IndexationNoteModel: Model<IndexationNoteDoc> =
  (mongoose.models.IndexationNote as Model<IndexationNoteDoc>) ??
  mongoose.model<IndexationNoteDoc>('IndexationNote', indexationNoteSchema);
