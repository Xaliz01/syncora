import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { PushSubscriptionRecord } from "./push-subscription.record";

export abstract class AbstractPushSubscriptionRepository extends AbstractMongoRepository<PushSubscriptionRecord> {}
