import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { NotificationRecord } from "./notification.record";

export abstract class AbstractNotificationRepository extends AbstractMongoRepository<NotificationRecord> {}
