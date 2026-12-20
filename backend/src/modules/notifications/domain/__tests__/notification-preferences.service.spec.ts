import { Test, TestingModule } from "@nestjs/testing";
import { NotificationPreferencesService } from "../notification-preferences.service";
import { AbstractNotificationPreferencesService } from "../../ports/driving/notification-preferences.service.port";
import { AbstractNotificationPreferencesRepository } from "../../ports/driven/notification-preferences.repository.port";
import { buildDefaultNotificationPreferences } from "@planwise/shared";
import type { NotificationPreferencesRecord } from "../../ports/driven/notification-preferences.record";

describe("NotificationPreferencesService", () => {
  let service: NotificationPreferencesService;
  let preferences: {
    findOne: jest.Mock;
    findOneAndUpdate: jest.Mock;
  };

  const mockPreferencesDoc = (
    overrides: Partial<NotificationPreferencesRecord> = {},
  ): NotificationPreferencesRecord => ({
    id: "pref-123",
    userId: "user-1",
    organizationId: "org-1",
    preferences: buildDefaultNotificationPreferences(),
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-02"),
    ...overrides,
  });

  beforeEach(async () => {
    preferences = {
      findOne: jest.fn().mockResolvedValue(null),
      findOneAndUpdate: jest.fn().mockResolvedValue(null),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: AbstractNotificationPreferencesService,
          useClass: NotificationPreferencesService,
        },
        { provide: AbstractNotificationPreferencesRepository, useValue: preferences },
      ],
    }).compile();

    service = module.get<AbstractNotificationPreferencesService>(
      AbstractNotificationPreferencesService,
    ) as NotificationPreferencesService;
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("getPreferences", () => {
    it("should return existing preferences when found", async () => {
      preferences.findOne.mockResolvedValue(mockPreferencesDoc());

      const result = await service.getPreferences("user-1", "org-1");

      expect(result.id).toBe("pref-123");
      expect(result.userId).toBe("user-1");
      expect(result.organizationId).toBe("org-1");
      expect(result.preferences).toBeDefined();
      expect(result.preferences.reminderLeadTime).toBe(30);
    });

    it("should return default preferences when not found", async () => {
      const result = await service.getPreferences("user-1", "org-1");

      expect(result.id).toBe("");
      expect(result.userId).toBe("user-1");
      expect(result.preferences.reminderLeadTime).toBe(30);
    });
  });

  describe("updatePreferences", () => {
    it("should upsert preferences", async () => {
      const prefs = buildDefaultNotificationPreferences();
      prefs.reminderLeadTime = 60;

      preferences.findOneAndUpdate.mockResolvedValue(mockPreferencesDoc({ preferences: prefs }));

      const result = await service.updatePreferences("user-1", "org-1", prefs);

      expect(preferences.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: "user-1", organizationId: "org-1" },
        { $set: { preferences: prefs } },
        { upsert: true },
      );
      expect(result.preferences).toEqual(prefs);
    });
  });
});
