import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractSentReminderRepository } from "../../ports/driven/sent-reminder.repository.port";
import type { SentReminderRecord } from "../../ports/driven/sent-reminder.record";
import type { SentReminderDocument } from "./sent-reminder.schema";

@Injectable()
export class MongoSentReminderRepository
  extends MongoCollectionRepository<SentReminderRecord>
  implements AbstractSentReminderRepository
{
  constructor(@InjectModel("SentReminder", "notifications") model: Model<SentReminderDocument>) {
    super(model);
  }
}
