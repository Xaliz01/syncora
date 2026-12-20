import { Injectable } from "@nestjs/common";
import type {
  NotificationPreferencesData,
  NotificationPreferencesResponse,
} from "@planwise/shared";
import {
  buildDefaultNotificationPreferences,
  mergeNotificationPreferencesWithDefaults,
} from "@planwise/shared";
import { AbstractNotificationPreferencesService } from "../ports/driving/notification-preferences.service.port";
import { toNotificationPreferencesResponse } from "./mappers/notification-preferences.mapper";
import { AbstractNotificationPreferencesRepository } from "../ports/driven/notification-preferences.repository.port";

@Injectable()
export class NotificationPreferencesService extends AbstractNotificationPreferencesService {
  constructor(private readonly preferences: AbstractNotificationPreferencesRepository) {
    super();
  }

  async getPreferences(
    userId: string,
    organizationId: string,
  ): Promise<NotificationPreferencesResponse> {
    const doc = await this.preferences.findOne({ userId, organizationId });
    if (doc) return toNotificationPreferencesResponse(doc);

    return {
      id: "",
      userId,
      organizationId,
      preferences: buildDefaultNotificationPreferences(),
    };
  }

  async updatePreferences(
    userId: string,
    organizationId: string,
    preferences: NotificationPreferencesData,
  ): Promise<NotificationPreferencesResponse> {
    const normalized = mergeNotificationPreferencesWithDefaults(preferences);
    const doc = await this.preferences.findOneAndUpdate(
      { userId, organizationId },
      { $set: { preferences: normalized } },
      { upsert: true },
    );
    return toNotificationPreferencesResponse(doc!);
  }
}
