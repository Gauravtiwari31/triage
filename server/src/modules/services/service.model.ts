import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

export const SERVICE_TIERS = ['critical', 'high', 'standard'] as const;
export type ServiceTier = (typeof SERVICE_TIERS)[number];

export interface Service {
  name: string;
  slug: string;
  description: string;
  tier: ServiceTier;
  ownerTeam: string;
  isArchived: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ServiceDocument = HydratedDocument<Service>;

const serviceSchema = new Schema<Service>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    // Set from the name by the service layer. The unique index is what stops duplicate names,
    // even when two admins add the same service at the same moment.
    slug: { type: String, required: true, unique: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    tier: { type: String, enum: SERVICE_TIERS, required: true },
    ownerTeam: { type: String, trim: true, maxlength: 60, default: '' },
    isArchived: { type: Boolean, required: true, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export const ServiceModel = model<Service>('Service', serviceSchema);
