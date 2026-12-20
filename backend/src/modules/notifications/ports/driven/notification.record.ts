import type { NotificationAction, NotificationEntityType } from "@planwise/shared";

export type NotificationRecord = {
  id: string;
  organizationId: string;
  userId: string;
  actorId: string;
  actorName?: string;
  entityType: NotificationEntityType;
  entityId: string;
  entityLabel?: string;
  action: NotificationAction;
  relatedEntityType?: NotificationEntityType;
  relatedEntityId?: string;
  relatedEntityLabel?: string;
  detail?: string;
  read: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
