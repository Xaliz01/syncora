import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { ProcessedStripeEventRecord } from "./processed-stripe-event.record";

export abstract class AbstractProcessedStripeEventRepository extends AbstractMongoRepository<ProcessedStripeEventRecord> {}
