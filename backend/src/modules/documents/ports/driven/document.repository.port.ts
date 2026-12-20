import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { StoredDocumentRecord } from "./document.record";

export abstract class AbstractDocumentRepository extends AbstractMongoRepository<StoredDocumentRecord> {}
