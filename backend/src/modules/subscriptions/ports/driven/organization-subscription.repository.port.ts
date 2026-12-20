import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { OrganizationSubscriptionRecord } from "./organization-subscription.record";

export abstract class AbstractOrganizationSubscriptionRepository extends AbstractMongoRepository<OrganizationSubscriptionRecord> {}
