import mongoose from "mongoose";
import type { State } from "./src/engine.ts";
// The account is the atomic write boundary. Only validated domain commands can create a new revision.
export const Account = mongoose.model<{
  _id: string;
  state: State;
  login?: { email: string; salt: string; hash: string };
}>(
  "Account",
  new mongoose.Schema(
    {
      _id: String,
      login: { type: mongoose.Schema.Types.Mixed, select: false },
      state: { type: mongoose.Schema.Types.Mixed, required: true },
    },
    { versionKey: false, minimize: false },
  ),
);
export async function save(uid: string, state: State) {
  if (Buffer.byteLength(JSON.stringify(state)) > 4000000)
    throw Error(
      "Portfolio storage limit reached. Export your data before adding more.",
    );
  const result = await Account.updateOne(
    { _id: uid, "state.rev": state.rev - 1 },
    { $set: { state } },
  );
  return result.modifiedCount === 1;
}
