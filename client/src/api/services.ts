import { http, type ApiData } from './http';

export const SERVICE_TIERS = ['critical', 'high', 'standard'] as const;
export type ServiceTier = (typeof SERVICE_TIERS)[number];

export interface Service {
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

export interface ServiceInput {
  name: string;
  tier: ServiceTier;
  description: string;
  ownerTeam: string;
}

export async function getServices(includeArchived: boolean): Promise<Service[]> {
  const response = await http.get<ApiData<Service[]>>('/services', { params: { includeArchived } });
  return response.data.data;
}

export async function createService(input: ServiceInput): Promise<Service> {
  const response = await http.post<ApiData<Service>>('/services', input);
  return response.data.data;
}

export async function updateService(
  id: string,
  changes: Partial<ServiceInput> & { isArchived?: boolean },
): Promise<Service> {
  const response = await http.patch<ApiData<Service>>(`/services/${id}`, changes);
  return response.data.data;
}

export async function deleteService(id: string): Promise<void> {
  await http.delete(`/services/${id}`);
}
