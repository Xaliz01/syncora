import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InterventionRecord } from "./intervention.record";

export abstract class AbstractInterventionRepository extends AbstractMongoRepository<InterventionRecord> {}
