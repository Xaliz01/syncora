import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractOrganizationSubscriptionRepository } from "../../ports/driven/organization-subscription.repository.port";
import type { OrganizationSubscriptionRecord } from "../../ports/driven/organization-subscription.record";
import type { OrganizationSubscriptionDocument } from "./organization-subscription.schema";

@Injectable()
export class MongoOrganizationSubscriptionRepository
  extends MongoCollectionRepository<OrganizationSubscriptionRecord>
  implements AbstractOrganizationSubscriptionRepository
{
  constructor(
    @InjectModel("OrganizationSubscription", "subscriptions")
    model: Model<OrganizationSubscriptionDocument>,
  ) {
    super(model);
  }
}
