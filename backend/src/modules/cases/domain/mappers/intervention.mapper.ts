import type { InterventionRecord } from "../../ports/driven/intervention.record";
import type { InterventionResponse } from "@planwise/shared";

export function toInterventionResponse(
  doc: InterventionRecord,
  caseTitle?: string,
): InterventionResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    caseId: doc.caseId,
    caseTitle,
    title: doc.title,
    description: doc.description,
    status: doc.status,
    billingStatus: doc.billingStatus ?? "none",
    assigneeId: doc.assigneeId,
    assigneeName: doc.assigneeName,
    assignedTeamId: doc.assignedTeamId,
    assignedTeamName: doc.assignedTeamName,
    typeId: doc.typeId,
    typeName: doc.typeName,
    typeColor: doc.typeColor,
    scheduledStart: doc.scheduledStart?.toISOString(),
    scheduledEnd: doc.scheduledEnd?.toISOString(),
    startedAt: doc.startedAt?.toISOString(),
    completedAt: doc.completedAt?.toISOString(),
    startLocation: doc.startLocation,
    endLocation: doc.endLocation,
    notes: doc.notes,
    fieldReport: doc.fieldReport,
    fieldReportConfirmedAt: doc.fieldReportConfirmedAt?.toISOString(),
    signatoryName: doc.signatoryName,
    signedAt: doc.signedAt?.toISOString(),
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
