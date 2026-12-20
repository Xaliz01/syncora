import type { OrderGiverResponse } from "@planwise/shared";
import type { OrderGiverRecord } from "../../ports/driven/customer.record";

function orderGiverDisplayName(doc: OrderGiverRecord): string {
  if (doc.kind === "company") {
    return doc.companyName?.trim() || "Société";
  }
  const parts = [doc.firstName, doc.lastName].filter((p) => p?.trim()).map((p) => p!.trim());
  return parts.length > 0 ? parts.join(" ") : "Donneur d'ordre";
}

export function toOrderGiverResponse(doc: OrderGiverRecord): OrderGiverResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    kind: doc.kind,
    displayName: orderGiverDisplayName(doc),
    firstName: doc.firstName,
    lastName: doc.lastName,
    companyName: doc.companyName,
    legalIdentifier: doc.legalIdentifier,
    email: doc.email,
    phone: doc.phone,
    mobile: doc.mobile,
    address: doc.address
      ? {
          line1: doc.address.line1,
          line2: doc.address.line2,
          postalCode: doc.address.postalCode,
          city: doc.address.city,
          country: doc.address.country ?? "FR",
        }
      : undefined,
    notes: doc.notes,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
