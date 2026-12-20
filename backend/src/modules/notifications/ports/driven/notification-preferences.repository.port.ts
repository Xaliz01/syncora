import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { NotificationPreferencesRecord } from "./notification-preferences.record";

export abstract class AbstractNotificationPreferencesRepository extends AbstractMongoRepository<NotificationPreferencesRecord> {}
