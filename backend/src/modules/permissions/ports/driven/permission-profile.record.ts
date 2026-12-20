import type { PermissionCode } from "@planwise/shared";

export type PermissionProfileRecord = {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  permissions: PermissionCode[];
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
