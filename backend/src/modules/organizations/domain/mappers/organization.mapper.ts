import type { OrganizationRecord } from "../../ports/driven/organization.record";
import type { OrganizationResponse } from "@planwise/shared";

export function toOrganizationResponse(doc: OrganizationRecord): OrganizationResponse {
  return {
    id: doc.id,
    name: doc.name,
    siret: doc.siret,
    email: doc.email,
    phone: doc.phone,
    addressLine1: doc.addressLine1,
    addressLine2: doc.addressLine2,
    postalCode: doc.postalCode,
    city: doc.city,
    country: doc.country,
    logoDocumentId: doc.logoDocumentId || undefined,
    legalForm: doc.legalForm || undefined,
    shareCapital: doc.shareCapital || undefined,
    rcsLabel: doc.rcsLabel || undefined,
    vatNumber: doc.vatNumber || undefined,
    invoiceMentions: doc.invoiceMentions,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    trialTestData: doc.trialTestData
      ? {
          status: doc.trialTestData.status,
          injectedAt: doc.trialTestData.injectedAt?.toISOString(),
          errorMessage: doc.trialTestData.errorMessage ?? null,
        }
      : undefined,
  };
}
