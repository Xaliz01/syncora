import type { Document } from "mongoose";

/** Convertit un document Mongoose en enregistrement plain, sans types Mongo. */
export function documentToPlain<T extends Record<string, unknown>>(doc: Document): T {
  const raw = doc.toObject({ depopulate: true, versionKey: false }) as Record<string, unknown>;
  const id = raw._id != null ? String(raw._id) : "";
  delete raw._id;
  return { ...raw, id } as unknown as T;
}

export function subdocumentId(value: { _id?: unknown; id?: string } | undefined): string {
  if (!value) return "";
  if (typeof value.id === "string" && value.id) return value.id;
  if (value._id != null) return String(value._id);
  return "";
}
