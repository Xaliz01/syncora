import { Injectable } from "@nestjs/common";
import { AbstractSupportImpersonationAuditRepository } from "../ports/driven/support-impersonation-audit.repository.port";
import {
  AbstractImpersonationAuditService,
  type CreateImpersonationAuditBody,
} from "../ports/driving/impersonation-audit.service.port";

@Injectable()
export class ImpersonationAuditService extends AbstractImpersonationAuditService {
  constructor(private readonly impersonationAudits: AbstractSupportImpersonationAuditRepository) {
    super();
  }

  async createImpersonationAudit(body: CreateImpersonationAuditBody): Promise<{ id: string }> {
    const doc = await this.impersonationAudits.create({
      impersonatorUserId: body.impersonatorUserId,
      impersonatorEmail: body.impersonatorEmail.trim().toLowerCase(),
      targetUserId: body.targetUserId,
      targetEmail: body.targetEmail.trim().toLowerCase(),
      organizationId: body.organizationId,
      reason: body.reason.trim(),
      startedAt: new Date(),
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    });
    return { id: doc.id };
  }
}
