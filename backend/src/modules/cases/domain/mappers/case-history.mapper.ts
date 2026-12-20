import type { CaseHistoryRecord } from "../../ports/driven/case-history.record";
import type { CaseHistoryEntryResponse } from "@planwise/shared";

export function toHistoryResponse(doc: CaseHistoryRecord): CaseHistoryEntryResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    caseId: doc.caseId,
    actorId: doc.actorId,
    actorName: doc.actorName,
    action: doc.action,
    details: doc.details,
    changes: (doc.changes ?? []).map((c) => ({
      field: c.field,
      oldValue: c.oldValue,
      newValue: c.newValue,
    })),
    createdAt: doc.createdAt?.toISOString() ?? "",
  };
}
