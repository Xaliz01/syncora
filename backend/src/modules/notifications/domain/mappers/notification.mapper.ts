import type { NotificationRecord } from "../../ports/driven/notification.record";
import type { NotificationResponse } from "@planwise/shared";

export function toNotificationResponse(doc: NotificationRecord): NotificationResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    userId: doc.userId,
    actorId: doc.actorId,
    actorName: doc.actorName,
    entityType: doc.entityType,
    entityId: doc.entityId,
    entityLabel: doc.entityLabel,
    action: doc.action,
    relatedEntityType: doc.relatedEntityType,
    relatedEntityId: doc.relatedEntityId,
    relatedEntityLabel: doc.relatedEntityLabel,
    detail: doc.detail,
    read: doc.read,
    createdAt: doc.createdAt?.toISOString(),
  };
}
