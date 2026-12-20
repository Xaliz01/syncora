import type { AgenceRecord } from "../../ports/driven/agence.record";
import type { AgenceResponse } from "@planwise/shared";

export function toAgenceResponse(doc: AgenceRecord): AgenceResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    address: doc.address,
    city: doc.city,
    postalCode: doc.postalCode,
    phone: doc.phone,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
