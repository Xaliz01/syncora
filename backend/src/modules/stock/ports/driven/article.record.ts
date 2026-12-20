export type LocationStockRecord = {
  locationId: string;
  quantity: number;
};

export type ArticleRecord = {
  id: string;
  organizationId: string;
  name: string;
  reference: string;
  description?: string;
  unit: string;
  defaultPrice?: number;
  stockQuantity: number;
  reorderPoint: number;
  targetStock: number;
  isActive: boolean;
  lastMovementAt?: Date;
  locationStocks: LocationStockRecord[];
  deletedAt?: Date | null;
  isTestData: boolean;
  importExternalId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};
