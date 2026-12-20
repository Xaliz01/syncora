import type { PermissionCode } from "@planwise/shared";

export type UserPermissionAssignmentRecord = {
  id: string;
  organizationId: string;
  userId: string;
  profileId?: string;
  extraPermissions: PermissionCode[];
  revokedPermissions: PermissionCode[];
  createdAt?: Date;
  updatedAt?: Date;
};
