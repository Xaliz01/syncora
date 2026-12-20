import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { NotificationsService } from "../notifications.service";
import { AbstractNotificationsService } from "../../ports/driving/notifications.service.port";
import { AbstractNotificationRepository } from "../../ports/driven/notification.repository.port";
import type { NotificationRecord } from "../../ports/driven/notification.record";

describe("NotificationsService", () => {
  let service: NotificationsService;
  let notifications: {
    insertMany: jest.Mock;
    find: jest.Mock;
    findOneAndUpdate: jest.Mock;
    updateMany: jest.Mock;
    count: jest.Mock;
  };

  const mockNotificationDoc = (
    overrides: Partial<NotificationRecord> = {},
  ): NotificationRecord => ({
    id: "notif-123",
    organizationId: "org-1",
    userId: "user-1",
    actorId: "actor-1",
    actorName: "Actor Name",
    entityType: "case",
    entityId: "entity-1",
    entityLabel: "Entity Label",
    action: "created",
    read: false,
    createdAt: new Date("2025-01-01"),
    ...overrides,
  });

  beforeEach(async () => {
    notifications = {
      insertMany: jest.fn(),
      find: jest.fn(),
      findOneAndUpdate: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: AbstractNotificationsService, useClass: NotificationsService },
        { provide: AbstractNotificationRepository, useValue: notifications },
      ],
    }).compile();

    service = module.get<AbstractNotificationsService>(
      AbstractNotificationsService,
    ) as NotificationsService;
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("createForOrganization", () => {
    const body = {
      organizationId: "org-1",
      actorId: "actor-1",
      actorName: "Actor Name",
      entityType: "case" as const,
      entityId: "entity-1",
      entityLabel: "Entity Label",
      action: "created" as const,
    };

    it("should filter out actorId from recipients", async () => {
      notifications.insertMany.mockResolvedValue([mockNotificationDoc({ userId: "user-2" })]);

      const result = await service.createForOrganization(body, ["actor-1", "user-2"]);

      expect(notifications.insertMany).toHaveBeenCalledWith([
        expect.objectContaining({ userId: "user-2" }),
      ]);
      expect(result).toHaveLength(1);
      expect(result[0].userId).toBe("user-2");
    });

    it("should return empty array if all users are the actor", async () => {
      const result = await service.createForOrganization(body, ["actor-1"]);

      expect(notifications.insertMany).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("should create notifications for multiple users", async () => {
      notifications.insertMany.mockResolvedValue([
        mockNotificationDoc({ id: "notif-1", userId: "user-2" }),
        mockNotificationDoc({ id: "notif-2", userId: "user-3" }),
      ]);

      const result = await service.createForOrganization(body, ["user-2", "user-3"]);

      expect(notifications.insertMany).toHaveBeenCalledWith([
        expect.objectContaining({ userId: "user-2", read: false }),
        expect.objectContaining({ userId: "user-3", read: false }),
      ]);
      expect(result).toHaveLength(2);
    });
  });

  describe("markAsRead", () => {
    it("should mark notification as read", async () => {
      notifications.findOneAndUpdate.mockResolvedValue(mockNotificationDoc({ read: true }));

      const result = await service.markAsRead("notif-123", "user-1");

      expect(notifications.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: "notif-123", userId: "user-1" },
        { $set: { read: true } },
      );
      expect(result.id).toBe("notif-123");
      expect(result.read).toBe(true);
    });

    it("should throw NotFoundException when not found", async () => {
      notifications.findOneAndUpdate.mockResolvedValue(null);

      await expect(service.markAsRead("non-existent", "user-1")).rejects.toThrow(NotFoundException);
    });
  });

  describe("markAllAsRead", () => {
    it("should update all unread notifications", async () => {
      notifications.updateMany.mockResolvedValue({ modifiedCount: 5 });

      const result = await service.markAllAsRead("user-1", "org-1");

      expect(notifications.updateMany).toHaveBeenCalledWith(
        { userId: "user-1", organizationId: "org-1", read: false },
        { $set: { read: true } },
      );
      expect(result).toEqual({ updated: 5 });
    });
  });

  describe("getUnreadCount", () => {
    it("should return count", async () => {
      notifications.count.mockResolvedValue(7);

      const result = await service.getUnreadCount("user-1", "org-1");

      expect(notifications.count).toHaveBeenCalledWith({
        userId: "user-1",
        organizationId: "org-1",
        read: false,
      });
      expect(result).toEqual({ count: 7 });
    });
  });
});
