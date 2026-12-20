import type { PermissionCode } from "@planwise/shared";

export type InvitationRecord = {
  id: string;
  organizationId: string;
  invitedUserId: string;
  invitedEmail: string;
  invitedName?: string;
  invitedByUserId: string;
  status: "pending" | "accepted" | "cancelled";
  invitationToken: string;
  profileId?: string;
  extraPermissions: PermissionCode[];
  revokedPermissions: PermissionCode[];
  acceptedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};
