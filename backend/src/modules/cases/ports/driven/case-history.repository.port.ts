import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CaseHistoryRecord } from "./case-history.record";

export abstract class AbstractCaseHistoryRepository extends AbstractMongoRepository<CaseHistoryRecord> {}
