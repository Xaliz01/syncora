import type { DocumentEntityType } from "@planwise/shared";

export type StoredDocumentRecord = {
  id: string;
  organizationId: string;
  entityType: DocumentEntityType | string;
  entityId: string;
  originalName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  uploadedBy: string;
  deletedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};
