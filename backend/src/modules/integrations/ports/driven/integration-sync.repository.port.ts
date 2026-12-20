import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { IntegrationSyncRecord } from "./integration-sync.record";

export abstract class AbstractIntegrationSyncRepository extends AbstractMongoRepository<IntegrationSyncRecord> {}
