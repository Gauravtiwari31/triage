import { model, Schema } from 'mongoose';

interface Counter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<Counter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true },
  },
  { versionKey: false },
);

export const CounterModel = model<Counter>('Counter', counterSchema);

/**
 * The next number in a named sequence: 1, 2, 3, ...
 *
 * One atomic `$inc` with upsert, so two requests can never get the same number. If the insert
 * that uses the number then fails, that number is skipped; a gap is accepted.
 */
export async function nextSequence(name: string): Promise<number> {
  const counter = await CounterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  ).orFail();
  return counter.seq;
}
