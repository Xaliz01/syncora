import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { InterventionTypeRecord } from "./intervention-type.record";

export abstract class AbstractInterventionTypeRepository extends AbstractMongoRepository<InterventionTypeRecord> {}
