import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const STATUSES = ['investigating', 'identified', 'monitoring', 'resolved'] as const;
export type Status = (typeof STATUSES)[number];

/** The orders GET /incidents accepts. A leading `-` is descending. */
export const INCIDENT_SORTS = [
  '-startedAt',
  'startedAt',
  'severity',
  '-severity',
  'number',
  '-number',
] as const;
export type IncidentSort = (typeof INCIDENT_SORTS)[number];

export const TIMELINE_TYPES = [
  'declared',
  'acknowledged',
  'status_change',
  'severity_change',
  'note',
  'reopened',
] as const;
export type TimelineType = (typeof TIMELINE_TYPES)[number];

/** Public entries can appear on the status page; internal ones never do. */
export const VISIBILITIES = ['public', 'internal'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export interface TimelineEntry {
  _id: Types.ObjectId;
  type: TimelineType;
  /** The status or severity before and after, for status_change and severity_change. */
  from?: string;
  to?: string;
  message?: string;
  visibility: Visibility;
  author: Types.ObjectId;
  /** A copy taken when the entry is written, so reading the timeline never needs a join. */
  authorName: string;
  at: Date;
}

export interface Incident {
  number: number;
  title: string;
  description: string;
  severity: Severity;
  status: Status;
  services: Types.ObjectId[];
  commander: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  startedAt: Date;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  reopenCount: number;
  timeline: TimelineEntry[];
  /** Optimistic concurrency: every write increments it; state changes must send the value they saw. */
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export type IncidentDocument = HydratedDocument<Incident>;

const timelineEntrySchema = new Schema<TimelineEntry>({
  type: { type: String, enum: TIMELINE_TYPES, required: true },
  from: { type: String },
  to: { type: String },
  message: { type: String, maxlength: 2000 },
  visibility: { type: String, enum: VISIBILITIES, required: true },
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true },
  at: { type: Date, required: true },
});

const incidentSchema = new Schema<Incident>(
  {
    number: { type: Number, required: true, unique: true, min: 1 },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 5000, default: '' },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: STATUSES, required: true, default: 'investigating' },
    services: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
      validate: {
        validator: (ids: Types.ObjectId[]) => ids.length >= 1 && ids.length <= 10,
        message: 'An incident lists 1 to 10 services',
      },
    },
    commander: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startedAt: { type: Date, required: true },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    reopenCount: { type: Number, required: true, default: 0, min: 0 },
    timeline: { type: [timelineEntrySchema], default: [] },
    version: { type: Number, required: true, default: 0, min: 0 },
  },
  // versionKey off: the explicit `version` field replaces Mongoose's __v, so there is only one.
  { timestamps: true, versionKey: false },
);

// Each index serves a known query.
// List filters, and their order as far as startedAt: equality fields first, then the sort
// field (ESR rule). The -number tie-break is not in here, so a filtered page still sorts.
incidentSchema.index({ status: 1, severity: 1, startedAt: -1 });
// Open incidents per service (status page), the service filter, and "is this service in use?".
incidentSchema.index({ services: 1, status: 1 });
// The default list sort, both keys of it: startedAt newest first, then -number to break ties.
// MongoDB uses an index for a sort only when the sort is a prefix of the index, so number has
// to be in here or every page re-sorts its matches in memory. Its startedAt prefix still
// answers plain newest-first reads and the date range for metrics.
incidentSchema.index({ startedAt: -1, number: -1 });

export const IncidentModel = model<Incident>('Incident', incidentSchema);
