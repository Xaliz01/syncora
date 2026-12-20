import type { InterventionPrestationUsageRecord } from "../../ports/driven/intervention-prestation-usage.record";
import type { InterventionPrestationUsageResponse } from "@planwise/shared";

export function toInterventionPrestationUsageResponse(
  doc: InterventionPrestationUsageRecord,
  prestation: {
    name: string;
    reference?: string;
    unit: string;
    defaultPrice?: number;
    defaultTvaRate?: number;
  },
): InterventionPrestationUsageResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    interventionId: doc.interventionId,
    caseId: doc.caseId,
    prestationId: doc.prestationId,
    prestationName: prestation.name,
    prestationReference: prestation.reference,
    unit: prestation.unit,
    quantity: doc.quantity,
    defaultPrice: prestation.defaultPrice,
    defaultTvaRate: prestation.defaultTvaRate,
    updatedAt: doc.updatedAt?.toISOString?.() ?? undefined,
  };
}
