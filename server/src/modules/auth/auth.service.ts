import { compare, hash } from 'bcryptjs';
import { ConflictError, UnauthorizedError } from '../../lib/errors.js';
import { isDuplicateKeyError } from '../../lib/mongo-errors.js';
import { UserModel } from '../users/user.model.js';
import { toUserDto, type UserDto } from '../users/users.service.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

/** Public sign-up always creates a responder. Admins come from the seed. */
export async function registerUser(input: RegisterInput, bcryptRounds: number): Promise<UserDto> {
  const passwordHash = await hash(input.password, bcryptRounds);
  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'responder',
    });
    return toUserDto(user);
  } catch (error) {
    // No "does this email exist?" query first: two sign-ups racing would both pass it.
    // The unique index decides, and its E11000 becomes a 409.
    if (isDuplicateKeyError(error)) {
      throw new ConflictError('An account with this email already exists.', {
        code: 'EMAIL_TAKEN',
        details: [{ path: 'email', message: 'An account with this email already exists' }],
      });
    }
    throw error;
  }
}

const dummyHashes = new Map<number, Promise<string>>();

/** A hash to check against when the email is unknown, so that failure is as slow as a bad password. */
function dummyHash(rounds: number): Promise<string> {
  let pending = dummyHashes.get(rounds);
  if (!pending) {
    pending = hash('not-a-real-password', rounds);
    dummyHashes.set(rounds, pending);
  }
  return pending;
}

/** Same error, same message and similar timing for unknown email and wrong password. */
export async function loginUser(input: LoginInput, bcryptRounds: number): Promise<UserDto> {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  const passwordMatches = await compare(
    input.password,
    user?.passwordHash ?? (await dummyHash(bcryptRounds)),
  );
  if (!user || !passwordMatches) {
    throw new UnauthorizedError('Incorrect email or password.', { code: 'INVALID_CREDENTIALS' });
  }
  return toUserDto(user);
}
