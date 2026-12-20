import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractNotificationRepository } from "../../ports/driven/notification.repository.port";
import type { NotificationRecord } from "../../ports/driven/notification.record";
import type { NotificationDocument } from "./notification.schema";

@Injectable()
export class MongoNotificationRepository
  extends MongoCollectionRepository<NotificationRecord>
  implements AbstractNotificationRepository
{
  constructor(@InjectModel("Notification", "notifications") model: Model<NotificationDocument>) {
    super(model);
  }
}
