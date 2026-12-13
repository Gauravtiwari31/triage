import { model, Schema, type HydratedDocument } from 'mongoose';

export const ROLES = ['admin', 'responder'] as const;
export type Role = (typeof ROLES)[number];

export interface User {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

const userSchema = new Schema<User>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    // The unique index is what makes duplicate emails impossible, even under concurrent sign-ups.
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
    },
    // Never loaded unless a query asks for it with .select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: 'responder' },
  },
  { timestamps: true },
);

export const UserModel = model<User>('User', userSchema);
