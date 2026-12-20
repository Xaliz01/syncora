import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { EmailTemplateRecord } from "./email-template.record";

export abstract class AbstractEmailTemplateRepository extends AbstractMongoRepository<EmailTemplateRecord> {}
