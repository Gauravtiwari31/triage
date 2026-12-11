import mongoose from 'mongoose';

// Defense in depth behind strict Zod schemas: any `{ $gt: ... }`-style object that reaches a
// query filter is wrapped in $eq, so it is matched literally instead of run as an operator.
mongoose.set('sanitizeFilter', true);

interface ConnectOptions {
  /** Overrides the database named in the URI (tests use one database per file). */
  dbName?: string;
}

export async function connectDatabase(uri: string, { dbName }: ConnectOptions = {}): Promise<void> {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    ...(dbName !== undefined && { dbName }),
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

/** True only if the connection is open and the server answers a ping. */
export async function isDatabaseUp(): Promise<boolean> {
  const { connection } = mongoose;
  if (connection.readyState !== mongoose.ConnectionStates.connected || !connection.db) {
    return false;
  }
  try {
    await connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
