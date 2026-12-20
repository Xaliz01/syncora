import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { SentReminderRecord } from "./sent-reminder.record";

export abstract class AbstractSentReminderRepository extends AbstractMongoRepository<SentReminderRecord> {}
