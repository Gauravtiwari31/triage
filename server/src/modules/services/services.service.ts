import mongoose from 'mongoose';
import { ConflictError, NotFoundError } from '../../lib/errors.js';
import { isDuplicateKeyError } from '../../lib/mongo-errors.js';
import { escapeRegex } from '../../lib/regex.js';
import { toSlug } from '../../lib/slug.js';
import {
  ServiceModel,
  type Service,
  type ServiceDocument,
  type ServiceTier,
} from './service.model.js';
import type {
  CreateServiceInput,
  ListServicesQuery,
  UpdateServiceInput,
} from './services.schemas.js';

/** The only shape a service leaves the server in. */
export interface ServiceDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  tier: ServiceTier;
  ownerTeam: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Answers whether any incident still lists the service. The incidents module provides it
 * (wired in routes.ts), so the catalog never imports incident code: dependencies stay one-way.
 */
export type ServiceUsageCheck = (serviceId: string) => Promise<boolean>;

export function toServiceDto(service: ServiceDocument): ServiceDto {
  return {
    id: service.id,
    name: service.name,
    slug: service.slug,
    description: service.description,
    tier: service.tier,
    ownerTeam: service.ownerTeam,
    isArchived: service.isArchived,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

function notFound(): NotFoundError {
  return new NotFoundError('Service not found.');
}

function duplicateName(): ConflictError {
  return new ConflictError('A service with this name already exists.', {
    code: 'DUPLICATE',
    details: [{ path: 'name', message: 'A service with this name already exists' }],
  });
}

/** Sorted by name. The catalog is small (tens of services), so the list isn't paginated. */
export async function listServices({
  includeArchived,
  q,
}: ListServicesQuery): Promise<ServiceDto[]> {
  const services = await ServiceModel.find({
    ...(includeArchived ? {} : { isArchived: false }),
    // A RegExp value, not a { $regex } object: sanitizeFilter leaves it alone, and the
    // escaping makes it a plain case-insensitive substring match.
    ...(q ? { name: new RegExp(escapeRegex(q), 'i') } : {}),
  }).sort({ slug: 1 });
  return services.map(toServiceDto);
}

export async function createService(
  input: CreateServiceInput,
  createdBy: string,
): Promise<ServiceDto> {
  try {
    const service = await ServiceModel.create({
      ...input,
      slug: toSlug(input.name),
      createdBy,
    });
    return toServiceDto(service);
  } catch (error) {
    // No "is this name taken?" query first: two admins racing would both pass it.
    // The unique slug index decides, and its E11000 becomes a 409.
    if (isDuplicateKeyError(error)) {
      throw duplicateName();
    }
    throw error;
  }
}

export async function getService(id: string): Promise<ServiceDto> {
  const service = await ServiceModel.findById(id);
  if (!service) {
    throw notFound();
  }
  return toServiceDto(service);
}

export async function updateService(id: string, changes: UpdateServiceInput): Promise<ServiceDto> {
  const update: Partial<Service> = {};
  if (changes.name !== undefined) {
    update.name = changes.name;
    update.slug = toSlug(changes.name);
  }
  if (changes.tier !== undefined) update.tier = changes.tier;
  if (changes.description !== undefined) update.description = changes.description;
  if (changes.ownerTeam !== undefined) update.ownerTeam = changes.ownerTeam;
  if (changes.isArchived !== undefined) update.isArchived = changes.isArchived;

  let service: ServiceDocument | null;
  try {
    service = await ServiceModel.findByIdAndUpdate(id, update, {
      returnDocument: 'after',
      runValidators: true,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw duplicateName();
    }
    throw error;
  }
  if (!service) {
    throw notFound();
  }
  return toServiceDto(service);
}

/**
 * Deletes a service that no incident uses. A used one must be archived instead, so the
 * incidents that list it keep their history.
 *
 * MongoDB has no foreign keys, so this is check-then-delete: an incident declared in the same
 * instant could still end up listing the deleted service. Archiving has no such gap.
 */
export async function deleteService(id: string, isInUse: ServiceUsageCheck): Promise<void> {
  const service = await ServiceModel.findById(id);
  if (!service) {
    throw notFound();
  }
  if (await isInUse(service.id)) {
    throw new ConflictError('Incidents still list this service. Archive it instead.', {
      code: 'SERVICE_IN_USE',
    });
  }
  await ServiceModel.deleteOne({ _id: service._id });
}

/** For declaring incidents: which of these ids belong to services that exist and aren't archived. */
export async function findActiveServiceIds(ids: string[]): Promise<Set<string>> {
  // `$in` is an operator object, so it has to be marked trusted to get past sanitizeFilter.
  const services = await ServiceModel.find({
    _id: mongoose.trusted({ $in: ids }),
    isArchived: false,
  }).select('_id');
  return new Set(services.map((service) => service.id));
}
