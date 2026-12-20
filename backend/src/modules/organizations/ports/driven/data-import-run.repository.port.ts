import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { DataImportRunRecord } from "./data-import-run.record";

export abstract class AbstractDataImportRunRepository extends AbstractMongoRepository<DataImportRunRecord> {}
