import type { NotificationPreferencesRecord } from "../../ports/driven/notification-preferences.record";
import type { NotificationPreferencesResponse } from "@planwise/shared";
import { mergeNotificationPreferencesWithDefaults } from "@planwise/shared";

export function toNotificationPreferencesResponse(
  doc: NotificationPreferencesRecord,
): NotificationPreferencesResponse {
  return {
    id: doc.id,
    userId: doc.userId,
    organizationId: doc.organizationId,
    preferences: mergeNotificationPreferencesWithDefaults(doc.preferences),
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
  };
}
