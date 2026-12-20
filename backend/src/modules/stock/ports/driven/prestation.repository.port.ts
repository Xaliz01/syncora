import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { PrestationRecord } from "./prestation.record";

export abstract class AbstractPrestationRepository extends AbstractMongoRepository<PrestationRecord> {}
