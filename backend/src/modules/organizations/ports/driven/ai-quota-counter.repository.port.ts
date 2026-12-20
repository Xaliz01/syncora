import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { AiQuotaCounterRecord } from "./ai-quota-counter.record";

export abstract class AbstractAiQuotaCounterRepository extends AbstractMongoRepository<AiQuotaCounterRecord> {}
