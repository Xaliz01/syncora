import type { InvitationRecord } from "../../ports/driven/invitation.record";
import type { UserPermissionAssignmentRecord } from "../../ports/driven/user-permission-assignment.record";
import type { PermissionProfileRecord } from "../../ports/driven/permission-profile.record";
import type {
  InvitationResponse,
  PermissionCode,
  PermissionProfileResponse,
  UserPermissionAssignmentResponse,
} from "@planwise/shared";

export function toProfileResponse(
  doc: PermissionProfileRecord,
  normalizePermissions: (permissions: PermissionCode[]) => PermissionCode[],
): PermissionProfileResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    description: doc.description,
    permissions: normalizePermissions(doc.permissions as PermissionCode[]),
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}

export function toAssignmentResponse(
  doc: UserPermissionAssignmentRecord,
  profilePermissions: PermissionCode[],
  normalizePermissions: (permissions: PermissionCode[]) => PermissionCode[],
  mergePermissions: (first: PermissionCode[], second: PermissionCode[]) => PermissionCode[],
): UserPermissionAssignmentResponse {
  const extraPermissions = normalizePermissions(doc.extraPermissions as PermissionCode[]);
  const revokedPermissions = normalizePermissions(doc.revokedPermissions as PermissionCode[]);
  const effectivePermissions = mergePermissions(profilePermissions, extraPermissions).filter(
    (permission) => !revokedPermissions.includes(permission),
  );
  return {
    organizationId: doc.organizationId,
    userId: doc.userId,
    profileId: doc.profileId,
    extraPermissions,
    revokedPermissions,
    effectivePermissions: normalizePermissions(effectivePermissions),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}

export function toInvitationResponse(
  doc: InvitationRecord,
  normalizePermissions: (permissions: PermissionCode[]) => PermissionCode[],
): InvitationResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    invitedUserId: doc.invitedUserId,
    invitedEmail: doc.invitedEmail,
    invitedName: doc.invitedName,
    invitedByUserId: doc.invitedByUserId,
    status: doc.status,
    invitationToken: doc.invitationToken,
    profileId: doc.profileId,
    extraPermissions: normalizePermissions(doc.extraPermissions as PermissionCode[]),
    revokedPermissions: normalizePermissions(doc.revokedPermissions as PermissionCode[]),
    createdAt: doc.createdAt?.toISOString(),
    acceptedAt: doc.acceptedAt?.toISOString(),
  };
}
