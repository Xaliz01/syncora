import type { CommentRecord } from "../../ports/driven/comment.record";
import type { CommentResponse } from "@planwise/shared";

export function toCommentResponse(doc: CommentRecord): CommentResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    entityType: doc.entityType,
    entityId: doc.entityId,
    caseId: doc.caseId,
    body: doc.body,
    authorId: doc.authorId,
    authorName: doc.authorName,
    createdAt: doc.createdAt?.toISOString() ?? new Date().toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}
