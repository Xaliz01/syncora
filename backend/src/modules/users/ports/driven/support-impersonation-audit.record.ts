export type SupportImpersonationAuditRecord = {
  id: string;
  impersonatorUserId: string;
  impersonatorEmail: string;
  targetUserId: string;
  targetEmail: string;
  organizationId: string;
  reason: string;
  startedAt: Date;
  expiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};
