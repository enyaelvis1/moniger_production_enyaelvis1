import type { Json } from "./database.types.ts";

export const toJson = (value: unknown): Json => {
  const serialized = JSON.stringify(value);
  return typeof serialized === "string" ? JSON.parse(serialized) as Json : null;
};
