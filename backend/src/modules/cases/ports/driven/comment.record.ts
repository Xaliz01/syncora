import type { CommentEntityType } from "@planwise/shared";

export type CommentRecord = {
  id: string;
  organizationId: string;
  entityType: CommentEntityType;
  entityId: string;
  caseId: string;
  body: string;
  authorId: string;
  authorName: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
