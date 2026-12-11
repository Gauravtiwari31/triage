import mongoose from 'mongoose';
import { UserModel, type Role, type UserDocument } from './user.model.js';

/** The only shape a user leaves the server in. A whitelist, so passwordHash can't leak. */
export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function findUserById(id: string): Promise<UserDto | null> {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  const user = await UserModel.findById(id);
  return user ? toUserDto(user) : null;
}
