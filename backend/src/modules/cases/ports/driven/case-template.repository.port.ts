import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { CaseTemplateRecord } from "./case-template.record";

export abstract class AbstractCaseTemplateRepository extends AbstractMongoRepository<CaseTemplateRecord> {}
