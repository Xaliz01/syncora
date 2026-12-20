import type { StockLocationType } from "@planwise/shared";

export type StockLocationRecord = {
  id: string;
  organizationId: string;
  name: string;
  type: StockLocationType;
  referenceId?: string;
  address?: string;
  isDefault: boolean;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
