import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractAiQuotaCounterRepository } from "../../ports/driven/ai-quota-counter.repository.port";
import type { AiQuotaCounterRecord } from "../../ports/driven/ai-quota-counter.record";
import type { AiQuotaCounterDocument } from "./ai-quota-counter.schema";

@Injectable()
export class MongoAiQuotaCounterRepository
  extends MongoCollectionRepository<AiQuotaCounterRecord>
  implements AbstractAiQuotaCounterRepository
{
  constructor(
    @InjectModel("AiQuotaCounter", "organizations") model: Model<AiQuotaCounterDocument>,
  ) {
    super(model);
  }
}
