import { AbstractMongoRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import type { SupportImpersonationAuditRecord } from "./support-impersonation-audit.record";

export abstract class AbstractSupportImpersonationAuditRepository extends AbstractMongoRepository<SupportImpersonationAuditRecord> {}
