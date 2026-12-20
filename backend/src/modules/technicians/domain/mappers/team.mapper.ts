import type { TeamRecord } from "../../ports/driven/team.record";
import type { TeamResponse, TeamStatus } from "@planwise/shared";

export function toTeamResponse(doc: TeamRecord, agenceName?: string): TeamResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    agenceId: doc.agenceId,
    agenceName,
    technicianIds: doc.technicianIds,
    status: doc.status as TeamStatus,
    calendarColor: doc.calendarColor,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
