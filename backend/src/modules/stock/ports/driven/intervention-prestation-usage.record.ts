export type InterventionPrestationUsageRecord = {
  id: string;
  organizationId: string;
  interventionId: string;
  caseId?: string;
  prestationId: string;
  quantity: number;
  deletedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};
