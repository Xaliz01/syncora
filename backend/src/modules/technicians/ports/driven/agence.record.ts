export type AgenceRecord = {
  id: string;
  organizationId: string;
  name: string;
  address?: string;
  city?: string;
  postalCode?: string;
  phone?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
