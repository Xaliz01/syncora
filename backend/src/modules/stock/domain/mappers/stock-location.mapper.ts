import type { StockLocationRecord } from "../../ports/driven/stock-location.record";
import type { StockLocationResponse } from "@planwise/shared";

export function toStockLocationResponse(doc: StockLocationRecord): StockLocationResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    name: doc.name,
    type: doc.type,
    referenceId: doc.referenceId,
    address: doc.address,
    isDefault: doc.isDefault,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
