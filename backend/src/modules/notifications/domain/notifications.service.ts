import { Injectable, NotFoundException } from "@nestjs/common";
import type {
  CreateNotificationBody,
  NotificationListResponse,
  NotificationResponse,
} from "@planwise/shared";
import { AbstractNotificationsService } from "../ports/driving/notifications.service.port";
import { toNotificationResponse } from "./mappers/notification.mapper";
import { AbstractNotificationRepository } from "../ports/driven/notification.repository.port";
import type { NotificationRecord } from "../ports/driven/notification.record";

@Injectable()
export class NotificationsService extends AbstractNotificationsService {
  constructor(private readonly notifications: AbstractNotificationRepository) {
    super();
  }

  async createForOrganization(
    body: CreateNotificationBody,
    userIds: string[],
  ): Promise<NotificationResponse[]> {
    const recipientIds = userIds.filter((id) => id !== body.actorId);
    if (recipientIds.length === 0) return [];

    const docs = await this.notifications.insertMany(
      recipientIds.map((userId) => ({
        organizationId: body.organizationId,
        userId,
        actorId: body.actorId,
        actorName: body.actorName,
        entityType: body.entityType,
        entityId: body.entityId,
        entityLabel: body.entityLabel,
        action: body.action,
        relatedEntityType: body.relatedEntityType,
        relatedEntityId: body.relatedEntityId,
        relatedEntityLabel: body.relatedEntityLabel,
        detail: body.detail,
        read: false,
      })),
    );

    return docs.map((d) => toNotificationResponse(d as NotificationRecord));
  }

  async listForUser(
    userId: string,
    organizationId: string,
    limit = 50,
  ): Promise<NotificationListResponse> {
    const [notifications, unreadCount] = await Promise.all([
      this.notifications.find(
        { userId, organizationId },
        { sort: { createdAt: -1 }, limit: limit },
      ),
      this.notifications.count({ userId, organizationId, read: false }),
    ]);

    return {
      notifications: notifications.map((d) => toNotificationResponse(d)),
      unreadCount,
    };
  }

  async markAsRead(notificationId: string, userId: string): Promise<NotificationResponse> {
    const doc = await this.notifications.findOneAndUpdate(
      { _id: notificationId, userId },
      { $set: { read: true } },
    );
    if (!doc) throw new NotFoundException("Notification not found");
    return toNotificationResponse(doc);
  }

  async markAllAsRead(userId: string, organizationId: string): Promise<{ updated: number }> {
    const result = await this.notifications.updateMany(
      { userId, organizationId, read: false },
      { $set: { read: true } },
    );
    return { updated: result.modifiedCount };
  }

  async getUnreadCount(userId: string, organizationId: string): Promise<{ count: number }> {
    const count = await this.notifications.count({
      userId,
      organizationId,
      read: false,
    });
    return { count };
  }
}
