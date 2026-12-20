import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InterventionPrestationUsageRecord } from "./intervention-prestation-usage.record";

export abstract class AbstractInterventionPrestationUsageRepository extends AbstractMongoRepository<InterventionPrestationUsageRecord> {}
