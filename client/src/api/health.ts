import { http } from './http';

export interface Health {
  status: 'ok';
  db: 'up';
}

export async function getHealth(): Promise<Health> {
  const response = await http.get<Health>('/health');
  return response.data;
}
