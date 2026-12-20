export type PrestationRecord = {
  id: string;
  organizationId: string;
  name: string;
  reference: string;
  description?: string;
  unit: string;
  defaultPrice: number;
  defaultTvaRate: number;
  isActive: boolean;
  deletedAt?: Date | null;
  isTestData: boolean;
  importExternalId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};
