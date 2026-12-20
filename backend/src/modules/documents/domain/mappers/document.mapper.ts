import type { DocumentEntityType, DocumentResponse } from "@planwise/shared";
import type { StoredDocumentRecord } from "../../ports/driven/document.record";

export function toDocumentResponse(doc: StoredDocumentRecord): DocumentResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    entityType: doc.entityType as DocumentEntityType,
    entityId: doc.entityId,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    size: doc.size,
    storageKey: doc.storageKey,
    uploadedBy: doc.uploadedBy,
    createdAt: doc.createdAt?.toISOString() ?? "",
  };
}
