import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CaseRecord } from "./case.record";

export abstract class AbstractCaseRepository extends AbstractMongoRepository<CaseRecord> {
  abstract allocateCaseNumber(organizationId: string, at?: Date): Promise<string>;
}
