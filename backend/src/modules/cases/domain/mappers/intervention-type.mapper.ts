import type { InterventionTypeRecord } from "../../ports/driven/intervention-type.record";
import type { InterventionTypeResponse } from "@planwise/shared";

export function toInterventionTypeResponse(doc: InterventionTypeRecord): InterventionTypeResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    description: doc.description,
    color: doc.color,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
