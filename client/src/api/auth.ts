import { ApiError, http, type ApiData } from './http';

export type Role = 'admin' | 'responder';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

/** The signed-in user, or null when there is no valid session (a 401 is an answer, not an error). */
export async function getMe(): Promise<User | null> {
  try {
    const response = await http.get<ApiData<User>>('/auth/me');
    return response.data.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<User> {
  const response = await http.post<ApiData<User>>('/auth/login', input);
  return response.data.data;
}

export async function register(input: RegisterInput): Promise<User> {
  const response = await http.post<ApiData<User>>('/auth/register', input);
  return response.data.data;
}

export async function logout(): Promise<void> {
  await http.post('/auth/logout');
}
