import type { StockMovementRecord } from "../../ports/driven/stock-movement.record";
import type { StockMovementResponse } from "@planwise/shared";

export function toStockMovementResponse(doc: StockMovementRecord): StockMovementResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    articleId: doc.articleId,
    articleName: doc.articleName,
    articleReference: doc.articleReference,
    movementType: doc.movementType,
    quantity: doc.quantity,
    previousStock: doc.previousStock,
    newStock: doc.newStock,
    note: doc.note,
    reason: doc.reason,
    locationId: doc.locationId,
    locationName: doc.locationName,
    destinationLocationId: doc.destinationLocationId,
    destinationLocationName: doc.destinationLocationName,
    interventionId: doc.interventionId,
    caseId: doc.caseId,
    actorUserId: doc.actorUserId,
    actorUserName: doc.actorUserName,
    createdAt: doc.createdAt?.toISOString(),
  };
}
