import type { PrestationRecord } from "../../ports/driven/prestation.record";
import type { PrestationResponse, TvaRate } from "@planwise/shared";
import { normalizeTvaRate } from "../utils/validation.utils";

export function toPrestationResponse(doc: PrestationRecord): PrestationResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    reference: doc.reference,
    description: doc.description,
    unit: doc.unit,
    defaultPrice: doc.defaultPrice,
    defaultTvaRate: normalizeTvaRate(doc.defaultTvaRate) as TvaRate,
    isActive: doc.isActive,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
