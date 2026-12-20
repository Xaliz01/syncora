import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractPushSubscriptionRepository } from "../../ports/driven/push-subscription.repository.port";
import type { PushSubscriptionRecord } from "../../ports/driven/push-subscription.record";
import type { PushSubscriptionDocument } from "./push-subscription.schema";

@Injectable()
export class MongoPushSubscriptionRepository
  extends MongoCollectionRepository<PushSubscriptionRecord>
  implements AbstractPushSubscriptionRepository
{
  constructor(
    @InjectModel("PushSubscription", "notifications") model: Model<PushSubscriptionDocument>,
  ) {
    super(model);
  }
}
