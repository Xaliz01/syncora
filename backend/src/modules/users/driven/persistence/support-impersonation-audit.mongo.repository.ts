import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractSupportImpersonationAuditRepository } from "../../ports/driven/support-impersonation-audit.repository.port";
import type { SupportImpersonationAuditRecord } from "../../ports/driven/support-impersonation-audit.record";
import type { SupportImpersonationAuditDocument } from "./support-impersonation-audit.schema";

@Injectable()
export class MongoSupportImpersonationAuditRepository
  extends MongoCollectionRepository<SupportImpersonationAuditRecord>
  implements AbstractSupportImpersonationAuditRepository
{
  constructor(
    @InjectModel("SupportImpersonationAudit", "users")
    model: Model<SupportImpersonationAuditDocument>,
  ) {
    super(model);
  }
}
