import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractNotificationPreferencesRepository } from "../../ports/driven/notification-preferences.repository.port";
import type { NotificationPreferencesRecord } from "../../ports/driven/notification-preferences.record";
import type { NotificationPreferencesDocument } from "./notification-preferences.schema";

@Injectable()
export class MongoNotificationPreferencesRepository
  extends MongoCollectionRepository<NotificationPreferencesRecord>
  implements AbstractNotificationPreferencesRepository
{
  constructor(
    @InjectModel("NotificationPreferences", "notifications")
    model: Model<NotificationPreferencesDocument>,
  ) {
    super(model);
  }
}
