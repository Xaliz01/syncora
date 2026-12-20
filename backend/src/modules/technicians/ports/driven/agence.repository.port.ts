import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { AgenceRecord } from "./agence.record";

export abstract class AbstractAgenceRepository extends AbstractMongoRepository<AgenceRecord> {}
