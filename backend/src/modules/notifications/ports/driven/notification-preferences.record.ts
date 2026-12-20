import type { NotificationPreferencesData } from "@planwise/shared";

export type NotificationPreferencesRecord = {
  id: string;
  userId: string;
  organizationId: string;
  preferences: NotificationPreferencesData;
  createdAt?: Date;
  updatedAt?: Date;
};
