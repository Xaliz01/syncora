import type { StockMovementType } from "@planwise/shared";

export type StockMovementRecord = {
  id: string;
  organizationId: string;
  articleId: string;
  articleName: string;
  articleReference?: string;
  movementType: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  note?: string;
  reason?: string;
  interventionId?: string;
  caseId?: string;
  locationId?: string;
  locationName?: string;
  destinationLocationId?: string;
  destinationLocationName?: string;
  actorUserId?: string;
  actorUserName?: string;
  createdAt?: Date;
  updatedAt?: Date;
};
