import type { OrganizationMembershipRecord } from "../../ports/driven/organization-membership.record";
import type { OrganizationMembershipResponse } from "@planwise/shared";

export function toOrganizationMembershipResponse(
  doc: OrganizationMembershipRecord,
): OrganizationMembershipResponse {
  return {
    id: doc.id,
    userId: doc.userId,
    organizationId: doc.organizationId,
    role: doc.role as OrganizationMembershipResponse["role"],
    membershipStatus: doc.membershipStatus as OrganizationMembershipResponse["membershipStatus"],
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}
