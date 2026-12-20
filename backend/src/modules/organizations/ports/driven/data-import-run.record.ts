import type { DataImportEntity, DataImportRunStatus } from "@planwise/shared";

export type DataImportRunRecord = {
  id: string;
  organizationId: string;
  entity: DataImportEntity;
  fileName?: string;
  createdByUserId: string;
  createdAt: Date;
  status: DataImportRunStatus;
  rolledBackAt?: Date;
  stats: {
    created: number;
    updated: number;
    skipped: number;
    errorCount: number;
  };
  createdResourceIds: string[];
};
