import type { CaseHistoryAction } from "@planwise/shared";

export type CaseHistoryChangeRecord = {
  field: string;
  oldValue?: string;
  newValue?: string;
};

export type CaseHistoryRecord = {
  id: string;
  organizationId: string;
  caseId: string;
  actorId: string;
  actorName: string;
  action: CaseHistoryAction;
  details?: string;
  changes: CaseHistoryChangeRecord[];
  createdAt?: Date;
  updatedAt?: Date;
};
