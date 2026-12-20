export type InterventionTypeRecord = {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  color?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
