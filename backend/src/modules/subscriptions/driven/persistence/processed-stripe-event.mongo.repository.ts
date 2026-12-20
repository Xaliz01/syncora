import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractProcessedStripeEventRepository } from "../../ports/driven/processed-stripe-event.repository.port";
import type { ProcessedStripeEventRecord } from "../../ports/driven/processed-stripe-event.record";
import type { ProcessedStripeEventDocument } from "./processed-stripe-event.schema";

@Injectable()
export class MongoProcessedStripeEventRepository
  extends MongoCollectionRepository<ProcessedStripeEventRecord>
  implements AbstractProcessedStripeEventRepository
{
  constructor(
    @InjectModel("ProcessedStripeEvent", "subscriptions")
    model: Model<ProcessedStripeEventDocument>,
  ) {
    super(model);
  }
}
